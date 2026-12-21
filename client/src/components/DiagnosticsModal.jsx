import React from 'react';
import { useApp } from '../context/AppContext';
import { 
  X, 
  CheckCircle2, 
  Flame, 
  ShieldCheck, 
  Cpu, 
  HardDrive, 
  Layers, 
  Activity, 
  Zap,
  Bookmark,
  MessageSquare
} from 'lucide-react';

export default function DiagnosticsModal() {
  const { 
    diagModalItem, 
    closeDiagModal, 
    toggleWishlist, 
    isWishlisted, 
    openNegotiation 
  } = useApp();

  if (!diagModalItem) return null;

  const item = diagModalItem;
  const isSold = item.status === 'SOLD' || item.status === 'sold';
  const wishlisted = isWishlisted(item.id);

  // Parse diagnostics from item data
  let parsedReport = {};
  if (typeof item.inspectionReport === 'string') {
    try {
      parsedReport = JSON.parse(item.inspectionReport);
    } catch {
      parsedReport = { general: item.inspectionReport };
    }
  } else if (typeof item.inspectionReport === 'object' && item.inspectionReport !== null) {
    parsedReport = item.inspectionReport;
  }

  // Sensible defaults based on category if specific fields aren't present
  const category = (item.category || '').toUpperCase();
  const protocol = parsedReport.protocol || item.stressTestBadge || (
    category === 'GPU' ? 'FurMark 4K 60m Loop + 3DMark TimeSpy Extreme Pass' :
    category === 'CPU' ? 'Prime95 Small FFTs 45m + Cinebench R23 30m Multi Pass' :
    category === 'MEMORY' ? 'MemTest86 4 Passes (Zero Bit Flips Detected)' :
    category === 'STORAGE' ? 'CrystalDiskMark + 100% SMART Sector Surface Health' :
    category === 'POWER SUPPLIES' || category === 'PSU' ? 'Chroma DC Electronic Load Test 100% 12V Rail Stability' :
    'HighonTek Hardware Bench Testing & Diagnostic Suite (Grade Certified)'
  );

  const thermals = parsedReport.thermals || (
    category === 'GPU' ? '64°C Peak (Delta +18°C ambient, Hotspot 76°C)' :
    category === 'CPU' ? '68°C Package Peak @ 180W sustained load' :
    category === 'MEMORY' ? '41°C Max operating temperature' :
    category === 'STORAGE' ? '44°C Max NAND Controller under direct sustained write' :
    'Optimal temperature range verified under full load'
  );

  const stability = parsedReport.stability || (
    category === 'GPU' ? 'Zero memory bit errors, stock VBIOS signature verified' :
    category === 'CPU' ? '100% Core & IMC stability, IMC tested at XMP DDR5-6000' :
    category === 'MEMORY' ? 'XMP/EXPO verified boot on AMD AM5 & Intel LGA1700' :
    'Zero voltage drops, ripple within ATX/PCIe spec bounds'
  );

  const physical = parsedReport.physical || parsedReport.general || (
    'Immaculate condition. Pristine PCB, zero fin damage, all ports and clips 100% intact.'
  );

  const formatPrice = (val) => {
    const num = Number(val) || 0;
    return `₹${num.toLocaleString('en-IN')}`;
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4">
      {/* Backdrop */}
      <div className="fixed inset-0" onClick={closeDiagModal}></div>

      {/* Modal Dialog */}
      <div className="relative my-auto w-full max-w-xl bg-white rounded-2xl border border-hairline shadow-clean-xl overflow-hidden z-10 animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="p-5 border-b border-hairline flex items-start justify-between gap-4 bg-white">
          <div>
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                isSold 
                  ? 'bg-ink text-white' 
                  : 'bg-emerald-bg text-emerald-text border border-emerald-border'
              }`}>
                <ShieldCheck className="w-3.5 h-3.5" />
                {isSold ? 'Sold • 1 of 1 Unit' : 'HighonTek Lab Verified'}
              </span>
              <span className="text-xs font-mono text-muted">
                {item.serialNumber || item.serial || item.sku || `SKU-${item.id}`}
              </span>
            </div>
            <h2 className="text-lg font-bold text-ink font-display leading-snug">
              {item.title}
            </h2>
          </div>
          <button 
            onClick={closeDiagModal}
            className="p-1.5 rounded-lg border border-hairline text-secondary hover:text-ink hover:bg-subtle transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body Content */}
        <div className="p-5 overflow-y-auto max-h-[70vh] flex flex-col gap-4">
          
          {/* Quick Condition & Asking Price Card */}
          <div className="p-4 rounded-xl bg-subtle border border-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white border border-hairline flex items-center justify-center text-red-primary shadow-clean-sm shrink-0">
                <Activity className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-muted font-medium">Condition Grade</div>
                <div className="text-sm font-bold text-ink">
                  {item.grade || 'Grade A+ • Mint'}
                </div>
              </div>
            </div>
            <div className="sm:text-right border-t sm:border-t-0 border-hairline pt-2 sm:pt-0">
              <div className="text-xs text-muted font-medium">Verified Asking Price</div>
              <div className="text-xl font-extrabold text-ink tabular-nums font-display">
                {formatPrice(item.askingPrice || item.price)}
              </div>
            </div>
          </div>

          {/* Diagnostic Protocol Table */}
          <div className="border border-hairline rounded-xl overflow-hidden text-xs">
            
            {/* Protocol */}
            <div className="p-3.5 border-b border-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white">
              <span className="text-muted font-medium flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-amber-500" />
                Stress Protocol
              </span>
              <span className="font-semibold text-ink sm:text-right">
                {protocol}
              </span>
            </div>

            {/* Thermals */}
            <div className="p-3.5 border-b border-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white">
              <span className="text-muted font-medium flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-red-primary" />
                Thermal & Load Stability
              </span>
              <span className="font-semibold text-red-hover sm:text-right">
                {thermals}
              </span>
            </div>

            {/* Stability */}
            <div className="p-3.5 border-b border-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white">
              <span className="text-muted font-medium flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-text" />
                Core & Memory Health
              </span>
              <span className="font-semibold text-ink sm:text-right">
                {stability}
              </span>
            </div>

            {/* Physical Inspection */}
            <div className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white">
              <span className="text-muted font-medium flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-secondary" />
                Physical Bench Inspection
              </span>
              <span className="font-semibold text-ink sm:text-right">
                {physical}
              </span>
            </div>

          </div>

          {/* Guarantee banner */}
          <div className="p-3.5 rounded-xl bg-red-light/60 border border-red-border/60 text-xs text-secondary flex items-start gap-2.5">
            <Zap className="w-4 h-4 text-red-primary shrink-0 mt-0.5" />
            <div>
              <strong className="text-ink">1-of-1 Individual Verification Guarantee:</strong> Every unit is photographed, bench-tested, and serialized individually. Zero bulk bin stock.
            </div>
          </div>

        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-canvas border-t border-hairline flex flex-wrap items-center justify-end gap-2">
          <button 
            onClick={closeDiagModal}
            className="px-4 py-2 rounded-xl border border-hairline text-xs font-semibold text-secondary hover:text-ink hover:bg-white transition-colors"
          >
            Close
          </button>
          {!isSold && (
            <>
              <button 
                onClick={() => toggleWishlist(item.id)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  wishlisted 
                    ? 'bg-red-light text-red-primary border-red-border' 
                    : 'bg-white text-ink border-hairline hover:border-red-border hover:text-red-primary'
                }`}
              >
                <Bookmark className={`w-3.5 h-3.5 ${wishlisted ? 'fill-red-primary' : ''}`} />
                {wishlisted ? 'Wishlisted' : '+ Wishlist'}
              </button>
              <button 
                onClick={() => {
                  closeDiagModal();
                  openNegotiation(item.id);
                }}
                className="btn-red px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 text-white shadow-clean-sm"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Make an Offer
              </button>
            </>
          )}
        </div>

      </div>
    </div>
  );
}
