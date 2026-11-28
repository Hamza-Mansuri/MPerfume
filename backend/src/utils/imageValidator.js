import crypto from 'crypto';

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB max upload
export const MIN_IMAGE_BYTES = 256;
export const MIN_IMAGE_DIMENSION = 80;
export const MAX_IMAGE_DIMENSION = 10000;

/**
 * Inspects file magic bytes to verify genuine JPEG/PNG/WebP image format regardless of filename extension.
 */
export function detectImageMimeFromBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 16) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

function parsePngDimensions(buf) {
  if (buf.length < 24) return null;
  if (buf.toString('ascii', 12, 16) !== 'IHDR') return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height };
}

function parseJpegDimensions(buf) {
  let offset = 2; // Skip FFD8
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset++;
      continue;
    }
    while (offset < buf.length && buf[offset] === 0xff) offset++;
    if (offset >= buf.length) break;

    const marker = buf[offset];
    offset++;

    // Standalone markers (TEM, RST0-RST7, SOI, EOI)
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      continue;
    }

    if (offset + 2 > buf.length) break;
    const segmentLength = buf.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > buf.length) break;

    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);

    if (isSof && segmentLength >= 7 && offset + 7 <= buf.length) {
      const height = buf.readUInt16BE(offset + 3);
      const width = buf.readUInt16BE(offset + 5);
      return { width, height };
    }

    offset += segmentLength;
  }
  return null;
}

function parseWebpDimensions(buf) {
  if (buf.length < 30) return null;
  const chunkHeader = buf.toString('ascii', 12, 16);

  if (chunkHeader === 'VP8X' && buf.length >= 30) {
    const widthMinus1 = buf.readUIntLE(24, 3);
    const heightMinus1 = buf.readUIntLE(27, 3);
    return { width: widthMinus1 + 1, height: heightMinus1 + 1 };
  }

  if (chunkHeader === 'VP8 ' && buf.length >= 30) {
    // Keyframe signature 0x9d 0x01 0x2a at offset 23..25
    if (buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
      const width = buf.readUInt16LE(26) & 0x3fff;
      const height = buf.readUInt16LE(28) & 0x3fff;
      return { width, height };
    }
  }

  if (chunkHeader === 'VP8L' && buf.length >= 25) {
    if (buf[20] === 0x2f) {
      const b0 = buf[21];
      const b1 = buf[22];
      const b2 = buf[23];
      const b3 = buf[24];
      const width = (b0 | ((b1 & 0x3f) << 8)) + 1;
      const height = (((b1 & 0xc0) >> 6) | (b2 << 2) | ((b3 & 0x0f) << 10)) + 1;
      return { width, height };
    }
  }

  return null;
}

export function extractImageDimensions(buf, mimeType) {
  if (mimeType === 'image/png') return parsePngDimensions(buf);
  if (mimeType === 'image/jpeg') return parseJpegDimensions(buf);
  if (mimeType === 'image/webp') return parseWebpDimensions(buf);
  return null;
}

/**
 * Validates raw image buffer against strict MIME, size, dimension, and SHA-256 rules.
 */
export function validateImageBuffer(buf, declaredMime = null) {
  if (!Buffer.isBuffer(buf) || buf.length < MIN_IMAGE_BYTES) {
    return { valid: false, message: 'Image payload is empty or too small to be a valid photograph.' };
  }
  if (buf.length > MAX_IMAGE_BYTES) {
    return { valid: false, message: 'Image exceeds maximum allowed file size (8 MB).' };
  }

  const detectedMime = detectImageMimeFromBuffer(buf);
  if (!detectedMime || !ALLOWED_IMAGE_MIME_TYPES.includes(detectedMime)) {
    return {
      valid: false,
      message: 'Unsupported or corrupt image binary. Only JPEG, PNG, and WebP photographs are allowed.',
    };
  }

  if (
    declaredMime &&
    ALLOWED_IMAGE_MIME_TYPES.includes(declaredMime.toLowerCase()) &&
    declaredMime.toLowerCase() !== detectedMime &&
    !(declaredMime.toLowerCase() === 'image/jpg' && detectedMime === 'image/jpeg')
  ) {
    return {
      valid: false,
      message: `Declared MIME type (${declaredMime}) does not match actual binary format (${detectedMime}).`,
    };
  }

  const dims = extractImageDimensions(buf, detectedMime);
  if (!dims || !dims.width || !dims.height) {
    return {
      valid: false,
      message: 'Could not verify valid image width and height dimensions.',
    };
  }

  if (
    dims.width < MIN_IMAGE_DIMENSION ||
    dims.height < MIN_IMAGE_DIMENSION ||
    dims.width > MAX_IMAGE_DIMENSION ||
    dims.height > MAX_IMAGE_DIMENSION
  ) {
    return {
      valid: false,
      message: `Invalid image dimensions (${dims.width}x${dims.height}). Minimum ${MIN_IMAGE_DIMENSION}x${MIN_IMAGE_DIMENSION} required.`,
    };
  }

  const checksum = crypto.createHash('sha256').update(buf).digest('hex');

  return {
    valid: true,
    mimeType: detectedMime,
    width: dims.width,
    height: dims.height,
    sizeBytes: buf.length,
    checksum,
  };
}
