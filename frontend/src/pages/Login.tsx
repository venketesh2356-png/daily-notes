import { useEffect, useState } from 'react';
import { authApi, type AuthConfigResponse } from '../api/auth';
import { useUIStore } from '../store/uiStore';
import { MoonIcon, SparklesIcon, SunIcon } from '../components/ui/Icons';
import type { User } from '../types';

interface LoginProps {
  onLogin: (token: string, user: User) => void;
}

export default function Login({ onLogin }: LoginProps) {
  const { theme, toggleTheme } = useUIStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [config, setConfig] = useState<AuthConfigResponse>({
    publicSignupEnabled: true,
    inviteCodeRequired: false,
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const data = isSignUp
        ? await authApi.register(email, password, inviteCode.trim() || undefined)
        : await authApi.login(email, password);
      localStorage.setItem('authToken', data.token);
      onLogin(data.token, data.user);
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        (err instanceof Error ? err.message : 'Authentication failed');
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f7f8fa] dark:bg-[#0f1117] text-zinc-900 dark:text-zinc-100 flex flex-col items-center justify-center p-4 relative">
      <button
        type="button"
        onClick={toggleTheme}
        title="Toggle theme"
        className="absolute top-5 right-5 p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
      >
        {theme === 'dark' ? <SunIcon size={16} /> : <MoonIcon size={16} />}
      </button>

      <div className="w-full max-w-md bg-white dark:bg-[#161922] border border-zinc-200/90 dark:border-zinc-800 rounded-2xl shadow-sm p-8">
        <div className="flex items-center justify-center gap-2.5 mb-6">
          <div className="h-9 w-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
            <SparklesIcon size={18} />
          </div>
          <span className="text-xl font-semibold tracking-tight">Daily Notes</span>
        </div>

        <div className="text-center mb-6">
          <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
            {isSignUp ? 'Create your workspace' : 'Sign in to your workspace'}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Notes, HTML Library, Kanban Tasks, Canvas &amp; Work Toolkit
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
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
          </div>

          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
              Password
            </label>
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

          {isSignUp && config.inviteCodeRequired && (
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

          {isSignUp && !config.publicSignupEnabled && (
            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-300 px-3.5 py-2.5 rounded-lg text-xs">
              New public signups are currently paused. Please sign in with an existing account.
            </div>
          )}

          {error && (
            <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 px-3.5 py-2.5 rounded-lg text-xs">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || (isSignUp && !config.publicSignupEnabled)}
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
          >
            {loading ? 'Please wait...' : isSignUp ? 'Create Account' : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-zinc-200/80 dark:border-zinc-800 text-center space-y-2.5">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {isSignUp ? 'Already have an account? ' : "Don't have an account? "}
            <button
              type="button"
              onClick={() => {
                setIsSignUp(!isSignUp);
                setError('');
              }}
              className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
            >
              {isSignUp ? 'Sign In' : 'Create one'}
            </button>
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
      </div>
    </div>
  );
}
