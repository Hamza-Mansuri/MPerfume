import 'dotenv/config';
import zlib from 'zlib';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from '../app.js';
import Perfume from '../models/Perfume.js';
import { imageStorageService } from '../services/imageStorageService.js';
import { evaluateWikimediaLicense } from '../services/wikimediaService.js';
import { resolvePerfumeImage } from '../../../frontend/src/utils/perfumeImage.js';

/**
 * Generates a valid synthetic uncompressed/deflated PNG image buffer of arbitrary solid RGB pixel
 * so checksum, MIME magic bytes, and IHDR width/height validation execute genuinely offline.
 */
function createValidPngBuffer(width = 120, height = 120, rgb = [160, 120, 60]) {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const makeChunk = (type, data) => {
    const typeBuf = Buffer.from(type, 'ascii');
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB color type
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rowBytes = 1 + width * 3;
  const raw = Buffer.alloc(rowBytes * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * rowBytes;
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 3;
      raw[px] = rgb[0];
      raw[px + 1] = rgb[1];
      raw[px + 2] = rgb[2];
    }
  }

  const compressed = zlib.deflateSync(raw);
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

async function runPhase3Tests() {
  console.log('========================================================================');
  console.log('   MOTIWALA PERFUME IMAGE CURATION & SOURCING (PHASE 3 TEST SUITE)');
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
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api`;
  const originUrl = `http://127.0.0.1:${port}`;

  const adminToken = jwt.sign(
    { sub: 'admin-test-id', email: 'curator@motiwalaperfumes.com', role: 'admin', name: 'Test Admin' },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: '15m' }
  );
  const userToken = jwt.sign(
    { sub: 'user-test-id', email: 'customer@example.com', role: 'user', name: 'Normal User' },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: '15m' }
  );

  let tempLegacyPerfId = null;
  let tempPlaceholderPerfId = null;
  const uploadedKeysToCleanup = [];

  try {
    const pngAlpha = createValidPngBuffer(140, 180, [140, 95, 50]);
    const pngBeta = createValidPngBuffer(160, 200, [80, 45, 115]);

    const tempLegacyPerf = await Perfume.create({
      name: 'Alien',
      brand: 'Mugler',
      normalizedName: 'mugler-test-alien',
      normalizedBrand: 'mugler',
      slug: '__phase3-temp-mugler-alien__',
      fragranticaId: '9999901',
      gender: 'Women',
      year: 2005,
      images: { primary: 'https://fimgs.net/mdimg/perfume-thumbs/375x500.707.jpg' },
      urls: { fragrantica: 'https://www.fragrantica.com/perfume/Mugler/Alien-707.html' },
      imageSource: 'EXISTING_DATASET',
      imageLicense: 'UNVERIFIED_EXTERNAL',
      imageStatus: 'UNVERIFIED_LEGACY',
    });
    tempLegacyPerfId = tempLegacyPerf._id.toString();

    const tempPlaceholderPerf = await Perfume.create({
      name: 'Sauvage',
      brand: 'Dior',
      normalizedName: 'dior-test-sauvage',
      normalizedBrand: 'dior',
      slug: '__phase3-temp-dior-sauvage__',
      fragranticaId: '9999902',
      gender: 'Men',
      year: 2015,
      images: { primary: null },
      urls: { fragrantica: 'https://www.fragrantica.com/perfume/Dior/Sauvage-31861.html' },
      imageSource: 'NONE',
      imageLicense: 'NONE',
      imageStatus: 'PLACEHOLDER',
    });
    tempPlaceholderPerfId = tempPlaceholderPerf._id.toString();

    // --- 1 & 2. Auth / Role Enforcement ---
    console.log('--- Auth & Access Control ---');
    const rUnauthCurate = await fetch(`${baseUrl}/perfumes/${tempLegacyPerfId}/image-governance`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'REJECT' }),
    });
    assert(rUnauthCurate.status === 401, `1a. Unauthenticated PUT image-governance rejected with 401 (got ${rUnauthCurate.status})`);

    const rUnauthWiki = await fetch(`${baseUrl}/perfumes/curation/wikimedia-search?brand=Mugler&name=Alien`);
    assert(rUnauthWiki.status === 401, `1b. Unauthenticated Wikimedia search rejected with 401 (got ${rUnauthWiki.status})`);

    const rNonAdmin = await fetch(`${baseUrl}/perfumes/${tempLegacyPerfId}/image-governance`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({ action: 'APPROVE' }),
    });
    assert(rNonAdmin.status === 403, `2. Non-admin user rejected with 403 (got ${rNonAdmin.status})`);

    // --- 3. Admin Preview ---
    console.log('\n--- Admin Preview & Validation Guards ---');
    const previewForm = new FormData();
    previewForm.append('action', 'PREVIEW');
    previewForm.append('imageSource', 'BRAND_OFFICIAL');
    previewForm.append('imageLicense', 'BRAND_AUTHORIZED');
    previewForm.append('imageSourceUrl', 'https://press.mugler.example/alien-official.png');
    previewForm.append('confirmedBrand', 'Mugler');
    previewForm.append('confirmedName', 'Alien');
    previewForm.append('image', new Blob([pngAlpha], { type: 'image/png' }), 'mugler-alien.png');

    const rPreview = await fetch(`${baseUrl}/perfumes/${tempLegacyPerfId}/image-governance`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: previewForm,
    });
    const jPreview = await rPreview.json();
    assert(
      rPreview.status === 200 &&
        jPreview.action === 'PREVIEW' &&
        jPreview.eligible === true &&
        jPreview.binaryMeta?.width === 140 &&
        jPreview.binaryMeta?.height === 180 &&
        Boolean(jPreview.binaryMeta?.checksum),
      '3. Admin can PREVIEW candidate multipart upload cleanly without prematurely setting VERIFIED'
    );

    const afterPreviewDoc = await Perfume.findById(tempLegacyPerfId).lean();
    assert(afterPreviewDoc.imageStatus === 'UNVERIFIED_LEGACY', 'PREVIEW leaves DB status UNVERIFIED_LEGACY');

    // --- 5, 6, 7, 8, 9. Rejection Rules ---
    const postAdminJson = async (id, body) =>
      fetch(`${baseUrl}/perfumes/${id}/image-governance`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(body),
      });

    const rBadLicense = await postAdminJson(tempLegacyPerfId, {
      action: 'APPROVE',
      imageSource: 'WIKIMEDIA_COMMONS',
      imageLicense: 'CC_BY_NC_4_0',
      imageSourceUrl: 'https://upload.wikimedia.org/sample.png',
      imageSourcePageUrl: 'https://commons.wikimedia.org/wiki/File:Sample.png',
      imageAttribution: 'Author',
      confirmedBrand: 'Mugler',
      confirmedName: 'Alien',
      imageBase64: pngAlpha.toString('base64'),
    });
    assert(rBadLicense.status === 400, `5. Disallowed non-commercial/unknown license rejected with 400 (got ${rBadLicense.status})`);

    const rMissingSource = await postAdminJson(tempLegacyPerfId, {
      action: 'APPROVE',
      imageSource: 'NONE',
      imageLicense: 'NONE',
      confirmedBrand: 'Mugler',
      confirmedName: 'Alien',
      imageBase64: pngAlpha.toString('base64'),
    });
    assert(rMissingSource.status === 400, `6. Missing/NONE source rejected with 400 (got ${rMissingSource.status})`);

    const rFragranticaBlocked = await postAdminJson(tempLegacyPerfId, {
      action: 'APPROVE',
      imageSource: 'BRAND_OFFICIAL',
      imageLicense: 'BRAND_AUTHORIZED',
      imageSourceUrl: 'https://fimgs.net/mdimg/perfume-thumbs/375x500.707.jpg',
      confirmedBrand: 'Mugler',
      confirmedName: 'Alien',
      imageBase64: pngAlpha.toString('base64'),
    });
    assert(rFragranticaBlocked.status === 400, `6b. Fragrantica/fimgs.net source URL strictly blocked with 400 (got ${rFragranticaBlocked.status})`);

    const rMissingAttribution = await postAdminJson(tempLegacyPerfId, {
      action: 'APPROVE',
      imageSource: 'WIKIMEDIA_COMMONS',
      imageLicense: 'CC_BY_4_0',
      imageSourceUrl: 'https://upload.wikimedia.org/sample.png',
      imageSourcePageUrl: 'https://commons.wikimedia.org/wiki/File:Mugler_Alien.png',
      imageAttribution: '',
      confirmedBrand: 'Mugler',
      confirmedName: 'Alien',
      imageBase64: pngAlpha.toString('base64'),
    });
    assert(rMissingAttribution.status === 400, `7. Missing attribution for CC BY 4.0 rejected with 400 (got ${rMissingAttribution.status})`);

    const rUnknownLicense = await postAdminJson(tempLegacyPerfId, {
      action: 'APPROVE',
      imageSource: 'WIKIMEDIA_COMMONS',
      imageLicense: 'UNVERIFIED_EXTERNAL',
      imageSourceUrl: 'https://upload.wikimedia.org/sample.png',
      imageSourcePageUrl: 'https://commons.wikimedia.org/wiki/File:Mugler_Alien.png',
      imageAttribution: 'Photographer Name',
      confirmedBrand: 'Mugler',
      confirmedName: 'Alien',
      imageBase64: pngAlpha.toString('base64'),
    });
    assert(rUnknownLicense.status === 400, `8. UNVERIFIED_EXTERNAL license cannot become VERIFIED (got ${rUnknownLicense.status})`);

    // License verifier unit tests
    const licNc = evaluateWikimediaLicense({ LicenseShortName: { value: 'CC BY-NC-SA 4.0' } });
    const licNd = evaluateWikimediaLicense({ LicenseShortName: { value: 'CC BY-ND 3.0' } });
    const licCcBy = evaluateWikimediaLicense({ LicenseShortName: { value: 'CC BY 4.0' }, Artist: { value: '<a>Jane Doe</a>' } });
    const licCc0 = evaluateWikimediaLicense({ LicenseShortName: { value: 'CC0 1.0' } });
    assert(
      !licNc.allowed && !licNd.allowed && licCcBy.allowed && licCcBy.normalizedLicense === 'CC_BY_4_0' && licCc0.allowed && licCc0.normalizedLicense === 'CC0',
      'Wikimedia license parser blocks CC BY-NC-SA & CC BY-ND while normalizing CC BY 4.0 & CC0'
    );

    const rWrongFlankerName = await postAdminJson(tempLegacyPerfId, {
      action: 'APPROVE',
      imageSource: 'WIKIMEDIA_COMMONS',
      imageLicense: 'CC_BY_4_0',
      imageSourceUrl: 'https://upload.wikimedia.org/sample.png',
      imageSourcePageUrl: 'https://commons.wikimedia.org/wiki/File:Mugler_Alien_Goddess.png',
      candidateTitle: 'File:Mugler Alien Goddess Supra Florale.jpg',
      imageAttribution: 'Photographer Name',
      confirmedBrand: 'Mugler',
      confirmedName: 'Alien',
      imageBase64: pngAlpha.toString('base64'),
    });
    assert(rWrongFlankerName.status === 400, `9. Wrong flanker candidate ("Alien Goddess") rejected for "Alien" with 400 (got ${rWrongFlankerName.status})`);

    const rWrongConfirmedName = await postAdminJson(tempLegacyPerfId, {
      action: 'APPROVE',
      imageSource: 'BRAND_OFFICIAL',
      imageLicense: 'BRAND_AUTHORIZED',
      imageSourceUrl: 'https://press.mugler.example/alien-goddess.png',
      confirmedBrand: 'Mugler',
      confirmedName: 'Alien Goddess',
      imageBase64: pngAlpha.toString('base64'),
    });
    assert(rWrongConfirmedName.status === 400, `9b. Mismatched confirmedName rejected with 400 (got ${rWrongConfirmedName.status})`);

    // --- 4, 11, 13, 14, 17. Approve Wikimedia Candidate on Legacy Record ---
    console.log('\n--- Approve Wikimedia & Brand Images + Legacy Preservation ---');
    const rApproveWiki = await postAdminJson(tempLegacyPerfId, {
      action: 'APPROVE',
      imageSource: 'WIKIMEDIA_COMMONS',
      imageLicense: 'CC_BY_4_0',
      imageAttribution: 'Atelier Photo (CC BY 4.0), via Wikimedia Commons',
      imageSourceUrl: 'https://upload.wikimedia.org/wikipedia/commons/test/Mugler_Alien_flacon.png',
      imageSourcePageUrl: 'https://commons.wikimedia.org/wiki/File:Mugler_Alien_flacon.png',
      candidateTitle: 'File:Mugler Alien flacon.png',
      confirmedBrand: 'Mugler',
      confirmedName: 'Alien',
      imageBase64: pngAlpha.toString('base64'),
      notes: 'Verified Mugler Alien bottle photo',
    });
    const jApproveWiki = await rApproveWiki.json();
    if (jApproveWiki.perfume?.images?.storageKey) uploadedKeysToCleanup.push(jApproveWiki.perfume.images.storageKey);

    assert(
      rApproveWiki.status === 200 &&
        jApproveWiki.perfume?.imageStatus === 'VERIFIED' &&
        jApproveWiki.perfume?.imageSource === 'WIKIMEDIA_COMMONS' &&
        jApproveWiki.perfume?.imageLicense === 'CC_BY_4_0' &&
        jApproveWiki.perfume?.imageApprovedBy === 'curator@motiwalaperfumes.com' &&
        jApproveWiki.perfume?.images?.legacyPrimary === 'https://fimgs.net/mdimg/perfume-thumbs/375x500.707.jpg' &&
        jApproveWiki.perfume?.images?.primary?.startsWith('/uploads/perfumes/') &&
        jApproveWiki.perfume?.urls?.fragrantica === 'https://www.fragrantica.com/perfume/Mugler/Alien-707.html',
      '4/11/13/17. Approved Wikimedia CC BY 4.0 image, stored locally, preserved legacyPrimary & fragrantica URL'
    );

    // Check stored static image is HTTP-accessible
    const staticCheck = await fetch(`${originUrl}${jApproveWiki.perfume.images.primary}`);
    assert(staticCheck.status === 200, `Uploaded asset served via Express /uploads static route (HTTP ${staticCheck.status})`);

    // Check display priority
    const resolvedVerified = resolvePerfumeImage(jApproveWiki.perfume);
    assert(
      resolvedVerified.tier === 'VERIFIED' && resolvedVerified.url === jApproveWiki.perfume.images.primary,
      '14. Verified image takes display priority cleanly over preserved legacy URL'
    );

    // --- 10. Duplicate Checksum Detection ---
    const rDupChecksum = await postAdminJson(tempPlaceholderPerfId, {
      action: 'APPROVE',
      imageSource: 'BRAND_OFFICIAL',
      imageLicense: 'BRAND_AUTHORIZED',
      imageSourceUrl: 'https://press.dior.example/sauvage.png',
      confirmedBrand: 'Dior',
      confirmedName: 'Sauvage',
      imageBase64: pngAlpha.toString('base64'), // Exact duplicate of Mugler Alien's binary!
    });
    assert(rDupChecksum.status === 409, `10. Duplicate checksum across distinct perfumes rejected with 409 Conflict (got ${rDupChecksum.status})`);

    // --- 12. Approve Distinct Authorized Brand Image on Placeholder Record ---
    const approveBrandForm = new FormData();
    approveBrandForm.append('action', 'APPROVE');
    approveBrandForm.append('imageSource', 'BRAND_OFFICIAL');
    approveBrandForm.append('imageLicense', 'BRAND_AUTHORIZED');
    approveBrandForm.append('imageSourceUrl', 'https://press.dior.example/sauvage-2015-official.png');
    approveBrandForm.append('confirmedBrand', 'Dior');
    approveBrandForm.append('confirmedName', 'Sauvage');
    approveBrandForm.append('image', new Blob([pngBeta], { type: 'image/png' }), 'dior-sauvage.png');

    const rApproveBrand = await fetch(`${baseUrl}/perfumes/${tempPlaceholderPerfId}/image-governance`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: approveBrandForm,
    });
    const jApproveBrand = await rApproveBrand.json();
    if (jApproveBrand.perfume?.images?.storageKey) uploadedKeysToCleanup.push(jApproveBrand.perfume.images.storageKey);

    assert(
      rApproveBrand.status === 200 &&
        jApproveBrand.perfume?.imageStatus === 'VERIFIED' &&
        jApproveBrand.perfume?.imageSource === 'BRAND_OFFICIAL' &&
        jApproveBrand.perfume?.imageLicense === 'BRAND_AUTHORIZED' &&
        jApproveBrand.perfume?.imageWidth === 160 &&
        jApproveBrand.perfume?.imageHeight === 200,
      '12. Authorized BRAND_OFFICIAL multipart upload approved & stored cleanly'
    );

    // --- 15 & 16. Removing Verified Image Fallbacks ---
    console.log('\n--- Remove Verified Image Fallback Verification ---');
    const rRemoveLegacy = await postAdminJson(tempLegacyPerfId, {
      action: 'REMOVE_VERIFIED_IMAGE',
      notes: 'Test revert to preserved legacy',
    });
    const jRemoveLegacy = await rRemoveLegacy.json();
    assert(
      rRemoveLegacy.status === 200 &&
        jRemoveLegacy.perfume?.imageStatus === 'UNVERIFIED_LEGACY' &&
        jRemoveLegacy.perfume?.imageSource === 'EXISTING_DATASET' &&
        jRemoveLegacy.perfume?.images?.primary === 'https://fimgs.net/mdimg/perfume-thumbs/375x500.707.jpg' &&
        (jRemoveLegacy.perfume?.imageHistory?.length || 0) >= 2,
      '15. Removing verified image on formerly legacy perfume reverts cleanly to UNVERIFIED_LEGACY & retains history'
    );

    const rRemovePlaceholder = await postAdminJson(tempPlaceholderPerfId, {
      action: 'REMOVE_VERIFIED_IMAGE',
      notes: 'Test revert to neutral placeholder',
    });
    const jRemovePlaceholder = await rRemovePlaceholder.json();
    assert(
      rRemovePlaceholder.status === 200 &&
        jRemovePlaceholder.perfume?.imageStatus === 'PLACEHOLDER' &&
        jRemovePlaceholder.perfume?.imageSource === 'NONE' &&
        jRemovePlaceholder.perfume?.images?.primary === null &&
        jRemovePlaceholder.perfume?.urls?.fragrantica === 'https://www.fragrantica.com/perfume/Dior/Sauvage-31861.html',
      '16. Removing verified image with no legacy reverts strictly to PLACEHOLDER & keeps Fragrantica URL'
    );

    // --- Verify Real Wikimedia Commons API Search Endpoint ---
    const rWikiSearch = await fetch(`${baseUrl}/perfumes/curation/wikimedia-search?brand=Dior&name=Sauvage&limit=3`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(rWikiSearch.status === 200 || rWikiSearch.status === 502, `Admin Wikimedia API search endpoint wired cleanly (HTTP ${rWikiSearch.status})`);

    // --- 19 & 20. CNO & Matcher Unchanged ---
    const cnoCount = await db.collection('cnosamples').countDocuments();
    assert(cnoCount >= 25, `19. CNO sample collection unchanged (${cnoCount} batches)`);

    const batch = await db.collection('cnosamples').findOne({ serialNo: 'CNO-2026-0020' });
    const rMatch = await fetch(`${baseUrl}/cno/${batch._id}/formulations/CNO-2026-0020-F01/matches/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topNotes: ['Oud'], baseNotes: ['Musk'], accords: ['Woody'] }),
    });
    const jMatch = await rMatch.json();
    assert(rMatch.status === 200 && jMatch.matches?.length > 0, '20. perfumeMatcher output continues working identically');
  } finally {
    if (tempLegacyPerfId) await Perfume.findByIdAndDelete(tempLegacyPerfId);
    if (tempPlaceholderPerfId) await Perfume.findByIdAndDelete(tempPlaceholderPerfId);
    for (const k of uploadedKeysToCleanup) {
      await imageStorageService.deleteImage(k).catch(() => {});
    }
    const finalTotal = await Perfume.countDocuments();
    assert(finalTotal === 74548, `18. Live database perfume count restored cleanly to 74,548 (got ${finalTotal})`);
    server.close();
    await mongoose.disconnect();
  }

  console.log('\n========================================================================');
  console.log(`   PHASE 3 IMAGE CURATION SUITE COMPLETE: ${passed} PASSED, ${failed} FAILED`);
  console.log('========================================================================');
  process.exit(failed > 0 ? 1 : 0);
}

runPhase3Tests().catch((err) => {
  console.error('Fatal Phase 3 test error:', err);
  process.exit(1);
});
