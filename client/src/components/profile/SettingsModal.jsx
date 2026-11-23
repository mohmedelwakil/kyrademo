import React, { useState, useEffect } from 'react';
import ModalPresence from '../common/ModalPresence';
import { createPortal } from 'react-dom';
import {
  X,
  Settings,
  Snowflake,
  CloudSnow,
  Moon,
  Sparkles,
  Key,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Server,
  Cpu,
  Terminal,
  RefreshCw
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useProject } from '../../context/ProjectContext';
import { api } from '../../api';

const THEME_ICONS = {
  icy: Snowflake,
  mist: CloudSnow,
  dark: Moon,
};

export default function SettingsModal({ isOpen, onClose }) {
  const { theme, themes, setTheme } = useTheme();
  const { activeProject } = useProject();

  const [aiProvider, setAiProvider] = useState('ollama');
  const [geminiKey, setGeminiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState('gemini-2.5-flash');
  const [keyStatus, setKeyStatus] = useState({ state: 'idle', message: '' });

  const [ollamaUrl, setOllamaUrl] = useState('http://localhost:11434');
  const [ollamaModel, setOllamaModel] = useState('llama3.2');
  const [ollamaStatus, setOllamaStatus] = useState({ state: 'idle', message: '', models: [] });
  const [confettiEnabled, setConfettiEnabled] = useState(true);

  useEffect(() => {
    if (isOpen) {
      const storedProvider = localStorage.getItem('kyra_ai_provider') || 'ollama';
      setAiProvider(storedProvider);

      const storedKey = localStorage.getItem('kyra_gemini_key') || '';
      setGeminiKey(storedKey);

      const storedGeminiModel = localStorage.getItem('kyra_gemini_model') || 'gemini-2.5-flash';
      setGeminiModel(storedGeminiModel);

      const storedOllamaUrl = localStorage.getItem('kyra_ollama_url') || 'http://localhost:11434';
      setOllamaUrl(storedOllamaUrl);

      const storedOllamaModel = localStorage.getItem('kyra_ollama_model') || 'llama3.2';
      setOllamaModel(storedOllamaModel);

      const confettiPref = localStorage.getItem('kyra_confetti') !== 'false';
      setConfettiEnabled(confettiPref);

      if (storedKey) {
        setKeyStatus({ state: 'success', message: `Gemini API key configured (${storedGeminiModel})` });
      } else {
        setKeyStatus({ state: 'idle', message: '' });
      }

      api.testOllama(storedOllamaUrl, storedOllamaModel)
        .then((res) => {
          if (res.valid) {
            setOllamaStatus({
              state: 'success',
              message: res.message,
              models: res.models || []
            });
          } else {
            setOllamaStatus({
              state: 'idle',
              message: 'Ollama is offline. Start it with `ollama serve` or run via Docker.',
              models: []
            });
          }
        })
        .catch(() => {});
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, onClose]);

  if (!isOpen) return createPortal(<ModalPresence open={false} />, document.body);

  const handleSelectProvider = (prov) => {
    setAiProvider(prov);
    localStorage.setItem('kyra_ai_provider', prov);
  };

  const handleSaveGeminiKey = (newKey) => {
    const trimmed = (newKey !== undefined ? newKey : geminiKey).trim();
    if (trimmed) {
      localStorage.setItem('kyra_gemini_key', trimmed);
    } else {
      localStorage.removeItem('kyra_gemini_key');
    }
    setGeminiKey(trimmed);
  };

  const handleSaveGeminiModel = (modelName) => {
    setGeminiModel(modelName);
    localStorage.setItem('kyra_gemini_model', modelName);
  };

  const handleTestGeminiKey = async () => {
    if (!geminiKey.trim()) {
      setKeyStatus({ state: 'error', message: 'Please enter a Gemini API key first' });
      return;
    }

    try {
      setKeyStatus({ state: 'testing', message: `Connecting to Google Gemini (${geminiModel})...` });
      const res = await api.testGeminiKey(geminiKey.trim(), geminiModel);
      if (res.valid) {
        handleSaveGeminiKey(geminiKey);
        localStorage.setItem('kyra_gemini_model', res.model || geminiModel);
        if (res.model) setGeminiModel(res.model);
        setKeyStatus({ state: 'success', message: res.message });
        handleSelectProvider('gemini');
      } else {
        setKeyStatus({ state: 'error', message: res.error || 'Invalid API key' });
      }
    } catch (err) {
      setKeyStatus({ state: 'error', message: err.message || 'Verification connection error' });
    }
  };

  const handleTestOllama = async () => {
    try {
      setOllamaStatus({ state: 'testing', message: `Pinging Ollama at ${ollamaUrl}...`, models: [] });
      const res = await api.testOllama(ollamaUrl, ollamaModel);
      if (res.valid) {
        localStorage.setItem('kyra_ollama_url', ollamaUrl);
        localStorage.setItem('kyra_ollama_model', ollamaModel);
        setOllamaStatus({
          state: 'success',
          message: res.message,
          models: res.models || []
        });
      } else {
        setOllamaStatus({
          state: 'error',
          message: res.error || 'Could not connect to Ollama',
          models: []
        });
      }
    } catch (err) {
      setOllamaStatus({
        state: 'error',
        message: err.message || 'Connection failed',
        models: []
      });
    }
  };

  const handleSaveOllamaModel = (modelName) => {
    setOllamaModel(modelName);
    localStorage.setItem('kyra_ollama_model', modelName);
  };

  const handleToggleConfetti = () => {
    const next = !confettiEnabled;
    setConfettiEnabled(next);
    localStorage.setItem('kyra_confetti', String(next));
  };

  return createPortal(
    <ModalPresence open>
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-4 sm:p-6 bg-black/45 backdrop-blur-md overflow-y-auto animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="glass-modal relative my-auto w-full max-w-lg rounded-3xl overflow-hidden flex flex-col max-h-[85vh] animate-spring-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="glass-column-header flex items-center justify-between px-5 py-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="glass-badge flex h-8 w-8 items-center justify-center rounded-xl">
              <Settings className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">Application Settings</h2>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400">3-Theme switcher, celebrations, and AI credentials</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-600 dark:text-zinc-400 glass-hover hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* 1. 3-Theme Selection */}
          <div className="app-card-subtle p-4 sm:p-5">
            <h3 className="text-xs font-bold text-slate-800 dark:text-zinc-200 uppercase tracking-wider mb-3">
              Glassmorphism Theme (3 Modes)
            </h3>

            <div className="grid grid-cols-3 gap-2.5">
              {themes.map((item) => {
                const Icon = THEME_ICONS[item.id] || Snowflake;
                const isSelected = theme === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTheme(item.id)}
                    className={`flex flex-col items-center gap-1.5 rounded-xl p-3 border transition-all duration-200 text-center ${
                      isSelected
                        ? 'glass-active font-bold'
                        : 'glass-control opacity-85 hover:opacity-100'
                    }`}
                  >
                    <Icon className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
                    <span className="text-xs font-bold text-slate-900 dark:text-zinc-100">{item.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. AI Intelligence Provider */}
          <div className="app-card-subtle p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
                <h3 className="text-xs font-bold text-slate-900 dark:text-zinc-100 uppercase tracking-wider">
                  AI Intelligence Engine
                </h3>
              </div>
              <span className="glass-badge text-[10px] rounded-full px-2.5 py-0.5 font-semibold">
                {aiProvider === 'ollama' ? 'Ollama (Local / Docker)' : 'Google Gemini (Cloud API)'}
              </span>
            </div>

            <div className="glass-subpanel grid grid-cols-2 gap-2 p-1 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => handleSelectProvider('ollama')}
                className={`flex items-center justify-center gap-2 py-2 rounded-lg font-bold transition-all ${
                  aiProvider === 'ollama'
                    ? 'bg-ice-navy dark:bg-sky-700 text-white shadow-sm'
                    : 'text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Server className="h-3.5 w-3.5" />
                <span>Ollama (Local/Container)</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectProvider('gemini')}
                className={`flex items-center justify-center gap-2 py-2 rounded-lg font-bold transition-all ${
                  aiProvider === 'gemini'
                    ? 'bg-ice-navy dark:bg-sky-700 text-white shadow-sm'
                    : 'text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Key className="h-3.5 w-3.5" />
                <span>Google Gemini (Cloud)</span>
              </button>
            </div>

            {aiProvider === 'ollama' && (
              <div className="space-y-3 pt-1">
                <p className="text-[11px] text-slate-700 dark:text-zinc-300 leading-relaxed">
                  Run 100% private, free AI on your machine or inside a Docker container without API tokens or cloud limits.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="sm:col-span-2">
                    <label className="text-[10px] font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                      Ollama Endpoint URL
                    </label>
                    <input
                      type="text"
                      placeholder="http://localhost:11434"
                      value={ollamaUrl}
                      onChange={(e) => setOllamaUrl(e.target.value)}
                      className="app-input py-2 text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                      Target Model
                    </label>
                    <input
                      type="text"
                      placeholder="llama3.2"
                      value={ollamaModel}
                      onChange={(e) => setOllamaModel(e.target.value)}
                      className="app-input py-2 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[10px] text-slate-600 dark:text-zinc-400 font-medium mr-1">Recommended:</span>
                  {['llama3.2', 'llama3.1', 'mistral', 'deepseek-r1:7b', 'qwen2.5-coder'].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleSaveOllamaModel(m)}
                      className={`rounded-lg px-2 py-0.5 text-[10px] font-mono transition-all ${
                        ollamaModel === m
                          ? 'bg-ice-navy dark:bg-sky-700 text-white font-bold'
                          : 'glass-control'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>

                {ollamaStatus.models?.length > 0 && (
                  <div className="glass-subpanel rounded-xl p-2.5 space-y-1.5">
                    <span className="text-[10px] font-bold text-kyra-800 dark:text-sky-300 block">
                      Installed Local Models ({ollamaStatus.models.length}):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {ollamaStatus.models.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => handleSaveOllamaModel(m)}
                          className={`rounded-lg px-2 py-0.5 text-[10px] font-mono transition-all ${
                            ollamaModel === m
                              ? 'bg-ice-navy dark:bg-sky-700 text-white font-bold'
                              : 'glass-control'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleTestOllama}
                    disabled={ollamaStatus.state === 'testing'}
                    className="app-btn-primary rounded-xl px-4 py-2 text-xs whitespace-nowrap disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${ollamaStatus.state === 'testing' ? 'animate-spin' : ''}`} />
                    <span>{ollamaStatus.state === 'testing' ? 'Checking Ollama...' : 'Test Connection & Sync Models'}</span>
                  </button>
                </div>

                {ollamaStatus.message && (
                  <div className="glass-subpanel flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 dark:text-zinc-100">
                    {ollamaStatus.state === 'success' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-kyra-700 dark:text-sky-400" />
                    ) : ollamaStatus.state === 'error' ? (
                      <AlertCircle className="h-4 w-4 shrink-0 text-kyra-900 dark:text-sky-300" />
                    ) : (
                      <Sparkles className="h-4 w-4 shrink-0 text-kyra-700 dark:text-sky-400" />
                    )}
                    <span>{ollamaStatus.message}</span>
                  </div>
                )}

                <div className="glass-subpanel rounded-xl p-2.5 text-[10px] text-slate-700 dark:text-zinc-300 space-y-1">
                  <div className="flex items-center gap-1 font-semibold text-slate-900 dark:text-zinc-100">
                    <Terminal className="h-3 w-3 text-kyra-700 dark:text-sky-400" />
                    <span>Quickstart with Ollama:</span>
                  </div>
                  <p>1. Download Ollama from <a href="https://ollama.com" target="_blank" rel="noreferrer" className="text-kyra-700 dark:text-sky-400 underline font-semibold">ollama.com</a></p>
                  <p>2. In your terminal, run: <code className="glass-badge font-mono px-1 py-0.5 rounded">ollama run llama3.2</code></p>
                  <p>3. Ready for Docker? Spin it up with <code className="glass-badge font-mono px-1 py-0.5 rounded">docker run -d -p 11434:11434 ollama/ollama</code></p>
                </div>
              </div>
            )}

            {aiProvider === 'gemini' && (
              <div className="space-y-2.5 pt-1">
                <p className="text-[11px] text-slate-700 dark:text-zinc-300 leading-relaxed">
                  Connect your Google Gemini API token for cloud-powered project breakdown and recommendations.
                </p>

                <div className="space-y-2">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="password"
                      placeholder="Paste your Gemini API key (AIzaSy...)"
                      value={geminiKey}
                      onChange={(e) => setGeminiKey(e.target.value)}
                      className="app-input flex-1 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleTestGeminiKey}
                      disabled={keyStatus.state === 'testing'}
                      className="app-btn-primary px-3.5 py-2 text-xs rounded-xl whitespace-nowrap disabled:opacity-50"
                    >
                      {keyStatus.state === 'testing' ? 'Testing...' : 'Test & Verify Key'}
                    </button>
                  </div>

                  <div>
                    <label className="text-[10px] font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                      Gemini Model
                    </label>
                    <input
                      type="text"
                      placeholder="gemini-2.5-flash"
                      value={geminiModel}
                      onChange={(e) => handleSaveGeminiModel(e.target.value)}
                      className="app-input py-2 text-xs font-mono"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[10px] text-slate-600 dark:text-zinc-400 font-medium mr-1">Recommended:</span>
                    {[
                      { id: 'gemini-2.5-flash', label: '2.5 Flash (Official Free)' },
                      { id: 'gemini-3.5-flash-lite', label: '3.5 Flash-Lite' },
                      { id: 'gemini-3.5-flash', label: '3.5 Flash' },
                      { id: 'gemini-2.0-flash', label: '2.0 Flash' },
                      { id: 'gemini-2.5-pro', label: '2.5 Pro' }
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleSaveGeminiModel(m.id)}
                        className={`rounded-lg px-2 py-0.5 text-[10px] font-mono transition-all ${
                          geminiModel === m.id
                            ? 'bg-ice-navy dark:bg-sky-700 text-white font-bold'
                            : 'glass-control'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {keyStatus.message && (
                  <div className="glass-subpanel flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 dark:text-zinc-100">
                    {keyStatus.state === 'success' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-kyra-700 dark:text-sky-400" />
                    ) : keyStatus.state === 'error' ? (
                      <AlertCircle className="h-4 w-4 shrink-0 text-kyra-900 dark:text-sky-300" />
                    ) : (
                      <Sparkles className="h-4 w-4 shrink-0 text-kyra-700 dark:text-sky-400" />
                    )}
                    <span>{keyStatus.message}</span>
                  </div>
                )}

                <div className="flex items-center justify-between pt-1">
                  <a
                    href="https://aistudio.google.com/app/apikey"
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 text-[11px] font-semibold text-kyra-700 dark:text-sky-400 hover:underline"
                  >
                    <span>Get a free Gemini API key</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>

                  {geminiKey && (
                    <button
                      type="button"
                      onClick={() => {
                        handleSaveGeminiKey('');
                        setKeyStatus({ state: 'idle', message: 'API key cleared.' });
                      }}
                      className="text-[11px] text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white font-medium transition-colors"
                    >
                      Clear Key
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="app-card-subtle flex items-center justify-between p-4 sm:p-5">
            <div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-zinc-100">
                Celebration Confetti
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
                Display animated icy confetti particles when completing sprint tasks.
              </p>
            </div>

            <button
              type="button"
              onClick={handleToggleConfetti}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border glass-divider transition-colors duration-200 ease-in-out focus:outline-none ${
                confettiEnabled ? 'bg-ice-navy dark:bg-sky-500' : 'glass-track'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                  confettiEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="app-card-subtle p-4">
            <h3 className="text-xs font-bold text-slate-800 dark:text-zinc-200 uppercase tracking-wider mb-2.5">
              Workspace Environment
            </h3>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="glass-card-surface rounded-xl p-2.5">
                <span className="text-[10px] text-slate-600 dark:text-zinc-400 block">Current Project</span>
                <span className="font-bold text-slate-900 dark:text-zinc-100 truncate block">
                  {activeProject?.title || 'kyraAI Workspace'}
                </span>
              </div>

              <div className="glass-card-surface rounded-xl p-2.5">
                <span className="text-[10px] text-slate-600 dark:text-zinc-400 block">Database</span>
                <div className="flex items-center gap-1 font-bold text-kyra-800 dark:text-sky-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-sky-500"></span>
                  <span>SQLite Connected</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="glass-column-header flex items-center justify-end border-t glass-divider px-5 py-3.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="app-btn-primary rounded-xl px-5 py-2 text-xs"
          >
            Done
          </button>
        </div>
      </div>
    </div>
    </ModalPresence>,
    document.body
  );
}
