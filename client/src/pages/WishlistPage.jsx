import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { 
  Package, 
  Trash2, 
  CheckSquare, 
  Square, 
  ArrowRight, 
  ShieldCheck, 
  Sparkles, 
  IndianRupee, 
  Check, 
  ArrowLeft, 
  Receipt, 
  AlertCircle,
  Folder,
  FolderPlus,
  FolderOpen,
  Edit2,
  X,
  Plus,
  Layers,
  Send,
  AlertTriangle,
  Bookmark
} from 'lucide-react';
import { sound } from '../utils/audio';

const safePlay = (fn) => {
  try {
    if (typeof fn === 'function') fn();
  } catch {}
};

export default function WishlistPage() {
  const { 
    items,
    wishlistIds, 
    wishlistBundles,
    getResolvedItem,
    isItemAvailableForBundle,
    refreshWishlistLookup,
    fetchItems,
    selectedWishlistIds, 
    toggleWishlist, 
    toggleWishlistCheck, 
    selectAllWishlist, 
    clearWishlistChecks,
    createBundleFolder,
    renameBundleFolder,
    deleteBundleFolder,
    addItemToBundleFolder,
    removeItemFromBundleFolder,
    updateBundleFolderOffer,
    startBundleNegotiation,
    startMultipleBundlesNegotiation,
    openNegotiation,
    openDiagModal,
    setCurrentView,
    showToast
  } = useApp();

  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Default view is clean Saved Hardware (not forced select-and-bundle!)
  const initialTab = searchParams.get('tab') === 'folders'
    ? 'FOLDERS'
    : searchParams.get('tab') === 'quick'
    ? 'QUICK_BUNDLE'
    : 'SAVED';

  const [activeViewTab, setActiveViewTab] = useState(initialTab); // 'SAVED' | 'FOLDERS' | 'QUICK_BUNDLE'
  const [availabilityFilter, setAvailabilityFilter] = useState('ALL'); // 'ALL' | 'AVAILABLE' | 'UNAVAILABLE'

  // Quick bundle offer input
  const [customOffer, setCustomOffer] = useState('');

  // Folder creation & management states
  const [newFolderModalOpen, setNewFolderModalOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [pendingAssignItemId, setPendingAssignItemId] = useState(null);
  const [editingFolderId, setEditingFolderId] = useState(null);
  const [editingFolderName, setEditingFolderName] = useState('');

  // Multi-bundle selection (checkboxes on Bundle Folders to request together)
  const [selectedFolderIds, setSelectedFolderIds] = useState([]);
  const [submittingMultiple, setSubmittingMultiple] = useState(false);

  // Sync live prices and availability whenever page opens
  useEffect(() => {
    fetchItems();
    refreshWishlistLookup();
  }, [fetchItems, refreshWishlistLookup]);

  const handleSwitchTab = (tab) => {
    safePlay(() => sound?.playMechanicalClick?.());
    setActiveViewTab(tab);
    if (tab === 'FOLDERS') setSearchParams({ tab: 'folders' });
    else if (tab === 'QUICK_BUNDLE') setSearchParams({ tab: 'quick' });
    else setSearchParams({});
  };

  // Resolve all saved items using live showroom + lookup fallback
  const savedItems = useMemo(() => {
    return wishlistIds
      .map(id => getResolvedItem(id))
      .filter(Boolean);
  }, [wishlistIds, getResolvedItem, items]);

  const filteredSavedItems = useMemo(() => {
    if (availabilityFilter === 'AVAILABLE') {
      return savedItems.filter(it => isItemAvailableForBundle(it));
    }
    if (availabilityFilter === 'UNAVAILABLE') {
      return savedItems.filter(it => !isItemAvailableForBundle(it));
    }
    return savedItems;
  }, [savedItems, availabilityFilter, isItemAvailableForBundle]);

  const getItemPrice = (it) => {
    return Number(it?.asking_price || it?.askingPrice || it?.price) || 0;
  };

  const getItemImg = (it) => {
    return it?.imageUrl || it?.thumbnail || (Array.isArray(it?.images) ? it.images[0] : null);
  };

  const formatPrice = (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`;

  // =========================================================================
  // QUICK BUNDLE MODE CALCULATIONS (Auto-excludes unavailable items!)
  // =========================================================================
  const validSelectedItems = useMemo(() => {
    return savedItems.filter(it => selectedWishlistIds.includes(it.id) && isItemAvailableForBundle(it));
  }, [savedItems, selectedWishlistIds, isItemAvailableForBundle]);

  const unavailableCheckedItems = useMemo(() => {
    return savedItems.filter(it => selectedWishlistIds.includes(it.id) && !isItemAvailableForBundle(it));
  }, [savedItems, selectedWishlistIds, isItemAvailableForBundle]);

  const quickTotalAsking = useMemo(() => {
    return validSelectedItems.reduce((acc, it) => acc + getItemPrice(it), 0);
  }, [validSelectedItems]);

  // If live price/availability drops below quick customOffer, clamp automatically
  useEffect(() => {
    if (customOffer !== '' && Number(customOffer) > quickTotalAsking && quickTotalAsking > 0) {
      setCustomOffer(String(quickTotalAsking));
    } else if (quickTotalAsking === 0 && customOffer !== '') {
      setCustomOffer('');
    }
  }, [quickTotalAsking]);

  const quickOfferVal = Number(customOffer) > 0 ? Math.min(Number(customOffer), quickTotalAsking || Number(customOffer)) : quickTotalAsking;
  const quickSavings = Math.max(0, quickTotalAsking - quickOfferVal);

  const handleStartQuickNegotiation = () => {
    if (validSelectedItems.length === 0) return;
    startBundleNegotiation(validSelectedItems.map(i => i.id), quickOfferVal);
  };

  // =========================================================================
  // BUNDLE FOLDERS COMPUTED DATA (Live Price & Availability Sync)
  // =========================================================================
  const resolvedFolders = useMemo(() => {
    return wishlistBundles.map(folder => {
      const folderItems = (folder.itemIds || [])
        .map(id => getResolvedItem(id))
        .filter(Boolean);

      const availableItems = folderItems.filter(it => isItemAvailableForBundle(it));
      const unavailableItems = folderItems.filter(it => !isItemAvailableForBundle(it));

      const liveAskingTotal = availableItems.reduce((sum, it) => sum + getItemPrice(it), 0);
      const rawCustom = folder.customOffer;
      // Ensure folder offer never exceeds updated live total
      const effectiveOffer = rawCustom && Number(rawCustom) > 0
        ? Math.min(Number(rawCustom), liveAskingTotal || Number(rawCustom))
        : liveAskingTotal;
      const savings = Math.max(0, liveAskingTotal - effectiveOffer);

      return {
        ...folder,
        folderItems,
        availableItems,
        unavailableItems,
        liveAskingTotal,
        effectiveOffer,
        savings
      };
    });
  }, [wishlistBundles, getResolvedItem, isItemAvailableForBundle, items]);

  // Keep selectedFolderIds clean when folders are deleted or lose all available items
  useEffect(() => {
    setSelectedFolderIds(prev => prev.filter(id => {
      const f = resolvedFolders.find(rf => rf.id === id);
      return f && f.availableItems.length > 0;
    }));
  }, [resolvedFolders]);

  const toggleFolderSelection = (folderId) => {
    safePlay(() => sound?.playMechanicalClick?.());
    setSelectedFolderIds(prev =>
      prev.includes(folderId) ? prev.filter(id => id !== folderId) : [...prev, folderId]
    );
  };

  const handleCreateFolderSubmit = async (e) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    const initialIds = pendingAssignItemId ? [pendingAssignItemId] : [];
    const created = await createBundleFolder(newFolderName.trim(), initialIds);
    setNewFolderName('');
    setPendingAssignItemId(null);
    setNewFolderModalOpen(false);
    if (created && !pendingAssignItemId) {
      handleSwitchTab('FOLDERS');
    }
  };

  const handleRequestSelectedFoldersTogether = async () => {
    const chosen = resolvedFolders.filter(f => selectedFolderIds.includes(f.id) && f.availableItems.length > 0);
    if (chosen.length === 0) {
      showToast('Select at least one bundle folder with available hardware.');
      return;
    }

    setSubmittingMultiple(true);
    try {
      await startMultipleBundlesNegotiation(
        chosen.map(f => ({
          bundleId: f.id,
          name: f.name,
          itemIds: f.availableItems.map(it => it.id),
          offerAmount: f.effectiveOffer
        }))
      );
      setSelectedFolderIds([]);
    } finally {
      setSubmittingMultiple(false);
    }
  };

  const handleRemoveUnavailableFromFolder = (folder) => {
    folder.unavailableItems.forEach(u => removeItemFromBundleFolder(folder.id, u.id));
    showToast(`Cleaned up ${folder.unavailableItems.length} unavailable item(s) from "${folder.name}".`);
  };

  const availableCount = savedItems.filter(it => isItemAvailableForBundle(it)).length;
  const unavailableCount = savedItems.length - availableCount;

  const getStatusBadge = (item) => {
    const isCurrentUserBuyer = currentUser && item.buyer_id && String(item.buyer_id) === String(currentUser.id);
    const st = (item.status || '').toUpperCase();
    if (isCurrentUserBuyer) {
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
          <Check className="w-3 h-3 text-emerald-600" />
          FULFILLED (YOURS)
        </span>
      );
    }
    if (st === 'SOLD') {
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-zinc-200 text-zinc-700 border border-hairline">
          SOLD OUT
        </span>
      );
    }
    if (st === 'LOCKED' || st === 'SALE_PENDING' || st === 'STAGED' || st === 'DRAFT' || st === 'UNAVAILABLE') {
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
          UNAVAILABLE ({st.replace('_', ' ')})
        </span>
      );
    }
    if (st === 'IN_NEGOTIATION') {
      return (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-bg text-amber-text border border-amber-border">
          IN TALKS • OPEN
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-bg text-emerald-text border border-emerald-border">
        AVAILABLE • 1 OF 1
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-canvas py-6 sm:py-8 px-3 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Navigation Breadcrumb / Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button 
            onClick={() => {
              setCurrentView('products');
              navigate('/products');
            }}
            className="inline-flex items-center gap-2 text-xs font-semibold text-secondary hover:text-ink transition-colors px-3 py-1.5 rounded-lg border border-hairline bg-white shadow-clean-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Hardware Catalogue
          </button>
          
          <div className="flex items-center gap-2 text-xs font-mono text-muted">
            <span>SAVED HARDWARE</span>
            <span>//</span>
            <span className="text-red-primary font-bold">{savedItems.length} UNITS</span>
            <span>•</span>
            <span className="text-ink font-bold">{wishlistBundles.length} FOLDERS</span>
          </div>
        </div>

        {/* Clean Header & View Switcher */}
        <div className="bg-white rounded-2xl border border-hairline p-5 sm:p-6 shadow-clean-sm space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-light border border-red-border text-red-primary text-[11px] font-semibold mb-2">
                <Bookmark className="w-3 h-3 fill-red-primary" />
                <span>Saved Hardware &amp; Build Organizer</span>
              </div>
              <h1 className="text-xl sm:text-3xl font-extrabold text-ink font-display tracking-tight">
                My Hardware Wishlist &amp; Bundle Folders
              </h1>
              <p className="text-xs sm:text-sm text-secondary mt-1">
                Organize saved components into dedicated bundle folders (e.g. separate builds), track live price &amp; stock updates automatically, and request one or multiple bundles together.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setPendingAssignItemId(null);
                  setNewFolderName('');
                  setNewFolderModalOpen(true);
                }}
                className="btn-red px-4 py-2.5 rounded-xl text-xs font-bold text-white shadow-clean-sm flex items-center gap-1.5"
              >
                <FolderPlus className="w-4 h-4" />
                <span>New Bundle Folder</span>
              </button>
            </div>
          </div>

          {/* User-Friendly View Switcher Tabs */}
          <div className="pt-3 border-t border-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center p-1 rounded-xl bg-subtle border border-hairline text-xs font-semibold overflow-x-auto no-scrollbar max-w-full">
              <button
                type="button"
                onClick={() => handleSwitchTab('SAVED')}
                className={`px-3.5 py-2 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap ${
                  activeViewTab === 'SAVED' ? 'bg-white text-ink shadow-clean-sm' : 'text-secondary hover:text-ink'
                }`}
              >
                <Package className="w-3.5 h-3.5 text-red-primary" />
                <span>Saved Items ({savedItems.length})</span>
              </button>

              <button
                type="button"
                onClick={() => handleSwitchTab('FOLDERS')}
                className={`px-3.5 py-2 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap ${
                  activeViewTab === 'FOLDERS' ? 'bg-white text-ink shadow-clean-sm' : 'text-secondary hover:text-ink'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5 text-red-primary" />
                <span>Bundle Folders ({wishlistBundles.length})</span>
              </button>

              <button
                type="button"
                onClick={() => handleSwitchTab('QUICK_BUNDLE')}
                className={`px-3.5 py-2 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap ${
                  activeViewTab === 'QUICK_BUNDLE' ? 'bg-white text-ink shadow-clean-sm' : 'text-secondary hover:text-ink'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <span>Quick Select Builder</span>
              </button>
            </div>

            {unavailableCount > 0 && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>{unavailableCount} saved unit{unavailableCount > 1 ? 's' : ''} unavailable (auto-excluded from bundle totals)</span>
              </div>
            )}
          </div>
        </div>

        {/* ===================================================================== */}
        {/* VIEW 1: SAVED HARDWARE (DEFAULT USER-FRIENDLY VIEW)                   */}
        {/* ===================================================================== */}
        {activeViewTab === 'SAVED' && (
          savedItems.length === 0 ? (
            <div className="bg-white rounded-2xl border border-hairline p-12 sm:p-16 text-center shadow-clean-sm">
              <div className="w-16 h-16 rounded-2xl bg-subtle border border-hairline flex items-center justify-center text-muted mx-auto mb-4">
                <Package className="w-8 h-8" />
              </div>
              <h2 className="text-lg font-bold text-ink font-display mb-2">
                Your Hardware Wishlist is Empty
              </h2>
              <p className="text-sm text-muted max-w-md mx-auto mb-6">
                Save verified 1-of-1 GPUs, CPUs, Motherboards, and Power Supplies while browsing, then organize them into build folders or negotiate directly.
              </p>
              <button
                onClick={() => {
                  setCurrentView('products');
                  navigate('/products');
                }}
                className="btn-red px-6 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 text-white shadow-clean-sm"
              >
                Browse Verified Catalogue
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Clean Availability Filter Row */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-hairline shadow-clean-xs text-xs">
                  {[
                    { id: 'ALL', label: `All (${savedItems.length})` },
                    { id: 'AVAILABLE', label: `Available (${availableCount})` },
                    { id: 'UNAVAILABLE', label: `Unavailable / Sold (${unavailableCount})` }
                  ].map(f => (
                    <button
                      key={f.id}
                      onClick={() => setAvailabilityFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
                        availabilityFilter === f.id ? 'bg-ink text-white' : 'text-secondary hover:text-ink'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {wishlistBundles.length > 0 && (
                  <button
                    onClick={() => handleSwitchTab('FOLDERS')}
                    className="px-3.5 py-2 rounded-xl bg-red-light border border-red-border text-red-primary text-xs font-bold flex items-center gap-1.5 hover:bg-red-primary hover:text-white transition-colors"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>View {wishlistBundles.length} Bundle Folder{wishlistBundles.length > 1 ? 's' : ''}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Clean Saved Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredSavedItems.map(item => {
                  const isCurrentUserBuyer = currentUser && item.buyer_id && String(item.buyer_id) === String(currentUser.id);
                  const isAvailable = isItemAvailableForBundle(item);
                  const itemPrice = getItemPrice(item);
                  const itemImg = getItemImg(item);
                  const memberFolders = wishlistBundles.filter(b => (b.itemIds || []).includes(item.id));
                  const nonMemberFolders = wishlistBundles.filter(b => !(b.itemIds || []).includes(item.id));

                  return (
                    <div
                      key={item.id}
                      className={`bg-white rounded-2xl border p-4 sm:p-5 shadow-clean-sm flex flex-col justify-between gap-4 transition-all ${
                        isCurrentUserBuyer
                          ? 'border-emerald-200 bg-emerald-50/15'
                          : !isAvailable
                          ? 'border-hairline bg-subtle/40 opacity-85'
                          : 'border-hairline hover:border-strong'
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        {/* Thumbnail */}
                        <div
                          onClick={() => navigate(`/product/${item.id}`)}
                          className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-subtle border border-hairline flex items-center justify-center p-1.5 shrink-0 cursor-pointer overflow-hidden"
                        >
                          {itemImg ? (
                            <img src={itemImg} alt={item.title} className="max-h-full max-w-full object-contain" />
                          ) : (
                            <Package className="w-7 h-7 text-muted" />
                          )}
                        </div>

                        {/* Item Details */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap mb-1">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-subtle text-secondary uppercase font-mono">
                              {item.category}
                            </span>
                            {getStatusBadge(item)}
                          </div>

                          <h3
                            onClick={() => navigate(`/product/${item.id}`)}
                            className="font-bold text-sm sm:text-base text-ink font-display hover:text-red-primary cursor-pointer line-clamp-2"
                          >
                            {item.title}
                          </h3>

                          <div className="flex items-center justify-between gap-2 mt-2">
                            <span className="text-[11px] font-mono text-muted truncate">
                              {item.sku || item.serialNumber}
                            </span>
                            <span className="text-lg font-extrabold text-ink font-display tabular-nums">
                              {formatPrice(itemPrice)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Folder Membership & Quick Organize Bar */}
                      <div className="p-3 rounded-xl bg-subtle/70 border border-hairline space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-secondary flex items-center gap-1">
                            <Folder className="w-3.5 h-3.5 text-red-primary" />
                            <span>Bundle Folders:</span>
                          </span>

                          {/* Quick Add to Existing or New Folder */}
                          <div className="flex items-center gap-1.5">
                            {nonMemberFolders.length > 0 && (
                              <select
                                value=""
                                onChange={(e) => {
                                  if (e.target.value === '__NEW__') {
                                    setPendingAssignItemId(item.id);
                                    setNewFolderName('');
                                    setNewFolderModalOpen(true);
                                  } else if (e.target.value) {
                                    addItemToBundleFolder(e.target.value, item.id);
                                  }
                                }}
                                className="px-2 py-1 rounded-lg bg-white border border-hairline text-[11px] font-semibold text-ink outline-none focus:border-red-primary cursor-pointer"
                              >
                                <option value="">+ Add to Folder</option>
                                {nonMemberFolders.map(nf => (
                                  <option key={nf.id} value={nf.id}>{nf.name}</option>
                                ))}
                                <option value="__NEW__">+ Create New Folder...</option>
                              </select>
                            )}
                            {nonMemberFolders.length === 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPendingAssignItemId(item.id);
                                  setNewFolderName('');
                                  setNewFolderModalOpen(true);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-white border border-hairline hover:border-red-border text-[11px] font-semibold text-red-primary flex items-center gap-1"
                              >
                                <FolderPlus className="w-3 h-3" />
                                <span>New Folder</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {memberFolders.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {memberFolders.map(mf => (
                              <span
                                key={mf.id}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-red-border text-[11px] font-semibold text-red-primary"
                              >
                                <Folder className="w-3 h-3" />
                                <span
                                  onClick={() => handleSwitchTab('FOLDERS')}
                                  className="cursor-pointer hover:underline"
                                >
                                  {mf.name}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => removeItemFromBundleFolder(mf.id, item.id)}
                                  className="hover:text-red-hover ml-0.5"
                                  title={`Remove from ${mf.name}`}
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[11px] text-muted">
                            Not assigned to any bundle folder yet.
                          </p>
                        )}
                      </div>

                      {/* Card Footer Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => openDiagModal(item)}
                            className="px-3 py-1.5 rounded-lg border border-hairline bg-subtle text-xs font-semibold text-secondary hover:text-ink transition-colors"
                          >
                            Diagnostics
                          </button>

                          <button
                            onClick={() => toggleWishlist(item.id)}
                            className="p-1.5 rounded-lg border border-hairline text-muted hover:text-red-primary hover:bg-red-light transition-colors"
                            title="Remove from wishlist"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {isCurrentUserBuyer ? (
                          <Link
                            to="/orders"
                            className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                          >
                            <Receipt className="w-3.5 h-3.5" />
                            <span>View in Orders</span>
                          </Link>
                        ) : isAvailable ? (
                          <button
                            onClick={() => openNegotiation(item.id)}
                            className="btn-red px-4 py-1.5 rounded-lg text-xs font-bold text-white shadow-clean-sm"
                          >
                            Negotiate 1-on-1
                          </button>
                        ) : (
                          <span className="px-3 py-1.5 text-xs text-muted font-medium bg-subtle rounded-lg border border-hairline italic">
                            Currently Unavailable
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )
        )}

        {/* ===================================================================== */}
        {/* VIEW 2: BUNDLE FOLDERS & MULTI-BUNDLE REQUEST                         */}
        {/* ===================================================================== */}
        {activeViewTab === 'FOLDERS' && (
          <div className="space-y-5">
            
            {/* Multi-Bundle Submission Bar */}
            {resolvedFolders.length > 0 && (
              <div className="bg-white p-4 rounded-2xl border border-hairline shadow-clean-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      const eligibleIds = resolvedFolders
                        .filter(f => f.availableItems.length > 0)
                        .map(f => f.id);
                      if (selectedFolderIds.length === eligibleIds.length && eligibleIds.length > 0) {
                        setSelectedFolderIds([]);
                      } else {
                        setSelectedFolderIds(eligibleIds);
                      }
                    }}
                    className="font-bold text-red-primary hover:underline flex items-center gap-1.5"
                  >
                    <CheckSquare className="w-4 h-4" />
                    <span>
                      {selectedFolderIds.length > 0 ? 'Deselect Folders' : 'Select All Active Folders'}
                    </span>
                  </button>
                  <span className="text-muted">•</span>
                  <span className="text-secondary font-medium">
                    {selectedFolderIds.length} folder{selectedFolderIds.length === 1 ? '' : 's'} selected to request together
                  </span>
                </div>

                <button
                  type="button"
                  disabled={selectedFolderIds.length === 0 || submittingMultiple}
                  onClick={handleRequestSelectedFoldersTogether}
                  className="btn-red px-5 py-2.5 rounded-xl text-xs font-bold text-white shadow-clean-sm flex items-center justify-center gap-2 disabled:opacity-40 transition-all"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {submittingMultiple
                      ? 'Submitting Bundles...'
                      : `Request Selected Bundles Together (${selectedFolderIds.length})`}
                  </span>
                </button>
              </div>
            )}

            {resolvedFolders.length === 0 ? (
              <div className="bg-white rounded-2xl border border-hairline p-12 text-center shadow-clean-sm">
                <div className="w-16 h-16 rounded-2xl bg-red-light border border-red-border flex items-center justify-center text-red-primary mx-auto mb-4">
                  <FolderPlus className="w-8 h-8" />
                </div>
                <h2 className="text-lg font-bold text-ink font-display mb-2">
                  No Bundle Folders Created Yet
                </h2>
                <p className="text-xs sm:text-sm text-muted max-w-md mx-auto mb-6">
                  Group your wishlisted hardware into separate build folders (e.g. "Gaming PC Build", "Streaming Upgrade") so you can track live bundle totals and request multiple bundles together.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setPendingAssignItemId(null);
                    setNewFolderName('');
                    setNewFolderModalOpen(true);
                  }}
                  className="btn-red px-6 py-2.5 rounded-xl text-xs font-bold text-white shadow-clean-sm inline-flex items-center gap-2"
                >
                  <FolderPlus className="w-4 h-4" />
                  <span>Create First Bundle Folder</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {resolvedFolders.map(folder => {
                  const isFolderChecked = selectedFolderIds.includes(folder.id);
                  const canRequest = folder.availableItems.length > 0;
                  const addableSavedItems = savedItems.filter(it => !(folder.itemIds || []).includes(it.id));

                  return (
                    <div
                      key={folder.id}
                      className={`bg-white rounded-2xl border p-5 shadow-clean-sm flex flex-col justify-between gap-4 transition-all ${
                        isFolderChecked ? 'border-red-primary ring-1 ring-red-primary/20' : 'border-hairline'
                      }`}
                    >
                      {/* Folder Header */}
                      <div className="flex items-start justify-between gap-3 pb-3 border-b border-hairline">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <button
                            type="button"
                            disabled={!canRequest}
                            onClick={() => toggleFolderSelection(folder.id)}
                            className="mt-0.5 text-secondary hover:text-red-primary disabled:opacity-30 shrink-0"
                            title={canRequest ? 'Select folder for multi-bundle request' : 'No available items in folder'}
                          >
                            {isFolderChecked ? (
                              <CheckSquare className="w-5 h-5 text-red-primary fill-red-light" />
                            ) : (
                              <Square className="w-5 h-5 text-muted" />
                            )}
                          </button>

                          <div className="min-w-0 flex-1">
                            {editingFolderId === folder.id ? (
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  renameBundleFolder(folder.id, editingFolderName);
                                  setEditingFolderId(null);
                                }}
                                className="flex items-center gap-1.5"
                              >
                                <input
                                  type="text"
                                  value={editingFolderName}
                                  onChange={(e) => setEditingFolderName(e.target.value)}
                                  className="px-2.5 py-1 rounded-lg bg-subtle border border-red-primary text-xs font-bold text-ink flex-1 min-w-0"
                                  autoFocus
                                />
                                <button type="submit" className="px-2 py-1 rounded-lg bg-ink text-white text-[11px] font-bold">
                                  Save
                                </button>
                              </form>
                            ) : (
                              <div className="flex items-center gap-2">
                                <FolderOpen className="w-4 h-4 text-red-primary shrink-0" />
                                <h3 className="font-display font-bold text-base text-ink truncate">
                                  {folder.name}
                                </h3>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingFolderId(folder.id);
                                    setEditingFolderName(folder.name);
                                  }}
                                  className="text-muted hover:text-ink p-1"
                                  title="Rename folder"
                                >
                                  <Edit2 className="w-3 h-3" />
                                </button>
                              </div>
                            )}

                            <div className="text-[11px] text-muted mt-0.5">
                              {folder.availableItems.length} available
                              {folder.unavailableItems.length > 0 && (
                                <span className="text-amber-700 font-semibold ml-1.5">
                                  • {folder.unavailableItems.length} unavailable (excluded)
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`Delete bundle folder "${folder.name}"? Your saved items remain in Wishlist.`)) {
                              deleteBundleFolder(folder.id);
                            }
                          }}
                          className="p-1.5 rounded-lg border border-hairline text-muted hover:text-red-primary hover:bg-red-light transition-colors shrink-0"
                          title="Delete bundle folder"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Unavailable Notice inside Folder */}
                      {folder.unavailableItems.length > 0 && (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                          <div className="flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>
                              <strong>{folder.unavailableItems.length} unavailable item{folder.unavailableItems.length > 1 ? 's' : ''}</strong> automatically excluded from bundle total.
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveUnavailableFromFolder(folder)}
                            className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-800 font-bold text-[11px] hover:bg-amber-100"
                          >
                            Remove Unavailable
                          </button>
                        </div>
                      )}

                      {/* Items in Folder */}
                      <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                        {folder.folderItems.length === 0 ? (
                          <div className="py-8 text-center text-xs text-muted bg-subtle/40 rounded-xl border border-dashed border-hairline">
                            No items in this folder yet. Add saved parts below.
                          </div>
                        ) : (
                          folder.folderItems.map(it => {
                            const avail = isItemAvailableForBundle(it);
                            const img = getItemImg(it);
                            return (
                              <div
                                key={it.id}
                                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2.5 text-xs ${
                                  avail
                                    ? 'bg-subtle/50 border-hairline'
                                    : 'bg-zinc-100 border-amber-200/80 opacity-70'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <img
                                    src={img}
                                    alt={it.title}
                                    className="w-10 h-10 rounded-lg object-contain bg-white p-1 border border-hairline shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[9px] font-mono uppercase text-muted">{it.category}</span>
                                      {!avail && (
                                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-300">
                                          {it.status} • EXCLUDED
                                        </span>
                                      )}
                                    </div>
                                    <p className={`font-semibold truncate ${avail ? 'text-ink' : 'text-muted line-through'}`}>
                                      {it.title}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <span className={`font-display font-bold tabular-nums ${avail ? 'text-ink' : 'text-muted line-through'}`}>
                                    {formatPrice(getItemPrice(it))}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => removeItemFromBundleFolder(folder.id, it.id)}
                                    className="p-1 rounded-lg text-muted hover:text-red-primary hover:bg-red-light"
                                    title="Remove from folder"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {/* Quick Add Saved Item into This Folder */}
                      {addableSavedItems.length > 0 && (
                        <div>
                          <select
                            value=""
                            onChange={(e) => {
                              if (e.target.value) addItemToBundleFolder(folder.id, e.target.value);
                            }}
                            className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-xs font-semibold text-secondary focus:text-ink outline-none focus:border-red-primary cursor-pointer"
                          >
                            <option value="">+ Add a saved item into "{folder.name}"...</option>
                            {addableSavedItems.map(si => (
                              <option key={si.id} value={si.id}>
                                {si.title} ({formatPrice(getItemPrice(si))}) {!isItemAvailableForBundle(si) ? '[Unavailable]' : ''}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {/* Live Folder Summary & Offer Bar */}
                      <div className="p-4 rounded-xl bg-subtle border border-hairline space-y-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-secondary font-medium">Live Available Asking Total:</span>
                          <span className="font-display font-extrabold text-ink text-base tabular-nums">
                            {formatPrice(folder.liveAskingTotal)}
                          </span>
                        </div>

                        {folder.liveAskingTotal > 0 && (
                          <>
                            <div className="flex items-center gap-2">
                              <div className="relative flex-1">
                                <IndianRupee className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                  type="number"
                                  value={folder.customOffer ?? ''}
                                  onChange={(e) => updateBundleFolderOffer(folder.id, e.target.value)}
                                  placeholder={`Target offer (max ₹${folder.liveAskingTotal.toLocaleString('en-IN')})`}
                                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-white border border-hairline text-xs font-bold text-ink tabular-nums outline-none focus:border-red-primary"
                                />
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                {[5, 10, 15].map(pct => (
                                  <button
                                    key={pct}
                                    type="button"
                                    onClick={() => updateBundleFolderOffer(folder.id, Math.round(folder.liveAskingTotal * (1 - pct / 100)))}
                                    className="px-2 py-1 rounded-lg bg-white border border-hairline hover:border-red-border text-[11px] font-semibold text-secondary hover:text-red-primary"
                                  >
                                    -{pct}%
                                  </button>
                                ))}
                              </div>

                              {folder.savings > 0 && (
                                <span className="text-[11px] font-bold text-emerald-text">
                                  Offer: {formatPrice(folder.effectiveOffer)} (-{Math.round((folder.savings / folder.liveAskingTotal) * 100)}%)
                                </span>
                              )}
                            </div>
                          </>
                        )}

                        <button
                          type="button"
                          disabled={!canRequest}
                          onClick={() => startBundleNegotiation(
                            folder.availableItems.map(it => it.id),
                            folder.effectiveOffer,
                            folder.name
                          )}
                          className="btn-red w-full py-2.5 rounded-xl text-xs font-bold text-white shadow-clean-sm flex items-center justify-center gap-2 disabled:opacity-40"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>
                            {canRequest
                              ? `Request "${folder.name}" (${folder.availableItems.length} Part${folder.availableItems.length === 1 ? '' : 's'})`
                              : 'No Available Items in Folder'}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ===================================================================== */}
        {/* VIEW 3: QUICK SELECT BUILDER (OPTIONAL AD-HOC SELECTION)              */}
        {/* ===================================================================== */}
        {activeViewTab === 'QUICK_BUNDLE' && (
          savedItems.length === 0 ? (
            <div className="bg-white rounded-2xl border border-hairline p-12 text-center shadow-clean-sm">
              <p className="text-sm text-muted mb-4">Your wishlist is currently empty.</p>
              <button
                onClick={() => {
                  setCurrentView('products');
                  navigate('/products');
                }}
                className="btn-red px-5 py-2.5 rounded-xl text-xs font-bold text-white"
              >
                Browse Hardware Catalogue
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
              {/* Left 2 Cols: Item Cards with Checkboxes */}
              <div className="lg:col-span-2 flex flex-col gap-4">
                <div className="bg-white p-3.5 rounded-xl border border-hairline flex flex-wrap items-center justify-between gap-2 text-xs shadow-clean-sm">
                  <span className="text-secondary font-medium">
                    {validSelectedItems.length} available item{validSelectedItems.length === 1 ? '' : 's'} checked
                  </span>
                  <div className="flex items-center gap-3">
                    <button onClick={selectAllWishlist} className="font-semibold text-red-primary hover:underline">
                      Select All Available
                    </button>
                    <span className="text-hairline">|</span>
                    <button onClick={clearWishlistChecks} className="text-muted hover:text-ink">
                      Deselect All
                    </button>
                  </div>
                </div>

                {savedItems.map(item => {
                  const isAvailable = isItemAvailableForBundle(item);
                  const isChecked = isAvailable && selectedWishlistIds.includes(item.id);
                  const itemPrice = getItemPrice(item);
                  const itemImg = getItemImg(item);

                  return (
                    <div 
                      key={item.id}
                      onClick={() => isAvailable && toggleWishlistCheck(item.id)}
                      className={`bg-white rounded-2xl border p-4 sm:p-5 transition-all shadow-clean-sm ${
                        isAvailable ? 'cursor-pointer' : 'opacity-70 bg-subtle/40 cursor-not-allowed'
                      } ${isChecked ? 'border-red-primary/60 ring-1 ring-red-primary/20' : 'border-hairline'}`}
                    >
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5 flex-1 min-w-0">
                          <button
                            type="button"
                            disabled={!isAvailable}
                            className="text-secondary hover:text-red-primary disabled:opacity-30 shrink-0"
                          >
                            {isChecked ? (
                              <CheckSquare className="w-5 h-5 text-red-primary fill-red-light" />
                            ) : (
                              <Square className="w-5 h-5 text-muted" />
                            )}
                          </button>

                          <div className="w-16 h-16 rounded-xl bg-subtle border border-hairline flex items-center justify-center p-1.5 shrink-0">
                            {itemImg ? (
                              <img src={itemImg} alt={item.title} className="max-h-full max-w-full object-contain" />
                            ) : (
                              <Package className="w-7 h-7 text-muted" />
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-subtle text-secondary uppercase font-mono">
                                {item.category}
                              </span>
                              {getStatusBadge(item)}
                            </div>
                            <h3 className={`font-bold text-sm sm:text-base font-display truncate ${!isAvailable ? 'line-through text-muted' : 'text-ink'}`}>
                              {item.title}
                            </h3>
                          </div>
                        </div>

                        <div className="text-left sm:text-right w-full sm:w-auto pl-8 sm:pl-0">
                          <div className="text-[10px] font-medium text-muted uppercase">Live Price</div>
                          <div className={`text-lg sm:text-xl font-extrabold tabular-nums font-display ${!isAvailable ? 'line-through text-muted' : 'text-ink'}`}>
                            {formatPrice(itemPrice)}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Right 1 Col: Live Recalculating Bundle Summary */}
              <div className="lg:sticky lg:top-20">
                <div className="bg-white rounded-2xl border border-hairline p-5 sm:p-6 shadow-clean-sm flex flex-col gap-5">
                  <div className="flex items-center justify-between pb-4 border-b border-hairline">
                    <h3 className="font-bold text-base text-ink font-display">
                      Live Bundle Summary
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full bg-red-light text-red-primary text-xs font-bold">
                      {validSelectedItems.length} Available
                    </span>
                  </div>

                  {unavailableCheckedItems.length > 0 && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        {unavailableCheckedItems.length} unavailable item(s) excluded from total.
                      </span>
                    </div>
                  )}

                  <div className="flex flex-col gap-2.5 text-xs">
                    <div className="flex items-center justify-between text-secondary">
                      <span>Live Asking Prices Total:</span>
                      <span className="font-semibold text-ink tabular-nums">
                        {formatPrice(quickTotalAsking)}
                      </span>
                    </div>

                    {quickSavings > 0 && (
                      <div className="flex items-center justify-between text-emerald-text">
                        <span className="font-semibold">Target Bundle Discount:</span>
                        <span className="font-bold tabular-nums">
                          - {formatPrice(quickSavings)} ({Math.round((quickSavings / quickTotalAsking) * 100)}%)
                        </span>
                      </div>
                    )}

                    <div className="pt-2 border-t border-hairline flex items-center justify-between">
                      <span className="font-bold text-ink text-sm">Your Bundle Offer:</span>
                      <span className="font-extrabold text-red-primary tabular-nums text-xl font-display">
                        {formatPrice(quickOfferVal)}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-ink mb-1.5">
                      Proposed Bundle Offer (₹):
                    </label>
                    <div className="relative">
                      <IndianRupee className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="number"
                        value={customOffer}
                        onChange={(e) => setCustomOffer(e.target.value)}
                        placeholder={quickTotalAsking ? quickTotalAsking.toString() : 'Enter offer'}
                        className="w-full pl-9 pr-3 py-2.5 bg-subtle border border-hairline rounded-xl text-sm font-bold text-ink tabular-nums outline-none focus:border-red-primary focus:bg-white transition-all"
                      />
                    </div>
                  </div>

                  {quickTotalAsking > 0 && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] text-muted font-medium">Quick chips:</span>
                      {[5, 10, 15, 20].map(pct => (
                        <button
                          key={pct}
                          onClick={() => setCustomOffer(Math.round(quickTotalAsking * (1 - pct / 100)).toString())}
                          className="px-2.5 py-1 rounded-lg border border-hairline bg-white hover:border-red-border text-xs font-semibold text-secondary hover:text-red-primary transition-colors"
                        >
                          -{pct}%
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2">
                    <button
                      onClick={handleStartQuickNegotiation}
                      disabled={validSelectedItems.length === 0}
                      className="btn-red w-full py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 text-white shadow-clean-sm disabled:opacity-50"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Submit Bundle Offer &amp; Enter Room</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    {validSelectedItems.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setPendingAssignItemId(null);
                          setNewFolderName('');
                          // Save selected items directly into a new folder
                          const name = prompt('Name your new Bundle Folder for these selected items:');
                          if (name && name.trim()) {
                            createBundleFolder(name.trim(), validSelectedItems.map(i => i.id)).then(() => {
                              handleSwitchTab('FOLDERS');
                            });
                          }
                        }}
                        className="w-full py-2 rounded-xl border border-hairline bg-subtle hover:bg-zinc-200 text-xs font-semibold text-ink flex items-center justify-center gap-1.5"
                      >
                        <FolderPlus className="w-3.5 h-3.5 text-red-primary" />
                        <span>Save Selection as Bundle Folder</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )
        )}

      </div>

      {/* MODAL: CREATE NEW BUNDLE FOLDER */}
      {newFolderModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-sm flex items-start sm:items-center justify-center p-4">
          <div className="fixed inset-0" onClick={() => setNewFolderModalOpen(false)} />
          <div className="relative my-auto w-full max-w-sm bg-white rounded-2xl border border-hairline shadow-clean-xl p-5 sm:p-6 z-10 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-hairline mb-4">
              <h3 className="font-bold text-sm text-ink font-display flex items-center gap-2">
                <FolderPlus className="w-4 h-4 text-red-primary" />
                <span>Create Bundle Folder</span>
              </h3>
              <button
                onClick={() => setNewFolderModalOpen(false)}
                className="p-1 rounded-lg border border-hairline text-secondary hover:text-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateFolderSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-secondary font-semibold mb-1.5">Folder / Build Name</label>
                <input
                  type="text"
                  placeholder="e.g. 1440p Gaming Rig, GPU + PSU Upgrade"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-ink focus:outline-none focus:bg-white focus:border-red-primary font-semibold"
                  autoFocus
                  required
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewFolderModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-hairline text-xs font-semibold text-secondary hover:text-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl btn-red text-white text-xs font-bold shadow-clean-sm"
                >
                  Create Folder
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
