import React from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { 
  Check, 
  ShieldCheck, 
  Flame, 
  Bookmark, 
  MessageSquare, 
  ExternalLink,
  Activity,
  Cpu,
  Layers,
  Receipt
} from 'lucide-react';
import { sound } from '../utils/audio';

const safePlay = (fn) => {
  try {
    if (typeof fn === 'function') fn();
  } catch {}
};

export default function InventoryCard({ item, onSelectProduct }) {
  const navigate = useNavigate();
  const { 
    openNegotiation, 
    openDiagModal, 
    toggleWishlist, 
    isWishlisted 
  } = useApp();
  const { currentUser } = useAuth();

  const isCurrentUserBuyer = currentUser && item.buyer_id && String(item.buyer_id) === String(currentUser.id);
  const isSold = (item.status === 'SOLD' || item.status === 'sold') && !isCurrentUserBuyer;
  const wishlisted = isWishlisted(item.id);
  const askingPrice = Number(item.askingPrice || item.price || item.asking_price) || 0;

  // Format specs list
  let specsList = [];
  if (Array.isArray(item.specs)) {
    specsList = item.specs;
  } else if (typeof item.specs === 'string') {
    specsList = item.specs.split(',').map(s => s.trim()).filter(Boolean);
  }
  if (specsList.length === 0) {
    specsList = [
      item.stressTestBadge || 'FurMark / Prime95 Stress Loop Passed',
      'Verified 1-of-1 Individual PCB & Serial Inspection',
      'Zero Bit Flip Error Certification'
    ];
  }

  const formatPrice = (val) => `₹${Number(val).toLocaleString('en-IN')}`;

  return (
    <div className="bg-white rounded-2xl border border-hairline hover:border-strong shadow-clean-sm hover:shadow-clean-md transition-all duration-200 flex flex-col justify-between overflow-hidden group">
      
      {/* Top Header: Badge & Serial */}
      <div className="p-4 pb-0 flex items-center justify-between gap-2">
        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 ${
          isCurrentUserBuyer
            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
            : isSold 
            ? 'bg-ink text-white' 
            : item.activeChatsCount >= 2 
            ? 'bg-amber-bg text-amber-text border border-amber-border'
            : 'bg-emerald-bg text-emerald-text border border-emerald-border'
        }`}>
          {isCurrentUserBuyer ? (
            <>
              <Check className="w-3 h-3 text-emerald-600" />
              Yours • Fulfilled
            </>
          ) : isSold ? (
            'Sold • 1 of 1'
          ) : item.activeChatsCount >= 2 ? (
            <>
              <Flame className="w-3 h-3 text-amber-text fill-amber-text" />
              High Demand • In Talks
            </>
          ) : (
            <>
              <ShieldCheck className="w-3 h-3" />
              Available • 1 of 1
            </>
          )}
        </span>

        <span className="text-[11px] font-mono text-muted">
          {item.serialNumber || item.serial || item.sku || `SKU-${item.id}`}
        </span>
      </div>

      {/* Hardware Visual / Photo Stage */}
      <div className="p-4 pt-3 flex flex-col items-center select-none">
        <div 
          onClick={() => {
            safePlay(() => sound?.playMechanicalClick?.());
            if (onSelectProduct) onSelectProduct(item);
            navigate(`/product/${item.id}`);
          }}
          className="w-full h-44 rounded-xl bg-subtle/80 flex items-center justify-center p-3 relative overflow-hidden group-hover:bg-subtle transition-colors cursor-pointer"
        >
          {/* Floating Quick Wishlist Icon */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              toggleWishlist(item.id);
            }}
            className={`absolute top-2 right-2 z-10 w-7 h-7 rounded-lg border flex items-center justify-center transition-all shadow-clean-xs ${
              wishlisted 
                ? 'bg-white text-red-primary border-red-border ring-1 ring-red-primary/30' 
                : 'bg-white/80 backdrop-blur-xs text-muted hover:text-ink border-hairline hover:bg-white'
            }`}
            title={wishlisted ? 'Saved in Wishlist' : 'Quick add to Wishlist'}
          >
            <Bookmark className={`w-3 h-3 ${wishlisted ? 'fill-red-primary text-red-primary' : ''}`} />
          </button>

          {item.imageUrl || item.thumbnail ? (
            <img 
              src={item.imageUrl || item.thumbnail} 
              alt={item.title}
              className="max-h-full max-w-full object-contain drop-shadow-md group-hover:scale-105 transition-transform duration-200"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-white border border-hairline flex items-center justify-center text-red-primary shadow-clean-sm">
              <Cpu className="w-8 h-8" />
            </div>
          )}
        </div>

        {/* Diagnostics Modal Link */}
        <button
          onClick={() => openDiagModal(item)}
          className="mt-2 text-xs font-semibold text-secondary hover:text-red-primary flex items-center gap-1 transition-colors"
        >
          Inspect Lab Diagnostics →
        </button>
      </div>

      {/* Card Body: Category, Title & Specs */}
      <div className="px-4 flex-1 flex flex-col">
        <div className="text-[11px] font-medium text-muted uppercase">
          {item.category} • {item.grade || 'Grade A+ Mint'}
        </div>

        <h3 
          onClick={() => {
            safePlay(() => sound?.playMechanicalClick?.());
            if (onSelectProduct) onSelectProduct(item);
            navigate(`/product/${item.id}`);
          }}
          className="text-sm font-bold text-ink font-display line-clamp-2 mt-1 hover:text-red-primary cursor-pointer transition-colors"
          title={item.title}
        >
          {item.title}
        </h3>

        {/* Specs List */}
        <ul className="mt-3 space-y-1 text-xs text-secondary flex-1">
          {specsList.slice(0, 3).map((spec, idx) => (
            <li key={idx} className="flex items-start gap-1.5 truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-red-primary shrink-0 mt-1.5" />
              <span className="truncate">{spec}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Card Footer: Price & Actions */}
      <div className="p-4 pt-3 mt-3 border-t border-hairline flex items-center justify-between gap-3 bg-canvas/60">
        <div>
          <div className="text-[10px] font-medium text-muted uppercase">
            Asking Price
          </div>
          <div className="text-base font-extrabold text-ink tabular-nums font-display">
            {formatPrice(askingPrice)}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isCurrentUserBuyer ? (
            <Link
              to="/orders"
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-clean-sm flex items-center gap-1.5 transition-colors"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Your Order</span>
            </Link>
          ) : !isSold ? (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleWishlist(item.id);
                }}
                className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                  wishlisted 
                    ? 'bg-red-light text-red-primary border-red-border shadow-clean-xs' 
                    : 'bg-white text-secondary hover:text-ink border-hairline hover:border-red-border'
                }`}
                title={wishlisted ? 'Saved in Wishlist (click to remove)' : 'Save to bundle wishlist'}
              >
                <Bookmark className={`w-3.5 h-3.5 ${wishlisted ? 'fill-red-primary text-red-primary' : ''}`} />
              </button>

              <button
                onClick={() => openNegotiation(item.id)}
                className="btn-red px-3 py-1.5 rounded-xl text-xs font-semibold text-white shadow-clean-sm flex items-center gap-1 shrink-0"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Negotiate</span>
              </button>
            </>
          ) : (
            <span className="px-3 py-1.5 rounded-xl bg-subtle text-muted text-xs font-bold font-mono">
              Sold Out
            </span>
          )}
        </div>
      </div>

    </div>
  );
}
