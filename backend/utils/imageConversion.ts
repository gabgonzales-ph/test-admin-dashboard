export type ImageConversionErrorCode =
  | 'TOO_LARGE'            // converted file still over the byte limit
  | 'DIMENSIONS_TOO_SMALL' // source image below the minimum pixel size
  | 'DIMENSIONS_TOO_LARGE' // source image above the maximum pixel size
  | 'UNSUPPORTED'          // file type not accepted
  | 'INVALID'              // not a readable image
  | 'UNAVAILABLE'          // sharp could not be loaded (server-side problem)

/**
 * Thrown for expected, user-facing conversion failures. Callers can surface
 * `.message` directly to the client and use `.code` to pick a status code.
 */
export class ImageConversionError extends Error {
  code: ImageConversionErrorCode

  constructor(message: string, code: ImageConversionErrorCode) {
    super(message)
    this.code = code
  }
}

// sharp is loaded lazily so a broken native install (missing libvips, wrong
// platform build) can't take down the whole API bundle at import time. Only
// uploads that actually need conversion are affected, and they get a clear error.
async function loadSharp() {
  try {
    return (await import('sharp')).default
  } catch (e) {
    console.error('Failed to load sharp:', e)
    throw new ImageConversionError('Image conversion is currently unavailable. Please try again later.', 'UNAVAILABLE')
  }
}

// Accepted input types. GIF (animated) and SVG (vector) are intentionally excluded.
const SUPPORTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif'])

const WIDTH = 1600
const QUALITY = 80

// Hard ceiling on decoded pixels (width x height) for ANY image, so a small
// file can't decode into a huge bitmap and exhaust memory. 50 megapixels
// is roughly 7000 x 7000. Sharp's own default is much higher.
const MAX_INPUT_PIXELS = 50_000_000

export interface DimensionLimits {
  minWidth?: number
  minHeight?: number
  maxWidth?: number
  maxHeight?: number
}

export interface ConvertToWebpOptions {
  /** Max size in bytes of the converted WebP. */
  maxBytes?: number
  /** Allowed pixel size of the ORIGINAL image (after EXIF rotation). */
  dimensions?: DimensionLimits
}

export interface ConvertToWebpResult {
  buffer: Buffer
  sizeBytes: number
}

/**
 * Converts an image to WebP: max 1600px wide (never enlarged), quality 80.
 * Aspect ratio is preserved; EXIF orientation is applied, then metadata is dropped.
 * Optionally rejects images outside `dimensions` before decoding them.
 */
export async function convertToWebp(
  input: Buffer,
  mimeType: string,
  opts: ConvertToWebpOptions = {}
): Promise<ConvertToWebpResult> {
  if (mimeType === 'image/gif') {
    throw new ImageConversionError('GIFs are not supported. Please upload a JPG, PNG, or WebP image instead.', 'UNSUPPORTED')
  }
  if (!SUPPORTED_TYPES.has(mimeType)) {
    throw new ImageConversionError(`Unsupported image type: ${mimeType}. Please upload a JPG, PNG, or WebP image.`, 'UNSUPPORTED')
  }

  const sharp = await loadSharp()
  const image = sharp(input, { limitInputPixels: MAX_INPUT_PIXELS })

  // Read the header only (cheap, nothing decoded yet) and check dimensions first.
  let width: number
  let height: number
  try {
    const meta = await image.metadata()
    if (!meta.width || !meta.height) throw new Error('missing dimensions')
    // EXIF orientations 5-8 are rotated 90 degrees, so width and height swap.
    const swapped = (meta.orientation ?? 1) >= 5
    width = swapped ? meta.height : meta.width
    height = swapped ? meta.width : meta.height
  } catch (e) {
    if (e instanceof Error && /pixel limit/i.test(e.message)) {
      throw new ImageConversionError('Image dimensions too large.', 'DIMENSIONS_TOO_LARGE')
    }
    throw new ImageConversionError('The uploaded file could not be read as a valid image.', 'INVALID')
  }

  if (width * height > MAX_INPUT_PIXELS) {
    throw new ImageConversionError(
      'Image dimensions too large.',
      'DIMENSIONS_TOO_LARGE'
    )
  }

  const d = opts.dimensions
  if (d) {
    if ((d.minWidth && width < d.minWidth) || (d.minHeight && height < d.minHeight)) {
      throw new ImageConversionError(
        `Image dimensions too small (Min ${d.minWidth ?? 0} × ${d.minHeight ?? 0} px).`,
        'DIMENSIONS_TOO_SMALL'
      )
    }
    if ((d.maxWidth && width > d.maxWidth) || (d.maxHeight && height > d.maxHeight)) {
      throw new ImageConversionError(
        `Image dimensions too large (Max ${d.maxWidth ?? '∞'} × ${d.maxHeight ?? '∞'} px).`,
        'DIMENSIONS_TOO_LARGE'
      )
    }
  }

  let buffer: Buffer
  try {
    buffer = await image
      .rotate()
      .resize({ width: WIDTH, withoutEnlargement: true })
      .webp({ quality: QUALITY, smartSubsample: true, effort: 6 })
      .toBuffer()
  } catch (e) {
    if (e instanceof Error && /pixel limit/i.test(e.message)) {
      throw new ImageConversionError('Image dimensions too large.', 'DIMENSIONS_TOO_LARGE')
    }
    throw new ImageConversionError('The uploaded file could not be read as a valid image.', 'INVALID')
  }

  if (opts.maxBytes && buffer.length > opts.maxBytes) {
    throw new ImageConversionError(
      `Image is still ${(buffer.length / 1024).toFixed(0)}KB after compression ` +
      `(limit ${(opts.maxBytes / 1024).toFixed(0)}KB). Please upload a simpler or smaller image.`,
      'TOO_LARGE'
    )
  }

  return { buffer, sizeBytes: buffer.length }
}
