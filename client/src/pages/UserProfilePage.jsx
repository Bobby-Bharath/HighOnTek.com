import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { 
  User, 
  Mail, 
  Phone, 
  MapPin, 
  Sparkles, 
  ShieldCheck, 
  Save, 
  Package, 
  Bookmark, 
  MessageSquare, 
  CheckCircle2, 
  AlertCircle, 
  CreditCard,
  Calendar,
  ArrowRight,
  KeyRound,
  ShieldAlert,
  Trash2,
  X,
  Clock
} from 'lucide-react';
import { sound } from '../utils/audio';

export default function UserProfilePage() {
  const { 
    currentUser: authUser, 
    updateUserProfile, 
    openAuthModal,
    requestContactChange,
    confirmContactChange,
    requestAccountDeletion
  } = useAuth();
  const { wishlistIds, orders } = useApp();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [tagline, setTagline] = useState('');
  const [upiId, setUpiId] = useState('');

  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Contact Change Modal State
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [contactType, setContactType] = useState('EMAIL'); // 'EMAIL' or 'PHONE'
  const [newContactValue, setNewContactValue] = useState('');
  const [contactChannel, setContactChannel] = useState('email');
  const [contactStep, setContactStep] = useState('INPUT'); // 'INPUT' or 'OTP'
  const [contactOtp, setContactOtp] = useState('');
  const [contactLoading, setContactLoading] = useState(false);
  const [contactError, setContactError] = useState(null);
  const [contactSuccess, setContactSuccess] = useState(null);

  // Deletion Modal State
  const [deletionModalOpen, setDeletionModalOpen] = useState(false);
  const [deletionReason, setDeletionReason] = useState('');
  const [deletionLoading, setDeletionLoading] = useState(false);
  const [deletionError, setDeletionError] = useState(null);

  // Sync state when authUser loads or updates
  useEffect(() => {
    if (authUser) {
      setName(authUser.name || '');
      setPhone(authUser.phone || '');
      setCity(authUser.city || '');
      setTagline(authUser.tagline || '');
      setUpiId(authUser.upi_id || authUser.upiId || '');
    }
  }, [authUser]);

  if (!authUser) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-20 text-center">
        <div className="w-16 h-16 rounded-2xl bg-subtle border border-hairline flex items-center justify-center mx-auto mb-4 text-muted">
          <User className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-display font-bold text-ink mb-2">Sign in to View Profile</h1>
        <p className="text-secondary text-sm max-w-md mx-auto mb-6">
          Access your account profile, manage your display name, and track your active hardware negotiations and verified orders.
        </p>
        <button
          onClick={() => openAuthModal('LOGIN')}
          className="btn-red px-6 py-2.5 rounded-xl text-sm font-semibold text-white shadow-clean-sm inline-flex items-center gap-2"
        >
          Sign In / Register
        </button>
      </main>
    );
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSuccessMessage('');
    setErrorMessage('');

    try {
      if (!name.trim()) {
        throw new Error('Name cannot be empty.');
      }

      await updateUserProfile({
        name: name.trim(),
        phone: phone.trim(),
        city: city.trim(),
        tagline: tagline.trim(),
        upiId: upiId.trim()
      });

      setSuccessMessage('Profile updated successfully!');
      setTimeout(() => setSuccessMessage(''), 4000);
    } catch (err) {
      setErrorMessage(err.message || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  // Open Contact Change Modal
  const openContactModal = (type) => {
    setContactType(type);
    setNewContactValue('');
    setContactOtp('');
    setContactStep('INPUT');
    setContactChannel(type === 'EMAIL' ? 'email' : 'sms');
    setContactError(null);
    setContactSuccess(null);
    setContactModalOpen(true);
  };

  // Step 1: Send OTP for Contact Change
  const handleRequestContactChange = async (e) => {
    e.preventDefault();
    setContactError(null);
    setContactSuccess(null);

    if (!newContactValue.trim()) {
      setContactError(`Please enter a valid new ${contactType === 'EMAIL' ? 'email address' : 'mobile number'}.`);
      return;
    }

    setContactLoading(true);
    sound.playMechanicalClick();

    try {
      await requestContactChange(newContactValue.trim(), contactChannel);
      setContactStep('OTP');
      setContactSuccess(`OTP dispatched to ${newContactValue.trim()}. (Dev bypass: 123456)`);
      sound.playNotification();
    } catch (err) {
      setContactError(err.message || 'Failed to dispatch verification code.');
    } finally {
      setContactLoading(false);
    }
  };

  // Step 2: Confirm OTP for Contact Change
  const handleConfirmContactChange = async (e) => {
    e.preventDefault();
    setContactError(null);
    setContactLoading(true);
    sound.playMechanicalClick();

    try {
      await confirmContactChange(newContactValue.trim(), contactOtp.trim());
      sound.playNotification();
      setSuccessMessage(`Primary ${contactType === 'EMAIL' ? 'email' : 'phone'} updated successfully!`);
      setContactModalOpen(false);
      setTimeout(() => setSuccessMessage(''), 4000);
    } catch (err) {
      setContactError(err.message || 'Invalid or expired OTP code.');
    } finally {
      setContactLoading(false);
    }
  };

  // Account Deletion Request
  const handleRequestDeletion = async (e) => {
    e.preventDefault();
    setDeletionError(null);
    setDeletionLoading(true);
    sound.playMechanicalClick();

    try {
      await requestAccountDeletion(deletionReason.trim());
      sound.playNotification();
      setDeletionModalOpen(false);
      setSuccessMessage('Account deletion requested. Pending Super Admin clearance. Immutable financial receipts preserved.');
      setTimeout(() => setSuccessMessage(''), 6000);
    } catch (err) {
      setDeletionError(err.message || 'Failed to submit account deletion request.');
    } finally {
      setDeletionLoading(false);
    }
  };

  const formattedDate = authUser.created_at || authUser.createdAt
    ? new Date(authUser.created_at || authUser.createdAt).toLocaleDateString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      })
    : 'Active Member';

  const isDeletionRequested = authUser.userStatus === 'DELETION_REQUESTED' || authUser.user_status === 'DELETION_REQUESTED';

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10 pb-24 md:pb-10">
      {/* Page Title & Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs text-muted uppercase font-mono tracking-wider mb-1">
            <span>HighOnTek</span>
            <span>/</span>
            <span className="text-ink font-semibold">Account Settings</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-ink tracking-tight">
            User Profile & Identity
          </h1>
        </div>

        {authUser.role === 'ADMIN' && (
          <Link
            to="/admin"
            className="self-start sm:self-auto px-4 py-2 rounded-xl bg-red-light border border-red-border text-red-primary text-xs font-bold flex items-center gap-2 hover:bg-red-primary hover:text-white transition-all shadow-clean-sm"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Open Admin Command HQ</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>

      {/* Deletion Pending Alert Banner */}
      {isDeletionRequested && (
        <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 flex items-start gap-3 shadow-clean-sm animate-in fade-in">
          <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5 animate-pulse" />
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900">
              Account Deletion Requested • Pending Admin Clearance
            </h4>
            <p className="text-xs mt-1 text-amber-700 leading-relaxed">
              Your request to delete this account is pending Super Admin review. As required by financial regulations and anti-fraud protections, all past order receipts, chats, and transaction ledgers will remain intact for audit, while your personal details will be anonymized upon clearance.
            </p>
          </div>
        </div>
      )}

      {/* Messages */}
      {successMessage && (
        <div className="mb-6 p-3.5 rounded-xl bg-emerald-bg border border-emerald-border text-emerald-text text-xs flex items-center gap-2 shadow-clean-sm animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="mb-6 p-3.5 rounded-xl bg-red-light border border-red-border text-red-hover text-xs flex items-center gap-2 shadow-clean-sm animate-in fade-in">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Left Column: Profile Snapshot Card */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-hairline p-6 shadow-clean-sm">
            <div className="flex flex-col items-center text-center">
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-red-600 to-red-500 text-white flex items-center justify-center font-extrabold text-2xl shadow-clean-md mb-4 border border-white">
                {authUser.name ? authUser.name.charAt(0).toUpperCase() : 'U'}
              </div>

              <h2 className="text-lg font-bold text-ink font-display">
                {authUser.name || 'Anonymous User'}
              </h2>
              <p className="text-xs text-muted font-mono truncate max-w-full px-2">
                {authUser.email}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-1.5 mt-3">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-subtle border border-hairline text-secondary">
                  <ShieldCheck className="w-3 h-3 text-emerald-text" />
                  {authUser.role === 'ADMIN' ? 'Senior Admin' : 'Verified Buyer'}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-bg text-emerald-text border border-emerald-border">
                  100% Verified
                </span>
                {isDeletionRequested && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                    Deletion Pending
                  </span>
                )}
              </div>
            </div>

            <div className="mt-6 pt-6 border-t border-hairline space-y-3 text-xs">
              <div className="flex items-center justify-between text-secondary">
                <span className="flex items-center gap-2">
                  <Calendar className="w-3.5 h-3.5 text-muted" />
                  <span>Member Since</span>
                </span>
                <span className="font-semibold text-ink font-mono">{formattedDate}</span>
              </div>

              <div className="flex items-center justify-between text-secondary">
                <span className="flex items-center gap-2">
                  <Bookmark className="w-3.5 h-3.5 text-muted" />
                  <span>Wishlist Items</span>
                </span>
                <span className="font-semibold text-ink font-mono">{wishlistIds.length}</span>
              </div>

              <div className="flex items-center justify-between text-secondary">
                <span className="flex items-center gap-2">
                  <Package className="w-3.5 h-3.5 text-muted" />
                  <span>Settled Orders</span>
                </span>
                <span className="font-semibold text-ink font-mono">{orders?.length || 0}</span>
              </div>
            </div>
          </div>

          {/* Quick Shortcuts */}
          <div className="bg-white rounded-2xl border border-hairline p-5 shadow-clean-sm space-y-2 text-xs">
            <h3 className="font-bold text-ink mb-2">Account Navigation</h3>
            <Link
              to="/orders"
              className="w-full flex items-center justify-between p-2.5 rounded-xl bg-subtle hover:bg-slate-100 transition-colors text-secondary hover:text-ink font-medium"
            >
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-secondary" />
                <span>My Hardware Orders & Bills</span>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-muted" />
            </Link>

            <Link
              to="/wishlist"
              className="w-full flex items-center justify-between p-2.5 rounded-xl bg-subtle hover:bg-slate-100 transition-colors text-secondary hover:text-ink font-medium"
            >
              <div className="flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-secondary" />
                <span>Wishlist Bundle Negotiation</span>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-muted" />
            </Link>
          </div>
        </div>

        {/* Right Column: Editable Profile Details */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-2xl border border-hairline p-6 shadow-clean-sm">
            <h3 className="text-base font-bold text-ink mb-1 font-display">
              Personal Information & Logistics
            </h3>
            <p className="text-xs text-secondary mb-6">
              Manage your display details, gaming handle, primary contacts, and fulfillment defaults.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Full Name */}
              <div>
                <label className="block text-xs font-bold text-ink mb-1.5">
                  Full Name / Display Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Aman Sharma"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-hairline text-sm text-ink focus:outline-none focus:border-red-primary focus:ring-1 focus:ring-red-primary transition-all"
                  />
                </div>
                <p className="text-[11px] text-muted mt-1">
                  This name is displayed in chat sessions and printed on order bills.
                </p>
              </div>

              {/* Tagline / Gamer Handle */}
              <div>
                <label className="block text-xs font-bold text-ink mb-1.5">
                  Gamer Handle / Tagline
                </label>
                <div className="relative">
                  <Sparkles className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    placeholder="e.g. Competitive Valorant Radiant | Upgrading 1440p Rig"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-hairline text-sm text-ink focus:outline-none focus:border-red-primary focus:ring-1 focus:ring-red-primary transition-all"
                  />
                </div>
                <p className="text-[11px] text-muted mt-1">
                  Optional gaming bio or rig upgrade notes shown to admins in the negotiation hub.
                </p>
              </div>

              {/* Verified Contact Points (With OTP Change Flow) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                {/* Email Address with Change Button */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-ink">Primary Email</label>
                    <button
                      type="button"
                      onClick={() => openContactModal('EMAIL')}
                      className="text-[11px] text-red-primary hover:underline font-semibold"
                    >
                      Change Email
                    </button>
                  </div>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      disabled
                      value={authUser.email}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-hairline bg-subtle text-xs text-ink font-mono cursor-not-allowed"
                    />
                  </div>
                  <p className="text-[10px] text-muted mt-1">
                    Verified via OTP for bills and order updates.
                  </p>
                </div>

                {/* Phone Number with Change Button */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-ink">Primary Mobile / WhatsApp</label>
                    <button
                      type="button"
                      onClick={() => openContactModal('PHONE')}
                      className="text-[11px] text-red-primary hover:underline font-semibold"
                    >
                      Change Phone
                    </button>
                  </div>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      disabled
                      value={authUser.phone || 'Not linked'}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-hairline bg-subtle text-xs text-ink font-mono cursor-not-allowed"
                    />
                  </div>
                  <p className="text-[10px] text-muted mt-1">
                    Used for BlueDart dispatch tracking & WhatsApp alerts.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* City */}
                <div>
                  <label className="block text-xs font-bold text-ink mb-1.5">
                    City / Fulfillment Hub
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. Bengaluru, Mumbai"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-hairline text-sm text-ink focus:outline-none focus:border-red-primary focus:ring-1 focus:ring-red-primary transition-all"
                    />
                  </div>
                </div>

                {/* UPI ID */}
                <div>
                  <label className="block text-xs font-bold text-ink mb-1.5">
                    UPI ID (For Refunds / Escrow)
                  </label>
                  <div className="relative">
                    <CreditCard className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="e.g. handle@okhdfcbank"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-hairline text-sm text-ink focus:outline-none focus:border-red-primary focus:ring-1 focus:ring-red-primary transition-all font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Submit Button */}
              <div className="pt-4 border-t border-hairline flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => navigate(-1)}
                  className="px-4 py-2.5 rounded-xl border border-hairline text-xs font-semibold text-secondary hover:text-ink transition-colors"
                >
                  Back
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="btn-red px-6 py-2.5 rounded-xl text-xs font-bold text-white shadow-clean-sm inline-flex items-center gap-2 disabled:opacity-50 transition-all"
                >
                  {saving ? (
                    <>
                      <div className="w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Profile Changes</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Danger Zone: Account Deletion */}
          <div className="bg-red-50/50 rounded-2xl border border-red-200 p-5 sm:p-6 shadow-clean-sm">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <h4 className="text-sm font-bold text-red-900 font-display flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-red-600" />
                  <span>Account Deletion & Data Retention</span>
                </h4>
                <p className="text-xs text-red-700/80 mt-1 max-w-xl leading-relaxed">
                  You can opt to delete your account subject to Super Admin verification. Because HighOnTek operates a verified hardware escrow with financial transactions, immutable copies of orders, chats, and ledger proofs are retained for tax and anti-fraud protections, while all personal identifying information will be scrubbed.
                </p>
              </div>

              {isDeletionRequested ? (
                <span className="px-3 py-1.5 rounded-xl bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold shrink-0">
                  Request Pending
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setDeletionReason('');
                    setDeletionError(null);
                    setDeletionModalOpen(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-white border border-red-300 hover:bg-red-600 hover:text-white text-red-600 text-xs font-bold shrink-0 transition-colors shadow-clean-sm"
                >
                  Request Deletion
                </button>
              )}
            </div>
          </div>
        </div>

      </div>

      {/* MODAL: Change Primary Contact (Email or Phone) */}
      {contactModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-sm flex items-start sm:items-center justify-center p-4">
          <div className="fixed inset-0" onClick={() => setContactModalOpen(false)}></div>
          <div className="relative my-auto w-full max-w-sm bg-white rounded-2xl border border-hairline shadow-clean-xl p-5 sm:p-6 z-10 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-hairline mb-4">
              <h3 className="font-bold text-sm text-ink font-display">
                Change Primary {contactType === 'EMAIL' ? 'Email Address' : 'Mobile Number'}
              </h3>
              <button
                onClick={() => setContactModalOpen(false)}
                className="p-1 rounded-lg border border-hairline text-secondary hover:text-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {contactError && (
              <div className="mb-3 p-3 rounded-xl bg-red-light border border-red-border text-red-hover text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{contactError}</span>
              </div>
            )}

            {contactSuccess && (
              <div className="mb-3 p-3 rounded-xl bg-emerald-bg border border-emerald-border text-emerald-text text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{contactSuccess}</span>
              </div>
            )}

            {contactStep === 'INPUT' ? (
              <form onSubmit={handleRequestContactChange} className="space-y-3 text-xs">
                <div>
                  <label className="block text-secondary font-semibold mb-1">
                    New {contactType === 'EMAIL' ? 'Email Address' : '10-Digit Mobile Number'}
                  </label>
                  <input
                    type={contactType === 'EMAIL' ? 'email' : 'tel'}
                    placeholder={contactType === 'EMAIL' ? 'newemail@example.com' : '9876543210'}
                    value={newContactValue}
                    onChange={(e) => setNewContactValue(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-ink focus:outline-none focus:bg-white focus:border-red-primary"
                    required
                  />
                </div>

                <div>
                  <label className="block text-secondary font-semibold mb-1">Verification Channel</label>
                  <select
                    value={contactChannel}
                    onChange={(e) => setContactChannel(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-ink focus:outline-none focus:bg-white focus:border-red-primary"
                  >
                    <option value="email">Email Notification</option>
                    <option value="sms">SMS Text</option>
                    <option value="whatsapp">WhatsApp Message</option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={contactLoading}
                  className="btn-red w-full py-2.5 rounded-xl font-bold text-white shadow-clean-sm flex items-center justify-center gap-1.5 transition-all mt-4 disabled:opacity-50"
                >
                  {contactLoading ? 'Dispatching OTP...' : 'Send Verification OTP'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirmContactChange} className="space-y-3 text-xs">
                <div className="p-3 rounded-xl bg-subtle border border-hairline text-secondary text-center">
                  <KeyRound className="w-6 h-6 text-red-primary mx-auto mb-1" />
                  <p className="font-semibold text-ink">Enter 6-Digit OTP</p>
                  <p className="text-[11px] text-muted">Sent to {newContactValue}</p>
                </div>

                <div>
                  <input
                    type="text"
                    placeholder="123456"
                    value={contactOtp}
                    onChange={(e) => setContactOtp(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-subtle border border-hairline text-ink font-mono text-center tracking-widest text-lg font-bold focus:outline-none focus:bg-white focus:border-red-primary"
                    maxLength={6}
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={contactLoading || contactOtp.length < 6}
                  className="btn-red w-full py-2.5 rounded-xl font-bold text-white shadow-clean-sm flex items-center justify-center gap-1.5 transition-all disabled:opacity-50"
                >
                  {contactLoading ? 'Confirming...' : 'Verify & Update Contact'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Request Account Deletion */}
      {deletionModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-sm flex items-start sm:items-center justify-center p-4">
          <div className="fixed inset-0" onClick={() => setDeletionModalOpen(false)}></div>
          <div className="relative my-auto w-full max-w-md bg-white rounded-2xl border border-hairline shadow-clean-xl p-5 sm:p-6 z-10 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-hairline mb-4">
              <h3 className="font-bold text-sm text-red-600 font-display flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-red-600" />
                <span>Confirm Account Deletion Request</span>
              </h3>
              <button
                onClick={() => setDeletionModalOpen(false)}
                className="p-1 rounded-lg border border-hairline text-secondary hover:text-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {deletionError && (
              <div className="mb-3 p-3 rounded-xl bg-red-light border border-red-border text-red-hover text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{deletionError}</span>
              </div>
            )}

            <p className="text-xs text-secondary leading-relaxed mb-4">
              Upon Super Admin authorization, your login credentials, phone, and name will be permanently anonymized. Because HighOnTek processes financial transactions, escrow settlement, and warranties, past order records and chat transcripts are preserved for tax compliance and fraud prevention.
            </p>

            <form onSubmit={handleRequestDeletion} className="space-y-3 text-xs">
              <div>
                <label className="block text-secondary font-semibold mb-1">
                  Reason for account deletion (Optional)
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g. Switching gaming rigs, no longer buying hardware..."
                  value={deletionReason}
                  onChange={(e) => setDeletionReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-ink focus:outline-none focus:bg-white focus:border-red-primary"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeletionModalOpen(false)}
                  className="flex-1 py-2 rounded-xl border border-hairline text-xs font-semibold text-secondary hover:text-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={deletionLoading}
                  className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors disabled:opacity-50"
                >
                  {deletionLoading ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </main>
  );
}
