/**
 * scripts/office-proof-lib.mjs — what the office proofs share
 *
 * They find the office suite, bundle the codecs for plain node, hand a file
 * to LibreOffice and count a check that failed.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The name of the office suite on this machine, or null when there is none. */
export function findOfficeBinary() {
  for (const candidate of ['soffice', 'libreoffice']) {
    const probe = spawnSync(candidate, ['--version'], { stdio: 'ignore', shell: true });
    if (!probe.error && probe.status === 0) return candidate;
  }
  return null;
}

/** Bundle the TypeScript codecs so plain node can run them. */
export async function bundleCodecs() {
  const esbuild = await import('esbuild');
  const outdir = mkdtempSync(path.join(tmpdir(), 'openwrite-office-'));
  await esbuild.build({
    entryPoints: {
      docxCodec: path.join(rootDir, 'src/core/docxCodec.ts'),
      odtCodec: path.join(rootDir, 'src/core/odtCodec.ts'),
    },
    outdir,
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node20',
    outExtension: { '.js': '.mjs' },
    // A CommonJS dependency reaches for a node built-in at runtime.
    banner: {
      js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
    },
    logLevel: 'silent',
  });
  return {
    docx: path.join(outdir, 'docxCodec.mjs'),
    odt: path.join(outdir, 'odtCodec.mjs'),
  };
}

/**
 * Hand a file to LibreOffice and return the flat OpenDocument file it writes.
 * The flat file lies next to the source, with the extension `.fodt`.
 */
export function convert(office, file, outDir) {
  const profile = path.join(outDir, 'profile');
  const result = spawnSync(
    office,
    [
      '--headless',
      '--norestore',
      `-env:UserInstallation=file://${profile}`,
      '--convert-to',
      'fodt',
      '--outdir',
      outDir,
      file,
    ],
    { stdio: 'pipe', encoding: 'utf8', shell: true },
  );
  if (result.error) {
    throw new Error(`LibreOffice could not be started: ${result.error.message}`);
  }
  const converted = path.join(outDir, `${path.basename(file, path.extname(file))}.fodt`);
  return readFileSync(converted, 'utf8');
}

/** Hand a file to LibreOffice, let it write a .odt of its own, return the bytes. */
export function convertToOdt(office, file, outDir) {
  const profile = path.join(outDir, 'profile');
  const result = spawnSync(
    office,
    [
      '--headless',
      '--norestore',
      `-env:UserInstallation=file://${profile}`,
      '--convert-to',
      'odt',
      '--outdir',
      outDir,
      file,
    ],
    { stdio: 'pipe', encoding: 'utf8', shell: true },
  );
  if (result.error) {
    throw new Error(`LibreOffice could not be started: ${result.error.message}`);
  }
  const converted = path.join(outDir, `${path.basename(file, path.extname(file))}.odt`);
  return readFileSync(converted);
}

/** Log a check and say true when it holds; the detail names what was found instead. */
export function check(name, condition, detail) {
  if (condition) {
    console.log(`  ok   ${name}`);
    return true;
  }
  console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  return false;
}

/** The bytes of a node buffer as the buffer the codecs take. */
export function toArrayBuffer(bytes) {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}
