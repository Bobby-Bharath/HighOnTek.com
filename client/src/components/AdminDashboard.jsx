import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  Zap, 
  Wrench, 
  MessageSquare, 
  Receipt, 
  Settings, 
  ArrowRight, 
  ShieldCheck 
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { stats, currentUser } = useApp();

  const hubs = [
    {
      to: '/admin/live-sales',
      title: 'The Showroom',
      subtitle: 'Live Sales Management',
      desc: 'Quick-edit asking prices, toggle "Sale Pending" to reserve units, or unpublish back to staging.',
      icon: Zap,
      accent: 'text-cyber-crimson',
      badge: `${stats?.availableItems || 0} Live Units`
    },
    {
      to: '/admin/inventory-staging',
      title: 'The Workbench',
      subtitle: 'Inventory Staging & Intake',
      desc: 'Private intake area for hardware. Draft new SKUs, input FurMark/Cinebench thermals, and set private minimum price floors.',
      icon: Wrench,
      accent: 'text-amber-400',
      badge: `${stats?.stagedItems || 0} Staged Units`
    },
    {
      to: '/admin/negotiations',
      title: 'The Negotiation Hub',
      subtitle: 'Conversational CRM by Buyer',
      desc: 'Dedicated inbox grouped by Buyer. Inside each buyer, discussions are tagged by specific hardware units (GPU, CPU, Monitor).',
      icon: MessageSquare,
      accent: 'text-cyber-crimson',
      badge: `${stats?.activeSessions || 0} Open Sessions`
    },
    {
      to: '/admin/orders',
      title: 'The Ledger',
      subtitle: 'Sales History & Fulfillment',
      desc: 'Historical transaction log with verified 12-digit UTRs, BlueDart tracking AWBs, and gross revenue metrics.',
      icon: Receipt,
      accent: 'text-cyan-400',
      badge: `₹${(stats?.totalRevenue || 0).toLocaleString('en-IN')}`
    },
    {
      to: '/admin/settings',
      title: 'System Configuration',
      subtitle: 'Platform Settings & Gateways',
      desc: 'Manage global receiving UPI ID, dynamic QR code generation, banned buyers, and sitewide announcements.',
      icon: Settings,
      accent: 'text-zinc-400',
      badge: 'Escrow Ready'
    }
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      
      {/* Header Banner */}
      <div className="p-6 sm:p-8 rounded-3xl bg-charcoal border border-charcoal-border shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-cyber-crimson/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-obsidian border border-cyber-crimson/40 text-cyber-crimson font-mono text-xs font-bold uppercase mb-3">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Dedicated Admin Operations HQ</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-space font-extrabold text-white uppercase tracking-wide">
              HighOnTek Admin Command Center
            </h1>
            <p className="mt-2 text-sm text-zinc-300 font-sans max-w-2xl leading-relaxed">
              Compartmentalized operational workspace for pre-owned PC hardware intake, live showroom catalog management, real-time conversational negotiation CRM, and BlueDart fulfillment logistics.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 shrink-0">
            <Link
              to="/admin/live-sales"
              className="px-5 py-3 rounded-xl bg-cyber-crimson hover:bg-red-700 text-white font-space font-bold uppercase text-xs tracking-wider transition-all shadow-glow-red flex items-center justify-center space-x-2"
            >
              <span>Launch The Showroom</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>

      {/* 5 Workspaces Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {hubs.map((hub) => {
          const Icon = hub.icon;
          return (
            <Link
              key={hub.to}
              to={hub.to}
              className="p-6 rounded-2xl bg-charcoal hover:bg-charcoal-elevated border border-charcoal-border hover:border-zinc-500 transition-all shadow-xl group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="w-10 h-10 rounded-xl bg-obsidian border border-charcoal-border flex items-center justify-center group-hover:border-cyber-crimson transition-colors">
                    <Icon className={`w-5 h-5 ${hub.accent}`} />
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-obsidian border border-charcoal-border text-[11px] font-mono font-bold text-zinc-300">
                    {hub.badge}
                  </span>
                </div>

                <div className="text-[11px] font-mono uppercase text-zinc-500 tracking-wider">
                  {hub.subtitle}
                </div>
                <h3 className="text-lg font-space font-bold text-white uppercase mt-0.5 group-hover:text-cyber-crimson transition-colors">
                  {hub.title}
                </h3>
                <p className="mt-2 text-xs text-zinc-400 font-sans leading-relaxed">
                  {hub.desc}
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-charcoal-border flex items-center justify-between text-xs font-mono text-zinc-400 group-hover:text-white">
                <span>Enter Workspace</span>
                <ArrowRight className="w-3.5 h-3.5 transform group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
          );
        })}
      </div>

    </div>
  );
}
