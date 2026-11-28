import mongoose from 'mongoose';

export const FRAGRANCE_SOURCE_TYPES = [
  'MOTIWALA_STORE',
  'GLOBAL_BENCHMARK',
  'FRAGRANTICA',
  'PRIVATE',
  'OTHER',
];

export const FRAGRANCE_VISIBILITY_MODES = ['INTERNAL_CONFIDENTIAL'];

/**
 * Normalize a fragrance name for gentle duplicate suggestions and lookup without
 * collapsing genuinely distinct proprietary names (e.g. "Oud Royal" vs "Oud Royale").
 */
export function normalizeFragranceName(name = '') {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

const FragranceNotesSchema = new mongoose.Schema(
  {
    top: { type: [String], default: [] },
    heart: { type: [String], default: [] },
    base: { type: [String], default: [] },
  },
  { _id: false }
);

/**
 * Confidential internal master record for fragrances used inside Motiwala formulations.
 * Never exposed on public storefront endpoints (/api/perfumes, /api/products, /api/recommendations).
 */
const FragranceIntelligenceSchema = new mongoose.Schema(
  {
    displayName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    normalizedName: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    internalCode: {
      type: String,
      trim: true,
      uppercase: true,
      unique: true,
      sparse: true,
    },
    sourceType: {
      type: String,
      enum: FRAGRANCE_SOURCE_TYPES,
      default: 'PRIVATE',
      index: true,
    },
    sourceOverride: {
      type: Boolean,
      default: false,
    },
    visibility: {
      type: String,
      enum: FRAGRANCE_VISIBILITY_MODES,
      default: 'INTERNAL_CONFIDENTIAL',
      index: true,
    },
    isPrivate: {
      type: Boolean,
      default: true,
      index: true,
    },
    linkedPerfumeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Perfume',
      default: null,
      index: true,
    },
    linkedStoreProductId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      default: null,
    },
    linkedStoreSlug: {
      type: String,
      trim: true,
      default: '',
    },
    linkedReferenceName: {
      type: String,
      trim: true,
      default: '',
    },
    linkedReferenceBrand: {
      type: String,
      trim: true,
      default: '',
    },
    notes: {
      type: FragranceNotesSchema,
      default: () => ({ top: [], heart: [], base: [] }),
    },
    accords: {
      type: [String],
      default: [],
    },
    genderTarget: {
      type: String,
      trim: true,
      default: 'Unisex',
    },
    recommendedFormats: {
      type: [String],
      default: [],
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    internalNotes: {
      type: String,
      trim: true,
      default: '',
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
    createdBy: {
      type: String,
      trim: true,
      default: 'Admin',
    },
    updatedBy: {
      type: String,
      trim: true,
      default: 'Admin',
    },
    isTestData: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'fragrance_intelligences',
  }
);

FragranceIntelligenceSchema.index({ normalizedName: 1, isArchived: 1 });
FragranceIntelligenceSchema.index({ sourceType: 1, isArchived: 1, updatedAt: -1 });
FragranceIntelligenceSchema.index({
  displayName: 'text',
  internalCode: 'text',
  linkedReferenceName: 'text',
  'notes.top': 'text',
  'notes.heart': 'text',
  'notes.base': 'text',
  accords: 'text',
  description: 'text',
});

FragranceIntelligenceSchema.pre('validate', function syncNormalizedFields(next) {
  if (this.displayName) {
    this.displayName = String(this.displayName).trim();
    this.normalizedName = normalizeFragranceName(this.displayName);
  }
  if (!this.sourceOverride && this.sourceType === 'PRIVATE') {
    this.isPrivate = true;
  } else if (this.sourceType === 'PRIVATE') {
    this.isPrivate = true;
  }
  next();
});

export default mongoose.model('FragranceIntelligence', FragranceIntelligenceSchema);
