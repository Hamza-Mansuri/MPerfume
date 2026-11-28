import mongoose from 'mongoose';

// Environment Observation Sub-schema
const environmentObservationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['AC', 'NORMAL_ROOM', 'OUTDOOR'],
      required: true,
      default: 'NORMAL_ROOM',
    },
    temperature: {
      type: String,
      trim: true,
      default: '',
    },
    temperatureSource: {
      type: String,
      trim: true,
      default: 'Manual Entry',
    },
    startDate: {
      type: String,
      trim: true,
      default: '',
    },
    startTime: {
      type: String,
      trim: true,
      default: '',
    },
    endDate: {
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
    actualLongevityHours: {
      type: Number,
      default: null,
    },
    actualLongevityMinutes: {
      type: Number,
      default: 0,
    },
    observation: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: true, timestamps: true }
);

// Application Slot Sub-schema (1 to 4 body spots)
const applicationSlotSchema = new mongoose.Schema(
  {
    position: {
      type: String,
      enum: ['LEFT_ARM_UPPER', 'LEFT_ARM_LOWER', 'RIGHT_ARM_UPPER', 'RIGHT_ARM_LOWER'],
      required: true,
    },
    cnoSampleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CnoSample',
      required: true,
    },
    sampleSnapshot: {
      cnoSerial: { type: String, trim: true, default: '' },
      formulationId: { type: String, trim: true, default: '' },
      parentBatchSerial: { type: String, trim: true, default: '' },
      parentBatchId: { type: String, trim: true, default: '' },
      stageId: { type: String, trim: true, default: '' },
      supplierName: { type: String, trim: true, default: '' },
      code: { type: String, trim: true, default: '' },
      inspiration: { type: String, trim: true, default: '' },
      usedInProduct: { type: String, trim: true, default: '' },
      sampleDate: { type: Date, default: null },
      expiryDate: { type: Date, default: null },
      warehouseLocation: { type: String, trim: true, default: '' },
      sampleQuantity: { type: Number, default: 0 },
      quantityUnit: { type: String, default: 'ml' },
      packageCount: { type: Number, default: 1 },
      price: { type: Number, default: 0 },
      profile: { type: String, default: '' },
      topNotes: { type: [String], default: [] },
      heartNotes: { type: [String], default: [] },
      baseNotes: { type: [String], default: [] },
      accords: { type: [String], default: [] },
    },
    appliedAt: {
      type: Date,
      default: Date.now,
      required: true,
      index: true,
    },
    appliedDate: {
      type: String,
      trim: true,
      default: '',
    },
    appliedTime: {
      type: String,
      trim: true,
      default: '',
    },
    environments: {
      type: [environmentObservationSchema],
      default: [],
    },
    actualFragranceLongevityHours: {
      type: Number,
      default: null,
    },
    calculatedAverageHours: {
      type: Number,
      default: null,
    },
    acLongevityHours: {
      type: Number,
      default: null,
    },
    normalRoomLongevityHours: {
      type: Number,
      default: null,
    },
    outdoorLongevityHours: {
      type: Number,
      default: null,
    },
    overallLongevityMinutes: {
      type: Number,
      default: 0,
    },
    calculatedAverageMinutes: {
      type: Number,
      default: 0,
    },
    acLongevityMinutes: {
      type: Number,
      default: 0,
    },
    normalRoomLongevityMinutes: {
      type: Number,
      default: 0,
    },
    outdoorLongevityMinutes: {
      type: Number,
      default: 0,
    },
    ownerAssessment: {
      type: String,
      trim: true,
      default: '',
    },
    finalLongevityBracket: {
      type: String,
      enum: ['< 3 hours', '3–6 hours', '6–8 hours', '8–12 hours', '12+ hours', 'CUSTOM', ''],
      default: '',
    },
    finalObservedLongevity: {
      type: String,
      trim: true,
      default: '',
    },
    automaticRecommendation: {
      type: String,
      enum: ['PENDING_DATA', 'RECOMMENDED_FOR_REJECTION', 'LONGEVITY_PASSED'],
      default: 'PENDING_DATA',
    },
    ownerDecision: {
      type: String,
      enum: ['PENDING', 'PASS', 'REJECT'],
      default: 'PENDING',
    },
    decisionStatus: {
      type: String,
      enum: ['PENDING', 'TESTING', 'PASSED', 'REJECTED'],
      default: 'TESTING',
    },
    decisionDate: {
      type: Date,
      default: null,
    },
    decisionBy: {
      type: String,
      trim: true,
      default: '',
    },
    decisionNotes: {
      type: String,
      trim: true,
      default: '',
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
    },
    resultUpdatedAt: {
      type: Date,
      default: null,
    },
    reminderState: {
      resultDueAt: {
        type: Date,
        default: function () {
          // 24 hours after application
          const base = this.appliedAt || new Date();
          return new Date(base.getTime() + 24 * 60 * 60 * 1000);
        },
        index: true,
      },
      lastReminderAt: {
        type: Date,
        default: null,
      },
      reminderCount: {
        type: Number,
        default: 0,
      },
      isAlertActive: {
        type: Boolean,
        default: false,
      },
    },
  },
  { _id: true, timestamps: true }
);

// Main Trial Session Schema
const trialSchema = new mongoose.Schema(
  {
    trialSerial: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    title: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: ['DRAFT', 'TESTING', 'RESULT_DUE', 'COMPLETED', 'REJECTED', 'PASSED', 'MIXED_IN_PROGRESS', 'COMPLETED_MIXED'],
      default: 'TESTING',
      index: true,
    },
    rejectionRuleThresholdHours: {
      type: Number,
      default: 6,
    },
    applications: {
      type: [applicationSlotSchema],
      validate: [
        (val) => Array.isArray(val) && val.length >= 1 && val.length <= 4,
        'A trial session must contain between 1 and 4 application positions.',
      ],
      default: [],
    },
    evaluator: {
      type: String,
      trim: true,
      default: 'Hamza Mansuri',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    startedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Helpful Compound Indexes
trialSchema.index({ status: 1, startedAt: -1 });
trialSchema.index({ 'applications.ownerDecision': 1 });
trialSchema.index({ 'applications.cnoSampleId': 1 });

const Trial = mongoose.model('Trial', trialSchema);
export default Trial;
