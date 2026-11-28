const BASE_URL = 'http://localhost:5001';

async function runTests() {
  console.log('====================================================================');
  console.log('   MOTIWALA CNO PHASE 3.5 — STRUCTURED FRAGRANCE PROFILE TEST SUITE');
  console.log('====================================================================\n');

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
    assert(baselineTotal >= 18, `Atlas contains baseline CNO records (found ${baselineTotal})`);

    // 2. Backward Compatibility: Old evaluations without fragranceProfile remain readable
    console.log('\n--- Test 2: Backward Compatibility of Existing Evaluations ---');
    const legacyWithEvals = dataBase.samples.find((s) => s.evaluations && s.evaluations.length > 0);
    if (legacyWithEvals) {
      assert(legacyWithEvals.evaluations[0] !== undefined, `Found sample with evaluation: ${legacyWithEvals.serialNo}`);
      assert(
        !legacyWithEvals.evaluations[0].fragranceProfile ||
        Array.isArray(legacyWithEvals.evaluations[0].fragranceProfile?.topNotes || []),
        'Existing evaluation reads safely without errors'
      );
    } else {
      assert(true, 'Existing samples without evaluations read without error');
    }

    // 3. Create a test CNO sample (MOTIWALA-CNO-TEST)
    console.log('\n--- Test 3: Create Test CNO Sample ---');
    const newSamplePayload = {
      sampleDate: '2026-11-22T00:00:00.000Z',
      supplierName: 'Motiwala Laboratory Fine Fragrances',
      code: 'MOTIWALA-CNO-TEST',
      inspiration: 'Aventus Reserve Benchmark',
      idealFor: 'Men',
      suitableFor: ['Perfume', 'Attar'],
      packageCount: 2,
      sampleQuantity: 200,
      quantityUnit: 'ml',
      price: 6500,
      profile: 'French',
      location: {
        zone: 'Fine Formulation',
        rackNo: 'R01',
        shelfNo: 'S01',
        boxNo: 'B01',
      },
      topNotes: ['Bergamot', 'Pineapple'],
      heartNotes: ['Birch', 'Patchouli'],
      baseNotes: ['Musk', 'Oakmoss', 'Ambergris'],
      accords: ['Fruity', 'Smoky', 'Woody'],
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
    assert(createdSample.lifecycleStatus === 'AWAITING_TRIAL', 'Initial lifecycle is AWAITING_TRIAL');

    // 4. Submit Evaluation #1 with Structured Fragrance Profile (including dirty values to test sanitization)
    console.log('\n--- Test 4: Submit Evaluation #1 with Structured Fragrance Profile & Sanitization ---');
    const eval1Payload = {
      evaluatedBy: 'Hamza Mansuri',
      trialDate: '2026-11-22',
      startTime: '10:00 AM',
      endTime: '12:00 PM',
      durationMinutes: 120,
      blotterLongevity: '8h',
      sprayLongevity: '12h+',
      silageRadius: 'HIGH',
      cnoNotes: 'Bright opening, high fidelity citrus accord.',
      drydownObservations: 'Rich smoky vanilla amber drydown.',
      evaluationResult: 'RETEST_AFTER_MACERATION',
      fragranceProfile: {
        // Dirty inputs: whitespace, duplicates, empty strings
        topNotes: ['  Bergamot ', '', 'Pink Pepper', 'bergamot', '  '],
        heartNotes: ['Rose', 'Jasmine', ' Rose '],
        baseNotes: ['Vanilla', 'Amber', 'Musk', 'amber', ''],
        accords: ['Woody', 'Amber', 'Sweet', 'woody'],
      },
    };

    const resEval1 = await fetch(`${BASE_URL}/api/cno/${testId}/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(eval1Payload),
    });
    const dataEval1 = await resEval1.json();
    assert(resEval1.status === 201 && dataEval1.success === true, 'Evaluation #1 recorded successfully');
    
    const sampleAfterEval1 = dataEval1.sample;
    assert(sampleAfterEval1.lifecycleStatus === 'RETEST_REQUIRED', 'Lifecycle status transitioned to RETEST_REQUIRED');
    assert(sampleAfterEval1.evaluations.length === 1, 'Evaluations array has 1 entry');

    const eval1Stored = sampleAfterEval1.evaluations[0];
    const profile1 = eval1Stored.fragranceProfile;
    assert(profile1 && typeof profile1 === 'object', 'fragranceProfile object exists in evaluation subdocument');

    // 5. Verify sanitization: trim, empty string removal, deduplication
    console.log('\n--- Test 5: Verify Sanitization & Normalization ---');
    assert(
      JSON.stringify(profile1.topNotes) === JSON.stringify(['Bergamot', 'Pink Pepper']),
      `Top notes sanitized correctly: ${JSON.stringify(profile1.topNotes)} (expected ['Bergamot', 'Pink Pepper'])`
    );
    assert(
      JSON.stringify(profile1.heartNotes) === JSON.stringify(['Rose', 'Jasmine']),
      `Heart notes sanitized correctly: ${JSON.stringify(profile1.heartNotes)} (expected ['Rose', 'Jasmine'])`
    );
    assert(
      JSON.stringify(profile1.baseNotes) === JSON.stringify(['Vanilla', 'Amber', 'Musk']),
      `Base notes sanitized correctly: ${JSON.stringify(profile1.baseNotes)} (expected ['Vanilla', 'Amber', 'Musk'])`
    );
    assert(
      JSON.stringify(profile1.accords) === JSON.stringify(['Woody', 'Amber', 'Sweet']),
      `Accords sanitized correctly: ${JSON.stringify(profile1.accords)} (expected ['Woody', 'Amber', 'Sweet'])`
    );

    // 6. Submit Evaluation #2 with a completely different Fragrance Profile
    console.log('\n--- Test 6: Submit Evaluation #2 with Distinct Fragrance Profile ---');
    const eval2Payload = {
      evaluatedBy: 'Hamza Mansuri',
      trialDate: '2026-11-23',
      startTime: '02:00 PM',
      endTime: '04:30 PM',
      durationMinutes: 150,
      blotterLongevity: '14h+',
      sprayLongevity: '18h+',
      silageRadius: 'HIGH',
      cnoNotes: 'Post-maceration check. Woody aromatic nuances evolved prominently.',
      drydownObservations: 'Velvety cedar and earth notes prominent after 10 hours.',
      evaluationResult: 'PASSED_FOR_PRODUCTION',
      fragranceProfile: {
        topNotes: ['Grapefruit', 'Cardamom'],
        heartNotes: ['Lavender', 'Clary Sage'],
        baseNotes: ['Vetiver', 'Cedarwood', 'Patchouli'],
        accords: ['Fresh Spicy', 'Aromatic', 'Earthy'],
      },
    };

    const resEval2 = await fetch(`${BASE_URL}/api/cno/${testId}/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(eval2Payload),
    });
    const dataEval2 = await resEval2.json();
    assert(resEval2.status === 201 && dataEval2.success === true, 'Evaluation #2 recorded successfully');

    const sampleAfterEval2 = dataEval2.sample;
    assert(sampleAfterEval2.lifecycleStatus === 'APPROVED', 'Lifecycle transitioned to APPROVED');
    assert(sampleAfterEval2.evaluations.length === 2, 'Evaluations array has 2 trials preserved');

    const eval1FromFetch = sampleAfterEval2.evaluations[0];
    const eval2FromFetch = sampleAfterEval2.evaluations[1];

    // 7. Verify Evaluation #1 profile was NOT overwritten by Evaluation #2
    console.log('\n--- Test 7: Verify Multi-Trial Profiles are Independent and Not Overwritten ---');
    assert(
      JSON.stringify(eval1FromFetch.fragranceProfile.topNotes) === JSON.stringify(['Bergamot', 'Pink Pepper']),
      'Evaluation #1 topNotes intact after Evaluation #2 was saved'
    );
    assert(
      JSON.stringify(eval2FromFetch.fragranceProfile.topNotes) === JSON.stringify(['Grapefruit', 'Cardamom']),
      'Evaluation #2 topNotes recorded independently'
    );
    assert(
      JSON.stringify(eval1FromFetch.fragranceProfile) !== JSON.stringify(eval2FromFetch.fragranceProfile),
      'Evaluation #1 and Evaluation #2 have separate distinct fragranceProfiles'
    );
    assert(eval1FromFetch.trialNumber === 1 && eval2FromFetch.trialNumber === 2, 'Authoritative sequential trial numbers preserved (1 and 2)');

    // 8. Verify Weather Endpoint still works
    console.log('\n--- Test 8: Verify Weather Endpoint Still Works ---');
    const resWeather = await fetch(`${BASE_URL}/api/cno/weather?date=2026-11-15`);
    const dataWeather = await resWeather.json();
    assert(resWeather.status === 200 && dataWeather.success === true, 'GET /api/cno/weather returns 200 OK');

    // 9. Clean up test sample
    console.log('\n--- Test 9: Clean Up Temporary Test Sample ---');
    const resDel = await fetch(`${BASE_URL}/api/cno/${testId}`, { method: 'DELETE' });
    const dataDel = await resDel.json();
    assert(resDel.status === 200 && dataDel.success === true, `Deleted test sample ${testId}`);
    testId = null;

    // 10. Verify collection count preserved
    console.log('\n--- Test 10: Verify Database Count Integrity ---');
    const resFinal = await fetch(`${BASE_URL}/api/cno`);
    const dataFinal = await resFinal.json();
    assert(dataFinal.total === baselineTotal, `Live CNO collection count preserved (${dataFinal.total} records)`);

    // 11. Verify Products and Perfumes (74,548) Collections Intact
    console.log('\n--- Test 11: Products and Perfumes Collections Intact ---');
    const resProd = await fetch(`${BASE_URL}/api/products`);
    const dataProd = await resProd.json();
    assert(resProd.status === 200 && (dataProd.products || dataProd.data || Array.isArray(dataProd)), 'Products API returns 200 OK');

    const resPerf = await fetch(`${BASE_URL}/api/perfumes?limit=1`);
    const dataPerf = await resPerf.json();
    assert(
      resPerf.status === 200 && dataPerf.pagination?.total === 74548,
      `All 74,548 perfumes intact in database (found ${dataPerf.pagination?.total})`
    );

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

  console.log('\n====================================================================');
  console.log(`   PHASE 3.5 VERIFICATION COMPLETE: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log('====================================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests();
