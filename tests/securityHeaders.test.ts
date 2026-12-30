import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function assertSecurityHeaders(headers: string) {
  expect(headers).toMatch(/X-Frame-Options:\s*DENY/i);
  expect(headers).toMatch(/X-Content-Type-Options:\s*nosniff/i);
  expect(headers).toMatch(/Strict-Transport-Security:\s*max-age=31536000/);
  expect(headers).toMatch(/Referrer-Policy:\s*no-referrer/i);
  expect(headers).toMatch(/Permissions-Policy:\s*[^\r\n]*camera=\(\)/i);
  expect(headers).toMatch(/Permissions-Policy:\s*[^\r\n]*microphone=\(\)/i);
  expect(headers).toMatch(/Permissions-Policy:\s*[^\r\n]*geolocation=\(\)/i);
}

describe('HTTP security headers (#79, #80)', () => {
  it('delivers HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy and Permissions-Policy via public/_headers', () => {
    const headers = fs.readFileSync(path.resolve('public', '_headers'), 'utf8');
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
