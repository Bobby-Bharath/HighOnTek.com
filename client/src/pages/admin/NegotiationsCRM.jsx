import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  MessageSquare, 
  Search, 
  Filter, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  IndianRupee, 
  Send, 
  QrCode, 
  ShieldCheck, 
  Truck, 
  ChevronRight, 
  User, 
  Cpu, 
  Flame, 
  AlertCircle,
  Tag,
  ExternalLink,
  Ban,
  Layers,
  Package,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  Receipt,
  RotateCcw,
  AlertTriangle,
  X,
  Store,
  Sparkles,
  ArrowLeft
} from 'lucide-react';
import { socket } from '../../utils/socket';
import { sound } from '../../utils/audio';
import { useApp } from '../../context/AppContext';
import InteractiveDealCard from '../../components/InteractiveDealCard';

const safePlay = (fn) => {
  try {
    if (typeof fn === 'function') fn();
  } catch {}
};

export default function NegotiationsCRM() {
  const [buyersList, setBuyersList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [bookingOptions, setBookingOptions] = useState(null);
  const [globalFilter, setGlobalFilter] = useState('ALL'); // 'ALL', 'UNREAD', 'REPLY_PENDING', 'PAYMENT_PENDING', 'PICKUP', 'DELIVERY', 'BUNDLES', 'SOLD'
  const [sortOption, setSortOption] = useState('RECENT'); // 'RECENT', 'HIGHEST_VAL', 'MOST_SKUS', 'ACTION_REQUIRED'
  const [expandedSessionIds, setExpandedSessionIds] = useState(new Set());
  const [search, setSearch] = useState('');

  const toggleSessionExpand = (sessId, e) => {
    e?.stopPropagation();
    setExpandedSessionIds(prev => {
      const next = new Set(prev);
      if (next.has(sessId)) next.delete(sessId);
      else next.add(sessId);
      return next;
    });
  };
  
  // Selected Buyer and Hardware Session
  const [selectedBuyerId, setSelectedBuyerId] = useState(null);
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [activeSession, setActiveSession] = useState(null);
  const [activeMessages, setActiveMessages] = useState([]);
  
  // Input fields in chat
  const [messageText, setMessageText] = useState('');
  const [counterAmount, setCounterAmount] = useState('');
  const [showCounterBox, setShowCounterBox] = useState(false);
  const [adminItemCounterPrices, setAdminItemCounterPrices] = useState({});
  const [adminCounterNote, setAdminCounterNote] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [showActiveProductsTray, setShowActiveProductsTray] = useState(false);
  const [adminOfferMode, setAdminOfferMode] = useState('BUNDLE_TOTAL');
  const [selectedOfferItemId, setSelectedOfferItemId] = useState('');
  const [itemCounterAmount, setItemCounterAmount] = useState('');
  // Admin Itemized Bill Modal State
  const [showBillModal, setShowBillModal] = useState(false);
  const [billShippingFee, setBillShippingFee] = useState('450');
  const [billInsuranceFee, setBillInsuranceFee] = useState('250');
  const [billHandlingFee, setBillHandlingFee] = useState('0');
  const [billLoading, setBillLoading] = useState(false);
  const [adminPaymentMethod, setAdminPaymentMethod] = useState('UPI_QR');
  const [adminFulfillmentMode, setAdminFulfillmentMode] = useState('SELF_PICKUP');
  const [adminDeliveryNotes, setAdminDeliveryNotes] = useState('');
  const [adminShippingAddress, setAdminShippingAddress] = useState('');



  const messagesEndRef = useRef(null);
  const { currentUser } = useApp();

  // Load CRM data
  const loadCRMData = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/negotiations');
      if (res.ok) {
        const data = await res.json();
        setBuyersList(data);

        // Auto-select first buyer and first session if none selected
        if (!selectedSessionId && data.length > 0) {
          const firstBuyer = data[0];
          setSelectedBuyerId(firstBuyer.buyer.id);
          if (firstBuyer.sessions.length > 0) {
            setSelectedSessionId(firstBuyer.sessions[0].id);
          }
        }
      }
    } catch (err) {
      console.error('Failed to load CRM negotiations:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedSessionId]);

  useEffect(() => {
    loadCRMData();
  }, [loadCRMData]);

  // Load Active Session Details
  const loadActiveSession = useCallback(async (sessionId) => {
    if (!sessionId) return;
    try {
      const res = await fetch(`/api/sessions/${sessionId}`);
      if (res.ok) {
        const data = await res.json();
        setActiveSession(data);
        setActiveMessages(data.messages || []);
        if (data.fulfillment_type) setAdminFulfillmentMode(data.fulfillment_type);
        if (data.payment_method) setAdminPaymentMethod(data.payment_method);
        if (data.delivery_notes) setAdminDeliveryNotes(data.delivery_notes);
        if (data.shipping_address) setAdminShippingAddress(data.shipping_address);
        if (data.shipping_fee !== undefined) setBillShippingFee(String(data.shipping_fee));
        if (data.insurance_fee !== undefined) setBillInsuranceFee(String(data.insurance_fee));
      }
    } catch (err) {
      console.error('Failed to load session details:', err);
    }
  }, []);

  useEffect(() => {
    if (selectedSessionId) {
      loadActiveSession(selectedSessionId);
      socket.emit('join_session', selectedSessionId);
    }

    return () => {
      if (selectedSessionId) {
        socket.emit('leave_session', selectedSessionId);
      }
    };
  }, [selectedSessionId, loadActiveSession]);

  // Socket listeners for real-time CRM updates
  useEffect(() => {
    const handleNewMessage = (msg) => {
      if (msg.session_id === selectedSessionId) {
        setActiveMessages(prev => [...prev, msg]);
        safePlay(() => sound?.playMessageReceive?.());
      }
      loadCRMData();
    };

    const handleSessionUpdated = (updated) => {
      if (updated.id === selectedSessionId) {
        setActiveSession(prev => ({ ...prev, ...updated }));
      }
      loadCRMData();
    };

    const handleBookingOptionsUpdated = (opts) => {
      if (opts) setBookingOptions(opts);
    };

    fetch('/api/booking-options')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d) setBookingOptions(d); })
      .catch(() => {});

    socket.on('new_message', handleNewMessage);
    socket.on('session_updated', handleSessionUpdated);
    socket.on('sessions_list_updated', loadCRMData);
    socket.on('price_synced', loadCRMData);
    socket.on('booking_options_updated', handleBookingOptionsUpdated);

    return () => {
      socket.off('new_message', handleNewMessage);
      socket.off('session_updated', handleSessionUpdated);
      socket.off('sessions_list_updated', loadCRMData);
      socket.off('price_synced', loadCRMData);
      socket.off('booking_options_updated', handleBookingOptionsUpdated);
    };
  }, [selectedSessionId, loadCRMData]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMessages]);

  // Send Text Message
  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!messageText.trim() || !selectedSessionId) return;

    safePlay(() => sound?.playMessageSend?.());
    const content = messageText.trim();
    setMessageText('');

    try {
      await fetch(`/api/sessions/${selectedSessionId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: currentUser?.id || 'usr_admin_01',
          senderRole: 'ADMIN',
          senderName: currentUser?.name || 'HighOnTek Admin',
          content
        })
      });
    } catch (err) {
      console.error('Failed to send message:', err);
    }
  };

  // Accept Offer
  const handleAcceptOffer = async () => {
    if (!selectedSessionId) return;
    setActionLoading(true);
    safePlay(() => sound?.playOfferAccept?.());
    try {
      await fetch(`/api/sessions/${selectedSessionId}/accept-offer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: currentUser?.id || 'usr_admin_01',
          senderRole: 'ADMIN',
          senderName: currentUser?.name || 'HighOnTek Admin'
        })
      });
    } catch (err) {
      console.error('Failed to accept offer:', err);
    } finally {
      setActionLoading(false);
    }
  };

  // Send Counter Offer
  const handleCounterOffer = async () => {
    if (!selectedSessionId || !counterAmount) return;
    setActionLoading(true);
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${selectedSessionId}/offer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: currentUser?.id || 'usr_admin_01',
          senderRole: 'ADMIN',
          senderName: currentUser?.name || 'HighOnTek Admin',
          amount: Number(counterAmount),
          messageText: `Official HighOnTek Counter-Offer: ₹${Number(counterAmount).toLocaleString('en-IN')}. Hardware is stress-tested and ready for dispatch.`
        })
      });
      setShowCounterBox(false);
      setCounterAmount('');
    } catch (err) {
      console.error('Failed to send counter offer:', err);
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenAdminCounterModal = (targetItemId = null) => {
    safePlay(() => sound?.playMechanicalClick?.());
    const initialPrices = {};
    const itemsList = activeSession?.items || [activeSession?.item];
    itemsList.forEach(it => {
      if (it) {
        initialPrices[it.id] = String(it.synced_negotiated_price || it.item_negotiated_price || it.negotiated_price || it.asking_price || '');
      }
    });
    setAdminItemCounterPrices(initialPrices);
    if (targetItemId) setSelectedOfferItemId(targetItemId);
    setShowCounterBox(true);
  };

  const handleSubmitAdminCounterBill = async (e) => {
    e?.preventDefault();
    if (!selectedSessionId || calculatedAdminCounterSubtotal <= 0) return;
    setActionLoading(true);
    safePlay(() => sound?.playMechanicalClick?.());
    const itemsList = activeSession?.items || [activeSession?.item];
    const itemOffers = itemsList.filter(Boolean).map(p => {
      const val = adminItemCounterPrices[p.id];
      const price = (val !== undefined && val !== '' && !isNaN(Number(val)))
        ? Number(val)
        : (p.synced_negotiated_price || p.item_negotiated_price || p.negotiated_price || p.asking_price);
      return {
        itemId: p.id,
        price
      };
    });

    try {
      await fetch(`/api/sessions/${selectedSessionId}/offer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: currentUser?.id || 'usr_admin_01',
          senderRole: 'ADMIN',
          senderName: currentUser?.name || 'HighOnTek Admin',
          amount: calculatedAdminCounterSubtotal,
          messageText: adminCounterNote || `Official HighOnTek Counter-Offer: ₹${calculatedAdminCounterSubtotal.toLocaleString('en-IN')}. Hardware is stress-tested and ready for dispatch.`,
          items: itemOffers
        })
      });
      setShowCounterBox(false);
      setAdminCounterNote('');
      loadActiveSession(selectedSessionId);
    } catch (err) {
      console.error('Failed to send counter bill:', err);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRemoveItemFromDeal = async (itemId) => {
    if (!selectedSessionId || !itemId) return;
    if (!confirm('Remove this product from the negotiation deal?')) return;
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${selectedSessionId}/items/${itemId}?senderRole=ADMIN&senderName=${encodeURIComponent(currentUser?.name || 'HighOnTek Admin')}`, {
        method: 'DELETE'
      });
      loadActiveSession(selectedSessionId);
    } catch (err) {
      console.error('Failed to remove item from deal:', err);
    }
  };

  // Itemized Counter Offer for Admin
  const handleItemCounterOffer = async () => {
    if (!selectedSessionId || !selectedOfferItemId || !itemCounterAmount) return;
    setActionLoading(true);
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${selectedSessionId}/item-offer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: currentUser?.id || 'usr_admin_01',
          senderRole: 'ADMIN',
          senderName: currentUser?.name || 'HighOnTek Admin',
          itemId: selectedOfferItemId,
          itemOfferPrice: Number(itemCounterAmount),
          messageText: `Admin proposed ₹${Number(itemCounterAmount).toLocaleString('en-IN')} for this component.`
        })
      });
      setShowCounterBox(false);
      setItemCounterAmount('');
      loadActiveSession(selectedSessionId);
    } catch (err) {
      console.error('Failed to submit item counter offer:', err);
    } finally {
      setActionLoading(false);
    }
  };

  // Drop Deal Action for Admin
  const handleDropDeal = async () => {
    if (!selectedSessionId) return;
    const reason = prompt('Enter reason for dropping/cancelling this negotiation channel:');
    if (reason === null) return;
    setActionLoading(true);
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${selectedSessionId}/drop`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: currentUser?.id || 'usr_admin_01',
          senderRole: 'ADMIN',
          senderName: currentUser?.name || 'HighOnTek Admin',
          reason: reason || 'Cancelled by Admin desk'
        })
      });
      loadActiveSession(selectedSessionId);
      loadCRMData();
    } catch (err) {
      console.error('Failed to drop deal:', err);
    } finally {
      setActionLoading(false);
    }
  };

  // Generate UPI Escrow Request
  const handleRequestUPI = async () => {
    if (!selectedSessionId) return;
    setActionLoading(true);
    safePlay(() => sound?.playPaymentRequest?.());
    try {
      await fetch(`/api/sessions/${selectedSessionId}/request-upi`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: currentUser?.id || 'usr_admin_01',
          senderName: currentUser?.name || 'HighOnTek Admin',
          amount: activeSession?.agreed_price || activeSession?.last_offer_amount || activeSession?.asking_price
        })
      });
    } catch (err) {
      console.error('Failed to request UPI:', err);
    } finally {
      setActionLoading(false);
    }
  };

  // Admin Updates Logistics Charges on the fly
  const handleUpdateChargesOnly = async () => {
    if (!selectedSessionId) return;
    setBillLoading(true);
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${selectedSessionId}/charges`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shippingFee: adminFulfillmentMode === 'HIGHONTEK_DELIVERY' ? Number(billShippingFee) || 0 : 0,
          insuranceFee: adminFulfillmentMode === 'HIGHONTEK_DELIVERY' ? Number(billInsuranceFee) || 0 : 0,
          handlingFee: Number(billHandlingFee) || 0
        })
      });
      loadActiveSession(selectedSessionId);
    } catch (err) {
      console.error('Failed to update charges:', err);
    } finally {
      setBillLoading(false);
    }
  };

  // Admin Updates Fulfillment Mode
  const handleUpdateFulfillmentMode = async (fType) => {
    if (!selectedSessionId) return;
    setAdminFulfillmentMode(fType);
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${selectedSessionId}/fulfillment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fulfillmentType: fType,
          deliveryNotes: adminDeliveryNotes,
          shippingAddress: adminShippingAddress,
          senderRole: 'ADMIN',
          shippingFee: fType === 'HIGHONTEK_DELIVERY' ? Number(billShippingFee) || 450 : 0,
          insuranceFee: fType === 'HIGHONTEK_DELIVERY' ? Number(billInsuranceFee) || 250 : 0
        })
      });
      loadActiveSession(selectedSessionId);
    } catch (err) {
      console.error('Failed to update fulfillment:', err);
    }
  };

  // Generate Itemized Bill with Payment Method & Fulfillment
  const handleGenerateBill = async (e) => {
    e?.preventDefault();
    if (!selectedSessionId) return;
    setBillLoading(true);
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${selectedSessionId}/bill`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderRole: 'ADMIN',
          fulfillmentType: adminFulfillmentMode,
          paymentMethod: adminPaymentMethod,
          shippingFee: adminFulfillmentMode === 'HIGHONTEK_DELIVERY' ? Number(billShippingFee) || 0 : 0,
          insuranceFee: adminFulfillmentMode === 'HIGHONTEK_DELIVERY' ? Number(billInsuranceFee) || 0 : 0,
          handlingFee: Number(billHandlingFee) || 0
        })
      });
      setShowBillModal(false);
      loadActiveSession(selectedSessionId);
    } catch (err) {
      console.error('Failed to generate bill:', err);
    } finally {
      setBillLoading(false);
    }
  };

  // Approve Cancellation
  const handleApproveCancellation = async () => {
    if (!selectedSessionId) return;
    if (!confirm('Approve order cancellation and release reserved hardware stock back to showroom?')) return;
    setActionLoading(true);
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${selectedSessionId}/cancel-approve`, {
        method: 'POST'
      });
      loadActiveSession(selectedSessionId);
      loadCRMData();
    } catch (err) {
      console.error('Failed to approve cancellation:', err);
    } finally {
      setActionLoading(false);
    }
  };

  // Approve Return & Issue Reverse Pickup AWB
  const handleApproveReturn = async () => {
    if (!selectedSessionId) return;
    if (!confirm('Approve 7-day bench warranty return and generate BlueDart reverse pickup AWB?')) return;
    setActionLoading(true);
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${selectedSessionId}/return-approve`, {
        method: 'POST'
      });
      loadActiveSession(selectedSessionId);
      loadCRMData();
    } catch (err) {
      console.error('Failed to approve return:', err);
    } finally {
      setActionLoading(false);
    }
  };

  // Verify Payment & Mark Sold
  const handleVerifyPayment = async () => {
    if (!selectedSessionId) return;
    if (!confirm('Confirm bank receipt of UTR transfer and mark this unique SKU as SOLD?')) return;
    setActionLoading(true);
    safePlay(() => sound?.playPaymentSuccess?.());
    try {
      await fetch(`/api/sessions/${selectedSessionId}/verify-payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminId: currentUser?.id || 'usr_admin_01',
          adminName: currentUser?.name || 'HighOnTek Admin'
        })
      });
    } catch (err) {
      console.error('Failed to verify payment:', err);
    } finally {
      setActionLoading(false);
    }
  };

  // Filtering & Sorting sessions and buyers
  const filterSession = (s) => {
    if (globalFilter === 'ALL') return true;
    if (globalFilter === 'UNREAD') return (s.unread_admin || 0) > 0;
    if (globalFilter === 'REPLY_PENDING') return s.offer_status === 'PENDING' || s.status === 'OFFER_MADE';
    if (globalFilter === 'PAYMENT_PENDING') return s.status === 'PAYMENT_PENDING';
    if (globalFilter === 'PICKUP') return s.fulfillment_type === 'SELF_PICKUP' || (!s.delivery_requested && s.fulfillment_type !== 'HIGHONTEK_DELIVERY');
    if (globalFilter === 'DELIVERY') return s.fulfillment_type === 'HIGHONTEK_DELIVERY' || s.delivery_requested;
    if (globalFilter === 'BUNDLES') return s.is_bundle || (s.items && s.items.length > 1);
    if (globalFilter === 'SOLD') return s.status === 'SOLD';
    return true;
  };

  const sortSessions = (sessionList) => {
    const list = [...sessionList];
    if (sortOption === 'HIGHEST_VAL') {
      return list.sort((a, b) => {
        const valA = a.agreed_price || a.last_offer_amount || a.asking_price || 0;
        const valB = b.agreed_price || b.last_offer_amount || b.asking_price || 0;
        return valB - valA;
      });
    }
    if (sortOption === 'MOST_SKUS') {
      return list.sort((a, b) => {
        const countA = a.items?.length || (a.is_bundle ? 2 : 1);
        const countB = b.items?.length || (b.is_bundle ? 2 : 1);
        return countB - countA;
      });
    }
    if (sortOption === 'ACTION_REQUIRED') {
      return list.sort((a, b) => {
        const pendingA = (a.offer_status === 'PENDING' || a.status === 'PAYMENT_PENDING') ? 1 : 0;
        const pendingB = (b.offer_status === 'PENDING' || b.status === 'PAYMENT_PENDING') ? 1 : 0;
        return pendingB - pendingA;
      });
    }
    return list.sort((a, b) => new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0));
  };

  const filteredBuyers = buyersList.map(({ buyer, sessions, totalUnread, hasOfferPending, hasPaymentPending }) => {
    const matchesSearch = !search || 
      buyer.name.toLowerCase().includes(search.toLowerCase()) ||
      buyer.email.toLowerCase().includes(search.toLowerCase()) ||
      sessions.some(s => 
        s.id.toLowerCase().includes(search.toLowerCase()) ||
        s.item_title?.toLowerCase().includes(search.toLowerCase()) || 
        s.item_sku?.toLowerCase().includes(search.toLowerCase())
      );

    if (!matchesSearch) return null;

    const filtered = sessions.filter(filterSession);
    if (globalFilter !== 'ALL' && filtered.length === 0) return null;

    return {
      buyer,
      sessions: sortSessions(filtered),
      totalUnread,
      hasOfferPending,
      hasPaymentPending
    };
  }).filter(Boolean);

  // Calculate pricing & margin safety
  const currentOffer = activeSession?.last_offer_amount;
  const askingPrice = activeSession?.asking_price;
  const minFloor = activeSession?.item_min_price || Math.round((askingPrice || 0) * 0.85);
  const marginDelta = currentOffer ? currentOffer - minFloor : 0;
  const isSafeMargin = marginDelta >= 0;

  const adminActiveProducts = (activeSession?.items && activeSession.items.length > 0)
    ? activeSession.items
    : activeSession?.item
    ? [activeSession.item]
    : [];

  const calculatedAdminCounterSubtotal = adminActiveProducts.reduce((acc, p) => {
    if (!p) return acc;
    const val = adminItemCounterPrices[p.id];
    const num = val !== undefined && val !== '' ? Number(val) : (p.synced_negotiated_price || p.item_negotiated_price || p.negotiated_price || p.asking_price || 0);
    return acc + (isNaN(num) ? 0 : num);
  }, 0);

  const totalAdminAsking = adminActiveProducts.reduce((acc, p) => acc + (p?.asking_price || 0), 0);
  const totalAdminSavings = Math.max(0, totalAdminAsking - calculatedAdminCounterSubtotal);
  const totalAdminSavingsPercent = totalAdminAsking > 0 ? Math.round((totalAdminSavings / totalAdminAsking) * 100) : 0;

  return (
    <div className="space-y-4">
      
      {/* Top Description */}
      <div className={`${selectedSessionId ? 'hidden lg:flex' : 'flex'} pb-3 border-b border-hairline flex-col sm:flex-row sm:items-center justify-between gap-2`}>
        <div>
          <div className="flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-red-primary" />
            <h2 className="text-lg sm:text-xl font-display font-extrabold text-ink tracking-tight">
              Negotiation Hub &amp; Live CRM
            </h2>
          </div>
          <p className="text-xs text-secondary mt-1">
            Dedicated transactional inbox organized by buyer. Juggle buyers negotiating across multiple components with real-time margin guidance.
          </p>
        </div>
      </div>

      {/* Main 2-Pane CRM Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 h-[calc(100dvh-110px)] lg:h-[calc(100dvh-200px)] min-h-[460px]">
        
        {/* LEFT PANE: Buyer Grouped List (5 cols) */}
        <div className={`${selectedSessionId ? 'hidden lg:flex' : 'flex'} lg:col-span-5 bg-white rounded-2xl border border-hairline flex-col overflow-hidden shadow-clean-sm`}>
          
          {/* Filters & Search Header */}
          <div className="p-3.5 border-b border-hairline bg-subtle/50 space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filter buyers or hardware SKU..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-hairline text-xs font-sans text-ink placeholder-muted focus:outline-none focus:border-red-primary"
              />
            </div>

            {/* Global Filters & Sorting Bar */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1 text-xs">
                {[
                  { id: 'ALL', label: 'All' },
                  { id: 'UNREAD', label: 'Unread' },
                  { id: 'REPLY_PENDING', label: 'Offer Pending' },
                  { id: 'PAYMENT_PENDING', label: 'Payment Pending' },
                  { id: 'PICKUP', label: 'Self-Pickup' },
                  { id: 'DELIVERY', label: 'Delivery' },
                  { id: 'BUNDLES', label: 'Bundles' },
                  { id: 'SOLD', label: 'Sold' }
                ].map(f => (
                  <button
                    key={f.id}
                    onClick={() => setGlobalFilter(f.id)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition-all whitespace-nowrap ${
                      globalFilter === f.id
                        ? 'bg-ink text-white shadow-clean-xs'
                        : 'bg-white text-secondary hover:text-ink border border-hairline'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Sort Selector Bar */}
              <div className="flex items-center justify-between text-[11px] pt-1 border-t border-hairline/60 text-secondary">
                <span className="text-muted font-medium flex items-center gap-1">
                  <Filter className="w-3 h-3" />
                  Sort Chats:
                </span>
                <select
                  value={sortOption}
                  onChange={(e) => setSortOption(e.target.value)}
                  className="bg-white border border-hairline rounded-lg px-2 py-0.5 text-xs text-ink font-semibold outline-none focus:border-red-primary cursor-pointer shadow-clean-xs"
                >
                  <option value="RECENT">Recent Activity</option>
                  <option value="HIGHEST_VAL">Highest Deal Value (₹)</option>
                  <option value="MOST_SKUS">Most SKUs / Bundles First</option>
                  <option value="ACTION_REQUIRED">Action Pending First</option>
                </select>
              </div>
            </div>
          </div>

          {/* Grouped Buyer List */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-canvas/40">
            {loading ? (
              <div className="py-20 text-center text-secondary text-xs">
                <div className="w-5 h-5 rounded-full border-2 border-red-primary border-t-transparent animate-spin mx-auto mb-2" />
                <span>Aggregating buyer negotiations...</span>
              </div>
            ) : filteredBuyers.length === 0 ? (
              <div className="py-16 text-center text-secondary text-xs">
                <User className="w-8 h-8 text-muted mx-auto mb-2" />
                <span>No buyers match current filter</span>
              </div>
            ) : (
              filteredBuyers.map(({ buyer, sessions, totalUnread, hasOfferPending, hasPaymentPending }) => {
                const isSelectedBuyer = selectedBuyerId === buyer.id;

                return (
                  <div
                    key={buyer.id}
                    className={`rounded-2xl border transition-all ${
                      isSelectedBuyer 
                        ? 'bg-red-light/25 border-red-primary/60 shadow-clean-sm ring-1 ring-red-primary/20' 
                        : 'bg-white border-hairline hover:border-zinc-300'
                    }`}
                  >
                    {/* Buyer Header Card */}
                    <div 
                      onClick={() => {
                        setSelectedBuyerId(buyer.id);
                        if (sessions.length > 0) setSelectedSessionId(sessions[0].id);
                      }}
                      className="p-3 cursor-pointer flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={buyer.avatar}
                          alt={buyer.name}
                          className="w-8 h-8 rounded-full object-cover ring-1 ring-hairline shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold font-display text-ink truncate">
                              {buyer.name}
                            </span>
                            {buyer.city && (
                              <span className="text-[10px] text-muted">
                                • {buyer.city}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-secondary truncate">
                            {buyer.email}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {totalUnread > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-primary text-white animate-pulse">
                            {totalUnread}
                          </span>
                        )}
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-subtle text-secondary border border-hairline">
                          {sessions.length} SKU{sessions.length > 1 ? 's' : ''}
                        </span>
                      </div>
                    </div>

                    {/* Nested Hardware Units under this Buyer */}
                    <div className="px-2.5 pb-2.5 space-y-2">
                      {sessions.map((sess) => {
                        const isSelectedSession = selectedSessionId === sess.id;
                        const isSold = sess.status === 'SOLD';
                        const isPayment = sess.status === 'PAYMENT_PENDING';
                        const isOffer = sess.offer_status === 'PENDING';
                        const isExpanded = expandedSessionIds.has(sess.id);

                        // Detect if bought by this buyer in their other deal
                        const isBoughtInOtherDeal = sess.status === 'SOLD_TO_OTHER' && (
                          (sess.item_buyer_id && String(sess.item_buyer_id) === String(buyer.id)) ||
                          sessions.some(other => 
                            other.id !== sess.id && 
                            (other.status === 'SOLD' || other.status === 'AGREED' || other.status === 'RETURNED') && 
                            (other.item_id === sess.item_id || other.items?.some(it => it.id === sess.item_id))
                          )
                        );

                        const sessItems = (sess.items && sess.items.length > 0) 
                          ? sess.items 
                          : [{
                              id: sess.item_id,
                              sku: sess.item_sku,
                              title: sess.item_title,
                              thumbnail: sess.item_thumbnail,
                              asking_price: sess.item_asking_price || sess.asking_price,
                              category: sess.item_category
                            }];

                        return (
                          <div
                            key={sess.id}
                            onClick={() => {
                              setSelectedBuyerId(buyer.id);
                              setSelectedSessionId(sess.id);
                              safePlay(() => sound?.playMechanicalClick?.());
                            }}
                            className={`p-3 rounded-xl cursor-pointer text-xs transition-all border flex flex-col gap-2 ${
                              isSelectedSession
                                ? 'bg-red-light/35 border-red-primary border-l-4 border-l-red-primary shadow-clean-sm text-ink ring-2 ring-red-primary/25'
                                : 'bg-subtle/50 hover:bg-subtle border-hairline text-secondary hover:text-ink'
                            }`}
                          >
                            {/* Deal ID Headline & Badges */}
                            <div className="flex items-center justify-between gap-1.5 pb-1.5 border-b border-hairline/60">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="px-2 py-0.5 rounded-md bg-white border border-hairline text-ink font-mono font-bold text-[10px] shadow-clean-xs shrink-0">
                                  #{sess.id.replace('sess_', '')}
                                </span>

                                {(sess.is_bundle || sessItems.length > 1) ? (
                                  <span className="px-1.5 py-0.5 rounded bg-red-light text-red-primary text-[9px] font-extrabold uppercase shrink-0">
                                    {sess.origin_type === 'BUNDLE_FOLDER' ? `FOLDER (${sessItems.length})` : `WISHLIST BUNDLE (${sessItems.length})`}
                                  </span>
                                ) : (
                                  <span className="px-1.5 py-0.5 rounded bg-white border border-hairline text-[9px] font-bold text-secondary uppercase font-mono shrink-0">
                                    SKU • {sess.item_category}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {/* Collapsible Products Accordion Toggle */}
                                <button
                                  onClick={(e) => toggleSessionExpand(sess.id, e)}
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors flex items-center gap-1 ${
                                    isExpanded 
                                      ? 'bg-ink text-white border-ink' 
                                      : 'bg-white hover:bg-subtle text-secondary hover:text-ink border-hairline'
                                  }`}
                                  title="Expand / collapse full list of products in this deal"
                                >
                                  <Layers className="w-3 h-3 text-red-primary" />
                                  <span>{sessItems.length} Product{sessItems.length > 1 ? 's' : ''}</span>
                                  {isExpanded ? <ChevronUp className="w-2.5 h-2.5" /> : <ChevronDown className="w-2.5 h-2.5" />}
                                </button>

                                {/* Smart Status Badge */}
                                <span className={`inline-block px-2 py-0.5 rounded-md text-[9px] font-bold uppercase ${
                                  isBoughtInOtherDeal
                                    ? 'bg-amber-100 text-amber-800 border border-amber-300 font-extrabold'
                                    : isSold 
                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' 
                                    : isPayment 
                                    ? 'bg-amber-50 text-amber-700 border border-amber-200' 
                                    : isOffer
                                    ? 'bg-red-light text-red-primary border border-red-border'
                                    : sess.status === 'SOLD_TO_OTHER'
                                    ? 'bg-zinc-200 text-zinc-600'
                                    : 'bg-subtle text-secondary'
                                }`}>
                                  {isBoughtInOtherDeal ? 'BOUGHT IN OTHER DEAL' : sess.status}
                                </span>
                              </div>
                            </div>

                            {/* Session Lead Visual & Item Info */}
                            <div className="flex items-center justify-between gap-2.5">
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                {(sess.is_bundle || sessItems.length > 1) ? (
                                  <div className="flex -space-x-3 shrink-0 py-0.5">
                                    {sessItems.slice(0, 3).map((it, idx) => (
                                      <div key={idx} className="w-8 h-8 rounded-lg bg-white border border-hairline flex items-center justify-center p-0.5 shadow-clean-xs relative z-10" style={{ zIndex: 10 - idx }}>
                                        <img src={it.thumbnail || sess.item_thumbnail} alt="" className="max-h-full max-w-full object-contain" />
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <img
                                    src={sess.item_thumbnail}
                                    alt={sess.item_title}
                                    className="w-8 h-8 rounded-lg object-contain bg-white p-1 border border-hairline shrink-0"
                                  />
                                )}

                                <div className="truncate flex-1">
                                  <h4 className="font-bold text-ink truncate text-xs">
                                    {sess.item_title}
                                  </h4>
                                  <div className="text-[10px] text-muted truncate flex items-center gap-1.5 mt-0.5">
                                    <span>SKU: {sess.item_sku}</span>
                                    <span>•</span>
                                    <span>Asking: ₹{Number(sess.item_asking_price || sess.asking_price).toLocaleString('en-IN')}</span>
                                  </div>
                                </div>
                              </div>

                              {sess.last_offer_amount && sess.status !== 'SOLD' && (
                                <div className="shrink-0 text-right">
                                  <div className="text-[10px] text-muted uppercase">Offer</div>
                                  <div className="text-xs font-bold text-emerald-700 font-display">
                                    ₹{Number(sess.last_offer_amount).toLocaleString('en-IN')}
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* Collapsible Accordion Window for Deal Products */}
                            {isExpanded && (
                              <div className="mt-1 pt-2 border-t border-hairline/80 space-y-1.5 bg-subtle/50 p-2.5 rounded-xl animate-in fade-in duration-150">
                                <div className="flex items-center justify-between text-[10px] font-bold text-muted uppercase tracking-wider">
                                  <span>Hardware Items in Deal ({sessItems.length})</span>
                                  <span>Price (₹)</span>
                                </div>
                                {sessItems.map((prod, pIdx) => (
                                  <div key={pIdx} className="flex items-center justify-between text-[11px] bg-white p-2 rounded-lg border border-hairline shadow-clean-xs">
                                    <div className="flex items-center gap-2 min-w-0 flex-1">
                                      <div className="w-7 h-7 rounded bg-subtle p-0.5 border border-hairline shrink-0 flex items-center justify-center">
                                        <img src={prod.thumbnail || sess.item_thumbnail} alt="" className="max-h-full max-w-full object-contain" />
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <div className="font-semibold text-ink truncate">{prod.title || sess.item_title}</div>
                                        <div className="text-[9px] font-mono text-muted">{prod.sku || sess.item_sku}</div>
                                      </div>
                                    </div>
                                    <div className="font-bold text-ink shrink-0 font-display pl-2 text-right">
                                      ₹{(prod.synced_negotiated_price || prod.asking_price || 0).toLocaleString('en-IN')}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                          </div>
                        );
                      })}
                    </div>

                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT PANE: Dedicated Real-Time Negotiation Window (7 cols) */}
        <div className={`${selectedSessionId ? 'flex' : 'hidden lg:flex'} lg:col-span-7 bg-white rounded-2xl border border-hairline flex-col overflow-hidden shadow-clean-sm`}>
          
          {selectedSessionId && activeSession ? (
            <>
              {/* Compact Right-Pane Header & Slim Margin Bar */}
              <div className="px-3.5 py-2.5 border-b border-hairline bg-white shrink-0 space-y-2">
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <button
                      onClick={() => setSelectedSessionId(null)}
                      className="lg:hidden p-1.5 rounded-xl bg-subtle hover:bg-zinc-200 text-secondary hover:text-ink border border-hairline shrink-0"
                      title="Back to buyer list"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <img
                      src={activeSession.item_thumbnail}
                      alt={activeSession.item_title}
                      className="w-9 h-9 rounded-lg object-contain bg-subtle p-0.5 border border-hairline shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="px-1.5 py-0.5 rounded bg-subtle text-ink font-mono font-bold text-[10px] border border-hairline shrink-0">
                          #{activeSession.id}
                        </span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-light text-red-primary border border-red-border shrink-0">
                          {activeSession.item_category}
                        </span>
                        <h3 className="text-xs sm:text-sm font-display font-bold text-ink truncate" title={activeSession.item_title}>
                          {activeSession.item_title}
                        </h3>
                      </div>
                      <div className="text-[11px] text-secondary mt-0.5 flex items-center gap-2 truncate">
                        <span className="truncate">Buyer: <strong className="text-ink">{activeSession.buyer_name}</strong></span>
                        <span className="text-muted">•</span>
                        <span className="font-mono text-[10px] truncate">{activeSession.item_sku}</span>
                      </div>
                    </div>
                  </div>

                  {/* Active Session Status & Compact Actions */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => setShowBillModal(true)}
                      className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-white hover:bg-subtle text-ink border border-hairline shadow-clean-xs flex items-center gap-1 transition-colors whitespace-nowrap"
                      title="View live bill & charges"
                    >
                      <Receipt className="w-3 h-3 text-red-primary" />
                      <span>Bill</span>
                    </button>

                    <button
                      onClick={() => setShowActiveProductsTray(prev => !prev)}
                      className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-subtle hover:bg-zinc-200 text-ink border border-hairline flex items-center gap-1 transition-colors whitespace-nowrap"
                    >
                      <Layers className="w-3 h-3 text-red-primary" />
                      <span>{activeSession.items?.length || 1}</span>
                      {showActiveProductsTray ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>

                    {activeSession.status !== 'SOLD' && activeSession.status !== 'DROPPED' && (
                      <button
                        onClick={handleDropDeal}
                        className="px-2 py-1 rounded-xl text-xs font-semibold text-secondary hover:text-red-primary hover:bg-red-light/60 border border-hairline transition-colors flex items-center gap-1"
                        title="Cancel / Drop this negotiation channel"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Drop</span>
                      </button>
                    )}

                    {(() => {
                      const activeBuyerBoughtInOtherDeal = activeSession.status === 'SOLD_TO_OTHER' && (
                        (activeSession.item_buyer_id && activeSession.item_buyer_id === activeSession.buyer_id) ||
                        buyersList.find(b => b.buyer.id === activeSession.buyer_id)?.sessions.some(s => s.id !== activeSession.id && (s.status === 'SOLD' || s.status === 'AGREED' || s.status === 'RETURNED') && (s.item_id === activeSession.item_id || s.items?.some(it => it.id === activeSession.item_id)))
                      );

                      if (activeBuyerBoughtInOtherDeal) {
                        return (
                          <span className="px-2.5 py-1 rounded-lg text-xs font-bold uppercase bg-amber-100 text-amber-800 border border-amber-300">
                            BOUGHT IN OTHER DEAL
                          </span>
                        );
                      }

                      return (
                        <span className={`px-2.5 py-1 rounded-lg text-xs font-semibold uppercase ${
                          activeSession.status === 'DROPPED' 
                            ? 'bg-red-light text-red-primary border border-red-border' 
                            : activeSession.status === 'SOLD'
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : 'bg-subtle text-ink border border-hairline'
                        }`}>
                          {activeSession.status}
                        </span>
                      );
                    })()}
                  </div>
                </div>

                {/* Active Products Tray in CRM */}
                {showActiveProductsTray && (
                  <div className="mt-3 p-3 bg-subtle/80 rounded-xl border border-hairline animate-in slide-in-from-top-1 duration-150">
                    <span className="text-[10px] uppercase font-bold text-muted block mb-2">
                      Active Hardware in this Deal ({activeSession.items?.length || 1})
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(activeSession.items || [activeSession.item]).map((it) => {
                        if (!it) return null;
                        const syncedPrice = it.synced_negotiated_price || it.item_negotiated_price;
                        return (
                          <div key={it.id} className="p-2 rounded-xl bg-white border border-hairline flex items-center justify-between gap-2 shadow-clean-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <img src={it.thumbnail} alt={it.title} className="w-8 h-8 rounded-lg object-contain bg-subtle p-0.5 border border-hairline shrink-0" />
                              <div className="min-w-0">
                                <span className="text-[9px] font-mono uppercase px-1 py-0.2 rounded bg-subtle text-secondary">{it.sku}</span>
                                <p className="text-xs font-semibold text-ink truncate mt-0.5">{it.title}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <div className="text-right">
                                <span className="text-[10px] text-muted block">₹{(it.asking_price || 0).toLocaleString('en-IN')}</span>
                                {syncedPrice && (
                                  <span className="text-[9px] font-bold text-emerald-text bg-emerald-bg px-1 rounded block">
                                    Synced: ₹{Number(syncedPrice).toLocaleString('en-IN')}
                                  </span>
                                )}
                              </div>
                              {activeSession.items?.length > 1 && activeSession.status !== 'SOLD' && activeSession.status !== 'DROPPED' && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveItemFromDeal(it.id)}
                                  className="p-1 rounded-lg text-muted hover:text-red-primary hover:bg-red-light transition-colors"
                                  title="Remove product from this negotiation deal"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Compact Single-Line Margin Safety Strip */}
                <div className="px-2.5 py-1.5 rounded-xl bg-subtle/70 border border-hairline flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>Ask: <strong className="text-ink font-display">₹{Number(activeSession.asking_price).toLocaleString('en-IN')}</strong></span>
                    <span>Offer: <strong className="text-emerald-text font-display">{currentOffer ? `₹${Number(currentOffer).toLocaleString('en-IN')}` : 'None'}</strong></span>
                    <span className="pl-2 border-l border-hairline text-amber-700">Floor: <strong className="font-display">₹{Number(minFloor).toLocaleString('en-IN')}</strong></span>
                  </div>

                  {currentOffer && (
                    <span className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold flex items-center gap-1 ${
                      isSafeMargin 
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                        : 'bg-red-50 text-red-700 border border-red-200'
                    }`}>
                      {isSafeMargin ? <CheckCircle2 className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
                      <span>
                        {isSafeMargin 
                          ? `+₹${marginDelta.toLocaleString('en-IN')} Safe` 
                          : `-₹${Math.abs(marginDelta).toLocaleString('en-IN')} Below Floor`}
                      </span>
                    </span>
                  )}
                </div>
              </div>

              {/* Cancellation Requested Alert */}
              {activeSession.status === 'CANCELLATION_REQUESTED' && (
                <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                  <div className="flex items-center space-x-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                    <span>
                      <strong>CANCELLATION REQUESTED:</strong> {activeSession.cancellation_reason || 'Buyer requested cancellation.'}
                    </span>
                  </div>
                  <button
                    onClick={handleApproveCancellation}
                    disabled={actionLoading}
                    className="btn-red px-3 py-1 rounded-xl text-white font-semibold text-xs shadow-clean-xs"
                  >
                    Approve Cancellation &amp; Release Stock
                  </button>
                </div>
              )}

              {/* Return Requested Alert */}
              {activeSession.status === 'RETURN_REQUESTED' && (
                <div className="px-4 py-2.5 bg-rose-50 border-b border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900">
                  <div className="flex items-center space-x-2">
                    <RotateCcw className="w-4 h-4 text-rose-600 flex-shrink-0" />
                    <span>
                      <strong>RETURN REQUESTED:</strong> {activeSession.return_reason || '7-Day warranty claim.'}
                    </span>
                  </div>
                  <button
                    onClick={handleApproveReturn}
                    disabled={actionLoading}
                    className="btn-red px-3 py-1 rounded-xl text-white font-semibold text-xs shadow-clean-xs"
                  >
                    Approve Return &amp; Issue BlueDart Reverse AWB
                  </button>
                </div>
              )}

              {/* Message Thread with Interactive Deal Card */}
              <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-canvas">
                <InteractiveDealCard
                  session={activeSession}
                  role="ADMIN"
                  bookingOptions={bookingOptions}
                  onCounter={() => handleOpenAdminCounterModal()}
                  onModify={() => setShowActiveProductsTray((p) => !p)}
                  onCancel={handleDropDeal}
                  onVerifyPayment={handleVerifyPayment}
                  onRefreshSession={() => {
                    loadActiveSession(selectedSessionId);
                    loadCRMData();
                  }}
                />
                {activeMessages
                  .filter((msg) => !(msg.sender_id === 'sys_bot' && msg.type === 'TEXT'))
                  .map((msg) => {
                  const isAdmin = msg.sender_role === 'ADMIN';
                  const isOffer = msg.type === 'OFFER';
                  const isPaymentProof = msg.type === 'PAYMENT_PROOF';
                  const isPaymentReq = msg.type === 'PAYMENT_REQUEST';
                  const isSold = msg.type === 'PAYMENT_VERIFIED' || msg.type === 'ITEM_SOLD';
                  const isSystemLock = msg.type === 'SYSTEM_LOCK';

                  // Complete Itemized Bill Breakdown Card
                  if (msg.type === 'BILL_BREAKDOWN') {
                    const meta = msg.metadata ? (typeof msg.metadata === 'string' ? JSON.parse(msg.metadata) : msg.metadata) : {};
                    const lineItems = meta.line_items || [];
                    const subtotal = meta.hardware_subtotal || 0;
                    const shipping = meta.shipping_fee || 0;
                    const insurance = meta.insurance_fee || 0;
                    const handling = meta.handling_fee || 0;
                    const grandTotal = meta.grand_total || (subtotal + shipping + insurance + handling);

                    return (
                      <div key={msg.id} className="flex justify-center my-3">
                        <div className="max-w-lg w-full p-4 rounded-2xl bg-white border-2 border-hairline shadow-clean-sm">
                          <div className="flex items-center justify-between pb-2.5 border-b border-hairline">
                            <div className="flex items-center gap-1.5">
                              <Receipt className="w-4 h-4 text-red-primary" />
                              <span className="text-xs font-display font-extrabold uppercase text-ink">
                                Official Hardware Bill Breakdown
                              </span>
                            </div>
                            <span className="text-[10px] font-mono text-muted">
                              {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>

                          <div className="my-2.5 divide-y divide-hairline">
                            {lineItems.map((li, idx) => (
                              <div key={idx} className="py-1.5 flex items-center justify-between text-xs">
                                <div className="min-w-0 pr-2">
                                  <span className="font-semibold text-ink block truncate">{li.title}</span>
                                  <span className="text-[10px] font-mono text-muted uppercase">SKU: {li.sku}</span>
                                </div>
                                <div className="text-right flex-shrink-0">
                                  <span className="font-bold text-ink font-display">₹{Number(li.unit_price).toLocaleString('en-IN')}</span>
                                  {li.discount > 0 && (
                                    <span className="text-[10px] text-emerald-text font-medium block">
                                      -₹{Number(li.discount).toLocaleString('en-IN')}
                                    </span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>

                          <div className="pt-2 border-t border-hairline space-y-1 text-xs text-secondary">
                            <div className="flex items-center justify-between">
                              <span>Hardware Subtotal:</span>
                              <span className="font-bold text-ink">₹{Number(subtotal).toLocaleString('en-IN')}</span>
                            </div>
                            <div className="flex items-center justify-between text-[11px]">
                              <span>Express BlueDart Freight:</span>
                              <span className="font-semibold text-ink">₹{Number(shipping).toLocaleString('en-IN')}</span>
                            </div>
                            <div className="flex items-center justify-between text-[11px]">
                              <span>Transit Risk Insurance:</span>
                              <span className="font-semibold text-ink">₹{Number(insurance).toLocaleString('en-IN')}</span>
                            </div>
                            {handling > 0 && (
                              <div className="flex items-center justify-between text-[11px]">
                                <span>Handling &amp; Diagnostic:</span>
                                <span className="font-semibold text-ink">₹{Number(handling).toLocaleString('en-IN')}</span>
                              </div>
                            )}
                          </div>

                          <div className="mt-2.5 pt-2.5 border-t-2 border-ink flex items-center justify-between">
                            <span className="text-xs uppercase font-extrabold text-ink font-display">
                              Total Amount Payable
                            </span>
                            <span className="text-xl font-extrabold text-red-primary font-display">
                              ₹{Number(grandTotal).toLocaleString('en-IN')}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  // Cancellation Request Card
                  if (msg.type === 'CANCEL_REQUEST') {
                    return (
                      <div key={msg.id} className="flex justify-center my-2">
                        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs max-w-md w-full shadow-clean-xs">
                          <div className="flex items-center gap-1.5 font-bold uppercase text-[11px] text-amber-800 pb-1 border-b border-amber-200">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                            <span>Cancellation Requested by Buyer</span>
                          </div>
                          <p className="mt-2 text-xs text-amber-950 font-medium">{msg.content}</p>
                          {activeSession.status === 'CANCELLATION_REQUESTED' && (
                            <div className="mt-2.5 pt-2 border-t border-amber-200 flex justify-end">
                              <button
                                onClick={handleApproveCancellation}
                                disabled={actionLoading}
                                className="btn-red px-3 py-1 rounded-lg text-white font-semibold text-xs shadow-clean-xs"
                              >
                                Approve &amp; Release Stock
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }

                  // Cancellation Approved Card
                  if (msg.type === 'CANCEL_APPROVED') {
                    return (
                      <div key={msg.id} className="flex justify-center my-2">
                        <div className="p-3 rounded-xl bg-zinc-100 border border-zinc-200 text-secondary text-xs flex items-center gap-2 max-w-md w-full">
                          <Ban className="w-4 h-4 text-red-primary shrink-0" />
                          <div>
                            <span className="font-bold text-ink block">Cancellation Approved</span>
                            <span className="text-[11px] text-muted">{msg.content}</span>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  // Return Request Card
                  if (msg.type === 'RETURN_REQUEST') {
                    return (
                      <div key={msg.id} className="flex justify-center my-2">
                        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs max-w-md w-full shadow-clean-xs">
                          <div className="flex items-center gap-1.5 font-bold uppercase text-[11px] text-rose-800 pb-1 border-b border-rose-200">
                            <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                            <span>7-Day Return Claim Raised</span>
                          </div>
                          <p className="mt-2 text-xs text-rose-950 font-medium">{msg.content}</p>
                          {activeSession.status === 'RETURN_REQUESTED' && (
                            <div className="mt-2.5 pt-2 border-t border-rose-200 flex justify-end">
                              <button
                                onClick={handleApproveReturn}
                                disabled={actionLoading}
                                className="btn-red px-3 py-1 rounded-lg text-white font-semibold text-xs shadow-clean-xs"
                              >
                                Approve Return &amp; Issue BlueDart AWB
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }

                  // Return Approved Card
                  if (msg.type === 'RETURN_APPROVED') {
                    return (
                      <div key={msg.id} className="flex justify-center my-2">
                        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs max-w-md w-full shadow-clean-xs">
                          <div className="flex items-center gap-1.5 font-bold uppercase text-[11px] text-emerald-800 pb-1 border-b border-emerald-200">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Return Approved &amp; Reverse Pickup Scheduled</span>
                          </div>
                          <p className="mt-2 text-xs text-emerald-950">{msg.content}</p>
                        </div>
                      </div>
                    );
                  }

                  if (isSystemLock) {
                    return (
                      <div key={msg.id} className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs text-center">
                        <AlertCircle className="w-4 h-4 mx-auto mb-1 text-red-primary" />
                        <span className="font-bold block">{msg.sender_name}</span>
                        <span>{msg.content}</span>
                      </div>
                    );
                  }

                  if (isPaymentProof) {
                    return (
                      <div key={msg.id} className="p-4 rounded-xl bg-white border border-blue-200 shadow-clean-sm text-xs space-y-2">
                        <div className="flex items-center justify-between text-blue-700 font-bold">
                          <span className="flex items-center gap-1.5">
                            <IndianRupee className="w-4 h-4" />
                            <span>Manual UPI Payment Proof Submitted</span>
                          </span>
                          <span className="text-[10px] text-muted">{new Date(msg.created_at).toLocaleTimeString()}</span>
                        </div>
                        <p className="text-secondary">{msg.content}</p>
                        {msg.metadata?.utr && (
                          <div className="p-2.5 rounded-xl bg-subtle border border-hairline flex items-center justify-between">
                            <span className="text-secondary font-medium">Transaction / UTR ID:</span>
                            <span className="text-ink font-bold font-mono tracking-wider">{msg.metadata.utr}</span>
                          </div>
                        )}
                        {msg.metadata?.screenshot && (
                          <a href={msg.metadata.screenshot} target="_blank" rel="noreferrer" className="block">
                            <img
                              src={msg.metadata.screenshot}
                              alt="Buyer payment proof"
                              className="max-h-40 rounded-lg border border-hairline object-contain bg-subtle p-1"
                            />
                          </a>
                        )}
                        {msg.metadata?.shipping_address && (
                          <div className="text-[11px] text-secondary">
                            <strong className="text-ink">Shipping Address:</strong> {msg.metadata.shipping_address}
                          </div>
                        )}
                      </div>
                    );
                  }

                  if (msg.type === 'ITEM_OFFER') {
                    const meta = msg.metadata ? (typeof msg.metadata === 'string' ? JSON.parse(msg.metadata) : msg.metadata) : {};
                    return (
                      <div key={msg.id} className={`flex flex-col ${isAdmin ? 'items-end' : 'items-start'}`}>
                        <div className="p-3.5 rounded-2xl bg-white border-2 border-amber-300 shadow-clean-sm max-w-[85%] text-xs space-y-2">
                          <div className="flex items-center justify-between text-amber-700 font-bold">
                            <span className="flex items-center gap-1"><Tag className="w-3.5 h-3.5" /> Itemized Counter</span>
                            <span className="text-[10px] text-muted">{new Date(msg.created_at).toLocaleTimeString()}</span>
                          </div>
                          <div className="p-2 rounded-xl bg-subtle border border-hairline flex items-center justify-between">
                            <span className="font-semibold text-ink">{meta.item_title} ({meta.item_sku})</span>
                            <span className="font-bold text-amber-700">₹{Number(meta.item_price || 0).toLocaleString('en-IN')}</span>
                          </div>
                          <div className="text-center font-display font-extrabold text-amber-600">
                            New Bundle Total: ₹{Number(meta.total_bundle_price || 0).toLocaleString('en-IN')}
                          </div>
                          {msg.content && <p className="italic text-secondary text-center">"{msg.content}"</p>}
                        </div>
                      </div>
                    );
                  }

                  if (msg.type === 'ITEM_ADDED' || msg.type === 'ITEM_REMOVED' || msg.type === 'DROPPED') {
                    const isDrop = msg.type === 'DROPPED';
                    return (
                      <div key={msg.id} className="flex justify-center my-1.5">
                        <div className={`px-3 py-1.5 rounded-xl border text-center text-xs flex items-center gap-1.5 ${
                          isDrop ? 'bg-red-light/60 border-red-border text-red-800' : 'bg-subtle border-hairline text-secondary'
                        }`}>
                          {isDrop ? <Ban className="w-3.5 h-3.5 text-red-primary" /> : <Layers className="w-3.5 h-3.5 text-muted" />}
                          <span>{msg.content}</span>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isAdmin ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-center gap-1.5 text-[10px] text-muted mb-0.5">
                        <span className="font-semibold text-secondary">{msg.sender_name}</span>
                        <span>•</span>
                        <span>{new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>

                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs font-sans shadow-clean-sm leading-relaxed ${
                          isAdmin 
                            ? 'bg-red-primary text-white rounded-tr-none' 
                            : isOffer
                              ? 'bg-white border-2 border-emerald-300 text-ink rounded-tl-none'
                              : isPaymentReq
                                ? 'bg-white border-2 border-red-border text-ink rounded-tl-none'
                                : 'bg-white border border-hairline text-ink rounded-tl-none'
                        }`}
                      >
                        <p className="whitespace-pre-wrap">{msg.content}</p>

                        {/* Live Bill breakdown embedded in counter offer */}
                        {isOffer && msg.metadata?.line_items?.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-hairline/80 space-y-1.5 text-ink">
                            <div className="divide-y divide-hairline bg-subtle/40 rounded-xl p-2 border border-hairline">
                              {msg.metadata.line_items.map((li, idx) => (
                                <div key={idx} className="py-1.5 flex items-center justify-between text-[11px]">
                                  <div className="truncate pr-2">
                                    <span className="font-semibold block truncate">{li.title}</span>
                                    <span className="text-[10px] text-muted">SKU: {li.sku}</span>
                                  </div>
                                  <div className="text-right shrink-0">
                                    <span className="font-bold">₹{Number(li.negotiated_price || li.unit_price).toLocaleString('en-IN')}</span>
                                    {(li.discount_percent > 0 || li.discount > 0) && (
                                      <span className="text-[9px] font-bold text-emerald-text block">
                                        {li.discount_percent ? `${li.discount_percent}% OFF` : `Saved ₹${li.discount}`}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                            <div className="flex items-center justify-between text-[11px] pt-1">
                              <span className="text-muted">Fulfillment:</span>
                              <span className="font-semibold">
                                {msg.metadata.fulfillment_type === 'HIGHONTEK_DELIVERY' ? `Delivery (₹${msg.metadata.shipping_fee || 450})` : 'Self-Pickup (₹0)'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between font-extrabold text-xs pt-1 border-t border-hairline">
                              <span>Grand Total:</span>
                              <span className="text-red-primary">₹{Number(msg.metadata.grand_total || msg.metadata.offer_amount).toLocaleString('en-IN')}</span>
                            </div>
                          </div>
                        )}

                        {/* QR Code preview inside payment request message */}
                        {isPaymentReq && msg.metadata?.qr_url && (
                          <div className="mt-2.5 p-2 bg-subtle border border-hairline rounded-xl inline-block">
                            <img src={msg.metadata.qr_url} alt="UPI QR" className="w-28 h-28 object-contain" />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Action Bar & Quick Buttons */}
              <div className="p-3 sm:p-3.5 border-t border-hairline bg-white space-y-2.5 safe-area-inset-bottom shrink-0">
                
                {/* Offer Action Buttons (Admin controls) */}
                <div className="flex flex-wrap items-center gap-2">
                  {activeSession.offer_status === 'PENDING' && (
                    <>
                      <button
                        onClick={handleAcceptOffer}
                        disabled={actionLoading}
                        className="btn-red px-3 py-2 rounded-xl text-white font-semibold text-xs transition-all shadow-clean-sm flex items-center gap-1 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Accept ₹{Number(currentOffer).toLocaleString('en-IN')}</span>
                      </button>

                      <button
                        onClick={() => handleOpenAdminCounterModal()}
                        className="px-3 py-2 rounded-xl bg-subtle hover:bg-zinc-200 border border-hairline text-ink font-semibold text-xs transition-colors"
                      >
                        Counter Offer
                      </button>
                    </>
                  )}

                  <button
                    onClick={() => setShowBillModal(true)}
                    disabled={actionLoading}
                    className="px-3 py-2 rounded-xl bg-subtle hover:bg-zinc-200 text-ink border border-hairline font-semibold text-xs transition-all flex items-center gap-1 disabled:opacity-50"
                    title="Generate complete itemized bill with freight & insurance"
                  >
                    <Receipt className="w-3.5 h-3.5 text-red-primary" />
                    <span>Generate Bill</span>
                  </button>

                  <button
                    onClick={handleRequestUPI}
                    disabled={actionLoading}
                    className="px-3 py-2 rounded-xl bg-red-light hover:bg-red-primary hover:text-white text-red-primary border border-red-border font-semibold text-xs transition-all flex items-center gap-1 disabled:opacity-50"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Send UPI QR</span>
                  </button>

                  {(activeSession.status === 'PAYMENT_PENDING' || activeSession.payment_utr || activeSession.payment_screenshot || activeSession.payment_method === 'CASH_AT_PICKUP') && activeSession.status !== 'SOLD' && (
                    <button
                      onClick={handleVerifyPayment}
                      disabled={actionLoading}
                      className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition-all flex items-center gap-1 disabled:opacity-50 shadow-clean-sm"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Confirm Payment &amp; Place Order</span>
                    </button>
                  )}
                </div>

                {/* Chat Message Input */}
                <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Type technical advice or negotiation terms..."
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    className="flex-1 min-w-0 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-xl bg-subtle border border-hairline text-xs font-sans text-ink placeholder-muted focus:outline-none focus:border-red-primary"
                  />
                  <button
                    type="submit"
                    disabled={!messageText.trim()}
                    className="p-2.5 rounded-xl btn-red text-white transition-all shadow-clean-sm disabled:opacity-40"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>

              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-secondary text-xs">
              <MessageSquare className="w-12 h-12 text-muted mb-3" />
              <p className="text-ink font-display font-bold text-sm">No Active Negotiation Channel</p>
              <p className="text-xs text-muted mt-1 max-w-xs">
                Select a buyer and hardware SKU from the left pane to view real-time chat messages and offer actions.
              </p>
            </div>
          )}

        </div>

      </div>

  
      {/* ======================================================== */}
      {/* UNIFIED ADMIN MULTI-ITEM COUNTER BILL MODAL              */}
      {/* ======================================================== */}
      {showCounterBox && (
        <div className="fixed inset-0 z-60 flex items-start sm:items-center justify-center p-3 sm:p-4 bg-ink/40 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-2xl bg-white border border-hairline rounded-2xl p-4 sm:p-6 shadow-clean-xl animate-in zoom-in-95 duration-150 my-auto flex flex-col max-h-[92dvh]">
            <div className="flex items-center justify-between pb-3.5 border-b border-hairline shrink-0">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-amber-600" />
                <div>
                  <h3 className="text-sm font-display font-extrabold uppercase text-ink">
                    Admin Counter Bill ({adminActiveProducts.length} {adminActiveProducts.length === 1 ? 'Product' : 'Products'})
                  </h3>
                  <p className="text-[11px] text-muted">
                    Set customized counter prices for all components. The bill subtotal and discounts update live.
                  </p>
                </div>
              </div>
              <button onClick={() => setShowCounterBox(false)} className="text-secondary hover:text-ink">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable list */}
            <div className="my-3 space-y-2.5 overflow-y-auto flex-1 pr-1">
              {adminActiveProducts.map((p) => {
                if (!p) return null;
                const asking = p.asking_price || 0;
                const currentVal = adminItemCounterPrices[p.id] !== undefined ? adminItemCounterPrices[p.id] : String(p.synced_negotiated_price || p.item_negotiated_price || p.negotiated_price || asking);
                const currentNum = Number(currentVal) || 0;
                const diff = asking - currentNum;
                const discountPct = asking > 0 ? Math.round((diff / asking) * 100) : 0;
                const canRemove = adminActiveProducts.length > 1;

                return (
                  <div key={p.id} className="p-3 rounded-xl bg-subtle/80 border border-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <img
                        src={p.thumbnail}
                        alt={p.title}
                        className="w-12 h-12 rounded-lg object-contain bg-white p-1 border border-hairline shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[9px] font-mono uppercase px-1.5 py-0.2 rounded bg-white text-secondary border border-hairline font-bold">
                            {p.sku}
                          </span>
                          <span className="text-[9px] font-semibold text-secondary px-1.5 py-0.2 rounded bg-white border border-hairline">
                            {p.condition_label || p.condition_grade}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-ink truncate mt-0.5" title={p.title}>
                          {p.title}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5 text-xs">
                          <span className="text-muted text-[11px]">
                            Asking: <strong className="text-ink font-semibold">₹{asking.toLocaleString('en-IN')}</strong>
                          </span>
                          {diff > 0 ? (
                            <span className="text-[10px] font-bold text-emerald-text bg-emerald-bg px-1.5 py-0.2 rounded">
                              -{discountPct}% OFF (-₹{diff.toLocaleString('en-IN')})
                            </span>
                          ) : diff < 0 ? (
                            <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded">
                              +₹{Math.abs(diff).toLocaleString('en-IN')}
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-muted bg-white px-1.5 py-0.2 rounded border border-hairline">
                              At Asking
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center sm:flex-col sm:items-end justify-between gap-1.5 shrink-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-ink">₹</span>
                        <input
                          type="number"
                          value={currentVal}
                          onChange={(e) => setAdminItemCounterPrices(prev => ({ ...prev, [p.id]: e.target.value }))}
                          placeholder={String(asking)}
                          className="w-28 sm:w-32 px-2.5 py-1.5 bg-white border border-hairline rounded-lg text-sm font-display font-extrabold text-ink focus:outline-none focus:border-red-primary"
                        />
                        {canRemove && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (confirm(`Remove ${p.title} from this negotiation?`)) {
                                await handleRemoveItemFromDeal(p.id);
                                setAdminItemCounterPrices(prev => {
                                  const next = { ...prev };
                                  delete next[p.id];
                                  return next;
                                });
                              }
                            }}
                            className="p-1.5 rounded-lg text-muted hover:text-red-primary hover:bg-red-light transition-colors"
                            title="Remove product from this negotiation deal"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {/* Presets */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setAdminItemCounterPrices(prev => ({ ...prev, [p.id]: String(Math.round(asking * 0.95)) }))}
                          className="px-1.5 py-0.5 rounded bg-white hover:bg-zinc-200 text-[10px] font-mono text-secondary border border-hairline transition-colors"
                        >
                          -5%
                        </button>
                        <button
                          type="button"
                          onClick={() => setAdminItemCounterPrices(prev => ({ ...prev, [p.id]: String(Math.round(asking * 0.90)) }))}
                          className="px-1.5 py-0.5 rounded bg-white hover:bg-zinc-200 text-[10px] font-mono text-secondary border border-hairline transition-colors"
                        >
                          -10%
                        </button>
                        <button
                          type="button"
                          onClick={() => setAdminItemCounterPrices(prev => ({ ...prev, [p.id]: String(Math.round(asking * 0.85)) }))}
                          className="px-1.5 py-0.5 rounded bg-white hover:bg-zinc-200 text-[10px] font-mono text-secondary border border-hairline transition-colors"
                        >
                          -15%
                        </button>
                        <button
                          type="button"
                          onClick={() => setAdminItemCounterPrices(prev => ({ ...prev, [p.id]: String(asking) }))}
                          className="px-1.5 py-0.5 rounded bg-white hover:bg-zinc-200 text-[10px] font-mono text-muted border border-hairline transition-colors"
                        >
                          Reset
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Simple Bill Summary */}
            <div className="p-3.5 rounded-xl bg-subtle border border-hairline text-xs space-y-1.5 shrink-0">
              <div className="flex items-center justify-between text-secondary">
                <span>Total Combined Asking Price:</span>
                <span className="font-semibold text-ink line-through">₹{totalAdminAsking.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex items-center justify-between text-secondary">
                <span>Countered Hardware Subtotal:</span>
                <span className="font-bold text-ink text-sm font-display">₹{calculatedAdminCounterSubtotal.toLocaleString('en-IN')}</span>
              </div>
              {totalAdminSavings > 0 && (
                <div className="flex items-center justify-between text-emerald-text font-semibold">
                  <span>Overall Hardware Discount:</span>
                  <span>-₹{totalAdminSavings.toLocaleString('en-IN')} (-{totalAdminSavingsPercent}% OFF)</span>
                </div>
              )}
              <div className="flex items-center justify-between text-secondary pt-1 border-t border-hairline">
                <span className="flex items-center gap-1">
                  {activeSession.fulfillment_type === 'HIGHONTEK_DELIVERY' ? <Truck className="w-3.5 h-3.5 text-blue-600" /> : <Store className="w-3.5 h-3.5 text-secondary" />}
                  <span>Fulfillment ({activeSession.fulfillment_type === 'HIGHONTEK_DELIVERY' ? 'Express Logistics' : 'Self-Pickup'}):</span>
                </span>
                <span className="font-semibold text-ink">
                  {activeSession.fulfillment_type === 'HIGHONTEK_DELIVERY' ? `+₹${(activeSession.shipping_fee || 450) + (activeSession.insurance_fee || 250)}` : '₹0 (Free)'}
                </span>
              </div>
              <div className="flex items-center justify-between font-extrabold text-sm text-ink pt-1.5 border-t border-hairline">
                <span>Grand Total:</span>
                <span className="text-base text-red-primary font-display">
                  ₹{(calculatedAdminCounterSubtotal + (activeSession.fulfillment_type === 'HIGHONTEK_DELIVERY' ? (activeSession.shipping_fee || 450) + (activeSession.insurance_fee || 250) : 0)).toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            {/* Message Note */}
            <div className="mt-2.5 shrink-0">
              <input
                type="text"
                placeholder="Optional admin note (e.g. Verified benchmark tests passed, ready to dispatch)..."
                value={adminCounterNote}
                onChange={(e) => setAdminCounterNote(e.target.value)}
                className="w-full px-3.5 py-2 bg-subtle border border-hairline rounded-xl text-xs text-ink focus:outline-none focus:border-red-primary font-sans"
              />
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2 pt-3 border-t border-hairline mt-3 shrink-0">
              <button
                type="button"
                onClick={() => setShowCounterBox(false)}
                className="flex-1 py-2.5 rounded-xl bg-subtle hover:bg-zinc-200 text-xs font-semibold text-secondary transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmitAdminCounterBill}
                disabled={actionLoading || calculatedAdminCounterSubtotal <= 0}
                className="flex-1 py-2.5 rounded-xl btn-red text-white font-bold text-xs shadow-clean-sm transition-colors disabled:opacity-50"
              >
                Send Counter Bill • ₹{calculatedAdminCounterSubtotal.toLocaleString('en-IN')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* ADMIN LIVE BILL & FINAL BILL GENERATION MODAL            */}
      {/* ======================================================== */}
      {showBillModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-ink/40 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white border border-hairline rounded-3xl p-6 shadow-clean-xl max-h-[90vh] overflow-y-auto animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3.5 border-b border-hairline">
              <span className="text-sm font-display font-extrabold uppercase text-ink flex items-center gap-2">
                <Receipt className="w-4 h-4 text-red-primary" />
                <span>Live Hardware Bill &amp; Logistics Desk</span>
              </span>
              <button onClick={() => setShowBillModal(false)} className="text-secondary hover:text-ink">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Line items with discounts */}
            <div className="my-3 space-y-2">
              <span className="text-[10px] uppercase font-bold text-muted block">Deal Components ({activeSession.items?.length || 1})</span>
              <div className="divide-y divide-hairline bg-subtle/50 rounded-2xl border border-hairline p-3">
                {(activeSession.items || [activeSession.item]).map((it, idx) => {
                  if (!it) return null;
                  const asking = it.asking_price || 0;
                  const currentPrice = it.negotiated_price || it.synced_negotiated_price || asking;
                  const discountAmt = Math.max(0, asking - currentPrice);
                  const discountPct = asking > 0 ? Math.round((discountAmt / asking) * 100) : 0;

                  return (
                    <div key={idx} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="truncate min-w-0 flex-1">
                        <span className="font-bold text-ink block truncate">{it.title}</span>
                        <span className="text-[10px] font-mono text-muted uppercase">SKU: {it.sku}</span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-bold text-ink font-display block">₹{Number(currentPrice).toLocaleString('en-IN')}</span>
                        {discountAmt > 0 && (
                          <span className="text-[10px] text-emerald-text font-bold bg-emerald-bg px-1 rounded block">
                            Saved ₹{Number(discountAmt).toLocaleString('en-IN')} ({discountPct}% OFF)
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Fulfillment selector */}
            <div className="my-3 space-y-1.5">
              <span className="text-[10px] uppercase font-bold text-secondary block">Fulfillment Method</span>
              <div className="grid grid-cols-3 gap-2 text-xs">
                {[
                  { id: 'SELF_PICKUP', label: '🏬 Self-Pickup', sub: 'Free (₹0)' },
                  { id: 'BUYER_COURIER', label: '📦 Buyer Courier', sub: 'Free (₹0)' },
                  { id: 'HIGHONTEK_DELIVERY', label: '🚚 HighOnTek Express', sub: `+₹${billShippingFee}` }
                ].map(ft => (
                  <button
                    key={ft.id}
                    type="button"
                    onClick={() => handleUpdateFulfillmentMode(ft.id)}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      adminFulfillmentMode === ft.id
                        ? 'bg-red-light/30 border-red-border shadow-clean-xs'
                        : 'bg-white border-hairline text-secondary'
                    }`}
                  >
                    <span className="font-bold block text-ink">{ft.label}</span>
                    <span className="text-[10px] text-muted block mt-0.5">{ft.sub}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Charges Adjusters */}
            {adminFulfillmentMode === 'HIGHONTEK_DELIVERY' && (
              <div className="grid grid-cols-2 gap-2 my-2 text-xs">
                <div>
                  <label className="text-[10px] uppercase font-bold text-secondary block mb-1">Express Freight (₹)</label>
                  <input
                    type="number"
                    value={billShippingFee}
                    onChange={(e) => setBillShippingFee(e.target.value)}
                    className="w-full px-3 py-1.5 bg-subtle border border-hairline rounded-xl font-bold font-mono text-ink"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-secondary block mb-1">Transit Insurance (₹)</label>
                  <input
                    type="number"
                    value={billInsuranceFee}
                    onChange={(e) => setBillInsuranceFee(e.target.value)}
                    className="w-full px-3 py-1.5 bg-subtle border border-hairline rounded-xl font-bold font-mono text-ink"
                  />
                </div>
              </div>
            )}

            <div className="flex gap-2 my-2">
              <button
                type="button"
                onClick={handleUpdateChargesOnly}
                disabled={billLoading}
                className="w-full py-2 rounded-xl bg-subtle hover:bg-zinc-200 text-ink font-semibold text-xs border border-hairline transition-colors"
              >
                Notify Updated Charges in Chat
              </button>
            </div>

            {/* Payment Method & Finalize */}
            <div className="pt-3 border-t border-hairline space-y-2">
              <label className="text-[10px] uppercase font-bold text-secondary block">Payment Method for Final Bill</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'UPI_QR', label: 'UPI QR' },
                  { id: 'BANK_TRANSFER', label: 'Bank Transfer' },
                  { id: 'CASH_ON_PICKUP', label: 'Pay on Bench' }
                ].map(pm => (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setAdminPaymentMethod(pm.id)}
                    className={`py-1.5 px-2 rounded-xl text-xs font-semibold border transition-all ${
                      adminPaymentMethod === pm.id
                        ? 'bg-white border-red-border text-red-primary shadow-clean-xs font-bold'
                        : 'bg-subtle text-secondary border-hairline'
                    }`}
                  >
                    {pm.label}
                  </button>
                ))}
              </div>

              <div className="pt-2 flex items-center justify-between text-xs">
                <span className="font-bold text-secondary">Total Payable:</span>
                <span className="text-xl font-extrabold text-red-primary font-display">
                  ₹{Number((activeSession.last_offer_amount || activeSession.agreed_price || activeSession.asking_price || 0) + (adminFulfillmentMode === 'HIGHONTEK_DELIVERY' ? (Number(billShippingFee) + Number(billInsuranceFee)) : 0)).toLocaleString('en-IN')}
                </span>
              </div>

              <button
                onClick={handleGenerateBill}
                disabled={billLoading}
                className="w-full py-2.5 rounded-xl btn-red text-white font-bold text-xs shadow-clean-sm flex items-center justify-center gap-1.5 mt-2"
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>{billLoading ? 'Posting...' : 'Generate Official Final Bill to Chat'}</span>
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}