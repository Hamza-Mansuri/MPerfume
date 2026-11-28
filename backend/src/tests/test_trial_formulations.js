import http from 'http';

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

async function run() {
  console.log('========================================================================');
  console.log('   TRIAL CHILD FORMULATION SELECTION & BATCH TRACEABILITY TEST');
  console.log('========================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(cond, msg) {
    if (cond) {
      console.log(`[PASS] ${msg}`);
      passed++;
    } else {
      console.error(`[FAIL] ${msg}`);
      failed++;
    }
  }

  try {
    // 1. GET /api/trials/stock-formulations returns formulations list
    console.log('--- Test 1: GET /api/trials/stock-formulations ---');
    const res1 = await request('GET', '/trials/stock-formulations');
    assert(res1.status === 200 && res1.body.success === true, 'Endpoint returns 200 OK and success: true');
    assert(Array.isArray(res1.body.formulations) && res1.body.count > 0, `Returned ${res1.body.count} individual testable formulations`);

    // 2. Query 'poi' returns all 3 child formulations
    console.log('\n--- Test 2: Search supplier "poi" returns all individual child formulations ---');
    const resPoi = await request('GET', '/trials/stock-formulations?q=poi');
    assert(resPoi.status === 200, 'Query "poi" returns 200 OK');
    assert(resPoi.body.count === 3, `Returned exactly 3 formulations for supplier "poi" (got ${resPoi.body.count})`);

    const f456 = resPoi.body.formulations.find((f) => String(f.code).trim() === '456');
    const f567 = resPoi.body.formulations.find((f) => String(f.code).trim() === '567');
    const f678 = resPoi.body.formulations.find((f) => String(f.code).trim() === '678');

    assert(Boolean(f456), 'Formulation Code 456 exists (serial: ' + f456?.serialNo + ', parent: ' + f456?.parentBatchSerial + ')');
    assert(Boolean(f567), 'Formulation Code 567 exists (serial: ' + f567?.serialNo + ', parent: ' + f567?.parentBatchSerial + ')');
    assert(Boolean(f678), 'Formulation Code 678 exists (serial: ' + f678?.serialNo + ', parent: ' + f678?.parentBatchSerial + ')');

    // 3. Independent search by Code
    console.log('\n--- Test 3: Search by individual code ---');
    const resSearch456 = await request('GET', '/trials/stock-formulations?q=456');
    assert(resSearch456.body.formulations.some((f) => f.code === '456'), 'Search "456" includes Code 456');
    assert(!resSearch456.body.formulations.some((f) => f.code === '567'), 'Search "456" does NOT include Code 567');

    const resSearch567 = await request('GET', '/trials/stock-formulations?q=567');
    assert(resSearch567.body.formulations.some((f) => f.code === '567'), 'Search "567" includes Code 567');
    assert(!resSearch567.body.formulations.some((f) => f.code === '456'), 'Search "567" does NOT include Code 456');

    // 4. Create trial session with 3 different formulations from same supplier/batch
    console.log('\n--- Test 4: Create trial with 3 different child formulations from same supplier "poi" ---');
    const trialPayload = {
      title: 'Real-World Multi-Formulation Batch Test (poi)',
      evaluator: 'Hamza Mansuri',
      rejectionRuleThresholdHours: 6,
      applications: [
        {
          position: 'LEFT_ARM_UPPER',
          cnoSampleId: f456.cnoSampleId,
          cnoSerial: f456.serialNo,
          code: f456.code,
          supplierName: f456.supplierName,
          inspiration: f456.inspiration,
          usedInProduct: f456.usedInProduct,
          parentBatchSerial: f456.parentBatchSerial,
          parentBatchId: f456.parentBatchId,
          stageId: f456.stageId,
          profile: f456.profile,
          topNotes: f456.topNotes,
          heartNotes: f456.heartNotes,
          baseNotes: f456.baseNotes,
          accords: f456.accords,
          appliedDate: '2026-11-23',
          appliedTime: '05:45 PM',
          environments: [
            {
              type: 'NORMAL_ROOM',
              temperature: '28°C',
              startTime: '05:45 PM',
              observation: 'Initial test of Code 456 Rose Signature',
            },
          ],
        },
        {
          position: 'LEFT_ARM_LOWER',
          cnoSampleId: f567.cnoSampleId,
          cnoSerial: f567.serialNo,
          code: f567.code,
          supplierName: f567.supplierName,
          inspiration: f567.inspiration,
          usedInProduct: f567.usedInProduct,
          parentBatchSerial: f567.parentBatchSerial,
          parentBatchId: f567.parentBatchId,
          stageId: f567.stageId,
          profile: f567.profile,
          topNotes: f567.topNotes,
          heartNotes: f567.heartNotes,
          baseNotes: f567.baseNotes,
          accords: f567.accords,
          appliedDate: '2026-11-23',
          appliedTime: '05:45 PM',
          environments: [
            {
              type: 'NORMAL_ROOM',
              temperature: '28°C',
              startTime: '05:45 PM',
              observation: 'Initial test of Code 567 Rose Noir',
            },
          ],
        },
        {
          position: 'RIGHT_ARM_UPPER',
          cnoSampleId: f678.cnoSampleId,
          cnoSerial: f678.serialNo,
          code: f678.code,
          supplierName: f678.supplierName,
          inspiration: f678.inspiration,
          usedInProduct: f678.usedInProduct,
          parentBatchSerial: f678.parentBatchSerial,
          parentBatchId: f678.parentBatchId,
          stageId: f678.stageId,
          profile: f678.profile,
          topNotes: f678.topNotes,
          heartNotes: f678.heartNotes,
          baseNotes: f678.baseNotes,
          accords: f678.accords,
          appliedDate: '2026-11-23',
          appliedTime: '05:45 PM',
          environments: [
            {
              type: 'NORMAL_ROOM',
              temperature: '28°C',
              startTime: '05:45 PM',
              observation: 'Initial test of Code 678 Oud Royale',
            },
          ],
        },
      ],
    };

    const resCreate = await request('POST', '/trials', trialPayload);
    assert(resCreate.status === 201 && resCreate.body.success === true, 'POST /api/trials created session (201 Created)');

    const createdTrial = resCreate.body.trial;
    const apps = createdTrial.applications || [];
    assert(apps.length === 3, 'Trial has 3 distinct applications');

    // Verify Slot 0
    const slot0 = apps.find((a) => a.position === 'LEFT_ARM_UPPER');
    assert(slot0?.sampleSnapshot?.cnoSerial === 'CNO-2026-0016-F01', 'LEFT_ARM_UPPER has cnoSerial CNO-2026-0016-F01');
    assert(slot0?.sampleSnapshot?.code === '456', 'LEFT_ARM_UPPER has code 456');
    assert(slot0?.sampleSnapshot?.parentBatchSerial === 'CNO-2026-0016', 'LEFT_ARM_UPPER has parentBatchSerial CNO-2026-0016');

    // Verify Slot 1
    const slot1 = apps.find((a) => a.position === 'LEFT_ARM_LOWER');
    assert(slot1?.sampleSnapshot?.cnoSerial === 'CNO-2026-0016-F02', 'LEFT_ARM_LOWER has cnoSerial CNO-2026-0016-F02');
    assert(slot1?.sampleSnapshot?.code === '567', 'LEFT_ARM_LOWER has code 567');
    assert(slot1?.sampleSnapshot?.parentBatchSerial === 'CNO-2026-0016', 'LEFT_ARM_LOWER has parentBatchSerial CNO-2026-0016');

    // Verify Slot 2
    const slot2 = apps.find((a) => a.position === 'RIGHT_ARM_UPPER');
    assert(slot2?.sampleSnapshot?.cnoSerial === 'CNO-2026-0016-F03', 'RIGHT_ARM_UPPER has cnoSerial CNO-2026-0016-F03');
    assert(slot2?.sampleSnapshot?.code === '678', 'RIGHT_ARM_UPPER has code 678');
    assert(slot2?.sampleSnapshot?.parentBatchSerial === 'CNO-2026-0016', 'RIGHT_ARM_UPPER has parentBatchSerial CNO-2026-0016');

    // 5. Query trials search by child code
    console.log('\n--- Test 5: GET /api/trials?q=567 searches child formulation code ---');
    const resSearchTrial = await request('GET', '/trials?q=567');
    assert(resSearchTrial.status === 200, 'GET /api/trials?q=567 returned 200 OK');
    const foundTrial = resSearchTrial.body.trials.find((t) => t._id === createdTrial._id);
    assert(Boolean(foundTrial), 'Found newly created trial by child formulation code "567"');

    // 6. Clean up test trial
    console.log('\n--- Test 6: Clean up test trial ---');
    const resDel = await request('DELETE', `/trials/${createdTrial._id}`);
    assert(resDel.status === 200 && resDel.body.success === true, 'Test trial deleted cleanly');

    // 7. Verify CNO samples remain untouched
    console.log('\n--- Test 7: Verify parent CNO sample and all 74,548 perfumes remain intact ---');
    const resCno = await request('GET', '/cno');
    assert(resCno.body.success === true, 'CNO endpoint intact');
    const parentPoi = resCno.body.samples.find((s) => s.serialNo === 'CNO-2026-0016');
    assert(Boolean(parentPoi) && parentPoi.totalItems === 3, 'Parent batch CNO-2026-0016 preserved with 3 items');

    const resPerf = await request('GET', '/perfumes?limit=1');
    const perfTotal = resPerf.body.pagination?.total || resPerf.body.total;
    assert(perfTotal === 74548, 'All 74,548 perfumes intact in database (got ' + perfTotal + ')');

  } catch (err) {
    console.error('UNEXPECTED TEST ERROR:', err);
    failed++;
  }

  console.log('\n========================================================================');
  console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log('========================================================================');

  process.exit(failed > 0 ? 1 : 0);
}

run();
