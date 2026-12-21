import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import {
  ArrowLeft,
  MessageSquare,
  ShieldCheck,
  CheckCircle2,
  Activity,
  Package,
  Flame,
  Maximize2,
  Layers,
  Cpu,
  Bookmark,
  Receipt,
  AlertCircle,
  Box,
  FileCheck2,
  XCircle,
  Upload,
  Crop,
  Star,
  Trash2,
  Plus,
  X,
  Wand2,
  Image as ImageIcon,
  FolderPlus
} from 'lucide-react';

const CONDITION_GRADES = [
  { value: 'PRISTINE', label: 'Pristine [A+]' },
  { value: 'NEAR_MINT', label: 'Near Mint [A]' },
  { value: 'LIGHT_WEAR', label: 'Light Wear [B+]' },
  { value: 'BATTLE_TESTED', label: 'Battle Tested [B]' }
];
const BOX_CATEGORIES = ['CONNECTOR', 'CABLE', 'TOOL_CASING', 'ACCESSORY', 'DOCUMENTATION'];

const BILL_LABELS = {
  ORIGINAL_PHYSICAL: { label: 'Original Bill Included', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  DIGITAL_PDF: { label: 'PDF / E-Invoice Included', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  NONE: { label: 'No Original Bill', badge: 'bg-subtle text-secondary border-hairline' }
};

const PACK_LABELS = {
  ORIGINAL_BOX_COMPLETE: { label: 'Original Retail Box (Complete)', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  ORIGINAL_BOX_ONLY: { label: 'Original Box (No Inserts)', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  CUSTOM_ANTISTATIC_PACK: { label: 'Anti-Static Safe Pack (No Retail Box)', badge: 'bg-amber-50 text-amber-800 border-amber-200' }
};

export default function ProductDetailPage({
  item,
  onBack,
  editMode = false,
  onDraftChange = null,
  onOpenImageEditor = null,
  onUploadFiles = null,
  onUploadBenchmarkImages = null,
  onRemoveImage = null,
  onRemoveBenchmarkImage = null,
  onGenerateBoxTemplate = null,
  onApplySpecBlueprint = null,
  onOpenNewCategoryModal = null,
  uploadingCount = 0,
  uploadingBenchCount = 0
}) {
  const { openNegotiation, toggleWishlist, isWishlisted, categories: dbCategories = [], brands: dbBrands = [] } = useApp();
  const { currentUser } = useAuth();
  const navigate = useNavigate();

  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [zoomActive, setZoomActive] = useState(false);
  const [zoomPos, setZoomPos] = useState({ x: 50, y: 50 });
  const [lightboxUrl, setLightboxUrl] = useState(null);

  const [inlineSpecKey, setInlineSpecKey] = useState('');
  const [inlineSpecVal, setInlineSpecVal] = useState('');
  const [inlineBoxName, setInlineBoxName] = useState('');
  const [inlineBoxCat, setInlineBoxCat] = useState('CONNECTOR');

  if (!item) return null;

  const updateDraft = (updater) => {
    if (!editMode || !onDraftChange) return;
    onDraftChange(updater);
  };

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

  const parsedImages = parseSafe(item.images, null);
  const images = Array.isArray(parsedImages) && parsedImages.length > 0
    ? parsedImages
    : (item.thumbnail ? [item.thumbnail] : []);
  const safePhotoIdx = activePhotoIdx >= images.length ? 0 : activePhotoIdx;
  const activePhotoUrl = images[safePhotoIdx] || item.thumbnail || '';

  const parsedMacro = parseSafe(item.macro_photos, []);
  const macroPhotos = Array.isArray(parsedMacro) ? parsedMacro : [];

  const parsedBenchImgs = parseSafe(item.benchmark_images, []);
  const benchmarkImages = Array.isArray(parsedBenchImgs) ? parsedBenchImgs.filter(Boolean) : [];

  const parsedSpecs = parseSafe(item.specs, {});
  const specs = typeof parsedSpecs === 'object' && !Array.isArray(parsedSpecs) ? parsedSpecs : {};
  const specEntries = Object.entries(specs);

  let accessoriesIncluded = [];
  const parsedAccessories = parseSafe(item.accessories_included, null);
  if (Array.isArray(parsedAccessories)) {
    accessoriesIncluded = parsedAccessories;
  } else if (typeof item.accessories_included === 'string' && item.accessories_included.trim()) {
    accessoriesIncluded = item.accessories_included.split(',').map(s => s.trim()).filter(Boolean);
  }

  const parsedChecklist = parseSafe(item.package_checklist, null);
  const packageChecklist = Array.isArray(parsedChecklist) ? parsedChecklist : [];
  const billMeta = BILL_LABELS[item.bill_type || item.billType || 'NONE'] || BILL_LABELS.NONE;
  const packMeta = PACK_LABELS[item.packaging_type || item.packagingType || 'CUSTOM_ANTISTATIC_PACK'] || PACK_LABELS.CUSTOM_ANTISTATIC_PACK;
  const warrantyInfo = item.warranty_info || item.warrantyInfo || '';
  const hasWearNotes = Boolean(item.wear_notes && String(item.wear_notes).trim());
  const hasDescription = Boolean(item.description && String(item.description).trim());

  const currentCatObj = dbCategories.find(
    (c) => String(c.slug).toUpperCase() === String(item.category || '').toUpperCase()
  );
  const availableBlueprintKeys = Array.isArray(currentCatObj?.spec_blueprint)
    ? currentCatObj.spec_blueprint.filter((k) => !(k in specs))
    : [];

  const handleMouseMove = (e) => {
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return;
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - left) / width) * 100;
    const y = ((e.clientY - top) / height) * 100;
    setZoomPos({ x, y });
  };

  const getConditionDot = (grade) => {
    switch (grade) {
      case 'PRISTINE': return 'bg-emerald-500';
      case 'NEAR_MINT': return 'bg-blue-500';
      case 'LIGHT_WEAR': return 'bg-amber-500';
      default: return 'bg-red-primary';
    }
  };

  const originalMsrp = Number(item.original_msrp) || Number(item.asking_price) || 0;
  const askingPrice = Number(item.asking_price) || 0;
  const discountPercent = (originalMsrp > askingPrice && originalMsrp > 0)
    ? Math.round(((originalMsrp - askingPrice) / originalMsrp) * 100)
    : 0;

  const isCurrentUserBuyer = !editMode && currentUser && item.buyer_id && String(item.buyer_id) === String(currentUser.id);
  const isSold = !editMode && item.status === 'SOLD';
  const isUnavailable = !editMode && (item.status === 'UNAVAILABLE' || item.status === 'STAGED' || item.status === 'DRAFT');
  const canNegotiate = !isSold && !isUnavailable;

  return (
    <div className={`max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 ${editMode ? 'py-5 pb-10' : 'pt-5 pb-44 lg:py-8'} animate-in fade-in duration-200`}>

      {!editMode && onBack && (
        <button
          onClick={onBack}
          className="inline-flex items-center space-x-2 text-xs font-semibold text-secondary hover:text-ink mb-6 transition-colors group"
        >
          <ArrowLeft className="w-4 h-4 text-red-primary group-hover:-translate-x-1 transition-transform" />
          <span>BACK TO COMPONENT INVENTORY</span>
        </button>
      )}

      {isCurrentUserBuyer && (
        <div className="mb-8 p-5 rounded-2xl bg-emerald-50 border border-emerald-200 shadow-clean-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-sm">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 block">Verified Ownership</span>
              <p className="text-xs text-emerald-700 mt-0.5">
                You acquired this physical hardware unit. View your receipt and tracking anytime.
              </p>
            </div>
          </div>
          <Link
            to="/orders"
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shrink-0"
          >
            <Receipt className="w-4 h-4" />
            <span>View in My Orders</span>
          </Link>
        </div>
      )}

      {isSold && !isCurrentUserBuyer && (
        <div className="mb-8 p-4 rounded-2xl bg-subtle border border-hairline shadow-clean-sm flex items-center gap-3.5 text-secondary">
          <div className="w-9 h-9 rounded-xl bg-zinc-200 text-secondary flex items-center justify-center shrink-0">
            <Package className="w-5 h-5 text-muted" />
          </div>
          <div>
            <div className="text-xs font-bold text-ink uppercase tracking-wider">Unit Sold Out</div>
            <p className="text-xs text-muted mt-0.5">This physical SKU has already been sold and fulfilled by HighOnTek.</p>
          </div>
        </div>
      )}

      {isUnavailable && (
        <div className="mb-8 p-4 rounded-2xl bg-amber-50 border border-amber-200 shadow-clean-sm flex items-center gap-3.5 text-amber-900">
          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-bold uppercase tracking-wider">Currently Unavailable</div>
            <p className="text-xs text-amber-700 mt-0.5">This hardware unit is undergoing intake review or is temporarily locked.</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">

        {/* ======================================================== */}
        {/* LEFT COLUMN: Gallery, Macro & Direct Benchmark Screenshots */}
        {/* ======================================================== */}
        <div className={`lg:col-span-7 ${editMode ? '' : 'lg:sticky lg:top-24'} space-y-6`}>

          {/* Main Product Photo Frame */}
          <div className="space-y-3">
            <div
              className={`w-full h-72 sm:h-[440px] rounded-2xl bg-white border ${editMode ? 'border-hairline hover:border-red-primary/60' : 'border-hairline'} shadow-clean-sm overflow-hidden relative flex items-center justify-center select-none ${!editMode && activePhotoUrl ? 'sm:cursor-crosshair' : ''}`}
              onMouseEnter={() => !editMode && activePhotoUrl && setZoomActive(true)}
              onMouseLeave={() => setZoomActive(false)}
              onMouseMove={!editMode && activePhotoUrl ? handleMouseMove : undefined}
            >
              <div className="absolute inset-0 bg-radial from-subtle/50 via-transparent to-transparent pointer-events-none" />

              <div className="absolute top-3 inset-x-3 z-20 flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  {editMode && onUploadFiles && (
                    <label className="px-3 py-1.5 rounded-xl bg-ink hover:bg-red-primary text-white text-[11px] font-semibold shadow-clean-sm cursor-pointer inline-flex items-center gap-1.5 transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingCount > 0 ? `Converting (${uploadingCount})...` : '+ Upload Photos (WebP)'}</span>
                      <input
                        type="file"
                        multiple
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          onUploadFiles(e.target.files);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                  {!editMode && item.active_chats_count >= 2 && !isSold && (
                    <div className="px-2.5 py-1 rounded-full bg-red-light/95 border border-red-border text-red-primary text-[10px] sm:text-[11px] font-bold flex items-center space-x-1 shadow-clean-xs animate-pulse">
                      <Flame className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-red-primary shrink-0" />
                      <span>HIGH DEMAND ({item.active_chats_count})</span>
                    </div>
                  )}
                </div>

                {!editMode && benchmarkImages.length > 0 && (
                  <div className="px-2.5 py-1 rounded-full bg-emerald-50/95 border border-emerald-200 text-emerald-700 text-[10px] font-mono font-bold flex items-center space-x-1 shadow-clean-xs">
                    <Activity className="w-3 h-3 text-emerald-600 shrink-0" />
                    <span>{benchmarkImages.length} Benchmark Proof{benchmarkImages.length > 1 ? 's' : ''}</span>
                  </div>
                )}
              </div>

              <div className="absolute bottom-3 inset-x-3 z-20 flex items-center justify-between gap-2">
                <div className="px-2.5 py-1 rounded-xl bg-white/90 backdrop-blur border border-hairline text-[10px] font-mono text-secondary shadow-clean-xs truncate">
                  SKU: {item.sku || 'UNASSIGNED'}
                </div>

                {editMode && activePhotoUrl ? (
                  <div className="flex items-center gap-1.5">
                    {onOpenImageEditor && (
                      <button
                        type="button"
                        onClick={() => onOpenImageEditor(activePhotoUrl, safePhotoIdx)}
                        className="px-2.5 py-1 rounded-xl bg-white hover:bg-red-light text-ink hover:text-red-primary border border-hairline text-[11px] font-semibold shadow-clean-xs inline-flex items-center gap-1"
                      >
                        <Crop className="w-3 h-3 text-red-primary" /> Crop / Blur
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((prev) => ({
                          ...prev,
                          macro_photos: [
                            ...(prev.macro_photos || []),
                            { zone: 'Close-Up Inspection', description: 'Verified hardware detail', url: activePhotoUrl }
                          ]
                        }))
                      }
                      className="px-2.5 py-1 rounded-xl bg-white hover:bg-subtle text-ink border border-hairline text-[11px] font-semibold shadow-clean-xs inline-flex items-center gap-1"
                    >
                      <Layers className="w-3 h-3 text-red-primary" /> +Macro
                    </button>
                  </div>
                ) : (
                  activePhotoUrl && (
                    <div className="hidden sm:flex px-2.5 py-1 rounded-xl bg-white/90 backdrop-blur text-[10px] font-mono text-secondary border border-hairline items-center space-x-1 shadow-clean-xs">
                      <Maximize2 className="w-3 h-3 text-red-primary" />
                      <span>{zoomActive ? '2.2x Lens Magnifier' : 'Hover to Magnify'}</span>
                    </div>
                  )
                )}
              </div>

              {activePhotoUrl ? (
                <img
                  src={activePhotoUrl}
                  alt={item.title || 'Product preview'}
                  className="max-h-[75%] sm:max-h-[85%] max-w-[85%] object-contain drop-shadow-[0_15px_25px_rgba(0,0,0,0.12)] transition-all"
                  style={{
                    transformOrigin: `${zoomPos.x}% ${zoomPos.y}%`,
                    transform: zoomActive ? 'scale(2.2)' : 'scale(1)',
                    transition: zoomActive ? 'none' : 'transform 0.25s ease-out'
                  }}
                />
              ) : (
                <div className="text-center p-6 text-muted space-y-2">
                  <Package className="w-10 h-10 mx-auto opacity-40" />
                  <p className="text-xs font-semibold text-secondary">No product photos added yet</p>
                  {editMode && (
                    <p className="text-[11px] text-muted">Click &ldquo;+ Upload Photos (WebP)&rdquo; above to add hardware images.</p>
                  )}
                </div>
              )}
            </div>

            {images.length > 0 && (images.length > 1 || editMode) && (
              <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                {images.map((imgUrl, idx) => {
                  const isPrimary = item.thumbnail === imgUrl || (!item.thumbnail && idx === 0);
                  return (
                    <div key={`${imgUrl}-${idx}`} className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() => setActivePhotoIdx(idx)}
                        className={`w-16 h-16 rounded-xl border overflow-hidden bg-white p-1 transition-all block ${
                          safePhotoIdx === idx
                            ? 'border-red-primary ring-2 ring-red-primary/25'
                            : 'border-hairline hover:border-strong opacity-85 hover:opacity-100'
                        }`}
                      >
                        <img src={imgUrl} alt={`View ${idx + 1}`} className="w-full h-full object-contain" />
                      </button>
                      {editMode && (
                        <div className="flex items-center justify-center gap-1 mt-1">
                          <button
                            type="button"
                            onClick={() => updateDraft((prev) => ({ ...prev, thumbnail: imgUrl }))}
                            className={`p-1 rounded border text-[9px] ${
                              isPrimary ? 'bg-red-light text-red-primary border-red-border' : 'bg-white text-muted border-hairline'
                            }`}
                            title="Set Primary Cover"
                          >
                            <Star className="w-2.5 h-2.5" />
                          </button>
                          {onRemoveImage && (
                            <button
                              type="button"
                              onClick={() => onRemoveImage(idx)}
                              className="p-1 rounded border bg-white text-red-500 border-hairline hover:border-red-border"
                              title="Move to Recycle Bin"
                            >
                              <Trash2 className="w-2.5 h-2.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Direct Benchmark Screenshots / Test Images (Replaces rigid benchmark text classes) */}
          {(benchmarkImages.length > 0 || editMode) && (
            <div className="p-4 sm:p-5 rounded-2xl bg-white border border-hairline shadow-clean-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs uppercase text-ink font-bold flex items-center space-x-1.5">
                  <Activity className="w-4 h-4 text-emerald-600" />
                  <span>Benchmark Screenshots &amp; Test Proofs ({benchmarkImages.length})</span>
                </span>

                {editMode && onUploadBenchmarkImages && (
                  <label className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>{uploadingBenchCount > 0 ? `Uploading (${uploadingBenchCount})...` : '+ Upload Benchmark Images'}</span>
                    <input
                      type="file"
                      multiple
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        onUploadBenchmarkImages(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>

              {benchmarkImages.length === 0 ? (
                <p className="text-xs text-muted bg-subtle p-3 rounded-xl border border-dashed border-hairline">
                  Optional: Upload FurMark, Cinebench, CrystalDiskInfo, or polling-rate screenshots directly. No manual editing needed.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {benchmarkImages.map((bUrl, idx) => (
                    <div key={`${bUrl}-${idx}`} className="relative group rounded-xl border border-hairline bg-subtle overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setLightboxUrl(bUrl)}
                        className="w-full h-28 block overflow-hidden"
                        title="Click to inspect full screenshot"
                      >
                        <img src={bUrl} alt={`Benchmark proof ${idx + 1}`} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                      </button>
                      {editMode && onRemoveBenchmarkImage && (
                        <button
                          type="button"
                          onClick={() => onRemoveBenchmarkImage(idx)}
                          className="absolute top-1.5 right-1.5 p-1 rounded-full bg-white/95 border border-hairline text-red-500 shadow-clean-xs"
                          title="Move benchmark image to Recycle Bin"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Wear-and-Tear Macro Photos */}
          {(macroPhotos.length > 0 || editMode) && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase text-ink font-bold flex items-center space-x-1.5">
                  <Layers className="w-4 h-4 text-red-primary" />
                  <span>Wear-and-Tear Macro Shots</span>
                </span>
                {editMode && activePhotoUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft((prev) => ({
                        ...prev,
                        macro_photos: [
                          ...(prev.macro_photos || []),
                          { zone: 'Inspect Zone', description: 'Close-up verified clean', url: activePhotoUrl }
                        ]
                      }))
                    }
                    className="text-xs font-semibold text-red-primary hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Current Photo as Macro
                  </button>
                )}
              </div>

              {macroPhotos.length === 0 ? (
                <div className="p-4 rounded-xl bg-white border border-dashed border-hairline text-xs text-muted text-center">
                  Optional: Tag macro close-up shots (e.g. PCIe pins, skates, keycaps) or leave empty.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {macroPhotos.map((macro, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-white border border-hairline shadow-clean-xs flex flex-col justify-between relative"
                    >
                      {editMode && (
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              macro_photos: (prev.macro_photos || []).filter((_, i) => i !== idx)
                            }))
                          }
                          className="absolute top-1.5 right-1.5 p-1 rounded-full bg-white/95 border border-hairline text-red-500 shadow-clean-xs z-10"
                          title="Remove macro shot"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                      <div className="w-full h-28 rounded-lg overflow-hidden bg-subtle mb-2 border border-hairline">
                        <img
                          src={macro.url}
                          alt={macro.zone}
                          onClick={() => !editMode && setLightboxUrl(macro.url)}
                          className={`w-full h-full object-cover ${!editMode ? 'cursor-pointer' : ''}`}
                        />
                      </div>
                      {editMode ? (
                        <div className="space-y-1">
                          <input
                            type="text"
                            value={macro.zone}
                            onChange={(e) =>
                              updateDraft((prev) => {
                                const copy = [...(prev.macro_photos || [])];
                                copy[idx] = { ...copy[idx], zone: e.target.value };
                                return { ...prev, macro_photos: copy };
                              })
                            }
                            placeholder="Zone label"
                            className="w-full px-2 py-1 rounded bg-subtle border border-hairline text-[11px] font-bold text-ink"
                          />
                          <input
                            type="text"
                            value={macro.description}
                            onChange={(e) =>
                              updateDraft((prev) => {
                                const copy = [...(prev.macro_photos || [])];
                                copy[idx] = { ...copy[idx], description: e.target.value };
                                return { ...prev, macro_photos: copy };
                              })
                            }
                            placeholder="Description"
                            className="w-full px-2 py-1 rounded bg-subtle border border-hairline text-[10px] text-secondary"
                          />
                        </div>
                      ) : (
                        <div>
                          <span className="text-[11px] font-bold text-ink block">{macro.zone}</span>
                          <p className="text-[10px] text-secondary mt-0.5 leading-snug line-clamp-2">{macro.description}</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

        </div>

        {/* ======================================================== */}
        {/* RIGHT COLUMN: Identity, Description, Pricing, Specs, Box */}
        {/* ======================================================== */}
        <div className="lg:col-span-5 space-y-5">

          {/* Identity, Brand Tags, Dynamic Category & Product Description */}
          <div className={editMode ? 'p-4 rounded-2xl bg-white border border-hairline shadow-clean-xs space-y-3' : 'space-y-2.5'}>
            {editMode ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <input
                      type="text"
                      list="hot-brand-suggestions"
                      value={item.brand || ''}
                      onChange={(e) => updateDraft((prev) => ({ ...prev, brand: e.target.value }))}
                      placeholder="Brand (suggestions from DB)"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-subtle border border-hairline text-xs font-mono font-semibold text-ink"
                    />
                    <datalist id="hot-brand-suggestions">
                      {dbBrands.map((b) => <option key={b} value={b} />)}
                    </datalist>
                  </div>

                  <div className="flex gap-1">
                    <select
                      value={item.category || 'GPU'}
                      onChange={(e) => updateDraft((prev) => ({ ...prev, category: e.target.value }))}
                      className="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-subtle border border-hairline text-xs font-semibold text-ink"
                    >
                      {dbCategories.length > 0 ? (
                        dbCategories.map((c) => <option key={c.slug} value={c.slug}>{c.label}</option>)
                      ) : (
                        <option value={item.category || 'GPU'}>{item.category || 'GPU'}</option>
                      )}
                    </select>
                    {onOpenNewCategoryModal && (
                      <button
                        type="button"
                        onClick={onOpenNewCategoryModal}
                        className="px-2 py-1.5 rounded-lg bg-red-light text-red-primary border border-red-border text-[10px] font-bold shrink-0"
                        title="Create permanent custom category"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {dbBrands.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {dbBrands.slice(0, 8).map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => updateDraft((prev) => ({ ...prev, brand: b }))}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                          String(item.brand).toLowerCase() === b.toLowerCase()
                            ? 'bg-red-light text-red-primary border-red-border'
                            : 'bg-subtle text-secondary border-hairline hover:text-ink'
                        }`}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                )}

                <input
                  type="text"
                  value={item.title || ''}
                  onChange={(e) => updateDraft((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="Product Title *"
                  className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline focus:border-red-primary text-lg sm:text-xl font-display font-extrabold text-ink focus:outline-none"
                />

                <textarea
                  rows={2}
                  value={item.description || ''}
                  onChange={(e) => updateDraft((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Product Description (features, usage history, highlights for buyers)..."
                  className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-xs text-ink focus:outline-none focus:border-red-primary"
                />

                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={item.condition_grade || 'PRISTINE'}
                    onChange={(e) => {
                      const found = CONDITION_GRADES.find((g) => g.value === e.target.value);
                      updateDraft((prev) => ({
                        ...prev,
                        condition_grade: e.target.value,
                        condition_label: found ? found.label : prev.condition_label
                      }));
                    }}
                    className="px-2 py-1.5 rounded-lg bg-subtle border border-hairline text-[11px] font-semibold text-ink"
                  >
                    {CONDITION_GRADES.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
                  </select>
                  <input
                    type="text"
                    value={item.serial_number || ''}
                    onChange={(e) => updateDraft((prev) => ({ ...prev, serial_number: e.target.value }))}
                    placeholder="Serial Number"
                    className="px-2.5 py-1.5 rounded-lg bg-subtle border border-hairline text-[11px] font-mono text-ink"
                  />
                  <input
                    type="text"
                    value={item.sku || ''}
                    onChange={(e) => updateDraft((prev) => ({ ...prev, sku: e.target.value }))}
                    placeholder="SKU Code"
                    className="px-2.5 py-1.5 rounded-lg bg-subtle border border-hairline text-[11px] font-mono text-ink"
                  />
                </div>
              </>
            ) : (
              <div>
                <div className="flex items-center space-x-3 mb-2">
                  <span className="text-xs font-mono uppercase text-muted tracking-wider font-semibold">
                    {item.brand} • {currentCatObj?.label || item.category}
                  </span>
                  <div className="px-2.5 py-0.5 rounded-full bg-subtle border border-hairline flex items-center space-x-1.5 shadow-clean-xs">
                    <span className={`w-2 h-2 rounded-full ${getConditionDot(item.condition_grade)}`} />
                    <span className="text-xs font-semibold text-ink">
                      {item.condition_label || item.condition_grade}
                    </span>
                  </div>
                </div>
                <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-ink leading-tight">
                  {item.title}
                </h1>
                {hasDescription && (
                  <p className="text-xs sm:text-sm text-secondary leading-relaxed mt-2.5">
                    {item.description}
                  </p>
                )}
                <span className="text-[11px] font-mono text-muted block mt-2">
                  Serial Number: <strong className="text-ink font-mono">{item.serial_number}</strong>
                </span>
              </div>
            )}
          </div>

          {/* Pricing Box */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-hairline shadow-clean-sm space-y-3">
            {editMode ? (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] font-mono text-muted uppercase block mb-1">Asking (₹)</label>
                    <input
                      type="number"
                      value={item.asking_price || ''}
                      onChange={(e) => updateDraft((prev) => ({ ...prev, asking_price: e.target.value }))}
                      placeholder="0"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-subtle border border-red-border text-sm font-display font-extrabold text-red-primary"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-mono text-muted uppercase block mb-1">MSRP (₹)</label>
                    <input
                      type="number"
                      value={item.original_msrp || ''}
                      onChange={(e) => updateDraft((prev) => ({ ...prev, original_msrp: e.target.value }))}
                      placeholder="0"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-subtle border border-hairline text-sm font-mono font-bold text-ink"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-mono text-amber-700 uppercase block mb-1">Min Floor (₹)</label>
                    <input
                      type="number"
                      value={item.min_price ?? ''}
                      onChange={(e) => updateDraft((prev) => ({ ...prev, min_price: e.target.value }))}
                      placeholder="0"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-sm font-mono font-bold text-amber-900"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-red-light border border-red-border text-red-primary font-mono font-bold">
                    -{discountPercent}% OFF MSRP
                  </span>
                  {originalMsrp > 0 && (
                    <div className="flex items-center gap-1">
                      {[0.75, 0.65].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              asking_price: Math.round((originalMsrp * m) / 500) * 500,
                              min_price: Math.round((originalMsrp * (m - 0.05)) / 500) * 500
                            }))
                          }
                          className="px-2 py-0.5 rounded bg-subtle border border-hairline text-[10px] font-mono text-ink hover:border-red-border"
                        >
                          {Math.round(m * 100)}%
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div>
                  <span className="text-[10px] font-mono text-muted uppercase block tracking-wider">Current Asking Price (INR)</span>
                  <div className="flex flex-wrap items-baseline space-x-2.5 sm:space-x-3 mt-1">
                    <span className="text-2xl sm:text-3xl font-display font-extrabold text-ink">
                      ₹{askingPrice.toLocaleString('en-IN')}
                    </span>
                    {originalMsrp > askingPrice && (
                      <span className="text-xs sm:text-sm font-mono text-muted line-through">
                        ₹{originalMsrp.toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>
                </div>
                <div className="sm:text-right">
                  {discountPercent > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-red-light border border-red-border text-red-primary text-xs font-bold font-mono inline-block">
                      -{discountPercent}% OFF
                    </span>
                  )}
                  <span className="text-[10px] text-muted font-medium block mt-1">Directly Negotiable via Chat</span>
                </div>
              </div>
            )}
          </div>

          {/* Core Hardware Specifications Matrix + Category Blueprints */}
          {(specEntries.length > 0 || editMode) && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs uppercase text-ink tracking-wider font-bold flex items-center space-x-1.5">
                  <Cpu className="w-4 h-4 text-red-primary" />
                  <span>Specifications ({specEntries.length})</span>
                </span>
                {editMode && (
                  <div className="flex items-center gap-2">
                    {onApplySpecBlueprint && currentCatObj?.spec_blueprint?.length > 0 && (
                      <button
                        type="button"
                        onClick={onApplySpecBlueprint}
                        className="text-[11px] font-semibold text-red-primary hover:underline flex items-center gap-1"
                      >
                        <Wand2 className="w-3 h-3" /> Load {item.category} Blueprint
                      </button>
                    )}
                    {specEntries.length > 0 && (
                      <button
                        type="button"
                        onClick={() => updateDraft((prev) => ({ ...prev, specs: {} }))}
                        className="text-[11px] font-semibold text-muted hover:text-red-600"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Quick Blueprint Field Pills in Edit Mode */}
              {editMode && availableBlueprintKeys.length > 0 && (
                <div className="flex flex-wrap gap-1.5 p-2.5 rounded-xl bg-white border border-hairline">
                  <span className="text-[10px] font-mono text-muted self-center mr-1">Blueprint fields:</span>
                  {availableBlueprintKeys.map((bpKey) => (
                    <button
                      key={bpKey}
                      type="button"
                      onClick={() =>
                        updateDraft((prev) => ({
                          ...prev,
                          specs: { ...(prev.specs || {}), [bpKey]: '' }
                        }))
                      }
                      className="px-2 py-0.5 rounded-md bg-subtle hover:bg-red-light border border-hairline hover:border-red-border text-[10px] font-mono text-ink"
                    >
                      + {bpKey.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 text-xs">
                {specEntries.map(([key, val]) => {
                  const displayVal = typeof val === 'object' && val !== null ? JSON.stringify(val) : String(val ?? '');
                  return (
                    <div key={key} className="p-2.5 rounded-xl bg-white border border-hairline shadow-clean-xs min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] text-muted uppercase font-mono block truncate">
                          {key.replace(/_/g, ' ')}
                        </span>
                        {editMode && (
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft((prev) => {
                                const copy = { ...(prev.specs || {}) };
                                delete copy[key];
                                return { ...prev, specs: copy };
                              })
                            }
                            className="text-muted hover:text-red-600 shrink-0"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      {editMode ? (
                        <input
                          type="text"
                          value={displayVal}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              specs: { ...(prev.specs || {}), [key]: e.target.value }
                            }))
                          }
                          placeholder={`Enter ${key.replace(/_/g, ' ')}`}
                          className="w-full mt-1 px-2 py-1 rounded bg-subtle border border-hairline text-ink font-bold text-xs"
                        />
                      ) : (
                        <span className="text-ink font-bold block truncate mt-0.5" title={displayVal}>{displayVal}</span>
                      )}
                    </div>
                  );
                })}
              </div>

              {editMode && (
                <div className="flex gap-1.5 pt-1">
                  <input
                    type="text"
                    value={inlineSpecKey}
                    onChange={(e) => setInlineSpecKey(e.target.value)}
                    placeholder="Custom spec key"
                    className="w-1/3 px-2.5 py-1.5 rounded-lg bg-white border border-hairline text-[11px] font-mono"
                  />
                  <input
                    type="text"
                    value={inlineSpecVal}
                    onChange={(e) => setInlineSpecVal(e.target.value)}
                    placeholder="Value"
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-white border border-hairline text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!inlineSpecKey.trim()) return;
                      const k = inlineSpecKey.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
                      updateDraft((prev) => ({ ...prev, specs: { ...(prev.specs || {}), [k]: inlineSpecVal.trim() } }));
                      setInlineSpecKey('');
                      setInlineSpecVal('');
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-ink text-white text-[11px] font-semibold shrink-0"
                  >
                    + Add
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Bill, Retail Box, Warranty & Connectors Card */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-hairline shadow-clean-sm space-y-3.5">
            <div className="flex items-center justify-between pb-2.5 border-b border-hairline">
              <div className="flex items-center gap-2">
                <Box className="w-4 h-4 text-red-primary shrink-0" />
                <h3 className="text-xs uppercase font-bold text-ink tracking-wider">Bill, Retail Box &amp; Connectors</h3>
              </div>
              {editMode && onGenerateBoxTemplate && (
                <button
                  type="button"
                  onClick={onGenerateBoxTemplate}
                  className="text-[11px] font-semibold text-red-primary hover:underline flex items-center gap-1"
                >
                  <Wand2 className="w-3 h-3" /> Load Box Items
                </button>
              )}
            </div>

            {editMode ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={item.bill_type || 'NONE'}
                  onChange={(e) => updateDraft((prev) => ({ ...prev, bill_type: e.target.value }))}
                  className="px-2.5 py-1.5 rounded-lg bg-subtle border border-hairline text-xs font-semibold text-ink"
                >
                  <option value="ORIGINAL_PHYSICAL">Original Physical Bill</option>
                  <option value="DIGITAL_PDF">Digital PDF Invoice</option>
                  <option value="NONE">No Original Bill</option>
                </select>
                <select
                  value={item.packaging_type || 'CUSTOM_ANTISTATIC_PACK'}
                  onChange={(e) => updateDraft((prev) => ({ ...prev, packaging_type: e.target.value }))}
                  className="px-2.5 py-1.5 rounded-lg bg-subtle border border-hairline text-xs font-semibold text-ink"
                >
                  <option value="ORIGINAL_BOX_COMPLETE">Original Retail Box (Complete)</option>
                  <option value="ORIGINAL_BOX_ONLY">Original Box Only</option>
                  <option value="CUSTOM_ANTISTATIC_PACK">Anti-Static Safe Pack (No Box)</option>
                </select>
                <input
                  type="text"
                  value={warrantyInfo}
                  onChange={(e) => updateDraft((prev) => ({ ...prev, warranty_info: e.target.value }))}
                  placeholder="Warranty note (e.g. Brand Warranty till 2027, or leave blank)"
                  className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-subtle border border-hairline text-xs text-ink"
                />
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <span className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 ${billMeta.badge}`}>
                  <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
                  {billMeta.label}
                </span>
                <span className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 ${packMeta.badge}`}>
                  <Package className="w-3.5 h-3.5 shrink-0" />
                  {packMeta.label}
                </span>
                {warrantyInfo && (
                  <span className="px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 text-[11px] font-semibold inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    {warrantyInfo}
                  </span>
                )}
              </div>
            )}

            {packageChecklist.length > 0 ? (
              <div className="space-y-1.5 pt-1">
                {packageChecklist.map((entry, idx) => {
                  const st = entry.status || 'INCLUDED_ORIGINAL';
                  const isMissing = st === 'MISSING';
                  const isAftermarket = st === 'INCLUDED_AFTERMARKET';
                  return (
                    <div
                      key={idx}
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs ${
                        isMissing ? 'bg-subtle/70 border-hairline text-muted' : 'bg-emerald-50/40 border-emerald-200/70 text-ink'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isMissing ? (
                          <XCircle className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        )}
                        <span className={`truncate ${!editMode && isMissing ? 'line-through' : 'font-medium'}`}>
                          {entry.name}
                        </span>
                      </div>

                      {editMode ? (
                        <div className="flex items-center gap-1 shrink-0">
                          {[
                            { id: 'INCLUDED_ORIGINAL', label: 'Orig', cls: 'bg-emerald-600 text-white' },
                            { id: 'INCLUDED_AFTERMARKET', label: 'After', cls: 'bg-blue-600 text-white' },
                            { id: 'MISSING', label: 'Miss', cls: 'bg-zinc-600 text-white' }
                          ].map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                updateDraft((prev) => {
                                  const next = [...(prev.package_checklist || [])];
                                  next[idx] = { ...next[idx], status: opt.id };
                                  return { ...prev, package_checklist: next };
                                })
                              }
                              className={`px-1.5 py-0.5 rounded text-[9px] font-semibold border ${
                                st === opt.id ? `${opt.cls} border-transparent` : 'bg-white text-secondary border-hairline'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft((prev) => ({
                                ...prev,
                                package_checklist: (prev.package_checklist || []).filter((_, i) => i !== idx)
                              }))
                            }
                            className="p-0.5 text-muted hover:text-red-600"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <span
                          className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded shrink-0 ${
                            isMissing ? 'bg-zinc-200 text-zinc-600' : isAftermarket ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {isMissing ? 'Missing' : isAftermarket ? 'Aftermarket' : 'Original'}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              !editMode && accessoriesIncluded.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {accessoriesIncluded.map((acc, i) => (
                    <div key={i} className="flex items-center space-x-2 text-xs text-secondary">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                      <span>{acc}</span>
                    </div>
                  ))}
                </div>
              )
            )}

            {editMode && (
              <div className="flex gap-1.5 pt-1">
                <select
                  value={inlineBoxCat}
                  onChange={(e) => setInlineBoxCat(e.target.value)}
                  className="px-2 py-1.5 rounded-lg bg-subtle border border-hairline text-[11px] font-semibold text-ink"
                >
                  {BOX_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <input
                  type="text"
                  value={inlineBoxName}
                  onChange={(e) => setInlineBoxName(e.target.value)}
                  placeholder="Add connector, bracket, cable, casing..."
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-subtle border border-hairline text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!inlineBoxName.trim()) return;
                    updateDraft((prev) => ({
                      ...prev,
                      package_checklist: [
                        ...(prev.package_checklist || []),
                        { name: inlineBoxName.trim(), category: inlineBoxCat, status: 'INCLUDED_ORIGINAL', note: '' }
                      ]
                    }));
                    setInlineBoxName('');
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-ink text-white text-[11px] font-semibold shrink-0"
                >
                  + Add
                </button>
              </div>
            )}
          </div>

          {/* Physical Condition Notes Card (No hardcoded fake benchmark metrics!) */}
          {(hasWearNotes || editMode) && (
            <div className="p-4 sm:p-5 rounded-2xl bg-white border border-hairline shadow-clean-sm space-y-2.5">
              <div className="flex items-center space-x-2 pb-2 border-b border-hairline">
                <Activity className="w-4 h-4 text-red-primary shrink-0" />
                <h3 className="text-xs uppercase font-bold text-ink tracking-wider">Physical Inspection &amp; Wear Notes</h3>
              </div>

              {editMode ? (
                <textarea
                  rows={2}
                  value={item.wear_notes || ''}
                  onChange={(e) => updateDraft((prev) => ({ ...prev, wear_notes: e.target.value }))}
                  placeholder="Optional cosmetic or physical condition notes (leave blank if N/A)..."
                  className="w-full text-xs text-ink bg-subtle p-2.5 rounded-xl border border-hairline focus:border-red-primary focus:outline-none"
                />
              ) : (
                <p className="text-xs text-secondary leading-relaxed bg-subtle p-3 rounded-xl border border-hairline">
                  {item.wear_notes}
                </p>
              )}
            </div>
          )}

          {/* Desktop Persistent CTA */}
          {!editMode && (
            <div className="hidden lg:block pt-2">
              <div className="flex items-center gap-2.5">
                {isCurrentUserBuyer ? (
                  <Link
                    to="/orders"
                    className="flex-1 py-3.5 rounded-xl font-display font-bold uppercase tracking-wider text-xs transition-all flex items-center justify-center space-x-2 bg-emerald-600 hover:bg-emerald-700 text-white shadow-clean-sm"
                  >
                    <Receipt className="w-4 h-4" />
                    <span>View Order Receipt in My Orders</span>
                  </Link>
                ) : (
                  <button
                    disabled={!canNegotiate}
                    onClick={() => openNegotiation(item.id)}
                    className={`flex-1 py-3.5 rounded-xl font-display font-bold uppercase tracking-wider text-xs transition-all flex items-center justify-center space-x-2 shadow-clean-sm ${
                      !canNegotiate
                        ? 'bg-zinc-200 text-muted cursor-not-allowed border border-hairline'
                        : 'btn-red text-white'
                    }`}
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>{isSold ? 'Unit Sold Out' : isUnavailable ? 'Hardware Unavailable' : 'Open Negotiation Room'}</span>
                  </button>
                )}

                <button
                  onClick={() => toggleWishlist(item.id)}
                  className={`p-3.5 rounded-xl border flex items-center justify-center shrink-0 transition-all ${
                    isWishlisted(item.id)
                      ? 'bg-red-light text-red-primary border-red-border shadow-clean-xs'
                      : 'bg-white text-secondary hover:text-ink border-hairline hover:border-red-border'
                  }`}
                  title={isWishlisted(item.id) ? 'Saved in Wishlist' : 'Add to Wishlist'}
                >
                  <Bookmark className={`w-4 h-4 ${isWishlisted(item.id) ? 'fill-red-primary text-red-primary' : ''}`} />
                </button>
              </div>
              <span className="text-[10px] text-muted text-center block mt-2">
                Direct live channel with HighonTek Desk • Real-time counter-offers in ₹
              </span>
            </div>
          )}

        </div>

      </div>

      {/* Mobile Sticky Bottom CTA Bar */}
      {!editMode && (
        <div className="lg:hidden fixed bottom-[58px] md:bottom-0 left-0 right-0 z-30 p-3 sm:p-4 bg-white/95 border-t border-hairline backdrop-blur-md flex items-center justify-between gap-2 shadow-clean-xl">
          <div className="min-w-0">
            <span className="text-[10px] font-mono text-muted uppercase block">Asking Price</span>
            <span className="text-lg sm:text-xl font-display font-extrabold text-ink truncate block">
              ₹{askingPrice.toLocaleString('en-IN')}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => toggleWishlist(item.id)}
              className={`p-2.5 rounded-xl border flex items-center justify-center ${
                isWishlisted(item.id) ? 'bg-red-light text-red-primary border-red-border' : 'bg-subtle text-secondary border-hairline'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isWishlisted(item.id) ? 'fill-red-primary text-red-primary' : ''}`} />
            </button>

            {isCurrentUserBuyer ? (
              <Link
                to="/orders"
                className="py-2.5 px-4 rounded-xl font-display font-bold text-xs uppercase tracking-wider bg-emerald-600 text-white shadow-clean-sm flex items-center gap-1.5"
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>My Orders</span>
              </Link>
            ) : (
              <button
                disabled={!canNegotiate}
                onClick={() => openNegotiation(item.id)}
                className={`py-2.5 px-5 rounded-xl font-display font-bold text-xs uppercase tracking-wider ${
                  !canNegotiate ? 'bg-zinc-200 text-muted cursor-not-allowed' : 'btn-red text-white shadow-clean-sm'
                }`}
              >
                {isSold ? 'Sold' : isUnavailable ? 'Unavailable' : 'Negotiate & Buy'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Lightbox Modal for Enlarged Benchmark / Macro Screenshots */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 bg-ink/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white text-ink shadow-clean-md"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Enlarged proof"
            className="max-w-full max-h-[88vh] rounded-2xl object-contain shadow-clean-xl bg-white p-2"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

    </div>
  );
}
