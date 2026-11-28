import mongoose from 'mongoose';

const extensionSchema = new mongoose.Schema(
  {
    extendedAt: {
      type: Date,
      default: Date.now,
    },
    additionalMinutes: {
      type: Number,
      required: true,
    },
    newScheduledEndAt: {
      type: Date,
      required: true,
    },
    reason: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: true }
);

const appointmentSchema = new mongoose.Schema(
  {
    appointmentSerial: {
      type: String,
      unique: true,
      trim: true,
      index: true,
    },
    supplier: {
      supplierId: {
        type: String,
        trim: true,
        default: '',
      },
      supplierName: {
        type: String,
        required: true,
        trim: true,
        index: true,
      },
      companyName: {
        type: String,
        trim: true,
        default: '',
        index: true,
      },
      contactPerson: {
        type: String,
        trim: true,
        default: '',
      },
      phone: {
        type: String,
        trim: true,
        default: '',
      },
      email: {
        type: String,
        trim: true,
        default: '',
      },
      city: {
        type: String,
        trim: true,
        default: '',
      },
      state: {
        type: String,
        trim: true,
        default: '',
      },
      businessType: {
        type: String,
        trim: true,
        default: 'Manufacturer / Importer',
      },
      category: {
        type: String,
        trim: true,
        default: 'Fragrance Oils & Compounds',
      },
      productsSupplied: {
        type: String,
        trim: true,
        default: '',
      },
      moq: {
        type: String,
        trim: true,
        default: '',
      },
      priceRange: {
        type: String,
        trim: true,
        default: '',
      },
      isNewSupplier: {
        type: Boolean,
        default: false,
      },
    },
    appointment: {
      title: {
        type: String,
        required: true,
        trim: true,
        index: true,
      },
      purpose: {
        type: String,
        trim: true,
        default: '',
      },
      date: {
        type: String, // YYYY-MM-DD
        required: true,
        trim: true,
        index: true,
      },
      startTime: {
        type: String, // e.g. "10:30 AM" or "10:30"
        required: true,
        trim: true,
      },
      endTime: {
        type: String, // e.g. "12:00 PM" or "12:00"
        required: true,
        trim: true,
      },
      durationMinutes: {
        type: Number,
        default: 60,
      },
      priority: {
        type: String,
        enum: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'],
        default: 'MEDIUM',
        index: true,
      },
      expectedOutcome: {
        type: String,
        trim: true,
        default: '',
      },
    },
    status: {
      type: String,
      enum: ['SCHEDULED', 'UPCOMING', 'TODAY', 'IN_PROGRESS', 'ACTIVE', 'MEETING_OVER', 'SNOOZED', 'COMPLETED', 'CANCELLED', 'MISSED'],
      default: 'UPCOMING',
      index: true,
    },
    cancelReason: {
      type: String,
      trim: true,
      default: '',
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    followUp: {
      date: {
        type: String,
        default: '',
      },
      nextAction: {
        type: String,
        default: '',
      },
      notes: {
        type: String,
        default: '',
      },
    },
    meeting: {
      startedAt: {
        type: Date,
        default: null,
      },
      scheduledEndAt: {
        type: Date,
        default: null,
      },
      actualEndAt: {
        type: Date,
        default: null,
      },
      plannedDurationMinutes: {
        type: Number,
        default: 0,
      },
      actualDurationMinutes: {
        type: Number,
        default: 0,
      },
      snoozeCount: {
        type: Number,
        default: 0,
      },
      lastSnoozedAt: {
        type: Date,
        default: null,
      },
      extensions: {
        type: [extensionSchema],
        default: [],
      },
      status: {
        type: String,
        enum: ['NOT_STARTED', 'IN_PROGRESS', 'TIME_OVER', 'SNOOZED', 'COMPLETED'],
        default: 'NOT_STARTED',
        index: true,
      },
      outcome: {
        type: String,
        trim: true,
        default: '',
      },
      notes: {
        type: String,
        trim: true,
        default: '',
      },
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes for rapid lookup and calendar range searches
appointmentSchema.index({ 'appointment.date': 1, 'appointment.startTime': 1 });
appointmentSchema.index({ status: 1, 'appointment.date': 1 });
appointmentSchema.index({ 'supplier.supplierName': 'text', 'appointment.title': 'text', 'supplier.companyName': 'text' });

const Appointment = mongoose.model('Appointment', appointmentSchema);
export default Appointment;
