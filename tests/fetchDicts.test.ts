import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  validateManifest,
  validateSources,
  type DictionaryManifest,
  type DictionarySource,
} from '../scripts/dict-manifest.mjs';

/**
 * The fetch script of the dictionary tier (AT-E42): scripts/fetch-dicts.mjs
 * is where the contract of scripts/dict-manifest.mjs meets the files. Every
 * case but the last runs a copy of the script over a checkout of its own,
 * with the network replaced by a table of served bytes that records each URL
 * it is asked for — nothing here reaches upstream.
 */

const REPO_ROOT = process.cwd();
const REVISION = '208a9fd80b2a182fe20f224cd615119c6323ae2e';
const NEXT_REVISION = '31bc2a1104a1cd175f900902f994c76dea35c763';
const ORIGIN = 'https://github.com/LibreOffice/dictionaries';
const RAW = 'https://raw.githubusercontent.com/LibreOffice/dictionaries';
const affUrl = (revision: string) => `${RAW}/${revision}/en/en_US.aff`;
const dicUrl = (revision: string) => `${RAW}/${revision}/en/en_US.dic`;

const AFFIX = 'SET UTF-8\nTRY esianrtolcdugmphbyfvkwz\n';
const WORDS = 'openwrite/MS\nthe/MS\n';
const NEXT_WORDS = 'openwrite/MS\nteh/!\n';

const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');

function dictionary(revision: string, words = WORDS): DictionarySource {
  return {
    id: 'en_US',
    language: 'en',
    origin: ORIGIN,
    revision,
    license: 'BSD-3-Clause AND MIT',
    licenseSource: `${ORIGIN}/blob/${revision}/en/README_en_US.txt`,
    files: [
      { name: 'en.aff', url: affUrl(revision), sha256: sha256(AFFIX) },
      { name: 'en.dic', url: dicUrl(revision), sha256: sha256(words) },
    ],
  };
}

/** The manifest the contract writes for one dictionary, as it has to lie on disk. */
function expectedManifest(source: DictionarySource, contents: Record<string, string>): DictionaryManifest {
  const { id, language, origin, revision, license, licenseSource } = source;
  return {
    dictionaries: [{
      id,
      language,
      origin,
      revision,
      license,
      licenseSource,
      sha256: Object.fromEntries(source.files.map((file) => [file.name, sha256(contents[file.name])])),
      files: source.files.map((file) => ({ name: file.name, bytes: Buffer.byteLength(contents[file.name]) })),
    }],
  };
}

/**
 * Loaded with --require ahead of the script: every fetch is answered from a
 * table and written to a log, so the cases see what the script asked for.
 */
const NETWORK = `
const { appendFileSync, readFileSync } = require('node:fs');
const served = JSON.parse(readFileSync(process.env.SERVED_TABLE, 'utf8'));
globalThis.fetch = (url) => {
  appendFileSync(process.env.SERVED_LOG, url + '\\n');
  const body = served[url];
  if (body === undefined) return Promise.resolve({ ok: false, status: 404 });
  return Promise.resolve({
    ok: true,
    status: 200,
    arrayBuffer: () => Promise.resolve(Buffer.from(body, 'utf8')),
  });
};
`;

interface Checkout {
  dir: string;
  preload: string;
  table: string;
  log: string;
  pins: string;
  dicts: string;
  manifest: string;
}

interface Scene {
  dictionaries?: DictionarySource[];
  /** The dictionary files on disk before the run. */
  onDisk?: Record<string, string>;
  /** The bytes upstream answers by URL; a URL missing here is a 404. */
  served?: Record<string, string>;
}

const ON_DISK = { 'en.aff': AFFIX, 'en.dic': WORDS };
const UPSTREAM = { [affUrl(REVISION)]: AFFIX, [dicUrl(REVISION)]: WORDS };

/** The two scripts under a root of their own, with the table and files of the scene. */
function checkout(scene: Scene = {}): Checkout {
  const { dictionaries = [dictionary(REVISION)], onDisk = ON_DISK, served = UPSTREAM } = scene;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'openwrite-fetch-dicts-'));
  tempDirs.push(dir);
  fs.mkdirSync(path.join(dir, 'scripts'));
  const dicts = path.join(dir, 'public', 'dicts');
  fs.mkdirSync(dicts, { recursive: true });
  for (const name of ['fetch-dicts.mjs', 'dict-manifest.mjs']) {
    fs.copyFileSync(path.join(REPO_ROOT, 'scripts', name), path.join(dir, 'scripts', name));
  }
  const pins = path.join(dir, 'scripts', 'dict-pins.json');
  fs.writeFileSync(pins, JSON.stringify({ dictionaries }, null, 2));
  for (const [name, content] of Object.entries(onDisk)) {
    fs.writeFileSync(path.join(dicts, name), content);
  }
  const preload = path.join(dir, 'network.cjs');
  const table = path.join(dir, 'served.json');
  const log = path.join(dir, 'requested.log');
  fs.writeFileSync(preload, NETWORK);
  fs.writeFileSync(table, JSON.stringify(served));
  return { dir, preload, table, log, pins, dicts, manifest: path.join(dicts, 'manifest.json') };
}

function fetchDicts(co: Checkout, ...args: string[]): { status: number; output: string } {
  const run = spawnSync(
    process.execPath,
    ['--require', co.preload, path.join(co.dir, 'scripts', 'fetch-dicts.mjs'), ...args],
    { cwd: co.dir, encoding: 'utf8', env: { ...process.env, SERVED_TABLE: co.table, SERVED_LOG: co.log } },
  );
  return { status: run.status ?? 1, output: `${run.stdout}${run.stderr}` };
}

/** The URLs the script asked upstream for, in order. */
function requested(co: Checkout): string[] {
  if (!fs.existsSync(co.log)) return [];
  return fs.readFileSync(co.log, 'utf8').split('\n').filter((line) => line !== '');
}

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('scripts/fetch-dicts.mjs', () => {
  it('writes the manifest from files that hold their pins, without asking upstream', () => {
    const co = checkout();
    const run = fetchDicts(co);
    expect(run.status).toBe(0);
    expect(requested(co)).toEqual([]);
    const manifest = JSON.parse(fs.readFileSync(co.manifest, 'utf8'));
    expect(manifest).toEqual(expectedManifest(dictionary(REVISION), ON_DISK));
    expect(() => validateManifest(manifest)).not.toThrow();
  });

  it('stops on a table that does not hold before it asks upstream for anything', () => {
    const co = checkout({ dictionaries: [dictionary('master')], onDisk: {} });
    const run = fetchDicts(co);
    expect(run.status).not.toBe(0);
    expect(run.output).toMatch(/revision "master" moves — pin a commit or tag/);
    expect(requested(co)).toEqual([]);
    expect(fs.existsSync(co.manifest)).toBe(false);
  });

  it('fetches a clone that holds no dictionary yet', () => {
    const co = checkout({ onDisk: {} });
    const run = fetchDicts(co);
    expect(run.status).toBe(0);
    expect(requested(co)).toEqual([affUrl(REVISION), dicUrl(REVISION)]);
    expect(fs.readFileSync(path.join(co.dicts, 'en.dic'), 'utf8')).toBe(WORDS);
    expect(JSON.parse(fs.readFileSync(co.manifest, 'utf8'))).toEqual(expectedManifest(dictionary(REVISION), ON_DISK));
  });

  it('fetches a file again when its pin moved on, and no other', () => {
    // A pin that was bumped leaves the bytes of the revision before on disk.
    const stale = { 'en.aff': 'TRY the-revision-before\n', 'en.dic': WORDS };
    const co = checkout({ onDisk: stale });
    const run = fetchDicts(co);
    expect(run.status).toBe(0);
    expect(requested(co)).toEqual([affUrl(REVISION)]);
    expect(fs.readFileSync(path.join(co.dicts, 'en.aff'), 'utf8')).toBe(AFFIX);
    expect(JSON.parse(fs.readFileSync(co.manifest, 'utf8'))).toEqual(expectedManifest(dictionary(REVISION), ON_DISK));
  });

  it('stops when the bytes at the revision do not hold the pin, and writes no manifest', () => {
    const stale = { 'en.aff': 'TRY the-revision-before\n', 'en.dic': WORDS };
    const elsewhere = 'TRY elsewhere\n';
    const co = checkout({ onDisk: stale, served: { ...UPSTREAM, [affUrl(REVISION)]: elsewhere } });
    const run = fetchDicts(co);
    expect(run.status).not.toBe(0);
    expect(run.output)
      .toContain(`en.aff at ${affUrl(REVISION)} hashes to ${sha256(elsewhere)}, its pin says ${sha256(AFFIX)}`);
    expect(fs.existsSync(co.manifest)).toBe(false);
  });

  it('stops when upstream does not answer a pinned file, and writes no manifest', () => {
    const co = checkout({ onDisk: {}, served: { [affUrl(REVISION)]: AFFIX } });
    const run = fetchDicts(co);
    expect(run.status).not.toBe(0);
    expect(run.output).toContain(`${dicUrl(REVISION)}: 404`);
    expect(fs.existsSync(co.manifest)).toBe(false);
  });

  it('--update-pins measures every file again and rewrites the table', () => {
    const moved = dictionary(NEXT_REVISION);
    const co = checkout({
      dictionaries: [moved],
      onDisk: {},
      served: { [affUrl(NEXT_REVISION)]: AFFIX, [dicUrl(NEXT_REVISION)]: NEXT_WORDS },
    });
    const run = fetchDicts(co, '--update-pins');
    expect(run.status).toBe(0);
    expect(requested(co)).toEqual([affUrl(NEXT_REVISION), dicUrl(NEXT_REVISION)]);
    const rewritten = { dictionaries: JSON.parse(fs.readFileSync(co.pins, 'utf8')).dictionaries };
    expect(() => validateSources(rewritten)).not.toThrow();
    expect(rewritten.dictionaries[0].files.map((file: { sha256: string }) => file.sha256))
      .toEqual([sha256(AFFIX), sha256(NEXT_WORDS)]);
    const measured = { 'en.aff': AFFIX, 'en.dic': NEXT_WORDS };
    expect(JSON.parse(fs.readFileSync(co.manifest, 'utf8'))).toEqual(expectedManifest(moved, measured));
  });
});

describe('the manifest of a built tree', () => {
  const pinsPath = path.join(REPO_ROOT, 'scripts', 'dict-pins.json');
  const manifestPath = path.join(REPO_ROOT, 'public', 'dicts', 'manifest.json');

  // The build fetches the dictionaries and writes the manifest: a tree that
  // was never built has no file to compare.
  it.skipIf(!fs.existsSync(manifestPath))('holds the contract, with the pins and the fetched files', () => {
    const pins = validateSources(JSON.parse(fs.readFileSync(pinsPath, 'utf8')));
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    validateManifest(manifest);
    expect(manifest.dictionaries.map((entry: { id: string }) => entry.id))
      .toEqual(pins.map((source) => source.id));
    for (const entry of manifest.dictionaries) {
      const source = pins.find((candidate) => candidate.id === entry.id)!;
      expect([entry.revision, entry.license, entry.licenseSource])
        .toEqual([source.revision, source.license, source.licenseSource]);
      expect(entry.sha256).toEqual(Object.fromEntries(source.files.map((file) => [file.name, file.sha256])));
      for (const file of entry.files) {
        const bytes = fs.readFileSync(path.join(REPO_ROOT, 'public', 'dicts', file.name));
        expect([sha256(bytes), file.bytes]).toEqual([entry.sha256[file.name], bytes.length]);
      }
    }
  });
});
