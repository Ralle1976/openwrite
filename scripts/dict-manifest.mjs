/**
 * scripts/dict-manifest.mjs — what the dictionary manifest states, and what
 * makes it invalid
 *
 * scripts/fetch-dicts.mjs runs the validators from here: `validateSources`
 * checks scripts/dict-pins.json before anything is fetched, `buildManifest`
 * turns the measured files into public/dicts/manifest.json and fails when the
 * table or a fetched file does not hold, and `validateManifest` reads the
 * written file back. The rules live here, free of file and network access, so
 * tests/dictionaryManifest.test.ts can run them — over fixtures and over the
 * real pins file — without fetching anything, and tests/fetchDicts.test.ts
 * runs the fetch script itself over a network of its own. Every message names
 * the dictionary and the field it is about.
 */

/** The keys of a manifest entry, in the order they are written. */
const ENTRY_KEYS = ['id', 'language', 'origin', 'revision', 'license', 'licenseSource', 'sha256', 'files'];

/** A bare name: no separator and no leading dot, so it stays inside public/dicts/. */
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const HASH = /^[0-9a-f]{64}$/;
/**
 * Revisions that name wherever a repository points now instead of one state
 * of it: the usual branch names, the tags a project moves onto each release,
 * and names such as a head, a tip or a default. The list is the common ones,
 * not every name a repository could move — the
 * sha256 pin of each file is what holds when a revision it does not name
 * moves.
 */
const MOVING_REVISIONS = new Set([
  'head', 'master', 'main', 'trunk', 'develop', 'development', 'dev', 'default',
  'stable', 'release', 'releases', 'latest', 'stage', 'staging', 'next', 'edge', 'current', 'tip',
]);
const OPERATORS = new Set(['AND', 'OR', 'WITH', 'and', 'or', 'with']);
const REFERENCE = /^(?:DocumentRef|LicenseRef|AdditionRef)-/i;
const LICENSE_REF = /^(?:DocumentRef-[A-Za-z0-9.-]+:)?LicenseRef-[A-Za-z0-9.-]+$/;
const EXCEPTION_REF = /^(?:DocumentRef-[A-Za-z0-9.-]+:)?AdditionRef-[A-Za-z0-9.-]+$/;

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isName = (value) => typeof value === 'string' && NAME.test(value);
const isHash = (value) => typeof value === 'string' && HASH.test(value);

const fail = (where, problem) => {
  throw new Error(`${where}: ${problem}`);
};

const isHttpsUrl = (value) => {
  if (typeof value !== 'string') return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};

/**
 * Why a licence field does not hold an SPDX licence expression, or null.
 *
 * This is the grammar of annex D of the SPDX 3.0.1 specification: operators,
 * parentheses, the `+` suffix and `LicenseRef-` names. It does not look the
 * identifiers up in the SPDX licence list: that list is not part of the
 * repository and no dependency may bring it in. The identifiers of a new
 * dictionary are therefore checked by the review of its pin, and those of the
 * shipped dictionaries by tests/dictionaryManifest.test.ts.
 *
 * @param {unknown} value
 * @returns {string | null}
 */
function licenseProblem(value) {
  if (typeof value !== 'string' || value.trim() === '') return 'license is missing';
  const invalid = (reason) => `license "${value}" is not an SPDX expression: ${reason}`;
  const tokens = [];
  const scanner = /\s*(?:([()])|([A-Za-z0-9.:-]+)(\+)?|(\S))/gy;
  for (let match = scanner.exec(value); match; match = scanner.exec(value)) {
    const [, paren, word, plus, other] = match;
    if (other) return invalid(`"${other}" is not allowed`);
    if (plus && OPERATORS.has(word)) return invalid(`"${word}+" is not a licence`);
    tokens.push(paren ?? (plus ? `${word}+` : word));
  }

  let at = 0;
  const peek = () => tokens[at];
  const take = () => tokens[at++];
  const is = (token, operator) => token === operator || token === operator.toLowerCase();
  const stop = (reason) => {
    throw { reason };
  };
  const claimsReference = (token) => token.includes(':') || REFERENCE.test(token);

  function atom() {
    const token = take();
    if (token === '(') {
      orList();
      if (take() !== ')') stop('"(" is not closed');
      return false;
    }
    if (token === undefined || token === ')' || OPERATORS.has(token)) {
      stop(`a licence is missing where "${token ?? 'the expression ends'}"`);
    }
    const base = token.endsWith('+') ? token.slice(0, -1) : token;
    if (claimsReference(base) && !LICENSE_REF.test(base)) stop(`"${token}" is not a well-formed licence reference`);
    if (LICENSE_REF.test(base) && token !== base) stop(`"${token}" — "+" follows only a licence identifier`);
    return true;
  }

  function withClause() {
    if (!atom() || !is(peek(), 'WITH')) return;
    take();
    const exception = take();
    if (exception === undefined || '()'.includes(exception) || OPERATORS.has(exception)) {
      stop('an exception is missing after "WITH"');
    }
    if (claimsReference(exception) && !EXCEPTION_REF.test(exception)) {
      stop(`"${exception}" is not a well-formed exception reference`);
    }
  }

  function andList() {
    withClause();
    while (is(peek(), 'AND')) {
      take();
      withClause();
    }
  }

  function orList() {
    andList();
    while (is(peek(), 'OR')) {
      take();
      andList();
    }
  }

  try {
    orList();
    if (at < tokens.length) stop(`"${tokens[at]}" follows a complete expression`);
    return null;
  } catch (signal) {
    return invalid(signal.reason);
  }
}

/**
 * The fields a pin and a manifest entry share. Returns the label the messages
 * name the dictionary by.
 */
function checkFacts(entry) {
  if (!isRecord(entry)) fail('dictionary', 'must be an object');
  if (!isName(entry.id)) fail('dictionary', 'id must be a plain name');
  const { id } = entry;
  if (!isName(entry.language)) fail(id, 'language must be a plain name');
  if (!isHttpsUrl(entry.origin)) fail(id, 'origin must be an https URL');
  if (typeof entry.revision !== 'string' || entry.revision === '') fail(id, 'revision is missing');
  if (MOVING_REVISIONS.has(entry.revision.toLowerCase())) fail(id, `revision "${entry.revision}" moves — pin a commit or tag`);
  const problem = licenseProblem(entry.license);
  if (problem) fail(id, problem);
  if (!isHttpsUrl(entry.licenseSource)) fail(id, 'licenseSource must be an https URL');
  return id;
}

/**
 * The entries of a document and the label each is reported under. The ids are
 * unique, so an entry names exactly one dictionary.
 */
function listed(table, label) {
  if (!isRecord(table) || !Array.isArray(table.dictionaries) || table.dictionaries.length === 0) {
    fail(label, 'must list at least one dictionary under "dictionaries"');
  }
  const ids = new Set();
  return table.dictionaries.map((entry) => {
    const where = checkFacts(entry);
    if (ids.has(entry.id)) fail(where, 'id is listed twice');
    ids.add(entry.id);
    return [entry, where];
  });
}

/**
 * The table of scripts/dict-pins.json: every dictionary the build may fetch,
 * with the licence its source states, the revision it is pinned to and the
 * hash of each file. Throws at the first problem.
 *
 * @param {unknown} pins the parsed file
 * @returns {Array<Record<string, any>>} its dictionaries
 */
export function validateSources(pins) {
  const names = new Set();
  for (const [source, where] of listed(pins, 'scripts/dict-pins.json')) {
    if (!Array.isArray(source.files) || source.files.length === 0) fail(where, 'files must pin at least one file');
    for (const pin of source.files) {
      if (!isRecord(pin) || Object.keys(pin).length !== 3) fail(where, 'each file must have exactly name, url and sha256');
      if (!isName(pin.name)) fail(where, 'file name must be a plain file name');
      const file = `file "${pin.name}"`;
      if (names.has(pin.name)) fail(where, `${file} is pinned twice`);
      names.add(pin.name);
      if (!isHttpsUrl(pin.url)) fail(where, `${file} url must be an https URL`);
      if (!new URL(pin.url).pathname.split('/').includes(source.revision)) {
        fail(where, `${file} url is not pinned to revision ${source.revision}`);
      }
      if (!isHash(pin.sha256)) fail(where, `${file} sha256 must be 64 lowercase hex digits`);
    }
  }
  return pins.dictionaries;
}

/**
 * The manifest the fetch script writes: one entry per dictionary with the
 * bytes of the files as they were measured. A file that is missing, empty or
 * not the one that was pinned stops the build here.
 *
 * @param {Array<Record<string, any>>} sources the dictionaries of the pins
 * @param {Record<string, { bytes: number, sha256: string }>} fetched the measured files by name
 * @returns {{ dictionaries: Array<Record<string, any>> }}
 */
export function buildManifest(sources, fetched) {
  const dictionaries = validateSources({ dictionaries: sources }).map((source) => {
    const { id } = source;
    const files = source.files.map((pin) => {
      const measured = Object.hasOwn(fetched, pin.name) ? fetched[pin.name] : undefined;
      if (!measured) fail(id, `file "${pin.name}" is missing from the fetched files`);
      if (measured.sha256 !== pin.sha256) {
        fail(id, `file "${pin.name}" sha256 ${measured.sha256} does not equal its pin ${pin.sha256}`);
      }
      return { name: pin.name, bytes: measured.bytes };
    });
    return {
      id,
      language: source.language,
      origin: source.origin,
      revision: source.revision,
      license: source.license,
      licenseSource: source.licenseSource,
      sha256: Object.fromEntries(source.files.map((pin) => [pin.name, pin.sha256])),
      files,
    };
  });
  const manifest = { dictionaries };
  validateManifest(manifest);
  return manifest;
}

/**
 * The shape of a written manifest: one entry per dictionary with exactly the
 * keys of the contract. Throws at the first problem.
 *
 * @param {unknown} manifest
 * @returns {void}
 */
export function validateManifest(manifest) {
  const names = new Set();
  for (const [entry, where] of listed(manifest, 'manifest')) {
    if (Object.keys(entry).join() !== ENTRY_KEYS.join()) fail(where, `keys must be exactly ${ENTRY_KEYS.join(', ')}`);
    if (!isRecord(entry.sha256) || !Array.isArray(entry.files) || entry.files.length === 0) {
      fail(where, 'sha256 and a non-empty files list are required');
    }
    for (const file of entry.files) {
      if (!isRecord(file) || Object.keys(file).join() !== 'name,bytes') fail(where, 'each file must have exactly name and bytes');
      if (!isName(file.name) || !Number.isInteger(file.bytes) || file.bytes <= 0) {
        fail(where, `file "${file.name}" needs a plain name and a positive bytes count`);
      }
      if (names.has(file.name)) fail(where, `file "${file.name}" is listed twice`);
      names.add(file.name);
      if (!isHash(entry.sha256[file.name])) fail(where, `sha256 of file "${file.name}" must be 64 lowercase hex digits`);
    }
    if (Object.keys(entry.sha256).length !== entry.files.length) fail(where, 'sha256 must list exactly the files');
  }
}
