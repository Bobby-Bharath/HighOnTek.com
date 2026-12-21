/**
 * Client-side Web-Friendly Image Pipeline
 * - Resizes high-res DSLR/phone photos to web-friendly max dimensions
 * - Re-draws through HTML5 Canvas (automatically strips EXIF GPS/device tags)
 * - Encodes both full (1600px) & thumb (480px) WebP variants before upload
 */

const loadImageElement = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });

const canvasToBlob = (canvas, type = 'image/webp', quality = 0.85) =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode image canvas'));
      },
      type,
      quality
    );
  });

const renderScaledCanvas = (img, maxEdge) => {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const scale = Math.min(1, maxEdge / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);
  return canvas;
};

export async function optimizeAndUploadImage(fileOrBlob, { itemId = '', filename } = {}) {
  const objectUrl = URL.createObjectURL(fileOrBlob);
  try {
    const img = await loadImageElement(objectUrl);
    const fullCanvas = renderScaledCanvas(img, 1600);
    const thumbCanvas = renderScaledCanvas(img, 480);

    const [fullBlob, thumbBlob] = await Promise.all([
      canvasToBlob(fullCanvas, 'image/webp', 0.85),
      canvasToBlob(thumbCanvas, 'image/webp', 0.80)
    ]);

    const baseName = (filename || fileOrBlob.name || 'hardware_photo')
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_');

    const formData = new FormData();
    formData.append('file', fullBlob, `${baseName}.webp`);
    formData.append('thumb', thumbBlob, `${baseName}_thumb.webp`);
    if (itemId) formData.append('itemId', itemId);
    formData.append('width', String(fullCanvas.width));
    formData.append('height', String(fullCanvas.height));

    const res = await fetch('/api/admin/media/upload', {
      method: 'POST',
      body: formData
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(errText || 'Upload failed');
    }

    return await res.json();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function formatBytes(bytes = 0) {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
