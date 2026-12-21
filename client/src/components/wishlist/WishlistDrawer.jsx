import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { 
  X, 
  Trash2, 
  CheckSquare, 
  Square, 
  Package, 
  ArrowRight, 
  Sparkles, 
  IndianRupee,
  Check,
  Receipt,
  FolderOpen,
  AlertTriangle
} from 'lucide-react';

export default function WishlistDrawer() {
  const { 
    wishlistDrawerOpen, 
    setWishlistDrawerOpen, 
    items, 
    wishlistIds, 
    wishlistBundles,
    getResolvedItem,
    isItemAvailableForBundle,
    selectedWishlistIds, 
    toggleWishlist, 
    toggleWishlistCheck, 
    selectAllWishlist, 
    clearWishlistChecks,
    startBundleNegotiation,
    openDiagModal,
    setCurrentView
  } = useApp();

  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [offerInput, setOfferInput] = useState('');
  const [drawerTab, setDrawerTab] = useState('ITEMS'); // 'ITEMS' | 'FOLDERS'

  // Resolve items live so price changes and locked/sold items reflect immediately
  const savedItems = useMemo(() => {
    return wishlistIds.map(id => getResolvedItem(id)).filter(Boolean);
  }, [wishlistIds, getResolvedItem, items]);

  const validSelectedItems = useMemo(() => {
    return savedItems.filter(it => selectedWishlistIds.includes(it.id) && isItemAvailableForBundle(it));
  }, [savedItems, selectedWishlistIds, isItemAvailableForBundle]);

  const getItemPrice = (it) => {
    return Number(it?.asking_price || it?.askingPrice || it?.price) || 0;
  };

  // Calculations strictly from currently available items
  const totalAskingPrice = useMemo(() => {
    return validSelectedItems.reduce((acc, it) => acc + getItemPrice(it), 0);
  }, [validSelectedItems]);

  // Clamp/clear custom offer if available items or live prices change
  useEffect(() => {
    if (offerInput !== '' && Number(offerInput) > totalAskingPrice && totalAskingPrice > 0) {
      setOfferInput(String(totalAskingPrice));
    } else if (totalAskingPrice === 0 && offerInput !== '') {
      setOfferInput('');
    }
  }, [totalAskingPrice]);

  const resolvedFolders = useMemo(() => {
    return (wishlistBundles || []).map(b => {
      const fItems = (b.itemIds || []).map(id => getResolvedItem(id)).filter(Boolean);
      const available = fItems.filter(it => isItemAvailableForBundle(it));
      const unavailableCount = fItems.length - available.length;
      const liveTotal = available.reduce((sum, it) => sum + getItemPrice(it), 0);
      const effOffer = b.customOffer && Number(b.customOffer) > 0
        ? Math.min(Number(b.customOffer), liveTotal || Number(b.customOffer))
        : liveTotal;
      return { ...b, available, unavailableCount, liveTotal, effOffer };
    });
  }, [wishlistBundles, getResolvedItem, isItemAvailableForBundle, items]);

  if (!wishlistDrawerOpen) return null;

  const applyDiscountChip = (percent) => {
    const discounted = Math.round(totalAskingPrice * (1 - percent / 100));
    setOfferInput(discounted.toString());
  };

  const handleStartBundle = () => {
    if (validSelectedItems.length === 0) return;
    const finalAmount = Number(offerInput) > 0 ? Math.min(Number(offerInput), totalAskingPrice) : totalAskingPrice;
    startBundleNegotiation(validSelectedItems.map(i => i.id), finalAmount);
  };

  const formatPrice = (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity"
        onClick={() => setWishlistDrawerOpen(false)}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-0 sm:pl-10">
        <div className="w-screen max-w-md h-[100dvh] bg-white border-l border-hairline shadow-clean-xl flex flex-col justify-between">
          
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-hairline bg-white space-y-3 shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-red-light border border-red-border flex items-center justify-center text-red-primary">
                  <Package className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-ink font-display text-base">
                    Wishlist &amp; Bundle Folders
                  </h3>
                  <p className="text-xs text-muted">
                    {savedItems.length} item{savedItems.length === 1 ? '' : 's'} • {resolvedFolders.length} folder{resolvedFolders.length === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setWishlistDrawerOpen(false)}
                className="p-1.5 rounded-lg border border-hairline text-secondary hover:text-ink hover:bg-subtle transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Drawer Tab Switcher */}
            <div className="flex items-center p-1 rounded-xl bg-subtle border border-hairline text-xs font-semibold">
              <button
                type="button"
                onClick={() => setDrawerTab('ITEMS')}
                className={`flex-1 py-1.5 rounded-lg transition-all ${drawerTab === 'ITEMS' ? 'bg-white text-ink shadow-clean-sm' : 'text-secondary'}`}
              >
                Saved Items ({savedItems.length})
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('FOLDERS')}
                className={`flex-1 py-1.5 rounded-lg transition-all ${drawerTab === 'FOLDERS' ? 'bg-white text-ink shadow-clean-sm' : 'text-secondary'}`}
              >
                Bundle Folders ({resolvedFolders.length})
              </button>
            </div>
          </div>

          {/* Body Content */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-4">
            
            {drawerTab === 'FOLDERS' ? (
              resolvedFolders.length === 0 ? (
                <div className="py-14 text-center">
                  <FolderOpen className="w-10 h-10 text-muted mx-auto mb-3" />
                  <h4 className="font-bold text-ink text-sm font-display mb-1">No Bundle Folders Yet</h4>
                  <p className="text-xs text-muted max-w-xs mx-auto mb-4">
                    Organize your saved hardware into build folders on the Wishlist page to submit one or multiple bundles together.
                  </p>
                  <button
                    onClick={() => {
                      setWishlistDrawerOpen(false);
                      setCurrentView('wishlist');
                      navigate('/wishlist?tab=folders');
                    }}
                    className="btn-red px-4 py-2 rounded-xl text-xs font-semibold text-white shadow-clean-sm"
                  >
                    Open Wishlist &amp; Folders
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {resolvedFolders.map(folder => (
                    <div key={folder.id} className="p-3.5 rounded-2xl border border-hairline bg-subtle/40 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-display font-bold text-ink text-sm flex items-center gap-1.5 truncate">
                          <FolderOpen className="w-4 h-4 text-red-primary shrink-0" />
                          <span className="truncate">{folder.name}</span>
                        </div>
                        <span className="font-display font-extrabold text-ink shrink-0">
                          {formatPrice(folder.liveTotal)}
                        </span>
                      </div>

                      <div className="text-[11px] text-secondary flex items-center justify-between">
                        <span>{folder.available.length} available part{folder.available.length === 1 ? '' : 's'}</span>
                        {folder.unavailableCount > 0 && (
                          <span className="text-amber-700 font-semibold flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            {folder.unavailableCount} excluded
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={folder.available.length === 0}
                        onClick={() => startBundleNegotiation(
                          folder.available.map(it => it.id),
                          folder.effOffer,
                          folder.name
                        )}
                        className="btn-red w-full py-2 rounded-xl text-xs font-bold text-white shadow-clean-xs disabled:opacity-40"
                      >
                        Request Bundle ({folder.available.length})
                      </button>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => {
                      setWishlistDrawerOpen(false);
                      setCurrentView('wishlist');
                      navigate('/wishlist?tab=folders');
                    }}
                    className="w-full py-2.5 rounded-xl border border-hairline bg-white hover:bg-subtle text-xs font-bold text-ink"
                  >
                    Manage &amp; Request Multiple Folders →
                  </button>
                </div>
              )
            ) : savedItems.length === 0 ? (
              <div className="py-16 text-center">
                <div className="w-12 h-12 rounded-2xl bg-subtle border border-hairline flex items-center justify-center text-muted mx-auto mb-3">
                  <Package className="w-6 h-6" />
                </div>
                <h4 className="font-bold text-ink text-sm font-display mb-1">
                  Your Wishlist is Empty
                </h4>
                <p className="text-xs text-muted max-w-xs mx-auto mb-4">
                  Browse our verified 1-of-1 hardware showroom and click "+ Wishlist" to organize parts into bundle folders.
                </p>
                <button
                  onClick={() => {
                    setWishlistDrawerOpen(false);
                    setCurrentView('products');
                    navigate('/products');
                  }}
                  className="px-4 py-2 rounded-xl bg-subtle border border-hairline hover:border-red-border text-xs font-semibold text-ink transition-colors"
                >
                  Explore Catalogue
                </button>
              </div>
            ) : (
              <>
                {/* Multi-Select Toolbar */}
                <div className="flex items-center justify-between text-xs pb-1 border-b border-hairline">
                  <span className="text-muted font-medium">
                    {validSelectedItems.length} available selected
                  </span>
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={selectAllWishlist}
                      className="text-red-primary hover:underline font-semibold"
                    >
                      Select All
                    </button>
                    <span className="text-muted">•</span>
                    <button 
                      onClick={clearWishlistChecks}
                      className="text-muted hover:text-ink"
                    >
                      Deselect
                    </button>
                  </div>
                </div>

                {/* List of items */}
                <div className="flex flex-col gap-2.5">
                  {savedItems.map(item => {
                    const isCurrentUserBuyer = currentUser && item.buyer_id && String(item.buyer_id) === String(currentUser.id);
                    const isSold = (item.status === 'SOLD' || item.status === 'sold') && !isCurrentUserBuyer;
                    const isAvailable = isItemAvailableForBundle(item);
                    const isChecked = isAvailable && selectedWishlistIds.includes(item.id);
                    const itemPrice = getItemPrice(item);
                    const itemImg = item.imageUrl || item.thumbnail || (Array.isArray(item.images) ? item.images[0] : null);

                    return (
                      <div 
                        key={item.id}
                        className={`p-3 rounded-xl border transition-all ${
                          isChecked 
                            ? 'border-red-primary/50 bg-red-light/30 shadow-clean-sm' 
                            : isCurrentUserBuyer
                            ? 'border-emerald-200 bg-emerald-50/20'
                            : !isAvailable
                            ? 'border-hairline opacity-75 bg-subtle/40'
                            : 'border-hairline bg-white hover:border-strong'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => isAvailable && toggleWishlistCheck(item.id)}
                            disabled={!isAvailable}
                            title={!isAvailable ? 'Unavailable — excluded from bundle totals' : 'Select for bundle'}
                            className="text-secondary hover:text-red-primary transition-colors disabled:opacity-30 disabled:cursor-not-allowed shrink-0"
                          >
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 text-red-primary fill-red-light" />
                            ) : (
                              <Square className="w-4 h-4 text-muted" />
                            )}
                          </button>

                          <div className="w-12 h-12 rounded-lg bg-subtle border border-hairline flex items-center justify-center p-1 shrink-0 overflow-hidden relative">
                            {itemImg ? (
                              <img src={itemImg} alt={item.title} className="max-h-full max-w-full object-contain" />
                            ) : (
                              <Package className="w-5 h-5 text-muted" />
                            )}
                            {isCurrentUserBuyer && (
                              <div className="absolute top-0.5 right-0.5 bg-emerald-500 text-white rounded-full p-0.5 shadow-sm">
                                <Check className="w-2.5 h-2.5" />
                              </div>
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-mono text-muted uppercase truncate">
                                {item.category}
                              </span>

                              {isCurrentUserBuyer ? (
                                <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold border border-emerald-300 shrink-0">
                                  FULFILLED
                                </span>
                              ) : isSold ? (
                                <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-zinc-200 text-zinc-700 font-bold shrink-0">
                                  SOLD OUT
                                </span>
                              ) : !isAvailable ? (
                                <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold border border-amber-300 shrink-0">
                                  UNAVAILABLE
                                </span>
                              ) : (
                                <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-bg text-emerald-text font-bold border border-emerald-border shrink-0">
                                  AVAILABLE
                                </span>
                              )}
                            </div>
                            <h4 className={`font-bold text-xs truncate mt-0.5 ${!isAvailable ? 'line-through text-muted' : 'text-ink'}`} title={item.title}>
                              {item.title}
                            </h4>
                            <div className="flex items-center justify-between mt-1.5">
                              <span className={`font-extrabold text-sm tabular-nums font-display ${!isAvailable ? 'line-through text-muted' : 'text-ink'}`}>
                                {formatPrice(itemPrice)}
                              </span>
                              <div className="flex items-center gap-2">
                                {isCurrentUserBuyer ? (
                                  <Link
                                    to="/orders"
                                    onClick={() => setWishlistDrawerOpen(false)}
                                    className="text-[11px] text-emerald-700 font-bold hover:underline flex items-center gap-0.5"
                                  >
                                    <Receipt className="w-3 h-3" />
                                    <span>Orders</span>
                                  </Link>
                                ) : (
                                  <button
                                    onClick={() => openDiagModal(item)}
                                    className="text-[11px] text-muted hover:text-red-primary font-medium transition-colors"
                                  >
                                    Diagnostics →
                                  </button>
                                )}
                                <button
                                  onClick={() => toggleWishlist(item.id)}
                                  className="p-1 text-muted hover:text-red-primary transition-colors"
                                  title="Remove from wishlist"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

          </div>

          {/* Drawer Footer: Live Bundle Offer Calculation (Items Tab) */}
          {drawerTab === 'ITEMS' && savedItems.length > 0 && (
            <div className="p-4 sm:p-5 border-t border-hairline bg-canvas flex flex-col gap-3 safe-area-inset-bottom shrink-0">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted font-medium">Live Available Total:</span>
                <span className="font-bold text-ink tabular-nums text-sm font-display">
                  {formatPrice(totalAskingPrice)}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1.5">
                  Your Custom Bundle Offer (₹):
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-muted">
                    <IndianRupee className="w-3.5 h-3.5" />
                  </div>
                  <input
                    type="number"
                    value={offerInput}
                    onChange={(e) => setOfferInput(e.target.value)}
                    placeholder={totalAskingPrice ? totalAskingPrice.toString() : 'Enter offer'}
                    className="w-full pl-8 pr-3 py-2 bg-white border border-hairline rounded-xl text-xs font-bold text-ink tabular-nums outline-none focus:border-red-primary transition-colors"
                  />
                </div>
              </div>

              {totalAskingPrice > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="text-[10px] text-muted font-medium">Quick Target:</span>
                  {[5, 10, 15].map(pct => (
                    <button
                      key={pct}
                      onClick={() => applyDiscountChip(pct)}
                      className="px-2 py-1 rounded-lg border border-hairline bg-white hover:border-red-border text-[11px] font-semibold text-secondary hover:text-red-primary transition-colors"
                    >
                      -{pct}% ({formatPrice(Math.round(totalAskingPrice * (1 - pct / 100)))})
                    </button>
                  ))}
                </div>
              )}

              <button
                onClick={handleStartBundle}
                disabled={validSelectedItems.length === 0}
                className="btn-red w-full py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 text-white shadow-clean-sm disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Submit Bundle Offer ({validSelectedItems.length} Part{validSelectedItems.length === 1 ? '' : 's'})
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setWishlistDrawerOpen(false);
                  setCurrentView('wishlist');
                  navigate('/wishlist');
                }}
                className="text-[11px] text-center text-red-primary font-semibold hover:underline"
              >
                Organize into Bundle Folders →
              </button>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
