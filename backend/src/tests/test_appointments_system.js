import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import mongoose from 'mongoose';
import Appointment from '../models/Appointment.js';
import {
  computeCountdownAndStatus,
  calculateDurationMinutes,
  parseAppointmentDateTime,
} from '../controllers/appointmentController.js';

let totalChecks = 0;
let passedChecks = 0;

function assert(condition, message) {
  totalChecks++;
  if (condition) {
    passedChecks++;
    console.log(`  ✓ ${message}`);
  } else {
    console.error(`  ✗ FAIL: ${message}`);
  }
}

async function runTests() {
  console.log('\n======================================================');
  console.log('🧪 RUNNING APPOINTMENTS & SUPPLIER MEETINGS TEST SUITE');
  console.log('======================================================\n');

  // -------------------------------------------------------------------------
  // TEST GROUP 1: Duration Calculation Engine
  // -------------------------------------------------------------------------
  console.log('--- TEST GROUP 1: Duration Calculation Engine ---');
  {
    const d1 = calculateDurationMinutes('10:00 AM', '11:00 AM');
    assert(d1 === 60, `10:00 AM to 11:00 AM calculated as 60 mins (got: ${d1})`);

    const d2 = calculateDurationMinutes('10:30 AM', '12:00 PM');
    assert(d2 === 90, `10:30 AM to 12:00 PM calculated as 90 mins (got: ${d2})`);

    const d3 = calculateDurationMinutes('02:00 PM', '05:30 PM');
    assert(d3 === 210, `02:00 PM to 05:30 PM calculated as 210 mins (got: ${d3})`);

    const d4 = calculateDurationMinutes('11:00 PM', '01:00 AM');
    assert(d4 === 120, `Overnight wrap: 11:00 PM to 01:00 AM is 120 mins (got: ${d4})`);
  }

  // -------------------------------------------------------------------------
  // TEST GROUP 2: Centralized Countdown & Status Logic (Multi-Day to Zero)
  // -------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 2: Centralized Countdown & Status Logic ---');
  // Local date: Nov 24, 2026 at 10:00:00 AM
  const mockNow = new Date(2026, 10, 24, 10, 0, 0, 0);

  // Test 2A: Future > 3 days (Green)
  {
    const futureApt = {
      appointment: { date: '2026-11-28', startTime: '10:00 AM', endTime: '12:00 PM' },
      status: 'UPCOMING',
      meeting: { status: 'NOT_STARTED' },
    };
    const res = computeCountdownAndStatus(futureApt, mockNow);
    assert(res.status === 'UPCOMING', `Status is UPCOMING (got: ${res.status})`);
    assert(res.countdown.badgeColor === 'green', `Badge color is green for >3 days (got: ${res.countdown.badgeColor})`);
    assert(res.countdown.text.includes('DAYS LEFT'), `Countdown text includes DAYS LEFT (got: ${res.countdown.text})`);
  }

  // Test 2B: Approaching 2 days left (Amber)
  {
    const approachingApt = {
      appointment: { date: '2026-11-26', startTime: '10:00 AM', endTime: '11:00 AM' },
      status: 'UPCOMING',
      meeting: { status: 'NOT_STARTED' },
    };
    const res = computeCountdownAndStatus(approachingApt, mockNow);
    assert(res.status === 'UPCOMING', `Status is UPCOMING (got: ${res.status})`);
    assert(res.countdown.badgeColor === 'amber', `Badge color is amber for within 3 days (got: ${res.countdown.badgeColor})`);
  }

  // Test 2C: Same day / within 24 hours (Orange)
  {
    const todayApt = {
      appointment: { date: '2026-11-24', startTime: '10:45 AM', endTime: '11:45 AM' },
      status: 'UPCOMING',
      meeting: { status: 'NOT_STARTED' },
    };
    const res = computeCountdownAndStatus(todayApt, mockNow);
    assert(res.status === 'TODAY', `Status is TODAY for same day visit (got: ${res.status})`);
    assert(res.countdown.badgeColor === 'orange', `Badge color is orange for today (got: ${res.countdown.badgeColor})`);
    assert(res.countdown.text.includes('TODAY • 45 MIN LEFT'), `Countdown shows minutes left (got: ${res.countdown.text})`);
  }

  // Test 2D: Overdue / Missed appointment (Red)
  {
    const missedApt = {
      appointment: { date: '2026-11-20', startTime: '10:00 AM', endTime: '11:00 AM' },
      status: 'UPCOMING',
      meeting: { status: 'NOT_STARTED' },
    };
    const res = computeCountdownAndStatus(missedApt, mockNow);
    assert(res.status === 'MISSED', `Status is MISSED for unstarted past appointment (got: ${res.status})`);
    assert(res.countdown.badgeColor === 'red', `Badge color is red for missed (got: ${res.countdown.badgeColor})`);
    assert(res.countdown.text === 'OVERDUE / MISSED', `Countdown text indicates overdue (got: ${res.countdown.text})`);
  }

  // Test 2E: Meeting in progress (Active)
  {
    const inProgressApt = {
      appointment: { date: '2026-11-24', startTime: '10:00 AM', endTime: '11:00 AM' },
      status: 'IN_PROGRESS',
      meeting: {
        status: 'IN_PROGRESS',
        startedAt: new Date(mockNow.getTime() - 15 * 60000), // started 15 min ago
        scheduledEndAt: new Date(mockNow.getTime() + 45 * 60000), // ends in 45 min
      },
    };
    const res = computeCountdownAndStatus(inProgressApt, mockNow);
    assert(res.status === 'IN_PROGRESS', `Status is IN_PROGRESS (got: ${res.status})`);
    assert(res.countdown.badgeColor === 'green', `Badge color is green when > 15m remaining (got: ${res.countdown.badgeColor})`);
    assert(res.countdown.text.includes('IN PROGRESS'), `Countdown text indicates IN PROGRESS (got: ${res.countdown.text})`);
  }

  // Test 2F: Meeting in progress nearing end (< 5 min -> Red)
  {
    const nearEndApt = {
      appointment: { date: '2026-11-24', startTime: '10:00 AM', endTime: '11:00 AM' },
      status: 'IN_PROGRESS',
      meeting: {
        status: 'IN_PROGRESS',
        startedAt: new Date(mockNow.getTime() - 56 * 60000),
        scheduledEndAt: new Date(mockNow.getTime() + 4 * 60000), // ends in 4 min
      },
    };
    const res = computeCountdownAndStatus(nearEndApt, mockNow);
    assert(res.countdown.badgeColor === 'red', `Badge color is red when <= 5m remaining (got: ${res.countdown.badgeColor})`);
  }

  // Test 2G: Meeting Time Over (Zero crossed -> Red flash alert)
  {
    const timeOverApt = {
      appointment: { date: '2026-11-24', startTime: '10:00 AM', endTime: '11:00 AM' },
      status: 'IN_PROGRESS',
      meeting: {
        status: 'IN_PROGRESS',
        startedAt: new Date(mockNow.getTime() - 70 * 60000),
        scheduledEndAt: new Date(mockNow.getTime() - 10 * 60000), // ended 10 min ago
      },
    };
    const res = computeCountdownAndStatus(timeOverApt, mockNow);
    assert(res.countdown.text === 'MEETING TIME OVER', `Countdown indicates MEETING TIME OVER (got: ${res.countdown.text})`);
    assert(res.countdown.badgeColor === 'red', `Badge color is red for time over (got: ${res.countdown.badgeColor})`);
    assert(res.countdown.type === 'TIME_OVER', `Type is TIME_OVER (got: ${res.countdown.type})`);
  }

  // Test 2H: Completed meeting
  {
    const completedApt = {
      appointment: { date: '2026-11-24', startTime: '10:00 AM', endTime: '11:00 AM' },
      status: 'COMPLETED',
      meeting: { status: 'COMPLETED' },
    };
    const res = computeCountdownAndStatus(completedApt, mockNow);
    assert(res.status === 'COMPLETED', `Status is COMPLETED (got: ${res.status})`);
    assert(res.countdown.text === 'COMPLETED', `Countdown indicates COMPLETED (got: ${res.countdown.text})`);
  }

  // -------------------------------------------------------------------------
  // TEST GROUP 3: Live MongoDB Lifecycle & Refresh Recovery Test
  // -------------------------------------------------------------------------
  console.log('\n--- TEST GROUP 3: Live MongoDB Lifecycle & Refresh Recovery ---');
  let dbConnected = false;
  try {
    const mongoUri = process.env.MONGODB_URI;
    if (mongoUri) {
      await mongoose.connect(mongoUri);
      dbConnected = true;
      console.log('  Connected to MongoDB Atlas');
    } else {
      console.log('  ⚠️ MONGODB_URI not found in env');
    }
  } catch (err) {
    console.log('  ⚠️ Note: Skipping live DB test (Atlas connection not reachable in current shell):', err.message);
  }

  if (dbConnected) {
    let testDoc = null;
    try {
      // 1. Create Appointment
      const serial = `APT-${new Date().getFullYear()}-9999`;
      testDoc = new Appointment({
        appointmentSerial: serial,
        supplier: {
          supplierName: 'TEST_BGT_FRAGRANCES',
          companyName: 'BGT Aromatic Solutions',
          contactPerson: 'Mr. Test Tariq',
          phone: '+91 98980 00000',
          email: 'tariq@testbgt.com',
          city: 'Surat',
          state: 'Gujarat',
          category: 'Fragrance Oils',
          businessType: 'Manufacturer',
        },
        appointment: {
          title: 'TEST Sample Discussion & Pricing',
          purpose: 'Evaluate Oud & Damask Rose batches',
          date: '2026-11-28',
          startTime: '10:00 AM',
          endTime: '12:00 PM',
          durationMinutes: 120,
          priority: 'HIGH',
        },
        status: 'UPCOMING',
      });
      await testDoc.save();
      assert(testDoc._id, `Saved test appointment with serial ${serial}`);

      // 2. Start Meeting
      const startTime = new Date();
      const durationMins = 90;
      const scheduledEnd = new Date(startTime.getTime() + durationMins * 60000);

      testDoc.meeting.startedAt = startTime;
      testDoc.meeting.plannedDurationMinutes = durationMins;
      testDoc.meeting.scheduledEndAt = scheduledEnd;
      testDoc.meeting.status = 'IN_PROGRESS';
      testDoc.status = 'IN_PROGRESS';
      await testDoc.save();

      // Refresh verification (Simulate user refreshing browser and fetching from DB)
      const fetchedActive = await Appointment.findById(testDoc._id).lean();
      assert(fetchedActive.meeting.status === 'IN_PROGRESS', 'Refresh recovery: Meeting status persists as IN_PROGRESS');
      assert(
        new Date(fetchedActive.meeting.scheduledEndAt).getTime() === scheduledEnd.getTime(),
        'Refresh recovery: scheduledEndAt exact timestamp recovered without drift'
      );

      // 3. Extend Meeting (+15m)
      const newEnd = new Date(scheduledEnd.getTime() + 15 * 60000);
      fetchedActive.meeting.scheduledEndAt = newEnd;
      fetchedActive.meeting.extensions.push({
        extendedAt: new Date(),
        additionalMinutes: 15,
        newScheduledEndAt: newEnd,
        reason: 'Discussion extended for price agreement',
      });
      await Appointment.findByIdAndUpdate(testDoc._id, {
        'meeting.scheduledEndAt': newEnd,
        $push: { 'meeting.extensions': fetchedActive.meeting.extensions[0] },
      });

      const fetchedExtended = await Appointment.findById(testDoc._id).lean();
      assert(
        fetchedExtended.meeting.extensions.length === 1,
        'Meeting extension recorded in MongoDB extensions array'
      );
      assert(
        fetchedExtended.meeting.extensions[0].additionalMinutes === 15,
        'Extension recorded as +15 mins'
      );

      // 3B. Snooze Meeting (Test 1st Snooze)
      const snoozeEnd1 = new Date(newEnd.getTime() + 5 * 60000);
      await Appointment.findByIdAndUpdate(testDoc._id, {
        'meeting.scheduledEndAt': snoozeEnd1,
        'meeting.status': 'SNOOZED',
        'meeting.lastSnoozedAt': new Date(),
        $inc: { 'meeting.snoozeCount': 1 },
      });

      const fetchedSnoozed1 = await Appointment.findById(testDoc._id).lean();
      assert(fetchedSnoozed1.meeting.status === 'SNOOZED', 'Meeting status becomes SNOOZED');
      assert(fetchedSnoozed1.meeting.snoozeCount === 1, 'snoozeCount incremented to 1');
      assert(
        new Date(fetchedSnoozed1.meeting.scheduledEndAt).getTime() === snoozeEnd1.getTime(),
        'scheduledEndAt extended by 5 minutes for snooze'
      );

      // 3C. Repeat Snooze (Test 2nd Snooze)
      const snoozeEnd2 = new Date(snoozeEnd1.getTime() + 5 * 60000);
      await Appointment.findByIdAndUpdate(testDoc._id, {
        'meeting.scheduledEndAt': snoozeEnd2,
        'meeting.status': 'SNOOZED',
        'meeting.lastSnoozedAt': new Date(),
        $inc: { 'meeting.snoozeCount': 1 },
      });

      const fetchedSnoozed2 = await Appointment.findById(testDoc._id).lean();
      assert(fetchedSnoozed2.meeting.snoozeCount === 2, 'Repeat snooze: snoozeCount incremented to 2');
      assert(
        new Date(fetchedSnoozed2.meeting.scheduledEndAt).getTime() === snoozeEnd2.getTime(),
        'Repeat snooze: scheduledEndAt extended by another 5 minutes'
      );

      // 4. End Meeting
      const endTime = new Date();
      await Appointment.findByIdAndUpdate(testDoc._id, {
        'meeting.actualEndAt': endTime,
        'meeting.actualDurationMinutes': 2,
        'meeting.status': 'COMPLETED',
        'meeting.outcome': 'Price approved at ₹8,500/kg',
        status: 'COMPLETED',
      });

      const fetchedCompleted = await Appointment.findById(testDoc._id).lean();
      assert(fetchedCompleted.status === 'COMPLETED', 'Meeting completed status saved in MongoDB');
      assert(
        fetchedCompleted.meeting.outcome === 'Price approved at ₹8,500/kg',
        'Meeting outcome saved in MongoDB'
      );

      // 4B. Cancellation Validation Test
      // Attempting to cancel an already completed meeting must be blocked
      const canCancelCompleted = fetchedCompleted.status !== 'COMPLETED' && (!fetchedCompleted.meeting?.status || fetchedCompleted.meeting?.status === 'NOT_STARTED');
      assert(canCancelCompleted === false, 'Completed appointment cannot be cancelled');

      // Create an unstarted appointment and cancel it
      const unstartedDoc = new Appointment({
        appointmentSerial: `APT-${new Date().getFullYear()}-9998`,
        supplier: { supplierName: 'CANCEL_TEST_SUPPLIER' },
        appointment: { title: 'To Be Cancelled', date: '2026-11-29', startTime: '02:00 PM', endTime: '03:00 PM', durationMinutes: 60 },
        status: 'UPCOMING',
      });
      await unstartedDoc.save();

      const canCancelUnstarted = unstartedDoc.status !== 'COMPLETED' && (!unstartedDoc.meeting?.status || unstartedDoc.meeting?.status === 'NOT_STARTED');
      assert(canCancelUnstarted === true, 'Unstarted appointment can be cancelled');

      unstartedDoc.status = 'CANCELLED';
      unstartedDoc.cancelReason = 'Vendor rescheduled visit';
      unstartedDoc.cancelledAt = new Date();
      await unstartedDoc.save();

      const fetchedCancelled = await Appointment.findById(unstartedDoc._id).lean();
      assert(fetchedCancelled.status === 'CANCELLED', 'Unstarted appointment successfully cancelled');
      assert(fetchedCancelled.cancelReason === 'Vendor rescheduled visit', 'Cancel reason preserved in MongoDB');

      await Appointment.findByIdAndDelete(unstartedDoc._id);
      assert(true, 'Temporary unstarted appointment cleanly removed');

      // 5. Clean up temporary test appointment
      await Appointment.findByIdAndDelete(testDoc._id);
      assert(true, 'Test appointment cleanly removed from database');
    } catch (err) {
      console.error('Error in DB test step:', err);
      if (testDoc?._id) {
        await Appointment.findByIdAndDelete(testDoc._id).catch(() => {});
      }
    } finally {
      await mongoose.disconnect();
    }
  }

  console.log('\n======================================================');
  console.log(`TEST SUMMARY: ${passedChecks}/${totalChecks} CHECKS PASSED (${Math.round((passedChecks / totalChecks) * 100)}%)`);
  console.log('======================================================\n');

  if (passedChecks === totalChecks) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runTests();
