import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { 
  X, 
  MessageSquare, 
  CheckCircle2, 
  Clock, 
  ChevronRight, 
  ShieldCheck, 
  CreditCard, 
  Flame, 
  ArrowRight, 
  Package, 
  Layers, 
  Sparkles, 
  Truck, 
  Store,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { sound } from '../utils/audio';
import { socket } from '../utils/socket';

const safePlay = (fn) => {
  try {
    if (typeof fn === 'function') fn();
  } catch {}
};

export default function InboxDrawer({ isOpen, onClose }) {
  const { currentUser, setActiveSessionId } = useApp();
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedSessionIds, setExpandedSessionIds] = useState(new Set());

  const toggleSessionExpand = (sessId, e) => {
    e?.stopPropagation();
    setExpandedSessionIds(prev => {
      const next = new Set(prev);
      if (next.has(sessId)) next.delete(sessId);
      else next.add(sessId);
      return next;
    });
  };

  const fetchInbox = async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/sessions?userId=${currentUser.id}&role=${currentUser.role}`);
      if (res.ok) {
        const data = await res.json();
        setSessions(data);
      }
    } catch (err) {
      console.error('Failed to load inbox sessions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchInbox();
    }
  }, [isOpen, currentUser]);

  useEffect(() => {
    const handlePriceSynced = () => {
      fetchInbox();
    };
    socket.on('price_synced', handlePriceSynced);
    return () => {
      socket.off('price_synced', handlePriceSynced);
    };
  }, [currentUser]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-sm animate-in fade-in duration-200">
      
      <div 
        className="w-full max-w-md bg-white border-l border-hairline h-[100dvh] shadow-clean-xl flex flex-col justify-between animate-in slide-in-from-right duration-250"
      >
        
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-hairline bg-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-light border border-red-border flex items-center justify-center text-red-primary relative">
              <MessageSquare className="w-4 h-4" />
              {sessions.some(s => s.unread_buyer > 0 || s.unread_admin > 0) && (
                <span className="w-2.5 h-2.5 rounded-full bg-red-primary absolute -top-0.5 -right-0.5 border-2 border-white" />
              )}
            </div>
            <div>
              <h3 className="text-base font-bold font-display text-ink leading-tight">
                Live Negotiations ({sessions.length})
              </h3>
              <p className="text-[11px] text-muted">
                {currentUser?.name} • {currentUser?.role === 'ADMIN' ? 'Senior Admin Desk' : 'Verified Buyer'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl border border-hairline text-secondary hover:text-ink hover:bg-subtle transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sessions List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-canvas">
          {loading ? (
            <div className="py-16 text-center">
              <div className="w-7 h-7 rounded-full border-2 border-red-primary border-t-transparent animate-spin mx-auto mb-2" />
              <p className="text-xs text-muted">Loading active negotiation channels...</p>
            </div>
          ) : sessions.length === 0 ? (
            <div className="py-16 text-center bg-white rounded-2xl border border-hairline p-6 shadow-clean-sm">
              <Package className="w-10 h-10 text-muted mx-auto mb-3" />
              <h4 className="font-bold text-ink text-sm font-display mb-1">
                No Active Negotiations
              </h4>
              <p className="text-xs text-muted max-w-xs mx-auto">
                Explore our certified 1-of-1 hardware catalogue and click "Negotiate" on any item to open a live desk.
              </p>
            </div>
          ) : (
            sessions.map((s) => {
              const unread = currentUser?.role === 'ADMIN' ? s.unread_admin : s.unread_buyer;
              const isExpanded = expandedSessionIds.has(s.id);

              // Detect if bought by current user in their other deal
              const isBoughtInOtherDeal = s.status === 'SOLD_TO_OTHER' && (
                (s.item_buyer_id && currentUser && String(s.item_buyer_id) === String(currentUser.id)) ||
                sessions.some(other => 
                  other.id !== s.id && 
                  (other.status === 'SOLD' || other.status === 'AGREED' || other.status === 'RETURNED') && 
                  (other.item_id === s.item_id || other.items?.some(it => it.id === s.item_id))
                )
              );

              const isLocked = s.status === 'SOLD_TO_OTHER' && !isBoughtInOtherDeal;
              const priceVal = s.agreed_price || s.last_offer_amount || s.item_asking_price || 0;
              const sessItems = (s.items && s.items.length > 0) ? s.items : [{
                id: s.item_id,
                sku: s.item_sku,
                title: s.item_title,
                thumbnail: s.item_thumbnail,
                asking_price: s.item_asking_price || s.asking_price
              }];

              return (
                <div
                  key={s.id}
                  onClick={() => {
                    safePlay(() => sound?.playMechanicalClick?.());
                    setActiveSessionId(s.id);
                    onClose();
                  }}
                  className={`p-4 rounded-2xl bg-white border cursor-pointer transition-all flex flex-col justify-between group shadow-clean-sm ${
                    unread > 0 
                      ? 'border-red-primary ring-1 ring-red-primary/30' 
                      : 'border-hairline hover:border-strong'
                  }`}
                >
                  {/* Top Badges: Deal ID, Bundle Tag & Status */}
                  <div className="flex items-center justify-between gap-2 mb-2 pb-2 border-b border-hairline/60">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded-md bg-subtle text-ink font-mono font-bold text-[10px] border border-hairline">
                        #{s.id.replace('sess_', '')}
                      </span>

                      {(s.is_bundle || sessItems.length > 1) ? (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-red-light text-red-primary border border-red-border flex items-center gap-1">
                          <Sparkles className="w-3 h-3" />
                          <span>BUNDLE ({sessItems.length} SKUs)</span>
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono text-muted uppercase">
                          {s.item_sku}
                        </span>
                      )}

                      {/* Fulfillment type badge */}
                      {s.fulfillment_type === 'HIGHONTEK_DELIVERY' ? (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-0.5">
                          <Truck className="w-2.5 h-2.5" />
                          <span>Delivery</span>
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-zinc-100 text-secondary border border-hairline flex items-center gap-0.5">
                          <Store className="w-2.5 h-2.5" />
                          <span>Pickup</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {/* Products Accordion Toggle */}
                      <button
                        onClick={(e) => toggleSessionExpand(s.id, e)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors flex items-center gap-1 ${
                          isExpanded 
                            ? 'bg-ink text-white border-ink' 
                            : 'bg-white hover:bg-subtle text-secondary hover:text-ink border-hairline'
                        }`}
                        title="View products in deal"
                      >
                        <Layers className="w-3 h-3 text-red-primary" />
                        <span>{sessItems.length} SKU{sessItems.length > 1 ? 's' : ''}</span>
                        {isExpanded ? <ChevronUp className="w-2.5 h-2.5" /> : <ChevronDown className="w-2.5 h-2.5" />}
                      </button>

                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                        isBoughtInOtherDeal
                          ? 'bg-amber-100 text-amber-800 border border-amber-300'
                          : s.status === 'SOLD'
                          ? 'bg-ink text-white'
                          : s.status === 'AGREED'
                          ? 'bg-emerald-bg text-emerald-text border border-emerald-border'
                          : isLocked
                          ? 'bg-subtle text-muted line-through'
                          : 'bg-amber-bg text-amber-text border border-amber-border'
                      }`}>
                        {isBoughtInOtherDeal ? 'BOUGHT IN OTHER DEAL' : s.status.replace('_', ' ')}
                      </span>
                    </div>
                  </div>

                  {/* Main Visual & Titles */}
                  <div className="flex items-start gap-3">
                    {/* Visual: Single thumbnail or overlapping bundle thumbnail strip */}
                    {(s.is_bundle || sessItems.length > 1) ? (
                      <div className="flex -space-x-4 shrink-0 overflow-hidden py-1">
                        {sessItems.slice(0, 3).map((it, idx) => (
                          <div 
                            key={idx} 
                            className="w-10 h-10 rounded-xl bg-white border border-hairline flex items-center justify-center p-0.5 shadow-clean-xs relative z-10"
                            style={{ zIndex: 10 - idx }}
                          >
                            <img src={it.thumbnail || s.item_thumbnail} alt={it.title} className="max-h-full max-w-full object-contain" />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-subtle border border-hairline flex items-center justify-center p-1 shrink-0 overflow-hidden">
                        {s.item_thumbnail ? (
                          <img
                            src={s.item_thumbnail}
                            alt={s.item_title}
                            className="max-h-full max-w-full object-contain"
                          />
                        ) : (
                          <Package className="w-5 h-5 text-muted" />
                        )}
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      {(s.is_bundle || sessItems.length > 1) ? (
                        <div>
                          <h4 className="text-xs font-bold font-display text-ink group-hover:text-red-primary transition-colors line-clamp-1">
                            {s.item_title}
                          </h4>
                          <p className="text-[11px] text-secondary font-medium truncate mt-0.5">
                            + {sessItems.slice(1).map(it => it.title).join(' • ')}
                          </p>
                        </div>
                      ) : (
                        <h4 className="text-xs font-bold font-display text-ink group-hover:text-red-primary transition-colors truncate">
                          {s.item_title}
                        </h4>
                      )}

                      <div className="flex items-center justify-between mt-2 pt-2 border-t border-hairline text-xs">
                        <span className="text-muted text-[11px]">
                          {currentUser?.role === 'ADMIN' ? `Buyer: ${s.buyer_name}` : 'HighOnTek Desk'}
                        </span>
                        
                        <div className="flex items-center gap-1.5 font-bold font-display text-ink tabular-nums">
                          <span>₹{Number(priceVal).toLocaleString('en-IN')}</span>
                          <ChevronRight className="w-3.5 h-3.5 text-muted group-hover:text-red-primary group-hover:translate-x-0.5 transition-all" />
                        </div>
                      </div>

                    </div>
                  </div>

                  {/* Collapsible Accordion Window for Deal Products */}
                  {isExpanded && (
                    <div className="mt-2.5 pt-2.5 border-t border-hairline space-y-1.5 bg-subtle/40 p-2.5 rounded-xl animate-in fade-in duration-150">
                      <div className="flex items-center justify-between text-[10px] font-bold text-muted uppercase tracking-wider">
                        <span>Items in Deal ({sessItems.length})</span>
                        <span>Price</span>
                      </div>
                      {sessItems.map((prod, pIdx) => (
                        <div key={pIdx} className="flex items-center justify-between text-[11px] bg-white p-2 rounded-lg border border-hairline shadow-clean-xs">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <div className="w-6 h-6 rounded bg-subtle p-0.5 border border-hairline shrink-0 flex items-center justify-center">
                              <img src={prod.thumbnail || s.item_thumbnail} alt="" className="max-h-full max-w-full object-contain" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold text-ink truncate">{prod.title || s.item_title}</div>
                              <div className="text-[9px] font-mono text-muted">{prod.sku || s.item_sku}</div>
                            </div>
                          </div>
                          <div className="font-bold text-ink shrink-0 font-display pl-2">
                            ₹{(prod.synced_negotiated_price || prod.asking_price || 0).toLocaleString('en-IN')}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {unread > 0 && (
                    <div className="mt-2 text-[11px] font-semibold text-red-primary flex items-center justify-end gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-red-primary animate-pulse" />
                      <span>{unread} unread update(s)</span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 border-t border-hairline bg-white text-center">
          <span className="text-[11px] text-muted">
            Direct real-time negotiation channel • First to finalize claims hardware
          </span>
        </div>

      </div>

    </div>
  );
}
