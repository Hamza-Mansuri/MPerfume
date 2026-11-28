export const IMAGE_SOURCE_LABELS = {
  EXISTING_DATASET: 'Existing dataset',
  BRAND_OFFICIAL: 'Official brand',
  LICENSED_PARTNER: 'Licensed partner',
  WIKIMEDIA_COMMONS: 'Wikimedia Commons',
  NONE: 'Neutral presentation',
};

export const IMAGE_STATUS_LABELS = {
  VERIFIED: 'VERIFIED',
  UNVERIFIED_LEGACY: 'UNVERIFIED LEGACY',
  BROKEN: 'BROKEN',
  REJECTED: 'REJECTED',
  PLACEHOLDER: 'PLACEHOLDER',
};

export const IMAGE_LICENSE_LABELS = {
  UNVERIFIED_EXTERNAL: 'Unverified External',
  BRAND_AUTHORIZED: 'Brand Authorized',
  COMMERCIAL_LICENSE: 'Commercial License',
  CC0: 'CC0 Public Domain',
  PUBLIC_DOMAIN: 'Public Domain',
  CC_BY: 'CC BY',
  CC_BY_4_0: 'CC BY 4.0',
  CC_BY_SA: 'CC BY-SA',
  CC_BY_SA_4_0: 'CC BY-SA 4.0',
  NONE: 'None',
};

export const CONCEPTUAL_IMAGE_PRIORITY = [
  { rank: 1, key: 'BRAND_OFFICIAL', label: 'Official Brand / Manufacturer' },
  { rank: 2, key: 'LICENSED_PARTNER', label: 'Licensed Distributor / Partner' },
  { rank: 3, key: 'WIKIMEDIA_COMMONS', label: 'Wikimedia Commons (Verified Open License)' },
  { rank: 4, key: 'EXISTING_DATASET', label: 'Existing Dataset (Unverified Legacy)' },
  { rank: 5, key: 'NONE', label: 'MPerfume Neutral Placeholder' },
];

export function formatImageSourceLabel(source) {
  return IMAGE_SOURCE_LABELS[source] || 'Existing dataset';
}

export function formatImageStatusLabel(status) {
  return IMAGE_STATUS_LABELS[status] || status || 'UNVERIFIED LEGACY';
}

export function formatImageLicenseLabel(license) {
  return IMAGE_LICENSE_LABELS[license] || 'Unverified External';
}

/**
 * Central perfume image resolver.
 * Priority:
 *   1. Explicitly verified image
 *   2. Existing legacy image (unless marked BROKEN / REJECTED / PLACEHOLDER)
 *   3. Neutral MPerfume placeholder (never substitutes another perfume or flanker)
 */
export function resolvePerfumeImage(perfume) {
  if (!perfume) {
    return {
      url: null,
      rawUrl: null,
      isPlaceholder: true,
      tier: 'PLACEHOLDER',
      imageStatus: 'PLACEHOLDER',
      imageSource: 'NONE',
      imageLicense: 'NONE',
      imageAttribution: null,
      imageFetchedAt: null,
      isLegacyExternal: false,
      canReportBroken: false,
    };
  }

  const rawPrimary = typeof perfume.images?.primary === 'string' ? perfume.images.primary.trim() : '';
  const rawFlat = typeof perfume.image === 'string' ? perfume.image.trim() : '';
  const rawThumb = typeof perfume.images?.thumbnail === 'string' ? perfume.images.thumbnail.trim() : '';
  const candidateUrl = rawPrimary || rawFlat || rawThumb || null;

  const status = perfume.imageStatus || null;
  const source = perfume.imageSource || null;
  const license = perfume.imageLicense || null;
  const commonMeta = {
    imageAttribution: perfume.imageAttribution || null,
    imageSourceUrl: perfume.imageSourceUrl || null,
    imageSourcePageUrl: perfume.imageSourcePageUrl || null,
    imageFetchedAt: perfume.imageFetchedAt || null,
    imageApprovedAt: perfume.imageApprovedAt || null,
    imageApprovedBy: perfume.imageApprovedBy || null,
    imageChecksum: perfume.imageChecksum || null,
    imageWidth: perfume.imageWidth || null,
    imageHeight: perfume.imageHeight || null,
    legacyPrimary: perfume.images?.legacyPrimary || null,
  };

  // Never display broken, rejected, or placeholder images
  if (!candidateUrl || status === 'BROKEN' || status === 'REJECTED' || status === 'PLACEHOLDER') {
    return {
      url: null,
      rawUrl: candidateUrl,
      isPlaceholder: true,
      tier: 'PLACEHOLDER',
      imageStatus: status || 'PLACEHOLDER',
      imageSource: source || 'NONE',
      imageLicense: license || 'NONE',
      isLegacyExternal: false,
      canReportBroken: false,
      ...commonMeta,
    };
  }

  // Tier 1: Explicitly verified or curated non-dataset source
  const isCuratedSource = source && !['EXISTING_DATASET', 'NONE'].includes(source);
  if (status === 'VERIFIED' || isCuratedSource) {
    return {
      url: candidateUrl,
      rawUrl: candidateUrl,
      isPlaceholder: false,
      tier: 'VERIFIED',
      imageStatus: status || 'VERIFIED',
      imageSource: source || 'BRAND_OFFICIAL',
      imageLicense: license || 'BRAND_AUTHORIZED',
      isLegacyExternal: false,
      canReportBroken: false,
      ...commonMeta,
    };
  }

  // Tier 2: Existing unverified legacy external asset
  return {
    url: candidateUrl,
    rawUrl: candidateUrl,
    isPlaceholder: false,
    tier: 'LEGACY',
    imageStatus: status || 'UNVERIFIED_LEGACY',
    imageSource: source || 'EXISTING_DATASET',
    imageLicense: license || 'UNVERIFIED_EXTERNAL',
    isLegacyExternal: true,
    canReportBroken: true,
    ...commonMeta,
  };
}
