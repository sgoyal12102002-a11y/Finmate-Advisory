import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Lock,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ThemeMode } from '../hooks/useTheme';

interface LoginScreenProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export function LoginScreen({ theme, onToggleTheme }: LoginScreenProps) {
  const {
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    signingIn,
    authError,
    clearAuthError,
  } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleEmailSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    if (mode === 'signup') {
      void signUpWithEmail(name, email, password);
    } else {
      void signInWithEmail(email, password);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="w-full border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight">FinMate</span>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <section className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <div className="space-y-3">
              <p className="text-sm font-medium text-teal-700 dark:text-teal-400">
                Built for Indian college students
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
                Never run out of money before month-end.
              </h1>
              <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                Track every UPI coffee, canteen snack, and metro ride in 30 seconds a day with a clear daily safe-to-spend limit—plus open FinMate Analytics Lab to explore any dataset with AI.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                  <span>Private &amp; calm</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Reads only bank and UPI alerts. OTPs, personal chats, and pushy loan offers are never shown.
                </p>
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                  <span>Analytics Lab included</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Upload any CSV or Excel dataset for automated profiling and Gemini ML recommendations.
                </p>
              </div>
            </div>
          </section>

          <section className="lg:col-span-6 flex items-center">
            <div className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                    {mode === 'signin' ? 'Welcome back' : 'Create your FinMate account'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Sign in to unlock your FinMate tracker and Analytics Lab.
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-900 flex items-center justify-center text-teal-600 dark:text-teal-400 shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 p-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-rose-800 dark:text-rose-200"
                >
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div className="flex-1 space-y-1">
                    <p>{authError}</p>
                    <button
                      type="button"
                      onClick={clearAuthError}
                      className="text-xs font-medium underline hover:no-underline"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={signingIn}
                className="w-full min-h-[44px] flex items-center justify-center gap-3 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-medium text-sm transition-colors"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
                {!signingIn && <ArrowRight className="w-4 h-4 shrink-0" />}
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                <span className="px-3 text-xs text-slate-400">or with email</span>
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
              </div>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    clearAuthError();
                    setMode('signin');
                  }}
                  className={`flex-1 py-2 text-xs font-medium rounded-lg transition-colors ${
                    mode === 'signin'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearAuthError();
                    setMode('signup');
                  }}
                  className={`flex-1 py-2 text-xs font-medium rounded-lg transition-colors ${
                    mode === 'signup'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Sign Up
                </button>
              </div>

              <form onSubmit={handleEmailSubmit} className="space-y-3">
                {mode === 'signup' && (
                  <div className="space-y-1">
                    <label htmlFor="auth-name" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Your name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Aarav Sharma"
                      required
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <label htmlFor="auth-email" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="aarav@college.ac.in"
                    required
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="auth-password" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Password
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    minLength={6}
                    required
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-60 text-white text-sm font-medium transition-colors"
                >
                  {mode === 'signin' ? 'Sign in with Email' : 'Create Account'}
                </button>
              </form>
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-4 px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>FinMate · Student Finance &amp; Analytics Lab</span>
          <span>FinMate reads only transaction alerts. Your data stays private. No loan offers, ever.</span>
        </div>
      </footer>
    </div>
  );
}
