/**
 * scripts/security-headers.mjs — Readers of the delivery header configuration
 *
 * The source of truth is `deploy/nginx/`: `security-headers.conf` names the
 * headers, `csp-map.conf` the content security policy per page.
 * `public/_headers` mirrors both for static hosts that read that file. The unit
 * test and the browser proof read all three through these functions, so they
 * cannot disagree about what a response has to carry.
 */
import fs from 'node:fs';
import path from 'node:path';

export const NGINX_HEADERS_PATH = path.join('deploy', 'nginx', 'security-headers.conf');
export const NGINX_CSP_MAP_PATH = path.join('deploy', 'nginx', 'csp-map.conf');
export const HEADERS_FILE_PATH = path.join('public', '_headers');

/** The pages that are documents of their own; everything else is an asset or the app. */
export const DOCUMENT_PATHS = ['/', '/index.html', '/help.html', '/hilfe.html'];

const codeLines = (text) =>
  text.split(/\r?\n/).filter((line) => line.trim() !== '' && !line.trim().startsWith('#'));

/** `add_header Name "value" always;` → `{ name: value }`. Any other directive is an error. */
export function parseNginxHeaders(text) {
  const headers = {};
  for (const line of codeLines(text)) {
    const match = /^add_header\s+([A-Za-z-]+)\s+(?:"([^"]*)"|(\$\w+))\s+always;$/.exec(line.trim());
    if (!match) throw new Error(`Unreadable nginx header line: ${line}`);
    const [, name, quoted, variable] = match;
    if (name in headers) throw new Error(`nginx header set twice: ${name}`);
    headers[name] = quoted ?? variable;
  }
  return headers;
}

/** The `map $uri $name { default "..."; /page "..."; }` block of the CSP. */
export function parseNginxMap(text) {
  const lines = codeLines(text).map((line) => line.trim());
  const head = /^map\s+\$uri\s+(\$\w+)\s*\{$/.exec(lines[0] ?? '');
  if (!head || lines.at(-1) !== '}') throw new Error('Unreadable nginx map block');
  const entries = {};
  for (const line of lines.slice(1, -1)) {
    const match = /^(\S+)\s+"([^"]*)";$/.exec(line);
    if (!match) throw new Error(`Unreadable nginx map line: ${line}`);
    entries[match[1]] = match[2];
  }
  if (!entries.default) throw new Error('The nginx map has no default');
  return { variable: head[1], entries };
}

/** What nginx answers with for `pathname` when it includes both snippets. */
export function nginxHeadersFor(pathname, headersText, mapText) {
  const headers = parseNginxHeaders(headersText);
  const { variable, entries } = parseNginxMap(mapText);
  // `location /` serves the index for the root, so `$uri` is `/index.html` there.
  const uri = pathname === '/' ? '/index.html' : pathname;
  for (const [name, value] of Object.entries(headers)) {
    if (value === variable) headers[name] = entries[uri] ?? entries.default;
  }
  return headers;
}

/** `public/_headers` → `{ rule: { name: value } }`. */
export function parseHeadersFile(text) {
  const rules = {};
  let rule = null;
  for (const line of codeLines(text)) {
    if (!/^\s/.test(line)) {
      rule = line.trim();
      if (rules[rule]) throw new Error(`_headers rule written twice: ${rule}`);
      rules[rule] = {};
      continue;
    }
    const match = /^\s+([A-Za-z-]+):\s*(.+?)\s*$/.exec(line);
    if (!match || !rule) throw new Error(`Unreadable _headers line: ${line}`);
    if (match[1] in rules[rule]) throw new Error(`_headers sets ${match[1]} twice in ${rule}`);
    rules[rule][match[1]] = match[2];
  }
  return rules;
}

/**
 * What a `_headers` host answers with for `pathname`: the `/*` rule plus the
 * exact one. A header that both carry is an error, because such a host joins
 * the two values, and two joined security policies tighten each other.
 */
export function headersFileHeadersFor(pathname, text) {
  const rules = parseHeadersFile(text);
  const headers = { ...rules['/*'] };
  for (const [name, value] of Object.entries(rules[pathname] ?? {})) {
    if (name in headers) throw new Error(`_headers sets ${name} twice for ${pathname}`);
    headers[name] = value;
  }
  return headers;
}

export function readDeliveryConfig(rootDir = process.cwd()) {
  const read = (file) => fs.readFileSync(path.join(rootDir, file), 'utf8');
  return {
    nginxHeaders: read(NGINX_HEADERS_PATH),
    nginxMap: read(NGINX_CSP_MAP_PATH),
    headersFile: read(HEADERS_FILE_PATH),
  };
}
