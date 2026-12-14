/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Initial UI locale: 'auto' (default), 'de', or 'en'. */
  readonly VITE_DEFAULT_LOCALE?: string;
  /** Imprint link shown in the status bar; empty hides the link. */
  readonly VITE_LEGAL_IMPRINT_URL?: string;
  /** Privacy policy link shown in the status bar; empty hides the link. */
  readonly VITE_LEGAL_PRIVACY_URL?: string;
  /** Suite hub link shown in the status bar; empty hides the link. */
  readonly VITE_HUB_URL?: string;
}

/**
 * Build-time constants injected statically via Vite `define` (vite.config.ts).
 * Declared as possibly-undefined so code reading them stays safe in
 * environments where the replacement did not run (e.g. bare vitest nodes).
 */
declare const __APP_VERSION__: string | undefined;
declare const __BUILD_SHA__: string | undefined;
declare const __BUILD_DATE__: string | undefined;
