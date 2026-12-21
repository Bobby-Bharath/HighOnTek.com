import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || ''
};

export function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    !firebaseConfig.apiKey.startsWith('YOUR_')
  );
}

function getFirebaseAuth() {
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase Web credentials are not configured in client/.env.local yet.');
  }
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  return getAuth(app);
}

export async function signInWithFirebaseGoogle() {
  const auth = getFirebaseAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  const idToken = await cred.user.getIdToken();
  return {
    idToken,
    name: cred.user.displayName || '',
    email: cred.user.email || '',
    avatar: cred.user.photoURL || ''
  };
}

export function createInvisibleRecaptcha(containerId = 'firebase-recaptcha-container') {
  const auth = getFirebaseAuth();
  if (typeof window !== 'undefined' && window.__hotRecaptchaVerifier) {
    try {
      window.__hotRecaptchaVerifier.clear();
    } catch {}
  }
  const verifier = new RecaptchaVerifier(auth, containerId, { size: 'invisible' });
  if (typeof window !== 'undefined') {
    window.__hotRecaptchaVerifier = verifier;
  }
  return verifier;
}

export async function sendFirebasePhoneOtp(rawPhone, recaptchaVerifier) {
  const auth = getFirebaseAuth();
  const digits = String(rawPhone || '').replace(/\D/g, '');
  const e164 = digits.startsWith('91') && digits.length === 12
    ? `+${digits}`
    : digits.length === 10
    ? `+91${digits}`
    : rawPhone.startsWith('+')
    ? rawPhone
    : `+${digits}`;
  return await signInWithPhoneNumber(auth, e164, recaptchaVerifier);
}

export async function confirmFirebasePhoneOtp(confirmationResult, code) {
  if (!confirmationResult) {
    throw new Error('OTP session expired. Request a new SMS verification code.');
  }
  const cred = await confirmationResult.confirm(String(code || '').trim());
  const idToken = await cred.user.getIdToken();
  return {
    idToken,
    phoneNumber: cred.user.phoneNumber || '',
    name: cred.user.displayName || ''
  };
}
