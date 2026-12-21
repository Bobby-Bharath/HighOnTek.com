import React, { useState } from 'react';
import { Outlet, useLocation, Link, useNavigate } from 'react-router-dom';
import AdminSidebar from './AdminSidebar';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { 
  Menu, 
  X, 
  Volume2, 
  VolumeX, 
  ShieldAlert, 
  ShieldCheck,
  UserCheck, 
  ChevronDown,
  Terminal,
  Activity,
  LogIn,
  LogOut,
  ArrowLeft
} from 'lucide-react';

export default function AdminLayout() {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const { soundMuted, toggleSound } = useApp();
  const { currentUser: authUser, openAuthModal, logout: authLogout } = useAuth();

  // Page title lookup based on path
  const getPageMeta = (pathname) => {
    if (pathname.includes('/products/')) {
      return { title: 'Product Studio', subtitle: 'Dual-Mode Interactive Editor, WebP Optimizer & Smart Auto-Fill' };
    }
    if (pathname.includes('/inventory-staging')) {
      return { title: 'The Workbench', subtitle: 'Private Hardware Intake & Component Benchmarking' };
    }
    if (pathname.includes('/live-sales')) {
      return { title: 'The Showroom', subtitle: 'Live Sales Management & Real-Time Price Adjustment' };
    }
    if (pathname.includes('/negotiations')) {
      return { title: 'The Negotiation Hub', subtitle: 'Conversational CRM Grouped by Buyer' };
    }
    if (pathname.includes('/orders')) {
      return { title: 'The Ledger', subtitle: 'Completed Sales, 12-Digit UTRs & BlueDart Logistics' };
    }
    if (pathname.includes('/settings')) {
      return { title: 'System Configuration', subtitle: 'Global Receiving UPI ID & Platform Settings' };
    }
    return { title: 'Admin Command HQ', subtitle: 'HighOnTek Dedicated Operations' };
  };

  const meta = getPageMeta(location.pathname);

  // If user is not authenticated as an Admin, show access gate
  if (!authUser || authUser.role !== 'ADMIN') {
    return (
      <div className="min-h-screen bg-canvas flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-white rounded-2xl border border-hairline p-8 shadow-clean-md flex flex-col items-center">
          <div className="w-14 h-14 rounded-2xl bg-red-light border border-red-border text-red-primary flex items-center justify-center mb-4">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-bold font-display text-ink mb-1">
            Admin HQ Clearance Required
          </h2>
          <p className="text-xs text-secondary mb-6 leading-relaxed">
            {authUser ? (
              <>You are currently signed in as <strong>{authUser.name}</strong> ({authUser.role}). This operations panel is restricted to verified administrators.</>
            ) : (
              'This management console is restricted to certified HighonTek hardware administrators. Please sign in with administrator credentials.'
            )}
          </p>
          <div className="flex flex-col gap-2.5 w-full">
            <button
              onClick={() => openAuthModal('LOGIN')}
              className="btn-red w-full py-2.5 rounded-xl text-xs font-semibold text-white shadow-clean-sm flex items-center justify-center gap-2"
            >
              <LogIn className="w-4 h-4" />
              Sign In to Admin HQ
            </button>
            <Link
              to="/"
              className="w-full py-2.5 rounded-xl border border-hairline hover:border-strong text-xs font-semibold text-secondary hover:text-ink transition-colors flex items-center justify-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Return to Storefront
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas text-ink flex">
      {/* Sidebar Navigation */}
      <AdminSidebar 
        isMobileOpen={mobileSidebarOpen} 
        onCloseMobile={() => setMobileSidebarOpen(false)} 
      />

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-72 flex flex-col min-w-0">
        
        {/* Top Admin Header Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-hairline px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
          
          <div className="flex items-center space-x-2.5 sm:space-x-3 min-w-0 flex-1">
            <button
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-subtle text-secondary hover:text-ink border border-hairline transition-colors shrink-0"
              aria-label="Open Admin Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-display font-extrabold text-ink tracking-tight truncate">
                {meta.title}
              </h1>
              <p className="text-xs text-secondary font-medium hidden sm:block truncate">
                {meta.subtitle}
              </p>
            </div>
          </div>

          {/* Right Toolbar Actions */}
          <div className="flex items-center space-x-1.5 sm:space-x-3 shrink-0">
            
            <Link
              to="/"
              className="p-2 sm:px-3 sm:py-1.5 rounded-xl bg-subtle hover:bg-zinc-200 border border-hairline text-secondary hover:text-ink text-xs font-semibold transition-colors flex items-center gap-1.5"
              title="Public Store"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Public Store</span>
            </Link>

            {/* Sound Mute Toggle */}
            <button
              onClick={toggleSound}
              title={soundMuted ? 'Unmute Audio' : 'Mute Audio'}
              className="p-2 rounded-xl bg-subtle hover:bg-zinc-200 border border-hairline text-secondary hover:text-ink transition-colors"
            >
              {soundMuted ? <VolumeX className="w-4 h-4 text-red-primary" /> : <Volume2 className="w-4 h-4 text-secondary" />}
            </button>

            {/* Admin User Badge & Sign Out */}
            <div className="flex items-center gap-2 pl-2 border-l border-hairline">
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-subtle border border-hairline text-left">
                <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-red-600 to-red-500 text-white flex items-center justify-center font-bold text-xs">
                  {authUser.name ? authUser.name.charAt(0).toUpperCase() : 'A'}
                </div>
                <div className="hidden sm:block leading-tight">
                  <div className="text-xs font-bold text-ink max-w-[100px] truncate">
                    {authUser.name}
                  </div>
                  <div className="text-[10px] font-bold text-red-primary uppercase">
                    Admin Desk
                  </div>
                </div>
              </div>

              <button
                onClick={authLogout}
                className="p-2 rounded-xl bg-subtle hover:bg-red-light border border-hairline hover:border-red-border text-secondary hover:text-red-primary transition-colors"
                title="Sign Out of Admin HQ"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>

          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>

        {/* Admin Footer */}
        <footer className="border-t border-hairline bg-white px-4 sm:px-6 lg:px-8 py-4 text-xs text-secondary flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <div className="w-5 h-5 rounded-md bg-gradient-to-br from-red-600 to-red-500 text-white flex items-center justify-center font-extrabold text-[10px]">
              HT
            </div>
            <span className="font-display font-extrabold text-ink tracking-tight">High<span className="text-red-primary">on</span>Tek</span>
            <span className="text-muted">•</span>
            <span>Dedicated Operations Desk</span>
          </div>
          <div className="text-xs text-muted font-medium">
            Authenticated Admin Clearance
          </div>
        </footer>

      </div>
    </div>
  );
}
