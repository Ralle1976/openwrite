import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sanitizeImportedHtml } from '../src/core/htmlSanitizer';
import { readPngSize } from '../src/core/imageSize';
import { KEEP_SETTING_KEY, setKeepingOn } from '../src/core/keepSetting';
import { computeDocumentMetrics, extractPlainText } from '../src/core/metrics';
import { estimateBlockWeight, paginateHtmlBlocks } from '../src/core/pagination';
import { discardStoredSession, SESSION_CONTENT_KEYS } from '../src/core/sessionDiscard';
import { SIGNATURE_VAULT_KEY } from '../src/core/sessionKeys';
import type { AsyncKeyValueBackend, StorageLike } from '../src/core/sessionStore';
import {
  buildSignatureBlockHtml,
  computeSignatureDigestPreview,
  formatSignatureBadge,
  isSafeSignaturePngDataUrl,
  MAX_SIGNATURE_DATA_URL_LENGTH,
  normalizeSignatureAttributes,
  parseSignatureBlockHtml,
} from '../src/core/signatureBlock';
import {
  cleanPaperBackgroundRgba,
  cleanupRgbaToPng,
  cleanupUploadedImageToPng,
  computeOpaqueBoundingBox,
  encodeRgbaToPngDataUrl,
  fitDimensionsWithinCap,
  MAX_SIGNATURE_SOURCE_DIM,
  MAX_SIGNATURE_UPLOAD_BYTES,
  rasterizeStrokesToPng,
  rasterizeTypedSignatureToPng,
  validateSignatureDimensions,
  validateSignatureUpload,
} from '../src/core/signatureRasterizer';
import {
  clearSignatureVault,
  createSignatureVaultStore,
  loadSignatureVault,
  MAX_VAULT_ENTRIES,
  MAX_VAULT_ENTRY_BYTES,
  normalizeVaultEntries,
  removeSignatureFromVault,
  saveSignatureToVault,
} from '../src/core/signatureVault';
import type { TipTapNode } from '../src/types/document';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function createMemoryIdb(): AsyncKeyValueBackend & { data: Map<string, unknown>; calls: number } {
  const data = new Map<string, unknown>();
  let calls = 0;
  return {
    name: 'indexeddb',
    data,
    get calls() {
      return calls;
    },
    async get<T>(key: string) {
      calls += 1;
      return data.get(key) as T | undefined;
    },
    async set<T>(key: string, value: T) {
      calls += 1;
      data.set(key, value);
    },
  };
}

function decodePngDataUrl(dataUrl: string): Uint8Array {
  const b64 = dataUrl.replace(/^data:image\/png;base64,/i, '');
  return Uint8Array.from(Buffer.from(b64, 'base64'));
}

const SAMPLE_PNG_DATA_URL = encodeRgbaToPngDataUrl(new Uint8ClampedArray([20, 33, 61, 255]), 1, 1);

beforeEach(() => {
  vi.unstubAllGlobals();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('signatureBlock domain normalization, HTML round-trip, and digest', () => {
  it('normalizes modes, statuses, clamped width, and drops unsafe image URLs', () => {
    const normalized = normalizeSignatureAttributes({
      src: SAMPLE_PNG_DATA_URL,
      signerName: '  Ada\nLovelace  ',
      signerRole: 'Chief Architect',
      signedDate: '2026-12-19',
      signedPlace: 'London',
      status: 'approved',
      captureMode: 'type',
      width: 200,
      inkColor: '#000',
      svgPath: 'M 0 0 L 10 10 <script>alert(1)</script>',
    });

    expect(normalized.captureMode).toBe('typed');
    expect(normalized.status).toBe('approved');
    expect(normalized.width).toBe(100);
    expect(normalized.signerName).toBe('Ada Lovelace');
    expect(normalized.inkColor).toBe('#000000');
    expect(normalized.svgPath).not.toContain('script');
    expect(normalized.verificationDigestPreview).toMatch(/^sig-[0-9a-f]{8}-[0-9a-f]{8}$/);

    const unsafe = normalizeSignatureAttributes({
      src: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      signerName: 'Mallory',
      status: 'draft',
      captureMode: 'image',
      width: 2,
    });
    expect(unsafe.src).toBe('');
    expect(unsafe.status).toBe('pending');
    expect(unsafe.captureMode).toBe('upload');
    expect(unsafe.width).toBe(15);

    const oversized = `data:image/png;base64,${'A'.repeat(MAX_SIGNATURE_DATA_URL_LENGTH)}`;
    expect(isSafeSignaturePngDataUrl(oversized)).toBe(false);
  });

  it('produces deterministic tamper-sensitive verification digests', () => {
    const base = {
      src: SAMPLE_PNG_DATA_URL,
      signerName: 'Grace Hopper',
      signerRole: 'Reviewer',
      signedDate: '2026-12-19',
      signedPlace: 'Berlin',
      status: 'signed' as const,
      captureMode: 'draw' as const,
    };
    const d1 = computeSignatureDigestPreview(base);
    const d2 = computeSignatureDigestPreview({ ...base });
    const d3 = computeSignatureDigestPreview({ ...base, status: 'approved' });
    expect(d1).toBe(d2);
    expect(d1).not.toBe(d3);
    expect(computeSignatureDigestPreview({ signerName: '', src: '', svgPath: '' })).toBe('');
  });

  it('builds canonical contract HTML that survives parseSignatureBlockHtml and htmlSanitizer', () => {
    const html = buildSignatureBlockHtml({
      src: SAMPLE_PNG_DATA_URL,
      signerName: 'Ada "Countess" & Co',
      signerRole: 'Legal Counsel',
      signedDate: '2026-12-19',
      signedPlace: 'Munich',
      status: 'signed',
      captureMode: 'draw',
      width: 60,
    });

    expect(html).toContain('data-ow-signature="true"');
    expect(html).toContain('data-status="signed"');
    expect(html).toContain('data-capture-mode="draw"');
    expect(html).toContain('data-width="60"');
    expect(html).toContain('src="data:image/png;base64,');

    const sanitized = sanitizeImportedHtml(html);
    const parsed = parseSignatureBlockHtml(sanitized);
    expect(parsed).not.toBeNull();
    expect(parsed!.signerName).toBe('Ada "Countess" & Co');
    expect(parsed!.signerRole).toBe('Legal Counsel');
    expect(parsed!.signedDate).toBe('2026-12-19');
    expect(parsed!.signedPlace).toBe('Munich');
    expect(parsed!.status).toBe('signed');
    expect(parsed!.captureMode).toBe('draw');
    expect(parsed!.width).toBe(60);
    expect(parsed!.src).toBe(SAMPLE_PNG_DATA_URL);
  });

  it('formats accessible status badges with symbol redundancy', () => {
    expect(formatSignatureBadge('signed').text).toBe('✓ Signed');
    expect(formatSignatureBadge('approved').text).toBe('✔ Approved');
    expect(formatSignatureBadge('pending').text).toBe('○ Pending');
  });
});

describe('signatureRasterizer paper cleanup, auto-crop, and caps', () => {
  it('enforces upload byte-size, MIME, and dimension caps before decode', async () => {
    expect(() => validateSignatureUpload(MAX_SIGNATURE_UPLOAD_BYTES + 1, 'image/png')).toThrow(/limit/i);
    expect(() => validateSignatureUpload(1024, 'image/svg+xml')).toThrow(/Unsupported/i);
    expect(() => validateSignatureDimensions(MAX_SIGNATURE_SOURCE_DIM + 1, 100)).toThrow(/cap/i);
    expect(fitDimensionsWithinCap(1440, 480)).toEqual({ width: 720, height: 240 });

    // Build a synthetic PNG header claiming 4096x4096 so cleanupUploadedImageToPng rejects before Image load.
    const ihdr = new Uint8Array(24);
    ihdr.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
    const dv = new DataView(ihdr.buffer);
    dv.setUint32(16, 4096);
    dv.setUint32(20, 4096);
    const oversizedHeaderUrl = `data:image/png;base64,${Buffer.from(ihdr).toString('base64')}`;
    await expect(cleanupUploadedImageToPng(oversizedHeaderUrl)).rejects.toThrow(/2048px cap/i);
  });

  it('removes bright low-chroma paper background and auto-crops to ink bounds as transparent PNG', () => {
    const w = 40;
    const h = 30;
    const rgba = new Uint8ClampedArray(w * h * 4);
    // Fill with warm cream paper (high luminance, low chroma)
    for (let i = 0; i < w * h * 4; i += 4) {
      rgba[i] = 248;
      rgba[i + 1] = 244;
      rgba[i + 2] = 234;
      rgba[i + 3] = 255;
    }
    // Paint dark blue ink rectangle at x=12..19, y=10..14 (8x5)
    for (let y = 10; y <= 14; y += 1) {
      for (let x = 12; x <= 19; x += 1) {
        const idx = (y * w + x) * 4;
        rgba[idx] = 18;
        rgba[idx + 1] = 36;
        rgba[idx + 2] = 92;
        rgba[idx + 3] = 255;
      }
    }

    const cleaned = cleanPaperBackgroundRgba(rgba, w, h);
    expect(cleaned.inkPixels).toBe(40);
    expect(cleaned.data[3]).toBe(0); // corner paper became transparent

    const bounds = computeOpaqueBoundingBox(cleaned.data, w, h, 8, 2);
    expect(bounds).toEqual({ x: 10, y: 8, width: 12, height: 9 });

    const out = cleanupRgbaToPng(rgba, w, h, { padding: 2, targetInkColor: '#112233' });
    expect(out.width).toBe(12);
    expect(out.height).toBe(9);
    expect(isSafeSignaturePngDataUrl(out.pngDataUrl)).toBe(true);
    expect(readPngSize(decodePngDataUrl(out.pngDataUrl))).toEqual({ width: 12, height: 9 });

    // Blank paper throws instead of emitting an empty PNG
    const blank = new Uint8ClampedArray(16 * 16 * 4).fill(255);
    expect(() => cleanupRgbaToPng(blank, 16, 16)).toThrow(/No signature ink/i);
  });

  it('rasterizes drawn strokes and typed text into valid auto-cropped transparent PNGs', () => {
    const drawn = rasterizeStrokesToPng(
      [{ points: [{ x: 40, y: 40 }, { x: 120, y: 65 }, { x: 180, y: 45 }] }],
      { inkColor: '#14213d', padding: 4 },
    );
    expect(isSafeSignaturePngDataUrl(drawn.pngDataUrl)).toBe(true);
    expect(drawn.svgPath).toContain('M 40.0 40.0');
    expect(readPngSize(decodePngDataUrl(drawn.pngDataUrl))).toEqual({
      width: drawn.width,
      height: drawn.height,
    });
    expect(drawn.width).toBeLessThan(200);

    const typed = rasterizeTypedSignatureToPng('Ada Lovelace', { fontStyle: 'classic' });
    expect(isSafeSignaturePngDataUrl(typed.pngDataUrl)).toBe(true);
    expect(readPngSize(decodePngDataUrl(typed.pngDataUrl))).toEqual({
      width: typed.width,
      height: typed.height,
    });
    expect(() => rasterizeTypedSignatureToPng('   ')).toThrow(/empty/i);
  });
});

describe('signatureVault privacy gate, caps, and discard sweep', () => {
  it('registers SIGNATURE_VAULT_KEY in SESSION_CONTENT_KEYS and sweeps it on discard', async () => {
    expect(SIGNATURE_VAULT_KEY).toBe('openwrite.signatures.v1');
    expect(SESSION_CONTENT_KEYS).toContain(SIGNATURE_VAULT_KEY);

    const storage = createMemoryStorage({
      [SIGNATURE_VAULT_KEY]: '[]',
      [KEEP_SETTING_KEY]: 'on',
    });
    vi.stubGlobal('window', { localStorage: storage });

    await discardStoredSession();
    expect(storage.getItem(SIGNATURE_VAULT_KEY)).toBeNull();
  });

  it('never reads or writes when isKeepingOn() is off', async () => {
    vi.stubGlobal('window', { localStorage: createMemoryStorage() });
    setKeepingOn(false);
    const backend = createMemoryIdb();
    backend.data.set(SIGNATURE_VAULT_KEY, [{ id: 'sig_old', label: 'Old', src: SAMPLE_PNG_DATA_URL }]);

    const store = createSignatureVaultStore({ backend, localStorage: createMemoryStorage() });
    expect(await loadSignatureVault(store)).toEqual([]);
    const saveRes = await saveSignatureToVault(store, {
      label: 'Ada',
      signerName: 'Ada Lovelace',
      signerRole: 'Lead',
      signedPlace: 'London',
      captureMode: 'draw',
      src: SAMPLE_PNG_DATA_URL,
    });
    expect(saveRes.save).toEqual({ ok: true, kept: false, backend: 'memory' });
    expect(backend.calls).toBe(0);
  });

  it('saves, updates, removes, clears, and enforces entry/payload caps when keeping is on', async () => {
    const storage = createMemoryStorage({ [KEEP_SETTING_KEY]: 'on' });
    vi.stubGlobal('window', { localStorage: storage });
    const backend = createMemoryIdb();
    const store = createSignatureVaultStore({ backend, localStorage: createMemoryStorage() });

    const saved = await saveSignatureToVault(store, {
      id: 'sig_primary',
      label: 'Primary',
      signerName: 'Ada Lovelace',
      signerRole: 'CTO',
      signedPlace: 'London',
      captureMode: 'draw',
      src: SAMPLE_PNG_DATA_URL,
    });
    expect(saved.save.ok).toBe(true);
    expect(saved.entries).toHaveLength(1);
    expect((await loadSignatureVault(store))[0].id).toBe('sig_primary');

    const removed = await removeSignatureFromVault(store, 'sig_primary');
    expect(removed.entries).toEqual([]);

    await saveSignatureToVault(store, {
      label: 'Temp',
      signerName: 'Grace',
      signerRole: '',
      signedPlace: '',
      captureMode: 'typed',
      src: SAMPLE_PNG_DATA_URL,
    });
    await clearSignatureVault(store);
    expect(await loadSignatureVault(store)).toEqual([]);

    // Enforce MAX_VAULT_ENTRIES and MAX_VAULT_ENTRY_BYTES
    const oversizedPng = `data:image/png;base64,${'A'.repeat(MAX_VAULT_ENTRY_BYTES)}`;
    const many = Array.from({ length: MAX_VAULT_ENTRIES + 5 }, (_, i) => ({
      id: `sig_${i}`,
      label: `Sig ${i}`,
      signerName: `Signer ${i}`,
      signerRole: '',
      signedPlace: '',
      captureMode: 'draw',
      src: SAMPLE_PNG_DATA_URL,
      updatedAt: new Date(1700000000000 + i * 1000).toISOString(),
    }));
    const normalized = normalizeVaultEntries([
      ...many,
      { id: 'bad selector!', label: 'Bad', src: SAMPLE_PNG_DATA_URL },
      { id: 'sig_huge', label: 'Huge', src: oversizedPng },
    ]);
    expect(normalized).toHaveLength(MAX_VAULT_ENTRIES);
    expect(normalized[0].id).toBe(`sig_${MAX_VAULT_ENTRIES + 4}`);
  });
});

describe('metrics and pagination integration for signatureBlock', () => {
  it('counts signatureBlock in metrics and extracts signer text', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Contract body.' }] },
        {
          type: 'signatureBlock',
          attrs: {
            src: SAMPLE_PNG_DATA_URL,
            signerName: 'Ada Lovelace',
            signerRole: 'Director',
            signedPlace: 'London',
            signedDate: '2026-12-19',
            status: 'approved',
            captureMode: 'draw',
            width: 55,
          },
        },
      ],
    };

    const text = extractPlainText(doc, { finalText: true });
    expect(text).toContain('✔ Approved: Ada Lovelace, Director, London, 2026-12-19');
    const metrics = computeDocumentMetrics(doc);
    expect(metrics.signatures).toBe(1);
    expect(metrics.words).toBeGreaterThan(5);
  });

  it('weights data-ow-signature blocks deterministically in pagination', () => {
    const signedHtml = buildSignatureBlockHtml({ src: SAMPLE_PNG_DATA_URL, signerName: 'Ada', status: 'signed' });
    const pendingHtml = buildSignatureBlockHtml({ src: '', signerName: 'Ada', status: 'pending' });
    expect(estimateBlockWeight(signedHtml)).toBe(9);
    expect(estimateBlockWeight(pendingHtml)).toBe(6.5);

    const pages = paginateHtmlBlocks(['<p>Agreement</p>', signedHtml], 'A4');
    expect(pages).toHaveLength(1);
    expect(pages[0].htmlBlocks[1]).toContain('data-ow-signature="true"');
  });
});
