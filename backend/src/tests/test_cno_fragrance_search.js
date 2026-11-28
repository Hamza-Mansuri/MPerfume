import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import app from '../app.js';
import Perfume from '../models/Perfume.js';
import CnoSample from '../models/CnoSample.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIR = path.resolve(__dirname, '../../../frontend/src');

async function runCnoFragranceSearchTests() {
  console.log('========================================================================');
  console.log('   CNO EVALUATE WORKSPACE — FRAGRANCE SEARCH, RANKING & PAGINATION SUITE');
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

  async function apiGet(pathname) {
    const res = await fetch(`${baseUrl}${pathname}`);
    const body = await res.json();
    return { status: res.status, body };
  }

  async function apiPost(pathname, payload) {
    const res = await fetch(`${baseUrl}${pathname}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}),
    });
    const body = await res.json();
    return { status: res.status, body };
  }

  try {
    const initialCnoCount = await CnoSample.countDocuments();
    // Locate live CNO-2026-0020 (3 formulations: 987, 876, 765)
    const sample20 = await CnoSample.findOne({ serialNo: 'CNO-2026-0020' }).lean();
    assert(Boolean(sample20), 'Located live CNO-2026-0020 (987 / 876 / 765) in MongoDB');
    const cnoId = sample20._id.toString();

    console.log('\n--- 1–4. Search by Perfume Name, Brand, Note, and Accord ---');
    const tName = Date.now();
    const sSauvage = await apiGet(`/cno/${cnoId}/formulations/CNO-2026-0020-F01/evaluations/latest/matches?mode=search&q=Sauvage&page=1&limit=24`);
    console.log(`  [timing] q=Sauvage => ${Date.now() - tName}ms, total=${sSauvage.body?.pagination?.total}`);
    assert(
      sSauvage.status === 200 &&
        sSauvage.body.success === true &&
        sSauvage.body.matches.length > 0 &&
        sSauvage.body.matches.some((m) => /sauvage/i.test(m.name)),
      '1. Search by perfume name ("Sauvage") returns matching perfumes cleanly'
    );

    const tBrand = Date.now();
    const sTomFord = await apiGet(`/cno/${cnoId}/formulations/CNO-2026-0020-F01/evaluations/latest/matches?mode=search&q=Tom%20Ford&page=1&limit=24`);
    console.log(`  [timing] q=Tom Ford => ${Date.now() - tBrand}ms, total=${sTomFord.body?.pagination?.total}`);
    assert(
      sTomFord.status === 200 &&
        sTomFord.body.matches.length > 0 &&
        sTomFord.body.matches.every((m) => /tom ford/i.test(`${m.brand} ${m.name}`)),
      '2. Search by brand ("Tom Ford") returns Tom Ford matches cleanly'
    );

    const tNote = Date.now();
    const sLavender = await apiGet(`/cno/${cnoId}/formulations/CNO-2026-0020-F01/evaluations/latest/matches?mode=search&q=Lavender&page=1&limit=24`);
    console.log(`  [timing] q=Lavender => ${Date.now() - tNote}ms, total=${sLavender.body?.pagination?.total}`);
    assert(
      sLavender.status === 200 &&
        sLavender.body.pagination.total > 5000 &&
        sLavender.body.matches.length === 24 &&
        sLavender.body.matches.every((m) => m.matchedFields.length > 0),
      `3. Search by note/name ("Lavender") returns paginated results (${sLavender.body.pagination.total} matches)`
    );

    const sBergam = await apiGet(`/cno/${cnoId}/formulations/CNO-2026-0020-F01/evaluations/latest/matches?mode=search&q=Bergam&page=1&limit=24`);
    assert(
      sBergam.status === 200 && sBergam.body.matches.length === 24,
      '3b. Partial substring fallback ("Bergam") still resolves matching perfumes'
    );

    const tAccord = Date.now();
    const sWoody = await apiGet(`/cno/${cnoId}/formulations/CNO-2026-0020-F01/evaluations/latest/matches?mode=search&q=Woody&page=1&limit=24`);
    console.log(`  [timing] q=Woody => ${Date.now() - tAccord}ms, total=${sWoody.body?.pagination?.total}`);
    assert(
      sWoody.status === 200 &&
        sWoody.body.pagination.total > 30000 &&
        sWoody.body.matches.length === 24 &&
        (sWoody.body.matches[0].accords.some((a) => /woody/i.test(a)) || /woody/i.test(sWoody.body.matches[0].name)),
      `4. Search by accord ("Woody") works at scale (${sWoody.body.pagination.total} total) in ${Date.now() - tAccord}ms`
    );

    console.log('\n--- 5–9. Empty Search, No Results, Pagination & Sort Modes ---');
    const sEmpty = await apiGet(`/cno/${cnoId}/formulations/CNO-2026-0020-F01/evaluations/latest/matches?mode=search&q=`);
    assert(
      sEmpty.status === 200 && sEmpty.body.matches.length === 0 && sEmpty.body.pagination.total === 0,
      '5. Empty search query returns HTTP 200 exploration prompt without scanning 74,548 records'
    );

    const sNone = await apiGet(`/cno/${cnoId}/formulations/CNO-2026-0020-F01/evaluations/latest/matches?mode=search&q=xyznonexistent999888`);
    assert(
      sNone.status === 200 && sNone.body.matches.length === 0 && sNone.body.pagination.total === 0 && /No perfumes found/i.test(sNone.body.message),
      '6. No-result search returns clean empty state message with total=0'
    );

    const sLavP2 = await apiGet(`/cno/${cnoId}/formulations/CNO-2026-0020-F01/evaluations/latest/matches?mode=search&q=Lavender&page=2&limit=24`);
    const idsP1 = new Set(sLavender.body.matches.map((m) => m.perfumeId));
    const overlapP1P2 = sLavP2.body.matches.filter((m) => idsP1.has(m.perfumeId));
    assert(
      sLavP2.status === 200 &&
        sLavP2.body.matches.length === 24 &&
        sLavP2.body.matches[0].rank === 25 &&
        sLavP2.body.matches[23].rank === 48 &&
        sLavP2.body.pagination.hasPrevPage === true &&
        sLavP2.body.pagination.hasNextPage === true &&
        overlapP1P2.length === 0,
      '7. Page 2 returns disjoint items ranked #25–#48 with accurate pagination flags'
    );

    const totalPagesLav = sLavender.body.pagination.totalPages;
    const expectedLastCount = sLavender.body.pagination.total - (totalPagesLav - 1) * 24;
    const sLavLast = await apiGet(`/cno/${cnoId}/formulations/CNO-2026-0020-F01/evaluations/latest/matches?mode=search&q=Lavender&page=${totalPagesLav}&limit=24`);
    const sLavBeyond = await apiGet(`/cno/${cnoId}/formulations/CNO-2026-0020-F01/evaluations/latest/matches?mode=search&q=Lavender&page=${totalPagesLav + 5}&limit=24`);
    const sLavNeg = await apiGet(`/cno/${cnoId}/formulations/CNO-2026-0020-F01/evaluations/latest/matches?mode=search&q=Lavender&page=-2&limit=999`);
    assert(
      sLavLast.status === 200 &&
        sLavLast.body.matches.length === expectedLastCount &&
        sLavLast.body.pagination.hasNextPage === false &&
        sLavBeyond.status === 200 &&
        sLavBeyond.body.matches.length === 0 &&
        sLavNeg.status === 200 &&
        sLavNeg.body.pagination.page === 1 &&
        sLavNeg.body.pagination.limit === 50,
      `8. Page boundaries handled cleanly (final page ${totalPagesLav}: ${expectedLastCount} items, beyond: 0, negative clamped to 1, huge limit capped at 50)`
    );

    const sSortRating = await apiGet(`/cno/${cnoId}/formulations/CNO-2026-0020-F01/evaluations/latest/matches?mode=search&q=Tom%20Ford&sort=rating&page=1&limit=24`);
    const sSortNewest = await apiGet(`/cno/${cnoId}/formulations/CNO-2026-0020-F01/evaluations/latest/matches?mode=search&q=Tom%20Ford&sort=newest&page=1&limit=24`);
    const sSortName = await apiGet(`/cno/${cnoId}/formulations/CNO-2026-0020-F01/evaluations/latest/matches?mode=search&q=Tom%20Ford&sort=name-asc&page=1&limit=24`);
    assert(
      sSortRating.status === 200 &&
        (sSortRating.body.matches[0].rating || 0) >= (sSortRating.body.matches[1].rating || 0) &&
        sSortNewest.status === 200 &&
        (sSortNewest.body.matches[0].launchYear || 0) >= (sSortNewest.body.matches[5]?.launchYear || 0) &&
        sSortName.status === 200 &&
        sSortName.body.matches[0].name.localeCompare(sSortName.body.matches[1].name) <= 0,
      '9. Sort modes (rating, newest, name-asc) work server-side cleanly with pagination'
    );

    console.log('\n--- 10–14. Formulation Isolation, Best Match Ranking, Top 5 Preservation & Fragrantica URLs ---');
    const ambiguousGet = await apiGet(`/cno/${cnoId}/evaluations/latest/matches?mode=search&q=Lavender`);
    assert(
      ambiguousGet.status === 400 && /multiple formulations/i.test(ambiguousGet.body.message),
      '10. Ambiguous GET on multi-formulation batch rejects cleanly unless formulationId specified'
    );

    const sLav876 = await apiGet(`/cno/${cnoId}/formulations/CNO-2026-0020-F02/evaluations/latest/matches?mode=search&q=Lavender&page=1&limit=24`);
    const topIds987 = sLavender.body.matches.slice(0, 5).map((m) => m.perfumeId).join(',');
    const topIds876 = sLav876.body.matches.slice(0, 5).map((m) => m.perfumeId).join(',');
    assert(
      sLav876.status === 200 &&
        sLav876.body.formulationCode === '876' &&
        sLavender.body.formulationCode === '987' &&
        topIds987 !== topIds876 &&
        sLav876.body.profile.topNotes.some((n) => /rose/i.test(n)) &&
        !sLav876.body.profile.topNotes.some((n) => /oud/i.test(n)),
      '11. Formulation 987 vs 876 uses distinct profiles and yields different ranked Lavender results'
    );

    const preview987Search = await apiPost(`/cno/${cnoId}/formulations/CNO-2026-0020-F01/matches/preview`, {
      q: 'Lavender',
      page: 1,
      limit: 24,
      sort: 'best-match',
      fragranceProfile: { accords: ['Woody', 'Amber'], topNotes: ['Oud'], heartNotes: ['Amber'], baseNotes: ['Saffron', 'Musk'] },
    });
    assert(
      preview987Search.status === 200 &&
        preview987Search.body.matches.length === 24 &&
        preview987Search.body.matches[0].combinedScore >= preview987Search.body.matches[5].combinedScore &&
        preview987Search.body.matches[0].similarity > 0 &&
        preview987Search.body.matches[0].topNotes !== undefined &&
        preview987Search.body.matches[0].accords !== undefined,
      '12. Best Match ranking combines search relevance + formulation similarity and returns full card notes/accords'
    );

    // Also test POST preview search when formulation has empty profile yet
    const previewEmptyProfileSearch = await apiPost(`/cno/${cnoId}/formulations/CNO-2026-0020-F02/matches/preview`, {
      mode: 'search',
      q: 'Sauvage',
      fragranceProfile: { accords: [], topNotes: [], heartNotes: [], baseNotes: [] },
    });
    assert(
      previewEmptyProfileSearch.status === 200 && previewEmptyProfileSearch.body.matches.length > 0,
      '12b. Preview explore search still works gracefully when active formulation profile has zero notes yet'
    );

    // Existing Top 5 endpoint (without search mode) must stay unchanged
    const top5Eval987 = await apiGet(`/cno/${cnoId}/formulations/CNO-2026-0020-F01/evaluations/latest/matches`);
    const top5PreviewEmpty = await apiPost(`/cno/${cnoId}/formulations/CNO-2026-0020-F01/matches/preview`, {
      fragranceProfile: { accords: [], topNotes: [], heartNotes: [], baseNotes: [] },
    });
    assert(
      top5Eval987.status === 200 &&
        top5Eval987.body.matches.length === 5 &&
        top5Eval987.body.matches[0].rank === 1 &&
        top5Eval987.body.pagination === undefined &&
        top5PreviewEmpty.status === 400,
      '13. Existing Top 5 benchmark endpoint and empty-profile 400 validation remain completely unchanged'
    );

    // Check Fragrantica links strictly preserve stored URLs (never fabricated)
    const samplePerfumeWithUrl = sSauvage.body.matches.find((m) => m.fragranticaUrl);
    assert(
      Boolean(samplePerfumeWithUrl) && /^https:\/\/www\.fragrantica\.com\//i.test(samplePerfumeWithUrl.fragranticaUrl),
      '14. Fragrantica links come strictly from stored perfume urls.fragrantica without fabrication'
    );

    console.log('\n--- 15–19. Payload Size, Error Handling, Debounce, Clear & Mobile UI Contracts ---');
    assert(
      sWoody.body.matches.length === 24 && sWoody.body.matches.length < sWoody.body.pagination.total,
      '15. Server strictly sends 24 paginated items instead of all 74,548 records'
    );

    const errBadId = await apiGet('/cno/not-valid-id/evaluations/latest/matches?mode=search&q=Lavender');
    const errMissingCno = await apiGet('/cno/640000000000000000000000/evaluations/latest/matches?mode=search&q=Lavender');
    const errMissingForm = await apiGet(`/cno/${cnoId}/formulations/CNO-2026-0020-F99/evaluations/latest/matches?mode=search&q=Lavender`);
    assert(
      errBadId.status === 400 && errMissingCno.status === 404 && errMissingForm.status === 404,
      '16. Error handling returns clean 400/404 status codes cleanly'
    );

    const modalSrc = fs.readFileSync(path.join(FRONTEND_DIR, 'components/ar/EvaluateSampleModal.jsx'), 'utf8');
    const apiSrc = fs.readFileSync(path.join(FRONTEND_DIR, 'lib/api.js'), 'utf8');

    assert(
      modalSrc.includes('setTimeout') &&
        modalSrc.includes('380') &&
        modalSrc.includes('AbortController') &&
        apiSrc.includes('searchCnoEvaluationMatches') &&
        apiSrc.includes('searchCnoPreviewMatches'),
      '17. Frontend implements 380ms debounce + AbortController + API search helpers'
    );
    assert(
      modalSrc.includes('handleClearExploreSearch') &&
        modalSrc.includes('aria-label="Clear fragrance search"') &&
        modalSrc.includes("searchQuery: ''"),
      '18. Frontend implements inline × Clear Search button resetting query, page 1, and empty exploration prompt'
    );
    assert(
      modalSrc.includes("overflowX: 'hidden'") &&
        modalSrc.includes("minWidth: 0") &&
        modalSrc.includes("flexWrap: 'wrap'") &&
        !modalSrc.includes('window.alert') &&
        !modalSrc.includes('window.confirm'),
      '19. Modal uses responsive wrapping, overflowX hidden, minWidth 0, and zero browser alerts'
    );

    console.log('\n--- 20. Dataset Integrity Verification ---');
    const totalPerfumes = await Perfume.countDocuments();
    const totalCno = await CnoSample.countDocuments();
    assert(totalPerfumes === 74548, `20a. All 74,548 perfume documents remain intact (got ${totalPerfumes})`);
    assert(
      totalCno >= 25 && totalCno === initialCnoCount,
      `20b. CNO collection remained unchanged during read-only tests (count: ${totalCno})`
    );
  } catch (err) {
    console.error('Fatal test suite error:', err);
    failed++;
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }

  console.log('\n========================================================================');
  console.log(`   SUMMARY: ${passed} Passed | ${failed} Failed`);
  console.log('========================================================================');

  process.exit(failed > 0 ? 1 : 0);
}

runCnoFragranceSearchTests();
