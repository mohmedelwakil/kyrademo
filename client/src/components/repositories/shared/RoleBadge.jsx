import React from 'react';
import { Shield, Wrench, Code2, Eye, Globe, Lock, PlugZap } from 'lucide-react';
import { normalizeRole, REPO_ROLE_LABELS } from '../../../features/auth/permissions';

const ROLE_STYLES = {
  OWNER: {
    icon: Shield,
    classes:
      'bg-cyan-500/15 text-cyan-950 border-cyan-500/40 dark:bg-cyan-400/15 dark:text-cyan-200 dark:border-cyan-400/35'
  },
  ADMIN: {
    icon: Wrench,
    classes:
      'bg-kyra-500/15 text-kyra-900 border-kyra-500/35 dark:bg-sky-400/15 dark:text-sky-200 dark:border-sky-400/30'
  },
  DEVELOPER: {
    icon: Code2,
    classes:
      'bg-sky-500/12 text-slate-800 border-sky-400/35 dark:bg-sky-500/10 dark:text-sky-100 dark:border-sky-400/25'
  },
  VIEWER: {
    icon: Eye,
    classes:
      'bg-slate-500/12 text-slate-700 border-slate-400/35 dark:bg-zinc-500/15 dark:text-zinc-300 dark:border-zinc-400/25'
  }
};

export function RoleBadge({ role, size = 'sm' }) {
  const canonical = normalizeRole(role);
  const meta = ROLE_STYLES[canonical] || ROLE_STYLES.DEVELOPER;
  const Icon = meta.icon;
  const sizeClasses = size === 'md' ? 'px-2.5 py-1 text-xs gap-1.5' : 'px-2 py-0.5 text-[10px] gap-1';

  return (
    <span
      className={`inline-flex items-center rounded-full border font-semibold tracking-tight ${sizeClasses} ${meta.classes}`}
    >
      <Icon className={size === 'md' ? 'h-3.5 w-3.5' : 'h-3 w-3'} aria-hidden="true" />
      <span>{REPO_ROLE_LABELS[canonical]}</span>
    </span>
  );
}

export function VisibilityBadge({ visibility = 'PUBLIC' }) {
  const isPrivate = String(visibility).toUpperCase() === 'PRIVATE';
  const Icon = isPrivate ? Lock : Globe;
  return (
    <span className="glass-badge inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold">
      <Icon className="h-2.5 w-2.5" aria-hidden="true" />
      <span>{isPrivate ? 'Private' : 'Public'}</span>
    </span>
  );
}

export function SyncStatusBadge({ status = 'DISCONNECTED', lastSyncedAt }) {
  const connected = status === 'CONNECTED';
  return (
    <span
      title={lastSyncedAt ? `Last synced ${new Date(lastSyncedAt).toLocaleString()}` : 'VS Code extension sync status'}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
        connected
          ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-950 dark:border-cyan-400/35 dark:bg-cyan-400/12 dark:text-cyan-200'
          : 'border-slate-400/30 bg-white/40 text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-zinc-400'
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          connected ? 'bg-cyan-500 dark:bg-cyan-300 animate-pulse' : 'bg-slate-400 dark:bg-zinc-500'
        }`}
      />
      <PlugZap className="h-2.5 w-2.5" aria-hidden="true" />
      <span>{connected ? 'VS Code Synced' : 'VS Code Idle'}</span>
    </span>
  );
}

export function formatRelativeTime(value) {
  if (!value) return 'Never';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.round((Date.now() - date.getTime()) / 1000);
  if (diffSec < 45) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatBytes(bytes = 0) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export default RoleBadge;
