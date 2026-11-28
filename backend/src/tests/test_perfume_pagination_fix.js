import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import app from '../app.js';
import Perfume from '../models/Perfume.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIR = path.resolve(__dirname, '../../../frontend/src');

async function runPaginationRegressionTests() {
  console.log('========================================================================');
  console.log('   MPERFUME — PERFUME ARCHIVE DEEP PAGINATION & SORT REGRESSION SUITE');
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

  async function fetchJson(queryString) {
    const url = `${baseUrl}/perfumes${queryString ? `?${queryString}` : ''}`;
    const res = await fetch(url);
    const body = await res.json();
    return { status: res.status, body };
  }

  function hasStage(plan, stageName) {
    if (!plan || typeof plan !== 'object') return false;
    if (plan.stage === stageName) return true;
    return hasStage(plan.inputStage, stageName) || (Array.isArray(plan.inputStages) && plan.inputStages.some((s) => hasStage(s, stageName)));
  }

  try {
    console.log('--- Group 1: MongoDB Compound Indexes & IXSCAN Query Plans ---');
    const indexes = await Perfume.collection.indexes();
    const indexNames = new Set(indexes.map((i) => i.name));
    for (const expectedName of [
      'rating.count_-1_rating.value_-1',
      'rating.value_-1_rating.count_-1',
      'rating.value_1_rating.count_-1',
      'year_-1_rating.value_-1',
      'year_1_rating.value_-1'
    ]) {
      assert(indexNames.has(expectedName), `Atlas collection has compound index: ${expectedName}`);
    }

    for (const [sortLabel, sortSpec] of [
      ['popular', { 'rating.count': -1, 'rating.value': -1 }],
      ['rating-desc', { 'rating.value': -1, 'rating.count': -1 }],
      ['rating-asc', { 'rating.value': 1, 'rating.count': -1 }],
      ['newest', { year: -1, 'rating.value': -1 }],
      ['oldest', { year: 1, 'rating.value': -1 }]
    ]) {
      const explain = await Perfume.find({})
        .sort(sortSpec)
        .skip(74544)
        .limit(24)
        .allowDiskUse(true)
        .explain('queryPlanner');
      const plan = explain.queryPlanner?.winningPlan;
      assert(
        hasStage(plan, 'IXSCAN') && !hasStage(plan, 'SORT') && !hasStage(plan, 'COLLSCAN'),
        `Query plan for sort=${sortLabel} at skip=74544 uses IXSCAN without in-memory SORT/COLLSCAN`
      );
    }

    console.log('\n--- Group 2: Deep Pagination & Boundary Conditions ---');
    const p1 = await fetchJson('page=1&limit=24&sort=popular');
    assert(p1.status === 200 && p1.body.success === true, 'Page 1 returns HTTP 200');
    assert(p1.body.perfumes.length === 24, 'Page 1 returns 24 items');
    assert(p1.body.pagination.total >= 74548, `Total archive count preserved (${p1.body.pagination.total})`);
    assert(p1.body.pagination.totalPages === Math.ceil(p1.body.pagination.total / 24), `totalPages matches ceil(total/24) (${p1.body.pagination.totalPages})`);
    assert(p1.body.pagination.hasNextPage === true && p1.body.pagination.hasPrevPage === false, 'Page 1 next/prev flags accurate');

    const total = p1.body.pagination.total;
    const totalPages = p1.body.pagination.totalPages;
    const expectedLastCount = total - (totalPages - 1) * 24;

    const pMid = await fetchJson('page=1500&limit=24&sort=popular');
    assert(pMid.status === 200 && pMid.body.perfumes.length === 24, 'Middle page (1500) returns HTTP 200 with 24 items');

    const p3000 = await fetchJson('page=3000&limit=24&sort=popular');
    assert(p3000.status === 200 && p3000.body.perfumes.length === 24, 'Deep page (3000) returns HTTP 200 with 24 items');

    const pLastPopular = await fetchJson(`page=${totalPages}&limit=24&sort=popular`);
    assert(
      pLastPopular.status === 200 &&
        pLastPopular.body.success === true &&
        pLastPopular.body.perfumes.length === expectedLastCount &&
        pLastPopular.body.pagination.hasNextPage === false &&
        pLastPopular.body.pagination.hasPrevPage === true &&
        pLastPopular.body.pagination.hasPreviousPage === true &&
        pLastPopular.body.pagination.currentPage === totalPages,
      `Final page (${totalPages}) with sort=popular returns HTTP 200 & ${expectedLastCount} items`
    );

    const pLastDefault = await fetchJson(`page=${totalPages}&limit=24`);
    assert(
      pLastDefault.status === 200 && pLastDefault.body.perfumes.length === expectedLastCount,
      `Final page (${totalPages}) with default sort returns HTTP 200 & ${expectedLastCount} items`
    );

    const pBeyond1 = await fetchJson(`page=${totalPages + 1}&limit=24&sort=popular`);
    assert(
      pBeyond1.status === 200 &&
        pBeyond1.body.perfumes.length === 0 &&
        pBeyond1.body.pagination.hasNextPage === false &&
        pBeyond1.body.pagination.hasPrevPage === true,
      `Beyond final page (${totalPages + 1}) returns HTTP 200 cleanly with empty array`
    );

    const pBeyond3 = await fetchJson(`page=${totalPages + 3}&limit=24&sort=popular`);
    assert(pBeyond3.status === 200 && pBeyond3.body.perfumes.length === 0, `Far beyond page (${totalPages + 3}) returns HTTP 200 cleanly`);

    const pNeg = await fetchJson('page=-5&limit=24&sort=popular');
    assert(pNeg.status === 200 && pNeg.body.pagination.page === 1 && pNeg.body.perfumes.length === 24, 'Negative page clamps safely to page 1');

    const pHugeLimit = await fetchJson('page=1&limit=9999&sort=popular');
    assert(pHugeLimit.status === 200 && pHugeLimit.body.pagination.limit === 100 && pHugeLimit.body.perfumes.length === 100, 'Excessive limit clamps safely to 100');

    const pInvalidSort = await fetchJson('page=2&limit=24&sort=bogus-sort');
    assert(pInvalidSort.status === 200 && pInvalidSort.body.perfumes.length === 24, 'Invalid sort falls back cleanly without HTTP 500');

    console.log('\n--- Group 3: All Sort Modes Across Page 1 & Final Page ---');
    for (const sortMode of [
      'popular',
      'rating-desc',
      'rating-asc',
      'newest',
      'oldest',
      'name-asc',
      'name-desc',
      'brand-asc'
    ]) {
      const r1 = await fetchJson(`page=1&limit=24&sort=${sortMode}`);
      const rLast = await fetchJson(`page=${totalPages}&limit=24&sort=${sortMode}`);
      assert(
        r1.status === 200 &&
          r1.body.perfumes.length === 24 &&
          rLast.status === 200 &&
          rLast.body.perfumes.length === expectedLastCount,
        `Sort '${sortMode}' succeeds with HTTP 200 on both page 1 (24) and final page ${totalPages} (${expectedLastCount})`
      );
    }

    console.log('\n--- Group 4: Filters + Deep Pagination + Combined Sort ---');
    const filterChecks = [
      ['q=oud&page=1&limit=24', (b) => b.perfumes.length > 0 && b.pagination.total > 100],
      ['brand=Chanel&page=1&limit=24', (b) => b.perfumes.length > 0],
      ['gender=Women&sort=newest&page=500&limit=24', (b) => b.perfumes.length === 24],
      ['accord=woody&sort=newest&page=1880&limit=24', (b) => b.perfumes.length > 0],
      ['accord=woody&sort=popular&page=1880&limit=24', (b) => b.perfumes.length > 0],
      ['note=vanilla&sort=popular&page=100&limit=24', (b) => b.perfumes.length === 24],
      ['minYear=2020&maxYear=2025&sort=newest&page=50&limit=24', (b) => b.perfumes.length === 24],
      ['minRating=4.2&sort=rating-desc&page=50&limit=24', (b) => b.perfumes.length === 24],
      ['hasImage=true&sort=newest&page=824&limit=24', (b) => b.perfumes.length > 0],
      ['gender=Unisex&accord=woody&minYear=2015&sort=rating-desc&page=2&limit=24', (b) => b.perfumes.length === 24]
    ];

    for (const [qs, validator] of filterChecks) {
      const r = await fetchJson(qs);
      assert(r.status === 200 && r.body.success === true && validator(r.body), `Filter query '${qs}' returns HTTP 200 & valid results`);
    }

    console.log('\n--- Group 5: Frontend Safeguard Contract Verification ---');
    const pageSrc = fs.readFileSync(path.join(FRONTEND_DIR, 'pages/PerfumesPage.jsx'), 'utf8');
    const apiSrc = fs.readFileSync(path.join(FRONTEND_DIR, 'lib/api.js'), 'utf8');

    assert(apiSrc.includes('options.signal'), 'frontend/src/lib/api.js passes AbortSignal to fetch');
    assert(pageSrc.includes('new AbortController()') && pageSrc.includes('controller.abort()'), 'PerfumesPage uses AbortController to cancel stale/duplicate requests');
    assert(pageSrc.includes("err?.name === 'AbortError'"), 'PerfumesPage suppresses AbortError cleanly without false error banners');
    assert(pageSrc.includes('params.toString() !== searchParams.toString()'), 'PerfumesPage guards setSearchParams to prevent redundant URL updates');
    assert(pageSrc.includes('nextPagination.total > 0 && page > nextPagination.totalPages'), 'PerfumesPage clamps out-of-range page only after valid API pagination response');
    assert(pageSrc.includes('ALLOWED_SORTS') && pageSrc.includes('ALLOWED_LIMITS'), 'PerfumesPage validates URL sort and limit parameters');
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

runPaginationRegressionTests();
