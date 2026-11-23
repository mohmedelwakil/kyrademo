import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import {
  X,
  Sparkles,
  Zap,
  CheckCircle2,
  Cpu
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { api } from '../../api';
import { useProjectPermissions } from '../../features/auth/permissions';
import { AdminOnlyHint } from '../../features/auth/Can';

export default function AiTaskGeneratorModal() {
  const {
    isAiGeneratorOpen,
    setIsAiGeneratorOpen,
    activeProject,
    refreshProjectData
  } = useProject();
  const { can } = useProjectPermissions();
  const canApprove = can('ai:approve');
  const [error, setError] = useState('');

  const [activeProvider, setActiveProvider] = useState(() => localStorage.getItem('kyra_ai_provider') || 'ollama');
  const [promptText, setPromptText] = useState('');
  const [generatedTasks, setGeneratedTasks] = useState([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isAddingToBoard, setIsAddingToBoard] = useState(false);

  const handleSwitchProvider = (prov) => {
    setActiveProvider(prov);
    localStorage.setItem('kyra_ai_provider', prov);
  };

  if (!isAiGeneratorOpen) return null;

  const handleGenerate = async (e) => {
    if (e) e.preventDefault();
    if (!promptText.trim()) return;

    try {
      setIsGenerating(true);
      setError('');
      const res = await api.aiBreakdown(promptText.trim(), activeProject?.id);
      setGeneratedTasks(res.tasks || []);
    } catch (err) {
      setError(err.message);
      console.error('Failed to generate tasks:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAddAllToBoard = async () => {
    if (!activeProject || generatedTasks.length === 0 || !canApprove) return;

    try {
      setIsAddingToBoard(true);
      setError('');
      // Human-in-the-loop: persist exactly the previewed tasks (no regeneration).
      await api.approveAiTasks(activeProject.id, generatedTasks);

      confetti({
        particleCount: 60,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#1c4c8e', '#2e78d2', '#4e9af0', '#84bbf6', '#bae6fd']
      });

      refreshProjectData();
      setIsAiGeneratorOpen(false);
      setGeneratedTasks([]);
      setPromptText('');
    } catch (err) {
      setError(err.message);
      console.error('Failed to save generated tasks to board:', err);
    } finally {
      setIsAddingToBoard(false);
    }
  };

  const sampleIdeas = [
    'Student grade viewer and GPA calculation dashboard',
    'Real-time WebSocket team chat with file attachments',
    'JWT authentication with Google OAuth and password reset',
    'REST API for capstone project submissions and grading'
  ];

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) setIsAiGeneratorOpen(false);
      }}
      className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-6 bg-black/45 backdrop-blur-md animate-fade-in"
    >
      <div className="glass-modal relative flex max-h-[88vh] sm:max-h-[90vh] w-full max-w-3xl flex-col rounded-3xl overflow-hidden my-auto animate-spring-modal">
        <div className="glass-column-header flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="glass-badge rounded-xl p-2">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-zinc-100">AI Agile Feature Decomposer</h3>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                Transform any feature idea into ready-to-code Kanban cards.
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsAiGeneratorOpen(false)}
            className="rounded-xl p-1.5 text-slate-600 dark:text-zinc-400 glass-hover hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="app-card-subtle flex items-center justify-between p-2.5 text-xs">
            <div className="flex items-center gap-1.5 text-slate-700 dark:text-zinc-300">
              <Cpu className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400" />
              <span className="text-[11px] font-semibold">Active AI Engine:</span>
            </div>
            <div className="glass-subpanel flex items-center rounded-xl p-0.5">
              <button
                type="button"
                onClick={() => handleSwitchProvider('ollama')}
                className={`px-2.5 py-1 rounded-lg font-semibold text-[10px] transition-all ${
                  activeProvider === 'ollama'
                    ? 'bg-ice-navy dark:bg-sky-500 text-white shadow-xs'
                    : 'text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Ollama (Local)
              </button>
              <button
                type="button"
                onClick={() => handleSwitchProvider('gemini')}
                className={`px-2.5 py-1 rounded-lg font-semibold text-[10px] transition-all ${
                  activeProvider === 'gemini'
                    ? 'bg-ice-navy dark:bg-sky-500 text-white shadow-xs'
                    : 'text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Gemini (Cloud)
              </button>
            </div>
          </div>

          <form onSubmit={handleGenerate} className="space-y-3">
            <label className="text-xs font-semibold text-slate-800 dark:text-zinc-200 block">
              Describe what feature you want to build:
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="e.g. Interactive student campus map with geolocation and route planning..."
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                className="app-input flex-1 px-4 py-2.5 text-xs"
              />
              <button
                type="submit"
                disabled={isGenerating || !promptText.trim()}
                className="app-btn-primary rounded-xl px-5 py-2.5 text-xs disabled:opacity-50"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>{isGenerating ? 'Analyzing...' : 'Decompose'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[10px] text-slate-600 dark:text-zinc-400 font-medium">Try an example:</span>
              {sampleIdeas.map((idea, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setPromptText(idea)}
                  className="glass-control rounded-lg px-2.5 py-0.5 text-[10px]"
                >
                  {idea}
                </button>
              ))}
            </div>
          </form>

          {generatedTasks.length > 0 && (
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between border-b glass-divider pb-2">
                <span className="text-xs font-bold text-slate-900 dark:text-zinc-100 uppercase tracking-wider">
                  Generated Agile Tasks ({generatedTasks.length})
                </span>
                <span className="text-xs font-mono text-kyra-800 dark:text-sky-300 font-bold">
                  {generatedTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0)} Total Story Points
                </span>
              </div>

              <div className="space-y-3">
                {generatedTasks.map((t, idx) => (
                  <div
                    key={idx}
                    className="glass-card-surface rounded-xl p-4 text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="font-semibold text-slate-900 dark:text-zinc-100 text-sm">{t.title}</h4>
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-flex items-center gap-1 rounded-full border border-cyan-400/40 bg-cyan-400/10 px-2 py-0.5 text-[10px] font-bold text-cyan-800 dark:text-cyan-200"
                          title="AI-generated suggestion — pending human approval"
                        >
                          <Sparkles className="h-3 w-3" aria-hidden="true" /> AI · Pending
                        </span>
                        <span className="glass-subpanel rounded px-1.5 py-0.5 font-mono text-[10px] text-slate-700 dark:text-zinc-300 font-semibold">
                          {t.storyPoints || 3} pts
                        </span>
                        <span className="glass-badge rounded px-2 py-0.5 text-[10px] font-bold">
                          {t.priority}
                        </span>
                      </div>
                    </div>

                    <p className="text-slate-600 dark:text-zinc-400 text-xs leading-relaxed">{t.description}</p>

                    {t.subtasks && t.subtasks.length > 0 && (
                      <div className="pt-2 border-t glass-divider space-y-1">
                        <p className="text-[10px] font-bold text-slate-600 dark:text-zinc-400 uppercase">Subtasks Checklist</p>
                        {t.subtasks.map((st, sIdx) => (
                          <div key={sIdx} className="flex items-center gap-2 text-[11px] text-slate-800 dark:text-zinc-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-kyra-600 dark:bg-sky-400 shrink-0"></span>
                            <span>{typeof st === 'string' ? st : st.title}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {generatedTasks.length > 0 && (
          <div className="glass-column-header border-t glass-divider p-4 flex items-center justify-between gap-3">
            <span className="text-xs text-slate-700 dark:text-zinc-300">
              {error ? (
                <span role="alert" className="text-rose-700 dark:text-rose-300">{error}</span>
              ) : canApprove ? (
                <>Review, then approve into <strong className="text-slate-900 dark:text-zinc-100">{activeProject?.title}</strong> → <strong>To Do</strong></>
              ) : (
                <>Suggestions are previews. A Project Owner or Admin must approve them.</>
              )}
            </span>
            {canApprove ? (
              <button
                onClick={handleAddAllToBoard}
                disabled={isAddingToBoard}
                className="app-btn-primary rounded-xl px-5 py-2 text-xs"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{isAddingToBoard ? 'Approving...' : 'Approve & Add to Board'}</span>
              </button>
            ) : (
              <AdminOnlyHint label="Approval: admins only" />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
