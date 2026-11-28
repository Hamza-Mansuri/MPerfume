import 'dotenv/config';
import mongoose from 'mongoose';

async function verify() {
  if (!process.env.MONGODB_URI) {
    console.error('No MONGODB_URI found.');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;

  console.log('Connected to DB:', mongoose.connection.name);

  // 1. Total document count
  const perfumesColl = db.collection('perfumes');
  const totalCount = await perfumesColl.countDocuments();
  console.log('\n--- 1. TOTAL DOCUMENT COUNT ---');
  console.log('perfumes count:', totalCount);

  // 2. 10 sample perfume documents
  console.log('\n--- 2. 10 SAMPLE PERFUME DOCUMENTS ---');
  const samples = await perfumesColl.find({}).limit(10).toArray();
  samples.forEach((doc, idx) => {
    console.log(`\nSample [${idx + 1}]:`);
    console.log(`  _id: ${doc._id}`);
    console.log(`  name: "${doc.name}" | brand: "${doc.brand}" | slug: "${doc.slug}"`);
    console.log(`  gender: ${doc.gender} | year: ${doc.year}`);
    console.log(`  rating: ${JSON.stringify(doc.rating)}`);
    console.log(`  accords count: ${doc.accords?.length || 0} (e.g. ${doc.accords?.slice(0, 3).map(a => a.name).join(', ')})`);
    console.log(`  notes count (all): ${doc.notes?.all?.length || 0} (top: ${doc.notes?.top?.length || 0}, mid: ${doc.notes?.middle?.length || 0}, base: ${doc.notes?.base?.length || 0})`);
    console.log(`  perfumers: ${JSON.stringify(doc.perfumers)}`);
    console.log(`  images.primary: ${doc.images?.primary ? doc.images.primary.substring(0, 60) + '...' : 'null'}`);
    console.log(`  urls.fragrantica: ${doc.urls?.fragrantica || 'null'}`);
    console.log(`  sources count: ${doc.sources?.length || 0} (${doc.sources?.map(s => s.sourceFile).join(', ')})`);
  });

  // 3. Confirm main fields exist & contain usable data
  console.log('\n--- 3. FIELD USABILITY SUMMARY ---');
  const fieldChecks = await perfumesColl.aggregate([
    {
      $facet: {
        hasName: [{ $match: { name: { $exists: true, $type: 'string', $ne: '' } } }, { $count: 'c' }],
        hasBrand: [{ $match: { brand: { $exists: true, $type: 'string', $ne: '' } } }, { $count: 'c' }],
        hasNormName: [{ $match: { normalizedName: { $exists: true, $type: 'string', $ne: '' } } }, { $count: 'c' }],
        hasNormBrand: [{ $match: { normalizedBrand: { $exists: true, $type: 'string', $ne: '' } } }, { $count: 'c' }],
        hasSlug: [{ $match: { slug: { $exists: true, $type: 'string', $ne: '' } } }, { $count: 'c' }],
        hasGender: [{ $match: { gender: { $exists: true, $in: ['Men', 'Women', 'Unisex', 'Other'] } } }, { $count: 'c' }],
        hasYear: [{ $match: { year: { $exists: true, $type: 'number' } } }, { $count: 'c' }],
        hasRatingVal: [{ $match: { 'rating.value': { $exists: true, $type: 'number' } } }, { $count: 'c' }],
        hasRatingCnt: [{ $match: { 'rating.count': { $exists: true, $type: 'number' } } }, { $count: 'c' }],
        hasAccords: [{ $match: { 'accords.0': { $exists: true } } }, { $count: 'c' }],
        hasTopNotes: [{ $match: { 'notes.top.0': { $exists: true } } }, { $count: 'c' }],
        hasMidNotes: [{ $match: { 'notes.middle.0': { $exists: true } } }, { $count: 'c' }],
        hasBaseNotes: [{ $match: { 'notes.base.0': { $exists: true } } }, { $count: 'c' }],
        hasAllNotes: [{ $match: { 'notes.all.0': { $exists: true } } }, { $count: 'c' }],
        hasPerfumers: [{ $match: { 'perfumers.0': { $exists: true } } }, { $count: 'c' }],
        hasImage: [{ $match: { 'images.primary': { $exists: true, $type: 'string', $ne: '' } } }, { $count: 'c' }],
        hasUrls: [{ $match: { 'urls.fragrantica': { $exists: true, $type: 'string', $ne: '' } } }, { $count: 'c' }],
        hasSources: [{ $match: { 'sources.0': { $exists: true } } }, { $count: 'c' }]
      }
    }
  ]).toArray();

  const counts = fieldChecks[0];
  for (const [k, v] of Object.entries(counts)) {
    const num = v[0]?.c || 0;
    const pct = ((num / totalCount) * 100).toFixed(1);
    console.log(`  ${k}: ${num.toLocaleString()} / ${totalCount.toLocaleString()} (${pct}%)`);
  }

  // 4. Counts specifically requested by user:
  // - name, brand, image, rating, accords, top/middle/base notes
  console.log('\n--- 4. SPECIFIC REQUIRED COUNTS ---');
  console.log(`  name:             ${(counts.hasName[0]?.c || 0).toLocaleString()} (${(((counts.hasName[0]?.c || 0)/totalCount)*100).toFixed(1)}%)`);
  console.log(`  brand:            ${(counts.hasBrand[0]?.c || 0).toLocaleString()} (${(((counts.hasBrand[0]?.c || 0)/totalCount)*100).toFixed(1)}%)`);
  console.log(`  image:            ${(counts.hasImage[0]?.c || 0).toLocaleString()} (${(((counts.hasImage[0]?.c || 0)/totalCount)*100).toFixed(1)}%)`);
  console.log(`  rating:           ${(counts.hasRatingVal[0]?.c || 0).toLocaleString()} (${(((counts.hasRatingVal[0]?.c || 0)/totalCount)*100).toFixed(1)}%)`);
  console.log(`  accords:          ${(counts.hasAccords[0]?.c || 0).toLocaleString()} (${(((counts.hasAccords[0]?.c || 0)/totalCount)*100).toFixed(1)}%)`);
  console.log(`  top notes:        ${(counts.hasTopNotes[0]?.c || 0).toLocaleString()} (${(((counts.hasTopNotes[0]?.c || 0)/totalCount)*100).toFixed(1)}%)`);
  console.log(`  middle notes:     ${(counts.hasMidNotes[0]?.c || 0).toLocaleString()} (${(((counts.hasMidNotes[0]?.c || 0)/totalCount)*100).toFixed(1)}%)`);
  console.log(`  base notes:       ${(counts.hasBaseNotes[0]?.c || 0).toLocaleString()} (${(((counts.hasBaseNotes[0]?.c || 0)/totalCount)*100).toFixed(1)}%)`);
  console.log(`  all notes (any):  ${(counts.hasAllNotes[0]?.c || 0).toLocaleString()} (${(((counts.hasAllNotes[0]?.c || 0)/totalCount)*100).toFixed(1)}%)`);

  // 5. Check duplicate documents using normalizedBrand + normalizedName
  console.log('\n--- 5. DUPLICATE CHECK (normalizedBrand + normalizedName) ---');
  const dupes = await perfumesColl.aggregate([
    {
      $group: {
        _id: { brand: '$normalizedBrand', name: '$normalizedName' },
        count: { $sum: 1 },
        ids: { $push: '$_id' },
        fragranticaIds: { $push: '$fragranticaId' }
      }
    },
    { $match: { count: { $gt: 1 } } },
    { $limit: 10 }
  ]).toArray();

  const totalDupeGroups = await perfumesColl.aggregate([
    {
      $group: {
        _id: { brand: '$normalizedBrand', name: '$normalizedName' },
        count: { $sum: 1 }
      }
    },
    { $match: { count: { $gt: 1 } } },
    { $count: 'dupeCount' }
  ]).toArray();

  const numDupeGroups = totalDupeGroups[0]?.dupeCount || 0;
  console.log(`Total duplicate groups by (normalizedBrand + normalizedName): ${numDupeGroups}`);
  if (numDupeGroups > 0) {
    console.log('Sample duplicate pairs:');
    dupes.slice(0, 5).forEach(d => {
      console.log(`  Brand: "${d._id.brand}" | Name: "${d._id.name}" | Count: ${d.count} | FIDs: ${d.fragranticaIds.join(', ')}`);
    });
  }

  // 6. Check for obviously malformed records
  console.log('\n--- 6. MALFORMED RECORDS CHECK ---');
  const malformed = await perfumesColl.aggregate([
    {
      $match: {
        $or: [
          { name: { $in: [null, '', undefined] } },
          { brand: { $in: [null, '', undefined] } },
          { normalizedName: { $in: [null, '', undefined] } },
          { normalizedBrand: { $in: [null, '', undefined] } },
          { slug: { $in: [null, '', undefined] } }
        ]
      }
    },
    { $count: 'malformedCount' }
  ]).toArray();
  const malformedCount = malformed[0]?.malformedCount || 0;
  console.log(`Obviously malformed records (missing name/brand/slug): ${malformedCount}`);

  // 7. Check existing collections were not changed
  console.log('\n--- 7. EXISTING COLLECTIONS INTEGRITY CHECK ---');
  const collectionsToCheck = ['products', 'raw_imports', 'users', 'cnosamples'];
  for (const cName of collectionsToCheck) {
    const c = db.collection(cName);
    const cnt = await c.countDocuments();
    console.log(`  Collection "${cName}": ${cnt} documents`);
  }

  await mongoose.disconnect();
}

verify().catch(err => {
  console.error('Verification error:', err);
  process.exit(1);
});
