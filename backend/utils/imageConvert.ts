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
}

export interface ConvertToWebpResult {
  buffer: Buffer
  /** The quality level that was ultimately used, useful for audit logging. */
  quality: number
  sizeBytes: number
}

/**
 * Converts an image buffer to WebP, reducing quality step-by-step until
 * the output fits under `maxBytes`. Dimensions are never changed.
 *
 * Throws ImageConversionError if:
 *  - the input mime type is GIF (explicitly unsupported)
 *  - the input mime type isn't jpeg/png/webp
 *  - the image can't be brought under maxBytes even at minQuality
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

  const { maxBytes, startQuality = 80, minQuality = 35, step = 10 } = opts

  let quality = startQuality
  let buffer: Buffer

  try {
    buffer = await sharp(input).webp({ quality }).toBuffer()
  } catch {
    throw new ImageConversionError('The uploaded file could not be read as a valid image.')
  }

  while (buffer.length > maxBytes && quality > minQuality) {
    quality = Math.max(minQuality, quality - step)
    buffer = await sharp(input).webp({ quality }).toBuffer()
  }

  if (buffer.length > maxBytes) {
    throw new ImageConversionError(
      `Image could not be compressed under ${(maxBytes / 1024).toFixed(0)}KB ` +
      `even at minimum quality (${minQuality}). Please upload a smaller or simpler image.`
    )
  }

  return { buffer, quality, sizeBytes: buffer.length }
}