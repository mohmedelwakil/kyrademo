import React, { createContext, useContext, useState, useEffect } from 'react';

const ThemeContext = createContext(null);

const STORAGE_KEY = 'kyra_theme_v3';

export const THEME_OPTIONS = [
  {
    id: 'icy',
    name: 'Icy Cool',
    description: 'Smooth cool icy light blue frosted glass',
    previewBg: '#d6e3f0',
    previewGlass: 'rgba(255,255,255,0.75)',
    previewAccent: '#2e78d2',
  },
  {
    id: 'mist',
    name: 'Mist Frost',
    description: 'Deep glacial mist with high-contrast glass',
    previewBg: '#c3d7eb',
    previewGlass: 'rgba(240,247,255,0.72)',
    previewAccent: '#1c4c8e',
  },
  {
    id: 'dark',
    name: 'True Dark',
    description: 'Obsidian black with dark frosted glass layers',
    previewBg: '#0a0a0a',
    previewGlass: 'rgba(26,26,30,0.88)',
    previewAccent: '#60a5fa',
  },
];

function normalizeTheme(raw) {
  if (raw === 'icy' || raw === 'glacial') return 'icy';
  if (raw === 'mist' || raw === 'arctic') return 'mist';
  if (raw === 'dark') return 'dark';
  return 'icy';
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('kyra_ice_theme');
    return normalizeTheme(saved);
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'light', 'glacial', 'arctic', 'theme-icy', 'theme-mist', 'theme-dark');
    root.classList.add(`theme-${theme}`);
    root.setAttribute('data-theme', theme);

    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.add('light');
    }

    localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  const toggleTheme = () => {
    setThemeState((prev) => {
      if (prev === 'icy') return 'mist';
      if (prev === 'mist') return 'dark';
      return 'icy';
    });
  };

  const setTheme = (newTheme) => {
    setThemeState(normalizeTheme(newTheme));
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        themes: THEME_OPTIONS,
        toggleTheme,
        setTheme,
        isDark: theme === 'dark',
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
