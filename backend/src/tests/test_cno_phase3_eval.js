const BASE_URL = 'http://localhost:5001';

async function runTests() {
  console.log('================================================================');
  console.log('   MOTIWALA CNO LIFECYCLE PHASE 3 EVALUATION VERIFICATION SUITE');
  console.log('================================================================\n');

  let testId = null;
  let passedCount = 0;
  let failedCount = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`[PASS] ${message}`);
      passedCount++;
    } else {
      console.error(`[FAIL] ${message}`);
      failedCount++;
    }
  }

  try {
    // 1. Initial State: Atlas CNO collection loaded
    console.log('--- Test 1: Verify Base Registry loaded ---');
    const resBase = await fetch(`${BASE_URL}/api/cno`);
    const dataBase = await resBase.json();
    assert(resBase.status === 200 && dataBase.success === true, 'GET /api/cno returns 200 OK');
    const baselineTotal = dataBase.total;
    assert(baselineTotal >= 18, `Atlas contains baseline records (found ${baselineTotal})`);

    // 2. Weather Endpoint: Open-Meteo Historical Surat Lookup
    console.log('\n--- Test 2: Historical Surat Weather Endpoint ---');
    const resWeatherHist = await fetch(`${BASE_URL}/api/cno/weather?date=2026-11-15`);
    const dataWeatherHist = await resWeatherHist.json();
    assert(resWeatherHist.status === 200 && dataWeatherHist.success === true, 'GET /api/cno/weather?date=2026-11-15 returns 200 OK');
    assert(dataWeatherHist.temperature !== undefined && dataWeatherHist.humidity !== undefined, `Historical weather parsed: ${dataWeatherHist.temperature}, ${dataWeatherHist.humidity} (${dataWeatherHist.source})`);
    assert(dataWeatherHist.coordinates && dataWeatherHist.coordinates.latitude === 21.197705 && dataWeatherHist.coordinates.longitude === 72.822805, 'Coordinates confirmed fixed to Surat warehouse (21.197705, 72.822805)');

    // 3. Weather Endpoint: Fallback / Today weather
    console.log('\n--- Test 3: Current / Fallback Weather Lookup ---');
    const resWeatherNow = await fetch(`${BASE_URL}/api/cno/weather`);
    const dataWeatherNow = await resWeatherNow.json();
    assert(resWeatherNow.status === 200 && dataWeatherNow.success === true, 'GET /api/cno/weather (current) returns 200 OK');
    assert(dataWeatherNow.temperature && dataWeatherNow.humidity, `Current weather returned: ${dataWeatherNow.temperature}`);

    // 4. Create Stage 1 Intake Sample (Status: AWAITING_TRIAL)
    console.log('\n--- Test 4: Create Stage 1 Intake Sample ---');
    const newSamplePayload = {
      sampleDate: '2026-11-20T00:00:00.000Z',
      supplierName: 'Motiwala Laboratory Fine Fragrances',
      code: 'STAGE2-TEST-CODE-01',
      inspiration: 'Oud Wood Private Blend Reserve',
      idealFor: 'Unisex',
      suitableFor: ['Perfume', 'Attar'],
      packageCount: 2,
      sampleQuantity: 100,
      quantityUnit: 'ml',
      price: 5500,
      profile: 'Arabic / Khaliji',
      location: {
        zone: 'Evaluation Bay',
        rackNo: 'R05',
        shelfNo: 'S01',
        boxNo: 'B12',
        notes: 'Top evaluation locker',
      },
      topNotes: ['Cardamom', 'Rosewood', 'Pepper'],
      heartNotes: ['Oud', 'Sandalwood', 'Vetiver'],
      baseNotes: ['Tonka Bean', 'Vanilla', 'Amber'],
      accords: ['Woody', 'Warm Spicy', 'Balsamic'],
    };

    const resCreate = await fetch(`${BASE_URL}/api/cno`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newSamplePayload),
    });
    const dataCreate = await resCreate.json();
    assert(resCreate.status === 201 && dataCreate.success === true, 'Created Stage 1 CNO sample');
    const createdSample = dataCreate.sample;
    testId = createdSample._id;
    assert(createdSample.lifecycleStatus === 'AWAITING_TRIAL', `Initial lifecycle status is AWAITING_TRIAL (found: ${createdSample.lifecycleStatus})`);
    assert(createdSample.evaluations && createdSample.evaluations.length === 0, 'Evaluations array initialized empty');
    assert(createdSample.location?.formatted && createdSample.location.formatted.includes('Evaluation Bay'), `Location formatted: ${createdSample.location?.formatted}`);

    // 5. Start Trial: Lifecycle transition to UNDER_EVALUATION
    console.log('\n--- Test 5: Start Trial -> UNDER_EVALUATION ---');
    const resStart = await fetch(`${BASE_URL}/api/cno/${testId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lifecycleStatus: 'UNDER_EVALUATION' }),
    });
    const dataStart = await resStart.json();
    assert(resStart.status === 200 && dataStart.success === true, 'PUT /api/cno/:id transitioned to UNDER_EVALUATION');
    assert(dataStart.sample.lifecycleStatus === 'UNDER_EVALUATION', 'Sample lifecycle is now UNDER_EVALUATION');

    // 6. Trial #1: Append Evaluation (RETEST_AFTER_MACERATION -> RETEST_REQUIRED)
    console.log('\n--- Test 6: Append Trial #1 (RETEST_AFTER_MACERATION -> RETEST_REQUIRED) ---');
    const trial1Payload = {
      evaluatedBy: 'Hamza Motiwala',
      trialDate: '2026-11-21',
      startTime: '10:00 AM',
      endTime: '12:30 PM',
      durationMinutes: 150,
      blotterLongevity: '8h',
      sprayLongevity: '10h',
      silageRadius: 'MEDIUM',
      temperature: 28.5,
      humidity: 58,
      drydownObservations: 'Woody accord strong, top citrus faded quickly. Needs 10-day maceration.',
      evaluationResult: 'RETEST_AFTER_MACERATION',
    };

    const resTrial1 = await fetch(`${BASE_URL}/api/cno/${testId}/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(trial1Payload),
    });
    const dataTrial1 = await resTrial1.json();
    assert(resTrial1.status === 201 && dataTrial1.success === true, 'POST /api/cno/:id/evaluate succeeded for Trial #1');
    const sampleAfterT1 = dataTrial1.sample;
    assert(sampleAfterT1.lifecycleStatus === 'RETEST_REQUIRED', `Lifecycle transitioned to RETEST_REQUIRED (found: ${sampleAfterT1.lifecycleStatus})`);
    assert(sampleAfterT1.evaluations.length === 1, 'Evaluations array has exactly 1 trial');
    assert(sampleAfterT1.evaluations[0].trialNumber === 1, `Trial #1 number authoritative: ${sampleAfterT1.evaluations[0].trialNumber}`);
    assert(sampleAfterT1.evaluations[0].durationMinutes === 150, `Trial #1 duration: ${sampleAfterT1.evaluations[0].durationMinutes} mins`);
    assert(sampleAfterT1.evaluations[0].evaluatedBy === 'Hamza Motiwala', `Evaluator: ${sampleAfterT1.evaluations[0].evaluatedBy}`);

    // 7. Trial #2: Append Evaluation (PASSED_FOR_PRODUCTION -> APPROVED)
    console.log('\n--- Test 7: Append Trial #2 (PASSED_FOR_PRODUCTION -> APPROVED) ---');
    const trial2Payload = {
      evaluatedBy: 'Hamza Motiwala',
      trialDate: '2026-11-22',
      startTime: '02:00 PM',
      endTime: '05:45 PM',
      durationMinutes: 225,
      blotterLongevity: '12h+',
      sprayLongevity: '14h+',
      silageRadius: 'HIGH',
      temperature: 29.0,
      humidity: 55,
      drydownObservations: 'Post-maceration roundness achieved. Beautiful amber dry-down, excellent silage.',
      evaluationResult: 'PASSED_FOR_PRODUCTION',
    };

    const resTrial2 = await fetch(`${BASE_URL}/api/cno/${testId}/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(trial2Payload),
    });
    const dataTrial2 = await resTrial2.json();
    assert(resTrial2.status === 201 && dataTrial2.success === true, 'POST /api/cno/:id/evaluate succeeded for Trial #2');
    const sampleAfterT2 = dataTrial2.sample;
    assert(sampleAfterT2.lifecycleStatus === 'APPROVED', `Lifecycle transitioned to APPROVED (found: ${sampleAfterT2.lifecycleStatus})`);
    assert(sampleAfterT2.evaluations.length === 2, `Append-only history verified: ${sampleAfterT2.evaluations.length} trials preserved`);
    assert(sampleAfterT2.evaluations[0].trialNumber === 1 && sampleAfterT2.evaluations[1].trialNumber === 2, 'Authoritative sequential trialNumbers: #1 and #2');
    assert(sampleAfterT2.evaluations[0].evaluationResult === 'RETEST_AFTER_MACERATION', 'Trial #1 result preserved intact');
    assert(sampleAfterT2.evaluations[1].evaluationResult === 'PASSED_FOR_PRODUCTION', 'Trial #2 result recorded');

    // 8. Trial #3: Rejection Transition Test (REJECTED_OFF_NOTE -> REJECTED)
    console.log('\n--- Test 8: Append Trial #3 (REJECTED_OFF_NOTE -> REJECTED) ---');
    const trial3Payload = {
      evaluatorName: 'Chief Evaluator',
      trialDate: '2026-11-22',
      result: 'REJECTED_OFF_NOTE',
      dryDownNotes: 'Chemical metallic off-note discovered on fabric test strip.',
    };
    const resTrial3 = await fetch(`${BASE_URL}/api/cno/${testId}/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(trial3Payload),
    });
    const dataTrial3 = await resTrial3.json();
    assert(resTrial3.status === 201 && dataTrial3.sample.lifecycleStatus === 'REJECTED', 'REJECTED_OFF_NOTE mapped cleanly to REJECTED');
    assert(dataTrial3.sample.evaluations.length === 3, 'Evaluations array has 3 sequential trials');

    // 9. Lifecycle Query Filters
    console.log('\n--- Test 9: Lifecycle Query Filtering via GET /api/cno ---');
    const resFilterRejected = await fetch(`${BASE_URL}/api/cno?lifecycleStatus=REJECTED`);
    const dataFilterRejected = await resFilterRejected.json();
    assert(dataFilterRejected.samples.some((s) => s._id === testId), 'Filter ?lifecycleStatus=REJECTED contains our test sample');

    const resFilterApproved = await fetch(`${BASE_URL}/api/cno?lifecycleStatus=APPROVED`);
    const dataFilterApproved = await resFilterApproved.json();
    assert(!dataFilterApproved.samples.some((s) => s._id === testId), 'Filter ?lifecycleStatus=APPROVED does NOT contain the rejected sample');

    // 10. Clean Up Test Sample
    console.log('\n--- Test 10: Clean Up & Integrity Check ---');
    const resDel = await fetch(`${BASE_URL}/api/cno/${testId}`, { method: 'DELETE' });
    const dataDel = await resDel.json();
    assert(resDel.status === 200 && dataDel.success === true, `Deleted test sample ${testId}`);
    testId = null;

    // 11. Final Count Integrity Verification
    const resFinal = await fetch(`${BASE_URL}/api/cno`);
    const dataFinal = await resFinal.json();
    assert(dataFinal.total === baselineTotal, `Atlas CNO collection restored to baseline (${dataFinal.total} records)`);

    // 12. Regression Check: Products and Perfumes collections intact
    console.log('\n--- Test 11: Products and Perfumes Collections Intact ---');
    const resProducts = await fetch(`${BASE_URL}/api/products`);
    const dataProducts = await resProducts.json();
    assert(resProducts.status === 200 && (dataProducts.products || dataProducts.data || Array.isArray(dataProducts)), 'GET /api/products returns 200 OK');

    const resPerfumes = await fetch(`${BASE_URL}/api/perfumes?limit=1`);
    const dataPerfumes = await resPerfumes.json();
    assert(resPerfumes.status === 200 && dataPerfumes.pagination?.total === 74548, `GET /api/perfumes returns 200 OK with all 74,548 perfumes intact (found: ${dataPerfumes.pagination?.total})`);

  } catch (err) {
    console.error('[UNEXPECTED ERROR]', err);
    failedCount++;
  } finally {
    if (testId) {
      try {
        await fetch(`${BASE_URL}/api/cno/${testId}`, { method: 'DELETE' });
        console.log(`Cleaned up test record ${testId} in finally block.`);
      } catch (e) {
        console.error('Failed to cleanup testId in finally block:', e);
      }
    }
  }

  console.log('\n================================================================');
  console.log(`   PHASE 3 VERIFICATION COMPLETE: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log('================================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests();
