import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

const STORAGE_KEY = 'palco_reduced_motion';

interface PreferencesContextValue {
  reducedMotion: boolean;
  toggleReducedMotion: () => void;
  setReducedMotion: (value: boolean) => void;
}

const PreferencesContext = createContext<PreferencesContextValue>({
  reducedMotion: false,
  toggleReducedMotion: () => {},
  setReducedMotion: () => {},
});

function readInitialReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'true') return true;
    if (saved === 'false') return false;
  } catch {
    // Ignore storage restriction errors
  }
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [reducedMotion, setReducedMotionState] = useState<boolean>(readInitialReducedMotion);

  useEffect(() => {
    document.documentElement.dataset.reducedMotion = reducedMotion ? 'true' : 'false';
    try {
      window.localStorage.setItem(STORAGE_KEY, String(reducedMotion));
    } catch {
      // Ignore storage restriction errors
    }
  }, [reducedMotion]);

  const setReducedMotion = useCallback((value: boolean) => {
    setReducedMotionState(value);
  }, []);

  const toggleReducedMotion = useCallback(() => {
    setReducedMotionState((prev) => !prev);
  }, []);

  return (
    <PreferencesContext.Provider value={{ reducedMotion, toggleReducedMotion, setReducedMotion }}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesContextValue {
  return useContext(PreferencesContext);
}
