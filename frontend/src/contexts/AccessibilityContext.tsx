import React, { createContext, useContext, useEffect, useState } from 'react';
import type { SupportedLanguage } from '../schemas/medical.schemas';
import { api } from '../services/apiClient';
import { useAuth } from './AuthContext';

interface AccessibilityState {
  language: SupportedLanguage;
  voiceEnabled: boolean;
  largeText: boolean;
  highContrast: boolean;
}

interface AccessibilityContextValue extends AccessibilityState {
  setLanguage: (lang: SupportedLanguage) => void;
  setVoiceEnabled: (enabled: boolean) => void;
  setLargeText: (enabled: boolean) => void;
  setHighContrast: (enabled: boolean) => void;
  syncing: boolean;
}

const STORAGE_KEY = 'medilens_accessibility_v1';

const DEFAULT_STATE: AccessibilityState = {
  language: 'en',
  voiceEnabled: true,
  largeText: false,
  highContrast: false,
};

const AccessibilityContext = createContext<AccessibilityContextValue | undefined>(undefined);

export function AccessibilityProvider({ children }: { children: React.ReactNode }) {
  const { user, session } = useAuth();
  const [state, setState] = useState<AccessibilityState>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        return { ...DEFAULT_STATE, ...(JSON.parse(raw) as Partial<AccessibilityState>) };
      }
    } catch {
      // Ignore storage read issues
    }
    return DEFAULT_STATE;
  });
  const [syncing, setSyncing] = useState(false);

  // Apply root CSS accessibility classes immediately
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('large-text', state.largeText);
    root.classList.toggle('high-contrast', state.highContrast);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage write issues
    }
  }, [state]);

  // Hydrate saved preferences from backend when authenticated
  useEffect(() => {
    if (!user || !session) return;
    let active = true;
    api
      .getPreferences()
      .then(({ preferences }) => {
        if (!active) return;
        setState({
          language: preferences.language,
          voiceEnabled: preferences.voice_enabled,
          largeText: preferences.large_text,
          highContrast: preferences.high_contrast,
        });
      })
      .catch(() => {
        // Non-blocking: local accessibility settings remain active
      });
    return () => {
      active = false;
    };
  }, [user, session]);

  function persistToServer(next: AccessibilityState) {
    if (!user || !session) return;
    setSyncing(true);
    api
      .updatePreferences({
        language: next.language,
        voice_enabled: next.voiceEnabled,
        large_text: next.largeText,
        high_contrast: next.highContrast,
      })
      .catch(() => {
        // Non-blocking sync
      })
      .finally(() => setSyncing(false));
  }

  function updateState(partial: Partial<AccessibilityState>) {
    setState((prev) => {
      const next = { ...prev, ...partial };
      persistToServer(next);
      return next;
    });
  }

  return (
    <AccessibilityContext.Provider
      value={{
        ...state,
        setLanguage: (language) => updateState({ language }),
        setVoiceEnabled: (voiceEnabled) => updateState({ voiceEnabled }),
        setLargeText: (largeText) => updateState({ largeText }),
        setHighContrast: (highContrast) => updateState({ highContrast }),
        syncing,
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) {
    throw new Error('useAccessibility must be used inside AccessibilityProvider');
  }
  return ctx;
}
