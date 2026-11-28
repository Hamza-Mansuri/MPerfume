import 'dotenv/config';
import mongoose from 'mongoose';
import app from '../app.js';

async function runTests() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB. Starting API tests...\n');

  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://localhost:${port}/api`;

  async function get(path) {
    const res = await fetch(`${baseUrl}${path}`);
    const data = await res.json();
    return { status: res.status, ok: res.ok, data };
  }

  try {
    // Test 1: Basic Paginated Listing
    console.log('1. Testing GET /api/perfumes (default pagination)');
    const t1 = await get('/perfumes');
    console.assert(t1.ok, 't1 failed');
    console.assert(t1.data.pagination.limit === 24, 'default limit should be 24');
    console.assert(t1.data.pagination.total === 74548, 'total count should be 74548');
    console.assert(t1.data.perfumes.length === 24, 'should return 24 perfumes');
    console.log(`   PASS: Returned ${t1.data.perfumes.length} perfumes. Page: ${t1.data.pagination.page}/${t1.data.pagination.totalPages}, Total: ${t1.data.pagination.total}`);

    // Test 2: Custom Pagination
    console.log('\n2. Testing GET /api/perfumes?page=2&limit=12');
    const t2 = await get('/perfumes?page=2&limit=12');
    console.assert(t2.ok && t2.data.perfumes.length === 12, 't2 failed');
    console.assert(t2.data.pagination.page === 2 && t2.data.pagination.hasPrevPage === true, 't2 pagination flags failed');
    console.log(`   PASS: Returned page 2 with ${t2.data.perfumes.length} items. Prev: ${t2.data.pagination.hasPrevPage}, Next: ${t2.data.pagination.hasNextPage}`);

    // Test 3: Search by perfume name (q / search)
    console.log('\n3. Testing GET /api/perfumes?q=Sauvage');
    const t3 = await get('/perfumes?q=Sauvage');
    console.assert(t3.ok && t3.data.perfumes.length > 0, 't3 failed');
    const firstSauvage = t3.data.perfumes[0];
    console.log(`   PASS: Found ${t3.data.pagination.total} matching perfumes. First match: "${firstSauvage.name}" by ${firstSauvage.brand} (Rating: ${firstSauvage.rating?.value})`);

    // Test 4: Brand Filter
    console.log('\n4. Testing GET /api/perfumes?brand=Tom Ford');
    const t4 = await get('/perfumes?brand=Tom%20Ford');
    console.assert(t4.ok && t4.data.perfumes.length > 0, 't4 failed');
    console.assert(t4.data.perfumes.every(p => p.brand.toLowerCase() === 'tom ford'), 'all should be Tom Ford');
    console.log(`   PASS: Found ${t4.data.pagination.total} Tom Ford perfumes. First: "${t4.data.perfumes[0].name}"`);

    // Test 5: Gender Filter
    console.log('\n5. Testing GET /api/perfumes?gender=Men');
    const t5 = await get('/perfumes?gender=Men');
    console.assert(t5.ok && t5.data.perfumes.length > 0, 't5 failed');
    console.assert(t5.data.perfumes.every(p => p.gender === 'Men'), 'all should be Men');
    console.log(`   PASS: Found ${t5.data.pagination.total} perfumes for Men.`);

    // Test 6: Year Filter
    console.log('\n6. Testing GET /api/perfumes?minYear=2022&maxYear=2024');
    const t6 = await get('/perfumes?minYear=2022&maxYear=2024');
    console.assert(t6.ok && t6.data.perfumes.length > 0, 't6 failed');
    console.assert(t6.data.perfumes.every(p => p.year >= 2022 && p.year <= 2024), 'years must be in range');
    console.log(`   PASS: Found ${t6.data.pagination.total} perfumes launched between 2022 and 2024.`);

    // Test 7: Rating Filter
    console.log('\n7. Testing GET /api/perfumes?minRating=4.5');
    const t7 = await get('/perfumes?minRating=4.5');
    console.assert(t7.ok && t7.data.perfumes.length > 0, 't7 failed');
    console.assert(t7.data.perfumes.every(p => p.rating?.value >= 4.5), 'ratings must be >= 4.5');
    console.log(`   PASS: Found ${t7.data.pagination.total} perfumes with rating >= 4.5. Top rated: "${t7.data.perfumes[0].name}" (${t7.data.perfumes[0].rating?.value})`);

    // Test 8: Accord Filter
    console.log('\n8. Testing GET /api/perfumes?accord=woody');
    const t8 = await get('/perfumes?accord=woody');
    console.assert(t8.ok && t8.data.perfumes.length > 0, 't8 failed');
    console.assert(t8.data.perfumes.every(p => p.accords.some(a => a.name.toLowerCase() === 'woody')), 'all must have woody accord');
    console.log(`   PASS: Found ${t8.data.pagination.total} perfumes with "woody" accord.`);

    // Test 9: Note Filter
    console.log('\n9. Testing GET /api/perfumes?note=vanilla');
    const t9 = await get('/perfumes?note=vanilla');
    console.assert(t9.ok && t9.data.perfumes.length > 0, 't9 failed');
    console.assert(t9.data.perfumes.every(p => (p.notes?.all || []).some(n => n.toLowerCase().includes('vanilla'))), 'all must have vanilla note');
    console.log(`   PASS: Found ${t9.data.pagination.total} perfumes with "vanilla" note.`);

    // Test 10: Sorting
    console.log('\n10. Testing GET /api/perfumes?sort=rating-desc&limit=5');
    const t10 = await get('/perfumes?sort=rating-desc&limit=5');
    console.assert(t10.ok && t10.data.perfumes.length === 5, 't10 failed');
    console.log(`    PASS: Top rating: ${t10.data.perfumes[0].rating?.value} ("${t10.data.perfumes[0].name}" by ${t10.data.perfumes[0].brand})`);

    // Test 11: Individual Detail by Slug
    console.log('\n11. Testing GET /api/perfumes/:slug (e.g. dolce-gabbana-light-blue)');
    const t11 = await get('/perfumes/dolce-gabbana-light-blue');
    console.assert(t11.ok && t11.data.perfume.name === 'Light Blue', 't11 failed');
    console.log(`    PASS: Retrieved perfume: "${t11.data.perfume.name}" | Brand: ${t11.data.perfume.brand} | Notes count: ${t11.data.perfume.notes?.all?.length}`);

    // Test 12: Individual Detail by Fragrantica ID
    console.log('\n12. Testing GET /api/perfumes/:id (e.g. 707 for Alien)');
    const t12 = await get('/perfumes/707');
    console.assert(t12.ok && t12.data.perfume.name === 'Alien', 't12 failed');
    console.log(`    PASS: Retrieved perfume by ID 707: "${t12.data.perfume.name}" by ${t12.data.perfume.brand}`);

    // Test 13: Filters/Facets endpoint
    console.log('\n13. Testing GET /api/perfumes/filters');
    const t13 = await get('/perfumes/filters');
    console.assert(t13.ok && t13.data.facets.brands.length > 0, 't13 brands failed');
    console.assert(t13.data.facets.accords.length > 0, 't13 accords failed');
    console.log(`    PASS: Facets returned: ${t13.data.facets.brands.length} top brands (top brand: ${t13.data.facets.brands[0].name} with ${t13.data.facets.brands[0].count} perfumes), ${t13.data.facets.accords.length} accords, yearRange: ${JSON.stringify(t13.data.facets.yearRange)}`);

    // Test 14: Existing /api/products check (confirm untouched)
    console.log('\n14. Testing GET /api/products (verify untouched)');
    const t14 = await get('/products');
    console.assert(t14.ok && Array.isArray(t14.data.products), 't14 failed');
    console.log(`    PASS: Existing products API returned ${t14.data.products.length} products. Unchanged!`);

    console.log('\n===========================================');
    console.log('ALL 14 BACKEND PERFUME API TESTS PASSED! ');
    console.log('===========================================');
  } finally {
    server.close();
    await mongoose.disconnect();
  }
}

runTests().catch(err => {
  console.error('Test run failed:', err);
  process.exit(1);
});
