'use client';

import { createContext, useContext, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';

export type AcademicThemeMode = 'light' | 'dark';

interface AcademicThemeContextValue {
  theme: AcademicThemeMode | null;
  setTheme: (theme: AcademicThemeMode) => void;
}

const AcademicThemeContext = createContext<AcademicThemeContextValue>({
  theme: null,
  setTheme: () => undefined,
});
const STORAGE_KEY = 'bct2083-theme';
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  const preference = window.matchMedia('(prefers-color-scheme: dark)');
  const notify = () => listener();
  preference.addEventListener('change', notify);
  window.addEventListener('storage', notify);
  return () => {
    listeners.delete(listener);
    preference.removeEventListener('change', notify);
    window.removeEventListener('storage', notify);
  };
}

function getSnapshot(): AcademicThemeMode {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getServerSnapshot(): null {
  return null;
}

export function AcademicThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setTheme = (nextTheme: AcademicThemeMode) => {
    localStorage.setItem(STORAGE_KEY, nextTheme);
    listeners.forEach((listener) => listener());
  };

  return <AcademicThemeContext.Provider value={{ theme, setTheme }}>{children}</AcademicThemeContext.Provider>;
}

export function useAcademicTheme() {
  return useContext(AcademicThemeContext);
}
