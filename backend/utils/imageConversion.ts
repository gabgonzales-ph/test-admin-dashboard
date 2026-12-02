/**
 * Thrown for expected, user-facing conversion failures (unsupported type,
 * unreadable file, result larger than the allowed size). Callers can surface
 * `.message` directly to the client.
 */
export class ImageConversionError extends Error {}

// sharp is loaded lazily so a broken native install (missing libvips, wrong
// platform build) can't take down the whole API bundle at import time. Only
// uploads that actually need conversion are affected, and they get a clear error.
async function loadSharp() {
  try {
    return (await import('sharp')).default
  } catch (e) {
    console.error('Failed to load sharp:', e)
    throw new ImageConversionError('Image conversion is currently unavailable. Please try again later.')
  }
}

// Accepted input types. GIF (animated) and SVG (vector) are intentionally excluded.
const SUPPORTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif'])

const WIDTH = 1600
const QUALITY = 80

export interface ConvertToWebpResult {
  buffer: Buffer
  sizeBytes: number
}

/**
 * Converts an image to WebP: max 1600px wide (never enlarged), quality 80.
 * Aspect ratio is preserved; EXIF orientation is applied, then metadata is dropped.
 */
export async function convertToWebp(
  input: Buffer,
  mimeType: string,
  opts: { maxBytes?: number } = {}
): Promise<ConvertToWebpResult> {
  if (mimeType === 'image/gif') {
    throw new ImageConversionError('GIFs are not supported. Please upload a JPG, PNG, or WebP image instead.')
  }
  if (!SUPPORTED_TYPES.has(mimeType)) {
    throw new ImageConversionError(`Unsupported image type: ${mimeType}. Please upload a JPG, PNG, or WebP image.`)
  }

  const sharp = await loadSharp()

  let buffer: Buffer
  try {
    buffer = await sharp(input)
      .rotate()
      .resize({ width: WIDTH, withoutEnlargement: true })
      .webp({ quality: QUALITY, smartSubsample: true, effort: 6 })
      .toBuffer()
  } catch {
    throw new ImageConversionError('The uploaded file could not be read as a valid image.')
  }

  if (opts.maxBytes && buffer.length > opts.maxBytes) {
    throw new ImageConversionError(
      `Image is still ${(buffer.length / 1024).toFixed(0)}KB after compression ` +
      `(limit ${(opts.maxBytes / 1024).toFixed(0)}KB). Please upload a simpler or smaller image.`
    )
  }

  return { buffer, sizeBytes: buffer.length }
}
