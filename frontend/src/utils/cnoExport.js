import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';

/**
 * Format date nicely
 */
function formatDate(d) {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return String(d);
  }
}

/**
 * Export CNO samples array or unified batch record to Excel (.xlsx)
 * If a batch record containing multiple items is passed, all items appear as consecutive rows!
 */
export function exportCnoToExcel(samples, filename = 'Motiwala_CNO_Samples.xlsx') {
  if (!samples || !samples.length) {
    alert('No samples to export.');
    return;
  }

  // Flatten any batch records that contain multiple sub-formulations
  const flatItems = [];
  samples.forEach((s) => {
    if (Array.isArray(s.items) && s.items.length > 0) {
      s.items.forEach((sub, subIdx) => {
        const canonicalId =
          sub.formulationId ||
          sub.serialNo ||
          `${s.serialNo || 'CNO'}-F${String(subIdx + 1).padStart(2, '0')}`;
        flatItems.push({
          ...sub,
          serialNo: canonicalId,
          sampleDate: sub.sampleDate || s.sampleDate,
          supplierName: sub.supplierName || s.supplierName,
        });
      });
    } else {
      flatItems.push(s);
    }
  });

  const rows = flatItems.map((s, idx) => ({
    'Sr No': idx + 1,
    'Serial Number': s.serialNo || '',
    'Sample Date': formatDate(s.sampleDate),
    'Supplier Name': s.supplierName || '',
    'Code': s.code || '',
    'Inspiration': s.inspiration || '',
    'Ideal For': s.idealFor || 'Unisex',
    'Suitable Uses': Array.isArray(s.suitableFor) ? s.suitableFor.join(', ') : (s.suitableFor || ''),
    'Boxes Received': s.boxesReceived ?? 1,
    'Price (INR)': s.price ? `₹${s.price}` : '—',
    'Expiry Date': formatDate(s.expiryDate),
    'Used In Product': s.usedInProduct || '',
    'Profile': s.profile || '',
    'Main Accords': Array.isArray(s.accords) ? s.accords.join(', ') : (s.accords || ''),
    'Top Notes': Array.isArray(s.topNotes) ? s.topNotes.join(', ') : (s.topNotes || ''),
    'Heart Notes': Array.isArray(s.heartNotes) ? s.heartNotes.join(', ') : (s.heartNotes || ''),
    'Base Notes': Array.isArray(s.baseNotes) ? s.baseNotes.join(', ') : (s.baseNotes || ''),
    'Concentrate (Longevity)': s.concentrateLongevity || '',
    'Spray (Longevity)': s.sprayLongevity || '',
    'Status': s.status || 'Under Review',
    'Remarks': s.remarks || '',
    'Created At': formatDate(s.createdAt || s.stagedAt),
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 8 },  // Sr No
    { wch: 18 }, // Serial Number
    { wch: 14 }, // Sample Date
    { wch: 24 }, // Supplier
    { wch: 16 }, // Code
    { wch: 26 }, // Inspiration
    { wch: 12 }, // Ideal For
    { wch: 28 }, // Suitable Uses
    { wch: 15 }, // Boxes Received
    { wch: 14 }, // Price (INR)
    { wch: 14 }, // Expiry Date
    { wch: 26 }, // Used In Product
    { wch: 16 }, // Profile
    { wch: 24 }, // Main Accords
    { wch: 22 }, // Top Notes
    { wch: 22 }, // Heart Notes
    { wch: 22 }, // Base Notes
    { wch: 18 }, // Concentrate
    { wch: 18 }, // Spray
    { wch: 16 }, // Status
    { wch: 36 }, // Remarks
    { wch: 14 }, // Created At
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'CNO_Samples');
  XLSX.writeFile(workbook, filename);
}

/**
 * Download standard empty Excel template for offline stock entry
 */
export function downloadCnoExcelTemplate() {
  const templateRows = [
    {
      'Sr No': 1,
      'Serial Number': 'CNO-2026-0001-1',
      'Sample Date': '2026-11-11',
      'Supplier Name': 'Givaudan Fine Fragrances',
      'Code': 'GIV-BDC-901',
      'Inspiration': 'Bleu de Chanel',
      'Ideal For': 'Men',
      'Suitable Uses': 'Perfume, Attar',
      'Boxes Received': 5,
      'Price (INR)': 2500,
      'Expiry Date': '2029-11-11',
      'Used In Product': 'Amber Noir (Perfume)',
      'Profile': 'Fresh Woody Aromatic',
      'Main Accords': 'Woody, Amber, Fresh Spicy',
      'Top Notes': 'Grapefruit, Lemon, Mint',
      'Heart Notes': 'Ginger, Nutmeg, Jasmine',
      'Base Notes': 'Incense, Vetiver, Cedarwood',
      'Remarks': 'Standard delivery batch sample',
    },
    {
      'Sr No': 2,
      'Serial Number': 'CNO-2026-0001-2',
      'Sample Date': '2026-11-11',
      'Supplier Name': 'Givaudan Fine Fragrances',
      'Code': 'GIV-HLF-801',
      'Inspiration': "Halfeti (Penhaligon's)",
      'Ideal For': 'Unisex',
      'Suitable Uses': 'Perfume, Attar',
      'Boxes Received': 1,
      'Price (INR)': 6000,
      'Expiry Date': '2028-11-11',
      'Used In Product': 'Direct Formulation',
      'Profile': 'Woody Floral Oriental',
      'Main Accords': 'Warm Spicy, Woody, Oud',
      'Top Notes': 'Bergamot, Grapefruit, Saffron',
      'Heart Notes': 'Damask Rose, Nutmeg, Jasmine',
      'Base Notes': 'Oud, Leather, Cedarwood',
      'Remarks': 'Prestige concentrated sample',
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(templateRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Stock_Template');
  XLSX.writeFile(workbook, 'Motiwala_Stock_Batch_Template.xlsx');
}

/**
 * Validate and parse uploaded Excel file for Stock Registry import
 * Performs strict header checking against required columns.
 */
export async function validateAndParseCnoExcel(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        if (!firstSheetName) {
          resolve({ success: false, error: 'Excel file is empty and has no sheets.' });
          return;
        }

        const sheet = workbook.Sheets[firstSheetName];
        const rawJson = XLSX.utils.sheet_to_json(sheet, { header: 1 });
        if (!rawJson || rawJson.length < 2) {
          resolve({ success: false, error: 'Excel file contains no data rows (must have header row and at least 1 data row).' });
          return;
        }

        const headers = (rawJson[0] || []).map((h) => String(h || '').trim());
        const lowerHeaders = headers.map((h) => h.toLowerCase());

        // Required columns specification
        const REQUIRED_SPECS = [
          { name: 'Supplier Name', keywords: ['supplier name', 'supplier', 'vendor'] },
          { name: 'Code', keywords: ['code', 'supplier code', 'batch code', 'formulation code'] },
          { name: 'Boxes Received', keywords: ['boxes received', 'boxes', 'units', 'quantity', 'qty'] },
        ];

        const missing = [];
        const colIndices = {};

        REQUIRED_SPECS.forEach((spec) => {
          const idx = lowerHeaders.findIndex((h) => spec.keywords.some((kw) => h.includes(kw)));
          if (idx === -1) {
            missing.push(spec.name);
          } else {
            colIndices[spec.name] = idx;
          }
        });

        if (missing.length > 0) {
          resolve({
            success: false,
            error: `Missing required column(s): ${missing.join(', ')}. Please ensure your Excel matches the system template.`,
            missingColumns: missing,
            detectedHeaders: headers,
          });
          return;
        }

        const getColIdx = (keywords) =>
          lowerHeaders.findIndex((h) => keywords.some((kw) => h.includes(kw)));

        const serialIdx = getColIdx(['serial number', 'serial no', 'serial']);
        const dateIdx = getColIdx(['sample date', 'date', 'received date']);
        const inspIdx = getColIdx(['inspiration', 'benchmark']);
        const idealIdx = getColIdx(['ideal for', 'gender']);
        const usesIdx = getColIdx(['suitable uses', 'applicable formats', 'formats', 'format']);
        const priceIdx = getColIdx(['price (inr)', 'price', 'cost']);
        const expIdx = getColIdx(['expiry date', 'expiry']);
        const prodIdx = getColIdx(['used in product', 'product']);
        const profIdx = getColIdx(['profile', 'family']);
        const accordsIdx = getColIdx(['main accords', 'accords']);
        const topIdx = getColIdx(['top notes', 'top']);
        const heartIdx = getColIdx(['heart notes', 'heart', 'middle']);
        const baseIdx = getColIdx(['base notes', 'base']);
        const remarksIdx = getColIdx(['remarks', 'notes', 'evaluation']);

        // Stage 1 Optional Columns: Package Count, Quantity, Unit & Warehouse Location
        const pkgIdx = getColIdx(['package count', 'packages', 'pkg count']);
        const qtyIdx = getColIdx(['sample quantity', 'quantity', 'volume', 'qty']);
        const unitIdx = getColIdx(['quantity unit', 'unit', 'uom']);
        const zoneIdx = getColIdx(['zone', 'warehouse zone']);
        const rackIdx = getColIdx(['rack no', 'rack', 'rack number']);
        const shelfIdx = getColIdx(['shelf no', 'shelf', 'shelf number']);
        const boxIdx = getColIdx(['box no', 'box', 'box number', 'bin']);
        const addrNotesIdx = getColIdx(['address notes', 'location notes', 'storage notes']);

        const parsedRows = [];
        for (let r = 1; r < rawJson.length; r++) {
          const row = rawJson[r];
          if (!row || !row.length || row.every((c) => c === undefined || c === null || String(c).trim() === '')) {
            continue;
          }

          const supplierName = String(row[colIndices['Supplier Name']] || '').trim();
          const code = String(row[colIndices['Code']] || '').trim();
          if (!supplierName || !code) continue;

          const rawBoxes = row[colIndices['Boxes Received']];
          const boxesReceived = Math.max(1, parseInt(rawBoxes, 10) || 1);

          // Stage 1 fields mapping: packageCount, sampleQuantity, quantityUnit, location
          const rawPackages = pkgIdx !== -1 && row[pkgIdx] !== undefined ? row[pkgIdx] : null;
          const packageCount = rawPackages !== null ? Math.max(0, parseInt(rawPackages, 10) || 1) : boxesReceived;

          let sampleQuantity = 0;
          if (qtyIdx !== -1 && row[qtyIdx]) {
            const cleanQty = String(row[qtyIdx]).replace(/[^0-9.]/g, '');
            sampleQuantity = parseFloat(cleanQty) || 0;
          }

          let quantityUnit = 'ml';
          if (unitIdx !== -1 && row[unitIdx]) {
            const u = String(row[unitIdx]).trim().toLowerCase();
            if (u === 'g' || u === 'gram' || u === 'grams') {
              quantityUnit = 'g';
            } else {
              quantityUnit = 'ml';
            }
          }

          const location = {
            zone: zoneIdx !== -1 ? String(row[zoneIdx] || '').trim() : '',
            rackNo: rackIdx !== -1 ? String(row[rackIdx] || '').trim() : '',
            shelfNo: shelfIdx !== -1 ? String(row[shelfIdx] || '').trim() : '',
            boxNo: boxIdx !== -1 ? String(row[boxIdx] || '').trim() : '',
            addressNotes: addrNotesIdx !== -1 ? String(row[addrNotesIdx] || '').trim() : '',
          };

          let priceNum = 0;
          if (priceIdx !== -1 && row[priceIdx]) {
            const cleanPrice = String(row[priceIdx]).replace(/[^0-9.]/g, '');
            priceNum = parseFloat(cleanPrice) || 0;
          }

          const inspiration = inspIdx !== -1 ? String(row[inspIdx] || '').trim() : '';
          const usedInProduct = prodIdx !== -1 ? String(row[prodIdx] || '').trim() : '';
          const idealFor = idealIdx !== -1 && ['Men', 'Women', 'Unisex'].includes(String(row[idealIdx] || '').trim())
            ? String(row[idealIdx]).trim()
            : 'Unisex';

          const suitableFor = usesIdx !== -1 && row[usesIdx]
            ? String(row[usesIdx]).split(/[,•·/]+/).map((s) => s.trim()).filter(Boolean)
            : ['Perfume', 'Attar'];

          const profile = profIdx !== -1 ? String(row[profIdx] || 'French').trim() : 'French';
          const accords = accordsIdx !== -1 && row[accordsIdx]
            ? String(row[accordsIdx]).split(/[,•·/]+/).map((s) => s.trim()).filter(Boolean)
            : ['Woody', 'Amber'];

          const topNotes = topIdx !== -1 && row[topIdx]
            ? String(row[topIdx]).split(/[,•·/]+/).map((s) => s.trim()).filter(Boolean)
            : ['Bergamot'];
          const heartNotes = heartIdx !== -1 && row[heartIdx]
            ? String(row[heartIdx]).split(/[,•·/]+/).map((s) => s.trim()).filter(Boolean)
            : ['Rose'];
          const baseNotes = baseIdx !== -1 && row[baseIdx]
            ? String(row[baseIdx]).split(/[,•·/]+/).map((s) => s.trim()).filter(Boolean)
            : ['Musk'];

          const remarks = remarksIdx !== -1 ? String(row[remarksIdx] || '').trim() : '';
          const serialNo = serialIdx !== -1 && row[serialIdx]
            ? String(row[serialIdx]).trim()
            : `CNO-IMP-${Date.now().toString().slice(-4)}-${r}`;

          parsedRows.push({
            serialNo,
            supplierName,
            code,
            inspiration,
            usedInProduct,
            idealFor,
            suitableFor,
            packageCount,
            sampleQuantity,
            quantityUnit,
            boxesReceived,
            location,
            lifecycleStatus: 'AWAITING_TRIAL',
            price: priceNum,
            sampleDate: dateIdx !== -1 && row[dateIdx] ? String(row[dateIdx]).trim() : new Date().toISOString().slice(0, 10),
            expiryDate: expIdx !== -1 && row[expIdx] ? String(row[expIdx]).trim() : null,
            profile,
            accords,
            topNotes,
            heartNotes,
            baseNotes,
            remarks,
            importedAt: new Date().toISOString(),
          });
        }

        if (parsedRows.length === 0) {
          resolve({ success: false, error: 'No valid data rows found with Supplier Name and Code in the Excel file.' });
          return;
        }

        resolve({ success: true, count: parsedRows.length, rows: parsedRows });
      } catch (err) {
        resolve({ success: false, error: `Failed to parse Excel file: ${err.message}` });
      }
    };

    reader.onerror = () => {
      resolve({ success: false, error: 'Failed to read file from disk.' });
    };

    reader.readAsArrayBuffer(file);
  });
}

/**
 * Generate and download a branded PDF report for a single CNO Sample
 */
export function exportSingleCnoPdf(sample) {
  if (!sample) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const primaryGreen = [153, 194, 41]; // #99c229 brand green
  const darkSlate = [30, 41, 59];      // #1e293b
  const mutedSlate = [100, 116, 139];  // #64748b
  const lightBg = [248, 250, 252];

  // Header Banner
  doc.setFillColor(...darkSlate);
  doc.rect(0, 0, pageWidth, 32, 'F');

  // Accent Line in brand green
  doc.setFillColor(...primaryGreen);
  doc.rect(0, 32, pageWidth, 2.5, 'F');

  // Header Brand & Title
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('MOTIWALA PERFUMES', 15, 14);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(203, 213, 225);
  doc.text('Admin Rights · Chief Nose Officer (CNO) Evaluation Sheet', 15, 22);

  // Serial No Badge on Right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...primaryGreen);
  doc.text(sample.serialNo || 'CNO-SAMPLE', pageWidth - 15, 16, { align: 'right' });

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(203, 213, 225);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')}`, pageWidth - 15, 23, { align: 'right' });

  let y = 46;

  // Helper for section header
  function renderSectionHeader(title) {
    doc.setFillColor(...lightBg);
    doc.roundedRect(14, y, pageWidth - 28, 8, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...primaryGreen);
    doc.text(title.toUpperCase(), 18, y + 5.5);
    y += 12;
  }

  // Helper for 2-column key-value rows
  function renderFieldPair(label1, val1, label2, val2) {
    const col1X = 18;
    const col2X = pageWidth / 2 + 6;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...mutedSlate);
    doc.text(label1, col1X, y);
    if (label2) doc.text(label2, col2X, y);

    y += 4.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...darkSlate);
    doc.text(String(val1 || '—'), col1X, y);
    if (label2) doc.text(String(val2 || '—'), col2X, y);

    y += 8;
  }

  // 1. SAMPLE & SUPPLIER SECTION
  renderSectionHeader('01. Sample & Supplier Specification');
  renderFieldPair('Serial Number', sample.serialNo, 'Sample Date', formatDate(sample.sampleDate));
  renderFieldPair('Supplier Name', sample.supplierName, 'Supplier Batch / Code', sample.code);
  renderFieldPair('Fragrance Inspiration', sample.inspiration || 'Original Accord', 'Target Gender / Ideal For', sample.idealFor);
  renderFieldPair('Boxes Received', `${sample.boxesReceived ?? 1} Units / Vials`, 'Linked Store Product', sample.usedInProduct || 'Direct Formulation / Custom');

  const formatsStr = (sample.suitableFor && sample.suitableFor.length) ? sample.suitableFor.join('  •  ') : 'Perfume, Attar';
  renderFieldPair('Application Formats', formatsStr, 'Evaluation Status', sample.status || 'Under Review');

  y += 3;

  // 2. PROFILE & TECHNICAL EVALUATION SECTION
  renderSectionHeader('02. Scent Profile & Technical Longevity');
  renderFieldPair('Olfactory Profile', sample.profile || 'French', 'Ambient Temperature', sample.temperature || 'Ambient');
  renderFieldPair('Received Date', formatDate(sample.receivedDate), 'Received Time', sample.receivedTime || '—');
  renderFieldPair('Concentrate Longevity', sample.concentrateLongevity || '8h+', 'Spray Longevity', sample.sprayLongevity || '12h+');

  y += 3;

  // 3. REMARKS & OBSERVATIONS
  renderSectionHeader('03. Nose Remarks & Formulation Notes');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...darkSlate);

  const remarksText = sample.remarks || 'No detailed remarks recorded. Fragrance sample is under internal lab evaluation for projection, maceration, and scent curve stability.';
  const splitRemarks = doc.splitTextToSize(remarksText, pageWidth - 36);
  doc.text(splitRemarks, 18, y);
  y += splitRemarks.length * 5 + 10;

  // Sign-off section at bottom
  if (y > 250) {
    doc.addPage();
    y = 30;
  }
  doc.setDrawColor(226, 232, 240);
  doc.line(15, 268, pageWidth - 15, 268);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...mutedSlate);
  doc.text('Motiwala Perfumes · Confidential Internal Evaluation Sheet · Quality Assurance & Fragrance Atelier', 15, 274);
  doc.text('Evaluator Signature: _______________________', pageWidth - 15, 274, { align: 'right' });

  const cleanName = (sample.serialNo || 'CNO-Sample').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`${cleanName}_Evaluation_Sheet.pdf`);
}

