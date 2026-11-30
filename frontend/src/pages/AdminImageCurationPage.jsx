import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Search,
  ExternalLink,
  Upload,
  Globe,
  Eye,
  CheckCircle2,
  XCircle,
  Trash2,
  AlertCircle,
  Loader2,
  ArrowLeft,
  Lock,
  LogOut,
  Info,
} from 'lucide-react';
import Header from '../components/Header.jsx';
import Footer from '../components/Footer.jsx';
import PerfumePagination from '../components/perfumes/PerfumePagination.jsx';
import PerfumeFlaconPlaceholder from '../components/perfumes/PerfumeFlaconPlaceholder.jsx';
import {
  getPerfumes,
  getPerfumeImageGovernanceSummary,
  getStoredAuthSession,
  loginAuthUser,
  clearStoredAuthSession,
  searchWikimediaCommons,
  curatePerfumeImage,
} from '../lib/api.js';
import {
  resolvePerfumeImage,
  formatImageStatusLabel,
  formatImageSourceLabel,
  formatImageLicenseLabel,
  CONCEPTUAL_IMAGE_PRIORITY,
} from '../utils/perfumeImage.js';
import '../styles/perfumes.css';

const STATUS_BADGE_COLORS = {
  VERIFIED: { bg: '#ecfdf5', text: '#047857', border: '#a7f3d0' },
  UNVERIFIED_LEGACY: { bg: '#fffbeb', text: '#b45309', border: '#fde68a' },
  BROKEN: { bg: '#fef2f2', text: '#b91c1c', border: '#fecaca' },
  REJECTED: { bg: '#fef2f2', text: '#991b1b', border: '#fca5a5' },
  PLACEHOLDER: { bg: '#f1f5f9', text: '#475569', border: '#cbd5e1' },
};

function RowThumb({ perfume }) {
  const [errored, setErrored] = useState(false);
  const resolved = resolvePerfumeImage(perfume);

  useEffect(() => {
    setErrored(false);
  }, [perfume?._id, resolved.url]);

  if (errored || !resolved.url) {
    return <PerfumeFlaconPlaceholder brand={perfume.brand} name={perfume.name} variant="thumb" />;
  }

  return (
    <img
      src={resolved.url}
      alt={`${perfume.brand} ${perfume.name}`}
      referrerPolicy={resolved.isLegacyExternal ? 'no-referrer' : undefined}
      onError={() => setErrored(true)}
      style={{
        width: 44,
        height: 44,
        objectFit: 'contain',
        borderRadius: 8,
        background: '#ffffff',
        border: '1px solid #e2d7c5',
        padding: 3,
        flexShrink: 0,
      }}
    />
  );
}

export default function AdminImageCurationPage() {
  // Admin JWT Session
  const [session, setSession] = useState(() => getStoredAuthSession());
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const isAdmin = Boolean(session?.token && session?.user?.role === 'admin');

  // Search, Filters, Pagination
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(24);

  const [perfumes, setPerfumes] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [bannerMsg, setBannerMsg] = useState({ type: '', text: '' });

  // Active Modals
  const [reviewTarget, setReviewTarget] = useState(null);
  const [wikiTarget, setWikiTarget] = useState(null);
  const [uploadTarget, setUploadTarget] = useState(null);
  const [confirmActionTarget, setConfirmActionTarget] = useState(null); // { perfume, action: 'REJECT' | 'REMOVE_VERIFIED_IMAGE', notes }

  // Wikimedia Modal State
  const [wikiQuery, setWikiQuery] = useState('');
  const [wikiLoading, setWikiLoading] = useState(false);
  const [wikiError, setWikiError] = useState('');
  const [wikiResults, setWikiResults] = useState([]);
  const [wikiOffset, setWikiOffset] = useState(0);
  const [wikiNextOffset, setWikiNextOffset] = useState(null);
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [wikiConfirmBrand, setWikiConfirmBrand] = useState('');
  const [wikiConfirmName, setWikiConfirmName] = useState('');
  const [wikiAttribution, setWikiAttribution] = useState('');
  const [wikiNotes, setWikiNotes] = useState('');
  const [wikiSaving, setWikiSaving] = useState(false);
  const [wikiModalError, setWikiModalError] = useState('');

  // Upload Modal State
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadPreviewUrl, setUploadPreviewUrl] = useState('');
  const [uploadSource, setUploadSource] = useState('BRAND_OFFICIAL');
  const [uploadLicense, setUploadLicense] = useState('BRAND_AUTHORIZED');
  const [uploadSourceUrl, setUploadSourceUrl] = useState('');
  const [uploadSourcePageUrl, setUploadSourcePageUrl] = useState('');
  const [uploadAttribution, setUploadAttribution] = useState('');
  const [uploadConfirmBrand, setUploadConfirmBrand] = useState('');
  const [uploadConfirmName, setUploadConfirmName] = useState('');
  const [uploadNotes, setUploadNotes] = useState('');
  const [uploadPreviewCheck, setUploadPreviewCheck] = useState(null);
  const [uploadSaving, setUploadSaving] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const loadSummary = useCallback(() => {
    getPerfumeImageGovernanceSummary()
      .then((res) => {
        if (res?.success) setSummary(res);
      })
      .catch(() => {});
  }, []);

  const loadPerfumes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getPerfumes({
        page,
        limit,
        q: q.trim() || undefined,
        imageStatus: statusFilter !== 'ALL' ? statusFilter : undefined,
        imageSource: sourceFilter !== 'ALL' ? sourceFilter : undefined,
      });
      if (res?.success) {
        setPerfumes(res.perfumes || []);
        setPagination(res.pagination || { total: 0, totalPages: 1 });
      }
    } catch (err) {
      setBannerMsg({ type: 'error', text: err.message || 'Failed to load perfumes' });
    } finally {
      setLoading(false);
    }
  }, [page, limit, q, statusFilter, sourceFilter]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadPerfumes();
    }, 220);
    return () => clearTimeout(t);
  }, [loadPerfumes]);

  const handleAdminSignIn = async (e) => {
    e.preventDefault();
    setLoginError('');
    setLoggingIn(true);
    try {
      const data = await loginAuthUser({ email: loginEmail.trim(), password: loginPassword });
      if (data.user?.role !== 'admin') {
        clearStoredAuthSession();
        throw new Error('This account does not hold Admin authorization.');
      }
      setSession({ token: data.accessToken, user: data.user });
      setLoginPassword('');
    } catch (err) {
      setLoginError(err.message || 'Admin login failed');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleSignOut = () => {
    clearStoredAuthSession();
    setSession({ token: '', user: null });
  };

  const handleOpenWikimedia = async (perfume) => {
    setWikiTarget(perfume);
    setSelectedCandidate(null);
    setWikiModalError('');
    setWikiError('');
    setWikiResults([]);
    setWikiOffset(0);
    setWikiNextOffset(null);
    const initialQ = `${perfume.brand} ${perfume.name} perfume`;
    setWikiQuery(initialQ);
    setWikiConfirmBrand(perfume.brand);
    setWikiConfirmName(perfume.name);
    setWikiAttribution('');
    setWikiNotes('');

    if (!isAdmin) return;
    setWikiLoading(true);
    try {
      const res = await searchWikimediaCommons({
        brand: perfume.brand,
        name: perfume.name,
        query: initialQ,
        limit: 12,
        offset: 0,
      });
      setWikiResults(res.candidates || []);
      setWikiNextOffset(res.nextOffset ?? null);
    } catch (err) {
      setWikiError(err.message || 'Wikimedia Commons search failed');
    } finally {
      setWikiLoading(false);
    }
  };

  const runWikimediaSearch = async (offsetVal = 0) => {
    if (!wikiTarget || !isAdmin) return;
    setWikiLoading(true);
    setWikiError('');
    setSelectedCandidate(null);
    try {
      const res = await searchWikimediaCommons({
        brand: wikiTarget.brand,
        name: wikiTarget.name,
        query: wikiQuery.trim(),
        limit: 12,
        offset: offsetVal,
      });
      setWikiResults(res.candidates || []);
      setWikiOffset(offsetVal);
      setWikiNextOffset(res.nextOffset ?? null);
    } catch (err) {
      setWikiError(err.message || 'Wikimedia search failed');
    } finally {
      setWikiLoading(false);
    }
  };

  const handleSelectCandidate = (cand) => {
    setSelectedCandidate(cand);
    setWikiAttribution(cand.attributionText || cand.author || '');
    setWikiModalError('');
  };

  const handleApproveWikimedia = async () => {
    if (!wikiTarget || !selectedCandidate) return;
    setWikiModalError('');
    setWikiSaving(true);
    try {
      const res = await curatePerfumeImage(wikiTarget._id, {
        action: 'APPROVE',
        imageSource: 'WIKIMEDIA_COMMONS',
        imageLicense: selectedCandidate.normalizedLicense,
        rawLicenseName: selectedCandidate.license,
        licenseUrl: selectedCandidate.licenseUrl || '',
        imageAttribution: wikiAttribution.trim(),
        imageSourceUrl: selectedCandidate.fileUrl,
        imageSourcePageUrl: selectedCandidate.sourcePageUrl,
        candidateTitle: selectedCandidate.title,
        confirmedBrand: wikiConfirmBrand.trim(),
        confirmedName: wikiConfirmName.trim(),
        notes: wikiNotes.trim() || undefined,
      });
      setBannerMsg({
        type: 'success',
        text: `Approved VERIFIED image for ${res.perfume.brand} — ${res.perfume.name} (stored locally & checksummed).`,
      });
      setWikiTarget(null);
      loadPerfumes();
      loadSummary();
    } catch (err) {
      setWikiModalError(err.message || 'Approval failed');
    } finally {
      setWikiSaving(false);
    }
  };

  const handleOpenUpload = (perfume) => {
    setUploadTarget(perfume);
    setUploadFile(null);
    setUploadPreviewUrl('');
    setUploadSource('BRAND_OFFICIAL');
    setUploadLicense('BRAND_AUTHORIZED');
    setUploadSourceUrl('');
    setUploadSourcePageUrl('');
    setUploadAttribution('');
    setUploadConfirmBrand(perfume.brand);
    setUploadConfirmName(perfume.name);
    setUploadNotes('');
    setUploadPreviewCheck(null);
    setUploadError('');
  };

  const buildUploadFormData = (actionName) => {
    const fd = new FormData();
    fd.append('action', actionName);
    fd.append('imageSource', uploadSource);
    fd.append('imageLicense', uploadLicense);
    fd.append('imageSourceUrl', uploadSourceUrl.trim());
    if (uploadSourcePageUrl.trim()) fd.append('imageSourcePageUrl', uploadSourcePageUrl.trim());
    if (uploadAttribution.trim()) fd.append('imageAttribution', uploadAttribution.trim());
    fd.append('confirmedBrand', uploadConfirmBrand.trim());
    fd.append('confirmedName', uploadConfirmName.trim());
    if (uploadNotes.trim()) fd.append('notes', uploadNotes.trim());
    if (uploadFile) fd.append('image', uploadFile);
    return fd;
  };

  const handleUploadPreviewOrApprove = async (actionName) => {
    if (!uploadTarget) return;
    setUploadError('');
    setUploadSaving(true);
    try {
      const fd = buildUploadFormData(actionName);
      const res = await curatePerfumeImage(uploadTarget._id, fd);
      if (actionName === 'PREVIEW') {
        setUploadPreviewCheck(res);
      } else {
        setBannerMsg({
          type: 'success',
          text: `Approved VERIFIED uploaded image for ${res.perfume.brand} — ${res.perfume.name}.`,
        });
        setUploadTarget(null);
        loadPerfumes();
        loadSummary();
      }
    } catch (err) {
      setUploadError(err.message || `Failed to ${actionName.toLowerCase()}`);
    } finally {
      setUploadSaving(false);
    }
  };

  const handleConfirmRecordAction = async () => {
    if (!confirmActionTarget) return;
    const { perfume, action, notes } = confirmActionTarget;
    try {
      const res = await curatePerfumeImage(perfume._id, {
        action,
        notes: notes?.trim() || undefined,
      });
      setBannerMsg({
        type: 'success',
        text:
          action === 'REMOVE_VERIFIED_IMAGE'
            ? `Removed verified image for ${perfume.brand} — ${perfume.name}; fell back cleanly to ${res.perfume.imageStatus}.`
            : `Updated image governance status for ${perfume.brand} — ${perfume.name} to ${res.perfume.imageStatus}.`,
      });
      setConfirmActionTarget(null);
      loadPerfumes();
      loadSummary();
    } catch (err) {
      setBannerMsg({ type: 'error', text: err.message || 'Action failed' });
      setConfirmActionTarget(null);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: '#faf7f2' }}>
      <Header />

      <main className="shell" style={{ flex: 1, padding: '32px 0 64px' }}>
        {/* Header & Auth Pill */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14, marginBottom: 22 }}>
          <div>
            <Link to="/admin" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#7b5f35', fontSize: 12.5, fontWeight: 700, textDecoration: 'none', marginBottom: 6 }}>
              <ArrowLeft size={14} />
              <span>Back to Admin Console</span>
            </Link>
            <h1 style={{ margin: 0, fontFamily: "'Playfair Display', Georgia, serif", fontSize: 28, color: '#1a140e' }}>
              Perfume Image Curation Studio
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: 13.5, color: '#6e6255' }}>
              Admin-controlled verification against Wikimedia Commons (CC0 / CC BY / CC BY-SA / PD) or authorized brand assets. Zero automatic bulk replacement.
            </p>
          </div>

          {isAdmin ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#ecfdf5', border: '1px solid #a7f3d0', padding: '8px 14px', borderRadius: 999 }}>
              <ShieldCheck size={16} color="#047857" />
              <span style={{ fontSize: 12.5, fontWeight: 700, color: '#065f46' }}>
                Admin: {session.user.email}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                style={{ background: '#fff', border: '1px solid #a7f3d0', borderRadius: 999, padding: '3px 9px', fontSize: 11, fontWeight: 700, color: '#047857', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >
                <LogOut size={11} /> Sign Out
              </button>
            </div>
          ) : (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', padding: '8px 14px', borderRadius: 999, fontSize: 12.5, fontWeight: 700 }}>
              <Lock size={14} />
              <span>Admin Authentication Required for Curation</span>
            </div>
          )}
        </div>

        {/* Inline Admin Authentication Panel when not signed in as admin */}
        {!isAdmin && (
          <form
            onSubmit={handleAdminSignIn}
            style={{
              background: '#ffffff',
              border: '1px solid #e6d6c1',
              borderRadius: 14,
              padding: '16px 20px',
              marginBottom: 20,
              display: 'flex',
              alignItems: 'flex-end',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div style={{ flex: '1 1 200px' }}>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#6e6255', textTransform: 'uppercase', marginBottom: 4 }}>
                Admin Email
              </label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="admin@motiwalaperfumes.com"
                style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #ddd2c4', fontSize: 13 }}
              />
            </div>
            <div style={{ flex: '1 1 180px' }}>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#6e6255', textTransform: 'uppercase', marginBottom: 4 }}>
                Password
              </label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
                style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #ddd2c4', fontSize: 13 }}
              />
            </div>
            <button
              type="submit"
              disabled={loggingIn}
              className="primary-btn"
              style={{ padding: '10px 18px', fontSize: 13 }}
            >
              <ShieldCheck size={14} />
              <span>{loggingIn ? 'Signing In...' : 'Sign In as Admin'}</span>
            </button>
            {loginError && (
              <div style={{ width: '100%', fontSize: 12.5, color: '#b91c1c', fontWeight: 600 }}>{loginError}</div>
            )}
          </form>
        )}

        {/* Governance Stats & Conceptual Source Priority */}
        {summary && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 10, marginBottom: 14 }}>
            {[
              ['Total Perfumes', summary.total || 0, '#1e293b'],
              ['Verified', summary.byStatus?.VERIFIED || 0, '#047857'],
              ['Unverified Legacy', summary.byStatus?.UNVERIFIED_LEGACY || 0, '#b45309'],
              ['Broken', summary.byStatus?.BROKEN || 0, '#b91c1c'],
              ['Missing / Placeholder', summary.byStatus?.PLACEHOLDER || 0, '#475569'],
              ['Rejected', summary.byStatus?.REJECTED || 0, '#991b1b'],
            ].map(([label, val, col]) => (
              <div key={label} style={{ background: '#ffffff', border: '1px solid #eadfd1', borderRadius: 12, padding: '10px 14px' }}>
                <div style={{ fontSize: 11, color: '#786d60', fontWeight: 600 }}>{label}</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: col }}>{Number(val).toLocaleString()}</div>
              </div>
            ))}
          </div>
        )}

        <div style={{ background: '#ffffff', border: '1px solid #eadfd1', borderRadius: 12, padding: '10px 14px', marginBottom: 18, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 12, color: '#5c5042' }}>
          <Info size={14} color="#7b5f35" />
          <strong>Conceptual Source Priority (Manual Admin Approval Required):</strong>
          {CONCEPTUAL_IMAGE_PRIORITY.map((p, idx) => (
            <span key={p.key} style={{ background: '#faf7f2', border: '1px solid #eadfd1', borderRadius: 999, padding: '2px 9px', fontWeight: 600 }}>
              {p.rank}. {p.label}{idx < CONCEPTUAL_IMAGE_PRIORITY.length - 1 ? '' : ''}
            </span>
          ))}
        </div>

        {/* Feedback Banner */}
        {bannerMsg.text && (
          <div
            style={{
              marginBottom: 16,
              padding: '11px 16px',
              borderRadius: 10,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: bannerMsg.type === 'error' ? '#fef2f2' : '#ecfdf5',
              border: `1px solid ${bannerMsg.type === 'error' ? '#fecaca' : '#a7f3d0'}`,
              color: bannerMsg.type === 'error' ? '#991b1b' : '#065f46',
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {bannerMsg.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
              <span>{bannerMsg.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerMsg({ type: '', text: '' })}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontWeight: 700 }}
            >
              ✕
            </button>
          </div>
        )}

        {/* Filter Bar */}
        <div style={{ background: '#ffffff', border: '1px solid #eadfd1', borderRadius: 14, padding: '14px 16px', marginBottom: 18, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '2 1 240px' }}>
            <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#948675' }} />
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search perfume name or brand (e.g. Mugler Alien, Dior Sauvage)..."
              style={{ width: '100%', padding: '9px 12px 9px 36px', borderRadius: 9, border: '1px solid #ddd2c4', fontSize: 13 }}
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            style={{ padding: '9px 12px', borderRadius: 9, border: '1px solid #ddd2c4', fontSize: 13, background: '#fff' }}
            aria-label="Filter by image status"
          >
            <option value="ALL">All Statuses</option>
            <option value="PLACEHOLDER">Missing / Placeholder</option>
            <option value="UNVERIFIED_LEGACY">Unverified Legacy</option>
            <option value="BROKEN">Broken Telemetry</option>
            <option value="VERIFIED">Verified</option>
            <option value="REJECTED">Rejected</option>
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value);
              setPage(1);
            }}
            style={{ padding: '9px 12px', borderRadius: 9, border: '1px solid #ddd2c4', fontSize: 13, background: '#fff' }}
            aria-label="Filter by image source"
          >
            <option value="ALL">All Sources</option>
            <option value="BRAND_OFFICIAL">Brand Official</option>
            <option value="LICENSED_PARTNER">Licensed Partner</option>
            <option value="WIKIMEDIA_COMMONS">Wikimedia Commons</option>
            <option value="EXISTING_DATASET">Existing Dataset</option>
            <option value="NONE">None</option>
          </select>

          <select
            value={limit}
            onChange={(e) => {
              setLimit(Number(e.target.value));
              setPage(1);
            }}
            style={{ padding: '9px 12px', borderRadius: 9, border: '1px solid #ddd2c4', fontSize: 13, background: '#fff' }}
            aria-label="Page size"
          >
            <option value={24}>24 / page</option>
            <option value={48}>48 / page</option>
            <option value={96}>96 / page</option>
          </select>
        </div>

        {/* Results Count */}
        <div style={{ fontSize: 12.5, color: '#6e6255', marginBottom: 10 }}>
          Showing <strong>{perfumes.length}</strong> of <strong>{(pagination.total || 0).toLocaleString()}</strong> matching records
        </div>

        {/* Perfume Rows */}
        {loading ? (
          <div style={{ background: '#ffffff', border: '1px solid #eadfd1', borderRadius: 14, padding: 36, textAlign: 'center', color: '#786d60' }}>
            <Loader2 size={24} className="ar-spin" style={{ marginBottom: 8 }} />
            <div>Loading catalog governance view...</div>
          </div>
        ) : perfumes.length === 0 ? (
          <div style={{ background: '#ffffff', border: '1px solid #eadfd1', borderRadius: 14, padding: 36, textAlign: 'center', color: '#786d60' }}>
            No perfumes match the selected search or status filters.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {perfumes.map((p) => {
              const badge = STATUS_BADGE_COLORS[p.imageStatus] || STATUS_BADGE_COLORS.PLACEHOLDER;
              return (
                <div
                  key={p._id}
                  className="mp-curation-row"
                  style={{
                    background: '#ffffff',
                    border: '1px solid #eadfd1',
                    borderRadius: 12,
                    padding: '12px 16px',
                    display: 'grid',
                    gridTemplateColumns: 'auto 1.5fr 1fr 1fr auto',
                    gap: 14,
                    alignItems: 'center',
                  }}
                >
                  <RowThumb perfume={p} />

                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: '#7b5f35', letterSpacing: '0.06em' }}>
                      {p.brand}
                    </div>
                    <strong style={{ fontSize: 14.5, color: '#1a140e', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {p.name}
                    </strong>
                    <div style={{ fontSize: 11.5, color: '#786d60' }}>
                      {p.gender || 'Unisex'} {p.year ? `· ${p.year}` : ''} {p.fragranticaId ? `· ID #${p.fragranticaId}` : ''}
                    </div>
                  </div>

                  <div>
                    <span
                      style={{
                        display: 'inline-block',
                        fontSize: 10.5,
                        fontWeight: 800,
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: badge.bg,
                        color: badge.text,
                        border: `1px solid ${badge.border}`,
                        marginBottom: 4,
                      }}
                    >
                      {formatImageStatusLabel(p.imageStatus)}
                    </span>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>
                      Source: <strong>{formatImageSourceLabel(p.imageSource)}</strong>
                    </div>
                  </div>

                  <div style={{ fontSize: 11.5, color: '#64748b' }}>
                    <div>License: {formatImageLicenseLabel(p.imageLicense)}</div>
                    {p.urls?.fragrantica && (
                      <a
                        href={p.urls.fragrantica}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: '#7b5f35', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4, textDecoration: 'none', marginTop: 2 }}
                      >
                        <span>Fragrantica</span>
                        <ExternalLink size={11} />
                      </a>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      onClick={() => handleOpenWikimedia(p)}
                      disabled={!isAdmin}
                      title={isAdmin ? 'Search Wikimedia Commons candidates' : 'Sign in as admin first'}
                      style={{ padding: '6px 10px', borderRadius: 7, border: '1px solid #ddd2c4', background: '#faf7f2', fontSize: 11.5, fontWeight: 700, color: '#2b2218', cursor: isAdmin ? 'pointer' : 'not-allowed', display: 'inline-flex', alignItems: 'center', gap: 4, opacity: isAdmin ? 1 : 0.5 }}
                    >
                      <Globe size={12} /> Find Alternative
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenUpload(p)}
                      disabled={!isAdmin}
                      title={isAdmin ? 'Upload authorized image' : 'Sign in as admin first'}
                      style={{ padding: '6px 10px', borderRadius: 7, border: '1px solid #a7f3d0', background: '#ecfdf5', fontSize: 11.5, fontWeight: 700, color: '#047857', cursor: isAdmin ? 'pointer' : 'not-allowed', display: 'inline-flex', alignItems: 'center', gap: 4, opacity: isAdmin ? 1 : 0.5 }}
                    >
                      <Upload size={12} /> Upload Image
                    </button>

                    <button
                      type="button"
                      onClick={() => setReviewTarget(p)}
                      style={{ padding: '6px 10px', borderRadius: 7, border: '1px solid #e2e8f0', background: '#ffffff', fontSize: 11.5, fontWeight: 700, color: '#334155', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                      <Eye size={12} /> Review
                    </button>

                    {p.imageStatus === 'VERIFIED' ? (
                      <button
                        type="button"
                        onClick={() => setConfirmActionTarget({ perfume: p, action: 'REMOVE_VERIFIED_IMAGE', notes: '' })}
                        disabled={!isAdmin}
                        style={{ padding: '6px 10px', borderRadius: 7, border: '1px solid #fecaca', background: '#fef2f2', fontSize: 11.5, fontWeight: 700, color: '#b91c1c', cursor: isAdmin ? 'pointer' : 'not-allowed', display: 'inline-flex', alignItems: 'center', gap: 4, opacity: isAdmin ? 1 : 0.5 }}
                      >
                        <Trash2 size={12} /> Remove Verified
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmActionTarget({ perfume: p, action: 'REJECT', notes: '' })}
                        disabled={!isAdmin}
                        style={{ padding: '6px 10px', borderRadius: 7, border: '1px solid #fecaca', background: '#fff', fontSize: 11.5, fontWeight: 700, color: '#b91c1c', cursor: isAdmin ? 'pointer' : 'not-allowed', display: 'inline-flex', alignItems: 'center', gap: 4, opacity: isAdmin ? 1 : 0.5 }}
                      >
                        <XCircle size={12} /> Reject
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div style={{ marginTop: 22 }}>
          <PerfumePagination
            page={page}
            totalPages={pagination.totalPages}
            onPageChange={(np) => setPage(np)}
          />
        </div>
      </main>

      {/* ==================== 1. REVIEW METADATA MODAL ==================== */}
      {reviewTarget && (
        <div className="ar-modal-backdrop" onClick={() => setReviewTarget(null)}>
          <div className="ar-modal" style={{ maxWidth: 640, padding: '22px 24px', borderRadius: 16 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 18, color: '#1a140e' }}>Image Governance Review</h3>
              <button type="button" onClick={() => setReviewTarget(null)} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}>✕</button>
            </div>
            <div className="mp-admin-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 12.5, background: '#faf7f2', padding: 14, borderRadius: 12, marginBottom: 14 }}>
              <div><strong>Brand:</strong> {reviewTarget.brand}</div>
              <div><strong>Name:</strong> {reviewTarget.name}</div>
              <div><strong>Gender:</strong> {reviewTarget.gender}</div>
              <div><strong>Year:</strong> {reviewTarget.year || 'N/A'}</div>
              <div><strong>Fragrantica ID:</strong> {reviewTarget.fragranticaId || 'N/A'}</div>
              <div>
                <strong>Fragrantica Link:</strong>{' '}
                {reviewTarget.urls?.fragrantica ? (
                  <a href={reviewTarget.urls.fragrantica} target="_blank" rel="noopener noreferrer">View Source</a>
                ) : 'N/A'}
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5, color: '#334155', wordBreak: 'break-all' }}>
              <div><strong>Image Status:</strong> {reviewTarget.imageStatus || 'UNCLASSIFIED'}</div>
              <div><strong>Image Source:</strong> {reviewTarget.imageSource || 'N/A'}</div>
              <div><strong>License:</strong> {reviewTarget.imageLicense || 'N/A'}</div>
              <div><strong>Attribution:</strong> {reviewTarget.imageAttribution || 'None'}</div>
              <div><strong>Primary URL:</strong> {reviewTarget.images?.primary || 'None'}</div>
              <div><strong>Preserved Legacy URL:</strong> {reviewTarget.images?.legacyPrimary || 'None'}</div>
              <div><strong>Source URL:</strong> {reviewTarget.imageSourceUrl || 'None'}</div>
              <div><strong>Source Page:</strong> {reviewTarget.imageSourcePageUrl || 'None'}</div>
              <div><strong>Checksum:</strong> {reviewTarget.imageChecksum || 'None'}</div>
              <div><strong>Dimensions:</strong> {reviewTarget.imageWidth && reviewTarget.imageHeight ? `${reviewTarget.imageWidth} × ${reviewTarget.imageHeight}px` : 'N/A'}</div>
              <div><strong>Approved By:</strong> {reviewTarget.imageApprovedBy || 'N/A'}</div>
              <div><strong>Approved Date:</strong> {reviewTarget.imageApprovedAt ? new Date(reviewTarget.imageApprovedAt).toLocaleString() : 'N/A'}</div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
              <Link
                to={`/perfumes/${encodeURIComponent(reviewTarget.slug || reviewTarget._id)}?admin=1`}
                className="secondary-btn"
                style={{ padding: '7px 14px', fontSize: 12.5, textDecoration: 'none' }}
              >
                Open Admin Detail Page
              </Link>
              <button type="button" onClick={() => setReviewTarget(null)} className="primary-btn" style={{ padding: '7px 14px', fontSize: 12.5 }}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 2. WIKIMEDIA COMMONS SEARCH MODAL ==================== */}
      {wikiTarget && (
        <div className="ar-modal-backdrop" onClick={() => setWikiTarget(null)}>
          <div className="ar-modal" style={{ maxWidth: 960, maxHeight: '90vh', display: 'flex', flexDirection: 'column', padding: 0, borderRadius: 16, overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '16px 22px', borderBottom: '1px solid #eadfd1', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#ffffff' }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: '#7b5f35' }}>
                  Wikimedia Commons Official API · Exact Product Identity Check
                </div>
                <h3 style={{ margin: '2px 0 0', fontSize: 18, color: '#1a140e' }}>
                  {wikiTarget.brand} — {wikiTarget.name} ({wikiTarget.gender}{wikiTarget.year ? `, ${wikiTarget.year}` : ''})
                </h3>
              </div>
              <button type="button" onClick={() => setWikiTarget(null)} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}>✕</button>
            </div>

            <div style={{ padding: '16px 22px', overflowY: 'auto', flex: 1 }}>
              <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
                <input
                  type="text"
                  value={wikiQuery}
                  onChange={(e) => setWikiQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && runWikimediaSearch(0)}
                  style={{ flex: '1 1 280px', padding: '9px 12px', borderRadius: 8, border: '1px solid #ddd2c4', fontSize: 13 }}
                />
                <button
                  type="button"
                  onClick={() => runWikimediaSearch(0)}
                  disabled={wikiLoading}
                  className="primary-btn"
                  style={{ padding: '9px 16px', fontSize: 13 }}
                >
                  {wikiLoading ? 'Searching...' : 'Search Commons'}
                </button>
              </div>

              {wikiError && (
                <div style={{ padding: 12, borderRadius: 8, background: '#fef2f2', color: '#991b1b', fontSize: 13, marginBottom: 14 }}>
                  {wikiError}
                </div>
              )}

              {selectedCandidate ? (
                <div style={{ background: '#faf7f2', border: '1px solid #ddd2c4', borderRadius: 12, padding: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                    <strong style={{ fontSize: 14, color: '#1a140e' }}>Review Candidate & Confirm Exact Product Identity</strong>
                    <button type="button" onClick={() => setSelectedCandidate(null)} style={{ fontSize: 12, color: '#7b5f35', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 700 }}>
                      ← Back to Candidates
                    </button>
                  </div>

                  <div className="mp-admin-wiki-grid" style={{ display: 'grid', gridTemplateColumns: '160px 1fr', gap: 16, alignItems: 'start' }}>
                    <img
                      src={selectedCandidate.thumbnailUrl}
                      alt={selectedCandidate.title}
                      style={{ width: 160, height: 160, objectFit: 'contain', background: '#fff', border: '1px solid #e2d7c5', borderRadius: 10, padding: 8 }}
                    />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5, minWidth: 0 }}>
                      <div><strong>File:</strong> {selectedCandidate.title}</div>
                      <div><strong>License:</strong> {selectedCandidate.license} ({selectedCandidate.normalizedLicense})</div>
                      <div><strong>Dimensions:</strong> {selectedCandidate.width} × {selectedCandidate.height}px</div>
                      <div><strong>Author:</strong> {selectedCandidate.author}</div>
                      <div>
                        <strong>Source Page:</strong>{' '}
                        <a href={selectedCandidate.sourcePageUrl} target="_blank" rel="noopener noreferrer" style={{ overflowWrap: 'anywhere' }}>{selectedCandidate.sourcePageUrl}</a>
                      </div>

                      <div className="mp-admin-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 6 }}>
                        <div>
                          <label style={{ display: 'block', fontSize: 11, fontWeight: 700 }}>Confirm Brand *</label>
                          <input value={wikiConfirmBrand} onChange={(e) => setWikiConfirmBrand(e.target.value)} style={{ width: '100%', padding: '7px 10px', borderRadius: 7, border: '1px solid #ddd2c4' }} />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: 11, fontWeight: 700 }}>Confirm Exact Perfume Name *</label>
                          <input value={wikiConfirmName} onChange={(e) => setWikiConfirmName(e.target.value)} style={{ width: '100%', padding: '7px 10px', borderRadius: 7, border: '1px solid #ddd2c4' }} />
                        </div>
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: 11, fontWeight: 700 }}>Required Attribution Text</label>
                        <input value={wikiAttribution} onChange={(e) => setWikiAttribution(e.target.value)} style={{ width: '100%', padding: '7px 10px', borderRadius: 7, border: '1px solid #ddd2c4' }} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: 11, fontWeight: 700 }}>Verification Notes (Optional)</label>
                        <input value={wikiNotes} onChange={(e) => setWikiNotes(e.target.value)} placeholder="Verified bottle shape & label match" style={{ width: '100%', padding: '7px 10px', borderRadius: 7, border: '1px solid #ddd2c4' }} />
                      </div>

                      {wikiModalError && (
                        <div style={{ padding: 8, borderRadius: 7, background: '#fef2f2', color: '#991b1b', fontWeight: 600 }}>{wikiModalError}</div>
                      )}

                      <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
                        <button
                          type="button"
                          onClick={handleApproveWikimedia}
                          disabled={wikiSaving}
                          className="primary-btn"
                          style={{ padding: '9px 18px', fontSize: 13 }}
                        >
                          <CheckCircle2 size={15} />
                          <span>{wikiSaving ? 'Downloading & Verifying...' : 'Approve & Store Image'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {wikiResults.length === 0 && !wikiLoading ? (
                    <div style={{ textAlign: 'center', color: '#786d60', padding: 24 }}>
                      No matching JPEG/PNG/WebP candidates found on Wikimedia Commons for "{wikiQuery}".
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
                      {wikiResults.map((c) => (
                        <div key={c.pageId} style={{ background: '#ffffff', border: '1px solid #eadfd1', borderRadius: 12, padding: 10, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11.5 }}>
                          <img
                            src={c.thumbnailUrl}
                            alt={c.title}
                            style={{ width: '100%', height: 140, objectFit: 'contain', background: '#faf7f2', borderRadius: 8 }}
                          />
                          <strong style={{ color: '#1a140e', wordBreak: 'break-word' }}>{c.title.replace(/^File:/, '')}</strong>
                          <div style={{ color: '#64748b' }}>Author: {c.author || 'Unknown'}</div>
                          <div style={{ color: c.licenseEligible ? '#047857' : '#b91c1c', fontWeight: 700 }}>
                            {c.licenseEligible ? `✓ ${c.license}` : `✕ ${c.license} (Blocked)`}
                          </div>
                          {c.width && c.height && (
                            <div style={{ color: '#64748b' }}>{c.width} × {c.height}px</div>
                          )}
                          <a href={c.sourcePageUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#7b5f35', fontWeight: 600 }}>
                            Wikimedia Page ↗
                          </a>
                          <button
                            type="button"
                            disabled={!c.licenseEligible}
                            onClick={() => handleSelectCandidate(c)}
                            className="primary-btn"
                            style={{ marginTop: 'auto', padding: '7px 10px', fontSize: 12, opacity: c.licenseEligible ? 1 : 0.4, cursor: c.licenseEligible ? 'pointer' : 'not-allowed' }}
                          >
                            Select Candidate
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {wikiNextOffset !== null && (
                    <div style={{ marginTop: 14, display: 'flex', justifyContent: 'space-between' }}>
                      <button
                        type="button"
                        disabled={wikiOffset === 0 || wikiLoading}
                        onClick={() => runWikimediaSearch(Math.max(0, wikiOffset - 12))}
                        className="secondary-btn"
                        style={{ padding: '6px 12px', fontSize: 12 }}
                      >
                        Prev Page
                      </button>
                      <button
                        type="button"
                        disabled={wikiLoading}
                        onClick={() => runWikimediaSearch(wikiNextOffset)}
                        className="secondary-btn"
                        style={{ padding: '6px 12px', fontSize: 12 }}
                      >
                        Next Page
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== 3. AUTHORIZED UPLOAD MODAL ==================== */}
      {uploadTarget && (
        <div className="ar-modal-backdrop" onClick={() => setUploadTarget(null)}>
          <div className="ar-modal" style={{ maxWidth: 680, maxHeight: '90vh', overflowY: 'auto', padding: '22px 24px', borderRadius: 16 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#047857', textTransform: 'uppercase' }}>Authorized Brand / Partner Upload</div>
                <h3 style={{ margin: '2px 0 0', fontSize: 18 }}>{uploadTarget.brand} — {uploadTarget.name}</h3>
              </div>
              <button type="button" onClick={() => setUploadTarget(null)} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}>✕</button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
              <div>
                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Image File (JPEG / PNG / WebP) *</label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    setUploadFile(f);
                    setUploadPreviewCheck(null);
                    setUploadPreviewUrl(f ? URL.createObjectURL(f) : '');
                  }}
                />
                {uploadPreviewUrl && (
                  <img src={uploadPreviewUrl} alt="Preview" style={{ marginTop: 8, maxHeight: 120, borderRadius: 8, border: '1px solid #ddd2c4' }} />
                )}
              </div>

              <div className="mp-admin-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Source Type *</label>
                  <select value={uploadSource} onChange={(e) => setUploadSource(e.target.value)} style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #ddd2c4' }}>
                    <option value="BRAND_OFFICIAL">Official Brand / Manufacturer</option>
                    <option value="LICENSED_PARTNER">Licensed Distributor / Partner</option>
                    <option value="WIKIMEDIA_COMMONS">Wikimedia Commons</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>License *</label>
                  <select value={uploadLicense} onChange={(e) => setUploadLicense(e.target.value)} style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #ddd2c4' }}>
                    <option value="BRAND_AUTHORIZED">Brand Authorized</option>
                    <option value="COMMERCIAL_LICENSE">Commercial License</option>
                    <option value="CC0">CC0 Public Domain</option>
                    <option value="PUBLIC_DOMAIN">Public Domain</option>
                    <option value="CC_BY_4_0">CC BY 4.0</option>
                    <option value="CC_BY_SA_4_0">CC BY-SA 4.0</option>
                  </select>
                </div>
              </div>

              <div className="mp-admin-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Confirm Exact Brand *</label>
                  <input value={uploadConfirmBrand} onChange={(e) => setUploadConfirmBrand(e.target.value)} style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #ddd2c4' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Confirm Exact Perfume Name *</label>
                  <input value={uploadConfirmName} onChange={(e) => setUploadConfirmName(e.target.value)} style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #ddd2c4' }} />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Source URL (Non-Fragrantica) *</label>
                <input value={uploadSourceUrl} onChange={(e) => setUploadSourceUrl(e.target.value)} placeholder="https://official-brand-presskit.example/asset.jpg" style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #ddd2c4' }} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Source / License Page URL {uploadSource === 'WIKIMEDIA_COMMONS' ? '*' : '(Optional)'}</label>
                <input value={uploadSourcePageUrl} onChange={(e) => setUploadSourcePageUrl(e.target.value)} placeholder="https://commons.wikimedia.org/wiki/File:..." style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #ddd2c4' }} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Attribution (Mandatory for CC BY / CC BY-SA)</label>
                <input value={uploadAttribution} onChange={(e) => setUploadAttribution(e.target.value)} placeholder="Press office / photographer credit" style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #ddd2c4' }} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>Notes (Optional)</label>
                <input value={uploadNotes} onChange={(e) => setUploadNotes(e.target.value)} style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #ddd2c4' }} />
              </div>

              {uploadPreviewCheck && (
                <div style={{ padding: 10, borderRadius: 8, background: uploadPreviewCheck.eligible ? '#ecfdf5' : '#fef2f2', fontSize: 12 }}>
                  <strong>Validation Preview:</strong>{' '}
                  {uploadPreviewCheck.binaryMeta
                    ? `${uploadPreviewCheck.binaryMeta.mimeType}, ${uploadPreviewCheck.binaryMeta.width}×${uploadPreviewCheck.binaryMeta.height}px, SHA-256 ${uploadPreviewCheck.binaryMeta.checksum.slice(0, 14)}...`
                    : 'Metadata valid'}
                  {uploadPreviewCheck.duplicateConflict && ` (Duplicate conflict with ${uploadPreviewCheck.duplicateConflict.slug})`}
                </div>
              )}

              {uploadError && (
                <div style={{ padding: 10, borderRadius: 8, background: '#fef2f2', color: '#991b1b', fontWeight: 600 }}>{uploadError}</div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
                <button
                  type="button"
                  disabled={uploadSaving}
                  onClick={() => handleUploadPreviewOrApprove('PREVIEW')}
                  className="secondary-btn"
                  style={{ padding: '8px 14px', fontSize: 12.5 }}
                >
                  Validate Preview
                </button>
                <button
                  type="button"
                  disabled={uploadSaving}
                  onClick={() => handleUploadPreviewOrApprove('APPROVE')}
                  className="primary-btn"
                  style={{ padding: '8px 16px', fontSize: 12.5 }}
                >
                  <CheckCircle2 size={14} />
                  <span>{uploadSaving ? 'Saving...' : 'Approve & Store'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 4. REJECT / REMOVE VERIFIED CONFIRM MODAL ==================== */}
      {confirmActionTarget && (
        <div className="ar-modal-backdrop" onClick={() => setConfirmActionTarget(null)}>
          <div className="ar-modal" style={{ maxWidth: 460, padding: '20px 22px', borderRadius: 14 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px', fontSize: 17 }}>
              {confirmActionTarget.action === 'REMOVE_VERIFIED_IMAGE'
                ? 'Remove Verified Image?'
                : 'Reject Image Record?'}
            </h3>
            <p style={{ margin: '0 0 12px', fontSize: 13, color: '#475569' }}>
              {confirmActionTarget.action === 'REMOVE_VERIFIED_IMAGE'
                ? `This clears the active verified image for ${confirmActionTarget.perfume.brand} — ${confirmActionTarget.perfume.name} and reverts cleanly to the preserved legacy image (if available) or neutral placeholder.`
                : `Mark ${confirmActionTarget.perfume.brand} — ${confirmActionTarget.perfume.name} image governance status as REJECTED.`}
            </p>
            <input
              type="text"
              placeholder="Optional admin reason/note..."
              value={confirmActionTarget.notes || ''}
              onChange={(e) => setConfirmActionTarget({ ...confirmActionTarget, notes: e.target.value })}
              style={{ width: '100%', padding: 8, borderRadius: 8, border: '1px solid #ddd2c4', marginBottom: 14, fontSize: 13 }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" onClick={() => setConfirmActionTarget(null)} className="secondary-btn" style={{ padding: '7px 14px', fontSize: 12.5 }}>
                Cancel
              </button>
              <button type="button" onClick={handleConfirmRecordAction} className="primary-btn" style={{ padding: '7px 14px', fontSize: 12.5, background: '#b91c1c' }}>
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
