/**
 * Verification Test Suite for MPerfume Trial Environment Observation & Status Integrity
 *
 * Tests:
 * 1. GET /api/trials/rejected does NOT return TESTING trials (specifically verifies BNM / Code 8765 TR-2026-0001)
 * 2. Active observation starts with dynamic system time, blank end time, duration 0m
 * 3. End observation computes duration correctly without premature rejection
 * 4. Partial observations do not artificially drag down longevity average to 0m
 * 5. <6h longevity produces RECOMMENDATION only; trial status STRICTLY remains TESTING
 * 6. Trial with <6h longevity does NOT leak into GET /api/trials/rejected while in TESTING
 * 7. Manual PASS transitions status to COMPLETED and does NOT appear in rejected
 * 8. Manual REJECT transitions status to REJECTED and appears in rejected
 * 9. Safe clean up of test records
 */

import http from 'http';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const BASE_URL = 'http://localhost:5001/api';

function request(method, endpoint, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${BASE_URL}${endpoint}`);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: method.toUpperCase(),
      headers: {
        'Content-Type': 'application/json',
      },
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve({ status: res.statusCode, body: parsed });
        } catch {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });

    req.on('error', (err) => reject(err));
    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

function assert(condition, message) {
  if (!condition) {
    console.error(`❌ ASSERTION FAILED: ${message}`);
    throw new Error(message);
  }
  console.log(`[PASS] ${message}`);
}

async function runTests() {
  console.log('========================================================================');
  console.log('   TRIAL ENVIRONMENT OBSERVATIONS & STATUS INTEGRITY TEST SUITE');
  console.log('========================================================================\n');

  let testTrialId = null;
  let testCnoSample = null;

  try {
    // --- Test 1: Verify BNM / Code 8765 Integrity (TEST H) ---
    console.log('--- Test 1: BNM / Code 8765 Bug & Rejected Ledger Integrity ---');
    const rejectedRes1 = await request('GET', '/trials/rejected');
    assert(rejectedRes1.status === 200, 'GET /api/trials/rejected returns 200 OK');
    const bnmInRejected = (rejectedRes1.body.rejectedItems || []).find(
      (item) => item.sampleSnapshot?.supplierName?.toLowerCase() === 'bnm' ||
                item.sampleSnapshot?.code === '8765' ||
                item.trialSerial === 'TR-2026-0001'
    );
    assert(!bnmInRejected, 'BNM / Code 8765 does NOT leak into Rejected Samples while trial status is TESTING');

    // Fetch live CNO sample for test creation
    const cnoRes = await request('GET', '/cno?limit=5');
    assert(cnoRes.status === 200, 'GET /api/cno returns 200 OK');
    testCnoSample = cnoRes.body.samples?.[0];
    assert(testCnoSample && testCnoSample._id, 'Live CNO stock sample found for testing');

    // --- Test 2: Create Trial with Active AC Observation (No End Time) ---
    console.log('\n--- Test 2: Active Environment Observation Creation ---');
    const nowTimeStr = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    const createRes = await request('POST', '/trials', {
      title: 'Environment Integrity Test Session',
      evaluator: 'Chief Nose Officer',
      rejectionRuleThresholdHours: 6,
      applications: [
        {
          position: 'LEFT_ARM_UPPER',
          cnoSampleId: testCnoSample._id,
          environments: [
            {
              type: 'AC',
              temperature: '23°C',
              temperatureSource: 'Manual Entry',
              startTime: nowTimeStr,
              endTime: '', // In progress / active
              durationMinutes: 0,
              observation: 'Initial skin application',
            },
          ],
        },
      ],
    });

    assert(createRes.status === 201, 'POST /api/trials created session (201 Created)');
    assert(createRes.body.trial && createRes.body.trial.trialSerial, 'Trial serial auto-generated');
    testTrialId = createRes.body.trial._id;
    const initialSlot = createRes.body.trial.applications[0];

    assert(initialSlot.environments.length === 1, 'Slot has exactly 1 environment observation');
    assert(initialSlot.environments[0].startTime === nowTimeStr, `Start time captured dynamically (${nowTimeStr})`);
    assert(initialSlot.environments[0].endTime === '', 'Active observation has blank end time');
    assert(initialSlot.environments[0].durationMinutes === 0, 'Active observation has duration 0m');
    assert(initialSlot.overallLongevityMinutes === 0, 'Overall longevity is 0m while observation is active');
    assert(initialSlot.automaticRecommendation === 'PENDING_DATA', 'Recommendation is PENDING_DATA (NOT falsely recommended for rejection)');
    assert(createRes.body.trial.status === 'TESTING', 'Trial status is TESTING');

    // --- Test 3: Complete AC Observation (Manually specify End Time) ---
    console.log('\n--- Test 3: Complete Observation & Duration Calculation ---');
    // Start: 09:00 AM, End: 11:30 AM => 2h 30m (150 mins)
    const updatedApps1 = [...createRes.body.trial.applications];
    updatedApps1[0].environments[0].startTime = '09:00 AM';
    updatedApps1[0].environments[0].endTime = '11:30 AM';
    updatedApps1[0].environments[0].durationMinutes = 150;
    updatedApps1[0].environments[0].actualLongevityHours = 2.5;

    const updateRes1 = await request('PUT', `/trials/${testTrialId}`, {
      applications: updatedApps1,
    });
    assert(updateRes1.status === 200, 'PUT /api/trials/:id updated observation with end time');
    const completedSlot1 = updateRes1.body.trial.applications[0];
    assert(completedSlot1.environments[0].durationMinutes === 150, 'Duration calculated correctly as 150m (2h 30m)');
    assert(completedSlot1.acLongevityMinutes === 150, 'AC longevity updated to 150m');
    assert(completedSlot1.overallLongevityMinutes === 150, 'Overall longevity updated to 150m');
    assert(completedSlot1.calculatedAverageMinutes === 150, 'Calculated average is 150m');

    // 150m (2.5h) <= 6h threshold => Recommendation is RECOMMENDED_FOR_REJECTION
    assert(completedSlot1.automaticRecommendation === 'RECOMMENDED_FOR_REJECTION', 'Recommendation evaluates to RECOMMENDED_FOR_REJECTION for 2.5h <= 6h');
    // CRITICAL: Status must STRICTLY remain TESTING!
    assert(updateRes1.body.trial.status === 'TESTING', 'CRITICAL INTEGRITY: Trial status remains TESTING despite recommendation');

    // --- Test 4: Verify <6h Sample Does NOT Appear in Rejected Ledger ---
    console.log('\n--- Test 4: System Recommendation ≠ Rejection (No Ledger Leak) ---');
    const rejectedRes2 = await request('GET', '/trials/rejected');
    const leakedItem = (rejectedRes2.body.rejectedItems || []).find((it) => it.trialId === testTrialId);
    assert(!leakedItem, '<6h recommended-for-rejection sample does NOT appear in /api/trials/rejected while status is TESTING');

    // --- Test 5: Add Second Active Environment (Room) & Verify Averages ---
    console.log('\n--- Test 5: Multi-Environment Independence & Unfinished Longevity Safety ---');
    const updatedApps2 = [...updateRes1.body.trial.applications];
    updatedApps2[0].environments.push({
      type: 'NORMAL_ROOM',
      temperature: '28°C',
      temperatureSource: 'Manual Entry',
      startTime: '12:00 PM',
      endTime: '', // Still in progress
      durationMinutes: 0,
      observation: 'Testing in air-conditioned room',
    });

    const updateRes2 = await request('PUT', `/trials/${testTrialId}`, {
      applications: updatedApps2,
    });
    assert(updateRes2.status === 200, 'PUT /api/trials/:id recorded second active environment');
    const slotWithActive = updateRes2.body.trial.applications[0];
    assert(slotWithActive.environments.length === 2, 'Two separate independent environment observations exist');
    // Average must NOT be halved by unfinished 0m observation! Average should remain 150m
    assert(slotWithActive.calculatedAverageMinutes === 150, `Unfinished Room observation does NOT drag down average (expected 150m, got ${slotWithActive.calculatedAverageMinutes}m)`);
    assert(slotWithActive.overallLongevityMinutes === 150, 'Overall longevity retains completed observation duration');

    // Complete Room observation: 12:00 PM to 04:30 PM (4.5h = 270m)
    // Total completed: 150m + 270m = 420m (7h) > 6h
    updatedApps2[0].environments[1].endTime = '04:30 PM';
    updatedApps2[0].environments[1].durationMinutes = 270;
    const updateRes3 = await request('PUT', `/trials/${testTrialId}`, {
      applications: updatedApps2,
    });
    const slotBothCompleted = updateRes3.body.trial.applications[0];
    assert(slotBothCompleted.overallLongevityMinutes === 420, 'Overall longevity is 420m (7 hours)');
    assert(slotBothCompleted.calculatedAverageMinutes === 210, 'Calculated average is (150+270)/2 = 210m (3.5 hours)');
    assert(slotBothCompleted.automaticRecommendation === 'LONGEVITY_PASSED', '7h > 6h threshold flips recommendation to LONGEVITY_PASSED');
    assert(updateRes3.body.trial.status === 'TESTING', 'Trial status remains TESTING until owner final decision');

    // --- Test 6: Owner Explicit REJECT Action (Moves to Rejected Samples) ---
    console.log('\n--- Test 6: Owner Explicit REJECT Decision ---');
    const rejectRes = await request('POST', `/trials/${testTrialId}/result`, {
      slotIndex: 0,
      position: 'LEFT_ARM_UPPER',
      ownerDecision: 'REJECT',
      rejectionReason: 'Off-note in drydown - sour metallic undertone',
      ownerAssessment: 'Longevity passed but olfactory dry-down failed quality standard',
      finalLongevity: '7h',
    });
    assert(rejectRes.status === 200, 'POST /api/trials/:id/result recorded REJECT decision (200 OK)');
    assert(rejectRes.body.trial.status === 'REJECTED', 'Trial status transitioned to REJECTED');
    assert(rejectRes.body.trial.applications[0].ownerDecision === 'REJECT', 'Slot decision is REJECT');
    assert(rejectRes.body.trial.applications[0].rejectionReason === 'Off-note in drydown - sour metallic undertone', 'Rejection reason stored correctly');

    // Verify it NOW appears in Rejected Samples ledger
    const rejectedRes3 = await request('GET', '/trials/rejected');
    const verifiedRejectedItem = (rejectedRes3.body.rejectedItems || []).find((it) => it.trialId === testTrialId);
    assert(verifiedRejectedItem !== undefined, 'Confirmed: Trial now appears in /api/trials/rejected ledger after explicit owner rejection');
    assert(verifiedRejectedItem.rejectionReason === 'Off-note in drydown - sour metallic undertone', 'Rejected ledger preserves rejection reason');

    // --- Test 7: Owner Explicit PASS Action (Does NOT appear in Rejected Samples) ---
    console.log('\n--- Test 7: Owner Explicit PASS Decision ---');
    const passRes = await request('POST', `/trials/${testTrialId}/result`, {
      slotIndex: 0,
      position: 'LEFT_ARM_UPPER',
      ownerDecision: 'PASS',
      ownerAssessment: 'Excellent rich amber dry-down retention',
      finalLongevity: '7h',
    });
    assert(passRes.status === 200, 'POST /api/trials/:id/result recorded PASS decision (200 OK)');
    assert(passRes.body.trial.status === 'COMPLETED', 'Trial status transitioned to COMPLETED');
    assert(passRes.body.trial.applications[0].ownerDecision === 'PASS', 'Slot decision is PASS');

    // Verify it no longer appears in Rejected Samples
    const rejectedRes4 = await request('GET', '/trials/rejected');
    const passedItemInRejected = (rejectedRes4.body.rejectedItems || []).find((it) => it.trialId === testTrialId);
    assert(!passedItemInRejected, 'Confirmed: Passed trial does NOT appear in /api/trials/rejected');

    // --- Test 8: Clean Up Test Trial ---
    console.log('\n--- Test 8: Clean Up Test Session ---');
    const deleteRes = await request('DELETE', `/trials/${testTrialId}`);
    assert(deleteRes.status === 200, 'DELETE /api/trials/:id cleaned up test session cleanly');
    testTrialId = null;

    console.log('\n========================================================================');
    console.log('🎉 ALL ENVIRONMENT & STATUS INTEGRITY TESTS PASSED SUCCESSFULLY! (100%)');
    console.log('========================================================================');
  } catch (err) {
    console.error('\n❌ TEST SUITE FAILED:', err.message);
    if (testTrialId) {
      await request('DELETE', `/trials/${testTrialId}`).catch(() => {});
    }
    process.exit(1);
  }
}

runTests();
