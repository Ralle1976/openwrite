import type { en } from './en';

/** Supported UI locales. */
export type Locale = 'de' | 'en';

/**
 * Shape every locale dictionary must implement. Deriving it from the English
 * dictionary keeps `en.ts` the single source of truth: a missing or extra key
 * in any other locale is a compile error, not a broken string at runtime.
 */
export type Dictionary = Record<keyof typeof en, string>;

/** Every translatable UI string. */
export type TranslationKey = keyof typeof en;

/** Variables interpolated into a translated string via `{name}` placeholders. */
export type TranslationVars = Record<string, string | number>;
