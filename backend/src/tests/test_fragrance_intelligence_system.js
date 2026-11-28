import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import User from '../models/User.js';
import Perfume from '../models/Perfume.js';
import CnoSample from '../models/CnoSample.js';
import FragranceIntelligence from '../models/FragranceIntelligence.js';
import FragranceUsage from '../models/FragranceUsage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIR = path.resolve(__dirname, '../../../frontend/src');

async function runFragranceIntelligenceTests() {
  console.log('========================================================================');
  console.log('   FRAGRANCE INTELLIGENCE SYSTEM + ADD STOCK CODE FIX — TEST SUITE');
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

  const createdSampleIds = [];
  const createdFragIds = [];
  const createdUserIds = [];

  async function req(method, urlPath, { token = null, body = null } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers,
      ...(body !== null ? { body: JSON.stringify(body) } : {}),
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  }

  try {
    // ------------------------------------------------------------------------
    // PART A: Frontend Navigation, Naming, & Add Stock Code Optional Contracts
    // ------------------------------------------------------------------------
    console.log('--- 1–4. UI Navigation, Routes & Add Stock Validation Removal ---');
    const arLayoutSrc = fs.readFileSync(path.join(FRONTEND_DIR, 'layouts/ArLayout.jsx'), 'utf8');
    const appSrc = fs.readFileSync(path.join(FRONTEND_DIR, 'App.jsx'), 'utf8');
    const addStockSrc = fs.readFileSync(path.join(FRONTEND_DIR, 'pages/ar/AddStockPage.jsx'), 'utf8');
    const fiPageSrc = fs.readFileSync(path.join(FRONTEND_DIR, 'pages/ar/FragranceIntelligencePage.jsx'), 'utf8');

    assert(
      arLayoutSrc.includes('Fragrance Intelligence') &&
        arLayoutSrc.includes('to="/ar/fragrance-intelligence"'),
      '1. ArLayout renders new "Fragrance Intelligence" sidebar section and NavLink'
    );

    assert(
      appSrc.includes('path="fragrance-intelligence"') &&
        appSrc.includes('path="fragrance-intelligence/:id"') &&
        fiPageSrc.includes('Fragrance Intelligence'),
      '2. App.jsx configures /ar/fragrance-intelligence and /:id routes cleanly'
    );

    assert(
      !addStockSrc.includes("Please enter Supplier Batch Code") &&
        !addStockSrc.includes('Supplier Batch / Formulation Code <span className="req">*</span>') &&
        addStockSrc.includes('const isActiveValid = Boolean(supplierName.trim());'),
      '3. AddStockPage removed compulsory Supplier Batch / Formulation Code * validation'
    );

    assert(
      addStockSrc.includes('getFragranceIntelligenceSuggestions') &&
        addStockSrc.includes('New private fragrance will be created'),
      '4. AddStockPage integrates Fragrance Intelligence autocomplete and private creation indicator'
    );

    // ------------------------------------------------------------------------
    // Setup temporary test admin + test regular user (cleaned up in finally)
    // ------------------------------------------------------------------------
    const pwHash = await bcrypt.hash('TestPass#2026!', 10);
    const adminUser = await User.create({
      name: '__TEST_FI_Admin',
      email: `test_fi_admin_${Date.now()}@mperfume.local`,
      passwordHash: pwHash,
      role: 'admin',
    });
    const normalUser = await User.create({
      name: '__TEST_FI_User',
      email: `test_fi_user_${Date.now()}@mperfume.local`,
      passwordHash: pwHash,
      role: 'user',
    });
    createdUserIds.push(adminUser._id, normalUser._id);

    const adminToken = jwt.sign(
      { sub: adminUser._id.toString(), role: 'admin', email: adminUser.email },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: '30m' }
    );
    const userToken = jwt.sign(
      { sub: normalUser._id.toString(), role: 'user', email: normalUser.email },
      process.env.JWT_ACCESS_SECRET,
      { expiresIn: '30m' }
    );

    // ------------------------------------------------------------------------
    // PART B: Direct AR Portal Access & Public Endpoint Isolation
    // ------------------------------------------------------------------------
    console.log('\n--- 5–6. Direct AR Portal Access (No Login Wall) & Source Integrity ---');
    const directSummary = await req('GET', '/fragrance-intelligence/summary');
    const directList = await req('GET', '/fragrance-intelligence');
    assert(
      directSummary.status === 200 && directList.status === 200,
      '5. /api/fragrance-intelligence/summary and list open directly in AR portal without login wall (200)'
    );
    assert(
      !fiPageSrc.includes('Fragrance Intelligence Access') &&
        !fiPageSrc.includes('handleLoginSubmit'),
      '6. FragranceIntelligencePage renders directly inside AR portal without admin login gate'
    );

    // ------------------------------------------------------------------------
    // PART C: Empty Supplier Batch Code + Add Stock -> Fragrance Intelligence Hook
    // ------------------------------------------------------------------------
    console.log('\n--- 8–12. Add Stock Integration (Store, Benchmark, Private, Duplicate, Empty Code) ---');
    const testStamp = Date.now();
    const privateName = `__TEST_FI_Motiwala Oud 07_${testStamp}`;
    const storeBatchSerial = `CNO-TEST-FI-${testStamp}-1`;

    // Case A (Motiwala Store match: Amber Noir) with EMPTY supplier batch code
    const storeSave = await req('POST', '/cno', {
      body: {
        serialNo: storeBatchSerial,
        supplierName: '__TEST_FI_Givaudan',
        code: '',
        usedInProduct: 'Amber Noir',
        inspiration: 'Internal Store Reserve',
        suitableFor: ['Perfume', 'Attar'],
        topNotes: ['Black Pepper'],
        heartNotes: ['Amber'],
        baseNotes: ['Vanilla', 'Patchouli'],
        accords: ['Amber', 'Spicy'],
        items: [
          {
            formulationId: `${storeBatchSerial}-F01`,
            supplierName: '__TEST_FI_Givaudan',
            code: '',
            usedInProduct: 'Amber Noir',
            inspiration: 'Internal Store Reserve',
            suitableFor: ['Perfume', 'Attar'],
            topNotes: ['Black Pepper'],
            heartNotes: ['Amber'],
            baseNotes: ['Vanilla', 'Patchouli'],
            accords: ['Amber', 'Spicy'],
          },
        ],
      },
    });
    if (storeSave.data?.sample?._id) createdSampleIds.push(storeSave.data.sample._id);
    const amberLink = storeSave.data?.fragranceIntelligenceLinks?.[0];
    if (amberLink?.fragranceId && amberLink.createdNewMaster) createdFragIds.push(amberLink.fragranceId);

    assert(
      storeSave.status === 201 &&
        storeSave.data.sample?.code === '' &&
        amberLink?.sourceType === 'MOTIWALA_STORE' &&
        amberLink?.isPrivate === false,
      '7. Case A: Add Stock with empty code + "Amber Noir" saves and links MOTIWALA_STORE fragrance'
    );

    // Case B (Known Benchmark / Fragrantica match: Aventus) with empty supplier batch code
    const benchSerial = `CNO-TEST-FI-${testStamp}-2`;
    const benchSave = await req('POST', '/cno', {
      body: {
        serialNo: benchSerial,
        supplierName: '__TEST_FI_Firmenich',
        code: '',
        usedInProduct: 'Aventus',
        suitableFor: ['Perfume'],
        topNotes: ['Pineapple', 'Bergamot'],
        heartNotes: ['Birch'],
        baseNotes: ['Musk', 'Oakmoss'],
        accords: ['Fruity', 'Smoky'],
        items: [
          {
            formulationId: `${benchSerial}-F01`,
            supplierName: '__TEST_FI_Firmenich',
            code: '',
            usedInProduct: 'Aventus',
            suitableFor: ['Perfume'],
            topNotes: ['Pineapple', 'Bergamot'],
            heartNotes: ['Birch'],
            baseNotes: ['Musk', 'Oakmoss'],
            accords: ['Fruity', 'Smoky'],
          },
        ],
      },
    });
    if (benchSave.data?.sample?._id) createdSampleIds.push(benchSave.data.sample._id);
    const aventusLink = benchSave.data?.fragranceIntelligenceLinks?.[0];
    if (aventusLink?.fragranceId && aventusLink.createdNewMaster) createdFragIds.push(aventusLink.fragranceId);

    assert(
      benchSave.status === 201 &&
        (aventusLink?.sourceType === 'GLOBAL_BENCHMARK' || aventusLink?.sourceType === 'FRAGRANTICA'),
      `8. Case B: Add Stock with "Aventus" & empty code classifies as benchmark/Fragrantica (${aventusLink?.sourceType})`
    );

    // Case C (Completely private name with Benchmark inspiration set) - must NOT overwrite private name!
    const privSerial = `CNO-TEST-FI-${testStamp}-3`;
    const privSave = await req('POST', '/cno', {
      body: {
        serialNo: privSerial,
        supplierName: '__TEST_FI_Ajmal_Oil_House',
        code: '',
        usedInProduct: privateName,
        inspiration: 'Oud Wood',
        suitableFor: ['Attar', 'Bakhoor'],
        topNotes: ['Saffron'],
        heartNotes: ['Taif Rose'],
        baseNotes: ['Cambodian Oud', 'Musk'],
        accords: ['Oud', 'Woody'],
        items: [
          {
            formulationId: `${privSerial}-F01`,
            supplierName: '__TEST_FI_Ajmal_Oil_House',
            code: '',
            usedInProduct: privateName,
            inspiration: 'Oud Wood',
            suitableFor: ['Attar', 'Bakhoor'],
            topNotes: ['Saffron'],
            heartNotes: ['Taif Rose'],
            baseNotes: ['Cambodian Oud', 'Musk'],
            accords: ['Oud', 'Woody'],
          },
        ],
      },
    });
    if (privSave.data?.sample?._id) createdSampleIds.push(privSave.data.sample._id);
    const privLink = privSave.data?.fragranceIntelligenceLinks?.[0];
    if (privLink?.fragranceId) createdFragIds.push(privLink.fragranceId);

    const privDetail = await req('GET', `/fragrance-intelligence/${privLink?.fragranceId}`, {
      token: adminToken,
    });

    assert(
      privSave.status === 201 &&
        privDetail.status === 200 &&
        privDetail.data.fragrance?.displayName === privateName &&
        privDetail.data.fragrance?.sourceType === 'PRIVATE' &&
        privDetail.data.fragrance?.isPrivate === true &&
        privDetail.data.fragrance?.linkedPerfumeId === null &&
        /^FI-\d{4}-\d{4}$/.test(privDetail.data.fragrance?.internalCode || ''),
      '9. Case C: Private name stays PRIVATE, keeps exact displayName, linkedPerfumeId=null, and auto-generates FI code'
    );

    // Security isolation check on public routes
    const pubPerfumes = await req('GET', `/perfumes?q=${encodeURIComponent(privateName)}`);
    const pubSuggestions = await req('GET', `/cno/suggestions?q=${encodeURIComponent(privateName)}`);
    const pubProducts = await req('GET', `/products`);
    const pubLeak =
      JSON.stringify(pubPerfumes.data).includes(privateName) ||
      JSON.stringify(pubSuggestions.data).includes(privateName) ||
      JSON.stringify(pubProducts.data).includes(privateName);
    assert(
      !pubLeak,
      '10. Private internal fragrance is NEVER leaked on public /api/perfumes, /api/products, or /api/cno/suggestions'
    );

    // Normalized Duplicate Prevention + Usage Aggregation
    const dupSerial = `CNO-TEST-FI-${testStamp}-4`;
    const dupSave = await req('POST', '/cno', {
      body: {
        serialNo: dupSerial,
        supplierName: '__TEST_FI_Mane',
        code: '',
        usedInProduct: `   ${privateName.toLowerCase()}   `,
        suitableFor: ['Attar'],
        items: [
          {
            formulationId: `${dupSerial}-F01`,
            supplierName: '__TEST_FI_Mane',
            code: '',
            usedInProduct: `   ${privateName.toLowerCase()}   `,
            suitableFor: ['Attar'],
          },
        ],
      },
    });
    if (dupSave.data?.sample?._id) createdSampleIds.push(dupSave.data.sample._id);
    const dupLink = dupSave.data?.fragranceIntelligenceLinks?.[0];
    const privMasterCount = await FragranceIntelligence.countDocuments({
      displayName: privateName,
      isArchived: false,
    });

    assert(
      dupSave.status === 201 &&
        String(dupLink?.fragranceId) === String(privLink?.fragranceId) &&
        privMasterCount === 1,
      '11. Normalized repeat in Add Stock links to existing master record with zero duplicate records'
    );

    // Multi-formulation parent batch sync test
    const alphaName = `__TEST_FI_Alpha_Blend_${testStamp}`;
    const multiSerial = `CNO-TEST-FI-${testStamp}-M`;
    const multiSave = await req('POST', '/cno', {
      body: {
        serialNo: multiSerial,
        supplierName: '__TEST_FI_IFF',
        code: '',
        items: [
          {
            formulationId: `${multiSerial}-F01`,
            supplierName: '__TEST_FI_IFF',
            code: '',
            usedInProduct: alphaName,
            suitableFor: ['Perfume'],
            topNotes: ['Bergamot'],
            heartNotes: ['Jasmine'],
            baseNotes: ['Musk'],
            accords: ['Floral'],
          },
          {
            formulationId: `${multiSerial}-F02`,
            supplierName: '__TEST_FI_IFF',
            code: 'C2',
            usedInProduct: alphaName,
            suitableFor: ['Deo'],
            topNotes: ['Lemon'],
            heartNotes: ['Cedar'],
            baseNotes: ['Vetiver'],
            accords: ['Citrus'],
          },
        ],
      },
    });
    if (multiSave.data?.sample?._id) createdSampleIds.push(multiSave.data.sample._id);
    const alphaId = multiSave.data?.fragranceIntelligenceLinks?.[0]?.fragranceId;
    if (alphaId) createdFragIds.push(alphaId);

    const alphaDetail = await req('GET', `/fragrance-intelligence/${alphaId}`, { token: adminToken });
    assert(
      multiSave.status === 201 &&
        multiSave.data.fragranceIntelligenceLinks?.length === 2 &&
        alphaDetail.data.analytics?.usageCount === 2 &&
        alphaDetail.data.analytics?.avgConcentration === null &&
        alphaDetail.data.analytics?.concentrationDisplay === 'Recorded',
      '12. Multi-formulation batch aggregates derived usageCount=2 without fabricating percentage (shows Recorded)'
    );

    // ------------------------------------------------------------------------
    // PART D: Duplicate Suggestions, Non-Merge Distinction, Concentration, Rename, Safe Delete
    // ------------------------------------------------------------------------
    console.log('\n--- 13–20. CRUD, Distinct Proprietary Names, Concentration, Rename & Safe Delete ---');
    const conflictRes = await req('POST', '/fragrance-intelligence', {
      token: adminToken,
      body: { displayName: `  ${privateName.toUpperCase()}  ` },
    });
    assert(
      conflictRes.status === 409 && conflictRes.data.code === 'DUPLICATE_NORMALIZED_FRAGRANCE',
      '13. Direct create warns on exact normalized duplicate with 409 suggestion'
    );

    // Oud Royal vs Oud Royale remain TWO distinct records
    const royalName = `__TEST_FI_Oud_Royal_${testStamp}`;
    const royaleName = `__TEST_FI_Oud_Royale_${testStamp}`;
    const royalCreate = await req('POST', '/fragrance-intelligence', {
      token: adminToken,
      body: { displayName: royalName, sourceType: 'PRIVATE', isPrivate: true, recommendedFormats: ['Attar'] },
    });
    const royaleCreate = await req('POST', '/fragrance-intelligence', {
      token: adminToken,
      body: { displayName: royaleName, sourceType: 'PRIVATE', isPrivate: true, recommendedFormats: ['Attar'] },
    });
    if (royalCreate.data?.fragrance?._id) createdFragIds.push(royalCreate.data.fragrance._id);
    if (royaleCreate.data?.fragrance?._id) createdFragIds.push(royaleCreate.data.fragrance._id);

    assert(
      royalCreate.status === 201 &&
        royaleCreate.status === 201 &&
        String(royalCreate.data.fragrance._id) !== String(royaleCreate.data.fragrance._id),
      '14. Near-similar proprietary names ("Oud Royal" vs "Oud Royale") remain strictly distinct'
    );

    // Add real quantified concentration usages & verify average math + first/last used
    const usageAdd1 = await req('POST', `/fragrance-intelligence/${privLink.fragranceId}/usage`, {
      token: adminToken,
      body: {
        productName: 'Royal Attar Edition',
        usagePercentage: 22,
        usedAt: '2026-01-10T10:00:00Z',
        productTypes: ['Attar'],
      },
    });
    const usageAdd2 = await req('POST', `/fragrance-intelligence/${privLink.fragranceId}/usage`, {
      token: adminToken,
      body: {
        productName: 'Evening Elixir EDP',
        usagePercentage: 18,
        usedAt: '2026-05-15T10:00:00Z',
        productTypes: ['Perfume'],
      },
    });
    const aStats = usageAdd2.data?.analytics;
    assert(
      usageAdd1.status === 201 &&
        usageAdd2.status === 201 &&
        aStats?.usageCount === 4 &&
        aStats?.concentrationCount === 2 &&
        aStats?.avgConcentration === 20 &&
        new Date(aStats.lastUsed).getTime() >= new Date(aStats.firstUsed).getTime(),
      '15. Quantified concentrations calculate true average (20% from 22% & 18%) and chronological First/Last Used'
    );

    // Rename & update notes -> historical usages MUST remain intact!
    const renamedTitle = `${privateName}_RENAMED`;
    const renameRes = await req('PUT', `/fragrance-intelligence/${privLink.fragranceId}`, {
      token: adminToken,
      body: {
        displayName: renamedTitle,
        notes: { top: ['Saffron', 'Cardamom'], heart: ['Taif Rose'], base: ['Cambodian Oud', 'Ambergris'] },
        accords: ['Oud', 'Amber', 'Spicy'],
        internalNotes: 'Confidential aging note: 90-day oak cask rest',
      },
    });
    assert(
      renameRes.status === 200 &&
        renameRes.data.fragrance?.displayName === renamedTitle &&
        renameRes.data.analytics?.usageCount === 4 &&
        renameRes.data.usages?.length === 4,
      '16. Editing fragrance name and notes preserves all historical FragranceUsage links by ObjectId'
    );

    // Search, Filter, & Dashboard Summary verification
    const [summaryRes, listSearchRes, listPrivRes, listFormatRes, suggestionsRes] = await Promise.all([
      req('GET', '/fragrance-intelligence/summary', { token: adminToken }),
      req('GET', `/fragrance-intelligence?q=${encodeURIComponent(renamedTitle)}`, { token: adminToken }),
      req('GET', `/fragrance-intelligence?sourceType=PRIVATE_ONLY&usageFilter=most-used`, { token: adminToken }),
      req('GET', `/fragrance-intelligence?productType=Attar&q=${encodeURIComponent(renamedTitle)}`, { token: adminToken }),
      req('GET', `/fragrance-intelligence/suggestions?q=${encodeURIComponent('__TEST_FI_BrandNewPrivateXYZ')}`, {
        token: adminToken,
      }),
    ]);

    assert(
      summaryRes.status === 200 &&
        summaryRes.data.summary?.totalFragrances >= 4 &&
        summaryRes.data.summary?.privateFragrances >= 3 &&
        summaryRes.data.summary?.mostUsed !== null,
      '17. Dashboard KPI summary returns live derived metrics cleanly'
    );

    assert(
      listSearchRes.status === 200 &&
        listSearchRes.data.items?.some((x) => x.displayName === renamedTitle) &&
        listPrivRes.data.items?.every((x) => x.isPrivate) &&
        listFormatRes.data.items?.some((x) => x.displayName === renamedTitle) &&
        suggestionsRes.data.willCreateNewPrivate === true,
      '18. Search, Private/ProductType filters, and authenticated autocomplete private detection work accurately'
    );

    // Safe delete protection on linked record + archive + clean delete on unlinked record
    const blockedDelete = await req('DELETE', `/fragrance-intelligence/${privLink.fragranceId}`, {
      token: adminToken,
    });
    const safeArchive = await req('DELETE', `/fragrance-intelligence/${privLink.fragranceId}?archive=true`, {
      token: adminToken,
    });
    const unlinkedDelete = await req('DELETE', `/fragrance-intelligence/${royalCreate.data.fragrance._id}`, {
      token: adminToken,
    });

    assert(
      blockedDelete.status === 409 &&
        blockedDelete.data.code === 'LINKED_USAGES_EXIST' &&
        safeArchive.status === 200 &&
        safeArchive.data.action === 'archived' &&
        unlinkedDelete.status === 200 &&
        unlinkedDelete.data.action === 'deleted',
      '19. Safe delete blocks destructive hard-delete on linked fragrance (409), supports archive, and deletes unlinked cleanly'
    );

    // Existing data preservation check (74,548 perfumes untouched)
    const livePerfumeCount = await Perfume.countDocuments();
    assert(
      livePerfumeCount === 74548,
      `20. Existing live perfumes collection untouched (${livePerfumeCount} === 74548)`
    );
  } finally {
    // Cleanup ONLY the synthetic test fixtures created during this run
    try {
      if (createdSampleIds.length > 0) {
        await CnoSample.deleteMany({ _id: { $in: createdSampleIds } });
      }
      if (createdFragIds.length > 0) {
        await FragranceUsage.deleteMany({ fragranceId: { $in: createdFragIds } });
        await FragranceIntelligence.deleteMany({ _id: { $in: createdFragIds } });
      }
      // Also remove any test-created Amber Noir / Aventus master ONLY if created fresh by this test with zero remaining non-test usages
      const leftoverTest = await FragranceIntelligence.find({
        displayName: { $regex: /^__TEST_FI_/ },
      }).lean();
      if (leftoverTest.length > 0) {
        const leftoverIds = leftoverTest.map((x) => x._id);
        await FragranceUsage.deleteMany({ fragranceId: { $in: leftoverIds } });
        await FragranceIntelligence.deleteMany({ _id: { $in: leftoverIds } });
      }
      // Clean any test-specific usages on shared store/benchmark docs (like Amber Noir / Aventus) linked to createdSampleIds
      if (createdSampleIds.length > 0) {
        await FragranceUsage.deleteMany({ sampleId: { $in: createdSampleIds } });
      }
      if (createdUserIds.length > 0) {
        await User.deleteMany({ _id: { $in: createdUserIds } });
      }
    } catch (cleanErr) {
      console.warn('Cleanup warning:', cleanErr.message);
    }

    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }

  console.log(`\n========================================================================`);
  console.log(`   RESULT: ${passed} passed, ${failed} failed`);
  console.log(`========================================================================`);
  if (failed > 0) process.exit(1);
}

runFragranceIntelligenceTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
