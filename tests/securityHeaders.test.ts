import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const HEADERS_PATH = path.resolve('public', '_headers');
const SRC_DIR = path.resolve('src');

/** Features the delivery switches off for the document editor (#92). */
const BLOCKED_FEATURES = ['camera', 'microphone', 'geolocation', 'payment'] as const;

/**
 * The browser APIs behind each blocked feature. The editor uses none of them,
 * so switching the features off cannot break a feature of the app.
 */
const BLOCKED_APIS: Array<[string, RegExp]> = [
  ['camera/microphone', /\bgetUserMedia\b|\bmediaDevices\b/],
  ['geolocation', /\bgeolocation\b/],
  ['payment', /\bPaymentRequest\b/],
];

function assertSecurityHeaders(headers: string) {
  expect(headers).toMatch(/X-Frame-Options:\s*DENY/i);
  expect(headers).toMatch(/X-Content-Type-Options:\s*nosniff/i);
  expect(headers).toMatch(/Strict-Transport-Security:\s*max-age=31536000/);
  expect(headers).toMatch(/Referrer-Policy:\s*strict-origin-when-cross-origin/i);
  expect(headers).toMatch(/Permissions-Policy:/i);
}

function collectSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...collectSourceFiles(full));
    else if (/\.tsx?$/.test(entry.name)) files.push(full);
  }
  return files;
}

describe('HTTP security headers (#79)', () => {
  it('delivers HSTS, X-Frame-Options and X-Content-Type-Options via public/_headers', () => {
    const headers = fs.readFileSync(HEADERS_PATH, 'utf8');
    assertSecurityHeaders(headers);
  });

  it('serves the same headers from dist/_headers after build when present', () => {
    const builtHeadersPath = path.resolve('dist', '_headers');
    if (fs.existsSync(builtHeadersPath)) {
      const builtHeaders = fs.readFileSync(builtHeadersPath, 'utf8');
      assertSecurityHeaders(builtHeaders);
    }
  });
});

describe('Privacy headers of the delivery (#92)', () => {
  it('sends a referrer policy that keeps the full URL out of foreign requests', () => {
    const headers = fs.readFileSync(HEADERS_PATH, 'utf8');
    expect(headers).toMatch(/^\s*Referrer-Policy:\s*strict-origin-when-cross-origin\s*$/im);
  });

  it('switches camera, microphone, geolocation and payment off', () => {
    const headers = fs.readFileSync(HEADERS_PATH, 'utf8');
    const policy = /^\s*Permissions-Policy:\s*(.+)$/im.exec(headers)?.[1] ?? '';
    expect(policy).not.toBe('');
    for (const feature of BLOCKED_FEATURES) {
      expect(policy, `Permissions-Policy must switch ${feature} off`).toMatch(
        new RegExp(`(?:^|[,\\s])${feature}=\\(\\)`),
      );
    }
  });

  it('keeps the build output in sync with the header configuration', () => {
    const builtHeadersPath = path.resolve('dist', '_headers');
    if (!fs.existsSync(builtHeadersPath)) return;
    expect(fs.readFileSync(builtHeadersPath, 'utf8')).toBe(fs.readFileSync(HEADERS_PATH, 'utf8'));
  });

  it('uses no browser API that the switched-off features would deny', () => {
    const offenders: string[] = [];
    for (const file of collectSourceFiles(SRC_DIR)) {
      const code = fs.readFileSync(file, 'utf8');
      for (const [feature, pattern] of BLOCKED_APIS) {
        if (pattern.test(code)) offenders.push(`${feature}: ${path.relative(process.cwd(), file)}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
