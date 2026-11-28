import mongoose from 'mongoose';

// Stage 2 Preparation — Sensory Evaluation Schema
const cnoEvaluationSchema = new mongoose.Schema(
  {
    trialId: {
      type: String,
      trim: true,
      default: () => new mongoose.Types.ObjectId().toString(),
    },
    trialNumber: {
      type: Number,
      default: 1,
    },
    trialDate: {
      type: Date,
      default: Date.now,
    },
    startTime: {
      type: String,
      trim: true,
      default: '',
    },
    endTime: {
      type: String,
      trim: true,
      default: '',
    },
    durationMinutes: {
      type: Number,
      default: 0,
    },
    environment: {
      temperature: { type: String, trim: true, default: '' },
      humidity: { type: String, trim: true, default: '' },
      source: {
        type: String,
        enum: ['Open-Meteo API', 'Manual Entry'],
        default: 'Open-Meteo API',
      },
      fetchedAt: { type: Date, default: null },
    },
    blotterLongevity: {
      type: String,
      trim: true,
      default: '',
    },
    sprayLongevity: {
      type: String,
      trim: true,
      default: '',
    },
    silageRadius: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH'],
      default: 'MEDIUM',
    },
    cnoNotes: {
      type: String,
      trim: true,
      default: '',
    },
    drydownObservations: {
      type: String,
      trim: true,
      default: '',
    },
    evaluationResult: {
      type: String,
      enum: ['PASSED_FOR_PRODUCTION', 'RETEST_AFTER_MACERATION', 'REJECTED_OFF_NOTE', 'PENDING'],
      default: 'PENDING',
    },
    evaluatedBy: {
      type: String,
      trim: true,
      default: '',
    },
    formulationId: {
      type: String,
      trim: true,
      default: '',
    },
    formulationCode: {
      type: String,
      trim: true,
      default: '',
    },
    parentCnoId: {
      type: String,
      trim: true,
      default: '',
    },
    fragranceProfile: {
      topNotes: {
        type: [String],
        default: [],
      },
      heartNotes: {
        type: [String],
        default: [],
      },
      baseNotes: {
        type: [String],
        default: [],
      },
      accords: {
        type: [String],
        default: [],
      },
    },
  },
  { timestamps: true }
);

// Sub-schema for individual fragrance formulation inside a parent CNO batch
const cnoFormulationSchema = new mongoose.Schema(
  {
    formulationId: {
      type: String,
      trim: true,
      index: true,
    },
    formulationNumber: {
      type: Number,
      default: 1,
    },
    parentCnoId: {
      type: String,
      trim: true,
      default: '',
    },
    serialNo: {
      type: String,
      trim: true,
      default: '',
    },
    stageId: {
      type: String,
      trim: true,
      default: '',
    },
    sampleDate: {
      type: Date,
      default: null,
    },
    supplierName: {
      type: String,
      trim: true,
      default: '',
    },
    code: {
      type: String,
      trim: true,
      default: '',
    },
    inspiration: {
      type: String,
      trim: true,
      default: '',
    },
    usedInProduct: {
      type: String,
      trim: true,
      default: '',
    },
    idealFor: {
      type: String,
      default: 'Unisex',
    },
    suitableFor: {
      type: [String],
      default: [],
    },
    packageCount: {
      type: Number,
      default: 1,
    },
    sampleQuantity: {
      type: Number,
      default: 0,
    },
    quantityUnit: {
      type: String,
      default: 'ml',
    },
    boxesReceived: {
      type: Number,
      default: 1,
    },
    price: {
      type: Number,
      default: 0,
    },
    expiryDate: {
      type: Date,
      default: null,
    },
    location: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    profile: {
      type: String,
      trim: true,
      default: 'French',
    },
    topNotes: {
      type: [String],
      default: [],
    },
    heartNotes: {
      type: [String],
      default: [],
    },
    baseNotes: {
      type: [String],
      default: [],
    },
    accords: {
      type: [String],
      default: [],
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
    },
    lifecycleStatus: {
      type: String,
      enum: ['AWAITING_TRIAL', 'UNDER_EVALUATION', 'RETEST_REQUIRED', 'APPROVED', 'REJECTED'],
      default: 'AWAITING_TRIAL',
    },
    evaluations: {
      type: [cnoEvaluationSchema],
      default: [],
    },
  },
  { _id: false, strict: false }
);

// Stage 1 & Complete CNO Sample Schema
const cnoSampleSchema = new mongoose.Schema(
  {
    serialNo: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    batchId: {
      type: String,
      trim: true,
      index: true,
    },
    totalItems: {
      type: Number,
      default: 1,
    },
    totalUnits: {
      type: Number,
      default: 1,
    },
    totalValuation: {
      type: Number,
      default: 0,
    },
    items: {
      type: [cnoFormulationSchema],
      default: [],
    },
    sampleDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    supplierName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    code: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    inspiration: {
      type: String,
      trim: true,
      default: '',
    },
    idealFor: {
      type: String,
      enum: ['Men', 'Women', 'Unisex'],
      default: 'Unisex',
    },
    // Applicable fragrance uses (Perfume, Attar, Deo, Room Freshener R/F, Bakhoor, Cosmetics Cos)
    suitableFor: {
      type: [String],
      default: [],
    },
    // Stage 1 Quantity & Packaging fields
    packageCount: {
      type: Number,
      default: 1,
      min: 0,
    },
    sampleQuantity: {
      type: Number,
      default: 0,
      min: 0,
    },
    quantityUnit: {
      type: String,
      enum: ['ml', 'g'],
      default: 'ml',
    },
    // Legacy packaging compatibility field
    boxesReceived: {
      type: Number,
      default: 1,
      min: 0,
    },
    price: {
      type: Number,
      default: 0,
      min: 0,
    },
    expiryDate: {
      type: Date,
      default: null,
      index: true,
    },
    // Physical warehouse shelf coordinates — source of truth in MongoDB
    location: {
      zone: { type: String, trim: true, default: '' },
      rackNo: { type: String, trim: true, default: '' },
      shelfNo: { type: String, trim: true, default: '' },
      boxNo: { type: String, trim: true, default: '' },
      addressNotes: { type: String, trim: true, default: '' },
      formatted: { type: String, trim: true, default: '' },
    },
    usedInProduct: {
      type: String,
      trim: true,
      default: '',
    },
    matchedProductId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      default: null,
    },
    // Profile & Technical Evaluation
    profile: {
      type: String,
      trim: true,
      default: 'French',
    },
    // Fragrantica Olfactory Pyramid & Accords
    topNotes: {
      type: [String],
      default: [],
    },
    heartNotes: {
      type: [String],
      default: [],
    },
    baseNotes: {
      type: [String],
      default: [],
    },
    accords: {
      type: [String],
      default: [],
    },
    receivedDate: {
      type: Date,
      default: Date.now,
    },
    receivedTime: {
      type: String,
      trim: true,
      default: '',
    },
    concentrateLongevity: {
      type: String,
      trim: true,
      default: '8h+',
    },
    temperature: {
      type: String,
      trim: true,
      default: '',
    },
    sprayLongevity: {
      type: String,
      trim: true,
      default: '12h+',
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
    },
    // Legacy status
    status: {
      type: String,
      enum: ['Under Review', 'Approved', 'Sample Retained', 'Archived'],
      default: 'Under Review',
    },
    // Stage 1 & 2 Lifecycle Status
    lifecycleStatus: {
      type: String,
      enum: [
        'AWAITING_TRIAL',
        'UNDER_EVALUATION',
        'PARTIALLY_EVALUATED',
        'RETEST_REQUIRED',
        'APPROVED',
        'REJECTED',
        'COMPLETED',
        'RECEIVED',
      ],
      default: 'AWAITING_TRIAL',
      index: true,
    },
    // Batch-level aggregate status (RECEIVED | PARTIALLY_EVALUATED | COMPLETED)
    batchLifecycleStatus: {
      type: String,
      enum: ['RECEIVED', 'PARTIALLY_EVALUATED', 'COMPLETED'],
      default: 'RECEIVED',
      index: true,
    },
    // Future evaluations array (Stage 2 - used for single non-item records)
    evaluations: {
      type: [cnoEvaluationSchema],
      default: [],
    },
    isTestData: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { timestamps: true }
);

// Text indexing for fast search across inspiration, supplier, code and usedInProduct
cnoSampleSchema.index({
  serialNo: 'text',
  supplierName: 'text',
  code: 'text',
  inspiration: 'text',
  usedInProduct: 'text',
  profile: 'text',
});

// Secondary query indexes
cnoSampleSchema.index({ lifecycleStatus: 1, createdAt: -1 });
cnoSampleSchema.index({ 'items.code': 1 });

const CnoSample = mongoose.models.CnoSample || mongoose.model('CnoSample', cnoSampleSchema);

export default CnoSample;
