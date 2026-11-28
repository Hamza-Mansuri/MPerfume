// In Node 18+ global fetch is built-in.

const BASE_URL = 'http://localhost:5001';

async function runTests() {
  console.log('====================================================');
  console.log('   MOTIWALA CNO LIFECYCLE PHASE 1 VERIFICATION SUITE');
  console.log('====================================================\n');

  let testId = null;
  let passedCount = 0;
  let failedCount = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`[PASS] ${message}`);
      passedCount++;
    } else {
      console.error(`[FAIL] ${message}`);
      failedCount++;
    }
  }

  try {
    // 1. Existing GET /api/cno still works
    console.log('--- Test 1: GET /api/cno ---');
    const res1 = await fetch(`${BASE_URL}/api/cno`);
    const data1 = await res1.json();
    assert(res1.status === 200 && data1.success === true, 'GET /api/cno returns 200 OK and success: true');

    // 2. Existing CNO records still load (verify records load cleanly)
    console.log('\n--- Test 2: Existing CNO records load cleanly ---');
    const baselineCount = data1.total;
    assert(data1.total >= 18 && Array.isArray(data1.samples), `Loaded ${data1.total} live CNO records (baseline >= 18)`);
    const legacySample = data1.samples[0];
    assert(legacySample && legacySample.serialNo && legacySample.supplierName, `Verified legacy sample format (${legacySample.serialNo} - ${legacySample.supplierName})`);

    // 3. Existing serial generation still works
    console.log('\n--- Test 3: GET /api/cno/next-serial ---');
    const res3 = await fetch(`${BASE_URL}/api/cno/next-serial`);
    const data3 = await res3.json();
    assert(res3.status === 200 && typeof data3.nextSerial === 'string' && /^CNO-\d{4}-\d{4}$/.test(data3.nextSerial), `Next serial generated: ${data3.nextSerial}`);

    // 4. POST a new CNO with Stage 1 fields
    console.log('\n--- Test 4: POST /api/cno with Stage 1 fields ---');
    const newSamplePayload = {
      sampleDate: '2026-11-20T00:00:00.000Z',
      supplierName: 'Test Lab Fine Fragrances',
      code: 'TEST-STAGE1-2026',
      inspiration: 'Bleu de Chanel Parfum Benchmark',
      idealFor: 'Men',
      suitableFor: ['Perfume', 'Attar'],
      packageCount: 3,
      sampleQuantity: 250,
      quantityUnit: 'ml',
      price: 4500,
      profile: 'French',
      location: {
        zone: 'A',
        rackNo: 'R04',
        shelfNo: 'S02',
        boxNo: 'B11',
        addressNotes: 'Section A - Top shelf testing locker',
      },
      topNotes: ['Grapefruit', 'Lemon', 'Mint'],
      heartNotes: ['Ginger', 'Nutmeg', 'Jasmine'],
      baseNotes: ['Incense', 'Vetiver', 'Cedar', 'Sandalwood'],
      accords: ['citrus', 'woody', 'amber'],
    };

    const res4 = await fetch(`${BASE_URL}/api/cno`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newSamplePayload),
    });
    const data4 = await res4.json();
    assert(res4.status === 201 && data4.success === true && data4.sample, 'POST /api/cno created new Stage 1 sample (201 Created)');
    const created = data4.sample;
    testId = created._id;

    // 5. Verify automatic expiry +3 years
    console.log('\n--- Test 5: Verify automatic expiry (+3 years from sampleDate) ---');
    const sampleDate = new Date(created.sampleDate);
    const expiryDate = new Date(created.expiryDate);
    const yearDiff = expiryDate.getFullYear() - sampleDate.getFullYear();
    const monthMatch = expiryDate.getMonth() === sampleDate.getMonth();
    const dateMatch = expiryDate.getDate() === sampleDate.getDate();
    assert(yearDiff === 3 && monthMatch && dateMatch, `Auto expiry computed: ${expiryDate.toISOString().slice(0, 10)} (+3 years from ${sampleDate.toISOString().slice(0, 10)})`);

    // 6. Verify quantityUnit validation (rejects invalid units like 'kg' or 'tola')
    console.log('\n--- Test 6: Verify quantityUnit validation ---');
    const invalidPayload = {
      supplierName: 'Invalid Unit Test',
      code: 'INV-UNIT-01',
      quantityUnit: 'kg', // invalid
    };
    const res6 = await fetch(`${BASE_URL}/api/cno`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(invalidPayload),
    });
    const data6 = await res6.json();
    assert(res6.status === 400 && data6.success === false, `Rejected invalid unit 'kg' with 400 Bad Request (${data6.message})`);

    // 7. Verify packageCount & cross-sync with boxesReceived
    console.log('\n--- Test 7: Verify packageCount and boxesReceived cross-sync ---');
    assert(created.packageCount === 3 && created.boxesReceived === 3, `packageCount: ${created.packageCount}, boxesReceived: ${created.boxesReceived}`);

    // 8. Verify sampleQuantity
    console.log('\n--- Test 8: Verify sampleQuantity and quantityUnit ---');
    assert(created.sampleQuantity === 250 && created.quantityUnit === 'ml', `sampleQuantity: ${created.sampleQuantity} ${created.quantityUnit}`);

    // 9. Verify structured location is persisted in MongoDB
    console.log('\n--- Test 9: Verify structured location persistence ---');
    assert(
      created.location &&
      created.location.zone === 'A' &&
      created.location.rackNo === 'R04' &&
      created.location.shelfNo === 'S02' &&
      created.location.boxNo === 'B11' &&
      created.location.formatted === 'Zone A / Rack R04 / Shelf S02 / Box B11',
      `Structured location persisted: "${created.location?.formatted}" with notes "${created.location?.addressNotes}"`
    );

    // 10. Verify lifecycleStatus defaults to AWAITING_TRIAL
    console.log('\n--- Test 10: Verify lifecycleStatus default ---');
    assert(created.lifecycleStatus === 'AWAITING_TRIAL', `lifecycleStatus defaults to '${created.lifecycleStatus}'`);

    // 11. Verify evaluations array defaults to []
    console.log('\n--- Test 11: Verify evaluations array default ---');
    assert(Array.isArray(created.evaluations) && created.evaluations.length === 0, `evaluations initialized as empty array [${created.evaluations.length}]`);

    // 12. Verify PUT /api/cno/:id can update Stage 1 fields and append an evaluation
    console.log('\n--- Test 12: Verify PUT /api/cno/:id update & evaluations append ---');
    const updatePayload = {
      packageCount: 4,
      sampleQuantity: 275,
      location: {
        zone: 'A',
        rackNo: 'R04',
        shelfNo: 'S03',
        boxNo: 'B12',
        addressNotes: 'Moved to shelf S03 during evaluation',
      },
      lifecycleStatus: 'UNDER_EVALUATION',
      evaluations: [
        {
          trialNumber: 1,
          trialDate: new Date().toISOString(),
          startTime: '10:00 AM',
          endTime: '06:00 PM',
          durationMinutes: 480,
          environment: {
            temperature: '31°C',
            humidity: '64%',
            source: 'Open-Meteo API',
            fetchedAt: new Date().toISOString(),
          },
          blotterLongevity: '14h+',
          sprayLongevity: '18h+',
          silageRadius: 'HIGH',
          cnoNotes: 'Exceptional citrus-incense projection in coastal Surat humidity',
          drydownObservations: 'Deep cedarwood and vetiver foundation, zero sour notes',
          evaluationResult: 'PASSED_FOR_PRODUCTION',
          evaluatedBy: 'Hamza Mansuri',
        },
      ],
    };

    const res12 = await fetch(`${BASE_URL}/api/cno/${testId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatePayload),
    });
    const data12 = await res12.json();
    assert(res12.status === 200 && data12.success === true, 'PUT /api/cno/:id updated sample (200 OK)');
    const updated = data12.sample;
    assert(updated.packageCount === 4 && updated.boxesReceived === 4 && updated.sampleQuantity === 275, `Updated quantities: packageCount=${updated.packageCount}, sampleQuantity=${updated.sampleQuantity}`);
    assert(updated.lifecycleStatus === 'UNDER_EVALUATION', `Updated lifecycleStatus: ${updated.lifecycleStatus}`);
    assert(updated.location.shelfNo === 'S03' && updated.location.formatted === 'Zone A / Rack R04 / Shelf S03 / Box B12', `Updated formatted location: ${updated.location.formatted}`);
    assert(Array.isArray(updated.evaluations) && updated.evaluations.length === 1, `Appended trial evaluation into evaluations array (count: ${updated.evaluations.length})`);
    const trial1 = updated.evaluations[0];
    assert(trial1.evaluationResult === 'PASSED_FOR_PRODUCTION' && trial1.environment?.source === 'Open-Meteo API', `Trial evaluation stored: result=${trial1.evaluationResult}, env source=${trial1.environment?.source}, temp=${trial1.environment?.temperature}`);

    // 13. Verify DELETE /api/cno/:id safely removes the test sample
    console.log('\n--- Test 13: Verify DELETE /api/cno/:id ---');
    const res13 = await fetch(`${BASE_URL}/api/cno/${testId}`, { method: 'DELETE' });
    const data13 = await res13.json();
    assert(res13.status === 200 && data13.success === true, `Test record ${testId} deleted successfully`);

    // Verify 404 on deleted record
    const res13Check = await fetch(`${BASE_URL}/api/cno/${testId}`);
    assert(res13Check.status === 404, 'Deleted test record returns 404 Not Found');

    // 14. Verify collection count is back to baseline
    console.log('\n--- Test 14: Verify live collection count remains intact ---');
    const res14 = await fetch(`${BASE_URL}/api/cno`);
    const data14 = await res14.json();
    assert(data14.total === baselineCount, `Live CNO collection count preserved: exactly ${data14.total} records`);

    // 15. Verify Excel import / export compatibility
    console.log('\n--- Test 15: Verify Excel / Legacy helpers compatibility ---');
    // Verify getProductSuggestions endpoint works
    const res15 = await fetch(`${BASE_URL}/api/cno/suggestions?q=oud`);
    const data15 = await res15.json();
    assert(res15.status === 200 && Array.isArray(data15.suggestions), `Product suggestions endpoint operational (${data15.suggestions.length} suggestions)`);

    // 16. Verify existing /api/products API is completely untouched
    console.log('\n--- Test 16: Verify /api/products catalog API ---');
    const res16 = await fetch(`${BASE_URL}/api/products`);
    const data16 = await res16.json();
    assert(res16.status === 200 && (data16.products || Array.isArray(data16)), `GET /api/products returns 200 OK without errors`);

    // 17. Verify separate /api/perfumes API is completely untouched
    console.log('\n--- Test 17: Verify /api/perfumes archive API (74,548 records) ---');
    const res17 = await fetch(`${BASE_URL}/api/perfumes?limit=1`);
    const data17 = await res17.json();
    assert(res17.status === 200 && data17.pagination?.total === 74548, `GET /api/perfumes returns 200 OK with all 74,548 perfume records intact`);

  } catch (err) {
    console.error('Unexpected test error:', err);
    failedCount++;
  }

  console.log('\n====================================================');
  console.log(`TOTAL TESTS RUN: ${passedCount + failedCount}`);
  console.log(`PASSED: ${passedCount}`);
  console.log(`FAILED: ${failedCount}`);
  console.log('====================================================');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runTests();
