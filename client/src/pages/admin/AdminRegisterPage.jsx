import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { 
  ShieldCheck, 
  KeyRound, 
  Lock, 
  Mail, 
  User, 
  Phone, 
  ArrowRight, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  ShieldAlert 
} from 'lucide-react';
import { sound } from '../../utils/audio';

export default function AdminRegisterPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { registerAdminWithInvite } = useAuth();

  const [inviteToken, setInviteToken] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [registeredPending, setRegisteredPending] = useState(false);

  useEffect(() => {
    const tokenFromUrl = searchParams.get('token');
    if (tokenFromUrl) {
      setInviteToken(tokenFromUrl);
    }
  }, [searchParams]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!inviteToken.trim()) {
      setError('An official Super Admin invite token is required.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    sound.playMechanicalClick();

    try {
      await registerAdminWithInvite({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        phone: phone.trim(),
        inviteToken: inviteToken.trim()
      });

      setRegisteredPending(true);
      sound.playNotification();
    } catch (err) {
      setError(err.message || 'Registration failed. The invite link may be expired or already used.');
    } finally {
      setLoading(false);
    }
  };

  if (registeredPending) {
    return (
      <main className="min-h-screen bg-canvas flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl border border-hairline shadow-clean-xl p-8 text-center animate-in fade-in zoom-in-95">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto mb-4">
            <Clock className="w-8 h-8 animate-pulse" />
          </div>
          <h1 className="text-xl font-display font-bold text-ink mb-2">
            Admin Clearance Pending Approval
          </h1>
          <p className="text-secondary text-xs leading-relaxed mb-6">
            Your administrative credentials have been successfully registered for <span className="font-semibold text-ink">{email}</span>.
            In compliance with HighOnTek security protocol, your account is queued in <span className="font-semibold text-amber-700">PENDING_APPROVAL</span> status until the Super Admin clears your custom RBAC permissions.
          </p>
          <div className="p-3.5 rounded-xl bg-subtle border border-hairline text-[11px] text-muted mb-6 text-left">
            <div className="flex items-center gap-2 font-semibold text-ink mb-1">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Authorization Notice:</span>
            </div>
            You will receive a notification via email and SMS once the main admin authorizes your account.
          </div>
          <Link
            to="/"
            className="btn-red w-full py-2.5 rounded-xl text-xs font-bold text-white shadow-clean-sm inline-block"
          >
            Return to HighOnTek Storefront
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-canvas flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-3xl border border-hairline shadow-clean-xl p-8 animate-in fade-in zoom-in-95">
        <div className="flex items-center gap-3 mb-6 pb-4 border-b border-hairline">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-red-600 to-red-500 text-white flex items-center justify-center font-bold text-sm shadow-clean-sm">
            HQ
          </div>
          <div>
            <h1 className="text-lg font-display font-bold text-ink">
              Staff & Admin Onboarding
            </h1>
            <p className="text-xs text-muted">
              HighOnTek Operational Access Protocol
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-light border border-red-border text-red-hover text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="block text-secondary font-semibold mb-1">Super Admin Invite Token</label>
            <div className="relative">
              <input
                type="text"
                placeholder="e.g. adm_inv_..."
                value={inviteToken}
                onChange={(e) => setInviteToken(e.target.value)}
                className="w-full px-3 py-2 pl-9 rounded-xl bg-subtle border border-hairline font-mono text-ink text-xs focus:outline-none focus:bg-white focus:border-red-primary"
                required
              />
              <KeyRound className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          <div>
            <label className="block text-secondary font-semibold mb-1">Full Name</label>
            <div className="relative">
              <input
                type="text"
                placeholder="Aman Sharma"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 pl-9 rounded-xl bg-subtle border border-hairline text-ink focus:outline-none focus:bg-white focus:border-red-primary"
                required
              />
              <User className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          <div>
            <label className="block text-secondary font-semibold mb-1">Official Email Address</label>
            <div className="relative">
              <input
                type="email"
                placeholder="staff@highontek.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 pl-9 rounded-xl bg-subtle border border-hairline text-ink focus:outline-none focus:bg-white focus:border-red-primary"
                required
              />
              <Mail className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          <div>
            <label className="block text-secondary font-semibold mb-1">Mobile Contact (WhatsApp / SMS)</label>
            <div className="relative">
              <input
                type="tel"
                placeholder="9876543210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 pl-9 rounded-xl bg-subtle border border-hairline text-ink focus:outline-none focus:bg-white focus:border-red-primary"
                maxLength={10}
                required
              />
              <Phone className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          <div>
            <label className="block text-secondary font-semibold mb-1">Create Password</label>
            <div className="relative">
              <input
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 pl-9 rounded-xl bg-subtle border border-hairline text-ink focus:outline-none focus:bg-white focus:border-red-primary"
                required
              />
              <Lock className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          <div>
            <label className="block text-secondary font-semibold mb-1">Confirm Password</label>
            <div className="relative">
              <input
                type="password"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3 py-2 pl-9 rounded-xl bg-subtle border border-hairline text-ink focus:outline-none focus:bg-white focus:border-red-primary"
                required
              />
              <Lock className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-red w-full py-2.5 rounded-xl font-bold text-white shadow-clean-sm flex items-center justify-center gap-1.5 transition-all mt-4 disabled:opacity-50"
          >
            {loading ? 'Submitting Application...' : (
              <>
                <span>Submit Clearance Application</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-5 text-center">
          <Link to="/" className="text-xs text-secondary hover:text-ink font-medium">
            ← Return to Storefront
          </Link>
        </div>
      </div>
    </main>
  );
}
