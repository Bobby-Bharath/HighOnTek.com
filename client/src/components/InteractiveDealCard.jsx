import React, { useState, useEffect } from 'react';
import {
  Package,
  Store,
  Truck,
  QrCode,
  CreditCard,
  Banknote,
  Upload,
  CheckCircle2,
  XCircle,
  Edit3,
  Layers,
  Copy,
  Check,
  ShieldCheck,
  Clock,
  ExternalLink,
  AlertCircle
} from 'lucide-react';

const PAYMENT_LABELS = {
  UPI_QR: { label: 'UPI QR (Instant)', icon: QrCode },
  BANK_TRANSFER: { label: 'Bank / IMPS', icon: CreditCard },
  CASH_AT_PICKUP: { label: 'Cash at Pickup', icon: Banknote }
};

const DELIVERY_LABELS = {
  SELF_PICKUP: { label: 'Self-Pickup', sub: '₹0 • No tracking ID', icon: Store },
  BUYER_COURIER: { label: 'Buyer Courier / Porter', sub: '₹0 • Pickup status', icon: Package },
  HIGHONTEK_DELIVERY: { label: 'Company Delivery', sub: 'Tracking updated later', icon: Truck }
};

const ORIGIN_META = {
  SINGLE_SKU: { label: 'Direct SKU Desk', cls: 'bg-subtle text-secondary border-hairline' },
  WISHLIST_BUNDLE: { label: 'Wishlist Bundle', cls: 'bg-red-light text-red-primary border-red-border' },
  BUNDLE_FOLDER: { label: 'Bundle Folder', cls: 'bg-amber-50 text-amber-800 border-amber-200' }
};

export default function InteractiveDealCard({
  session,
  role = 'BUYER', // 'BUYER' | 'ADMIN'
  bookingOptions,
  onCounter,
  onModify,
  onCancel,
  onVerifyPayment,
  onRefreshSession
}) {
  const [busy, setBusy] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [showProofBox, setShowProofBox] = useState(false);
  const [utrInput, setUtrInput] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [addressInput, setAddressInput] = useState(session?.shipping_address || '');
  const [statusError, setStatusError] = useState(null);

  useEffect(() => {
    setAddressInput(session?.shipping_address || '');
  }, [session?.id, session?.shipping_address]);

  if (!session) return null;

  const isSold = session.status === 'SOLD';
  const isLocked = ['DROPPED', 'SOLD_TO_OTHER', 'CANCELLED', 'RETURNED'].includes(session.status);
  const isSettledOrClosed = isSold || isLocked;

  const items = (session.items && session.items.length > 0)
    ? session.items
    : [{
        id: session.item_id,
        sku: session.item_sku,
        title: session.item_title,
        thumbnail: session.item_thumbnail,
        asking_price: session.asking_price,
        negotiated_price: session.agreed_price || session.last_offer_amount || session.asking_price,
        condition_grade: session.condition_grade
      }];

  const hardwareSubtotal = items.reduce((sum, it) => {
    const p = it.negotiated_price ?? it.synced_negotiated_price ?? it.item_negotiated_price ?? it.asking_price ?? 0;
    return sum + Number(p);
  }, 0);

  const fType = session.fulfillment_type || bookingOptions?.default_delivery_method || 'SELF_PICKUP';
  const pMethod = session.payment_method || bookingOptions?.default_payment_method || 'UPI_QR';
  const shipFee = Number(session.shipping_fee || 0);
  const insFee = Number(session.insurance_fee || 0);
  const handFee = Number(session.handling_fee || 0);
  const grandTotal = session.agreed_price
    ? Number(session.agreed_price) + shipFee + insFee + handFee
    : (session.total_amount ?? (hardwareSubtotal + shipFee + insFee + handFee));

  const enabledPay = bookingOptions?.enabled_payment_methods || ['UPI_QR', 'BANK_TRANSFER', 'CASH_AT_PICKUP'];
  const enabledDel = bookingOptions?.enabled_delivery_methods || ['SELF_PICKUP', 'HIGHONTEK_DELIVERY', 'BUYER_COURIER'];
  const upiId = bookingOptions?.upi_id || 'highontek.store@okhdfcbank';

  const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent('HighOnTek')}&am=${grandTotal}&tn=${encodeURIComponent('Order ' + session.id)}&cu=INR`;
  const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(upiUri)}`;

  const originInfo = ORIGIN_META[session.origin_type] || (items.length > 1 ? ORIGIN_META.WISHLIST_BUNDLE : ORIGIN_META.SINGLE_SKU);

  const handleSelectDelivery = async (mode) => {
    if (isSettledOrClosed || busy) return;
    setBusy(true);
    setStatusError(null);
    try {
      const res = await fetch(`/api/sessions/${session.id}/fulfillment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fulfillmentType: mode,
          shippingAddress: addressInput,
          senderRole: role
        })
      });
      if (!res.ok) throw new Error(await res.text());
      onRefreshSession?.();
    } catch (e) {
      setStatusError(e.message || 'Unable to change delivery option');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectPayment = async (mode) => {
    if (isSettledOrClosed || busy) return;
    setBusy(true);
    setStatusError(null);
    try {
      const res = await fetch(`/api/sessions/${session.id}/payment-method`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentMethod: mode,
          senderRole: role
        })
      });
      if (!res.ok) throw new Error(await res.text());
      onRefreshSession?.();
    } catch (e) {
      setStatusError(e.message || 'Unable to switch payment method');
    } finally {
      setBusy(false);
    }
  };

  const handleProofFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProof(true);
    setStatusError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/media/payment-proof', { method: 'POST', body: fd });
      if (!res.ok) throw new Error('Failed to upload screenshot');
      const data = await res.json();
      setProofUrl(data.url);
    } catch (err) {
      setStatusError(err.message);
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSubmitProof = async (e) => {
    e.preventDefault();
    if ((!utrInput.trim() && !proofUrl) || busy) return;
    setBusy(true);
    setStatusError(null);
    try {
      const res = await fetch(`/api/sessions/${session.id}/submit-payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderRole: role,
          utr: utrInput.trim(),
          screenshotUrl: proofUrl,
          shippingAddress: addressInput
        })
      });
      if (!res.ok) throw new Error(await res.text());
      setShowProofBox(false);
      setUtrInput('');
      setProofUrl('');
      onRefreshSession?.();
    } catch (err) {
      setStatusError(err.message || 'Could not submit payment proof');
    } finally {
      setBusy(false);
    }
  };

  const handleMarkPickedUp = async (nextStatus) => {
    if (busy) return;
    setBusy(true);
    try {
      await fetch(`/api/admin/orders/${session.id}/pickup-status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pickupStatus: nextStatus })
      });
      onRefreshSession?.();
    } finally {
      setBusy(false);
    }
  };

  const hasSubmittedProof = Boolean(session.payment_utr || session.payment_screenshot);

  return (
    <div className="bg-white rounded-2xl border border-hairline shadow-clean-sm overflow-hidden text-xs">
      {/* Top Deal Identity & Status Strip */}
      <div className="px-4 py-2.5 bg-subtle/80 border-b border-hairline flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="px-2 py-0.5 rounded-md bg-white border border-hairline font-mono font-bold text-[10px] text-ink">
            #{session.id}
          </span>
          <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${originInfo.cls}`}>
            {originInfo.label}
          </span>
          <span className="text-[11px] font-semibold text-secondary">
            {items.length} Hardware Unit{items.length > 1 ? 's' : ''}
          </span>
        </div>

        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${
          isSold
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : isLocked
            ? 'bg-zinc-100 text-zinc-600 border-zinc-200'
            : session.status === 'PAYMENT_PENDING'
            ? 'bg-amber-50 text-amber-800 border-amber-200'
            : 'bg-red-light text-red-primary border-red-border'
        }`}>
          {session.status}
        </span>
      </div>

      <div className="p-3.5 space-y-3">
        {/* Hardware Products in Deal */}
        <div className="divide-y divide-hairline bg-subtle/40 rounded-xl border border-hairline px-3">
          {items.map((it, idx) => {
            const ask = Number(it.asking_price || 0);
            const curr = Number(it.negotiated_price ?? it.synced_negotiated_price ?? it.item_negotiated_price ?? ask);
            return (
              <div key={it.id || idx} className="py-2 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={it.thumbnail || session.item_thumbnail}
                    alt={it.title}
                    className="w-9 h-9 rounded-lg object-contain bg-white border border-hairline p-0.5 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-ink truncate">{it.title}</div>
                    <div className="text-[10px] font-mono text-muted">
                      SKU: {it.sku} {it.condition_grade ? `• ${it.condition_grade}` : ''}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-display font-extrabold text-ink">
                    ₹{curr.toLocaleString('en-IN')}
                  </div>
                  {curr < ask && (
                    <div className="text-[10px] text-muted line-through">
                      ₹{ask.toLocaleString('en-IN')}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bill Summary Strip */}
        <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-subtle/60 border border-hairline">
          <div>
            <span className="text-[10px] text-muted uppercase block">Hardware</span>
            <span className="font-display font-bold text-ink">₹{hardwareSubtotal.toLocaleString('en-IN')}</span>
          </div>
          <div>
            <span className="text-[10px] text-muted uppercase block">Logistics &amp; Fee</span>
            <span className="font-display font-bold text-ink">
              {shipFee + insFee + handFee > 0 ? `+₹${(shipFee + insFee + handFee).toLocaleString('en-IN')}` : '₹0 (Free)'}
            </span>
          </div>
          <div className="text-right">
            <span className="text-[10px] text-red-primary uppercase font-bold block">Total Bill</span>
            <span className="font-display font-extrabold text-sm text-red-primary">
              ₹{grandTotal.toLocaleString('en-IN')}
            </span>
          </div>
        </div>

        {/* Interactive Delivery & Payment Mode Selectors (when active) */}
        {!isSettledOrClosed && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Delivery Selector */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase text-secondary tracking-wider">
                Delivery / Pickup Mode
              </div>
              <div className="space-y-1">
                {enabledDel.map((mode) => {
                  const cfg = DELIVERY_LABELS[mode] || { label: mode, sub: '', icon: Truck };
                  const Icon = cfg.icon;
                  const active = fType === mode;
                  const isDef = bookingOptions?.default_delivery_method === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      disabled={busy}
                      onClick={() => handleSelectDelivery(mode)}
                      className={`w-full px-2.5 py-1.5 rounded-xl border text-left flex items-center justify-between transition-all ${
                        active
                          ? 'bg-red-light/60 border-red-primary text-ink shadow-clean-xs'
                          : 'bg-white border-hairline text-secondary hover:border-zinc-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-red-primary' : 'text-muted'}`} />
                        <div className="truncate">
                          <span className="font-bold text-[11px] block truncate">{cfg.label}</span>
                          <span className="text-[9px] text-muted block">{cfg.sub}</span>
                        </div>
                      </div>
                      {isDef && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-white border border-hairline font-mono text-muted shrink-0">
                          Default
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Payment Selector */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase text-secondary tracking-wider">
                Payment Mode
              </div>
              <div className="space-y-1">
                {enabledPay.map((mode) => {
                  const cfg = PAYMENT_LABELS[mode] || { label: mode, icon: CreditCard };
                  const Icon = cfg.icon;
                  const active = pMethod === mode;
                  const isDef = bookingOptions?.default_payment_method === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      disabled={busy}
                      onClick={() => handleSelectPayment(mode)}
                      className={`w-full px-2.5 py-1.5 rounded-xl border text-left flex items-center justify-between transition-all ${
                        active
                          ? 'bg-emerald-50 border-emerald-500 text-ink shadow-clean-xs'
                          : 'bg-white border-hairline text-secondary hover:border-zinc-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-emerald-700' : 'text-muted'}`} />
                        <span className="font-bold text-[11px] truncate">{cfg.label}</span>
                      </div>
                      {isDef && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-white border border-hairline font-mono text-muted shrink-0">
                          Default
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Auto-Generated UPI QR Payment Panel (when UPI_QR selected & not settled) */}
        {!isSettledOrClosed && pMethod === 'UPI_QR' && (
          <div className="p-3 rounded-xl bg-subtle/70 border border-red-border flex flex-col sm:flex-row items-center gap-3">
            <img
              src={qrImgUrl}
              alt="HighOnTek Bill UPI QR"
              className="w-24 h-24 rounded-lg bg-white p-1 border border-hairline shrink-0"
            />
            <div className="flex-1 space-y-1.5 text-center sm:text-left">
              <div className="font-display font-bold text-ink text-xs">
                Instant UPI QR for ₹{grandTotal.toLocaleString('en-IN')}
              </div>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
                <span className="px-2 py-0.5 rounded bg-white border border-hairline font-mono text-[11px] font-bold text-ink">
                  {upiId}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(upiId);
                    setCopiedUpi(true);
                    setTimeout(() => setCopiedUpi(false), 1800);
                  }}
                  className="px-2 py-0.5 rounded bg-white border border-hairline text-[10px] font-semibold text-secondary hover:text-ink inline-flex items-center gap-1"
                >
                  {copiedUpi ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedUpi ? 'Copied' : 'Copy UPI'}</span>
                </button>
              </div>
              <p className="text-[10px] text-secondary">
                Scan QR with GPay/PhonePe/Paytm. Exact bill ₹{grandTotal.toLocaleString('en-IN')} is pre-filled. Upload screenshot or Transaction/UTR ID below.
              </p>
            </div>
          </div>
        )}

        {/* Submitted Payment Proof + Admin Confirmation */}
        {hasSubmittedProof && (
          <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-[11px] font-bold text-blue-900 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                <span>Payment Proof On File</span>
              </div>
              {session.payment_utr && (
                <div className="text-[11px] font-mono text-ink">
                  UTR / Txn ID: <strong>{session.payment_utr}</strong>
                </div>
              )}
              {session.payment_screenshot && (
                <a
                  href={session.payment_screenshot}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-blue-700 font-semibold hover:underline"
                >
                  <span>View Payment Screenshot</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            {role === 'ADMIN' && !isSold && !isLocked && (
              <button
                type="button"
                onClick={onVerifyPayment}
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-clean-sm flex items-center gap-1.5 shrink-0"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirm Payment &amp; Place Order</span>
              </button>
            )}
          </div>
        )}

        {/* Buyer Proof Submission Drawer */}
        {role === 'BUYER' && !isSettledOrClosed && pMethod !== 'CASH_AT_PICKUP' && (
          <div>
            {!showProofBox ? (
              <button
                type="button"
                onClick={() => setShowProofBox(true)}
                className="w-full py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-clean-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{hasSubmittedProof ? 'Update Payment Screenshot / UTR' : 'Upload Payment Screenshot / Enter Transaction ID'}</span>
              </button>
            ) : (
              <form onSubmit={handleSubmitProof} className="p-3 rounded-xl bg-subtle border border-hairline space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-secondary block mb-1">Transaction / UTR ID (Optional if screenshot uploaded)</label>
                    <input
                      type="text"
                      value={utrInput}
                      onChange={(e) => setUtrInput(e.target.value)}
                      placeholder="e.g. 431289012345"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-hairline font-mono text-xs text-ink"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-secondary block mb-1">Payment Screenshot</label>
                    <label className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-dashed border-red-border hover:border-red-primary cursor-pointer text-[11px] font-semibold text-ink">
                      <Upload className="w-3.5 h-3.5 text-red-primary" />
                      <span>{uploadingProof ? 'Uploading...' : proofUrl ? 'Screenshot Attached ✓' : 'Attach Image'}</span>
                      <input type="file" accept="image/*" className="hidden" onChange={handleProofFileChange} />
                    </label>
                  </div>
                </div>
                {fType === 'HIGHONTEK_DELIVERY' && (
                  <input
                    type="text"
                    value={addressInput}
                    onChange={(e) => setAddressInput(e.target.value)}
                    placeholder="Delivery address & pincode..."
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-hairline text-xs text-ink"
                  />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowProofBox(false)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-hairline text-xs text-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy || uploadingProof || (!utrInput.trim() && !proofUrl)}
                    className="flex-1 py-1.5 rounded-lg btn-red text-white font-bold text-xs disabled:opacity-40"
                  >
                    {busy ? 'Submitting...' : 'Send Payment Proof for Verification'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Cash at Pickup Admin quick confirm */}
        {role === 'ADMIN' && !isSold && !isLocked && pMethod === 'CASH_AT_PICKUP' && !hasSubmittedProof && (
          <button
            type="button"
            onClick={onVerifyPayment}
            className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Confirm Cash Payment &amp; Place Order</span>
          </button>
        )}

        {/* Post-Settlement Logistics Banner */}
        {isSold && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2">
            {fType === 'SELF_PICKUP' ? (
              <div className="flex items-center gap-2 text-emerald-900 text-xs font-semibold">
                <Store className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Self-Pickup Confirmed — Collect from HighOnTek Verification Lab (No tracking ID).</span>
              </div>
            ) : fType === 'BUYER_COURIER' ? (
              <>
                <div className="flex items-center gap-2 text-emerald-900 text-xs font-semibold">
                  <Package className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    Pickup Status:{' '}
                    <strong className="uppercase">
                      {session.pickup_status === 'PICKED_UP_FROM_HIGHONTEK' ? 'Picked Up From HighOnTek' : 'Ready for Pickup'}
                    </strong>
                  </span>
                </div>
                {role === 'ADMIN' && session.pickup_status !== 'PICKED_UP_FROM_HIGHONTEK' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleMarkPickedUp('PICKED_UP_FROM_HIGHONTEK')}
                    className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold"
                  >
                    Mark Picked Up
                  </button>
                )}
              </>
            ) : (
              <div className="flex items-center gap-2 text-emerald-900 text-xs font-semibold">
                <Truck className="w-4 h-4 text-emerald-700 shrink-0" />
                {session.tracking_number ? (
                  <span>Dispatched via {session.carrier || 'Express'} • AWB: <strong className="font-mono">{session.tracking_number}</strong></span>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    Transport arrangement in progress — Admin will update Tracking ID shortly.
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {statusError && (
          <div className="p-2 rounded-lg bg-red-light border border-red-border text-red-primary text-[11px] flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{statusError}</span>
          </div>
        )}

        {/* Bottom Deal Actions Row (Counter / Modify / Cancel) */}
        {!isSettledOrClosed && (
          <div className="pt-2 border-t border-hairline flex flex-wrap items-center gap-2">
            {onCounter && (
              <button
                type="button"
                onClick={onCounter}
                className="px-3 py-1.5 rounded-xl bg-ink hover:bg-zinc-800 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Counter Offer</span>
              </button>
            )}
            {onModify && (
              <button
                type="button"
                onClick={onModify}
                className="px-3 py-1.5 rounded-xl bg-subtle hover:bg-zinc-200 border border-hairline text-ink font-semibold text-xs flex items-center gap-1.5 transition-colors"
              >
                <Layers className="w-3.5 h-3.5 text-red-primary" />
                <span>Modify Items</span>
              </button>
            )}
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="ml-auto px-3 py-1.5 rounded-xl bg-white hover:bg-red-light border border-hairline hover:border-red-border text-secondary hover:text-red-primary font-semibold text-xs flex items-center gap-1 transition-colors"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Cancel Deal</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
