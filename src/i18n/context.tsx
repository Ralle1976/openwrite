import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { de } from './de';
import { en } from './en';
import { readBuildEnv, resolveInitialLocale } from './env';
import type { Dictionary, Locale, TranslationKey, TranslationVars } from './types';

/** localStorage key that remembers the chosen interface language. */
export const LOCALE_STORAGE_KEY = 'openwrite:locale';

const DICTIONARIES: Record<Locale, Dictionary> = { de, en };

export interface I18nContextValue {
  /** Currently active locale. */
  locale: Locale;
  /** Switch the interface language; the choice is persisted locally. */
  setLocale: (locale: Locale) => void;
  /** Translate a key. */
  t: (key: TranslationKey) => string;
  /** Translate a key and interpolate `{name}` placeholders. */
  tWith: (key: TranslationKey, vars: TranslationVars) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

/** Replace `{name}` placeholders; unknown placeholders stay untouched. */
export function interpolate(template: string, vars?: TranslationVars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = vars[name];
    return value === undefined ? match : String(value);
  });
}

/** Read the persisted locale; returns null when nothing valid is stored. */
function readStoredLocale(): Locale | null {
  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    return stored === 'de' || stored === 'en' ? stored : null;
  } catch {
    return null;
  }
}

/**
 * Provides the active locale to the whole app.
 *
 * The initial locale comes from the persisted choice, otherwise from the
 * build configuration (`VITE_DEFAULT_LOCALE`, 'auto' follows the browser).
 */
export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<Locale>(() => {
    if (typeof window === 'undefined') return 'en';
    const stored = readStoredLocale();
    if (stored) return stored;
    const env = readBuildEnv();
    return resolveInitialLocale(env.defaultLocale, navigator.language);
  });

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // Storage can be unavailable (private mode); the choice stays in memory.
    }
  }, [locale]);

  const setLocale = useCallback((next: Locale) => setLocaleState(next), []);

  const value = useMemo<I18nContextValue>(() => {
    const dictionary = DICTIONARIES[locale];
    return {
      locale,
      setLocale,
      t: (key) => dictionary[key],
      tWith: (key, vars) => interpolate(dictionary[key], vars),
    };
  }, [locale, setLocale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

/** Access the active locale when inside `<I18nProvider>`, or null in standalone callers/tests. */
export function useOptionalI18n(): I18nContextValue | null {
  return useContext(I18nContext);
}

/** Access the active locale and its translation helpers. */
export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n() must be used inside <I18nProvider>');
  }
  return context;
}
