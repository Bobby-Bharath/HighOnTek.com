import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { 
  Package, 
  Truck, 
  CheckCircle2, 
  Clock, 
  IndianRupee, 
  Copy, 
  Check, 
  ExternalLink, 
  ShieldCheck, 
  MessageSquare, 
  ArrowRight,
  FileCheck,
  AlertCircle,
  Activity,
  Layers,
  Sparkles,
  RotateCcw,
  Ban,
  AlertTriangle,
  Receipt,
  X,
  Store,
  MapPin,
  Tag
} from 'lucide-react';
import { sound } from '../utils/audio';

const safePlay = (fn) => {
  try {
    if (typeof fn === 'function') fn();
  } catch {}
};

export default function OrdersPage() {
  const { currentUser: authUser, openAuthModal } = useAuth();
  const { 
    openNegotiation, 
    setActiveSessionId, 
    setChatDrawerOpen,
    openDiagModal,
    items: catalogueItems
  } = useApp();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('ALL'); // 'ALL', 'ACTIVE', 'SETTLED'
  const [fulfillmentFilter, setFulfillmentFilter] = useState('ALL'); // 'ALL', 'SELF_PICKUP', 'BUYER_COURIER', 'HIGHONTEK_DELIVERY'
  const [copiedUtr, setCopiedUtr] = useState(null);
  const [copiedTracking, setCopiedTracking] = useState(null);
  // Cancellation Modal State
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [selectedCancelOrder, setSelectedCancelOrder] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelLoading, setCancelLoading] = useState(false);

  // Return Modal State
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [selectedReturnOrder, setSelectedReturnOrder] = useState(null);
  const [returnReason, setReturnReason] = useState('');
  const [returnDefectNotes, setReturnDefectNotes] = useState('');
  const [returnLoading, setReturnLoading] = useState(false);


  const navigate = useNavigate();

  const fetchOrders = useCallback(async () => {
    if (!authUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/sessions/orders?buyerId=${authUser.id}`);
      if (res.ok) {
        const data = await res.json();
        setOrders(data);
      } else {
        // Fallback to general sessions
        const altRes = await fetch(`/api/sessions?userId=${authUser.id}&role=BUYER`);
        if (altRes.ok) {
          const allSessions = await altRes.json();
          const filtered = allSessions.filter(s => 
            s.status === 'AGREED' || s.status === 'PAYMENT_PENDING' || s.status === 'SOLD'
          );
          setOrders(filtered);
        }
      }
    } catch (err) {
      console.error('Failed to load orders:', err);
    } finally {
      setLoading(false);
    }
  }, [authUser]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const copyText = (text, id, type) => {
    navigator.clipboard.writeText(text);
    safePlay(() => sound?.playMechanicalClick?.());
    if (type === 'utr') {
      setCopiedUtr(id);
      setTimeout(() => setCopiedUtr(null), 2000);
    } else {
      setCopiedTracking(id);
      setTimeout(() => setCopiedTracking(null), 2000);
    }
  };

  const handleRequestCancellation = async (e) => {
    e?.preventDefault();
    if (!selectedCancelOrder || !authUser) return;
    setCancelLoading(true);
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${selectedCancelOrder.id}/cancel-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: authUser.id,
          senderRole: authUser.role || 'BUYER',
          senderName: authUser.name,
          reason: cancelReason || 'Buyer requested cancellation from orders page.'
        })
      });
      setShowCancelModal(false);
      setSelectedCancelOrder(null);
      setCancelReason('');
      fetchOrders();
    } catch (err) {
      console.error('Failed to request cancellation:', err);
    } finally {
      setCancelLoading(false);
    }
  };

  const handleRequestReturn = async (e) => {
    e?.preventDefault();
    if (!selectedReturnOrder || !authUser) return;
    setReturnLoading(true);
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${selectedReturnOrder.id}/return-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: authUser.id,
          senderRole: authUser.role || 'BUYER',
          senderName: authUser.name,
          reason: returnReason || 'Return request under 7-day bench warranty.',
          defectNotes: returnDefectNotes
        })
      });
      setShowReturnModal(false);
      setSelectedReturnOrder(null);
      setReturnReason('');
      setReturnDefectNotes('');
      fetchOrders();
    } catch (err) {
      console.error('Failed to request return:', err);
    } finally {
      setReturnLoading(false);
    }
  };

  const handleOpenDesk = (sessionId) => {
    safePlay(() => sound?.playMechanicalClick?.());
    setActiveSessionId(sessionId);
    setChatDrawerOpen(true);
  };

  const filteredOrders = orders.filter((o) => {
    // Primary status filter
    if (filter === 'ACTIVE') {
      if (!(o.status === 'PENDING' || o.status === 'AGREED' || o.status === 'PAYMENT_PENDING' || o.status === 'CANCELLATION_REQUESTED')) return false;
    } else if (filter === 'SETTLED') {
      if (!(o.status === 'SOLD' || o.status === 'RETURN_REQUESTED' || o.status === 'RETURNED')) return false;
    } else if (filter === 'CANCELLED') {
      if (!(o.status === 'CANCELLED' || o.status === 'RETURNED')) return false;
    }

    // Secondary fulfillment type filter
    if (fulfillmentFilter !== 'ALL') {
      const ful = o.fulfillment_type || 'SELF_PICKUP';
      if (ful !== fulfillmentFilter) return false;
    }

    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-8 md:py-12">
      
      {/* Header Banner */}
      <div className="pb-6 border-b border-hairline flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Package className="w-6 h-6 text-red-primary shrink-0" />
            <h1 className="text-xl sm:text-3xl font-display font-extrabold text-ink tracking-tight">
              My Orders &amp; Verified Purchases
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-secondary mt-1">
            Track confirmed 1-of-1 hardware purchases, pickup status, company dispatches, and verified payment receipts.
          </p>
        </div>

        {/* Filter Pills: Status & Pickup / Delivery Mode */}
        <div className="flex flex-col xl:items-end gap-2 w-full xl:w-auto">
          {/* Status Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 bg-subtle p-1 rounded-2xl border border-hairline">
            {[
              { id: 'ALL', label: `All Deals (${orders.length})` },
              { id: 'ACTIVE', label: `Active (${orders.filter(o => o.status === 'PENDING' || o.status === 'AGREED' || o.status === 'PAYMENT_PENDING' || o.status === 'CANCELLATION_REQUESTED').length})` },
              { id: 'SETTLED', label: `Settled (${orders.filter(o => o.status === 'SOLD' || o.status === 'RETURN_REQUESTED' || o.status === 'RETURNED').length})` },
              { id: 'CANCELLED', label: `Cancelled (${orders.filter(o => o.status === 'CANCELLED' || o.status === 'RETURNED').length})` }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  safePlay(() => sound?.playMechanicalClick?.());
                  setFilter(tab.id);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-white text-ink shadow-clean-sm'
                    : 'text-secondary hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Fulfillment / Pickup Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 bg-white p-1 rounded-xl border border-hairline text-[11px]">
            <span className="text-[10px] uppercase font-bold text-muted px-2">Pickup:</span>
            {[
              { id: 'ALL', label: 'All Modes' },
              { id: 'SELF_PICKUP', label: 'Self-Pickup' },
              { id: 'BUYER_COURIER', label: 'Buyer Courier' },
              { id: 'HIGHONTEK_DELIVERY', label: 'Express Delivery' }
            ].map((ft) => (
              <button
                key={ft.id}
                onClick={() => {
                  safePlay(() => sound?.playMechanicalClick?.());
                  setFulfillmentFilter(ft.id);
                }}
                className={`px-2.5 py-1 rounded-lg font-medium transition-all whitespace-nowrap ${
                  fulfillmentFilter === ft.id
                    ? 'bg-subtle text-ink font-bold shadow-clean-xs'
                    : 'text-secondary hover:text-ink'
                }`}
              >
                {ft.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Guest Authentication Banner */}
      {!authUser ? (
        <div className="py-20 text-center max-w-md mx-auto">
          <div className="w-14 h-14 rounded-2xl bg-red-light border border-red-border flex items-center justify-center mx-auto mb-4 text-red-primary shadow-clean-sm">
            <Package className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-display font-bold text-ink">Sign in to view your orders</h2>
          <p className="text-xs text-muted mt-2 leading-relaxed">
            Your confirmed orders, BlueDart tracking numbers, and verified escrow payment receipts are securely tied to your HighOnTek account.
          </p>
          <button
            onClick={() => openAuthModal('LOGIN')}
            className="btn-red mt-5 px-6 py-2.5 rounded-xl text-xs font-semibold text-white shadow-clean-sm inline-flex items-center gap-2"
          >
            <span>Sign In to Account</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : loading ? (
        <div className="py-24 text-center">
          <div className="w-8 h-8 rounded-full border-2 border-red-primary border-t-transparent animate-spin mx-auto mb-3" />
          <p className="text-xs text-muted uppercase font-mono tracking-wider">Loading verified orders...</p>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="py-20 text-center max-w-md mx-auto">
          <div className="w-14 h-14 rounded-2xl bg-subtle border border-hairline flex items-center justify-center mx-auto mb-4 text-muted shadow-clean-sm">
            <Package className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-display font-bold text-ink">No hardware orders found</h2>
          <p className="text-xs text-muted mt-2 leading-relaxed">
            You don't have any {filter === 'SETTLED' ? 'settled' : filter === 'ACTIVE' ? 'active' : ''} hardware orders yet. Browse our stress-tested 1-of-1 hardware catalogue and start a live negotiation.
          </p>
          <button
            onClick={() => navigate('/products')}
            className="btn-red mt-5 px-6 py-2.5 rounded-xl text-xs font-semibold text-white shadow-clean-sm inline-flex items-center gap-2"
          >
            <span>Explore Catalogue</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="mt-8 space-y-6">
          {filteredOrders.map((order) => {
            const isSold = order.status === 'SOLD';
            const isPaymentPending = order.status === 'PAYMENT_PENDING';
            const isAgreed = order.status === 'AGREED';
            const isCancelRequested = order.status === 'CANCELLATION_REQUESTED';
            const isCancelled = order.status === 'CANCELLED';
            const isReturnRequested = order.status === 'RETURN_REQUESTED';
            const isReturned = order.status === 'RETURNED';

            const activeItems = order.items && order.items.length > 0
              ? order.items
              : [{
                  id: order.item_id,
                  sku: order.item_sku,
                  title: order.item_title,
                  thumbnail: order.item_thumbnail,
                  condition_grade: order.condition_grade,
                  condition_label: order.condition_label,
                  serial_number: order.serial_number,
                  asking_price: order.asking_price
                }];

            const finalPrice = order.agreed_price || order.last_offer_amount || order.asking_price;

            return (
              <div 
                key={order.id}
                className="bg-white rounded-2xl border border-hairline shadow-clean-sm overflow-hidden hover:shadow-clean-md transition-shadow"
              >
                {/* Order Top Bar */}
                <div className="px-4 sm:px-5 py-3.5 bg-subtle/50 border-b border-hairline flex flex-wrap items-center justify-between gap-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0 max-w-full">
                    <span className="font-mono font-bold text-ink bg-white px-2.5 py-1 rounded-lg border border-hairline truncate max-w-[200px] sm:max-w-none">
                      REF: {order.id}
                    </span>
                    <span className="text-muted">
                      {order.updated_at ? new Date(order.updated_at).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      }) : 'Recent'}
                    </span>
                    {activeItems.length > 1 && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-red-light text-red-primary border border-red-border flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        <span>BUNDLE ({activeItems.length} SKUs)</span>
                      </span>
                    )}

                    {/* Fulfillment Type Badge */}
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold flex items-center gap-1 ${
                      order.fulfillment_type === 'HIGHONTEK_DELIVERY'
                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                        : order.fulfillment_type === 'BUYER_COURIER'
                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                        : 'bg-zinc-100 text-secondary border border-hairline'
                    }`}>
                      {order.fulfillment_type === 'HIGHONTEK_DELIVERY' ? <Truck className="w-3 h-3" /> :
                       order.fulfillment_type === 'BUYER_COURIER' ? <Package className="w-3 h-3" /> :
                       <Store className="w-3 h-3" />}
                      <span>
                        {order.fulfillment_type === 'HIGHONTEK_DELIVERY' ? 'HighOnTek Express Logistics' :
                         order.fulfillment_type === 'BUYER_COURIER' ? 'Buyer-Arranged Courier' :
                         'Store / Bench Collection'}
                      </span>
                    </span>
                  </div>

                  {/* Status Badge */}
                  <div className="flex items-center gap-2">
                    <span className={`px-3 py-1 rounded-xl text-xs font-bold uppercase flex items-center gap-1.5 ${
                      isReturned
                        ? 'bg-emerald-bg text-emerald-text border border-emerald-border'
                        : isReturnRequested
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : isCancelled
                        ? 'bg-zinc-100 text-zinc-700 border border-zinc-200'
                        : isCancelRequested
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : isSold 
                        ? 'bg-emerald-bg text-emerald-text border border-emerald-border' 
                        : isPaymentPending
                        ? 'bg-amber-bg text-amber-text border border-amber-border'
                        : 'bg-blue-50 text-blue-700 border border-blue-200'
                    }`}>
                      {isReturned ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-text" /> :
                       isReturnRequested ? <RotateCcw className="w-3.5 h-3.5 text-rose-600" /> :
                       isCancelled ? <Ban className="w-3.5 h-3.5 text-red-primary" /> :
                       isCancelRequested ? <AlertTriangle className="w-3.5 h-3.5 text-amber-600" /> :
                       isSold ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-text" /> :
                       isPaymentPending ? <Clock className="w-3.5 h-3.5 text-amber-text" /> :
                       <ShieldCheck className="w-3.5 h-3.5 text-blue-700" />}
                      <span>
                        {isReturned ? 'Returned & Refunded' :
                         isReturnRequested ? 'Return Requested' :
                         isCancelled ? 'Deal Cancelled' :
                         isCancelRequested ? 'Cancellation Pending' :
                         isSold ? 'Settled & Dispatched' : 
                         isPaymentPending ? 'Awaiting Bank UTR' : 'Price Agreed'}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Main Body */}
                <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  
                  {/* Left: Product(s) Listing */}
                  <div className="lg:col-span-7 space-y-3">
                    {activeItems.map((prod) => (
                      <div key={prod.id} className="flex items-center gap-3.5 p-2 rounded-xl bg-subtle/40 border border-hairline/60">
                        <img 
                          src={prod.thumbnail} 
                          alt={prod.title} 
                          className="w-14 h-14 rounded-xl object-contain bg-white p-1 border border-hairline flex-shrink-0 shadow-clean-xs"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-white border border-hairline text-secondary">
                              {prod.sku}
                            </span>
                            <span className="text-[10px] font-semibold text-secondary px-2 py-0.5 rounded bg-white border border-hairline">
                              {prod.condition_label || prod.condition_grade}
                            </span>
                          </div>
                          <h3 className="text-xs sm:text-sm font-bold text-ink truncate mt-1">
                            {prod.title}
                          </h3>
                          <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px]">
                            {prod.asking_price && (
                              <span className="text-muted line-through font-display">
                                ₹{Number(prod.asking_price).toLocaleString('en-IN')}
                              </span>
                            )}
                            <span className="font-bold text-ink font-display">
                              ₹{Number(prod.negotiated_price || prod.unit_price || prod.asking_price).toLocaleString('en-IN')}
                            </span>
                            {(prod.discount_percent > 0 || prod.discount > 0) && (
                              <span className="px-1.5 py-0.2 rounded bg-emerald-bg text-emerald-text font-bold text-[10px] border border-emerald-border">
                                {prod.discount_percent ? `${prod.discount_percent}% OFF` : `Saved ₹${prod.discount}`}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Diagnostics button */}
                        <button
                          onClick={() => {
                            const fullItem = catalogueItems.find(it => it.id === prod.id) || prod;
                            openDiagModal(fullItem);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white hover:bg-subtle border border-hairline text-[11px] font-medium text-secondary hover:text-ink transition-colors flex items-center gap-1 flex-shrink-0"
                          title="View stress-test logs & inspection certificates"
                        >
                          <Activity className="w-3 h-3 text-red-primary" />
                          <span className="hidden sm:inline">Diagnostic</span>
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Right: Financial & Logistics Summary */}
                  <div className="lg:col-span-5 bg-subtle/50 p-4 rounded-xl border border-hairline space-y-3 text-xs">
                    
                    {/* Price Breakdown */}
                    <div className="pb-2.5 border-b border-hairline space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-secondary font-medium">Hardware Subtotal:</span>
                        <span className="text-sm font-display font-bold text-ink">
                          ₹{Number(finalPrice).toLocaleString('en-IN')}
                        </span>
                      </div>

                      {(order.shipping_fee > 0 || order.insurance_fee > 0) && (
                        <div className="p-2 rounded-lg bg-white border border-hairline space-y-1 text-[11px] text-secondary">
                          {order.shipping_fee > 0 && (
                            <div className="flex justify-between">
                              <span>BlueDart Express Freight:</span>
                              <span className="font-semibold text-ink">₹{Number(order.shipping_fee).toLocaleString('en-IN')}</span>
                            </div>
                          )}
                          {order.insurance_fee > 0 && (
                            <div className="flex justify-between">
                              <span>Transit Risk Insurance:</span>
                              <span className="font-semibold text-ink">₹{Number(order.insurance_fee).toLocaleString('en-IN')}</span>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-xs uppercase font-extrabold text-ink font-display">Total Amount:</span>
                        <span className="text-xl font-display font-extrabold text-red-primary">
                          ₹{Number(order.total_amount || finalPrice).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>

                    {/* Verified UTR */}
                    {order.payment_utr ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-secondary font-medium">12-Digit Bank UTR:</span>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono font-bold text-ink tracking-wider bg-white px-2 py-0.5 rounded border border-hairline truncate max-w-[160px] sm:max-w-none">
                            {order.payment_utr}
                          </span>
                          <button
                            onClick={() => copyText(order.payment_utr, order.id, 'utr')}
                            className="p-1 rounded-md bg-white hover:bg-zinc-200 text-secondary border border-hairline transition-colors"
                            title="Copy UTR Reference"
                          >
                            {copiedUtr === order.id ? <Check className="w-3 h-3 text-emerald-text" /> : <Copy className="w-3 h-3" />}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-[11px] text-amber-700 bg-amber-50 p-2 rounded-lg border border-amber-200">
                        Payment proof awaiting submission. Open the negotiation desk to complete UPI transfer.
                      </div>
                    )}

                    {/* Logistics / Tracking (enforces Self-Pickup, Buyer Courier, & Company Delivery rules) */}
                    {order.fulfillment_type === 'HIGHONTEK_DELIVERY' && (
                      order.tracking_number ? (
                        <div className="pt-2 border-t border-hairline flex items-center justify-between">
                          <div>
                            <span className="text-[10px] text-muted block uppercase font-medium">Logistics Tracking</span>
                            <span className="font-mono font-bold text-ink text-xs">{order.tracking_number}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => copyText(order.tracking_number, order.id, 'track')}
                              className="px-2 py-1 rounded-lg bg-white hover:bg-zinc-200 text-secondary border border-hairline text-xs font-semibold flex items-center gap-1 transition-colors"
                              title="Copy AWB Tracking Number"
                            >
                              {copiedTracking === order.id ? <Check className="w-3 h-3 text-emerald-text" /> : <Copy className="w-3 h-3" />}
                              <span>Copy AWB</span>
                            </button>
                          </div>
                        </div>
                      ) : isSold ? (
                        <div className="pt-2 border-t border-hairline text-[11px] text-amber-800 bg-amber-50/70 p-2 rounded-lg border border-amber-200">
                          Transport arrangement in progress — Admin will update your Tracking ID shortly.
                        </div>
                      ) : null
                    )}

                    {/* Fulfillment Pickup & Delivery Details */}
                    <div className="pt-2 border-t border-hairline text-[11px] space-y-1">
                      {order.fulfillment_type === 'SELF_PICKUP' ? (
                        <div className="p-2.5 rounded-lg bg-zinc-100/70 border border-hairline">
                          <span className="text-[10px] font-bold uppercase text-secondary flex items-center gap-1">
                            <Store className="w-3 h-3 text-red-primary" />
                            <span>Self-Pickup / Bench Collection (No Tracking ID)</span>
                          </span>
                          <p className="text-ink font-medium mt-0.5">
                            HighOnTek Verification Lab, Apex Cyber Heights, Indiranagar, Bengaluru
                          </p>
                          <span className="text-[10px] text-muted block mt-0.5">Bring government photo ID &amp; Ref #{order.id}</span>
                        </div>
                      ) : order.fulfillment_type === 'BUYER_COURIER' ? (
                        <div className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-200 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase text-amber-800 flex items-center gap-1">
                              <Package className="w-3 h-3 text-amber-600" />
                              <span>Buyer-Arranged Courier</span>
                            </span>
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              order.pickup_status === 'PICKED_UP_FROM_HIGHONTEK'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-white border border-amber-300 text-amber-900'
                            }`}>
                              {order.pickup_status === 'PICKED_UP_FROM_HIGHONTEK' ? 'Picked Up From HighOnTek' : 'Ready for Pickup'}
                            </span>
                          </div>
                          <p className="text-amber-950 font-medium">
                            {order.delivery_notes || 'Send Porter / courier to HighOnTek Verification Lab with Ref #' + order.id}
                          </p>
                        </div>
                      ) : (
                        <div>
                          <span className="text-[10px] text-muted block uppercase font-medium">Insured Delivery Address</span>
                          <p className="text-secondary mt-0.5 line-clamp-2">{order.shipping_address || 'Address registered on deal'}</p>
                        </div>
                      )}
                    </div>

                    {/* Reverse Pickup AWB (if returned) */}
                    {order.return_tracking_number && (
                      <div className="pt-2 border-t border-hairline flex items-center justify-between bg-rose-50/50 p-2 rounded-lg border border-rose-200">
                        <div>
                          <span className="text-[10px] text-rose-800 block uppercase font-medium">Reverse Pickup BlueDart AWB</span>
                          <span className="font-mono font-bold text-rose-950 text-xs">{order.return_tracking_number}</span>
                        </div>
                        <button
                          onClick={() => copyText(order.return_tracking_number, order.id, 'track')}
                          className="px-2 py-1 rounded-md bg-white hover:bg-zinc-200 text-rose-800 border border-rose-200 text-xs font-semibold flex items-center gap-1 transition-colors"
                        >
                          {copiedTracking === order.id ? <Check className="w-3 h-3 text-emerald-text" /> : <Copy className="w-3 h-3" />}
                          <span>Copy AWB</span>
                        </button>
                      </div>
                    )}

                    {/* Action Buttons: Desk, Cancel, Return */}
                    <div className="pt-2 space-y-2">
                      <button
                        onClick={() => handleOpenDesk(order.id)}
                        className="w-full py-2 rounded-xl btn-red text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-clean-sm transition-all"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Open Negotiation Desk</span>
                      </button>

                      {/* Request Cancellation Button (for active deals) */}
                      {!isSold && !isCancelled && !isReturned && (
                        <div>
                          {isCancelRequested ? (
                            <div className="p-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-center text-[11px] font-medium">
                              Cancellation request is under review by HighOnTek desk.
                            </div>
                          ) : (
                            <button
                              onClick={() => {
                                setSelectedCancelOrder(order);
                                setShowCancelModal(true);
                              }}
                              className="w-full py-1.5 rounded-xl bg-white hover:bg-amber-50 text-amber-700 border border-hairline text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                              <span>Request Order Cancellation</span>
                            </button>
                          )}
                        </div>
                      )}

                      {/* Request Return Button (for sold orders under 7-day warranty) */}
                      {isSold && (
                        <div>
                          {isReturnRequested ? (
                            <div className="p-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-center text-[11px] font-medium">
                              Return request is being processed. Reverse logistics AWB will be issued.
                            </div>
                          ) : isReturned ? (
                            <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-center text-[11px] font-medium">
                              Order returned and full refund credited to original payment source.
                            </div>
                          ) : (
                            <button
                              onClick={() => {
                                setSelectedReturnOrder(order);
                                setShowReturnModal(true);
                              }}
                              className="w-full py-1.5 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border border-hairline text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                              <span>Request Return (7-Day Warranty)</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                  </div>

                </div>
              </div>
            );
          })}
        </div>
      )}

  
      {/* ======================================================== */}
      {/* CANCELLATION MODAL                                       */}
      {/* ======================================================== */}
      {showCancelModal && selectedCancelOrder && (
        <div className="fixed inset-0 z-60 overflow-y-auto flex items-start sm:items-center justify-center p-4 bg-ink/40 backdrop-blur-xs">
          <div className="my-auto w-full max-w-md bg-white border border-hairline rounded-2xl p-5 sm:p-6 shadow-clean-xl animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <span className="text-sm font-display font-bold text-ink flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Request Order Cancellation</span>
              </span>
              <button 
                onClick={() => {
                  setShowCancelModal(false);
                  setSelectedCancelOrder(null);
                }} 
                className="text-secondary hover:text-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRequestCancellation} className="my-4 space-y-3">
              <div className="p-2.5 rounded-xl bg-subtle border border-hairline text-xs">
                <span className="text-muted block text-[10px] uppercase font-bold">Order Ref: #{selectedCancelOrder.id}</span>
                <span className="font-semibold text-ink block truncate">{selectedCancelOrder.item_title}</span>
              </div>

              <div>
                <label className="text-xs font-medium text-secondary block mb-1">Reason for Cancellation *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="e.g. Changed configuration, budget constraint, or no longer required..."
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full px-3.5 py-2 bg-subtle border border-hairline rounded-xl text-xs font-sans text-ink focus:outline-none focus:border-red-primary"
                />
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-hairline">
                <button
                  type="button"
                  onClick={() => {
                    setShowCancelModal(false);
                    setSelectedCancelOrder(null);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-subtle hover:bg-zinc-200 text-xs font-semibold text-secondary transition-colors"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={cancelLoading || !cancelReason.trim()}
                  className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs shadow-clean-sm disabled:opacity-50"
                >
                  {cancelLoading ? 'Submitting...' : 'Confirm Cancellation Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 7-DAY BENCH RETURN & REFUND MODAL                        */}
      {/* ======================================================== */}
      {showReturnModal && selectedReturnOrder && (
        <div className="fixed inset-0 z-60 overflow-y-auto flex items-start sm:items-center justify-center p-4 bg-ink/40 backdrop-blur-xs">
          <div className="my-auto w-full max-w-md bg-white border border-hairline rounded-2xl p-5 sm:p-6 shadow-clean-xl animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <span className="text-sm font-display font-bold text-ink flex items-center gap-1.5">
                <RotateCcw className="w-4 h-4 text-rose-600" />
                <span>Raise 7-Day Bench Return &amp; Refund</span>
              </span>
              <button 
                onClick={() => {
                  setShowReturnModal(false);
                  setSelectedReturnOrder(null);
                }} 
                className="text-secondary hover:text-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRequestReturn} className="my-4 space-y-3">
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-950 text-xs flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>
                  All HighOnTek hardware is protected by a <strong>7-Day Bench Diagnostic Guarantee</strong>. Return pickups are handled door-to-door via BlueDart reverse express.
                </span>
              </div>

              <div>
                <label className="text-xs font-medium text-secondary block mb-1">Return Reason *</label>
                <select
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  className="w-full px-3.5 py-2 bg-subtle border border-hairline rounded-xl text-xs text-ink focus:outline-none focus:border-red-primary font-medium"
                >
                  <option value="">Select reason</option>
                  <option value="Bench Diagnostic Failure / Sensor Anomaly">Bench Diagnostic Failure / Sensor Anomaly</option>
                  <option value="Thermal Throttling / Fan Bearing Defect">Thermal Throttling / Fan Bearing Defect</option>
                  <option value="Physical Transit Damage / Scratched Panel">Physical Transit Damage / Scratched Panel</option>
                  <option value="Coil Whine Beyond Tolerable Benchmark">Coil Whine Beyond Tolerable Benchmark</option>
                  <option value="Other Technical Incompatibility">Other Technical Incompatibility</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-secondary block mb-1">Diagnostic Notes / Test Findings</label>
                <textarea
                  rows={2}
                  placeholder="Details of Cinebench, FurMark or MemTest86 findings..."
                  value={returnDefectNotes}
                  onChange={(e) => setReturnDefectNotes(e.target.value)}
                  className="w-full px-3.5 py-2 bg-subtle border border-hairline rounded-xl text-xs font-sans text-ink focus:outline-none focus:border-red-primary"
                />
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-hairline">
                <button
                  type="button"
                  onClick={() => {
                    setShowReturnModal(false);
                    setSelectedReturnOrder(null);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-subtle hover:bg-zinc-200 text-xs font-semibold text-secondary transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={returnLoading || !returnReason}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs shadow-clean-sm disabled:opacity-50"
                >
                  {returnLoading ? 'Raising Request...' : 'Raise Return Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}