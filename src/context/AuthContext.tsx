import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { auth, googleProvider, syncUserProfile } from '../lib/firebase';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  logout: (onCleared?: () => void) => Promise<void>;
  getIdToken: () => Promise<string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Sign-in was cancelled before completion. Please try again.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in popup. Please allow popups for this site and try again.';
    case 'auth/cancelled-popup-request':
      return 'Another sign-in request is already in progress.';
    case 'auth/operation-not-allowed':
      return 'Email/Password login is not enabled in Firebase Console yet (Authentication → Sign-in method → Email/Password). Please enable it there or click "Sign in with Google" above.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to authentication service. Check your connection and retry.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    default:
      if (error instanceof Error && error.message) {
        return error.message;
      }
      return 'Unable to sign in right now. Please try again.';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let settled = false;
    const safetyTimer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        setUser(auth.currentUser ?? null);
        setAuthReady(true);
      }
    }, 1500);

    const unsubscribe = onAuthStateChanged(
      auth,
      async (nextUser) => {
        settled = true;
        window.clearTimeout(safetyTimer);
        setUser(nextUser);
        setAuthReady(true);
        if (nextUser) {
          try {
            await syncUserProfile(nextUser);
          } catch (err) {
            console.error('Failed to sync user profile:', err);
          }
        }
      },
      (err) => {
        console.error('Firebase Auth state listener failed:', err);
        settled = true;
        window.clearTimeout(safetyTimer);
        setUser(auth.currentUser ?? null);
        setAuthReady(true);
      },
    );

    return () => {
      window.clearTimeout(safetyTimer);
      unsubscribe();
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      setAuthError(mapFirebaseAuthError(error));
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (error) {
      setAuthError(mapFirebaseAuthError(error));
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signUpWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      setAuthError(null);
      setSigningIn(true);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim().slice(0, 80) });
        }
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Verification email is optional in preview
        }
      } catch (error) {
        setAuthError(mapFirebaseAuthError(error));
      } finally {
        setSigningIn(false);
      }
    },
    [],
  );

  const logout = useCallback(async (onCleared?: () => void) => {
    setAuthError(null);
    try {
      await signOut(auth);
      if (onCleared) {
        onCleared();
      }
    } catch (error) {
      setAuthError(mapFirebaseAuthError(error));
    }
  }, []);

  const getIdToken = useCallback(async (): Promise<string> => {
    if (!auth.currentUser) {
      throw new Error('Authentication required. Please sign in again.');
    }
    return auth.currentUser.getIdToken();
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        signingIn,
        authError,
        clearAuthError,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        logout,
        getIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
