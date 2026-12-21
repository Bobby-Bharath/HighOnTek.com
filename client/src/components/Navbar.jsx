import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { 
  Zap, 
  MessageSquare, 
  Bookmark, 
  Volume2, 
  VolumeX, 
  ChevronDown, 
  ShieldCheck, 
  User, 
  LogIn, 
  LogOut, 
  RotateCcw,
  SlidersHorizontal,
  Flame,
  Home,
  Package,
  Receipt
} from 'lucide-react';
import InboxDrawer from './InboxDrawer';

export default function Navbar() {
  const { 
    currentView, 
    setCurrentView,
    wishlistIds,
    setWishlistDrawerOpen,
    setChatDrawerOpen,
    unreadCount,
    soundMuted,
    toggleSound,
    setSelectedProduct
  } = useApp();

  const { openAuthModal, logout: authLogout, currentUser: authUser } = useAuth();

  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const isHomeActive = location.pathname === '/' && currentView !== 'products' && currentView !== 'wishlist' && currentView !== 'orders' && currentView !== 'admin';
  const isProductsActive = location.pathname === '/products' || currentView === 'products';
  const isWishlistActive = location.pathname === '/wishlist' || currentView === 'wishlist';
  const isOrdersActive = location.pathname === '/orders' || currentView === 'orders';
  const isAdminActive = location.pathname.startsWith('/admin') || currentView === 'admin';

  const handleNavClick = (path, viewName) => {
    setSelectedProduct(null);
    setCurrentView(viewName);
    navigate(path);
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-hairline shadow-clean-sm">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
          
          {/* Brand */}
          <div 
            onClick={() => handleNavClick('/', 'home')}
            className="flex items-center gap-2 cursor-pointer text-left select-none group shrink-0"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-red-600 to-red-500 text-white flex items-center justify-center font-extrabold text-xs sm:text-sm shadow-clean-sm group-hover:scale-105 transition-transform">
              HT
            </div>
            <div>
              <div className="font-display font-extrabold text-base sm:text-lg text-ink leading-tight">
                High<span className="text-red-primary">on</span>Tek
              </div>
              <div className="text-[10px] sm:text-[11px] text-muted font-medium hidden sm:block">
                1-of-1 Verified PC Hardware
              </div>
            </div>
          </div>

          {/* Centered Navigation Tabs (Desktop only) */}
          <nav className="hidden md:flex items-center bg-subtle p-1 rounded-xl border border-hairline gap-1">
            <button
              onClick={() => handleNavClick('/', 'home')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                isHomeActive 
                  ? 'bg-white text-ink shadow-clean-sm' 
                  : 'text-secondary hover:text-ink'
              }`}
            >
              Home
            </button>

            <button
              onClick={() => handleNavClick('/products', 'products')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                isProductsActive 
                  ? 'bg-white text-ink shadow-clean-sm' 
                  : 'text-secondary hover:text-ink'
              }`}
            >
              Products
            </button>

            <button
              onClick={() => handleNavClick('/wishlist', 'wishlist')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                isWishlistActive 
                  ? 'bg-white text-ink shadow-clean-sm' 
                  : 'text-secondary hover:text-ink'
              }`}
            >
              Wishlist
              {wishlistIds.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-red-light text-red-primary border border-red-border">
                  {wishlistIds.length}
                </span>
              )}
            </button>

            <button
              onClick={() => handleNavClick('/orders', 'orders')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                isOrdersActive 
                  ? 'bg-white text-ink shadow-clean-sm' 
                  : 'text-secondary hover:text-ink'
              }`}
            >
              Orders
            </button>

            {authUser?.role === 'ADMIN' && (
              <button
                onClick={() => handleNavClick('/admin', 'admin')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all ${
                  isAdminActive 
                    ? 'bg-white text-ink shadow-clean-sm' 
                    : 'text-secondary hover:text-ink'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-red-primary animate-pulse" />
                Admin Desk
              </button>
            )}
          </nav>

          {/* Right Action Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            
            {/* Live Chat Drawer Button */}
            <button
              onClick={() => setInboxOpen(true)}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl border border-hairline bg-white hover:bg-subtle text-xs font-semibold text-secondary hover:text-ink flex items-center gap-1.5 transition-colors shadow-clean-sm"
              title="Open Live Chat Desk"
            >
              <MessageSquare className="w-3.5 h-3.5 text-secondary" />
              <span className="hidden sm:inline">Live Chat</span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-red-primary text-white text-[10px] font-bold">
                  {unreadCount}
                </span>
              )}
            </button>

            {/* Wishlist Drawer Button (Desktop) */}
            <button
              onClick={() => setWishlistDrawerOpen(true)}
              className="hidden md:flex px-3 py-1.5 rounded-xl border border-hairline bg-white hover:border-red-border text-xs font-semibold text-secondary hover:text-red-primary items-center gap-1.5 transition-colors shadow-clean-sm"
              title="Open Wishlist & Bundle Builder"
            >
              <Bookmark className={`w-3.5 h-3.5 ${wishlistIds.length > 0 ? 'text-red-primary fill-red-light' : 'text-secondary'}`} />
              <span className="hidden sm:inline">Wishlist</span>
              {wishlistIds.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-red-light text-red-primary text-[10px] font-bold border border-red-border">
                  {wishlistIds.length}
                </span>
              )}
            </button>

            {/* Sound Toggle */}
            <button
              onClick={toggleSound}
              title={soundMuted ? 'Unmute Audio' : 'Mute Audio'}
              className="p-1.5 sm:p-2 rounded-xl border border-hairline bg-white hover:bg-subtle text-secondary hover:text-ink transition-colors"
            >
              {soundMuted ? <VolumeX className="w-3.5 h-3.5 text-muted" /> : <Volume2 className="w-3.5 h-3.5 text-secondary" />}
            </button>

            {/* User Account / Sign In */}
            {!authUser ? (
              <button
                onClick={() => openAuthModal('LOGIN')}
                className="btn-red px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white shadow-clean-sm flex items-center gap-1.5 transition-all"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            ) : (
              <div className="relative">
                <button
                  onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                  className="flex items-center gap-2 p-1.5 pr-2.5 rounded-xl bg-subtle border border-hairline hover:border-strong transition-all text-left"
                >
                  <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-red-600 to-red-500 text-white flex items-center justify-center font-bold text-xs">
                    {authUser.name ? authUser.name.charAt(0).toUpperCase() : 'U'}
                  </div>
                  <div className="hidden md:block leading-tight">
                    <div className="text-xs font-bold text-ink max-w-[110px] truncate">
                      {authUser.name || 'Account'}
                    </div>
                    <div className="text-[10px] text-muted">
                      {authUser.role === 'ADMIN' ? 'Senior Admin' : 'Verified Buyer'}
                    </div>
                  </div>
                  <ChevronDown className="w-3 h-3 text-muted ml-0.5" />
                </button>

                {/* Account Dropdown */}
                {userDropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setUserDropdownOpen(false)}
                    />
                    <div className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-1.5rem)] bg-white rounded-2xl border border-hairline shadow-clean-xl p-2 z-50 animate-in fade-in zoom-in-95 duration-100">
                    <div className="p-2.5 border-b border-hairline mb-1">
                      <div className="font-bold text-xs text-ink truncate">{authUser.name}</div>
                      <div className="text-[11px] text-muted font-mono truncate">{authUser.email}</div>
                      <div className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-light text-red-primary border border-red-border">
                        {authUser.role === 'ADMIN' ? 'Admin Authority' : 'Verified Buyer'}
                      </div>
                    </div>

                    <div className="py-1 flex flex-col gap-0.5">
                      <Link
                        to="/profile"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          setCurrentView('profile');
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-secondary hover:text-ink hover:bg-subtle flex items-center gap-2 transition-colors font-medium"
                      >
                        <User className="w-3.5 h-3.5 text-secondary" />
                        <span>Profile & Settings</span>
                      </Link>

                      <Link
                        to="/wishlist"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          setCurrentView('wishlist');
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-secondary hover:text-ink hover:bg-subtle flex items-center gap-2 transition-colors"
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                        <span>My Wishlist ({wishlistIds.length})</span>
                      </Link>

                      <Link
                        to="/orders"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          setCurrentView('orders');
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-secondary hover:text-ink hover:bg-subtle flex items-center gap-2 transition-colors"
                      >
                        <Package className="w-3.5 h-3.5" />
                        <span>My Orders</span>
                      </Link>

                      {authUser.role === 'ADMIN' && (
                        <Link
                          to="/admin"
                          onClick={() => {
                            setUserDropdownOpen(false);
                            setCurrentView('admin');
                          }}
                          className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-red-primary hover:bg-red-light flex items-center gap-2 font-semibold transition-colors"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Admin Command HQ</span>
                        </Link>
                      )}
                    </div>

                    <div className="pt-1 border-t border-hairline">
                      <button
                        onClick={() => {
                          setUserDropdownOpen(false);
                          authLogout();
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-red-hover hover:bg-red-light flex items-center gap-2 transition-colors"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                  </>
                )}
              </div>
            )}

          </div>

        </div>
      </header>

      {/* Ongoing Negotiations Drawer */}
      <InboxDrawer isOpen={inboxOpen} onClose={() => setInboxOpen(false)} />

      {/* Sleek Mobile Bottom Navigation Bar (md:hidden) */}
      <nav 
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-hairline shadow-clean-xl px-1 sm:px-2 pt-1.5 safe-area-inset-bottom flex items-center justify-around"
      >
        <button
          onClick={() => handleNavClick('/', 'home')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 px-2 min-w-[52px] min-h-[44px] rounded-xl transition-all ${
            isHomeActive ? 'text-red-primary font-bold' : 'text-secondary hover:text-ink'
          }`}
        >
          <Home className="w-5 h-5" />
          <span className="text-[10px]">Home</span>
        </button>

        <button
          onClick={() => handleNavClick('/products', 'products')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 px-2 min-w-[52px] min-h-[44px] rounded-xl transition-all ${
            isProductsActive ? 'text-red-primary font-bold' : 'text-secondary hover:text-ink'
          }`}
        >
          <Package className="w-5 h-5" />
          <span className="text-[10px]">Products</span>
        </button>

        <button
          onClick={() => handleNavClick('/wishlist', 'wishlist')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 px-2 min-w-[52px] min-h-[44px] rounded-xl relative transition-all ${
            isWishlistActive ? 'text-red-primary font-bold' : 'text-secondary hover:text-ink'
          }`}
        >
          <div className="relative">
            <Bookmark className={`w-5 h-5 ${wishlistIds.length > 0 && isWishlistActive ? 'fill-red-primary' : ''}`} />
            {wishlistIds.length > 0 && (
              <span className="absolute -top-1 -right-2 px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-red-primary text-white leading-tight">
                {wishlistIds.length}
              </span>
            )}
          </div>
          <span className="text-[10px]">Wishlist</span>
        </button>

        <button
          onClick={() => handleNavClick('/orders', 'orders')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1 px-2 min-w-[52px] min-h-[44px] rounded-xl transition-all ${
            isOrdersActive ? 'text-red-primary font-bold' : 'text-secondary hover:text-ink'
          }`}
        >
          <Receipt className="w-5 h-5" />
          <span className="text-[10px]">Orders</span>
        </button>

        {authUser?.role === 'ADMIN' ? (
          <button
            onClick={() => handleNavClick('/admin', 'admin')}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 px-2 min-w-[52px] min-h-[44px] rounded-xl transition-all ${
              isAdminActive ? 'text-red-primary font-bold' : 'text-secondary hover:text-ink'
            }`}
          >
            <div className="relative">
              <ShieldCheck className="w-5 h-5" />
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-red-primary animate-pulse" />
            </div>
            <span className="text-[10px]">Admin</span>
          </button>
        ) : (
          <button
            onClick={() => {
              if (!authUser) openAuthModal('LOGIN');
              else handleNavClick('/profile', 'profile');
            }}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 px-2 min-w-[52px] min-h-[44px] rounded-xl transition-all ${
              location.pathname === '/profile' ? 'text-red-primary font-bold' : 'text-secondary hover:text-ink'
            }`}
          >
            <User className="w-5 h-5" />
            <span className="text-[10px]">{authUser ? 'Profile' : 'Sign In'}</span>
          </button>
        )}
      </nav>
    </>
  );
}
