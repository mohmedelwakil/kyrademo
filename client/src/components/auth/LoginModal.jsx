import React, { useState } from 'react';
import ModalPresence from '../common/ModalPresence';
import {
  X,
  Lock,
  Mail,
  User,
  ArrowRight,
  Eye,
  EyeOff,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

function KyraMark() {
  return (
    <svg width="32" height="32" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="kyraLoginGrad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2E78D2" />
          <stop offset="100%" stopColor="#1C4C8E" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="10" fill="url(#kyraLoginGrad)" />
      <line x1="11" y1="10" x2="11" y2="30" stroke="white" strokeWidth="3.5" strokeLinecap="round" />
      <line x1="11" y1="20" x2="29" y2="10" stroke="white" strokeWidth="3.5" strokeLinecap="round" />
      <line x1="11" y1="20" x2="29" y2="30" stroke="white" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}

function AuthInput({ label, type = 'text', icon: Icon, placeholder, value, onChange, required = false, suffix }) {
  return (
    <div>
      <label className="block text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5">{label}</label>
      <div className="relative">
        {Icon && (
          <Icon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-600 dark:text-zinc-400" />
        )}
        <input
          type={type}
          required={required}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          className={`app-input py-2.5 pr-3 text-sm ${Icon ? 'pl-10' : 'pl-3'}`}
        />
        {suffix}
      </div>
    </div>
  );
}

export default function LoginModal() {
  const { isAuthModalOpen, setIsAuthModalOpen, authModalMode, login, register } = useAuth();

  const [mode, setMode]                 = useState(authModalMode || 'login');
  const [email, setEmail]               = useState('');
  const [password, setPassword]         = useState('');
  const [showPass, setShowPass]         = useState(false);
  const [name, setName]                 = useState('');
  const [role, setRole]                 = useState('Developer');
  const [organization, setOrganization] = useState('');
  const [error, setError]               = useState('');
  const [loading, setLoading]           = useState(false);

  React.useEffect(() => {
    if (authModalMode) setMode(authModalMode);
    setError('');
  }, [authModalMode, isAuthModalOpen]);

  if (!isAuthModalOpen) return <ModalPresence open={false} />;

  const switchMode = (m) => { setMode(m); setError(''); };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register({ name, email, password, role, organization });
      }
    } catch (err) {
      setError(err.message || 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalPresence open>
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) setIsAuthModalOpen(false);
      }}
      className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/45 backdrop-blur-md animate-fade-in"
    >
      <div className="relative w-full max-w-md animate-spring-modal">
        <div className="glass-modal rounded-3xl overflow-hidden">
          <button
            onClick={() => setIsAuthModalOpen(false)}
            className="absolute top-4 right-4 z-10 rounded-xl p-1.5 text-slate-600 dark:text-zinc-400 glass-hover hover:text-slate-900 dark:hover:text-white transition-all"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="px-7 pt-7 pb-5">
            <div className="flex items-center gap-2.5 mb-5">
              <KyraMark />
              <div>
                <p className="font-display font-bold text-base text-slate-900 dark:text-zinc-100">kyraAI</p>
                <p className="text-[11px] text-slate-600 dark:text-zinc-400">Project Intelligence Platform</p>
              </div>
            </div>

            <div className="glass-subpanel flex rounded-xl p-1">
              {['login', 'register'].map((m) => (
                <button
                  key={m}
                  onClick={() => switchMode(m)}
                  className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-all capitalize ${
                    mode === m
                      ? 'bg-ice-navy dark:bg-sky-700 text-white shadow-sm'
                      : 'text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {m === 'login' ? 'Sign in' : 'Create account'}
                </button>
              ))}
            </div>
          </div>

          <div className="px-7 pb-7">
            {error && (
              <div className="mb-4 rounded-xl border border-kyra-800/25 dark:border-sky-400/30 bg-kyra-900/12 dark:bg-sky-500/15 px-4 py-3 text-xs text-kyra-950 dark:text-sky-200 font-medium">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <>
                  <AuthInput
                    label="Full name"
                    icon={User}
                    placeholder="e.g. Sarah Connor"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <AuthInput
                      label="Role"
                      placeholder="e.g. Lead Dev"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                    />
                    <AuthInput
                      label="Organization"
                      placeholder="e.g. MIT"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                    />
                  </div>
                </>
              )}

              <AuthInput
                label="Email address"
                type="email"
                icon={Mail}
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-zinc-200 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-600 dark:text-zinc-400" />
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="app-input py-2.5 pl-10 pr-10 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="app-btn-primary mt-1 w-full py-3 text-sm rounded-xl disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    {mode === 'login' ? 'Signing in...' : 'Creating account...'}
                  </>
                ) : (
                  <>
                    {mode === 'login' ? 'Sign in to kyraAI' : 'Create account & continue'}
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <p className="mt-5 text-center text-xs text-slate-600 dark:text-zinc-400">
              {mode === 'login' ? (
                <>
                  Don't have an account?{' '}
                  <button onClick={() => switchMode('register')} className="text-kyra-700 dark:text-sky-400 font-bold hover:underline">
                    Create one
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button onClick={() => switchMode('login')} className="text-kyra-700 dark:text-sky-400 font-bold hover:underline">
                    Sign in
                  </button>
                </>
              )}
            </p>
          </div>
        </div>

        <p className="mt-3 text-center text-[11px] text-slate-700 dark:text-zinc-400 font-medium flex items-center justify-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400" />
          JWT encrypted sessions · Passwords hashed with bcrypt
        </p>
      </div>
    </div>
    </ModalPresence>
  );
}
