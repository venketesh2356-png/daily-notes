import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  authApi,
  downloadRecoveryKeyFile,
  type AuthConfigResponse,
} from '../api/auth';
import { useUIStore } from '../store/uiStore';
import {
  BookmarkIcon,
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  FileTextIcon,
  GlobeIcon,
  KanbanIcon,
  KeyIcon,
  MoonIcon,
  PenToolIcon,
  ShieldIcon,
  SparklesIcon,
  SunIcon,
  WrenchIcon,
} from '../components/ui/Icons';
import GoogleSignInButton from '../components/ui/GoogleSignInButton';
import type { User } from '../types';

interface LoginProps {
  onLogin: (token: string, user: User) => void;
}

const FEATURES = [
  {
    title: 'Visual Block Notes',
    desc: 'Notion-style / slash blocks, checklists, wiki-links & reminders.',
    icon: FileTextIcon,
    color: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50',
  },
  {
    title: 'HTML Library',
    desc: 'Bulk-import dashboards & web reports into a dedicated sandboxed tab.',
    icon: GlobeIcon,
    color: 'text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/50',
  },
  {
    title: 'Task Board & Habits',
    desc: 'Kanban board, 7-day habit streaks & hourly daily time-blocking.',
    icon: KanbanIcon,
    color: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50',
  },
  {
    title: 'Canvas Studio',
    desc: 'Multi-board whiteboard with shapes, arrows & 1-click Save to HTML.',
    icon: PenToolIcon,
    color: 'text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/50',
  },
  {
    title: 'Vault & Snippets',
    desc: 'Bookmarks, {{variable}} AI prompts & monthly expense budget log.',
    icon: BookmarkIcon,
    color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50',
  },
  {
    title: '8-in-1 Work Toolkit',
    desc: 'Calculator, JSON/CSV/JWT tools, diff, world clock & focus audio.',
    icon: WrenchIcon,
    color: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50',
  },
];

interface TurnstileGlobal {
  render: (
    el: HTMLElement,
    opts: {
      sitekey: string;
      theme?: 'light' | 'dark' | 'auto';
      callback?: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
    }
  ) => string;
  remove?: (widgetId: string) => void;
  reset?: (widgetId: string) => void;
}

type WindowWithTurnstile = Window & {
  turnstile?: TurnstileGlobal;
};

type AuthMode = 'signin' | 'signup' | 'reset';

export default function Login({ onLogin }: LoginProps) {
  const { theme, toggleTheme } = useUIStore();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [website, setWebsite] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [recoveryKeyInput, setRecoveryKeyInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const formRenderedAtRef = useRef<number>(0);
  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);

  const [pendingSignup, setPendingSignup] = useState<{
    token: string;
    user: User;
    recoveryKey: string;
  } | null>(null);
  const [rotatedKey, setRotatedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  const [config, setConfig] = useState<AuthConfigResponse>({
    publicSignupEnabled: true,
    inviteCodeRequired: false,
    turnstileSiteKey: null,
  });

  useEffect(() => {
    let cancelled = false;
    authApi
      .getConfig()
      .then((res) => {
        if (!cancelled) setConfig(res);
      })
      .catch(() => {
        // default config remains active
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (mode === 'signup') {
      formRenderedAtRef.current = Date.now();
    }
  }, [mode]);

  useEffect(() => {
    const siteKey = config.turnstileSiteKey?.trim();
    if (mode !== 'signup' || !siteKey) {
      return;
    }

    let cancelled = false;
    const renderWidget = () => {
      const api = (window as WindowWithTurnstile).turnstile;
      const el = turnstileContainerRef.current;
      if (cancelled || !api || !el) return;
      if (turnstileWidgetIdRef.current && api.remove) {
        api.remove(turnstileWidgetIdRef.current);
        turnstileWidgetIdRef.current = null;
      }
      turnstileWidgetIdRef.current = api.render(el, {
        sitekey: siteKey,
        theme: theme === 'dark' ? 'dark' : 'light',
        callback: (token: string) => setTurnstileToken(token),
        'expired-callback': () => setTurnstileToken(''),
        'error-callback': () => setTurnstileToken(''),
      });
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-dn-turnstile="1"]'
    );
    if ((window as WindowWithTurnstile).turnstile) {
      renderWidget();
    } else if (existingScript) {
      existingScript.addEventListener('load', renderWidget, { once: true });
    } else {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.dataset.dnTurnstile = '1';
      script.addEventListener('load', renderWidget, { once: true });
      document.head.appendChild(script);
    }

    return () => {
      cancelled = true;
      const api = (window as WindowWithTurnstile).turnstile;
      if (turnstileWidgetIdRef.current && api?.remove) {
        api.remove(turnstileWidgetIdRef.current);
        turnstileWidgetIdRef.current = null;
      }
      setTurnstileToken('');
    };
  }, [mode, config.turnstileSiteKey, theme]);

  const handleCopyKey = async (key: string) => {
    try {
      await navigator.clipboard.writeText(key);
      setCopiedKey(true);
      toast.success('Recovery key copied');
      window.setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      toast.error('Copy failed — please select and copy manually');
    }
  };

  const handleGoogle = async (credential: string) => {
    setError('');
    setLoading(true);
    try {
      const data = await authApi.google(credential, inviteCode.trim() || undefined);
      localStorage.setItem('authToken', data.token);
      onLogin(data.token, data.user);
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
          'Google sign-in failed. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  // Without password sign-up, Google confirms the email and there is no form to fill in.
  const googleOnlySignup = mode === 'signup' && !config.passwordSignupEnabled;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (mode === 'reset') {
        const res = await authApi.resetWithRecoveryKey(
          email,
          recoveryKeyInput,
          newPasswordInput
        );
        setRotatedKey(res.recoveryKey);
        setCopiedKey(false);
        toast.success('Password reset! Save your new Recovery Key.');
      } else if (mode === 'signup') {
        const data = await authApi.register(email, password, {
          inviteCode: inviteCode.trim() || undefined,
          website: website || undefined,
          formRenderedAt: formRenderedAtRef.current || undefined,
          turnstileToken: turnstileToken || undefined,
        });
        if (data.recoveryKey) {
          setPendingSignup({
            token: data.token,
            user: data.user,
            recoveryKey: data.recoveryKey,
          });
          setCopiedKey(false);
        } else {
          localStorage.setItem('authToken', data.token);
          onLogin(data.token, data.user);
        }
      } else {
        const data = await authApi.login(email, password);
        localStorage.setItem('authToken', data.token);
        onLogin(data.token, data.user);
      }
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error ||
        (err instanceof Error ? err.message : 'Authentication failed');
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const activeRecoveryCard = pendingSignup
    ? {
        heading: 'Save Your Recovery Key',
        subtitle:
          'Save this one-time key so you can reset your password anytime — free forever without needing email.',
        key: pendingSignup.recoveryKey,
        email: pendingSignup.user.email,
        cta: "I've Saved My Key — Open Workspace →",
        onContinue: () => {
          localStorage.setItem('authToken', pendingSignup.token);
          onLogin(pendingSignup.token, pendingSignup.user);
        },
      }
    : rotatedKey
    ? {
        heading: 'Password Reset Complete',
        subtitle:
          'Your password is updated and your Recovery Key has rotated. Save this new key before signing in.',
        key: rotatedKey,
        email,
        cta: 'Sign In with New Password →',
        onContinue: () => {
          setRotatedKey(null);
          setRecoveryKeyInput('');
          setNewPasswordInput('');
          setPassword('');
          setMode('signin');
        },
      }
    : null;

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#f7f8fa] via-white to-indigo-50/50 dark:from-[#0b0d13] dark:via-[#0f1117] dark:to-indigo-950/20 text-zinc-900 dark:text-zinc-100 flex flex-col items-center justify-center px-4 pt-[calc(2.5rem+env(safe-area-inset-top))] pb-[calc(2.5rem+env(safe-area-inset-bottom))] relative">
      <button
        type="button"
        onClick={toggleTheme}
        title="Toggle theme"
        className="fixed top-[calc(1rem+env(safe-area-inset-top))] right-4 z-20 p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-[#161922]/90 backdrop-blur-sm text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
      >
        {theme === 'dark' ? <SunIcon size={16} /> : <MoonIcon size={16} />}
      </button>

      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Feature Showcase */}
        <section className="lg:col-span-7 order-2 lg:order-1 space-y-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-2">
              <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-xs">
                <SparklesIcon size={16} />
              </div>
              <span className="text-base font-bold tracking-tight">Daily Notes</span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60">
              Free · Cloud Synced · Private
            </span>
          </div>

          <div className="space-y-2.5">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 leading-tight">
              One calm workspace for your entire workday.
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
              Capture rich block notes, archive large HTML reports, manage Kanban tasks and habits, sketch diagrams, and use 8 everyday work utilities — each connected back to your notes with 1-click Save to Note.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="p-3.5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white/80 dark:bg-[#161922]/80 backdrop-blur-xs flex items-start gap-3"
                >
                  <span className={`p-2 rounded-xl shrink-0 ${feat.color}`}>
                    <Icon size={15} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {feat.title}
                    </h2>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                      {feat.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 pt-1">
            <ShieldIcon size={13} className="text-emerald-500 shrink-0" />
            <span>
              Google Sign-In · PBKDF2-SHA256 Auth · Sandboxed HTML · 15 MB Free Cloud Storage
            </span>
          </div>
        </section>

        {/* Right Auth Card */}
        <section className="lg:col-span-5 order-1 lg:order-2">
          <div className="w-full bg-white dark:bg-[#161922] border border-zinc-200/90 dark:border-zinc-800 rounded-2xl shadow-sm p-6 sm:p-8">
            {activeRecoveryCard ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400">
                    <KeyIcon size={18} />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                      {activeRecoveryCard.heading}
                    </h2>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {activeRecoveryCard.email}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {activeRecoveryCard.subtitle}
                </p>

                <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#0f1117] border border-indigo-200 dark:border-indigo-900/60 text-center">
                  <code className="text-sm sm:text-base font-mono font-bold tracking-wider text-indigo-600 dark:text-indigo-400 select-all">
                    {activeRecoveryCard.key}
                  </code>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyKey(activeRecoveryCard.key)}
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium"
                  >
                    {copiedKey ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
                    <span>{copiedKey ? 'Copied!' : 'Copy Key'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadRecoveryKeyFile(
                        activeRecoveryCard.email,
                        activeRecoveryCard.key
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium"
                  >
                    <DownloadIcon size={13} />
                    <span>Download .txt</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={activeRecoveryCard.onContinue}
                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 rounded-lg text-sm font-medium transition-colors"
                >
                  {activeRecoveryCard.cta}
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 p-1 rounded-xl bg-zinc-100 dark:bg-[#0f1117] border border-zinc-200/70 dark:border-zinc-800 mb-6 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setError('');
                    }}
                    className={`py-2 rounded-lg transition-colors ${
                      mode === 'signin' || mode === 'reset'
                        ? 'bg-white dark:bg-[#161922] text-zinc-900 dark:text-zinc-100 shadow-xs'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setError('');
                    }}
                    className={`py-2 rounded-lg transition-colors ${
                      mode === 'signup'
                        ? 'bg-white dark:bg-[#161922] text-zinc-900 dark:text-zinc-100 shadow-xs'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                    }`}
                  >
                    Create Account
                  </button>
                </div>

                <div className="mb-5">
                  <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                    {mode === 'reset'
                      ? 'Reset password with Recovery Key'
                      : mode === 'signup'
                      ? 'Create your free workspace'
                      : 'Welcome back'}
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {mode === 'reset'
                      ? 'Enter your email, saved DN-XXXX Recovery Key, and a new password.'
                      : mode === 'signup'
                      ? googleOnlySignup
                        ? 'Google confirms your email, so there is no new password to remember.'
                        : 'Sign up in seconds — includes a personal Recovery Key.'
                      : 'Sign in to access your Command Hub and synced tools.'}
                  </p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                  {mode !== 'reset' &&
                    config.googleClientId &&
                    (mode === 'signin' || config.publicSignupEnabled) && (
                      <div className={googleOnlySignup ? 'py-2' : 'space-y-4'}>
                        <GoogleSignInButton
                          clientId={config.googleClientId}
                          dark={theme === 'dark'}
                          text={mode === 'signup' ? 'signup_with' : 'continue_with'}
                          onCredential={(credential) => void handleGoogle(credential)}
                        />
                        {!googleOnlySignup && (
                          <div className="flex items-center gap-3 text-[11px] text-zinc-400">
                            <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                            or use your password
                            <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                          </div>
                        )}
                      </div>
                    )}

                  {!googleOnlySignup && <div>
                    <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                      Email
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      autoFocus
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition"
                      placeholder="you@example.com"
                    />
                  </div>}

                  {googleOnlySignup ? null : mode === 'reset' ? (
                    <>
                      <div>
                        <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                          Recovery Key
                        </label>
                        <input
                          type="text"
                          value={recoveryKeyInput}
                          onChange={(e) => setRecoveryKeyInput(e.target.value)}
                          required
                          className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition"
                          placeholder="DN-XXXX-XXXX-XXXX-XXXX"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                          New Password
                        </label>
                        <input
                          type="password"
                          value={newPasswordInput}
                          onChange={(e) => setNewPasswordInput(e.target.value)}
                          required
                          minLength={6}
                          className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition"
                          placeholder="Minimum 6 characters"
                        />
                      </div>
                    </>
                  ) : (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                          Password
                        </label>
                        {mode === 'signin' && (
                          <button
                            type="button"
                            onClick={() => {
                              setMode('reset');
                              setError('');
                            }}
                            className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            Forgot password?
                          </button>
                        )}
                      </div>
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        minLength={6}
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition"
                        placeholder="Minimum 6 characters"
                      />
                    </div>
                  )}

                  {mode === 'signup' && config.inviteCodeRequired && (
                    <div>
                      <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                        Invite Code
                      </label>
                      <input
                        type="text"
                        value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value)}
                        required
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700/80 bg-white dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition"
                        placeholder="Enter invite code"
                      />
                    </div>
                  )}

                  {mode === 'signup' && !googleOnlySignup && (
                    <div
                      aria-hidden="true"
                      style={{ position: 'absolute', left: '-9999px', top: 'auto' }}
                    >
                      <label htmlFor="dn-company-site">Website</label>
                      <input
                        id="dn-company-site"
                        name="website"
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        value={website}
                        onChange={(e) => setWebsite(e.target.value)}
                      />
                    </div>
                  )}

                  {mode === 'signup' && !googleOnlySignup && config.turnstileSiteKey && (
                    <div ref={turnstileContainerRef} className="flex justify-center pt-1" />
                  )}

                  {mode === 'signup' && !config.publicSignupEnabled && (
                    <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-300 px-3.5 py-2.5 rounded-lg text-xs">
                      New public signups are currently paused. Please sign in with an existing account.
                    </div>
                  )}

                  {error && (
                    <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 px-3.5 py-2.5 rounded-lg text-xs">
                      {error}
                    </div>
                  )}

                  {!googleOnlySignup && <button
                    type="submit"
                    disabled={
                      loading ||
                      (mode === 'signup' && !config.publicSignupEnabled) ||
                      (mode === 'signup' &&
                        Boolean(config.turnstileSiteKey) &&
                        !turnstileToken)
                    }
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
                  >
                    {loading
                      ? 'Please wait...'
                      : mode === 'reset'
                      ? 'Reset Password'
                      : mode === 'signup'
                      ? 'Create Account'
                      : 'Sign In'}
                  </button>}
                </form>

                <div className="mt-6 pt-5 border-t border-zinc-200/80 dark:border-zinc-800 text-center space-y-2.5">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {mode === 'reset' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('signin');
                          setError('');
                        }}
                        className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                      >
                        ← Back to Sign In
                      </button>
                    ) : (
                      <>
                        {mode === 'signup'
                          ? 'Already have an account? '
                          : "Don't have an account? "}
                        <button
                          type="button"
                          onClick={() => {
                            setMode(mode === 'signup' ? 'signin' : 'signup');
                            setError('');
                          }}
                          className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                        >
                          {mode === 'signup' ? 'Sign In' : 'Create one'}
                        </button>
                      </>
                    )}
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    <a
                      href="/privacy.html"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline"
                    >
                      Privacy Policy
                    </a>
                    {' · '}
                    <a
                      href="/terms.html"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline"
                    >
                      Terms of Service
                    </a>
                  </p>
                </div>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
