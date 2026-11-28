import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import Trial from '../models/Trial.js';
import { getSampleAppliedInstant } from '../controllers/trialController.js';

function formatDateDisplay(dateStr) {
  if (!dateStr) return '';
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    }
    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? dateStr : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return dateStr;
  }
}

async function verifyAllAtlasTrialsModalData() {
  console.log('================================================================');
  console.log('TEST: VERIFY MODAL APPLIED TIMESTAMP DATA ON ALL LIVE TRIALS');
  console.log('================================================================\n');

  await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);
  const trials = await Trial.find({}).lean();
  console.log(`Found ${trials.length} trial sessions in Atlas.\n`);

  let checkedSlots = 0;

  for (const trial of trials) {
    console.log(`Verifying Trial ${trial.trialSerial} (${trial.status}):`);
    const apps = trial.applications || [];
    for (let slotIdx = 0; slotIdx < apps.length; slotIdx++) {
      const currentSlot = apps[slotIdx];
      const sample = currentSlot.sampleSnapshot || {};

      // Exact lines 726-728 in TrialTimelineModal.jsx
      const now = new Date();
      const appliedInstant = getSampleAppliedInstant(currentSlot);
      const appliedAt = appliedInstant;
      const appliedTimeMs = appliedInstant.getTime();
      const dueTimeMs = appliedTimeMs + 24 * 60 * 60 * 1000;

      // Exact line 825 in TrialTimelineModal.jsx
      const dateDisplay = currentSlot.appliedDate
        ? formatDateDisplay(currentSlot.appliedDate)
        : appliedAt && !isNaN(appliedAt.getTime())
        ? appliedAt.toLocaleDateString('en-IN')
        : '—';

      const headerText = `Started: ${dateDisplay} ${currentSlot.appliedTime || ''} · Evaluator: ${trial.evaluator || 'Hamza Mansuri'}`;

      if (!appliedAt || isNaN(appliedAt.getTime())) {
        throw new Error(`appliedAt is invalid for trial ${trial.trialSerial} slot ${slotIdx}`);
      }

      console.log(`  ✓ Slot [${currentSlot.position}]: ${sample.cnoSerial} -> "${headerText}"`);
      checkedSlots++;
    }
  }

  console.log(`\n================================================================`);
  console.log(`SUCCESS: All ${checkedSlots} sample slots across all ${trials.length} sessions evaluated cleanly!`);
  console.log(`0 ReferenceErrors, 0 TypeErrors, 0 crashes.`);
  console.log(`================================================================\n`);

  await mongoose.disconnect();
}

verifyAllAtlasTrialsModalData().catch((err) => {
  console.error('Test Failed:', err);
  process.exit(1);
});
