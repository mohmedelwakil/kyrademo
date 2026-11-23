import React, { useState, useEffect, useRef } from 'react';
import {
  MessageSquare,
  Send,
  Users,
  ExternalLink
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { api } from '../../api';
import { socket } from '../../socket';

export default function TeamChat() {
  const {
    activeProject,
    users,
    activeUser,
    tasks,
    setSelectedTask
  } = useProject();

  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    if (activeProject?.id) {
      loadMessages(activeProject.id);
    }
  }, [activeProject?.id]);

  const loadMessages = async (projectId) => {
    try {
      setLoading(true);
      const data = await api.getChatMessages(projectId);
      setMessages(data);
      scrollToBottom();
    } catch (err) {
      console.error('Failed to load chat messages:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const handleIncomingMessage = (msg) => {
      if (msg.projectId === activeProject?.id) {
        setMessages((prev) => [...prev, msg]);
        scrollToBottom();
      }
    };

    socket.on('chat:message', handleIncomingMessage);
    return () => {
      socket.off('chat:message', handleIncomingMessage);
    };
  }, [activeProject?.id]);

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!inputText.trim() || !activeUser || !activeProject) return;

    const textToSend = inputText.trim();
    setInputText('');

    try {
      await api.sendChatMessage(activeProject.id, {
        message: textToSend,
        userId: activeUser.id
      });
    } catch (err) {
      console.error('Failed to send chat message:', err);
    }
  };

  const handleOpenTask = (taskKey) => {
    const task = tasks.find((t) => t.key === taskKey);
    if (task) {
      setSelectedTask(task);
    }
  };

  const renderMessageContent = (text, isMe) => {
    const parts = text.split(/(#[A-Za-z0-9]+-\d+)/g);
    return parts.map((part, index) => {
      if (part.startsWith('#')) {
        const key = part.slice(1);
        return (
          <button
            key={index}
            onClick={() => handleOpenTask(key)}
            className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-mono font-bold transition-colors mx-0.5 ${
              isMe
                ? 'bg-white/20 text-white hover:bg-white/30'
                : 'glass-badge hover:opacity-85'
            }`}
          >
            <span>{part}</span>
            <ExternalLink className="h-2.5 w-2.5 opacity-80" />
          </button>
        );
      }
      return <span key={index}>{part}</span>;
    });
  };

  return (
    <div className="flex h-full flex-col p-4 sm:p-6 space-y-4 overflow-hidden">
      <div className="glass-column flex items-center justify-between p-4 rounded-2xl">
        <div className="flex items-center gap-3">
          <div className="glass-badge rounded-xl p-2">
            <MessageSquare className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <span>{activeProject?.title} Channel</span>
              <span className="flex h-2 w-2 rounded-full bg-sky-500"></span>
            </h2>
            <p className="text-[11px] text-slate-600 dark:text-zinc-400">
              Live collaboration for project teams. Mention tasks with{' '}
              <code className="text-kyra-800 dark:text-sky-300 font-bold">#CAMPUS-101</code>!
            </p>
          </div>
        </div>

        <div className="glass-control rounded-xl px-3 py-1.5 flex items-center gap-2 text-xs font-semibold">
          <Users className="h-4 w-4 text-kyra-600 dark:text-sky-400" />
          <span>{users.length} Members</span>
        </div>
      </div>

      <div className="grid flex-1 grid-cols-1 lg:grid-cols-12 gap-4 min-h-[400px] overflow-hidden">
        <div className="lg:col-span-9 glass-column rounded-2xl flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
            {loading ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-600 dark:text-zinc-400">
                Loading messages...
              </div>
            ) : messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center p-6 text-slate-600 dark:text-zinc-400 text-xs">
                <p className="font-semibold text-slate-800 dark:text-zinc-200">No messages yet in this project channel.</p>
                <p className="text-[11px] mt-1">Say hi to your team to start collaborating!</p>
              </div>
            ) : (
              messages.map((msg) => {
                const isMe = msg.userId === activeUser?.id;
                return (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-3 text-xs ${
                      isMe ? 'flex-row-reverse' : ''
                    }`}
                  >
                    <img
                      src={msg.user?.avatar || 'https://api.dicebear.com/7.x/bottts/svg?seed=u'}
                      alt={msg.user?.name}
                      className="h-8 w-8 rounded-full object-cover ring-1 ring-white/80 dark:ring-white/20 shrink-0 mt-0.5"
                    />

                    <div className={`max-w-[80%] flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                      <div className={`flex items-center gap-2 mb-1 ${isMe ? 'justify-end' : ''}`}>
                        <span className="font-semibold text-slate-900 dark:text-zinc-100 text-[11px]">
                          {msg.user?.name || 'Member'}
                        </span>
                        <span className="text-[10px] text-slate-600 dark:text-zinc-400">
                          {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      <div
                        className={`rounded-2xl px-4 py-2.5 leading-relaxed ${
                          isMe
                            ? 'bg-ice-navy/95 dark:bg-sky-600/90 text-white border border-white/25 rounded-tr-none shadow-glass-sm'
                            : 'glass-card-surface text-slate-900 dark:text-zinc-100 rounded-tl-none'
                        }`}
                      >
                        {renderMessageContent(msg.message, isMe)}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          <form
            onSubmit={handleSendMessage}
            className="glass-column-header p-3 border-t glass-divider flex items-center gap-2"
          >
            <input
              type="text"
              placeholder={`Message #${activeProject?.key || 'team'} as ${activeUser?.name || 'user'}... (use #CAMPUS-101 to link tasks)`}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              className="app-input flex-1 py-2.5 text-xs"
            />

            <button
              type="submit"
              className="app-btn-primary h-10 w-10 p-0 rounded-xl shrink-0"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>

        <div className="hidden lg:flex lg:col-span-3 glass-column rounded-2xl p-4 flex-col overflow-hidden">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-zinc-400 pb-2.5 mb-3 border-b glass-divider">
            Team Members ({users.length})
          </h3>

          <div className="flex-1 overflow-y-auto space-y-2">
            {users.map((u) => {
              const isCurrent = u.id === activeUser?.id;
              return (
                <div
                  key={u.id}
                  className={`flex items-center gap-2.5 rounded-xl p-2 text-xs transition-all duration-200 ${
                    isCurrent
                      ? 'glass-active'
                      : 'glass-hover border border-transparent'
                  }`}
                >
                  <div className="relative shrink-0">
                    <img
                      src={u.avatar}
                      alt={u.name}
                      className="h-7 w-7 rounded-full object-cover ring-1 ring-white/80 dark:ring-white/20"
                    />
                    <span className="absolute bottom-0 right-0 h-2 w-2 rounded-full bg-sky-500 ring-2 ring-white dark:ring-zinc-900"></span>
                  </div>

                  <div className="truncate">
                    <p className="font-semibold text-slate-900 dark:text-zinc-100 truncate text-xs">
                      {u.name} {isCurrent && <span className="text-[10px] text-kyra-700 dark:text-sky-300">(You)</span>}
                    </p>
                    <p className="text-[10px] text-slate-600 dark:text-zinc-400 truncate">{u.role}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
