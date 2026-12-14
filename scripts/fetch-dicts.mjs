#!/usr/bin/env node
/**
 * fetch-dicts.mjs — fetch and SHA-256-verify the hunspell dictionaries of the
 * proofing dictionary tier.
 *
 * scripts/dict-pins.json is the single source: every dictionary it lists (in
 * the shape `validateSources` of scripts/dict-manifest.mjs enforces — an https
 * origin, a pinned commit or tag, an SPDX licence with its source URL and one
 * pinned `{name, url, sha256}` per file) is fetched into public/dicts/, where
 * the app loads it from the app origin only. The validators of that module
 * hold the run in this order: `validateSources` stops a table that does not
 * hold before anything is fetched, `buildManifest` stops a file whose measured
 * bytes do not equal its pin, and `validateManifest` reads the manifest back
 * from disk — the file the app loads has to hold the contract as it lies
 * there. The fetched data stays out of git; a fresh clone fetches at build
 * time.
 *
 * Usage: node scripts/fetch-dicts.mjs [--update-pins]
 *   --update-pins fetches every pinned file again and rewrites
 *   scripts/dict-pins.json with the hashes it measured — a hash that differs
 *   from the table is printed, not refused; the review of the new pin
 *   (licence, revision) stays with the editor of the table.
 */

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildManifest, validateManifest, validateSources } from './dict-manifest.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'public/dicts');
const pinsPath = resolve(root, 'scripts/dict-pins.json');
const manifestPath = resolve(root, 'public/dicts/manifest.json');
const updatePins = process.argv.includes('--update-pins');

const sha256 = (file) =>
  createHash('sha256').update(readFileSync(file)).digest('hex');

async function download(url, file) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  await writeFile(file, Buffer.from(await response.arrayBuffer()));
}

const pins = JSON.parse(await readFile(pinsPath, 'utf8'));
// A table that does not hold stops here, before anything is fetched.
const sources = validateSources(pins);

await mkdir(outDir, { recursive: true });
const fetched = {};
const nextPins = [];
for (const source of sources) {
  const files = [];
  for (const pin of source.files) {
    const file = resolve(outDir, pin.name);
    // A file is fetched when it is missing, again under --update-pins, and
    // when it is not the file the table pins now: a pin that moved on leaves
    // the bytes of the old revision on disk.
    if (!existsSync(file) || updatePins || sha256(file) !== pin.sha256) {
      console.log(`fetch ${pin.name} <- ${pin.url}`);
      await download(pin.url, file);
    }
    const hash = sha256(file);
    const bytes = statSync(file).size;
    if (hash !== pin.sha256 && !updatePins) {
      throw new Error(
        `${pin.name} at ${pin.url} hashes to ${hash}, its pin says ${pin.sha256} — the pin does not describe the file at that revision`,
      );
    }
    if (hash !== pin.sha256) console.log(`pin  ${pin.name} ${hash}`);
    fetched[pin.name] = { bytes, sha256: hash };
    files.push({ name: pin.name, url: pin.url, sha256: hash });
    console.log(`ok   ${pin.name}`);
  }
  nextPins.push({ ...source, files });
}

// The measured bytes against the pins, and the shape of what is written.
const manifest = buildManifest(nextPins, fetched);

if (updatePins) {
  await writeFile(pinsPath, `${JSON.stringify({ dictionaries: nextPins }, null, 2)}\n`);
  console.log(`wrote ${pinsPath}`);
}

await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
validateManifest(JSON.parse(await readFile(manifestPath, 'utf8')));
console.log(`wrote ${manifestPath}`);
