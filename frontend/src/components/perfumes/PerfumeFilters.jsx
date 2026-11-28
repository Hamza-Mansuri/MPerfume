import React, { useState } from 'react';
import { Search, X, SlidersHorizontal, ChevronDown, ChevronUp } from 'lucide-react';

export default function PerfumeFilters({
  filters,
  facets,
  onFilterChange,
  onClearFilters,
  totalResults
}) {
  const { q, brand, gender, minRating, accord, era, hasImage, sort } = filters;
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const brandsList = facets?.brands || [];
  const accordsList = facets?.accords || [];

  const activeCount = [
    q,
    brand !== 'All' ? brand : null,
    gender !== 'All' ? gender : null,
    minRating !== 'All' ? minRating : null,
    accord !== 'All' ? accord : null,
    era !== 'All' ? era : null,
    hasImage ? 'hasImage' : null
  ].filter(Boolean).length;

  return (
    <div className="perfumes-filter-bar">
      {/* Search Input Row & Mobile Toggle Header */}
      <div className="perfumes-search-row">
        <div className="perfumes-search-input-wrap">
          <Search size={17} className="perfumes-search-icon" />
          <input
            type="text"
            className="perfumes-search-input"
            value={q}
            onChange={(e) => onFilterChange('q', e.target.value)}
            placeholder="Search across 74,000+ fragrances by name, house, or notes (e.g. Sauvage, Tom Ford, Oud)..."
            aria-label="Search fragrances"
          />
          {q && (
            <button
              type="button"
              className="perfumes-clear-search-btn"
              onClick={() => onFilterChange('q', '')}
              aria-label="Clear search query"
            >
              <X size={15} />
            </button>
          )}
        </div>

        {/* Mobile Filter Toggle Button */}
        <button
          type="button"
          className="perfumes-mobile-filter-toggle"
          onClick={() => setMobileExpanded((prev) => !prev)}
          aria-expanded={mobileExpanded}
          aria-label="Toggle filter controls"
        >
          <SlidersHorizontal size={15} />
          <span>Filters</span>
          {activeCount > 0 && <span className="perfumes-mobile-active-badge">{activeCount}</span>}
          {mobileExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
      </div>

      {/* Filter Controls Grid (Always visible on desktop, toggleable on mobile) */}
      <div className={`perfumes-filters-grid ${mobileExpanded ? 'mobile-open' : ''}`}>
        {/* House / Brand Selector */}
        <div className="perfumes-filter-field">
          <label htmlFor="brand-filter">House / Brand</label>
          <select
            id="brand-filter"
            className="perfumes-filter-select"
            value={brand}
            onChange={(e) => onFilterChange('brand', e.target.value)}
          >
            <option value="All">All Houses ({brandsList.length ? `${brandsList.length}+` : 'All'})</option>
            {brandsList.map((b) => (
              <option key={b.name} value={b.name}>
                {b.name} ({b.count})
              </option>
            ))}
          </select>
        </div>

        {/* Gender Filter */}
        <div className="perfumes-filter-field">
          <label htmlFor="gender-filter">Gender Profile</label>
          <select
            id="gender-filter"
            className="perfumes-filter-select"
            value={gender}
            onChange={(e) => onFilterChange('gender', e.target.value)}
          >
            <option value="All">All Genders</option>
            <option value="Women">Women</option>
            <option value="Men">Men</option>
            <option value="Unisex">Unisex</option>
          </select>
        </div>

        {/* Accord Filter */}
        <div className="perfumes-filter-field">
          <label htmlFor="accord-filter">Noble Accord</label>
          <select
            id="accord-filter"
            className="perfumes-filter-select"
            value={accord}
            onChange={(e) => onFilterChange('accord', e.target.value)}
          >
            <option value="All">All Accords</option>
            {accordsList.map((a) => (
              <option key={a.name} value={a.name}>
                ✦ {a.name}
              </option>
            ))}
          </select>
        </div>

        {/* Rating Filter */}
        <div className="perfumes-filter-field">
          <label htmlFor="rating-filter">Community Rating</label>
          <select
            id="rating-filter"
            className="perfumes-filter-select"
            value={minRating}
            onChange={(e) => onFilterChange('minRating', e.target.value)}
          >
            <option value="All">Any Rating</option>
            <option value="4.5">★ 4.5 & Above</option>
            <option value="4.0">★ 4.0 & Above</option>
            <option value="3.5">★ 3.5 & Above</option>
          </select>
        </div>

        {/* Launch Era Filter */}
        <div className="perfumes-filter-field">
          <label htmlFor="era-filter">Launch Era</label>
          <select
            id="era-filter"
            className="perfumes-filter-select"
            value={era}
            onChange={(e) => onFilterChange('era', e.target.value)}
          >
            <option value="All">All Release Years</option>
            <option value="2020s">2020s (Modern Releases)</option>
            <option value="2010s">2010 – 2019</option>
            <option value="2000s">2000 – 2009</option>
            <option value="1990s">1990 – 1999</option>
            <option value="vintage">Vintage (Pre-1990)</option>
          </select>
        </div>

        {/* Sort Order */}
        <div className="perfumes-filter-field">
          <label htmlFor="sort-filter">Sort Order</label>
          <select
            id="sort-filter"
            className="perfumes-filter-select"
            value={sort}
            onChange={(e) => onFilterChange('sort', e.target.value)}
          >
            <option value="popular">Most Popular / Reviewed</option>
            <option value="rating-desc">Highest Rated Score</option>
            <option value="newest">Newest Launch First</option>
            <option value="oldest">Oldest Heritage First</option>
            <option value="name-asc">Perfume Name (A to Z)</option>
            <option value="brand-asc">House Brand (A to Z)</option>
          </select>
        </div>
      </div>

      {/* Active Filter Chips & Photos Only Toggle */}
      <div className="perfumes-active-chips">
        <label className="perfumes-photo-toggle-label">
          <input
            type="checkbox"
            checked={hasImage}
            onChange={(e) => onFilterChange('hasImage', e.target.checked)}
            className="perfumes-photo-toggle-input"
          />
          <span className="perfumes-photo-toggle-custom" />
          <span>Photos Only</span>
        </label>

        {/* Chips for active filters */}
        {q && (
          <span className="perfumes-chip">
            Query: "{q}"
            <button type="button" onClick={() => onFilterChange('q', '')} aria-label="Remove search filter">
              <X size={12} />
            </button>
          </span>
        )}

        {brand !== 'All' && (
          <span className="perfumes-chip">
            House: {brand}
            <button type="button" onClick={() => onFilterChange('brand', 'All')} aria-label="Remove brand filter">
              <X size={12} />
            </button>
          </span>
        )}

        {gender !== 'All' && (
          <span className="perfumes-chip">
            Gender: {gender}
            <button type="button" onClick={() => onFilterChange('gender', 'All')} aria-label="Remove gender filter">
              <X size={12} />
            </button>
          </span>
        )}

        {accord !== 'All' && (
          <span className="perfumes-chip">
            Accord: {accord}
            <button type="button" onClick={() => onFilterChange('accord', 'All')} aria-label="Remove accord filter">
              <X size={12} />
            </button>
          </span>
        )}

        {minRating !== 'All' && (
          <span className="perfumes-chip">
            Rating: ★ {minRating}+
            <button type="button" onClick={() => onFilterChange('minRating', 'All')} aria-label="Remove rating filter">
              <X size={12} />
            </button>
          </span>
        )}

        {era !== 'All' && (
          <span className="perfumes-chip">
            Era: {era}
            <button type="button" onClick={() => onFilterChange('era', 'All')} aria-label="Remove era filter">
              <X size={12} />
            </button>
          </span>
        )}

        {activeCount > 0 && (
          <button type="button" className="perfumes-reset-all-btn" onClick={onClearFilters}>
            Clear All ({activeCount})
          </button>
        )}
      </div>
    </div>
  );
}
