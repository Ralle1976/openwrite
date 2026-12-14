import type { Locale } from './types';

/** What the build allows to request as the initial locale. */
export type LocalePreference = 'auto' | Locale;

/**
 * Build-time configuration, read from Vite env vars.
 *
 * Nothing is hardcoded to a domain or an IP: every URL stays empty unless the
 * deployment injects it, and an empty value hides the corresponding link.
 */
export interface BuildEnv {
  /** Initial locale: 'auto' follows the browser, 'de'/'en' pin the language. */
  defaultLocale: LocalePreference;
  /** Imprint URL for the status bar; empty hides the link. */
  legalImprintUrl: string;
  /** Privacy policy URL for the status bar; empty hides the link. */
  legalPrivacyUrl: string;
  /** Suite hub URL for the status bar; empty hides the link. */
  hubUrl: string;
}

/** Read one Vite env var as a trimmed string (missing vars become ''). */
function readEnvVar(value: string | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Normalize the requested locale; anything unknown falls back to 'auto'. */
export function normalizeLocalePreference(value: string | undefined): LocalePreference {
  const normalized = readEnvVar(value).toLowerCase();
  if (normalized === 'de' || normalized === 'en') return normalized;
  return 'auto';
}

/**
 * Resolve the locale to start with.
 *
 * 'auto' inspects the browser language and only German wins explicitly —
 * every other language falls back to English.
 */
export function resolveInitialLocale(
  preference: LocalePreference,
  browserLanguage: string,
): Locale {
  if (preference === 'de' || preference === 'en') return preference;
  const language = browserLanguage.trim().toLowerCase();
  return language === 'de' || language.startsWith('de-') || language.startsWith('de_')
    ? 'de'
    : 'en';
}

/** Read the build configuration from the Vite env. */
export function readBuildEnv(): BuildEnv {
  const env = import.meta.env;
  return {
    defaultLocale: normalizeLocalePreference(env.VITE_DEFAULT_LOCALE),
    legalImprintUrl: readEnvVar(env.VITE_LEGAL_IMPRINT_URL),
    legalPrivacyUrl: readEnvVar(env.VITE_LEGAL_PRIVACY_URL),
    hubUrl: readEnvVar(env.VITE_HUB_URL),
  };
}
