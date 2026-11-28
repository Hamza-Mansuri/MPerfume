import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function PerfumePagination({ page, totalPages, onPageChange }) {
  if (totalPages <= 1) return null;

  // Generate intelligent pagination range e.g. [1, '...', 4, 5, 6, '...', 3107]
  const getPageNumbers = () => {
    const pages = [];
    const maxVisible = 7;

    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);

      if (page > 3) pages.push('...');

      const start = Math.max(2, page - 1);
      const end = Math.min(totalPages - 1, page + 1);

      for (let i = start; i <= end; i++) {
        if (!pages.includes(i)) pages.push(i);
      }

      if (page < totalPages - 2) pages.push('...');
      pages.push(totalPages);
    }
    return pages;
  };

  const handleSelect = (newPage) => {
    if (newPage < 1 || newPage > totalPages || newPage === page) return;
    onPageChange(newPage);
  };

  return (
    <nav className="perfumes-pagination" aria-label="Catalog Pagination">
      <button
        type="button"
        className="perfumes-page-btn"
        onClick={() => handleSelect(page - 1)}
        disabled={page === 1}
        aria-label="Previous Page"
      >
        <ChevronLeft size={16} />
        <span>Prev</span>
      </button>

      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
        {getPageNumbers().map((pNum, idx) =>
          pNum === '...' ? (
            <span key={`dots-${idx}`} className="perfumes-page-ellipsis">
              …
            </span>
          ) : (
            <button
              key={pNum}
              type="button"
              className={`perfumes-page-number ${page === pNum ? 'active' : ''}`}
              onClick={() => handleSelect(pNum)}
              aria-label={`Page ${pNum}`}
              aria-current={page === pNum ? 'page' : undefined}
            >
              {pNum}
            </button>
          )
        )}
      </div>

      <button
        type="button"
        className="perfumes-page-btn"
        onClick={() => handleSelect(page + 1)}
        disabled={page === totalPages}
        aria-label="Next Page"
      >
        <span>Next</span>
        <ChevronRight size={16} />
      </button>
    </nav>
  );
}
