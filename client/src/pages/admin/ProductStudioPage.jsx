import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Sparkles,
  Link2,
  ClipboardPaste,
  Upload,
  Crop,
  Trash2,
  Star,
  ArrowUp,
  ArrowDown,
  Layers,
  Plus,
  CheckCircle2,
  XCircle,
  Save,
  Rocket,
  Eye,
  SlidersHorizontal,
  Monitor,
  Smartphone,
  Cpu,
  Box,
  FileCheck2,
  Activity,
  Copy,
  X,
  AlertCircle,
  Wand2,
  RotateCcw,
  FileText,
  FileJson,
  Download,
  FolderPlus,
  Image as ImageIcon
} from 'lucide-react';
import ProductDetailPage from '../../components/ProductDetailPage';
import ImageEditorModal from '../../components/admin/ImageEditorModal';
import { optimizeAndUploadImage, formatBytes } from '../../utils/imageProcessor';
import { useApp } from '../../context/AppContext';
import { sound } from '../../utils/audio';

const MASTER_MD_TEMPLATE = `# NVIDIA GeForce RTX 4080 Super Founders Edition 16GB

- **Brand:** NVIDIA
- **Category:** GPU
- **SKU:** HOT-4080S-01
- **Serial:** SN-4080S-99812
- **Condition:** PRISTINE
- **Condition Label:** Pristine / Mint (Grade A+)
- **Stress Test Badge:** FurMark 4K & 3DMark TimeSpy Passed (71°C Max)
- **MSRP:** 105000
- **Asking Price:** 84999
- **Min Price:** 78000
- **Bill Type:** ORIGINAL
- **Packaging Type:** ORIGINAL_BOX
- **Warranty:** 18 Months Brand Warranty Remaining (RPTech India)

## Description
Flagship NVIDIA Ada Lovelace 16GB GDDR6X graphics card pulled from a single-owner smoke-free workstation. Clean heatsink fins, zero coil whine, verified stable at factory boost clocks.

## Wear Notes
Faint mounting screw mark on PCIe bracket; aluminum shroud and backplate are spotless.

## Product Photos
- ![Front Shroud](https://images.unsplash.com/photo-1591488320449-011701bb6704?w=1200&q=80)
- https://images.unsplash.com/photo-1587202372775-e229f172b9d7?w=1200&q=80

## Benchmark Screenshots
- https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=1200&q=80

## Package Checklist
- [x] GPU Hardware Unit
- [x] Original Retail Box & Anti-Static Bag
- [x] 16-pin (12VHPWR) to 3x 8-pin PCIe Adapter
- [x] Original GST Purchase Invoice
- [ ] Anti-Sag Support Bracket

## Specifications
| Attribute | Value |
| :--- | :--- |
| Chipset / Architecture | Ada Lovelace (AD103) |
| Memory Capacity | 16GB GDDR6X |
| Memory Bus | 256-bit |
| Boost Clock | 2550 MHz |
| Power Connector | 1x 16-pin (12VHPWR) |
| Recommended PSU | 750W+ |
`;

const CONDITION_GRADES = [
  { value: 'PRISTINE', label: 'Pristine [A+]' },
  { value: 'NEAR_MINT', label: 'Near Mint [A]' },
  { value: 'LIGHT_WEAR', label: 'Light Wear [B+]' },
  { value: 'BATTLE_TESTED', label: 'Battle Tested [B]' }
];
const BOX_CATEGORIES = ['CONNECTOR', 'CABLE', 'TOOL_CASING', 'ACCESSORY', 'DOCUMENTATION'];

const createDefaultDraft = () => ({
  id: '',
  sku: `HOT-${Math.floor(1000 + Math.random() * 9000)}`,
  title: '',
  brand: '',
  category: 'GPU',
  description: '',
  condition_grade: 'PRISTINE',
  condition_label: 'Pristine [A+]',
  asking_price: '',
  min_price: '',
  original_msrp: '',
  status: 'STAGED',
  batch_group: `Batch ${new Date().toISOString().slice(0, 10)}`,
  serial_number: `HOT-SN-${Math.floor(100000 + Math.random() * 900000)}`,
  thumbnail: '',
  images: [],
  macro_photos: [],
  benchmark_images: [],
  wear_notes: '',
  bill_type: 'NONE',
  warranty_info: '',
  packaging_type: 'CUSTOM_ANTISTATIC_PACK',
  package_checklist: [],
  specs: {}
});

export default function ProductStudioPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const cloneFromId = searchParams.get('clone');
  const queueParam = searchParams.get('queue') === '1';
  const navigate = useNavigate();
  const { fetchItems, fetchStats, fetchMetadata, categories: dbCategories = [], brands: dbBrands = [] } = useApp();

  const isEdit = Boolean(id);
  const [draft, setDraft] = useState(createDefaultDraft);
  const [loading, setLoading] = useState(Boolean(id || cloneFromId));
  const [saving, setSaving] = useState(false);

  // Batch Import Queue State (when launched via Workbench "Import Multiple")
  const [importQueue, setImportQueue] = useState([]);
  const [queueIndex, setQueueIndex] = useState(0);

  // Dual Mode State: 'SIMPLE' | 'INTERACTIVE'
  const [editorMode, setEditorMode] = useState('SIMPLE');
  const [previewViewport, setPreviewViewport] = useState('DESKTOP');
  const [showInteractiveAutofill, setShowInteractiveAutofill] = useState(false);

  // Import / Autofill States ('MARKDOWN_IMPORT' | 'JSON_IMPORT' | 'SMART_PASTE' | 'URL' | 'GEMINI')
  const [autofillTab, setAutofillTab] = useState('MARKDOWN_IMPORT');
  const [autofillQuery, setAutofillQuery] = useState('');
  const [autofillUrl, setAutofillUrl] = useState('');
  const [autofillRawText, setAutofillRawText] = useState('');
  const [mdText, setMdText] = useState('');
  const [jsonText, setJsonText] = useState('');
  const [replaceExistingOnAutofill, setReplaceExistingOnAutofill] = useState(true);
  const [autofillLoading, setAutofillLoading] = useState(false);
  const [autofillError, setAutofillError] = useState(null);
  const [variantChoices, setVariantChoices] = useState([]);
  const [suggestedOgImage, setSuggestedOgImage] = useState('');

  // Media Upload & Image Editor Modal
  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadingBenchCount, setUploadingBenchCount] = useState(0);
  const [externalImgInput, setExternalImgInput] = useState('');
  const [editorModalState, setEditorModalState] = useState({ open: false, imageUrl: '', index: -1 });

  // Permanent New Category Creator Modal
  const [newCatOpen, setNewCatOpen] = useState(false);
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatGroup, setNewCatGroup] = useState('DESKTOP_PERIPHERAL');
  const [newCatSpecsText, setNewCatSpecsText] = useState('');
  const [newCatBoxText, setNewCatBoxText] = useState('');
  const [savingCat, setSavingCat] = useState(false);

  // Custom key/value inputs for Simple Editor
  const [newSpecKey, setNewSpecKey] = useState('');
  const [newSpecVal, setNewSpecVal] = useState('');
  const [newBoxItemName, setNewBoxItemName] = useState('');
  const [newBoxItemCat, setNewBoxItemCat] = useState('CONNECTOR');

  const [toast, setToast] = useState(null);

  const showToast = (msg, isError = false) => {
    setToast({ msg, isError });
    setTimeout(() => setToast(null), 4000);
  };

  const parseJsonSafe = (val, fallback) => {
    if (val === null || val === undefined) return fallback;
    if (typeof val === 'object') return val;
    if (typeof val === 'string') {
      try {
        const parsed = JSON.parse(val);
        return parsed ?? fallback;
      } catch {
        return fallback;
      }
    }
    return fallback;
  };

  useEffect(() => {
    fetchMetadata?.();
  }, [fetchMetadata]);

  useEffect(() => {
    const sourceId = id || cloneFromId;
    if (!sourceId) return;

    setLoading(true);
    fetch(`/api/admin/items/${sourceId}`)
      .then((res) => {
        if (!res.ok) throw new Error('Product not found');
        return res.json();
      })
      .then((raw) => {
        const imgs = parseJsonSafe(raw.images, []);
        const normImages = Array.isArray(imgs) && imgs.length > 0 ? imgs : raw.thumbnail ? [raw.thumbnail] : [];
        const macros = parseJsonSafe(raw.macro_photos, []);
        const benchImgs = parseJsonSafe(raw.benchmark_images, []);
        const specs = parseJsonSafe(raw.specs, {});
        let checklist = parseJsonSafe(raw.package_checklist, null);

        if (!Array.isArray(checklist) || checklist.length === 0) {
          const legacyAcc = parseJsonSafe(raw.accessories_included, []);
          checklist = Array.isArray(legacyAcc)
            ? legacyAcc.map((name) => ({
                name: String(name),
                category: 'ACCESSORY',
                status: 'INCLUDED_ORIGINAL',
                note: ''
              }))
            : [];
        }

        setDraft({
          id: isEdit ? raw.id : '',
          sku: isEdit ? raw.sku : `${raw.sku}-CLONE-${Math.floor(100 + Math.random() * 899)}`,
          title: isEdit ? raw.title : `${raw.title} (Unit #2)`,
          brand: raw.brand || '',
          category: raw.category || 'GPU',
          description: raw.description || '',
          condition_grade: raw.condition_grade || 'PRISTINE',
          condition_label: raw.condition_label || 'Pristine [A+]',
          asking_price: raw.asking_price ?? '',
          min_price: raw.min_price ?? '',
          original_msrp: raw.original_msrp ?? '',
          status: isEdit ? raw.status : 'STAGED',
          batch_group: raw.batch_group || '',
          serial_number: isEdit ? raw.serial_number : `HOT-SN-${Math.floor(100000 + Math.random() * 900000)}`,
          thumbnail: raw.thumbnail || normImages[0] || '',
          images: normImages,
          macro_photos: Array.isArray(macros) ? macros : [],
          benchmark_images: Array.isArray(benchImgs) ? benchImgs.filter(Boolean) : [],
          wear_notes: raw.wear_notes || '',
          bill_type: raw.bill_type || 'NONE',
          warranty_info: raw.warranty_info || '',
          packaging_type: raw.packaging_type || 'CUSTOM_ANTISTATIC_PACK',
          package_checklist: checklist,
          specs: typeof specs === 'object' && !Array.isArray(specs) ? specs : {}
        });
      })
      .catch((err) => showToast(err.message || 'Failed to load item', true))
      .finally(() => setLoading(false));
  }, [id, cloneFromId, isEdit]);

  const currentCatObj = useMemo(
    () => dbCategories.find((c) => String(c.slug).toUpperCase() === String(draft.category || '').toUpperCase()),
    [dbCategories, draft.category]
  );

  // Matching brand suggestions filtered by current input
  const suggestedBrands = useMemo(() => {
    const typed = (draft.brand || '').trim().toLowerCase();
    if (!typed) return dbBrands.slice(0, 10);
    const matching = dbBrands.filter((b) => b.toLowerCase().includes(typed));
    return matching.length > 0 ? matching.slice(0, 10) : dbBrands.slice(0, 8);
  }, [dbBrands, draft.brand]);

  const previewItem = useMemo(() => {
    const includedSummary = (draft.package_checklist || [])
      .filter((c) => c.status !== 'MISSING')
      .map((c) => c.name);
    return {
      ...draft,
      asking_price: draft.asking_price === '' ? 0 : Number(draft.asking_price),
      min_price: draft.min_price === '' ? null : Number(draft.min_price),
      original_msrp: draft.original_msrp === '' ? 0 : Number(draft.original_msrp),
      thumbnail: draft.thumbnail || draft.images[0] || '',
      images: draft.images,
      accessories_included: includedSummary
    };
  }, [draft]);

  // Apply category spec blueprint cleanly without wiping filled values
  const handleApplySpecBlueprint = (categorySlug = draft.category) => {
    const cat = dbCategories.find((c) => String(c.slug).toUpperCase() === String(categorySlug || '').toUpperCase());
    const bpKeys = cat?.spec_blueprint || [];
    if (bpKeys.length === 0) {
      showToast(`No preset blueprint specs defined for ${categorySlug}. You can add custom specs below.`);
      return;
    }
    setDraft((prev) => {
      const nextSpecs = { ...(prev.specs || {}) };
      bpKeys.forEach((k) => {
        if (!(k in nextSpecs)) nextSpecs[k] = '';
      });
      return { ...prev, specs: nextSpecs };
    });
    showToast(`Loaded ${bpKeys.length} blueprint fields for ${cat?.label || categorySlug}.`);
  };

  const handleCategoryChange = (nextCat) => {
    setDraft((prev) => {
      const next = { ...prev, category: nextCat };
      // If specs currently has zero filled values (all blank/empty), auto-swap blueprint keys cleanly!
      const filledEntries = Object.entries(prev.specs || {}).filter(([, v]) => String(v || '').trim() !== '');
      if (filledEntries.length === 0) {
        const cat = dbCategories.find((c) => String(c.slug).toUpperCase() === String(nextCat || '').toUpperCase());
        const bp = {};
        (cat?.spec_blueprint || []).forEach((k) => {
          bp[k] = '';
        });
        next.specs = bp;
      }
      return next;
    });
  };

  const handleCreatePermanentCategory = async (e) => {
    e.preventDefault();
    if (!newCatLabel.trim()) return;
    setSavingCat(true);
    try {
      const specList = newCatSpecsText
        .split(',')
        .map((s) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$|__/g, ''))
        .filter(Boolean);
      const boxList = newCatBoxText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((name) => ({ name, category: 'ACCESSORY' }));

      const res = await fetch('/api/admin/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: newCatLabel.trim(),
          group_name: newCatGroup,
          spec_blueprint: specList,
          box_blueprint: boxList
        })
      });
      if (!res.ok) throw new Error(await res.text());
      const created = await res.json();
      await fetchMetadata?.();

      const bpSpecs = {};
      (created.spec_blueprint || []).forEach((k) => {
        bpSpecs[k] = '';
      });

      setDraft((prev) => ({
        ...prev,
        category: created.slug,
        specs: Object.values(prev.specs || {}).some((v) => String(v || '').trim() !== '') ? prev.specs : bpSpecs
      }));

      setNewCatOpen(false);
      setNewCatLabel('');
      setNewCatSpecsText('');
      setNewCatBoxText('');
      sound.playSuccessChime();
      showToast(`Created permanent category "${created.label}" (${created.slug})!`);
    } catch (err) {
      showToast(err.message || 'Failed to save category', true);
    } finally {
      setSavingCat(false);
    }
  };

  const applyAutofillResult = (data, mode) => {
    const incomingSpecs = data.specs && typeof data.specs === 'object' ? data.specs : {};
    const incomingBox = Array.isArray(data.fresh_box_items)
      ? data.fresh_box_items.map((item) => ({
          name: item.name,
          category: BOX_CATEGORIES.includes(item.category) ? item.category : 'ACCESSORY',
          status: item.present === false ? 'MISSING' : (item.status || 'INCLUDED_ORIGINAL'),
          note: item.note || ''
        }))
      : null;
    const incomingImgs = Array.isArray(data.images) ? data.images.filter(Boolean) : [];
    const incomingBench = Array.isArray(data.benchmark_images) ? data.benchmark_images.filter(Boolean) : [];
    const incomingMacros = Array.isArray(data.macro_photos) ? data.macro_photos.filter(Boolean) : [];

    if (mode === 'CATEGORY_TEMPLATE') {
      setDraft((prev) => ({
        ...prev,
        package_checklist: incomingBox && incomingBox.length > 0 ? incomingBox : prev.package_checklist
      }));
      return;
    }

    setDraft((prev) => {
      const thumb = data.thumbnail || incomingImgs[0] || prev.thumbnail;
      if (replaceExistingOnAutofill) {
        return {
          ...prev,
          title: data.title !== undefined && data.title !== '' ? data.title : prev.title,
          brand: data.brand !== undefined ? data.brand : prev.brand,
          category: data.category || prev.category,
          sku: data.sku || prev.sku,
          serial_number: data.serial_number || prev.serial_number,
          condition_grade: data.condition_grade || prev.condition_grade,
          condition_label: data.condition_label || prev.condition_label,
          bill_type: data.bill_type || prev.bill_type,
          packaging_type: data.packaging_type || prev.packaging_type,
          warranty_info: data.warranty_info || prev.warranty_info,
          description: data.description !== undefined ? data.description : prev.description,
          wear_notes: data.wear_notes || prev.wear_notes,
          original_msrp: data.estimated_msrp_inr != null ? data.estimated_msrp_inr : prev.original_msrp,
          asking_price: data.asking_price != null ? data.asking_price : prev.asking_price,
          min_price: data.min_price != null ? data.min_price : prev.min_price,
          specs: incomingSpecs,
          images: incomingImgs.length > 0 ? incomingImgs : prev.images,
          thumbnail: thumb,
          benchmark_images: incomingBench.length > 0 ? incomingBench : prev.benchmark_images,
          macro_photos: incomingMacros.length > 0 ? incomingMacros : prev.macro_photos,
          package_checklist: incomingBox || []
        };
      }

      const mergedImgs = incomingImgs.length > 0 ? Array.from(new Set([...prev.images, ...incomingImgs])) : prev.images;
      return {
        ...prev,
        title: prev.title || data.title || '',
        brand: prev.brand || data.brand || '',
        category: data.category || prev.category,
        sku: prev.sku || data.sku || '',
        serial_number: prev.serial_number || data.serial_number || '',
        description: prev.description || data.description || '',
        wear_notes: prev.wear_notes || data.wear_notes || '',
        warranty_info: prev.warranty_info || data.warranty_info || '',
        original_msrp: prev.original_msrp || data.estimated_msrp_inr || '',
        asking_price: prev.asking_price || data.asking_price || '',
        min_price: prev.min_price || data.min_price || '',
        specs: { ...prev.specs, ...incomingSpecs },
        images: mergedImgs,
        thumbnail: prev.thumbnail || mergedImgs[0] || '',
        benchmark_images: Array.from(new Set([...(prev.benchmark_images || []), ...incomingBench])),
        macro_photos: Array.from(new Set([...(prev.macro_photos || []), ...incomingMacros])),
        package_checklist:
          incomingBox && incomingBox.length > 0 && prev.package_checklist.length === 0
            ? incomingBox
            : prev.package_checklist
      };
    });

    if (data.og_image) setSuggestedOgImage(data.og_image);
    setVariantChoices(Array.isArray(data.variants) ? data.variants : []);
  };

  const handleRunAutofill = async (modeOverride = null, selectedVariantTitle = '', rawOverride = null) => {
    const mode = modeOverride || autofillTab;
    setAutofillLoading(true);
    setAutofillError(null);
    sound.playMechanicalClick();

    const rawTextPayload =
      rawOverride !== null
        ? rawOverride
        : mode === 'MARKDOWN_IMPORT'
        ? mdText
        : mode === 'JSON_IMPORT'
        ? jsonText
        : autofillRawText;

    try {
      const res = await fetch('/api/admin/items/autofill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          query: mode === 'SMART_PASTE' ? autofillQuery : (autofillQuery || draft.title),
          url: autofillUrl,
          rawText: rawTextPayload,
          categoryHint: mode === 'CATEGORY_TEMPLATE' ? draft.category : '',
          selectedVariant: selectedVariantTitle
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || 'Import/Auto-fill request failed');

      applyAutofillResult(data, mode);

      if (data.warning) {
        setAutofillError(data.warning);
      } else if (selectedVariantTitle) {
        setVariantChoices([]);
        showToast(`Loaded specs for "${selectedVariantTitle}"`);
      } else if (data.variants && data.variants.length > 0 && mode === 'MARKDOWN_IMPORT') {
        showToast(`Imported .md (${Object.keys(data.specs || {}).length} specs). Pick a variant price below if needed!`);
      } else if (data.variants && data.variants.length > 0) {
        showToast(`Found ${data.variants.length} variants — select the matching one.`);
      } else if (mode === 'CATEGORY_TEMPLATE') {
        showToast(`Loaded ${draft.category} retail box checklist.`);
      } else {
        showToast(`Populated ${Object.keys(data.specs || {}).length} specs cleanly.`);
      }
    } catch (err) {
      setAutofillError(err.message);
    } finally {
      setAutofillLoading(false);
    }
  };

  const handleMdFileUpload = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      setMdText(content);
      handleRunAutofill('MARKDOWN_IMPORT', '', content);
    };
    reader.readAsText(file);
  };

  const handleJsonFileUpload = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      setJsonText(content);
      handleRunAutofill('JSON_IMPORT', '', content);
    };
    reader.readAsText(file);
  };

  const downloadMasterMdTemplate = () => {
    const blob = new Blob([MASTER_MD_TEMPLATE], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'MASTER_PRODUCT_TEMPLATE.md';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded MASTER_PRODUCT_TEMPLATE.md layout!');
  };

  const loadQueueEntry = (queueArr, idx) => {
    const item = queueArr[idx];
    if (!item) return;
    setDraft(createDefaultDraft());
    setAutofillTab(item.mode);
    if (item.mode === 'JSON_IMPORT') setJsonText(item.rawText);
    else setMdText(item.rawText);
    handleRunAutofill(item.mode, '', item.rawText);
  };

  useEffect(() => {
    if (!queueParam || isEdit) return;
    try {
      const raw = sessionStorage.getItem('hot_studio_import_queue');
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        setImportQueue(parsed);
        setQueueIndex(0);
        loadQueueEntry(parsed, 0);
      }
    } catch {
      // ignore invalid session queue
    }
  }, [queueParam, isEdit]);

  // Product Gallery Photos Upload
  const handleFilesSelected = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;

    setUploadingCount((c) => c + files.length);
    const uploadedUrls = [];

    for (const file of files) {
      try {
        const asset = await optimizeAndUploadImage(file, {
          itemId: draft.id || draft.sku || 'staging',
          filename: file.name
        });
        uploadedUrls.push(asset.url);
      } catch (err) {
        showToast(`Upload failed for ${file.name}: ${err.message}`, true);
      } finally {
        setUploadingCount((c) => Math.max(0, c - 1));
      }
    }

    if (uploadedUrls.length > 0) {
      setDraft((prev) => {
        const merged = [...prev.images, ...uploadedUrls];
        return {
          ...prev,
          images: merged,
          thumbnail: prev.thumbnail || merged[0]
        };
      });
      showToast(`Uploaded ${uploadedUrls.length} product photo(s).`);
    }
  };

  // Direct Benchmark Screenshot Upload (no editor modal required!)
  const handleBenchmarkFilesSelected = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;

    setUploadingBenchCount((c) => c + files.length);
    const uploadedUrls = [];

    for (const file of files) {
      try {
        const asset = await optimizeAndUploadImage(file, {
          itemId: draft.id || draft.sku || 'staging_bench',
          filename: `bench_${file.name}`
        });
        uploadedUrls.push(asset.url);
      } catch (err) {
        showToast(`Benchmark upload failed for ${file.name}: ${err.message}`, true);
      } finally {
        setUploadingBenchCount((c) => Math.max(0, c - 1));
      }
    }

    if (uploadedUrls.length > 0) {
      setDraft((prev) => ({
        ...prev,
        benchmark_images: [...(prev.benchmark_images || []), ...uploadedUrls]
      }));
      showToast(`Uploaded ${uploadedUrls.length} benchmark screenshot(s).`);
    }
  };

  const handleRemoveImage = async (idx) => {
    const targetUrl = draft.images[idx];
    setDraft((prev) => {
      const next = prev.images.filter((_, i) => i !== idx);
      return {
        ...prev,
        images: next,
        thumbnail: prev.thumbnail === targetUrl ? (next[0] || '') : prev.thumbnail
      };
    });
    if (targetUrl && targetUrl.startsWith('/uploads/')) {
      fetch(`/api/admin/media/by-url?url=${encodeURIComponent(targetUrl)}`, { method: 'DELETE' }).catch(() => {});
      showToast('Photo moved to Media Recycle Bin.');
    }
  };

  const handleRemoveBenchmarkImage = async (idx) => {
    const targetUrl = (draft.benchmark_images || [])[idx];
    setDraft((prev) => ({
      ...prev,
      benchmark_images: (prev.benchmark_images || []).filter((_, i) => i !== idx)
    }));
    if (targetUrl && targetUrl.startsWith('/uploads/')) {
      fetch(`/api/admin/media/by-url?url=${encodeURIComponent(targetUrl)}`, { method: 'DELETE' }).catch(() => {});
      showToast('Benchmark image moved to Media Recycle Bin.');
    }
  };

  const handleMoveImage = (idx, dir) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= draft.images.length) return;
    setDraft((prev) => {
      const copy = [...prev.images];
      [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
      return { ...prev, images: copy };
    });
  };

  const handleEditedImageSaved = async (uploadedAsset, oldUrl) => {
    setDraft((prev) => {
      const replaced = prev.images.map((u) => (u === oldUrl ? uploadedAsset.url : u));
      return {
        ...prev,
        images: replaced,
        thumbnail: prev.thumbnail === oldUrl ? uploadedAsset.url : prev.thumbnail
      };
    });
    if (oldUrl && oldUrl.startsWith('/uploads/')) {
      fetch(`/api/admin/media/by-url?url=${encodeURIComponent(oldUrl)}`, { method: 'DELETE' }).catch(() => {});
    }
    showToast(`Edited photo saved (${formatBytes(uploadedAsset.size_bytes)} WebP).`);
  };

  const handleSave = async (targetStatus = null) => {
    if (!draft.title.trim()) {
      showToast('Product title is required.', true);
      return;
    }
    if (!draft.asking_price || Number(draft.asking_price) <= 0) {
      showToast('Asking price must be greater than ₹0.', true);
      return;
    }

    setSaving(true);
    sound.playMechanicalClick();

    // Strip blank unfilled blueprint spec keys automatically on save!
    const cleanSpecs = {};
    Object.entries(draft.specs || {}).forEach(([k, v]) => {
      const valStr = String(v ?? '').trim();
      if (valStr !== '') cleanSpecs[k] = valStr;
    });

    const finalImages = draft.images.length > 0 ? draft.images : draft.thumbnail ? [draft.thumbnail] : [];
    const includedNames = (draft.package_checklist || [])
      .filter((c) => c.status !== 'MISSING')
      .map((c) => c.name);

    const payload = {
      ...draft,
      specs: cleanSpecs,
      status: targetStatus || draft.status || 'STAGED',
      asking_price: Number(draft.asking_price),
      min_price: draft.min_price !== '' && draft.min_price !== null
        ? Number(draft.min_price)
        : Math.round(Number(draft.asking_price) * 0.9),
      original_msrp: Number(draft.original_msrp) || Number(draft.asking_price),
      thumbnail: draft.thumbnail || finalImages[0] || '',
      images: finalImages,
      benchmark_images: draft.benchmark_images || [],
      accessories_included: includedNames,
      stress_test_badge: '',
      inspection_report: {}
    };

    try {
      const endpoint = isEdit ? `/api/admin/items/${id}` : '/api/admin/items';
      const method = isEdit ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) throw new Error((await res.text()) || 'Failed to save product');

      const saved = await res.json();
      sound.playSuccessChime();
      await Promise.all([fetchItems?.(), fetchStats?.(), fetchMetadata?.()]);

      // If reviewing a Multi-Product Import Queue, confirm and step to the next product!
      if (importQueue.length > 0) {
        const nextIdx = queueIndex + 1;
        if (nextIdx < importQueue.length) {
          setQueueIndex(nextIdx);
          loadQueueEntry(importQueue, nextIdx);
          showToast(`Saved "${saved.title}"! Loaded Queue Item ${nextIdx + 1} of ${importQueue.length}.`);
        } else {
          sessionStorage.removeItem('hot_studio_import_queue');
          setImportQueue([]);
          showToast(`Completed all ${importQueue.length} queued product imports!`);
          navigate('/admin/inventory-staging');
        }
        return;
      }

      showToast(saved.status === 'AVAILABLE' ? 'Published to Live Showroom!' : 'Saved to Workbench (Staged)!');

      if (!isEdit && saved.id) {
        navigate(`/admin/products/${saved.id}/edit`, { replace: true });
      } else {
        setDraft((prev) => ({ ...prev, status: saved.status, specs: cleanSpecs }));
      }
    } catch (err) {
      showToast(err.message || 'Save failed', true);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="py-24 text-center">
        <div className="w-8 h-8 border-2 border-red-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs text-muted uppercase font-mono">Loading Product Studio...</p>
      </div>
    );
  }

  const renderAutofillPanel = () => (
    <div className="bg-white rounded-2xl border border-hairline shadow-clean-sm p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-red-light border border-red-border text-red-primary flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-display font-bold text-ink">
              Import Product Data (.md File / Smart Paste / URL / AI)
            </h2>
            <p className="text-[11px] text-muted">
              Upload an exported `.md` verification report or paste specs to populate Title, Brand, Description, Specs &amp; Photos.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-secondary bg-subtle px-2.5 py-1.5 rounded-lg border border-hairline cursor-pointer">
            <input
              type="checkbox"
              checked={replaceExistingOnAutofill}
              onChange={(e) => setReplaceExistingOnAutofill(e.target.checked)}
              className="accent-red-600 rounded"
            />
            <span>Replace pre-filled data</span>
          </label>

          <div className="inline-flex flex-wrap p-1 rounded-xl bg-subtle border border-hairline">
            {[
              { id: 'MARKDOWN_IMPORT', label: 'Import .md', icon: FileText },
              { id: 'JSON_IMPORT', label: 'Import .json', icon: FileJson },
              { id: 'SMART_PASTE', label: 'Smart Paste', icon: ClipboardPaste },
              { id: 'URL', label: 'Spec URL', icon: Link2 },
              { id: 'GEMINI', label: 'Gemini AI', icon: Sparkles }
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setAutofillTab(t.id);
                    setAutofillError(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 ${
                    autofillTab === t.id ? 'bg-white text-ink shadow-clean-xs' : 'text-secondary'
                  }`}
                >
                  <Icon className="w-3 h-3 text-red-primary" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {autofillTab === 'MARKDOWN_IMPORT' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-secondary">
              Follows <code className="px-1.5 py-0.5 rounded bg-subtle font-mono text-ink">MASTER_PRODUCT_TEMPLATE.md</code> (photos, pricing, checklist &amp; specs).
            </span>
            <button
              type="button"
              onClick={downloadMasterMdTemplate}
              className="px-2.5 py-1 rounded-lg bg-subtle hover:bg-white border border-hairline text-[11px] font-semibold text-ink inline-flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3 h-3 text-red-primary" />
              <span>Download Master .md Template</span>
            </button>
          </div>
          <label className="flex flex-col sm:flex-row items-center justify-center gap-2 border-2 border-dashed border-hairline hover:border-red-primary rounded-xl p-4 bg-subtle/60 cursor-pointer transition-colors text-center">
            <Upload className="w-5 h-5 text-red-primary shrink-0" />
            <span className="text-xs font-bold text-ink">
              Upload `.md` Verification File (Master Template or Scraper Sheet) to Auto-Fill Product
            </span>
            <input
              type="file"
              accept=".md,.markdown,.txt"
              className="hidden"
              onChange={(e) => {
                handleMdFileUpload(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>

          <textarea
            rows={3}
            value={mdText}
            onChange={(e) => setMdText(e.target.value)}
            placeholder="Or paste raw Markdown (.md) content here..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-xs font-mono text-ink"
          />
          <button
            type="button"
            disabled={autofillLoading || !mdText.trim()}
            onClick={() => handleRunAutofill('MARKDOWN_IMPORT')}
            className="btn-red px-4 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-40"
          >
            {autofillLoading ? 'Importing...' : 'Import Markdown Text'}
          </button>
        </div>
      )}

      {autofillTab === 'JSON_IMPORT' && (
        <div className="space-y-3">
          <label className="flex flex-col sm:flex-row items-center justify-center gap-2 border-2 border-dashed border-hairline hover:border-red-primary rounded-xl p-4 bg-subtle/60 cursor-pointer transition-colors text-center">
            <FileJson className="w-5 h-5 text-red-primary shrink-0" />
            <span className="text-xs font-bold text-ink">
              Upload `.json` Product File (`product_data.json` or HighOnTek Export)
            </span>
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                handleJsonFileUpload(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>

          <textarea
            rows={3}
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            placeholder='Paste single JSON product object {"title": "...", "specs": {...}, "images": [...]}'
            className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-xs font-mono text-ink"
          />
          <button
            type="button"
            disabled={autofillLoading || !jsonText.trim()}
            onClick={() => handleRunAutofill('JSON_IMPORT')}
            className="btn-red px-4 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-40"
          >
            {autofillLoading ? 'Importing JSON...' : 'Import JSON Payload'}
          </button>
        </div>
      )}

      {autofillTab === 'SMART_PASTE' && (
        <div className="space-y-2.5">
          <input
            type="text"
            value={autofillQuery}
            onChange={(e) => setAutofillQuery(e.target.value)}
            placeholder="Optional: Product title..."
            className="w-full px-3.5 py-2 rounded-xl bg-subtle border border-hairline text-xs text-ink"
          />
          <textarea
            rows={3}
            value={autofillRawText}
            onChange={(e) => setAutofillRawText(e.target.value)}
            placeholder="Paste Key: Value lines or copied HTML specification tables..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-xs font-mono text-ink"
          />
          <button
            type="button"
            disabled={autofillLoading}
            onClick={() => handleRunAutofill('SMART_PASTE')}
            className="btn-red px-4 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-50"
          >
            {autofillLoading ? 'Parsing...' : 'Parse Pasted Specs'}
          </button>
        </div>
      )}

      {autofillTab === 'URL' && (
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="url"
            value={autofillUrl}
            onChange={(e) => setAutofillUrl(e.target.value)}
            placeholder="Paste manufacturer or public spec URL (https://...)..."
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-xs text-ink"
          />
          <button
            type="button"
            disabled={autofillLoading}
            onClick={() => handleRunAutofill('URL')}
            className="btn-red px-4 py-2.5 rounded-xl text-xs font-semibold text-white shrink-0 disabled:opacity-50"
          >
            {autofillLoading ? 'Fetching...' : 'Extract & Replace Specs'}
          </button>
        </div>
      )}

      {autofillTab === 'GEMINI' && (
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={autofillQuery}
            onChange={(e) => setAutofillQuery(e.target.value)}
            placeholder="Product name (e.g. Razer Viper V3 Pro, RTX 4070 Super)..."
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-xs font-medium text-ink"
          />
          <button
            type="button"
            disabled={autofillLoading}
            onClick={() => handleRunAutofill('GEMINI')}
            className="btn-red px-4 py-2.5 rounded-xl text-xs font-semibold text-white shrink-0 disabled:opacity-50"
          >
            {autofillLoading ? 'Generating...' : 'Auto-Fill Specs & Description'}
          </button>
        </div>
      )}

      {autofillError && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <span>{autofillError}</span>
        </div>
      )}

      {suggestedOgImage && (
        <div className="p-3 rounded-xl bg-subtle border border-hairline flex items-center justify-between gap-3 text-xs">
          <span className="text-secondary truncate">Detected Image URL: {suggestedOgImage}</span>
          <button
            type="button"
            onClick={() => {
              setDraft((prev) => ({
                ...prev,
                images: prev.images.includes(suggestedOgImage) ? prev.images : [...prev.images, suggestedOgImage],
                thumbnail: prev.thumbnail || suggestedOgImage
              }));
              setSuggestedOgImage('');
            }}
            className="px-3 py-1 rounded-lg bg-white border border-hairline font-semibold text-ink shrink-0"
          >
            + Add Photo
          </button>
        </div>
      )}

      {variantChoices.length > 0 && (
        <div className="pt-2 border-t border-hairline space-y-2">
          <p className="text-xs font-bold text-ink">Select Matching Variant:</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {variantChoices.map((v, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  if (autofillTab === 'MARKDOWN_IMPORT') {
                    setDraft((prev) => ({
                      ...prev,
                      title: v.title || prev.title,
                      sku: v.sku || prev.sku,
                      original_msrp: v.estimated_msrp_inr || prev.original_msrp
                    }));
                    setVariantChoices([]);
                    showToast(`Applied variant "${v.title}"`);
                  } else {
                    handleRunAutofill('GEMINI', v.title);
                  }
                }}
                className="p-3 rounded-xl bg-subtle hover:bg-red-light/40 border border-hairline hover:border-red-border text-left transition-all"
              >
                <span className="text-xs font-bold text-ink block">{v.title}</span>
                {v.distinction && <span className="text-[11px] text-secondary block mt-0.5">{v.distinction}</span>}
                {v.estimated_msrp_inr && (
                  <span className="text-[10px] font-mono text-red-primary font-bold block mt-1">
                    MSRP ₹{Number(v.estimated_msrp_inr).toLocaleString('en-IN')}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 pb-28 space-y-5">
      {/* Multi-Product Import Queue Progress Banner */}
      {importQueue.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-clean-sm">
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-mono text-xs font-bold shrink-0">
              QUEUE {queueIndex + 1} / {importQueue.length}
            </span>
            <div className="text-xs">
              <div className="font-bold text-ink">
                Review &amp; Confirm Unit: {importQueue[queueIndex]?.filename}
              </div>
              <div className="text-[11px] text-amber-800">
                Verify photos, specs, condition &amp; prices below, then click &quot;Stage (Workbench)&quot; or &quot;Publish Live&quot; to advance to the next item.
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = queueIndex + 1;
                if (next < importQueue.length) {
                  setQueueIndex(next);
                  loadQueueEntry(importQueue, next);
                } else {
                  sessionStorage.removeItem('hot_studio_import_queue');
                  setImportQueue([]);
                  navigate('/admin/inventory-staging');
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              Skip Item →
            </button>
            <button
              type="button"
              onClick={() => {
                sessionStorage.removeItem('hot_studio_import_queue');
                setImportQueue([]);
              }}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-amber-800 hover:text-red-primary"
            >
              Exit Queue
            </button>
          </div>
        </div>
      )}

      {/* Top Action & Toggle Bar */}
      <div className="bg-white rounded-2xl border border-hairline shadow-clean-sm p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sticky top-2 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/admin/inventory-staging"
            className="p-2 rounded-xl bg-subtle border border-hairline text-secondary hover:text-ink shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-display font-bold text-ink truncate">
                {isEdit ? `Edit: ${draft.title || draft.sku}` : 'New Product Studio'}
              </h1>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold shrink-0 ${
                  draft.status === 'AVAILABLE'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {draft.status}
              </span>
            </div>
            <p className="text-[11px] text-muted truncate">
              Dynamic category blueprints, DB brand suggestions, .md import, and direct benchmark image uploads.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
          <div className="inline-flex p-1 rounded-xl bg-subtle border border-hairline">
            <button
              type="button"
              onClick={() => {
                sound.playMechanicalClick();
                setEditorMode('SIMPLE');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                editorMode === 'SIMPLE' ? 'bg-white text-ink shadow-clean-xs' : 'text-secondary hover:text-ink'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-red-primary" />
              <span>Simple Editor</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playMechanicalClick();
                setEditorMode('INTERACTIVE');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                editorMode === 'INTERACTIVE' ? 'bg-white text-ink shadow-clean-xs' : 'text-secondary hover:text-ink'
              }`}
            >
              <Eye className="w-3.5 h-3.5 text-red-primary" />
              <span>Interactive Page</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {!isEdit && (
              <button
                type="button"
                onClick={() => {
                  setDraft(createDefaultDraft());
                  setVariantChoices([]);
                  setAutofillError(null);
                  showToast('Draft cleared cleanly.');
                }}
                className="p-2 rounded-xl bg-subtle border border-hairline text-secondary hover:text-ink"
                title="Reset Blank Draft"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
            {isEdit && (
              <Link
                to={`/admin/products/new?clone=${id}`}
                className="px-3 py-2 rounded-xl bg-subtle border border-hairline hover:border-strong text-xs font-semibold text-secondary hover:text-ink flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Clone</span>
              </Link>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('STAGED')}
              className="px-3.5 py-2 rounded-xl bg-white border border-hairline hover:border-strong text-xs font-semibold text-ink flex items-center gap-1.5 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5 text-amber-600" />
              <span>{saving ? 'Saving...' : 'Save Staged'}</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('AVAILABLE')}
              className="btn-red px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 disabled:opacity-50"
            >
              <Rocket className="w-3.5 h-3.5" />
              <span>Publish Live</span>
            </button>
          </div>
        </div>
      </div>

      {/* MODE 1: SIMPLE DETAIL EDITOR */}
      {editorMode === 'SIMPLE' ? (
        <div className="space-y-6">
          {renderAutofillPanel()}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Column */}
            <div className="lg:col-span-6 space-y-6">
              {/* Identity, DB Brand Suggestions, Dynamic Category & Description */}
              <div className="bg-white rounded-2xl border border-hairline shadow-clean-sm p-5 space-y-3.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink flex items-center gap-1.5 border-b border-hairline pb-2.5">
                  <Cpu className="w-4 h-4 text-red-primary" /> Identity, Category &amp; Description
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-mono uppercase text-muted block mb-1">Product Title *</label>
                    <input
                      type="text"
                      value={draft.title}
                      onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                      placeholder="e.g. Logitech G Pro X Superlight 2"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-sm text-ink font-semibold focus:outline-none focus:border-red-primary"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-mono uppercase text-muted block mb-1">Brand (Existing DB Suggestions)</label>
                    <input
                      type="text"
                      list="studio-brand-datalist"
                      value={draft.brand}
                      onChange={(e) => setDraft({ ...draft, brand: e.target.value })}
                      placeholder="Type or select existing brand"
                      className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-xs text-ink font-medium"
                    />
                    <datalist id="studio-brand-datalist">
                      {dbBrands.map((b) => <option key={b} value={b} />)}
                    </datalist>
                    {suggestedBrands.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {suggestedBrands.slice(0, 6).map((b) => (
                          <button
                            key={b}
                            type="button"
                            onClick={() => setDraft({ ...draft, brand: b })}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-medium border transition-colors ${
                              draft.brand.toLowerCase() === b.toLowerCase()
                                ? 'bg-red-light text-red-primary border-red-border'
                                : 'bg-subtle text-secondary border-hairline hover:text-ink'
                            }`}
                          >
                            {b}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-mono uppercase text-muted">Category &amp; Blueprint</label>
                      <button
                        type="button"
                        onClick={() => setNewCatOpen(true)}
                        className="text-[10px] font-bold text-red-primary hover:underline inline-flex items-center gap-1"
                      >
                        <FolderPlus className="w-3 h-3" /> + New Category
                      </button>
                    </div>
                    <select
                      value={draft.category}
                      onChange={(e) => handleCategoryChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-xs text-ink font-semibold"
                    >
                      {dbCategories.length > 0 ? (
                        dbCategories.map((c) => (
                          <option key={c.slug} value={c.slug}>
                            {c.label} ({c.group_name?.replace(/_/g, ' ') || 'CUSTOM'})
                          </option>
                        ))
                      ) : (
                        <option value={draft.category}>{draft.category}</option>
                      )}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-mono uppercase text-muted block mb-1">Product Description</label>
                    <textarea
                      rows={3}
                      value={draft.description}
                      onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                      placeholder="Detailed product summary, key features, and usage history shown to buyers..."
                      className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-xs text-ink focus:outline-none focus:border-red-primary"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-mono uppercase text-muted block mb-1">Condition Grade</label>
                    <select
                      value={draft.condition_grade}
                      onChange={(e) => {
                        const found = CONDITION_GRADES.find((g) => g.value === e.target.value);
                        setDraft((prev) => ({
                          ...prev,
                          condition_grade: e.target.value,
                          condition_label: found ? found.label : prev.condition_label
                        }));
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-xs text-ink font-semibold"
                    >
                      {CONDITION_GRADES.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-mono uppercase text-muted block mb-1">Condition Tagline</label>
                    <input
                      type="text"
                      value={draft.condition_label}
                      onChange={(e) => setDraft({ ...draft, condition_label: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-xs text-ink"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-mono uppercase text-muted block mb-1">SKU Code</label>
                    <input
                      type="text"
                      value={draft.sku}
                      onChange={(e) => setDraft({ ...draft, sku: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-xs font-mono text-ink"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-mono uppercase text-muted block mb-1">Serial Number</label>
                    <input
                      type="text"
                      value={draft.serial_number}
                      onChange={(e) => setDraft({ ...draft, serial_number: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-xs font-mono text-ink"
                    />
                  </div>
                </div>
              </div>

              {/* Pricing */}
              <div className="bg-white rounded-2xl border border-hairline shadow-clean-sm p-5 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink flex items-center gap-1.5 border-b border-hairline pb-2.5">
                  <FileCheck2 className="w-4 h-4 text-red-primary" /> Pricing &amp; Private Floor
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] font-mono uppercase text-muted block mb-1">Original MSRP (₹)</label>
                    <input
                      type="number"
                      value={draft.original_msrp}
                      onChange={(e) => setDraft({ ...draft, original_msrp: e.target.value })}
                      placeholder="Optional"
                      className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-sm font-mono font-bold text-ink"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-mono uppercase text-muted block mb-1">Asking Price (₹) *</label>
                    <input
                      type="number"
                      value={draft.asking_price}
                      onChange={(e) => setDraft({ ...draft, asking_price: e.target.value })}
                      placeholder="Required"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-red-border text-sm font-mono font-bold text-red-primary"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-mono uppercase text-amber-700 block mb-1">Private Min Floor (₹)</label>
                    <input
                      type="number"
                      value={draft.min_price}
                      onChange={(e) => setDraft({ ...draft, min_price: e.target.value })}
                      placeholder="Optional"
                      className="w-full px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-sm font-mono font-bold text-amber-900"
                    />
                  </div>
                </div>
              </div>

              {/* Direct Benchmark Screenshot Uploader + Wear Notes */}
              <div className="bg-white rounded-2xl border border-hairline shadow-clean-sm p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-ink flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-emerald-600" /> Benchmark Images &amp; Physical Notes
                  </h3>
                  <label className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>{uploadingBenchCount > 0 ? `Uploading (${uploadingBenchCount})...` : 'Upload Benchmark Images'}</span>
                    <input
                      type="file"
                      multiple
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        handleBenchmarkFilesSelected(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {(draft.benchmark_images || []).length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {draft.benchmark_images.map((bUrl, idx) => (
                      <div key={`${bUrl}-${idx}`} className="relative rounded-xl border border-hairline bg-subtle overflow-hidden h-24">
                        <img src={bUrl} alt={`Benchmark ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => handleRemoveBenchmarkImage(idx)}
                          className="absolute top-1.5 right-1.5 p-1 rounded-full bg-white/95 border border-hairline text-red-500 shadow-clean-xs"
                          title="Move to Recycle Bin"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted bg-subtle p-3 rounded-xl border border-dashed border-hairline">
                    Optional: Upload FurMark, Cinebench, CrystalDiskInfo, or peripheral test screenshots directly.
                  </p>
                )}

                <div>
                  <label className="text-[11px] font-mono uppercase text-muted block mb-1">Physical Wear &amp; Condition Notes</label>
                  <textarea
                    rows={2}
                    value={draft.wear_notes}
                    onChange={(e) => setDraft({ ...draft, wear_notes: e.target.value })}
                    placeholder="Optional physical condition notes..."
                    className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-xs text-ink"
                  />
                </div>
              </div>
            </div>

            {/* Right Column */}
            <div className="lg:col-span-6 space-y-6">
              {/* Product Gallery & WebP Optimizer */}
              <div className="bg-white rounded-2xl border border-hairline shadow-clean-sm p-5 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink flex items-center gap-1.5 border-b border-hairline pb-2.5">
                  <Crop className="w-4 h-4 text-red-primary" /> Product Gallery &amp; WebP Image Editor
                </h3>

                <label className="block border-2 border-dashed border-hairline hover:border-red-primary rounded-2xl p-4 text-center bg-subtle/60 cursor-pointer transition-colors">
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      handleFilesSelected(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <Upload className="w-5 h-5 text-red-primary mx-auto mb-1.5" />
                  <p className="text-xs font-bold text-ink">
                    {uploadingCount > 0 ? `Converting ${uploadingCount} photo(s) to WebP...` : 'Drop Photos or Click to Upload (Auto-WebP + EXIF Strip)'}
                  </p>
                </label>

                <div className="flex gap-2">
                  <input
                    type="url"
                    value={externalImgInput}
                    onChange={(e) => setExternalImgInput(e.target.value)}
                    placeholder="Or paste external image URL..."
                    className="flex-1 px-3 py-2 rounded-xl bg-subtle border border-hairline text-xs text-ink"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!externalImgInput.trim()) return;
                      setDraft((prev) => ({
                        ...prev,
                        images: [...prev.images, externalImgInput.trim()],
                        thumbnail: prev.thumbnail || externalImgInput.trim()
                      }));
                      setExternalImgInput('');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-white border border-hairline hover:border-strong text-xs font-semibold text-ink"
                  >
                    Add URL
                  </button>
                </div>

                {draft.images.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {draft.images.map((imgUrl, idx) => {
                      const isPrimary = draft.thumbnail === imgUrl || (!draft.thumbnail && idx === 0);
                      return (
                        <div
                          key={`${imgUrl}-${idx}`}
                          className={`p-2 rounded-xl border bg-white flex flex-col gap-2 ${
                            isPrimary ? 'border-red-primary ring-2 ring-red-primary/20' : 'border-hairline'
                          }`}
                        >
                          <div className="relative h-24 rounded-lg bg-subtle overflow-hidden border border-hairline">
                            <img src={imgUrl} alt={`Shot ${idx + 1}`} className="w-full h-full object-contain" />
                            {isPrimary && (
                              <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-red-primary text-white text-[9px] font-bold">
                                COVER
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-1">
                            <button
                              type="button"
                              onClick={() => setDraft({ ...draft, thumbnail: imgUrl })}
                              className="px-1.5 py-1 rounded text-[10px] font-semibold bg-subtle text-secondary border border-hairline flex items-center justify-center gap-1"
                            >
                              <Star className="w-3 h-3 text-amber-500" /> Cover
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditorModalState({ open: true, imageUrl: imgUrl, index: idx })}
                              className="px-1.5 py-1 rounded text-[10px] font-semibold bg-subtle text-ink border border-hairline flex items-center justify-center gap-1"
                            >
                              <Crop className="w-3 h-3 text-red-primary" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((prev) => ({
                                  ...prev,
                                  macro_photos: [...prev.macro_photos, { zone: 'Close-up', description: 'Inspected', url: imgUrl }]
                                }))
                              }
                              className="px-1.5 py-1 rounded text-[10px] font-semibold bg-subtle text-secondary border border-hairline flex items-center justify-center gap-1"
                            >
                              <Layers className="w-3 h-3" /> +Macro
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveImage(idx)}
                              className="px-1.5 py-1 rounded text-[10px] font-semibold bg-red-50 text-red-600 border border-red-200 flex items-center justify-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" /> Trash
                            </button>
                          </div>
                          <div className="flex justify-between items-center text-[10px] text-muted px-1">
                            <button type="button" onClick={() => handleMoveImage(idx, -1)} disabled={idx === 0} className="disabled:opacity-30">
                              <ArrowUp className="w-3.5 h-3.5 -rotate-90" />
                            </button>
                            <span className="font-mono">#{idx + 1}</span>
                            <button type="button" onClick={() => handleMoveImage(idx, 1)} disabled={idx === draft.images.length - 1} className="disabled:opacity-30">
                              <ArrowDown className="w-3.5 h-3.5 -rotate-90" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Specifications Sheet with Category Blueprints */}
              <div className="bg-white rounded-2xl border border-hairline shadow-clean-sm p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-ink flex items-center gap-1.5">
                    <Cpu className="w-4 h-4 text-red-primary" /> Specifications Sheet ({Object.keys(draft.specs || {}).length})
                  </h3>
                  <div className="flex items-center gap-3">
                    {currentCatObj?.spec_blueprint?.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleApplySpecBlueprint()}
                        className="text-[11px] font-semibold text-red-primary hover:underline flex items-center gap-1"
                      >
                        <Wand2 className="w-3 h-3" /> Load {draft.category} Blueprint
                      </button>
                    )}
                    {Object.keys(draft.specs || {}).length > 0 && (
                      <button
                        type="button"
                        onClick={() => setDraft({ ...draft, specs: {} })}
                        className="text-[11px] font-semibold text-muted hover:text-red-600"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {Object.entries(draft.specs || {}).map(([k, v]) => (
                  <div key={k} className="grid grid-cols-12 gap-2 items-center">
                    <input type="text" value={k} readOnly className="col-span-5 px-2.5 py-1.5 rounded-lg bg-subtle border border-hairline text-xs font-mono text-secondary" />
                    <input
                      type="text"
                      value={String(v ?? '')}
                      onChange={(e) => setDraft({ ...draft, specs: { ...draft.specs, [k]: e.target.value } })}
                      placeholder={`Enter ${k.replace(/_/g, ' ')}...`}
                      className="col-span-6 px-2.5 py-1.5 rounded-lg bg-white border border-hairline text-xs font-semibold text-ink"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const copy = { ...draft.specs };
                        delete copy[k];
                        setDraft({ ...draft, specs: copy });
                      }}
                      className="col-span-1 p-1.5 text-muted hover:text-red-600 flex justify-center"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                <div className="flex flex-wrap gap-2 pt-1">
                  <input
                    type="text"
                    value={newSpecKey}
                    onChange={(e) => setNewSpecKey(e.target.value)}
                    placeholder="Custom variable key"
                    className="flex-1 min-w-[110px] px-3 py-1.5 rounded-xl bg-subtle border border-hairline text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={newSpecVal}
                    onChange={(e) => setNewSpecVal(e.target.value)}
                    placeholder="Value"
                    className="flex-1 min-w-[130px] px-3 py-1.5 rounded-xl bg-subtle border border-hairline text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newSpecKey.trim()) return;
                      const normKey = newSpecKey.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
                      setDraft({ ...draft, specs: { ...draft.specs, [normKey]: newSpecVal.trim() } });
                      setNewSpecKey('');
                      setNewSpecVal('');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white border border-hairline text-xs font-semibold text-ink"
                  >
                    + Add Spec
                  </button>
                </div>
              </div>

              {/* Bill, Packaging & Connectors */}
              <div className="bg-white rounded-2xl border border-hairline shadow-clean-sm p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-hairline pb-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-ink flex items-center gap-1.5">
                    <Box className="w-4 h-4 text-red-primary" /> Original Bill, Retail Box &amp; Connectors
                  </h3>
                  <button
                    type="button"
                    onClick={() => handleRunAutofill('CATEGORY_TEMPLATE')}
                    className="text-[11px] font-semibold text-red-primary hover:underline flex items-center gap-1"
                  >
                    <Wand2 className="w-3 h-3" /> Load {draft.category} Box Items
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] font-mono uppercase text-muted block mb-1">Original Bill</label>
                    <select
                      value={draft.bill_type}
                      onChange={(e) => setDraft({ ...draft, bill_type: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-xs font-semibold text-ink"
                    >
                      <option value="ORIGINAL_PHYSICAL">Original Physical Bill</option>
                      <option value="DIGITAL_PDF">Digital PDF Invoice</option>
                      <option value="NONE">No Original Bill</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-mono uppercase text-muted block mb-1">Retail Box</label>
                    <select
                      value={draft.packaging_type}
                      onChange={(e) => setDraft({ ...draft, packaging_type: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-xs font-semibold text-ink"
                    >
                      <option value="ORIGINAL_BOX_COMPLETE">Original Retail Box (Complete)</option>
                      <option value="ORIGINAL_BOX_ONLY">Original Box Only</option>
                      <option value="CUSTOM_ANTISTATIC_PACK">Anti-Static Safe Pack (No Box)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-mono uppercase text-muted block mb-1">Warranty</label>
                    <input
                      type="text"
                      value={draft.warranty_info}
                      onChange={(e) => setDraft({ ...draft, warranty_info: e.target.value })}
                      placeholder="Optional warranty note"
                      className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-xs text-ink"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  {draft.package_checklist.map((row, idx) => (
                    <div key={idx} className="p-2 rounded-xl bg-subtle border border-hairline flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-white border border-hairline text-muted shrink-0">
                          {row.category || 'ACCESSORY'}
                        </span>
                        <span className="text-xs font-semibold text-ink truncate">{row.name}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {[
                          { id: 'INCLUDED_ORIGINAL', label: 'Orig', cls: 'bg-emerald-600 text-white' },
                          { id: 'INCLUDED_AFTERMARKET', label: 'Aftermkt', cls: 'bg-blue-600 text-white' },
                          { id: 'MISSING', label: 'Missing', cls: 'bg-zinc-600 text-white' }
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              const next = [...draft.package_checklist];
                              next[idx] = { ...next[idx], status: opt.id };
                              setDraft({ ...draft, package_checklist: next });
                            }}
                            className={`px-2 py-1 rounded text-[10px] font-semibold border ${
                              row.status === opt.id ? `${opt.cls} border-transparent` : 'bg-white text-secondary border-hairline'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setDraft({ ...draft, package_checklist: draft.package_checklist.filter((_, i) => i !== idx) })}
                          className="p-1 text-muted hover:text-red-600"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  <select
                    value={newBoxItemCat}
                    onChange={(e) => setNewBoxItemCat(e.target.value)}
                    className="px-2.5 py-2 rounded-xl bg-subtle border border-hairline text-xs text-ink font-semibold"
                  >
                    {BOX_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <input
                    type="text"
                    value={newBoxItemName}
                    onChange={(e) => setNewBoxItemName(e.target.value)}
                    placeholder="Add cable, dongle, bracket, casing..."
                    className="flex-1 min-w-[160px] px-3 py-2 rounded-xl bg-subtle border border-hairline text-xs text-ink"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newBoxItemName.trim()) return;
                      setDraft((prev) => ({
                        ...prev,
                        package_checklist: [
                          ...prev.package_checklist,
                          { name: newBoxItemName.trim(), category: newBoxItemCat, status: 'INCLUDED_ORIGINAL', note: '' }
                        ]
                      }));
                      setNewBoxItemName('');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-white border border-hairline hover:border-red-border text-xs font-semibold text-ink flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5 text-red-primary" /> Add
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* MODE 2: INTERACTIVE PRODUCT PAGE EDITOR */
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-hairline p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-clean-xs">
            <div className="flex items-center gap-2 text-xs text-ink">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>
                <strong>Interactive Page Editor:</strong> Edit title, brand, description, category blueprints, prices, product photos, or benchmark images directly on the live page.
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowInteractiveAutofill((s) => !s)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${
                  showInteractiveAutofill ? 'bg-red-light text-red-primary border-red-border' : 'bg-subtle text-ink border-hairline'
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-red-primary" />
                <span>{showInteractiveAutofill ? 'Hide Importer' : 'Import .md / Smart Paste'}</span>
              </button>

              <div className="inline-flex p-1 rounded-xl bg-subtle border border-hairline">
                <button
                  type="button"
                  onClick={() => setPreviewViewport('DESKTOP')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                    previewViewport === 'DESKTOP' ? 'bg-white text-ink shadow-clean-xs' : 'text-secondary'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" /> Desktop
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewViewport('MOBILE')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                    previewViewport === 'MOBILE' ? 'bg-white text-ink shadow-clean-xs' : 'text-secondary'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" /> Mobile
                </button>
              </div>
            </div>
          </div>

          {showInteractiveAutofill && renderAutofillPanel()}

          <div
            className={`transition-all ${
              previewViewport === 'MOBILE'
                ? 'max-w-[420px] mx-auto border-4 border-ink rounded-[2rem] shadow-clean-xl bg-canvas overflow-hidden'
                : 'bg-canvas rounded-2xl border border-hairline'
            }`}
          >
            <ProductDetailPage
              item={previewItem}
              editMode={true}
              onDraftChange={setDraft}
              onOpenImageEditor={(url, idx) => setEditorModalState({ open: true, imageUrl: url, index: idx })}
              onUploadFiles={handleFilesSelected}
              onUploadBenchmarkImages={handleBenchmarkFilesSelected}
              onRemoveImage={handleRemoveImage}
              onRemoveBenchmarkImage={handleRemoveBenchmarkImage}
              onGenerateBoxTemplate={() => handleRunAutofill('CATEGORY_TEMPLATE')}
              onApplySpecBlueprint={() => handleApplySpecBlueprint()}
              onOpenNewCategoryModal={() => setNewCatOpen(true)}
              uploadingCount={uploadingCount}
              uploadingBenchCount={uploadingBenchCount}
            />
          </div>
        </div>
      )}

      {/* Permanent Custom Category Modal */}
      {newCatOpen && (
        <div className="fixed inset-0 z-50 bg-ink/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePermanentCategory}
            className="w-full max-w-md bg-white rounded-2xl border border-hairline shadow-clean-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-hairline bg-subtle flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FolderPlus className="w-4 h-4 text-red-primary" />
                <h3 className="text-sm font-display font-bold text-ink">Add Permanent Product Category</h3>
              </div>
              <button type="button" onClick={() => setNewCatOpen(false)} className="text-muted hover:text-ink">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="font-mono uppercase text-[10px] text-muted block mb-1">Category Name *</label>
                <input
                  type="text"
                  required
                  value={newCatLabel}
                  onChange={(e) => setNewCatLabel(e.target.value)}
                  placeholder="e.g. Capture Cards, VR Headsets, Racing Wheels"
                  className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-ink font-semibold"
                />
              </div>
              <div>
                <label className="font-mono uppercase text-[10px] text-muted block mb-1">Group</label>
                <select
                  value={newCatGroup}
                  onChange={(e) => setNewCatGroup(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-ink font-semibold"
                >
                  <option value="DESKTOP_PERIPHERAL">Desktop Peripheral</option>
                  <option value="CORE_COMPONENT">Core PC Component</option>
                  <option value="AUDIO_STUDIO">Audio &amp; Studio</option>
                  <option value="CUSTOM">Custom Category</option>
                </select>
              </div>
              <div>
                <label className="font-mono uppercase text-[10px] text-muted block mb-1">
                  Spec Sheet Blueprint Fields (comma separated)
                </label>
                <input
                  type="text"
                  value={newCatSpecsText}
                  onChange={(e) => setNewCatSpecsText(e.target.value)}
                  placeholder="e.g. Interface, Max Resolution, Passthrough, Connectivity"
                  className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-ink"
                />
              </div>
              <div>
                <label className="font-mono uppercase text-[10px] text-muted block mb-1">
                  Retail Box Checklist Items (comma separated, optional)
                </label>
                <input
                  type="text"
                  value={newCatBoxText}
                  onChange={(e) => setNewCatBoxText(e.target.value)}
                  placeholder="e.g. USB-C Cable, HDMI 2.1 Cable, Quick Start Guide"
                  className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-ink"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-hairline bg-subtle flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewCatOpen(false)}
                className="px-4 py-2 rounded-xl border border-hairline text-xs font-semibold text-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCat}
                className="btn-red px-4 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-50"
              >
                {savingCat ? 'Saving...' : 'Save Permanently'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Built-in Canvas Image Editor Modal */}
      <ImageEditorModal
        isOpen={editorModalState.open}
        imageUrl={editorModalState.imageUrl}
        itemId={draft.id || draft.sku || 'staging'}
        onClose={() => setEditorModalState({ open: false, imageUrl: '', index: -1 })}
        onSaved={handleEditedImageSaved}
      />

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-2xl shadow-clean-xl text-xs font-semibold flex items-center gap-2 border ${
            toast.isError ? 'bg-red-600 text-white border-red-700' : 'bg-ink text-white border-hairline'
          }`}
        >
          {toast.isError ? <XCircle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
          <span>{toast.msg}</span>
        </div>
      )}
    </div>
  );
}
