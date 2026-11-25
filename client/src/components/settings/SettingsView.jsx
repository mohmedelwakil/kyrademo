import React, { useState, useEffect } from 'react';
import {
  Settings,
  Snowflake,
  CloudSnow,
  Moon,
  Sparkles,
  Key,
  CheckCircle2,
  FolderCog,
  Save,
  Trash2,
  Cpu,
  Server,
  Terminal,
  RefreshCw,
  AlertCircle,
  Calendar,
  Clock,
  AlertTriangle
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useProject } from '../../context/ProjectContext';
import { useProjectPermissions } from '../../features/auth/permissions';
import { AdminOnlyHint } from '../../features/auth/Can';
import { api } from '../../api';
import ExtensionConnectionCard from '../project/ExtensionConnectionCard';

const THEME_ICONS = {
  icy: Snowflake,
  mist: CloudSnow,
  dark: Moon,
};

export default function SettingsView() {
  const { theme, themes, setTheme } = useTheme();
  const { activeProject, setProjects, setActiveProject } = useProject();
  const perms = useProjectPermissions();
  const canUpdateProject = perms.can('project:update');
  const canDeleteProject = perms.can('project:delete');

  const [aiProvider, setAiProvider] = useState(() => localStorage.getItem('kyra_ai_provider') || 'ollama');
  const [geminiKey, setGeminiKey] = useState(() => localStorage.getItem('kyra_gemini_key') || '');
  const [geminiModel, setGeminiModel] = useState(() => localStorage.getItem('kyra_gemini_model') || 'gemini-2.5-flash');
  const [ollamaUrl, setOllamaUrl] = useState(() => localStorage.getItem('kyra_ollama_url') || 'http://localhost:11434');
  const [ollamaModel, setOllamaModel] = useState(() => localStorage.getItem('kyra_ollama_model') || 'llama3.2');
  const [ollamaStatus, setOllamaStatus] = useState({ state: 'idle', message: '', models: [] });
  const [geminiStatus, setGeminiStatus] = useState({ state: 'idle', message: '' });

  const [confettiEnabled, setConfettiEnabled] = useState(() => {
    return localStorage.getItem('kyra_confetti') === 'true';
  });

  const [projectTitle, setProjectTitle] = useState(activeProject?.title || '');
  const [projectCategory, setProjectCategory] = useState(activeProject?.category || '');
  const [projectDesc, setProjectDesc] = useState(activeProject?.description || '');
  const [projectStartDate, setProjectStartDate] = useState('');
  const [projectEndDate, setProjectEndDate] = useState('');
  const [isSavingProject, setIsSavingProject] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeletingProject, setIsDeletingProject] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    if (activeProject) {
      setProjectTitle(activeProject.title || '');
      setProjectCategory(activeProject.category || 'Software Engineering');
      setProjectDesc(activeProject.description || '');
      setProjectStartDate(activeProject.startDate ? new Date(activeProject.startDate).toISOString().split('T')[0] : '');
      setProjectEndDate(activeProject.endDate ? new Date(activeProject.endDate).toISOString().split('T')[0] : '');
    }
  }, [activeProject]);

  useEffect(() => {
    api.testOllama(ollamaUrl, ollamaModel)
      .then((res) => {
        if (res.valid) {
          setOllamaStatus({ state: 'success', message: res.message, models: res.models || [] });
        } else {
          setOllamaStatus({ state: 'idle', message: 'Ollama is offline. Start it with `ollama serve` or Docker.', models: [] });
        }
      })
      .catch(() => {});
  }, []);

  const handleSelectProvider = (prov) => {
    setAiProvider(prov);
    localStorage.setItem('kyra_ai_provider', prov);
    setStatusMsg(`Switched AI Engine to ${prov === 'ollama' ? 'Ollama Local / Container' : 'Google Gemini Cloud'}`);
    setTimeout(() => setStatusMsg(''), 3000);
  };

  const handleSaveOllama = async () => {
    try {
      setOllamaStatus({ state: 'testing', message: `Connecting to Ollama at ${ollamaUrl}...`, models: [] });
      const res = await api.testOllama(ollamaUrl, ollamaModel);
      if (res.valid) {
        localStorage.setItem('kyra_ollama_url', ollamaUrl);
        localStorage.setItem('kyra_ollama_model', ollamaModel);
        setOllamaStatus({ state: 'success', message: res.message, models: res.models || [] });
        setStatusMsg('Ollama configuration saved!');
      } else {
        setOllamaStatus({ state: 'error', message: res.error || 'Connection failed', models: [] });
      }
    } catch (err) {
      setOllamaStatus({ state: 'error', message: err.message, models: [] });
    }
    setTimeout(() => setStatusMsg(''), 3500);
  };

  const handleTestGemini = async () => {
    if (!geminiKey.trim()) {
      setGeminiStatus({ state: 'error', message: 'Please enter a Gemini API key first.' });
      return;
    }
    try {
      setGeminiStatus({ state: 'testing', message: `Verifying with Google (${geminiModel})...` });
      const res = await api.testGeminiKey(geminiKey.trim(), geminiModel);
      if (res.valid) {
        localStorage.setItem('kyra_gemini_key', geminiKey.trim());
        localStorage.setItem('kyra_gemini_model', res.model || geminiModel);
        if (res.model) setGeminiModel(res.model);
        setGeminiStatus({ state: 'success', message: res.message });
        handleSelectProvider('gemini');
      } else {
        setGeminiStatus({ state: 'error', message: res.error || 'Invalid API key' });
      }
    } catch (err) {
      setGeminiStatus({ state: 'error', message: err.message || 'Verification connection error' });
    }
  };

  const handleSaveAiKey = async (e) => {
    e.preventDefault();
    if (geminiKey.trim()) {
      localStorage.setItem('kyra_gemini_key', geminiKey.trim());
      localStorage.setItem('kyra_gemini_model', geminiModel.trim() || 'gemini-2.5-flash');
      handleSelectProvider('gemini');
      await handleTestGemini();
    } else {
      localStorage.removeItem('kyra_gemini_key');
      setGeminiStatus({ state: 'idle', message: 'Gemini key removed.' });
      setStatusMsg('Gemini key removed.');
      setTimeout(() => setStatusMsg(''), 3500);
    }
  };

  const handleToggleConfetti = () => {
    const next = !confettiEnabled;
    setConfettiEnabled(next);
    localStorage.setItem('kyra_confetti', String(next));
  };

  const handleUpdateProject = async (e) => {
    e.preventDefault();
    if (!activeProject) return;
    try {
      setIsSavingProject(true);
      const updated = await api.updateProject(activeProject.id, {
        title: projectTitle.trim(),
        category: projectCategory.trim(),
        description: projectDesc.trim(),
        startDate: projectStartDate ? new Date(projectStartDate).toISOString() : null,
        endDate: projectEndDate ? new Date(projectEndDate).toISOString() : null,
      });
      setActiveProject(updated);
      const all = await api.getProjects();
      setProjects(all);
      setStatusMsg('Project details & timeline updated successfully!');
      setTimeout(() => setStatusMsg(''), 3500);
    } catch (err) {
      console.error('Failed to update project:', err);
    } finally {
      setIsSavingProject(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!activeProject) return;
    try {
      setIsDeletingProject(true);
      await api.deleteProject(activeProject.id);
      const all = await api.getProjects();
      setProjects(all);
      if (all.length > 0) {
        setActiveProject(all[0]);
      } else {
        setActiveProject(null);
      }
      setShowDeleteConfirm(false);
      setStatusMsg('Project deleted successfully.');
      setTimeout(() => setStatusMsg(''), 3500);
    } catch (err) {
      console.error('Failed to delete project:', err);
    } finally {
      setIsDeletingProject(false);
    }
  };

  return (
    <div className="flex h-full flex-col p-4 sm:p-6 space-y-6 overflow-y-auto">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <Settings className="h-5 w-5 text-kyra-700 dark:text-sky-400" />
            <span>Application & Project Settings</span>
          </h2>
          <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
            Configure the 3-theme Glassmorphism system, UX preferences, and AI credentials.
          </p>
        </div>

        {statusMsg && (
          <div className="glass-active flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold">
            <CheckCircle2 className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400" />
            <span>{statusMsg}</span>
          </div>
        )}
      </div>

      {/* Section 1: 3-Theme Glassmorphism Appearance */}
      <div className="glass-column rounded-3xl p-6 space-y-4">
        <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100 flex items-center gap-2">
          <Snowflake className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
          <span>Glassmorphism Appearance (3 Themes)</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {themes.map((item) => {
            const Icon = THEME_ICONS[item.id] || Snowflake;
            const isSelected = theme === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTheme(item.id)}
                className={`flex flex-col items-start rounded-2xl p-4 text-left transition-all duration-200 ${
                  isSelected
                    ? 'glass-active'
                    : 'glass-card-surface hover:-translate-y-0.5'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-white/60 dark:border-white/15 shadow-sm overflow-hidden"
                      style={{ backgroundColor: item.previewBg }}
                    >
                      <div
                        className="absolute inset-1 rounded-lg flex items-center justify-center backdrop-blur-sm border border-white/40"
                        style={{ backgroundColor: item.previewGlass }}
                      >
                        <Icon className="h-4 w-4" style={{ color: item.previewAccent }} />
                      </div>
                    </div>
                    <span className="font-bold text-xs text-slate-900 dark:text-zinc-100">{item.name}</span>
                  </div>
                  {isSelected && <CheckCircle2 className="h-4 w-4 text-kyra-700 dark:text-sky-400" />}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                  {item.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 2: UX Preferences */}
      <div className="glass-column rounded-3xl p-6 space-y-4">
        <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
          <span>User Experience & Celebrations</span>
        </h3>

        <div className="app-card-subtle flex items-center justify-between p-4 text-xs">
          <div>
            <p className="font-semibold text-slate-900 dark:text-zinc-100">Confetti Celebration Particles</p>
            <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
              Launch celebratory icy particle bursts when moving tasks to Done or committing code deliverables.
            </p>
          </div>

          <button
            type="button"
            onClick={handleToggleConfetti}
            className={`relative inline-flex h-6 w-11 items-center rounded-full border glass-divider transition-colors ${
              confettiEnabled ? 'bg-ice-navy dark:bg-sky-500' : 'glass-track'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                confettiEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Section 3: AI Engine Configuration */}
      <div className="glass-column rounded-3xl p-6 space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <Cpu className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
            <span>kyraAI Intelligence Engine</span>
          </h3>
          <span className="glass-control rounded-full px-3 py-0.5 text-[10px] font-mono font-semibold">
            {aiProvider === 'ollama' ? 'Ollama (Local / Container)' : 'Google Gemini (Cloud Token)'}
          </span>
        </div>

        <div className="glass-subpanel grid grid-cols-2 gap-2 p-1.5 rounded-2xl text-xs max-w-md">
          <button
            type="button"
            onClick={() => handleSelectProvider('ollama')}
            className={`flex items-center justify-center gap-2 py-2 rounded-xl font-bold transition-all ${
              aiProvider === 'ollama'
                ? 'bg-ice-navy dark:bg-sky-700 text-white shadow-sm'
                : 'text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Server className="h-3.5 w-3.5" />
            <span>Ollama (Local/Docker)</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectProvider('gemini')}
            className={`flex items-center justify-center gap-2 py-2 rounded-xl font-bold transition-all ${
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
          <div className="space-y-4 pt-1">
            <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
              Run private local AI without API tokens, limits, or cloud fees. Works directly with your local Ollama installation or containerized deployment.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1 text-xs">
                  Ollama Endpoint URL
                </label>
                <div className="relative">
                  <Server className="absolute left-3 top-2.5 h-4 w-4 text-slate-600 dark:text-zinc-400" />
                  <input
                    type="text"
                    placeholder="http://localhost:11434"
                    value={ollamaUrl}
                    onChange={(e) => setOllamaUrl(e.target.value)}
                    className="app-input py-2 pl-9 pr-3 font-mono text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1 text-xs">
                  Target Model
                </label>
                <input
                  type="text"
                  placeholder="llama3.2"
                  value={ollamaModel}
                  onChange={(e) => setOllamaModel(e.target.value)}
                  className="app-input py-2 px-3 font-mono text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-600 dark:text-zinc-400 font-medium mr-1">Popular Models:</span>
              {['llama3.2', 'llama3.1', 'mistral', 'deepseek-r1:7b', 'qwen2.5-coder'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => { setOllamaModel(m); localStorage.setItem('kyra_ollama_model', m); }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-mono transition-all ${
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
              <div className="app-card-subtle p-3 space-y-2">
                <span className="text-xs font-bold text-kyra-800 dark:text-sky-300 block">
                  Detected Local Models ({ollamaStatus.models.length}):
                </span>
                <div className="flex flex-wrap gap-2">
                  {ollamaStatus.models.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => { setOllamaModel(m); localStorage.setItem('kyra_ollama_model', m); }}
                      className={`rounded-lg px-2.5 py-1 text-xs font-mono transition-all ${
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

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleSaveOllama}
                disabled={ollamaStatus.state === 'testing'}
                className="app-btn-primary rounded-xl px-5 py-2.5 text-xs disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${ollamaStatus.state === 'testing' ? 'animate-spin' : ''}`} />
                <span>{ollamaStatus.state === 'testing' ? 'Checking...' : 'Save & Verify Ollama'}</span>
              </button>
            </div>

            {ollamaStatus.message && (
              <div className="app-card-subtle flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-900 dark:text-zinc-100">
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

            <div className="app-card-subtle rounded-2xl p-3.5 text-xs text-slate-700 dark:text-zinc-300 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-zinc-100">
                <Terminal className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400" />
                <span>Ready for local run or Docker container:</span>
              </div>
              <p>• Local run: <code className="glass-badge font-mono px-1.5 py-0.5 rounded font-semibold">ollama run llama3.2</code></p>
              <p>• Docker run: <code className="glass-badge font-mono px-1.5 py-0.5 rounded">docker run -d -v ollama:/root/.ollama -p 11434:11434 --name kyra-ollama ollama/ollama</code></p>
            </div>
          </div>
        )}

        {aiProvider === 'gemini' && (
          <form onSubmit={handleSaveAiKey} className="space-y-4 pt-1 text-xs">
            <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
              Connect Google Gemini models (Gemini 2.5 Flash, Gemini 2.0 Flash) using your free API key from Google AI Studio.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1 text-xs">
                  Gemini API Key
                </label>
                <div className="relative">
                  <Key className="absolute left-3 top-2.5 h-4 w-4 text-slate-600 dark:text-zinc-400" />
                  <input
                    type="password"
                    placeholder="AIzaSy..."
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                    className="app-input py-2 pl-9 pr-3 font-mono text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1 text-xs">
                  Target Model
                </label>
                <input
                  type="text"
                  placeholder="gemini-2.5-flash"
                  value={geminiModel}
                  onChange={(e) => setGeminiModel(e.target.value)}
                  className="app-input py-2 px-3 font-mono text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-600 dark:text-zinc-400 font-medium mr-1">Recommended:</span>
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
                  onClick={() => {
                    setGeminiModel(m.id);
                    localStorage.setItem('kyra_gemini_model', m.id);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-mono transition-all ${
                    geminiModel === m.id
                      ? 'bg-ice-navy dark:bg-sky-700 text-white font-bold'
                      : 'glass-control'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={geminiStatus.state === 'testing'}
                className="app-btn-primary rounded-xl px-5 py-2 text-xs disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${geminiStatus.state === 'testing' ? 'animate-spin' : ''}`} />
                <span>{geminiStatus.state === 'testing' ? 'Verifying with Google...' : 'Save & Verify Key'}</span>
              </button>
            </div>

            {geminiStatus.message && (
              <div className="app-card-subtle flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-900 dark:text-zinc-100">
                {geminiStatus.state === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-kyra-700 dark:text-sky-400" />
                ) : geminiStatus.state === 'error' ? (
                  <AlertCircle className="h-4 w-4 shrink-0 text-kyra-900 dark:text-sky-300" />
                ) : (
                  <Sparkles className="h-4 w-4 shrink-0 text-kyra-700 dark:text-sky-400" />
                )}
                <span>{geminiStatus.message}</span>
              </div>
            )}
          </form>
        )}
      </div>

      {/* Section 4: Active Project Metadata & Timeline */}
      <div className="glass-column rounded-3xl p-6 space-y-6">
        <div className="flex items-center justify-between border-b glass-divider pb-4">
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <FolderCog className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
              <span>Project Settings & Timeline: {activeProject?.title || 'None Selected'}</span>
            </h3>
            <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
              Manage project identity, execution window, and lifecycle configuration.
            </p>
          </div>
          {activeProject && (
            <span className="glass-badge font-mono text-xs px-2.5 py-1 rounded-lg font-semibold">
              {activeProject.key}
            </span>
          )}
        </div>

        {activeProject && <ExtensionConnectionCard project={activeProject} />}

        {activeProject ? (
          <form onSubmit={handleUpdateProject} className="space-y-4 text-xs">
            {!canUpdateProject && <AdminOnlyHint label="Read-only: only Owners & Admins can edit project settings" />}
            <fieldset disabled={!canUpdateProject} className="space-y-4 disabled:opacity-70">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Project Name</label>
                <input
                  type="text"
                  required
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  className="app-input py-2 text-xs"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Category</label>
                <select
                  value={projectCategory}
                  onChange={(e) => setProjectCategory(e.target.value)}
                  className="glass-control w-full rounded-xl px-3.5 py-2 text-xs focus:outline-none"
                >
                  <option value="College Capstone Project">College Capstone Project</option>
                  <option value="Startup MVP">Startup MVP</option>
                  <option value="Software Engineering">Software Engineering</option>
                  <option value="Research & AI">Research & AI</option>
                </select>
              </div>
            </div>

            <div className="app-card-subtle rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-zinc-100">
                <Calendar className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
                <span>Project Schedule & Milestones</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1 text-xs">
                    Start Date
                  </label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-600 dark:text-zinc-400" />
                    <input
                      type="date"
                      value={projectStartDate}
                      onChange={(e) => setProjectStartDate(e.target.value)}
                      className="app-input py-2 pl-9 pr-3 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1 text-xs">
                    Target Deadline / End Date
                  </label>
                  <div className="relative">
                    <Clock className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-600 dark:text-zinc-400" />
                    <input
                      type="date"
                      value={projectEndDate}
                      onChange={(e) => setProjectEndDate(e.target.value)}
                      className="app-input py-2 pl-9 pr-3 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Description</label>
              <textarea
                rows={3}
                value={projectDesc}
                onChange={(e) => setProjectDesc(e.target.value)}
                className="app-input py-2 text-xs resize-none"
              />
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={isSavingProject}
                className="app-btn-primary rounded-xl px-5 py-2 text-xs disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>{isSavingProject ? 'Saving...' : 'Update Project Details'}</span>
              </button>
            </div>
          </fieldset>
          </form>
        ) : (
          <p className="text-xs text-slate-600 dark:text-zinc-400">No project currently active.</p>
        )}

        {activeProject && (
          <div className="mt-6 pt-6 border-t glass-divider">
            <div className="rounded-2xl border border-kyra-800/25 dark:border-white/10 bg-kyra-900/10 dark:bg-white/[0.04] p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-zinc-100">
                  <AlertTriangle className="h-4 w-4 text-kyra-900 dark:text-sky-400 shrink-0" />
                  <span>Workspace Removal: Delete Project</span>
                </div>
                <p className="text-xs text-slate-700 dark:text-zinc-300 mt-1 max-w-xl">
                  Permanently delete <strong className="text-slate-900 dark:text-zinc-100">"{activeProject.title}"</strong>, including all associated tasks, timeline milestones, repository files, and team access. This action cannot be undone.
                </p>
              </div>

              {!showDeleteConfirm ? (
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(true)}
                  disabled={!canDeleteProject}
                  title={canDeleteProject ? 'Delete project' : 'Only Owners & Admins can delete the project'}
                  className="app-btn-primary shrink-0 rounded-xl px-4 py-2.5 text-xs"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Project</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(false)}
                    className="app-btn-secondary rounded-xl px-3.5 py-2 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteProject}
                    disabled={isDeletingProject}
                    className="app-btn-primary rounded-xl px-4 py-2 text-xs disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{isDeletingProject ? 'Deleting...' : 'Confirm Delete'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
