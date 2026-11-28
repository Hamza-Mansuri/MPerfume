import React from 'react';
import ShopLocatorPage from './ShopLocatorPage.jsx';

/**
 * Backward compatibility wrapper for /ar/stock/search
 * Seamlessly renders the modernized ShopLocatorPage
 */
export default function SearchProductPage() {
  return <ShopLocatorPage />;
}
