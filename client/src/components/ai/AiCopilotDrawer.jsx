import React, { useState, useEffect, useRef } from 'react';
import ModalPresence from '../common/ModalPresence';
import {
  Bot,
  X,
  Send,
  Sparkles,
  Cpu
} from 'lucide-react';
import AiBadge from '../common/AiBadge';
import { useProject } from '../../context/ProjectContext';
import { api } from '../../api';

export default function AiCopilotDrawer() {
  const {
    isAiCopilotOpen,
    setIsAiCopilotOpen,
    activeProject,
    activeUser,
    selectedTask,
  } = useProject();

  const [activeProvider, setActiveProvider] = useState(() => localStorage.getItem('kyra_ai_provider') || 'ollama');
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: `Hello! I'm **kyraAI**, your project management copilot.\n\nI can help you break down features, write clean Git commit messages, estimate story points, or explain technical architectures for your project.\n\nWhat can I assist you with today?`
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [aiStatus, setAiStatus] = useState(null);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    api.getAiStatus().then(setAiStatus).catch(console.error);
    setActiveProvider(localStorage.getItem('kyra_ai_provider') || 'ollama');
  }, [isAiCopilotOpen]);

  const handleSwitchProvider = (prov) => {
    setActiveProvider(prov);
    localStorage.setItem('kyra_ai_provider', prov);
    api.getAiStatus().then(setAiStatus).catch(console.error);
  };

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  const handleSend = async (messageText) => {
    const textToSend = messageText || input;
    if (!textToSend.trim()) return;

    setInput('');
    const newMessages = [...messages, { role: 'user', text: textToSend }];
    setMessages(newMessages);
    setLoading(true);
    scrollToBottom();

    try {
      // Context is assembled server-side, scoped to the caller's membership.
      const res = await api.aiChat(textToSend, {
        projectId: activeProject?.id,
        taskId: selectedTask?.id
      });

      setMessages((prev) => [...prev, { role: 'assistant', text: res.reply }]);
      scrollToBottom();
    } catch (err) {
      console.error('AI chat error:', err);
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: `Sorry, I encountered an issue: ${err.message}` }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const quickPrompts = [
    'How do I commit code to auto-resolve a task?',
    'Decompose a feature into Kanban tasks',
    'Tips for project presentation & sprint review'
  ];

  if (!isAiCopilotOpen) return <ModalPresence open={false} />;

  return (
    <ModalPresence open>
    <div className="glass-modal fixed inset-y-0 right-0 z-[10000] flex w-full max-w-md flex-col border-l glass-divider animate-slide-right">
      {/* Header */}
      <div className="glass-column-header flex items-center justify-between p-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-kyra-600 to-sky-400 p-0.5 shadow-glass-sm">
            <div className="flex h-full w-full items-center justify-center rounded-[10px] bg-white/95 dark:bg-zinc-900">
              <Bot className="h-4 w-4 text-kyra-700 dark:text-sky-400" />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-xs text-slate-900 dark:text-zinc-100">kyraAI Copilot</h3>
              <span className="glass-badge flex items-center gap-1 rounded-full px-2 py-0.2 text-[9px] font-semibold">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-500"></span>
                Active
              </span>
            </div>
            <p className="text-[10px] text-slate-600 dark:text-zinc-400">
              {aiStatus?.mode || 'Agile Project Assistant'}
            </p>
          </div>
        </div>

        <button
          onClick={() => setIsAiCopilotOpen(false)}
          className="rounded-xl p-1.5 text-slate-600 dark:text-zinc-400 glass-hover hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Quick AI Provider Switcher */}
      <div className="flex items-center justify-between border-b glass-divider px-4 py-2 glass-subpanel text-[11px]">
        <div className="flex items-center gap-1.5 text-slate-700 dark:text-zinc-300 font-semibold">
          <Cpu className="h-3.5 w-3.5 text-kyra-700 dark:text-sky-400" />
          <span>Engine:</span>
        </div>
        <div className="glass-subpanel flex items-center rounded-xl p-0.5">
          <button
            type="button"
            onClick={() => handleSwitchProvider('ollama')}
            className={`px-2.5 py-0.5 rounded-lg font-semibold text-[10px] transition-all ${
              activeProvider === 'ollama'
                ? 'bg-ice-navy dark:bg-sky-700 text-white shadow-xs'
                : 'text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Ollama (Local)
          </button>
          <button
            type="button"
            onClick={() => handleSwitchProvider('gemini')}
            className={`px-2.5 py-0.5 rounded-lg font-semibold text-[10px] transition-all ${
              activeProvider === 'gemini'
                ? 'bg-ice-navy dark:bg-sky-700 text-white shadow-xs'
                : 'text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Gemini (Cloud)
          </button>
        </div>
      </div>

      {selectedTask && (
        <div className="glass-active border-x-0 border-t-0 px-4 py-2 text-xs flex items-center justify-between">
          <span className="text-[11px] truncate">
            Context: <strong>[{selectedTask.key}]</strong> {selectedTask.title}
          </span>
          <button
            onClick={() => handleSend(`How should I implement and test ${selectedTask.key}: ${selectedTask.title}?`)}
            className="text-[10px] text-kyra-700 dark:text-sky-300 hover:underline shrink-0 ml-2 font-bold"
          >
            Ask about this task
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <span className="mb-1 flex items-center gap-1.5 px-1 text-[10px] font-medium text-slate-600 dark:text-zinc-400">
              {m.role === 'user' ? (activeUser?.name || 'You') : 'kyraAI'}
              {m.role !== 'user' && idx > 0 && <AiBadge label="Answer" />}
            </span>
            <div
              className={`rounded-2xl p-3.5 leading-relaxed max-w-[90%] ${
                m.role === 'user'
                  ? 'bg-ice-navy/95 dark:bg-sky-600/90 text-white border border-white/25 rounded-tr-none shadow-glass-sm'
                  : 'glass-card-surface text-slate-900 dark:text-zinc-100 rounded-tl-none'
              }`}
            >
              <div className="whitespace-pre-wrap">{m.text}</div>
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex items-center gap-2 text-slate-600 dark:text-zinc-400 text-xs py-2">
            <Sparkles className="h-3.5 w-3.5 animate-pulse text-kyra-700 dark:text-sky-400" />
            <span>kyraAI is thinking...</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="px-4 py-2.5 border-t glass-divider glass-subpanel">
        <p className="text-[10px] uppercase tracking-wider text-slate-600 dark:text-zinc-400 mb-1.5 font-bold">
          Quick Prompts
        </p>
        <div className="flex flex-wrap gap-1.5">
          {quickPrompts.map((p, i) => (
            <button
              key={i}
              onClick={() => handleSend(p)}
              className="glass-control rounded-lg px-2.5 py-1 text-[10px] text-left truncate max-w-full"
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="glass-column-header p-3 border-t glass-divider flex items-center gap-2"
      >
        <input
          type="text"
          placeholder="Ask kyraAI anything about your project..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className="app-input flex-1 py-2 text-xs"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="app-btn-primary h-9 w-9 p-0 rounded-xl disabled:opacity-50 shrink-0"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
    </ModalPresence>
  );
}
