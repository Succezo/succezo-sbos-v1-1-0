import { useState, useEffect, useCallback } from 'react';

export type ThemeMode = 'dark' | 'light';

const STORAGE_KEY_THEME = 'sest_theme_mode_v1';
const THEME_EVENT_NAME = 'sest:theme_changed';

type ThemeListener = (theme: ThemeMode) => void;
const listeners = new Set<ThemeListener>();

export function getStoredTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = localStorage.getItem(STORAGE_KEY_THEME);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'light') {
    root.classList.remove('dark');
    root.classList.add('light');
    root.style.colorScheme = 'light';
  } else {
    root.classList.remove('light');
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  }
}

export function setAppTheme(theme: ThemeMode): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY_THEME, theme);
  } catch {
    // ignore storage errors
  }
  applyThemeToDocument(theme);
  listeners.forEach((fn) => fn(theme));
  window.dispatchEvent(new CustomEvent(THEME_EVENT_NAME, { detail: { theme } }));
}

export function toggleAppTheme(): ThemeMode {
  const next: ThemeMode = getStoredTheme() === 'dark' ? 'light' : 'dark';
  setAppTheme(next);
  return next;
}

// Initialize immediately on module load
if (typeof window !== 'undefined') {
  applyThemeToDocument(getStoredTheme());
}

export function useTheme() {
  const [theme, setThemeState] = useState<ThemeMode>(() => getStoredTheme());

  useEffect(() => {
    const current = getStoredTheme();
    applyThemeToDocument(current);
    setThemeState(current);

    const handleUpdate: ThemeListener = (nextTheme) => {
      setThemeState(nextTheme);
    };
    listeners.add(handleUpdate);

    const handleCustomEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ theme?: ThemeMode }>).detail;
      if (detail?.theme === 'dark' || detail?.theme === 'light') {
        setThemeState(detail.theme);
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY_THEME && (e.newValue === 'dark' || e.newValue === 'light')) {
        applyThemeToDocument(e.newValue);
        setThemeState(e.newValue);
      }
    };

    window.addEventListener(THEME_EVENT_NAME, handleCustomEvent);
    window.addEventListener('storage', handleStorage);

    return () => {
      listeners.delete(handleUpdate);
      window.removeEventListener(THEME_EVENT_NAME, handleCustomEvent);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const setTheme = useCallback((nextTheme: ThemeMode) => {
    setAppTheme(nextTheme);
  }, []);

  const toggleTheme = useCallback(() => {
    return toggleAppTheme();
  }, []);

  return {
    theme,
    isDark: theme === 'dark',
    isLight: theme === 'light',
    setTheme,
    toggleTheme,
  };
}
