import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  isFirebaseConfigured,
  signInWithFirebaseGoogle,
  createInvisibleRecaptcha,
  sendFirebasePhoneOtp,
  confirmFirebasePhoneOtp
} from '../../utils/firebase';
import { 
  X, 
  Lock, 
  Mail, 
  User, 
  Phone, 
  ArrowRight, 
  ShieldCheck, 
  AlertCircle, 
  CheckCircle2, 
  Eye, 
  EyeOff, 
  Zap,
  Sparkles,
  KeyRound,
  RotateCcw
} from 'lucide-react';
import { sound } from '../../utils/audio';

const safePlay = (fn) => {
  try {
    if (typeof fn === 'function') fn();
  } catch {}
};

export default function AuthModal() {
  const { 
    authModalOpen, 
    closeAuthModal, 
    authModalTab, 
    setAuthModalTab, 
    login, 
    register, 
    loginWithFirebase,
    loginWithGoogle, 
    loginWithPhone, 
    sendOtp,
    verifyOtp,
    forgotPasswordOtp,
    resetPasswordOtp,
    authCapabilities,
    sessionNotice,
    clearSessionNotice
  } = useAuth();

  const navigate = useNavigate();

  // Form states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [name, setName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [city, setCity] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [firebaseConfirmResult, setFirebaseConfirmResult] = useState(null);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  useEffect(() => {
    if (resendCooldownSec <= 0) return;
    const t = setTimeout(() => setResendCooldownSec((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldownSec]);

  const formatOtpDispatchMessage = (target, res) => {
    if (res?.deliveryMode === 'SMTP') {
      return `Verification code emailed to ${target}. Valid for 10 minutes.`;
    }
    if (res?.debugCode) {
      return `Dev Console Mode (SMTP not set): OTP for ${target} is ${res.debugCode}`;
    }
    return res?.message || `Verification code dispatched to ${target}.`;
  };

  // Stepped flows:
  // signupStep: 'FORM' | 'OTP'
  const [signupStep, setSignupStep] = useState('FORM');
  // forgotStep: 'IDENTIFIER' | 'OTP_RESET'
  const [forgotStep, setForgotStep] = useState('IDENTIFIER');

  if (!authModalOpen) return null;

  // Handle Sign In
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    clearSessionNotice?.();
    setLoading(true);

    try {
      await login(email, password);
    } catch (err) {
      setError(err.message || 'Authentication failed. Please verify credentials.');
    } finally {
      setLoading(false);
    }
  };

  // Handle Signup Initiation (Dispatches OTP to email)
  const handleSignupInitiate = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      const otpRes = await sendOtp(email.trim().toLowerCase(), 'email', 'SIGNUP_VERIFY');
      setSignupStep('OTP');
      setResendCooldownSec(60);
      setSuccessMsg(formatOtpDispatchMessage(email.trim().toLowerCase(), otpRes));
      safePlay(() => sound?.playNotification?.());
    } catch (err) {
      setError(err.message || 'Failed to dispatch account verification OTP.');
    } finally {
      setLoading(false);
    }
  };

  // Handle Signup OTP Verification & Account Creation
  const handleSignupVerify = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await verifyOtp(email.trim().toLowerCase(), otpCode.trim(), 'SIGNUP_VERIFY');
      // OTP verified successfully, now create active account
      await register({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        phone: phoneNumber ? phoneNumber.trim() : null,
        city: city ? city.trim() : null
      });
      safePlay(() => sound?.playNotification?.());
    } catch (err) {
      setError(err.message || 'Invalid or expired OTP code.');
    } finally {
      setLoading(false);
    }
  };

  // Handle Forgot Password - Step 1: Send OTP
  const handleForgotSendOtp = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      const otpRes = await forgotPasswordOtp(email.trim().toLowerCase(), 'email');
      setForgotStep('OTP_RESET');
      setResendCooldownSec(60);
      setSuccessMsg(formatOtpDispatchMessage(email.trim().toLowerCase(), otpRes));
      safePlay(() => sound?.playNotification?.());
    } catch (err) {
      setError(err.message || 'Account not found or failed to dispatch recovery OTP.');
    } finally {
      setLoading(false);
    }
  };

  // Handle Forgot Password - Step 2: Verify OTP & Reset Password
  const handleForgotResetPassword = async (e) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      await resetPasswordOtp(email.trim().toLowerCase(), otpCode.trim(), newPassword);
      setSuccessMsg('Password reset successfully! Please sign in with your new password.');
      setAuthModalTab('LOGIN');
      setForgotStep('IDENTIFIER');
      setPassword(newPassword);
      setOtpCode('');
      safePlay(() => sound?.playNotification?.());
    } catch (err) {
      setError(err.message || 'Failed to reset password. Check OTP code.');
    } finally {
      setLoading(false);
    }
  };

  // Google Sign-In via Firebase Popup (ready once Firebase keys are set in .env)
  const handleGoogleSignIn = async () => {
    setError(null);
    setSuccessMsg(null);
    clearSessionNotice?.();
    if (!isFirebaseConfigured() || !authCapabilities?.firebase_enabled) {
      setError('Google Sign-In requires Firebase credentials (VITE_FIREBASE_* and FIREBASE_PROJECT_ID). Use Email/Password or Phone Dev OTP below for now.');
      return;
    }

    setLoading(true);
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      const fb = await signInWithFirebaseGoogle();
      await loginWithFirebase(fb.idToken, fb.name);
    } catch (err) {
      setError(err.message || 'Google Sign-In failed.');
    } finally {
      setLoading(false);
    }
  };

  // Phone OTP Flow (Uses Firebase Phone SMS when configured, else backend OTP verification)
  const handleSendPhoneOtp = async () => {
    if (!phoneNumber || phoneNumber.length < 10) {
      setError('Please provide a valid 10-digit mobile number.');
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      if (isFirebaseConfigured() && authCapabilities?.firebase_enabled) {
        const verifier = createInvisibleRecaptcha('firebase-recaptcha-container');
        const confirmation = await sendFirebasePhoneOtp(phoneNumber.trim(), verifier);
        setFirebaseConfirmResult(confirmation);
        setOtpSent(true);
        setResendCooldownSec(60);
        setSuccessMsg(`SMS OTP sent via Firebase to +91 ${phoneNumber}.`);
      } else {
        const otpRes = await sendOtp(phoneNumber.trim(), 'sms', 'SIGNUP_VERIFY');
        setFirebaseConfirmResult(null);
        setOtpSent(true);
        setResendCooldownSec(60);
        setSuccessMsg(formatOtpDispatchMessage(`+91 ${phoneNumber}`, otpRes));
      }
      safePlay(() => sound?.playNotification?.());
    } catch (err) {
      setError(err.message || 'Failed to send SMS OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handlePhoneVerify = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (firebaseConfirmResult) {
        const fb = await confirmFirebasePhoneOtp(firebaseConfirmResult, otpCode);
        await loginWithFirebase(fb.idToken, name || 'Verified Mobile User');
      } else {
        await loginWithPhone({ phone: phoneNumber.trim(), code: otpCode.trim(), name: name || 'Verified Mobile User' });
      }
    } catch (err) {
      setError(err.message || 'Invalid OTP code.');
    } finally {
      setLoading(false);
    }
  };

  const resetAllTabs = (tab) => {
    setAuthModalTab(tab);
    setError(null);
    setSuccessMsg(null);
    clearSessionNotice?.();
    setSignupStep('FORM');
    setForgotStep('IDENTIFIER');
    setOtpSent(false);
    setFirebaseConfirmResult(null);
    setOtpCode('');
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4">
      {/* Backdrop */}
      <div className="fixed inset-0" onClick={closeAuthModal}></div>

      {/* Dialog box */}
      <div className="relative my-auto w-full max-w-sm bg-white rounded-2xl border border-hairline shadow-clean-xl p-5 sm:p-6 overflow-hidden z-10 animate-in fade-in zoom-in-95 duration-150">
        
        {/* Top Header */}
        <div className="flex items-center justify-between pb-4 border-b border-hairline">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-red-600 to-red-500 text-white flex items-center justify-center font-bold text-xs shadow-clean-sm">
              HT
            </div>
            <div>
              <h3 className="font-bold text-sm text-ink font-display">
                {authModalTab === 'FORGOT_PASSWORD' ? 'Recover Account' : 'Sign in to HighonTek'}
              </h3>
              <p className="text-[11px] text-muted font-medium">
                1-of-1 Hardware Negotiation Access
              </p>
            </div>
          </div>

          <button
            onClick={closeAuthModal}
            className="p-1 rounded-lg border border-hairline text-secondary hover:text-ink hover:bg-subtle transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Minimal Segmented Tabs */}
        {authModalTab !== 'FORGOT_PASSWORD' && (
          <div className="flex items-center p-1 mt-4 rounded-xl bg-subtle border border-hairline text-xs font-semibold">
            <button
              onClick={() => resetAllTabs('LOGIN')}
              className={`flex-1 py-1.5 rounded-lg transition-all ${
                authModalTab === 'LOGIN' ? 'bg-white text-ink shadow-clean-sm' : 'text-secondary hover:text-ink'
              }`}
            >
              Sign In
            </button>
            <button
              onClick={() => resetAllTabs('SIGNUP')}
              className={`flex-1 py-1.5 rounded-lg transition-all ${
                authModalTab === 'SIGNUP' ? 'bg-white text-ink shadow-clean-sm' : 'text-secondary hover:text-ink'
              }`}
            >
              Register
            </button>
            <button
              onClick={() => resetAllTabs('PHONE')}
              className={`flex-1 py-1.5 rounded-lg transition-all ${
                authModalTab === 'PHONE' ? 'bg-white text-ink shadow-clean-sm' : 'text-secondary hover:text-ink'
              }`}
            >
              Phone OTP
            </button>
          </div>
        )}

        {/* Error / Session Expiry / Success Notifications */}
        {sessionNotice && (
          <div className="mt-3.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
            <span>{sessionNotice}</span>
          </div>
        )}

        {error && (
          <div className="mt-3.5 p-3 rounded-xl bg-red-light border border-red-border text-red-hover text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="mt-3.5 p-3 rounded-xl bg-emerald-bg border border-emerald-border text-emerald-text text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* TAB 1: LOGIN */}
        {authModalTab === 'LOGIN' && (
          <form onSubmit={handleLoginSubmit} className="mt-4 space-y-3 text-xs">
            <div>
              <label className="block text-secondary font-semibold mb-1">Email or Phone</label>
              <input
                type="text"
                placeholder="name@example.com or 9876543210"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-ink focus:outline-none focus:bg-white focus:border-red-primary transition-all"
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-secondary font-semibold">Password</label>
                <button
                  type="button"
                  onClick={() => {
                    setAuthModalTab('FORGOT_PASSWORD');
                    setForgotStep('IDENTIFIER');
                    setError(null);
                    setSuccessMsg(null);
                  }}
                  className="text-[11px] text-red-primary hover:underline font-semibold"
                >
                  Forgot Password?
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 pr-10 rounded-xl bg-subtle border border-hairline text-ink focus:outline-none focus:bg-white focus:border-red-primary transition-all"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-red w-full py-2.5 rounded-xl font-bold text-white shadow-clean-sm flex items-center justify-center gap-1.5 transition-all mt-4 disabled:opacity-50"
            >
              {loading ? (
                'Authenticating...'
              ) : (
                <>
                  <span>Sign In to HighonTek</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </form>
        )}

        {/* TAB 2: REGISTER (WITH OTP VERIFICATION) */}
        {authModalTab === 'SIGNUP' && signupStep === 'FORM' && (
          <form onSubmit={handleSignupInitiate} className="mt-4 space-y-3 text-xs">
            <div>
              <label className="block text-secondary font-semibold mb-1">Full Name</label>
              <input
                type="text"
                placeholder="e.g. Aman Sharma"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-ink focus:outline-none focus:bg-white focus:border-red-primary transition-all"
                required
              />
            </div>

            <div>
              <label className="block text-secondary font-semibold mb-1">Primary Email (For OTP Verification)</label>
              <input
                type="email"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-ink focus:outline-none focus:bg-white focus:border-red-primary transition-all"
                required
              />
            </div>

            <div>
              <label className="block text-secondary font-semibold mb-1">Mobile Number (Optional)</label>
              <input
                type="tel"
                placeholder="9876543210"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-ink focus:outline-none focus:bg-white focus:border-red-primary transition-all"
                maxLength={10}
              />
            </div>

            <div>
              <label className="block text-secondary font-semibold mb-1">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Min 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 pr-10 rounded-xl bg-subtle border border-hairline text-ink focus:outline-none focus:bg-white focus:border-red-primary transition-all"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-red w-full py-2.5 rounded-xl font-bold text-white shadow-clean-sm flex items-center justify-center gap-1.5 transition-all mt-4 disabled:opacity-50"
            >
              {loading ? (
                'Dispatching OTP...'
              ) : (
                <>
                  <span>Send Verification Code</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </form>
        )}

        {/* TAB 2 - STEP 2: REGISTER OTP CODE ENTRY */}
        {authModalTab === 'SIGNUP' && signupStep === 'OTP' && (
          <form onSubmit={handleSignupVerify} className="mt-4 space-y-3 text-xs">
            <div className="p-3 rounded-xl bg-subtle border border-hairline text-secondary text-center">
              <KeyRound className="w-6 h-6 text-red-primary mx-auto mb-1" />
              <p className="font-semibold text-ink">Enter Verification Code</p>
              <p className="text-[11px] text-muted mt-0.5">Dispatched to <span className="font-mono text-ink font-bold">{email}</span></p>
            </div>

            <div>
              <label className="block text-secondary font-semibold mb-1 text-center">6-Digit Code</label>
              <input
                type="text"
                placeholder="123456"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-subtle border border-hairline text-ink font-mono text-center tracking-widest text-lg font-bold focus:outline-none focus:bg-white focus:border-red-primary"
                maxLength={6}
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading || otpCode.length < 6}
              className="btn-red w-full py-2.5 rounded-xl font-bold text-white shadow-clean-sm flex items-center justify-center gap-1.5 transition-all disabled:opacity-50"
            >
              {loading ? 'Verifying...' : 'Verify & Create Account'}
            </button>

            <div className="flex items-center justify-between text-[11px] pt-1">
              <button
                type="button"
                onClick={() => setSignupStep('FORM')}
                className="text-secondary hover:text-ink font-medium"
              >
                ← Edit details
              </button>
              <button
                type="button"
                disabled={resendCooldownSec > 0 || loading}
                onClick={async () => {
                  setError(null);
                  try {
                    const otpRes = await sendOtp(email.trim().toLowerCase(), 'email', 'SIGNUP_VERIFY');
                    setResendCooldownSec(60);
                    setSuccessMsg(formatOtpDispatchMessage(email.trim().toLowerCase(), otpRes));
                  } catch (err) {
                    setError(err.message);
                  }
                }}
                className="text-red-primary hover:underline font-semibold disabled:opacity-50"
              >
                {resendCooldownSec > 0 ? `Resend in ${resendCooldownSec}s` : 'Resend Code'}
              </button>
            </div>
          </form>
        )}

        {/* TAB 3: PHONE OTP */}
        {authModalTab === 'PHONE' && (
          <div className="mt-4 space-y-3 text-xs">
            <div>
              <label className="block text-secondary font-semibold mb-1">Mobile Number (India +91)</label>
              <div className="flex gap-2">
                <input
                  type="tel"
                  placeholder="9876543210"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl bg-subtle border border-hairline text-ink focus:outline-none focus:bg-white focus:border-red-primary"
                  maxLength={10}
                />
                <button
                  type="button"
                  onClick={handleSendPhoneOtp}
                  disabled={loading || (otpSent && resendCooldownSec > 0)}
                  className="px-3 py-2 rounded-xl border border-hairline bg-white hover:border-red-border text-xs font-semibold text-secondary hover:text-red-primary transition-colors disabled:opacity-50"
                >
                  {otpSent && resendCooldownSec > 0 ? `${resendCooldownSec}s` : otpSent ? 'Resend' : 'Send OTP'}
                </button>
              </div>
              <div id="firebase-recaptcha-container" />
            </div>

            {otpSent && (
              <form onSubmit={handlePhoneVerify} className="space-y-3 pt-2">
                <div>
                  <label className="block text-secondary font-semibold mb-1">6-Digit Verification Code</label>
                  <input
                    type="text"
                    placeholder="123456"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-ink font-mono text-center tracking-widest text-sm focus:outline-none focus:bg-white focus:border-red-primary"
                    maxLength={6}
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="btn-red w-full py-2.5 rounded-xl font-bold text-white shadow-clean-sm flex items-center justify-center gap-1.5"
                >
                  {loading ? 'Verifying...' : 'Verify & Continue'}
                </button>
              </form>
            )}
          </div>
        )}

        {/* TAB 4: FORGOT PASSWORD RECOVERY */}
        {authModalTab === 'FORGOT_PASSWORD' && forgotStep === 'IDENTIFIER' && (
          <form onSubmit={handleForgotSendOtp} className="mt-4 space-y-3 text-xs">
            <div className="p-3 rounded-xl bg-subtle border border-hairline text-secondary text-xs">
              Enter your registered primary email address or phone number to receive a secure 6-digit recovery code.
            </div>

            <div>
              <label className="block text-secondary font-semibold mb-1">Registered Contact</label>
              <input
                type="text"
                placeholder="name@example.com or phone"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-ink focus:outline-none focus:bg-white focus:border-red-primary"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-red w-full py-2.5 rounded-xl font-bold text-white shadow-clean-sm disabled:opacity-50"
            >
              {loading ? 'Sending Code...' : 'Send Recovery OTP'}
            </button>

            <button
              type="button"
              onClick={() => resetAllTabs('LOGIN')}
              className="w-full text-center text-xs text-secondary hover:text-ink font-semibold"
            >
              ← Back to Sign In
            </button>
          </form>
        )}

        {/* TAB 4 - STEP 2: FORGOT PASSWORD OTP + NEW PASSWORD */}
        {authModalTab === 'FORGOT_PASSWORD' && forgotStep === 'OTP_RESET' && (
          <form onSubmit={handleForgotResetPassword} className="mt-4 space-y-3 text-xs">
            <div>
              <label className="block text-secondary font-semibold mb-1 text-center">Enter 6-Digit OTP</label>
              <input
                type="text"
                placeholder="123456"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-ink font-mono text-center tracking-widest text-sm focus:outline-none focus:bg-white focus:border-red-primary"
                maxLength={6}
                required
              />
            </div>

            <div>
              <label className="block text-secondary font-semibold mb-1">New Password</label>
              <input
                type="password"
                placeholder="Min 6 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-ink focus:outline-none focus:bg-white focus:border-red-primary"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-red w-full py-2.5 rounded-xl font-bold text-white shadow-clean-sm disabled:opacity-50"
            >
              {loading ? 'Resetting Password...' : 'Reset Password & Sign In'}
            </button>

            <button
              type="button"
              onClick={() => setForgotStep('IDENTIFIER')}
              className="w-full text-center text-xs text-secondary hover:text-ink font-medium"
            >
              ← Change contact
            </button>
          </form>
        )}

        {/* Divider & Social Login (Only on Login/Signup) */}
        {authModalTab !== 'FORGOT_PASSWORD' && (
          <>
            <div className="my-4 flex items-center gap-3">
              <div className="flex-1 h-px bg-hairline" />
              <span className="text-[10px] font-semibold text-muted uppercase">or continue with</span>
              <div className="flex-1 h-px bg-hairline" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="w-full py-2 rounded-xl bg-white border border-hairline hover:border-strong text-xs font-semibold text-secondary hover:text-ink flex items-center justify-center gap-2 transition-colors shadow-clean-sm"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
              </svg>
              Continue with Google
            </button>
          </>
        )}

        {/* Admin Desk Invite link */}
        <div className="mt-3 text-center">
          <button
            type="button"
            onClick={() => {
              closeAuthModal();
              navigate('/admin/register');
            }}
            className="text-[11px] text-muted hover:text-red-primary font-medium transition-colors"
          >
            Have an Admin Invite Link? Join Admin Desk →
          </button>
        </div>

        {/* Security badge */}
        <div className="mt-3 pt-3 border-t border-hairline text-center text-[10px] text-muted flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-text" />
          <span>Encrypted Secure Authentication • 100% Verified Access</span>
        </div>

      </div>
    </div>
  );
}
