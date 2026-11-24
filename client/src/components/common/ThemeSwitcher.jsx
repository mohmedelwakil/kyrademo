import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Snowflake, CloudSnow, Moon, Check, ChevronDown } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

const THEME_ICONS = {
  icy: Snowflake,
  mist: CloudSnow,
  dark: Moon,
};

export default function ThemeSwitcher() {
  const { theme, themes, setTheme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 0, right: 0 });
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  const ActiveIcon = THEME_ICONS[theme] || Snowflake;
  const activeMeta = themes.find((t) => t.id === theme) || themes[0];

  const updatePosition = () => {
    if (btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      setMenuPos({
        top: rect.bottom + 10,
        right: Math.max(12, window.innerWidth - rect.right),
      });
    }
  };

  const handleToggle = () => {
    if (!isOpen) {
      updatePosition();
    }
    setIsOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!isOpen) return;
    // Focus the selected theme so the menu is usable from the keyboard.
    requestAnimationFrame(() => (menuRef.current?.querySelector('[aria-checked="true"]') || menuRef.current?.querySelector('button'))?.focus());
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        btnRef.current?.focus();
      }
    };
    const handleResize = () => updatePosition();
    window.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleResize);
    };
  }, [isOpen]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={handleToggle}
        className={`flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition-all duration-200 ${
          isOpen
            ? 'glass-active'
            : 'glass-control text-slate-800 dark:text-zinc-200'
        }`}
        title={`Theme: ${activeMeta.name}`}
        aria-expanded={isOpen}
        aria-haspopup="menu"
      >
        <ActiveIcon
          className={`h-3.5 w-3.5 transition-transform duration-300 ${
            isOpen ? 'rotate-12 scale-110' : ''
          } text-kyra-700 dark:text-sky-400`}
        />
        <span className="hidden lg:inline text-[11px]">{activeMeta.name}</span>
        <ChevronDown
          className={`h-3 w-3 text-slate-600 dark:text-zinc-400 transition-transform duration-300 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[9000]"
              onClick={() => setIsOpen(false)}
            />
            <div
              ref={menuRef}
              role="menu"
              style={{
                top: menuPos.top,
                right: menuPos.right,
                transformOrigin: 'top right',
              }}
              className="glass-dropdown fixed z-[99999] w-72 p-2 space-y-1 animate-spring-pop"
            >
              <div className="px-2.5 py-1.5 flex items-center justify-between border-b border-white/50 dark:border-white/10 mb-1">
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-600 dark:text-zinc-400">
                  Appearance Theme
                </span>
                <span className="text-[10px] font-mono text-kyra-700 dark:text-sky-400 font-semibold">
                  3 Modes
                </span>
              </div>

              {themes.map((item) => {
                const Icon = THEME_ICONS[item.id] || Snowflake;
                const isSelected = theme === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    onClick={() => {
                      setTheme(item.id);
                      setIsOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 text-left transition-all duration-200 ${
                      isSelected
                        ? 'glass-active'
                        : 'text-slate-700 dark:text-zinc-300 glass-hover border border-transparent hover:translate-x-0.5'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {/* Dual-layer mini glass swatch */}
                      <div
                        className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/70 dark:border-white/15 shadow-sm overflow-hidden"
                        style={{ backgroundColor: item.previewBg }}
                      >
                        <div
                          className="absolute inset-1 rounded-lg flex items-center justify-center backdrop-blur-sm border border-white/50"
                          style={{ backgroundColor: item.previewGlass }}
                        >
                          <Icon
                            className="h-3.5 w-3.5"
                            style={{ color: item.previewAccent }}
                          />
                        </div>
                      </div>

                      <div className="min-w-0">
                        <p className="text-xs font-bold leading-tight text-slate-900 dark:text-zinc-100">
                          {item.name}
                        </p>
                        <p className="text-[10px] text-slate-600 dark:text-zinc-400 truncate mt-0.5">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    {isSelected && (
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-kyra-600/15 dark:bg-sky-400/20 text-kyra-700 dark:text-sky-300">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </>,
          document.body
        )}
    </>
  );
}
