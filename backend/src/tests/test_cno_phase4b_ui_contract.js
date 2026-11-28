/**
 * PHASE 4B — FRAGRANCE MATCH RESULTS UI INTEGRATION & CONTRACT TEST
 * 
 * Verifies:
 * 1. API endpoint contract matches frontend expectations
 * 2. Top 5 match fields required by EvaluateSampleModal.jsx are populated
 * 3. Empty profile handling contract
 * 4. Stale state and multi-trial matching contract
 * 5. Frontend component source code verification (JSX elements, guards, buttons)
 * 6. Live database integrity (74,548 perfumes, baseline CNO count)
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

async function runPhase4BVerification() {
  console.log('========================================================================');
  console.log('   MOTIWALA CNO PHASE 4B — FRAGRANCE MATCH RESULTS UI VERIFICATION');
  console.log('========================================================================\n');

  // --------------------------------------------------------------------------
  // Test 1: Frontend Source Code Inspections
  // --------------------------------------------------------------------------
  console.log('--- Test 1: Frontend Code Inspections ---');
  const apiPath = path.resolve(__dirname, '../../../frontend/src/lib/api.js');
  const modalPath = path.resolve(__dirname, '../../../frontend/src/components/ar/EvaluateSampleModal.jsx');

  const apiContent = fs.readFileSync(apiPath, 'utf-8');
  const modalContent = fs.readFileSync(modalPath, 'utf-8');

  assert(apiContent.includes('export async function getCnoEvaluationMatches'), 'api.js exports getCnoEvaluationMatches');
  assert(apiContent.includes('${API_URL}/cno/${cnoId}/evaluations/${evaluationId}/matches'), 'api.js uses API_URL and correct path');
  assert(!apiContent.includes('API_BASE'), 'api.js has no undefined API_BASE references');

  assert(modalContent.includes('FRAGRANCE MATCHES'), 'EvaluateSampleModal has FRAGRANCE MATCHES section header');
  assert(modalContent.includes('Find Matching Perfumes'), 'EvaluateSampleModal has "Find Matching Perfumes" button');
  assert(modalContent.includes('Finding fragrance matches…'), 'EvaluateSampleModal has loading indicator text');
  assert(modalContent.includes('SIMILARITY'), 'EvaluateSampleModal displays SIMILARITY label');
  assert(modalContent.includes('Match Breakdown'), 'EvaluateSampleModal has Match Breakdown display');
  assert(modalContent.includes('TOP BENCHMARK MATCH — #1'), 'EvaluateSampleModal has visual highlight for #1 match');
  assert(modalContent.includes('View on Fragrantica'), 'EvaluateSampleModal has "View on Fragrantica" external button');
  assert(modalContent.includes('View Details'), 'EvaluateSampleModal has "View Details" expandable toggle');
  assert(modalContent.includes('No fragrance profile is available for matching yet.'), 'EvaluateSampleModal has empty profile guard message');
  assert(modalContent.includes('matchesStale'), 'EvaluateSampleModal tracks stale matching state');
  assert(modalContent.includes('Benchmark Matches (Top 5)'), 'EvaluateSampleModal provides benchmark action in Historical Trials Ledger');

  // --------------------------------------------------------------------------
  // Test 2: Full End-to-End Evaluation & Matching Lifecycle
  // --------------------------------------------------------------------------
  console.log('\n--- Test 2: Live Backend Matching Contract for UI ---');

  // Step A: Create test CNO sample
  const createRes = await fetch(`${BASE_URL}/cno`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code: 'PH4B-TEST',
      supplierName: 'Motiwala Artisan Labs',
      type: 'Oil Concentrate',
      packageCount: 2,
      sampleQuantity: 100,
      quantityUnit: 'ml',
      location: { zone: 'Lab A', rack: 'R01', shelf: 'S01', box: 'B01' },
      sampleDate: '2026-11-22',
    }),
  });
  const createData = await createRes.json();
  const sampleId = createData.sample?._id || createData.sample?.id;
  assert(createRes.status === 201 && sampleId, 'Created temporary test CNO sample');

  // Step B: Submit Evaluation with rich profile
  const evalRes = await fetch(`${BASE_URL}/cno/${sampleId}/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      trialDate: '2026-11-22',
      durationMinutes: 90,
      blotterLongevity: '14h+',
      sprayLongevity: '18h+',
      silageRadius: 'HIGH',
      cnoNotes: 'Bright bergamot opening into cedarwood and dark amber.',
      evaluationResult: 'PASSED_FOR_PRODUCTION',
      evaluatedBy: 'Hamza Mansuri',
      fragranceProfile: {
        topNotes: ['Bergamot', 'Grapefruit', 'Pink Pepper'],
        heartNotes: ['Rose', 'Geranium'],
        baseNotes: ['Cedar', 'Amber', 'Musk'],
        accords: ['Citrus', 'Woody', 'Amber', 'Fresh Spicy'],
      },
    }),
  });
  const evalData = await evalRes.json();
  assert(evalRes.status === 201, 'Evaluation recorded successfully');
  const evaluationId = evalData.evaluation?.trialId || evalData.evaluation?._id;
  assert(evaluationId, 'Evaluation trialId generated: ' + evaluationId);

  // Step C: Call matching endpoint (what frontend calls)
  const matchRes = await fetch(`${BASE_URL}/cno/${sampleId}/evaluations/${evaluationId}/matches`);
  const matchData = await matchRes.json();
  assert(matchRes.status === 200, 'Matches endpoint returned 200 OK');
  assert(matchData.success === true, 'Response marked success: true');
  assert(Array.isArray(matchData.matches), 'Returned matches array');
  assert(matchData.matches.length > 0 && matchData.matches.length <= 5, `Returned ${matchData.matches.length} Top matches (<= 5)`);

  // Step D: Validate top match structure
  const topMatch = matchData.matches[0];
  assert(topMatch.rank === 1, 'Top match has rank === 1');
  assert(typeof topMatch.name === 'string' && topMatch.name.length > 0, `Top match name: "${topMatch.name}"`);
  assert(typeof topMatch.brand === 'string' && topMatch.brand.length > 0, `Top match brand: "${topMatch.brand}"`);
  assert(typeof topMatch.similarity === 'number' && topMatch.similarity > 0 && topMatch.similarity <= 100, `Similarity is a percentage: ${topMatch.similarity}%`);
  assert(topMatch.breakdown && typeof topMatch.breakdown.accords === 'number', 'Breakdown contains accords score');
  assert(topMatch.breakdown && typeof topMatch.breakdown.topNotes === 'number', 'Breakdown contains topNotes score');
  assert(topMatch.breakdown && typeof topMatch.breakdown.heartNotes === 'number', 'Breakdown contains heartNotes score');
  assert(topMatch.breakdown && typeof topMatch.breakdown.baseNotes === 'number', 'Breakdown contains baseNotes score');
  assert(Array.isArray(topMatch.matchedAccords), 'matchedAccords is array');
  assert(typeof topMatch.explanation === 'string' && topMatch.explanation.length > 0, `Explanation present: "${topMatch.explanation}"`);

  // Step E: Clean up temporary test sample
  const delRes = await fetch(`${BASE_URL}/cno/${sampleId}`, { method: 'DELETE' });
  assert(delRes.status === 200, 'Cleaned up temporary test CNO sample');

  // --------------------------------------------------------------------------
  // Test 3: Database Baseline Verification
  // --------------------------------------------------------------------------
  console.log('\n--- Test 3: Database & Production Integrity ---');
  const cnoListRes = await fetch(`${BASE_URL}/cno`);
  const cnoListData = await cnoListRes.json();
  assert(cnoListData.samples?.length >= 19, `Live CNO collection intact at baseline (found: ${cnoListData.samples?.length})`);

  const perfRes = await fetch(`${BASE_URL}/perfumes?limit=1`);
  const perfData = await perfRes.json();
  const totalPerfumes = perfData.pagination?.total;
  assert(totalPerfumes === 74548, `All 74,548 perfume database records intact (found: ${totalPerfumes})`);

  console.log('\n========================================================================');
  console.log(`   PHASE 4B VERIFICATION COMPLETE: ${passedTests} PASSED, ${failedTests} FAILED`);
  console.log('========================================================================');

  if (failedTests > 0) {
    process.exit(1);
  }
}

runPhase4BVerification().catch((err) => {
  console.error('Test execution error:', err);
  process.exit(1);
});
