import sharp from 'sharp'

/**
 * Thrown for any expected/user-facing image conversion failure
 * (unsupported type, or couldn't hit the target size). Callers
 * should catch this and surface `.message` directly to the client.
 */
export class ImageConversionError extends Error {}

// Explicitly rejected — animated GIFs are not supported at all.
const REJECTED_TYPES = new Set(['image/gif'])

// Only these input types are accepted for conversion.
// (SVG is intentionally excluded — rasterizing a vector image into
// WebP throws away its main benefit (infinite scalability) and isn't
// something we want to do silently on upload.)
const SUPPORTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

export interface ConvertToWebpOptions {
  /** Hard cap in bytes the final WebP must not exceed. */
  maxBytes: number
  /** Quality to try first (1-100). Default 80. */
  startQuality?: number
  /** Lowest quality we're willing to drop to before giving up. Default 35. */
  minQuality?: number
  /** How much to reduce quality by on each retry. Default 10. */
  step?: number
  /**
   * Cap on the longest side (px), preserving aspect ratio. Prevents huge
   * source images from being crushed down to tiny quality just to hit
   * maxBytes — we shrink dimensions first/alongside instead of relying on
   * quality alone. Default 2000. Pass `false` to disable resizing entirely.
   */
  maxDimension?: number | false
}

export interface ConvertToWebpResult {
  buffer: Buffer
  /** The quality level that was ultimately used, useful for audit logging. */
  quality: number
  sizeBytes: number
}

/**
 * Converts an image buffer to WebP, reducing quality (and, if needed,
 * dimensions) step-by-step until the output fits under `maxBytes`.
 *
 * Two things beyond a naive quality loop are important here, especially for
 * text/graphic-heavy assets like banners:
 *  - `.rotate()` auto-applies EXIF orientation before we strip metadata,
 *    so phone photos don't come out sideways.
 *  - `smartSubsample: true` uses higher-quality (slower) chroma subsampling
 *    so sharp text/logos don't get color fringing/ringing artifacts around
 *    edges, which is what WebP's default subsampling does to high-contrast
 *    edges.
 *
 * Throws ImageConversionError if:
 *  - the input mime type is GIF (explicitly unsupported)
 *  - the input mime type isn't jpeg/png/webp
 *  - the image can't be brought under maxBytes even at minQuality/min size
 */
export async function convertToWebp(
  input: Buffer,
  mimeType: string,
  opts: ConvertToWebpOptions
): Promise<ConvertToWebpResult> {
  if (REJECTED_TYPES.has(mimeType)) {
    throw new ImageConversionError(
      'GIFs are not supported. Please upload a JPG, PNG, or WebP image instead.'
    )
  }

  if (!SUPPORTED_TYPES.has(mimeType)) {
    throw new ImageConversionError(
      `Unsupported image type: ${mimeType}. Please upload a JPG, PNG, or WebP image.`
    )
  }

  const {
    maxBytes,
    startQuality = 80,
    minQuality = 35,
    step = 10,
    maxDimension: maxDimensionOpt = 2000,
  } = opts

  let quality = startQuality
  let maxDimension = maxDimensionOpt === false ? null : maxDimensionOpt
  let buffer: Buffer

  const encode = async () => {
    let pipeline = sharp(input).rotate()
    if (maxDimension) {
      pipeline = pipeline.resize({
        width: maxDimension,
        height: maxDimension,
        fit: 'inside',
        withoutEnlargement: true,
      })
    }
    return pipeline
      .webp({ quality, smartSubsample: true })
      .toBuffer()
  }

  try {
    buffer = await encode()
  } catch {
    throw new ImageConversionError('The uploaded file could not be read as a valid image.')
  }

  // First, back off quality.
  while (buffer.length > maxBytes && quality > minQuality) {
    quality = Math.max(minQuality, quality - step)
    buffer = await encode()
  }

  // If quality alone can't hit the target, start shrinking dimensions too,
  // rather than leaving quality pinned at the floor on a huge canvas.
  while (buffer.length > maxBytes && maxDimension && maxDimension > 400) {
    maxDimension = Math.round(maxDimension * 0.85)
    buffer = await encode()
  }

  if (buffer.length > maxBytes) {
    throw new ImageConversionError(
      `Image could not be compressed under ${(maxBytes / 1024).toFixed(0)}KB ` +
      `even at minimum quality (${minQuality}). Please upload a smaller or simpler image.`
    )
  }

  return { buffer, quality, sizeBytes: buffer.length }
}