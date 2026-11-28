import React, { useEffect, useState } from 'react';
import { useParams, Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Star,
  ExternalLink,
  Sparkles,
  Layers,
  Leaf,
  Calendar,
  User,
  Compass,
  Share2,
  Check,
  Droplets,
  ShieldCheck,
  Sparkle
} from 'lucide-react';
import Header from '../components/Header.jsx';
import Footer from '../components/Footer.jsx';
import PerfumeFlaconPlaceholder from '../components/perfumes/PerfumeFlaconPlaceholder.jsx';
import { getPerfumeByIdentifier, reportBrokenPerfumeImage, getStoredAuthSession } from '../lib/api.js';
import {
  resolvePerfumeImage,
  formatImageSourceLabel,
  formatImageStatusLabel,
  formatImageLicenseLabel,
} from '../utils/perfumeImage.js';
import '../styles/perfumes.css';

/**
 * Format raw Fragrantica scraped text by restoring natural spacing
 * around words like "by", "is a", "was launched", and punctuation.
 */
function formatPerfumeDescription(raw) {
  if (!raw) return '';
  return raw
    .replace(/([a-zA-Z0-9])by([A-Z])/g, '$1 by $2')
    .replace(/([a-zA-Z0-9])is a/gi, '$1 is a')
    .replace(/([a-zA-Z0-9])is an/gi, '$1 is an')
    .replace(/([a-zA-Z0-9])was launched/gi, '$1 was launched')
    .replace(/\.([A-Z])/g, '. $1')
    .replace(/;([A-Z])/g, '; $1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Palette mapping for signature perfume accords to ensure luxury visual hierarchy.
 */
const ACCORD_PALETTE = {
  woody: { bg: '#efece6', border: '#ded7cb', text: '#4e3f30', dot: '#8f7353' },
  floral: { bg: '#faf0f4', border: '#edd5df', text: '#633748', dot: '#b56482' },
  'white floral': { bg: '#f7f6f1', border: '#e8e5db', text: '#4a4738', dot: '#948d70' },
  'yellow floral': { bg: '#fdfbf0', border: '#f2ecc9', text: '#5c5025', dot: '#c4ad4b' },
  citrus: { bg: '#fdf9ee', border: '#f3e6c0', text: '#5a4619', dot: '#cfa429' },
  amber: { bg: '#fbf4eb', border: '#eed8be', text: '#63381a', dot: '#c47435' },
  sweet: { bg: '#fcf2f4', border: '#eed5dc', text: '#662f3e', dot: '#bd5875' },
  fruity: { bg: '#faf2ee', border: '#ebd8ce', text: '#633522', dot: '#bd6a47' },
  musky: { bg: '#f4f3f6', border: '#dedbe4', text: '#433d4d', dot: '#827798' },
  powdery: { bg: '#f6f4f1', border: '#e6e1da', text: '#4d463e', dot: '#968a7c' },
  vanilla: { bg: '#fbf6ee', border: '#eedec2', text: '#594326', dot: '#b58c50' },
  aromatic: { bg: '#f1f5f2', border: '#d5e4db', text: '#2d4b3b', dot: '#579674' },
  fresh: { bg: '#eef6f8', border: '#cfe2e9', text: '#234856', dot: '#488fa6' },
  'fresh spicy': { bg: '#f7f4ed', border: '#e5ded0', text: '#4a3f28', dot: '#948154' },
  'warm spicy': { bg: '#fcf3ee', border: '#f0d7cb', text: '#693623', dot: '#c7623e' },
  leather: { bg: '#f3eee9', border: '#ded1c4', text: '#4a3729', dot: '#8a674d' },
  animalic: { bg: '#f1eee9', border: '#ddd6cd', text: '#453a30', dot: '#7d6b59' },
  balsamic: { bg: '#f4f1ec', border: '#e0d8cd', text: '#473d32', dot: '#806e5c' },
  earthy: { bg: '#f0ede6', border: '#ded8cc', text: '#3f392f', dot: '#756d58' },
  aquatic: { bg: '#edf5f8', border: '#cde1e8', text: '#204958', dot: '#428ba8' },
  ozonic: { bg: '#f0f7fb', border: '#cee5f2', text: '#254a5c', dot: '#4e97bd' },
  green: { bg: '#eff6f0', border: '#d2e7d5', text: '#284c2f', dot: '#4e985d' },
  smoky: { bg: '#efeeee', border: '#dedddd', text: '#383838', dot: '#6d6d6d' },
  mossy: { bg: '#eef3eb', border: '#d2e0cc', text: '#304529', dot: '#5b8251' },
  tobacco: { bg: '#f5eee6', border: '#e2cfbf', text: '#543b27', dot: '#966946' },
};

function getAccordStyle(name = '') {
  const key = name.toLowerCase().trim();
  return ACCORD_PALETTE[key] || {
    bg: '#f6f2eb',
    border: '#e4dbcd',
    text: '#4d3f32',
    dot: '#998369'
  };
}

export default function PerfumeDetailPage() {
  const { identifier } = useParams();
  const location = useLocation();
  const [perfume, setPerfume] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [imageError, setImageError] = useState(false);
  const [copied, setCopied] = useState(false);

  const isAdminDebug = (() => {
    const params = new URLSearchParams(location.search || '');
    if (params.get('admin') === '1' || params.get('debug') === '1') return true;
    try {
      const { user } = getStoredAuthSession();
      if (user?.role === 'admin') return true;
      return localStorage.getItem('ar_admin_debug') === 'true';
    } catch {
      return false;
    }
  })();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    setLoading(true);
    setError(null);
    setImageError(false);
    setCopied(false);

    let alive = true;
    getPerfumeByIdentifier(identifier)
      .then((data) => {
        if (!alive) return;
        if (!data) {
          setError('Perfume formulation not found in the global archive.');
        } else {
          setPerfume(data);
        }
      })
      .catch((err) => {
        if (alive) setError(err.message || 'Failed to load perfume details');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [identifier]);

  // Central image resolution (Verified > Legacy > Neutral Placeholder)
  const resolvedImage = resolvePerfumeImage(perfume);

  const handleDetailImageError = () => {
    setImageError(true);
    if (resolvedImage.canReportBroken && perfume) {
      reportBrokenPerfumeImage(perfume);
    }
  };

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  if (loading) {
    return (
      <div className="perfumes-page">
        <Header />
        <main className="shell pdp-shell">
          <div className="perfume-detail-skeleton-grid">
            <div className="perfume-skeleton-image-card" />
            <div className="perfume-skeleton-info-card">
              <div className="perfume-skeleton-line" style={{ width: '25%', height: '14px' }} />
              <div className="perfume-skeleton-line" style={{ width: '80%', height: '42px', margin: '8px 0 16px' }} />
              <div className="perfume-skeleton-line" style={{ width: '45%', height: '24px', marginBottom: '24px' }} />
              <div className="perfume-skeleton-line" style={{ width: '100%', height: '110px', marginBottom: '24px' }} />
              <div className="perfume-skeleton-line" style={{ width: '100%', height: '160px' }} />
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (error || !perfume) {
    return (
      <div className="perfumes-page">
        <Header />
        <main className="shell pdp-shell">
          <div className="perfumes-state-container">
            <div className="perfumes-state-icon">
              <Compass size={28} />
            </div>
            <h3>Fragrance Not Located</h3>
            <p>{error || 'The requested perfume formulation could not be found in our archive.'}</p>
            <Link to="/perfumes" className="primary-btn">
              <ArrowLeft size={16} /> Return to Fragrance Archive
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  // Structured Information & Fallback Handling
  const ratingVal = perfume.rating?.value;
  const ratingCount = perfume.rating?.count || perfume.reviewsCount;
  const hasRating = typeof ratingVal === 'number' && ratingVal > 0;

  const topNotes = perfume.notes?.top || [];
  const middleNotes = perfume.notes?.middle || [];
  const baseNotes = perfume.notes?.base || [];
  const allNotes = perfume.notes?.all || [];
  const hasTieredNotes = topNotes.length > 0 || middleNotes.length > 0 || baseNotes.length > 0;
  const hasAnyNotes = hasTieredNotes || allNotes.length > 0;

  const accords = perfume.accords || [];
  const perfumers = perfume.perfumers || [];
  const formattedDescription = formatPerfumeDescription(perfume.description);

  return (
    <div className="perfumes-page">
      <Header />

      <main className="shell pdp-shell">
        {/* Luxury Breadcrumb Navigation */}
        <nav className="pdp-breadcrumb" aria-label="Breadcrumb">
          <div className="pdp-breadcrumb-links">
            <Link to="/">Home</Link>
            <span className="pdp-breadcrumb-sep">/</span>
            <Link to="/perfumes">Fragrance Archive</Link>
            <span className="pdp-breadcrumb-sep">/</span>
            <Link to={`/perfumes?brand=${encodeURIComponent(perfume.brand)}`}>{perfume.brand}</Link>
            <span className="pdp-breadcrumb-sep">/</span>
            <span className="pdp-breadcrumb-current">{perfume.name}</span>
          </div>

          <div className="pdp-breadcrumb-actions">
            <button
              type="button"
              className="pdp-share-btn"
              onClick={handleShare}
              title="Copy link to this fragrance"
              aria-label="Share fragrance"
            >
              {copied ? <Check size={14} color="#2e7d32" /> : <Share2 size={14} />}
              <span>{copied ? 'Link Copied' : 'Share'}</span>
            </button>
            <Link to="/perfumes" className="pdp-back-pill" title="Browse full archive">
              <ArrowLeft size={13} />
              <span>Archive</span>
            </Link>
          </div>
        </nav>

        {/* 2-Column Luxury Editorial Grid */}
        <section className="perfume-detail-grid">
          {/* =================================================================
              LEFT COLUMN: Single Verified Primary Flacon & Provenance Verification
              ================================================================= */}
          <div className="perfume-detail-gallery">
            <div className="perfume-detail-main-img-card">
              {/* Luxury Authentic Archive Badge */}
              <div className="perfume-image-seal-badge">
                <ShieldCheck size={13} />
                <span>Formulation Archive</span>
              </div>

              {/* Verified / Legacy Image or Neutral Placeholder */}
              {!imageError && resolvedImage.url ? (
                <img
                  src={resolvedImage.url}
                  alt={`${perfume.brand} ${perfume.name}`}
                  className="perfume-detail-img"
                  loading="eager"
                  referrerPolicy={resolvedImage.isLegacyExternal ? 'no-referrer' : undefined}
                  onError={handleDetailImageError}
                />
              ) : (
                <PerfumeFlaconPlaceholder
                  brand={perfume.brand}
                  name={perfume.name}
                  variant="detail"
                  subtitle="Artisanal Flacon Presentation"
                />
              )}
            </div>

            {/* Subtle Provenance & Source Verification Card */}
            {perfume.urls?.fragrantica && (
              <div className="perfume-source-card">
                <div className="perfume-source-info">
                  <div className="perfume-source-title-row">
                    <ShieldCheck size={14} className="perfume-source-shield" />
                    <strong>Archival Provenance Verification</strong>
                  </div>
                  <p>
                    Cross-referenced record in the Fragrantica Encyclopedia
                    {perfume.fragranticaId ? ` (#${perfume.fragranticaId})` : ''}.
                    {!imageError && resolvedImage.url && (
                      <span style={{ display: 'block', marginTop: 2, fontSize: 10.5, color: '#948675' }}>
                        {resolvedImage.tier === 'VERIFIED'
                          ? `Verified image · ${formatImageSourceLabel(resolvedImage.imageSource)}`
                          : `Image source: ${formatImageSourceLabel(resolvedImage.imageSource)}`}
                        {resolvedImage.tier === 'VERIFIED' && resolvedImage.imageAttribution
                          ? ` · Attribution: ${resolvedImage.imageAttribution}`
                          : ''}
                      </span>
                    )}
                  </p>
                </div>
                <a
                  href={perfume.urls.fragrantica}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="perfume-source-link"
                  aria-label="View original catalog record on Fragrantica"
                >
                  <span>View Source</span>
                  <ExternalLink size={12} />
                </a>
              </div>
            )}

            {/* Admin/Debug Image Governance Metadata (never shown prominently to regular shoppers) */}
            {isAdminDebug && (
              <div
                style={{
                  marginTop: 14,
                  padding: '14px 16px',
                  borderRadius: 12,
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  fontSize: 12,
                  color: '#334155',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ fontWeight: 800, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#475569' }}>
                  Image Governance Metadata (Admin)
                </div>
                <div>
                  <strong>Image Status:</strong> {formatImageStatusLabel(imageError ? 'BROKEN' : resolvedImage.imageStatus)}
                </div>
                <div>
                  <strong>Source:</strong> {formatImageSourceLabel(resolvedImage.imageSource)}
                </div>
                <div>
                  <strong>License:</strong> {formatImageLicenseLabel(resolvedImage.imageLicense)}
                </div>
                <div>
                  <strong>Attribution:</strong> {resolvedImage.imageAttribution || 'None'}
                </div>
                <div style={{ wordBreak: 'break-all' }}>
                  <strong>Source URL:</strong> {resolvedImage.imageSourceUrl || 'None'}
                </div>
                <div style={{ wordBreak: 'break-all' }}>
                  <strong>Source Page:</strong>{' '}
                  {resolvedImage.imageSourcePageUrl ? (
                    <a href={resolvedImage.imageSourcePageUrl} target="_blank" rel="noopener noreferrer">
                      {resolvedImage.imageSourcePageUrl}
                    </a>
                  ) : (
                    'None'
                  )}
                </div>
                <div style={{ wordBreak: 'break-all' }}>
                  <strong>Checksum (SHA-256):</strong> {resolvedImage.imageChecksum || 'None'}
                </div>
                <div>
                  <strong>Dimensions:</strong>{' '}
                  {resolvedImage.imageWidth && resolvedImage.imageHeight
                    ? `${resolvedImage.imageWidth} × ${resolvedImage.imageHeight}px`
                    : 'Not recorded'}
                </div>
                <div>
                  <strong>Approved By:</strong> {resolvedImage.imageApprovedBy || 'Not approved'}
                </div>
                <div>
                  <strong>Approved Date:</strong>{' '}
                  {resolvedImage.imageApprovedAt
                    ? new Date(resolvedImage.imageApprovedAt).toLocaleString()
                    : 'Not recorded'}
                </div>
                {resolvedImage.legacyPrimary && (
                  <div style={{ wordBreak: 'break-all' }}>
                    <strong>Preserved Legacy URL:</strong> {resolvedImage.legacyPrimary}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* =================================================================
              RIGHT COLUMN: Information Architecture & Olfactory Profile
              ================================================================= */}
          <div className="perfume-detail-info">
            {/* House Eyebrow */}
            <div className="perfume-brand-eyebrow-wrap">
              <Link
                to={`/perfumes?brand=${encodeURIComponent(perfume.brand)}`}
                className="perfume-detail-brand"
              >
                House of {perfume.brand}
              </Link>
            </div>

            {/* Perfume Title */}
            <h1 className="perfume-detail-title">{perfume.name}</h1>

            {/* Structured Metadata & Rating Bar */}
            <div className="perfume-detail-meta-bar">
              {perfume.gender && (
                <span className="perfume-meta-tag perfume-meta-gender">
                  <span>{perfume.gender}</span>
                </span>
              )}

              {perfume.year && (
                <span className="perfume-meta-tag">
                  <Calendar size={13} />
                  <span>Launched {perfume.year}</span>
                </span>
              )}

              {(perfume.category || perfume.family || perfume.type) && (
                <span className="perfume-meta-tag perfume-meta-family">
                  <span>{perfume.category || perfume.family || perfume.type}</span>
                </span>
              )}

              {perfume.country && (
                <span className="perfume-meta-tag">
                  <span>{perfume.country}</span>
                </span>
              )}

              {/* Rating Display */}
              {hasRating ? (
                <div className="perfume-detail-rating-pill" title={`Rated ${ratingVal.toFixed(2)} out of 5 stars`}>
                  <Star size={14} fill="#d4af37" color="#d4af37" />
                  <span className="perfume-rating-score">{ratingVal.toFixed(2)}</span>
                  <span className="perfume-rating-max">/ 5.0</span>
                  {ratingCount ? (
                    <span className="perfume-rating-votes">
                      ({ratingCount.toLocaleString()} {ratingCount === 1 ? 'rating' : 'ratings'})
                    </span>
                  ) : null}
                </div>
              ) : (
                <span className="perfume-meta-tag perfume-meta-unrated">
                  <span>Haute Artisanal · Formulation Archive</span>
                </span>
              )}
            </div>

            {/* ===============================================================
                SIGNATURE ACCORDS SECTION
                =============================================================== */}
            {accords.length > 0 && (
              <div className="perfume-detail-accords-section">
                <div className="perfume-section-eyebrow">
                  <Sparkles size={12} />
                  <span>Signature Olfactory Accords</span>
                </div>
                <div className="perfume-accords-grid">
                  {accords.map((a, i) => {
                    const style = getAccordStyle(a.name);
                    const hasScore = typeof a.score === 'number' && a.score > 0;
                    return (
                      <span
                        key={i}
                        className="perfume-detail-accord-pill"
                        style={{
                          background: style.bg,
                          borderColor: style.border,
                          color: style.text
                        }}
                      >
                        <span
                          className="perfume-accord-dot"
                          style={{ background: style.dot }}
                          aria-hidden="true"
                        />
                        <span className="perfume-accord-name">{a.name}</span>
                        {hasScore && (
                          <span
                            className="perfume-detail-accord-score"
                            style={{ color: style.dot }}
                          >
                            {a.score}%
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ===============================================================
                THE OLFACTORY NOTE ARCHITECTURE (PYRAMID)
                =============================================================== */}
            <section className="perfume-pyramid-section">
              <div className="perfume-pyramid-header">
                <h2 className="perfume-pyramid-title">The Olfactory Architecture</h2>
                <span className="perfume-pyramid-subtitle">
                  Harmonious progression from initial top spritz to the enduring drydown
                </span>
              </div>

              {hasTieredNotes ? (
                <div className="perfume-pyramid-tiers">
                  {topNotes.length > 0 && (
                    <div className="perfume-pyramid-tier">
                      <div className="perfume-tier-header">
                        <div className="perfume-tier-icon-wrap">
                          <Sparkles size={13} />
                        </div>
                        <div className="perfume-tier-meta">
                          <span className="perfume-tier-name">01 · Head / Top Notes</span>
                          <span className="perfume-tier-hint">The opening impression (0–15 mins)</span>
                        </div>
                      </div>
                      <div className="perfume-tier-notes">
                        {topNotes.map((n, i) => (
                          <span key={i} className="perfume-note-chip">
                            {n}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {middleNotes.length > 0 && (
                    <div className="perfume-pyramid-tier">
                      <div className="perfume-tier-header">
                        <div className="perfume-tier-icon-wrap">
                          <Layers size={13} />
                        </div>
                        <div className="perfume-tier-meta">
                          <span className="perfume-tier-name">02 · Heart & Core Notes</span>
                          <span className="perfume-tier-hint">The formulation's soul (2–6 hours)</span>
                        </div>
                      </div>
                      <div className="perfume-tier-notes">
                        {middleNotes.map((n, i) => (
                          <span key={i} className="perfume-note-chip">
                            {n}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {baseNotes.length > 0 && (
                    <div className="perfume-pyramid-tier">
                      <div className="perfume-tier-header">
                        <div className="perfume-tier-icon-wrap">
                          <Leaf size={13} />
                        </div>
                        <div className="perfume-tier-meta">
                          <span className="perfume-tier-name">03 · Base & Drydown Notes</span>
                          <span className="perfume-tier-hint">The enduring foundation (6+ hours)</span>
                        </div>
                      </div>
                      <div className="perfume-tier-notes">
                        {baseNotes.map((n, i) => (
                          <span key={i} className="perfume-note-chip">
                            {n}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : allNotes.length > 0 ? (
                <div className="perfume-pyramid-tier" style={{ borderBottom: 'none' }}>
                  <div className="perfume-tier-header">
                    <div className="perfume-tier-icon-wrap">
                      <Leaf size={13} />
                    </div>
                    <div className="perfume-tier-meta">
                      <span className="perfume-tier-name">Harmonious Olfactory Notes</span>
                      <span className="perfume-tier-hint">Complete artisanal formulation blend</span>
                    </div>
                  </div>
                  <div className="perfume-tier-notes">
                    {allNotes.map((n, i) => (
                      <span key={i} className="perfume-note-chip">
                        {n}
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="perfume-notes-confidential">
                  <Droplets size={16} className="perfume-confidential-icon" />
                  <p>
                    The proprietary botanical extract blend and olfactory structure for {perfume.name} are safeguarded
                    as confidential private formulation by the House of {perfume.brand}.
                  </p>
                </div>
              )}
            </section>

            {/* ===============================================================
                MASTER PERFUMER(S) / NOSE CREDIT (Render only if present)
                =============================================================== */}
            {perfumers.length > 0 && (
              <div className="perfume-perfumer-card">
                <div className="perfume-perfumer-icon-wrap">
                  <User size={16} />
                </div>
                <div className="perfume-perfumer-content">
                  <span className="perfume-perfumer-label">
                    Master Perfumer{perfumers.length > 1 ? 's' : ''} / Formulation Nose
                  </span>
                  <p className="perfume-perfumer-names">{perfumers.join(' & ')}</p>
                </div>
              </div>
            )}

            {/* ===============================================================
                FORMULATION NARRATIVE & CHARACTER (DESCRIPTION)
                =============================================================== */}
            {formattedDescription && (
              <div className="perfume-detail-desc">
                <span className="perfume-section-eyebrow">
                  <Sparkle size={12} />
                  <span>Formulation Narrative & Character</span>
                </span>
                <p className="perfume-desc-text">{formattedDescription}</p>
              </div>
            )}

            {/* ===============================================================
                MOTIWALA PERFUMES SCENT CONCIERGE CALLOUT
                =============================================================== */}
            <div className="perfume-concierge-callout">
              <div className="perfume-concierge-text">
                <span className="perfume-concierge-badge">Motiwala Artisanal Atelier</span>
                <h4>Appreciate this fragrance profile?</h4>
                <p>
                  Explore pure concentrated attars, bespoke flacons, and private formulations inspired by these noble notes.
                </p>
              </div>
              <div className="perfume-concierge-actions">
                <Link to="/ai-discovery" className="primary-btn pdp-ai-btn">
                  <Sparkles size={14} /> AI Scent Concierge
                </Link>
                <Link
                  to={`/perfumes?brand=${encodeURIComponent(perfume.brand)}`}
                  className="secondary-btn pdp-brand-btn"
                >
                  More from {perfume.brand}
                </Link>
              </div>
            </div>

            {/* Navigation Buttons */}
            <div className="perfume-detail-bottom-nav">
              <Link to="/perfumes" className="perfume-bottom-nav-link">
                <ArrowLeft size={14} /> Back to Complete Archive (74,548 Fragrances)
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
