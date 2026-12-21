import React, { useState, useEffect, useCallback } from 'react';
import { 
  Settings, 
  QrCode, 
  ShieldAlert, 
  CheckCircle2, 
  RotateCcw, 
  Save, 
  IndianRupee, 
  Bell, 
  UserX, 
  Plus, 
  Trash2,
  ExternalLink,
  ShieldCheck,
  UserPlus,
  KeyRound,
  Copy,
  Check,
  Users,
  Clock,
  UserCheck,
  AlertCircle,
  Sparkles,
  HardDrive,
  RefreshCw
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { sound } from '../../utils/audio';
import { formatBytes } from '../../utils/imageProcessor';

export default function AdminSettings() {
  const [activeTab, setActiveTab] = useState('PLATFORM'); // 'PLATFORM' | 'ADMIN_MANAGEMENT'

  const [settings, setSettings] = useState({
    upi_id: 'highontek.store@okhdfcbank',
    qr_code_url: '',
    banner_announcement: 'Notice: Same-day BlueDart dispatch on all orders settled before 4 PM IST.',
    banner_enabled: 1,
    banned_buyers: ['usr_timewaster_99'],
    enabled_payment_methods: ['UPI_QR', 'BANK_TRANSFER', 'CASH_AT_PICKUP'],
    default_payment_method: 'UPI_QR',
    enabled_delivery_methods: ['SELF_PICKUP', 'HIGHONTEK_DELIVERY', 'BUYER_COURIER'],
    default_delivery_method: 'SELF_PICKUP',
    default_shipping_fee: 450,
    gemini_model: 'gemini-2.5-flash',
    gemini_api_key_configured: false,
    gemini_api_key_masked: ''
  });
  const [geminiKeyInput, setGeminiKeyInput] = useState('');

  const [recycleBin, setRecycleBin] = useState({
    items: [],
    trash_count: 0,
    trash_bytes: 0,
    active_count: 0,
    active_bytes: 0
  });
  const [recycleLoading, setRecycleLoading] = useState(false);

  const [newBannedInput, setNewBannedInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // Admin Management States
  const [inviteContact, setInviteContact] = useState('');
  const [inviteChannel, setInviteChannel] = useState('email');
  const [generatedInvite, setGeneratedInvite] = useState(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [inviteLoading, setInviteLoading] = useState(false);

  const [pendingAdmins, setPendingAdmins] = useState([]);
  const [deletionRequests, setDeletionRequests] = useState([]);
  const [activeAdmins, setActiveAdmins] = useState([]);
  const [approvalsLoading, setApprovalsLoading] = useState(false);

  // Candidate custom permissions state map (id -> array of permissions)
  const [candidatePermissions, setCandidatePermissions] = useState({});

  const { resetDemoData } = useApp();
  const { generateAdminInvite } = useAuth();

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const loadSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/settings');
      if (res.ok) {
        const data = await res.json();
        if (data) setSettings(data);
      }
    } catch (err) {
      console.error('Failed to load platform settings:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadApprovalsAndAdmins = useCallback(async () => {
    setApprovalsLoading(true);
    try {
      const [apprRes, admRes] = await Promise.all([
        fetch('/api/admin/pending-approvals'),
        fetch('/api/admin/admins')
      ]);

      if (apprRes.ok) {
        const apprData = await apprRes.json();
        setPendingAdmins(apprData.adminCandidates || []);
        setDeletionRequests(apprData.deletionRequests || []);

        // Initialize candidate permissions defaults
        const initialPerms = {};
        (apprData.adminCandidates || []).forEach(cand => {
          initialPerms[cand.id] = ['INVENTORY_READ', 'INVENTORY_WRITE', 'NEGOTIATION_MANAGE', 'ORDERS_VIEW'];
        });
        setCandidatePermissions(initialPerms);
      }

      if (admRes.ok) {
        const admData = await admRes.json();
        setActiveAdmins(admData || []);
      }
    } catch (err) {
      console.error('Failed to load pending approvals:', err);
    } finally {
      setApprovalsLoading(false);
    }
  }, []);

  const loadRecycleBin = useCallback(async () => {
    setRecycleLoading(true);
    try {
      const res = await fetch('/api/admin/media/recycle-bin');
      if (res.ok) {
        const data = await res.json();
        setRecycleBin(data);
      }
    } catch (err) {
      console.error('Failed to load media recycle bin:', err);
    } finally {
      setRecycleLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
    loadApprovalsAndAdmins();
    loadRecycleBin();
  }, [loadSettings, loadApprovalsAndAdmins, loadRecycleBin]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    sound.playMechanicalClick();

    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=upi://pay?pa=${encodeURIComponent(settings.upi_id)}&pn=HighOnTek%20Marketplace`;

    try {
      const payload = {
        ...settings,
        qr_code_url: qrUrl
      };
      if (geminiKeyInput.trim()) {
        payload.gemini_api_key = geminiKeyInput.trim();
      }

      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        const updated = await res.json();
        setSettings(updated);
        setGeminiKeyInput('');
        sound.playNotification();
        showToast('Platform configuration saved and broadcast sitewide.');
      }
    } catch (err) {
      console.error(err);
      alert('Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreMedia = async (assetId) => {
    sound.playMechanicalClick();
    try {
      const res = await fetch(`/api/admin/media/${assetId}/restore`, { method: 'POST' });
      if (res.ok) {
        showToast('Media restored to active storage.');
        loadRecycleBin();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handlePurgeMedia = async (assetId) => {
    sound.playMechanicalClick();
    try {
      const res = await fetch(`/api/admin/media/${assetId}/purge`, { method: 'DELETE' });
      if (res.ok) {
        showToast('Media permanently deleted from disk.');
        loadRecycleBin();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleEmptyRecycleBin = async () => {
    if (!window.confirm('Permanently delete all images in the Recycle Bin? This frees disk space and cannot be undone.')) return;
    sound.playMechanicalClick();
    try {
      const res = await fetch('/api/admin/media/recycle-bin', { method: 'DELETE' });
      if (res.ok) {
        const d = await res.json();
        showToast(`Purged ${d.purged_count || 0} file(s), freed ${formatBytes(d.freed_bytes || 0)}.`);
        loadRecycleBin();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const addBannedBuyer = () => {
    if (!newBannedInput.trim()) return;
    setSettings(prev => ({
      ...prev,
      banned_buyers: [...(prev.banned_buyers || []), newBannedInput.trim()]
    }));
    setNewBannedInput('');
    sound.playMechanicalClick();
  };

  const removeBannedBuyer = (itemToRemove) => {
    setSettings(prev => ({
      ...prev,
      banned_buyers: (prev.banned_buyers || []).filter(b => b !== itemToRemove)
    }));
    sound.playMechanicalClick();
  };

  // Generate Admin Invite Link
  const handleGenerateInvite = async (e) => {
    e.preventDefault();
    if (!inviteContact.trim()) return;

    setInviteLoading(true);
    sound.playMechanicalClick();

    try {
      const res = await generateAdminInvite(inviteContact.trim(), inviteChannel);
      setGeneratedInvite(res);
      sound.playNotification();
      showToast('Admin invite link generated & dispatched!');
    } catch (err) {
      alert(err.message || 'Failed to generate invite token');
    } finally {
      setInviteLoading(false);
    }
  };

  // Toggle permission for a candidate
  const toggleCandidatePerm = (candId, perm) => {
    setCandidatePermissions(prev => {
      const current = prev[candId] || [];
      const updated = current.includes(perm)
        ? current.filter(p => p !== perm)
        : [...current, perm];
      return { ...prev, [candId]: updated };
    });
  };

  // Approve Admin Candidate
  const handleApproveAdmin = async (candId) => {
    sound.playMechanicalClick();
    const perms = (candidatePermissions[candId] || ['INVENTORY_READ', 'INVENTORY_WRITE', 'NEGOTIATION_MANAGE', 'ORDERS_VIEW']).join(',');
    try {
      const res = await fetch(`/api/admin/approve-admin/${candId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permissions: perms })
      });
      if (res.ok) {
        sound.playNotification();
        showToast('Admin candidate approved and activated with custom RBAC permissions!');
        loadApprovalsAndAdmins();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Reject Admin Candidate
  const handleRejectAdmin = async (candId) => {
    if (!confirm('Reject this admin account request?')) return;
    sound.playMechanicalClick();
    try {
      const res = await fetch(`/api/admin/reject-admin/${candId}`, { method: 'POST' });
      if (res.ok) {
        showToast('Admin candidate rejected.');
        loadApprovalsAndAdmins();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Approve Account Deletion (Scrub PII, Retain Ledgers)
  const handleApproveDeletion = async (userId) => {
    if (!confirm('Authorize soft-deletion? Personal info will be anonymized, while chats, orders, and financial receipts will be preserved for audit.')) return;
    sound.playMechanicalClick();
    try {
      const res = await fetch(`/api/admin/approve-deletion/${userId}`, { method: 'POST' });
      if (res.ok) {
        sound.playNotification();
        showToast('User account anonymized. Ledgers and transaction history preserved.');
        loadApprovalsAndAdmins();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Reject Account Deletion
  const handleRejectDeletion = async (userId) => {
    sound.playMechanicalClick();
    try {
      const res = await fetch(`/api/admin/reject-deletion/${userId}`, { method: 'POST' });
      if (res.ok) {
        showToast('Deletion request declined. User account restored to active status.');
        loadApprovalsAndAdmins();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const dynamicQrPreview = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=upi://pay?pa=${encodeURIComponent(settings.upi_id)}&pn=HighOnTek%20Marketplace`;

  return (
    <div className="space-y-6 max-w-5xl pb-24 md:pb-10">
      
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
            <Settings className="w-5 h-5 text-red-primary" />
            <h2 className="text-xl font-display font-extrabold text-ink tracking-tight">
              Command HQ &amp; Security Controls
            </h2>
          </div>
          <p className="text-xs text-secondary mt-0.5">
            Manage escrow UPI routing, admin invite credentials, custom RBAC permissions, and soft-deletion clearance.
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center p-1 rounded-xl bg-subtle border border-hairline text-xs font-semibold shrink-0 overflow-x-auto no-scrollbar max-w-full">
          <button
            onClick={() => setActiveTab('PLATFORM')}
            className={`px-3.5 py-1.5 rounded-lg transition-all whitespace-nowrap ${
              activeTab === 'PLATFORM' ? 'bg-white text-ink shadow-clean-sm' : 'text-secondary hover:text-ink'
            }`}
          >
            Platform Settings
          </button>
          <button
            onClick={() => {
              setActiveTab('MEDIA_RECYCLE_BIN');
              loadRecycleBin();
            }}
            className={`px-3.5 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'MEDIA_RECYCLE_BIN' ? 'bg-white text-ink shadow-clean-sm' : 'text-secondary hover:text-ink'
            }`}
          >
            <HardDrive className="w-3.5 h-3.5 text-red-primary" />
            <span>Media &amp; Recycle Bin</span>
            {recycleBin.trash_count > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 text-[10px] font-mono">
                {recycleBin.trash_count}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('ADMIN_MANAGEMENT')}
            className={`px-3.5 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'ADMIN_MANAGEMENT' ? 'bg-white text-ink shadow-clean-sm' : 'text-secondary hover:text-ink'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-red-primary" />
            <span>Admin Approvals &amp; RBAC</span>
            {(pendingAdmins.length > 0 || deletionRequests.length > 0) && (
              <span className="w-2 h-2 rounded-full bg-red-primary animate-pulse" />
            )}
          </button>
        </div>
      </div>

      {/* TAB 1: PLATFORM SETTINGS */}
      {activeTab === 'PLATFORM' && (
        <form onSubmit={handleSave} className="space-y-6 animate-in fade-in">
          
          {/* Section 1: Financial Routing & Settlement */}
          <div className="bg-white p-6 rounded-2xl border border-hairline space-y-4 shadow-clean-sm">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <span className="text-sm font-display font-bold text-ink flex items-center gap-2">
                <IndianRupee className="w-4 h-4 text-emerald-text" />
                <span>Financial Routing &amp; Escrow UPI Configuration</span>
              </span>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-emerald-bg border border-emerald-border text-emerald-text font-bold">
                HIGHONTEK ESCROW
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
              <div className="md:col-span-2 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1.5">Primary Escrow UPI VPA</label>
                  <input
                    type="text"
                    value={settings.upi_id}
                    onChange={(e) => setSettings({ ...settings, upi_id: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-ink font-mono text-xs focus:outline-none focus:border-red-primary focus:bg-white"
                    placeholder="highontek.store@okhdfcbank"
                    required
                  />
                  <span className="text-[11px] text-muted mt-1 block">
                    All payment modal prompts and dynamic QR bills will automatically generate payments routed to this UPI ID.
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-subtle border border-hairline flex items-center gap-3">
                  <QrCode className="w-5 h-5 text-secondary shrink-0" />
                  <div className="text-xs">
                    <div className="font-semibold text-ink">Dynamic Visual QR Generation</div>
                    <div className="text-[11px] text-muted">
                      SVG/PNG QR renders dynamically for mobile scanners across GPay, PhonePe, Paytm &amp; BHIM.
                    </div>
                  </div>
                </div>
              </div>

              {/* QR Preview Box */}
              <div className="flex flex-col items-center justify-center p-4 rounded-xl border border-hairline bg-subtle">
                <img
                  src={dynamicQrPreview}
                  alt="Live Escrow UPI QR"
                  className="w-32 h-32 rounded-lg border border-hairline shadow-clean-sm bg-white p-1.5 mb-2"
                />
                <span className="text-[10px] font-mono text-muted">Real-time QR Preview</span>
              </div>
            </div>
          </div>

          {/* Section 1B: Booking Payment & Delivery Method Controls */}
          <div className="bg-white p-6 rounded-2xl border border-hairline space-y-5 shadow-clean-sm">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <span className="text-sm font-display font-bold text-ink flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-red-primary" />
                <span>Booking Checkout: Payment &amp; Delivery Controls</span>
              </span>
              <span className="text-[11px] font-mono text-muted">Live-notified to Buyers</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Enabled Payment Modes + Default */}
              <div className="space-y-3">
                <label className="block text-xs font-bold text-ink uppercase tracking-wider">
                  Accepted Payment Methods
                </label>
                {[
                  { id: 'UPI_QR', label: 'UPI QR (Dynamic Bill QR)' },
                  { id: 'BANK_TRANSFER', label: 'Bank Transfer / IMPS / NEFT' },
                  { id: 'CASH_AT_PICKUP', label: 'Cash at Store / Bench Pickup' }
                ].map((opt) => {
                  const list = settings.enabled_payment_methods || [];
                  const enabled = list.includes(opt.id);
                  return (
                    <div key={opt.id} className="flex items-center justify-between p-2.5 rounded-xl bg-subtle border border-hairline text-xs">
                      <label className="flex items-center gap-2.5 cursor-pointer font-semibold text-ink">
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={() => {
                            const next = enabled
                              ? list.filter((x) => x !== opt.id)
                              : [...list, opt.id];
                            if (next.length === 0) return; // keep at least 1
                            setSettings({
                              ...settings,
                              enabled_payment_methods: next,
                              default_payment_method: next.includes(settings.default_payment_method)
                                ? settings.default_payment_method
                                : next[0]
                            });
                          }}
                          className="accent-red-600 rounded"
                        />
                        <span>{opt.label}</span>
                      </label>
                      {enabled && (
                        <button
                          type="button"
                          onClick={() => setSettings({ ...settings, default_payment_method: opt.id })}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors ${
                            settings.default_payment_method === opt.id
                              ? 'bg-red-primary text-white'
                              : 'bg-white border border-hairline text-secondary hover:text-ink'
                          }`}
                        >
                          {settings.default_payment_method === opt.id ? 'Default' : 'Set Default'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Enabled Delivery Modes + Default */}
              <div className="space-y-3">
                <label className="block text-xs font-bold text-ink uppercase tracking-wider">
                  Accepted Fulfillment / Delivery Modes
                </label>
                {[
                  { id: 'SELF_PICKUP', label: 'Self-Pickup (No Tracking ID)' },
                  { id: 'HIGHONTEK_DELIVERY', label: 'Company Delivery (Tracking Later)' },
                  { id: 'BUYER_COURIER', label: 'Buyer Courier / Porter (Pickup Status)' }
                ].map((opt) => {
                  const list = settings.enabled_delivery_methods || [];
                  const enabled = list.includes(opt.id);
                  return (
                    <div key={opt.id} className="flex items-center justify-between p-2.5 rounded-xl bg-subtle border border-hairline text-xs">
                      <label className="flex items-center gap-2.5 cursor-pointer font-semibold text-ink">
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={() => {
                            const next = enabled
                              ? list.filter((x) => x !== opt.id)
                              : [...list, opt.id];
                            if (next.length === 0) return;
                            setSettings({
                              ...settings,
                              enabled_delivery_methods: next,
                              default_delivery_method: next.includes(settings.default_delivery_method)
                                ? settings.default_delivery_method
                                : next[0]
                            });
                          }}
                          className="accent-red-600 rounded"
                        />
                        <span>{opt.label}</span>
                      </label>
                      {enabled && (
                        <button
                          type="button"
                          onClick={() => setSettings({ ...settings, default_delivery_method: opt.id })}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors ${
                            settings.default_delivery_method === opt.id
                              ? 'bg-red-primary text-white'
                              : 'bg-white border border-hairline text-secondary hover:text-ink'
                          }`}
                        >
                          {settings.default_delivery_method === opt.id ? 'Default' : 'Set Default'}
                        </button>
                      )}
                    </div>
                  );
                })}

                <div className="flex items-center justify-between gap-3 pt-1">
                  <label className="text-xs font-semibold text-secondary">Default Company Shipping Fee (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={settings.default_shipping_fee ?? 450}
                    onChange={(e) => setSettings({ ...settings, default_shipping_fee: Number(e.target.value) || 0 })}
                    className="w-28 px-3 py-1.5 rounded-xl bg-subtle border border-hairline text-ink font-mono text-xs text-right"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Sitewide Announcement Banner */}
          <div className="bg-white p-6 rounded-2xl border border-hairline space-y-4 shadow-clean-sm">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <span className="text-sm font-display font-bold text-ink flex items-center gap-2">
                <Bell className="w-4 h-4 text-red-primary" />
                <span>Sitewide Broadcast Notice Banner</span>
              </span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.banner_enabled === 1}
                  onChange={(e) => setSettings({ ...settings, banner_enabled: e.target.checked ? 1 : 0 })}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-hairline peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-hairline after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-red-primary"></div>
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold text-secondary mb-1.5">Banner Announcement Text</label>
              <input
                type="text"
                value={settings.banner_announcement}
                onChange={(e) => setSettings({ ...settings, banner_announcement: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-ink text-xs font-sans focus:outline-none focus:border-red-primary"
              />
              <span className="text-[11px] text-muted mt-1 block">
                Displayed at the top of the public marketplace when enabled.
              </span>
            </div>
          </div>

          {/* Section 3: Banned Buyers */}
          <div className="bg-white p-6 rounded-2xl border border-hairline space-y-4 shadow-clean-sm">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <span className="text-sm font-display font-bold text-ink flex items-center gap-2">
                <UserX className="w-4 h-4 text-amber-600" />
                <span>Banned Buyers &amp; Blacklist Controls</span>
              </span>
              <span className="text-xs text-secondary font-medium">
                {settings.banned_buyers?.length || 0} Blocked
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                placeholder="Enter User ID, Email, or identifier to block..."
                value={newBannedInput}
                onChange={(e) => setNewBannedInput(e.target.value)}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-ink text-xs font-sans placeholder-muted focus:outline-none focus:border-red-primary"
              />
              <button
                type="button"
                onClick={addBannedBuyer}
                className="px-4 py-2.5 rounded-xl bg-subtle hover:bg-zinc-200 border border-hairline text-ink text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Block Buyer</span>
              </button>
            </div>

            <div className="space-y-1.5">
              {settings.banned_buyers?.map((bannedId) => (
                <div
                  key={bannedId}
                  className="flex items-center justify-between p-3 rounded-xl bg-subtle border border-hairline text-xs"
                >
                  <span className="text-ink font-mono font-medium">{bannedId}</span>
                  <button
                    type="button"
                    onClick={() => removeBannedBuyer(bannedId)}
                    className="text-secondary hover:text-red-primary p-1 rounded transition-colors"
                    title="Remove from blacklist"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Section 4: Gemini AI Spec & Variant Generator Config */}
          <div className="bg-white p-6 rounded-2xl border border-hairline space-y-4 shadow-clean-sm">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <span className="text-sm font-display font-bold text-ink flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-red-primary" />
                <span>Gemini AI Product Auto-Fill &amp; Variant Engine</span>
              </span>
              <span
                className={`text-[11px] font-mono px-2 py-0.5 rounded-md border font-bold ${
                  settings.gemini_api_key_configured
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                {settings.gemini_api_key_configured ? `KEY ACTIVE (${settings.gemini_api_key_masked})` : 'KEY NOT SET'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-secondary mb-1.5">
                  Gemini API Key {settings.gemini_api_key_configured ? '(Leave blank to keep existing key)' : ''}
                </label>
                <input
                  type="password"
                  value={geminiKeyInput}
                  onChange={(e) => setGeminiKeyInput(e.target.value)}
                  placeholder={settings.gemini_api_key_configured ? settings.gemini_api_key_masked : 'Paste AIza... Gemini API key'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-ink font-mono text-xs focus:outline-none focus:border-red-primary focus:bg-white"
                />
                <span className="text-[11px] text-muted mt-1 block">
                  Powers instant variant discovery, hardware specs, and fresh retail box contents inside Product Studio.
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-secondary mb-1.5">Gemini Model</label>
                <select
                  value={settings.gemini_model || 'gemini-2.5-flash'}
                  onChange={(e) => setSettings({ ...settings, gemini_model: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-ink font-mono text-xs"
                >
                  <option value="gemini-2.5-flash">gemini-2.5-flash (Recommended • Fast)</option>
                  <option value="gemini-2.5-pro">gemini-2.5-pro (Higher Accuracy)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Save & Reset */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4">
            <button
              type="button"
              onClick={resetDemoData}
              className="px-4 py-2.5 rounded-xl bg-subtle hover:bg-red-light border border-hairline hover:border-red-border text-secondary hover:text-red-primary text-xs font-semibold transition-colors flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4 text-red-primary" />
              <span>Reset Factory Demo Database</span>
            </button>

            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto px-6 py-2.5 rounded-xl btn-red text-white font-semibold text-xs shadow-clean-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving System Config...' : 'Save Configuration'}</span>
            </button>
          </div>

        </form>
      )}

      {/* TAB 2: MEDIA STORAGE & RECYCLE BIN */}
      {activeTab === 'MEDIA_RECYCLE_BIN' && (
        <div className="space-y-6 animate-in fade-in">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-hairline shadow-clean-sm">
              <span className="text-[10px] uppercase font-mono text-muted block">Active WebP Gallery Storage</span>
              <span className="text-2xl font-display font-extrabold text-ink mt-1 block">
                {formatBytes(recycleBin.active_bytes)}
              </span>
              <span className="text-xs text-secondary">{recycleBin.active_count} optimized assets</span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-hairline shadow-clean-sm">
              <span className="text-[10px] uppercase font-mono text-muted block">Recycle Bin Footprint</span>
              <span className="text-2xl font-display font-extrabold text-amber-700 mt-1 block">
                {formatBytes(recycleBin.trash_bytes)}
              </span>
              <span className="text-xs text-secondary">{recycleBin.trash_count} recoverable files</span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-hairline shadow-clean-sm flex flex-col justify-between gap-2">
              <div>
                <span className="text-[10px] uppercase font-mono text-muted block">Storage Adapter</span>
                <span className="text-xs font-bold text-ink">Local Disk (S3 / GCS / OCI Ready)</span>
              </div>
              <button
                type="button"
                disabled={recycleBin.trash_count === 0}
                onClick={handleEmptyRecycleBin}
                className="btn-red px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center justify-center gap-1.5 disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Empty Recycle Bin ({formatBytes(recycleBin.trash_bytes)})</span>
              </button>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-hairline shadow-clean-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <span className="text-sm font-display font-bold text-ink flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-red-primary" />
                <span>Trashed Product Photos (Recycle Bin)</span>
              </span>
              <button
                type="button"
                onClick={loadRecycleBin}
                className="px-3 py-1.5 rounded-lg bg-subtle border border-hairline text-xs font-semibold text-secondary hover:text-ink flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${recycleLoading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            {recycleBin.items.length === 0 ? (
              <div className="py-12 text-center text-xs text-muted">
                Recycle Bin is empty. Deleted or replaced WebP product photos are staged here safely before permanent purge.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {recycleBin.items.map((asset) => (
                  <div key={asset.id} className="p-3 rounded-xl bg-subtle border border-hairline flex flex-col gap-2.5">
                    <div className="h-32 rounded-lg bg-white border border-hairline overflow-hidden flex items-center justify-center">
                      <img
                        src={asset.preview_url || asset.url}
                        alt={asset.original_name || asset.id}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="text-xs min-w-0">
                      <div className="font-bold text-ink truncate">{asset.original_name || asset.id}</div>
                      <div className="text-[11px] font-mono text-muted flex justify-between mt-0.5">
                        <span>{formatBytes(asset.size_bytes)}</span>
                        <span>{asset.item_id || 'staging'}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleRestoreMedia(asset.id)}
                        className="flex-1 py-1.5 rounded-lg bg-white border border-hairline hover:border-emerald-400 text-emerald-700 text-xs font-semibold"
                      >
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePurgeMedia(asset.id)}
                        className="flex-1 py-1.5 rounded-lg bg-red-50 border border-red-200 hover:bg-red-100 text-red-700 text-xs font-semibold"
                      >
                        Delete Forever
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: ADMIN MANAGEMENT & APPROVALS */}
      {activeTab === 'ADMIN_MANAGEMENT' && (
        <div className="space-y-6 animate-in fade-in">
          
          {/* Card 1: Generate Admin Invite Link */}
          <div className="bg-white p-6 rounded-2xl border border-hairline shadow-clean-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <span className="text-sm font-display font-bold text-ink flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-red-primary" />
                <span>Super Admin Onboarding Invite Generator</span>
              </span>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-red-light border border-red-border text-red-primary font-bold">
                SUPER ADMIN RESTRICTED
              </span>
            </div>

            <p className="text-xs text-secondary leading-relaxed">
              Create a cryptographic invite token to onboard trusted staff or partner admins. Once the candidate registers, they will appear in the pending approval queue below where the Super Admin grants tailored operational permissions.
            </p>

            <form onSubmit={handleGenerateInvite} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Candidate Email or Phone (e.g. staff@highontek.com)"
                value={inviteContact}
                onChange={(e) => setInviteContact(e.target.value)}
                className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-ink text-xs focus:outline-none focus:border-red-primary"
                required
              />
              <div className="flex gap-2">
                <select
                  value={inviteChannel}
                  onChange={(e) => setInviteChannel(e.target.value)}
                  className="px-3 py-2.5 rounded-xl bg-subtle border border-hairline text-ink text-xs focus:outline-none focus:border-red-primary"
                >
                  <option value="email">Email</option>
                  <option value="sms">SMS</option>
                  <option value="whatsapp">WhatsApp</option>
                </select>
                <button
                  type="submit"
                  disabled={inviteLoading}
                  className="flex-1 btn-red px-4 py-2.5 rounded-xl font-bold text-white text-xs shadow-clean-sm flex items-center justify-center gap-1.5 transition-all disabled:opacity-50"
                >
                  {inviteLoading ? 'Generating...' : 'Generate Invite'}
                </button>
              </div>
            </form>

            {generatedInvite && (
              <div className="p-4 rounded-xl bg-emerald-bg border border-emerald-border space-y-2 text-xs animate-in fade-in">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-text flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Invite Link Dispatched</span>
                  </span>
                  <span className="text-[11px] text-emerald-text font-mono">
                    Expires: {new Date(generatedInvite.expiresAt).toLocaleTimeString()}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={`${window.location.origin}/admin/register?token=${generatedInvite.token}`}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-white border border-emerald-border text-ink font-mono text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(`${window.location.origin}/admin/register?token=${generatedInvite.token}`);
                      setInviteCopied(true);
                      setTimeout(() => setInviteCopied(false), 2500);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white border border-emerald-border hover:bg-emerald-50 text-emerald-text font-bold text-xs flex items-center gap-1"
                  >
                    {inviteCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{inviteCopied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Card 2: Pending Admin Applications Queue */}
          <div className="bg-white p-6 rounded-2xl border border-hairline shadow-clean-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <span className="text-sm font-display font-bold text-ink flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-600" />
                <span>Pending Admin Account Clearance Queue</span>
              </span>
              <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                {pendingAdmins.length} Awaiting Authorization
              </span>
            </div>

            {pendingAdmins.length === 0 ? (
              <p className="text-xs text-muted py-3 text-center">
                No candidate admin accounts currently awaiting clearance.
              </p>
            ) : (
              <div className="space-y-3">
                {pendingAdmins.map((cand) => {
                  const perms = candidatePermissions[cand.id] || [];
                  return (
                    <div key={cand.id} className="p-4 rounded-xl border border-hairline bg-subtle space-y-3 text-xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-ink text-sm">{cand.name}</div>
                          <div className="text-secondary font-mono text-[11px]">{cand.email} • {cand.phone || 'No phone'}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleRejectAdmin(cand.id)}
                            className="px-3 py-1.5 rounded-lg border border-hairline bg-white hover:bg-red-50 hover:text-red-primary text-secondary font-semibold transition-colors"
                          >
                            Decline
                          </button>
                          <button
                            type="button"
                            onClick={() => handleApproveAdmin(cand.id)}
                            className="btn-red px-4 py-1.5 rounded-lg text-white font-bold shadow-clean-sm flex items-center gap-1"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Authorize &amp; Activate</span>
                          </button>
                        </div>
                      </div>

                      {/* Custom Granular Permissions Toggles */}
                      <div className="pt-2 border-t border-hairline">
                        <span className="text-[11px] font-bold text-ink block mb-1.5">
                          Grant Custom Permissions (RBAC):
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <label className="flex items-center gap-1.5 text-[11px] text-secondary cursor-pointer">
                            <input
                              type="checkbox"
                              checked={perms.includes('INVENTORY_READ')}
                              onChange={() => toggleCandidatePerm(cand.id, 'INVENTORY_READ')}
                              className="rounded text-red-primary focus:ring-0"
                            />
                            <span>View Inventory</span>
                          </label>
                          <label className="flex items-center gap-1.5 text-[11px] text-secondary cursor-pointer">
                            <input
                              type="checkbox"
                              checked={perms.includes('INVENTORY_WRITE')}
                              onChange={() => toggleCandidatePerm(cand.id, 'INVENTORY_WRITE')}
                              className="rounded text-red-primary focus:ring-0"
                            />
                            <span>Manage/Edit Stock</span>
                          </label>
                          <label className="flex items-center gap-1.5 text-[11px] text-secondary cursor-pointer">
                            <input
                              type="checkbox"
                              checked={perms.includes('NEGOTIATION_MANAGE')}
                              onChange={() => toggleCandidatePerm(cand.id, 'NEGOTIATION_MANAGE')}
                              className="rounded text-red-primary focus:ring-0"
                            />
                            <span>Manage Deals/Chat</span>
                          </label>
                          <label className="flex items-center gap-1.5 text-[11px] text-secondary cursor-pointer">
                            <input
                              type="checkbox"
                              checked={perms.includes('ORDERS_VIEW')}
                              onChange={() => toggleCandidatePerm(cand.id, 'ORDERS_VIEW')}
                              className="rounded text-red-primary focus:ring-0"
                            />
                            <span>Ledger/Escrow View</span>
                          </label>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Card 3: User Account Deletion Requests */}
          <div className="bg-white p-6 rounded-2xl border border-hairline shadow-clean-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <span className="text-sm font-display font-bold text-ink flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-red-primary" />
                <span>Buyer Account Deletion Clearance (Immutable Audit Safeguard)</span>
              </span>
              <span className="text-xs font-bold text-red-700 bg-red-50 px-2.5 py-0.5 rounded-full border border-red-200">
                {deletionRequests.length} Pending Approval
              </span>
            </div>

            <p className="text-xs text-secondary leading-relaxed">
              When approved, the user's name, phone, and passwords will be scrubbed and replaced with anonymous tokens. Their past orders, chat transcripts, and UPI escrow logs remain intact to satisfy business auditing and prevent transaction fraud.
            </p>

            {deletionRequests.length === 0 ? (
              <p className="text-xs text-muted py-3 text-center">
                No user accounts currently requesting deletion.
              </p>
            ) : (
              <div className="space-y-3">
                {deletionRequests.map((req) => (
                  <div key={req.id} className="p-4 rounded-xl border border-red-200 bg-red-50/40 space-y-2 text-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-ink text-sm">{req.name} ({req.id})</div>
                        <div className="text-secondary font-mono text-[11px]">{req.email} • {req.phone || 'No phone'}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleRejectDeletion(req.id)}
                          className="px-3 py-1.5 rounded-lg border border-hairline bg-white hover:bg-slate-50 text-secondary font-semibold"
                        >
                          Decline Request
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApproveDeletion(req.id)}
                          className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold shadow-clean-sm flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Approve &amp; Scrub PII</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Card 4: Active Admin Roster */}
          <div className="bg-white p-6 rounded-2xl border border-hairline shadow-clean-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-hairline">
              <span className="text-sm font-display font-bold text-ink flex items-center gap-2">
                <Users className="w-4 h-4 text-ink" />
                <span>Active Administrator Roster &amp; RBAC Roles</span>
              </span>
              <span className="text-xs text-secondary font-medium">
                {activeAdmins.length} Active Staff
              </span>
            </div>

            <div className="space-y-2">
              {activeAdmins.map((adm) => (
                <div key={adm.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-xl bg-subtle border border-hairline text-xs gap-2">
                  <div>
                    <div className="font-bold text-ink flex items-center gap-2">
                      <span>{adm.name}</span>
                      {adm.isSuperAdmin && (
                        <span className="px-2 py-0.2 rounded-full text-[9px] font-extrabold bg-red-primary text-white">
                          SUPER ADMIN
                        </span>
                      )}
                    </div>
                    <div className="text-muted font-mono text-[11px]">{adm.email}</div>
                  </div>

                  <div className="flex flex-wrap gap-1 items-center">
                    {(adm.permissions || 'ALL').split(',').map((p) => (
                      <span key={p} className="px-2 py-0.5 rounded-md bg-white border border-hairline text-[10px] font-mono font-semibold text-secondary">
                        {p}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      )}

    </div>
  );
}
