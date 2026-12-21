import React from 'react';
import { useApp } from '../context/AppContext';
import { ShieldCheck, Sparkles, Flame, Zap } from 'lucide-react';

export default function HeroBanner() {
  const { stats, items } = useApp();
  const availableCount = items.filter(i => i.status === 'AVAILABLE' || i.status === 'available').length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-2">
      <div className="bg-white border border-hairline rounded-2xl p-6 sm:p-8 shadow-clean-sm relative overflow-hidden flex flex-wrap items-center justify-between gap-6">
        
        {/* Subtle radial glow */}
        <div className="absolute top-0 right-0 w-80 h-full bg-radial-gradient pointer-events-none opacity-40" />

        <div className="max-w-2xl relative z-10">
          
          {/* Hero Pill */}
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-light border border-red-border text-red-primary text-xs font-semibold mb-3">
            <span className="w-2 h-2 rounded-full bg-red-primary animate-pulse" />
            1-of-1 Single Units • Multi-Buyer Live Negotiation • First to Finalize Wins
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-ink font-display tracking-tight leading-tight mb-2.5">
            Verified pre-owned PC hardware, won in live negotiation.
          </h1>

          <p className="text-sm text-secondary leading-relaxed">
            No blind bidding wars. Every listing is a single verified unit with bench stress diagnostics. Negotiate solo or submit multi-item bundle counter-offers directly to senior admins.
          </p>
        </div>

        {/* Hero Stats */}
        <div className="flex flex-wrap sm:flex-nowrap gap-3 relative z-10">
          <div className="p-3.5 sm:p-4 rounded-xl bg-canvas border border-hairline min-w-[150px]">
            <div className="text-xs text-muted font-medium">Open Competition</div>
            <div className="text-sm font-bold text-ink mt-0.5">
              Multiple Buyers per Part
            </div>
          </div>

          <div className="p-3.5 sm:p-4 rounded-xl bg-red-light border border-red-border min-w-[150px]">
            <div className="text-xs text-red-primary font-medium">Instant Finalization</div>
            <div className="text-sm font-bold text-red-hover mt-0.5">
              First Closed Deal Wins
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
