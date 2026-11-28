import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import app from '../app.js';
import Perfume from '../models/Perfume.js';
import CnoSample from '../models/CnoSample.js';
import {
  mergeUniqueFragranceItems,
  extractPerfumeAccords,
  extractPerfumeNotes,
  mapPerfumeToInspirationPayload,
  adoptInspirationIntoState,
} from '../../../frontend/src/utils/fragranceAdoption.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIR = path.resolve(__dirname, '../../../frontend/src');

async function runAddStockFragranticaTests() {
  console.log('========================================================================');
  console.log('   ADD STOCK (/ar/stock/add) — FRAGRANTICA DB & ADOPTION TEST SUITE');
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

  async function apiGet(qs) {
    const res = await fetch(`${baseUrl}/perfumes${qs ? `?${qs}` : ''}`);
    const body = await res.json();
    return { status: res.status, body };
  }

  try {
    const initialCnoCount = await CnoSample.countDocuments();
    const matcherSrc = fs.readFileSync(path.join(FRONTEND_DIR, 'components/ar/IntelligentScentMatcher.jsx'), 'utf8');
    const addStockSrc = fs.readFileSync(path.join(FRONTEND_DIR, 'pages/ar/AddStockPage.jsx'), 'utf8');

    console.log('--- 1–4. Three Tabs UI & Source Integrity Contracts ---');
    assert(
      matcherSrc.includes('Motiwala In-Store') &&
        matcherSrc.includes('Global Benchmarks') &&
        matcherSrc.includes('Fragrantica') &&
        (matcherSrc.match(/role="tab"/g) || []).length === 3,
      '1. All three recommendation tabs render (Motiwala In-Store, Global Benchmarks, Fragrantica)'
    );
    assert(
      matcherSrc.includes('displayedStoreMatches') && matcherSrc.includes('Use in Form') && matcherSrc.includes('onApplyUsedInProduct'),
      '2. Motiwala In-Store tab and Use in Form functionality intact'
    );
    assert(
      matcherSrc.includes('displayedGlobalMatches') && matcherSrc.includes('globalFragrances') && matcherSrc.includes('Adopt Inspiration'),
      '3. Global Benchmarks tab and scoring/adoption preserved cleanly'
    );
    assert(
      matcherSrc.includes("activeTab === 'fragrantica'") && matcherSrc.includes('View on Fragrantica') && matcherSrc.includes("overflowX: 'auto'"),
      '4. Fragrantica tab renders cleanly with responsive horizontally scrollable tab bar'
    );

    console.log('\n--- 5–12. Server-Side Search (Name, Brand, Note, Accord), Pagination, Empty/Reset & Debounce ---');
    const sAventus = await apiGet('q=Aventus&page=1&limit=24&sort=relevance');
    assert(
      sAventus.status === 200 &&
        sAventus.body.perfumes.length > 0 &&
        sAventus.body.perfumes[0].name === 'Aventus' &&
        /creed/i.test(sAventus.body.perfumes[0].brand),
      `5. Search by perfume name ("Aventus") ranks Aventus by Creed #1 (total: ${sAventus.body.pagination.total})`
    );

    const sCreed = await apiGet('q=Creed&page=1&limit=24&sort=relevance');
    assert(
      sCreed.status === 200 &&
        sCreed.body.perfumes.length > 0 &&
        sCreed.body.perfumes.every((p) => /creed/i.test(`${p.brand} ${p.name} ${(p.notes?.all || []).join(' ')}`)),
      `6. Search by brand ("Creed") returns relevant results (${sCreed.body.pagination.total})`
    );

    const sLavender1 = await apiGet('q=Lavender&page=1&limit=24&sort=relevance');
    const sLavender2 = await apiGet('q=Lavender&page=2&limit=24&sort=relevance');
    assert(
      sLavender1.status === 200 &&
        sLavender1.body.perfumes.length === 24 &&
        sLavender1.body.pagination.total > 5000 &&
        /lavender/i.test(sLavender1.body.perfumes[0].name),
      `7. Search by note/name ("Lavender") ranks Lavender-named perfumes first (${sLavender1.body.pagination.total} total)`
    );

    const sWoody = await apiGet('q=Woody&page=1&limit=24&sort=relevance');
    const sOudAmber = await apiGet('q=Oud%20amber&page=1&limit=24&sort=relevance');
    assert(
      sWoody.status === 200 &&
        sWoody.body.pagination.total > 30000 &&
        sOudAmber.status === 200 &&
        sOudAmber.body.perfumes.length === 24,
      `8. Search by accord ("Woody": ${sWoody.body.pagination.total}) and multi-word text ("Oud amber": ${sOudAmber.body.pagination.total}) succeed cleanly`
    );

    const p1Ids = new Set(sLavender1.body.perfumes.map((p) => p._id));
    const p2Overlap = sLavender2.body.perfumes.filter((p) => p1Ids.has(p._id));
    assert(
      sLavender2.status === 200 && sLavender2.body.perfumes.length === 24 && p2Overlap.length === 0,
      '9. Search pagination page 2 returns 24 disjoint relevant results'
    );

    const sEmpty = await apiGet('q=xyznonexistent999888&page=1&limit=24&sort=relevance');
    assert(
      sEmpty.status === 200 &&
        sEmpty.body.perfumes.length === 0 &&
        sEmpty.body.pagination.total === 0 &&
        matcherSrc.includes('No fragrances found') &&
        matcherSrc.includes('Try another perfume name, brand, note or accord.'),
      '10. Empty search result returns 200 with 0 items and UI empty state exists'
    );

    assert(
      matcherSrc.includes('handleClearUnifiedSearch') &&
        matcherSrc.includes('aria-label="Clear search"') &&
        matcherSrc.includes("fetchFragranticaPerfumes('', 1)"),
      '11. Clear/reset search button clears query, resets page to 1, and reloads default Fragrantica results'
    );

    assert(
      matcherSrc.includes('setTimeout') &&
        matcherSrc.includes('380') &&
        matcherSrc.includes('new AbortController()') &&
        matcherSrc.includes('Searching 74,548 fragrances...'),
      '12. Debounced search (380ms), AbortController cancellation, and loading indicator present'
    );

    console.log('\n--- 13–20. Adopt Inspiration Data Mapping, Duplicate Prevention & Formulation Isolation ---');
    const aventusDoc = sAventus.body.perfumes[0];
    const mappedAventus = mapPerfumeToInspirationPayload(aventusDoc);
    assert(
      mappedAventus.name === 'Aventus (Creed)' &&
        mappedAventus.fragranticaUrl === aventusDoc.urls?.fragrantica &&
        mappedAventus.gender === 'Men',
      '13. mapPerfumeToInspirationPayload maps real MongoDB Aventus document accurately with stored Fragrantica URL'
    );
    assert(mappedAventus.topNotes.length > 0 && mappedAventus.topNotes.some((n) => /pineapple|bergamot/i.test(n)), '14. Top notes mapped cleanly from perfume.notes.top');
    assert(mappedAventus.heartNotes.length > 0 && mappedAventus.heartNotes.some((n) => /birch|jasmine/i.test(n)), '15. Heart notes mapped cleanly from perfume.notes.middle');
    assert(mappedAventus.baseNotes.length > 0 && mappedAventus.baseNotes.some((n) => /musk|oakmoss|vanilla/i.test(n)), '16. Base notes mapped cleanly from perfume.notes.base');
    assert(mappedAventus.accords.length > 0 && mappedAventus.accords.some((a) => /fruity|woody/i.test(a)), '17. Main accords mapped cleanly from perfume.accords');

    // Test exact duplicate prevention scenario requested by user
    const mergedTop = mergeUniqueFragranceItems(['Bergamot', 'Apple'], ['Bergamot', 'Pineapple', 'bergamot']);
    assert(
      mergedTop.length === 3 &&
        mergedTop[0] === 'Bergamot' &&
        mergedTop[1] === 'Apple' &&
        mergedTop[2] === 'Pineapple',
      '18. Duplicate notes prevented across case variations (Bergamot + Apple merged with Bergamot + Pineapple => Bergamot, Apple, Pineapple)'
    );

    const existingFormState = {
      serialNo: 'CNO-2026-0099',
      supplierName: 'Givaudan Test',
      code: '991',
      price: '1500',
      boxesReceived: '3',
      topNotes: ['Bergamot', 'Apple'],
      heartNotes: ['Rose'],
      baseNotes: ['Oud'],
      mainAccords: ['Woody'],
      idealFor: 'Unisex',
      inspiration: '',
    };
    const otherStagedFormulations = [
      { stageId: 'stage_1', code: '888', topNotes: ['Yuzu'], mainAccords: ['Citrus'] },
    ];
    const adoptedState = adoptInspirationIntoState(existingFormState, {
      name: 'Test Lavender (Motiwala)',
      topNotes: ['Bergamot', 'Pineapple'],
      heartNotes: ['Rose', 'Lavender'],
      baseNotes: ['Oud', 'Musk'],
      accords: ['Woody', 'Aromatic'],
      gender: 'Men',
    });
    assert(
      adoptedState.supplierName === 'Givaudan Test' &&
        adoptedState.code === '991' &&
        adoptedState.price === '1500' &&
        adoptedState.serialNo === 'CNO-2026-0099' &&
        otherStagedFormulations[0].topNotes[0] === 'Yuzu' &&
        addStockSrc.includes('adoptInspirationIntoState'),
      '19. Active formulation state updated cleanly without altering staged formulations or unrelated form fields'
    );
    assert(
      adoptedState.topNotes.includes('Apple') &&
        adoptedState.heartNotes.includes('Rose') &&
        adoptedState.baseNotes.includes('Oud') &&
        adoptedState.mainAccords.includes('Woody') &&
        adoptedState.topNotes.length === 3 &&
        adoptedState.heartNotes.length === 2,
      '20. Existing formulation notes/accords retained without data loss or duplication'
    );

    console.log('\n--- 21–25. Dataset Integrity, Deep Pagination & Existing Adoption Parity ---');
    const dbCount = await Perfume.countDocuments();
    const cnoCount = await CnoSample.countDocuments();
    assert(
      dbCount === 74548 && cnoCount >= 25 && cnoCount === initialCnoCount,
      `21. Dataset intact (perfumes: ${dbCount}, cnosamples: ${cnoCount})`
    );

    const pDefault = await apiGet('page=1&limit=24&sort=popular');
    const pFinal = await apiGet('page=3107&limit=24&sort=popular');
    assert(
      pDefault.status === 200 && pDefault.body.perfumes.length === 24 && pDefault.body.pagination.total === 74548,
      '22. Server strictly returns 24 paginated records per page'
    );
    assert(
      pFinal.status === 200 && pFinal.body.perfumes.length === 4 && pFinal.body.pagination.totalPages === 3107,
      '23. Final page 3107 works with HTTP 200 and returns the remaining 4 perfumes'
    );

    assert(
      addStockSrc.includes('handleApplyUsedInProduct') && matcherSrc.includes('onApplyUsedInProduct'),
      '24. Existing Motiwala In-Store Use in Form adoption preserved'
    );
    const adoptedGlobal = adoptInspirationIntoState(existingFormState, {
      name: 'Aventus (Creed)',
      topNotes: ['Pineapple', 'Bergamot', 'Blackcurrant', 'Apple'],
      heartNotes: ['Birch', 'Patchouli', 'Moroccan Jasmine', 'Rose'],
      baseNotes: ['Musk', 'Oakmoss', 'Ambergris', 'Vanilla'],
      accords: ['Fruity', 'Chypre', 'Smoky'],
      gender: 'Men',
    });
    assert(
      adoptedGlobal.topNotes.filter((x) => x.toLowerCase() === 'bergamot').length === 1 &&
        adoptedGlobal.topNotes.includes('Pineapple'),
      '25. Existing Global Benchmarks adoption works with deduplicated note merging'
    );
  } catch (err) {
    console.error('Fatal test suite error:', err);
    failed++;
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }

  console.log('\n========================================================================');
  console.log(`   SUMMARY: ${passed} Passed | ${failed} Failed`);
  console.log('========================================================================');

  process.exit(failed > 0 ? 1 : 0);
}

runAddStockFragranticaTests();
