// Phase 2 Verification Suite: Add Stock Frontend Stage 1 Integration
import { MOTIWALA_WAREHOUSE_COORDINATES } from '../controllers/cnoController.js';

const BASE_URL = 'http://localhost:5001';

async function runPhase2Tests() {
  console.log('====================================================');
  console.log('   MOTIWALA CNO LIFECYCLE PHASE 2 FRONTEND SUITE');
  console.log('====================================================\n');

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

  let testSampleId = null;

  try {
    // 1. Verify backend port 5000 connectivity
    console.log('--- Test 1: Backend API Connectivity ---');
    const res1 = await fetch(`${BASE_URL}/api/cno`);
    const data1 = await res1.json();
    assert(res1.status === 200 && data1.success === true, 'GET /api/cno reachable and returns 200 OK');
    assert(data1.total >= 18, `Verified baseline 18 live CNO records in Atlas`);

    // 2. Test Add Stock Frontend Simulated Payload
    console.log('\n--- Test 2: AddStockPage Stage 1 Payload Submission ---');
    const frontendPayload = {
      serialNo: 'CNO-2026-0999',
      sampleDate: '2026-11-22T00:00:00.000Z',
      supplierName: 'Mane SA (Le Bar-sur-Loup)',
      code: 'M-OUD-V9-PHASE2',
      inspiration: 'Oud Wood Intense Benchmark',
      idealFor: 'Unisex',
      suitableFor: ['Perfume', 'Attar', 'Bakhoor'],
      packageCount: 4,
      sampleQuantity: 500,
      quantityUnit: 'ml',
      boxesReceived: 4,
      price: 6800,
      location: {
        zone: 'B',
        rackNo: 'R02',
        shelfNo: 'S04',
        boxNo: 'B09',
        addressNotes: 'Formulation vault - shelf S04 under temperature control',
      },
      lifecycleStatus: 'AWAITING_TRIAL',
      profile: 'Woody & Smoky',
      topNotes: ['Rosewood', 'Cardamom', 'Chinese Pepper'],
      heartNotes: ['Oud', 'Sandalwood', 'Vetiver'],
      baseNotes: ['Tonka Bean', 'Vanilla', 'Amber'],
      accords: ['woody', 'oud', 'warm spicy'],
      receivedDate: '2026-11-22T00:00:00.000Z',
      receivedTime: '14:30',
      concentrateLongevity: '14h+',
      temperature: '31°C',
      sprayLongevity: '18h+',
      remarks: 'Stage 1 intake verified through Add Stock front-end integration',
    };

    const res2 = await fetch(`${BASE_URL}/api/cno`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(frontendPayload),
    });
    const data2 = await res2.json();
    assert(res2.status === 201 && data2.success === true, 'POST /api/cno accepted frontend Stage 1 payload (201 Created)');
    const created = data2.sample;
    testSampleId = created._id;

    // 3. Verify Package Count and Boxes Received synchronization
    console.log('\n--- Test 3: Package Count & Boxes Received Sync ---');
    assert(created.packageCount === 4 && created.boxesReceived === 4, `packageCount: ${created.packageCount}, boxesReceived: ${created.boxesReceived}`);

    // 4. Verify Sample Quantity and Unit
    console.log('\n--- Test 4: Sample Quantity & Unit ---');
    assert(created.sampleQuantity === 500 && created.quantityUnit === 'ml', `sampleQuantity: ${created.sampleQuantity} ${created.quantityUnit}`);

    // 5. Verify Structured Warehouse Location & Auto-Formatting
    console.log('\n--- Test 5: Structured Warehouse Location ---');
    assert(
      created.location?.zone === 'B' &&
      created.location?.rackNo === 'R02' &&
      created.location?.shelfNo === 'S04' &&
      created.location?.boxNo === 'B09' &&
      created.location?.formatted === 'Zone B / Rack R02 / Shelf S04 / Box B09',
      `Warehouse location persisted: "${created.location?.formatted}"`
    );
    assert(created.location?.addressNotes.includes('Formulation vault'), `Location notes: "${created.location?.addressNotes}"`);

    // 6. Verify Lifecycle Status is strictly AWAITING_TRIAL
    console.log('\n--- Test 6: Lifecycle Status ---');
    assert(created.lifecycleStatus === 'AWAITING_TRIAL', `lifecycleStatus is strictly '${created.lifecycleStatus}'`);

    // 7. Verify Auto-calculated 3-year expiry date
    console.log('\n--- Test 7: Automatic Expiry (+3 Years) ---');
    const sDate = new Date(created.sampleDate);
    const expDate = new Date(created.expiryDate);
    assert(expDate.getFullYear() - sDate.getFullYear() === 3, `Expiry computed: ${expDate.toISOString().slice(0, 10)} (+3 years from ${sDate.toISOString().slice(0, 10)})`);

    // 8. Verify GET by ID returns all Stage 1 fields
    console.log('\n--- Test 8: GET /api/cno/:id ---');
    const res8 = await fetch(`${BASE_URL}/api/cno/${testSampleId}`);
    const data8 = await res8.json();
    assert(res8.status === 200 && data8.sample?.packageCount === 4 && data8.sample?.sampleQuantity === 500, 'GET /api/cno/:id returns all Stage 1 fields');

    // 9. Verify Filtering by lifecycleStatus
    console.log('\n--- Test 9: GET /api/cno?lifecycleStatus=AWAITING_TRIAL ---');
    const res9 = await fetch(`${BASE_URL}/api/cno?lifecycleStatus=AWAITING_TRIAL`);
    const data9 = await res9.json();
    assert(res9.status === 200 && data9.samples.some(s => s._id === testSampleId), 'Query filtering by ?lifecycleStatus=AWAITING_TRIAL includes newly created sample');

    // 10. Clean up test document
    console.log('\n--- Test 10: Clean up test sample ---');
    const res10 = await fetch(`${BASE_URL}/api/cno/${testSampleId}`, { method: 'DELETE' });
    const data10 = await res10.json();
    assert(res10.status === 200 && data10.success === true, `Cleaned up test document ${testSampleId}`);

    // 11. Verify live collection count remains intact at 18
    console.log('\n--- Test 11: Verify live Atlas collection count ---');
    const res11 = await fetch(`${BASE_URL}/api/cno`);
    const data11 = await res11.json();
    assert(data11.total >= 18, `Live CNO collection count preserved (found ${data11.total})`);

    // 12. Verify Catalog & Perfume API integrity
    console.log('\n--- Test 12: Product & Perfumes API Check ---');
    const [pRes, fRes] = await Promise.all([
      fetch(`${BASE_URL}/api/products`),
      fetch(`${BASE_URL}/api/perfumes?limit=1`),
    ]);
    const pData = await pRes.json();
    const fData = await fRes.json();
    assert(pRes.status === 200, 'Products catalog API operational');
    assert(fRes.status === 200 && fData.pagination?.total === 74548, 'Perfumes catalog (74,548) operational');

  } catch (err) {
    console.error('Test error:', err);
    failed++;
  }

  console.log('\n====================================================');
  console.log(`PHASE 2 TESTS RUN: ${passed + failed}`);
  console.log(`PASSED: ${passed}`);
  console.log(`FAILED: ${failed}`);
  console.log('====================================================');

  if (failed > 0) process.exit(1);
}

runPhase2Tests();
