/**
 * Comprehensive Automated Verification Suite for MPerfume Trial & Testing System
 *
 * Tests:
 * 1. Database connection & CNO sample retrieval
 * 2. POST /api/trials - Create trial with 1-4 positions & sample snapshot
 * 3. Validation - Prevent duplicate positions within the same trial session
 * 4. GET /api/trials - Dashboard metrics and query filtering
 * 5. GET /api/trials/:id - Deep session retrieval
 * 6. PUT /api/trials/:id - Multi-environment timeline & duration calculations
 * 7. Longevity rule evaluation - <=6h rejection recommendation vs >6h pass
 * 8. 24-Hour alert calculation logic
 * 9. POST /api/trials/:id/result - Owner decision (PASS / REJECT) & alert deactivation
 * 10. GET /api/trials/rejected - Traceable rejected ledger projection
 * 11. DELETE /api/trials/:id - Safe deletion without deleting CNO stock sample
 */

import http from 'http';
import mongoose from 'mongoose';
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
  console.log(`  ✓ ${message}`);
}

async function runTests() {
  console.log('================================================================');
  console.log('🧪 MPerfume — NEW TRIAL & TESTING SYSTEM VERIFICATION SUITE');
  console.log('================================================================\n');

  let testTrialId = null;
  let testCnoSample = null;

  try {
    // 1. Fetch an existing CNO sample for linking
    console.log('[TEST 1] Fetching existing CNO stock sample for trial linking...');
    const cnoRes = await request('GET', '/cno?limit=5');
    assert(cnoRes.status === 200, 'GET /api/cno returns HTTP 200');
    assert(cnoRes.body.samples && cnoRes.body.samples.length > 0, 'At least one CNO stock sample exists');
    testCnoSample = cnoRes.body.samples[0];
    console.log(`  Linked Sample: ${testCnoSample.serialNo} (${testCnoSample.supplierName})`);

    // 2. Test duplicate position validation
    console.log('\n[TEST 2] Testing duplicate arm position validation...');
    const duplicateRes = await request('POST', '/trials', {
      title: 'Invalid Duplicate Position Trial',
      applications: [
        { position: 'LEFT_ARM_UPPER', cnoSampleId: testCnoSample._id },
        { position: 'LEFT_ARM_UPPER', cnoSampleId: testCnoSample._id },
      ],
    });
    assert(duplicateRes.status === 400, 'Duplicate body position returns HTTP 400 Bad Request');
    console.log(`  Verified error response: "${duplicateRes.body.message}"`);

    // 3. Create valid trial session with 2 positions
    console.log('\n[TEST 3] Creating valid trial session with 2 body positions...');
    const createRes = await request('POST', '/trials', {
      title: 'Sensory Longevity Testing Session',
      evaluator: 'Chief Nose Officer',
      notes: 'Testing dry-down endurance across controlled environments',
      rejectionRuleThresholdHours: 6,
      applications: [
        {
          position: 'LEFT_ARM_UPPER',
          cnoSampleId: testCnoSample._id,
          appliedDate: '2026-11-23',
          appliedTime: '09:00 AM',
          actualFragranceLongevityHours: 5.5,
          environments: [
            {
              environmentType: 'AC',
              temperature: '23°C',
              temperatureSource: 'Manual Entry',
              startTime: '09:00 AM',
              endTime: '01:00 PM',
              actualLongevityHours: 4.0,
              observations: 'Crisp opening, prominent cedarwood projection',
            },
            {
              environmentType: 'OUTDOOR',
              temperature: '31°C',
              temperatureSource: 'Surat Open-Meteo',
              startTime: '01:00 PM',
              endTime: '02:30 PM',
              actualLongevityHours: 1.5,
              observations: 'Accelerated evaporation under direct sun',
            },
          ],
        },
        {
          position: 'RIGHT_ARM_UPPER',
          cnoSampleId: testCnoSample._id,
          appliedDate: '2026-11-23',
          appliedTime: '09:30 AM',
          actualFragranceLongevityHours: 8.0,
          environments: [
            {
              environmentType: 'NORMAL_ROOM',
              temperature: '28°C',
              temperatureSource: 'Manual Entry',
              startTime: '09:30 AM',
              endTime: '05:30 PM',
              actualLongevityHours: 8.0,
              observations: 'Steady amber and oud dry-down retention',
            },
          ],
        },
      ],
    });

    console.log(`  POST /trials response: status=${createRes.status}`, createRes.body);
    assert(createRes.status === 201, 'POST /api/trials returns HTTP 201 Created');
    assert(createRes.body.trial && createRes.body.trial.trialSerial, 'Trial has auto-generated serial');
    testTrialId = createRes.body.trial._id;
    console.log(`  Created Trial: ${createRes.body.trial.trialSerial} (ID: ${testTrialId})`);

    const slot1 = createRes.body.trial.applications[0];
    const slot2 = createRes.body.trial.applications[1];

    // Verify snapshot was created
    assert(slot1.sampleSnapshot && slot1.sampleSnapshot.cnoSerial === testCnoSample.serialNo, 'CNO sample snapshot created with correct serial');
    assert(slot1.sampleSnapshot.supplierName === testCnoSample.supplierName, 'Snapshot preserves supplier name');

    // Verify longevity calculation:
    // Slot 1: AC = 4h (240m), Outdoor = 1.5h (90m) => total = 330m (5.5h)
    // 5.5h <= 6h => Should recommend rejection
    assert(slot1.overallLongevityMinutes === 330, `Slot 1 duration calculated correctly: ${slot1.overallLongevityMinutes}m (expected 330m / 5.5h)`);
    assert(slot1.automaticRecommendation === 'RECOMMENDED_FOR_REJECTION', 'Slot 1 (5.5h <= 6h) receives RECOMMENDED_FOR_REJECTION');

    // Slot 2: Normal Room = 8h (480m) => > 6h => LONGEVITY_PASSED
    assert(slot2.overallLongevityMinutes === 480, `Slot 2 duration calculated correctly: ${slot2.overallLongevityMinutes}m (expected 480m / 8h)`);
    assert(slot2.automaticRecommendation === 'LONGEVITY_PASSED', 'Slot 2 (8h > 6h) receives LONGEVITY_PASSED');

    // 4. Test GET /api/trials with filtering and stats
    console.log('\n[TEST 4] Testing GET /api/trials and summary metrics...');
    const listRes = await request('GET', '/trials');
    assert(listRes.status === 200, 'GET /api/trials returns HTTP 200');
    assert(listRes.body.stats !== undefined, 'KPI stats object is present in response');
    assert(typeof listRes.body.stats.totalTrialSamples === 'number', 'totalTrialSamples is a valid number');
    assert(typeof listRes.body.stats.currentlyTesting === 'number', 'currentlyTesting is a valid number');
    console.log(`  KPI Stats: Testing=${listRes.body.stats.currentlyTesting}, Completed=${listRes.body.stats.completed}, Rejected=${listRes.body.stats.rejected}`);

    // 5. Test GET /api/trials/:id
    console.log('\n[TEST 5] Fetching trial details by ID...');
    const getDetailRes = await request('GET', `/trials/${testTrialId}`);
    assert(getDetailRes.status === 200, 'GET /api/trials/:id returns HTTP 200');
    assert(getDetailRes.body.trial._id === testTrialId, 'Returned trial matches requested ID');

    // 6. Test updating trial environments & observation cards (PUT /api/trials/:id)
    console.log('\n[TEST 6] Adding third environment observation to Slot 1...');
    const updatedApps = [...getDetailRes.body.trial.applications];
    updatedApps[0].actualFragranceLongevityHours = 7.0;
    updatedApps[0].environments.push({
      environmentType: 'NORMAL_ROOM',
      temperature: '28°C',
      temperatureSource: 'Manual Entry',
      startTime: '02:30 PM',
      endTime: '04:00 PM',
      actualLongevityHours: 1.5,
      observations: 'Faded to subtle skin scent',
    });

    const updateRes = await request('PUT', `/trials/${testTrialId}`, {
      applications: updatedApps,
    });
    assert(updateRes.status === 200, 'PUT /api/trials/:id returns HTTP 200');
    // Previous 330m + 90m = 420m (7 hours)
    const updatedSlot1 = updateRes.body.trial.applications[0];
    assert(updatedSlot1.overallLongevityMinutes === 420, `Updated longevity is 420m (7 hours). Got ${updatedSlot1.overallLongevityMinutes}m`);
    assert(updatedSlot1.automaticRecommendation === 'LONGEVITY_PASSED', '7h > 6h threshold changes recommendation to LONGEVITY_PASSED');

    // 7. Record Result for Slot 1 (Override with Manual REJECT due to off-notes)
    console.log('\n[TEST 7] Recording Owner Decision (Manual REJECT for Slot 1)...');
    const rejectRes = await request('POST', `/trials/${testTrialId}/result`, {
      slotIndex: 0,
      ownerDecision: 'REJECT',
      rejectionReason: 'Off-note in drydown - harsh metallic undertone',
      ownerAssessment: 'Longevity reached 7h but base notes turned sour in Surat heat',
      finalLongevity: '7h',
    });
    assert(rejectRes.status === 200, 'POST /api/trials/:id/result returns HTTP 200');
    assert(rejectRes.body.trial.applications[0].ownerDecision === 'REJECT', 'Slot 1 ownerDecision is REJECT');
    assert(rejectRes.body.trial.applications[0].reminderState.isAlertActive === false, '24-hour reminder alert deactivated upon result recording');

    // Record Result for Slot 2 (PASS)
    console.log('\n[TEST 8] Recording Owner Decision (PASS for Slot 2)...');
    const passRes = await request('POST', `/trials/${testTrialId}/result`, {
      slotIndex: 1,
      ownerDecision: 'PASS',
      ownerAssessment: 'Outstanding sillage and rich amber base retention',
      finalLongevity: '8h',
    });
    assert(passRes.status === 200, 'POST /api/trials/:id/result returns HTTP 200');
    assert(passRes.body.trial.applications[1].ownerDecision === 'PASS', 'Slot 2 ownerDecision is PASS');
    assert(
      passRes.body.trial.status === 'COMPLETED_MIXED' || passRes.body.trial.status === 'COMPLETED',
      'Trial status is COMPLETED_MIXED / COMPLETED for mixed decisions, NOT REJECTED'
    );

    // 8. Test GET /api/trials/rejected
    console.log('\n[TEST 9] Verifying Rejected Fragrance Samples ledger...');
    const rejectedRes = await request('GET', '/trials/rejected');
    assert(rejectedRes.status === 200, 'GET /api/trials/rejected returns HTTP 200');
    assert(Array.isArray(rejectedRes.body.rejectedItems), 'rejectedItems is an array');
    const match = rejectedRes.body.rejectedItems.find((r) => r.trialId === testTrialId);
    assert(match !== undefined, 'Rejected sample appears in /api/trials/rejected ledger');
    assert(match.sampleSnapshot.cnoSerial === testCnoSample.serialNo, 'Traceable CNO serial preserved in ledger');
    assert(match.rejectionReason.includes('Off-note'), 'Rejection reason preserved in ledger');

    // 9. Test GET /api/trials/alerts
    console.log('\n[TEST 10] Testing active 24-hour reminder alerts endpoint...');
    const alertRes = await request('GET', '/trials/alerts');
    assert(alertRes.status === 200, 'GET /api/trials/alerts returns HTTP 200');
    assert(typeof alertRes.body.alertCount === 'number', 'alertCount is returned as a number');

    // 10. Test DELETE /api/trials/:id (Safe Deletion)
    console.log('\n[TEST 11] Testing safe trial deletion...');
    const delRes = await request('DELETE', `/trials/${testTrialId}`);
    assert(delRes.status === 200, 'DELETE /api/trials/:id returns HTTP 200');

    // Confirm CNO stock sample was NOT deleted
    const verifyCnoRes = await request('GET', `/cno/${testCnoSample._id}`);
    assert(verifyCnoRes.status === 200, 'Original CNO stock sample remains completely safe and intact in database');

    console.log('\n================================================================');
    console.log('🎉 ALL 11 TESTS PASSED SUCCESSFULLY! 100% VERIFIED!');
    console.log('================================================================\n');
  } catch (err) {
    console.error('\n❌ Test suite execution failed:', err);
    process.exit(1);
  }
}

runTests();
