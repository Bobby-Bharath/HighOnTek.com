import React, { useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Lock, Eye, EyeOff, CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const navigate = useNavigate();
  const { resetPassword, openAuthModal } = useAuth();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!token) {
      setError('Missing or invalid password reset token in URL.');
      return;
    }

    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await resetPassword(token, newPassword);
      setSuccess(true);
    } catch (err) {
      setError(err.message || 'Failed to reset password. Token may have expired.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] bg-canvas text-ink flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-hairline shadow-clean-xl p-6 sm:p-8 relative overflow-hidden">
        <div className="relative z-10 space-y-6">
          
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-red-600 to-red-500 text-white flex items-center justify-center font-extrabold text-sm shadow-clean-sm">
              HT
            </div>
            <div>
              <div className="font-display font-extrabold text-ink text-lg tracking-tight">
                High<span className="text-red-primary">on</span>Tek
              </div>
              <div className="text-[10px] font-mono text-muted uppercase">
                Password Recovery Gateway
              </div>
            </div>
          </div>

          <div>
            <h1 className="text-xl font-display font-bold text-ink">
              Set New Password
            </h1>
            <p className="text-xs text-secondary mt-1">
              Create a new secure password for your HighOnTek account.
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-light border border-red-border text-red-hover text-xs flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-bg border border-emerald-border text-emerald-text text-xs flex items-center space-x-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>Password successfully reset! Your session credentials have been updated securely.</span>
              </div>
              <button
                onClick={() => {
                  navigate('/');
                  openAuthModal('LOGIN');
                }}
                className="btn-red w-full py-3 rounded-xl text-white font-display font-bold text-xs shadow-clean-sm flex items-center justify-center space-x-2"
              >
                <span>Sign In with New Password</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-secondary font-semibold mb-1.5">New Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-subtle border border-hairline text-ink focus:outline-none focus:bg-white focus:border-red-primary"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-secondary font-semibold mb-1.5">Confirm New Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-subtle border border-hairline text-ink focus:outline-none focus:bg-white focus:border-red-primary"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-red w-full py-3 rounded-xl text-white font-display font-bold text-xs shadow-clean-sm flex items-center justify-center space-x-2 disabled:opacity-50"
              >
                <span>{loading ? 'Updating Credentials...' : 'Save & Update Password'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

        </div>
      </div>
    </div>
  );
}
