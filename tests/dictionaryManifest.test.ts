import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildManifest,
  validateManifest,
  validateSources,
  type DictionaryPins,
} from '../scripts/dict-manifest.mjs';

/**
 * The dictionary manifest contract (AT-E42): scripts/dict-pins.json and the
 * public/dicts/manifest.json the fetch script writes hold the shape
 * scripts/dict-manifest.mjs enforces. The shipped table is validated as it
 * sits in the repository, so a pin that drifts from the contract fails here
 * before a build fetches anything.
 */

const PINS_PATH = path.resolve('scripts/dict-pins.json');

/** One en dictionary pin, valid for the contract, for the fixtures to mutate. */
function validSource(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'en_US',
    language: 'en',
    origin: 'https://github.com/LibreOffice/dictionaries',
    revision: '208a9fd80b2a182fe20f224cd615119c6323ae2e',
    license: 'BSD-3-Clause',
    licenseSource: 'https://github.com/LibreOffice/dictionaries/blob/208a9fd80b2a182fe20f224cd615119c6323ae2e/en/README_en_US.txt',
    files: [
      {
        name: 'en.aff',
        url: 'https://raw.githubusercontent.com/LibreOffice/dictionaries/208a9fd80b2a182fe20f224cd615119c6323ae2e/en/en_US.aff',
        sha256: 'e746c882dd6f303c2c46e7452804b9201115a6942cfeb15f18f8edf774d2e24e',
      },
      {
        name: 'en.dic',
        url: 'https://raw.githubusercontent.com/LibreOffice/dictionaries/208a9fd80b2a182fe20f224cd615119c6323ae2e/en/en_US.dic',
        sha256: 'f0b1a234bd178bdd01875b2a392a9647f888b8fe879f79c52aae62c2759b3647',
      },
    ],
    ...overrides,
  };
}

/** The fixture pinned to another revision, the URLs of its files following. */
function pinnedTo(revision: string): Record<string, unknown> {
  const source = validSource({ revision });
  const files = (source.files as Record<string, unknown>[]).map((file) => ({
    ...file,
    url: String(file.url).replace('/208a9fd80b2a182fe20f224cd615119c6323ae2e/', `/${revision}/`),
  }));
  return { ...source, files };
}

/** The measured files buildManifest expects, matching the fixture's pins. */
const fetchedFixture = {
  'en.aff': { bytes: 3205, sha256: 'e746c882dd6f303c2c46e7452804b9201115a6942cfeb15f18f8edf774d2e24e' },
  'en.dic': { bytes: 551762, sha256: 'f0b1a234bd178bdd01875b2a392a9647f888b8fe879f79c52aae62c2759b3647' },
};

describe('validateSources (scripts/dict-pins.json contract)', () => {
  it('accepts the shipped pins table as it sits in the repository', () => {
    const pins = JSON.parse(fs.readFileSync(PINS_PATH, 'utf8'));
    const sources = validateSources(pins);
    expect(sources.length).toBeGreaterThanOrEqual(2);
    for (const source of sources) {
      // Pinned to full commit hashes: no entry names a branch or a moved tag.
      expect(source.revision).toMatch(/^[0-9a-f]{40}$/);
    }
    // Every file the app fetches is pinned by name and hash.
    const names = sources.flatMap((source) => source.files.map((file) => file.name));
    expect(new Set(names)).toEqual(new Set(['en.aff', 'en.dic', 'de.aff', 'de.dic']));
  });

  it('carries the licence each dictionary was reviewed under, at the revision it was reviewed at', () => {
    const pins = JSON.parse(fs.readFileSync(PINS_PATH, 'utf8'));
    // Read at these revisions: the German README licenses the dictionary under
    // "GNU GPL, Version 2 oder 3" and the `de.aff` header under "GPLv2, GPLv3";
    // the English README carries SCOWL's MIT-style notice and the Ispell affix
    // file under its BSD licence, with every other list of the collective work
    // named in that same README. The manifest carries what the source its
    // `licenseSource` names states — a pin that moves fails here until it is
    // reviewed again.
    expect(
      validateSources(pins).map(({ id, revision, license, licenseSource }) => ({
        id,
        revision,
        license,
        licenseSource,
      })),
    ).toEqual([
      {
        id: 'en_US',
        revision: '208a9fd80b2a182fe20f224cd615119c6323ae2e',
        license: 'BSD-3-Clause AND MIT',
        licenseSource:
          'https://github.com/LibreOffice/dictionaries/blob/208a9fd80b2a182fe20f224cd615119c6323ae2e/en/README_en_US.txt',
      },
      {
        id: 'de_DE_frami',
        revision: '31bc2a1104a1cd175f900902f994c76dea35c763',
        license: 'GPL-2.0-only OR GPL-3.0-only',
        licenseSource:
          'https://github.com/LibreOffice/dictionaries/blob/31bc2a1104a1cd175f900902f994c76dea35c763/de/README_de_DE_frami.txt',
      },
    ]);
  });

  it('rejects the flat legacy format without a dictionaries list', () => {
    expect(() => validateSources({ pins: { 'en.aff': 'a'.repeat(64) } }))
      .toThrow('must list at least one dictionary under "dictionaries"');
  });

  it('rejects a moving revision', () => {
    expect(() => validateSources({ dictionaries: [pinnedTo('master')] }))
      .toThrow('revision "master" moves — pin a commit or tag');
  });

  it.each(['develop', 'dev', 'trunk', 'default', 'release', 'stable', 'HEAD', 'latest', 'Master'])(
    'rejects "%s", a name that is moved onto whatever is current',
    (revision) => {
      expect(() => validateSources({ dictionaries: [pinnedTo(revision)] }))
        .toThrow(`revision "${revision}" moves — pin a commit or tag`);
    },
  );

  it('accepts a revision that names a tag', () => {
    expect(() => validateSources({ dictionaries: [pinnedTo('v1.2.3')] })).not.toThrow();
  });

  it('rejects a file URL that does not carry the pinned revision', () => {
    const source = validSource();
    (source.files as Record<string, unknown>[])[0].url =
      'https://raw.githubusercontent.com/LibreOffice/dictionaries/master/en/en_US.aff';
    expect(() => validateSources({ dictionaries: [source] }))
      .toThrow('url is not pinned to revision');
  });

  it('rejects an http (non-https) file URL', () => {
    const source = validSource();
    (source.files as Record<string, unknown>[])[0].url =
      'http://raw.githubusercontent.com/LibreOffice/dictionaries/208a9fd80b2a182fe20f224cd615119c6323ae2e/en/en_US.aff';
    expect(() => validateSources({ dictionaries: [source] }))
      .toThrow('url must be an https URL');
  });

  it('rejects a file pinned without a well-formed sha256', () => {
    const source = validSource();
    (source.files as Record<string, unknown>[])[0].sha256 = 'e746c882';
    expect(() => validateSources({ dictionaries: [source] }))
      .toThrow('sha256 must be 64 lowercase hex digits');
  });

  it('rejects a dictionary without a licence', () => {
    const source = validSource({ license: '' });
    expect(() => validateSources({ dictionaries: [source] })).toThrow('license is missing');
  });

  it('rejects a licence that is not an SPDX expression', () => {
    const source = validSource({ license: 'Proprietary EULA with resale restrictions' });
    expect(() => validateSources({ dictionaries: [source] }))
      .toThrow('is not an SPDX expression');
  });

  it('rejects a dictionary whose id is listed twice', () => {
    expect(() => validateSources({ dictionaries: [validSource(), validSource()] }))
      .toThrow('id is listed twice');
  });
});

describe('buildManifest', () => {
  it('writes one entry with a sha256 object map and the measured bytes', () => {
    const manifest = buildManifest([validSource() as unknown as DictionaryPins['dictionaries'][number]], fetchedFixture);
    expect(manifest.dictionaries.length).toBe(1);
    const entry = manifest.dictionaries[0];
    expect(Object.keys(entry)).toEqual([
      'id', 'language', 'origin', 'revision', 'license', 'licenseSource', 'sha256', 'files',
    ]);
    expect(entry.sha256).toEqual({
      'en.aff': 'e746c882dd6f303c2c46e7452804b9201115a6942cfeb15f18f8edf774d2e24e',
      'en.dic': 'f0b1a234bd178bdd01875b2a392a9647f888b8fe879f79c52aae62c2759b3647',
    });
    expect(entry.files).toEqual([
      { name: 'en.aff', bytes: 3205 },
      { name: 'en.dic', bytes: 551762 },
    ]);
    expect(entry.revision).toBe('208a9fd80b2a182fe20f224cd615119c6323ae2e');
    // The written manifest passes its own validator.
    expect(() => validateManifest(manifest)).not.toThrow();
  });

  it('fails when a fetched file does not hold its pin', () => {
    const drifted = {
      ...fetchedFixture,
      'en.dic': { bytes: 551762, sha256: 'f'.repeat(64) },
    };
    expect(() => buildManifest([validSource() as unknown as DictionaryPins['dictionaries'][number]], drifted))
      .toThrow('does not equal its pin');
  });

  it('fails when a fetched file is missing', () => {
    expect(() => buildManifest([validSource() as unknown as DictionaryPins['dictionaries'][number]], {}))
      .toThrow('is missing from the fetched files');
  });
});

describe('validateManifest', () => {
  it('rejects a manifest whose sha256 is a single string instead of a map', () => {
    const manifest = buildManifest([validSource() as unknown as DictionaryPins['dictionaries'][number]], fetchedFixture);
    const broken = { dictionaries: [{ ...manifest.dictionaries[0], sha256: 'e746c882' }] };
    expect(() => validateManifest(broken)).toThrow('sha256 and a non-empty files list are required');
  });

  it('rejects a manifest entry with keys beyond the contract', () => {
    const manifest = buildManifest([validSource() as unknown as DictionaryPins['dictionaries'][number]], fetchedFixture);
    const broken = { dictionaries: [{ ...manifest.dictionaries[0], extra: true }] };
    expect(() => validateManifest(broken)).toThrow('keys must be exactly');
  });

  it('rejects a manifest whose sha256 map does not match its files list', () => {
    const manifest = buildManifest([validSource() as unknown as DictionaryPins['dictionaries'][number]], fetchedFixture);
    const entry = { ...manifest.dictionaries[0], sha256: { 'en.aff': manifest.dictionaries[0].sha256['en.aff'] } };
    expect(() => validateManifest({ dictionaries: [entry] }))
      .toThrow('sha256 of file "en.dic" must be 64 lowercase hex digits');
  });

  it('rejects the legacy one-entry-per-file shape (duplicate ids)', () => {
    const manifest = buildManifest([validSource() as unknown as DictionaryPins['dictionaries'][number]], fetchedFixture);
    const half = manifest.dictionaries[0];
    const doubled = {
      dictionaries: [
        { ...half, sha256: { 'en.aff': half.sha256['en.aff'] }, files: [half.files[0]] },
        { ...half, sha256: { 'en.dic': half.sha256['en.dic'] }, files: [half.files[1]] },
      ],
    };
    expect(() => validateManifest(doubled)).toThrow('id is listed twice');
  });
});
