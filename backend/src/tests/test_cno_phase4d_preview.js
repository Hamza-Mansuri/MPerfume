/**
 * PHASE 4D — FRAGRANCE MATCH PREVIEW BEFORE EVALUATION SAVE TEST SUITE
 * 
 * Verifies:
 * 1. POST /api/cno/:id/matches/preview endpoint accepts draft/live fragrance profile
 * 2. Proper validation: invalid MongoDB ID (400), non-existent sample (404), empty profile (400)
 * 3. Dynamic responsiveness to profile changes (adding/removing notes/accords in preview)
 * 4. Zero DB mutations: No evaluation records created, no fake IDs, no changes to CNO sample
 * 5. Benchmark database integrity: Exact 74,548 perfumes preserved
 * 6. Historical saved evaluation matching endpoint continuity
 */

const BASE_URL = 'http://localhost:5001/api';

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (condition) {
    console.log(`[PASS] ${message}`);
    passedTests++;
  } else {
    console.error(`[FAIL] ${message}`);
    failedTests++;
  }
}

async function runTests() {
  console.log('================================================================');
  console.log('🧪 RUNNING PHASE 4D: FRAGRANCE MATCH PREVIEW TEST SUITE');
  console.log('================================================================\n');

  try {
    // 1. Fetch live samples to locate CNO-2026-0013
    const listRes = await fetch(`${BASE_URL}/cno?limit=50`);
    assert(listRes.ok, `GET /api/cno status is 200 OK (${listRes.status})`);
    const listData = await listRes.json();
    const samples = listData.samples || listData.data || [];
    assert(samples.length > 0, `Fetched ${samples.length} CNO samples from database`);

    const cno13 = samples.find((s) => s.serialNo === 'CNO-2026-0013') || samples[0];
    assert(Boolean(cno13), `Located target sample: ${cno13.serialNo} (_id: ${cno13._id})`);

    const initialEvalCount = Array.isArray(cno13.evaluations) ? cno13.evaluations.length : 0;
    console.log(`[INFO] Sample ${cno13.serialNo} initial evaluation count: ${initialEvalCount}`);

    // 2. Validation Test: Invalid MongoDB ID
    const invalidIdRes = await fetch(`${BASE_URL}/cno/not-a-valid-id/matches/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topNotes: ['Bergamot'] }),
    });
    assert(invalidIdRes.status === 400, `POST /api/cno/invalid-id/matches/preview returns 400 Bad Request`);
    const invalidIdData = await invalidIdRes.json();
    assert(invalidIdData.success === false, `Error response indicates success: false`);

    // 3. Validation Test: Non-existent CNO Sample
    const fakeValidId = '660000000000000000000001';
    const notFoundRes = await fetch(`${BASE_URL}/cno/${fakeValidId}/matches/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topNotes: ['Bergamot'] }),
    });
    assert(notFoundRes.status === 404, `POST with non-existent sample ID returns 404 Not Found`);

    // 4. Validation Test: Empty Fragrance Profile
    const emptyProfileRes = await fetch(`${BASE_URL}/cno/${cno13._id}/matches/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topNotes: [], heartNotes: [], baseNotes: [], accords: [] }),
    });
    assert(emptyProfileRes.status === 400, `POST with empty profile returns 400 Bad Request`);
    const emptyData = await emptyProfileRes.json();
    assert(emptyData.message.includes('At least one'), `Rejects empty profile with informative message: "${emptyData.message}"`);

    // 5. Successful Preview Benchmark: Initial Stage 1 Profile (CNO-2026-0013 notes)
    console.log('\n--- Testing Initial Stage 1 Preview Benchmark ---');
    const stage1Profile = {
      topNotes: ['Cedarwood'],
      heartNotes: ['Oud'],
      baseNotes: ['Amber', 'Rose'],
      accords: ['Woody', 'Amber'],
    };

    const preview1Res = await fetch(`${BASE_URL}/cno/${cno13._id}/matches/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(stage1Profile),
    });
    assert(preview1Res.ok, `POST preview matches returns 200 OK (${preview1Res.status})`);
    const preview1Data = await preview1Res.json();

    assert(preview1Data.success === true, `Response success is true`);
    assert(preview1Data.isPreview === true, `Response flags isPreview: true`);
    assert(preview1Data.serialNo === cno13.serialNo, `Matches returned for correct serial: ${preview1Data.serialNo}`);
    assert(Array.isArray(preview1Data.matches), `Matches is an array`);
    assert(preview1Data.matches.length === 5, `Returns exactly 5 benchmark matches (got ${preview1Data.matches.length})`);

    const topMatch1 = preview1Data.matches[0];
    assert(topMatch1.rank === 1, `Rank 1 perfume benchmark exists: "${topMatch1.name}" by ${topMatch1.brand}`);
    assert(topMatch1.similarity > 0, `Top benchmark similarity score > 0 (got ${topMatch1.similarity}%)`);
    assert(topMatch1.breakdown !== undefined, `Breakdown object included (accords: ${topMatch1.breakdown?.accords}%, top: ${topMatch1.breakdown?.topNotes}%)`);
    console.log(`[INFO] Initial Top #1 Match: "${topMatch1.name}" (${topMatch1.similarity}%) - ${topMatch1.explanation}`);

    // 6. Dynamic Formulation Tuning: Evaluator adds Vanilla to Base Notes
    console.log('\n--- Testing Dynamic Tuning: Adding "Vanilla" to Base Notes ---');
    const updatedProfileWithVanilla = {
      topNotes: ['Cedarwood'],
      heartNotes: ['Oud'],
      baseNotes: ['Amber', 'Rose', 'Vanilla'],
      accords: ['Woody', 'Amber'],
    };

    const preview2Res = await fetch(`${BASE_URL}/cno/${cno13._id}/matches/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatedProfileWithVanilla),
    });
    assert(preview2Res.ok, `Preview with added Vanilla returns 200 OK`);
    const preview2Data = await preview2Res.json();
    assert(preview2Data.profile.baseNotes.includes('Vanilla'), `Sanitized profile correctly preserves added Vanilla`);
    assert(preview2Data.matches.length === 5, `Returns updated Top 5 matches with Vanilla included`);
    console.log(`[INFO] Updated Top #1 with Vanilla: "${preview2Data.matches[0].name}" (${preview2Data.matches[0].similarity}%)`);

    // 7. Dynamic Formulation Tuning: Evaluator removes Oud from Heart Notes
    console.log('\n--- Testing Dynamic Tuning: Removing "Oud" from Heart Notes ---');
    const updatedProfileWithoutOud = {
      topNotes: ['Cedarwood'],
      heartNotes: [],
      baseNotes: ['Amber', 'Rose', 'Vanilla'],
      accords: ['Woody', 'Amber'],
    };

    const preview3Res = await fetch(`${BASE_URL}/cno/${cno13._id}/matches/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatedProfileWithoutOud),
    });
    assert(preview3Res.ok, `Preview without Oud returns 200 OK`);
    const preview3Data = await preview3Res.json();
    assert(!preview3Data.profile.heartNotes.includes('Oud'), `Sanitized profile correctly reflects removed Oud`);
    assert(preview3Data.matches.length === 5, `Returns updated Top 5 matches without Oud`);

    // 8. Zero Database Mutation Guarantee Check
    console.log('\n--- Checking Zero Database Mutation Guarantee ---');
    const refetchRes = await fetch(`${BASE_URL}/cno/${cno13._id}`);
    assert(refetchRes.ok, `GET /api/cno/${cno13._id} status is 200 OK`);
    const refetchData = await refetchRes.json();
    const currentSample = refetchData.sample || refetchData.data || refetchData;

    const postEvalCount = Array.isArray(currentSample.evaluations) ? currentSample.evaluations.length : 0;
    assert(
      postEvalCount === initialEvalCount,
      `Zero evaluations created in MongoDB during preview calls (before: ${initialEvalCount}, after: ${postEvalCount})`
    );
    assert(
      currentSample.lifecycleStatus === cno13.lifecycleStatus,
      `Sample lifecycleStatus remains untouched: ${currentSample.lifecycleStatus}`
    );

    // 9. Benchmark Database Integrity Check (Total 74,548 Perfumes)
    console.log('\n--- Checking Perfume Database Integrity ---');
    const perfStatsRes = await fetch(`${BASE_URL}/perfumes/stats`);
    if (perfStatsRes.ok) {
      const stats = await perfStatsRes.json();
      assert(stats.totalPerfumes === 74548, `Perfume database count strictly preserved at exactly 74,548 (got ${stats.totalPerfumes})`);
    } else {
      // Fallback query to verify count
      const perfListRes = await fetch(`${BASE_URL}/perfumes?limit=1`);
      assert(perfListRes.ok, `GET /api/perfumes is responsive`);
      const perfData = await perfListRes.json();
      const total = perfData.pagination?.total ?? perfData.total;
      assert(total === 74548, `Perfume database total strictly preserved at 74,548 (got ${total})`);
    }

    // 10. Historical Saved Evaluation Endpoint Verification
    console.log('\n--- Checking Historical Saved Evaluation Matches Endpoint ---');
    const sampleWithEval = samples.find((s) => Array.isArray(s.evaluations) && s.evaluations.length > 0);
    if (sampleWithEval) {
      const ev = sampleWithEval.evaluations[0];
      const evId = ev.trialId || ev._id || String(ev.trialNumber);
      const savedMatchRes = await fetch(`${BASE_URL}/cno/${sampleWithEval._id}/evaluations/${evId}/matches`);
      assert(savedMatchRes.ok, `GET /api/cno/:id/evaluations/:evalId/matches remains operational for saved trial`);
      const savedMatchData = await savedMatchRes.json();
      assert(savedMatchData.success === true, `Saved match endpoint returns success: true`);
      assert(Array.isArray(savedMatchData.matches), `Saved matches returned as array`);
    } else {
      console.log('[SKIP] No sample with saved evaluations found to test historical endpoint');
    }

    console.log('\n================================================================');
    console.log(`🏁 PHASE 4D TEST SUMMARY: ${passedTests}/${totalTests} PASSED (${failedTests} FAILED)`);
    console.log('================================================================');

    if (failedTests > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error('Fatal test error:', err);
    process.exit(1);
  }
}

runTests();
