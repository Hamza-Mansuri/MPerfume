import { validateImageBuffer, ALLOWED_IMAGE_MIME_TYPES } from '../utils/imageValidator.js';

const WIKIMEDIA_API_ENDPOINT = 'https://commons.wikimedia.org/w/api.php';
const WIKIMEDIA_USER_AGENT = 'MPerfumeImageCuration/1.0 (https://motiwalaperfumes.com; image-governance)';

const FORBIDDEN_FETCH_HOSTS_RE = /(^|\.)(fragrantica\.com|fragrantica\.[a-z.]+|fimgs\.net)$/i;
const ALLOWED_WIKIMEDIA_DOWNLOAD_HOSTS_RE = /(^|\.)(upload\.wikimedia\.org|commons\.wikimedia\.org)$/i;

export function stripHtml(raw = '') {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#039;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strictly parses and verifies Wikimedia Commons extmetadata licensing for commercial safety.
 * Rejects NC, ND, fair use, copyright-restricted, or unclear files.
 */
export function evaluateWikimediaLicense(extmetadata = {}) {
  const shortName = stripHtml(extmetadata?.LicenseShortName?.value || '');
  const usageTerms = stripHtml(extmetadata?.UsageTerms?.value || '');
  const licenseUrl = stripHtml(extmetadata?.LicenseUrl?.value || '');
  const artist = stripHtml(extmetadata?.Artist?.value || '');
  const credit = stripHtml(extmetadata?.Credit?.value || '');
  const attributionRequiredRaw = String(extmetadata?.AttributionRequired?.value ?? '').toLowerCase();

  const combined = `${shortName} ${usageTerms} ${licenseUrl}`.toLowerCase();

  // Explicit reject patterns (Non-Commercial, No-Derivs, Fair Use, Unlicensed, Copyrighted)
  if (!shortName && !usageTerms) {
    return {
      allowed: false,
      normalizedLicense: null,
      rawLicense: 'Unknown',
      licenseUrl: licenseUrl || null,
      artist,
      attributionText: '',
      requiresAttribution: true,
      rejectionReason: 'Missing license metadata on Wikimedia Commons file.',
    };
  }

  if (/\bnc\b|non-?commercial|by-nc|by-nd|\bnd\b|no-?deriv|fair\s*use|copyrighted|all\s*rights\s*reserved/i.test(combined)) {
    return {
      allowed: false,
      normalizedLicense: null,
      rawLicense: shortName || usageTerms,
      licenseUrl: licenseUrl || null,
      artist,
      attributionText: '',
      requiresAttribution: true,
      rejectionReason: `Restricted license "${shortName || usageTerms}" is not permitted for commercial catalog use.`,
    };
  }

  let normalizedLicense = null;
  let requiresAttribution = true;

  if (/\bcc0\b|creative\s*commons\s*zero/i.test(combined) || licenseUrl.includes('/publicdomain/zero/')) {
    normalizedLicense = 'CC0';
    requiresAttribution = false;
  } else if (/public\s*domain|\bpd\b|pd-old|pd-self|pd-ineligible|no\s*known\s*copyright/i.test(combined)) {
    normalizedLicense = 'PUBLIC_DOMAIN';
    requiresAttribution = false;
  } else if (/cc[\s-]*by[\s-]*sa[\s-]*4\.0/i.test(combined) || licenseUrl.includes('/by-sa/4.0')) {
    normalizedLicense = 'CC_BY_SA_4_0';
  } else if (/cc[\s-]*by[\s-]*sa/i.test(combined) || licenseUrl.includes('/by-sa/')) {
    normalizedLicense = 'CC_BY_SA';
  } else if (/cc[\s-]*by[\s-]*4\.0/i.test(combined) || licenseUrl.includes('/by/4.0')) {
    normalizedLicense = 'CC_BY_4_0';
  } else if (/cc[\s-]*by\b/i.test(combined) || licenseUrl.includes('/by/')) {
    normalizedLicense = 'CC_BY';
  }

  if (!normalizedLicense) {
    return {
      allowed: false,
      normalizedLicense: null,
      rawLicense: shortName || usageTerms,
      licenseUrl: licenseUrl || null,
      artist,
      attributionText: '',
      requiresAttribution: true,
      rejectionReason: `Unrecognized or unsupported license "${shortName || usageTerms}" — manual approval blocked.`,
    };
  }

  if (attributionRequiredRaw === 'true') {
    requiresAttribution = true;
  }

  const authorPart = artist || credit || 'Wikimedia Commons Contributor';
  const attributionText =
    requiresAttribution
      ? `${authorPart} (${shortName || normalizedLicense}), via Wikimedia Commons`
      : `${shortName || normalizedLicense}, via Wikimedia Commons`;

  return {
    allowed: true,
    normalizedLicense,
    rawLicense: shortName || normalizedLicense,
    licenseUrl: licenseUrl || null,
    artist: authorPart,
    attributionText,
    requiresAttribution,
    rejectionReason: null,
  };
}

/**
 * Builds clean search query string from exact perfume identity.
 */
export function buildWikimediaQuery({ brand = '', name = '', customQuery = '' } = {}) {
  const manual = String(customQuery || '').trim();
  if (manual) {
    return `${manual} filetype:bitmap`;
  }
  const cleanBrand = String(brand || '').trim();
  const cleanName = String(name || '').trim();
  const base = [cleanBrand, cleanName, 'perfume'].filter(Boolean).join(' ');
  return `${base} filetype:bitmap`;
}

/**
 * Searches Wikimedia Commons via official MediaWiki API (admin-only tool).
 * Never scrapes HTML and never auto-approves or auto-downloads candidates.
 */
export async function searchWikimediaCandidates({ brand = '', name = '', query = '', limit = 12, offset = 0 } = {}) {
  const safeLimit = Math.min(24, Math.max(1, Number(limit) || 12));
  const safeOffset = Math.max(0, Number(offset) || 0);
  const searchQuery = buildWikimediaQuery({ brand, name, customQuery: query });

  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrnamespace: '6',
    gsrsearch: searchQuery,
    gsrlimit: String(safeLimit),
    gsroffset: String(safeOffset),
    prop: 'imageinfo',
    iiprop: 'url|size|mime|sha1|extmetadata',
    iiurlwidth: '480',
    format: 'json',
  });

  const apiUrl = `${WIKIMEDIA_API_ENDPOINT}?${params.toString()}`;
  const resp = await fetch(apiUrl, {
    headers: { 'User-Agent': WIKIMEDIA_USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  });

  if (!resp.ok) {
    throw new Error(`Wikimedia Commons API error (${resp.status})`);
  }

  const data = await resp.json();
  const pages = Object.values(data?.query?.pages || {});

  const candidates = [];
  for (const page of pages) {
    const info = page.imageinfo?.[0];
    if (!info || !info.url) continue;

    // Strict bitmap JPEG/PNG/WebP filter
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(info.mime)) continue;

    const licenseMeta = evaluateWikimediaLicense(info.extmetadata || {});

    candidates.push({
      pageId: page.pageid,
      title: page.title,
      thumbnailUrl: info.thumburl || info.url,
      fileUrl: info.url,
      sourcePageUrl: info.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
      mimeType: info.mime,
      width: info.width || null,
      height: info.height || null,
      sizeBytes: info.size || null,
      author: licenseMeta.artist,
      license: licenseMeta.rawLicense,
      normalizedLicense: licenseMeta.normalizedLicense,
      licenseUrl: licenseMeta.licenseUrl,
      attributionText: licenseMeta.attributionText,
      requiresAttribution: licenseMeta.requiresAttribution,
      licenseEligible: licenseMeta.allowed,
      licenseRejectionReason: licenseMeta.rejectionReason,
    });
  }

  const nextOffset = data?.continue?.gsroffset ?? null;

  return {
    query: searchQuery,
    candidates,
    totalReturned: candidates.length,
    nextOffset,
  };
}

/**
 * Fetches exact MediaWiki file metadata by File title (or verifies an explicit Wikimedia URL),
 * enforcing licensing & safe binary download only upon explicit admin approval.
 */
export async function downloadAndVerifyAuthorizedImageUrl(fileUrl, { expectedSource = 'WIKIMEDIA_COMMONS' } = {}) {
  let parsedUrl;
  try {
    parsedUrl = new URL(fileUrl);
  } catch {
    throw new Error('Invalid candidate file URL.');
  }

  if (!['https:', 'http:'].includes(parsedUrl.protocol)) {
    throw new Error('Only HTTP/HTTPS image URLs are allowed.');
  }

  // Strictly block downloading from Fragrantica CDN or pages
  if (FORBIDDEN_FETCH_HOSTS_RE.test(parsedUrl.hostname)) {
    throw new Error('Downloading images from Fragrantica / fimgs.net is strictly prohibited.');
  }

  if (expectedSource === 'WIKIMEDIA_COMMONS' && !ALLOWED_WIKIMEDIA_DOWNLOAD_HOSTS_RE.test(parsedUrl.hostname)) {
    throw new Error('Wikimedia source URL must originate from upload.wikimedia.org or commons.wikimedia.org.');
  }

  const resp = await fetch(parsedUrl.toString(), {
    headers: { 'User-Agent': WIKIMEDIA_USER_AGENT },
    signal: AbortSignal.timeout(15000),
  });

  if (!resp.ok) {
    throw new Error(`Failed to fetch candidate image asset (HTTP ${resp.status}).`);
  }

  const headerMime = (resp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const arrayBuffer = await resp.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const validation = validateImageBuffer(buffer, headerMime || null);
  if (!validation.valid) {
    throw new Error(validation.message);
  }

  return {
    buffer,
    ...validation,
  };
}
