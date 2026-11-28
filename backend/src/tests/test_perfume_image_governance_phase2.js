import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import app from '../app.js';
import Perfume from '../models/Perfume.js';
import { classifyPerfumeImageFields } from '../scripts/classifyPerfumeImages.js';
import { resolvePerfumeImage } from '../../../frontend/src/utils/perfumeImage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIR = path.resolve(__dirname, '../../../frontend/src');
const BACKEND_DIR = path.resolve(__dirname, '../');

async function runPhase2Tests() {
  console.log('========================================================================');
  console.log('   MOTIWALA PERFUME IMAGE GOVERNANCE & HYGIENE (PHASE 2 TEST SUITE)');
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
  const db = mongoose.connection.db;
  const server = app.listen(0);
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  let tempLegacyId = null;
  let tempVerifiedId = null;

  try {
    // --- Group 1: Classification Utility Rules ---
    console.log('--- Group 1: Classification Utility Rules ---');
    const cLegacy = classifyPerfumeImageFields({
      images: { primary: 'https://fimgs.net/mdimg/perfume-thumbs/375x500.707.jpg' },
    });
    assert(
      !cLegacy.skip &&
        cLegacy.target?.imageSource === 'EXISTING_DATASET' &&
        cLegacy.target?.imageLicense === 'UNVERIFIED_EXTERNAL' &&
        cLegacy.target?.imageStatus === 'UNVERIFIED_LEGACY',
      '1. Existing fimgs.net URL classified strictly as EXISTING_DATASET / UNVERIFIED_EXTERNAL / UNVERIFIED_LEGACY'
    );

    const cPlaceholder = classifyPerfumeImageFields({ images: { primary: null } });
    assert(
      !cPlaceholder.skip &&
        cPlaceholder.target?.imageSource === 'NONE' &&
        cPlaceholder.target?.imageLicense === 'NONE' &&
        cPlaceholder.target?.imageStatus === 'PLACEHOLDER',
      '2. Missing image classified strictly as NONE / NONE / PLACEHOLDER'
    );

    const cVerifiedSkip = classifyPerfumeImageFields({
      images: { primary: 'https://fimgs.net/mdimg/perfume-thumbs/375x500.707.jpg' },
      imageStatus: 'VERIFIED',
      imageSource: 'BRAND_OFFICIAL',
      imageLicense: 'BRAND_AUTHORIZED',
    });
    assert(
      cVerifiedSkip.skip === true && cVerifiedSkip.reason === 'already_verified',
      '3. Already VERIFIED / BRAND_OFFICIAL metadata is NEVER overwritten'
    );

    const cBrokenSkip = classifyPerfumeImageFields({
      images: { primary: 'https://fimgs.net/mdimg/perfume-thumbs/270x270.999999.jpg' },
      imageStatus: 'BROKEN',
      imageSource: 'EXISTING_DATASET',
      imageLicense: 'UNVERIFIED_EXTERNAL',
    });
    assert(
      cBrokenSkip.skip === true && cBrokenSkip.reason === 'preserved_broken',
      '3b. BROKEN telemetry state is preserved across re-runs (idempotent)'
    );

    // --- Group 2: Live MongoDB Classification Integrity ---
    console.log('\n--- Group 2: Live MongoDB Counts & Alien Integrity ---');
    const [totalPerfumes, countLegacy, countPlaceholder, countBroken, countVerified, countNullStatus] =
      await Promise.all([
        Perfume.countDocuments(),
        Perfume.countDocuments({ imageStatus: 'UNVERIFIED_LEGACY' }),
        Perfume.countDocuments({ imageStatus: 'PLACEHOLDER' }),
        Perfume.countDocuments({ imageStatus: 'BROKEN' }),
        Perfume.countDocuments({ imageStatus: 'VERIFIED' }),
        Perfume.countDocuments({ imageStatus: { $in: [null, undefined] } }),
      ]);

    assert(totalPerfumes === 74548, `10. Live perfume count remains exactly 74,548 (got ${totalPerfumes})`);
    assert(countLegacy + countBroken === 19762, `Legacy+Broken image docs equal 19,762 (legacy=${countLegacy}, broken=${countBroken})`);
    assert(countPlaceholder === 54786, `Placeholder docs equal 54,786 (got ${countPlaceholder})`);
    assert(countVerified === 0 && countNullStatus === 0, `Zero unclassified or falsely VERIFIED docs (verified=${countVerified}, null=${countNullStatus})`);

    const alienDoc = await Perfume.findOne({ slug: 'mugler-alien' }).lean();
    assert(
      alienDoc &&
        alienDoc.images?.primary === 'https://fimgs.net/mdimg/perfume-thumbs/375x500.707.jpg' &&
        alienDoc.urls?.fragrantica === 'https://www.fragrantica.com/perfume/Mugler/Alien-707.html' &&
        alienDoc.imageStatus === 'UNVERIFIED_LEGACY' &&
        alienDoc.imageSource === 'EXISTING_DATASET' &&
        alienDoc.imageLicense === 'UNVERIFIED_EXTERNAL',
      '4. Mugler Alien URL & Fragrantica link unchanged while governance metadata populated cleanly'
    );

    const cnoCount = await db.collection('cnosamples').countDocuments();
    assert(cnoCount >= 25, `11. CNO collection intact (${cnoCount} batches)`);

    // --- Group 3: Central Frontend Image Resolution Helper ---
    console.log('\n--- Group 3: resolvePerfumeImage Helper Contracts ---');
    const rVerified = resolvePerfumeImage({
      images: { primary: 'https://cdn.motiwala.example/bottle.jpg' },
      imageStatus: 'VERIFIED',
      imageSource: 'BRAND_OFFICIAL',
      imageLicense: 'BRAND_AUTHORIZED',
    });
    assert(
      !rVerified.isPlaceholder && rVerified.tier === 'VERIFIED' && !rVerified.isLegacyExternal && !rVerified.canReportBroken,
      'resolvePerfumeImage: VERIFIED asset resolves directly without legacy flags or broken reporting'
    );

    const rLegacy = resolvePerfumeImage({
      images: { primary: 'https://fimgs.net/mdimg/perfume-thumbs/375x500.707.jpg' },
      imageStatus: 'UNVERIFIED_LEGACY',
      imageSource: 'EXISTING_DATASET',
      imageLicense: 'UNVERIFIED_EXTERNAL',
    });
    assert(
      !rLegacy.isPlaceholder && rLegacy.tier === 'LEGACY' && rLegacy.isLegacyExternal && rLegacy.canReportBroken,
      'resolvePerfumeImage: UNVERIFIED_LEGACY marks isLegacyExternal=true & canReportBroken=true'
    );

    const rBroken = resolvePerfumeImage({
      images: { primary: 'https://fimgs.net/mdimg/perfume-thumbs/270x270.123.jpg' },
      imageStatus: 'BROKEN',
    });
    assert(
      rBroken.isPlaceholder && rBroken.url === null && !rBroken.canReportBroken,
      'resolvePerfumeImage: BROKEN record resolves to neutral placeholder (url=null)'
    );

    const rMissing = resolvePerfumeImage({ name: 'Sample No Image', brand: 'Brand X' });
    assert(
      rMissing.isPlaceholder && rMissing.url === null && rMissing.imageStatus === 'PLACEHOLDER',
      'resolvePerfumeImage: missing image never substitutes unrelated bottle'
    );

    // --- Group 4: Telemetry & Governance API Guardrails ---
    console.log('\n--- Group 4: HTTP API & Security Guardrails ---');
    const summaryRes = await fetch(`${baseUrl}/perfumes/image-governance/summary`);
    const summaryJson = await summaryRes.json();
    assert(
      summaryRes.status === 200 && summaryJson.success && summaryJson.total === 74548,
      'GET /api/perfumes/image-governance/summary returns 200 with 74,548 total'
    );

    const detailRes = await fetch(`${baseUrl}/perfumes/mugler-alien`);
    const detailJson = await detailRes.json();
    assert(
      detailRes.status === 200 &&
        detailJson.perfume?.slug === 'mugler-alien' &&
        detailJson.perfume?.imageStatus === 'UNVERIFIED_LEGACY' &&
        detailJson.perfume?.urls?.fragrantica === 'https://www.fragrantica.com/perfume/Mugler/Alien-707.html',
      '13. GET /api/perfumes/mugler-alien continues working cleanly with governance fields'
    );

    const filterLegacyRes = await fetch(`${baseUrl}/perfumes?imageStatus=UNVERIFIED_LEGACY&limit=5`);
    const filterLegacyJson = await filterLegacyRes.json();
    assert(
      filterLegacyRes.status === 200 &&
        filterLegacyJson.perfumes.length === 5 &&
        filterLegacyJson.perfumes.every(p => p.imageStatus === 'UNVERIFIED_LEGACY'),
      '9. Internal ?imageStatus=UNVERIFIED_LEGACY filter works cleanly'
    );

    // Create temporary docs for isolated transition & security tests (cleaned up immediately in finally)
    const tempLegacyDoc = await Perfume.create({
      name: '__Phase2 Temp Legacy Test__',
      brand: '__TempTest__',
      normalizedName: '__phase2 temp legacy test__',
      normalizedBrand: '__temptest__',
      slug: '__temptest__-phase2-legacy',
      images: { primary: 'https://fimgs.net/mdimg/perfume-thumbs/270x270.000000.jpg' },
      imageSource: 'EXISTING_DATASET',
      imageLicense: 'UNVERIFIED_EXTERNAL',
      imageStatus: 'UNVERIFIED_LEGACY',
    });
    tempLegacyId = tempLegacyDoc._id.toString();

    const tempVerifiedDoc = await Perfume.create({
      name: '__Phase2 Temp Verified Test__',
      brand: '__TempTest__',
      normalizedName: '__phase2 temp verified test__',
      normalizedBrand: '__temptest__',
      slug: '__temptest__-phase2-verified',
      images: { primary: 'https://cdn.example.com/verified.jpg' },
      imageSource: 'BRAND_OFFICIAL',
      imageLicense: 'BRAND_AUTHORIZED',
      imageStatus: 'VERIFIED',
    });
    tempVerifiedId = tempVerifiedDoc._id.toString();

    const resInvalid = await fetch(`${baseUrl}/perfumes/${tempLegacyId}/image-status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'ARBITRARY_INVALID' }),
    });
    assert(resInvalid.status === 400, `8a. Rejects arbitrary invalid status with 400 (got ${resInvalid.status})`);

    const resPlaceholder = await fetch(`${baseUrl}/perfumes/${tempLegacyId}/image-status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'PLACEHOLDER' }),
    });
    assert(resPlaceholder.status === 400, `8b. Rejects disallowed transition target PLACEHOLDER with 400 (got ${resPlaceholder.status})`);

    const resVerifyAttempt = await fetch(`${baseUrl}/perfumes/${tempLegacyId}/image-status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'VERIFIED' }),
    });
    assert(resVerifyAttempt.status === 403, `9. Rejects public attempt to mark image VERIFIED with 403 (got ${resVerifyAttempt.status})`);

    const resBrokenFirst = await fetch(`${baseUrl}/perfumes/${tempLegacyId}/image-status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'BROKEN' }),
    });
    const brokenFirstJson = await resBrokenFirst.json();
    assert(
      resBrokenFirst.status === 200 && brokenFirstJson.transitioned === true && brokenFirstJson.imageStatus === 'BROKEN',
      '6a. Allowed UNVERIFIED_LEGACY -> BROKEN transition succeeds once'
    );

    const resBrokenSecond = await fetch(`${baseUrl}/perfumes/${tempLegacyId}/image-status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'BROKEN' }),
    });
    const brokenSecondJson = await resBrokenSecond.json();
    assert(
      resBrokenSecond.status === 200 && brokenSecondJson.transitioned === false && brokenSecondJson.deduplicated === true,
      '6b. Duplicate telemetry report is deduplicated safely'
    );

    const resVerifyProtect = await fetch(`${baseUrl}/perfumes/${tempVerifiedId}/image-status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'BROKEN' }),
    });
    const verifyProtectJson = await resVerifyProtect.json();
    assert(
      resVerifyProtect.status === 200 && verifyProtectJson.transitioned === false && verifyProtectJson.imageStatus === 'VERIFIED',
      'VERIFIED record cannot be downgraded to BROKEN by passive telemetry'
    );

    // --- Group 5: Compliance, Matcher & Frontend UI Contracts ---
    console.log('\n--- Group 5: Static Compliance & Component Contracts ---');
    const classifySrc = fs.readFileSync(path.join(BACKEND_DIR, 'scripts/classifyPerfumeImages.js'), 'utf8');
    const controllerSrc = fs.readFileSync(path.join(BACKEND_DIR, 'controllers/perfumeController.js'), 'utf8');
    assert(
      !/fetch\(|axios|http\.request|https\.request/i.test(classifySrc) &&
        !/fetch\(|axios|http\.request|https\.request/i.test(controllerSrc),
      '7. Zero server-side HTTP/fetch/crawling code inside classifyPerfumeImages.js or perfumeController.js'
    );

    const cardSrc = fs.readFileSync(path.join(FRONTEND_DIR, 'components/perfumes/PerfumeCard.jsx'), 'utf8');
    const pdpSrc = fs.readFileSync(path.join(FRONTEND_DIR, 'pages/PerfumeDetailPage.jsx'), 'utf8');
    const evalModalSrc = fs.readFileSync(path.join(FRONTEND_DIR, 'components/ar/EvaluateSampleModal.jsx'), 'utf8');

    assert(
      cardSrc.includes('resolvePerfumeImage') &&
        cardSrc.includes('PerfumeFlaconPlaceholder') &&
        cardSrc.includes('reportBrokenPerfumeImage') &&
        cardSrc.includes('referrerPolicy='),
      '5a. PerfumeCard uses resolvePerfumeImage, PerfumeFlaconPlaceholder, passive telemetry, and no-referrer'
    );

    assert(
      pdpSrc.includes('resolvePerfumeImage') &&
        pdpSrc.includes('PerfumeFlaconPlaceholder') &&
        pdpSrc.includes('perfume.urls.fragrantica') &&
        pdpSrc.includes('Image source:'),
      '13/15a. PerfumeDetailPage uses central resolver, subtle source indicator, and stored perfume.urls.fragrantica'
    );

    assert(
      evalModalSrc.includes('MatchPerfumeThumb') &&
        evalModalSrc.includes('resolvePerfumeImage') &&
        evalModalSrc.includes('PerfumeFlaconPlaceholder') &&
        evalModalSrc.includes('referrerPolicy=') &&
        evalModalSrc.includes('m.fragranticaUrl'),
      '14/15b. EvaluateSampleModal uses central resolver, neutral placeholder, no-referrer, and stored m.fragranticaUrl'
    );

    // Matcher verification (CNO Phase 4A compatibility without modifying matcher)
    const firstBatch = await db.collection('cnosamples').findOne({ serialNo: 'CNO-2026-0020' });
    const matchRes = await fetch(`${baseUrl}/cno/${firstBatch._id}/formulations/CNO-2026-0020-F01/matches/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topNotes: ['Oud'], baseNotes: ['Musk'], accords: ['Woody'] }),
    });
    const matchJson = await matchRes.json();
    assert(
      matchRes.status === 200 &&
        matchJson.matches?.length > 0 &&
        matchJson.matches.some(m => Boolean(m.fragranticaUrl)),
      '12. perfumeMatcher pipeline continues returning ranked matches & fragranticaUrl unchanged'
    );
  } finally {
    if (tempLegacyId) await Perfume.findByIdAndDelete(tempLegacyId);
    if (tempVerifiedId) await Perfume.findByIdAndDelete(tempVerifiedId);
    const finalCount = await Perfume.countDocuments();
    assert(finalCount === 74548, `Post-cleanup perfume count strictly restored to 74,548 (got ${finalCount})`);
    server.close();
    await mongoose.disconnect();
  }

  console.log('\n========================================================================');
  console.log(`   PHASE 2 IMAGE GOVERNANCE SUITE COMPLETE: ${passed} PASSED, ${failed} FAILED`);
  console.log('========================================================================');
  process.exit(failed > 0 ? 1 : 0);
}

runPhase2Tests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
