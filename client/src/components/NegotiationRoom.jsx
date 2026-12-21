import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { socket } from '../utils/socket';
import { sound } from '../utils/audio';
import confetti from 'canvas-confetti';
import {
  X,
  Send,
  Image as ImageIcon,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  CreditCard,
  QrCode,
  Copy,
  Check,
  FileCheck,
  Truck,
  IndianRupee,
  Lock,
  Flame,
  AlertTriangle,
  Sparkles,
  Layers,
  Plus,
  Trash2,
  Tag,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Package,
  Ban,
  Receipt,
  RotateCcw,
  Undo2,
  Store,
  MapPin,
  Upload
} from 'lucide-react';
import InteractiveDealCard from './InteractiveDealCard';

const safePlay = (fn) => {
  try {
    if (typeof fn === 'function') fn();
  } catch {
    // Audio fail-safe
  }
};

export default function NegotiationRoom() {
  const navigate = useNavigate();
  const { 
    activeSessionId, 
    closeNegotiation, 
    currentUser, 
    setSelectedProduct,
    items,
    wishlistIds,
    negotiatingBundleIds
  } = useApp();

  const [session, setSession] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [typingUser, setTypingUser] = useState(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [copiedTracking, setCopiedTracking] = useState(false);

  // Active Products Tray & Bundle Management
  const [showActiveProductsTray, setShowActiveProductsTray] = useState(false);
  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [showDropModal, setShowDropModal] = useState(false);
  const [dropReason, setDropReason] = useState('');

  // Image Upload / Attachment State
  const [showImagePicker, setShowImagePicker] = useState(false);
  const [customImageUrl, setCustomImageUrl] = useState('');

  // Structured Offer Modal (All items / Unified Counter Bill)
  const [showCounterModal, setShowCounterModal] = useState(false);
  const [itemCounterPrices, setItemCounterPrices] = useState({});
  const [offerMode, setOfferMode] = useState('BUNDLE_TOTAL'); // 'BUNDLE_TOTAL' or 'ITEMIZED'
  const [selectedOfferItemId, setSelectedOfferItemId] = useState('');
  const [itemCounterAmount, setItemCounterAmount] = useState('');
  const [counterAmount, setCounterAmount] = useState('');
  const [counterNote, setCounterNote] = useState('');

  // Payment Proof Modal
  const [showPaymentProofModal, setShowPaymentProofModal] = useState(false);
  const [paymentUtr, setPaymentUtr] = useState('');
  const [paymentScreenshotUrl, setPaymentScreenshotUrl] = useState('');
  const [uploadingProofFile, setUploadingProofFile] = useState(false);
  const [bookingOptions, setBookingOptions] = useState(null);
  const [bookingConfigNotice, setBookingConfigNotice] = useState(null);
  const [shippingAddress, setShippingAddress] = useState(
    'Flat 402, Apex Cyber Heights, Indiranagar, Bengaluru - 560038'
  );

  // Cancellation Modal
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelLoading, setCancelLoading] = useState(false);

  // Return Modal
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnReason, setReturnReason] = useState('');
  const [returnDefectNotes, setReturnDefectNotes] = useState('');
  const [returnLoading, setReturnLoading] = useState(false);

  // Live Interactive Bill & Fulfillment Modal
  const [showLiveBillModal, setShowLiveBillModal] = useState(false);
  const [selectedFulfillmentType, setSelectedFulfillmentType] = useState('SELF_PICKUP');
  const [fulfillmentNotes, setFulfillmentNotes] = useState('');
  const [fulfillmentAddressInput, setFulfillmentAddressInput] = useState('');
  const [fulfillmentLoading, setFulfillmentLoading] = useState(false);
  const [adminPaymentMethod, setAdminPaymentMethod] = useState('UPI_QR');
  const [adminCustomFreight, setAdminCustomFreight] = useState('450');
  const [adminCustomInsurance, setAdminCustomInsurance] = useState('250');
  const [adminCustomHandling, setAdminCustomHandling] = useState('0');
  const [chargesLoading, setChargesLoading] = useState(false);

  // Bill Breakdown Modal
  const [showBillModal, setShowBillModal] = useState(false);
  const [billShippingFee, setBillShippingFee] = useState('450');
  const [billInsuranceFee, setBillInsuranceFee] = useState('250');
  const [billHandlingFee, setBillHandlingFee] = useState('0');
  const [billLoading, setBillLoading] = useState(false);


  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  // Fetch Session data
  const fetchSession = async () => {
    if (!activeSessionId) return;
    try {
      const res = await fetch(`/api/sessions/${activeSessionId}`);
      if (res.ok) {
        const data = await res.json();
        setSession(data);
        setMessages(data.messages || []);
      }
    } catch (err) {
      console.error('Failed to load negotiation session:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSession();
  }, [activeSessionId]);

  // Socket connection & event handling
  useEffect(() => {
    if (!activeSessionId || !currentUser) return;

    socket.emit('join_session', {
      sessionId: activeSessionId,
      userId: currentUser.id,
      role: currentUser.role
    });

    if (currentUser?.id) {
      socket.subscribeBuyer(currentUser.id);
    }

    const handleNewMessage = (msg) => {
      setMessages((prev) => {
        if (prev.some(m => m.id === msg.id)) return prev;
        return [...prev, msg];
      });

      if (msg.sender_id !== currentUser.id) {
        if (msg.type === 'OFFER' || msg.type === 'ITEM_OFFER' || msg.type === 'OFFER_ACCEPT') {
          safePlay(() => sound?.playOfferPing?.());
        } else {
          safePlay(() => sound?.playMechanicalClick?.());
        }
      }
    };

    const handleSessionUpdated = (updatedSession) => {
      setSession(prev => ({
        ...prev,
        ...updatedSession
      }));
    };

    const handlePaymentVerified = ({ session: updatedSession, item }) => {
      setSession(prev => ({ ...prev, ...updatedSession, item_status: 'SOLD' }));
      safePlay(() => sound?.playSuccessChime?.());
      try {
        confetti({
          particleCount: 90,
          spread: 75,
          origin: { y: 0.6 },
          colors: ['#DC2626', '#10B981', '#06B6D4', '#F59E0B']
        });
      } catch {
        // Safe failover
      }
    };

    const handleChannelLocked = ({ reason }) => {
      setSession(prev => ({ ...prev, status: 'SOLD_TO_OTHER' }));
      safePlay(() => sound?.playMechanicalClick?.());
    };

    const handlePriceSynced = (syncData) => {
      fetchSession();
    };

    const handleUserTyping = ({ isTyping, senderName, senderRole, sessionId }) => {
      if (sessionId === activeSessionId) {
        if (isTyping) {
          setTypingUser({ name: senderName, role: senderRole });
        } else {
          setTypingUser(null);
        }
      }
    };

    const handleBookingUpdated = (opts) => {
      if (!opts) return;
      setBookingOptions(opts);
      setBookingConfigNotice('HighOnTek Admin updated available payment & delivery options.');
      setTimeout(() => setBookingConfigNotice(null), 6000);
    };

    fetch('/api/booking-options')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d) setBookingOptions(d); })
      .catch(() => {});

    socket.on('new_message', handleNewMessage);
    socket.on('session_updated', handleSessionUpdated);
    socket.on('payment_verified', handlePaymentVerified);
    socket.on('channel_locked_item_sold', handleChannelLocked);
    socket.on('price_synced', handlePriceSynced);
    socket.on('user_typing', handleUserTyping);
    socket.on('booking_options_updated', handleBookingUpdated);

    return () => {
      socket.emit('leave_session', { sessionId: activeSessionId });
      socket.off('new_message', handleNewMessage);
      socket.off('session_updated', handleSessionUpdated);
      socket.off('payment_verified', handlePaymentVerified);
      socket.off('channel_locked_item_sold', handleChannelLocked);
      socket.off('price_synced', handlePriceSynced);
      socket.off('user_typing', handleUserTyping);
      socket.off('booking_options_updated', handleBookingUpdated);
    };
  }, [activeSessionId, currentUser]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typingUser]);

  // Sync fulfillment state when session loads
  useEffect(() => {
    if (session) {
      if (session.fulfillment_type) setSelectedFulfillmentType(session.fulfillment_type);
      if (session.delivery_notes) setFulfillmentNotes(session.delivery_notes);
      if (session.shipping_address) setFulfillmentAddressInput(session.shipping_address);
      if (session.shipping_fee !== undefined && session.shipping_fee !== null) setAdminCustomFreight(String(session.shipping_fee));
      if (session.insurance_fee !== undefined && session.insurance_fee !== null) setAdminCustomInsurance(String(session.insurance_fee));
      if (session.payment_method) setAdminPaymentMethod(session.payment_method);
    }
  }, [session]);

  const handleInputChange = (e) => {
    setInputText(e.target.value);

    socket.emit('typing_start', {
      sessionId: activeSessionId,
      senderName: currentUser.name.split(' ')[0],
      senderRole: currentUser.role
    });

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('typing_stop', {
        sessionId: activeSessionId,
        senderName: currentUser.name.split(' ')[0],
        senderRole: currentUser.role
      });
    }, 1500);
  };

  const handleSendMessage = (e) => {
    e?.preventDefault();
    if (!inputText.trim() || !currentUser || !session) return;
    if (session.status === 'SOLD' || session.status === 'SOLD_TO_OTHER' || session.status === 'DROPPED') return;

    safePlay(() => sound?.playMechanicalClick?.());
    socket.emit('send_message', {
      sessionId: activeSessionId,
      senderId: currentUser.id,
      senderRole: currentUser.role,
      senderName: currentUser.name,
      content: inputText.trim(),
      imageUrl: null
    });

    setInputText('');
    socket.emit('typing_stop', {
      sessionId: activeSessionId,
      senderName: currentUser.name.split(' ')[0],
      senderRole: currentUser.role
    });
  };

  const handleSendImage = (url, caption = '') => {
    if (!url || !currentUser || !session) return;
    safePlay(() => sound?.playMechanicalClick?.());

    socket.emit('send_message', {
      sessionId: activeSessionId,
      senderId: currentUser.id,
      senderRole: currentUser.role,
      senderName: currentUser.name,
      content: caption || 'Shared verified macro condition photo',
      imageUrl: url
    });

    setShowImagePicker(false);
    setCustomImageUrl('');
  };

  const handleOpenCounterModal = (targetItemId = null) => {
    safePlay(() => sound?.playMechanicalClick?.());
    const initialPrices = {};
    activeProducts.forEach(p => {
      initialPrices[p.id] = String(p.synced_negotiated_price || p.item_negotiated_price || p.negotiated_price || p.asking_price || '');
    });
    setItemCounterPrices(initialPrices);
    if (targetItemId) {
      setSelectedOfferItemId(targetItemId);
    }
    setShowCounterModal(true);
  };

  const handleSubmitCounterBill = (e) => {
    e?.preventDefault();
    if (!currentUser || calculatedCounterHardwareSubtotal <= 0) return;
    safePlay(() => sound?.playMechanicalClick?.());

    const itemOffers = activeProducts.map(p => {
      const val = itemCounterPrices[p.id];
      const price = (val !== undefined && val !== '' && !isNaN(Number(val)))
        ? Number(val)
        : (p.synced_negotiated_price || p.item_negotiated_price || p.negotiated_price || p.asking_price);
      return {
        itemId: p.id,
        price
      };
    });

    socket.emit('submit_offer', {
      sessionId: activeSessionId,
      senderId: currentUser.id,
      senderRole: currentUser.role,
      senderName: currentUser.name,
      amount: calculatedCounterHardwareSubtotal,
      messageText: counterNote || `${currentUser.role === 'BUYER' ? 'Buyer' : 'Admin'} submitted itemized counter bill of ₹${calculatedCounterHardwareSubtotal.toLocaleString('en-IN')}`,
      items: itemOffers
    });

    setShowCounterModal(false);
    setCounterNote('');
  };

  // Submit Total Bundle Offer
  const handleMakeOffer = (amount, note = '') => {
    if (!amount || isNaN(amount) || !currentUser) return;
    safePlay(() => sound?.playMechanicalClick?.());

    socket.emit('submit_offer', {
      sessionId: activeSessionId,
      senderId: currentUser.id,
      senderRole: currentUser.role,
      senderName: currentUser.name,
      amount: Number(amount),
      messageText: note || `${currentUser.role === 'BUYER' ? 'Buyer' : 'Admin'} submitted an offer of ₹${Number(amount).toLocaleString('en-IN')}`
    });

    setShowCounterModal(false);
    setCounterAmount('');
    setCounterNote('');
  };

  // Submit Itemized Offer on a single component inside the deal
  const handleMakeItemOffer = async (itemId, price, note = '') => {
    if (!itemId || !price || isNaN(price) || !currentUser) return;
    safePlay(() => sound?.playMechanicalClick?.());

    try {
      await fetch(`/api/sessions/${activeSessionId}/item-offer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: currentUser.id,
          senderRole: currentUser.role,
          senderName: currentUser.name,
          itemId,
          itemOfferPrice: Number(price),
          messageText: note || `${currentUser.role === 'BUYER' ? 'Buyer' : 'Admin'} proposed ₹${Number(price).toLocaleString('en-IN')}`
        })
      });
      setShowCounterModal(false);
      setItemCounterAmount('');
      setCounterNote('');
    } catch (err) {
      console.error('Failed to submit item offer:', err);
    }
  };

  const handleAcceptOffer = () => {
    safePlay(() => sound?.playOfferPing?.());
    socket.emit('accept_offer', {
      sessionId: activeSessionId,
      senderId: currentUser.id,
      senderRole: currentUser.role,
      senderName: currentUser.name
    });
  };

  const handleDeclineOffer = () => {
    safePlay(() => sound?.playMechanicalClick?.());
    socket.emit('decline_offer', {
      sessionId: activeSessionId,
      senderId: currentUser.id,
      senderRole: currentUser.role,
      senderName: currentUser.name,
      reason: 'Offer declined. Let us align closer to asking price.'
    });
  };

  // Drop Deal Action
  const handleDropDeal = async (reason) => {
    if (!activeSessionId || !currentUser) return;
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${activeSessionId}/drop`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: currentUser.id,
          senderRole: currentUser.role,
          senderName: currentUser.name,
          reason: reason || 'Deal cancelled by participant'
        })
      });
      setShowDropModal(false);
      setDropReason('');
    } catch (err) {
      console.error('Failed to drop negotiation:', err);
    }
  };

  // Add Item to Ongoing Deal
  const handleAddItemToDeal = async (itemId) => {
    if (!activeSessionId || !currentUser || !itemId) return;
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${activeSessionId}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemId,
          senderId: currentUser.id,
          senderRole: currentUser.role,
          senderName: currentUser.name
        })
      });
      setShowAddProductModal(false);
    } catch (err) {
      console.error('Failed to add item to deal:', err);
    }
  };

  // Remove Item from Deal
  const handleRemoveItemFromDeal = async (itemId) => {
    if (!activeSessionId || !currentUser || !itemId) return;
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${activeSessionId}/items/${itemId}?senderRole=${currentUser.role}&senderName=${encodeURIComponent(currentUser.name)}`, {
        method: 'DELETE'
      });
    } catch (err) {
      console.error('Failed to remove item from deal:', err);
    }
  };

  const handleToggleLockItem = async (itemId, isCurrentlyLocked) => {
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      const url = isCurrentlyLocked ? `/api/admin/items/${itemId}/unlock` : `/api/admin/items/${itemId}/lock`;
      const res = await fetch(url, { method: 'POST' });
      if (res.ok) {
        safePlay(() => sound?.playNotification?.());
        await fetchSession();
      }
    } catch (err) {
      console.error('Failed to toggle lock on item:', err);
    }
  };

  const handleSendUPIRequest = () => {
    safePlay(() => sound?.playMechanicalClick?.());
    const finalAmount = session.agreed_price || session.last_offer_amount || session.asking_price;
    socket.emit('request_upi', {
      sessionId: activeSessionId,
      senderId: currentUser.id,
      senderName: currentUser.name,
      amount: finalAmount,
      upiId: 'highontek.store@okhdfcbank'
    });
  };

  const handleSubmitPaymentProof = async (e) => {
    e?.preventDefault();
    if ((!paymentUtr.trim() && !paymentScreenshotUrl) || !currentUser) return;

    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${activeSessionId}/submit-payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: currentUser.id,
          senderRole: currentUser.role,
          senderName: currentUser.name,
          utr: paymentUtr.trim(),
          screenshotUrl: paymentScreenshotUrl,
          shippingAddress: shippingAddress.trim()
        })
      });
      await fetchSession();
    } catch (err) {
      console.error('Failed to submit payment proof:', err);
    }

    setShowPaymentProofModal(false);
    setPaymentUtr('');
    setPaymentScreenshotUrl('');
  };

  const handleVerifyPayment = () => {
    safePlay(() => sound?.playMechanicalClick?.());
    socket.emit('verify_payment', {
      sessionId: activeSessionId,
      adminId: currentUser.id,
      adminName: currentUser.name
    });
  };

  const copyToClipboard = (text, type) => {
    navigator.clipboard.writeText(text);
    if (type === 'upi') {
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } else {
      setCopiedTracking(true);
      setTimeout(() => setCopiedTracking(false), 2000);
    }
  };

  const handleRequestCancellation = async (e) => {
    e?.preventDefault();
    if (!activeSessionId || !currentUser) return;
    setCancelLoading(true);
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${activeSessionId}/cancel-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: currentUser.id,
          senderRole: currentUser.role,
          senderName: currentUser.name,
          reason: cancelReason || 'Buyer requested order cancellation.'
        })
      });
      setShowCancelModal(false);
      setCancelReason('');
      fetchSession();
    } catch (err) {
      console.error('Failed to request cancellation:', err);
    } finally {
      setCancelLoading(false);
    }
  };

  const handleApproveCancellation = async () => {
    if (!activeSessionId) return;
    if (!confirm('Approve cancellation and release reserved inventory back to showroom stock?')) return;
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${activeSessionId}/cancel-approve`, {
        method: 'POST'
      });
      fetchSession();
    } catch (err) {
      console.error('Failed to approve cancellation:', err);
    }
  };

  const handleRequestReturn = async (e) => {
    e?.preventDefault();
    if (!activeSessionId || !currentUser) return;
    setReturnLoading(true);
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${activeSessionId}/return-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: currentUser.id,
          senderRole: currentUser.role,
          senderName: currentUser.name,
          reason: returnReason || 'Return request under 7-day bench warranty.',
          defectNotes: returnDefectNotes
        })
      });
      setShowReturnModal(false);
      setReturnReason('');
      setReturnDefectNotes('');
      fetchSession();
    } catch (err) {
      console.error('Failed to request return:', err);
    } finally {
      setReturnLoading(false);
    }
  };

  const handleApproveReturn = async () => {
    if (!activeSessionId) return;
    if (!confirm('Approve return and issue BlueDart reverse pickup AWB?')) return;
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${activeSessionId}/return-approve`, {
        method: 'POST'
      });
      fetchSession();
    } catch (err) {
      console.error('Failed to approve return:', err);
    }
  };

  const handleUpdateFulfillment = async (fType, notes, address) => {
    if (!activeSessionId) return;
    setFulfillmentLoading(true);
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${activeSessionId}/fulfillment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fulfillmentType: fType || selectedFulfillmentType,
          deliveryNotes: notes !== undefined ? notes : fulfillmentNotes,
          shippingAddress: address !== undefined ? address : fulfillmentAddressInput,
          senderRole: currentUser?.role || 'BUYER'
        })
      });
      fetchSession();
    } catch (err) {
      console.error('Failed to update fulfillment:', err);
    } finally {
      setFulfillmentLoading(false);
    }
  };

  const handleAdminUpdateCharges = async (e) => {
    e?.preventDefault();
    if (!activeSessionId || currentUser?.role !== 'ADMIN') return;
    setChargesLoading(true);
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${activeSessionId}/charges`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shippingFee: Number(adminCustomFreight) || 0,
          insuranceFee: Number(adminCustomInsurance) || 0,
          handlingFee: Number(adminCustomHandling) || 0
        })
      });
      fetchSession();
    } catch (err) {
      console.error('Failed to update charges:', err);
    } finally {
      setChargesLoading(false);
    }
  };

  const handleAdminFinalizeBill = async (pMethod) => {
    if (!activeSessionId || currentUser?.role !== 'ADMIN') return;
    setBillLoading(true);
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${activeSessionId}/bill`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderRole: 'ADMIN',
          fulfillmentType: selectedFulfillmentType,
          paymentMethod: pMethod || adminPaymentMethod,
          shippingFee: selectedFulfillmentType === 'HIGHONTEK_DELIVERY' ? Number(adminCustomFreight) || 0 : 0,
          insuranceFee: selectedFulfillmentType === 'HIGHONTEK_DELIVERY' ? Number(adminCustomInsurance) || 0 : 0,
          handlingFee: Number(adminCustomHandling) || 0
        })
      });
      setShowLiveBillModal(false);
      setShowBillModal(false);
      fetchSession();
    } catch (err) {
      console.error('Failed to finalize bill:', err);
    } finally {
      setBillLoading(false);
    }
  };

  const handleGenerateBill = async (e) => {
    e?.preventDefault();
    if (!activeSessionId || !currentUser) return;
    setBillLoading(true);
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch(`/api/sessions/${activeSessionId}/bill`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderRole: currentUser.role,
          shippingFee: Number(billShippingFee) || 0,
          insuranceFee: Number(billInsuranceFee) || 0,
          handlingFee: Number(billHandlingFee) || 0
        })
      });
      setShowBillModal(false);
      fetchSession();
    } catch (err) {
      console.error('Failed to generate bill:', err);
    } finally {
      setBillLoading(false);
    }
  };

  const isLocked = session?.status === 'SOLD_TO_OTHER';
  const isBoughtByThisBuyerInOtherDeal = isLocked && (
    (currentUser && session?.buyer_id === currentUser.id && session?.item_buyer_id === currentUser.id) ||
    (session?.buyer_id && session?.item_buyer_id && session.buyer_id === session.item_buyer_id)
  );
  const isSold = session?.status === 'SOLD';
  const isDropped = session?.status === 'DROPPED';
  const isCancelled = session?.status === 'CANCELLED';
  const isCancelRequested = session?.status === 'CANCELLATION_REQUESTED';
  const isReturnRequested = session?.status === 'RETURN_REQUESTED';
  const isReturned = session?.status === 'RETURNED';
  const isClosed = isLocked || isSold || isDropped || isCancelled || isReturned;

  const activeProducts = session?.items && session.items.length > 0
    ? session.items
    : session?.item_title
    ? [{
        id: session.item_id,
        sku: session.item_sku,
        title: session.item_title,
        thumbnail: session.item_thumbnail,
        condition_grade: session.condition_grade,
        condition_label: session.condition_label,
        asking_price: session.asking_price,
        is_lead: true
      }]
    : [];

  // Available items to add into bundle - strictly from user's wishlist
  const currentItemIds = activeProducts.map(p => p.id);
  const addableWishlistItems = items.filter(it => 
    wishlistIds.includes(it.id) &&
    !currentItemIds.includes(it.id) && 
    it.status !== 'SOLD' &&
    it.status !== 'SOLD_TO_OTHER'
  );

  const calculatedCounterHardwareSubtotal = activeProducts.reduce((acc, p) => {
    const val = itemCounterPrices[p.id];
    const num = val !== undefined && val !== '' ? Number(val) : (p.synced_negotiated_price || p.item_negotiated_price || p.negotiated_price || p.asking_price || 0);
    return acc + (isNaN(num) ? 0 : num);
  }, 0);

  const totalHardwareAsking = activeProducts.reduce((acc, p) => acc + (p.asking_price || 0), 0);
  const totalHardwareSavings = Math.max(0, totalHardwareAsking - calculatedCounterHardwareSubtotal);
  const totalSavingsPercent = totalHardwareAsking > 0 ? Math.round((totalHardwareSavings / totalHardwareAsking) * 100) : 0;

  if (!activeSessionId) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 md:p-6 bg-black/50 backdrop-blur-sm">
      
      <div className="relative w-full max-w-5xl h-[100dvh] sm:h-[92dvh] max-h-none sm:max-h-[850px] bg-white border-0 sm:border border-hairline rounded-none sm:rounded-2xl shadow-clean-xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* ======================================================== */}
        {/* 1. HEADER: Active Hardware, Bundle Pill & Actions        */}
        {/* ======================================================== */}
        <div className="px-3 sm:px-6 py-2.5 sm:py-3.5 border-b border-hairline bg-white flex items-center justify-between flex-shrink-0 gap-2">
          
          <div className="flex items-center space-x-2 sm:space-x-3 min-w-0 flex-1">
            {session?.item_thumbnail && (
              <img
                src={session.item_thumbnail}
                alt={session.item_title}
                className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl object-contain bg-subtle p-1 border border-hairline flex-shrink-0 shadow-clean-sm"
              />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap">
                <span className="text-[9px] sm:text-[10px] font-mono uppercase px-1.5 sm:px-2 py-0.2 sm:py-0.5 rounded-full bg-subtle border border-hairline text-secondary truncate max-w-[110px] sm:max-w-none">
                  {session?.item_sku}
                </span>

                {/* Condition Pill */}
                <div className="hidden xs:flex sm:flex px-1.5 sm:px-2 py-0.2 sm:py-0.5 rounded-full bg-subtle border border-hairline items-center space-x-1">
                  <span className={`w-1.5 h-1.5 rounded-full ${
                    session?.condition_grade === 'PRISTINE' ? 'bg-emerald-500' :
                    session?.condition_grade === 'NEAR_MINT' ? 'bg-blue-500' : 'bg-amber-500'
                  }`} />
                  <span className="text-[9px] sm:text-[10px] font-semibold text-secondary">
                    {session?.condition_label || session?.condition_grade}
                  </span>
                </div>

                <span className={`text-[9px] sm:text-[10px] font-bold uppercase px-1.5 sm:px-2 py-0.2 sm:py-0.5 rounded-full ${
                  isSold 
                    ? 'bg-ink text-white'
                    : isBoughtByThisBuyerInOtherDeal
                    ? 'bg-amber-100 text-amber-800 border border-amber-300'
                    : isLocked
                    ? 'bg-subtle text-muted line-through'
                    : isDropped
                    ? 'bg-red-light text-red-primary border border-red-border'
                    : session?.status === 'AGREED'
                    ? 'bg-emerald-bg text-emerald-text border border-emerald-border'
                    : 'bg-amber-bg text-amber-text border border-amber-border'
                }`}>
                  {isBoughtByThisBuyerInOtherDeal ? 'BOUGHT IN OTHER DEAL' : session?.status?.replace('_', ' ')}
                </span>
              </div>

              <div className="flex items-center gap-1.5 mt-0.5 max-w-md min-w-0">
                <span className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-subtle text-ink font-mono font-bold text-[10px] border border-hairline shrink-0">
                  #{session?.id}
                </span>
                <h3 className="text-xs sm:text-base font-display font-bold text-ink truncate">
                  {activeProducts.length > 1 
                    ? `${session?.item_title || 'Lead Component'} + ${activeProducts.length - 1} more items`
                    : (session?.item_title || 'Loading unit...')}
                </h3>
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-2 sm:space-x-3 flex-shrink-0">
            <div className="text-right">
              <span className="text-[9px] sm:text-[10px] text-muted uppercase font-medium block">
                {session?.agreed_price ? 'Agreed' : 'Asking'}
              </span>
              <span className={`text-sm sm:text-lg font-display font-extrabold ${session?.agreed_price ? 'text-emerald-text' : 'text-ink'}`}>
                ₹{((session?.agreed_price || session?.asking_price) || 0).toLocaleString('en-IN')}
              </span>
            </div>

            <button
              onClick={closeNegotiation}
              className="p-1.5 sm:p-2 rounded-xl bg-subtle hover:bg-zinc-200 text-secondary hover:text-ink transition-colors border border-hairline"
              title="Close Room"
            >
              <X className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>

        </div>

        {/* Quick Action Ribbon (Touch-friendly & Horizontal Scroll on Mobile) */}
        <div className="px-3 sm:px-6 py-1.5 sm:py-2 bg-subtle/70 border-b border-hairline flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar shrink-0">
          {/* Active Products Drawer Toggle */}
          <button
            onClick={() => setShowActiveProductsTray(prev => !prev)}
            className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-all shrink-0 ${
              showActiveProductsTray 
                ? 'bg-ink text-white border-ink' 
                : 'bg-white text-ink hover:bg-zinc-100 border-hairline shadow-clean-xs'
            }`}
            title="View or modify active products in this negotiation"
          >
            <Layers className="w-3.5 h-3.5 text-red-primary" />
            <span>Products ({activeProducts.length})</span>
            {showActiveProductsTray ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {/* Permanent View Live Bill Button (For BOTH Buyer and Admin) */}
          <button
            onClick={() => setShowLiveBillModal(true)}
            className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl text-xs font-semibold text-ink bg-white hover:bg-subtle border border-hairline shadow-clean-xs transition-colors flex items-center gap-1.5 shrink-0"
            title="View live itemized bill, component discounts & fulfillment options"
          >
            <Receipt className="w-3.5 h-3.5 text-red-primary" />
            <span>Live Bill</span>
            {session?.fulfillment_type === 'HIGHONTEK_DELIVERY' ? (
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 font-bold">
                Delivery
              </span>
            ) : (
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-subtle text-secondary font-bold">
                Pickup (₹0)
              </span>
            )}
          </button>

          {/* Quick Counter Offer Button */}
          {!isClosed && (
            <button
              onClick={() => handleOpenCounterModal()}
              className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 transition-colors flex items-center gap-1 shrink-0"
              title="Counter offer on items or bundle total"
            >
              <IndianRupee className="w-3.5 h-3.5" />
              <span>Counter Bill</span>
            </button>
          )}

          {/* Action Buttons: Cancel, Return, Bill, Drop */}
          {!isClosed && !isSold && (
            <button
              onClick={() => setShowCancelModal(true)}
              className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl text-xs font-semibold text-secondary hover:text-amber-700 hover:bg-amber-50 bg-white border border-hairline transition-colors flex items-center gap-1 shrink-0"
              title="Request cancellation for this order"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              <span>Cancel</span>
            </button>
          )}

          {isSold && !isReturned && (
            <button
              onClick={() => setShowReturnModal(true)}
              className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl text-xs font-semibold text-secondary hover:text-rose-700 hover:bg-rose-50 bg-white border border-hairline transition-colors flex items-center gap-1 shrink-0"
              title="Raise a return request under 7-day bench warranty"
            >
              <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
              <span>Return</span>
            </button>
          )}

          {currentUser?.role === 'ADMIN' && !isClosed && (
            <button
              onClick={() => setShowBillModal(true)}
              className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl text-xs font-semibold text-ink bg-white hover:bg-zinc-100 border border-hairline shadow-clean-xs transition-colors flex items-center gap-1 shrink-0"
              title="Generate complete itemized bill with freight & insurance"
            >
              <Receipt className="w-3.5 h-3.5 text-red-primary" />
              <span>Generate Bill</span>
            </button>
          )}

          {currentUser?.role === 'ADMIN' && !isClosed && session?.item_id && (
            <button
              onClick={() => handleToggleLockItem(session.item_id, session.item_status === 'LOCKED')}
              className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-1 shrink-0 ${
                session.item_status === 'LOCKED'
                  ? 'bg-amber-100 text-amber-800 border-amber-300'
                  : 'bg-white text-secondary hover:text-ink border-hairline'
              }`}
              title="Lock or unlock this hardware component from showroom"
            >
              <Lock className="w-3.5 h-3.5 text-amber-600" />
              <span>{session.item_status === 'LOCKED' ? 'Hardware Locked' : 'Lock Hardware'}</span>
            </button>
          )}

          {/* Drop Negotiation Button */}
          {!isClosed && (
            <button
              onClick={() => setShowDropModal(true)}
              className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl text-xs font-semibold text-secondary hover:text-red-primary hover:bg-red-light/50 bg-white border border-hairline transition-colors flex items-center gap-1 shrink-0"
              title="Drop and cancel this negotiation"
            >
              <Ban className="w-3.5 h-3.5" />
              <span>Drop Deal</span>
            </button>
          )}
        </div>

        {/* ======================================================== */}
        {/* ACTIVE PRODUCTS TRAY (DRAWER)                            */}
        {/* ======================================================== */}
        {showActiveProductsTray && (
          <div className="p-4 bg-subtle/80 border-b border-hairline animate-in slide-in-from-top-2 duration-150 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-red-primary" />
                <span className="text-xs font-display font-bold text-ink">
                  Hardware Components in this Deal ({activeProducts.length})
                </span>
                <span className="text-[10px] text-muted font-mono">
                  • Total Asking: ₹{(session?.asking_price || 0).toLocaleString('en-IN')}
                </span>
              </div>

              {!isClosed && (
                <button
                  onClick={() => setShowAddProductModal(true)}
                  className="px-2.5 py-1 rounded-xl bg-white hover:bg-zinc-100 text-ink border border-hairline text-xs font-semibold flex items-center gap-1 shadow-clean-xs transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 text-red-primary" />
                  <span>Add Product to Deal</span>
                </button>
              )}
            </div>

            {/* Item Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-48 overflow-y-auto">
              {activeProducts.map((item) => {
                if (!item) return null;
                const hasSyncedPrice = item.synced_negotiated_price || item.item_negotiated_price;
                const canRemove = activeProducts.length > 1 && !isClosed;

                return (
                  <div key={item.id} className="p-2.5 rounded-xl bg-white border border-hairline flex items-center justify-between gap-2 shadow-clean-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={item.thumbnail}
                        alt={item.title}
                        className="w-10 h-10 rounded-lg object-contain bg-subtle p-1 border border-hairline flex-shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <span className="text-[9px] font-mono uppercase px-1.5 py-0.2 rounded bg-subtle text-secondary">
                            {item.sku}
                          </span>
                          <span className="text-[9px] font-semibold text-secondary px-1.5 py-0.2 rounded bg-subtle">
                            {item.condition_label || item.condition_grade}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-ink truncate mt-0.5" title={item.title}>
                          {item.title}
                        </p>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-[10px] text-muted">
                            ₹{(item.asking_price || 0).toLocaleString('en-IN')}
                          </span>
                          {hasSyncedPrice && (
                            <span className="text-[10px] font-bold text-emerald-text bg-emerald-bg px-1.5 rounded">
                              Synced: ₹{Number(hasSyncedPrice).toLocaleString('en-IN')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 flex-shrink-0">
                      {!isClosed && (
                        <button
                          onClick={() => handleOpenCounterModal(item.id)}
                          className="px-2 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-[10px] font-semibold text-amber-800 border border-amber-200 transition-colors"
                          title="Propose counter price for this specific item"
                        >
                          Counter SKU
                        </button>
                      )}

                      {canRemove && (
                        <button
                          onClick={() => handleRemoveItemFromDeal(item.id)}
                          className="p-1 rounded-lg text-muted hover:text-red-primary hover:bg-red-light transition-colors"
                          title="Remove item from deal"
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

        {/* Lock Banner if Item Sold to Another Buyer (Concurrency Rule) */}
        {isLocked && (
          isBoughtByThisBuyerInOtherDeal ? (
            <div className="px-4 py-2.5 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between text-xs text-emerald-900">
              <div className="flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span>
                  <strong>DEAL FULFILLED IN YOUR OTHER TRANSACTION:</strong> You successfully acquired this hardware unit in another negotiation. This parallel channel is fulfilled and closed.
                </span>
              </div>
              <button 
                onClick={() => {
                  closeNegotiation();
                  navigate('/orders');
                }} 
                className="text-[10px] uppercase font-bold text-emerald-700 bg-white px-2.5 py-1 rounded-lg border border-emerald-300 hover:bg-emerald-100 transition-colors shadow-clean-xs"
              >
                View in My Orders
              </button>
            </div>
          ) : (
            <div className="px-4 py-2.5 bg-red-50 border-b border-red-200 flex items-center justify-between text-xs text-red-800">
              <div className="flex items-center space-x-2">
                <Lock className="w-4 h-4 text-red-primary flex-shrink-0" />
                <span>
                  <strong>CONCURRENCY NOTICE:</strong> This SKU was just sold to another buyer who completed payment. Channel is locked.
                </span>
              </div>
              <span className="text-[10px] uppercase font-bold text-red-primary bg-white px-2 py-0.5 rounded border border-red-200">Read-Only</span>
            </div>
          )
        )}

        {/* Dropped Deal Banner */}
        {isDropped && (
          <div className="px-4 py-2.5 bg-zinc-100 border-b border-hairline flex items-center justify-between text-xs text-secondary">
            <div className="flex items-center space-x-2">
              <Ban className="w-4 h-4 text-red-primary flex-shrink-0" />
              <span>
                <strong>NEGOTIATION DROPPED:</strong> This channel was discontinued. Reserved hardware has been released back to stock.
              </span>
            </div>
            <span className="text-[10px] uppercase font-bold text-secondary bg-white px-2 py-0.5 rounded border border-hairline">Archived</span>
          </div>
        )}

        {/* Cancellation Requested Banner */}
        {isCancelRequested && (
          <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <div className="flex items-center space-x-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <span>
                <strong>CANCELLATION REQUESTED:</strong> {session?.cancellation_reason || 'Pending review.'}
              </span>
            </div>
            {currentUser?.role === 'ADMIN' && (
              <button
                onClick={handleApproveCancellation}
                className="btn-red px-3 py-1 rounded-xl text-white font-semibold text-xs shadow-clean-xs"
              >
                Approve Cancellation &amp; Release Stock
              </button>
            )}
          </div>
        )}

        {/* Cancelled Banner */}
        {isCancelled && (
          <div className="px-4 py-2.5 bg-zinc-100 border-b border-hairline flex items-center justify-between text-xs text-secondary">
            <div className="flex items-center space-x-2">
              <Ban className="w-4 h-4 text-red-primary flex-shrink-0" />
              <span>
                <strong>DEAL CANCELLED:</strong> Order was cancelled and inventory released back to showroom.
              </span>
            </div>
            <span className="text-[10px] uppercase font-bold text-secondary bg-white px-2 py-0.5 rounded border border-hairline">Cancelled</span>
          </div>
        )}

        {/* Return Requested Banner */}
        {isReturnRequested && (
          <div className="px-4 py-2.5 bg-rose-50 border-b border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900">
            <div className="flex items-center space-x-2">
              <RotateCcw className="w-4 h-4 text-rose-600 flex-shrink-0" />
              <span>
                <strong>7-DAY BENCH RETURN REQUESTED:</strong> {session?.return_reason || 'Under inspection review.'}
              </span>
            </div>
            {currentUser?.role === 'ADMIN' && (
              <button
                onClick={handleApproveReturn}
                className="btn-red px-3 py-1 rounded-xl text-white font-semibold text-xs shadow-clean-xs"
              >
                Approve Return &amp; Issue Reverse Pickup AWB
              </button>
            )}
          </div>
        )}

        {/* Returned Banner */}
        {isReturned && (
          <div className="px-4 py-2.5 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between text-xs text-emerald-900">
            <div className="flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>
                <strong>RETURN APPROVED:</strong> Reverse pickup scheduled via BlueDart AWB #{session?.return_tracking_number}. Refund underway.
              </span>
            </div>
            <span className="text-[10px] uppercase font-bold text-emerald-700 bg-white px-2 py-0.5 rounded border border-emerald-200">Returned</span>
          </div>
        )}

        {/* ======================================================== */}
        {/* 2. CHAT WINDOW: Modern Light Desk UI                     */}
        {/* ======================================================== */}
        <div className="flex-1 p-4 sm:p-5 overflow-y-auto space-y-3.5 bg-canvas">
          {bookingConfigNotice && (
            <div className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{bookingConfigNotice}</span>
            </div>
          )}

          {!loading && session && (
            <InteractiveDealCard
              session={session}
              role={currentUser?.role || 'BUYER'}
              bookingOptions={bookingOptions}
              onCounter={() => handleOpenCounterModal()}
              onModify={() => setShowActiveProductsTray((p) => !p)}
              onCancel={() => setShowCancelModal(true)}
              onVerifyPayment={handleVerifyPayment}
              onRefreshSession={fetchSession}
            />
          )}

          {loading ? (
            <div className="h-full flex items-center justify-center text-muted text-xs">
              Connecting to secure negotiation channel...
            </div>
          ) : (
            messages
              .filter((msg) => !(msg.sender_id === 'sys_bot' && msg.type === 'TEXT'))
              .map((msg) => {
              const isSystem = msg.sender_role === 'SYSTEM';
              const isAdminMsg = msg.sender_role === 'ADMIN';

              if (isSystem) {
                return (
                  <div key={msg.id} className="flex justify-center my-3">
                    <div className="max-w-xl p-3.5 rounded-2xl bg-white border border-hairline text-center shadow-clean-sm">
                      <div className="inline-flex items-center gap-1.5 text-red-primary text-xs font-bold mb-1">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>HighonTek Protocol Desk</span>
                      </div>
                      <p className="text-xs text-secondary leading-relaxed">
                        {msg.content}
                      </p>
                    </div>
                  </div>
                );
              }

              // Event: Item Added, Removed, or Dropped
              if (msg.type === 'ITEM_ADDED' || msg.type === 'ITEM_REMOVED' || msg.type === 'DROPPED') {
                const isDrop = msg.type === 'DROPPED';
                const isAdd = msg.type === 'ITEM_ADDED';

                return (
                  <div key={msg.id} className="flex justify-center my-2">
                    <div className={`max-w-md w-full px-3.5 py-2.5 rounded-2xl border text-center shadow-clean-xs flex items-center justify-center gap-2 text-xs ${
                      isDrop 
                        ? 'bg-red-light/60 border-red-border text-red-800' 
                        : isAdd 
                        ? 'bg-emerald-bg/70 border-emerald-border text-emerald-800'
                        : 'bg-zinc-100 border-hairline text-secondary'
                    }`}>
                      {isDrop ? <Ban className="w-3.5 h-3.5 text-red-primary flex-shrink-0" /> :
                       isAdd ? <Sparkles className="w-3.5 h-3.5 text-emerald-text flex-shrink-0" /> :
                       <Layers className="w-3.5 h-3.5 text-muted flex-shrink-0" />}
                      <span className="leading-snug">{msg.content}</span>
                    </div>
                  </div>
                );
              }

              // Itemized Structured Offer Card
              if (msg.type === 'ITEM_OFFER') {
                const meta = msg.metadata ? (typeof msg.metadata === 'string' ? JSON.parse(msg.metadata) : msg.metadata) : {};
                const itemPrice = meta.item_price || 0;
                const totalBundlePrice = meta.total_bundle_price || session?.last_offer_amount || 0;
                const canRespond = (msg.sender_role !== currentUser?.role) && (!isSold && !isLocked && !isDropped && session?.status !== 'AGREED');

                return (
                  <div key={msg.id} className={`flex ${isAdminMsg ? 'justify-end' : 'justify-start'}`}>
                    <div className="max-w-md w-full p-4 rounded-2xl bg-white border-2 border-amber-300 shadow-clean-md">
                      <div className="flex items-center justify-between pb-2 border-b border-hairline">
                        <span className="text-[11px] uppercase text-amber-700 font-bold flex items-center gap-1.5">
                          <Tag className="w-3.5 h-3.5" />
                          <span>Itemized Counter-Offer</span>
                        </span>
                        <span className="text-[10px] text-muted">
                          {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      {/* Tagged Hardware SKU chip */}
                      <div className="my-2.5 p-2 rounded-xl bg-subtle border border-hairline flex items-center justify-between text-xs">
                        <div className="min-w-0">
                          <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-white border border-hairline text-secondary mr-1.5">
                            {meta.item_sku || 'SKU'}
                          </span>
                          <span className="font-semibold text-ink truncate">
                            {meta.item_title || 'Item'}
                          </span>
                        </div>
                        <span className="font-bold text-amber-700 font-display flex-shrink-0">
                          ₹{Number(itemPrice).toLocaleString('en-IN')}
                        </span>
                      </div>

                      <div className="my-2 text-center">
                        <span className="text-[10px] text-muted block font-medium">New Bundle Total</span>
                        <span className="text-2xl font-display font-extrabold text-amber-600">
                          ₹{Number(totalBundlePrice).toLocaleString('en-IN')}
                        </span>
                      </div>

                      {msg.content && (
                        <p className="text-xs text-secondary mb-3 text-center italic">
                          "{msg.content}"
                        </p>
                      )}

                      {canRespond && (
                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-hairline">
                          <button
                            onClick={handleAcceptOffer}
                            className="btn-red py-1.5 px-2 rounded-xl text-white font-semibold text-xs flex items-center justify-center gap-1 shadow-clean-sm"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Accept</span>
                          </button>

                          <button
                            onClick={() => handleOpenCounterModal(meta.item_id)}
                            className="py-1.5 px-2 rounded-xl bg-subtle hover:bg-zinc-200 text-ink font-semibold text-xs border border-hairline transition-colors"
                          >
                            Counter
                          </button>

                          <button
                            onClick={handleDeclineOffer}
                            className="py-1.5 px-2 rounded-xl bg-subtle hover:bg-red-light text-red-primary font-semibold text-xs border border-hairline transition-colors"
                          >
                            Decline
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              }

              // Standard Structured Offer Card with Live Interactive Bill
              if (msg.type === 'OFFER') {
                const meta = msg.metadata ? (typeof msg.metadata === 'string' ? JSON.parse(msg.metadata) : msg.metadata) : {};
                const offerAmount = meta.offer_amount || session?.last_offer_amount;
                const lineItems = meta.line_items || [];
                const canRespond = (msg.sender_role !== currentUser?.role) && (!isSold && !isLocked && !isDropped && session?.status !== 'AGREED');

                return (
                  <div key={msg.id} className={`flex ${isAdminMsg ? 'justify-end' : 'justify-start'} my-2`}>
                    <div className="max-w-lg w-full p-4 sm:p-5 rounded-2xl bg-white border-2 border-amber-300 shadow-clean-md">
                      <div className="flex items-center justify-between pb-2.5 border-b border-hairline">
                        <span className="text-[11px] uppercase text-amber-700 font-bold flex items-center gap-1">
                          <IndianRupee className="w-3.5 h-3.5" />
                          <span>Structured Counter &amp; Live Bill</span>
                        </span>
                        <span className="text-[10px] text-muted">
                          {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      <div className="my-3 text-center">
                        <span className="text-[11px] text-muted block font-medium">Proposed Hardware Price</span>
                        <span className="text-3xl font-display font-extrabold text-amber-600">
                          ₹{Number(offerAmount).toLocaleString('en-IN')}
                        </span>
                      </div>

                      {/* Interactive Itemized Hardware Table */}
                      {lineItems.length > 0 && (
                        <div className="my-3 divide-y divide-hairline bg-subtle/40 rounded-xl p-2.5 border border-hairline">
                          <span className="text-[10px] font-bold uppercase text-muted block mb-1">
                            Hardware Breakdown ({lineItems.length} SKU{lineItems.length > 1 ? 's' : ''})
                          </span>
                          {lineItems.map((li, idx) => (
                            <div key={idx} className="py-2 flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <img src={li.thumbnail || session?.item_thumbnail} alt={li.title} className="w-8 h-8 rounded-lg object-contain bg-white p-0.5 border border-hairline shrink-0" />
                                <div className="min-w-0">
                                  <span className="font-semibold text-ink block truncate">{li.title}</span>
                                  <div className="flex items-center gap-1.5 text-[10px]">
                                    <span className="text-muted line-through font-display">₹{Number(li.asking_price).toLocaleString('en-IN')}</span>
                                    <span className="font-bold text-ink font-display">₹{Number(li.negotiated_price || li.unit_price).toLocaleString('en-IN')}</span>
                                    {(li.discount_percent > 0 || li.discount > 0) && (
                                      <span className="text-emerald-text font-bold bg-emerald-bg px-1 rounded">
                                        {li.discount_percent ? `${li.discount_percent}% OFF` : `Saved ₹${li.discount}`}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Interactive Counter on this SKU */}
                              {canRespond && (
                                <button
                                  onClick={() => handleOpenCounterModal(li.id)}
                                  className="px-2 py-1 rounded-lg bg-white hover:bg-subtle text-amber-800 border border-amber-200 text-[10px] font-bold shrink-0 shadow-clean-xs transition-colors"
                                  title="Counter on this component"
                                >
                                  Counter SKU
                                </button>
                              )}
                            </div>
                          ))}

                          {/* Fulfillment line */}
                          <div className="pt-2 mt-1 border-t border-hairline flex items-center justify-between text-[11px] text-secondary">
                            <span className="flex items-center gap-1">
                              {meta.fulfillment_type === 'HIGHONTEK_DELIVERY' ? <Truck className="w-3 h-3 text-blue-600" /> : <Store className="w-3 h-3 text-secondary" />}
                              <span>Fulfillment:</span>
                            </span>
                            <span className="font-semibold text-ink">
                              {meta.fulfillment_type === 'HIGHONTEK_DELIVERY' 
                                ? `Insured Express Delivery (₹${meta.shipping_fee || 450})`
                                : 'Self-Pickup / Bench Collection (₹0)'}
                            </span>
                          </div>
                        </div>
                      )}

                      {msg.content && msg.content !== `${msg.sender_role} proposed an offer of ₹${offerAmount}` && (
                        <p className="text-xs text-secondary mb-3 text-center italic">
                          "{msg.content}"
                        </p>
                      )}

                      {canRespond && (
                        <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-hairline">
                          <button
                            onClick={handleAcceptOffer}
                            className="btn-red py-2 px-2 rounded-xl text-white font-semibold text-xs flex items-center justify-center gap-1 shadow-clean-sm"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Accept</span>
                          </button>

                          <button
                            onClick={() => handleOpenCounterModal()}
                            className="py-2 px-2 rounded-xl bg-subtle hover:bg-zinc-200 text-ink font-semibold text-xs border border-hairline transition-colors"
                          >
                            Counter
                          </button>

                          <button
                            onClick={handleDeclineOffer}
                            className="py-2 px-2 rounded-xl bg-subtle hover:bg-red-light text-red-primary font-semibold text-xs border border-hairline transition-colors"
                          >
                            Decline
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              }

              // Standardized UPI Payment Request Block
              if (msg.type === 'PAYMENT_REQUEST') {
                const meta = msg.metadata ? (typeof msg.metadata === 'string' ? JSON.parse(msg.metadata) : msg.metadata) : {};
                const amount = meta.amount || session?.agreed_price;
                const upiId = meta.upi_id || 'highontek.store@okhdfcbank';

                return (
                  <div key={msg.id} className="flex justify-center my-3">
                    <div className="max-w-lg w-full p-5 rounded-2xl bg-white border-2 border-red-border shadow-clean-md">
                      <div className="flex items-center justify-between pb-3 border-b border-hairline">
                        <div className="flex items-center gap-2">
                          <CreditCard className="w-4 h-4 text-red-primary" />
                          <span className="text-xs font-display font-bold uppercase tracking-tight text-ink">
                            HighOnTek Official UPI Request
                          </span>
                        </div>
                        <span className="text-xs font-semibold px-2.5 py-1 rounded-xl bg-red-light text-red-primary border border-red-border">
                          ₹{Number(amount).toLocaleString('en-IN')}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center my-4">
                        <div className="sm:col-span-5 flex flex-col items-center">
                          <div className="w-36 h-36 bg-subtle p-2 rounded-2xl shadow-clean-sm border border-hairline">
                            <img
                              src={meta.qr_url || `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=upi://pay?pa=${encodeURIComponent(upiId)}&pn=HighOnTek&am=${amount}&cu=INR`}
                              alt="UPI QR Code"
                              className="w-full h-full object-contain"
                            />
                          </div>
                          <span className="text-[10px] text-muted font-medium mt-1.5">
                            Scan with GPay / PhonePe / CRED
                          </span>
                        </div>

                        <div className="sm:col-span-7 space-y-2.5 text-xs">
                          <div>
                            <span className="text-[10px] text-muted uppercase font-semibold block">Merchant UPI ID</span>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-ink font-semibold bg-subtle px-2.5 py-1 rounded-xl border border-hairline text-xs truncate select-all">
                                {upiId}
                              </span>
                              <button
                                onClick={() => copyToClipboard(upiId, 'upi')}
                                className="p-1.5 rounded-lg bg-subtle hover:bg-zinc-200 text-secondary transition-colors"
                                title="Copy UPI ID"
                              >
                                {copiedUpi ? <Check className="w-3.5 h-3.5 text-emerald-text" /> : <Copy className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </div>

                          <div>
                            <span className="text-[10px] text-muted uppercase font-semibold block">Settlement Amount</span>
                            <span className="text-xl font-display font-extrabold text-ink">
                              ₹{Number(amount).toLocaleString('en-IN')}
                            </span>
                          </div>

                          {(meta.hardware_subtotal || meta.shipping_fee || meta.insurance_fee) && (
                            <div className="p-2 rounded-xl bg-subtle/80 border border-hairline space-y-1 text-[11px] text-secondary">
                              {meta.hardware_subtotal && (
                                <div className="flex justify-between">
                                  <span>Hardware Subtotal:</span>
                                  <span className="font-semibold text-ink">₹{Number(meta.hardware_subtotal).toLocaleString('en-IN')}</span>
                                </div>
                              )}
                              {meta.shipping_fee > 0 && (
                                <div className="flex justify-between">
                                  <span>Express Freight:</span>
                                  <span className="font-semibold text-ink">₹{Number(meta.shipping_fee).toLocaleString('en-IN')}</span>
                                </div>
                              )}
                              {meta.insurance_fee > 0 && (
                                <div className="flex justify-between">
                                  <span>Transit Insurance:</span>
                                  <span className="font-semibold text-ink">₹{Number(meta.insurance_fee).toLocaleString('en-IN')}</span>
                                </div>
                              )}
                            </div>
                          )}

                          <p className="text-[11px] text-secondary leading-tight">
                            Transfer exact amount and provide 12-digit bank UTR below to confirm verification.
                          </p>
                        </div>
                      </div>

                      {currentUser?.role === 'BUYER' && !isSold && !isLocked && !isDropped && !isCancelled && !isReturned && (
                        <div className="pt-3 border-t border-hairline">
                          <button
                            onClick={() => setShowPaymentProofModal(true)}
                            className="w-full py-2.5 rounded-xl btn-red text-white font-semibold text-xs tracking-wide shadow-clean-sm transition-all flex items-center justify-center gap-1.5"
                          >
                            <FileCheck className="w-4 h-4" />
                            <span>Submit 12-Digit Bank UTR Proof</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              }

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
                    <div className="max-w-lg w-full p-5 rounded-2xl bg-white border-2 border-hairline shadow-clean-md">
                      <div className="flex items-center justify-between pb-3 border-b border-hairline">
                        <div className="flex items-center gap-2">
                          <Receipt className="w-4 h-4 text-red-primary" />
                          <span className="text-xs font-display font-extrabold uppercase tracking-tight text-ink">
                            Official Hardware Bill &amp; Transit Invoice
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-muted">
                          {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      {/* Line Items Table */}
                      <div className="my-3 divide-y divide-hairline">
                        {lineItems.map((li, idx) => (
                          <div key={idx} className="py-2 flex items-center justify-between text-xs">
                            <div className="min-w-0 pr-2">
                              <span className="font-semibold text-ink block truncate">{li.title}</span>
                              <span className="text-[10px] font-mono text-muted uppercase">SKU: {li.sku}</span>
                            </div>
                            <div className="text-right flex-shrink-0">
                              <div className="flex items-center justify-end gap-1.5">
                                {li.asking_price && (
                                  <span className="text-muted line-through font-display text-[11px]">
                                    ₹{Number(li.asking_price).toLocaleString('en-IN')}
                                  </span>
                                )}
                                <span className="font-bold text-ink font-display block">
                                  ₹{Number(li.unit_price || li.negotiated_price).toLocaleString('en-IN')}
                                </span>
                              </div>
                              {(li.discount > 0 || li.discount_percent > 0) && (
                                <span className="text-[10px] text-emerald-text font-bold bg-emerald-bg px-1.5 py-0.2 rounded border border-emerald-border inline-block mt-0.5">
                                  Saved ₹{Number(li.discount).toLocaleString('en-IN')} {li.discount_percent ? `(${li.discount_percent}% OFF)` : ''}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Additional Fees & Fulfillment Breakdown */}
                      <div className="pt-2 border-t border-hairline space-y-1.5 text-xs text-secondary">
                        <div className="flex items-center justify-between">
                          <span>Hardware Subtotal:</span>
                          <span className="font-bold text-ink font-display">₹{Number(subtotal).toLocaleString('en-IN')}</span>
                        </div>

                        {/* Fulfillment Mode */}
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="flex items-center gap-1">
                            {meta.fulfillment_type === 'HIGHONTEK_DELIVERY' ? <Truck className="w-3.5 h-3.5 text-blue-600" /> : <Store className="w-3.5 h-3.5 text-secondary" />}
                            <span>Fulfillment:</span>
                          </span>
                          <span className="font-semibold text-ink">
                            {meta.fulfillment_type === 'HIGHONTEK_DELIVERY'
                              ? `BlueDart Express Delivery (₹${Number(shipping).toLocaleString('en-IN')})`
                              : meta.fulfillment_type === 'BUYER_COURIER'
                              ? 'Buyer 3rd-Party Courier / Porter (₹0)'
                              : 'Self-Pickup / Bench Collection (₹0)'}
                          </span>
                        </div>

                        {insurance > 0 && (
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="flex items-center gap-1">
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-text" />
                              <span>Transit Risk &amp; Damage Insurance:</span>
                            </span>
                            <span className="font-semibold text-ink">₹{Number(insurance).toLocaleString('en-IN')}</span>
                          </div>
                        )}

                        {handling > 0 && (
                          <div className="flex items-center justify-between text-[11px]">
                            <span>Escrow Handling &amp; Diagnostics:</span>
                            <span className="font-semibold text-ink">₹{Number(handling).toLocaleString('en-IN')}</span>
                          </div>
                        )}
                      </div>

                      {/* Payment Method Notice */}
                      {meta.payment_method && (
                        <div className="mt-3 p-2.5 rounded-xl bg-subtle border border-hairline text-xs">
                          <span className="text-[10px] uppercase font-bold text-muted block mb-0.5">Payment Terms</span>
                          <p className="text-ink font-semibold flex items-center gap-1">
                            {meta.payment_method === 'CASH_ON_PICKUP' ? (
                              <>
                                <Store className="w-3.5 h-3.5 text-emerald-text" />
                                <span>Pay on Bench / In-Person Collection at HighOnTek Lab</span>
                              </>
                            ) : meta.payment_method === 'BANK_TRANSFER' ? (
                              <>
                                <Receipt className="w-3.5 h-3.5 text-red-primary" />
                                <span>Direct NEFT / IMPS Bank Transfer to Escrow Account</span>
                              </>
                            ) : (
                              <>
                                <QrCode className="w-3.5 h-3.5 text-red-primary" />
                                <span>Instant UPI QR Settlement</span>
                              </>
                            )}
                          </p>
                        </div>
                      )}

                      {/* Grand Total */}
                      <div className="mt-3 pt-3 border-t-2 border-ink flex items-center justify-between">
                        <div>
                          <span className="text-xs uppercase font-extrabold text-ink block font-display tracking-tight">
                            Total Amount Payable
                          </span>
                          <span className="text-[10px] text-muted">Inclusive of express freight, insurance &amp; GST</span>
                        </div>
                        <span className="text-2xl font-extrabold text-red-primary font-display">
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
                    <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs max-w-md w-full shadow-clean-xs">
                      <div className="flex items-center gap-1.5 font-bold uppercase text-[11px] text-amber-800 pb-1.5 border-b border-amber-200">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                        <span>Order Cancellation Requested</span>
                      </div>
                      <p className="mt-2 text-xs text-amber-950 font-medium leading-relaxed">{msg.content}</p>
                      {currentUser?.role === 'ADMIN' && session?.status === 'CANCELLATION_REQUESTED' && (
                        <div className="mt-3 pt-2 border-t border-amber-200 flex justify-end">
                          <button
                            onClick={handleApproveCancellation}
                            className="btn-red px-3.5 py-1.5 rounded-lg text-white font-semibold text-xs flex items-center gap-1 shadow-clean-xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve Cancellation &amp; Release Stock</span>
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
                    <div className="p-3.5 rounded-xl bg-zinc-100 border border-zinc-200 text-secondary text-xs flex items-center gap-2 max-w-md w-full">
                      <Ban className="w-4 h-4 text-red-primary flex-shrink-0" />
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
                    <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs max-w-md w-full shadow-clean-xs">
                      <div className="flex items-center gap-1.5 font-bold uppercase text-[11px] text-rose-800 pb-1.5 border-b border-rose-200">
                        <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                        <span>7-Day Bench Return &amp; Refund Request Raised</span>
                      </div>
                      <p className="mt-2 text-xs text-rose-950 font-medium leading-relaxed">{msg.content}</p>
                      {currentUser?.role === 'ADMIN' && session?.status === 'RETURN_REQUESTED' && (
                        <div className="mt-3 pt-2 border-t border-rose-200 flex justify-end">
                          <button
                            onClick={handleApproveReturn}
                            className="btn-red px-3.5 py-1.5 rounded-lg text-white font-semibold text-xs flex items-center gap-1 shadow-clean-xs"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            <span>Approve Return &amp; Issue Reverse Pickup</span>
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
                    <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs max-w-md w-full shadow-clean-xs">
                      <div className="flex items-center gap-1.5 font-bold uppercase text-[11px] text-emerald-800 pb-1.5 border-b border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Return Approved &amp; Reverse Pickup Scheduled</span>
                      </div>
                      <p className="mt-2 text-xs text-emerald-950 leading-relaxed">{msg.content}</p>
                    </div>
                  </div>
                );
              }

              // Payment Proof (UTR)
              if (msg.type === 'PAYMENT_PROOF') {
                const meta = msg.metadata ? (typeof msg.metadata === 'string' ? JSON.parse(msg.metadata) : msg.metadata) : {};
                const utr = meta.utr || session?.payment_utr;

                return (
                  <div key={msg.id} className="flex justify-center my-3">
                    <div className="max-w-md w-full p-4 rounded-2xl bg-white border-2 border-blue-200 shadow-clean-md">
                      <div className="flex items-center justify-between pb-2 border-b border-hairline">
                        <span className="text-xs font-semibold text-blue-700 flex items-center gap-1.5">
                          <FileCheck className="w-3.5 h-3.5" />
                          <span>Bank UTR Submitted</span>
                        </span>
                        <span className="text-[10px] text-muted">
                          {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      <div className="my-3 space-y-2 text-xs">
                        <div className="p-2.5 rounded-xl bg-subtle border border-hairline flex items-center justify-between">
                          <span className="text-secondary font-medium">12-Digit Bank UTR:</span>
                          <span className="text-ink font-bold font-mono text-sm tracking-wider">{utr}</span>
                        </div>

                        {meta.shipping_address && (
                          <div className="p-2.5 rounded-xl bg-subtle border border-hairline text-left">
                            <span className="text-[10px] text-muted block uppercase font-semibold">Destination Address</span>
                            <span className="text-secondary text-xs mt-0.5 block">{meta.shipping_address}</span>
                          </div>
                        )}
                      </div>

                      {currentUser?.role === 'ADMIN' && !isSold && !isDropped && (
                        <div className="pt-2 border-t border-hairline">
                          <button
                            onClick={handleVerifyPayment}
                            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs tracking-wide transition-all flex items-center justify-center gap-1.5 shadow-clean-sm"
                          >
                            <ShieldCheck className="w-4 h-4" />
                            <span>Confirm Bank Credit & Mark SOLD</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              }

              // Chat Bubbles (Admin aligns RIGHT; Buyer aligns LEFT)
              return (
                <div key={msg.id} className={`flex flex-col ${isAdminMsg ? 'items-end' : 'items-start'}`}>
                  
                  {/* Sender Header */}
                  <div className="flex items-center gap-2 mb-1 text-[11px]">
                    <span className="text-secondary font-semibold">{msg.sender_name}</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-md font-semibold ${
                      isAdminMsg ? 'bg-red-light text-red-primary border border-red-border' : 'bg-subtle text-ink border border-hairline'
                    }`}>
                      {msg.sender_role}
                    </span>
                    <span className="text-[10px] text-muted">
                      {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  {/* Message Bubble */}
                  <div className={`p-3 sm:p-3.5 rounded-2xl max-w-[88%] sm:max-w-lg text-xs sm:text-sm font-sans leading-relaxed break-words ${
                    isAdminMsg
                      ? 'bg-red-primary text-white rounded-br-xs shadow-clean-sm'
                      : 'bg-white text-ink border border-hairline rounded-bl-xs shadow-clean-sm'
                  }`}>
                    {/* Optional Image Proof */}
                    {msg.image_url && (
                      <div className="mb-2 rounded-xl overflow-hidden border border-hairline max-h-60 bg-subtle">
                        <img 
                          src={msg.image_url} 
                          alt="Condition Proof"
                          className="w-full h-full object-cover" 
                        />
                      </div>
                    )}
                    <p>{msg.content}</p>
                  </div>

                </div>
              );
            })
          )}

          {/* Typing Indicator */}
          {typingUser && (
            <div className="flex items-center gap-2 text-xs text-muted italic">
              <span className="w-1.5 h-1.5 rounded-full bg-red-primary animate-ping" />
              <span>{typingUser.name} ({typingUser.role}) is typing...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* ======================================================== */}
        {/* 3. ACTION BAR: Text input, Image icon, Admin UPI button */}
        {/* ======================================================== */}
        <div className="p-2.5 sm:p-4 bg-white border-t border-hairline safe-area-inset-bottom shrink-0">
          
          <form onSubmit={handleSendMessage} className="flex items-center gap-1.5 sm:gap-2">
            
            {/* Image upload icon (Extra proof of condition) */}
            <button
              type="button"
              disabled={isClosed}
              onClick={() => setShowImagePicker(true)}
              title="Share extra proof of condition photo"
              className="p-2 sm:p-2.5 rounded-xl bg-subtle hover:bg-zinc-200 text-secondary hover:text-ink border border-hairline transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
            >
              <ImageIcon className="w-4 h-4" />
            </button>

            {/* Admin-only "Generate UPI Request" Button */}
            {currentUser?.role === 'ADMIN' && !isClosed && (
              <button
                type="button"
                onClick={handleSendUPIRequest}
                title="Drop standardized UPI Payment Request into chat"
                className="px-2.5 sm:px-3 py-2 rounded-xl bg-red-light hover:bg-red-primary hover:text-white text-red-primary border border-red-border text-xs font-semibold transition-all flex items-center gap-1 shrink-0"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Generate UPI Request</span>
                <span className="sm:hidden text-[10px] font-bold">UPI</span>
              </button>
            )}

            {/* Counter offer button for buyer or admin */}
            {!isClosed && (
              <button
                type="button"
                onClick={() => handleOpenCounterModal()}
                className="px-2.5 sm:px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-700 border border-amber-200 transition-colors flex items-center gap-1 shrink-0"
              >
                <IndianRupee className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Offer ₹</span>
              </button>
            )}

            {/* Main Message Text Input */}
            <input
              type="text"
              placeholder={
                isLocked 
                  ? 'Item sold to another buyer.'
                  : isSold 
                  ? 'Channel closed (Sold).' 
                  : isDropped
                  ? 'Deal dropped.'
                  : `Type a message...`
              }
              disabled={isClosed}
              value={inputText}
              onChange={handleInputChange}
              className="flex-1 min-w-0 bg-subtle border border-hairline rounded-xl px-3 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm text-ink placeholder-muted focus:outline-none focus:border-red-primary focus:ring-1 focus:ring-red-primary disabled:opacity-40 disabled:cursor-not-allowed font-sans"
            />

            {/* Send Button */}
            <button
              type="submit"
              disabled={isClosed || !inputText.trim()}
              className="p-2 sm:p-2.5 rounded-xl btn-red text-white transition-all shadow-clean-sm disabled:bg-subtle disabled:text-muted disabled:border-hairline disabled:shadow-none shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>

          </form>

        </div>

      </div>

      {/* ======================================================== */}
      {/* ADD PRODUCT FROM WISHLIST TO DEAL MODAL                  */}
      {/* ======================================================== */}
      {showAddProductModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-ink/40 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white border border-hairline rounded-2xl p-6 shadow-clean-xl animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <span className="text-sm font-display font-bold text-ink flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-red-primary" />
                <span>Add from Wishlist to Deal</span>
              </span>
              <button onClick={() => setShowAddProductModal(false)} className="text-secondary hover:text-ink">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 mt-2.5 mb-3 flex items-start gap-2 text-xs text-amber-800">
              <Bookmark className="w-3.5 h-3.5 text-amber-600 mt-0.5 shrink-0" />
              <span>Only verified hardware currently saved in your <strong>Wishlist</strong> can be bundled into this negotiation.</span>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {addableWishlistItems.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted space-y-2">
                  <Bookmark className="w-8 h-8 text-zinc-300 mx-auto" />
                  <p className="font-bold text-ink">No eligible wishlist items available</p>
                  <p className="text-[11px] text-muted max-w-xs mx-auto">
                    Save hardware to your wishlist from the catalogue first, then you can bundle them into this negotiation deal.
                  </p>
                </div>
              ) : (
                addableWishlistItems.map((prod) => (
                  <div key={prod.id} className="p-3 rounded-xl bg-subtle border border-hairline flex items-center justify-between gap-3 hover:bg-zinc-100 transition-colors">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={prod.thumbnail}
                        alt={prod.title}
                        className="w-12 h-12 rounded-lg object-contain bg-white p-1 border border-hairline flex-shrink-0"
                      />
                      <div className="min-w-0">
                        <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-white text-secondary border border-hairline">
                          {prod.sku}
                        </span>
                        <p className="text-xs font-bold text-ink truncate mt-0.5">
                          {prod.title}
                        </p>
                        <span className="text-xs font-extrabold text-ink font-display">
                          ₹{(prod.asking_price || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => handleAddItemToDeal(prod.id)}
                      className="btn-red px-3 py-1.5 rounded-xl text-white text-xs font-semibold flex items-center gap-1 shadow-clean-xs flex-shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="pt-3 border-t border-hairline mt-3 flex justify-end">
              <button
                onClick={() => setShowAddProductModal(false)}
                className="px-4 py-2 rounded-xl bg-subtle hover:bg-zinc-200 text-xs font-semibold text-secondary transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* DROP NEGOTIATION CONFIRMATION MODAL                      */}
      {/* ======================================================== */}
      {showDropModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-ink/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white border border-hairline rounded-2xl p-6 shadow-clean-xl animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <span className="text-sm font-display font-bold text-ink flex items-center gap-1.5 text-red-primary">
                <Ban className="w-4 h-4" />
                <span>Drop Negotiation Channel?</span>
              </span>
              <button onClick={() => setShowDropModal(false)} className="text-secondary hover:text-ink">
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-secondary my-3 leading-relaxed">
              Dropping will discontinue this negotiation room and immediately release the hardware reservation back to the public showroom for other buyers.
            </p>

            <div className="mb-4">
              <label className="text-xs font-medium text-secondary block mb-1">Reason for dropping (Optional):</label>
              <input
                type="text"
                placeholder="e.g. Budget difference, purchased alternative, etc."
                value={dropReason}
                onChange={(e) => setDropReason(e.target.value)}
                className="w-full px-3.5 py-2 bg-subtle border border-hairline rounded-xl text-xs text-ink focus:outline-none focus:border-red-primary"
              />
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-hairline">
              <button
                type="button"
                onClick={() => setShowDropModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-subtle hover:bg-zinc-200 text-xs font-semibold text-secondary transition-colors"
              >
                Keep Active
              </button>
              <button
                type="button"
                onClick={() => handleDropDeal(dropReason)}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-xs shadow-clean-sm transition-colors"
              >
                Confirm Drop
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* IMAGE PROOF PICKER MODAL                                 */}
      {/* ======================================================== */}
      {showImagePicker && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-ink/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white border border-hairline rounded-2xl p-6 shadow-clean-xl animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <span className="text-sm font-display font-bold text-ink flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-red-primary" />
                <span>Share Proof of Condition Photo</span>
              </span>
              <button onClick={() => setShowImagePicker(false)} className="text-secondary hover:text-ink">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="my-4 space-y-3">
              <span className="text-xs font-semibold text-secondary block">Select Macro Preset:</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleSendImage('https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&w=800&q=80', 'Close-up of PTFE skate contours and sensor cavity')}
                  className="p-2.5 rounded-xl bg-subtle border border-hairline hover:border-zinc-400 text-left text-xs font-medium text-ink transition-colors"
                >
                  Skate Bevel Close-up
                </button>
                <button
                  type="button"
                  onClick={() => handleSendImage('https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=800&q=80', 'Switch stem alignment and mechanical housing test')}
                  className="p-2.5 rounded-xl bg-subtle border border-hairline hover:border-zinc-400 text-left text-xs font-medium text-ink transition-colors"
                >
                  Switch Housing Macro
                </button>
              </div>

              <div className="pt-2 border-t border-hairline">
                <label className="text-xs font-medium text-secondary block mb-1">Or paste custom image URL:</label>
                <input
                  type="text"
                  placeholder="https://..."
                  value={customImageUrl}
                  onChange={(e) => setCustomImageUrl(e.target.value)}
                  className="w-full px-3.5 py-2 bg-subtle border border-hairline rounded-xl text-xs text-ink focus:outline-none focus:border-red-primary"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-3 border-t border-hairline">
              <button
                type="button"
                onClick={() => setShowImagePicker(false)}
                className="flex-1 py-2.5 rounded-xl bg-subtle hover:bg-zinc-200 text-xs font-semibold text-secondary transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleSendImage(customImageUrl)}
                disabled={!customImageUrl.trim()}
                className="flex-1 py-2.5 rounded-xl btn-red text-white font-semibold text-xs disabled:opacity-40 shadow-clean-sm"
              >
                Send Image
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* UNIFIED MULTI-ITEM COUNTER BILL MODAL                     */}
      {/* ======================================================== */}
      {showCounterModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-4 bg-ink/40 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-2xl bg-white border border-hairline rounded-2xl p-5 sm:p-6 shadow-clean-xl animate-in zoom-in-95 duration-150 my-auto flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between pb-3.5 border-b border-hairline shrink-0">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-amber-600" />
                <div>
                  <h3 className="text-sm font-display font-extrabold uppercase text-ink">
                    Itemized Counter Bill ({activeProducts.length} {activeProducts.length === 1 ? 'Product' : 'Products'})
                  </h3>
                  <p className="text-[11px] text-muted">
                    Counter individual SKU prices freely. The live bill subtotal and discount calculate automatically.
                  </p>
                </div>
              </div>
              <button onClick={() => setShowCounterModal(false)} className="text-secondary hover:text-ink">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Products List with Individual Price Counter Inputs */}
            <div className="my-3 space-y-2.5 overflow-y-auto flex-1 pr-1">
              {activeProducts.map((p) => {
                const asking = p.asking_price || 0;
                const currentVal = itemCounterPrices[p.id] !== undefined ? itemCounterPrices[p.id] : String(p.synced_negotiated_price || p.item_negotiated_price || p.negotiated_price || asking);
                const currentNum = Number(currentVal) || 0;
                const diff = asking - currentNum;
                const discountPct = asking > 0 ? Math.round((diff / asking) * 100) : 0;
                const canRemove = activeProducts.length > 1 && !isClosed;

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
                          {p.is_lead && (
                            <span className="text-[9px] font-bold text-red-primary px-1.5 py-0.2 rounded bg-red-light border border-red-border">
                              Lead SKU
                            </span>
                          )}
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
                          onChange={(e) => setItemCounterPrices(prev => ({ ...prev, [p.id]: e.target.value }))}
                          placeholder={String(asking)}
                          className="w-28 sm:w-32 px-2.5 py-1.5 bg-white border border-hairline rounded-lg text-sm font-display font-extrabold text-ink focus:outline-none focus:border-red-primary"
                        />
                        {canRemove && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (confirm(`Remove ${p.title} from this negotiation?`)) {
                                await handleRemoveItemFromDeal(p.id);
                                setItemCounterPrices(prev => {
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

                      {/* Quick percentage adjustment chips */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setItemCounterPrices(prev => ({ ...prev, [p.id]: String(Math.round(asking * 0.95)) }))}
                          className="px-1.5 py-0.5 rounded bg-white hover:bg-zinc-200 text-[10px] font-mono text-secondary border border-hairline transition-colors"
                        >
                          -5%
                        </button>
                        <button
                          type="button"
                          onClick={() => setItemCounterPrices(prev => ({ ...prev, [p.id]: String(Math.round(asking * 0.90)) }))}
                          className="px-1.5 py-0.5 rounded bg-white hover:bg-zinc-200 text-[10px] font-mono text-secondary border border-hairline transition-colors"
                        >
                          -10%
                        </button>
                        <button
                          type="button"
                          onClick={() => setItemCounterPrices(prev => ({ ...prev, [p.id]: String(Math.round(asking * 0.85)) }))}
                          className="px-1.5 py-0.5 rounded bg-white hover:bg-zinc-200 text-[10px] font-mono text-secondary border border-hairline transition-colors"
                        >
                          -15%
                        </button>
                        <button
                          type="button"
                          onClick={() => setItemCounterPrices(prev => ({ ...prev, [p.id]: String(asking) }))}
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
                <span className="font-semibold text-ink line-through">₹{totalHardwareAsking.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex items-center justify-between text-secondary">
                <span>Countered Hardware Subtotal:</span>
                <span className="font-bold text-ink text-sm font-display">₹{calculatedCounterHardwareSubtotal.toLocaleString('en-IN')}</span>
              </div>
              {totalHardwareSavings > 0 && (
                <div className="flex items-center justify-between text-emerald-text font-semibold">
                  <span>Overall Hardware Savings:</span>
                  <span>-₹{totalHardwareSavings.toLocaleString('en-IN')} (-{totalSavingsPercent}% OFF)</span>
                </div>
              )}
              <div className="flex items-center justify-between text-secondary pt-1 border-t border-hairline">
                <span className="flex items-center gap-1">
                  {session?.fulfillment_type === 'HIGHONTEK_DELIVERY' ? <Truck className="w-3.5 h-3.5 text-blue-600" /> : <Store className="w-3.5 h-3.5 text-secondary" />}
                  <span>Fulfillment ({session?.fulfillment_type === 'HIGHONTEK_DELIVERY' ? 'Express Logistics' : 'Self-Pickup'}):</span>
                </span>
                <span className="font-semibold text-ink">
                  {session?.fulfillment_type === 'HIGHONTEK_DELIVERY' ? `+₹${(session?.shipping_fee || 450) + (session?.insurance_fee || 250)}` : '₹0 (Free)'}
                </span>
              </div>
              <div className="flex items-center justify-between font-extrabold text-sm text-ink pt-1.5 border-t border-hairline">
                <span>Grand Total Amount:</span>
                <span className="text-base text-red-primary font-display">
                  ₹{(calculatedCounterHardwareSubtotal + (session?.fulfillment_type === 'HIGHONTEK_DELIVERY' ? (session?.shipping_fee || 450) + (session?.insurance_fee || 250) : 0)).toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            {/* Message Note */}
            <div className="mt-2.5 shrink-0">
              <input
                type="text"
                placeholder="Message note (e.g. Ready for instant UPI payment today)..."
                value={counterNote}
                onChange={(e) => setCounterNote(e.target.value)}
                className="w-full px-3.5 py-2 bg-subtle border border-hairline rounded-xl text-xs text-ink focus:outline-none focus:border-red-primary font-sans"
              />
            </div>

            {/* Action buttons */}
            <div className="flex items-center gap-2 pt-3 border-t border-hairline mt-3 shrink-0">
              <button
                type="button"
                onClick={() => setShowCounterModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-subtle hover:bg-zinc-200 text-xs font-semibold text-secondary transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmitCounterBill}
                disabled={calculatedCounterHardwareSubtotal <= 0}
                className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-clean-sm transition-colors disabled:opacity-50"
              >
                Submit Counter Bill • ₹{calculatedCounterHardwareSubtotal.toLocaleString('en-IN')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* PAYMENT PROOF MODAL                                      */}
      {/* ======================================================== */}
      {showPaymentProofModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-ink/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white border border-hairline rounded-2xl p-6 shadow-clean-xl animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <span className="text-sm font-display font-bold text-ink flex items-center gap-1.5">
                <FileCheck className="w-4 h-4 text-blue-600" />
                <span>Submit 12-Digit Bank UTR Proof</span>
              </span>
              <button onClick={() => setShowPaymentProofModal(false)} className="text-secondary hover:text-ink">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitPaymentProof} className="my-4 space-y-3">
              <div>
                <label className="text-xs font-medium text-secondary block mb-1">Transaction / 12-Digit UTR ID (optional if screenshot uploaded)</label>
                <input
                  type="text"
                  placeholder="e.g. 431289012345"
                  value={paymentUtr}
                  onChange={(e) => setPaymentUtr(e.target.value)}
                  className="w-full px-3.5 py-2 bg-subtle border border-hairline rounded-xl text-sm font-mono text-ink tracking-wider focus:outline-none focus:border-red-primary"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-secondary block mb-1">Upload Payment Screenshot</label>
                <label className="flex items-center justify-center gap-2 p-2.5 rounded-xl bg-subtle border border-dashed border-hairline hover:border-red-primary cursor-pointer text-xs font-semibold text-ink">
                  <Upload className="w-4 h-4 text-red-primary" />
                  <span>{uploadingProofFile ? 'Uploading...' : paymentScreenshotUrl ? 'Screenshot Attached ✓' : 'Select Payment Screenshot Image'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setUploadingProofFile(true);
                      try {
                        const fd = new FormData();
                        fd.append('file', f);
                        const res = await fetch('/api/media/payment-proof', { method: 'POST', body: fd });
                        if (res.ok) {
                          const d = await res.json();
                          setPaymentScreenshotUrl(d.url);
                        }
                      } finally {
                        setUploadingProofFile(false);
                      }
                    }}
                  />
                </label>
              </div>

              <div>
                <label className="text-xs font-medium text-secondary block mb-1">Delivery Address (if Company Delivery)</label>
                <textarea
                  rows={2}
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  className="w-full px-3.5 py-2 bg-subtle border border-hairline rounded-xl text-xs font-sans text-ink focus:outline-none focus:border-red-primary"
                />
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-hairline">
                <button
                  type="button"
                  onClick={() => setShowPaymentProofModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-subtle hover:bg-zinc-200 text-xs font-semibold text-secondary transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadingProofFile || (!paymentUtr.trim() && !paymentScreenshotUrl)}
                  className="flex-1 py-2.5 rounded-xl btn-red text-white font-semibold text-xs shadow-clean-sm disabled:opacity-40"
                >
                  Submit Payment Proof
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


      {/* ======================================================== */}
      {/* LIVE HARDWARE BILL & FULFILLMENT OPTIONS MODAL           */}
      {/* ======================================================== */}
      {showLiveBillModal && (
        <div className="fixed inset-0 z-60 overflow-y-auto flex items-start sm:items-center justify-center p-2 sm:p-4 bg-ink/40 backdrop-blur-xs">
          <div className="my-auto w-full max-w-xl bg-white border border-hairline rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-clean-xl max-h-[92dvh] overflow-y-auto animate-in zoom-in-95 duration-150">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-hairline">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-red-light border border-red-border flex items-center justify-center text-red-primary">
                  <Receipt className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-display font-extrabold uppercase text-ink tracking-tight">
                    Live Hardware Bill &amp; Fulfillment
                  </h3>
                  <p className="text-[11px] text-muted">
                    Channel Ref #{session?.id} • Real-time negotiated pricing &amp; logistics
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setShowLiveBillModal(false)}
                className="p-1.5 rounded-xl border border-hairline text-secondary hover:text-ink transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Line Items Breakdown Table with Discounts */}
            <div className="my-4">
              <span className="text-[11px] font-bold uppercase text-muted block mb-2">
                Hardware Components ({activeProducts.length})
              </span>
              <div className="divide-y divide-hairline bg-subtle/50 rounded-2xl border border-hairline p-3">
                {activeProducts.map((prod, idx) => {
                  const asking = prod.asking_price || 0;
                  const currentPrice = prod.negotiated_price || prod.unit_price || prod.synced_negotiated_price || (activeProducts.length === 1 && (session?.last_offer_amount || session?.agreed_price)) || asking;
                  const discountAmt = Math.max(0, asking - currentPrice);
                  const discountPct = asking > 0 ? Math.round((discountAmt / asking) * 100) : 0;

                  return (
                    <div key={idx} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <img src={prod.thumbnail || session?.item_thumbnail} alt={prod.title} className="w-10 h-10 rounded-xl object-contain bg-white p-1 border border-hairline shrink-0" />
                        <div className="min-w-0">
                          <span className="font-bold text-ink block truncate">{prod.title}</span>
                          <span className="text-[10px] font-mono text-muted uppercase">SKU: {prod.sku} • {prod.condition_label || prod.condition_grade}</span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="flex items-center justify-end gap-1.5">
                          {discountAmt > 0 && (
                            <span className="text-muted line-through font-display text-[11px]">
                              ₹{Number(asking).toLocaleString('en-IN')}
                            </span>
                          )}
                          <span className="font-bold text-ink font-display text-sm">
                            ₹{Number(currentPrice).toLocaleString('en-IN')}
                          </span>
                        </div>
                        {discountAmt > 0 && (
                          <span className="text-[10px] text-emerald-text font-bold bg-emerald-bg px-1.5 py-0.2 rounded border border-emerald-border inline-block mt-0.5">
                            Saved ₹{Number(discountAmt).toLocaleString('en-IN')} ({discountPct}% OFF)
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Fulfillment / Delivery Options Selector */}
            <div className="my-4">
              <span className="text-[11px] font-bold uppercase text-muted block mb-2">
                Fulfillment &amp; Pickup Method (Optional Delivery)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                
                {/* 1. Self-Pickup */}
                <div 
                  onClick={() => setSelectedFulfillmentType('SELF_PICKUP')}
                  className={`p-3 rounded-2xl border cursor-pointer transition-all ${
                    selectedFulfillmentType === 'SELF_PICKUP'
                      ? 'bg-red-light/30 border-red-border shadow-clean-sm'
                      : 'bg-white border-hairline hover:border-zinc-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <Store className="w-4 h-4 text-red-primary" />
                    <span className="text-xs font-bold text-ink">Self-Pickup</span>
                  </div>
                  <p className="text-[11px] text-secondary leading-tight">
                    Collect from Indiranagar Lab. Zero freight.
                  </p>
                  <span className="text-[10px] font-bold text-emerald-text mt-1 block">Free (₹0)</span>
                </div>

                {/* 2. Buyer Arranged Courier */}
                <div 
                  onClick={() => setSelectedFulfillmentType('BUYER_COURIER')}
                  className={`p-3 rounded-2xl border cursor-pointer transition-all ${
                    selectedFulfillmentType === 'BUYER_COURIER'
                      ? 'bg-red-light/30 border-red-border shadow-clean-sm'
                      : 'bg-white border-hairline hover:border-zinc-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <Package className="w-4 h-4 text-amber-600" />
                    <span className="text-xs font-bold text-ink">Buyer Courier</span>
                  </div>
                  <p className="text-[11px] text-secondary leading-tight">
                    Send Dunzo / Porter / Delhivery. Handover on Ref.
                  </p>
                  <span className="text-[10px] font-bold text-emerald-text mt-1 block">Free (₹0)</span>
                </div>

                {/* 3. HighOnTek Delivery */}
                <div 
                  onClick={() => setSelectedFulfillmentType('HIGHONTEK_DELIVERY')}
                  className={`p-3 rounded-2xl border cursor-pointer transition-all ${
                    selectedFulfillmentType === 'HIGHONTEK_DELIVERY'
                      ? 'bg-red-light/30 border-red-border shadow-clean-sm'
                      : 'bg-white border-hairline hover:border-zinc-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <Truck className="w-4 h-4 text-blue-600" />
                    <span className="text-xs font-bold text-ink">Express Delivery</span>
                  </div>
                  <p className="text-[11px] text-secondary leading-tight">
                    BlueDart Apex insured courier to destination.
                  </p>
                  <span className="text-[10px] font-bold text-blue-700 mt-1 block">+₹{adminCustomFreight} freight</span>
                </div>

              </div>

              {/* Conditional Inputs based on Fulfillment Choice */}
              {selectedFulfillmentType === 'BUYER_COURIER' && (
                <div className="mt-3 p-3 rounded-xl bg-amber-50/70 border border-amber-200">
                  <label className="text-[11px] font-bold text-amber-900 block mb-1">Buyer Courier / Porter Notes &amp; Pickup OTP</label>
                  <input
                    type="text"
                    placeholder="e.g. Booking Porter 2-wheeler at 4 PM, driver contact: 98401..."
                    value={fulfillmentNotes}
                    onChange={(e) => setFulfillmentNotes(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-xs text-ink focus:outline-none"
                  />
                </div>
              )}

              {selectedFulfillmentType === 'HIGHONTEK_DELIVERY' && (
                <div className="mt-3 p-3 rounded-xl bg-blue-50/70 border border-blue-200">
                  <label className="text-[11px] font-bold text-blue-900 block mb-1">Destination Shipping Address</label>
                  <textarea
                    rows={2}
                    placeholder="Enter complete door delivery address with PIN code..."
                    value={fulfillmentAddressInput}
                    onChange={(e) => setFulfillmentAddressInput(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg bg-white border border-blue-300 text-xs text-ink focus:outline-none"
                  />
                </div>
              )}

              {/* Save Fulfillment Preference Button (For Buyer) */}
              <div className="mt-3 flex justify-end">
                <button
                  onClick={() => handleUpdateFulfillment(selectedFulfillmentType, fulfillmentNotes, fulfillmentAddressInput)}
                  disabled={fulfillmentLoading}
                  className="px-4 py-1.5 rounded-xl bg-ink text-white font-semibold text-xs shadow-clean-xs hover:bg-zinc-800 transition-colors"
                >
                  {fulfillmentLoading ? 'Updating...' : 'Save Fulfillment Preference'}
                </button>
              </div>
            </div>

            {/* Financial Totals Breakdown */}
            <div className="p-4 rounded-2xl bg-subtle/70 border border-hairline space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-secondary">Hardware Subtotal:</span>
                <span className="font-bold text-ink font-display">
                  ₹{Number(session?.last_offer_amount || session?.agreed_price || session?.asking_price).toLocaleString('en-IN')}
                </span>
              </div>

              <div className="flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1">
                  <Truck className="w-3.5 h-3.5 text-muted" />
                  <span>Express Freight:</span>
                </span>
                <span className="font-semibold text-ink">
                  {selectedFulfillmentType === 'HIGHONTEK_DELIVERY' ? `₹${adminCustomFreight}` : 'Free (₹0)'}
                </span>
              </div>

              {selectedFulfillmentType === 'HIGHONTEK_DELIVERY' && (
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-text" />
                    <span>Transit Insurance:</span>
                  </span>
                  <span className="font-semibold text-ink">₹{adminCustomInsurance}</span>
                </div>
              )}

              <div className="pt-2 border-t border-hairline flex items-center justify-between">
                <div>
                  <span className="text-xs uppercase font-extrabold text-ink font-display block">Total Amount Payable</span>
                  <span className="text-[10px] text-muted">Inclusive of selected fulfillment &amp; bench warranty</span>
                </div>
                <span className="text-2xl font-extrabold text-red-primary font-display">
                  ₹{Number((session?.last_offer_amount || session?.agreed_price || session?.asking_price || 0) + (selectedFulfillmentType === 'HIGHONTEK_DELIVERY' ? (Number(adminCustomFreight) + Number(adminCustomInsurance)) : 0)).toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            {/* Admin Controls Section in Modal */}
            {currentUser?.role === 'ADMIN' && (
              <div className="mt-4 p-4 rounded-2xl bg-red-light/20 border border-red-border space-y-3 text-xs">
                <span className="text-xs font-bold text-ink uppercase flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-red-primary" />
                  <span>Admin Deal &amp; Billing Controls</span>
                </span>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] uppercase font-bold text-secondary block mb-1">Freight Fee (₹)</label>
                    <input 
                      type="number" 
                      value={adminCustomFreight} 
                      onChange={(e) => setAdminCustomFreight(e.target.value)} 
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-hairline font-bold font-mono text-xs" 
                    />
                  </div>
                  <div>
                    <label className="text-[10px] uppercase font-bold text-secondary block mb-1">Insurance Fee (₹)</label>
                    <input 
                      type="number" 
                      value={adminCustomInsurance} 
                      onChange={(e) => setAdminCustomInsurance(e.target.value)} 
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-hairline font-bold font-mono text-xs" 
                    />
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={handleAdminUpdateCharges}
                    disabled={chargesLoading}
                    className="flex-1 py-2 rounded-xl bg-white hover:bg-subtle text-ink font-semibold text-xs border border-hairline transition-colors shadow-clean-xs"
                  >
                    {chargesLoading ? 'Updating...' : 'Update Logistics Charges'}
                  </button>
                </div>

                {/* Finalize Bill with Payment Method */}
                <div className="pt-2 border-t border-hairline space-y-2">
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
                        className={`py-1.5 px-2 rounded-xl text-[11px] font-semibold border transition-all ${
                          adminPaymentMethod === pm.id
                            ? 'bg-white border-red-border text-red-primary shadow-clean-xs font-bold'
                            : 'bg-subtle text-secondary border-hairline'
                        }`}
                      >
                        {pm.label}
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={() => handleAdminFinalizeBill(adminPaymentMethod)}
                    disabled={billLoading}
                    className="w-full py-2.5 rounded-xl btn-red text-white font-bold text-xs shadow-clean-sm flex items-center justify-center gap-1.5 mt-2"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>Generate Official Bill &amp; Request Payment</span>
                  </button>
                </div>
              </div>
            )}

            {/* Close Button */}
            <div className="mt-4 flex justify-end">
              <button
                onClick={() => setShowLiveBillModal(false)}
                className="px-5 py-2 rounded-xl bg-subtle hover:bg-zinc-200 text-xs font-semibold text-secondary transition-colors"
              >
                Close Bill
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* CANCELLATION MODAL                                       */}
      {/* ======================================================== */}
      {showCancelModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-ink/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white border border-hairline rounded-2xl p-6 shadow-clean-xl animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <span className="text-sm font-display font-bold text-ink flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Request Deal Cancellation</span>
              </span>
              <button onClick={() => setShowCancelModal(false)} className="text-secondary hover:text-ink">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRequestCancellation} className="my-4 space-y-3">
              <p className="text-xs text-secondary leading-relaxed">
                Cancelling this deal will notify the counterparty, unlock any hardware locks, and archive the transaction channel.
              </p>

              <div>
                <label className="text-xs font-medium text-secondary block mb-1">Reason for Cancellation *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="e.g. Budget changed, found alternative hardware, or no longer needed"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full px-3.5 py-2 bg-subtle border border-hairline rounded-xl text-xs font-sans text-ink focus:outline-none focus:border-red-primary"
                />
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-hairline">
                <button
                  type="button"
                  onClick={() => setShowCancelModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-subtle hover:bg-zinc-200 text-xs font-semibold text-secondary transition-colors"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={cancelLoading || !cancelReason.trim()}
                  className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs shadow-clean-sm disabled:opacity-50"
                >
                  {cancelLoading ? 'Submitting...' : 'Submit Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 7-DAY BENCH RETURN & REFUND MODAL                        */}
      {/* ======================================================== */}
      {showReturnModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-ink/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white border border-hairline rounded-2xl p-6 shadow-clean-xl animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <span className="text-sm font-display font-bold text-ink flex items-center gap-1.5">
                <RotateCcw className="w-4 h-4 text-rose-600" />
                <span>Raise 7-Day Bench Return &amp; Refund</span>
              </span>
              <button onClick={() => setShowReturnModal(false)} className="text-secondary hover:text-ink">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRequestReturn} className="my-4 space-y-3">
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-950 text-xs flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>
                  All HighOnTek hardware is covered by a <strong>7-Day Bench Diagnostic Guarantee</strong>. Return pickups are handled via BlueDart reverse logistics.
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
                  onClick={() => setShowReturnModal(false)}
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

      {/* ======================================================== */}
      {/* ADMIN GENERATE BILL BREAKDOWN MODAL                      */}
      {/* ======================================================== */}
      {showBillModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-ink/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white border border-hairline rounded-2xl p-6 shadow-clean-xl animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <span className="text-sm font-display font-bold text-ink flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-red-primary" />
                <span>Generate Official Itemized Bill</span>
              </span>
              <button onClick={() => setShowBillModal(false)} className="text-secondary hover:text-ink">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleGenerateBill} className="my-4 space-y-3">
              <p className="text-xs text-secondary leading-relaxed">
                Configure additional logistics and insurance charges. The complete itemized bill will be posted directly to the chat channel.
              </p>

              <div>
                <label className="text-xs font-medium text-secondary block mb-1">BlueDart Express Freight (₹)</label>
                <input
                  type="number"
                  value={billShippingFee}
                  onChange={(e) => setBillShippingFee(e.target.value)}
                  className="w-full px-3.5 py-2 bg-subtle border border-hairline rounded-xl text-sm font-mono text-ink focus:outline-none focus:border-red-primary font-bold"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-secondary block mb-1">Transit Risk Insurance (₹)</label>
                <input
                  type="number"
                  value={billInsuranceFee}
                  onChange={(e) => setBillInsuranceFee(e.target.value)}
                  className="w-full px-3.5 py-2 bg-subtle border border-hairline rounded-xl text-sm font-mono text-ink focus:outline-none focus:border-red-primary font-bold"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-secondary block mb-1">Handling / Escrow Fee (₹)</label>
                <input
                  type="number"
                  value={billHandlingFee}
                  onChange={(e) => setBillHandlingFee(e.target.value)}
                  className="w-full px-3.5 py-2 bg-subtle border border-hairline rounded-xl text-sm font-mono text-ink focus:outline-none focus:border-red-primary font-bold"
                />
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-hairline">
                <button
                  type="button"
                  onClick={() => setShowBillModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-subtle hover:bg-zinc-200 text-xs font-semibold text-secondary transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={billLoading}
                  className="flex-1 py-2.5 rounded-xl btn-red text-white font-semibold text-xs shadow-clean-sm disabled:opacity-50"
                >
                  {billLoading ? 'Posting...' : 'Post Bill to Chat'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
