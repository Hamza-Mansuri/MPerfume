import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Star, ArrowRight } from 'lucide-react';
import { resolvePerfumeImage } from '../../utils/perfumeImage.js';
import { reportBrokenPerfumeImage } from '../../lib/api.js';
import PerfumeFlaconPlaceholder from './PerfumeFlaconPlaceholder.jsx';

export default function PerfumeCard({ perfume }) {
  const [imageError, setImageError] = useState(false);

  const identifier = perfume.slug || perfume.fragranticaId || perfume._id;
  const detailUrl = `/perfumes/${encodeURIComponent(identifier)}`;

  // Central image resolution (Verified > Legacy > Neutral Placeholder)
  const resolvedImage = resolvePerfumeImage(perfume);

  useEffect(() => {
    setImageError(false);
  }, [perfume._id, resolvedImage.url]);

  const handleImageError = () => {
    setImageError(true);
    if (resolvedImage.canReportBroken) {
      reportBrokenPerfumeImage(perfume);
    }
  };

  const ratingVal = perfume.rating?.value;
  const ratingCount = perfume.rating?.count;
  const hasRating = typeof ratingVal === 'number' && ratingVal > 0;
  const accordsList = perfume.accords || [];
  const notesList = perfume.notes?.all || [];

  return (
    <article className="perfume-card">
      {/* Flacon Image Stage */}
      <Link to={detailUrl} className="perfume-card-image-link" aria-label={`Explore ${perfume.name} by ${perfume.brand}`}>
        {!imageError && resolvedImage.url ? (
          <img
            src={resolvedImage.url}
            alt={`${perfume.brand} ${perfume.name}`}
            className="perfume-card-img"
            loading="lazy"
            referrerPolicy={resolvedImage.isLegacyExternal ? 'no-referrer' : undefined}
            onError={handleImageError}
          />
        ) : (
          <PerfumeFlaconPlaceholder brand={perfume.brand} name={perfume.name} variant="card" />
        )}

        {/* Refined Luxury Badges */}
        <div className="perfume-card-badges-row">
          {perfume.gender && (
            <span className="perfume-card-badge perfume-card-gender-badge">
              {perfume.gender}
            </span>
          )}
          {perfume.year && (
            <span className="perfume-card-badge perfume-card-year-badge">
              {perfume.year}
            </span>
          )}
        </div>
      </Link>

      {/* Card Information Body */}
      <div className="perfume-card-body">
        <p className="perfume-card-brand-eyebrow" title={perfume.brand}>
          {perfume.brand}
        </p>

        <h3 className="perfume-card-title" title={perfume.name}>
          <Link to={detailUrl}>{perfume.name}</Link>
        </h3>

        {/* Rating Row */}
        <div className="perfume-card-rating-row">
          {hasRating ? (
            <>
              <span className="perfume-rating-chip">
                <Star size={11} fill="#d4af37" color="#d4af37" />
                <span>{ratingVal.toFixed(2)}</span>
              </span>
              {ratingCount ? (
                <span className="perfume-rating-count">
                  ({ratingCount.toLocaleString()} {ratingCount === 1 ? 'vote' : 'votes'})
                </span>
              ) : null}
            </>
          ) : (
            <span className="perfume-rating-unrated">
              Artisanal Formulation
            </span>
          )}
        </div>

        {/* Accords Preview (up to 3) */}
        {accordsList.length > 0 && (
          <div className="perfume-card-accords">
            {accordsList.slice(0, 3).map((a, i) => (
              <span key={i} className="perfume-accord-pill">
                ✦ {a.name}
              </span>
            ))}
          </div>
        )}

        {/* Notes Preview (concise single/two-line) */}
        {notesList.length > 0 && (
          <p className="perfume-card-notes-preview">
            <span className="perfume-card-notes-label">Notes: </span>
            {notesList.slice(0, 4).join(' · ')}
            {notesList.length > 4 ? '…' : ''}
          </p>
        )}

        {/* Card Footer: Always pinned to bottom */}
        <div className="perfume-card-footer">
          <span className="perfume-card-category">
            {perfume.category || perfume.family || perfume.type || 'Fine Fragrance'}
          </span>
          <Link to={detailUrl} className="perfume-card-view-btn" aria-label={`View formulation of ${perfume.name}`}>
            <span>Explore</span>
            <ArrowRight size={13} />
          </Link>
        </div>
      </div>
    </article>
  );
}
