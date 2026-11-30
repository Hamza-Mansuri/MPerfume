import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FlaskConical,
  Sparkles,
  Check,
  RotateCcw,
  Save,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Search,
  ExternalLink,
  ChevronDown,
  Calendar,
  Layers,
  FileCheck,
  PlusCircle,
  Plus,
  X,
  Building2,
  Tag,
  Coins,
  Columns2,
  Zap,
  Droplets,
  Wind,
  Home,
  Flame,
  Sparkle,
  PackageCheck,
  Boxes,
  Compass,
  Eye,
  Edit2,
  Trash2,
  ChevronRight,
  ListOrdered,
} from 'lucide-react';
import {
  getNextCnoSerial,
  getCnoProductSuggestions,
  getFragranceIntelligenceSuggestions,
  createCnoSample,
} from '../../lib/api.js';
import { demoProducts } from '../../data/products.js';
import { globalFragrances } from '../../data/globalFragrances.js';
import ArSelect from '../../components/ar/ArSelect.jsx';
import ArDatePicker from '../../components/ar/ArDatePicker.jsx';
import IntelligentScentMatcher from '../../components/ar/IntelligentScentMatcher.jsx';
import { adoptInspirationIntoState } from '../../utils/fragranceAdoption.js';

const APPLICATION_OPTIONS = [
  { id: 'Perfume', label: 'Perfume (EDP/EDT)', icon: Sparkles },
  { id: 'Attar', label: 'Attar (Pure Oil)', icon: Droplets },
  { id: 'Deo', label: 'Deo (Body Spray)', icon: Wind },
  { id: 'Room Freshener (R/F)', label: 'Room Freshener (R/F)', icon: Home },
  { id: 'Bakhoor', label: 'Bakhoor (Incense)', icon: Flame },
  { id: 'Cosmetics (Cos)', label: 'Cosmetics (Cos)', icon: Sparkle },
];

const QUICK_ACCORDS = [
  'Woody',
  'Amber',
  'Warm Spicy',
  'Fresh Spicy',
  'Floral',
  'Citrus',
  'Musky',
  'Aromatic',
  'Sweet',
  'Gourmand',
  'Smoky',
  'Leather',
  'Oud',
  'Balsamic',
  'Powdery',
];

const ACCORD_COLORS = {
  woody: { bg: '#fef3c7', text: '#78350f', border: '#fde68a' },
  amber: { bg: '#fef3c7', text: '#d97706', border: '#fcd34d' },
  floral: { bg: '#fce7f3', text: '#be185d', border: '#fbcfe8' },
  rose: { bg: '#ffe4e6', text: '#e11d48', border: '#fecdd3' },
  citrus: { bg: '#ecfccb', text: '#65a30d', border: '#d9f99d' },
  spicy: { bg: '#ffedd5', text: '#c2410c', border: '#fed7aa' },
  warm: { bg: '#ffedd5', text: '#c2410c', border: '#fed7aa' },
  musky: { bg: '#f1f5f9', text: '#475569', border: '#e2e8f0' },
  fresh: { bg: '#e0f2fe', text: '#0284c7', border: '#bae6fd' },
  aquatic: { bg: '#e0f2fe', text: '#0284c7', border: '#bae6fd' },
  sweet: { bg: '#f3e8ff', text: '#7e22ce', border: '#e9d5ff' },
  gourmand: { bg: '#fef9c3', text: '#854d0e', border: '#fde047' },
  leather: { bg: '#fef3c7', text: '#713f12', border: '#fde68a' },
  oud: { bg: '#e7e5e4', text: '#1c1917', border: '#d6d3d1' },
  aromatic: { bg: '#ecfdf5', text: '#047857', border: '#a7f3d0' },
  smoky: { bg: '#f1f5f9', text: '#334155', border: '#cbd5e1' },
};

function getAccordStyle(accordName = '') {
  const lower = String(accordName || '').toLowerCase();
  for (const [key, val] of Object.entries(ACCORD_COLORS)) {
    if (lower.includes(key)) return val;
  }
  return { bg: '#f1f5f9', text: '#334155', border: '#cbd5e1' };
}

const DRAFT_KEY = 'motiwala_stock_add_active_draft_v4';
const STAGED_KEY = 'motiwala_stock_staged_batch_v4';

export default function AddStockPage() {
  const navigate = useNavigate();

  // Multi-Form Staged Batch Queue State
  const [stagedFormulations, setStagedFormulations] = useState(() => {
    try {
      const saved = localStorage.getItem(STAGED_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Current Editing Staged Item ID (if user is editing a staged formulation in place)
  const [editingStageId, setEditingStageId] = useState(null);

  // Staged Item Preview Modal State
  const [previewItem, setPreviewItem] = useState(null);

  // Active Form State
  const [serialNo, setSerialNo] = useState('');
  const [sampleDate, setSampleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [supplierName, setSupplierName] = useState('');
  const [code, setCode] = useState('');
  const [inspiration, setInspiration] = useState('');
  const [idealFor, setIdealFor] = useState('Unisex');
  const [suitableFor, setSuitableFor] = useState(['Perfume', 'Attar']);
  const [boxesReceived, setBoxesReceived] = useState('1'); // string state allows clean backspace deletion
  const [packageCount, setPackageCount] = useState('1'); // Stage 1 package count (in sync with boxesReceived)
  const [sampleQuantity, setSampleQuantity] = useState('0'); // Stage 1 sample quantity
  const [quantityUnit, setQuantityUnit] = useState('ml'); // 'ml' | 'g'
  const [price, setPrice] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [expiryUserOverridden, setExpiryUserOverridden] = useState(false);
  const [usedInProduct, setUsedInProduct] = useState('');

  // Structured physical warehouse location (saved to MongoDB CnoSample.location)
  const [locZone, setLocZone] = useState('');
  const [locRackNo, setLocRackNo] = useState('');
  const [locShelfNo, setLocShelfNo] = useState('');
  const [locBoxNo, setLocBoxNo] = useState('');
  const [locAddressNotes, setLocAddressNotes] = useState('');

  // Olfactory Pyramid & Accords State (Fragrantica Aligned)
  const [topNotes, setTopNotes] = useState(['Bergamot', 'Rose']);
  const [heartNotes, setHeartNotes] = useState(['Jasmine', 'Cardamom']);
  const [baseNotes, setBaseNotes] = useState(['Oud (Agarwood)', 'White Musk', 'Amber']);
  const [mainAccords, setMainAccords] = useState(['Woody', 'Amber', 'Warm Spicy']);
  const [customAccordInput, setCustomAccordInput] = useState('');
  const [newTopInput, setNewTopInput] = useState('');
  const [newHeartInput, setNewHeartInput] = useState('');
  const [newBaseInput, setNewBaseInput] = useState('');

  // Split Screen with AI Matcher (false by default for spacious full-width form)
  const [showSplitMatcher, setShowSplitMatcher] = useState(false);

  // Draft restored status & Toast message
  const [draftRestored, setDraftRestored] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  // Add Next Stock Modal State
  const [showAddNextModal, setShowAddNextModal] = useState(false);
  const [addNextMode, setAddNextMode] = useState('same'); // 'same' | 'different'
  const [modalError, setModalError] = useState('');

  // Product & Fragrance Intelligence suggestions state for Used In Product
  const [suggestions, setSuggestions] = useState([]);
  const [intelMeta, setIntelMeta] = useState(null);
  const [selectedFragranceId, setSelectedFragranceId] = useState(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);

  // Status & submission state
  const [loading, setLoading] = useState(false);
  const [batchSaving, setBatchSaving] = useState(false);
  const [batchSuccessSummary, setBatchSuccessSummary] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Mobile split view tab ('form' or 'matcher')
  const [mobileTab, setMobileTab] = useState('form');

  const triggerToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4000);
  };

  // Auto-persist staged formulations queue to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STAGED_KEY, JSON.stringify(stagedFormulations));
    } catch (e) {
      console.warn('Failed to save staged formulations:', e);
    }
  }, [stagedFormulations]);

  // Restore active draft or load initial sequential serial on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) {
        const d = JSON.parse(saved);
        if (d.serialNo) setSerialNo(d.serialNo);
        if (d.sampleDate) setSampleDate(d.sampleDate);
        if (d.supplierName) setSupplierName(d.supplierName);
        if (d.code) setCode(d.code);
        if (d.inspiration) setInspiration(d.inspiration);
        if (d.idealFor) setIdealFor(d.idealFor);
        if (Array.isArray(d.suitableFor)) setSuitableFor(d.suitableFor);
        if (d.boxesReceived !== undefined) {
          setBoxesReceived(String(d.boxesReceived));
          setPackageCount(String(d.boxesReceived));
        }
        if (d.packageCount !== undefined) {
          setPackageCount(String(d.packageCount));
          setBoxesReceived(String(d.packageCount));
        }
        if (d.sampleQuantity !== undefined) setSampleQuantity(String(d.sampleQuantity));
        if (d.quantityUnit && ['ml', 'g'].includes(d.quantityUnit)) setQuantityUnit(d.quantityUnit);
        if (d.location) {
          if (d.location.zone) setLocZone(d.location.zone);
          if (d.location.rackNo) setLocRackNo(d.location.rackNo);
          if (d.location.shelfNo) setLocShelfNo(d.location.shelfNo);
          if (d.location.boxNo) setLocBoxNo(d.location.boxNo);
          if (d.location.addressNotes) setLocAddressNotes(d.location.addressNotes);
        }
        if (d.expiryUserOverridden) setExpiryUserOverridden(true);
        if (d.price !== undefined) setPrice(d.price);
        if (d.expiryDate) setExpiryDate(d.expiryDate);
        if (d.usedInProduct) setUsedInProduct(d.usedInProduct);
        if (Array.isArray(d.topNotes)) setTopNotes(d.topNotes);
        if (Array.isArray(d.heartNotes)) setHeartNotes(d.heartNotes);
        if (Array.isArray(d.baseNotes)) setBaseNotes(d.baseNotes);
        if (Array.isArray(d.mainAccords)) setMainAccords(d.mainAccords);
        setDraftRestored(true);
        return;
      }
    } catch (e) {
      console.warn('Failed restoring draft', e);
    }
    loadNextSerialFromDatabaseOrStaged();
  }, []);

  // Compute next parent serial (reuse batch parent serial if items are already staged)
  const loadNextSerialFromDatabaseOrStaged = async (forceFresh = false) => {
    const activeQueue = forceFresh ? [] : stagedFormulations;
    if (activeQueue.length > 0) {
      const parentBase = (
        activeQueue[0].parentCnoId ||
        String(activeQueue[0].serialNo || '').replace(/-F\d+$/i, '')
      ).trim();
      if (parentBase) {
        setSerialNo(parentBase);
        return;
      }
    }
    try {
      const nextDb = await getNextCnoSerial();
      setSerialNo(nextDb);
    } catch {
      const year = new Date().getFullYear();
      setSerialNo(`CNO-${year}-0001`);
    }
  };

  // Auto-calculate +3 years expiry preview when sampleDate changes (unless user explicitly overrode it)
  useEffect(() => {
    if (sampleDate && !expiryUserOverridden) {
      const d = new Date(sampleDate);
      if (!isNaN(d.getTime())) {
        d.setFullYear(d.getFullYear() + 3);
        setExpiryDate(d.toISOString().slice(0, 10));
      }
    }
  }, [sampleDate, expiryUserOverridden]);

  // Auto-persist active form draft to localStorage
  useEffect(() => {
    if (
      supplierName ||
      code ||
      inspiration ||
      price ||
      expiryDate ||
      usedInProduct ||
      locZone ||
      locRackNo ||
      locShelfNo ||
      locBoxNo ||
      locAddressNotes ||
      (sampleQuantity && sampleQuantity !== '0')
    ) {
      try {
        const draft = {
          serialNo,
          sampleDate,
          supplierName,
          code,
          inspiration,
          idealFor,
          suitableFor,
          packageCount: Math.max(0, parseInt(packageCount, 10) || 1),
          sampleQuantity: Math.max(0, parseFloat(sampleQuantity) || 0),
          quantityUnit,
          boxesReceived,
          price,
          expiryDate,
          expiryUserOverridden,
          usedInProduct,
          location: {
            zone: locZone.trim(),
            rackNo: locRackNo.trim(),
            shelfNo: locShelfNo.trim(),
            boxNo: locBoxNo.trim(),
            addressNotes: locAddressNotes.trim(),
          },
          lifecycleStatus: 'AWAITING_TRIAL',
          topNotes,
          heartNotes,
          baseNotes,
          mainAccords,
        };
        localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      } catch (e) {
        console.warn('Draft auto-save failed', e);
      }
    }
  }, [
    serialNo,
    sampleDate,
    supplierName,
    code,
    inspiration,
    idealFor,
    suitableFor,
    boxesReceived,
    packageCount,
    sampleQuantity,
    quantityUnit,
    price,
    expiryDate,
    expiryUserOverridden,
    usedInProduct,
    locZone,
    locRackNo,
    locShelfNo,
    locBoxNo,
    locAddressNotes,
    topNotes,
    heartNotes,
    baseNotes,
    mainAccords,
  ]);

  // Quick helper to calculate expiry date by years
  const handleQuickExpiry = (years) => {
    setExpiryUserOverridden(true);
    const base = sampleDate ? new Date(sampleDate) : new Date();
    base.setFullYear(base.getFullYear() + years);
    setExpiryDate(base.toISOString().slice(0, 10));
  };

  // Clear draft
  const handleClearDraft = () => {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {}
    setDraftRestored(false);
    handleResetActiveForm();
  };

  // Load Fragrance Intelligence & catalog product suggestions when user types in 'usedInProduct'
  useEffect(() => {
    const query = usedInProduct;
    if (!query || query.trim().length < 2) {
      setSuggestions([]);
      setIntelMeta(null);
      return;
    }
    const timer = setTimeout(async () => {
      setLoadingSuggestions(true);
      const [res, intelRes] = await Promise.all([
        getCnoProductSuggestions(query),
        getFragranceIntelligenceSuggestions(query),
      ]);
      setSuggestions(res);
      setIntelMeta(intelRes);
      setLoadingSuggestions(false);
    }, 250);
    return () => clearTimeout(timer);
  }, [usedInProduct]);

  const toggleSuitable = (formatId) => {
    setSuitableFor((prev) =>
      prev.includes(formatId) ? prev.filter((item) => item !== formatId) : [...prev, formatId]
    );
  };

  const handleSelectIntelligenceSuggestion = (intel) => {
    setUsedInProduct(intel.displayName);
    setSelectedFragranceId(intel._id);
    setShowSuggestions(false);
    if (intel.notes) {
      if (Array.isArray(intel.notes.top) && intel.notes.top.length > 0) setTopNotes(intel.notes.top);
      if (Array.isArray(intel.notes.heart) && intel.notes.heart.length > 0) setHeartNotes(intel.notes.heart);
      if (Array.isArray(intel.notes.base) && intel.notes.base.length > 0) setBaseNotes(intel.notes.base);
    }
    if (Array.isArray(intel.accords) && intel.accords.length > 0) {
      setMainAccords(intel.accords);
    }
    triggerToast(`🧪 Linked Fragrance Intelligence "${intel.displayName}" (${intel.internalCode || intel.sourceType})!`);
  };

  const handleSelectSuggestion = (prod) => {
    setUsedInProduct(prod.name);
    setSelectedFragranceId(null);
    setShowSuggestions(false);
    // Auto-fill accords and notes from matched catalog product
    if (prod.notes && prod.notes.length > 0) {
      const allNotes = prod.notes;
      setTopNotes(allNotes.slice(0, 1));
      setHeartNotes(allNotes.slice(1, 2));
      setBaseNotes(allNotes.slice(2));
    }
    if (prod.family) {
      const accs = prod.family.split(/[\s•·+&,]+/).map((s) => s.trim()).filter(Boolean);
      if (accs.length > 0) setMainAccords(accs);
    }
    triggerToast(`✨ Synced olfactory profile & notes with Motiwala "${prod.name}"!`);
  };

  // Automated Olfactory Pyramid & Accords Auto-fill
  const handleAutoFillPyramidAndAccords = () => {
    let matchedProduct = null;
    if (usedInProduct) {
      matchedProduct = demoProducts.find(
        (p) =>
          p.name.toLowerCase() === usedInProduct.toLowerCase() ||
          usedInProduct.toLowerCase().includes(p.name.toLowerCase()) ||
          p.slug.toLowerCase() === usedInProduct.toLowerCase()
      );
    }

    let matchedGlobal = null;
    if (inspiration) {
      matchedGlobal = globalFragrances.find(
        (g) =>
          g.name.toLowerCase() === inspiration.toLowerCase() ||
          inspiration.toLowerCase().includes(g.name.toLowerCase()) ||
          g.id.toLowerCase() === inspiration.toLowerCase()
      );
    }

    if (matchedGlobal) {
      if (matchedGlobal.topNotes && matchedGlobal.topNotes.length > 0) setTopNotes(matchedGlobal.topNotes);
      if (matchedGlobal.heartNotes && matchedGlobal.heartNotes.length > 0) setHeartNotes(matchedGlobal.heartNotes);
      if (matchedGlobal.baseNotes && matchedGlobal.baseNotes.length > 0) setBaseNotes(matchedGlobal.baseNotes);
      if (matchedGlobal.family) {
        const accs = matchedGlobal.family.split(/[\s•·+&,]+/).map((s) => s.trim()).filter(Boolean);
        if (accs.length > 0) setMainAccords(accs);
      }
      if (matchedGlobal.gender) setIdealFor(matchedGlobal.gender);
      triggerToast(`⚡ Auto-filled Olfactory Pyramid & Accords from "${matchedGlobal.name} (${matchedGlobal.house})"!`);
      return;
    }

    if (matchedProduct) {
      if (matchedProduct.notes && matchedProduct.notes.length > 0) {
        const allNotes = matchedProduct.notes;
        if (allNotes.length === 1) {
          setTopNotes([allNotes[0]]);
          setHeartNotes([allNotes[0]]);
          setBaseNotes([allNotes[0]]);
        } else if (allNotes.length === 2) {
          setTopNotes([allNotes[0]]);
          setHeartNotes([allNotes[0]]);
          setBaseNotes([allNotes[1]]);
        } else if (allNotes.length === 3) {
          setTopNotes([allNotes[0]]);
          setHeartNotes([allNotes[1]]);
          setBaseNotes([allNotes[2]]);
        } else {
          setTopNotes(allNotes.slice(0, 1));
          setHeartNotes(allNotes.slice(1, 2));
          setBaseNotes(allNotes.slice(2));
        }
      }
      if (matchedProduct.family) {
        const accs = matchedProduct.family.split(/[\s•·+&,]+/).map((s) => s.trim()).filter(Boolean);
        if (accs.length > 0) setMainAccords(accs);
      }
      triggerToast(`⚡ Auto-filled notes & accords from Motiwala "${matchedProduct.name}"!`);
      return;
    }

    setMainAccords(['Woody', 'Amber', 'Warm Spicy', 'Musky']);
    triggerToast(`⚡ Populated standard haute accords template.`);
  };

  // Adopt Inspiration callback from IntelligentScentMatcher (deduplicated merge, preserves active form data)
  const handleAdoptInspiration = (item) => {
    const merged = adoptInspirationIntoState(
      {
        inspiration,
        topNotes,
        heartNotes,
        baseNotes,
        mainAccords,
        idealFor,
      },
      item
    );

    if (typeof item === 'string') {
      setInspiration(merged.inspiration);
      triggerToast(`Adopted "${item}" as inspiration!`);
    } else if (item && typeof item === 'object') {
      if (merged.inspiration) setInspiration(merged.inspiration);
      setTopNotes(merged.topNotes);
      setHeartNotes(merged.heartNotes);
      setBaseNotes(merged.baseNotes);
      setMainAccords(merged.mainAccords);
      if (merged.idealFor) setIdealFor(merged.idealFor);
      triggerToast(`✨ Adopted "${item.rawName || item.name}" with Olfactory Pyramid & Accords!`);
    }
    setMobileTab('form');
  };

  // Use in Form callback from IntelligentScentMatcher
  const handleApplyUsedInProduct = (item) => {
    if (typeof item === 'string') {
      setUsedInProduct(item);
      triggerToast(`Applied "${item}" to Used In Product!`);
    } else if (item && typeof item === 'object') {
      if (item.name) setUsedInProduct(item.name);
      if (item.notes && item.notes.length > 0) {
        const allNotes = item.notes;
        setTopNotes(allNotes.slice(0, 1));
        setHeartNotes(allNotes.slice(1, 2));
        setBaseNotes(allNotes.slice(2));
      }
      if (item.family) {
        const accs = item.family.split(/[\s•·+&,]+/).map((s) => s.trim()).filter(Boolean);
        if (accs.length > 0) setMainAccords(accs);
      }
      triggerToast(`✨ Applied "${item.productName || item.name}" & synced accords!`);
    }
    setMobileTab('form');
  };

  // Note tag helpers
  const addNoteTag = (setter, val, currentList) => {
    const trimmed = (val || '').trim();
    if (!trimmed) return;
    if (!currentList.some((n) => n.toLowerCase() === trimmed.toLowerCase())) {
      setter([...currentList, trimmed]);
    }
  };

  const removeNoteTag = (setter, valToRemove, currentList) => {
    setter(currentList.filter((n) => n !== valToRemove));
  };

  const addAccordTag = (val) => {
    const trimmed = (val || '').trim();
    if (!trimmed) return;
    if (!mainAccords.some((a) => a.toLowerCase() === trimmed.toLowerCase())) {
      setMainAccords([...mainAccords, trimmed]);
    }
    setCustomAccordInput('');
  };

  const removeAccordTag = (valToRemove) => {
    setMainAccords(mainAccords.filter((a) => a !== valToRemove));
  };

  const handleResetActiveForm = (forceFreshSerial = false) => {
    loadNextSerialFromDatabaseOrStaged(forceFreshSerial === true);
    setSampleDate(new Date().toISOString().slice(0, 10));
    setSupplierName('');
    setCode('');
    setInspiration('');
    setIdealFor('Unisex');
    setSuitableFor(['Perfume', 'Attar']);
    setBoxesReceived('1');
    setPackageCount('1');
    setSampleQuantity('0');
    setQuantityUnit('ml');
    setLocZone('');
    setLocRackNo('');
    setLocShelfNo('');
    setLocBoxNo('');
    setLocAddressNotes('');
    setExpiryUserOverridden(false);
    setPrice('');
    setExpiryDate('');
    setUsedInProduct('');
    setTopNotes(['Bergamot', 'Rose']);
    setHeartNotes(['Jasmine', 'Cardamom']);
    setBaseNotes(['Oud (Agarwood)', 'White Musk', 'Amber']);
    setMainAccords(['Woody', 'Amber', 'Warm Spicy']);
    setEditingStageId(null);
    setErrorMsg('');
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {}
    setDraftRestored(false);
  };

  // =========================================================================
  // STAGING WORKFLOW: STAGE ACTIVE FORM & OPEN NEXT FORM (WITHOUT PREMATURE SAVE)
  // =========================================================================

  const handleStageOrUpdateButton = () => {
    setErrorMsg('');
    if (!supplierName.trim()) {
      setErrorMsg('Please enter Supplier Name.');
      return;
    }

    if (editingStageId) {
      // Direct update of the staged formulation without ANY popup!
      const parsedBoxes = Math.max(0, parseInt(packageCount, 10) || parseInt(boxesReceived, 10) || 1);
      const parsedQuantity = Math.max(0, parseFloat(sampleQuantity) || 0);
      const parsedPrice = price ? Number(price) : 0;
      const updatedItem = {
        stageId: editingStageId,
        serialNo: serialNo.trim(),
        sampleDate,
        supplierName: supplierName.trim(),
        code: code.trim(),
        inspiration: inspiration.trim(),
        idealFor,
        suitableFor: [...suitableFor],
        packageCount: parsedBoxes,
        sampleQuantity: parsedQuantity,
        quantityUnit,
        boxesReceived: parsedBoxes,
        location: {
          zone: locZone.trim(),
          rackNo: locRackNo.trim(),
          shelfNo: locShelfNo.trim(),
          boxNo: locBoxNo.trim(),
          addressNotes: locAddressNotes.trim(),
        },
        lifecycleStatus: 'AWAITING_TRIAL',
        price: parsedPrice,
        expiryDate: expiryDate ? expiryDate : null,
        usedInProduct: usedInProduct.trim(),
        fragranceIntelligenceId: selectedFragranceId || null,
        profile: (mainAccords && mainAccords.length > 0) ? mainAccords.slice(0, 2).join(' • ') : 'French',
        topNotes: [...topNotes],
        heartNotes: [...heartNotes],
        baseNotes: [...baseNotes],
        accords: [...mainAccords],
        stagedAt: new Date().toISOString(),
      };

      setStagedFormulations((prev) =>
        prev.map((item) => (item.stageId === editingStageId ? updatedItem : item))
      );
      setEditingStageId(null);
      handleResetActiveForm();
      triggerToast(`✓ Updated Formulation #${updatedItem.serialNo} successfully!`);
      return;
    }

    // New stage: open modal to configure Same / Different supplier
    setModalError('');
    setShowAddNextModal(true);
  };

  const handleConfirmStageAndOpenNext = () => {
    const parsedBoxes = Math.max(0, parseInt(packageCount, 10) || parseInt(boxesReceived, 10) || 1);
    const parsedQuantity = Math.max(0, parseFloat(sampleQuantity) || 0);
    const parsedPrice = price ? Number(price) : 0;

    const parentBaseSerial = (
      stagedFormulations[0]?.parentCnoId ||
      String(serialNo || '').replace(/-F\d+$/i, '')
    ).trim();
    const formNumber = stagedFormulations.length + 1;
    const childFormulationId = `${parentBaseSerial}-F${String(formNumber).padStart(2, '0')}`;

    const stagedItem = {
      stageId: editingStageId || `stage_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      formulationId: childFormulationId,
      formulationNumber: formNumber,
      parentCnoId: parentBaseSerial,
      serialNo: childFormulationId,
      sampleDate,
      supplierName: supplierName.trim(),
      code: code.trim(),
      inspiration: inspiration.trim(),
      idealFor,
      suitableFor: [...suitableFor],
      packageCount: parsedBoxes,
      sampleQuantity: parsedQuantity,
      quantityUnit,
      boxesReceived: parsedBoxes,
      location: {
        zone: locZone.trim(),
        rackNo: locRackNo.trim(),
        shelfNo: locShelfNo.trim(),
        boxNo: locBoxNo.trim(),
        addressNotes: locAddressNotes.trim(),
      },
      lifecycleStatus: 'AWAITING_TRIAL',
      price: parsedPrice,
      expiryDate: expiryDate ? expiryDate : null,
      usedInProduct: usedInProduct.trim(),
      fragranceIntelligenceId: selectedFragranceId || null,
      profile: (mainAccords && mainAccords.length > 0) ? mainAccords.slice(0, 2).join(' • ') : 'French',
      topNotes: [...topNotes],
      heartNotes: [...heartNotes],
      baseNotes: [...baseNotes],
      accords: [...mainAccords],
      stagedAt: new Date().toISOString(),
    };

    // Add new staged item
    setStagedFormulations((prev) => [...prev, stagedItem]);
    triggerToast(`📦 Staged Formulation ${childFormulationId}${stagedItem.code ? ` (Code ${stagedItem.code})` : ''} into batch ${parentBaseSerial}!`);

    // Keep the shared parent batch serial (child formulation will become -F02, -F03, ...)
    setSerialNo(parentBaseSerial);

    if (addNextMode === 'same') {
      // Keep supplier, dates, location
      setCode('');
      setInspiration('');
      setUsedInProduct('');
      setSelectedFragranceId(null);
      setPrice('');
      setPackageCount('1');
      setBoxesReceived('1');
      setSampleQuantity('0');
      setTopNotes(['Bergamot']);
      setHeartNotes(['Rose']);
      setBaseNotes(['Musk']);
      setMainAccords(['Woody', 'Amber']);
    } else {
      // Different supplier: reset supplier and all product fields
      setSupplierName('');
      setCode('');
      setInspiration('');
      setUsedInProduct('');
      setSelectedFragranceId(null);
      setPrice('');
      setPackageCount('1');
      setBoxesReceived('1');
      setSampleQuantity('0');
      setLocZone('');
      setLocRackNo('');
      setLocShelfNo('');
      setLocBoxNo('');
      setLocAddressNotes('');
      setTopNotes(['Bergamot']);
      setHeartNotes(['Rose']);
      setBaseNotes(['Musk']);
      setMainAccords(['Woody', 'Amber']);
    }

    setEditingStageId(null);
    setShowAddNextModal(false);
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {}
  };

  // Restore a staged formulation back into active form for editing
  const handleEditStagedItem = (item) => {
    setEditingStageId(item.stageId);
    setSerialNo(item.serialNo || '');
    setSampleDate(item.sampleDate || new Date().toISOString().slice(0, 10));
    setSupplierName(item.supplierName || '');
    setCode(item.code || '');
    setInspiration(item.inspiration || '');
    setIdealFor(item.idealFor || 'Unisex');
    setSuitableFor(Array.isArray(item.suitableFor) ? item.suitableFor : ['Perfume', 'Attar']);
    setPackageCount(String(item.packageCount || item.boxesReceived || 1));
    setBoxesReceived(String(item.boxesReceived || item.packageCount || 1));
    setSampleQuantity(String(item.sampleQuantity || 0));
    setQuantityUnit(item.quantityUnit || 'ml');
    if (item.location) {
      setLocZone(item.location.zone || '');
      setLocRackNo(item.location.rackNo || '');
      setLocShelfNo(item.location.shelfNo || '');
      setLocBoxNo(item.location.boxNo || '');
      setLocAddressNotes(item.location.addressNotes || '');
    } else {
      setLocZone('');
      setLocRackNo('');
      setLocShelfNo('');
      setLocBoxNo('');
      setLocAddressNotes('');
    }
    setPrice(item.price ? String(item.price) : '');
    setExpiryDate(item.expiryDate ? item.expiryDate.slice(0, 10) : '');
    setUsedInProduct(item.usedInProduct || '');
    setSelectedFragranceId(item.fragranceIntelligenceId || null);
    setTopNotes(Array.isArray(item.topNotes) ? item.topNotes : ['Bergamot']);
    setHeartNotes(Array.isArray(item.heartNotes) ? item.heartNotes : ['Rose']);
    setBaseNotes(Array.isArray(item.baseNotes) ? item.baseNotes : ['Musk']);
    setMainAccords(Array.isArray(item.accords) ? item.accords : ['Woody', 'Amber']);

    // Scroll to the active form smoothly
    const formElem = document.getElementById('active-form-anchor');
    if (formElem) formElem.scrollIntoView({ behavior: 'smooth' });

    triggerToast(`✏️ Loaded formulation #${item.serialNo} into editor.`);
  };

  // Remove item from staged queue
  const handleRemoveStagedItem = (stageId, sNo) => {
    setStagedFormulations((prev) => prev.filter((item) => item.stageId !== stageId));
    if (editingStageId === stageId) setEditingStageId(null);
    triggerToast(`🗑️ Removed formulation #${sNo} from batch queue.`);
  };

  // Clear all staged formulations
  const handleClearAllStaged = () => {
    if (window.confirm('Are you sure you want to discard all staged formulations in this batch?')) {
      setStagedFormulations([]);
      try {
        localStorage.removeItem(STAGED_KEY);
      } catch {}
      setEditingStageId(null);
      triggerToast('Cleared all staged batch items.');
    }
  };

  // Batch calculations
  const batchMetrics = useMemo(() => {
    let units = 0;
    let valuation = 0;
    stagedFormulations.forEach((item) => {
      const u = item.packageCount || item.boxesReceived || 1;
      const p = item.price || 0;
      units += u;
      valuation += u * p;
    });

    // Check if active form also has valid data ready to be saved
    const isActiveValid = Boolean(supplierName.trim());
    if (isActiveValid && !editingStageId) {
      const activeUnits = Math.max(0, parseInt(packageCount, 10) || parseInt(boxesReceived, 10) || 1);
      const activePrice = price ? Number(price) : 0;
      units += activeUnits;
      valuation += activeUnits * activePrice;
    }

    return {
      totalCount: stagedFormulations.length + (isActiveValid && !editingStageId ? 1 : 0),
      stagedCount: stagedFormulations.length,
      isActiveValid: isActiveValid && !editingStageId,
      totalUnits: units,
      totalValuation: valuation,
    };
  }, [stagedFormulations, supplierName, code, packageCount, boxesReceived, price, editingStageId]);

  // =========================================================================
  // MASTER BATCH SAVE: COMMIT ALL STAGED FORMULATIONS AS ONE UNIFIED BATCH RECORD
  // =========================================================================

  const handleSaveAllBatchFormulations = async () => {
    setErrorMsg('');
    setBatchSuccessSummary(null);

    // Build the list of formulations to commit
    const queueToSave = [...stagedFormulations];

    // If active form has valid inputs and is not already a staged item being edited, include it
    if (supplierName.trim() && !editingStageId) {
      const parsedPackages = Math.max(0, parseInt(packageCount, 10) || parseInt(boxesReceived, 10) || 1);
      const parsedQuantity = Math.max(0, parseFloat(sampleQuantity) || 0);
      const activePayload = {
        stageId: `stage_${Date.now()}`,
        serialNo: serialNo.trim(),
        sampleDate,
        supplierName: supplierName.trim(),
        code: code.trim(),
        inspiration: inspiration.trim(),
        idealFor,
        suitableFor: [...suitableFor],
        packageCount: parsedPackages,
        sampleQuantity: parsedQuantity,
        quantityUnit,
        boxesReceived: parsedPackages,
        location: {
          zone: locZone.trim(),
          rackNo: locRackNo.trim(),
          shelfNo: locShelfNo.trim(),
          boxNo: locBoxNo.trim(),
          addressNotes: locAddressNotes.trim(),
        },
        lifecycleStatus: 'AWAITING_TRIAL',
        price: price ? Number(price) : 0,
        expiryDate: expiryDate ? expiryDate : null,
        usedInProduct: usedInProduct.trim(),
        fragranceIntelligenceId: selectedFragranceId || null,
        profile: (mainAccords && mainAccords.length > 0) ? mainAccords.slice(0, 2).join(' • ') : 'French',
        topNotes: [...topNotes],
        heartNotes: [...heartNotes],
        baseNotes: [...baseNotes],
        accords: [...mainAccords],
      };
      queueToSave.push(activePayload);
    }

    if (queueToSave.length === 0) {
      setErrorMsg('No formulations to save. Please fill out the form or stage formulations first.');
      return;
    }

    setBatchSaving(true);

    try {
      // Consolidate all formulations into ONE UNIFIED BATCH RECORD!
      const rawFirstSerial = queueToSave[0]?.parentCnoId || queueToSave[0]?.serialNo || serialNo || `CNO-${new Date().getFullYear()}-0001`;
      const masterSerial = String(rawFirstSerial).replace(/-F\d+$/i, '').trim();
      const batchId = `BATCH-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;
      const totalUnits = queueToSave.reduce((sum, it) => sum + (it.packageCount || it.boxesReceived || 1), 0);
      const totalValuation = queueToSave.reduce((sum, it) => sum + ((it.packageCount || it.boxesReceived || 1) * (it.price || 0)), 0);
      const totalQuantity = queueToSave.reduce((sum, it) => sum + (it.sampleQuantity || 0), 0);

      const inspirationsList = Array.from(new Set(queueToSave.map((it) => it.inspiration).filter(Boolean)));
      const productsList = Array.from(new Set(queueToSave.map((it) => it.usedInProduct).filter(Boolean)));
      const suppliersList = Array.from(new Set(queueToSave.map((it) => it.supplierName).filter(Boolean)));

      const summaryInspiration = inspirationsList.length > 0
        ? `${queueToSave.length} Formulation${queueToSave.length > 1 ? 's' : ''}: ${inspirationsList.slice(0, 3).join(', ')}${inspirationsList.length > 3 ? '...' : ''}`
        : `${queueToSave.length} Formulation${queueToSave.length > 1 ? 's' : ''} Evaluation`;

      const summaryUsedInProduct = productsList.length > 0
        ? productsList.slice(0, 3).join(', ')
        : 'Internal Formulations';

      const consolidatedBatch = {
        serialNo: masterSerial,
        batchId,
        sampleDate: queueToSave[0]?.sampleDate ? new Date(queueToSave[0].sampleDate) : new Date(),
        supplierName: suppliersList.join(', ') || queueToSave[0]?.supplierName || 'Supplier',
        code: queueToSave.map((it) => it.code).filter(Boolean).join(', '),
        inspiration: summaryInspiration,
        usedInProduct: summaryUsedInProduct,
        idealFor: queueToSave[0]?.idealFor || 'Unisex',
        suitableFor: Array.from(new Set(queueToSave.flatMap((it) => it.suitableFor || []))),
        packageCount: totalUnits,
        sampleQuantity: totalQuantity,
        quantityUnit: queueToSave[0]?.quantityUnit || quantityUnit || 'ml',
        boxesReceived: totalUnits,
        location: queueToSave[0]?.location || {
          zone: locZone.trim(),
          rackNo: locRackNo.trim(),
          shelfNo: locShelfNo.trim(),
          boxNo: locBoxNo.trim(),
          addressNotes: locAddressNotes.trim(),
        },
        lifecycleStatus: 'AWAITING_TRIAL',
        batchLifecycleStatus: 'RECEIVED',
        price: queueToSave[0]?.price || 0,
        expiryDate: queueToSave[0]?.expiryDate || (expiryDate ? expiryDate : null),
        totalItems: queueToSave.length,
        totalUnits,
        totalValuation,
        // Each formulation receives a deterministic canonical child identity (parent-F01, F02, ...)
        items: queueToSave.map((it, idx) => {
          const formId = `${masterSerial}-F${String(idx + 1).padStart(2, '0')}`;
          return {
            ...it,
            formulationId: formId,
            formulationNumber: idx + 1,
            parentCnoId: masterSerial,
            serialNo: formId,
            stageId: it.stageId || formId,
            packageCount: it.packageCount || it.boxesReceived || 1,
            sampleQuantity: it.sampleQuantity || 0,
            quantityUnit: it.quantityUnit || 'ml',
            boxesReceived: it.boxesReceived || it.packageCount || 1,
            location: it.location || null,
            lifecycleStatus: 'AWAITING_TRIAL',
            evaluations: [],
            sampleDate: it.sampleDate || queueToSave[0]?.sampleDate,
            supplierName: it.supplierName || queueToSave[0]?.supplierName,
          };
        }),
        profile: queueToSave[0]?.profile || ((mainAccords && mainAccords.length > 0) ? mainAccords.slice(0, 2).join(' • ') : 'French'),
        status: 'Under Review',
      };

      const savedResult = await createCnoSample(consolidatedBatch);

      setBatchSaving(false);
      setStagedFormulations([]);
      try {
        localStorage.removeItem(STAGED_KEY);
        localStorage.removeItem(DRAFT_KEY);
      } catch {}

      setBatchSuccessSummary({
        count: queueToSave.length,
        batch: savedResult,
        masterSerial: savedResult.serialNo || masterSerial,
        totalUnits,
        totalValuation,
      });

      handleResetActiveForm(true);
      triggerToast(`🎉 Successfully saved ${queueToSave.length} formulations as 1 unified batch in Stock Registry!`);
    } catch (err) {
      console.error('Failed to save batch:', err);
      setBatchSaving(false);
      setErrorMsg(err.message || 'Failed to save batch formulation record.');
    }
  };

  return (
    <div>
      {/* Top Header */}
      <div className="ar-page-header">
        <div>
          <h1>
            <FlaskConical size={24} style={{ color: 'var(--ar-green)' }} />
            <span>Add Fragrance Stock & Formulations</span>
          </h1>
          <p>
            Batch multi-entry ledger for supplier deliveries, packaging, olfactory pyramids & inventory archiving.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Split Screen Toggle Button */}
          <button
            type="button"
            className={`ar-btn-secondary ${showSplitMatcher ? 'active-split-btn' : ''}`}
            onClick={() => setShowSplitMatcher((prev) => !prev)}
            title="Toggle side-by-side AI Scent Matcher"
            style={{
              borderColor: showSplitMatcher ? 'var(--ar-green)' : undefined,
              background: showSplitMatcher ? 'rgba(153, 194, 41, 0.15)' : undefined,
              color: showSplitMatcher ? '#2d4b06' : undefined,
              fontWeight: showSplitMatcher ? 700 : 600,
            }}
          >
            <Sparkles size={16} style={{ color: 'var(--ar-green)' }} />
            <span>{showSplitMatcher ? 'Full Width Form (Close AI Matcher)' : 'Split Screen with AI Matcher'}</span>
          </button>

          <button
            type="button"
            className="ar-btn-secondary"
            onClick={() => navigate('/ar/stock/view')}
          >
            <span>View Stock Registry</span>
          </button>
        </div>
      </div>

      {/* Celebratory Toast Notification */}
      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            top: 24,
            right: 16,
            left: 'auto',
            maxWidth: 'calc(100vw - 32px)',
            zIndex: 100,
            background: '#1e293b',
            color: '#f8fafc',
            border: '1.5px solid var(--ar-green)',
            borderRadius: 10,
            padding: '12px 20px',
            boxShadow: '0 10px 30px rgba(0,0,0,0.25)',
            fontSize: 13.5,
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            animation: 'fadeIn 0.25s ease-out',
          }}
        >
          <Zap size={18} style={{ color: 'var(--ar-green)' }} />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Batch Success Notification */}
      {batchSuccessSummary && (
        <div
          style={{
            background: 'linear-gradient(135deg, rgba(140, 179, 36, 0.18) 0%, rgba(198, 165, 107, 0.15) 100%)',
            border: '1.5px solid var(--ar-green)',
            borderRadius: 12,
            padding: '16px 20px',
            marginBottom: '1.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <CheckCircle2 size={26} style={{ color: '#273c09' }} />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ color: '#273c09', fontSize: 15 }}>
                  🎉 Successfully Recorded {batchSuccessSummary.count} Batch Formulation{batchSuccessSummary.count > 1 ? 's' : ''} in MongoDB Atlas!
                </strong>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: '#ecfdf5',
                    color: '#047857',
                    border: '1px solid #a7f3d0',
                    fontSize: 11,
                    fontWeight: 700,
                  }}
                >
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981' }} />
                  AWAITING TRIAL
                </span>
              </div>
              <small style={{ color: '#4d7313', fontSize: 12.5, display: 'block', marginTop: 2 }}>
                All records are now committed to the database (Stage 1 Intake) and visible in View Stock & Excel exports.
                {batchSuccessSummary.failureCount > 0 && ` (${batchSuccessSummary.failureCount} entries had errors).`}
              </small>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              className="ar-btn-primary"
              style={{ padding: '8px 16px', fontSize: 13 }}
              onClick={() => navigate('/ar/stock/view')}
            >
              Open in View Stock →
            </button>
            <button
              type="button"
              className="ar-btn-secondary"
              style={{ padding: '8px 14px', fontSize: 13 }}
              onClick={() => setBatchSuccessSummary(null)}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Restored Draft Notice */}
      {draftRestored && (
        <div
          style={{
            background: 'rgba(59, 130, 246, 0.08)',
            border: '1px solid #bfdbfe',
            borderRadius: 10,
            padding: '10px 16px',
            marginBottom: '1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            fontSize: 13,
            color: '#1e40af',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>💾 <strong>Draft restored:</strong> Your previously entered formulation details have been retained.</span>
          </div>
          <button
            type="button"
            onClick={handleClearDraft}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#dc2626',
              fontWeight: 600,
              cursor: 'pointer',
              textDecoration: 'underline',
              fontSize: 12,
            }}
          >
            Discard Draft & Clear
          </button>
        </div>
      )}

      {/* Error Notification */}
      {errorMsg && (
        <div
          style={{
            background: '#fff1f2',
            border: '1px solid #fecdd3',
            borderRadius: 12,
            padding: '12px 16px',
            marginBottom: '1.5rem',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            color: '#be123c',
            fontSize: 13,
          }}
        >
          <AlertCircle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* ========================================================================= */}
      {/* STAGED FORMULATIONS BATCH QUEUE (COMPACTED CARDS) */}
      {/* ========================================================================= */}
      {stagedFormulations.length > 0 && (
        <div className="ar-staged-queue-card">
          <div className="ar-staged-queue-header">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Boxes size={20} style={{ color: 'var(--ar-green)' }} />
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#1e293b' }}>
                  Staged Batch Queue ({stagedFormulations.length} Formulation{stagedFormulations.length > 1 ? 's' : ''})
                </h3>
                <span
                  style={{
                    background: 'rgba(140, 179, 36, 0.2)',
                    color: '#273c09',
                    fontSize: 11,
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: 999,
                    border: '1px solid rgba(140, 179, 36, 0.4)',
                  }}
                >
                  Pending Save
                </span>
              </div>
              <p style={{ margin: '3px 0 0', fontSize: 12.5, color: '#64748b' }}>
                These formulations are held in current batch memory. When you are done entering, click <strong>Save All Batch Formulations</strong> below to commit them together.
              </p>
            </div>

            <button
              type="button"
              onClick={handleClearAllStaged}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#dc2626',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <Trash2 size={13} />
              <span>Discard Batch</span>
            </button>
          </div>

          <div className="ar-staged-grid">
            {stagedFormulations.map((item, idx) => (
              <div
                key={item.stageId}
                className="ar-staged-item-card"
                style={{
                  borderLeft: editingStageId === item.stageId ? '4px solid var(--ar-green)' : undefined,
                  background: editingStageId === item.stageId ? 'rgba(140, 179, 36, 0.05)' : undefined,
                }}
              >
                <div className="ar-staged-item-info">
                  <div className="ar-staged-num-badge">#{idx + 1}</div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 14, color: '#0f172a' }}>{item.serialNo}</strong>
                      {item.code ? <span className="ar-code-badge">{item.code}</span> : null}
                      <span style={{ fontSize: 13, fontWeight: 700, color: '#334155' }}>
                        {item.supplierName}
                      </span>
                      {editingStageId === item.stageId && (
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--ar-green-dark)' }}>
                          (Currently Editing)
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 4, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 12, color: '#64748b' }}>
                        Inspiration / Product: <strong>{item.inspiration || item.usedInProduct || 'Direct Blend'}</strong>
                      </span>
                      <span style={{ fontSize: 12, color: '#64748b' }}>·</span>
                      <span style={{ fontSize: 12, color: '#64748b' }}>
                        Units: <strong>{item.boxesReceived} boxes</strong>
                      </span>
                      {item.price > 0 && (
                        <>
                          <span style={{ fontSize: 12, color: '#64748b' }}>·</span>
                          <span style={{ fontSize: 12, color: '#16a34a', fontWeight: 700 }}>
                            ₹{item.price} (Total: ₹{(item.boxesReceived * item.price).toLocaleString('en-IN')})
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {/* View Details Button */}
                  <button
                    type="button"
                    className="ar-btn-secondary"
                    style={{ padding: '5px 10px', fontSize: 12 }}
                    onClick={() => setPreviewItem(item)}
                    title="View full olfactory dossier & notes for this staged formulation"
                  >
                    <Eye size={13} />
                    <span>View</span>
                  </button>

                  {/* Edit in Active Form Button */}
                  <button
                    type="button"
                    className="ar-btn-secondary"
                    style={{ padding: '5px 10px', fontSize: 12 }}
                    onClick={() => handleEditStagedItem(item)}
                    title="Load this staged formulation back into the form to make edits"
                  >
                    <Edit2 size={13} />
                    <span>Edit</span>
                  </button>

                  {/* Remove Button */}
                  <button
                    type="button"
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#94a3b8',
                      cursor: 'pointer',
                      padding: 6,
                    }}
                    onClick={() => handleRemoveStagedItem(item.stageId, item.serialNo)}
                    title="Remove from staged queue"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mobile Tab Switcher */}
      <div className="cno-mobile-tab-switcher">
        <button
          type="button"
          className={`cno-mobile-tab-btn ${mobileTab === 'form' ? 'active' : ''}`}
          onClick={() => setMobileTab('form')}
        >
          <span>📝 Add Stock Form</span>
        </button>
        <button
          type="button"
          className={`cno-mobile-tab-btn ${mobileTab === 'matcher' ? 'active' : ''}`}
          onClick={() => setMobileTab('matcher')}
        >
          <Sparkles size={14} style={{ color: 'var(--ar-green)' }} />
          <span>✨ AI Scent Matcher</span>
        </button>
      </div>

      {/* SPLIT SCREEN / FULL-WIDTH GRID */}
      <div className={`cno-split-grid ${showSplitMatcher ? 'split-active' : ''}`}>
        {/* ==================== FORM COLUMN (FULL HORIZONTAL OR SPLIT) ==================== */}
        <div id="active-form-anchor" className={`ar-card ${mobileTab !== 'form' ? 'cno-col-hidden-mobile' : ''}`}>
          <div className="ar-card-header">
            <div>
              <h2 style={{ margin: 0, fontSize: 16 }}>
                <span>
                  {editingStageId ? `Editing Staged Formulation (${serialNo})` : 'Active Formulation Entry'}
                </span>
              </h2>
              <small style={{ color: '#64748b', fontSize: 12 }}>
                {stagedFormulations.length > 0
                  ? `Entering Product #${stagedFormulations.length + 1} for this shipment batch`
                  : 'Enter formulation details. Click "+ Add Next Stock" to stage multiple items before saving.'}
              </small>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="ar-code-badge">{serialNo || 'CNO-NEW'}</span>
              {showSplitMatcher && (
                <span
                  style={{
                    fontSize: 11,
                    background: 'rgba(153, 194, 41, 0.15)',
                    color: '#365314',
                    fontWeight: 700,
                    padding: '3px 8px',
                    borderRadius: 999,
                  }}
                >
                  Split View Active
                </span>
              )}
            </div>
          </div>

          <form onSubmit={(e) => { e.preventDefault(); handleStageOrUpdateButton(); }} className="ar-card-body">
            {/* ========================================================================= */}
            {/* SECTION 01: STOCK BATCH & COMMERCIAL ORIGIN */}
            {/* ========================================================================= */}
            <div className="ar-form-section-spacious">
              <div className="ar-section-banner">
                <div className="ar-section-banner-title">
                  <div className="ar-section-icon-badge">
                    <PackageCheck size={20} />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <h3 style={{ margin: 0 }}>01. Stock Batch & Commercial Origin</h3>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: 999,
                          background: '#ecfdf5',
                          color: '#047857',
                          border: '1px solid #a7f3d0',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                        }}
                      >
                        <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981' }} />
                        STAGE 1: AWAITING TRIAL
                      </span>
                    </div>
                    <p>Batch chronometry, acquisition pricing, supplier identification & physical shelf-life tracking.</p>
                  </div>
                </div>
              </div>

              {/* Row 1: Serial, Date, Price, Expiry Date */}
              <div className="ar-grid-4" style={{ gap: '16px 20px', marginBottom: '14px' }}>
                {/* Serial No */}
                <div className="ar-field">
                  <label className="ar-label">
                    <span>Serial No <span className="req">*</span></span>
                  </label>
                  <input
                    type="text"
                    className="ar-input"
                    value={serialNo}
                    onChange={(e) => setSerialNo(e.target.value)}
                    placeholder="e.g. CNO-2026-0001"
                    required
                  />
                </div>

                {/* Sample Date */}
                <div className="ar-field">
                  <ArDatePicker
                    label="Stock / Sample Date"
                    required
                    title="Select Sample Date"
                    value={sampleDate}
                    onChange={(e) => setSampleDate(e.target.value)}
                  />
                </div>

                {/* Price (INR) Field */}
                <div className="ar-field">
                  <label className="ar-label">
                    <span>Price / Cost (₹)</span>
                  </label>
                  <div style={{ position: 'relative' }}>
                    <span
                      style={{
                        position: 'absolute',
                        left: 11,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        fontWeight: 700,
                        color: 'var(--ar-green)',
                        fontSize: 14,
                      }}
                    >
                      ₹
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="ar-input"
                      style={{ paddingLeft: '28px' }}
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      onWheel={(e) => e.currentTarget.blur()}
                      placeholder="e.g. 1850"
                    />
                  </div>
                </div>

                {/* Expiry Date Field with Quick Helpers */}
                <div className="ar-field">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                    <label className="ar-label" style={{ margin: 0 }}>
                      <span>Expiry Date</span>
                      {!expiryUserOverridden && (
                        <span style={{ fontSize: 10, color: 'var(--ar-green)', fontWeight: 700, marginLeft: 6 }}>
                          (Auto: +3y)
                        </span>
                      )}
                    </label>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        type="button"
                        onClick={() => handleQuickExpiry(2)}
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '1px 5px',
                          borderRadius: 4,
                          background: '#f1f5f9',
                          border: '1px solid #cbd5e1',
                          cursor: 'pointer',
                        }}
                        title="Set expiry 2 years from date"
                      >
                        +2y
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickExpiry(3)}
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '1px 5px',
                          borderRadius: 4,
                          background: '#f1f5f9',
                          border: '1px solid #cbd5e1',
                          cursor: 'pointer',
                        }}
                        title="Set expiry 3 years from date"
                      >
                        +3y
                      </button>
                    </div>
                  </div>
                  <ArDatePicker
                    label=""
                    title="Select Expiry Date"
                    value={expiryDate}
                    onChange={(e) => {
                      setExpiryUserOverridden(true);
                      setExpiryDate(e.target.value);
                    }}
                  />
                </div>
              </div>

              {/* Row 2: Supplier & Code */}
              <div className="ar-grid-2" style={{ gap: '16px 20px', marginBottom: '14px' }}>
                {/* Supplier Name */}
                <div className="ar-field">
                  <label className="ar-label">
                    <span>Name of Supplier <span className="req">*</span></span>
                  </label>
                  <input
                    type="text"
                    className="ar-input"
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                    placeholder="e.g. Givaudan, Firmenich, IFF, Mane"
                    required
                  />
                </div>

                {/* Code */}
                <div className="ar-field">
                  <label className="ar-label">
                    <span>Supplier Batch / Formulation Code</span>
                  </label>
                  <input
                    type="text"
                    className="ar-input"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="e.g. BDC-9042-V1, TF-OUD-701 (optional)"
                  />
                </div>
              </div>

              {/* Row 3: Stage 1 Intake Quantities (Package Count, Sample Quantity & Unit, Legacy Sync) */}
              <div className="ar-grid-3" style={{ gap: '16px 20px', marginBottom: '14px' }}>
                {/* Package Count */}
                <div className="ar-field">
                  <label className="ar-label">
                    <span>Package Count</span>
                    <small style={{ color: 'var(--ar-text-muted)' }}>Containers / packages</small>
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="ar-input"
                    value={packageCount}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPackageCount(val);
                      setBoxesReceived(val);
                    }}
                    onWheel={(e) => e.currentTarget.blur()}
                    placeholder="1"
                  />
                </div>

                {/* Sample Quantity & Unit */}
                <div className="ar-field">
                  <label className="ar-label">
                    <span>Sample Quantity & Unit</span>
                    <small style={{ color: 'var(--ar-text-muted)' }}>Recorded sample volume</small>
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: '8px' }}>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="ar-input"
                      value={sampleQuantity}
                      onChange={(e) => setSampleQuantity(e.target.value)}
                      onWheel={(e) => e.currentTarget.blur()}
                      placeholder="e.g. 250"
                    />
                    <select
                      className="ar-input"
                      value={quantityUnit}
                      onChange={(e) => setQuantityUnit(e.target.value)}
                      style={{ fontWeight: 700 }}
                    >
                      <option value="ml">ml</option>
                      <option value="g">g</option>
                    </select>
                  </div>
                </div>

                {/* Units / Boxes Received with backward sync */}
                <div className="ar-field">
                  <label className="ar-label">
                    <span>Boxes Received (Sync)</span>
                    <small style={{ color: 'var(--ar-text-muted)' }}>Units in registry</small>
                  </label>
                  <input
                    type="number"
                    min="0"
                    className="ar-input"
                    value={boxesReceived}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBoxesReceived(val);
                      setPackageCount(val);
                    }}
                    onWheel={(e) => e.currentTarget.blur()}
                    placeholder="1"
                  />
                </div>
              </div>

              {/* Warehouse / Physical Location Section (Direct MongoDB CnoSample.location) */}
              <div style={{ marginTop: '1.25rem', paddingTop: '1.25rem', borderTop: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: '12px' }}>
                  <h4 style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--ar-text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Building2 size={16} style={{ color: 'var(--ar-green)' }} />
                    <span>Physical Warehouse Location</span>
                  </h4>
                  <small style={{ color: 'var(--ar-text-muted)', fontSize: 11.5 }}>
                    Assigned shelf coordinates in MongoDB Stock Registry
                  </small>
                </div>

                <div className="ar-grid-4" style={{ gap: '14px 16px', marginBottom: '12px' }}>
                  {/* Zone */}
                  <div className="ar-field">
                    <label className="ar-label"><span>Zone</span></label>
                    <input
                      type="text"
                      className="ar-input"
                      value={locZone}
                      onChange={(e) => setLocZone(e.target.value)}
                      placeholder="e.g. A, B, Formulation"
                    />
                  </div>

                  {/* Rack No */}
                  <div className="ar-field">
                    <label className="ar-label"><span>Rack No.</span></label>
                    <input
                      type="text"
                      className="ar-input"
                      value={locRackNo}
                      onChange={(e) => setLocRackNo(e.target.value)}
                      placeholder="e.g. R03"
                    />
                  </div>

                  {/* Shelf No */}
                  <div className="ar-field">
                    <label className="ar-label"><span>Shelf No.</span></label>
                    <input
                      type="text"
                      className="ar-input"
                      value={locShelfNo}
                      onChange={(e) => setLocShelfNo(e.target.value)}
                      placeholder="e.g. S02"
                    />
                  </div>

                  {/* Box No */}
                  <div className="ar-field">
                    <label className="ar-label"><span>Box / Bin No.</span></label>
                    <input
                      type="text"
                      className="ar-input"
                      value={locBoxNo}
                      onChange={(e) => setLocBoxNo(e.target.value)}
                      placeholder="e.g. B07"
                    />
                  </div>
                </div>

                {/* Address Notes */}
                <div className="ar-field">
                  <label className="ar-label"><span>Address Notes / Storage Landmark</span></label>
                  <input
                    type="text"
                    className="ar-input"
                    value={locAddressNotes}
                    onChange={(e) => setLocAddressNotes(e.target.value)}
                    placeholder="e.g. Top shelf near formulation section, blue trial locker"
                  />
                </div>
              </div>
            </div>

            {/* ========================================================================= */}
            {/* SECTION 02: FORMULATION BENCHMARK & APPLICABLE FORMATS */}
            {/* ========================================================================= */}
            <div className="ar-form-section-spacious">
              <div className="ar-section-banner">
                <div className="ar-section-banner-title">
                  <div className="ar-section-icon-badge">
                    <Compass size={20} />
                  </div>
                  <div>
                    <h3>02. Formulation Benchmark & Multi-Format Suitability</h3>
                    <p>Market inspiration mapping, internal catalog product formulation link & applicable formats.</p>
                  </div>
                </div>
              </div>

              {/* CORE FORMULATION ANCHORS (HIGHLIGHTED KEY DRIVERS) */}
              <div className="ar-formulation-anchors-banner">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                  <span className="ar-anchor-super-badge">
                    <Sparkles size={13} style={{ color: 'var(--ar-green)' }} />
                    <span>Olfactory Intelligence & Formulation Mapping Core</span>
                  </span>
                  <small style={{ color: '#475569', fontSize: 11.5, fontWeight: 500 }}>
                    ⚡ These 2 fields power AI scent matching and auto-fill your Olfactory Pyramid & Accords
                  </small>
                </div>

                <div className="ar-grid-2" style={{ gap: '16px 20px' }}>
                  {/* Inspiration Benchmark (Highlighted) */}
                  <div className="ar-field" style={{ margin: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                      <label className="ar-label" style={{ margin: 0, fontWeight: 800, color: '#1e293b' }}>
                        <span>Inspiration Benchmark</span>
                      </label>
                      <span className="ar-driver-tag benchmark">✨ Global Benchmark Engine</span>
                    </div>
                    <input
                      type="text"
                      className="ar-input ar-input-highlighted"
                      value={inspiration}
                      onChange={(e) => setInspiration(e.target.value)}
                      placeholder="e.g. Bleu de Chanel, Baccarat Rouge 540, Tom Ford Oud Wood"
                    />
                    <small style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                      Designer or niche reference. Selecting from AI Matcher auto-fills all accords & notes.
                    </small>
                  </div>

                  {/* Used In Product (Highlighted with live autocomplete dropdown) */}
                  <div className="ar-field" style={{ margin: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                      <label className="ar-label" style={{ margin: 0, fontWeight: 800, color: '#1e293b' }}>
                        <span>Used In Product / Formulation</span>
                      </label>
                      <span className="ar-driver-tag internal">⚡ Core Catalog Driver</span>
                    </div>
                    <div style={{ position: 'relative' }}>
                      <input
                        type="text"
                        className="ar-input ar-input-highlighted"
                        value={usedInProduct}
                        onChange={(e) => {
                          setUsedInProduct(e.target.value);
                          setSelectedFragranceId(null);
                          setShowSuggestions(true);
                        }}
                        onFocus={() => {
                          if (suggestions.length > 0 || (intelMeta?.intelligence?.length || 0) > 0) {
                            setShowSuggestions(true);
                          }
                        }}
                        placeholder="e.g. Amber Noir, Oud Royale, Motiwala Oud 07"
                      />

                      {/* Autocomplete Dropdown (Fragrance Intelligence + Motiwala Catalog) */}
                      {showSuggestions &&
                        (suggestions.length > 0 || (intelMeta?.intelligence?.length || 0) > 0) && (
                          <div className="ar-suggestions-dropdown">
                            <div className="ar-suggestions-header">
                              <span>
                                Fragrance Intelligence &amp; Store Matches (
                                {(intelMeta?.intelligence?.length || 0) + suggestions.length})
                              </span>
                              <button
                                type="button"
                                onClick={() => setShowSuggestions(false)}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, color: '#64748b' }}
                              >
                                Close
                              </button>
                            </div>

                            {intelMeta?.intelligence?.map((item) => (
                              <div
                                key={`fi-${item._id}`}
                                className="ar-suggestion-item"
                                onClick={() => handleSelectIntelligenceSuggestion(item)}
                              >
                                <div className="ar-suggestion-main">
                                  <strong>{item.displayName}</strong>
                                  <span
                                    className="ar-suggestion-tag"
                                    style={{
                                      background: item.isPrivate ? '#fef3c7' : '#ecfdf5',
                                      color: item.isPrivate ? '#92400e' : '#166534',
                                    }}
                                  >
                                    {item.isPrivate ? '🔒 Private Intel' : item.sourceType}
                                  </span>
                                </div>
                                <div className="ar-suggestion-sub">
                                  <span>{item.internalCode || 'FI'}</span>
                                  <span> · Used in {item.usageCount || 0} formulation(s)</span>
                                  {item.linkedReferenceName && (
                                    <span> · Ref: {item.linkedReferenceName}</span>
                                  )}
                                </div>
                              </div>
                            ))}

                            {suggestions.map((p) => (
                              <div
                                key={`cat-${p.id || p.slug}`}
                                className="ar-suggestion-item"
                                onClick={() => handleSelectSuggestion(p)}
                              >
                                <div className="ar-suggestion-main">
                                  <strong>{p.name}</strong>
                                  <span className="ar-suggestion-tag">Store · {p.type}</span>
                                </div>
                                <div className="ar-suggestion-sub">
                                  <span>{p.family}</span>
                                  {p.price && <span> · ₹{p.price}</span>}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                    </div>
                    {usedInProduct.trim().length >= 2 && intelMeta?.exactMatch && (
                      <div
                        style={{
                          marginTop: 6,
                          padding: '6px 10px',
                          borderRadius: 8,
                          background: 'rgba(140, 179, 36, 0.1)',
                          border: '1px solid rgba(140, 179, 36, 0.3)',
                          fontSize: 11,
                          color: '#365314',
                          fontWeight: 600,
                        }}
                      >
                        ✓ Existing Fragrance Intelligence record found:{' '}
                        <strong>{intelMeta.exactMatch.displayName}</strong> (
                        {intelMeta.exactMatch.internalCode || intelMeta.exactMatch.sourceType}) — will link cleanly on save.
                      </div>
                    )}
                    {usedInProduct.trim().length >= 2 &&
                      !intelMeta?.exactMatch &&
                      !selectedFragranceId &&
                      (intelMeta ? intelMeta.willCreateNewPrivate : false) && (
                        <div
                          style={{
                            marginTop: 6,
                            padding: '6px 10px',
                            borderRadius: 8,
                            background: 'rgba(198, 165, 107, 0.14)',
                            border: '1px solid rgba(198, 165, 107, 0.35)',
                            fontSize: 11,
                            color: '#78350f',
                            fontWeight: 600,
                          }}
                        >
                          🔒 Confidential Private Fragrance: New private fragrance will be created in Fragrance Intelligence upon save.
                        </div>
                      )}
                    <small style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                      Internal Motiwala catalog &amp; Fragrance Intelligence link. Private names remain confidential and auto-sync when saving stock.
                    </small>
                  </div>
                </div>
              </div>

              {/* Gender Target & Compact Product Formats */}
              <div style={{ marginTop: '16px' }}>
                <div className="ar-field" style={{ maxWidth: '340px', marginBottom: '16px' }}>
                  <ArSelect
                    label="Ideal For (Gender Target)"
                    value={idealFor}
                    onChange={(val) => setIdealFor(typeof val === 'string' ? val : val?.target?.value ?? 'Unisex')}
                    options={[
                      { id: 'Unisex', label: 'Unisex (Universal Haute Blend)' },
                      { id: 'Men', label: 'Men (Masculine Sillage)' },
                      { id: 'Women', label: 'Women (Feminine Elegance)' },
                    ]}
                  />
                </div>

                {/* COMPACT APPLICABLE PRODUCT FORMATS (SMALL BADGES + CHECKBOXES) */}
                <div className="ar-field">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                    <label className="ar-label" style={{ margin: 0 }}>
                      <span>Applicable Product Formats</span>
                      <small style={{ color: 'var(--ar-text-muted)' }}>Multi-select craft uses</small>
                    </label>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--ar-green-dark)' }}>
                      {suitableFor.length} Selected
                    </span>
                  </div>

                  <div className="ar-format-compact-grid">
                    {APPLICATION_OPTIONS.map((opt) => {
                      const isSelected = suitableFor.includes(opt.id);
                      const IconComp = opt.icon;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          className={`ar-format-pill-btn ${isSelected ? 'selected' : ''}`}
                          onClick={() => toggleSuitable(opt.id)}
                        >
                          <span className="ar-format-pill-checkbox">
                            {isSelected ? <Check size={12} strokeWidth={3} /> : null}
                          </span>
                          <IconComp size={15} className="ar-format-pill-icon" />
                          <span className="ar-format-pill-label">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* ========================================================================= */}
            {/* SECTION 03: OLFACTORY ARCHITECTURE & FRAGRANCE PYRAMID (FRAGRANTICA ALIGNED) */}
            {/* ========================================================================= */}
            <div className="ar-form-section-spacious">
              <div className="ar-section-banner">
                <div className="ar-section-banner-title">
                  <div className="ar-section-icon-badge">
                    <Sparkles size={20} />
                  </div>
                  <div>
                    <h3>03. Olfactory Architecture & Fragrance Pyramid</h3>
                    <p>Main accords and 3-stage drydown pyramid notes (Top, Heart, Base) with automated Fragrantica-aligned mapping.</p>
                  </div>
                </div>

                {/* Auto-fill Button */}
                <button
                  type="button"
                  onClick={handleAutoFillPyramidAndAccords}
                  className="ar-btn-secondary"
                  style={{
                    background: 'linear-gradient(135deg, rgba(140, 179, 36, 0.18) 0%, rgba(198, 165, 107, 0.16) 100%)',
                    borderColor: 'var(--ar-green)',
                    color: '#273c09',
                    fontWeight: 700,
                    padding: '8px 14px',
                    fontSize: 12.5,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 7,
                    boxShadow: '0 2px 8px rgba(140, 179, 36, 0.15)',
                  }}
                  title="Auto-fill Olfactory Pyramid & Accords based on Selected Product or Benchmark Inspiration"
                >
                  <Zap size={15} style={{ color: 'var(--ar-green)' }} />
                  <span>⚡ Auto-fill Notes & Accords</span>
                </button>
              </div>

              {/* Main Accords (Colored Tags) */}
              <div className="ar-field" style={{ marginBottom: '20px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                  <label className="ar-label" style={{ margin: 0 }}>
                    <span>Main Accords</span>
                    <small style={{ color: 'var(--ar-text-muted)' }}>Fragrantica-styled olfactory accords</small>
                  </label>
                  <span style={{ fontSize: 11, color: '#64748b' }}>Click × to remove, or pick from quick presets</span>
                </div>

                {/* Active Colored Accord Tags */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: 10, minHeight: 34 }}>
                  {mainAccords.map((accord) => {
                    const style = getAccordStyle(accord);
                    return (
                      <span
                        key={accord}
                        className="ar-accord-tag"
                        style={{
                          backgroundColor: style.bg,
                          color: style.text,
                          border: `1px solid ${style.border}`,
                        }}
                      >
                        <span>{accord}</span>
                        <span
                          className="ar-accord-remove"
                          onClick={() => removeAccordTag(accord)}
                          title={`Remove ${accord}`}
                        >
                          ×
                        </span>
                      </span>
                    );
                  })}
                  {mainAccords.length === 0 && (
                    <span style={{ fontSize: 12, color: '#94a3b8', fontStyle: 'italic', alignSelf: 'center' }}>
                      No accords added yet. Select quick accords below or click Auto-fill.
                    </span>
                  )}
                </div>

                {/* Custom Accord Input & Quick Accord Chips */}
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 6, flex: '1 1 200px', minWidth: 0 }}>
                    <input
                      type="text"
                      className="ar-input"
                      style={{ fontSize: 13 }}
                      placeholder="Add custom accord..."
                      value={customAccordInput}
                      onChange={(e) => setCustomAccordInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addAccordTag(customAccordInput);
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="ar-btn-secondary"
                      style={{ padding: '4px 10px', height: 34, fontSize: 12 }}
                      onClick={() => addAccordTag(customAccordInput)}
                    >
                      <Plus size={14} />
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#94a3b8' }}>Quick add:</span>
                    {QUICK_ACCORDS.map((acc) => {
                      const isAdded = mainAccords.some((a) => a.toLowerCase() === acc.toLowerCase());
                      return (
                        <button
                          key={acc}
                          type="button"
                          onClick={() => (isAdded ? removeAccordTag(acc) : addAccordTag(acc))}
                          style={{
                            fontSize: 11,
                            padding: '2px 8px',
                            borderRadius: 6,
                            border: '1px solid #cbd5e1',
                            background: isAdded ? '#f1f5f9' : '#ffffff',
                            color: isAdded ? '#0f172a' : '#64748b',
                            fontWeight: isAdded ? 700 : 500,
                            cursor: 'pointer',
                          }}
                        >
                          {isAdded ? '✓ ' : '+ '}
                          {acc}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Three-Stage Fragrance Pyramid */}
              <div className="ar-pyramid-grid">
                {/* 01. Top Notes */}
                <div className="ar-pyramid-card">
                  <div className="ar-pyramid-card-header">
                    <strong>
                      <span style={{ color: '#ea580c' }}>✦</span>
                      <span>01. Top Notes</span>
                    </strong>
                    <span className="ar-pyramid-stage-badge">First 15–30 mins</span>
                  </div>

                  <div className="ar-notes-tag-container">
                    {topNotes.map((note) => (
                      <span key={note} className="ar-note-pill top">
                        <span>{note}</span>
                        <X
                          size={12}
                          style={{ cursor: 'pointer', opacity: 0.7 }}
                          onClick={() => removeNoteTag(setTopNotes, note, topNotes)}
                        />
                      </span>
                    ))}
                    {topNotes.length === 0 && (
                      <span style={{ fontSize: 11.5, color: '#94a3b8', fontStyle: 'italic' }}>
                        No head notes entered
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                    <input
                      type="text"
                      className="ar-input"
                      style={{ fontSize: 13 }}
                      placeholder="Add top note..."
                      value={newTopInput}
                      onChange={(e) => setNewTopInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addNoteTag(setTopNotes, newTopInput, topNotes);
                          setNewTopInput('');
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="ar-btn-secondary"
                      style={{ padding: '0 10px' }}
                      onClick={() => {
                        addNoteTag(setTopNotes, newTopInput, topNotes);
                        setNewTopInput('');
                      }}
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                </div>

                {/* 02. Heart Notes */}
                <div className="ar-pyramid-card">
                  <div className="ar-pyramid-card-header">
                    <strong>
                      <span style={{ color: '#db2777' }}>◈</span>
                      <span>02. Heart Notes</span>
                    </strong>
                    <span className="ar-pyramid-stage-badge">Hours 1–4</span>
                  </div>

                  <div className="ar-notes-tag-container">
                    {heartNotes.map((note) => (
                      <span key={note} className="ar-note-pill heart">
                        <span>{note}</span>
                        <X
                          size={12}
                          style={{ cursor: 'pointer', opacity: 0.7 }}
                          onClick={() => removeNoteTag(setHeartNotes, note, heartNotes)}
                        />
                      </span>
                    ))}
                    {heartNotes.length === 0 && (
                      <span style={{ fontSize: 11.5, color: '#94a3b8', fontStyle: 'italic' }}>
                        No heart notes entered
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                    <input
                      type="text"
                      className="ar-input"
                      style={{ fontSize: 13 }}
                      placeholder="Add heart note..."
                      value={newHeartInput}
                      onChange={(e) => setNewHeartInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addNoteTag(setHeartNotes, newHeartInput, heartNotes);
                          setNewHeartInput('');
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="ar-btn-secondary"
                      style={{ padding: '0 10px' }}
                      onClick={() => {
                        addNoteTag(setHeartNotes, newHeartInput, heartNotes);
                        setNewHeartInput('');
                      }}
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                </div>

                {/* 03. Base Notes */}
                <div className="ar-pyramid-card">
                  <div className="ar-pyramid-card-header">
                    <strong>
                      <span style={{ color: '#16a34a' }}>◆</span>
                      <span>03. Base Notes</span>
                    </strong>
                    <span className="ar-pyramid-stage-badge">Hours 4–24+</span>
                  </div>

                  <div className="ar-notes-tag-container">
                    {baseNotes.map((note) => (
                      <span key={note} className="ar-note-pill base">
                        <span>{note}</span>
                        <X
                          size={12}
                          style={{ cursor: 'pointer', opacity: 0.7 }}
                          onClick={() => removeNoteTag(setBaseNotes, note, baseNotes)}
                        />
                      </span>
                    ))}
                    {baseNotes.length === 0 && (
                      <span style={{ fontSize: 11.5, color: '#94a3b8', fontStyle: 'italic' }}>
                        No foundation notes entered
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                    <input
                      type="text"
                      className="ar-input"
                      style={{ fontSize: 13 }}
                      placeholder="Add base note..."
                      value={newBaseInput}
                      onChange={(e) => setNewBaseInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addNoteTag(setBaseNotes, newBaseInput, baseNotes);
                          setNewBaseInput('');
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="ar-btn-secondary"
                      style={{ padding: '0 10px' }}
                      onClick={() => {
                        addNoteTag(setBaseNotes, newBaseInput, baseNotes);
                        setNewBaseInput('');
                      }}
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* ACTION BUTTONS (With '+ Add Next Stock' staging button and Reset) */}
            <div
              className="ar-form-actions"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 14,
                paddingTop: '1.25rem',
                borderTop: '1px solid var(--ar-border)',
              }}
            >
              {/* Add Next Stock (Staging) Button */}
              <button
                type="button"
                className="ar-btn-secondary"
                style={{
                  background: 'linear-gradient(135deg, rgba(153, 194, 41, 0.18) 0%, rgba(153, 194, 41, 0.06) 100%)',
                  borderColor: 'var(--ar-green)',
                  color: '#2d4b06',
                  fontWeight: 800,
                  fontSize: 13.5,
                  padding: '9px 18px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  boxShadow: '0 2px 8px rgba(153, 194, 41, 0.12)',
                }}
                onClick={handleStageOrUpdateButton}
                disabled={loading || batchSaving}
              >
                <PlusCircle size={18} style={{ color: 'var(--ar-green)' }} />
                <span>
                  {editingStageId ? '✓ Update Staged Formulation' : '+ Add Next Stock (Stage Entry)'}
                </span>
              </button>

              {/* Action buttons on right */}
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                {editingStageId && (
                  <button
                    type="button"
                    className="ar-btn-secondary"
                    onClick={() => {
                      setEditingStageId(null);
                      handleResetActiveForm();
                      triggerToast('Canceled editing staged item.');
                    }}
                    style={{ padding: '9px 14px', fontSize: 13, borderColor: '#fca5a5', color: '#be123c' }}
                  >
                    <X size={15} />
                    <span>Cancel Edit</span>
                  </button>
                )}
                <button
                  type="button"
                  className="ar-btn-secondary"
                  onClick={handleResetActiveForm}
                  disabled={loading || batchSaving}
                  style={{ padding: '9px 16px', fontSize: 13.5 }}
                >
                  <RotateCcw size={15} />
                  <span>Reset Form</span>
                </button>
              </div>
            </div>
          </form>

          {/* ========================================================================= */}
          {/* MASTER BATCH COMMIT SUMMARY BAR */}
          {/* ========================================================================= */}
          <div className="ar-batch-summary-bar">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 15, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Boxes size={18} style={{ color: 'var(--ar-green)' }} />
                  <span>Batch Overview:</span>
                </strong>
                <span style={{ fontSize: 13.5, color: '#e2e8f0' }}>
                  <strong>{batchMetrics.totalCount}</strong> Formulation{batchMetrics.totalCount === 1 ? '' : 's'} Ready to Commit
                </span>
                <span style={{ color: '#64748b' }}>·</span>
                <span style={{ fontSize: 13.5, color: '#e2e8f0' }}>
                  <strong>{batchMetrics.totalUnits}</strong> Total Units/Boxes
                </span>
                {batchMetrics.totalValuation > 0 && (
                  <>
                    <span style={{ color: '#64748b' }}>·</span>
                    <span style={{ fontSize: 13.5, color: '#a3e635', fontWeight: 800 }}>
                      ₹{batchMetrics.totalValuation.toLocaleString('en-IN')} Total Value
                    </span>
                  </>
                )}
              </div>
              <small style={{ color: '#94a3b8', fontSize: 11.5, display: 'block', marginTop: 3 }}>
                {stagedFormulations.length > 0
                  ? `Includes ${stagedFormulations.length} staged item${stagedFormulations.length > 1 ? 's' : ''}${
                      batchMetrics.isActiveValid ? ' + current active form' : ''
                    }. Clicking Save commits all records to MongoDB Atlas & View Stock.`
                  : 'Complete this form and click Save to record it directly into MongoDB Atlas & View Stock.'}
              </small>
            </div>

            <button
              type="button"
              className="ar-btn-primary"
              style={{
                padding: '10px 24px',
                fontSize: 14,
                fontWeight: 800,
                background: 'linear-gradient(135deg, #8cb324 0%, #658215 100%)',
                boxShadow: '0 4px 14px rgba(140, 179, 36, 0.4)',
              }}
              onClick={handleSaveAllBatchFormulations}
              disabled={batchSaving || batchMetrics.totalCount === 0}
            >
              {batchSaving ? (
                <span>Recording Batch...</span>
              ) : (
                <>
                  <Save size={17} />
                  <span>
                    Save {batchMetrics.totalCount > 1 ? `All ${batchMetrics.totalCount} Formulations` : 'Formulation'} to Stock Registry
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* ==================== RIGHT COLUMN: STICKY INTELLIGENT SCENT MATCHING ==================== */}
        {(showSplitMatcher || mobileTab === 'matcher') && (
          <div
            id="ai-scent-matcher-section"
            className={`cno-right-col ${mobileTab !== 'matcher' ? 'cno-col-hidden-mobile' : ''}`}
          >
            <IntelligentScentMatcher
              onAdoptInspiration={handleAdoptInspiration}
              onApplyUsedInProduct={handleApplyUsedInProduct}
              currentUsedInProduct={usedInProduct}
              currentInspiration={inspiration}
            />
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* MODAL: ADD NEXT STOCK (STAGE AND PREPARE NEXT ENTRY) */}
      {/* ========================================================================= */}
      {showAddNextModal && (
        <div className="ar-modal-backdrop" onClick={() => setShowAddNextModal(false)}>
          <div className="ar-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="ar-modal-header">
              <h3>
                <PlusCircle size={18} style={{ color: 'var(--ar-green)' }} />
                <span>Stage Formulation & Open Next Entry</span>
              </h3>
              <button
                type="button"
                className="ar-icon-action"
                onClick={() => setShowAddNextModal(false)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <div className="ar-modal-body">
              <p style={{ margin: '0 0 16px', color: '#475569', fontSize: 13.5, lineHeight: 1.5 }}>
                Current formulation <strong>({serialNo} · {code || 'No Code'})</strong> will be compacted into your staged batch queue. Select how to prepare the form for the next product:
              </p>

              {/* Current Status Pill */}
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  padding: '8px 12px',
                  marginBottom: '16px',
                  fontSize: 12.5,
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <span>🏢 Current Supplier: <strong>{supplierName.trim()}</strong></span>
                <span>📅 Date: <strong>{sampleDate}</strong></span>
              </div>

              {modalError && (
                <div
                  style={{
                    background: '#fff1f2',
                    border: '1px solid #fecdd3',
                    borderRadius: 8,
                    padding: '8px 12px',
                    marginBottom: '14px',
                    color: '#be123c',
                    fontSize: 12.5,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <AlertCircle size={15} />
                  <span>{modalError}</span>
                </div>
              )}

              {/* Option 1: Same Supplier */}
              <div
                className={`ar-option-card ${addNextMode === 'same' ? 'selected' : ''}`}
                onClick={() => setAddNextMode('same')}
              >
                <div style={{ marginTop: 2 }}>
                  <Building2 size={20} style={{ color: addNextMode === 'same' ? 'var(--ar-green)' : '#64748b' }} />
                </div>
                <div>
                  <strong style={{ display: 'block', fontSize: 14, color: '#1e293b', marginBottom: 2 }}>
                    Same Supplier (Add Another Product)
                  </strong>
                  <span style={{ fontSize: 12.5, color: '#64748b', lineHeight: 1.4, display: 'block' }}>
                    Auto-fills <strong>"{supplierName.trim() || 'Current Supplier'}"</strong> and batch date, increments the serial number, and prepares clean fields for the next product code and pricing.
                  </span>
                </div>
              </div>

              {/* Option 2: Different Supplier */}
              <div
                className={`ar-option-card ${addNextMode === 'different' ? 'selected' : ''}`}
                onClick={() => setAddNextMode('different')}
              >
                <div style={{ marginTop: 2 }}>
                  <PlusCircle size={20} style={{ color: addNextMode === 'different' ? 'var(--ar-green)' : '#64748b' }} />
                </div>
                <div>
                  <strong style={{ display: 'block', fontSize: 14, color: '#1e293b', marginBottom: 2 }}>
                    Different Supplier (Fresh Batch Entry)
                  </strong>
                  <span style={{ fontSize: 12.5, color: '#64748b', lineHeight: 1.4, display: 'block' }}>
                    Clears supplier name, keeps today's evaluation date, and generates a new serial number for a brand-new supplier sample.
                  </span>
                </div>
              </div>

              <div
                style={{
                  background: 'rgba(140, 179, 36, 0.1)',
                  border: '1px solid rgba(140, 179, 36, 0.3)',
                  borderRadius: 8,
                  padding: '10px 12px',
                  marginTop: 14,
                  fontSize: 12,
                  color: '#273c09',
                  lineHeight: 1.4,
                }}
              >
                💡 <strong>Note:</strong> This formulation will be held in your staged batch list and will NOT appear in View Stock until you click <em>Save All Formulations</em>.
              </div>
            </div>

            <div className="ar-modal-footer">
              <button
                type="button"
                className="ar-btn-secondary"
                onClick={() => setShowAddNextModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ar-btn-primary"
                onClick={handleConfirmStageAndOpenNext}
              >
                <span>Stage Formulation & Open Next Form →</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: PREVIEW STAGED FORMULATION DOSSIER */}
      {/* ========================================================================= */}
      {previewItem && (
        <div className="ar-modal-backdrop" onClick={() => setPreviewItem(null)}>
          <div className="ar-modal-card" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
            <div className="ar-modal-header">
              <div>
                <h3 style={{ margin: 0 }}>
                  <span>Formulation Dossier: {previewItem.serialNo}</span>
                </h3>
                <small style={{ color: '#64748b' }}>Code: {previewItem.code || '—'} · Supplier: {previewItem.supplierName}</small>
              </div>
              <button
                type="button"
                className="ar-icon-action"
                onClick={() => setPreviewItem(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="ar-modal-body" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
              <div className="ar-responsive-2" style={{ gap: '10px 16px', marginBottom: 16 }}>
                <div>
                  <small style={{ color: '#64748b', fontSize: 11, textTransform: 'uppercase', fontWeight: 700 }}>Inspiration</small>
                  <p style={{ margin: '2px 0 0', fontWeight: 600, color: '#1e293b' }}>{previewItem.inspiration || '—'}</p>
                </div>
                <div>
                  <small style={{ color: '#64748b', fontSize: 11, textTransform: 'uppercase', fontWeight: 700 }}>Used In Product</small>
                  <p style={{ margin: '2px 0 0', fontWeight: 600, color: '#1e293b' }}>{previewItem.usedInProduct || '—'}</p>
                </div>
                <div>
                  <small style={{ color: '#64748b', fontSize: 11, textTransform: 'uppercase', fontWeight: 700 }}>Units Received</small>
                  <p style={{ margin: '2px 0 0', fontWeight: 600, color: '#1e293b' }}>{previewItem.boxesReceived} boxes</p>
                </div>
                <div>
                  <small style={{ color: '#64748b', fontSize: 11, textTransform: 'uppercase', fontWeight: 700 }}>Price / Unit</small>
                  <p style={{ margin: '2px 0 0', fontWeight: 600, color: '#16a34a' }}>
                    {previewItem.price ? `₹${previewItem.price}` : '—'}
                  </p>
                </div>
                <div>
                  <small style={{ color: '#64748b', fontSize: 11, textTransform: 'uppercase', fontWeight: 700 }}>Olfactory Profile</small>
                  <p style={{ margin: '2px 0 0', fontWeight: 600, color: '#1e293b' }}>{previewItem.profile}</p>
                </div>

              </div>

              {/* Formats */}
              <div style={{ marginBottom: 14 }}>
                <small style={{ color: '#64748b', fontSize: 11, textTransform: 'uppercase', fontWeight: 700, display: 'block', marginBottom: 4 }}>
                  Applicable Formats
                </small>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(previewItem.suitableFor || []).map((f) => (
                    <span
                      key={f}
                      style={{
                        fontSize: 11.5,
                        background: '#f1f5f9',
                        padding: '3px 8px',
                        borderRadius: 6,
                        fontWeight: 600,
                        color: '#334155',
                      }}
                    >
                      {f}
                    </span>
                  ))}
                </div>
              </div>

              {/* Accords */}
              <div style={{ marginBottom: 14 }}>
                <small style={{ color: '#64748b', fontSize: 11, textTransform: 'uppercase', fontWeight: 700, display: 'block', marginBottom: 4 }}>
                  Main Accords
                </small>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(previewItem.accords || []).map((acc) => {
                    const style = getAccordStyle(acc);
                    return (
                      <span
                        key={acc}
                        style={{
                          backgroundColor: style.bg,
                          color: style.text,
                          border: `1px solid ${style.border}`,
                          fontSize: 11.5,
                          padding: '3px 8px',
                          borderRadius: 6,
                          fontWeight: 700,
                        }}
                      >
                        {acc}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Pyramid */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 14px', marginBottom: 14 }}>
                <small style={{ color: '#64748b', fontSize: 11, textTransform: 'uppercase', fontWeight: 800, display: 'block', marginBottom: 6 }}>
                  Olfactory Pyramid
                </small>
                <div style={{ fontSize: 12.5, lineHeight: 1.6, color: '#334155' }}>
                  <div><strong>Top Notes:</strong> {(previewItem.topNotes || []).join(', ') || '—'}</div>
                  <div><strong>Heart Notes:</strong> {(previewItem.heartNotes || []).join(', ') || '—'}</div>
                  <div><strong>Base Notes:</strong> {(previewItem.baseNotes || []).join(', ') || '—'}</div>
                </div>
              </div>


            </div>

            <div className="ar-modal-footer">
              <button
                type="button"
                className="ar-btn-secondary"
                onClick={() => setPreviewItem(null)}
              >
                Close Dossier
              </button>
              <button
                type="button"
                className="ar-btn-primary"
                onClick={() => {
                  const it = previewItem;
                  setPreviewItem(null);
                  handleEditStagedItem(it);
                }}
              >
                <Edit2 size={14} />
                <span>Edit in Form</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
