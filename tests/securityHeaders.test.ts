import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DOCUMENT_PATHS,
  headersFileHeadersFor,
  nginxHeadersFor,
  parseHeadersFile,
  readDeliveryConfig,
} from '../scripts/security-headers.mjs';

const { nginxHeaders, nginxMap, headersFile } = readDeliveryConfig();

const CSP_APP =
  "default-src 'self'; script-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' blob: data:; media-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none';";

// The offline help pages carry their captions as `data:` tracks.
const CSP_HELP =
  "default-src 'self'; script-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' blob: data:; media-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none';";

/** Every header a response must carry, with its full value. */
const COMMON_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), local-fonts=()',
};

const expectedCsp = (pathname: string) => (/help\.html$|hilfe\.html$/.test(pathname) ? CSP_HELP : CSP_APP);

describe('HTTP security headers of the delivery (#79, #80, #93)', () => {
  it.each(DOCUMENT_PATHS)('nginx sends all headers with their full values on %s', (pathname) => {
    expect(nginxHeadersFor(pathname, nginxHeaders, nginxMap)).toEqual({
      ...COMMON_HEADERS,
      'Content-Security-Policy': expectedCsp(pathname),
    });
  });

  it.each(DOCUMENT_PATHS)('public/_headers agrees with nginx on %s', (pathname) => {
    expect(headersFileHeadersFor(pathname, headersFile)).toEqual(
      nginxHeadersFor(pathname, nginxHeaders, nginxMap),
    );
  });

  it('scopes the common headers to every path of a _headers host', () => {
    expect(parseHeadersFile(headersFile)['/*']).toEqual(COMMON_HEADERS);
  });

  // Hosts with pretty URLs redirect `/help.html` to `/help`.
  it.each(['/help', '/hilfe'])('public/_headers keeps the help policy on %s', (pathname) => {
    expect(headersFileHeadersFor(pathname, headersFile)['Content-Security-Policy']).toBe(CSP_HELP);
  });

  it('is included by the example server block', () => {
    const server = fs.readFileSync(path.join('deploy', 'nginx', 'openwrite.conf.example'), 'utf8');
    expect(server).toMatch(/^\s*include\s+\S*security-headers\.conf;/m);
  });

  const builtHeaders = path.resolve('dist', '_headers');
  it.skipIf(!fs.existsSync(builtHeaders))(
    'copies public/_headers byte for byte into dist/ (skipped without `npm run build`)',
    () => {
      expect(fs.readFileSync(builtHeaders).equals(fs.readFileSync(path.resolve('public', '_headers')))).toBe(true);
    },
  );
});

/**
 * The browser features a `Permissions-Policy` directive of this project may
 * name, each with the code that would need it. A directive that is not listed
 * fails the test: a misspelt name (`localfonts`) is ignored by the browser, and
 * an unchecked one may take a feature of the app away (`fullscreen`, #94).
 */
const FEATURE_USE: Record<string, RegExp> = {
  camera: /\bgetUserMedia\b|\bmediaDevices\b/,
  microphone: /\bgetUserMedia\b|\bmediaDevices\b/,
  geolocation: /\bnavigator\.geolocation\b/,
  payment: /\bPaymentRequest\b/,
  'local-fonts': /\bqueryLocalFonts\b/,
  // A film with controls offers full screen without a line of script.
  fullscreen: /<video\b|\brequestFullscreen\b|:fullscreen\b/,
  'clipboard-read': /\bclipboard\??\.readText\b/,
  'clipboard-write': /\bclipboard\??\.writeText\b/,
};

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(tsx?|mjs|css|html)$/.test(entry.name) ? [full] : [];
  });
}

describe('Permissions-Policy against the features the app uses (#94)', () => {
  const code = ['src', 'public']
    .flatMap(sourceFiles)
    .concat('index.html')
    .map((file) => fs.readFileSync(file, 'utf8'))
    .join('\n');
  const disabled = nginxHeadersFor('/', nginxHeaders, nginxMap)['Permissions-Policy']
    .split(',')
    .map((directive) => directive.trim().split('=')[0]);

  it('finds the features the app does use, so the check below is not empty', () => {
    for (const feature of ['fullscreen', 'clipboard-read', 'clipboard-write']) {
      expect(code, `${feature} is used by the app`).toMatch(FEATURE_USE[feature]);
    }
  });

  it('names only known features and switches none off that the app uses', () => {
    for (const feature of disabled) {
      expect(Object.keys(FEATURE_USE), `unknown directive ${feature}`).toContain(feature);
      expect(code, `${feature} is switched off but the app uses it`).not.toMatch(FEATURE_USE[feature]);
    }
  });
});
