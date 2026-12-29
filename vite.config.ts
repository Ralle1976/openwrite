import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

function readPackageVersion(): string {
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8')) as {
    version?: string;
  };
  return pkg.version || 'dev';
}

/** Short commit sha of the tree being built; 'dev' when git is unavailable. */
function readBuildSha(): string {
  try {
    const sha = execSync('git rev-parse --short=7 HEAD', {
      cwd: rootDir,
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5000,
    })
      .toString()
      .trim();
    return /^[0-9a-f]{7}$/.test(sha) ? sha : 'dev';
  } catch {
    return 'dev';
  }
}

/**
 * The build carries the content-security policy of the app: everything is
 * served from the app origin, nothing runs inline (styles keep their
 * attribute exception for React), `<base>`, native `<form>` submissions, and
 * plugin `<object>`/`<embed>` elements are disallowed, and the dictionaries
 * of the proofing are fetched from the same origin only.
 */
const contentSecurityPolicy = () => ({
  name: 'content-security-policy',
  apply: 'build' as const,
  transformIndexHtml(html: string): string {
    return html.replace(
      '<head>',
      `<head>
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self'">`,
    );
  },
});

const buildMetaPlugin = () => ({
  name: 'build-meta',
  apply: 'build' as const,
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'build-meta.json',
      source: `${JSON.stringify(
        {
          version: readPackageVersion(),
          sha: readBuildSha(),
          date: new Date().toISOString(),
        },
        null,
        2,
      )}\n`,
    });
  },
});

export default defineConfig({
  plugins: [react(), contentSecurityPolicy(), buildMetaPlugin()],
  // Relative asset URLs so the build runs from any sub-path (GitHub Pages
  // project sites, a preview folder, file://) without a rebuild.
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(readPackageVersion()),
    __BUILD_SHA__: JSON.stringify(readBuildSha()),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString()),
  },
  server: {
    port: 5173,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx', 'src/**/*.test.ts'],
    testTimeout: 20000,
    hookTimeout: 20000,
  },
});
