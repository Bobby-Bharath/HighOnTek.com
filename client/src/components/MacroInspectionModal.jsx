import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { 
  X, 
  CheckCircle2, 
  ShieldCheck, 
  Zap, 
  Cpu, 
  Package, 
  Activity, 
  MessageSquare, 
  Info,
  Maximize2,
  Sliders,
  Sparkles
} from 'lucide-react';

export default function MacroInspectionModal() {
  const { inspectingItem, closeInspection, openNegotiation } = useApp();
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [zoomActive, setZoomActive] = useState(false);
  const [mousePos, setMousePos] = useState({ x: 50, y: 50 });

  if (!inspectingItem) return null;

  const parseSafe = (val, fallback) => {
    if (val === null || val === undefined) return fallback;
    if (typeof val === 'object') return val;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed) return fallback;
      try {
        const parsed = JSON.parse(trimmed);
        return parsed !== null && parsed !== undefined ? parsed : fallback;
      } catch {
        return fallback;
      }
    }
    return fallback;
  };

  const parsedImages = parseSafe(inspectingItem.images, null);
  const images = Array.isArray(parsedImages) && parsedImages.length > 0 
    ? parsedImages 
    : [inspectingItem.thumbnail || 'https://images.unsplash.com/photo-1587202372775-e229f172b9d7?auto=format&fit=crop&w=1200&q=80'];

  const parsedMacro = parseSafe(inspectingItem.macro_photos, []);
  const macroPhotos = Array.isArray(parsedMacro) ? parsedMacro : [];

  const parsedSpecs = parseSafe(inspectingItem.specs, {});
  const specs = typeof parsedSpecs === 'object' && !Array.isArray(parsedSpecs) ? parsedSpecs : {};

  let accessoriesIncluded = [];
  const parsedAccessories = parseSafe(inspectingItem.accessories_included, null);
  if (Array.isArray(parsedAccessories)) {
    accessoriesIncluded = parsedAccessories;
  } else if (typeof inspectingItem.accessories_included === 'string' && inspectingItem.accessories_included.trim()) {
    accessoriesIncluded = inspectingItem.accessories_included.split(',').map(s => s.trim()).filter(Boolean);
  }

  const handleMouseMove = (e) => {
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - left) / width) * 100;
    const y = ((e.clientY - top) / height) * 100;
    setMousePos({ x, y });
  };

  const gradeBadgeStyles = {
    PRISTINE: 'bg-emerald-950/70 border-emerald-500/50 text-emerald-400',
    NEAR_MINT: 'bg-cyan-950/70 border-cyan-500/50 text-cyan-400',
    LIGHT_WEAR: 'bg-amber-950/70 border-amber-500/50 text-amber-400',
    BATTLE_TESTED: 'bg-rose-950/70 border-rose-500/50 text-rose-400'
  }[inspectingItem.condition_grade] || 'bg-zinc-800 text-zinc-300';

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2.5 sm:p-6 bg-obsidian-deep/85 backdrop-blur-md overflow-y-auto">
      
      <div className="relative w-full max-w-5xl bg-charcoal border border-charcoal-border rounded-2xl shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header Bar */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-charcoal-border flex flex-wrap items-center justify-between gap-3 bg-charcoal-elevated">
          <div className="flex items-center space-x-3 min-w-0 flex-1">
            <span className="w-2.5 h-2.5 rounded-full bg-cyber-red animate-pulse shrink-0" />
            <div className="min-w-0">
              <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 block truncate">
                Bench-Certified Hardware Report // SKU: {inspectingItem.sku}
              </span>
              <h2 className="text-base sm:text-lg font-space font-bold text-white leading-tight truncate">
                {inspectingItem.title}
              </h2>
            </div>
          </div>

          <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
            <span className={`px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-mono font-bold border ${gradeBadgeStyles}`}>
              {inspectingItem.condition_label || inspectingItem.condition_grade}
            </span>

            <button
              onClick={closeInspection}
              className="p-1.5 rounded-lg bg-charcoal hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors border border-charcoal-border"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-charcoal-border max-h-[82dvh] overflow-y-auto">
          
          {/* Left Column: Macro Photography & Interactive Zoom (7 Cols) */}
          <div className="lg:col-span-7 p-4 sm:p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-mono uppercase text-zinc-400 flex items-center space-x-1.5">
                  <Maximize2 className="w-3.5 h-3.5 text-cyber-cyan" />
                  <span>Interactive Macro Inspection</span>
                </span>
                <span className="hidden sm:inline text-[11px] font-mono text-zinc-500">
                  Hover to magnify 2.5x
                </span>
              </div>

              {/* Main Image Viewer with Zoom Lens */}
              <div 
                className="w-full h-64 sm:h-96 rounded-xl bg-obsidian border border-charcoal-border overflow-hidden relative sm:cursor-crosshair group select-none"
                onMouseEnter={() => setZoomActive(true)}
                onMouseLeave={() => setZoomActive(false)}
                onMouseMove={handleMouseMove}
              >
                <img
                  src={images[selectedImageIdx] || inspectingItem.thumbnail}
                  alt={inspectingItem.title}
                  className="w-full h-full object-cover transition-all"
                  style={{
                    transformOrigin: `${mousePos.x}% ${mousePos.y}%`,
                    transform: zoomActive ? 'scale(2.4)' : 'scale(1)',
                    transition: zoomActive ? 'none' : 'transform 0.2s ease-out'
                  }}
                />

                {/* Macro Overlay indicator */}
                <div className="absolute bottom-3 left-3 px-2 py-1 rounded bg-obsidian/85 backdrop-blur text-[10px] font-mono text-zinc-400 border border-zinc-700/60 pointer-events-none">
                  Magnifier: {zoomActive ? `Active (${Math.round(mousePos.x)}%, ${Math.round(mousePos.y)}%)` : 'Hover Image'}
                </div>

                <div className="absolute top-3 right-3 px-2 py-1 rounded bg-obsidian/85 backdrop-blur text-[10px] font-mono text-emerald-400 border border-emerald-500/40 pointer-events-none flex items-center space-x-1">
                  <ShieldCheck className="w-3 h-3" />
                  <span>Optics Inspected</span>
                </div>
              </div>

              {/* Thumbnail Selector */}
              {images.length > 1 && (
                <div className="mt-3 flex space-x-2 overflow-x-auto pb-1">
                  {images.map((img, idx) => (
                    <button
                      key={idx}
                      onClick={() => setSelectedImageIdx(idx)}
                      className={`w-16 h-16 rounded-lg overflow-hidden border-2 transition-all flex-shrink-0 ${
                        selectedImageIdx === idx 
                          ? 'border-cyber-red shadow-glow-red scale-105' 
                          : 'border-charcoal-border hover:border-zinc-500 opacity-60 hover:opacity-100'
                      }`}
                    >
                      <img src={img} alt={`View ${idx + 1}`} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Wear Notes Report */}
            <div className="mt-6 p-4 rounded-xl bg-charcoal-elevated border border-charcoal-border">
              <span className="text-xs font-mono uppercase text-cyber-red font-bold flex items-center space-x-1.5 mb-1.5">
                <Info className="w-3.5 h-3.5" />
                <span>Physical Condition & Wear Log</span>
              </span>
              <p className="text-xs text-zinc-300 leading-relaxed font-sans">
                {inspectingItem.wear_notes}
              </p>
              <div className="mt-2 pt-2 border-t border-charcoal-border flex items-center justify-between text-[11px] font-mono text-zinc-500">
                <span>Technician: Vikram (Bench Lead)</span>
                <span>Serial: {inspectingItem.serial_number}</span>
              </div>
            </div>

          </div>

          {/* Right Column: Bench Specs & Verification Checklist (5 Cols) */}
          <div className="lg:col-span-5 p-6 flex flex-col justify-between space-y-6">
            
            <div className="space-y-5">
              
              {/* Lab Bench Inspection Cards */}
              <div>
                <span className="text-xs font-mono uppercase text-zinc-400 flex items-center space-x-1.5 mb-2.5">
                  <Activity className="w-3.5 h-3.5 text-cyber-red" />
                  <span>Diagnostic Lab Bench Test</span>
                </span>
                
                <div className="space-y-2">
                  {Object.entries(inspectingItem.inspection_report || {}).map(([key, val]) => (
                    <div key={key} className="p-2.5 rounded-lg bg-charcoal-elevated border border-charcoal-border flex items-start justify-between">
                      <span className="text-xs font-mono text-zinc-400 capitalize">
                        {key.replace(/_/g, ' ')}:
                      </span>
                      <span className="text-xs font-mono text-emerald-400 font-semibold text-right ml-2">
                        {val}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Hardware Specifications */}
              <div>
                <span className="text-xs font-mono uppercase text-zinc-400 flex items-center space-x-1.5 mb-2.5">
                  <Cpu className="w-3.5 h-3.5 text-cyber-cyan" />
                  <span>Hardware Specifications</span>
                </span>
                
                <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                  {Object.entries(specs).map(([key, val]) => (
                    <div key={key} className="p-2 rounded bg-charcoal-elevated/70 border border-charcoal-border">
                      <span className="text-[10px] text-zinc-500 uppercase block">
                        {key.replace(/_/g, ' ')}
                      </span>
                      <span className="text-zinc-200 font-semibold truncate block" title={val}>
                        {val}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Accessories Included */}
              <div>
                <span className="text-xs font-mono uppercase text-zinc-400 flex items-center space-x-1.5 mb-2">
                  <Package className="w-3.5 h-3.5 text-amber-400" />
                  <span>Accessories Checklist</span>
                </span>

                <div className="space-y-1.5">
                  {accessoriesIncluded.map((acc, i) => (
                    <div key={i} className="flex items-center space-x-2 text-xs font-mono text-zinc-300">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                      <span>{acc}</span>
                    </div>
                  ))}
                </div>
              </div>

            </div>

            {/* Bottom Actions Bar */}
            <div className="pt-4 border-t border-charcoal-border space-y-3">
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="text-[10px] font-mono text-zinc-500 uppercase">
                    Asking Price (INR)
                  </span>
                  <div className="flex items-baseline space-x-2">
                    <span className="text-2xl font-space font-bold text-white">
                      ₹{inspectingItem.asking_price.toLocaleString('en-IN')}
                    </span>
                    <span className="text-xs font-mono text-zinc-500 line-through">
                      ₹{inspectingItem.original_msrp.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-xs font-mono text-emerald-400 font-semibold block">
                    Zero Pre-order Wait
                  </span>
                  <span className="text-[10px] font-mono text-zinc-400">
                    Dispatches in 24 Hours
                  </span>
                </div>
              </div>

              <button
                disabled={inspectingItem.status === 'SOLD'}
                onClick={() => {
                  closeInspection();
                  openNegotiation(inspectingItem.id);
                }}
                className={`w-full py-3 rounded-xl font-space font-bold uppercase tracking-wider text-sm transition-all flex items-center justify-center space-x-2 ${
                  inspectingItem.status === 'SOLD'
                    ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed border border-zinc-700'
                    : 'bg-cyber-red hover:bg-cyber-crimson text-white shadow-glow-red hover:shadow-glow-red-lg'
                }`}
              >
                <MessageSquare className="w-4 h-4" />
                <span>
                  {inspectingItem.status === 'SOLD' ? 'Item Already Sold' : 'Open Negotiation Channel (₹)'}
                </span>
              </button>
            </div>

          </div>

        </div>

      </div>

    </div>
  );
}
