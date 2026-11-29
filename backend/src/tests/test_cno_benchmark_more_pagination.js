import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import app from '../app.js';
import CnoSample from '../models/CnoSample.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIR = path.resolve(__dirname, '../../../frontend/src');

async function runBenchmarkMoreTests() {
  console.log('========================================================================');
  console.log('   CNO BENCHMARK MATCHES — PROGRESSIVE "+ MORE" PAGINATION TEST SUITE');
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
    const sample23 = await CnoSample.findOne({ serialNo: 'CNO-2026-0023' }).lean();
    assert(Boolean(sample23), 'Located CNO-2026-0023 in MongoDB');
    const cno23Id = sample23._id.toString();
    const f23 = sample23.items?.[0] || sample23;
    const f23Id = f23.formulationId || 'CNO-2026-0023-F01';
    const profile23 = f23.evaluations?.length
      ? f23.evaluations[f23.evaluations.length - 1].fragranceProfile
      : {
          topNotes: f23.topNotes || [],
          heartNotes: f23.heartNotes || [],
          baseNotes: f23.baseNotes || [],
          accords: f23.accords || [],
        };

    // Test 1: Initial Top 5 preview batch (#1-#5)
    const page1 = await apiPost(`/cno/${cno23Id}/formulations/${f23Id}/matches/preview`, {
      formulationId: f23Id,
      profile: f23.profile || sample23.profile,
      fragranceProfile: profile23,
      limit: 5,
      offset: 0,
    });
    assert(
      page1.status === 200 &&
        page1.body.success === true &&
        page1.body.matches.length === 5 &&
        page1.body.matches[0].rank === 1 &&
        page1.body.matches[4].rank === 5 &&
        page1.body.hasMore === true &&
        page1.body.total > 15,
      `1. Initial request returns #1..#5 with hasMore=true (total=${page1.body.total}, #1=${page1.body.matches?.[0]?.name} ${page1.body.matches?.[0]?.similarity}%, #5=${page1.body.matches?.[4]?.similarity}%)`
    );

    // Test 2: Second batch (#6-#10) via More
    const page2 = await apiPost(`/cno/${cno23Id}/formulations/${f23Id}/matches/preview`, {
      formulationId: f23Id,
      profile: f23.profile || sample23.profile,
      fragranceProfile: profile23,
      limit: 5,
      offset: 5,
    });
    const ids1 = new Set(page1.body.matches.map((m) => m.perfumeId));
    const overlap12 = page2.body.matches.filter((m) => ids1.has(m.perfumeId));
    assert(
      page2.status === 200 &&
        page2.body.matches.length === 5 &&
        page2.body.matches[0].rank === 6 &&
        page2.body.matches[4].rank === 10 &&
        overlap12.length === 0 &&
        page1.body.matches[4].similarity >= page2.body.matches[0].similarity &&
        page2.body.hasMore === true,
      `2. Second request (offset=5) returns disjoint #6..#10 with continuous scores (#5=${page1.body.matches[4].similarity}% >= #6=${page2.body.matches[0].similarity}% >= #10=${page2.body.matches[4].similarity}%)`
    );

    // Test 3: Third batch (#11-#15) via Second More
    const page3 = await apiPost(`/cno/${cno23Id}/formulations/${f23Id}/matches/preview`, {
      formulationId: f23Id,
      profile: f23.profile || sample23.profile,
      fragranceProfile: profile23,
      limit: 5,
      offset: 10,
    });
    const ids12 = new Set([...ids1, ...page2.body.matches.map((m) => m.perfumeId)]);
    const overlap123 = page3.body.matches.filter((m) => ids12.has(m.perfumeId));
    assert(
      page3.status === 200 &&
        page3.body.matches.length === 5 &&
        page3.body.matches[0].rank === 11 &&
        page3.body.matches[4].rank === 15 &&
        overlap123.length === 0 &&
        page2.body.matches[4].similarity >= page3.body.matches[0].similarity &&
        page3.body.hasMore === true,
      `3. Third request (offset=10) returns disjoint #11..#15 with continuous scores (#10=${page2.body.matches[4].similarity}% >= #11=${page3.body.matches[0].similarity}% >= #15=${page3.body.matches[4].similarity}%)`
    );

    // Verify descending sort across combined #1..#15
    const combined15 = [...page1.body.matches, ...page2.body.matches, ...page3.body.matches];
    const monotonic = combined15.every((m, idx) => idx === 0 || combined15[idx - 1].similarity >= m.similarity);
    assert(monotonic, '4. Combined #1..#15 sequence is monotonically non-increasing in similarity score');

    // Test 5: Exhaustion boundary (final partial batch + beyond total)
    const total23 = page1.body.total;
    const nearEnd = await apiPost(`/cno/${cno23Id}/formulations/${f23Id}/matches/preview`, {
      formulationId: f23Id,
      profile: f23.profile || sample23.profile,
      fragranceProfile: profile23,
      limit: 5,
      offset: Math.max(0, total23 - 2),
    });
    const beyondEnd = await apiPost(`/cno/${cno23Id}/formulations/${f23Id}/matches/preview`, {
      formulationId: f23Id,
      profile: f23.profile || sample23.profile,
      fragranceProfile: profile23,
      limit: 5,
      offset: total23,
    });
    assert(
      nearEnd.status === 200 &&
        nearEnd.body.matches.length === Math.min(2, total23) &&
        nearEnd.body.hasMore === false &&
        beyondEnd.status === 200 &&
        beyondEnd.body.matches.length === 0 &&
        beyondEnd.body.hasMore === false,
      `5. Result exhaustion sets hasMore=false cleanly at boundary (offset=${total23 - 2} => ${nearEnd.body.matches.length} items, hasMore=false)`
    );

    // Test 6: Natural small-result exhaustion (< 10 matches total)
    const niche1 = await apiPost(`/cno/${cno23Id}/formulations/${f23Id}/matches/preview`, {
      formulationId: f23Id,
      fragranceProfile: { topNotes: ['Wasabi'], heartNotes: [], baseNotes: [], accords: [] },
      limit: 5,
      offset: 0,
    });
    const nicheTotal = niche1.body.total;
    let nicheExhaustOk = niche1.status === 200 && niche1.body.matches.length > 0 && nicheTotal > 5;
    if (niche1.body.hasMore) {
      let curOffset = niche1.body.matches.length;
      let loops = 0;
      let lastHasMore = true;
      while (lastHasMore && loops < 15) {
        const nextChunk = await apiPost(`/cno/${cno23Id}/formulations/${f23Id}/matches/preview`, {
          formulationId: f23Id,
          fragranceProfile: { topNotes: ['Wasabi'], heartNotes: [], baseNotes: [], accords: [] },
          limit: 5,
          offset: curOffset,
        });
        curOffset += nextChunk.body.matches.length;
        lastHasMore = nextChunk.body.hasMore;
        loops++;
      }
      nicheExhaustOk = nicheExhaustOk && lastHasMore === false && curOffset === nicheTotal;
    }
    assert(
      nicheExhaustOk || nicheTotal <= 5,
      `6. Natural niche note exhaustion completes cleanly (Wasabi total=${nicheTotal}, reaches hasMore=false)`
    );

    // Test 7: GET evaluation matches endpoint supports limit & offset cleanly
    const sample20 = await CnoSample.findOne({ serialNo: 'CNO-2026-0020' }).lean();
    assert(Boolean(sample20), 'Located CNO-2026-0020 in MongoDB');
    const cno20Id = sample20._id.toString();
    const evalP1 = await apiGet(`/cno/${cno20Id}/formulations/CNO-2026-0020-F01/evaluations/latest/matches?limit=5&offset=0`);
    const evalP2 = await apiGet(`/cno/${cno20Id}/formulations/CNO-2026-0020-F01/evaluations/latest/matches?limit=5&offset=5`);
    const evalIds1 = new Set((evalP1.body.matches || []).map((m) => m.perfumeId));
    const evalOverlap = (evalP2.body.matches || []).filter((m) => evalIds1.has(m.perfumeId));
    assert(
      evalP1.status === 200 &&
        evalP2.status === 200 &&
        evalP1.body.matches.length === 5 &&
        evalP2.body.matches.length === 5 &&
        evalP2.body.matches[0].rank === 6 &&
        evalOverlap.length === 0 &&
        evalP1.body.pagination === undefined,
      '7. GET saved evaluation matches supports limit/offset cleanly with disjoint #1..#5 and #6..#10'
    );

    // Test 8: Frontend contract & UI presence check
    const modalSrc = fs.readFileSync(path.join(FRONTEND_DIR, 'components/ar/EvaluateSampleModal.jsx'), 'utf8');
    const apiSrc = fs.readFileSync(path.join(FRONTEND_DIR, 'lib/api.js'), 'utf8');
    assert(
      modalSrc.includes('handleLoadMoreMatches') &&
        modalSrc.includes('+ More') &&
        modalSrc.includes('No more fragrance matches available.') &&
        apiSrc.includes('buildMatchWindowQuery'),
      '8. Frontend implements handleLoadMoreMatches, + More button, end message, and API query helpers'
    );

    console.log('\n========================================================================');
    console.log(`   SUMMARY: ${passed} Passed | ${failed} Failed`);
    console.log('========================================================================\n');
    if (failed > 0) process.exitCode = 1;
  } finally {
    server.close();
    await mongoose.disconnect();
  }
}

runBenchmarkMoreTests().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
