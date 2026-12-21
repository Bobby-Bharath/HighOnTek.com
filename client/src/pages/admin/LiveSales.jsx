import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  Zap, 
  Eye, 
  EyeOff, 
  Edit2, 
  Check, 
  X, 
  RotateCcw, 
  MessageSquare, 
  ShieldCheck, 
  Flame, 
  Cpu, 
  Search, 
  Tag, 
  IndianRupee,
  Layers,
  ArrowDownLeft,
  AlertCircle,
  Copy,
  Edit3
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { sound } from '../../utils/audio';

export default function LiveSales() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [editingId, setEditingId] = useState(null);
  const [editPrice, setEditPrice] = useState('');
  const [editMinPrice, setEditMinPrice] = useState('');
  const [toastMessage, setToastMessage] = useState(null);

  const navigate = useNavigate();
  const { fetchStats } = useApp();

  const loadLiveSalesItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/live-sales');
      if (res.ok) {
        const data = await res.json();
        setItems(data);
      }
    } catch (err) {
      console.error('Failed to load live sales items:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLiveSalesItems();
  }, [loadLiveSalesItems]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Toggle Sale Pending (hides/locks from new buyers)
  const handleTogglePending = async (id, currentStatus) => {
    sound.playMechanicalClick();
    const isPending = currentStatus !== 'SALE_PENDING';
    try {
      const res = await fetch(`/api/admin/items/${id}/toggle-pending`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPending })
      });
      if (res.ok) {
        showToast(isPending ? 'Item marked as SALE PENDING (Hidden from new buyers).' : 'Item restored to AVAILABLE.');
        await loadLiveSalesItems();
        fetchStats();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Unpublish back to The Workbench Staging
  const handleUnpublish = async (id, title) => {
    if (!confirm(`Unpublish "${title}" back to Workbench staging? It will be removed from the public showroom.`)) return;
    sound.playMechanicalClick();
    try {
      const res = await fetch(`/api/admin/items/${id}/unpublish`, {
        method: 'POST'
      });
      if (res.ok) {
        showToast(`"${title}" returned to Workbench Staging.`);
        await loadLiveSalesItems();
        fetchStats();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Quick edit asking price & min floor
  const startEdit = (item) => {
    sound.playMechanicalClick();
    setEditingId(item.id);
    setEditPrice(item.asking_price);
    setEditMinPrice(item.min_price || Math.round(item.asking_price * 0.85));
  };

  const saveEdit = async (id) => {
    sound.playMechanicalClick();
    if (!editPrice || Number(editPrice) <= 0) return;

    try {
      const res = await fetch(`/api/admin/items/${id}/price`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          askingPrice: Number(editPrice),
          minPrice: editMinPrice ? Number(editMinPrice) : null
        })
      });

      if (res.ok) {
        sound.playNotification();
        showToast('Pricing updated live across showroom floor.');
        setEditingId(null);
        await loadLiveSalesItems();
        fetchStats();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const filteredItems = items.filter(item => {
    const matchCat = categoryFilter === 'ALL' || item.category === categoryFilter;
    const matchSearch = !search ||
      item.title.toLowerCase().includes(search.toLowerCase()) ||
      item.sku.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  const availableCount = items.filter(i => i.status === 'AVAILABLE').length;
  const inNegotiationCount = items.filter(i => i.status === 'IN_NEGOTIATION').length;
  const pendingCount = items.filter(i => i.status === 'SALE_PENDING').length;
  const totalFloorValue = items.reduce((acc, i) => acc + (i.asking_price || 0), 0);

  return (
    <div className="space-y-6">
      
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-3 rounded-2xl bg-ink text-white shadow-clean-xl border border-hairline flex items-center gap-2.5 text-xs font-semibold animate-in slide-in-from-bottom-4">
          <ShieldCheck className="w-4 h-4 text-emerald-text" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-hairline">
        <div>
          <div className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-red-primary" />
            <h2 className="text-xl font-display font-extrabold text-ink tracking-tight">
              The Showroom &amp; Live Sales Management
            </h2>
          </div>
          <p className="text-xs text-secondary mt-1">
            Real-time control over all products currently visible to buyers. Adjust asking prices on the fly, toggle "Sale Pending" to reserve stock, or unpublish units back to staging.
          </p>
        </div>

        <Link
          to="/admin/inventory-staging"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-subtle hover:bg-zinc-200 border border-hairline text-secondary hover:text-ink text-xs font-semibold transition-colors shrink-0"
        >
          <span>Open The Workbench</span>
          <ArrowDownLeft className="w-3.5 h-3.5 text-amber-700" />
        </Link>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-hairline shadow-clean-sm">
          <span className="text-[10px] uppercase font-bold text-muted tracking-wider">Live Showroom Units</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-display font-extrabold text-ink">{availableCount}</span>
            <span className="text-xs text-emerald-text font-semibold">Available</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-hairline shadow-clean-sm">
          <span className="text-[10px] uppercase font-bold text-muted tracking-wider">Active Negotiations</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-display font-extrabold text-red-primary">{inNegotiationCount}</span>
            <span className="text-xs text-secondary font-medium">In Channel</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-hairline shadow-clean-sm">
          <span className="text-[10px] uppercase font-bold text-muted tracking-wider">Sale Pending (Reserved)</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-display font-extrabold text-amber-700">{pendingCount}</span>
            <span className="text-xs text-muted font-medium">Hidden</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-hairline shadow-clean-sm">
          <span className="text-[10px] uppercase font-bold text-muted tracking-wider">Total Floor Value</span>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-xl font-display font-extrabold text-emerald-text">
              ₹{totalFloorValue.toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-hairline shadow-clean-sm flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search live hardware by title or SKU..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-subtle border border-hairline text-xs font-sans text-ink placeholder-muted focus:outline-none focus:border-red-primary"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar w-full md:w-auto pb-1 md:pb-0">
          {['ALL', 'GPU', 'CPU', 'MONITOR', 'CHASSIS', 'PSU', 'AUDIO', 'PERIPHERALS'].map(cat => (
            <button
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold uppercase transition-all whitespace-nowrap shrink-0 ${
                categoryFilter === cat
                  ? 'bg-ink text-white shadow-clean-sm'
                  : 'bg-subtle text-secondary hover:text-ink border border-hairline'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Mobile Card List (md:hidden) */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="bg-white rounded-2xl border border-hairline p-10 text-center text-secondary text-xs">
            <div className="w-6 h-6 rounded-full border-2 border-red-primary border-t-transparent animate-spin mx-auto mb-2" />
            <span>Loading showroom inventory...</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bg-white rounded-2xl border border-hairline p-10 text-center text-secondary text-xs">
            <Zap className="w-8 h-8 text-muted mx-auto mb-2" />
            <p className="text-ink font-display font-bold">No Live Units Found</p>
          </div>
        ) : (
          filteredItems.map((item) => {
            const isEditing = editingId === item.id;
            const isPending = item.status === 'SALE_PENDING';

            return (
              <div key={item.id} className="bg-white rounded-2xl border border-hairline p-4 shadow-clean-sm space-y-3">
                <div className="flex items-start gap-3">
                  <img
                    src={item.thumbnail}
                    alt={item.title}
                    className="w-12 h-12 rounded-xl object-contain bg-subtle p-1 border border-hairline shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-light text-red-primary border border-red-border">{item.category}</span>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        isPending ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                        item.status === 'IN_NEGOTIATION' ? 'bg-red-light text-red-primary border border-red-border' :
                        'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}>{item.status}</span>
                    </div>
                    <h4 className="font-display font-bold text-ink text-xs mt-1 line-clamp-2">{item.title}</h4>
                    <div className="text-[10px] text-muted font-mono mt-0.5 truncate">{item.sku} • SN: {item.serial_number}</div>
                  </div>
                </div>

                {isEditing ? (
                  <div className="p-3 rounded-xl bg-subtle border border-hairline space-y-2.5 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold text-secondary block mb-1">Asking (₹)</label>
                        <input
                          type="number"
                          value={editPrice}
                          onChange={(e) => setEditPrice(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-red-primary text-ink font-bold text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-amber-700 block mb-1">Min Floor (₹)</label>
                        <input
                          type="number"
                          value={editMinPrice}
                          onChange={(e) => setEditMinPrice(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-amber-500 text-amber-800 font-bold text-xs"
                        />
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => saveEdit(item.id)} className="flex-1 py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-xs">Save Price</button>
                      <button onClick={() => setEditingId(null)} className="px-3 py-1.5 rounded-lg bg-white border border-hairline text-secondary font-semibold text-xs">Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-subtle border border-hairline text-xs">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-[10px] text-muted block">Live Price</span>
                        <span className="font-display font-extrabold text-ink">₹{Number(item.asking_price).toLocaleString('en-IN')}</span>
                      </div>
                      <button onClick={() => startEdit(item)} className="p-1.5 rounded-lg bg-white border border-hairline text-secondary hover:text-ink">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="border-l border-hairline pl-2.5">
                      <span className="text-[10px] text-amber-700 block">Min Floor</span>
                      <span className="font-display font-bold text-amber-800">₹{Number(item.min_price || item.asking_price * 0.85).toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                  <button
                    onClick={() => handleTogglePending(item.id, item.status)}
                    className={`flex-1 py-2 px-3 rounded-xl border font-semibold flex items-center justify-center gap-1.5 ${
                      isPending ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-subtle text-secondary border-hairline'
                    }`}
                  >
                    {isPending ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{isPending ? 'Pending (Restore)' : 'Lock Pending'}</span>
                  </button>
                  <button
                    onClick={() => handleUnpublish(item.id, item.title)}
                    className="py-2 px-3 rounded-xl bg-subtle text-secondary border border-hairline font-semibold flex items-center gap-1.5"
                    title="Unpublish to Workbench"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Stage</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Live Sales Items Table (Desktop) */}
      <div className="hidden md:block bg-white rounded-2xl border border-hairline overflow-hidden shadow-clean-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-sans">
            <thead className="bg-subtle border-b border-hairline text-[10px] font-bold text-secondary uppercase tracking-wider">
              <tr>
                <th className="py-2.5 px-3">Hardware SKU &amp; Title</th>
                <th className="py-2.5 px-2.5 whitespace-nowrap">Cat.</th>
                <th className="py-2.5 px-2.5 hidden xl:table-cell">Health / Grade</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Asking</th>
                <th className="py-2.5 px-3 text-amber-700 whitespace-nowrap">Min Floor</th>
                <th className="py-2.5 px-2.5 whitespace-nowrap">Status</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-hairline text-ink">
              {loading ? (
                <tr>
                  <td colSpan="7" className="py-16 text-center text-secondary">
                    <div className="w-6 h-6 rounded-full border-2 border-red-primary border-t-transparent animate-spin mx-auto mb-2" />
                    <span>Loading showroom inventory...</span>
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-16 text-center text-secondary">
                    <Zap className="w-8 h-8 text-muted mx-auto mb-2" />
                    <p className="text-ink font-display font-bold">No Live Units Found</p>
                    <p className="text-xs text-muted mt-1">
                      Go to The Workbench to stage and publish PC components to the showroom.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const isEditing = editingId === item.id;
                  const isPending = item.status === 'SALE_PENDING';
                  const stressScore = item.inspection_report?.stress_test || item.wear_notes;

                  return (
                    <tr key={item.id} className="hover:bg-subtle/50 transition-colors">
                      {/* SKU & Title */}
                      <td className="py-2.5 px-3 max-w-[230px]">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={item.thumbnail}
                            alt={item.title}
                            className="w-10 h-10 rounded-lg object-contain bg-subtle p-1 border border-hairline shrink-0"
                          />
                          <div className="min-w-0">
                            <Link
                              to={`/admin/products/${item.id}/edit`}
                              className="font-display font-bold text-ink hover:text-red-primary transition-colors text-xs block truncate"
                              title={item.title}
                            >
                              {item.title}
                            </Link>
                            <div className="flex items-center gap-1.5 mt-0.5 truncate">
                              <span className="px-1.5 py-0.5 rounded text-[10px] bg-subtle text-secondary border border-hairline font-semibold">
                                {item.sku}
                              </span>
                              <span className="text-[10px] text-muted font-mono truncate hidden lg:inline">
                                SN: {item.serial_number}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Category */}
                      <td className="py-2.5 px-2.5 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-red-light text-red-primary border border-red-border">
                          {item.category}
                        </span>
                      </td>

                      {/* Health */}
                      <td className="py-2.5 px-2.5 max-w-[160px] hidden xl:table-cell">
                        <div className="flex items-start gap-1.5">
                          <Flame className="w-3.5 h-3.5 text-red-primary shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <span className="text-[11px] text-emerald-text font-bold block truncate">
                              {stressScore || 'Bench Verified'}
                            </span>
                            <span className="text-[10px] text-secondary block truncate">
                              {item.condition_label}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Public Asking Price (Inline Editable) */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {isEditing ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              value={editPrice}
                              onChange={(e) => setEditPrice(e.target.value)}
                              className="w-20 px-2 py-1 rounded-lg bg-subtle border border-red-primary text-ink font-bold font-display text-xs focus:outline-none"
                              autoFocus
                            />
                          </div>
                        ) : (
                          <div className="flex items-center gap-1">
                            <span className="font-display font-extrabold text-ink text-xs">
                              ₹{Number(item.asking_price).toLocaleString('en-IN')}
                            </span>
                            <button
                              onClick={() => startEdit(item)}
                              title="Quick-edit live asking price"
                              className="p-1 rounded-md text-secondary hover:text-ink transition-colors"
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </td>

                      {/* Private Min Price (Inline Editable) */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {isEditing ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              value={editMinPrice}
                              onChange={(e) => setEditMinPrice(e.target.value)}
                              className="w-20 px-2 py-1 rounded-lg bg-subtle border border-amber-500 text-amber-800 font-bold font-display text-xs focus:outline-none"
                            />
                            <button
                              onClick={() => saveEdit(item.id)}
                              className="p-1 rounded-md bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                              title="Save pricing"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setEditingId(null)}
                              className="p-1 rounded-md bg-subtle text-secondary hover:text-ink transition-colors"
                              title="Cancel"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-bold font-display text-xs">
                            <span>₹{Number(item.min_price || item.asking_price * 0.85).toLocaleString('en-IN')}</span>
                          </div>
                        )}
                      </td>

                      {/* Status & Open Chats */}
                      <td className="py-2.5 px-2.5 whitespace-nowrap">
                        <div className="space-y-0.5">
                          <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            isPending 
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : item.status === 'IN_NEGOTIATION'
                                ? 'bg-red-light text-red-primary border border-red-border'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}>
                            {item.status}
                          </span>

                          {item.active_chats_count > 0 && (
                            <Link
                              to="/admin/negotiations"
                              className="flex items-center gap-1 text-[10px] text-blue-600 hover:text-blue-700 font-semibold"
                            >
                              <MessageSquare className="w-3 h-3" />
                              <span>{item.active_chats_count} Chats</span>
                            </Link>
                          )}
                        </div>
                      </td>

                      {/* Quick Action Toggles */}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            to={`/admin/products/${item.id}/edit`}
                            title="Edit Product in Studio"
                            className="p-1.5 rounded-lg bg-subtle text-secondary hover:text-red-primary border border-hairline hover:border-red-border transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </Link>

                          <Link
                            to={`/admin/products/new?clone=${item.id}`}
                            title="Clone SKU to New Unit"
                            className="p-1.5 rounded-lg bg-subtle text-secondary hover:text-ink border border-hairline hover:border-zinc-300 transition-colors"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </Link>
                          
                          {/* Toggle Sale Pending */}
                          <button
                            onClick={() => handleTogglePending(item.id, item.status)}
                            title={isPending ? 'Restore to AVAILABLE (visible in showroom)' : 'Mark SALE PENDING (hide from new buyers)'}
                            className={`p-1.5 rounded-lg border text-xs transition-all flex items-center gap-1 font-semibold ${
                              isPending
                                ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                                : 'bg-subtle text-secondary border-hairline hover:text-ink hover:border-zinc-300'
                            }`}
                          >
                            {isPending ? <EyeOff className="w-3.5 h-3.5 text-amber-700" /> : <Eye className="w-3.5 h-3.5" />}
                            <span className="text-[10px] hidden xl:inline">
                              {isPending ? 'Pending' : 'Lock'}
                            </span>
                          </button>

                          {/* Unpublish to Workbench */}
                          <button
                            onClick={() => handleUnpublish(item.id, item.title)}
                            title="Unpublish to The Workbench Staging"
                            className="p-1.5 rounded-xl bg-subtle text-secondary hover:text-ink border border-hairline hover:border-zinc-300 transition-colors"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>

                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}
