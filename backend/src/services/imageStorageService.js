import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_LOCAL_ROOT = path.resolve(__dirname, '../../uploads/perfumes');

const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function sanitizeKeySegment(raw = '') {
  return String(raw)
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '')
    .slice(0, 64);
}

/**
 * Local development storage adapter implementing uploadImage / deleteImage / getPublicUrl.
 * Guards strictly against path traversal and organizes stored assets cleanly under /uploads/perfumes.
 */
export class LocalDiskStorageAdapter {
  constructor(rootDir = DEFAULT_LOCAL_ROOT) {
    this.rootDir = path.resolve(rootDir);
  }

  _resolveSafePath(storageKey) {
    if (!storageKey || typeof storageKey !== 'string') {
      throw new Error('Invalid storageKey');
    }
    const baseName = path.basename(storageKey.trim());
    if (!baseName || baseName !== storageKey.trim() || baseName.includes('..') || !/^[a-zA-Z0-9._-]+$/.test(baseName)) {
      throw new Error('Unsafe storageKey rejected');
    }
    const targetPath = path.resolve(this.rootDir, baseName);
    if (!targetPath.startsWith(this.rootDir + path.sep)) {
      throw new Error('Path traversal attempt rejected');
    }
    return { baseName, targetPath };
  }

  async ensureRootDir() {
    await fs.mkdir(this.rootDir, { recursive: true });
  }

  async uploadImage({ buffer, mimeType, perfumeSlugOrId = 'perfume', checksum }) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw new Error('Valid image buffer is required for storage upload.');
    }
    const ext = MIME_TO_EXT[mimeType];
    if (!ext) {
      throw new Error(`Unsupported MIME type for storage: ${mimeType}`);
    }

    await this.ensureRootDir();

    const safeSlug = sanitizeKeySegment(perfumeSlugOrId) || 'perfume';
    const shortHash = sanitizeKeySegment((checksum || '').slice(0, 12)) || Date.now().toString(36);
    const uniqueSuffix = Date.now().toString(36);
    const storageKey = `${safeSlug}-${shortHash}-${uniqueSuffix}.${ext}`;

    const { targetPath } = this._resolveSafePath(storageKey);
    await fs.writeFile(targetPath, buffer);

    return {
      provider: 'LOCAL_DISK',
      storageKey,
      publicUrl: this.getPublicUrl(storageKey),
      sizeBytes: buffer.length,
    };
  }

  async deleteImage(storageKey) {
    if (!storageKey) return { deleted: false };
    const { targetPath } = this._resolveSafePath(storageKey);
    try {
      await fs.unlink(targetPath);
      return { deleted: true, storageKey };
    } catch (err) {
      if (err.code === 'ENOENT') return { deleted: false, storageKey };
      throw err;
    }
  }

  getPublicUrl(storageKey) {
    const { baseName } = this._resolveSafePath(storageKey);
    return `/uploads/perfumes/${encodeURIComponent(baseName)}`;
  }
}

/**
 * Storage service singleton abstraction (supports future cloud/S3 adapters via IMAGE_STORAGE_PROVIDER).
 */
export const imageStorageService = new LocalDiskStorageAdapter(
  process.env.PERFUME_UPLOAD_DIR || DEFAULT_LOCAL_ROOT
);
