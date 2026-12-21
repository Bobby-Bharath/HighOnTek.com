import React, { useState, useRef, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { 
  Zap, 
  ArrowRight, 
  ShieldCheck, 
  Flame, 
  Activity, 
  ChevronLeft, 
  ChevronRight, 
  Bookmark, 
  MessageSquare, 
  CheckCircle2, 
  User, 
  LogIn, 
  Cpu, 
  Layers, 
  Sparkles,
  ExternalLink,
  Package,
  HardDrive,
  Monitor,
  Check
} from 'lucide-react';
import { sound } from '../utils/audio';

const safePlay = (fn) => {
  try {
    if (typeof fn === 'function') fn();
  } catch {}
};

// Category metadata mapping for enhanced display
const categoryMetaMap = {
  GPU: {
    label: 'Graphics Cards (GPUs)',
    subtitle: 'NVIDIA RTX & AMD Radeon',
    icon: Cpu,
    description: '30-minute FurMark stress loop certified with sustained thermal & hotspot logs.'
  },
  CPU: {
    label: 'Desktop Processors (CPUs)',
    subtitle: 'AMD Ryzen & Intel Core',
    icon: Zap,
    description: 'Prime95 & Cinebench R23 verified stability with zero silicon clock degradation.'
  },
  MEMORY: {
    label: 'Memory Modules (RAM)',
    subtitle: 'DDR5 & DDR4 High Frequency',
    icon: Layers,
    description: 'MemTest86 4-pass zero error certified matched dual-channel gaming kits.'
  },
  RAM: {
    label: 'Memory Modules (RAM)',
    subtitle: 'DDR5 & DDR4 High Frequency',
    icon: Layers,
    description: 'MemTest86 4-pass zero error certified matched dual-channel gaming kits.'
  },
  MOTHERBOARDS: {
    label: 'Motherboards',
    subtitle: 'AM5, AM4 & LGA1700 Sockets',
    icon: Activity,
    description: 'PCIe 5.0 slot integrity & VRM multi-phase power delivery load tested.'
  },
  MOTHERBOARD: {
    label: 'Motherboards',
    subtitle: 'AM5, AM4 & LGA1700 Sockets',
    icon: Activity,
    description: 'PCIe 5.0 slot integrity & VRM multi-phase power delivery load tested.'
  },
  PSU: {
    label: 'Power Supplies (PSU)',
    subtitle: '80+ Gold & ATX 3.0 Standard',
    icon: Flame,
    description: 'Oscilloscope ripple noise < 15mV & 12VHPWR connector load tested.'
  },
  MONITOR: {
    label: 'Gaming Monitors',
    subtitle: '240Hz+ DyAc & Fast IPS Panels',
    icon: Monitor,
    description: 'Zero dead pixel RGB sweep verified with motion blur reduction strobing.'
  },
  STORAGE: {
    label: 'Solid State Storage (SSDs)',
    subtitle: 'PCIe 4.0 & NVMe M.2 Drives',
    icon: HardDrive,
    description: 'CrystalDiskInfo 100% SMART health verified with high TBW remaining.'
  }
};

export default function HomePage() {
  const { 
    items, 
    loadingItems, 
    setCurrentView,
    wishlistIds
  } = useApp();

  const { currentUser: authUser, openAuthModal } = useAuth();
  const navigate = useNavigate();
  const scrollContainerRef = useRef(null);

  // Guest prompt state
  const [guestMode, setGuestMode] = useState(() => {
    return localStorage.getItem('hot_guest_mode') === 'true';
  });

  const handleContinueAsGuest = () => {
    setGuestMode(true);
    localStorage.setItem('hot_guest_mode', 'true');
  };

  const handleScroll = (direction) => {
    if (scrollContainerRef.current) {
      const offset = direction === 'left' ? -380 : 380;
      scrollContainerRef.current.scrollBy({ left: offset, behavior: 'smooth' });
    }
  };

  const formatPrice = (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`;

  // =========================================================================
  // DYNAMIC CATEGORY CATALOGUE DISCOVERY
  // Aggregates existing categories from items, dynamically adding any new category
  // =========================================================================
  const dynamicCategories = useMemo(() => {
    const catMap = new Map();

    // Core baseline categories
    const baselineKeys = ['GPU', 'CPU', 'Memory', 'Motherboards', 'PSU', 'Monitor', 'Storage'];
    baselineKeys.forEach(k => {
      catMap.set(k.toUpperCase(), {
        key: k,
        totalCount: 0,
        availableCount: 0,
        minPrice: null,
        brands: new Set(),
        sampleImage: null
      });
    });

    // Dynamically ingest categories from database items
    items.forEach(item => {
      const rawCat = (item.category || 'Other').trim();
      const upperCat = rawCat.toUpperCase();

      if (!catMap.has(upperCat)) {
        catMap.set(upperCat, {
          key: rawCat,
          totalCount: 0,
          availableCount: 0,
          minPrice: null,
          brands: new Set(),
          sampleImage: null
        });
      }

      const entry = catMap.get(upperCat);
      entry.totalCount += 1;
      const isAvailable = item.status !== 'SOLD' && item.status !== 'sold';
      if (isAvailable) {
        entry.availableCount += 1;
      }

      const price = Number(item.askingPrice || item.price || item.asking_price) || 0;
      if (price > 0) {
        if (entry.minPrice === null || price < entry.minPrice) {
          entry.minPrice = price;
        }
      }

      if (item.brand) entry.brands.add(item.brand);
      if (!entry.sampleImage && (item.imageUrl || item.thumbnail)) {
        entry.sampleImage = item.imageUrl || item.thumbnail;
      }
    });

    return Array.from(catMap.values()).map(cat => {
      const upper = cat.key.toUpperCase();
      const meta = categoryMetaMap[upper] || {
        label: cat.key.charAt(0).toUpperCase() + cat.key.slice(1),
        subtitle: 'Verified Hardware Line',
        icon: Package,
        description: `Individually bench-tested ${cat.key} hardware certified with serialized diagnostic reports.`
      };

      const IconComponent = meta.icon;

      return {
        key: cat.key,
        label: meta.label,
        subtitle: meta.subtitle,
        IconComponent,
        description: meta.description,
        totalCount: cat.totalCount,
        availableCount: cat.availableCount,
        minPrice: cat.minPrice,
        sampleImage: cat.sampleImage,
        brands: Array.from(cat.brands).slice(0, 3).join(', ')
      };
    });
  }, [items]);

  const handleSelectCategory = (catKey) => {
    safePlay(() => sound?.playMechanicalClick?.());
    setCurrentView('products');
    navigate(`/products?category=${encodeURIComponent(catKey)}`);
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-8 flex-1 flex flex-col gap-8 sm:gap-12 w-full">
        
        {/* =========================================================================
            PROMPT: LOGIN OR CONTINUE AS GUEST
            ========================================================================= */}
        {!authUser && !guestMode && (
          <div className="bg-white rounded-2xl border border-red-border/70 p-5 sm:p-6 shadow-clean-md relative overflow-hidden flex flex-col sm:flex-row items-center justify-between gap-5 animate-in fade-in duration-200">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-red-light border border-red-border flex items-center justify-center text-red-primary shrink-0">
                <Sparkles className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-display font-extrabold text-base text-ink">
                  Welcome to HighonTek Hardware Desk
                </h3>
                <p className="text-xs text-secondary mt-0.5 max-w-xl">
                  Sign in to save wishlist bundles, track real-time counter-offers, and negotiate directly with hardware admins. Or continue exploring verified inventory as a guest.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0 w-full sm:w-auto">
              <button
                onClick={() => openAuthModal('LOGIN')}
                className="btn-red flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-semibold text-white shadow-clean-sm flex items-center justify-center gap-1.5"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In / Register</span>
              </button>
              <button
                onClick={handleContinueAsGuest}
                className="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-subtle hover:bg-zinc-200 border border-hairline text-xs font-semibold text-secondary hover:text-ink transition-colors text-center"
              >
                Continue as Guest
              </button>
            </div>
          </div>
        )}

        {/* =========================================================================
            HERO: INTRODUCTION TO HIGHONTEK
            ========================================================================= */}
        <section className="bg-white rounded-3xl border border-hairline p-6 sm:p-10 shadow-clean-sm flex flex-col gap-8 relative overflow-hidden">
          
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-light border border-red-border text-red-primary text-xs font-semibold mb-3">
              <ShieldCheck className="w-3.5 h-3.5" />
              Pre-Owned PC Hardware Marketplace &amp; Live Counter-Offer Protocol
            </div>
            
            <h1 className="text-3xl sm:text-5xl font-extrabold text-ink font-display tracking-tight leading-tight">
              Pre-Owned Hardware. <br />
              <span className="text-red-primary">Individually Bench-Tested.</span>
            </h1>

            <p className="text-sm sm:text-base text-secondary mt-4 leading-relaxed max-w-2xl">
              HighonTek eliminates the uncertainty of used PC gaming components. Every listing is a singular 1-of-1 hardware unit backed by published thermal stress logs, high-resolution PCB inspection, and real-time counter-offer negotiation.
            </p>

            <div className="flex flex-wrap items-center gap-3 mt-6">
              <button
                onClick={() => {
                  setCurrentView('products');
                  navigate('/products');
                }}
                className="btn-red px-5 py-2.5 rounded-xl text-xs font-semibold text-white shadow-clean-sm flex items-center gap-2"
              >
                <span>Browse Full Catalogue</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                onClick={() => {
                  const el = document.getElementById('how-it-works');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                className="px-5 py-2.5 rounded-xl bg-subtle hover:bg-zinc-200 border border-hairline text-xs font-semibold text-secondary hover:text-ink transition-colors"
              >
                How It Works
              </button>
            </div>
          </div>

          {/* 4 Feature Pillars */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-hairline">
            <div className="p-4 rounded-2xl bg-canvas border border-hairline flex flex-col gap-2">
              <div className="w-9 h-9 rounded-xl bg-white border border-hairline flex items-center justify-center text-red-primary font-bold shadow-clean-sm">
                <Cpu className="w-4 h-4" />
              </div>
              <h4 className="font-bold text-xs text-ink font-display">1-of-1 Serialized Stock</h4>
              <p className="text-[11px] text-muted leading-relaxed">
                No blind batch lots. You inspect the exact physical serial unit and photos you receive.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-canvas border border-hairline flex flex-col gap-2">
              <div className="w-9 h-9 rounded-xl bg-white border border-hairline flex items-center justify-center text-red-primary font-bold shadow-clean-sm">
                <Activity className="w-4 h-4" />
              </div>
              <h4 className="font-bold text-xs text-ink font-display">Lab Diagnostics</h4>
              <p className="text-[11px] text-muted leading-relaxed">
                FurMark 30m burn-in, MemTest86 4-pass, and Cinebench logs published transparently.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-canvas border border-hairline flex flex-col gap-2">
              <div className="w-9 h-9 rounded-xl bg-white border border-hairline flex items-center justify-center text-red-primary font-bold shadow-clean-sm">
                <MessageSquare className="w-4 h-4" />
              </div>
              <h4 className="font-bold text-xs text-ink font-display">Live Negotiation Desk</h4>
              <p className="text-[11px] text-muted leading-relaxed">
                Propose offers in ₹ or submit bundled multi-item counter-offers directly to techs.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-canvas border border-hairline flex flex-col gap-2">
              <div className="w-9 h-9 rounded-xl bg-white border border-hairline flex items-center justify-center text-red-primary font-bold shadow-clean-sm">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <h4 className="font-bold text-xs text-ink font-display">Direct Escrow Delivery</h4>
              <p className="text-[11px] text-muted leading-relaxed">
                First-to-finalize protocol with same-day insured BlueDart express tracking.
              </p>
            </div>
          </div>

        </section>

        {/* =========================================================================
            DYNAMIC CATALOGUE: HARDWARE CATEGORIES WITH HORIZONTAL SCROLL
            ========================================================================= */}
        <section className="flex flex-col gap-5">
          
          {/* Section Header & Controls */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-red-primary uppercase tracking-wider mb-1">
                <Sparkles className="w-3.5 h-3.5" />
                Live Component Catalogue
              </div>
              <h2 className="text-2xl font-extrabold text-ink font-display tracking-tight">
                Explore Hardware by Category
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Dynamic component types registered in our live inventory. Select any hardware line to inspect certified stock.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
              {/* Scroll Arrow Buttons */}
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handleScroll('left')}
                  className="p-2 rounded-xl bg-white border border-hairline hover:border-strong text-secondary hover:text-ink transition-colors shadow-clean-sm"
                  title="Scroll Left"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handleScroll('right')}
                  className="p-2 rounded-xl bg-white border border-hairline hover:border-strong text-secondary hover:text-ink transition-colors shadow-clean-sm"
                  title="Scroll Right"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <Link
                to="/products"
                onClick={() => setCurrentView('products')}
                className="text-xs font-bold text-red-primary hover:text-red-hover flex items-center gap-1 sm:ml-2"
              >
                View All Hardware →
              </Link>
            </div>
          </div>

          {/* Horizontal Scroll Catalogue Track */}
          {loadingItems ? (
            <div className="py-20 text-center">
              <div className="w-8 h-8 rounded-full border-2 border-red-primary border-t-transparent animate-spin mx-auto mb-2" />
              <p className="text-xs font-mono text-muted uppercase">Syncing catalogue database...</p>
            </div>
          ) : (
            <div
              ref={scrollContainerRef}
              className="flex items-stretch gap-4 sm:gap-6 overflow-x-auto pb-4 pt-1 no-scrollbar scroll-smooth snap-x snap-mandatory"
            >
              {dynamicCategories.map(cat => {
                const Icon = cat.IconComponent;
                return (
                  <div
                    key={cat.key}
                    onClick={() => handleSelectCategory(cat.key)}
                    className="w-[82vw] max-w-[320px] sm:w-[350px] sm:max-w-none shrink-0 snap-start bg-white rounded-2xl border border-hairline hover:border-red-border/70 p-5 sm:p-6 shadow-clean-sm hover:shadow-clean-md transition-all flex flex-col justify-between group cursor-pointer"
                  >
                    {/* Top Row: Icon & Availability Badge */}
                    <div>
                      <div className="flex items-center justify-between gap-3 mb-4">
                        <div className="w-12 h-12 rounded-2xl bg-red-light border border-red-border text-red-primary flex items-center justify-center group-hover:scale-105 transition-transform shadow-clean-sm">
                          <Icon className="w-6 h-6" />
                        </div>

                        {cat.availableCount > 0 ? (
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-bg text-emerald-text border border-emerald-border">
                            {cat.availableCount} Unit{cat.availableCount === 1 ? '' : 's'} In Stock
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-subtle text-muted border border-hairline">
                            {cat.totalCount > 0 ? 'Archive Sold' : 'Awaiting Intake'}
                          </span>
                        )}
                      </div>

                      {/* Title & Subtitle */}
                      <h3 className="text-lg font-bold text-ink font-display group-hover:text-red-primary transition-colors">
                        {cat.label}
                      </h3>
                      <div className="text-xs font-semibold text-secondary mt-0.5">
                        {cat.subtitle}
                      </div>

                      {/* Description */}
                      <p className="text-xs text-muted mt-2.5 leading-relaxed line-clamp-2">
                        {cat.description}
                      </p>

                      {/* Brand pills if present */}
                      {cat.brands && (
                        <div className="mt-3 text-[11px] font-mono text-muted truncate">
                          <span className="font-semibold text-secondary">Verified Brands:</span> {cat.brands}
                        </div>
                      )}
                    </div>

                    {/* Bottom Row: Price & Navigation CTA */}
                    <div className="mt-6 pt-4 border-t border-hairline flex items-center justify-between gap-3">
                      <div>
                        <div className="text-[10px] uppercase font-medium text-muted">
                          {cat.minPrice ? 'Starting From' : 'Status'}
                        </div>
                        <div className="text-base font-extrabold text-ink font-display tabular-nums">
                          {cat.minPrice ? formatPrice(cat.minPrice) : 'Intake Queue'}
                        </div>
                      </div>

                      <div className="px-3 py-1.5 rounded-xl bg-subtle group-hover:bg-red-light border border-hairline group-hover:border-red-border text-xs font-semibold text-secondary group-hover:text-red-primary transition-colors flex items-center gap-1">
                        <span>Browse Line</span>
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                      </div>
                    </div>

                  </div>
                );
              })}
            </div>
          )}

        </section>

        {/* =========================================================================
            TRANSPARENT PROTOCOL: HOW HIGHONTEK WORKS
            ========================================================================= */}
        <section id="how-it-works" className="bg-white rounded-3xl border border-hairline p-6 sm:p-10 shadow-clean-sm flex flex-col gap-8">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-red-primary uppercase tracking-wider mb-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              The Verified Protocol
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-ink font-display tracking-tight">
              How HighonTek Negotiation Operates
            </h2>
            <p className="text-xs sm:text-sm text-secondary mt-1 max-w-xl">
              Traditional marketplaces rely on opaque descriptions and checkout cart wars. Here is how our transparent real-time flow works:
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-canvas border border-hairline flex flex-col gap-3">
              <div className="w-8 h-8 rounded-full bg-ink text-white font-mono font-bold text-xs flex items-center justify-center">
                01
              </div>
              <h3 className="font-bold text-sm text-ink font-display">
                Inspect 1-of-1 Lab Diagnostics
              </h3>
              <p className="text-xs text-muted leading-relaxed">
                Review FurMark thermal curves, MemTest86 pass logs, high-resolution micro-photos, and condition grades before placing an offer.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-canvas border border-hairline flex flex-col gap-3">
              <div className="w-8 h-8 rounded-full bg-red-primary text-white font-mono font-bold text-xs flex items-center justify-center">
                02
              </div>
              <h3 className="font-bold text-sm text-ink font-display">
                Real-Time Live Negotiation
              </h3>
              <p className="text-xs text-muted leading-relaxed">
                Connect directly with certified hardware administrators. Submit custom offers in ₹ or combine multiple parts into one discounted bundle.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-canvas border border-hairline flex flex-col gap-3">
              <div className="w-8 h-8 rounded-full bg-emerald-text text-white font-mono font-bold text-xs flex items-center justify-center">
                03
              </div>
              <h3 className="font-bold text-sm text-ink font-display">
                Insured Escrow Settlement
              </h3>
              <p className="text-xs text-muted leading-relaxed">
                Once counter-offer terms are accepted, finalize via direct UPI escrow. Hardware is dispatched same-day via insured BlueDart express.
              </p>
            </div>
          </div>
        </section>

        {/* =========================================================================
            BOTTOM CALL TO ACTION
            ========================================================================= */}
        <section className="rounded-3xl bg-gradient-to-br from-zinc-900 to-black text-white p-6 sm:p-12 shadow-clean-lg relative overflow-hidden flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="max-w-xl">
            <h2 className="text-2xl sm:text-3xl font-extrabold font-display tracking-tight text-white">
              Ready to Upgrade Your PC Rig?
            </h2>
            <p className="text-xs sm:text-sm text-zinc-300 mt-2 leading-relaxed">
              Explore available 1-of-1 certified GPUs, processors, RAM modules, and power supplies. Negotiate in real-time today.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
            <button
              onClick={() => {
                setCurrentView('products');
                navigate('/products');
              }}
              className="btn-red px-6 py-3 rounded-xl text-xs font-semibold text-white shadow-clean-sm flex items-center justify-center gap-2"
            >
              <span>Explore All Products</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                setCurrentView('wishlist');
                navigate('/wishlist');
              }}
              className="px-6 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white transition-colors flex items-center justify-center gap-2"
            >
              <Bookmark className="w-4 h-4" />
              <span>Bundle Wishlist ({wishlistIds.length})</span>
            </button>
          </div>
        </section>

      </div>
    </div>
  );
}
