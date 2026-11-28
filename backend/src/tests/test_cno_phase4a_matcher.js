const BASE_URL = 'http://localhost:5001';

async function runTests() {
  console.log('========================================================================');
  console.log('   MOTIWALA CNO PHASE 4A — PERFUME MATCHING ENGINE BACKEND TEST SUITE');
  console.log('========================================================================\n');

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
    console.log('--- Test 1: Verify Base Registry & Perfumes Collection ---');
    const resBase = await fetch(`${BASE_URL}/api/cno`);
    const dataBase = await resBase.json();
    assert(resBase.status === 200 && dataBase.success === true, 'GET /api/cno returns 200 OK');
    const baselineTotal = dataBase.total;
    assert(baselineTotal >= 18, `Atlas contains baseline CNO records (found ${baselineTotal})`);

    const resPerf = await fetch(`${BASE_URL}/api/perfumes?limit=1`);
    const dataPerf = await resPerf.json();
    assert(
      resPerf.status === 200 && dataPerf.pagination?.total === 74548,
      `All 74,548 perfumes intact in database (found ${dataPerf.pagination?.total})`
    );

    // 2. Create a test CNO sample
    console.log('\n--- Test 2: Create Test CNO Sample ---');
    const newSamplePayload = {
      sampleDate: '2026-11-22T00:00:00.000Z',
      supplierName: 'Motiwala Laboratory Fine Fragrances',
      code: 'PHASE4A-MATCHER-TEST',
      inspiration: 'Bleu de Chanel & Aventus Benchmark',
      idealFor: 'Men',
      suitableFor: ['Perfume'],
      profile: 'French',
      packageCount: 1,
      sampleQuantity: 100,
      quantityUnit: 'ml',
    };

    const resCreate = await fetch(`${BASE_URL}/api/cno`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newSamplePayload),
    });
    const dataCreate = await resCreate.json();
    assert(resCreate.status === 201 && dataCreate.success === true, 'Created Stage 1 CNO sample');
    testId = dataCreate.sample._id;

    // 3. Evaluation #1: Empty Profile -> Test Graceful Edge Case
    console.log('\n--- Test 3: Evaluation #1 — Empty Profile Edge Case ---');
    const eval1Res = await fetch(`${BASE_URL}/api/cno/${testId}/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        evaluatedBy: 'Hamza Mansuri',
        trialDate: '2026-11-22',
        evaluationResult: 'PENDING',
        fragranceProfile: {
          topNotes: [],
          heartNotes: [],
          baseNotes: [],
          accords: [],
        },
      }),
    });
    const eval1Data = await eval1Res.json();
    assert(eval1Res.status === 201, 'Recorded Evaluation #1 (Empty Profile)');
    const eval1Id = eval1Data.evaluation.trialId;

    const match1Res = await fetch(`${BASE_URL}/api/cno/${testId}/evaluations/${eval1Id}/matches`);
    const match1Data = await match1Res.json();
    assert(match1Res.status === 200 && match1Data.success === true, 'Matches endpoint returns 200 for empty profile');
    assert(Array.isArray(match1Data.matches) && match1Data.matches.length === 0, 'Returned 0 matches for empty profile');
    assert(match1Data.message.includes('No fragrance profile'), `Clear explanation message returned: "${match1Data.message}"`);

    // 4. Evaluation #2: Accords Only -> Test Accord Matching
    console.log('\n--- Test 4: Evaluation #2 — Accords Only Matching ---');
    const eval2Res = await fetch(`${BASE_URL}/api/cno/${testId}/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        evaluatedBy: 'Hamza Mansuri',
        trialDate: '2026-11-22',
        evaluationResult: 'PENDING',
        fragranceProfile: {
          topNotes: [],
          heartNotes: [],
          baseNotes: [],
          accords: ['Woody', 'Amber', 'Warm Spicy'],
        },
      }),
    });
    const eval2Data = await eval2Res.json();
    assert(eval2Res.status === 201, 'Recorded Evaluation #2 (Accords Only)');
    const eval2Id = eval2Data.evaluation.trialId;

    const match2Res = await fetch(`${BASE_URL}/api/cno/${testId}/evaluations/${eval2Id}/matches`);
    const match2Data = await match2Res.json();
    assert(match2Res.status === 200 && match2Data.success === true, 'Matches endpoint returns 200 for accords-only');
    assert(match2Data.matches.length > 0 && match2Data.matches.length <= 5, `Returned ${match2Data.matches.length} matches (max 5)`);
    assert(match2Data.matches[0].similarity > 0, `Top match similarity: ${match2Data.matches[0].similarity}%`);
    assert(match2Data.matches[0].matchedAccords.length > 0, `Matched accords identified: ${match2Data.matches[0].matchedAccords.join(', ')}`);

    // 5. Evaluation #3: Notes Only -> Test Note Overlap
    console.log('\n--- Test 5: Evaluation #3 — Notes Only Matching ---');
    const eval3Res = await fetch(`${BASE_URL}/api/cno/${testId}/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        evaluatedBy: 'Hamza Mansuri',
        trialDate: '2026-11-22',
        evaluationResult: 'PENDING',
        fragranceProfile: {
          topNotes: ['Bergamot', 'Grapefruit'],
          heartNotes: ['Ginger'],
          baseNotes: ['Cedar', 'Amber'],
          accords: [],
        },
      }),
    });
    const eval3Data = await eval3Res.json();
    assert(eval3Res.status === 201, 'Recorded Evaluation #3 (Notes Only)');
    const eval3Id = eval3Data.evaluation.trialId;

    const match3Res = await fetch(`${BASE_URL}/api/cno/${testId}/evaluations/${eval3Id}/matches`);
    const match3Data = await match3Res.json();
    assert(match3Res.status === 200 && match3Data.matches.length > 0, 'Matches endpoint returns candidates for notes-only');
    assert(match3Data.matches[0].matchedTopNotes.length > 0 || match3Data.matches[0].matchedBaseNotes.length > 0, 'Matched note tiers accurately identified');

    // 6. Evaluation #4: Full Mixed Profile (Benchmark matching: Bleu de Chanel & Aventus elements)
    console.log('\n--- Test 6: Evaluation #4 — Full Multi-Dimensional Profile Matching ---');
    const eval4Res = await fetch(`${BASE_URL}/api/cno/${testId}/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        evaluatedBy: 'Hamza Mansuri',
        trialDate: '2026-11-22',
        evaluationResult: 'PASSED_FOR_PRODUCTION',
        fragranceProfile: {
          topNotes: ['Grapefruit', 'Lemon', 'Bergamot', 'Pink Pepper'],
          heartNotes: ['Ginger', 'Nutmeg', 'Jasmine'],
          baseNotes: ['Incense', 'Amber', 'Cedar', 'Sandalwood', 'Patchouli'],
          accords: ['Citrus', 'Amber', 'Woody', 'Warm Spicy', 'Aromatic'],
        },
      }),
    });
    const eval4Data = await eval4Res.json();
    const eval4Id = eval4Data.evaluation.trialId;

    const startTime = Date.now();
    const match4Res = await fetch(`${BASE_URL}/api/cno/${testId}/evaluations/${eval4Id}/matches`);
    const latency = Date.now() - startTime;
    const match4Data = await match4Res.json();

    assert(match4Res.status === 200 && match4Data.success === true, 'Full profile match returns 200 OK');
    assert(latency < 1000, `Execution latency: ${latency}ms (fast indexed candidate retrieval)`);
    assert(match4Data.matches.length === 5, `Returned exactly 5 top benchmark candidates`);

    // Verify descending order
    let isSorted = true;
    for (let i = 0; i < match4Data.matches.length - 1; i++) {
      if (match4Data.matches[i].similarity < match4Data.matches[i + 1].similarity) {
        isSorted = false;
        break;
      }
    }
    assert(isSorted, `Matches strictly sorted descending by similarity (${match4Data.matches.map((m) => m.similarity + '%').join(' >= ')})`);

    // Verify top match structure
    const topMatch = match4Data.matches[0];
    assert(topMatch.rank === 1, 'Top match has rank 1');
    assert(topMatch.name && topMatch.brand, `Top match identified: "${topMatch.name}" by ${topMatch.brand} (${topMatch.similarity}%)`);
    assert(topMatch.breakdown && typeof topMatch.breakdown.accords === 'number', 'Breakdown contains accords score');
    assert(typeof topMatch.breakdown.topNotes === 'number', 'Breakdown contains topNotes score');
    assert(typeof topMatch.breakdown.heartNotes === 'number', 'Breakdown contains heartNotes score');
    assert(typeof topMatch.breakdown.baseNotes === 'number', 'Breakdown contains baseNotes score');
    assert(topMatch.explanation && topMatch.explanation.length > 10, `Machine explanation generated: "${topMatch.explanation}"`);

    // 7. Test Edge Cases: Invalid IDs
    console.log('\n--- Test 7: Error Handling & Validation ---');
    const badCnoRes = await fetch(`${BASE_URL}/api/cno/invalid-id-123/evaluations/${eval4Id}/matches`);
    assert(badCnoRes.status === 400 || badCnoRes.status === 404, 'Invalid CNO ID format rejected with 400/404');

    const notFoundCnoRes = await fetch(`${BASE_URL}/api/cno/600000000000000000000000/evaluations/${eval4Id}/matches`);
    assert(notFoundCnoRes.status === 404, 'Non-existent CNO ID returns 404');

    const notFoundEvalRes = await fetch(`${BASE_URL}/api/cno/${testId}/evaluations/nonexistent-eval-id/matches`);
    assert(notFoundEvalRes.status === 404, 'Non-existent Evaluation ID returns 404');

    // 8. Clean up test sample
    console.log('\n--- Test 8: Clean Up & Integrity Check ---');
    const resDel = await fetch(`${BASE_URL}/api/cno/${testId}`, { method: 'DELETE' });
    const dataDel = await resDel.json();
    assert(resDel.status === 200 && dataDel.success === true, `Deleted test sample ${testId}`);
    testId = null;

    const resFinal = await fetch(`${BASE_URL}/api/cno`);
    const dataFinal = await resFinal.json();
    assert(dataFinal.total === baselineTotal, `Live CNO collection count restored (${dataFinal.total} records)`);

    // 9. Regression check: Perfumes and Products collections
    console.log('\n--- Test 9: Regression Verification ---');
    const resProd = await fetch(`${BASE_URL}/api/products`);
    const dataProd = await resProd.json();
    assert(resProd.status === 200, 'Products API operational');

    const resPerfEnd = await fetch(`${BASE_URL}/api/perfumes?limit=1`);
    const dataPerfEnd = await resPerfEnd.json();
    assert(
      resPerfEnd.status === 200 && dataPerfEnd.pagination?.total === 74548,
      `All 74,548 perfume records remain intact in database (found ${dataPerfEnd.pagination?.total})`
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

  console.log('\n========================================================================');
  console.log(`   PHASE 4A VERIFICATION COMPLETE: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log('========================================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTests();
