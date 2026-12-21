import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  Wrench, 
  Upload, 
  CheckCircle2, 
  Flame, 
  Trash2, 
  ArrowUpRight, 
  Search, 
  Sparkles,
  CheckSquare,
  Square,
  Edit3,
  Copy,
  FileJson
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { sound } from '../../utils/audio';

export default function InventoryStaging() {
  const navigate = useNavigate();
  const multiImportInputRef = useRef(null);
  const [stagingItems, setStagingItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [batchFilter, setBatchFilter] = useState('ALL');
  const [availableBatches, setAvailableBatches] = useState([]);

  // Multi-Select States
  const [selectedItemIds, setSelectedItemIds] = useState([]);
  const [bulkActionLoading, setBulkActionLoading] = useState(false);

  const [publishingId, setPublishingId] = useState(null);
  const [toastMessage, setToastMessage] = useState(null);

  const { fetchStats } = useApp();

  const loadStagingItems = useCallback(async () => {
    setLoading(true);
    try {
      const [stagingRes, batchesRes] = await Promise.all([
        fetch('/api/admin/staging'),
        fetch('/api/admin/batches')
      ]);

      if (stagingRes.ok) {
        const data = await stagingRes.json();
        setStagingItems(data);
      }

      if (batchesRes.ok) {
        const batches = await batchesRes.json();
        setAvailableBatches(batches || []);
      }
    } catch (err) {
      console.error('Failed to load staging items:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStagingItems();
  }, [loadStagingItems]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Publish single item to Showroom
  const handlePublish = async (id, title) => {
    sound.playMechanicalClick();
    setPublishingId(id);
    try {
      const res = await fetch(`/api/admin/staging/${id}/publish`, {
        method: 'POST'
      });
      if (res.ok) {
        sound.playNotification();
        showToast(`Published "${title}" to the Public Showroom!`);
        await loadStagingItems();
        fetchStats();
      } else {
        const err = await res.json();
        alert(`Failed to publish: ${err.error || 'Server error'}`);
      }
    } catch (err) {
      console.error(err);
      alert('Network error while publishing item.');
    } finally {
      setPublishingId(null);
    }
  };

  // Bulk Status Update (e.g. Publish Selected, Lock Selected)
  const handleBulkStatusChange = async (targetStatus, batchGroupName = null) => {
    if (selectedItemIds.length === 0) return;
    setBulkActionLoading(true);
    sound.playMechanicalClick();

    try {
      const payload = {
        itemIds: selectedItemIds,
        status: targetStatus
      };
      if (batchGroupName) payload.batchGroup = batchGroupName;

      const res = await fetch('/api/admin/items/bulk-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        const data = await res.json();
        sound.playNotification();
        showToast(data.message || `Updated ${selectedItemIds.length} items.`);
        setSelectedItemIds([]);
        await loadStagingItems();
        fetchStats();
      } else {
        alert('Failed to update selected items.');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setBulkActionLoading(false);
    }
  };

  // Assign Selected Items to a Batch
  const handleAssignBatch = async () => {
    const batchName = prompt('Enter Batch / Drop Group Name for selected items:');
    if (!batchName || !batchName.trim()) return;
    await handleBulkStatusChange(null, batchName.trim());
  };

  // Delete item
  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to discard this staged hardware draft?')) return;
    sound.playMechanicalClick();
    try {
      const res = await fetch(`/api/items/${id}`, { method: 'DELETE' });
      if (res.ok) {
        showToast('Staged hardware unit discarded.');
        setStagingItems(prev => prev.filter(i => i.id !== id));
        setSelectedItemIds(prev => prev.filter(i => i !== id));
        fetchStats();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Filter items
  const filteredItems = stagingItems.filter(item => {
    const matchCat = categoryFilter === 'ALL' || item.category === categoryFilter;
    const matchBatch = batchFilter === 'ALL' || item.batchGroup === batchFilter;
    const matchSearch = !search || 
      item.title.toLowerCase().includes(search.toLowerCase()) ||
      item.sku.toLowerCase().includes(search.toLowerCase()) ||
      (item.brand && item.brand.toLowerCase().includes(search.toLowerCase()));
    return matchCat && matchBatch && matchSearch;
  });

  const stagedCount = stagingItems.filter(i => i.status === 'STAGED').length;
  const draftCount = stagingItems.filter(i => i.status === 'DRAFT').length;
  const totalAskingValue = stagingItems.reduce((acc, i) => acc + (i.asking_price || i.askingPrice || 0), 0);
  const totalFloorReserve = stagingItems.reduce((acc, i) => acc + (i.min_price || i.minPrice || 0), 0);

  // Multi-select helpers
  const isAllSelected = filteredItems.length > 0 && selectedItemIds.length === filteredItems.length;
  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedItemIds([]);
    } else {
      setSelectedItemIds(filteredItems.map(i => i.id));
    }
  };

  const toggleSelectOne = (id) => {
    setSelectedItemIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-3 rounded-2xl bg-ink text-white shadow-clean-xl border border-hairline flex items-center gap-2.5 text-xs font-semibold animate-in slide-in-from-bottom-4">
          <CheckCircle2 className="w-4 h-4 text-emerald-text" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Header & Intake CTAs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-hairline">
        <div>
          <div className="flex items-center gap-2">
            <Wrench className="w-5 h-5 text-red-primary" />
            <h2 className="text-xl font-display font-extrabold text-ink tracking-tight">
              The Workbench &amp; Inventory Staging
            </h2>
          </div>
          <p className="text-xs text-secondary mt-1">
            Private intake area for hardware batches. Bench FurMark/Cinebench thermals and lock private minimum prices before publishing to the showroom floor.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/admin/products/new"
            className="btn-red inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-white font-semibold text-xs shadow-clean-sm"
          >
            <Sparkles className="w-4 h-4" />
            <span>New in Product Studio</span>
          </Link>

          <button
            type="button"
            onClick={() => {
              sound.playMechanicalClick();
              multiImportInputRef.current?.click();
            }}
            className="px-4 py-2.5 rounded-xl border border-hairline bg-white hover:border-red-border text-ink hover:text-red-primary font-semibold text-xs shadow-clean-sm flex items-center gap-2 transition-all"
            title="Select multiple .md or .json product files to review, edit, and confirm one by one"
          >
            <Upload className="w-4 h-4 text-red-primary" />
            <span>Import Multiple (.md / .json)</span>
          </button>
          <input
            ref={multiImportInputRef}
            type="file"
            multiple
            accept=".md,.markdown,.json"
            className="hidden"
            onChange={async (e) => {
              const files = Array.from(e.target.files || []);
              e.target.value = '';
              if (files.length === 0) return;
              const queue = [];
              for (const file of files) {
                const rawText = await file.text();
                const isJson = file.name.toLowerCase().endsWith('.json');
                if (isJson) {
                  try {
                    const parsed = JSON.parse(rawText);
                    if (Array.isArray(parsed)) {
                      parsed.forEach((entry, i) => {
                        queue.push({
                          filename: `${file.name} #${i + 1}`,
                          mode: 'JSON_IMPORT',
                          rawText: JSON.stringify(entry)
                        });
                      });
                      continue;
                    }
                  } catch {
                    // Fallback to sending rawText directly to backend JSON parser
                  }
                  queue.push({ filename: file.name, mode: 'JSON_IMPORT', rawText });
                } else {
                  queue.push({ filename: file.name, mode: 'MARKDOWN_IMPORT', rawText });
                }
              }
              if (queue.length > 0) {
                sessionStorage.setItem('hot_studio_import_queue', JSON.stringify(queue));
                navigate('/admin/products/new?queue=1');
              }
            }}
          />
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-hairline shadow-clean-sm">
          <span className="text-[10px] uppercase font-bold text-muted tracking-wider">Staged (Bench-Ready)</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-display font-extrabold text-ink">{stagedCount}</span>
            <span className="text-xs text-amber-700 font-semibold">Ready to Publish</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-hairline shadow-clean-sm">
          <span className="text-[10px] uppercase font-bold text-muted tracking-wider">Drafts (In-Testing)</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-display font-extrabold text-secondary">{draftCount}</span>
            <span className="text-xs text-muted font-medium">Under Inspection</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-hairline shadow-clean-sm">
          <span className="text-[10px] uppercase font-bold text-muted tracking-wider">Staged Asking Value</span>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-xl font-display font-extrabold text-emerald-text">
              ₹{totalAskingValue.toLocaleString('en-IN')}
            </span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-hairline shadow-clean-sm">
          <span className="text-[10px] uppercase font-bold text-muted tracking-wider">Private Reserve Floor</span>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-xl font-display font-extrabold text-amber-700">
              ₹{totalFloorReserve.toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      </div>

      {/* Filter, Batch Dropdown, and Search Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-hairline shadow-clean-sm flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-64">
            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search SKU or model..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-subtle border border-hairline text-xs font-sans text-ink placeholder-muted focus:outline-none focus:border-red-primary"
            />
          </div>

          {/* Batch Selector Dropdown */}
          <select
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-subtle border border-hairline text-xs font-semibold text-ink focus:outline-none focus:border-red-primary"
          >
            <option value="ALL">All Batches</option>
            {availableBatches.map(b => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar w-full md:w-auto pb-1 md:pb-0">
          {['ALL', 'GPU', 'CPU', 'MONITOR', 'PSU', 'AUDIO', 'CASE'].map(cat => (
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

      {/* Bulk Action Bar (When items selected) */}
      {selectedItemIds.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-ink text-white shadow-clean-lg flex flex-wrap items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2">
          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="w-5 h-5 rounded-full bg-red-primary text-white flex items-center justify-center text-[10px]">
              {selectedItemIds.length}
            </span>
            <span>Items Selected</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkActionLoading}
              onClick={handleAssignBatch}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
            >
              <Tag className="w-3.5 h-3.5" />
              <span>Assign Batch</span>
            </button>

            <button
              type="button"
              disabled={bulkActionLoading}
              onClick={() => handleBulkStatusChange('AVAILABLE')}
              className="btn-red px-4 py-1.5 rounded-xl text-xs font-bold text-white shadow-clean-sm flex items-center gap-1.5 transition-all"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Publish Selected ({selectedItemIds.length})</span>
            </button>
          </div>
        </div>
      )}

      {/* Mobile Card List (md:hidden) */}
      <div className="md:hidden space-y-3">
        <div className="flex items-center justify-between px-1 text-xs">
          <button
            type="button"
            onClick={toggleSelectAll}
            className="flex items-center gap-2 font-semibold text-secondary hover:text-ink"
          >
            {isAllSelected ? <CheckSquare className="w-4 h-4 text-red-primary" /> : <Square className="w-4 h-4" />}
            <span>{isAllSelected ? 'Deselect All' : `Select All (${filteredItems.length})`}</span>
          </button>
          <span className="text-muted font-mono text-[11px]">{filteredItems.length} units</span>
        </div>

        {loading ? (
          <div className="bg-white rounded-2xl border border-hairline p-10 text-center text-secondary text-xs">
            <div className="w-6 h-6 rounded-full border-2 border-red-primary border-t-transparent animate-spin mx-auto mb-2" />
            <span>Loading Workbench intake items...</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bg-white rounded-2xl border border-hairline p-10 text-center text-secondary text-xs">
            <Wrench className="w-8 h-8 text-muted mx-auto mb-2" />
            <div className="font-semibold text-ink">No items in the Workbench.</div>
            <p className="text-xs text-muted mt-1">Use "Bulk Ingest Batch" or "Intake Single SKU" to start staging inventory.</p>
          </div>
        ) : (
          filteredItems.map(item => {
            const isSelected = selectedItemIds.includes(item.id);
            const price = item.asking_price || item.askingPrice || 0;
            const minPrice = item.min_price || item.minPrice || 0;

            return (
              <div key={item.id} className={`bg-white rounded-2xl border p-4 shadow-clean-sm space-y-3 ${isSelected ? 'border-red-primary bg-red-50/20' : 'border-hairline'}`}>
                <div className="flex items-start gap-3">
                  <button type="button" onClick={() => toggleSelectOne(item.id)} className="pt-1 text-secondary">
                    {isSelected ? <CheckSquare className="w-4 h-4 text-red-primary" /> : <Square className="w-4 h-4" />}
                  </button>
                  <img
                    src={item.thumbnail || 'https://images.unsplash.com/photo-1587202372775-e229f172b9d7?auto=format&fit=crop&w=100&q=80'}
                    alt={item.title}
                    className="w-12 h-12 rounded-xl object-cover border border-hairline bg-white shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono font-bold text-secondary uppercase">{item.category}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">{item.status}</span>
                    </div>
                    <h4 className="font-bold text-xs text-ink mt-0.5 line-clamp-2">{item.title}</h4>
                    <div className="text-[10px] text-muted font-mono mt-0.5 truncate">SKU: {item.sku} • {item.batchGroup || item.batch_group || 'No Batch'}</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-subtle border border-hairline text-xs">
                  <div>
                    <span className="text-[10px] text-muted block">Public Asking</span>
                    <span className="font-mono font-bold text-ink">₹{price.toLocaleString('en-IN')}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-amber-700 block">Private Min Floor</span>
                    <span className="font-mono font-bold text-amber-700">₹{minPrice.toLocaleString('en-IN')}</span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    className="p-2 rounded-xl border border-hairline hover:border-red-border text-muted hover:text-red-primary transition-colors"
                    title="Discard Draft"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={publishingId === item.id}
                    onClick={() => handlePublish(item.id, item.title)}
                    className="flex-1 btn-red py-2 px-3 rounded-xl text-white font-bold text-xs shadow-clean-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    {publishingId === item.id ? <span>Publishing...</span> : <><span>Publish to Showroom</span><ArrowUpRight className="w-3.5 h-3.5" /></>}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Staging Data Table (Desktop) */}
      <div className="hidden md:block bg-white rounded-2xl border border-hairline overflow-hidden shadow-clean-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-sans">
            <thead className="bg-subtle border-b border-hairline text-[10px] font-bold text-secondary uppercase tracking-wider">
              <tr>
                <th className="py-2.5 px-2.5 w-9 text-center">
                  <button
                    type="button"
                    onClick={toggleSelectAll}
                    className="p-1 rounded text-secondary hover:text-ink"
                  >
                    {isAllSelected ? (
                      <CheckSquare className="w-4 h-4 text-red-primary" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                </th>
                <th className="py-2.5 px-3">Hardware SKU &amp; Title</th>
                <th className="py-2.5 px-2.5 whitespace-nowrap">Cat.</th>
                <th className="py-2.5 px-2.5 hidden xl:table-cell">Batch</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Asking</th>
                <th className="py-2.5 px-3 text-amber-700 whitespace-nowrap">Min Floor</th>
                <th className="py-2.5 px-2.5 whitespace-nowrap">State</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-hairline text-ink">
              {loading ? (
                <tr>
                  <td colSpan="8" className="py-16 text-center text-secondary">
                    <div className="w-6 h-6 rounded-full border-2 border-red-primary border-t-transparent animate-spin mx-auto mb-2" />
                    <span>Loading Workbench intake items...</span>
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-16 text-center text-secondary">
                    <Wrench className="w-8 h-8 text-muted mx-auto mb-2" />
                    <div className="font-semibold text-ink">No items in the Workbench.</div>
                    <p className="text-xs text-muted mt-1">Use &quot;New in Product Studio&quot; or &quot;Import Multiple (.md / .json)&quot; to stage hardware units.</p>
                  </td>
                </tr>
              ) : (
                filteredItems.map(item => {
                  const isSelected = selectedItemIds.includes(item.id);
                  const price = item.asking_price || item.askingPrice || 0;
                  const minPrice = item.min_price || item.minPrice || 0;

                  return (
                    <tr 
                      key={item.id} 
                      className={`hover:bg-subtle/50 transition-colors ${isSelected ? 'bg-red-50/30' : ''}`}
                    >
                      <td className="py-2.5 px-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => toggleSelectOne(item.id)}
                          className="p-1 rounded text-secondary hover:text-ink"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-red-primary" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </td>

                      <td className="py-2.5 px-3 max-w-[230px]">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={item.thumbnail || 'https://images.unsplash.com/photo-1587202372775-e229f172b9d7?auto=format&fit=crop&w=100&q=80'}
                            alt={item.title}
                            className="w-9 h-9 rounded-lg object-cover border border-hairline bg-white shrink-0"
                          />
                          <div className="min-w-0">
                            <Link
                              to={`/admin/products/${item.id}/edit`}
                              className="font-bold text-ink hover:text-red-primary transition-colors block truncate"
                              title={item.title}
                            >
                              {item.title}
                            </Link>
                            <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-muted font-mono truncate">
                              <span>{item.sku}</span>
                              <span>•</span>
                              <span className="truncate">{item.brand || 'Unbranded'}</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-2.5 font-mono font-bold text-secondary whitespace-nowrap">
                        {item.category}
                      </td>

                      <td className="py-2.5 px-2.5 hidden xl:table-cell">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-subtle border border-hairline text-[10px] font-medium text-secondary whitespace-nowrap">
                          {item.batchGroup || item.batch_group || 'None'}
                        </span>
                      </td>

                      <td className="py-2.5 px-3 font-mono font-bold text-ink whitespace-nowrap">
                        ₹{price.toLocaleString('en-IN')}
                      </td>

                      <td className="py-2.5 px-3 font-mono font-bold text-amber-700 whitespace-nowrap">
                        ₹{minPrice.toLocaleString('en-IN')}
                      </td>

                      <td className="py-2.5 px-2.5 whitespace-nowrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          {item.status}
                        </span>
                      </td>

                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            to={`/admin/products/${item.id}/edit`}
                            className="p-1.5 rounded-lg border border-hairline hover:border-red-border text-secondary hover:text-red-primary transition-colors"
                            title="Edit in Product Studio (Images, Box/Bill, Specs)"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </Link>

                          <Link
                            to={`/admin/products/new?clone=${item.id}`}
                            className="p-1.5 rounded-lg border border-hairline hover:border-strong text-secondary hover:text-ink transition-colors"
                            title="Clone SKU Template"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </Link>

                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="p-1.5 rounded-lg border border-hairline hover:border-red-border text-muted hover:text-red-primary transition-colors"
                            title="Discard Draft"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            disabled={publishingId === item.id}
                            onClick={() => handlePublish(item.id, item.title)}
                            className="btn-red px-2.5 py-1.5 rounded-lg text-white font-bold text-[11px] shadow-clean-sm flex items-center gap-1 disabled:opacity-50"
                          >
                            {publishingId === item.id ? (
                              <span>Publishing...</span>
                            ) : (
                              <>
                                <span>Publish</span>
                                <ArrowUpRight className="w-3 h-3" />
                              </>
                            )}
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
