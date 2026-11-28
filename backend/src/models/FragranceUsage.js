import mongoose from 'mongoose';

export const FRAGRANCE_USAGE_ENTITY_TYPES = [
  'CNO_SAMPLE',
  'CNO_FORMULATION',
  'PRODUCT',
  'TRIAL',
  'BATCH',
];

export const FRAGRANCE_USAGE_SOURCES = [
  'ADD_STOCK',
  'MANUAL',
  'MIGRATION',
  'IMPORT',
];

/**
 * Relational usage record linking a formulation, CNO sample, product, or trial to a
 * FragranceIntelligence master record by ObjectId (`fragranceId`).
 * Counts, percentages, and first/last used metrics are derived dynamically from
 * these records rather than persisted as duplicate stale fields.
 */
const FragranceUsageSchema = new mongoose.Schema(
  {
    fragranceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FragranceIntelligence',
      required: true,
      index: true,
    },
    entityType: {
      type: String,
      enum: FRAGRANCE_USAGE_ENTITY_TYPES,
      default: 'CNO_FORMULATION',
      index: true,
    },
    sampleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CnoSample',
      default: null,
      index: true,
    },
    batchSerialNo: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    formulationId: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    formulationCode: {
      type: String,
      trim: true,
      default: '',
    },
    supplierName: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    productName: {
      type: String,
      trim: true,
      default: '',
    },
    productTypes: {
      type: [String],
      default: [],
    },
    idealFor: {
      type: String,
      trim: true,
      default: '',
    },
    usagePercentage: {
      type: Number,
      default: null,
      min: 0,
      max: 100,
    },
    source: {
      type: String,
      enum: FRAGRANCE_USAGE_SOURCES,
      default: 'ADD_STOCK',
      index: true,
    },
    usedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    notesSnapshot: {
      type: String,
      trim: true,
      default: '',
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    isTestData: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'fragrance_usages',
  }
);

FragranceUsageSchema.index({ fragranceId: 1, usedAt: -1 });
FragranceUsageSchema.index({ supplierName: 1, fragranceId: 1 });
FragranceUsageSchema.index({ sampleId: 1, formulationId: 1, fragranceId: 1 });

export default mongoose.model('FragranceUsage', FragranceUsageSchema);
