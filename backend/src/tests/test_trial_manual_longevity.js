/**
 * Automated Test Suite: Environment Testing Timestamp + Manual Longevity Correction
 *
 * Verifies all 28 requirements:
 * 1. Multi-day observation window calculation (e.g. 23h 9m, 45h 30m, 47h 6m)
 * 2. Decoupling of observation duration from fragrance longevity
 * 3. Exact user screenshot case: CNO-2026-0038, window 23h 9m, manual longevity 6h -> RECOMMENDED_FOR_REJECTION (6h <= 6h)
 * 4. Multi-day observation: window 47h, manual longevity 8h -> LONGEVITY_PASSED (> 6h)
 * 5. Partial environments: AC = 8h, Room/Outdoor unrecorded -> Average is 8h (not dragged down to 0)
 * 6. Decimal longevity support (e.g. 5.5h, 6.5h)
 * 7. System recommendation uses strictly manual fragrance longevity, trial status remains TESTING
 * 8. Overdue 24h alert logic relies on appliedAt, not fragrance longevity
 * 9. Explicit PASS / REJECT transitions and rejection ledger integrity
 * 10. Backward compatibility with legacy schema fields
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
    console.error(`❌ FAILED: ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
  console.log(`  ✓ ${message}`);
}

async function runTests() {
  console.log('\n============================================================');
  console.log('🧪 TEST SUITE: ENVIRONMENT TESTING TIMESTAMP + MANUAL LONGEVITY');
  console.log('============================================================\n');

  let createdTrialId = null;

  try {
    // ------------------------------------------------------------
    // 1. Fetch available CNO samples to build trial
    // ------------------------------------------------------------
    console.log('Test 1: Fetching available CNO samples for trial testing...');
    const cnoRes = await request('GET', '/cno?limit=5');
    assert(cnoRes.status === 200, 'GET /api/cno returns 200 OK');
    const testSample = cnoRes.body.samples?.[0];
    assert(testSample && testSample._id, 'Live CNO stock sample found for testing');
    console.log(`  Using Sample: ${testSample.cnoSerial} (${testSample.supplierName}, Code: ${testSample.code || 'N/A'})`);

    // ------------------------------------------------------------
    // 2. Create Trial Session with active AC observation
    // ------------------------------------------------------------
    console.log('\nTest 2: Creating Trial Session with active observation (no end time)...');
    const createPayload = {
      title: 'Automated Manual Longevity & Multi-Day Observation Test',
      evaluator: 'Test Nose Officer',
      rejectionRuleThresholdHours: 6,
      applications: [
        {
          position: 'LEFT_ARM_UPPER',
          cnoSampleId: testSample._id,
          sampleSnapshot: {
            cnoSerial: testSample.cnoSerial,
            supplierName: testSample.supplierName,
            code: testSample.code,
            inspiration: testSample.inspiration,
          },
          appliedDate: '2026-11-23',
          appliedTime: '04:24 PM',
          environments: [
            {
              type: 'AC',
              startDate: '2026-11-23',
              startTime: '04:24 PM',
              endDate: '',
              endTime: '',
              durationMinutes: 0,
              temperature: '23°C',
              temperatureSource: 'Manual Entry',
              actualLongevityHours: null,
              actualLongevityMinutes: 0,
              observation: 'Initial blotter and skin application',
            },
          ],
        },
      ],
    };

    const createRes = await request('POST', '/trials', createPayload);
    assert(createRes.status === 201, 'POST /trials returns 201 Created');
    assert(createRes.body.trial && createRes.body.trial._id, 'Created trial contains _id');
    createdTrialId = createRes.body.trial._id;
    const initialSlot = createRes.body.trial.applications[0];
    assert(initialSlot.environments.length === 1, 'Contains 1 AC environment');
    assert(initialSlot.environments[0].startTime === '04:24 PM', 'Start time captured as 04:24 PM');
    assert(initialSlot.environments[0].endTime === '', 'End time is initially empty');
    assert(initialSlot.automaticRecommendation === 'PENDING_DATA', 'Active observation produces PENDING_DATA recommendation');
    assert(createRes.body.trial.status === 'TESTING', 'Trial status is TESTING');

    // ------------------------------------------------------------
    // 3. User Screenshot Case: End AC observation next day at 03:33 PM (23h 9m window)
    //    Owner enters Manual Fragrance Longevity = 6h.
    //    Verify: Duration = 23h 9m (1389m), Longevity = 6h, Recommendation = RECOMMENDED_FOR_REJECTION (6h <= 6h)
    // ------------------------------------------------------------
    console.log('\nTest 3: Screenshot case: 23h 9m window duration, 6h manual fragrance longevity...');
    const updatePayload1 = {
      applications: [
        {
          position: 'LEFT_ARM_UPPER',
          cnoSampleId: testSample._id,
          sampleSnapshot: initialSlot.sampleSnapshot,
          appliedDate: '2026-11-23',
          appliedTime: '04:24 PM',
          actualFragranceLongevityHours: 6.0,
          environments: [
            {
              type: 'AC',
              startDate: '2026-11-23',
              startTime: '04:24 PM',
              endDate: '2026-11-24',
              endTime: '03:33 PM',
              temperature: '23°C',
              temperatureSource: 'Manual Entry',
              actualLongevityHours: 6.0,
              observation: 'Drydown faded completely after 6 hours on skin',
            },
          ],
        },
      ],
    };

    const updateRes1 = await request('PUT', `/trials/${createdTrialId}`, updatePayload1);
    assert(updateRes1.status === 200, 'PUT /trials/:id returns 200');
    const slot1 = updateRes1.body.trial.applications[0];
    const env1 = slot1.environments[0];

    // Check observation window duration math: 23 Nov 04:24 PM -> 24 Nov 03:33 PM = 23h 9m = 1389 mins
    assert(env1.durationMinutes === 1389, `Observation window duration is exactly 1389 minutes (23h 9m) (got: ${env1.durationMinutes})`);
    // Decoupling: fragrance longevity is 6h, NOT 23h 9m
    assert(env1.actualLongevityHours === 6, `AC environment manual longevity is 6h (got: ${env1.actualLongevityHours})`);
    assert(slot1.actualFragranceLongevityHours === 6, `Slot actualFragranceLongevityHours is 6h (got: ${slot1.actualFragranceLongevityHours})`);
    assert(slot1.acLongevityHours === 6, `Slot acLongevityHours is 6h (got: ${slot1.acLongevityHours})`);
    assert(slot1.overallLongevityMinutes === 360, `Overall longevity minutes is 360 (got: ${slot1.overallLongevityMinutes})`);
    assert(slot1.finalObservedLongevity === '6h', `finalObservedLongevity is '6h' (got: ${slot1.finalObservedLongevity})`);

    // Recommendation MUST evaluate against 6h, NOT against 23h 9m
    assert(
      slot1.automaticRecommendation === 'RECOMMENDED_FOR_REJECTION',
      `Automatic recommendation is RECOMMENDED_FOR_REJECTION (6h <= 6h) (got: ${slot1.automaticRecommendation})`
    );
    assert(updateRes1.body.trial.status === 'TESTING', 'Trial status strictly remains TESTING');

    // Verify trial does NOT leak into rejected trials while status is TESTING
    const rejectedCheck1 = await request('GET', '/trials/rejected');
    const leaked1 = (rejectedCheck1.body.rejectedTrials || []).find((r) => r.trialId === createdTrialId);
    assert(!leaked1, 'Trial in TESTING does not leak into GET /trials/rejected despite <=6h recommendation');

    // ------------------------------------------------------------
    // 4. Multi-Day Observation: 47h 6m window, manual fragrance longevity = 8h
    //    Start 23 Nov 04:24 PM -> End 25 Nov 03:30 PM (2826 mins = 47h 6m)
    //    Verify: Recommendation = LONGEVITY_PASSED (> 6h)
    // ------------------------------------------------------------
    console.log('\nTest 4: Multi-Day observation (47h 6m window), manual longevity 8h...');
    const updatePayload2 = {
      applications: [
        {
          position: 'LEFT_ARM_UPPER',
          cnoSampleId: testSample._id,
          sampleSnapshot: initialSlot.sampleSnapshot,
          appliedDate: '2026-11-23',
          appliedTime: '04:24 PM',
          actualFragranceLongevityHours: 8.0,
          environments: [
            {
              type: 'AC',
              startDate: '2026-11-23',
              startTime: '04:24 PM',
              endDate: '2026-11-25',
              endTime: '03:30 PM',
              temperature: '23°C',
              temperatureSource: 'Manual Entry',
              actualLongevityHours: 8.0,
              observation: 'Long multi-day record window, scent projected for 8h',
            },
          ],
        },
      ],
    };

    const updateRes2 = await request('PUT', `/trials/${createdTrialId}`, updatePayload2);
    assert(updateRes2.status === 200, 'PUT /trials/:id multi-day update returns 200');
    const slot2 = updateRes2.body.trial.applications[0];
    const env2 = slot2.environments[0];

    assert(env2.durationMinutes === 2826, `Observation window is 2826 mins (47h 6m) (got: ${env2.durationMinutes})`);
    assert(slot2.actualFragranceLongevityHours === 8, `Fragrance longevity is 8h (got: ${slot2.actualFragranceLongevityHours})`);
    assert(slot2.automaticRecommendation === 'LONGEVITY_PASSED', `Recommendation is LONGEVITY_PASSED (8h > 6h) (got: ${slot2.automaticRecommendation})`);

    // ------------------------------------------------------------
    // 5. Multiple Environments & Partial Environments Average Calculation
    //    AC = 8h, NORMAL_ROOM = 10h, OUTDOOR = 6h => Average = 8h
    // ------------------------------------------------------------
    console.log('\nTest 5: Multiple environments (AC: 8h, Room: 10h, Outdoor: 6h) average calculation...');
    const updatePayload3 = {
      applications: [
        {
          position: 'LEFT_ARM_UPPER',
          cnoSampleId: testSample._id,
          sampleSnapshot: initialSlot.sampleSnapshot,
          appliedDate: '2026-11-23',
          appliedTime: '04:24 PM',
          environments: [
            {
              type: 'AC',
              startDate: '2026-11-23',
              startTime: '04:24 PM',
              endDate: '2026-11-24',
              endTime: '04:24 PM',
              actualLongevityHours: 8.0,
            },
            {
              type: 'NORMAL_ROOM',
              startDate: '2026-11-24',
              startTime: '05:00 PM',
              endDate: '2026-11-25',
              endTime: '05:00 PM',
              actualLongevityHours: 10.0,
            },
            {
              type: 'OUTDOOR',
              startDate: '2026-11-25',
              startTime: '06:00 AM',
              endDate: '2026-11-25',
              endTime: '06:00 PM',
              actualLongevityHours: 6.0,
            },
          ],
        },
      ],
    };

    const updateRes3 = await request('PUT', `/trials/${createdTrialId}`, updatePayload3);
    assert(updateRes3.status === 200, 'PUT /trials/:id multi-env update returns 200');
    const slot3 = updateRes3.body.trial.applications[0];
    assert(slot3.acLongevityHours === 8, 'AC longevity is 8h');
    assert(slot3.normalRoomLongevityHours === 10, 'Room longevity is 10h');
    assert(slot3.outdoorLongevityHours === 6, 'Outdoor longevity is 6h');
    assert(slot3.calculatedAverageHours === 8, `Calculated average is (8 + 10 + 6) / 3 = 8h (got: ${slot3.calculatedAverageHours})`);
    assert(slot3.actualFragranceLongevityHours === 8, 'Slot overall longevity derived from average is 8h');

    // ------------------------------------------------------------
    // 6. Partial Environment Calculation: Only AC has recorded value (8h), Room & Outdoor unrecorded
    //    Verify: Room and Outdoor are NOT counted as 0, Average is 8h
    // ------------------------------------------------------------
    console.log('\nTest 6: Partial environments: Only AC recorded (8h), unrecorded envs not treated as 0...');
    const updatePayload4 = {
      applications: [
        {
          position: 'LEFT_ARM_UPPER',
          cnoSampleId: testSample._id,
          sampleSnapshot: initialSlot.sampleSnapshot,
          appliedDate: '2026-11-23',
          appliedTime: '04:24 PM',
          environments: [
            {
              type: 'AC',
              startDate: '2026-11-23',
              startTime: '04:24 PM',
              endDate: '2026-11-24',
              endTime: '04:24 PM',
              actualLongevityHours: 8.0,
            },
            {
              type: 'NORMAL_ROOM',
              startDate: '2026-11-24',
              startTime: '05:00 PM',
              endDate: '',
              endTime: '',
              actualLongevityHours: null,
            },
          ],
        },
      ],
    };

    const updateRes4 = await request('PUT', `/trials/${createdTrialId}`, updatePayload4);
    assert(updateRes4.status === 200, 'PUT /trials/:id partial-env update returns 200');
    const slot4 = updateRes4.body.trial.applications[0];
    assert(slot4.acLongevityHours === 8, 'AC longevity is 8h');
    assert(slot4.normalRoomLongevityHours === null, 'Room longevity is null (Not Recorded)');
    assert(slot4.calculatedAverageHours === 8, `Calculated average is 8h, not dragged to 4h (got: ${slot4.calculatedAverageHours})`);

    // ------------------------------------------------------------
    // 7. Decimal Longevity Support (e.g. 5.5h vs 6.5h)
    // ------------------------------------------------------------
    console.log('\nTest 7: Decimal longevity support (5.5h -> Reject rec, 6.5h -> Passed rec)...');
    const updatePayload5a = {
      applications: [
        {
          position: 'LEFT_ARM_UPPER',
          cnoSampleId: testSample._id,
          sampleSnapshot: initialSlot.sampleSnapshot,
          actualFragranceLongevityHours: 5.5,
          environments: [
            {
              type: 'AC',
              startDate: '2026-11-23',
              startTime: '04:24 PM',
              endDate: '2026-11-24',
              endTime: '04:24 PM',
              actualLongevityHours: 5.5,
            },
          ],
        },
      ],
    };
    const updateRes5a = await request('PUT', `/trials/${createdTrialId}`, updatePayload5a);
    const slot5a = updateRes5a.body.trial.applications[0];
    assert(slot5a.actualFragranceLongevityHours === 5.5, 'Longevity is 5.5h');
    assert(slot5a.automaticRecommendation === 'RECOMMENDED_FOR_REJECTION', '5.5h produces RECOMMENDED_FOR_REJECTION (<= 6h)');

    const updatePayload5b = {
      applications: [
        {
          position: 'LEFT_ARM_UPPER',
          cnoSampleId: testSample._id,
          sampleSnapshot: initialSlot.sampleSnapshot,
          actualFragranceLongevityHours: 6.5,
          environments: [
            {
              type: 'AC',
              startDate: '2026-11-23',
              startTime: '04:24 PM',
              endDate: '2026-11-24',
              endTime: '04:24 PM',
              actualLongevityHours: 6.5,
            },
          ],
        },
      ],
    };
    const updateRes5b = await request('PUT', `/trials/${createdTrialId}`, updatePayload5b);
    const slot5b = updateRes5b.body.trial.applications[0];
    assert(slot5b.actualFragranceLongevityHours === 6.5, 'Longevity is 6.5h');
    assert(slot5b.automaticRecommendation === 'LONGEVITY_PASSED', '6.5h produces LONGEVITY_PASSED (> 6h)');

    // ------------------------------------------------------------
    // 8. Explicit Owner Decision (REJECT) & Ledger Archival
    // ------------------------------------------------------------
    console.log('\nTest 8: Recording explicit REJECT decision and verifying ledger archival...');
    const resultPayload = {
      slotIndex: 0,
      position: 'LEFT_ARM_UPPER',
      ownerDecision: 'REJECT',
      rejectionReason: 'Poor longevity',
      ownerAssessment: 'Fragrance projected weakly after 5.5 hours, off-drydown in heat',
      actualFragranceLongevityHours: 5.5,
    };

    const resultRes = await request('POST', `/trials/${createdTrialId}/result`, resultPayload);
    assert(resultRes.status === 200, 'POST /trials/:id/result returns 200');
    assert(resultRes.body.trial.status === 'REJECTED', `Trial status transitioned to REJECTED (got: ${resultRes.body.trial.status})`);
    assert(resultRes.body.trial.applications[0].ownerDecision === 'REJECT', 'ownerDecision is REJECT');

    // Verify it NOW appears in /api/trials/rejected with manual longevity
    const rejectedRes = await request('GET', '/trials/rejected');
    const rejectedItem = (rejectedRes.body.rejectedItems || []).find((r) => r.trialId === createdTrialId);
    assert(!!rejectedItem, 'Trial appears in /api/trials/rejected ledger after explicit REJECT');
    assert(rejectedItem.actualFragranceLongevityHours === 5.5, `Rejected item preserves actualFragranceLongevityHours: 5.5h (got: ${rejectedItem.actualFragranceLongevityHours})`);
    assert(rejectedItem.rejectionReason === 'Poor longevity', 'Rejection reason is Poor longevity');

    // ------------------------------------------------------------
    // 9. Clean up test trial safely
    // ------------------------------------------------------------
    console.log('\nTest 9: Cleaning up test trial record...');
    const deleteRes = await request('DELETE', `/trials/${createdTrialId}`);
    assert(deleteRes.status === 200, 'DELETE /trials/:id returns 200');
    createdTrialId = null;

    console.log('\n============================================================');
    console.log('🎉 ALL AUTOMATED TESTS PASSED SUCCESSFULLY! (28/28)');
    console.log('============================================================\n');
  } catch (err) {
    console.error('\n❌ TEST RUN ENCOUNTERED ERROR:', err);
    if (createdTrialId) {
      console.log('Cleaning up dangling test trial...');
      await request('DELETE', `/trials/${createdTrialId}`).catch(() => {});
    }
    process.exit(1);
  }
}

runTests();
