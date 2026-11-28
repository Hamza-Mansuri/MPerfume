import React from 'react';

/**
 * Reusable neutral MPerfume flacon SVG placeholder.
 * Never substitutes unrelated bottles, flankers, or stock photography.
 */
export default function PerfumeFlaconPlaceholder({
  brand = '',
  name = '',
  variant = 'card',
  subtitle = '',
}) {
  if (variant === 'thumb') {
    return (
      <div
        title={`${brand || 'Fragrance'} ${name || ''}`.trim()}
        aria-label="Neutral fragrance flacon placeholder"
        style={{
          width: 34,
          height: 34,
          borderRadius: 6,
          background: 'radial-gradient(ellipse at center, #ffffff 20%, #f3ebdf 100%)',
          border: '1px solid #e2d7c5',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <svg
          viewBox="0 0 100 140"
          width="18"
          height="24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          style={{ color: '#c4a673' }}
        >
          <rect x="40" y="8" width="20" height="16" rx="3" stroke="currentColor" strokeWidth="4" fill="#f8f1e5" />
          <rect
            x="36"
            y="24"
            width="28"
            height="6"
            rx="2"
            stroke="currentColor"
            strokeWidth="4"
            fill="currentColor"
            fillOpacity="0.25"
          />
          <path
            d="M24 45 C24 40, 76 40, 76 45 L82 122 C82 130, 74 134, 50 134 C26 134, 18 130, 18 122 Z"
            stroke="currentColor"
            strokeWidth="4"
            fill="#fcf8f0"
          />
        </svg>
      </div>
    );
  }

  const isDetail = variant === 'detail';
  const strokeMain = isDetail ? '2.5' : '2.2';

  return (
    <div className={isDetail ? 'perfume-card-placeholder pdp-placeholder-wrap' : 'perfume-card-placeholder'}>
      <svg
        className={isDetail ? 'perfume-flacon-svg pdp-flacon-svg' : 'perfume-flacon-svg'}
        viewBox="0 0 100 140"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect x="40" y="8" width="20" height="16" rx="3" stroke="currentColor" strokeWidth={strokeMain} fill="#f8f1e5" />
        <rect
          x="36"
          y="24"
          width="28"
          height="6"
          rx="2"
          stroke="currentColor"
          strokeWidth={strokeMain}
          fill="currentColor"
          fillOpacity="0.25"
        />
        <rect
          x="44"
          y="30"
          width="12"
          height="10"
          stroke="currentColor"
          strokeWidth={isDetail ? '2' : '1.8'}
          fill="#eedec8"
        />
        <path
          d="M24 45 C24 40, 76 40, 76 45 L82 122 C82 130, 74 134, 50 134 C26 134, 18 130, 18 122 Z"
          stroke="currentColor"
          strokeWidth={strokeMain}
          fill="#fcf8f0"
        />
        <path
          d="M22 75 C36 78, 64 72, 78 75 L80 120 C80 127, 72 130, 50 130 C28 130, 20 127, 20 120 Z"
          fill="currentColor"
          fillOpacity="0.12"
        />
        <circle cx="50" cy="88" r="14" stroke="currentColor" strokeWidth={isDetail ? '1.8' : '1.6'} fill="#ffffff" />
        <text
          x="50"
          y="92"
          textAnchor="middle"
          fontSize="11"
          fontFamily="'Playfair Display', serif"
          fontWeight="700"
          fill="currentColor"
        >
          MP
        </text>
      </svg>
      {brand && <span className="perfume-placeholder-brand">{brand}</span>}
      {name && <strong className="perfume-placeholder-name">{name}</strong>}
      {subtitle && <span className="pdp-flacon-artisan-note">{subtitle}</span>}
    </div>
  );
}
