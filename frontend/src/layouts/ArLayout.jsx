import React, { useState, useEffect } from 'react';
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom';
import {
  Layers,
  PlusCircle,
  ListFilter,
  ArrowLeft,
  ShieldCheck,
  Database,
  ExternalLink,
  Menu,
  X,
  FileSpreadsheet,
  Boxes,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  MapPin,
  Compass,
  Building2,
  MapPinPlus,
  FlaskConical,
  XCircle,
  Bell,
  CalendarDays,
} from 'lucide-react';
import { getTrialAlerts } from '../lib/api.js';
import { MeetingTimerProvider } from '../context/MeetingTimerContext.jsx';
import '../styles/ar-theme.css';

export default function ArLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  // Collapsible sidebar state (persisted across page navigation via localStorage)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('ar_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const toggleSidebarCollapse = (e) => {
    e.stopPropagation();
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('ar_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  };

  const isStockRoute =
    location.pathname.includes('/stock') ||
    location.pathname.includes('/cno');

  // Submenu open state - default true when currently on stock route
  const [stockMenuOpen, setStockMenuOpen] = useState(true);

  useEffect(() => {
    if (isStockRoute) {
      setStockMenuOpen(true);
    }
  }, [location.pathname, isStockRoute]);

  const toggleStockMenu = (e) => {
    e.preventDefault();
    setStockMenuOpen((prev) => !prev);
  };

  // Active 24-hour result alerts count
  const [alertCount, setAlertCount] = useState(0);

  useEffect(() => {
    let mounted = true;
    const checkAlerts = async () => {
      try {
        const data = await getTrialAlerts();
        if (mounted && data && typeof data.alertCount === 'number') {
          setAlertCount(data.alertCount);
        }
      } catch {}
    };

    checkAlerts();
    const interval = setInterval(checkAlerts, 30000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  const getBreadcrumb = () => {
    if (location.pathname.includes('/fragrance-intelligence'))
      return 'Fragrance Intelligence · Internal Usage & Formulas';
    if (location.pathname.includes('/appointments'))
      return 'Operations · Appointments & Supplier Meetings';
    if (location.pathname.includes('/trials/rejected'))
      return 'Trial & Testing · Rejected Fragrance Samples';
    if (location.pathname.includes('/trials'))
      return 'Trial & Testing · Fragrance Evaluation Dashboard';
    if (location.pathname.includes('/stock/inventory'))
      return 'Stock · Inventory Management & Shelf Life';
    if (location.pathname.includes('/stock/suppliers'))
      return 'Stock · Fragrance Companies & Formulators';
    if (location.pathname.includes('/stock/locator') || location.pathname.includes('/stock/search'))
      return 'Stock · Shop Floor Bottle Locator';
    if (location.pathname.includes('/stock/address'))
      return 'Stock · Product Shop Address Manager';
    if (location.pathname.includes('/stock/view') || location.pathname.includes('/cno-list'))
      return 'Stock · Fragrance Registry & Dossiers';
    if (location.pathname.includes('/stock/add') || location.pathname.includes('/cno'))
      return 'Stock · Add Fragrance Formulation';
    if (location.pathname.includes('/products')) return 'Store Products Registry';
    return 'Admin Rights Business Portal';
  };

  const getBreadcrumbShort = () => {
    if (location.pathname.includes('/fragrance-intelligence'))
      return 'Fragrance Intelligence';
    if (location.pathname.includes('/appointments'))
      return 'Appointments';
    if (location.pathname.includes('/trials/rejected'))
      return 'Rejected';
    if (location.pathname.includes('/trials'))
      return 'Trials';
    if (location.pathname.includes('/stock/inventory'))
      return 'Inventory';
    if (location.pathname.includes('/stock/suppliers'))
      return 'Companies';
    if (location.pathname.includes('/stock/locator') || location.pathname.includes('/stock/search'))
      return 'Bottle Locator';
    if (location.pathname.includes('/stock/address'))
      return 'Product Address';
    if (location.pathname.includes('/stock/view') || location.pathname.includes('/cno-list'))
      return 'View Stock';
    if (location.pathname.includes('/stock/add') || location.pathname.includes('/cno'))
      return 'Add Stock';
    if (location.pathname.includes('/products')) return 'Products';
    return 'AR Portal';
  };

  return (
    <MeetingTimerProvider>
      <div className="ar-portal">
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="ar-modal-backdrop"
          style={{ zIndex: 45 }}
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`ar-sidebar ${sidebarCollapsed ? 'collapsed' : ''} ${mobileOpen ? 'open' : ''}`}>
        {/* Toggle Collapse/Expand Button (Desktop / Tablet) */}
        <button
          type="button"
          className="ar-sidebar-collapse-btn desktop-only"
          onClick={toggleSidebarCollapse}
          title={sidebarCollapsed ? 'Expand sidebar (show labels)' : 'Collapse sidebar (expand table width)'}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {sidebarCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>

        <div className="ar-sidebar-brand">
          <Link to="/ar/stock/view" className="ar-brand-link" title="Motiwala Haute Parfumerie AR">
            <div className="ar-brand-mark">MP</div>
            <div className="ar-brand-titles">
              <strong>Motiwala</strong>
              <small>Haute Parfumerie · AR</small>
            </div>
          </Link>
          <button
            className="ar-icon-action mobile-only"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
            style={{ display: mobileOpen ? 'grid' : 'none' }}
          >
            <X size={18} />
          </button>
        </div>

        <nav className="ar-sidebar-nav">
          <div className="ar-nav-section-title">Stock & Formulations</div>

          {/* Stock Dropdown Group */}
          <div className="ar-nav-group">
            <button
              type="button"
              className={`ar-nav-group-header ${isStockRoute ? 'active' : ''}`}
              onClick={toggleStockMenu}
              aria-expanded={stockMenuOpen}
              title="Stock & Formulations Menu"
            >
              <div className="ar-nav-group-title">
                <Layers size={18} className="ar-nav-primary-icon" />
                <span>Stock</span>
              </div>
              <ChevronDown
                size={16}
                className={`ar-nav-chevron ${stockMenuOpen ? 'open' : ''}`}
              />
            </button>

            {stockMenuOpen && (
              <div className="ar-nav-submenu">
                <NavLink
                  to="/ar/stock/add"
                  className={({ isActive }) =>
                    `ar-nav-subitem ${isActive || location.pathname === '/ar/cno' ? 'active' : ''}`
                  }
                  onClick={() => setMobileOpen(false)}
                  title="Add Stock"
                >
                  <PlusCircle size={15} />
                  <span>Add Stock</span>
                </NavLink>

                <NavLink
                  to="/ar/stock/view"
                  className={({ isActive }) =>
                    `ar-nav-subitem ${isActive || location.pathname === '/ar/cno-list' ? 'active' : ''}`
                  }
                  onClick={() => setMobileOpen(false)}
                  title="View Stock"
                >
                  <ListFilter size={15} />
                  <span>View Stock</span>
                </NavLink>

                <NavLink
                  to="/ar/stock/inventory"
                  className={({ isActive }) =>
                    `ar-nav-subitem ${isActive ? 'active' : ''}`
                  }
                  onClick={() => setMobileOpen(false)}
                  title="Inventory Management"
                >
                  <Boxes size={15} />
                  <span>Inventory Management</span>
                </NavLink>

                <NavLink
                  to="/ar/stock/locator"
                  className={({ isActive }) =>
                    `ar-nav-subitem ${isActive || location.pathname.includes('/stock/search') ? 'active' : ''}`
                  }
                  onClick={() => setMobileOpen(false)}
                  title="Shop Floor Locator"
                >
                  <Compass size={15} />
                  <span>Shop Floor Locator</span>
                </NavLink>

                <NavLink
                  to="/ar/stock/suppliers"
                  className={({ isActive }) =>
                    `ar-nav-subitem ${isActive ? 'active' : ''}`
                  }
                  onClick={() => setMobileOpen(false)}
                  title="By Company / Supplier"
                >
                  <Building2 size={15} />
                  <span>By Company / Supplier</span>
                </NavLink>

                <NavLink
                  to="/ar/stock/address"
                  className={({ isActive }) =>
                    `ar-nav-subitem ${isActive ? 'active' : ''}`
                  }
                  onClick={() => setMobileOpen(false)}
                  title="Add / Edit Address"
                >
                  <MapPin size={15} />
                  <span>Add / Edit Address</span>
                </NavLink>
              </div>
            )}
          </div>

          <div className="ar-nav-section-title">Trial & Testing</div>

          <NavLink
            to="/ar/trials"
            className={({ isActive }) =>
              `ar-nav-item ${isActive && !location.pathname.includes('/rejected') ? 'active' : ''}`
            }
            onClick={() => setMobileOpen(false)}
            title="Trial & Testing Dashboard"
          >
            <FlaskConical size={18} />
            <span>Trial & Testing</span>
            {alertCount > 0 && (
              <span
                style={{
                  marginLeft: 'auto',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 3,
                  fontSize: 10,
                  fontWeight: 800,
                  background: '#ef4444',
                  color: '#ffffff',
                  borderRadius: 999,
                  padding: '1px 6px',
                  lineHeight: 1.2,
                }}
                title={`${alertCount} trial result(s) due for update`}
              >
                🔴 {alertCount}
              </span>
            )}
          </NavLink>

          <NavLink
            to="/ar/trials/rejected"
            className={({ isActive }) => `ar-nav-item ${isActive ? 'active' : ''}`}
            onClick={() => setMobileOpen(false)}
            title="Rejected Fragrance Samples"
          >
            <XCircle size={18} />
            <span>Rejected Samples</span>
          </NavLink>

          <div className="ar-nav-section-title">Operations & Meetings</div>

          <NavLink
            to="/ar/appointments"
            className={({ isActive }) => `ar-nav-item ${isActive ? 'active' : ''}`}
            onClick={() => setMobileOpen(false)}
            title="Supplier Appointments & Meetings"
          >
            <CalendarDays size={18} />
            <span>Appointments</span>
          </NavLink>

          <div className="ar-nav-section-title">Fragrance Intelligence</div>

          <NavLink
            to="/ar/fragrance-intelligence"
            className={({ isActive }) => `ar-nav-item ${isActive ? 'active' : ''}`}
            onClick={() => setMobileOpen(false)}
            title="Fragrance Intelligence"
          >
            <Database size={18} />
            <span>Fragrance Intelligence</span>
          </NavLink>

          <div className="ar-nav-section-title">Treasury & Inventory</div>

          <NavLink
            to="/ar/products"
            className={({ isActive }) => `ar-nav-item ${isActive ? 'active' : ''}`}
            onClick={() => setMobileOpen(false)}
            title="Store Catalog Inventory"
          >
            <Boxes size={18} />
            <span>Store Catalog Inventory</span>
          </NavLink>
        </nav>

        <div className="ar-sidebar-footer">
          <Link to="/" className="ar-store-link" title="Back to Storefront">
            <ArrowLeft size={16} />
            <span>Back to Storefront</span>
          </Link>
        </div>
      </aside>

      {/* Main Area */}
      <div className="ar-main">
        {/* Topbar */}
        <header className="ar-topbar">
          <div className="ar-topbar-left">
            <button
              className="ar-icon-action mobile-only"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Toggle sidebar"
            >
              <Menu size={18} />
            </button>
            <div className="ar-breadcrumbs">
              <span className="ar-breadcrumb-root">AR Portal</span>
              <span className="ar-breadcrumb-sep">/</span>
              <strong className="ar-breadcrumb-full">{getBreadcrumb()}</strong>
              <strong className="ar-breadcrumb-mobile">{getBreadcrumbShort()}</strong>
            </div>
          </div>

          <div className="ar-topbar-actions">
            <div className="ar-status-badge" title="Live Cluster: Mperfume">
              <span className="ar-status-dot" />
              <span className="ar-status-full">Atlas Live · Mperfume</span>
              <span className="ar-status-mobile">Atlas Live</span>
            </div>
            <Link
              to="/shop"
              className="ar-btn-secondary ar-view-store-btn"
              target="_blank"
              rel="noreferrer"
            >
              <span className="ar-store-text">View Store</span>
              <ExternalLink size={13} />
            </Link>
          </div>
        </header>

        {/* Content View */}
        <main className="ar-content">
          <Outlet />
        </main>
      </div>
    </div>
  </MeetingTimerProvider>
  );
}
