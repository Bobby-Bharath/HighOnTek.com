import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  RotateCw,
  RotateCcw,
  FlipHorizontal,
  FlipVertical,
  Crop,
  Droplets,
  Sparkles,
  Check,
  Undo2,
  ShieldCheck,
  Sun,
  Contrast
} from 'lucide-react';
import { optimizeAndUploadImage } from '../../utils/imageProcessor';

const ASPECT_PRESETS = [
  { id: 'FREE', label: 'Free', ratio: null },
  { id: '1:1', label: '1:1 Square', ratio: 1 },
  { id: '4:3', label: '4:3 Card', ratio: 4 / 3 },
  { id: '16:9', label: '16:9 Wide', ratio: 16 / 9 }
];

export default function ImageEditorModal({ isOpen, imageUrl, itemId, onClose, onSaved }) {
  const canvasRef = useRef(null);
  const [loadedImg, setLoadedImg] = useState(null);
  const [loadError, setLoadError] = useState(null);

  const [rotation, setRotation] = useState(0); // 0, 90, 180, 270
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [watermark, setWatermark] = useState(false);

  // Tool mode: 'VIEW' | 'CROP' | 'BLUR'
  const [tool, setTool] = useState('VIEW');
  const [aspectPreset, setAspectPreset] = useState('FREE');
  // Normalized crop rectangle [0..1]
  const [cropRect, setCropRect] = useState(null);
  const [dragStart, setDragStart] = useState(null);

  // Redact/blur spots in normalized base-canvas coordinates [{ x, y, r }]
  const [blurSpots, setBlurSpots] = useState([]);
  const [brushRadius, setBrushRadius] = useState(0.045);
  const [isPainting, setIsPainting] = useState(false);

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen || !imageUrl) return;
    setLoadError(null);
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setBrightness(100);
    setContrast(100);
    setWatermark(false);
    setTool('VIEW');
    setCropRect(null);
    setBlurSpots([]);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setLoadedImg(img);
    img.onerror = () => setLoadError('Could not load image into canvas (check CORS on external URLs or upload local file).');
    img.src = imageUrl;
  }, [isOpen, imageUrl]);

  // Compute oriented canvas dimensions
  const getOrientedDimensions = useCallback(() => {
    if (!loadedImg) return { w: 800, h: 600 };
    const isSwapped = rotation % 180 !== 0;
    const rawW = isSwapped ? loadedImg.naturalHeight : loadedImg.naturalWidth;
    const rawH = isSwapped ? loadedImg.naturalWidth : loadedImg.naturalHeight;
    const maxPreview = 900;
    const scale = Math.min(1, maxPreview / Math.max(rawW, rawH));
    return {
      w: Math.max(1, Math.round(rawW * scale)),
      h: Math.max(1, Math.round(rawH * scale)),
      fullW: rawW,
      fullH: rawH
    };
  }, [loadedImg, rotation]);

  const drawComposite = useCallback(
    (targetCanvas, w, h, includeOverlay = true) => {
      if (!loadedImg || !targetCanvas) return;
      targetCanvas.width = w;
      targetCanvas.height = h;
      const ctx = targetCanvas.getContext('2d');
      ctx.clearRect(0, 0, w, h);

      ctx.save();
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
      ctx.translate(w / 2, h / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);

      const drawW = rotation % 180 !== 0 ? h : w;
      const drawH = rotation % 180 !== 0 ? w : h;
      ctx.drawImage(loadedImg, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      // Apply pixelation/blur spots cleanly for redacting serials or bills
      if (blurSpots.length > 0) {
        const block = Math.max(8, Math.round(Math.min(w, h) * 0.018));
        const off = document.createElement('canvas');
        off.width = Math.max(1, Math.round(w / block));
        off.height = Math.max(1, Math.round(h / block));
        const octx = off.getContext('2d');
        octx.imageSmoothingEnabled = true;
        octx.drawImage(targetCanvas, 0, 0, off.width, off.height);

        for (const spot of blurSpots) {
          const cx = spot.x * w;
          const cy = spot.y * h;
          const rad = spot.r * Math.max(w, h);
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.clip();
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(off, 0, 0, w, h);
          ctx.restore();
        }
      }

      if (watermark) {
        const fontSize = Math.max(12, Math.round(Math.min(w, h) * 0.032));
        ctx.save();
        ctx.font = `700 ${fontSize}px Inter, sans-serif`;
        const label = 'HIGHONTEK VERIFIED';
        const padX = fontSize * 0.65;
        const padY = fontSize * 0.4;
        const metrics = ctx.measureText(label);
        const boxW = metrics.width + padX * 2;
        const boxH = fontSize + padY * 2;
        const x = w - boxW - fontSize * 0.8;
        const y = h - boxH - fontSize * 0.8;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.beginPath();
        ctx.roundRect(x, y, boxW, boxH, 8);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.fillText(label, x + padX, y + padY + fontSize * 0.82);
        ctx.restore();
      }

      if (includeOverlay && cropRect && cropRect.w > 0.01 && cropRect.h > 0.01) {
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
        const rx = cropRect.x * w;
        const ry = cropRect.y * h;
        const rw = cropRect.w * w;
        const rh = cropRect.h * h;
        ctx.fillRect(0, 0, w, ry);
        ctx.fillRect(0, ry + rh, w, h - (ry + rh));
        ctx.fillRect(0, ry, rx, rh);
        ctx.fillRect(rx + rw, ry, w - (rx + rw), rh);

        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.strokeRect(rx, ry, rw, rh);
        ctx.restore();
      }
    },
    [loadedImg, rotation, flipH, flipV, brightness, contrast, blurSpots, watermark, cropRect]
  );

  useEffect(() => {
    if (!loadedImg || !canvasRef.current) return;
    const { w, h } = getOrientedDimensions();
    drawComposite(canvasRef.current, w, h, true);
  }, [loadedImg, getOrientedDimensions, drawComposite]);

  const getPointerNorm = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (clientY - rect.top) / rect.height))
    };
  };

  const handlePointerDown = (e) => {
    if (!canvasRef.current) return;
    const pt = getPointerNorm(e);
    if (tool === 'BLUR') {
      setIsPainting(true);
      setBlurSpots((prev) => [...prev, { x: pt.x, y: pt.y, r: brushRadius }]);
    } else if (tool === 'CROP') {
      setDragStart(pt);
      setCropRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
    }
  };

  const handlePointerMove = (e) => {
    if (!canvasRef.current) return;
    const pt = getPointerNorm(e);
    if (tool === 'BLUR' && isPainting) {
      setBlurSpots((prev) => [...prev, { x: pt.x, y: pt.y, r: brushRadius }]);
    } else if (tool === 'CROP' && dragStart) {
      let w = Math.abs(pt.x - dragStart.x);
      let h = Math.abs(pt.y - dragStart.y);
      const { w: cw, h: ch } = getOrientedDimensions();
      const preset = ASPECT_PRESETS.find((p) => p.id === aspectPreset);
      if (preset?.ratio) {
        h = (w * cw) / (preset.ratio * ch);
      }
      const x = pt.x >= dragStart.x ? dragStart.x : Math.max(0, dragStart.x - w);
      const y = pt.y >= dragStart.y ? dragStart.y : Math.max(0, dragStart.y - h);
      setCropRect({
        x,
        y,
        w: Math.min(1 - x, w),
        h: Math.min(1 - y, h)
      });
    }
  };

  const handlePointerUp = () => {
    setIsPainting(false);
    setDragStart(null);
  };

  const handleSave = async () => {
    if (!loadedImg) return;
    setSaving(true);
    try {
      const { fullW, fullH } = getOrientedDimensions();
      const exportW = Math.min(1600, fullW);
      const exportH = Math.round((fullH / fullW) * exportW);

      const workCanvas = document.createElement('canvas');
      drawComposite(workCanvas, exportW, exportH, false);

      let finalCanvas = workCanvas;
      if (cropRect && cropRect.w > 0.05 && cropRect.h > 0.05) {
        const cx = Math.round(cropRect.x * exportW);
        const cy = Math.round(cropRect.y * exportH);
        const cw = Math.max(10, Math.round(cropRect.w * exportW));
        const ch = Math.max(10, Math.round(cropRect.h * exportH));
        finalCanvas = document.createElement('canvas');
        finalCanvas.width = cw;
        finalCanvas.height = ch;
        finalCanvas.getContext('2d').drawImage(workCanvas, cx, cy, cw, ch, 0, 0, cw, ch);
      }

      const blob = await new Promise((resolve) => finalCanvas.toBlob(resolve, 'image/webp', 0.9));
      const uploaded = await optimizeAndUploadImage(blob, {
        itemId,
        filename: `edited_${Date.now()}.webp`
      });
      onSaved(uploaded, imageUrl);
      onClose();
    } catch (err) {
      setLoadError(err.message || 'Failed to save edited image');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-ink/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-4xl bg-white rounded-2xl border border-hairline shadow-clean-xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-hairline flex items-center justify-between bg-subtle">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-red-primary" />
            <div>
              <h3 className="text-sm font-display font-bold text-ink">
                Web Image Studio &amp; Privacy Redactor
              </h3>
              <p className="text-[11px] text-muted">
                Crop, brighten, blur serials/bills, and auto-export fast WebP
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white text-secondary hover:text-ink border border-transparent hover:border-hairline"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="px-4 py-2.5 border-b border-hairline flex flex-wrap items-center gap-2 bg-white">
          <button
            type="button"
            onClick={() => setTool((t) => (t === 'CROP' ? 'VIEW' : 'CROP'))}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border ${
              tool === 'CROP' ? 'bg-red-light text-red-primary border-red-border' : 'bg-subtle text-secondary border-hairline'
            }`}
          >
            <Crop className="w-3.5 h-3.5" />
            Crop
          </button>

          {tool === 'CROP' && (
            <div className="flex items-center gap-1 bg-subtle px-1.5 py-1 rounded-lg border border-hairline">
              {ASPECT_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setAspectPreset(p.id)}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                    aspectPreset === p.id ? 'bg-white text-ink shadow-clean-xs' : 'text-muted'
                  }`}
                >
                  {p.label}
                </button>
              ))}
              {cropRect && (
                <button
                  type="button"
                  onClick={() => setCropRect(null)}
                  className="px-2 py-0.5 text-[11px] text-red-primary font-semibold"
                >
                  Clear
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setTool((t) => (t === 'BLUR' ? 'VIEW' : 'BLUR'))}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border ${
              tool === 'BLUR' ? 'bg-red-light text-red-primary border-red-border' : 'bg-subtle text-secondary border-hairline'
            }`}
          >
            <Droplets className="w-3.5 h-3.5" />
            Blur / Redact Brush
          </button>

          {blurSpots.length > 0 && (
            <button
              type="button"
              onClick={() => setBlurSpots((prev) => prev.slice(0, -1))}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-subtle text-secondary border border-hairline flex items-center gap-1"
            >
              <Undo2 className="w-3.5 h-3.5" /> Undo Blur
            </button>
          )}

          <div className="h-5 w-px bg-hairline mx-1 hidden sm:block" />

          <button
            type="button"
            onClick={() => setRotation((r) => (r + 270) % 360)}
            className="p-1.5 rounded-lg bg-subtle border border-hairline text-secondary hover:text-ink"
            title="Rotate Left 90°"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            className="p-1.5 rounded-lg bg-subtle border border-hairline text-secondary hover:text-ink"
            title="Rotate Right 90°"
          >
            <RotateCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setFlipH((f) => !f)}
            className={`p-1.5 rounded-lg border ${flipH ? 'bg-red-light text-red-primary border-red-border' : 'bg-subtle text-secondary border-hairline'}`}
            title="Flip Horizontal"
          >
            <FlipHorizontal className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setFlipV((f) => !f)}
            className={`p-1.5 rounded-lg border ${flipV ? 'bg-red-light text-red-primary border-red-border' : 'bg-subtle text-secondary border-hairline'}`}
            title="Flip Vertical"
          >
            <FlipVertical className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setWatermark((w) => !w)}
            className={`ml-auto px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border ${
              watermark ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-subtle text-secondary border-hairline'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Watermark
          </button>
        </div>

        {/* Canvas Workspace */}
        <div className="flex-1 overflow-auto bg-zinc-900/95 p-4 flex items-center justify-center min-h-[280px]">
          {loadError ? (
            <div className="max-w-md text-center p-6 rounded-xl bg-white text-ink text-xs space-y-2">
              <p className="font-bold text-red-primary">{loadError}</p>
              <p className="text-secondary">You can upload photos directly from your device for full canvas editing.</p>
            </div>
          ) : (
            <canvas
              ref={canvasRef}
              onMouseDown={handlePointerDown}
              onMouseMove={handlePointerMove}
              onMouseUp={handlePointerUp}
              onMouseLeave={handlePointerUp}
              onTouchStart={handlePointerDown}
              onTouchMove={handlePointerMove}
              onTouchEnd={handlePointerUp}
              className={`max-w-full max-h-[54vh] rounded-lg shadow-lg touch-none ${
                tool === 'CROP' ? 'cursor-crosshair' : tool === 'BLUR' ? 'cursor-cell' : 'cursor-default'
              }`}
            />
          )}
        </div>

        {/* Adjustments & Actions */}
        <div className="p-4 border-t border-hairline bg-white flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="flex items-center gap-2 text-secondary font-medium">
              <Sun className="w-3.5 h-3.5 text-amber-500" />
              <span>Bright {brightness}%</span>
              <input
                type="range"
                min="60"
                max="150"
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="w-24 accent-red-600"
              />
            </label>
            <label className="flex items-center gap-2 text-secondary font-medium">
              <Contrast className="w-3.5 h-3.5 text-ink" />
              <span>Contrast {contrast}%</span>
              <input
                type="range"
                min="60"
                max="150"
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="w-24 accent-red-600"
              />
            </label>
            {tool === 'BLUR' && (
              <label className="flex items-center gap-2 text-secondary font-medium">
                <span>Brush</span>
                <input
                  type="range"
                  min="0.02"
                  max="0.1"
                  step="0.01"
                  value={brushRadius}
                  onChange={(e) => setBrushRadius(Number(e.target.value))}
                  className="w-20 accent-red-600"
                />
              </label>
            )}
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-hairline text-xs font-semibold text-secondary hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving || !!loadError}
              onClick={handleSave}
              className="btn-red px-5 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{saving ? 'Converting WebP...' : 'Save WebP Changes'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
