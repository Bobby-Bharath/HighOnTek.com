import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { socket } from '../utils/socket';
import { sound } from '../utils/audio';
import { useAuth } from './AuthContext';

const safePlay = (fn) => {
  try {
    if (typeof fn === 'function') fn();
  } catch {
    // Audio autoplay or missing method must never block app flows
  }
};

export function normalizeItem(raw) {
  if (!raw || typeof raw !== 'object') return raw;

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

  const parsedImages = parseSafe(raw.images, null);
  const images = Array.isArray(parsedImages) && parsedImages.length > 0 
    ? parsedImages 
    : (raw.thumbnail ? [raw.thumbnail] : []);

  const parsedMacro = parseSafe(raw.macro_photos, []);
  const macroPhotos = Array.isArray(parsedMacro) ? parsedMacro : [];

  const parsedSpecs = parseSafe(raw.specs, {});
  const specs = typeof parsedSpecs === 'object' && !Array.isArray(parsedSpecs) ? parsedSpecs : {};

  const parsedReport = parseSafe(raw.inspection_report, {});
  const inspectionReport = typeof parsedReport === 'object' && !Array.isArray(parsedReport) ? parsedReport : {};

  let accessoriesIncluded = [];
  const parsedAccessories = parseSafe(raw.accessories_included, null);
  if (Array.isArray(parsedAccessories)) {
    accessoriesIncluded = parsedAccessories;
  } else if (typeof raw.accessories_included === 'string' && raw.accessories_included.trim()) {
    accessoriesIncluded = raw.accessories_included.split(',').map(s => s.trim()).filter(Boolean);
  }

  let packageChecklist = [];
  const parsedChecklist = parseSafe(raw.package_checklist, null);
  if (Array.isArray(parsedChecklist)) {
    packageChecklist = parsedChecklist;
  }

  const parsedBenchImgs = parseSafe(raw.benchmark_images ?? raw.benchmarkImages, null);
  const benchmarkImages = Array.isArray(parsedBenchImgs) ? parsedBenchImgs.filter(Boolean) : [];

  return {
    ...raw,
    description: raw.description || '',
    images,
    macro_photos: macroPhotos,
    benchmark_images: benchmarkImages,
    specs,
    inspection_report: inspectionReport,
    accessories_included: accessoriesIncluded,
    package_checklist: packageChecklist,
    bill_type: raw.bill_type || raw.billType || 'NONE',
    warranty_info: raw.warranty_info || raw.warrantyInfo || '',
    packaging_type: raw.packaging_type || raw.packagingType || 'CUSTOM_ANTISTATIC_PACK'
  };
}

const AppContext = createContext();

export function AppProvider({ children }) {
  const { currentUser: authUser, openAuthModal } = useAuth();
  const currentUser = authUser;
  const [items, setItems] = useState([]);
  const [loadingItems, setLoadingItems] = useState(true);
  const [stats, setStats] = useState(null);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [inspectingItem, setInspectingItem] = useState(null);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [currentView, setCurrentView] = useState('home'); // 'home' | 'products' | 'wishlist' | 'admin'
  const [viewMode, setViewMode] = useState('MARKETPLACE');
  const [soundMuted, setSoundMuted] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // Drawers & Modals state
  const [wishlistDrawerOpen, setWishlistDrawerOpen] = useState(false);
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);
  const [diagModalItem, setDiagModalItem] = useState(null);
  const [toast, setToast] = useState({ visible: false, message: '', type: 'default' });
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);

  // Wishlist state scoped per user account
  const getWishlistKey = (user) => {
    return user?.id ? `hot_wishlist_${user.id}` : 'hot_wishlist_guest';
  };
  const getBundlesKey = (user) => {
    return user?.id ? `hot_wishlist_bundles_${user.id}` : 'hot_wishlist_bundles_guest';
  };

  const [wishlistIds, setWishlistIds] = useState(() => {
    try {
      const key = getWishlistKey(currentUser);
      const saved = localStorage.getItem(key);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [selectedWishlistIds, setSelectedWishlistIds] = useState([]);

  const [wishlistBundles, setWishlistBundles] = useState(() => {
    try {
      const key = getBundlesKey(currentUser);
      const saved = localStorage.getItem(key);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Extra lookup items for wishlisted/bundled items that may have gone LOCKED/STAGED/SALE_PENDING
  const [wishlistLookupItems, setWishlistLookupItems] = useState([]);

  // Sync wishlist & bundles when account changes or user logs in/out
  useEffect(() => {
    const wKey = getWishlistKey(currentUser);
    const bKey = getBundlesKey(currentUser);
    let localIds = [];
    let localBundles = [];
    try {
      const saved = localStorage.getItem(wKey);
      localIds = saved ? JSON.parse(saved) : [];
      const savedBundles = localStorage.getItem(bKey);
      localBundles = savedBundles ? JSON.parse(savedBundles) : [];
    } catch {
      localIds = [];
      localBundles = [];
    }
    setWishlistIds(localIds);
    setWishlistBundles(localBundles);
    setSelectedWishlistIds([]);

    if (currentUser?.id) {
      // Sync with backend wishlist & bundles
      Promise.all([
        fetch(`/api/wishlist?userId=${currentUser.id}`).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch(`/api/wishlist/bundles?userId=${currentUser.id}`).then(r => r.ok ? r.json() : null).catch(() => null)
      ]).then(([remoteIds, remoteBundles]) => {
        if (Array.isArray(remoteIds)) {
          const mergedIds = Array.from(new Set([...remoteIds, ...localIds]));
          setWishlistIds(mergedIds);
          try { localStorage.setItem(wKey, JSON.stringify(mergedIds)); } catch {}
        }
        if (Array.isArray(remoteBundles)) {
          // Merge remote bundles with any local-only ones
          const remoteMap = new Map(remoteBundles.map(b => [b.id, b]));
          localBundles.forEach(lb => {
            if (!remoteMap.has(lb.id)) remoteMap.set(lb.id, lb);
          });
          const mergedBundles = Array.from(remoteMap.values());
          setWishlistBundles(mergedBundles);
          try { localStorage.setItem(bKey, JSON.stringify(mergedBundles)); } catch {}
        }
      });
    }
  }, [currentUser]);

  // Active bundle items in negotiation
  const [negotiatingBundleIds, setNegotiatingBundleIds] = useState([]);

  // Toast helper
  const showToast = useCallback((message, type = 'default') => {
    setToast({ visible: true, message, type });
    safePlay(() => sound?.playNotification?.());
    setTimeout(() => {
      setToast(prev => ({ ...prev, visible: false }));
    }, 3800);
  }, []);

  // Fetch Items
  const fetchItems = useCallback(async (filters = {}) => {
    setLoadingItems(true);
    try {
      const params = new URLSearchParams();
      if (filters.category && filters.category !== 'All') params.append('category', filters.category);
      if (filters.grade && filters.grade !== 'All') params.append('grade', filters.grade);
      if (filters.status && filters.status !== 'All') params.append('status', filters.status);
      if (filters.search) params.append('search', filters.search);
      if (filters.sort) params.append('sort', filters.sort);

      const res = await fetch(`/api/items?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setItems(Array.isArray(data) ? data.map(normalizeItem) : []);
      }
    } catch (err) {
      console.error('Failed to load inventory items:', err);
    } finally {
      setLoadingItems(false);
    }
  }, []);

  // Fetch Stats
  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch('/api/stats');
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (err) {
      console.error('Failed to load stats:', err);
    }
  }, []);

  const fetchMetadata = useCallback(async () => {
    try {
      const [catRes, brandRes] = await Promise.all([
        fetch('/api/categories'),
        fetch('/api/brands')
      ]);
      if (catRes.ok) {
        const cData = await catRes.json();
        setCategories(Array.isArray(cData) ? cData : []);
      }
      if (brandRes.ok) {
        const bData = await brandRes.json();
        setBrands(Array.isArray(bData) ? bData : []);
      }
    } catch (err) {
      console.error('Failed to load categories/brands metadata:', err);
    }
  }, []);

  useEffect(() => {
    fetchMetadata();
  }, [fetchMetadata]);

  // Fetch Sessions Summary
  const fetchSessionsSummary = useCallback(async () => {
    if (!currentUser) return;
    try {
      const res = await fetch(`/api/sessions?userId=${currentUser.id}&role=${currentUser.role}`);
      if (res.ok) {
        const sessions = await res.json();
        const unread = sessions.reduce((acc, s) => {
          return acc + (currentUser.role === 'ADMIN' ? (s.unread_admin || 0) : (s.unread_buyer || 0));
        }, 0);
        setUnreadCount(unread);
      }
    } catch (err) {
      console.error('Failed to load sessions summary:', err);
    }
  }, [currentUser]);

  useEffect(() => {
    fetchItems();
    fetchStats();
  }, [fetchItems, fetchStats]);

  // Lookup any wishlisted / bundled item IDs so locked/staged/pending items still reflect live status & price
  const refreshWishlistLookup = useCallback(async () => {
    const allIds = Array.from(new Set([
      ...wishlistIds,
      ...wishlistBundles.flatMap(b => b.itemIds || [])
    ]));
    if (allIds.length === 0) {
      setWishlistLookupItems([]);
      return;
    }
    try {
      const res = await fetch('/api/wishlist/items/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemIds: allIds })
      });
      if (res.ok) {
        const data = await res.json();
        setWishlistLookupItems(Array.isArray(data) ? data.map(normalizeItem) : []);
      }
    } catch (err) {
      console.error('Failed to lookup wishlist items:', err);
    }
  }, [wishlistIds, wishlistBundles]);

  useEffect(() => {
    refreshWishlistLookup();
  }, [refreshWishlistLookup]);

  // Re-sync live inventory & prices on window focus or when wishlist drawer opens
  useEffect(() => {
    if (wishlistDrawerOpen) {
      fetchItems();
      refreshWishlistLookup();
    }
  }, [wishlistDrawerOpen, fetchItems, refreshWishlistLookup]);

  useEffect(() => {
    const handleFocus = () => {
      fetchItems();
      refreshWishlistLookup();
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [fetchItems, refreshWishlistLookup]);

  // Unified availability helper for bundling & negotiation
  const isItemAvailableForBundle = useCallback((item) => {
    if (!item) return false;
    const st = (item.status || '').toUpperCase();
    const isCurrentUserBuyer = currentUser && item.buyer_id && String(item.buyer_id) === String(currentUser.id);
    if (isCurrentUserBuyer) return false;
    return st === 'AVAILABLE' || st === 'IN_NEGOTIATION';
  }, [currentUser]);

  // Resolve latest item data (preferring live showroom items, falling back to wishlist lookup)
  const getResolvedItem = useCallback((itemId) => {
    return items.find(i => i.id === itemId) || wishlistLookupItems.find(i => i.id === itemId) || null;
  }, [items, wishlistLookupItems]);

  // Automatically prune selectedWishlistIds whenever live item statuses change
  useEffect(() => {
    setSelectedWishlistIds(prev => {
      if (prev.length === 0) return prev;
      const filtered = prev.filter(id => {
        if (!wishlistIds.includes(id)) return false;
        const resolved = items.find(i => i.id === id) || wishlistLookupItems.find(i => i.id === id);
        return resolved ? isItemAvailableForBundle(resolved) : true;
      });
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [items, wishlistLookupItems, wishlistIds, isItemAvailableForBundle]);

  useEffect(() => {
    fetchSessionsSummary();
  }, [currentUser, fetchSessionsSummary]);

  // Wishlist toggle (syncs localStorage + backend when authenticated)
  const toggleWishlist = useCallback((itemId) => {
    safePlay(() => sound?.playMechanicalClick?.());
    const key = currentUser?.id ? `hot_wishlist_${currentUser.id}` : 'hot_wishlist_guest';
    const bKey = currentUser?.id ? `hot_wishlist_bundles_${currentUser.id}` : 'hot_wishlist_bundles_guest';
    const wasWishlisted = wishlistIds.includes(itemId);

    setWishlistIds(prev => {
      const exists = prev.includes(itemId);
      const updated = exists ? prev.filter(id => id !== itemId) : [...prev, itemId];
      try {
        localStorage.setItem(key, JSON.stringify(updated));
      } catch (e) {
        console.warn('LocalStorage error:', e);
      }
      return updated;
    });

    if (wasWishlisted) {
      setSelectedWishlistIds(prev => prev.filter(id => id !== itemId));
      // Also remove from bundle folders if removed from wishlist
      setWishlistBundles(prev => {
        const updated = prev.map(b => ({
          ...b,
          itemIds: (b.itemIds || []).filter(id => id !== itemId)
        }));
        try { localStorage.setItem(bKey, JSON.stringify(updated)); } catch {}
        if (currentUser?.id) {
          updated.forEach(b => {
            if ((prev.find(pb => pb.id === b.id)?.itemIds || []).includes(itemId)) {
              fetch(`/api/wishlist/bundles/${b.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ itemIds: b.itemIds })
              }).catch(() => {});
            }
          });
        }
        return updated;
      });
    }

    if (currentUser?.id) {
      fetch('/api/wishlist/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUser.id, itemId })
      }).catch(() => {});
    }

    const item = getResolvedItem(itemId);
    const title = item ? item.title : 'Item';
    if (!wasWishlisted) {
      showToast(`Saved "${title}" to your wishlist.`);
    } else {
      showToast(`Removed "${title}" from wishlist.`);
    }
  }, [wishlistIds, currentUser, getResolvedItem, showToast]);

  // Persist bundles helper
  const persistBundles = useCallback((updater) => {
    const bKey = currentUser?.id ? `hot_wishlist_bundles_${currentUser.id}` : 'hot_wishlist_bundles_guest';
    setWishlistBundles(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      try { localStorage.setItem(bKey, JSON.stringify(next)); } catch {}
      return next;
    });
  }, [currentUser]);

  const createBundleFolder = useCallback(async (name, initialItemIds = []) => {
    const cleanName = (name || '').trim();
    if (!cleanName) return null;
    safePlay(() => sound?.playMechanicalClick?.());

    // Ensure items in folder are also in wishlistIds
    if (initialItemIds.length > 0) {
      const wKey = currentUser?.id ? `hot_wishlist_${currentUser.id}` : 'hot_wishlist_guest';
      setWishlistIds(prev => {
        const merged = Array.from(new Set([...prev, ...initialItemIds]));
        try { localStorage.setItem(wKey, JSON.stringify(merged)); } catch {}
        return merged;
      });
    }

    if (currentUser?.id) {
      try {
        const res = await fetch('/api/wishlist/bundles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: currentUser.id, name: cleanName, itemIds: initialItemIds })
        });
        if (res.ok) {
          const created = await res.json();
          persistBundles(prev => [created, ...prev]);
          showToast(`Created bundle folder "${cleanName}".`);
          return created;
        }
      } catch (e) {
        console.warn('Bundle create fallback to local:', e);
      }
    }

    const localBundle = {
      id: `bnd_${Math.random().toString(36).substring(2, 10)}`,
      name: cleanName,
      itemIds: Array.from(new Set(initialItemIds)),
      customOffer: null,
      createdAt: new Date().toISOString()
    };
    persistBundles(prev => [localBundle, ...prev]);
    showToast(`Created bundle folder "${cleanName}".`);
    return localBundle;
  }, [currentUser, persistBundles, showToast]);

  const renameBundleFolder = useCallback(async (bundleId, newName) => {
    const clean = (newName || '').trim();
    if (!clean) return;
    persistBundles(prev => prev.map(b => b.id === bundleId ? { ...b, name: clean } : b));
    if (currentUser?.id) {
      fetch(`/api/wishlist/bundles/${bundleId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: clean })
      }).catch(() => {});
    }
  }, [currentUser, persistBundles]);

  const deleteBundleFolder = useCallback(async (bundleId) => {
    safePlay(() => sound?.playMechanicalClick?.());
    persistBundles(prev => prev.filter(b => b.id !== bundleId));
    if (currentUser?.id) {
      fetch(`/api/wishlist/bundles/${bundleId}`, { method: 'DELETE' }).catch(() => {});
    }
    showToast('Bundle folder deleted.');
  }, [currentUser, persistBundles, showToast]);

  const addItemToBundleFolder = useCallback(async (bundleId, itemId) => {
    safePlay(() => sound?.playMechanicalClick?.());
    // Ensure item is wishlisted
    if (!wishlistIds.includes(itemId)) {
      const wKey = currentUser?.id ? `hot_wishlist_${currentUser.id}` : 'hot_wishlist_guest';
      setWishlistIds(prev => {
        const merged = Array.from(new Set([...prev, itemId]));
        try { localStorage.setItem(wKey, JSON.stringify(merged)); } catch {}
        return merged;
      });
      if (currentUser?.id) {
        fetch('/api/wishlist/toggle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: currentUser.id, itemId })
        }).catch(() => {});
      }
    }

    let nextIds = [];
    let targetName = 'Bundle';
    persistBundles(prev => prev.map(b => {
      if (b.id !== bundleId) return b;
      targetName = b.name;
      if ((b.itemIds || []).includes(itemId)) {
        nextIds = b.itemIds;
        return b;
      }
      if ((b.itemIds || []).length >= 30) {
        showToast('Maximum 30 items per bundle folder.');
        nextIds = b.itemIds;
        return b;
      }
      nextIds = [...(b.itemIds || []), itemId];
      return { ...b, itemIds: nextIds };
    }));

    if (currentUser?.id && nextIds.length > 0) {
      fetch(`/api/wishlist/bundles/${bundleId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemIds: nextIds })
      }).catch(() => {});
    }
    showToast(`Added to "${targetName}" folder.`);
  }, [wishlistIds, currentUser, persistBundles, showToast]);

  const removeItemFromBundleFolder = useCallback(async (bundleId, itemId) => {
    safePlay(() => sound?.playMechanicalClick?.());
    let nextIds = [];
    persistBundles(prev => prev.map(b => {
      if (b.id !== bundleId) return b;
      nextIds = (b.itemIds || []).filter(id => id !== itemId);
      return { ...b, itemIds: nextIds };
    }));
    if (currentUser?.id) {
      fetch(`/api/wishlist/bundles/${bundleId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemIds: nextIds })
      }).catch(() => {});
    }
  }, [currentUser, persistBundles]);

  const updateBundleFolderOffer = useCallback((bundleId, customOffer) => {
    const parsedVal = customOffer === '' || customOffer === null || customOffer === undefined ? null : Number(customOffer);
    persistBundles(prev => prev.map(b => b.id === bundleId ? { ...b, customOffer: parsedVal } : b));
    if (currentUser?.id) {
      fetch(`/api/wishlist/bundles/${bundleId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customOffer: parsedVal })
      }).catch(() => {});
    }
  }, [currentUser, persistBundles]);

  const toggleWishlistCheck = useCallback((itemId) => {
    safePlay(() => sound?.playMechanicalClick?.());
    setSelectedWishlistIds(prev => {
      if (prev.includes(itemId)) {
        return prev.filter(id => id !== itemId);
      }
      if (prev.length >= 30) {
        showToast('Maximum 30 items can be bundled into a single negotiation deal.');
        return prev;
      }
      return [...prev, itemId];
    });
  }, [showToast]);

  const selectAllWishlist = useCallback(() => {
    const availableIds = wishlistIds.filter(id => {
      const it = getResolvedItem(id);
      return isItemAvailableForBundle(it);
    });
    const limited = availableIds.slice(0, 30);
    if (availableIds.length > 30) {
      showToast('Selected top 30 items (maximum bundle deal limit is 30 components).');
    }
    setSelectedWishlistIds(limited);
  }, [wishlistIds, getResolvedItem, isItemAvailableForBundle, showToast]);

  const clearWishlistChecks = useCallback(() => {
    setSelectedWishlistIds([]);
  }, []);

  const isWishlisted = useCallback((itemId) => {
    return wishlistIds.includes(itemId);
  }, [wishlistIds]);

  // Lab Diagnostics Modal triggers
  const openDiagModal = useCallback((item) => {
    safePlay(() => sound?.playMechanicalClick?.());
    setDiagModalItem(item);
  }, []);

  const closeDiagModal = useCallback(() => {
    setDiagModalItem(null);
  }, []);

  // Socket listener for global marketplace updates
  useEffect(() => {
    const handleItemStatusChanged = ({ itemId, status, soldPrice }) => {
      setItems(prev => prev.map(it => {
        if (it.id === itemId) {
          return { ...it, status, sold_price: soldPrice !== undefined ? soldPrice : it.sold_price };
        }
        return it;
      }));
      setWishlistLookupItems(prev => prev.map(it => {
        if (it.id === itemId) {
          return { ...it, status, sold_price: soldPrice !== undefined ? soldPrice : it.sold_price };
        }
        return it;
      }));
      fetchStats();
    };

    const handleItemCreated = (newItem) => {
      setItems(prev => [normalizeItem(newItem), ...prev]);
      fetchStats();
    };

    const handleItemUpdated = (rawUpdated) => {
      const updated = normalizeItem(rawUpdated);
      setItems(prev => {
        const exists = prev.some(it => it.id === updated.id);
        const st = (updated.status || '').toUpperCase();
        // Keep showroom list accurate if item was published or edited
        if (exists) {
          return prev.map(it => it.id === updated.id ? updated : it);
        } else if (st === 'AVAILABLE' || st === 'IN_NEGOTIATION' || st === 'SOLD') {
          return [updated, ...prev];
        }
        return prev;
      });
      setWishlistLookupItems(prev => {
        const exists = prev.some(it => it.id === updated.id);
        return exists ? prev.map(it => it.id === updated.id ? updated : it) : prev;
      });
      fetchStats();
    };

    const handleItemDeleted = ({ id }) => {
      setItems(prev => prev.filter(it => it.id !== id));
      fetchStats();
    };

    const handleSessionsListUpdated = () => {
      fetchSessionsSummary();
      fetchStats();
    };

    socket.on('item_status_changed', handleItemStatusChanged);
    socket.on('item_created', handleItemCreated);
    socket.on('item_updated', handleItemUpdated);
    socket.on('item_deleted', handleItemDeleted);
    socket.on('sessions_list_updated', handleSessionsListUpdated);
    socket.on('stats_updated', fetchStats);

    return () => {
      socket.off('item_status_changed', handleItemStatusChanged);
      socket.off('item_created', handleItemCreated);
      socket.off('item_updated', handleItemUpdated);
      socket.off('item_deleted', handleItemDeleted);
      socket.off('sessions_list_updated', handleSessionsListUpdated);
      socket.off('stats_updated', fetchStats);
    };
  }, [fetchStats, fetchSessionsSummary]);

  // Open negotiation session
  const openNegotiation = async (itemId) => {
    if (!currentUser) {
      openAuthModal('LOGIN');
      showToast('Please sign in to start a live negotiation desk.');
      return;
    }
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      if (currentUser.role === 'ADMIN') {
        const res = await fetch(`/api/sessions?userId=${currentUser.id}&role=ADMIN`);
        if (res.ok) {
          const sessions = await res.json();
          const existing = sessions.find(s => s.item_id === itemId);
          if (existing) {
            setActiveSessionId(existing.id);
            setNegotiatingBundleIds([itemId]);
            setChatDrawerOpen(true);
            return;
          }
        }
      }

      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemId,
          buyerId: currentUser.id
        })
      });

      if (res.ok) {
        const session = await res.json();
        setActiveSessionId(session.id);
        setNegotiatingBundleIds([itemId]);
        setChatDrawerOpen(true);
      }
    } catch (err) {
      console.error('Failed to initiate negotiation:', err);
    }
  };

  // Start bundle negotiation directly via /api/sessions/bundle
  const startBundleNegotiation = async (itemIds, offerAmount, bundleName = null) => {
    if (!currentUser) {
      openAuthModal('LOGIN');
      showToast('Please sign in to submit a bundle offer.');
      return null;
    }
    if (!itemIds || itemIds.length === 0) return null;
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      const res = await fetch('/api/sessions/bundle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemIds: itemIds,
          buyerId: currentUser.id,
          ...(bundleName ? { bundleName } : {})
        })
      });

      if (res.ok) {
        const session = await res.json();
        setActiveSessionId(session.id);
        setNegotiatingBundleIds(itemIds);
        setWishlistDrawerOpen(false);
        setChatDrawerOpen(true);

        // Submit bundle counter offer if amount specified and lower than asking
        if (offerAmount && offerAmount > 0 && offerAmount < session.asking_price) {
          await fetch(`/api/sessions/${session.id}/offer`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              amount: offerAmount,
              senderId: currentUser.id,
              senderRole: 'BUYER',
              senderName: currentUser.name
            })
          });
        }
        showToast(bundleName
          ? `Bundle "${bundleName}" opened (${itemIds.length} available items)!`
          : `Bundle negotiation opened for ${itemIds.length} items!`);
        fetchItems();
        fetchSessionsSummary();
        return session;
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.message || 'Failed to initialize bundle deal.');
        return null;
      }
    } catch (err) {
      console.error('Failed to start bundle negotiation:', err);
      showToast('Error opening bundle negotiation.');
      return null;
    }
  };

  // Submit multiple bundle folders together sequentially
  const startMultipleBundlesNegotiation = async (bundleRequests = []) => {
    if (!currentUser) {
      openAuthModal('LOGIN');
      showToast('Please sign in to submit bundle requests.');
      return [];
    }
    if (!bundleRequests || bundleRequests.length === 0) return [];
    safePlay(() => sound?.playMechanicalClick?.());

    const createdSessions = [];
    for (const req of bundleRequests) {
      if (!req.itemIds || req.itemIds.length === 0) continue;
      try {
        const res = await fetch('/api/sessions/bundle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            itemIds: req.itemIds,
            buyerId: currentUser.id,
            bundleName: req.name
          })
        });
        if (res.ok) {
          const session = await res.json();
          if (req.offerAmount && req.offerAmount > 0 && req.offerAmount < session.asking_price) {
            await fetch(`/api/sessions/${session.id}/offer`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                amount: req.offerAmount,
                senderId: currentUser.id,
                senderRole: 'BUYER',
                senderName: currentUser.name
              })
            });
          }
          createdSessions.push(session);
        }
      } catch (err) {
        console.error(`Failed submitting bundle ${req.name}:`, err);
      }
    }

    if (createdSessions.length > 0) {
      setWishlistDrawerOpen(false);
      // Open the first created negotiation room directly
      setActiveSessionId(createdSessions[0].id);
      setChatDrawerOpen(true);
      fetchItems();
      fetchSessionsSummary();
      showToast(`Submitted ${createdSessions.length} bundle negotiation${createdSessions.length > 1 ? 's' : ''} together!`);
    } else {
      showToast('No available items found in the selected bundle folders.');
    }

    return createdSessions;
  };

  const closeNegotiation = () => {
    safePlay(() => sound?.playMechanicalClick?.());
    setActiveSessionId(null);
    setChatDrawerOpen(false);
  };

  const toggleSound = () => {
    const isMuted = sound.toggleMute();
    setSoundMuted(isMuted);
  };

  const resetDemoData = async () => {
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      const res = await fetch('/api/reset-demo', { method: 'POST' });
      if (res.ok) {
        await fetchItems();
        await fetchStats();
        await fetchSessionsSummary();
        setActiveSessionId(null);
        setChatDrawerOpen(false);
        safePlay(() => sound?.playSuccessChime?.());
        showToast('Demo inventory & live sessions reset successfully.');
      }
    } catch (err) {
      console.error('Reset failed:', err);
    }
  };

  return (
    <AppContext.Provider value={{
      currentUser,
      items,
      loadingItems,
      fetchItems,
      categories,
      brands,
      fetchMetadata,
      stats,
      fetchStats,
      activeSessionId,
      setActiveSessionId,
      openNegotiation,
      closeNegotiation,
      inspectingItem,
      openInspection: openDiagModal,
      closeInspection: closeDiagModal,
      selectedProduct,
      setSelectedProduct,
      currentView,
      setCurrentView,
      viewMode,
      setViewMode,
      soundMuted,
      toggleSound,
      unreadCount,
      resetDemoData,
      // Wishlist & Bundle Folders
      wishlistIds,
      wishlistBundles,
      wishlistLookupItems,
      refreshWishlistLookup,
      getResolvedItem,
      isItemAvailableForBundle,
      selectedWishlistIds,
      toggleWishlist,
      toggleWishlistCheck,
      selectAllWishlist,
      clearWishlistChecks,
      isWishlisted,
      createBundleFolder,
      renameBundleFolder,
      deleteBundleFolder,
      addItemToBundleFolder,
      removeItemFromBundleFolder,
      updateBundleFolderOffer,
      // Bundle negotiation
      negotiatingBundleIds,
      startBundleNegotiation,
      startMultipleBundlesNegotiation,
      // Drawers & Modals
      wishlistDrawerOpen,
      setWishlistDrawerOpen,
      chatDrawerOpen,
      setChatDrawerOpen,
      diagModalItem,
      openDiagModal,
      closeDiagModal,
      toast,
      showToast
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within AppProvider');
  return context;
}
