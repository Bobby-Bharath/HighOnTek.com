import React, { useState, useEffect, useCallback } from 'react';
import { 
  Receipt, 
  Truck, 
  CheckCircle2, 
  Search, 
  ExternalLink, 
  Edit2, 
  Check, 
  X, 
  Copy, 
  IndianRupee, 
  ShieldCheck, 
  Package, 
  Calendar, 
  MapPin,
  TrendingUp,
  Store,
  Clock
} from 'lucide-react';
import { sound } from '../../utils/audio';

export default function OrdersLedger() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [editingSessionId, setEditingSessionId] = useState(null);
  const [trackingInput, setTrackingInput] = useState('');
  const [carrierInput, setCarrierInput] = useState('BlueDart Apex Express');
  const [toastMessage, setToastMessage] = useState(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/orders');
      if (res.ok) {
        const data = await res.json();
        setOrders(data);
      }
    } catch (err) {
      console.error('Failed to load completed orders ledger:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const copyToClipboard = (text, label) => {
    navigator.clipboard.writeText(text);
    sound.playMechanicalClick();
    showToast(`Copied ${label} to clipboard!`);
  };

  const startEditTracking = (order) => {
    sound.playMechanicalClick();
    setEditingSessionId(order.session_id);
    setTrackingInput(order.tracking_number || '');
    setCarrierInput(order.carrier || 'BlueDart Apex Express');
  };

  const togglePickupStatus = async (order) => {
    const next = order.pickup_status === 'PICKED_UP_FROM_HIGHONTEK' ? 'READY_FOR_PICKUP' : 'PICKED_UP_FROM_HIGHONTEK';
    sound.playMechanicalClick();
    try {
      const res = await fetch(`/api/admin/orders/${order.session_id}/pickup-status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pickupStatus: next })
      });
      if (res.ok) {
        sound.playNotification();
        showToast(next === 'PICKED_UP_FROM_HIGHONTEK' ? 'Marked as Picked Up from HighOnTek!' : 'Reopened as Ready for Pickup.');
        loadOrders();
      }
    } catch (err) {
      console.error('Failed to update pickup status:', err);
    }
  };

  const saveTracking = async (sessionId) => {
    sound.playMechanicalClick();
    if (!trackingInput.trim()) return;

    try {
      const res = await fetch(`/api/admin/orders/${sessionId}/tracking`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trackingNumber: trackingInput.trim(),
          carrier: carrierInput.trim()
        })
      });

      if (res.ok) {
        sound.playNotification();
        showToast('Tracking AWB updated successfully.');
        setEditingSessionId(null);
        await loadOrders();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const filteredOrders = orders.filter(o => {
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      o.buyer_name?.toLowerCase().includes(s) ||
      o.buyer_email?.toLowerCase().includes(s) ||
      o.item_title?.toLowerCase().includes(s) ||
      o.item_sku?.toLowerCase().includes(s) ||
      o.payment_utr?.toLowerCase().includes(s) ||
      o.tracking_number?.toLowerCase().includes(s)
    );
  });

  // Analytics Metrics
  const totalGrossRevenue = orders.reduce((acc, o) => acc + (o.agreed_price || o.asking_price || 0), 0);
  const totalSettledUnits = orders.length;
  const averageOrderValue = totalSettledUnits > 0 ? Math.round(totalGrossRevenue / totalSettledUnits) : 0;
  const trackingDispatchedCount = orders.filter(o => Boolean(o.tracking_number)).length;

  return (
    <div className="space-y-6">
      
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-3 rounded-2xl bg-ink text-white shadow-clean-xl border border-hairline flex items-center gap-2.5 text-xs font-semibold animate-in slide-in-from-bottom-4">
          <CheckCircle2 className="w-4 h-4 text-emerald-text" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Header */}
      <div className="pb-3 border-b border-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Receipt className="w-5 h-5 text-red-primary" />
            <h2 className="text-xl font-display font-extrabold text-ink tracking-tight">
              The Ledger &amp; Sales History
            </h2>
          </div>
          <p className="text-xs text-secondary mt-1">
            Post-transaction management and historical settlement audit. Log of verified 12-digit UTR bank transfers, BlueDart express tracking AWBs, and gross revenue metrics.
          </p>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-hairline shadow-clean-sm">
          <span className="text-[10px] uppercase font-bold text-muted tracking-wider">Gross Realized Revenue</span>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-2xl font-display font-extrabold text-emerald-text">
              ₹{totalGrossRevenue.toLocaleString('en-IN')}
            </span>
          </div>
          <span className="text-xs text-secondary font-medium mt-0.5 block">100% Escrow Settled</span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-hairline shadow-clean-sm">
          <span className="text-[10px] uppercase font-bold text-muted tracking-wider">Total Settled Units</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-display font-extrabold text-ink">{totalSettledUnits}</span>
            <span className="text-xs text-blue-700 font-semibold">Dispatched</span>
          </div>
          <span className="text-xs text-secondary font-medium mt-0.5 block">Atomic lock verified</span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-hairline shadow-clean-sm">
          <span className="text-[10px] uppercase font-bold text-muted tracking-wider">Average Order Value</span>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-2xl font-display font-extrabold text-ink">
              ₹{averageOrderValue.toLocaleString('en-IN')}
            </span>
          </div>
          <span className="text-xs text-secondary font-medium mt-0.5 block">Per Unique SKU</span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-hairline shadow-clean-sm">
          <span className="text-[10px] uppercase font-bold text-muted tracking-wider">Logistics Fulfillment</span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-display font-extrabold text-blue-700">
              {trackingDispatchedCount}/{totalSettledUnits}
            </span>
            <span className="text-xs text-emerald-text font-semibold">AWB Assigned</span>
          </div>
          <span className="text-xs text-secondary font-medium mt-0.5 block">BlueDart Apex Express</span>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-hairline shadow-clean-sm flex items-center justify-between">
        <div className="relative w-full max-w-md">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by buyer, hardware SKU, UTR, or tracking AWB..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-subtle border border-hairline text-xs font-sans text-ink placeholder-muted focus:outline-none focus:border-red-primary"
          />
        </div>
      </div>

      {/* Mobile Card List (md:hidden) */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="bg-white rounded-2xl border border-hairline p-10 text-center text-secondary text-xs">
            <div className="w-6 h-6 rounded-full border-2 border-red-primary border-t-transparent animate-spin mx-auto mb-2" />
            <span>Loading verified ledger records...</span>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="bg-white rounded-2xl border border-hairline p-10 text-center text-secondary text-xs">
            <Package className="w-8 h-8 text-muted mx-auto mb-2" />
            <p className="text-ink font-display font-bold">No Completed Orders In Ledger</p>
          </div>
        ) : (
          filteredOrders.map((order) => {
            const isEditing = editingSessionId === order.session_id;
            return (
              <div key={order.session_id} className="bg-white rounded-2xl border border-hairline p-4 shadow-clean-sm space-y-3 text-xs">
                <div className="flex items-start gap-3">
                  <img
                    src={order.item_thumbnail}
                    alt={order.item_title}
                    className="w-12 h-12 rounded-xl object-contain bg-subtle p-1 border border-hairline shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <h4 className="font-display font-bold text-ink text-xs line-clamp-2">{order.item_title}</h4>
                    <div className="text-[10px] text-muted font-mono mt-0.5 truncate">{order.item_sku} • SN: {order.serial_number}</div>
                    <div className="font-display font-extrabold text-emerald-text text-sm mt-1">
                      ₹{Number(order.agreed_price || order.asking_price).toLocaleString('en-IN')}
                      <span className="text-[10px] text-muted font-sans font-normal ml-1.5">({order.payment_method || 'UPI'})</span>
                    </div>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-subtle border border-hairline space-y-1">
                  <div className="font-bold text-ink truncate">{order.buyer_name} ({order.buyer_email})</div>
                  {order.shipping_address && (
                    <div className="text-[11px] text-muted flex items-start gap-1">
                      <MapPin className="w-3 h-3 text-red-primary shrink-0 mt-0.5" />
                      <span>{order.shipping_address}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-hairline">
                  <div>
                    <span className="text-[10px] text-muted block uppercase">Verified UTR</span>
                    <span className="font-mono font-bold text-ink">{order.payment_utr || '—'}</span>
                  </div>
                  {order.payment_utr && (
                    <button
                      onClick={() => copyToClipboard(order.payment_utr, 'UTR')}
                      className="px-2.5 py-1 rounded-lg bg-subtle border border-hairline text-secondary font-semibold flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copy UTR</span>
                    </button>
                  )}
                </div>

                <div className="pt-2 border-t border-hairline">
                  {order.fulfillment_type === 'SELF_PICKUP' ? (
                    <div className="flex items-center justify-between text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <Store className="w-3.5 h-3.5" />
                        Self-Pickup (No Tracking ID)
                      </span>
                      <span className="text-[10px] font-mono uppercase">{order.pickup_status || 'READY_FOR_PICKUP'}</span>
                    </div>
                  ) : order.fulfillment_type === 'BUYER_COURIER' ? (
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] text-muted block uppercase">Pickup Status</span>
                        <span className="font-bold text-xs text-amber-800">
                          {order.pickup_status === 'PICKED_UP_FROM_HIGHONTEK' ? 'Picked Up from HighOnTek' : 'Ready for Pickup'}
                        </span>
                      </div>
                      <button
                        onClick={() => togglePickupStatus(order)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold"
                      >
                        {order.pickup_status === 'PICKED_UP_FROM_HIGHONTEK' ? 'Reopen' : 'Mark Picked Up'}
                      </button>
                    </div>
                  ) : isEditing ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={trackingInput}
                        onChange={(e) => setTrackingInput(e.target.value)}
                        placeholder="e.g. BD-EXP-8891024-IN"
                        className="w-full px-3 py-2 rounded-lg bg-subtle border border-hairline text-xs font-mono text-ink"
                      />
                      <div className="flex gap-2">
                        <button onClick={() => saveTracking(order.session_id)} className="flex-1 py-1.5 rounded-lg btn-red text-white font-semibold">Save AWB</button>
                        <button onClick={() => setEditingSessionId(null)} className="px-3 py-1.5 rounded-lg bg-subtle text-secondary font-semibold">Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] text-muted block uppercase">Tracking AWB</span>
                        <span className="font-mono font-bold text-blue-700">{order.tracking_number || 'Pending Dispatch'}</span>
                      </div>
                      <button
                        onClick={() => startEditTracking(order)}
                        className="px-3 py-1.5 rounded-lg bg-subtle border border-hairline text-ink font-semibold flex items-center gap-1"
                      >
                        <Truck className="w-3.5 h-3.5 text-blue-600" />
                        <span>{order.tracking_number ? 'Edit AWB' : 'Assign AWB'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Orders Ledger Table (Desktop) */}
      <div className="hidden md:block bg-white rounded-2xl border border-hairline overflow-hidden shadow-clean-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-sans">
            <thead className="bg-subtle border-b border-hairline text-[10px] font-bold text-secondary uppercase tracking-wider">
              <tr>
                <th className="py-2.5 px-3">Hardware SKU &amp; Title</th>
                <th className="py-2.5 px-3">Buyer &amp; Address</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Settled Total</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Payment Proof</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Fulfillment / Tracking</th>
                <th className="py-2.5 px-3 whitespace-nowrap text-right">Settled</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-hairline text-ink">
              {loading ? (
                <tr>
                  <td colSpan="6" className="py-16 text-center text-secondary">
                    <div className="w-6 h-6 rounded-full border-2 border-red-primary border-t-transparent animate-spin mx-auto mb-2" />
                    <span>Loading verified ledger records...</span>
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-16 text-center text-secondary">
                    <Package className="w-8 h-8 text-muted mx-auto mb-2" />
                    <p className="text-ink font-display font-bold">No Completed Orders In Ledger</p>
                    <p className="text-xs text-muted mt-1">
                      Transactions will populate here as soon as manual UPI payments are verified in the CRM.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                const isEditing = editingSessionId === order.session_id;

                return (
                  <tr key={order.session_id} className="hover:bg-subtle/50 transition-colors">
                    {/* Hardware SKU & Title */}
                    <td className="py-2.5 px-3 max-w-[220px]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={order.item_thumbnail}
                          alt={order.item_title}
                          className="w-10 h-10 rounded-lg object-contain bg-subtle p-1 border border-hairline shrink-0"
                        />
                        <div className="min-w-0">
                          <span className="font-display font-bold text-ink text-xs block truncate" title={order.item_title}>
                            {order.item_title}
                          </span>
                          <div className="flex items-center gap-1.5 mt-0.5 truncate">
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-subtle text-secondary border border-hairline font-semibold">
                              {order.item_sku}
                            </span>
                            <span className="text-[10px] text-muted font-mono hidden xl:inline">
                              SN: {order.serial_number}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Buyer & Delivery Address */}
                    <td className="py-2.5 px-3 max-w-[200px]">
                      <div className="flex items-start gap-2 min-w-0">
                        <img
                          src={order.buyer_avatar}
                          alt={order.buyer_name}
                          className="w-6 h-6 rounded-full object-cover shrink-0 mt-0.5 ring-1 ring-hairline"
                        />
                        <div className="min-w-0">
                          <span className="font-bold text-ink block truncate">
                            {order.buyer_name}
                          </span>
                          <span className="text-[10px] text-secondary block truncate">
                            {order.buyer_email}
                          </span>
                          {order.shipping_address && (
                            <div className="text-[10px] text-muted mt-0.5 flex items-start gap-1">
                              <MapPin className="w-3 h-3 text-red-primary shrink-0 mt-0.5" />
                              <span className="line-clamp-1">{order.shipping_address}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Settled Price */}
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-display font-extrabold text-emerald-text text-sm">
                        ₹{Number(order.total_amount || order.agreed_price || order.asking_price).toLocaleString('en-IN')}
                      </div>
                      <span className="text-[10px] text-muted font-medium block">
                        {order.payment_method || 'UPI_QR'}
                      </span>
                    </td>

                    {/* Verified Bank UTR / Screenshot */}
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="space-y-1">
                        {order.payment_utr ? (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-subtle border border-hairline">
                            <ShieldCheck className="w-3 h-3 text-emerald-text" />
                            <span className="text-ink font-mono font-bold text-[11px]">
                              {order.payment_utr}
                            </span>
                            <button
                              onClick={() => copyToClipboard(order.payment_utr, 'UTR')}
                              title="Copy UTR"
                              className="text-muted hover:text-ink p-0.5 transition-colors"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </div>
                        ) : order.payment_method === 'CASH_AT_PICKUP' ? (
                          <span className="text-[11px] font-semibold text-emerald-700">Cash Confirmed</span>
                        ) : (
                          <span className="text-muted text-xs">—</span>
                        )}
                        {order.payment_screenshot && (
                          <a
                            href={order.payment_screenshot}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] text-blue-600 font-semibold hover:underline block"
                          >
                            <span>View Proof</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                      </div>
                    </td>

                    {/* Fulfillment & Tracking Rules */}
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {order.fulfillment_type === 'SELF_PICKUP' ? (
                        <div className="space-y-0.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                            <Store className="w-3 h-3" />
                            Self-Pickup (No Tracking)
                          </span>
                          <span className="text-[10px] text-muted block">Store Bench Collection</span>
                        </div>
                      ) : order.fulfillment_type === 'BUYER_COURIER' ? (
                        <div className="space-y-1">
                          <div className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-bold ${
                            order.pickup_status === 'PICKED_UP_FROM_HIGHONTEK'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-amber-50 border-amber-200 text-amber-800'
                          }`}>
                            <Package className="w-3 h-3" />
                            <span>{order.pickup_status === 'PICKED_UP_FROM_HIGHONTEK' ? 'Picked Up From Us' : 'Ready for Pickup'}</span>
                          </div>
                          <div>
                            <button
                              onClick={() => togglePickupStatus(order)}
                              className="text-[10px] font-semibold text-blue-600 hover:underline"
                            >
                              {order.pickup_status === 'PICKED_UP_FROM_HIGHONTEK' ? 'Revert to Ready' : 'Mark Courier Picked Up'}
                            </button>
                          </div>
                        </div>
                      ) : isEditing ? (
                        <div className="space-y-1.5">
                          <input
                            type="text"
                            value={trackingInput}
                            onChange={(e) => setTrackingInput(e.target.value)}
                            placeholder="e.g. BD-EXP-8891024-IN"
                            className="w-40 px-2 py-1 rounded-lg bg-subtle border border-hairline text-xs font-mono text-ink focus:outline-none focus:border-red-primary"
                            autoFocus
                          />
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => saveTracking(order.session_id)}
                              className="px-2 py-0.5 rounded-md btn-red text-white text-[10px] font-semibold"
                            >
                              Save AWB
                            </button>
                            <button
                              onClick={() => setEditingSessionId(null)}
                              className="px-2 py-0.5 rounded-md bg-subtle text-secondary hover:text-ink text-[10px] font-semibold"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                          <div>
                            {order.tracking_number ? (
                              <div className="flex items-center gap-1">
                                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 font-bold text-[11px]">
                                  <Truck className="w-3 h-3 text-blue-600" />
                                  <span>{order.tracking_number}</span>
                                </div>
                                <button
                                  onClick={() => startEditTracking(order)}
                                  title="Edit AWB"
                                  className="text-muted hover:text-ink p-1 rounded-md"
                                >
                                  <Edit2 className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => startEditTracking(order)}
                                className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <Clock className="w-3 h-3" />
                                <span>Assign Tracking ID</span>
                              </button>
                            )}
                            <span className="text-[10px] text-muted block mt-0.5 font-medium">
                              {order.carrier || 'BlueDart Apex Express'}
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Completed Date */}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <span className="text-ink font-semibold block text-xs">
                          {new Date(order.completed_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </span>
                        <span className="text-[10px] text-muted">
                          {new Date(order.completed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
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
