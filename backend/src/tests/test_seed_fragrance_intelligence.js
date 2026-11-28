import 'dotenv/config';
import mongoose from 'mongoose';
import app from '../app.js';
import CnoSample from '../models/CnoSample.js';
import Perfume from '../models/Perfume.js';
import Product from '../models/Product.js';
import {
  cleanupTestData,
  getCollectionSnapshot,
  seedTestData,
} from '../scripts/seedFragranceIntelligenceTestData.js';

async function runSeedVerification() {
  console.log('========================================================================');
  console.log('   FRAGRANCE INTELLIGENCE TEST DATA — SEED, SEARCH & CLEANUP VERIFICATION');
  console.log('========================================================================\n');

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

  await mongoose.connect(process.env.MONGODB_URI);
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  async function apiGet(urlPath) {
    const res = await fetch(`${baseUrl}${urlPath}`);
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  }

  try {
    // Clean any pre-existing test artifacts first so baseline is pure production state
    await cleanupTestData();
    const baseline = await getCollectionSnapshot();
    console.log('--- 1. Baseline Integrity ---');
    console.log('BASELINE SNAPSHOT:', JSON.stringify(baseline));
    assert(
      baseline.perfumes === 74548 && baseline.cnosamples === 25 && baseline.products === 6,
      `1. Production baseline intact (perfumes=${baseline.perfumes}, cnosamples=${baseline.cnosamples}, products=${baseline.products})`
    );

    // ------------------------------------------------------------------------
    // Seed Pass #1 and Pass #2 (Idempotency)
    // ------------------------------------------------------------------------
    console.log('\n--- 2–4. Seed & Idempotency Verification ---');
    const seed1 = await seedTestData();
    const seed2 = await seedTestData();

    assert(
      seed1.after.test_fragrance_usages === 10 &&
        seed1.after.test_cnosamples === 5 &&
        seed1.after.test_fragrance_intelligences === 6,
      `2. First seed created exact counts (usages=${seed1.after.test_fragrance_usages}, batches=${seed1.after.test_cnosamples}, fragrances=${seed1.after.test_fragrance_intelligences})`
    );

    assert(
      seed2.after.test_fragrance_usages === 10 &&
        seed2.after.test_cnosamples === 5 &&
        seed2.after.test_fragrance_intelligences === 6 &&
        seed2.after.perfumes === 74548,
      '3. Running seed a second time is strictly idempotent (zero duplicate batches/fragrances/usages)'
    );

    assert(
      seed2.after.perfumes === baseline.perfumes &&
        seed2.after.products === baseline.products &&
        seed2.after.cnosamples === baseline.cnosamples + 5,
      `4. Existing production collections untouched (perfumes=${seed2.after.perfumes}, products=${seed2.after.products}, totalCNO=${seed2.after.cnosamples})`
    );

    // ------------------------------------------------------------------------
    // Live API & Search Verification
    // ------------------------------------------------------------------------
    console.log('\n--- 5–11. Fragrance Intelligence UI API, Search & Analytics Verification ---');
    const summaryRes = await apiGet('/fragrance-intelligence/summary');
    const allListRes = await apiGet('/fragrance-intelligence?limit=50');
    const s = summaryRes.data?.summary;

    assert(
      summaryRes.status === 200 &&
        s?.totalFragrances >= 6 &&
        s?.privateFragrances >= 4 &&
        s?.mostUsed?.displayName === 'TEST Velvet Amber' &&
        s?.mostUsed?.usageCount === 3,
      `5. Dashboard KPI reports mostUsed="TEST Velvet Amber" (usageCount=${s?.mostUsed?.usageCount}, denom=${s?.denominatorCount})`
    );

    // Search tests: exact, partial, private unmatched, product search
    const [searchVelvetExact, searchVelvetPartial, searchSecret, searchProduct] = await Promise.all([
      apiGet('/fragrance-intelligence?q=' + encodeURIComponent('TEST Velvet Amber')),
      apiGet('/fragrance-intelligence?q=' + encodeURIComponent('Velvet')),
      apiGet('/fragrance-intelligence?q=' + encodeURIComponent('TEST Secret Blend X-01')),
      apiGet('/fragrance-intelligence?q=' + encodeURIComponent('TEST Signature Perfume')),
    ]);

    const velvetExactItem = searchVelvetExact.data?.items?.find((i) => i.displayName === 'TEST Velvet Amber');
    const velvetPartialItem = searchVelvetPartial.data?.items?.find((i) => i.displayName === 'TEST Velvet Amber');
    const secretItem = searchSecret.data?.items?.find((i) => i.displayName === 'TEST Secret Blend X-01');

    assert(
      velvetExactItem && velvetPartialItem && velvetExactItem.analytics?.usageCount === 3,
      '6. Search for exact "TEST Velvet Amber" AND partial "Velvet" finds TEST Velvet Amber (usageCount=3)'
    );

    assert(
      secretItem &&
        secretItem.sourceType === 'PRIVATE' &&
        secretItem.isPrivate === true &&
        !secretItem.linkedPerfumeId &&
        secretItem.analytics?.usageCount === 1 &&
        secretItem.analytics?.concentrationDisplay === 'Recorded',
      '7. Search for unmatched private "TEST Secret Blend X-01" succeeds (PRIVATE, linkedPerfumeId=null, Recorded)'
    );

    assert(
      searchProduct.data?.items?.some((i) => i.displayName === 'TEST Velvet Amber'),
      '8. Search by product name "TEST Signature Perfume" returns linked fragrance(s)'
    );

    // Detail dossier verification for TEST Velvet Amber, TEST Secret Blend X-01, and DB-matched Aventus
    const aventusItem = allListRes.data?.items?.find((i) => i.displayName === 'Aventus');
    const amberNoirItem = allListRes.data?.items?.find((i) => i.displayName === 'Amber Noir');
    const royalOudItem = allListRes.data?.items?.find((i) => i.displayName === 'TEST Royal Oud');
    const whiteMuskItem = allListRes.data?.items?.find((i) => i.displayName === 'TEST White Musk');

    const [velvetDetail, secretDetail, aventusDetail] = await Promise.all([
      apiGet(`/fragrance-intelligence/${velvetExactItem._id}`),
      apiGet(`/fragrance-intelligence/${secretItem._id}`),
      apiGet(`/fragrance-intelligence/${aventusItem._id}`),
    ]);

    const denom = s.denominatorCount;
    const expectedVelvetPct = Number(((3 / denom) * 100).toFixed(2));
    const expectedRoyalPct = Number(((2 / denom) * 100).toFixed(2));
    const expectedSecretPct = Number(((1 / denom) * 100).toFixed(2));

    console.log('\n--- Sample Analytics Values Observed Live ---');
    console.log(`Total Denominator Formulations: ${denom}`);
    console.log(`TEST Velvet Amber: 3 usages -> ${velvetExactItem.analytics.usageFrequency}% (expected ${expectedVelvetPct}%), avgConc=${velvetExactItem.analytics.avgConcentration}%`);
    console.log(`TEST Royal Oud:    2 usages -> ${royalOudItem.analytics.usageFrequency}% (expected ${expectedRoyalPct}%), avgConc=${royalOudItem.analytics.avgConcentration}%`);
    console.log(`TEST White Musk:   2 usages -> ${whiteMuskItem.analytics.usageFrequency}%, avgConc=${whiteMuskItem.analytics.avgConcentration}%`);
    console.log(`Aventus (DB Ref):  1 usage  -> ${aventusItem.analytics.usageFrequency}% (${aventusItem.sourceType}, linkedPerfumeId=${aventusItem.linkedPerfumeId?._id || aventusItem.linkedPerfumeId})`);
    console.log(`Amber Noir (Store):1 usage  -> ${amberNoirItem.analytics.usageFrequency}% (${amberNoirItem.sourceType})`);
    console.log(`TEST Secret X-01:  1 usage  -> ${secretItem.analytics.usageFrequency}% (PRIVATE, conc=${secretItem.analytics.concentrationDisplay})`);

    assert(
      velvetExactItem.analytics.usageFrequency === expectedVelvetPct &&
        royalOudItem.analytics.usageFrequency === expectedRoyalPct &&
        secretItem.analytics.usageFrequency === expectedSecretPct &&
        velvetExactItem.analytics.avgConcentration === 20,
      '9. Dynamic usageFrequency % matches exact DB formula for 3, 2, and 1 usages across total formulations'
    );

    assert(
      velvetDetail.data?.usages?.length === 3 &&
        velvetDetail.data?.relatedSuppliers?.length === 3 &&
        secretDetail.data?.fragrance?.notes?.top?.includes('Bergamot') &&
        secretDetail.data?.fragrance?.notes?.heart?.includes('Saffron') &&
        secretDetail.data?.fragrance?.notes?.base?.includes('Cedarwood') &&
        secretDetail.data?.fragrance?.accords?.includes('Spicy'),
      '10. Detail workspaces return linked CNO suppliers, formulations, structured notes, and accords'
    );

    assert(
      aventusItem?.sourceType === 'GLOBAL_BENCHMARK' &&
        Boolean(aventusItem?.linkedPerfumeId) &&
        amberNoirItem?.sourceType === 'MOTIWALA_STORE' &&
        aventusDetail.data?.fragrance?.notes?.top?.length > 0,
      '11. Database-matched Aventus & Amber Noir linked cleanly with real DB olfactory profiles'
    );

    // Confirm Add Stock CNO batches exist and appear via /api/cno
    const cnoRes = await apiGet('/cno?q=TEST-CNO');
    assert(
      cnoRes.status === 200 && cnoRes.data?.samples?.length === 5,
      `12. Add Stock CNO API exposes all 5 seeded TEST-CNO batches (${cnoRes.data?.samples?.length})`
    );

    // ------------------------------------------------------------------------
    // Cleanup Verification + Final Re-Seed for User UI Testing
    // ------------------------------------------------------------------------
    console.log('\n--- 13–14. Cleanup Cycle & Re-Seed Preservation ---');
    const cleanResult = await cleanupTestData();
    assert(
      cleanResult.after.test_cnosamples === 0 &&
        cleanResult.after.test_fragrance_usages === 0 &&
        cleanResult.after.test_fragrance_intelligences === 0 &&
        cleanResult.after.perfumes === 74548 &&
        cleanResult.after.cnosamples === 25 &&
        cleanResult.after.products === 6,
      '13. --cleanup removes ONLY test records and restores exact production baseline cleanly'
    );

    // Re-seed so the 10 test records remain active for the user to explore in the UI!
    const finalSeed = await seedTestData();
    assert(
      finalSeed.after.test_fragrance_usages === 10 &&
        finalSeed.after.test_cnosamples === 5 &&
        finalSeed.after.perfumes === 74548 &&
        finalSeed.after.cnosamples === 30,
      '14. Re-seeded final 10 test usage records cleanly in MongoDB ready for UI exploration (perfumes=74548)'
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }

  console.log(`\n========================================================================`);
  console.log(`   RESULT: ${passed} passed, ${failed} failed`);
  console.log(`========================================================================`);
  if (failed > 0) process.exit(1);
}

runSeedVerification().catch((err) => {
  console.error('Fatal seed verification error:', err);
  process.exit(1);
});
