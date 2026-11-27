import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, Mail, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AuthModal({ isOpen, onClose }: AuthModalProps) {
  const {
    authBusy,
    authError,
    clearAuthError,
    signInWithGoogle,
    signInWithApple,
    signInWithGitHub,
    signInWithEmail,
    signUpWithEmail,
  } = useAuth();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [verificationNotice, setVerificationNotice] = useState(false);

  const handleClose = () => {
    setLocalError(null);
    setVerificationNotice(false);
    clearAuthError();
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLocalError(null);
        setVerificationNotice(false);
        clearAuthError();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, clearAuthError, onClose]);

  if (!isOpen) return null;

  const activeError = localError || authError;

  const handleProviderSignIn = async (providerFn: () => Promise<boolean>) => {
    setLocalError(null);
    clearAuthError();
    const ok = await providerFn();
    if (ok) {
      handleClose();
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    if (!email.trim()) {
      setLocalError('Please enter your email address.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'signin') {
      const ok = await signInWithEmail(email, password);
      if (ok) {
        handleClose();
      }
    } else {
      const ok = await signUpWithEmail(displayName, email, password);
      if (ok) {
        setVerificationNotice(true);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      data-testid="auth-modal"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FFFFFF] sepia:bg-[#FAF4E4] dark:bg-[#1A1C20] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#D6CEBE] sepia:bg-[#D5C3A1] dark:bg-[#3A3F4B] sm:hidden" aria-hidden="true" />
        <div className="flex items-start justify-between gap-4 border-b border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] pb-4">
          <div>
            <h2
              id="auth-modal-title"
              className="font-reading text-xl font-semibold text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4]"
            >
              {mode === 'signin' ? 'Sign In to GL:ITR' : 'Create Reader Account'}
            </h2>
            <p className="mt-1 text-xs text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]">
              Sync your exact-position bookmarks, reading milestones, and preferences across devices.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close sign in dialog"
            className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center rounded-lg p-1.5 text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95] hover:bg-[#F3EFE8] sepia:hover:bg-[#EADFC6] dark:hover:bg-[#22252B] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {verificationNotice ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-4 text-sm text-emerald-900 dark:text-emerald-200">
              <div className="flex items-center gap-2 font-semibold">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Account Created — Verify Your Email</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed">
                We sent a verification link to <strong>{email}</strong>. Please verify your email address to enable Firestore cloud sync. You can continue reading locally right away.
              </p>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="w-full rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-4 py-2.5 text-sm font-medium text-white hover:opacity-90 cursor-pointer"
            >
              Continue to Reader
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {activeError && (
              <div
                role="alert"
                data-testid="auth-error-banner"
                className="rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-300"
              >
                {activeError}
              </div>
            )}

            {/* Social / OAuth Providers */}
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleProviderSignIn(signInWithGoogle)}
                data-testid="auth-provider-google"
                className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-[#D6CEBE] sepia:border-[#D5C3A1] dark:border-[#3A3F4B] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-4 py-2.5 text-sm font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] disabled:opacity-50 cursor-pointer"
              >
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-white text-[11px] font-bold text-[#4285F4] shadow-xs">
                  G
                </span>
                <span>Continue with Google</span>
              </button>

              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleProviderSignIn(signInWithApple)}
                data-testid="auth-provider-apple"
                className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-[#D6CEBE] sepia:border-[#D5C3A1] dark:border-[#3A3F4B] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-4 py-2.5 text-sm font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] disabled:opacity-50 cursor-pointer"
              >
                <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
                </svg>
                <span>Continue with Apple</span>
              </button>

              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleProviderSignIn(signInWithGitHub)}
                data-testid="auth-provider-github"
                className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-[#D6CEBE] sepia:border-[#D5C3A1] dark:border-[#3A3F4B] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-4 py-2.5 text-sm font-medium text-[#1C1917] sepia:text-[#3B2F23] dark:text-[#ECEAE4] hover:border-[#1E3A8A] dark:hover:border-[#60A5FA] disabled:opacity-50 cursor-pointer"
              >
                <svg
                  className="h-4 w-4 fill-current"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12Z" />
                </svg>
                <span>Continue with GitHub</span>
              </button>
            </div>

            <div className="relative flex items-center py-1">
              <div className="grow border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139]" />
              <span className="mx-3 text-[11px] uppercase tracking-wider text-[#78716C] dark:text-[#8E8A82]">
                or with email
              </span>
              <div className="grow border-t border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139]" />
            </div>

            {/* Mode Switcher */}
            <div className="grid grid-cols-2 rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] p-1 text-xs font-medium">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setLocalError(null);
                  clearAuthError();
                }}
                data-testid="auth-tab-signin"
                className={`rounded-md py-1.5 transition-colors cursor-pointer ${
                  mode === 'signin'
                    ? 'bg-[#FFFFFF] dark:bg-[#1A1C20] text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] shadow-xs'
                    : 'text-[#57534E] dark:text-[#A19E95]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setLocalError(null);
                  clearAuthError();
                }}
                data-testid="auth-tab-signup"
                className={`rounded-md py-1.5 transition-colors cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-[#FFFFFF] dark:bg-[#1A1C20] text-[#1E3A8A] sepia:text-[#78350F] dark:text-[#93C5FD] shadow-xs'
                    : 'text-[#57534E] dark:text-[#A19E95]'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-3">
              {mode === 'signup' && (
                <div>
                  <label
                    htmlFor="auth-display-name"
                    className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
                  >
                    Public Alias / Pseudonym (Optional)
                  </label>
                  <input
                    id="auth-display-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Optional pseudonym (never shows your email)"
                    className="mt-1 w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-sm text-[#1C1917] dark:text-[#ECEAE4] focus:border-[#1E3A8A] dark:focus:border-[#60A5FA] focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-[#78716C] sepia:text-[#786552] dark:text-[#8E8A82]">
                    Your real name &amp; email stay private by default. Customize your @username or epitaph anytime in Profile.
                  </p>
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
                >
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="reader@example.com"
                  data-testid="auth-email-input"
                  className="mt-1 w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-sm text-[#1C1917] dark:text-[#ECEAE4] focus:border-[#1E3A8A] dark:focus:border-[#60A5FA] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-[#57534E] sepia:text-[#786552] dark:text-[#A19E95]"
                >
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  data-testid="auth-password-input"
                  className="mt-1 w-full rounded-lg border border-[#E5DFD3] sepia:border-[#DFD2B7] dark:border-[#2D3139] bg-[#FAF8F5] sepia:bg-[#F4ECD8] dark:bg-[#121316] px-3 py-2 text-sm text-[#1C1917] dark:text-[#ECEAE4] focus:border-[#1E3A8A] dark:focus:border-[#60A5FA] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={authBusy}
                data-testid="auth-email-submit"
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1E3A8A] sepia:bg-[#78350F] dark:bg-[#2563EB] px-4 py-2.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {authBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Mail className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{mode === 'signin' ? 'Sign In with Email' : 'Create Account'}</span>
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
