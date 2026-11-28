import { Readable } from 'stream';
import Perfume, { IMAGE_SOURCES, IMAGE_LICENSES } from '../models/Perfume.js';
import { validateImageBuffer } from '../utils/imageValidator.js';
import { imageStorageService } from './imageStorageService.js';
import { downloadAndVerifyAuthorizedImageUrl, evaluateWikimediaLicense } from './wikimediaService.js';

const APPROVED_SOURCES = ['BRAND_OFFICIAL', 'LICENSED_PARTNER', 'WIKIMEDIA_COMMONS'];
const WIKIMEDIA_ALLOWED_LICENSES = ['CC0', 'PUBLIC_DOMAIN', 'CC_BY', 'CC_BY_4_0', 'CC_BY_SA', 'CC_BY_SA_4_0'];
const COMMERCIAL_ALLOWED_LICENSES = ['BRAND_AUTHORIZED', 'COMMERCIAL_LICENSE'];
const ATTRIBUTION_REQUIRED_LICENSES = ['CC_BY', 'CC_BY_4_0', 'CC_BY_SA', 'CC_BY_SA_4_0'];
const FORBIDDEN_HOST_RE = /(^|\.)(fragrantica\.com|fragrantica\.[a-z.]+|fimgs\.net)$/i;

const FLANKER_QUALIFIERS = [
  'goddess',
  'supra',
  'florale',
  'elixir',
  'intense',
  'absolu',
  'absolue',
  'hypersense',
  'fusion',
  'flora',
  'mirage',
  'acqua',
  'sunessence',
  'eau de parfum',
  'edp',
  'eau de toilette',
  'edt',
  'parfum',
  'cologne',
  'eau fraiche',
  'sport',
  'extreme',
  'noir',
  'prive',
  'privé',
  'extrait',
  'oud',
  'gold',
  'rose',
];

const DISTINCT_SUBLINE_TOKENS = [
  'goddess',
  'supra',
  'florale',
  'elixir',
  'hypersense',
  'fusion',
  'mirage',
  'acqua',
  'sunessence',
  'cologne',
  'sport',
  'extreme',
  'extrait',
];

function createHttpError(status, message, details = null) {
  const err = new Error(message);
  err.status = status;
  if (details) err.details = details;
  return err;
}

function normalizeStr(val = '') {
  return String(val || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function extractQualifiers(text = '') {
  const norm = ` ${normalizeStr(text)} `;
  const found = new Set();
  for (const q of FLANKER_QUALIFIERS) {
    const nq = normalizeStr(q);
    if (norm.includes(` ${nq} `)) {
      found.add(nq);
    }
  }
  return found;
}

/**
 * Validates that target perfume identity matches confirmation inputs and candidate naming.
 */
export function validateExactIdentity(perfumeDoc, payload = {}) {
  const confirmedBrand = String(payload.confirmedBrand ?? payload.brand ?? '').trim();
  const confirmedName = String(payload.confirmedName ?? payload.name ?? '').trim();

  if (!confirmedBrand || !confirmedName) {
    throw createHttpError(
      400,
      'Exact product identity confirmation (confirmedBrand & confirmedName) is required before curating.'
    );
  }

  if (
    normalizeStr(confirmedBrand) !== normalizeStr(perfumeDoc.brand) ||
    confirmedBrand.toLowerCase() !== String(perfumeDoc.brand || '').trim().toLowerCase()
  ) {
    throw createHttpError(
      400,
      `Brand mismatch: expected "${perfumeDoc.brand}", received "${confirmedBrand}".`
    );
  }

  if (
    normalizeStr(confirmedName) !== normalizeStr(perfumeDoc.name) ||
    confirmedName.toLowerCase() !== String(perfumeDoc.name || '').trim().toLowerCase()
  ) {
    throw createHttpError(
      400,
      `Perfume name mismatch: expected exact perfume "${perfumeDoc.name}", received "${confirmedName}". Separate flankers cannot be substituted.`
    );
  }

  const candidateLabel = [
    payload.candidateTitle || '',
    payload.imageSourcePageUrl || '',
    payload.fileName || '',
  ]
    .filter(Boolean)
    .join(' ');

  if (candidateLabel.trim()) {
    const targetQuals = extractQualifiers(perfumeDoc.name);
    const candidateQuals = extractQualifiers(candidateLabel);

    for (const cq of candidateQuals) {
      if (!targetQuals.has(cq)) {
        throw createHttpError(
          400,
          `Exact flanker identity mismatch: candidate includes qualifier "${cq}" which is not part of "${perfumeDoc.brand} ${perfumeDoc.name}".`
        );
      }
    }

    for (const tq of targetQuals) {
      if (DISTINCT_SUBLINE_TOKENS.includes(tq) && !candidateQuals.has(tq)) {
        // Only reject when candidate clearly names a perfume/brand title missing the distinct subline token
        const normNameHead = normalizeStr(perfumeDoc.name.split(' ')[0]);
        if (normNameHead && normalizeStr(candidateLabel).includes(normNameHead)) {
          throw createHttpError(
            400,
            `Exact flanker identity mismatch: target "${perfumeDoc.name}" requires qualifier "${tq}", which is missing in candidate title "${candidateLabel}".`
          );
        }
      }
    }
  }

  return {
    verifiedIdentity: true,
    brand: perfumeDoc.brand,
    name: perfumeDoc.name,
  };
}

/**
 * Validates source, license, attribution, and external URL safety constraints.
 */
export function validateSourceAndLicense(payload = {}) {
  const imageSource = String(payload.imageSource || '').trim().toUpperCase();
  const imageLicense = String(payload.imageLicense || '').trim().toUpperCase();
  const imageAttribution = String(payload.imageAttribution || '').trim();
  const imageSourceUrl = String(payload.imageSourceUrl || '').trim();
  const imageSourcePageUrl = String(payload.imageSourcePageUrl || '').trim();

  if (!IMAGE_SOURCES.includes(imageSource) || !APPROVED_SOURCES.includes(imageSource)) {
    throw createHttpError(
      400,
      `Invalid imageSource "${payload.imageSource}". Approved sources must be one of: ${APPROVED_SOURCES.join(', ')}.`
    );
  }

  if (!IMAGE_LICENSES.includes(imageLicense)) {
    throw createHttpError(400, `Unknown or disallowed imageLicense "${payload.imageLicense}".`);
  }

  if (['NONE', 'UNVERIFIED_EXTERNAL'].includes(imageLicense)) {
    throw createHttpError(
      400,
      `License "${imageLicense}" cannot be promoted to VERIFIED.`
    );
  }

  // Reject any URL pointing to Fragrantica CDN or pages
  for (const checkUrl of [imageSourceUrl, imageSourcePageUrl]) {
    if (!checkUrl) continue;
    let parsed;
    try {
      parsed = new URL(checkUrl);
    } catch {
      throw createHttpError(400, `Invalid URL format: "${checkUrl}"`);
    }
    if (!['https:', 'http:'].includes(parsed.protocol)) {
      throw createHttpError(400, `Only HTTP/HTTPS URLs are permitted: "${checkUrl}"`);
    }
    if (FORBIDDEN_HOST_RE.test(parsed.hostname)) {
      throw createHttpError(
        400,
        'Fragrantica / fimgs.net URLs are strictly prohibited as verified curation sources.'
      );
    }
  }

  if (!imageSourceUrl) {
    throw createHttpError(400, 'imageSourceUrl (source URL / official asset origin) is required before approval.');
  }

  if (imageSource === 'WIKIMEDIA_COMMONS') {
    if (!WIKIMEDIA_ALLOWED_LICENSES.includes(imageLicense)) {
      throw createHttpError(
        400,
        `License "${imageLicense}" is not permitted for Wikimedia Commons verified images.`
      );
    }
    if (!imageSourcePageUrl) {
      throw createHttpError(
        400,
        'imageSourcePageUrl (Wikimedia Commons file page) is required for Wikimedia candidates.'
      );
    }
    if (payload.rawLicenseName || payload.rawLicenseText) {
      const evalResult = evaluateWikimediaLicense({
        LicenseShortName: { value: payload.rawLicenseName || '' },
        UsageTerms: { value: payload.rawLicenseText || '' },
        LicenseUrl: { value: payload.licenseUrl || '' },
        Artist: { value: imageAttribution || 'Contributor' },
      });
      if (!evalResult.allowed) {
        throw createHttpError(400, evalResult.rejectionReason || 'Wikimedia license ineligible for approval.');
      }
    }
  } else {
    if (!COMMERCIAL_ALLOWED_LICENSES.includes(imageLicense)) {
      throw createHttpError(
        400,
        `Source ${imageSource} requires BRAND_AUTHORIZED or COMMERCIAL_LICENSE (got "${imageLicense}").`
      );
    }
  }

  if (ATTRIBUTION_REQUIRED_LICENSES.includes(imageLicense) && !imageAttribution) {
    throw createHttpError(
      400,
      `Attribution text (imageAttribution) is mandatory for ${imageLicense} licensed images.`
    );
  }

  return {
    imageSource,
    imageLicense,
    imageAttribution: imageAttribution || null,
    imageSourceUrl,
    imageSourcePageUrl: imageSourcePageUrl || null,
  };
}

/**
 * Parses multipart/form-data requests natively in Node 20+ without external multer packages,
 * while passing JSON requests through unchanged.
 */
export async function parseMultipartUploadIfPresent(req) {
  const ct = String(req.headers['content-type'] || '');
  if (!ct.toLowerCase().includes('multipart/form-data')) {
    return { body: req.body || {}, uploadedFile: null };
  }

  const webRequest = new Request(`http://localhost${req.originalUrl || '/upload'}`, {
    method: req.method,
    headers: req.headers,
    body: Readable.toWeb(req),
    duplex: 'half',
  });

  const form = await webRequest.formData();
  const fields = {};
  let uploadedFile = null;

  for (const [key, val] of form.entries()) {
    if (val && typeof val === 'object' && typeof val.arrayBuffer === 'function') {
      const arrBuf = await val.arrayBuffer();
      uploadedFile = {
        buffer: Buffer.from(arrBuf),
        mimeType: val.type || null,
        fileName: val.name || 'upload',
      };
    } else {
      fields[key] = String(val);
    }
  }

  return { body: fields, uploadedFile };
}

function decodeBase64Image(rawStr = '') {
  const cleaned = String(rawStr || '').trim();
  const dataUrlMatch = cleaned.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (dataUrlMatch) {
    return {
      declaredMime: dataUrlMatch[1].toLowerCase(),
      buffer: Buffer.from(dataUrlMatch[2], 'base64'),
    };
  }
  return {
    declaredMime: null,
    buffer: Buffer.from(cleaned, 'base64'),
  };
}

/**
 * Resolves raw buffer either from admin file upload (multipart/base64) or verified Wikimedia asset download.
 */
async function resolveAndValidateBinary(payload, uploadedFile, source) {
  if (uploadedFile && Buffer.isBuffer(uploadedFile.buffer)) {
    const check = validateImageBuffer(uploadedFile.buffer, uploadedFile.mimeType);
    if (!check.valid) throw createHttpError(400, check.message);
    return { buffer: uploadedFile.buffer, ...check };
  }

  if (payload.imageBase64) {
    const { declaredMime, buffer } = decodeBase64Image(payload.imageBase64);
    const check = validateImageBuffer(buffer, payload.mimeType || declaredMime);
    if (!check.valid) throw createHttpError(400, check.message);
    return { buffer, ...check };
  }

  if (source === 'WIKIMEDIA_COMMONS' && payload.imageSourceUrl) {
    return downloadAndVerifyAuthorizedImageUrl(payload.imageSourceUrl, {
      expectedSource: 'WIKIMEDIA_COMMONS',
    });
  }

  throw createHttpError(
    400,
    'An uploaded JPEG/PNG/WebP image file (or approved Wikimedia image asset) is required for approval.'
  );
}

/**
 * Main admin curation handler for PREVIEW, APPROVE, REJECT, and REMOVE_VERIFIED_IMAGE.
 */
export async function processPerfumeImageCuration({ perfumeDoc, payload, uploadedFile, adminUser }) {
  const action = String(payload.action || '').trim().toUpperCase();
  const validActions = ['PREVIEW', 'APPROVE', 'REJECT', 'REMOVE_VERIFIED_IMAGE'];

  if (!validActions.includes(action)) {
    throw createHttpError(
      400,
      `Invalid curation action "${payload.action}". Allowed actions: ${validActions.join(', ')}.`
    );
  }

  const actor = String(adminUser?.email || adminUser?.name || adminUser?.sub || 'admin').trim();

  if (action === 'PREVIEW') {
    const identity = validateExactIdentity(perfumeDoc, payload);
    const licenseInfo = validateSourceAndLicense(payload);
    let binaryMeta = null;
    let duplicateConflict = null;

    if (uploadedFile || payload.imageBase64) {
      const checked = await resolveAndValidateBinary(payload, uploadedFile, licenseInfo.imageSource);
      binaryMeta = {
        mimeType: checked.mimeType,
        width: checked.width,
        height: checked.height,
        checksum: checked.checksum,
        sizeBytes: checked.sizeBytes,
      };
      duplicateConflict = await Perfume.findOne({
        _id: { $ne: perfumeDoc._id },
        imageChecksum: checked.checksum,
        imageStatus: 'VERIFIED',
      })
        .select('_id brand name slug')
        .lean();
    }

    return {
      action: 'PREVIEW',
      eligible: !duplicateConflict,
      identity,
      governance: licenseInfo,
      binaryMeta,
      duplicateConflict,
      targetPerfume: {
        _id: perfumeDoc._id,
        brand: perfumeDoc.brand,
        name: perfumeDoc.name,
        gender: perfumeDoc.gender,
        year: perfumeDoc.year,
        fragranticaId: perfumeDoc.fragranticaId,
        fragranticaUrl: perfumeDoc.urls?.fragrantica || null,
        currentStatus: perfumeDoc.imageStatus || null,
        legacyPrimary: perfumeDoc.images?.legacyPrimary || null,
      },
    };
  }

  if (action === 'APPROVE') {
    validateExactIdentity(perfumeDoc, payload);
    const gov = validateSourceAndLicense(payload);
    const binary = await resolveAndValidateBinary(payload, uploadedFile, gov.imageSource);

    const duplicate = await Perfume.findOne({
      _id: { $ne: perfumeDoc._id },
      imageChecksum: binary.checksum,
      imageStatus: 'VERIFIED',
    })
      .select('_id brand name slug')
      .lean();

    if (duplicate) {
      throw createHttpError(
        409,
        `Duplicate checksum detected: this exact image is already approved on "${duplicate.brand} - ${duplicate.name}" (${duplicate.slug}).`
      );
    }

    // Preserve pre-existing legacy external URL safely before switching primary
    if (
      !perfumeDoc.images?.legacyPrimary &&
      perfumeDoc.images?.primary &&
      perfumeDoc.imageStatus !== 'VERIFIED' &&
      (perfumeDoc.imageSource === 'EXISTING_DATASET' || /fimgs\.net|fragrantica/i.test(perfumeDoc.images.primary))
    ) {
      perfumeDoc.images.legacyPrimary = perfumeDoc.images.primary;
    }

    // Archive existing VERIFIED record into history before replacing (never destroy old asset immediately)
    if (perfumeDoc.imageStatus === 'VERIFIED' && perfumeDoc.images?.primary) {
      perfumeDoc.imageHistory = perfumeDoc.imageHistory || [];
      perfumeDoc.imageHistory.push({
        action: 'REPLACED_VERIFIED_IMAGE',
        status: perfumeDoc.imageStatus,
        imageUrl: perfumeDoc.images.primary,
        legacyUrl: perfumeDoc.images.legacyPrimary || null,
        source: perfumeDoc.imageSource || null,
        license: perfumeDoc.imageLicense || null,
        attribution: perfumeDoc.imageAttribution || null,
        sourceUrl: perfumeDoc.imageSourceUrl || null,
        sourcePageUrl: perfumeDoc.imageSourcePageUrl || null,
        checksum: perfumeDoc.imageChecksum || null,
        width: perfumeDoc.imageWidth || null,
        height: perfumeDoc.imageHeight || null,
        storageKey: perfumeDoc.images.storageKey || null,
        notes: 'Replaced by new admin-approved image',
        actor,
        timestamp: new Date(),
      });
    }

    const stored = await imageStorageService.uploadImage({
      buffer: binary.buffer,
      mimeType: binary.mimeType,
      perfumeSlugOrId: perfumeDoc.slug || perfumeDoc._id.toString(),
      checksum: binary.checksum,
    });

    const now = new Date();
    perfumeDoc.images.primary = stored.publicUrl;
    perfumeDoc.images.storageKey = stored.storageKey;
    perfumeDoc.imageStatus = 'VERIFIED';
    perfumeDoc.imageSource = gov.imageSource;
    perfumeDoc.imageLicense = gov.imageLicense;
    perfumeDoc.imageAttribution = gov.imageAttribution;
    perfumeDoc.imageSourceUrl = gov.imageSourceUrl;
    perfumeDoc.imageSourcePageUrl = gov.imageSourcePageUrl;
    perfumeDoc.imageChecksum = binary.checksum;
    perfumeDoc.imageWidth = binary.width;
    perfumeDoc.imageHeight = binary.height;
    perfumeDoc.imageFetchedAt = now;
    perfumeDoc.imageApprovedAt = now;
    perfumeDoc.imageApprovedBy = actor;
    perfumeDoc.imageNotes = payload.notes ? String(payload.notes).trim() : null;

    perfumeDoc.imageHistory = perfumeDoc.imageHistory || [];
    perfumeDoc.imageHistory.push({
      action: 'APPROVE',
      status: 'VERIFIED',
      imageUrl: stored.publicUrl,
      legacyUrl: perfumeDoc.images.legacyPrimary || null,
      source: gov.imageSource,
      license: gov.imageLicense,
      attribution: gov.imageAttribution,
      sourceUrl: gov.imageSourceUrl,
      sourcePageUrl: gov.imageSourcePageUrl,
      checksum: binary.checksum,
      width: binary.width,
      height: binary.height,
      storageKey: stored.storageKey,
      notes: perfumeDoc.imageNotes,
      actor,
      timestamp: now,
    });

    await perfumeDoc.save();
    return { action: 'APPROVE', perfume: perfumeDoc.toObject() };
  }

  if (action === 'REJECT') {
    const notes = payload.notes ? String(payload.notes).trim() : 'Rejected by admin review';
    const rejectCandidateOnly = payload.rejectScope === 'CANDIDATE';

    // Preserve legacy URL before marking REJECTED
    if (
      !perfumeDoc.images?.legacyPrimary &&
      perfumeDoc.images?.primary &&
      perfumeDoc.imageStatus !== 'VERIFIED' &&
      (perfumeDoc.imageSource === 'EXISTING_DATASET' || /fimgs\.net|fragrantica/i.test(perfumeDoc.images.primary))
    ) {
      perfumeDoc.images.legacyPrimary = perfumeDoc.images.primary;
    }

    perfumeDoc.imageHistory = perfumeDoc.imageHistory || [];
    perfumeDoc.imageHistory.push({
      action: 'REJECT',
      status: rejectCandidateOnly ? perfumeDoc.imageStatus : 'REJECTED',
      imageUrl: payload.imageSourceUrl || perfumeDoc.images?.primary || null,
      legacyUrl: perfumeDoc.images?.legacyPrimary || null,
      source: payload.imageSource || perfumeDoc.imageSource || null,
      license: payload.imageLicense || perfumeDoc.imageLicense || null,
      sourceUrl: payload.imageSourceUrl || null,
      sourcePageUrl: payload.imageSourcePageUrl || null,
      notes,
      actor,
      timestamp: new Date(),
    });

    if (!rejectCandidateOnly) {
      perfumeDoc.imageStatus = 'REJECTED';
      perfumeDoc.imageNotes = notes;
    }

    await perfumeDoc.save();
    return { action: 'REJECT', perfume: perfumeDoc.toObject() };
  }

  // action === 'REMOVE_VERIFIED_IMAGE'
  if (perfumeDoc.imageStatus === 'VERIFIED') {
    perfumeDoc.imageHistory = perfumeDoc.imageHistory || [];
    perfumeDoc.imageHistory.push({
      action: 'REMOVE_VERIFIED_IMAGE',
      status: perfumeDoc.imageStatus,
      imageUrl: perfumeDoc.images?.primary || null,
      legacyUrl: perfumeDoc.images?.legacyPrimary || null,
      source: perfumeDoc.imageSource || null,
      license: perfumeDoc.imageLicense || null,
      attribution: perfumeDoc.imageAttribution || null,
      sourceUrl: perfumeDoc.imageSourceUrl || null,
      sourcePageUrl: perfumeDoc.imageSourcePageUrl || null,
      checksum: perfumeDoc.imageChecksum || null,
      width: perfumeDoc.imageWidth || null,
      height: perfumeDoc.imageHeight || null,
      storageKey: perfumeDoc.images?.storageKey || null,
      notes: payload.notes ? String(payload.notes).trim() : 'Verified image removed by admin',
      actor,
      timestamp: new Date(),
    });
  }

  const hasLegacy =
    typeof perfumeDoc.images?.legacyPrimary === 'string' &&
    perfumeDoc.images.legacyPrimary.trim().length > 0;

  if (hasLegacy) {
    perfumeDoc.images.primary = perfumeDoc.images.legacyPrimary;
    perfumeDoc.imageStatus = 'UNVERIFIED_LEGACY';
    perfumeDoc.imageSource = 'EXISTING_DATASET';
    perfumeDoc.imageLicense = 'UNVERIFIED_EXTERNAL';
  } else {
    perfumeDoc.images.primary = null;
    perfumeDoc.imageStatus = 'PLACEHOLDER';
    perfumeDoc.imageSource = 'NONE';
    perfumeDoc.imageLicense = 'NONE';
  }

  perfumeDoc.images.storageKey = null;
  perfumeDoc.imageAttribution = null;
  perfumeDoc.imageSourceUrl = null;
  perfumeDoc.imageSourcePageUrl = null;
  perfumeDoc.imageChecksum = null;
  perfumeDoc.imageWidth = null;
  perfumeDoc.imageHeight = null;
  perfumeDoc.imageFetchedAt = null;
  perfumeDoc.imageApprovedAt = null;
  perfumeDoc.imageApprovedBy = null;
  perfumeDoc.imageNotes = payload.notes ? String(payload.notes).trim() : null;

  await perfumeDoc.save();
  return { action: 'REMOVE_VERIFIED_IMAGE', perfume: perfumeDoc.toObject() };
}
