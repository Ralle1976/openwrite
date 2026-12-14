/**
 * The types of scripts/dict-manifest.mjs.
 *
 * The script runs as plain node, so it carries no types of its own; this file
 * gives the test suite and the type check something to read.
 */

/** One file of a dictionary as scripts/dict-pins.json pins it. */
export interface DictionaryPin {
  /** The name of the file under public/dicts/. */
  name: string;
  /** The https URL of the file, pinned to the revision of its dictionary. */
  url: string;
  /** The SHA-256 of the file, 64 lowercase hex digits. */
  sha256: string;
}

/** One dictionary as scripts/dict-pins.json states it. */
export interface DictionarySource {
  id: string;
  /** The language the app loads the files of this dictionary for. */
  language: string;
  origin: string;
  /** The commit or tag every file is fetched from. */
  revision: string;
  /** An SPDX licence expression. */
  license: string;
  /** The https URL of the upstream statement this licence was read from. */
  licenseSource: string;
  files: DictionaryPin[];
}

export interface DictionaryPins {
  dictionaries: DictionarySource[];
}

/** A file as it was measured after the fetch. */
export interface FetchedFile {
  bytes: number;
  sha256: string;
}

export interface DictionaryFile {
  name: string;
  bytes: number;
}

/** One entry of public/dicts/manifest.json — exactly these keys. */
export interface DictionaryEntry {
  id: string;
  language: string;
  origin: string;
  revision: string;
  license: string;
  licenseSource: string;
  /** The SHA-256 of every file, by file name. */
  sha256: Record<string, string>;
  files: DictionaryFile[];
}

export interface DictionaryManifest {
  dictionaries: DictionaryEntry[];
}

/** Throws at the first problem, naming the dictionary and the field. */
export declare function validateSources(pins: unknown): DictionarySource[];

/** Throws at the first problem, naming the dictionary and the field. */
export declare function buildManifest(
  sources: DictionarySource[],
  fetched: Record<string, FetchedFile>,
): DictionaryManifest;

/** Throws at the first problem, naming the dictionary and the field. */
export declare function validateManifest(manifest: unknown): void;
