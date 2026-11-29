import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { Copy, Check } from 'lucide-react';

function CodeBlock({ inline, className, children, ...props }) {
  const [copied, setCopied] = useState(false);
  const raw = String(children || '').replace(/\n$/, '');
  const isMultiline = !inline && (Boolean(className) || raw.includes('\n'));

  if (!isMultiline) {
    return (
      <code
        className="rounded-md border border-slate-300/60 bg-white/60 px-1.5 py-0.5 font-mono text-[12px] text-kyra-800 dark:border-cyan-300/15 dark:bg-white/10 dark:text-cyan-200"
        {...props}
      >
        {children}
      </code>
    );
  }

  const langMatch = /language-(\w+)/.exec(className || '');
  const lang = langMatch?.[1] || 'code';

  const handleCopy = () => {
    navigator.clipboard.writeText(raw);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="my-3.5 overflow-hidden rounded-xl border border-slate-300/60 bg-slate-900/90 text-slate-100 dark:border-cyan-300/15 dark:bg-black/65">
      <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-1.5 text-[11px] font-mono text-slate-300">
        <span>{lang}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-sans font-semibold text-slate-200 hover:bg-white/10 transition-colors"
        >
          {copied ? <Check className="h-3 w-3 text-cyan-300" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed">
        <code {...props}>{raw}</code>
      </pre>
    </div>
  );
}

const markdownComponents = {
  h1: ({ children }) => (
    <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-zinc-100 pb-2.5 mb-4 border-b glass-divider">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100 mt-6 mb-2.5 pb-1.5 border-b glass-divider">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-zinc-100 mt-4 mb-2">
      {children}
    </h3>
  ),
  p: ({ children }) => (
    <p className="text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-zinc-300 mb-3 last:mb-0">
      {children}
    </p>
  ),
  ul: ({ children }) => (
    <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-zinc-300 mb-3">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="list-decimal pl-5 space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-zinc-300 mb-3">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="my-3 border-l-4 border-kyra-500/60 dark:border-cyan-400/50 bg-white/35 dark:bg-white/5 rounded-r-xl px-4 py-2.5 text-xs sm:text-sm italic text-slate-700 dark:text-zinc-300">
      {children}
    </blockquote>
  ),
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-semibold text-kyra-700 underline decoration-kyra-500/40 underline-offset-2 hover:text-kyra-900 dark:text-cyan-300 dark:hover:text-cyan-200"
    >
      {children}
    </a>
  ),
  hr: () => <hr className="my-5 glass-divider" />,
  code: CodeBlock
};

export default function MarkdownViewer({ content = '' }) {
  if (!content || !content.trim()) {
    return (
      <p className="text-xs italic text-slate-500 dark:text-zinc-400">
        This README.md file is currently empty.
      </p>
    );
  }

  return (
    <div className="kyra-markdown text-left">
      <ReactMarkdown components={markdownComponents}>{content}</ReactMarkdown>
    </div>
  );
}
