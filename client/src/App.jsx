import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useParams, useNavigate, useLocation } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { AppProvider, useApp, normalizeItem } from './context/AppContext';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import HomePage from './pages/HomePage';
import ProductsPage from './pages/ProductsPage';
import WishlistPage from './pages/WishlistPage';
import OrdersPage from './pages/OrdersPage';
import UserProfilePage from './pages/UserProfilePage';
import ProductDetailPage from './components/ProductDetailPage';
import DiagnosticsModal from './components/DiagnosticsModal';
import WishlistDrawer from './components/wishlist/WishlistDrawer';
import NegotiationRoom from './components/NegotiationRoom';
import AuthModal from './components/auth/AuthModal';
import ResetPasswordPage from './pages/ResetPasswordPage';

// Admin Architecture Pages
import AdminLayout from './pages/admin/AdminLayout';
import InventoryStaging from './pages/admin/InventoryStaging';
import LiveSales from './pages/admin/LiveSales';
import NegotiationsCRM from './pages/admin/NegotiationsCRM';
import OrdersLedger from './pages/admin/OrdersLedger';
import AdminSettings from './pages/admin/AdminSettings';
import AdminRegisterPage from './pages/admin/AdminRegisterPage';
import ProductStudioPage from './pages/admin/ProductStudioPage';

import ErrorBoundary from './components/ErrorBoundary';

function ProductViewRoute() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { items, setSelectedProduct } = useApp();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    setProduct(null);

    const existing = items.find(i => String(i.id) === String(id) || i.sku === id);
    if (existing) {
      setProduct(existing);
      setLoading(false);
      return;
    }

    fetch(`/api/items/${encodeURIComponent(id)}`)
      .then(res => {
        if (!res.ok) throw new Error('Item not found');
        return res.json();
      })
      .then(data => {
        if (data && !data.error) setProduct(normalizeItem(data));
      })
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  }, [id, items]);

  if (loading) {
    return (
      <div className="py-32 text-center">
        <div className="w-8 h-8 rounded-full border-2 border-red-primary border-t-transparent animate-spin mx-auto mb-3" />
        <p className="text-xs text-muted uppercase">Loading product specs...</p>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="py-24 text-center">
        <p className="text-ink font-display font-bold text-lg">Hardware Not Found</p>
        <button
          onClick={() => navigate('/products')}
          className="mt-4 px-4 py-2 rounded-xl bg-subtle text-xs font-semibold text-secondary hover:text-ink transition-colors"
        >
          Return to Catalogue
        </button>
      </div>
    );
  }

  return (
    <ProductDetailPage 
      item={product} 
      onBack={() => {
        setSelectedProduct(null);
        navigate(-1);
      }} 
    />
  );
}

function StorefrontLayout({ children }) {
  const location = useLocation();
  return (
    <div className="min-h-screen flex flex-col justify-between bg-canvas text-ink pb-24 md:pb-0">
      <div>
        <Navbar />
        <ErrorBoundary key={location.pathname}>
          {children}
        </ErrorBoundary>
      </div>
      <Footer />
    </div>
  );
}

function GlobalToast() {
  const { toast } = useApp();
  if (!toast?.visible) return null;

  return (
    <div className="fixed bottom-6 right-6 z-50 bg-ink text-white px-4 py-3 rounded-2xl shadow-clean-xl border border-hairline text-xs font-semibold flex items-center gap-2.5 animate-in slide-in-from-bottom-4 duration-200">
      <CheckCircle2 className="w-4 h-4 text-emerald-text" />
      <span>{toast.message}</span>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppProvider>
        <Routes>
          {/* Public Storefront Routes */}
          <Route path="/" element={<StorefrontLayout><HomePage /></StorefrontLayout>} />
          <Route path="/products" element={<StorefrontLayout><ProductsPage /></StorefrontLayout>} />
          <Route path="/wishlist" element={<StorefrontLayout><WishlistPage /></StorefrontLayout>} />
          <Route path="/orders" element={<StorefrontLayout><OrdersPage /></StorefrontLayout>} />
          <Route path="/profile" element={<StorefrontLayout><UserProfilePage /></StorefrontLayout>} />
          <Route path="/product/:id" element={<StorefrontLayout><ProductViewRoute /></StorefrontLayout>} />
          <Route path="/reset-password" element={<StorefrontLayout><ResetPasswordPage /></StorefrontLayout>} />

          {/* Dedicated Admin Architecture Routes */}
          <Route path="/admin/register" element={<AdminRegisterPage />} />
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<Navigate to="/admin/negotiations" replace />} />
            <Route path="inventory-staging" element={<InventoryStaging />} />
            <Route path="live-sales" element={<LiveSales />} />
            <Route path="products/new" element={<ProductStudioPage />} />
            <Route path="products/:id/edit" element={<ProductStudioPage />} />
            <Route path="negotiations" element={<NegotiationsCRM />} />
            <Route path="orders" element={<OrdersLedger />} />
            <Route path="settings" element={<AdminSettings />} />
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>

        {/* Persistent Global Modals & Drawers */}
        <AuthModal />
        <DiagnosticsModal />
        <WishlistDrawer />
        <ErrorBoundary>
          <NegotiationRoom />
        </ErrorBoundary>
        <GlobalToast />
      </AppProvider>
    </AuthProvider>
  );
}
