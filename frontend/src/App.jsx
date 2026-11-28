import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
}

const HomePage = lazy(() => import('./pages/HomePage.jsx'));
const ShopPage = lazy(() => import('./pages/ShopPage.jsx'));
const AiDiscoveryPage = lazy(() => import('./pages/AiDiscoveryPage.jsx'));
const ProductPage = lazy(() => import('./pages/ProductPage.jsx'));
const PerfumesPage = lazy(() => import('./pages/PerfumesPage.jsx'));
const PerfumeDetailPage = lazy(() => import('./pages/PerfumeDetailPage.jsx'));
const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const AdminPage = lazy(() => import('./pages/AdminPage.jsx'));
const AdminImageCurationPage = lazy(() => import('./pages/AdminImageCurationPage.jsx'));

// AR (Admin Rights) Portal
const ArLayout = lazy(() => import('./layouts/ArLayout.jsx'));
const AddStockPage = lazy(() => import('./pages/ar/AddStockPage.jsx'));
const ViewStockPage = lazy(() => import('./pages/ar/ViewStockPage.jsx'));
const InventoryManagementPage = lazy(() => import('./pages/ar/InventoryManagementPage.jsx'));
const SearchProductPage = lazy(() => import('./pages/ar/SearchProductPage.jsx'));
const SuppliersPage = lazy(() => import('./pages/ar/SuppliersPage.jsx'));
const ShopLocatorPage = lazy(() => import('./pages/ar/ShopLocatorPage.jsx'));
const ProductAddressPage = lazy(() => import('./pages/ar/ProductAddressPage.jsx'));
const ArProductsPage = lazy(() => import('./pages/ar/ArProductsPage.jsx'));
const TrialsPage = lazy(() => import('./pages/ar/TrialsPage.jsx'));
const RejectedTrialsPage = lazy(() => import('./pages/ar/RejectedTrialsPage.jsx'));
const AppointmentsPage = lazy(() => import('./pages/ar/AppointmentsPage.jsx'));
const FragranceIntelligencePage = lazy(() => import('./pages/ar/FragranceIntelligencePage.jsx'));

export default function App() {
  return (
    <Suspense
      fallback={
        <main
          style={{
            minHeight: '75vh',
            display: 'grid',
            placeItems: 'center',
            background: '#fffdfa',
          }}
        >
          <div
            style={{ width: 120, height: 4, background: '#e6d4bb', borderRadius: 20 }}
            role="status"
            aria-label="Loading page"
          />
        </main>
      }
    >
      <ScrollToTop />
      <Routes>
        {/* Public Storefront Routes */}
        <Route path="/" element={<HomePage />} />
        <Route path="/shop" element={<ShopPage />} />
        <Route path="/ai-discovery" element={<AiDiscoveryPage />} />
        <Route path="/discover" element={<Navigate to="/ai-discovery" replace />} />
        <Route path="/finder" element={<Navigate to="/ai-discovery" replace />} />
        <Route path="/product/:slug" element={<ProductPage />} />
        <Route path="/perfumes" element={<PerfumesPage />} />
        <Route path="/perfumes/:identifier" element={<PerfumeDetailPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/admin/perfumes/images" element={<AdminImageCurationPage />} />

        {/* AR (Admin Rights) Business & Stock Portal */}
        <Route path="/ar" element={<ArLayout />}>
          <Route index element={<Navigate to="/ar/stock/add" replace />} />
          <Route path="stock" element={<Navigate to="/ar/stock/view" replace />} />
          <Route path="stock/add" element={<AddStockPage />} />
          <Route path="stock/view" element={<ViewStockPage />} />
          <Route path="stock/inventory" element={<InventoryManagementPage />} />
          <Route path="stock/suppliers" element={<SuppliersPage />} />
          <Route path="stock/locator" element={<ShopLocatorPage />} />
          <Route path="stock/address" element={<ProductAddressPage />} />
          <Route path="stock/search" element={<ShopLocatorPage />} />
          {/* Trial & Testing System Routes */}
          <Route path="trials" element={<TrialsPage />} />
          <Route path="trials/rejected" element={<RejectedTrialsPage />} />
          {/* Supplier Appointments & Meetings */}
          <Route path="appointments" element={<AppointmentsPage />} />
          {/* Confidential Fragrance Intelligence */}
          <Route path="fragrance-intelligence" element={<FragranceIntelligencePage />} />
          <Route path="fragrance-intelligence/:id" element={<FragranceIntelligencePage />} />
          {/* Backward compatibility redirects */}
          <Route path="cno" element={<Navigate to="/ar/stock/add" replace />} />
          <Route path="cno-list" element={<Navigate to="/ar/stock/view" replace />} />
          <Route path="products" element={<ArProductsPage />} />
          <Route path="store-products" element={<Navigate to="/ar/products" replace />} />
        </Route>

        {/* Fallback to Home */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
