import mongoose from 'mongoose';

const PerfumeSourceSchema = new mongoose.Schema({
  sourceFile: { type: String, required: true },
  sourceId: { type: String, default: null },
  sourceUrl: { type: String, default: null },
  importedAt: { type: Date, default: Date.now },
  rawData: { type: mongoose.Schema.Types.Mixed, default: null }
}, { _id: false });

const AccordItemSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  score: { type: Number, default: null }
}, { _id: false });

export const IMAGE_SOURCES = [
  'EXISTING_DATASET',
  'BRAND_OFFICIAL',
  'LICENSED_PARTNER',
  'WIKIMEDIA_COMMONS',
  'NONE',
];

export const IMAGE_LICENSES = [
  'UNVERIFIED_EXTERNAL',
  'BRAND_AUTHORIZED',
  'COMMERCIAL_LICENSE',
  'CC0',
  'PUBLIC_DOMAIN',
  'CC_BY',
  'CC_BY_4_0',
  'CC_BY_SA',
  'CC_BY_SA_4_0',
  'NONE',
];

export const IMAGE_STATUSES = [
  'VERIFIED',
  'UNVERIFIED_LEGACY',
  'BROKEN',
  'REJECTED',
  'PLACEHOLDER',
];

const ImageHistoryItemSchema = new mongoose.Schema({
  action: { type: String, required: true },
  status: { type: String, default: null },
  imageUrl: { type: String, default: null },
  legacyUrl: { type: String, default: null },
  source: { type: String, default: null },
  license: { type: String, default: null },
  attribution: { type: String, default: null },
  sourceUrl: { type: String, default: null },
  sourcePageUrl: { type: String, default: null },
  checksum: { type: String, default: null },
  width: { type: Number, default: null },
  height: { type: Number, default: null },
  storageKey: { type: String, default: null },
  notes: { type: String, default: null },
  actor: { type: String, default: null },
  timestamp: { type: Date, default: Date.now },
}, { _id: false });

const PerfumeSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, index: true },
  brand: { type: String, required: true, trim: true, index: true },
  normalizedName: { type: String, required: true, trim: true, index: true },
  normalizedBrand: { type: String, required: true, trim: true, index: true },
  slug: { type: String, required: true, index: true },
  fragranticaId: { type: String, sparse: true, index: true, default: null },
  gender: {
    type: String,
    enum: ['Men', 'Women', 'Unisex', 'Other'],
    default: 'Unisex',
    index: true
  },
  year: { type: Number, default: null, index: true },
  rating: {
    value: { type: Number, default: null },
    count: { type: Number, default: null }
  },
  reviewsCount: { type: Number, default: null },
  type: { type: String, default: null, trim: true },
  category: { type: String, default: null, trim: true },
  family: { type: String, default: null, trim: true },
  longevity: { type: String, default: null, trim: true },
  sillage: { type: String, default: null, trim: true },
  targetAudience: { type: String, default: null, trim: true },
  country: { type: String, default: null, trim: true },
  collectionName: { type: String, default: null, trim: true },
  images: {
    primary: { type: String, default: null },
    thumbnail: { type: String, default: null },
    legacyPrimary: { type: String, default: null },
    storageKey: { type: String, default: null },
    gallery: [{ type: String }]
  },
  imageSource: {
    type: String,
    enum: IMAGE_SOURCES,
    index: true
  },
  imageLicense: {
    type: String,
    enum: IMAGE_LICENSES
  },
  imageAttribution: { type: String, default: null, trim: true },
  imageSourceUrl: { type: String, default: null, trim: true },
  imageSourcePageUrl: { type: String, default: null, trim: true },
  imageFetchedAt: { type: Date, default: null },
  imageApprovedAt: { type: Date, default: null },
  imageApprovedBy: { type: String, default: null, trim: true },
  imageStatus: {
    type: String,
    enum: IMAGE_STATUSES,
    index: true
  },
  imageChecksum: { type: String, default: null, index: true, trim: true },
  imageWidth: { type: Number, default: null },
  imageHeight: { type: Number, default: null },
  imageNotes: { type: String, default: null, trim: true },
  imageHistory: [ImageHistoryItemSchema],
  urls: {
    fragrantica: { type: String, default: null },
    source: { type: String, default: null }
  },
  perfumers: [{ type: String, trim: true }],
  accords: [AccordItemSchema],
  notes: {
    top: [{ type: String, trim: true }],
    middle: [{ type: String, trim: true }],
    base: [{ type: String, trim: true }],
    all: [{ type: String, trim: true, index: true }]
  },
  description: { type: String, default: null },
  sources: [PerfumeSourceSchema],
  metadata: {
    mergeCount: { type: Number, default: 1 },
    sourceCount: { type: Number, default: 1 },
    dedupeKey: { type: String, index: true }
  }
}, {
  timestamps: true,
  collection: 'perfumes'
});

// Compound and search indexes
PerfumeSchema.index({ normalizedBrand: 1, normalizedName: 1 });
PerfumeSchema.index({ brand: 1, name: 1 });
PerfumeSchema.index({ 'rating.value': -1 });
PerfumeSchema.index({ 'rating.count': -1 });
PerfumeSchema.index({ 'rating.count': -1, 'rating.value': -1 });
PerfumeSchema.index({ 'rating.value': -1, 'rating.count': -1 });
PerfumeSchema.index({ 'rating.value': 1, 'rating.count': -1 });
PerfumeSchema.index({ year: -1 });
PerfumeSchema.index({ year: -1, 'rating.value': -1 });
PerfumeSchema.index({ year: 1, 'rating.value': -1 });
PerfumeSchema.index({ 'accords.name': 1 });
PerfumeSchema.index({ gender: 1, 'rating.value': -1 });
PerfumeSchema.index({ brand: 1, 'rating.value': -1 });
PerfumeSchema.index(
  {
    name: 'text',
    brand: 'text',
    'notes.all': 'text',
    'accords.name': 'text'
  },
  {
    weights: {
      name: 10,
      brand: 8,
      'accords.name': 3,
      'notes.all': 2
    },
    name: 'perfumes_text_search'
  }
);

export default mongoose.models.Perfume || mongoose.model('Perfume', PerfumeSchema);
