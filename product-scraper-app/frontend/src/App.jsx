import React, { useState, useEffect } from 'react';
import {
  Link2,
  Search,
  ImagePlus,
  Download,
  Copy,
  Check,
  ExternalLink,
  Code2,
  LayoutGrid,
  FileText,
  KeyRound,
  AlertTriangle,
  Loader2,
  Sun,
  Moon,
  Upload,
  CheckCircle2,
  XCircle,
  Send,
  Layers,
  Cpu,
  FileSpreadsheet
} from 'lucide-react';

const TIER_STAGES = [
  'Resolving input & target URL...',
  'Fetching embedded JSON (curl_cffi + Shopify / JSON-LD / Next.js)...',
  'Headless browser fallback (Playwright Stealth & XHR interception)...'
];

const METHOD_BADGE_MAP = {
  json_ld: { label: 'JSON-LD', cls: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30' },
  next_data: { label: 'Next.js State', cls: 'bg-sky-500/15 text-sky-400 border-sky-500/30' },
  shopify_api: { label: 'Shopify API', cls: 'bg-violet-500/15 text-violet-400 border-violet-500/30' },
  playwright_dom: { label: 'Playwright DOM', cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30' }
};

function syntaxHighlightJson(jsonObj) {
  const jsonStr = JSON.stringify(jsonObj, null, 2);
  return jsonStr.replace(
    /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g,
    (match) => {
      let cls = 'text-amber-300';
      if (/^"/.test(match)) {
        cls = /:$/.test(match) ? 'text-sky-400 font-semibold' : 'text-emerald-300';
      } else if (/true|false/.test(match)) {
        cls = 'text-violet-400 font-semibold';
      } else if (/null/.test(match)) {
        cls = 'text-rose-400';
      }
      return `<span class="${cls}">${match}</span>`;
    }
  );
}

function formatPrice(price, currency) {
  if (price === null || price === undefined) return 'Price Unavailable';
  try {
    return `${currency ? `${currency} ` : ''}${Number(price).toLocaleString('en-IN')}`;
  } catch {
    return `${currency || ''} ${price}`;
  }
}

export default function App() {
  const [darkMode, setDarkMode] = useState(true);
  const [inputTab, setInputTab] = useState('url'); // 'url' | 'name' | 'photo'
  const [productUrl, setProductUrl] = useState('');
  const [productName, setProductName] = useState('');
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [dragActive, setDragActive] = useState(false);

  const [showKeys, setShowKeys] = useState(false);
  const [serpKey, setSerpKey] = useState('');
  const [health, setHealth] = useState(null);

  const [loading, setLoading] = useState(false);
  const [stageIdx, setStageIdx] = useState(0);
  const [error, setError] = useState(null);
  const [warnings, setWarnings] = useState([]);

  const [result, setResult] = useState(null);
  const [resultView, setResultView] = useState('card'); // 'card' | 'json' | 'markdown'
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(-1);
  const [copiedType, setCopiedType] = useState(null);
  const [markdownText, setMarkdownText] = useState('');
  const [pushStatus, setPushStatus] = useState(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setHealth(d))
      .catch(() => setHealth({ status: 'offline' }));
  }, []);

  useEffect(() => {
    if (!loading) return undefined;
    setStageIdx(0);
    const t1 = setTimeout(() => setStageIdx(1), 900);
    const t2 = setTimeout(() => setStageIdx(2), 3200);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [loading]);

  const handlePhotoPick = (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleScrape = async (e) => {
    e.preventDefault();
    setError(null);
    setWarnings([]);
    setPushStatus(null);
    setLoading(true);

    try {
      let res;
      if (inputTab === 'photo') {
        if (!photoFile && !photoUrl.trim()) {
          throw new Error('Upload a product photo or enter an image URL.');
        }
        const fd = new FormData();
        fd.append('input_mode', 'photo');
        if (photoFile) fd.append('image', photoFile);
        if (photoUrl.trim()) fd.append('image_url', photoUrl.trim());
        if (serpKey.trim()) fd.append('serp_api_key', serpKey.trim());
        res = await fetch('/api/scrape', { method: 'POST', body: fd });
      } else {
        if (inputTab === 'url' && !productUrl.trim()) throw new Error('Enter a product URL to scrape.');
        if (inputTab === 'name' && !productName.trim()) throw new Error('Enter a product name to search and scrape.');
        res = await fetch('/api/scrape', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input_mode: inputTab,
            url: inputTab === 'url' ? productUrl.trim() : null,
            product_name: inputTab === 'name' ? productName.trim() : null,
            serp_api_key: serpKey.trim() || null
          })
        });
      }

      const warnHeader = res.headers.get('X-Scraper-Warnings');
      if (warnHeader) setWarnings(warnHeader.split(' | ').filter(Boolean));

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Scraping request failed.');
      }

      setResult(data);
      setActiveImageIdx(0);
      setSelectedVariantIdx(-1);

      fetch('/api/export/markdown', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      })
        .then((r) => r.text())
        .then((md) => setMarkdownText(md))
        .catch(() => {});
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async (endpoint, filename) => {
    if (!result) return;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(result)
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopy = async (text, label) => {
    await navigator.clipboard.writeText(text);
    setCopiedType(label);
    setTimeout(() => setCopiedType(null), 2000);
  };

  const handlePushToHighOnTek = async () => {
    if (!result) return;
    setPushStatus({ loading: true });
    try {
      const res = await fetch('/api/export/highontek', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product: result,
          variant_index: selectedVariantIdx,
          push: true
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Failed to push to HighOnTek');
      setPushStatus({
        success: true,
        message: `Pushed as STAGED unit (${data.created_item?.id || 'created'}) to HighOnTek Workbench!`
      });
    } catch (err) {
      setPushStatus({ error: true, message: err.message });
    }
  };

  const specEntries = Object.entries(result?.specifications || {});
  const allDisplayImages = result
    ? Array.from(
        new Set([
          ...(result.main_images || []),
          ...(result.variants || []).map((v) => v.variant_image_url).filter(Boolean)
        ])
      )
    : [];
  const activeImgUrl =
    selectedVariantIdx >= 0 && result?.variants?.[selectedVariantIdx]?.variant_image_url
      ? result.variants[selectedVariantIdx].variant_image_url
      : allDisplayImages[activeImageIdx] || '';

  const methodBadge = METHOD_BADGE_MAP[result?.extraction_method] || {
    label: result?.extraction_method || 'Unknown',
    cls: 'bg-slate-500/15 text-slate-400 border-slate-500/30'
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Header */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shadow-lg shadow-rose-600/20">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-bold tracking-tight">
                Zero-AI Product Data Scraper &amp; Exporter
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                curl_cffi • Shopify / JSON-LD / Next.js • Playwright Stealth XHR &amp; DOM
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {health && (
              <span
                className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                  health.status === 'ok'
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                    : 'bg-rose-500/10 text-rose-500 border-rose-500/20'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${health.status === 'ok' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                {health.status === 'ok' ? 'Pure Python Engine Ready' : 'Backend Offline'}
              </span>
            )}

            <button
              type="button"
              onClick={() => setShowKeys((s) => !s)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 hover:border-rose-500/60"
            >
              <KeyRound className="w-3.5 h-3.5 text-rose-500" />
              <span>SERP Key</span>
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800"
              title="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {showKeys && (
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold">SERP_API_KEY (SerpApi / Serper — Only needed for Product Name &amp; Photo Search)</label>
              <span className="text-[10px] font-mono text-slate-400">
                {health?.serp_configured ? 'Active in backend .env' : 'Not set in .env'}
              </span>
            </div>
            <input
              type="password"
              value={serpKey}
              onChange={(e) => setSerpKey(e.target.value)}
              placeholder="Optional override for SERP_API_KEY..."
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono"
            />
          </div>
        )}

        {/* Input Tabs Console */}
        <form
          onSubmit={handleScrape}
          className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-5"
        >
          <div className="inline-flex flex-wrap p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 gap-1">
            {[
              { id: 'url', label: 'Product Link', icon: Link2 },
              { id: 'name', label: 'Product Name', icon: Search },
              { id: 'photo', label: 'Upload Photo', icon: ImagePlus }
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setInputTab(tab.id)}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all ${
                    inputTab === tab.id
                      ? 'bg-white dark:bg-slate-800 text-rose-600 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 text-rose-500" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {inputTab === 'url' && (
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="url"
                value={productUrl}
                onChange={(e) => setProductUrl(e.target.value)}
                placeholder="Paste direct product URL (Shopify, manufacturer specs, e-commerce store...)"
                className="flex-1 px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:border-rose-500"
              />
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shadow-lg shadow-rose-600/20 disabled:opacity-50 flex items-center justify-center gap-2 shrink-0"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Layers className="w-4 h-4" />}
                <span>{loading ? 'Extracting...' : 'Run Waterfall Scrape'}</span>
              </button>
            </div>
          )}

          {inputTab === 'name' && (
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="Enter exact product name (requires SERP_API_KEY or OPENSERP_URL)..."
                className="flex-1 px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:border-rose-500"
              />
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shadow-lg shadow-rose-600/20 disabled:opacity-50 flex items-center justify-center gap-2 shrink-0"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                <span>{loading ? 'Resolving...' : 'Find & Scrape'}</span>
              </button>
            </div>
          )}

          {inputTab === 'photo' && (
            <div className="space-y-4">
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  handlePhotoPick(e.dataTransfer.files?.[0]);
                }}
                className={`block border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-colors ${
                  dragActive
                    ? 'border-rose-500 bg-rose-500/10'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-rose-500/60'
                }`}
              >
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handlePhotoPick(e.target.files?.[0])}
                />
                {photoPreview ? (
                  <div className="flex flex-col items-center gap-3">
                    <img src={photoPreview} alt="Upload preview" className="max-h-44 rounded-xl object-contain border border-slate-700" />
                    <span className="text-xs text-slate-400">{photoFile?.name} • Click or drop to replace</span>
                  </div>
                ) : (
                  <div className="space-y-2 py-3">
                    <Upload className="w-8 h-8 text-rose-500 mx-auto" />
                    <p className="text-sm font-semibold">Drag &amp; drop a product photo (for SerpApi Google Lens lookup)</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Requires SERP_API_KEY and either a public image URL below or PUBLIC_BASE_URL configured.
                    </p>
                  </div>
                )}
              </label>

              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="url"
                  value={photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                  placeholder="Or paste public image URL for SerpApi Google Lens..."
                  className="flex-1 px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
                />
                <button
                  type="submit"
                  disabled={loading || (!photoFile && !photoUrl.trim())}
                  className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shadow-lg shadow-rose-600/20 disabled:opacity-50 flex items-center justify-center gap-2 shrink-0"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
                  <span>{loading ? 'Searching Lens...' : 'Lens Match & Scrape'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Tier-Based Extraction Progress */}
          {loading && (
            <div className="p-4 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-rose-500 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {TIER_STAGES[stageIdx]}
                </span>
                <span className="font-mono text-slate-400">Tier {stageIdx + 1} / 3</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {TIER_STAGES.map((st, idx) => (
                  <div
                    key={st}
                    className={`h-1.5 rounded-full transition-all ${
                      idx <= stageIdx ? 'bg-rose-500' : 'bg-slate-300 dark:bg-slate-800'
                    }`}
                  />
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-start gap-2.5">
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {warnings.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-300 text-xs space-y-1">
              {warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}
        </form>

        {/* Extracted Result Panel */}
        {result && (
          <section className="space-y-4">
            {/* Switchable Tabs + Export Controls */}
            <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                {[
                  { id: 'card', label: 'Visual Product Card', icon: LayoutGrid },
                  { id: 'json', label: 'Raw JSON', icon: Code2 },
                  { id: 'markdown', label: 'Verify (.md)', icon: FileText }
                ].map((v) => {
                  const Icon = v.icon;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setResultView(v.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
                        resultView === v.id
                          ? 'bg-white dark:bg-slate-800 text-rose-600 dark:text-white shadow-sm'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 text-rose-500" />
                      <span>{v.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownload('/api/export/csv', 'product_variants.csv')}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 hover:border-emerald-500/60"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Download .csv</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload('/api/export/json', 'product_data.json')}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 hover:border-rose-500/60"
                >
                  <Download className="w-3.5 h-3.5 text-rose-500" />
                  <span>Download .json</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload('/api/export/markdown', 'product_verification.md')}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 hover:border-sky-500/60"
                >
                  <FileText className="w-3.5 h-3.5 text-sky-400" />
                  <span>Download .md</span>
                </button>
                <button
                  type="button"
                  disabled={pushStatus?.loading}
                  onClick={handlePushToHighOnTek}
                  className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{pushStatus?.loading ? 'Pushing...' : 'Push to HighOnTek'}</span>
                </button>
              </div>
            </div>

            {pushStatus?.message && (
              <div
                className={`p-3.5 rounded-xl text-xs flex items-center gap-2 border ${
                  pushStatus.success
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-500'
                }`}
              >
                {pushStatus.success ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
                <span>{pushStatus.message}</span>
              </div>
            )}

            {/* View 1: Visual Product Card View */}
            {resultView === 'card' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Details & Specs Main Column */}
                <div className="lg:col-span-8 space-y-5">
                  <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="text-xs font-mono uppercase tracking-wider text-rose-500 font-bold">
                          {result.brand || 'Unbranded'}
                        </span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold border ${methodBadge.cls}`}>
                          {methodBadge.label}
                        </span>
                      </div>
                      {result.source_url && (
                        <a
                          href={result.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-slate-400 hover:text-rose-500 inline-flex items-center gap-1"
                        >
                          <span>Source Page</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>

                    <h2 className="text-xl sm:text-2xl font-bold leading-snug">{result.title}</h2>

                    <div className="text-2xl font-extrabold text-emerald-500">
                      {formatPrice(
                        selectedVariantIdx >= 0 && result.variants[selectedVariantIdx]?.price != null
                          ? result.variants[selectedVariantIdx].price
                          : result.base_price,
                        selectedVariantIdx >= 0 && result.variants[selectedVariantIdx]?.currency
                          ? result.variants[selectedVariantIdx].currency
                          : result.currency
                      )}
                    </div>

                    {result.description && (
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
                        {result.description}
                      </p>
                    )}
                  </div>

                  {/* Color/Size Variants Pills */}
                  {result.variants?.length > 0 && (
                    <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Product Variants ({result.variants.length})
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {result.variants.map((v, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setSelectedVariantIdx(idx)}
                            className={`px-3 py-2 rounded-xl border text-left flex items-center gap-2.5 transition-all ${
                              selectedVariantIdx === idx
                                ? 'border-rose-500 bg-rose-500/10'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-slate-400'
                            }`}
                          >
                            {v.variant_image_url && (
                              <img src={v.variant_image_url} alt={v.color_name || v.sku || 'Variant'} className="w-8 h-8 rounded object-contain bg-white p-0.5 shrink-0" />
                            )}
                            <div>
                              <div className="text-xs font-bold">
                                {[v.color_name, v.size].filter(Boolean).join(' • ') || v.sku || `Variant #${idx + 1}`}
                              </div>
                              <div className="flex items-center gap-2 text-[11px] mt-0.5">
                                <span className="font-mono font-semibold text-emerald-500">
                                  {formatPrice(v.price, v.currency || result.currency)}
                                </span>
                                {v.in_stock !== null && v.in_stock !== undefined && (
                                  <span
                                    className={`px-1.5 py-0.2 rounded text-[10px] font-semibold ${
                                      v.in_stock ? 'bg-emerald-500/15 text-emerald-500' : 'bg-rose-500/15 text-rose-500'
                                    }`}
                                  >
                                    {v.in_stock ? 'In Stock' : 'Out of Stock'}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Specifications Key-Value Table */}
                  <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Technical Specifications ({specEntries.length})
                    </h3>
                    {specEntries.length > 0 ? (
                      <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden text-xs">
                        {specEntries.map(([k, v]) => (
                          <div key={k} className="grid grid-cols-12 bg-slate-50/50 dark:bg-slate-950/50">
                            <div className="col-span-5 p-2.5 font-semibold text-slate-500 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800">
                              {k}
                            </div>
                            <div className="col-span-7 p-2.5 font-medium">{v}</div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">No key-value specification rows found on this page.</p>
                    )}
                  </div>
                </div>

                {/* Secondary Images Column */}
                <div className="lg:col-span-4 space-y-3">
                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Main Images ({allDisplayImages.length})
                    </h3>
                    <div className="h-64 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex items-center justify-center overflow-hidden">
                      {activeImgUrl ? (
                        <img src={activeImgUrl} alt={result.title} className="max-h-full max-w-full object-contain" />
                      ) : (
                        <span className="text-xs text-slate-400">No images extracted</span>
                      )}
                    </div>
                    {allDisplayImages.length > 1 && (
                      <div className="flex gap-2 overflow-x-auto pb-1">
                        {allDisplayImages.map((imgUrl, idx) => (
                          <button
                            key={`${imgUrl}-${idx}`}
                            type="button"
                            onClick={() => {
                              setSelectedVariantIdx(-1);
                              setActiveImageIdx(idx);
                            }}
                            className={`w-14 h-14 rounded-lg border p-1 bg-white dark:bg-slate-950 shrink-0 ${
                              selectedVariantIdx === -1 && activeImageIdx === idx
                                ? 'border-rose-500 ring-2 ring-rose-500/30'
                                : 'border-slate-200 dark:border-slate-800 opacity-75 hover:opacity-100'
                            }`}
                          >
                            <img src={imgUrl} alt={`Thumb ${idx + 1}`} className="w-full h-full object-contain" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* View 2: Raw JSON View */}
            {resultView === 'json' && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 overflow-hidden shadow-sm">
                <div className="px-4 py-2.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-900">
                  <span className="text-xs font-mono text-slate-400">product_data.json • {methodBadge.label}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(JSON.stringify(result, null, 2), 'json')}
                      className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1.5"
                    >
                      {copiedType === 'json' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedType === 'json' ? 'Copied' : 'Copy JSON'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload('/api/export/json', 'product_data.json')}
                      className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download .json</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload('/api/export/csv', 'product_variants.csv')}
                      className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>Download .csv</span>
                    </button>
                  </div>
                </div>
                <pre
                  className="p-4 text-xs font-mono overflow-auto max-h-[68vh] leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: syntaxHighlightJson(result) }}
                />
              </div>
            )}

            {/* View 3: Markdown (.md) Verification View */}
            {resultView === 'markdown' && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
                <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950">
                  <span className="text-xs font-mono text-slate-500">product_verification.md</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(markdownText, 'md')}
                    className="px-3 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-xs font-semibold flex items-center gap-1.5"
                  >
                    {copiedType === 'md' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedType === 'md' ? 'Copied' : 'Copy Markdown'}</span>
                  </button>
                </div>
                <pre className="p-4 text-xs font-mono overflow-auto max-h-[68vh] whitespace-pre-wrap leading-relaxed">
                  {markdownText || 'Generating verification Markdown...'}
                </pre>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
