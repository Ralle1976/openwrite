import type { SignatureMode } from '../types/document';
import { isKeepingOn } from './keepSetting';
import { SIGNATURE_VAULT_KEY } from './sessionKeys';
import {
  createLocalSessionStore,
  type AsyncKeyValueBackend,
  type LocalSessionStore,
  type SessionSaveResult,
  type StorageLike,
} from './sessionStore';
import {
  DEFAULT_SIGNATURE_INK_COLOR,
  isSafeSignaturePngDataUrl,
  normalizeSignatureFontStyle,
  normalizeSignatureInkColor,
  normalizeSignatureMode,
  sanitizeSignatureSvgPath,
  sanitizeSignatureText,
} from './signatureBlock';

export const MAX_VAULT_ENTRIES = 12;
export const MAX_VAULT_ENTRY_BYTES = 262_144;
export const MAX_VAULT_TOTAL_BYTES = 1_572_864;

const SAFE_VAULT_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export interface SignatureVaultEntry {
  id: string;
  label: string;
  signerName: string;
  signerRole: string;
  signedPlace: string;
  captureMode: SignatureMode;
  src: string;
  inkColor?: string;
  fontStyle?: string;
  svgPath?: string;
  updatedAt: string;
}

export interface CreateSignatureVaultOptions {
  backend?: AsyncKeyValueBackend | null;
  localStorage?: StorageLike | null;
  idbFactory?: IDBFactory | null;
}

/** Generate a selector-safe unique id for a stored Signature Vault entry. */
export function makeVaultEntryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `sig_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
  return `sig_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeIsoDate(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return new Date().toISOString();
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

/** Normalize one raw Signature Vault entry, dropping invalid or oversized payloads. */
export function normalizeVaultEntry(raw: unknown): SignatureVaultEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<SignatureVaultEntry>;
  if (typeof candidate.id !== 'string' || !SAFE_VAULT_ID_RE.test(candidate.id)) return null;
  if (!isSafeSignaturePngDataUrl(candidate.src)) return null;
  const signerName = sanitizeSignatureText(candidate.signerName);
  const label = sanitizeSignatureText(candidate.label, 80) || signerName || 'Signature';
  const inkColor = normalizeSignatureInkColor(candidate.inkColor);
  const fontStyle = normalizeSignatureFontStyle(candidate.fontStyle);
  const svgPath = sanitizeSignatureSvgPath(candidate.svgPath);
  const entry: SignatureVaultEntry = {
    id: candidate.id,
    label,
    signerName,
    signerRole: sanitizeSignatureText(candidate.signerRole),
    signedPlace: sanitizeSignatureText(candidate.signedPlace),
    captureMode: normalizeSignatureMode(candidate.captureMode),
    src: candidate.src.trim(),
    ...(inkColor !== DEFAULT_SIGNATURE_INK_COLOR ? { inkColor } : {}),
    ...(fontStyle !== 'script' ? { fontStyle } : {}),
    ...(svgPath ? { svgPath } : {}),
    updatedAt: normalizeIsoDate(candidate.updatedAt),
  };
  return JSON.stringify(entry).length > MAX_VAULT_ENTRY_BYTES ? null : entry;
}

/** Normalize, deduplicate, sort newest-first, and cap vault entries by count and total bytes. */
export function normalizeVaultEntries(raw: unknown): SignatureVaultEntry[] {
  if (!Array.isArray(raw)) return [];
  const deduped = new Map<string, SignatureVaultEntry>();
  for (const item of raw) {
    const entry = normalizeVaultEntry(item);
    if (!entry) continue;
    const prev = deduped.get(entry.id);
    if (!prev || entry.updatedAt > prev.updatedAt) deduped.set(entry.id, entry);
  }
  const sorted = Array.from(deduped.values()).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
  const kept: SignatureVaultEntry[] = [];
  let totalBytes = 2;
  for (const entry of sorted) {
    if (kept.length >= MAX_VAULT_ENTRIES) break;
    const entryBytes = JSON.stringify(entry).length + (kept.length > 0 ? 1 : 0);
    if (totalBytes + entryBytes > MAX_VAULT_TOTAL_BYTES) continue;
    kept.push(entry);
    totalBytes += entryBytes;
  }
  return kept;
}

/** Create a privacy-gated local session store for reusable user signatures. */
export function createSignatureVaultStore(options: CreateSignatureVaultOptions = {}): LocalSessionStore<SignatureVaultEntry[]> {
  return createLocalSessionStore<SignatureVaultEntry[]>({
    key: SIGNATURE_VAULT_KEY,
    fallback: [],
    normalize: normalizeVaultEntries,
    ...options,
  });
}

/** Load saved vault entries, returning an empty list when session keeping is off. */
export async function loadSignatureVault(store: LocalSessionStore<SignatureVaultEntry[]>): Promise<SignatureVaultEntry[]> {
  if (!isKeepingOn()) return [];
  return (await store.load()).value;
}

/** Save or update a signature entry in the vault (no-op when session keeping is off). */
export async function saveSignatureToVault(
  store: LocalSessionStore<SignatureVaultEntry[]>,
  input: Omit<SignatureVaultEntry, 'id' | 'updatedAt'> & { id?: string },
): Promise<{ save: SessionSaveResult; entries: SignatureVaultEntry[] }> {
  if (!isKeepingOn()) return { save: { ok: true, kept: false, backend: 'memory' }, entries: [] };
  const candidate = normalizeVaultEntry({
    ...input,
    id: input.id && SAFE_VAULT_ID_RE.test(input.id) ? input.id : makeVaultEntryId(),
    updatedAt: new Date().toISOString(),
  });
  const existing = await loadSignatureVault(store);
  if (!candidate) {
    return { save: { ok: false, backend: 'memory', error: new Error('Invalid or oversized signature entry') }, entries: existing };
  }
  const next = normalizeVaultEntries([candidate, ...existing.filter((item) => item.id !== candidate.id)]);
  return { save: await store.save(next), entries: next };
}

/** Remove one entry by id from the vault (no-op when session keeping is off). */
export async function removeSignatureFromVault(store: LocalSessionStore<SignatureVaultEntry[]>, id: string): Promise<{ save: SessionSaveResult; entries: SignatureVaultEntry[] }> {
  if (!isKeepingOn()) return { save: { ok: true, kept: false, backend: 'memory' }, entries: [] };
  const next = (await loadSignatureVault(store)).filter((entry) => entry.id !== id);
  return { save: await store.save(next), entries: next };
}

/** Clear all entries from the vault (no-op when session keeping is off). */
export async function clearSignatureVault(store: LocalSessionStore<SignatureVaultEntry[]>): Promise<SessionSaveResult> {
  if (!isKeepingOn()) return { ok: true, kept: false, backend: 'memory' };
  return store.save([]);
}
