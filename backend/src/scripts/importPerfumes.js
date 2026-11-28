import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import AdmZip from 'adm-zip';
import xlsx from 'xlsx';
import csvParser from 'csv-parser';
import mongoose from 'mongoose';
import Perfume from '../models/Perfume.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Data directory path strictly as requested
const IMPORTS_DIR = path.resolve(__dirname, '../data/imports');

// CLI options
const isDryRun = process.argv.includes('--dry-run') || process.argv.includes('-d');

// --- Helper Functions ---

export function normalizeKey(str) {
  if (!str) return '';
  return str
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove diacritics
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function slugify(str) {
  if (!str) return '';
  return str
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function extractFragranticaId(url) {
  if (!url) return null;
  const match = url.match(/-(\d+)\.html/i);
  return match ? match[1] : null;
}

export function normalizeGender(raw) {
  if (!raw) return 'Unisex';
  const val = raw.toLowerCase().trim();
  if (val.includes('women and men') || val.includes('men and women') || val.includes('unisex')) {
    return 'Unisex';
  }
  if (val.includes('women') || val.includes('female') || val === 'f') {
    return 'Women';
  }
  if (val.includes('men') || val.includes('male') || val === 'm') {
    return 'Men';
  }
  return 'Unisex';
}

export function parseYear(val) {
  if (!val) return null;
  const num = parseInt(String(val).trim(), 10);
  if (!isNaN(num) && num >= 1700 && num <= 2100) {
    return num;
  }
  return null;
}

export function parseRating(val) {
  if (val === undefined || val === null || val === '') return null;
  // Handle European comma decimals e.g. "1,42"
  const cleanStr = String(val).replace(',', '.').trim();
  const num = parseFloat(cleanStr);
  return !isNaN(num) && num >= 0 && num <= 5 ? Math.round(num * 100) / 100 : null;
}

export function parseCount(val) {
  if (!val) return null;
  const num = parseInt(String(val).replace(/[^0-9]/g, ''), 10);
  return !isNaN(num) && num >= 0 ? num : null;
}

export function parsePythonListString(raw) {
  if (!raw || typeof raw !== 'string') return [];
  const trimmed = raw.trim();
  if (trimmed === '[]' || trimmed === '') return [];
  try {
    // Replace single quotes with double quotes safely for JSON
    const jsonStr = trimmed.replace(/'/g, '"');
    const parsed = JSON.parse(jsonStr);
    if (Array.isArray(parsed)) {
      return parsed.map(s => String(s).trim()).filter(Boolean);
    }
  } catch (e) {
    // Regex fallback for non-strict string representations
    const matches = trimmed.match(/'([^']+)'|"([^"]+)"/g);
    if (matches) {
      return matches.map(s => s.replace(/['"]/g, '').trim()).filter(Boolean);
    }
  }
  return [];
}

export function cleanPerfumeName(name, brand) {
  if (!name) return '';
  let clean = name.trim();
  // Remove trailing gender annotations e.g. "Afnan for women" from scraped titles
  // (NOTE: Keep "pour femme" / "pour homme" as they are official commercial flanker titles)
  const genderSuffixes = [
    'for women and men',
    'for men and women',
    'for women',
    'for men'
  ];
  for (const suf of genderSuffixes) {
    const reg = new RegExp(`\\s+${suf}$`, 'i');
    clean = clean.replace(reg, '').trim();
  }
  // Remove brand name if accidentally appended at the end
  if (brand) {
    const brandReg = new RegExp(`\\s+${brand.replace(/[^a-zA-Z0-9]/g, '\\$&')}$`, 'i');
    clean = clean.replace(brandReg, '').trim();
  }
  return clean || name.trim();
}

export function parseNotesFromDescription(desc) {
  const result = { top: [], middle: [], base: [] };
  if (!desc || typeof desc !== 'string') return result;

  const topMatch = desc.match(/Top notes?\s+(?:are|is)\s+([^;.]+)/i);
  if (topMatch) {
    result.top = topMatch[1]
      .replace(/\s+and\s+/gi, ', ')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
  }

  const midMatch = desc.match(/(?:middle|heart)\s+notes?\s+(?:are|is)\s+([^;.]+)/i);
  if (midMatch) {
    result.middle = midMatch[1]
      .replace(/\s+and\s+/gi, ', ')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
  }

  const baseMatch = desc.match(/base\s+notes?\s+(?:are|is)\s+([^;.]+)/i);
  if (baseMatch) {
    result.base = baseMatch[1]
      .replace(/\s+and\s+/gi, ', ')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
  }

  return result;
}

export function parseYearFromDescription(desc) {
  if (!desc) return null;
  const match = desc.match(/\blaunched\s+in\s+(\d{4})\b/i);
  if (match) {
    return parseYear(match[1]);
  }
  return null;
}

export function parseCategoryFromDescription(desc) {
  if (!desc) return null;
  const match = desc.match(/\bis\s+a(?:n)?\s+([A-Za-z\s]+?)\s+fragrance\s+for/i);
  if (match) {
    const cat = match[1].trim();
    if (cat.length > 2 && cat.length < 50) return cat;
  }
  return null;
}

// Helper to deduplicate string arrays case-insensitively
export function mergeUniqueStrings(existingArr = [], newArr = []) {
  const seen = new Set();
  const result = [];
  for (const item of [...existingArr, ...newArr]) {
    if (!item) continue;
    const str = String(item).trim();
    const key = str.toLowerCase();
    if (str && !seen.has(key)) {
      seen.add(key);
      result.push(str);
    }
  }
  return result;
}

// --- Importer Engine ---

export class PerfumeImportEngine {
  constructor(options = {}) {
    this.isDryRun = options.isDryRun ?? false;
    this.importsDir = options.importsDir || IMPORTS_DIR;

    // In-memory indexing structures for deduplication
    this.byId = new Map();     // fragranticaId -> PerfumeRecord
    this.byUrl = new Map();    // normalizedUrl -> PerfumeRecord
    this.byKey = new Map();    // brandKey:::nameKey -> PerfumeRecord
    this.allRecords = [];      // Unified unique records

    // Per-source statistics
    this.stats = {
      'fragdb-sample.zip': { total: 0, parsed: 0, failed: 0, missingName: 0, missingBrand: 0 },
      'fragrantica_all.xlsx': { total: 0, parsed: 0, failed: 0, missingName: 0, missingBrand: 0 },
      'fra_cleaned.csv': { total: 0, parsed: 0, failed: 0, missingName: 0, missingBrand: 0 },
      'fra_perfumes.csv': { total: 0, parsed: 0, failed: 0, missingName: 0, missingBrand: 0 },
      'Perfumes_dataset.csv': { total: 0, parsed: 0, failed: 0, missingName: 0, missingBrand: 0 }
    };

    this.duplicateMerges = 0;
  }

  // Find or create merged record
  addOrMerge(normalizedItem, sourceName, rawRow) {
    const {
      name,
      brand,
      fragranticaId,
      url,
      gender,
      year,
      ratingValue,
      ratingCount,
      reviewsCount,
      type,
      category,
      family,
      longevity,
      sillage,
      targetAudience,
      country,
      collectionName,
      images = {},
      perfumers = [],
      accords = [],
      notes = {},
      description
    } = normalizedItem;

    const bNorm = normalizeKey(brand);
    const nNorm = normalizeKey(name);
    const compKey = bNorm && nNorm ? `${bNorm}:::${nNorm}` : null;
    const cleanUrl = url ? url.trim().toLowerCase().split('?')[0] : null;

    let target = null;

    // 1. Match by Fragrantica ID (highest confidence)
    if (fragranticaId && this.byId.has(fragranticaId)) {
      target = this.byId.get(fragranticaId);
    }
    // 2. Match by canonical URL
    else if (cleanUrl && this.byUrl.has(cleanUrl)) {
      target = this.byUrl.get(cleanUrl);
    }
    // 3. Match by Brand + Perfume Name
    else if (compKey && this.byKey.has(compKey)) {
      const candidate = this.byKey.get(compKey);
      // Strictly prevent false merge if both have different Fragrantica IDs!
      if (!candidate.fragranticaId || !fragranticaId || candidate.fragranticaId === fragranticaId) {
        target = candidate;
      }
    }

    const sourceEntry = {
      sourceFile: sourceName,
      sourceId: fragranticaId || null,
      sourceUrl: url || null,
      importedAt: new Date(),
      rawData: rawRow || null
    };

    if (target) {
      this.duplicateMerges++;

      // Merge identifiers
      if (fragranticaId && !target.fragranticaId) {
        target.fragranticaId = fragranticaId;
        this.byId.set(fragranticaId, target);
      }
      if (cleanUrl && !this.byUrl.has(cleanUrl)) {
        this.byUrl.set(cleanUrl, target);
      }
      if (compKey && !this.byKey.has(compKey)) {
        this.byKey.set(compKey, target);
      }

      // Keep most descriptive name and brand (prefer proper casing over slugs)
      if (name && (name.includes(' ') || !target.name.includes(' ')) && name.length >= target.name.length) {
        if (!target.name || !target.name[0]?.match(/[A-Z]/) || name[0]?.match(/[A-Z]/)) {
          target.name = name;
          target.normalizedName = normalizeKey(name);
        }
      }
      if (brand && (brand.length > target.brand.length || (!target.brand[0]?.match(/[A-Z]/) && brand[0]?.match(/[A-Z]/)))) {
        target.brand = brand;
        target.normalizedBrand = normalizeKey(brand);
      }

      // Merge URLs & Images
      if (!target.urls.fragrantica && (url?.includes('fragrantica.com') || cleanUrl?.includes('fragrantica.com'))) {
        target.urls.fragrantica = url;
      }
      if (!target.urls.source && url) {
        target.urls.source = url;
      }

      if (images.primary && (!target.images.primary || images.primary.includes('375x500') || images.primary.includes('500x500'))) {
        target.images.primary = images.primary;
      }
      if (images.thumbnail && !target.images.thumbnail) {
        target.images.thumbnail = images.thumbnail;
      }
      if (images.gallery?.length) {
        target.images.gallery = mergeUniqueStrings(target.images.gallery, images.gallery);
      }

      // Merge ratings: prioritize higher review count or present rating
      if (ratingValue !== null) {
        if (target.rating.value === null || (ratingCount && (!target.rating.count || ratingCount > target.rating.count))) {
          target.rating.value = ratingValue;
          target.rating.count = ratingCount || target.rating.count;
        }
      }
      if (reviewsCount && (!target.reviewsCount || reviewsCount > target.reviewsCount)) {
        target.reviewsCount = reviewsCount;
      }

      // Merge year & attributes
      if (!target.year && year) target.year = year;
      if ((!target.gender || target.gender === 'Unisex') && gender && gender !== 'Unisex') {
        target.gender = gender;
      }
      if (!target.type && type) target.type = type;
      if (!target.category && category) target.category = category;
      if (!target.family && family) target.family = family;
      if (!target.longevity && longevity) target.longevity = longevity;
      if (!target.sillage && sillage) target.sillage = sillage;
      if (!target.targetAudience && targetAudience) target.targetAudience = targetAudience;
      if (!target.country && country) target.country = country;
      if (!target.collectionName && collectionName) target.collectionName = collectionName;
      if (!target.description && description) target.description = description;

      // Merge Perfumers
      if (perfumers.length) {
        target.perfumers = mergeUniqueStrings(target.perfumers, perfumers);
      }

      // Merge Accords
      if (accords.length) {
        const existingAccordMap = new Map(target.accords.map(a => [a.name.toLowerCase(), a]));
        for (const acc of accords) {
          const aKey = acc.name.toLowerCase();
          if (!existingAccordMap.has(aKey)) {
            target.accords.push(acc);
            existingAccordMap.set(aKey, acc);
          } else if (acc.score !== null && existingAccordMap.get(aKey).score === null) {
            existingAccordMap.get(aKey).score = acc.score;
          }
        }
      }

      // Merge Notes
      if (notes.top?.length) target.notes.top = mergeUniqueStrings(target.notes.top, notes.top);
      if (notes.middle?.length) target.notes.middle = mergeUniqueStrings(target.notes.middle, notes.middle);
      if (notes.base?.length) target.notes.base = mergeUniqueStrings(target.notes.base, notes.base);
      target.notes.all = mergeUniqueStrings(target.notes.all, [
        ...target.notes.top,
        ...target.notes.middle,
        ...target.notes.base
      ]);

      // Sources & Metadata
      target.sources.push(sourceEntry);
      target.metadata.mergeCount++;
      target.metadata.sourceCount = target.sources.length;

    } else {
      // Create new record
      const topNotes = notes.top || [];
      const midNotes = notes.middle || [];
      const baseNotes = notes.base || [];
      const allNotes = mergeUniqueStrings([], [...topNotes, ...midNotes, ...baseNotes]);

      const newRecord = {
        name,
        brand,
        normalizedName: nNorm,
        normalizedBrand: bNorm,
        slug: `${slugify(brand)}-${slugify(name)}`,
        fragranticaId: fragranticaId || null,
        gender: gender || 'Unisex',
        year: year || null,
        rating: {
          value: ratingValue ?? null,
          count: ratingCount ?? null
        },
        reviewsCount: reviewsCount ?? null,
        type: type || null,
        category: category || null,
        family: family || null,
        longevity: longevity || null,
        sillage: sillage || null,
        targetAudience: targetAudience || null,
        country: country || null,
        collectionName: collectionName || null,
        images: {
          primary: images.primary || null,
          thumbnail: images.thumbnail || null,
          gallery: images.gallery || []
        },
        urls: {
          fragrantica: url?.includes('fragrantica.com') ? url : null,
          source: url || null
        },
        perfumers: perfumers || [],
        accords: accords || [],
        notes: {
          top: topNotes,
          middle: midNotes,
          base: baseNotes,
          all: allNotes
        },
        description: description || null,
        sources: [sourceEntry],
        metadata: {
          mergeCount: 1,
          sourceCount: 1,
          dedupeKey: compKey || fragranticaId || url
        }
      };

      this.allRecords.push(newRecord);

      if (fragranticaId) this.byId.set(fragranticaId, newRecord);
      if (cleanUrl) this.byUrl.set(cleanUrl, newRecord);
      if (compKey) this.byKey.set(compKey, newRecord);
    }
  }

  // --- Source 1: fragdb-sample.zip ---
  async parseZipDataset(fileName = 'fragdb-sample.zip') {
    const filePath = path.join(this.importsDir, fileName);
    const stats = this.stats[fileName];

    if (!fs.existsSync(filePath)) {
      console.warn(`[WARN] File not found: ${filePath}`);
      return;
    }

    const zip = new AdmZip(filePath);

    // Read helper tables
    const accordsMap = new Map();
    const accordsEntry = zip.getEntry('accords.csv');
    if (accordsEntry) {
      const text = accordsEntry.getData().toString('utf-8');
      const lines = text.split(/\r?\n/).filter(Boolean);
      const headers = lines[0].split('|');
      const idIdx = headers.indexOf('id');
      const nameIdx = headers.indexOf('name');
      for (let i = 1; i < lines.length; i++) {
        const parts = lines[i].split('|');
        if (parts[idIdx] && parts[nameIdx]) {
          accordsMap.set(parts[idIdx].trim(), parts[nameIdx].trim());
        }
      }
    }

    const notesMap = new Map();
    const notesEntry = zip.getEntry('notes.csv');
    if (notesEntry) {
      const text = notesEntry.getData().toString('utf-8');
      const lines = text.split(/\r?\n/).filter(Boolean);
      const headers = lines[0].split('|');
      const idIdx = headers.indexOf('id');
      const nameIdx = headers.indexOf('name');
      for (let i = 1; i < lines.length; i++) {
        const parts = lines[i].split('|');
        if (parts[idIdx] && parts[nameIdx]) {
          notesMap.set(parts[idIdx].trim(), parts[nameIdx].trim());
        }
      }
    }

    const fragrancesEntry = zip.getEntry('fragrances.csv');
    if (!fragrancesEntry) {
      console.warn(`[WARN] fragrances.csv not found in ${fileName}`);
      return;
    }

    const text = fragrancesEntry.getData().toString('utf-8');
    const lines = text.split(/\r?\n/).filter(Boolean);
    if (lines.length <= 1) return;

    const headers = lines[0].split('|').map(h => h.trim());

    for (let i = 1; i < lines.length; i++) {
      stats.total++;
      const parts = lines[i].split('|');
      const row = {};
      headers.forEach((h, idx) => {
        row[h] = parts[idx] !== undefined ? parts[idx] : '';
      });

      const name = (row.name || '').trim();
      const rawBrand = (row.brand || '').trim();
      const brand = rawBrand.split(';')[0].trim();

      if (!name) stats.missingName++;
      if (!brand) stats.missingBrand++;

      if (!name || !brand) {
        stats.failed++;
        continue;
      }

      // Accords parsing: "a24:100;a91:75"
      const accords = [];
      if (row.accords) {
        const pairs = row.accords.split(';').map(p => p.trim()).filter(Boolean);
        for (const p of pairs) {
          const [aid, scoreStr] = p.split(':');
          const aName = accordsMap.get(aid);
          if (aName) {
            accords.push({
              name: aName,
              score: scoreStr ? Number(scoreStr) : null
            });
          }
        }
      }

      // Notes pyramid parsing: "top(n2415,1.0,5.0;n146,0.96,3.67)middle(...)base(...)"
      const notes = { top: [], middle: [], base: [] };
      if (row.notes_pyramid) {
        const topMatch = row.notes_pyramid.match(/top\((.*?)\)/i);
        const midMatch = row.notes_pyramid.match(/middle\((.*?)\)/i);
        const baseMatch = row.notes_pyramid.match(/base\((.*?)\)/i);

        const parseNoteSection = (rawStr) => {
          if (!rawStr) return [];
          return rawStr.split(';').map(item => {
            const nid = item.split(',')[0].trim();
            return notesMap.get(nid) || null;
          }).filter(Boolean);
        };

        if (topMatch) notes.top = parseNoteSection(topMatch[1]);
        if (midMatch) notes.middle = parseNoteSection(midMatch[1]);
        if (baseMatch) notes.base = parseNoteSection(baseMatch[1]);
      }

      // Perfumers
      const perfumers = (row.perfumers || '')
        .split(';')
        .map(p => p.trim())
        .filter(p => p && !p.startsWith('p')); // filter out ids like p39

      // Rating: "3.86;36764"
      let ratingVal = null;
      let ratingCnt = null;
      if (row.rating) {
        const rParts = row.rating.split(';');
        ratingVal = parseRating(rParts[0]);
        ratingCnt = parseCount(rParts[1]);
      }

      const gallery = [];
      if (row.info_card) gallery.push(row.info_card.trim());
      if (row.user_photoes) {
        row.user_photoes.split(';').forEach(u => {
          if (u.trim()) gallery.push(u.trim());
        });
      }

      this.addOrMerge({
        name,
        brand,
        fragranticaId: row.pid ? String(row.pid).trim() : extractFragranticaId(row.url),
        url: row.url || null,
        gender: normalizeGender(row.gender?.replace('gender_', '')),
        year: parseYear(row.year),
        ratingValue: ratingVal,
        ratingCount: ratingCnt,
        reviewsCount: parseCount(row.reviews_count),
        collectionName: row.collection || null,
        images: {
          primary: row.main_photo || null,
          gallery
        },
        perfumers,
        accords,
        notes,
        description: row.description || null
      }, fileName, row);

      stats.parsed++;
    }
  }

  // --- Source 2: fragrantica_all.xlsx ---
  async parseXlsxDataset(fileName = 'fragrantica_all.xlsx') {
    const filePath = path.join(this.importsDir, fileName);
    const stats = this.stats[fileName];

    if (!fs.existsSync(filePath)) {
      console.warn(`[WARN] File not found: ${filePath}`);
      return;
    }

    const workbook = xlsx.readFile(filePath, { cellDates: true });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rows = xlsx.utils.sheet_to_json(sheet, { defval: '' });

    for (const row of rows) {
      stats.total++;
      const brand = String(row.brand || '').trim();
      const name = cleanPerfumeName(String(row.name || ''), brand);

      if (!name) stats.missingName++;
      if (!brand) stats.missingBrand++;

      if (!name || !brand) {
        stats.failed++;
        continue;
      }

      const purl = String(row.perfume_url || '').trim();
      const fid = extractFragranticaId(purl);

      this.addOrMerge({
        name,
        brand,
        fragranticaId: fid,
        url: purl || null,
        gender: normalizeGender(row.gender),
        year: parseYear(row.year),
        images: {
          primary: row.image_url ? String(row.image_url).trim() : null
        }
      }, fileName, row);

      stats.parsed++;
    }
  }

  // --- Source 3: fra_cleaned.csv ---
  async parseFraCleanedCsv(fileName = 'fra_cleaned.csv') {
    const filePath = path.join(this.importsDir, fileName);
    const stats = this.stats[fileName];

    if (!fs.existsSync(filePath)) {
      console.warn(`[WARN] File not found: ${filePath}`);
      return;
    }

    return new Promise((resolve, reject) => {
      fs.createReadStream(filePath)
        .pipe(csvParser({ separator: ';' }))
        .on('data', (row) => {
          stats.total++;
          const rawPerfume = String(row.Perfume || '').trim();
          const rawBrand = String(row.Brand || '').trim();

          const brand = rawBrand.replace(/-/g, ' ').trim();
          const name = cleanPerfumeName(rawPerfume.replace(/-/g, ' '), brand);

          if (!name) stats.missingName++;
          if (!brand) stats.missingBrand++;

          if (!name || !brand) {
            stats.failed++;
            return;
          }

          const fid = extractFragranticaId(row.url);

          // Top, Middle, Base notes
          const parseList = (str) => {
            if (!str) return [];
            return String(str).split(',').map(s => s.trim()).filter(Boolean);
          };

          const notes = {
            top: parseList(row.Top),
            middle: parseList(row.Middle),
            base: parseList(row.Base)
          };

          // Accords
          const accords = [];
          for (let k = 1; k <= 5; k++) {
            const acc = row[`mainaccord${k}`];
            if (acc && String(acc).trim()) {
              accords.push({ name: String(acc).trim(), score: null });
            }
          }

          // Perfumers
          const perfumers = [];
          if (row.Perfumer1 && String(row.Perfumer1).toLowerCase() !== 'unknown') {
            perfumers.push(String(row.Perfumer1).trim());
          }
          if (row.Perfumer2 && String(row.Perfumer2).toLowerCase() !== 'unknown') {
            perfumers.push(String(row.Perfumer2).trim());
          }

          this.addOrMerge({
            name,
            brand,
            fragranticaId: fid,
            url: row.url ? String(row.url).trim() : null,
            country: row.Country ? String(row.Country).trim() : null,
            gender: normalizeGender(row.Gender),
            ratingValue: parseRating(row['Rating Value']),
            ratingCount: parseCount(row['Rating Count']),
            year: parseYear(row.Year),
            notes,
            accords,
            perfumers
          }, fileName, row);

          stats.parsed++;
        })
        .on('end', resolve)
        .on('error', reject);
    });
  }

  // --- Source 4: fra_perfumes.csv ---
  async parseFraPerfumesCsv(fileName = 'fra_perfumes.csv') {
    const filePath = path.join(this.importsDir, fileName);
    const stats = this.stats[fileName];

    if (!fs.existsSync(filePath)) {
      console.warn(`[WARN] File not found: ${filePath}`);
      return;
    }

    return new Promise((resolve, reject) => {
      fs.createReadStream(filePath)
        .pipe(csvParser({ separator: ',' }))
        .on('data', (row) => {
          stats.total++;
          const url = String(row.url || '').trim();
          const fid = extractFragranticaId(url);
          const rawName = String(row.Name || '').trim();
          const desc = String(row.Description || '').trim();

          // Extract Brand and Perfume Name
          let brand = '';
          let name = '';

          // 1. Try URL parsing: /perfume/Brand/Slug-id.html
          const urlMatch = url.match(/\/perfume\/([^/]+)\/(.*?)(?:-(\d+))?\.html/i);
          if (urlMatch) {
            brand = urlMatch[1].replace(/-/g, ' ').trim();
            name = urlMatch[2].replace(/-/g, ' ').trim();
          }

          // 2. Try description pattern: "9ambyAfnanis a fragrance..."
          if (!name || name.length <= 1) {
            const descMatch = desc.match(/^(.+?)\s*by\s*([A-Za-z0-9\s]+?)\s*is a/i);
            if (descMatch) {
              name = descMatch[1].trim();
              if (!brand) brand = descMatch[2].trim();
            }
          }

          // 3. Fallback to raw Name column
          if (!name) {
            name = cleanPerfumeName(rawName, brand);
          } else {
            name = cleanPerfumeName(name, brand);
          }

          if (!name) stats.missingName++;
          if (!brand) stats.missingBrand++;

          if (!name || !brand) {
            stats.failed++;
            return;
          }

          // Notes from description
          const notes = parseNotesFromDescription(desc);

          // Launch year from description
          const launchYear = parseYearFromDescription(desc);

          // Olfactory category/family from description
          const category = parseCategoryFromDescription(desc);

          // Accords
          const rawAccords = parsePythonListString(row['Main Accords']);
          const accords = rawAccords.map(a => ({ name: a, score: null }));

          // Perfumers
          const perfumers = parsePythonListString(row.Perfumers);

          this.addOrMerge({
            name,
            brand,
            fragranticaId: fid,
            url: url || null,
            gender: normalizeGender(row.Gender),
            ratingValue: parseRating(row['Rating Value']),
            ratingCount: parseCount(row['Rating Count']),
            year: launchYear,
            category,
            accords,
            notes,
            perfumers,
            description: desc || null
          }, fileName, row);

          stats.parsed++;
        })
        .on('end', resolve)
        .on('error', reject);
    });
  }

  // --- Source 5: Perfumes_dataset.csv ---
  async parsePerfumesDatasetCsv(fileName = 'Perfumes_dataset.csv') {
    const filePath = path.join(this.importsDir, fileName);
    const stats = this.stats[fileName];

    if (!fs.existsSync(filePath)) {
      console.warn(`[WARN] File not found: ${filePath}`);
      return;
    }

    return new Promise((resolve, reject) => {
      fs.createReadStream(filePath)
        .pipe(csvParser({ separator: ',' }))
        .on('data', (row) => {
          stats.total++;
          const brand = String(row.brand || '').trim();
          const name = String(row.perfume || '').trim();

          if (!name) stats.missingName++;
          if (!brand) stats.missingBrand++;

          if (!name || !brand) {
            stats.failed++;
            return;
          }

          this.addOrMerge({
            name,
            brand,
            type: row.type ? String(row.type).trim() : null,
            category: row.category ? String(row.category).trim() : null,
            targetAudience: row.target_audience ? String(row.target_audience).trim() : null,
            gender: normalizeGender(row.target_audience),
            longevity: row.longevity ? String(row.longevity).trim() : null
          }, fileName, row);

          stats.parsed++;
        })
        .on('end', resolve)
        .on('error', reject);
    });
  }

  // --- Execution Coordinator ---
  async run() {
    const startTime = Date.now();
    console.log('====================================================');
    console.log(`   PERFUME IMPORTER [${this.isDryRun ? 'DRY RUN MODE' : 'LIVE IMPORT'}]`);
    console.log('====================================================');
    console.log(`Reading datasets from: ${this.importsDir}`);
    if (this.isDryRun) {
      console.log('NOTE: Dry run mode active. No data will be written to MongoDB.');
    }

    console.log('\n[1/5] Processing fragdb-sample.zip...');
    await this.parseZipDataset('fragdb-sample.zip');

    console.log('[2/5] Processing fragrantica_all.xlsx...');
    await this.parseXlsxDataset('fragrantica_all.xlsx');

    console.log('[3/5] Processing fra_cleaned.csv...');
    await this.parseFraCleanedCsv('fra_cleaned.csv');

    console.log('[4/5] Processing fra_perfumes.csv...');
    await this.parseFraPerfumesCsv('fra_perfumes.csv');

    console.log('[5/5] Processing Perfumes_dataset.csv...');
    await this.parsePerfumesDatasetCsv('Perfumes_dataset.csv');

    const duration = ((Date.now() - startTime) / 1000).toFixed(2);

    // Print Detailed Report
    this.printReport(duration);

    if (this.isDryRun) {
      console.log('\n[DRY RUN COMPLETE] Zero database writes performed.');
      console.log('Review the report above. When ready for real import, run:');
      console.log('  npm run import:perfumes\n');
      return { stats: this.stats, uniqueCount: this.allRecords.length, duplicateMerges: this.duplicateMerges };
    }

    // Live Import Mode
    await this.executeLiveImport();
  }

  printReport(durationSec) {
    console.log('\n====================================================');
    console.log('               DATASET PARSING REPORT               ');
    console.log('====================================================');

    let grandTotal = 0;
    let grandParsed = 0;
    let grandFailed = 0;
    let grandMissingName = 0;
    let grandMissingBrand = 0;

    for (const [file, s] of Object.entries(this.stats)) {
      grandTotal += s.total;
      grandParsed += s.parsed;
      grandFailed += s.failed;
      grandMissingName += s.missingName;
      grandMissingBrand += s.missingBrand;

      console.log(`File: ${file}`);
      console.log(`  - Total rows found:        ${s.total.toLocaleString()}`);
      console.log(`  - Successfully parsed rows: ${s.parsed.toLocaleString()}`);
      console.log(`  - Failed/invalid rows:      ${s.failed.toLocaleString()}`);
      console.log(`  - Missing perfume names:    ${s.missingName.toLocaleString()}`);
      console.log(`  - Missing brands:           ${s.missingBrand.toLocaleString()}`);
      console.log('----------------------------------------------------');
    }

    // Completeness metrics
    let withNotes = 0;
    let withAccords = 0;
    let withImages = 0;
    let withRatings = 0;
    let withYear = 0;
    let withPerfumers = 0;

    for (const p of this.allRecords) {
      if (p.notes.all.length > 0) withNotes++;
      if (p.accords.length > 0) withAccords++;
      if (p.images.primary) withImages++;
      if (p.rating.value !== null) withRatings++;
      if (p.year !== null) withYear++;
      if (p.perfumers.length > 0) withPerfumers++;
    }

    console.log('\n====================================================');
    console.log('               OVERALL SUMMARY REPORT               ');
    console.log('====================================================');
    console.log(`Total rows processed:       ${grandTotal.toLocaleString()}`);
    console.log(`Total successfully parsed:  ${grandParsed.toLocaleString()}`);
    console.log(`Total failed/invalid rows:  ${grandFailed.toLocaleString()}`);
    console.log(`Total missing names:        ${grandMissingName.toLocaleString()}`);
    console.log(`Total missing brands:       ${grandMissingBrand.toLocaleString()}`);
    console.log(`Duplicate records merged:   ${this.duplicateMerges.toLocaleString()}`);
    console.log(`UNIQUE PERFUMES TO IMPORT:  ${this.allRecords.length.toLocaleString()}`);
    console.log('----------------------------------------------------');
    console.log('Field Enrichment Highlights:');
    console.log(`  - With Olfactory Notes:   ${withNotes.toLocaleString()} (${((withNotes / this.allRecords.length) * 100).toFixed(1)}%)`);
    console.log(`  - With Accords:           ${withAccords.toLocaleString()} (${((withAccords / this.allRecords.length) * 100).toFixed(1)}%)`);
    console.log(`  - With Primary Image:     ${withImages.toLocaleString()} (${((withImages / this.allRecords.length) * 100).toFixed(1)}%)`);
    console.log(`  - With Rating Data:       ${withRatings.toLocaleString()} (${((withRatings / this.allRecords.length) * 100).toFixed(1)}%)`);
    console.log(`  - With Launch Year:       ${withYear.toLocaleString()} (${((withYear / this.allRecords.length) * 100).toFixed(1)}%)`);
    console.log(`  - With Perfumers:         ${withPerfumers.toLocaleString()} (${((withPerfumers / this.allRecords.length) * 100).toFixed(1)}%)`);
    console.log('----------------------------------------------------');
    console.log(`Total Execution Time:       ${durationSec}s`);
    console.log('====================================================');
  }

  // Live Import Execution into MongoDB
  async executeLiveImport() {
    console.log('\n[LIVE IMPORT] Connecting to MongoDB...');
    if (!process.env.MONGODB_URI) {
      throw new Error('MONGODB_URI is not set in environment.');
    }

    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB. Target collection: "perfumes"');

    const totalToInsert = this.allRecords.length;
    const batchSize = 1000;
    let processed = 0;

    console.log(`Writing ${totalToInsert.toLocaleString()} records in batches of ${batchSize}...`);

    for (let i = 0; i < totalToInsert; i += batchSize) {
      const batch = this.allRecords.slice(i, i + batchSize);
      const operations = batch.map(rec => ({
        updateOne: {
          filter: rec.fragranticaId
            ? { fragranticaId: rec.fragranticaId }
            : { normalizedBrand: rec.normalizedBrand, normalizedName: rec.normalizedName },
          update: { $set: rec },
          upsert: true
        }
      }));

      await Perfume.bulkWrite(operations, { ordered: false });
      processed += batch.length;
      process.stdout.write(`\rImported ${processed.toLocaleString()} / ${totalToInsert.toLocaleString()} records (${Math.round((processed / totalToInsert) * 100)}%)...`);
    }

    console.log('\n\nLive import completed successfully!');
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB.');
  }
}

// Direct CLI Execution
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const engine = new PerfumeImportEngine({ isDryRun });
  engine.run().catch(err => {
    console.error('\n[FATAL ERROR during import]:', err);
    process.exit(1);
  });
}
