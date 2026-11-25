import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Plug, RefreshCw } from 'lucide-react';
import { useWorkspace, useProjectActions } from '../../context/ProjectContext';
import { useProjectPermissions } from '../../features/auth/permissions';
import { api } from '../../api';

/** Extension fields from the live socket state, else from the project row. */
function useExtensionState(project) {
  const { extensionByProject } = useWorkspace();
  const live = project ? extensionByProject[project.id] : null;
  if (live) return live;
  return {
    projectId: project?.id,
    connectionCode: project?.connectionCode ?? null,
    extensionStatus: project?.extensionStatus ?? 'DISCONNECTED',
    lastSyncedAt: project?.lastSyncedAt ?? null,
    connectedUser: project?.connectedUser ?? null
  };
}

/**
 * Clipboard API first; the hidden-textarea fallback covers browsers that block
 * it (plain http on a LAN address, embedded previews, unfocused documents).
 */
async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through to the legacy path */ }
  const el = document.createElement('textarea');
  el.value = text;
  el.setAttribute('readonly', '');
  el.style.position = 'fixed';
  el.style.opacity = '0';
  document.body.appendChild(el);
  el.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    el.remove();
  }
}

const formatSync = (value) => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
};

/**
 * The project's VS Code connection code, with copy, owner-only regenerate and a
 * live status dot. Built only from the existing glass classes, so it follows
 * Icy Cool, Mist Frost and True Dark like the rest of Settings.
 */
export default function ExtensionConnectionCard({ project }) {
  const { applyExtensionState } = useProjectActions();
  const { can } = useProjectPermissions();
  const state = useExtensionState(project);
  const canSeeCode = can('extension:connect');
  const canRegenerate = can('extension:manage');

  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState('');
  const timers = useRef([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));

  const isConnected = state.extensionStatus === 'CONNECTED';
  const lastSync = formatSync(state.lastSyncedAt);

  const copy = async () => {
    if (!state.connectionCode) return;
    setError('');
    if (await copyText(state.connectionCode)) {
      setCopied(true);
      later(() => setCopied(false), 1600);
    } else {
      setError('Copy failed. Select the code and copy it manually.');
    }
  };

  // Two clicks: rotating the code drops any linked IDE, so it should not happen by accident.
  const regenerate = async () => {
    if (!confirming) {
      setConfirming(true);
      later(() => setConfirming(false), 4000);
      return;
    }
    setConfirming(false);
    setRegenerating(true);
    setError('');
    try {
      applyExtensionState(await api.regenerateConnectionCode(project.id));
      setCopied(false);
    } catch (err) {
      setError(err.message || 'Could not regenerate the code.');
    } finally {
      setRegenerating(false);
    }
  };

  if (!project) return null;

  return (
    <div className="app-card-subtle rounded-2xl p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-zinc-100">
          <Plug className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
          <span>VS Code Extension</span>
        </div>

        <span
          className="glass-subpanel flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-mono text-slate-700 dark:text-zinc-300"
          role="status"
          aria-live="polite"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isConnected ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]' : 'bg-slate-400 dark:bg-zinc-500'
            }`}
            aria-hidden="true"
          />
          <span>VS Code: {isConnected ? 'CONNECTED' : 'DISCONNECTED'}</span>
          {isConnected && state.connectedUser?.name && (
            <span className="text-slate-600 dark:text-zinc-400">· {state.connectedUser.name}</span>
          )}
        </span>
      </div>

      {canSeeCode ? (
        <>
          <p className="text-slate-600 dark:text-zinc-400">
            Paste this code into the Kyra extension in VS Code, then sign in with your Kyra account to sync this project.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="glass-badge select-all rounded-lg px-3 py-1.5 font-mono text-sm font-bold tracking-wider">
              {state.connectionCode || '—'}
            </code>
            <button
              type="button"
              onClick={copy}
              disabled={!state.connectionCode}
              className="glass-control flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
              aria-label="Copy connection code"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span aria-live="polite">{copied ? 'Copied!' : 'Copy'}</span>
            </button>
            {canRegenerate && (
              <button
                type="button"
                onClick={regenerate}
                disabled={regenerating}
                className="glass-control flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold disabled:opacity-50"
                title="Generate a new code. The current one stops working and any linked IDE is disconnected."
                aria-label={confirming ? 'Confirm: regenerate connection code' : 'Regenerate connection code'}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`} />
                {confirming && <span>Click again to confirm</span>}
              </button>
            )}
          </div>
        </>
      ) : (
        <p className="text-slate-600 dark:text-zinc-400">Viewers can see the connection status but cannot link an IDE.</p>
      )}

      {lastSync && <p className="text-[11px] font-mono text-slate-600 dark:text-zinc-400">Last sync: {lastSync}</p>}
      {error && <p className="app-alert text-[11px]">{error}</p>}
    </div>
  );
}
