import React from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { 
  Zap, 
  Wrench, 
  Layers, 
  MessageSquare, 
  Receipt, 
  Settings, 
  ArrowLeft, 
  ShieldCheck, 
  Terminal,
  Activity,
  Cpu,
  X,
  Sparkles
} from 'lucide-react';
import { useApp } from '../../context/AppContext';

export default function AdminSidebar({ isMobileOpen, onCloseMobile }) {
  const { stats, unreadCount, currentUser } = useApp();

  const navItems = [
    {
      to: '/admin/live-sales',
      label: 'The Showroom',
      sublabel: 'Live Catalog & Price Toggles',
      icon: Zap,
      badge: stats?.availableItems ? `${stats.availableItems} Live` : null,
      badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200'
    },
    {
      to: '/admin/products/new',
      label: 'Product Studio',
      sublabel: 'Dual-Mode Intake, WebP & AI',
      icon: Sparkles,
      badge: 'Studio',
      badgeColor: 'bg-red-light text-red-primary border-red-border'
    },
    {
      to: '/admin/inventory-staging',
      label: 'The Workbench',
      sublabel: 'Hardware Intake & Staging',
      icon: Wrench,
      badge: stats?.stagedItems ? `${stats.stagedItems} Staged` : null,
      badgeColor: 'bg-amber-50 text-amber-700 border-amber-200'
    },
    {
      to: '/admin/negotiations',
      label: 'The Negotiation Hub',
      sublabel: 'Conversational CRM by Buyer',
      icon: MessageSquare,
      badge: unreadCount > 0 ? `${unreadCount} Unread` : (stats?.activeSessions ? `${stats.activeSessions} Active` : null),
      badgeColor: unreadCount > 0 ? 'bg-red-primary text-white animate-pulse' : 'bg-subtle text-secondary border-hairline'
    },
    {
      to: '/admin/orders',
      label: 'The Ledger',
      sublabel: 'UTRs & BlueDart Fulfillment',
      icon: Receipt,
      badge: stats?.soldItems ? `${stats.soldItems} Settled` : null,
      badgeColor: 'bg-blue-50 text-blue-700 border-blue-200'
    },
    {
      to: '/admin/settings',
      label: 'System Config',
      sublabel: 'UPI Escrow & Sitewide Banners',
      icon: Settings,
      badge: null
    }
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div 
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden"
        />
      )}

      <aside className={`
        fixed top-0 bottom-0 left-0 z-50 w-72 max-w-[85vw] bg-white border-r border-hairline flex flex-col justify-between overflow-y-auto
        transition-transform duration-300 ease-in-out
        ${isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        {/* Brand Header */}
        <div>
          <div className="p-5 border-b border-hairline bg-white">
            <div className="flex items-center justify-between">
              <Link to="/" className="flex items-center gap-2.5 group">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-red-600 to-red-500 text-white flex items-center justify-center font-extrabold text-sm shadow-clean-sm">
                  HT
                </div>
                <div>
                  <div className="font-display font-extrabold text-base tracking-tight text-ink">
                    High<span className="text-red-primary">on</span>Tek
                  </div>
                  <div className="text-[10px] font-semibold tracking-wider text-muted uppercase">
                    Admin Command HQ
                  </div>
                </div>
              </Link>
              <button
                onClick={onCloseMobile}
                className="lg:hidden p-1.5 rounded-xl bg-subtle text-secondary hover:text-ink border border-hairline"
                aria-label="Close Sidebar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Admin identity pill */}
            <div className="mt-4 p-3 rounded-2xl bg-subtle border border-hairline flex items-center gap-3">
              <img 
                src={currentUser?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=80&q=80'}
                alt="Admin"
                className="w-9 h-9 rounded-full object-cover ring-2 ring-red-border"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold font-display text-ink truncate">Vikram HQ</span>
                  <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-red-light text-red-primary border border-red-border uppercase">
                    Admin
                  </span>
                </div>
                <div className="text-[11px] text-secondary truncate">
                  Escrow &amp; Hardware Tech
                </div>
              </div>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1.5">
            <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted">
              Admin Workspaces
            </div>

            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={onCloseMobile}
                  className={({ isActive }) => `
                    group flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-sans transition-all border
                    ${isActive 
                      ? 'bg-red-light/60 text-red-primary font-bold border-red-border shadow-clean-sm' 
                      : 'text-secondary hover:text-ink hover:bg-subtle border-transparent'
                    }
                  `}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-subtle border border-hairline flex items-center justify-center text-secondary group-hover:text-red-primary transition-colors">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="truncate">
                      <div className="text-xs font-display font-bold text-ink group-hover:text-red-primary transition-colors">
                        {item.label}
                      </div>
                      <div className="text-[10px] text-muted truncate">
                        {item.sublabel}
                      </div>
                    </div>
                  </div>

                  {item.badge && (
                    <span className={`ml-2 text-[10px] px-2 py-0.5 rounded-full font-semibold border ${item.badgeColor}`}>
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Bottom Section */}
        <div className="p-4 border-t border-hairline bg-white space-y-3">
          {/* Quick Platform Metrics */}
          <div className="bg-subtle p-3.5 rounded-2xl border border-hairline text-xs space-y-2">
            <div className="flex items-center justify-between text-secondary text-xs">
              <span className="flex items-center gap-1.5 font-medium">
                <Cpu className="w-3.5 h-3.5 text-blue-600" />
                <span>Realized Revenue</span>
              </span>
              <span className="text-emerald-text font-display font-extrabold text-sm">
                ₹{Number(stats?.totalRevenue || 0).toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex items-center justify-between text-secondary text-xs">
              <span className="font-medium">Active Negotiations</span>
              <span className="text-ink font-display font-bold">{stats?.activeSessions || 0}</span>
            </div>
          </div>

          {/* Return to Public Marketplace */}
          <Link
            to="/"
            onClick={onCloseMobile}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-white hover:bg-subtle border border-hairline text-xs font-semibold text-secondary hover:text-ink transition-all shadow-clean-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Storefront Catalog</span>
          </Link>
        </div>
      </aside>
    </>
  );
}
