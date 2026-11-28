import dotenv from 'dotenv';
dotenv.config({ path: 'c:/Hamza Projects/MPerfume/Mmain/backend/.env' });
import mongoose from 'mongoose';
import Trial from '../models/Trial.js';

async function fix() {
  await mongoose.connect(process.env.MONGODB_URI);
  const tr = await Trial.findOne({ trialSerial: 'TR-2026-0001' });
  if (tr) {
    console.log('Found TR-2026-0001. Current status:', tr.status);
    if (tr.applications && tr.applications[0]) {
      console.log('Slot 0 current decision:', tr.applications[0].ownerDecision);
      tr.applications[0].ownerDecision = 'PENDING';
      tr.applications[0].rejectionReason = '';
      await tr.save();
      console.log('Successfully reset TR-2026-0001 Slot 0 to PENDING.');
    }
  } else {
    console.log('TR-2026-0001 not found');
  }
  process.exit(0);
}
fix().catch(console.error);
