/**
 * Build identity for the status-bar version badge. The values are baked into
 * the bundle by Vite `define` at build time — no runtime or network source,
 * so the app stays fully offline.
 */
export interface BuildInfo {
  version: string;
  sha: string;
  date: string;
}

export function getBuildInfo(): BuildInfo {
  return {
    version: typeof __APP_VERSION__ === 'string' && __APP_VERSION__ ? __APP_VERSION__ : 'dev',
    sha: typeof __BUILD_SHA__ === 'string' && __BUILD_SHA__ ? __BUILD_SHA__ : 'dev',
    date: typeof __BUILD_DATE__ === 'string' ? __BUILD_DATE__ : '',
  };
}

export function formatVersionLabel(info: BuildInfo): string {
  return `v${info.version} · ${info.sha}`;
}

export function formatBuildTooltip(info: BuildInfo): string {
  const parsed = info.date ? new Date(info.date) : null;
  const when =
    parsed && !Number.isNaN(parsed.getTime())
      ? `${parsed.toISOString().slice(0, 10)} ${parsed.toISOString().slice(11, 16)} UTC`
      : 'development build';
  return `${formatVersionLabel(info)} — built ${when}`;
}
