import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { sound } from '../utils/audio';

const safePlay = (fn) => {
  try {
    if (typeof fn === 'function') fn();
  } catch {
    // Audio autoplay or missing method must never block auth flows
  }
};

function parseJwtExpMs(jwt) {
  if (!jwt || typeof jwt !== 'string') return null;
  try {
    const parts = jwt.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

const PUBLIC_AUTH_NO_REDIRECT = [
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/google',
  '/api/auth/firebase',
  '/api/auth/phone',
  '/api/auth/send-otp',
  '/api/auth/verify-otp',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/auth/forgot-password-otp',
  '/api/auth/reset-password-otp',
  '/api/auth/register-admin',
  '/api/auth/me',
  '/api/auth/session',
  '/api/auth/logout'
];

// Install global fetch auth wrapper once so every /api/* request carries JWT & catches 401 expiry
if (typeof window !== 'undefined' && !window.__hotOriginalFetch) {
  window.__hotOriginalFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const urlStr = typeof input === 'string' ? input : (input?.url || '');
    const isApiCall = urlStr.startsWith('/api/') || urlStr.includes('://localhost:8080/api/');

    if (!isApiCall) {
      return window.__hotOriginalFetch(input, init);
    }

    const storedToken = localStorage.getItem('hot_token');
    const mergedHeaders = new Headers(init.headers || (typeof input !== 'string' ? input.headers : undefined) || {});
    if (storedToken && !mergedHeaders.has('Authorization')) {
      mergedHeaders.set('Authorization', `Bearer ${storedToken}`);
    }

    const res = await window.__hotOriginalFetch(input, {
      ...init,
      headers: mergedHeaders,
      credentials: init.credentials || 'include'
    });

    const isExcluded = PUBLIC_AUTH_NO_REDIRECT.some((p) => urlStr.includes(p));
    if (res.status === 401 && storedToken && !isExcluded) {
      window.dispatchEvent(new CustomEvent('hot:session-expired', {
        detail: { reason: 'Your authentication session expired. Please sign in again.' }
      }));
    }

    return res;
  };
}

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('hot_token') || null);
  const [sessionExpiresAt, setSessionExpiresAt] = useState(() => parseJwtExpMs(localStorage.getItem('hot_token')));
  const [idleTimeoutMs, setIdleTimeoutMs] = useState(1800000); // 30 mins default, synced from server
  const [authCapabilities, setAuthCapabilities] = useState({
    firebase_enabled: false,
    smtp_configured: false,
    otp_dev_fallback: true
  });
  const [sessionWarningSec, setSessionWarningSec] = useState(null);
  const [sessionNotice, setSessionNotice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState('LOGIN'); // 'LOGIN', 'SIGNUP', 'PHONE', 'FORGOT_PASSWORD'
  const lastActivityRef = useRef(Date.now());
  const lastTouchRef = useRef(0);

  const establishSession = useCallback((data) => {
    setToken(data.token);
    localStorage.setItem('hot_token', data.token);
    setCurrentUser(data.user);
    const expMs = data.expires_at || parseJwtExpMs(data.token);
    setSessionExpiresAt(expMs);
    if (data.idle_timeout_ms) setIdleTimeoutMs(data.idle_timeout_ms);
    lastActivityRef.current = Date.now();
    setSessionWarningSec(null);
    setSessionNotice(null);
    setAuthModalOpen(false);
  }, []);

  const performAutoLogout = useCallback(async (reason = 'Your session has expired. Please sign in again.') => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {}
    setToken(null);
    setCurrentUser(null);
    setSessionExpiresAt(null);
    setSessionWarningSec(null);
    localStorage.removeItem('hot_token');
    setSessionNotice(reason);
    setAuthModalTab('LOGIN');
    setAuthModalOpen(true);
  }, []);

  // Fetch current user & server session limits on boot / token change
  const fetchCurrentUser = useCallback(async (authToken) => {
    const activeToken = authToken || token;
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (activeToken) {
        headers['Authorization'] = `Bearer ${activeToken}`;
      }

      const res = await fetch('/api/auth/session', { headers });
      if (res.ok) {
        const data = await res.json();
        setAuthCapabilities({
          firebase_enabled: Boolean(data.firebase_enabled),
          smtp_configured: Boolean(data.smtp_configured),
          otp_dev_fallback: data.otp_dev_fallback !== false
        });
        if (data.idle_timeout_ms) setIdleTimeoutMs(data.idle_timeout_ms);

        if (data.authenticated && data.user) {
          setCurrentUser(data.user);
          setSessionExpiresAt(data.expires_at || parseJwtExpMs(activeToken));
          return data.user;
        } else {
          if (activeToken) {
            localStorage.removeItem('hot_token');
            setToken(null);
            setSessionExpiresAt(null);
          }
          setCurrentUser(null);
          return null;
        }
      }
      setCurrentUser(null);
      return null;
    } catch (err) {
      console.error('Failed to verify user session:', err);
      setCurrentUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchCurrentUser();
  }, [fetchCurrentUser]);

  // Listen for 401 auto-logout events from global fetch interceptor
  useEffect(() => {
    const onExpired = (ev) => {
      performAutoLogout(ev?.detail?.reason || 'Session expired. Please sign in again.');
    };
    window.addEventListener('hot:session-expired', onExpired);
    return () => window.removeEventListener('hot:session-expired', onExpired);
  }, [performAutoLogout]);

  // Track activity + enforce absolute JWT expiry & idle auto-logout
  useEffect(() => {
    if (!currentUser || !token) return;

    const recordActivity = () => {
      const now = Date.now();
      if (now - lastTouchRef.current > 5000) {
        lastTouchRef.current = now;
        lastActivityRef.current = now;
        setSessionWarningSec(null);
      }
    };

    const events = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((evt) => window.addEventListener(evt, recordActivity, { passive: true }));
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        checkExpiry();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    const checkExpiry = () => {
      const now = Date.now();
      const tokenLeftMs = sessionExpiresAt ? (sessionExpiresAt - now) : Infinity;
      const idleLeftMs = idleTimeoutMs ? ((lastActivityRef.current + idleTimeoutMs) - now) : Infinity;
      const minLeftMs = Math.min(tokenLeftMs, idleLeftMs);

      if (minLeftMs <= 0) {
        const msg = tokenLeftMs <= 0
          ? 'Your login token has expired. You have been signed out automatically.'
          : 'You were signed out automatically after a period of inactivity.';
        performAutoLogout(msg);
      } else if (minLeftMs <= 60_000) {
        setSessionWarningSec(Math.max(1, Math.ceil(minLeftMs / 1000)));
      } else {
        setSessionWarningSec(null);
      }
    };

    const intervalId = setInterval(checkExpiry, 5000);
    return () => {
      clearInterval(intervalId);
      events.forEach((evt) => window.removeEventListener(evt, recordActivity));
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [currentUser, token, sessionExpiresAt, idleTimeoutMs, performAutoLogout]);

  // Login with Email or Phone + Password
  const login = async (identifier, password) => {
    safePlay(() => sound?.playMechanicalClick?.());
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Invalid credentials.');
    }

    const data = await res.json();
    establishSession(data);
    safePlay(() => sound?.playNotification?.());
    return data;
  };

  // Register new account
  const register = async ({ name, email, password, phone, city }) => {
    safePlay(() => sound?.playMechanicalClick?.());
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password, phone, city })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Registration failed.');
    }

    const data = await res.json();
    establishSession(data);
    safePlay(() => sound?.playNotification?.());
    return data;
  };

  // Firebase Auth Exchange (Google Popup or Phone SMS OTP Firebase ID Token)
  const loginWithFirebase = async (idToken, name = '') => {
    safePlay(() => sound?.playMechanicalClick?.());
    const res = await fetch('/api/auth/firebase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken, name })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Firebase authentication failed.');
    }

    const data = await res.json();
    establishSession(data);
    safePlay(() => sound?.playNotification?.());
    return data;
  };

  // Google Sign-In
  const loginWithGoogle = async (googleUser) => {
    if (googleUser?.idToken && !googleUser.idToken.startsWith('mock_google_id_token_')) {
      return await loginWithFirebase(googleUser.idToken, googleUser.name);
    }
    safePlay(() => sound?.playMechanicalClick?.());
    const res = await fetch('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(googleUser)
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Google authentication failed.');
    }

    const data = await res.json();
    establishSession(data);
    safePlay(() => sound?.playNotification?.());
    return data;
  };

  // Phone OTP Sign-In (DB OTP fallback when Firebase credentials are not configured yet)
  const loginWithPhone = async ({ phone, code, name }) => {
    safePlay(() => sound?.playMechanicalClick?.());
    const res = await fetch('/api/auth/phone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, code, name })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Phone verification failed.');
    }

    const data = await res.json();
    establishSession(data);
    safePlay(() => sound?.playNotification?.());
    return data;
  };

  // Request Password Reset Token
  const forgotPassword = async (email) => {
    safePlay(() => sound?.playMechanicalClick?.());
    const res = await fetch('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });

    const data = await res.json();
    return data.message || 'Password reset instructions dispatched.';
  };

  // Execute Password Reset
  const resetPassword = async (tokenParam, newPassword) => {
    safePlay(() => sound?.playMechanicalClick?.());
    const res = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: tokenParam, newPassword })
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.message || 'Failed to reset password.');
    }

    const data = await res.json();
    safePlay(() => sound?.playNotification?.());
    return data.message;
  };

  // Update User Profile
  const updateUserProfile = async (updates) => {
    safePlay(() => sound?.playMechanicalClick?.());
    if (!currentUser?.id) throw new Error('User not authenticated');
    const res = await fetch(`/api/users/${currentUser.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      body: JSON.stringify(updates)
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to update user profile.');
    }

    const updated = await res.json();
    setCurrentUser(updated);
    safePlay(() => sound?.playNotification?.());
    return updated;
  };

  // OTP & Identity Management APIs
  const sendOtp = async (contact, channel = 'email', type = 'SIGNUP_VERIFY') => {
    const res = await fetch('/api/auth/send-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contact, channel, type })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to dispatch verification code.');
    }
    return await res.json();
  };

  const verifyOtp = async (contact, code, type = 'SIGNUP_VERIFY') => {
    const res = await fetch('/api/auth/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contact, code, type })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Invalid or expired OTP code.');
    }
    return await res.json();
  };

  const forgotPasswordOtp = async (targetContact, channel = 'email') => {
    const res = await fetch('/api/auth/forgot-password-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetContact, channel })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to request password reset code.');
    }
    return await res.json();
  };

  const resetPasswordOtp = async (targetContact, otp, newPassword) => {
    const res = await fetch('/api/auth/reset-password-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetContact, otp, newPassword })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to reset password.');
    }
    return await res.json();
  };

  const requestContactChange = async (newContact, channel = 'email') => {
    const res = await fetch('/api/auth/change-contact/request', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ userId: currentUser?.id, newContact, channel })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to initiate contact change.');
    }
    return await res.json();
  };

  const confirmContactChange = async (newContact, otp) => {
    const res = await fetch('/api/auth/change-contact/confirm', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ userId: currentUser?.id, newContact, otp })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to confirm contact update.');
    }
    const data = await res.json();
    if (data.user) setCurrentUser(data.user);
    return data;
  };

  const requestAccountDeletion = async (reason) => {
    const res = await fetch('/api/auth/delete-account-request', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ userId: currentUser?.id, reason })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to submit deletion request.');
    }
    const data = await res.json();
    if (data.user) setCurrentUser(data.user);
    return data;
  };

  const generateAdminInvite = async (targetContact, channel = 'email') => {
    const res = await fetch('/api/auth/admin-invite', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ targetContact, channel })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Failed to generate admin invite link.');
    }
    return await res.json();
  };

  const registerAdminWithInvite = async ({ name, email, password, phone, inviteToken }) => {
    const res = await fetch('/api/auth/register-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password, phone, inviteToken })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Admin registration failed.');
    }
    return await res.json();
  };

  // Logout
  const logout = async () => {
    safePlay(() => sound?.playMechanicalClick?.());
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (e) {
      // ignore
    }
    setToken(null);
    setCurrentUser(null);
    setSessionExpiresAt(null);
    setSessionWarningSec(null);
    localStorage.removeItem('hot_token');
  };

  const openAuthModal = (tab = 'LOGIN') => {
    safePlay(() => sound?.playMechanicalClick?.());
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  };

  const closeAuthModal = () => {
    setAuthModalOpen(false);
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        setCurrentUser,
        token,
        sessionExpiresAt,
        idleTimeoutMs,
        authCapabilities,
        sessionNotice,
        clearSessionNotice: () => setSessionNotice(null),
        loading,
        isAuthenticated: !!currentUser,
        isAdmin: currentUser?.role === 'ADMIN',
        authModalOpen,
        authModalTab,
        setAuthModalTab,
        openAuthModal,
        closeAuthModal,
        login,
        register,
        loginWithFirebase,
        loginWithGoogle,
        loginWithPhone,
        forgotPassword,
        resetPassword,
        updateUserProfile,
        sendOtp,
        verifyOtp,
        forgotPasswordOtp,
        resetPasswordOtp,
        requestContactChange,
        confirmContactChange,
        requestAccountDeletion,
        generateAdminInvite,
        registerAdminWithInvite,
        logout,
        fetchCurrentUser
      }}
    >
      {children}

      {/* Session Expiry / Idle Warning Countdown Toast */}
      {currentUser && sessionWarningSec !== null && (
        <div className="fixed bottom-5 right-5 z-[70] max-w-sm bg-ink text-white border border-zinc-700 rounded-2xl p-4 shadow-clean-xl text-xs space-y-2.5">
          <div className="font-display font-bold text-amber-400">
            Session expiring in {sessionWarningSec}s
          </div>
          <p className="text-zinc-300 leading-relaxed">
            For security, inactive or expired sessions are signed out automatically.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                lastActivityRef.current = Date.now();
                setSessionWarningSec(null);
              }}
              className="flex-1 py-1.5 rounded-lg bg-red-primary hover:bg-red-hover text-white font-semibold"
            >
              Stay Signed In
            </button>
            <button
              type="button"
              onClick={logout}
              className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold"
            >
              Sign Out
            </button>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
