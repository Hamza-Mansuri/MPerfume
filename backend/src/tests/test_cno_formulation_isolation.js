/**
 * FORMULATION IDENTITY, EVALUATION ISOLATION & MATCHING REGRESSION SUITE
 *
 * Verifies:
 * 1. Live database has zero duplicate parent serials or formulation IDs
 * 2. CNO-2026-0020 (bgt) and CNO-2026-0019 (qwer) have canonical CNO-YYYY-NNNN-F01/F02/F03 IDs
 * 3. Ambiguous multi-batch evaluation without formulationId is blocked cleanly
 * 4. Independent evaluation profiles, histories (Trial #1, #2...), and lifecycle statuses per formulation
 * 5. Independent fragrance matching per formulation (using live BGT 987/876/765 and synthetic batch)
 * 6. Stage 1 data preservation & 74,548 perfume collection integrity
 */

const BASE_URL = 'http://localhost:5001/api';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`[PASS] ${message}`);
    passed++;
  } else {
    console.error(`[FAIL] ${message}`);
    failed++;
  }
}

async function runTests() {
  console.log('========================================================================');
  console.log('   MOTIWALA CNO FORMULATION IDENTITY & EVALUATION ISOLATION TEST SUITE');
  console.log('========================================================================\n');

  let tempBatchId = null;

  try {
    // 1. Verify Live Database Serial & Formulation ID Uniqueness
    console.log('--- Test 1: Verify Zero Duplicate Serials / Formulation IDs in Live DB ---');
    const allRes = await fetch(`${BASE_URL}/cno?limit=100`);
    const allData = await allRes.json();
    assert(allRes.ok && allData.success === true, `Loaded ${allData.samples?.length} live batches from MongoDB`);

    const baselineTotal = allData.total;
    const samples = allData.samples || [];

    const seenParents = new Set();
    const dupParents = [];
    const seenForms = new Set();
    const dupForms = [];

    for (const s of samples) {
      if (seenParents.has(s.serialNo)) dupParents.push(s.serialNo);
      seenParents.add(s.serialNo);
      for (const it of s.items || []) {
        const fId = it.formulationId || it.serialNo;
        if (seenForms.has(fId)) dupForms.push(fId);
        seenForms.add(fId);
      }
    }

    assert(dupParents.length === 0, `Zero duplicate parent serials (duplicates: ${dupParents.length})`);
    assert(dupForms.length === 0, `Zero duplicate formulation IDs (duplicates: ${dupForms.length})`);

    // 2. Verify Live Screenshot Batch CNO-2026-0020 (bgt) & CNO-2026-0019 (qwer)
    console.log('\n--- Test 2: Verify Live CNO-2026-0020 (BGT) & CNO-2026-0019 (QWER) ---');
    const bgtBatch = samples.find((s) => s.serialNo === 'CNO-2026-0020');
    const qwerBatch = samples.find((s) => s.serialNo === 'CNO-2026-0019');

    assert(Boolean(bgtBatch) && bgtBatch.items?.length === 3, 'Parent batch CNO-2026-0020 (bgt) preserved with 3 formulations');
    assert(
      bgtBatch.items[0].formulationId === 'CNO-2026-0020-F01' && String(bgtBatch.items[0].code) === '987',
      `Formulation 1: ${bgtBatch.items[0].formulationId} -> Code ${bgtBatch.items[0].code}`
    );
    assert(
      bgtBatch.items[1].formulationId === 'CNO-2026-0020-F02' && String(bgtBatch.items[1].code) === '876',
      `Formulation 2: ${bgtBatch.items[1].formulationId} -> Code ${bgtBatch.items[1].code}`
    );
    assert(
      bgtBatch.items[2].formulationId === 'CNO-2026-0020-F03' && String(bgtBatch.items[2].code) === '765',
      `Formulation 3: ${bgtBatch.items[2].formulationId} -> Code ${bgtBatch.items[2].code}`
    );

    assert(Boolean(qwerBatch) && qwerBatch.items?.length === 3, 'Parent batch CNO-2026-0019 (qwer) preserved with 3 formulations');
    assert(
      qwerBatch.items[1].formulationId === 'CNO-2026-0019-F02' &&
        qwerBatch.items[1].serialNo === 'CNO-2026-0019-F02',
      `QWER #2 no longer collides on CNO-2026-0020 (now ${qwerBatch.items[1].formulationId})`
    );
    assert(
      (bgtBatch.items[1].evaluations || []).length === 0 && (bgtBatch.items[2].evaluations || []).length === 0,
      'BGT 876 & 765 do NOT inherit 987 evaluation record'
    );

    // 3. Verify Independent Matching Across Live BGT 987, 876, 765
    console.log('\n--- Test 3: Verify Distinct Fragrance Matching Scope for BGT 987, 876, 765 ---');
    const [m987Res, m876Res, m765Res] = await Promise.all([
      fetch(`${BASE_URL}/cno/CNO-2026-0020/formulations/CNO-2026-0020-F01/evaluation/latest/matches`),
      fetch(`${BASE_URL}/cno/CNO-2026-0020/formulations/CNO-2026-0020-F02/evaluation/latest/matches`),
      fetch(`${BASE_URL}/cno/CNO-2026-0020/formulations/CNO-2026-0020-F03/evaluation/latest/matches`),
    ]);

    const [m987, m876, m765] = await Promise.all([m987Res.json(), m876Res.json(), m765Res.json()]);

    assert(m987Res.ok && m987.formulationCode === '987', 'Matches 987 scoped to CNO-2026-0020-F01 / Code 987');
    assert(m876Res.ok && m876.formulationCode === '876', 'Matches 876 scoped to CNO-2026-0020-F02 / Code 876');
    assert(m765Res.ok && m765.formulationCode === '765', 'Matches 765 scoped to CNO-2026-0020-F03 / Code 765');

    assert(
      m987.profile.topNotes.includes('Oud') && !m876.profile.topNotes.includes('Oud'),
      'Match input for 876 (Rose) does NOT contain 987 top note (Oud)'
    );
    assert(
      m876.profile.topNotes.includes('Rose') && m765.profile.topNotes.includes('Cedarwood'),
      'Match input for 876 uses Rose and 765 uses Cedarwood independently'
    );
    assert(
      m987.matches[0]?.name !== m876.matches[0]?.name || m876.matches[0]?.name !== m765.matches[0]?.name,
      `Top benchmark results are distinct: 987="${m987.matches[0]?.name}", 876="${m876.matches[0]?.name}", 765="${m765.matches[0]?.name}"`
    );

    // 4. Create Multi-Formulation Test Batch & Verify Cross-Formulation Isolation
    console.log('\n--- Test 4: Multi-Formulation Cross-Contamination & Status Independence Test ---');
    const nextSerialRes = await fetch(`${BASE_URL}/cno/next-serial`);
    const nextSerialData = await nextSerialRes.json();
    assert(nextSerialRes.ok && !seenParents.has(nextSerialData.nextSerial), `Next serial (${nextSerialData.nextSerial}) is strictly unused`);

    const createPayload = {
      supplierName: 'ISO Test House',
      code: '987, 876, 765',
      inspiration: '3 Formulations Evaluation',
      totalItems: 3,
      items: [
        {
          code: '987',
          supplierName: 'ISO Test House',
          topNotes: [],
          heartNotes: [],
          baseNotes: [],
          accords: [],
          packageCount: 1,
          boxesReceived: 1,
          price: 1000,
        },
        {
          code: '876',
          supplierName: 'ISO Test House',
          topNotes: [],
          heartNotes: [],
          baseNotes: [],
          accords: [],
          packageCount: 1,
          boxesReceived: 1,
          price: 1500,
        },
        {
          code: '765',
          supplierName: 'ISO Test House',
          topNotes: [],
          heartNotes: [],
          baseNotes: [],
          accords: [],
          packageCount: 1,
          boxesReceived: 1,
          price: 2000,
        },
      ],
    };

    const createRes = await fetch(`${BASE_URL}/cno`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(createPayload),
    });
    const createData = await createRes.json();
    assert(createRes.status === 201 && createData.success, `Created multi-formulation test batch ${createData.sample?.serialNo}`);
    const testBatch = createData.sample;
    tempBatchId = testBatch._id;

    const pSerial = testBatch.serialNo;
    assert(
      testBatch.items[0].formulationId === `${pSerial}-F01` &&
        testBatch.items[1].formulationId === `${pSerial}-F02` &&
        testBatch.items[2].formulationId === `${pSerial}-F03`,
      `Assigned canonical IDs: ${pSerial}-F01, F02, F03`
    );

    // 4A: Guard against ambiguous whole-batch evaluation without formulationId
    const ambigRes = await fetch(`${BASE_URL}/cno/${tempBatchId}/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ evaluatedBy: 'Hamza Mansuri', evaluationResult: 'PENDING' }),
    });
    assert(ambigRes.status === 400, 'Rejects ambiguous evaluation on multi-formulation batch when formulationId is omitted (400 Bad Request)');

    // 4B: Evaluate F01 (987) with Oud/Amber/Musk and APPROVE it
    const eval987Res = await fetch(`${BASE_URL}/cno/${tempBatchId}/formulations/${pSerial}-F01/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        evaluatedBy: 'Hamza Mansuri',
        blotterLongevity: '14h+',
        sprayLongevity: '18h+',
        silageRadius: 'HIGH',
        cnoNotes: 'Strong oud amber projection',
        evaluationResult: 'PASSED_FOR_PRODUCTION',
        fragranceProfile: {
          topNotes: ['Oud'],
          heartNotes: ['Amber'],
          baseNotes: ['Musk'],
          accords: ['Woody', 'Amber'],
        },
      }),
    });
    const eval987 = await eval987Res.json();
    assert(eval987Res.status === 201 && eval987.success, 'Saved evaluation Trial #1 strictly for F01 (Code 987)');
    assert(eval987.sample.items[0].lifecycleStatus === 'APPROVED', 'F01 (987) transitioned to APPROVED');
    assert(
      eval987.sample.items[1].lifecycleStatus === 'AWAITING_TRIAL' &&
        eval987.sample.items[2].lifecycleStatus === 'AWAITING_TRIAL',
      'F02 (876) & F03 (765) remain AWAITING_TRIAL when F01 is APPROVED'
    );
    assert(
      eval987.sample.batchLifecycleStatus === 'PARTIALLY_EVALUATED',
      `Parent batch status is PARTIALLY_EVALUATED (not falsely APPROVED)`
    );
    assert(
      (eval987.sample.items[1].evaluations || []).length === 0 &&
        (eval987.sample.items[2].evaluations || []).length === 0,
      'F02 & F03 evaluation histories remain completely empty (0 cross-contamination)'
    );

    // 4C: Evaluate F02 (876) with Rose/White Musk/Vanilla and mark RETEST
    const eval876Res = await fetch(`${BASE_URL}/cno/${tempBatchId}/formulations/${pSerial}-F02/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        evaluatedBy: 'Hamza Mansuri',
        blotterLongevity: '8h+',
        sprayLongevity: '10h+',
        silageRadius: 'MEDIUM',
        cnoNotes: 'Soft floral white musk',
        evaluationResult: 'RETEST_AFTER_MACERATION',
        fragranceProfile: {
          topNotes: ['Rose'],
          heartNotes: ['White Musk'],
          baseNotes: ['Vanilla'],
          accords: ['Floral', 'Musk'],
        },
      }),
    });
    const eval876 = await eval876Res.json();
    assert(eval876Res.status === 201 && eval876.evaluation?.trialNumber === 1, 'F02 evaluation starts cleanly at independent Trial #1');
    assert(eval876.sample.items[1].lifecycleStatus === 'RETEST_REQUIRED', 'F02 transitioned to RETEST_REQUIRED');
    assert(eval876.sample.items[0].lifecycleStatus === 'APPROVED', 'F01 remained APPROVED');

    // 4D: Re-verify F01 profile intact + add Trial #2 to F01
    const eval987Trial2Res = await fetch(`${BASE_URL}/cno/${tempBatchId}/formulations/${pSerial}-F01/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        evaluatedBy: 'Hamza Mansuri',
        cnoNotes: 'Post-maceration check Trial #2',
        evaluationResult: 'PASSED_FOR_PRODUCTION',
        fragranceProfile: {
          topNotes: ['Oud'],
          heartNotes: ['Amber', 'Saffron'],
          baseNotes: ['Musk'],
          accords: ['Woody', 'Amber'],
        },
      }),
    });
    const eval987T2 = await eval987Trial2Res.json();
    assert(eval987T2.evaluation?.trialNumber === 2, 'F01 Trial #2 appended independently while F02 remains at 1 trial');
    assert(eval987T2.sample.items[0].evaluations.length === 2, 'F01 has 2 evaluations');
    assert(eval987T2.sample.items[1].evaluations.length === 1, 'F02 still has 1 evaluation');
    assert(eval987T2.sample.items[2].evaluations.length === 0, 'F03 still has 0 evaluations');

    // 4E: Compare formulation-specific fragrance matches
    const [f1MatchRes, f2MatchRes] = await Promise.all([
      fetch(`${BASE_URL}/cno/${tempBatchId}/formulations/${pSerial}-F01/evaluation/latest/matches`),
      fetch(`${BASE_URL}/cno/${tempBatchId}/formulations/${pSerial}-F02/evaluation/latest/matches`),
    ]);
    const [f1Match, f2Match] = await Promise.all([f1MatchRes.json(), f2MatchRes.json()]);
    assert(
      f1MatchRes.ok && f2MatchRes.ok && f1Match.matches.length === 5 && f2Match.matches.length === 5,
      'Both F01 & F02 return Top 5 benchmark matches from 74,548 perfumes'
    );
    assert(
      f1Match.matches[0]?.name !== f2Match.matches[0]?.name,
      `F01 top match ("${f1Match.matches[0]?.name}") differs from F02 top match ("${f2Match.matches[0]?.name}")`
    );

    // 5. Clean Up & Integrity Verification
    console.log('\n--- Test 5: Clean Up & Integrity Check ---');
    const delRes = await fetch(`${BASE_URL}/cno/${tempBatchId}`, { method: 'DELETE' });
    assert(delRes.ok, `Cleaned up temporary batch ${pSerial}`);
    tempBatchId = null;

    const afterAllRes = await fetch(`${BASE_URL}/cno`);
    const afterAllData = await afterAllRes.json();
    assert(afterAllData.total === baselineTotal, `Baseline CNO record count restored cleanly (${afterAllData.total})`);

    const perfRes = await fetch(`${BASE_URL}/perfumes?limit=1`);
    const perfData = await perfRes.json();
    assert(perfRes.ok && perfData.pagination?.total === 74548, `All 74,548 perfume records intact (found: ${perfData.pagination?.total})`);
  } catch (err) {
    console.error('[UNEXPECTED ERROR]', err);
    failed++;
  } finally {
    if (tempBatchId) {
      await fetch(`${BASE_URL}/cno/${tempBatchId}`, { method: 'DELETE' }).catch(() => {});
    }
  }

  console.log('\n========================================================================');
  console.log(`   FORMULATION ISOLATION SUITE COMPLETE: ${passed} PASSED, ${failed} FAILED`);
  console.log('========================================================================');

  process.exit(failed > 0 ? 1 : 0);
}

runTests();
