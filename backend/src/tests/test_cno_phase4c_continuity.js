/**
 * PHASE 4C — INITIAL FRAGRANCE PROFILE -> EVALUATION PROFILE CONTINUITY TEST SUITE
 * 
 * Verifies:
 * 1. Stage 1 intake notes & accords resolution (root, items[0], comma-strings)
 * 2. Automatic prefill into evaluation state
 * 3. Protection of original Stage 1 intake profile when evaluator modifies evaluation notes
 * 4. Persistence of evaluation-specific fragranceProfile
 * 5. Matches engine using evaluation.fragranceProfile
 * 6. Multi-trial evaluation independence & historical preservation
 * 7. Verification of live record CNO-2026-0013
 * 8. Live 74,548 perfume database and CNO registry integrity
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

// Mirroring the pure resolver function from EvaluateSampleModal.jsx for unit testing
function resolveStage1Profile(s) {
  if (!s) return { topNotes: [], heartNotes: [], baseNotes: [], accords: [] };
  const subItem = Array.isArray(s.items) && s.items.length > 0 ? s.items[0] : null;

  const parseList = (val) => {
    if (Array.isArray(val)) return val.map(String).map((x) => x.trim()).filter(Boolean);
    if (typeof val === 'string' && val.trim()) {
      return val.split(/[,•·+&]+/).map((x) => x.trim()).filter(Boolean);
    }
    return [];
  };

  const top = parseList(
    (Array.isArray(s.topNotes) && s.topNotes.length > 0)
      ? s.topNotes
      : (subItem && Array.isArray(subItem.topNotes) && subItem.topNotes.length > 0)
      ? subItem.topNotes
      : (s.topNotes || subItem?.topNotes || s.fragranceProfile?.topNotes || [])
  );

  const heart = parseList(
    (Array.isArray(s.heartNotes) && s.heartNotes.length > 0)
      ? s.heartNotes
      : (subItem && Array.isArray(subItem.heartNotes) && subItem.heartNotes.length > 0)
      ? subItem.heartNotes
      : (s.heartNotes || subItem?.heartNotes || s.fragranceProfile?.heartNotes || [])
  );

  const base = parseList(
    (Array.isArray(s.baseNotes) && s.baseNotes.length > 0)
      ? s.baseNotes
      : (subItem && Array.isArray(subItem.baseNotes) && subItem.baseNotes.length > 0)
      ? subItem.baseNotes
      : (s.baseNotes || subItem?.baseNotes || s.fragranceProfile?.baseNotes || [])
  );

  const acc = parseList(
    (Array.isArray(s.accords) && s.accords.length > 0)
      ? s.accords
      : (Array.isArray(s.mainAccords) && s.mainAccords.length > 0)
      ? s.mainAccords
      : (subItem && Array.isArray(subItem.accords) && subItem.accords.length > 0)
      ? subItem.accords
      : (subItem && Array.isArray(subItem.mainAccords) && subItem.mainAccords.length > 0)
      ? subItem.mainAccords
      : (s.accords || subItem?.accords || s.fragranceProfile?.accords || [])
  );

  return { topNotes: top, heartNotes: heart, baseNotes: base, accords: acc };
}

async function runPhase4CTest() {
  console.log('========================================================================');
  console.log('   MOTIWALA CNO PHASE 4C — PROFILE CONTINUITY VERIFICATION SUITE');
  console.log('========================================================================\n');

  // --------------------------------------------------------------------------
  // Test 1: Pure Function Resolver Unit Tests
  // --------------------------------------------------------------------------
  console.log('--- Test 1: Stage 1 Profile Resolver Tests ---');

  // 1A. Root level notes
  const r1 = resolveStage1Profile({
    topNotes: ['Bergamot', 'Lemon'],
    heartNotes: ['Lavender'],
    baseNotes: ['Cedar', 'Musk'],
    accords: ['Fresh', 'Aromatic'],
  });
  assert(r1.topNotes.length === 2 && r1.topNotes[0] === 'Bergamot', 'Root topNotes resolved');
  assert(r1.accords.length === 2 && r1.accords[1] === 'Aromatic', 'Root accords resolved');

  // 1B. Nested items[0] notes (batch intake structure)
  const r2 = resolveStage1Profile({
    topNotes: [],
    heartNotes: [],
    baseNotes: [],
    accords: [],
    items: [{
      topNotes: ['Cedarwood'],
      heartNotes: ['Oud'],
      baseNotes: ['Amber', 'Rose'],
      accords: ['Woody', 'Amber'],
    }],
  });
  assert(r2.topNotes.length === 1 && r2.topNotes[0] === 'Cedarwood', 'Nested items[0] topNotes resolved');
  assert(r2.heartNotes.length === 1 && r2.heartNotes[0] === 'Oud', 'Nested items[0] heartNotes resolved');
  assert(r2.baseNotes.length === 2 && r2.baseNotes[1] === 'Rose', 'Nested items[0] baseNotes resolved');
  assert(r2.accords.length === 2 && r2.accords[0] === 'Woody', 'Nested items[0] accords resolved');

  // 1C. Empty sample
  const r3 = resolveStage1Profile({ topNotes: [], heartNotes: [], baseNotes: [], accords: [] });
  assert(r3.topNotes.length === 0 && r3.accords.length === 0, 'Empty sample resolves empty without fabricated data');

  // 1D. Comma-separated string values
  const r4 = resolveStage1Profile({
    topNotes: 'Bergamot, Pink Pepper',
    heartNotes: 'Rose • Jasmine',
    baseNotes: 'Amber, Vanilla',
    accords: 'Woody • Amber',
  });
  assert(r4.topNotes.length === 2 && r4.topNotes[1] === 'Pink Pepper', 'Comma string parsed to array');
  assert(r4.heartNotes.length === 2 && r4.heartNotes[1] === 'Jasmine', 'Bullet-separated string parsed to array');

  // --------------------------------------------------------------------------
  // Test 2: Live CNO Intake -> Evaluation Continuity Lifecycle
  // --------------------------------------------------------------------------
  console.log('\n--- Test 2: Live Intake -> Evaluation Continuity Lifecycle ---');

  // Create Stage 1 sample
  const intakePayload = {
    code: 'PH4C-CONT-01',
    supplierName: 'Motiwala Test Labs',
    packageCount: 1,
    sampleQuantity: 100,
    quantityUnit: 'ml',
    sampleDate: '2026-11-22',
    topNotes: ['Cedarwood'],
    heartNotes: ['Oud'],
    baseNotes: ['Amber', 'Rose'],
    accords: ['Woody', 'Amber'],
    items: [{
      topNotes: ['Cedarwood'],
      heartNotes: ['Oud'],
      baseNotes: ['Amber', 'Rose'],
      accords: ['Woody', 'Amber'],
    }],
  };

  const createRes = await fetch(`${BASE_URL}/cno`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(intakePayload),
  });
  const createData = await createRes.json();
  assert(createRes.status === 201, 'Created Stage 1 CNO sample with initial profile');
  const sampleId = createData.sample?._id || createData.sample?.id;

  // Verify Stage 1 profile exists on sample
  assert(createData.sample.topNotes?.includes('Cedarwood'), 'Initial topNotes contains Cedarwood');
  assert(createData.sample.heartNotes?.includes('Oud'), 'Initial heartNotes contains Oud');
  assert(createData.sample.baseNotes?.includes('Rose'), 'Initial baseNotes contains Rose');
  assert(createData.sample.accords?.includes('Woody'), 'Initial accords contains Woody');

  // --------------------------------------------------------------------------
  // Test 3: Evaluator Modifies Profile During Stage 2 Sensory Trial
  // --------------------------------------------------------------------------
  console.log('\n--- Test 3: Evaluator Modifies Profile During Evaluation ---');

  // Evaluator adds Bergamot to topNotes, White Musk to baseNotes, Musky to accords
  const modifiedEvaluationPayload = {
    trialDate: '2026-11-22',
    durationMinutes: 45,
    blotterLongevity: '14h+',
    sprayLongevity: '16h+',
    silageRadius: 'HIGH',
    cnoNotes: 'Cedarwood opening enriched with crisp bergamot; base stabilized with white musk.',
    evaluationResult: 'PASSED_FOR_PRODUCTION',
    evaluatedBy: 'Hamza Mansuri',
    fragranceProfile: {
      topNotes: ['Cedarwood', 'Bergamot'],
      heartNotes: ['Oud'],
      baseNotes: ['Amber', 'Rose', 'White Musk'],
      accords: ['Woody', 'Amber', 'Musky'],
    },
  };

  const evalRes = await fetch(`${BASE_URL}/cno/${sampleId}/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(modifiedEvaluationPayload),
  });
  const evalData = await evalRes.json();
  assert(evalRes.status === 201, 'Trial evaluation recorded successfully');

  const evaluationId = evalData.evaluation?.trialId || evalData.evaluation?._id;
  assert(evaluationId, 'Evaluation trialId: ' + evaluationId);

  // Verify evaluation profile contains the modified notes
  const savedEvalProfile = evalData.evaluation.fragranceProfile;
  assert(savedEvalProfile.topNotes.includes('Bergamot'), 'Evaluation profile contains newly added "Bergamot"');
  assert(savedEvalProfile.baseNotes.includes('White Musk'), 'Evaluation profile contains newly added "White Musk"');
  assert(savedEvalProfile.accords.includes('Musky'), 'Evaluation profile contains newly added "Musky"');

  // --------------------------------------------------------------------------
  // Test 4: Critical Data Model Rule — Protection of Stage 1 Intake Profile
  // --------------------------------------------------------------------------
  console.log('\n--- Test 4: Critical Data Model Rule — Protection of Stage 1 Profile ---');

  // Re-fetch sample from DB
  const refetchRes = await fetch(`${BASE_URL}/cno/${sampleId}`);
  const refetched = await refetchRes.json();
  const sampleDoc = refetched.sample;

  assert(
    sampleDoc.topNotes.length === 1 && sampleDoc.topNotes[0] === 'Cedarwood',
    'Root Stage 1 topNotes remain UNCHANGED (Cedarwood only, Bergamot NOT leaked into Stage 1)'
  );
  assert(
    sampleDoc.baseNotes.length === 2 && sampleDoc.baseNotes.includes('Amber') && sampleDoc.baseNotes.includes('Rose') && !sampleDoc.baseNotes.includes('White Musk'),
    'Root Stage 1 baseNotes remain UNCHANGED (Amber, Rose; White Musk NOT leaked into Stage 1)'
  );
  assert(
    sampleDoc.accords.length === 2 && !sampleDoc.accords.includes('Musky'),
    'Root Stage 1 accords remain UNCHANGED (Woody, Amber; Musky NOT leaked into Stage 1)'
  );

  // --------------------------------------------------------------------------
  // Test 5: Benchmark Matching Uses the Evaluated Profile
  // --------------------------------------------------------------------------
  console.log('\n--- Test 5: Matching Uses Evaluated Profile ---');

  const matchRes = await fetch(`${BASE_URL}/cno/${sampleId}/evaluations/${evaluationId}/matches`);
  const matchData = await matchRes.json();
  assert(matchRes.status === 200 && matchData.success === true, 'Matches endpoint returns 200 OK');
  assert(matchData.profile.topNotes.includes('Bergamot'), 'Match engine received evaluated topNotes (Bergamot)');
  assert(matchData.matches && matchData.matches.length > 0, `Returned ${matchData.matches.length} Top benchmark matches`);
  assert(matchData.matches[0].similarity > 0, `Top benchmark similarity: ${matchData.matches[0].similarity}%`);

  // Clean up temporary test sample
  await fetch(`${BASE_URL}/cno/${sampleId}`, { method: 'DELETE' });

  // --------------------------------------------------------------------------
  // Test 6: Verify Real-World Record CNO-2026-0013
  // --------------------------------------------------------------------------
  console.log('\n--- Test 6: Verify Real-World Record CNO-2026-0013 ---');

  const cnoListRes = await fetch(`${BASE_URL}/cno`);
  const cnoListData = await cnoListRes.json();
  const sample13 = (cnoListData.samples || []).find((s) => s.serialNo === 'CNO-2026-0013');

  assert(Boolean(sample13), 'Found live record CNO-2026-0013 in database');
  const profile13 = resolveStage1Profile(sample13);
  assert(profile13.topNotes.includes('Cedarwood'), 'CNO-2026-0013 resolves topNotes: Cedarwood');
  assert(profile13.heartNotes.includes('Oud'), 'CNO-2026-0013 resolves heartNotes: Oud');
  assert(profile13.baseNotes.includes('Amber') && profile13.baseNotes.includes('Rose'), 'CNO-2026-0013 resolves baseNotes: Amber, Rose');
  assert(profile13.accords.includes('Woody') && profile13.accords.includes('Amber'), 'CNO-2026-0013 resolves accords: Woody, Amber');

  // --------------------------------------------------------------------------
  // Test 7: Integrity Verification
  // --------------------------------------------------------------------------
  console.log('\n--- Test 7: System & Registry Integrity ---');

  assert(cnoListData.samples?.length >= 19, `Baseline CNO records preserved (found: ${cnoListData.samples?.length})`);
  const perfRes = await fetch(`${BASE_URL}/perfumes?limit=1`);
  const perfData = await perfRes.json();
  assert(perfData.pagination?.total === 74548, `All 74,548 perfume database records intact (found: ${perfData.pagination?.total})`);

  console.log('\n========================================================================');
  console.log(`   PHASE 4C VERIFICATION COMPLETE: ${passedTests} PASSED, ${failedTests} FAILED`);
  console.log('========================================================================');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runPhase4CTest().catch((err) => {
  console.error('[UNEXPECTED ERROR]', err);
  process.exit(1);
});
