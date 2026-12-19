import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { BookmarkPlus, CheckCircle2, Clock, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { isKeepingOn } from '../core/keepSetting';
import {
  DEFAULT_SIGNATURE_INK_COLOR,
  DEFAULT_SIGNATURE_WIDTH_PCT,
  isSafeSignaturePngDataUrl,
  normalizeSignatureAttributes,
} from '../core/signatureBlock';
import {
  cleanupUploadedImageToPng,
  encodeRgbaToPngDataUrl,
  rasterizeStrokesToPng,
  rasterizeTypedSignatureToPng,
  type SignatureStroke,
} from '../core/signatureRasterizer';
import {
  createSignatureVaultStore,
  loadSignatureVault,
  removeSignatureFromVault,
  saveSignatureToVault,
  type SignatureVaultEntry,
} from '../core/signatureVault';
import { useOptionalI18n } from '../i18n/context';
import type { SignatureBlockAttributes, SignatureMode, SignatureStatus } from '../types/document';
import { SignatureDrawPad } from './SignatureDrawPad';
import { SuiteModal } from './SuiteModal';

export interface SignatureModalProps {
  editor: Editor | null;
  author?: string;
  onClose: () => void;
  initialAttrs?: Partial<SignatureBlockAttributes> | null;
  editPos?: number | null;
}

function fallbackTypedPng(inkColor: string): string {
  const w = 120;
  const h = 32;
  const rgba = new Uint8ClampedArray(w * h * 4);
  const hex = inkColor.replace('#', '');
  const r = Number.parseInt(hex.slice(0, 2) || '14', 16) || 20;
  const g = Number.parseInt(hex.slice(2, 4) || '21', 16) || 33;
  const b = Number.parseInt(hex.slice(4, 6) || '3d', 16) || 61;
  for (let x = 8; x < w - 8; x += 1) {
    const y = Math.round(16 + Math.sin(x * 0.22) * 5);
    for (let dy = -1; dy <= 1; dy += 1) {
      const idx = ((y + dy) * w + x) * 4;
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = 255;
    }
  }
  return encodeRgbaToPngDataUrl(rgba, w, h);
}

export const SignatureModal: React.FC<SignatureModalProps> = ({
  editor,
  author = '',
  onClose,
  initialAttrs,
  editPos,
}) => {
  const i18n = useOptionalI18n();
  const tr = (key: Parameters<NonNullable<typeof i18n>['t']>[0], fallback: string): string =>
    i18n ? i18n.t(key) : fallback;

  const storageTarget = (
    editor?.storage as { signatureBlock?: { editingTarget?: { pos: number; attrs: SignatureBlockAttributes } | null } } | undefined
  )?.signatureBlock?.editingTarget ?? null;
  const resolvedEditPos = editPos !== undefined ? editPos : (storageTarget?.pos ?? null);
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const seed = useMemo(
    () => normalizeSignatureAttributes(initialAttrs ?? storageTarget?.attrs ?? { signerName: author, signedDate: today }),
    [initialAttrs, storageTarget, author, today],
  );

  const [mode, setMode] = useState<SignatureMode>(seed.captureMode);
  const [strokes, setStrokes] = useState<SignatureStroke[]>([]);
  const [typedText, setTypedText] = useState(seed.signerName || author || '');
  const [fontStyle, setFontStyle] = useState(seed.fontStyle || 'script');
  const [inkColor, setInkColor] = useState(seed.inkColor || DEFAULT_SIGNATURE_INK_COLOR);
  const [uploadedSrc, setUploadedSrc] = useState(seed.captureMode === 'upload' ? seed.src : '');
  const [existingDrawSrc, setExistingDrawSrc] = useState(seed.src);
  const [lumThreshold, setLumThreshold] = useState(205);
  const [signerName, setSignerName] = useState(seed.signerName || author || '');
  const [signerRole, setSignerRole] = useState(seed.signerRole);
  const [signedPlace, setSignedPlace] = useState(seed.signedPlace);
  const [signedDate, setSignedDate] = useState(seed.signedDate || today);
  const [status, setStatus] = useState<SignatureStatus>(seed.status);
  const [widthPct, setWidthPct] = useState(seed.width || DEFAULT_SIGNATURE_WIDTH_PCT);
  const [error, setError] = useState<string | null>(null);

  const keepingEnabled = isKeepingOn();
  const vaultStore = useMemo(() => createSignatureVaultStore(), []);
  const [vaultEntries, setVaultEntries] = useState<SignatureVaultEntry[]>([]);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const lastUploadFileRef = useRef<File | null>(null);
  const signerInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    if (!keepingEnabled) { setVaultEntries([]); return; }
    void loadSignatureVault(vaultStore).then((entries) => { if (active) setVaultEntries(entries); });
    return () => { active = false; };
  }, [keepingEnabled, vaultStore]);

  const handleClose = () => {
    const sb = (editor?.storage as { signatureBlock?: { editingTarget?: unknown } } | undefined)?.signatureBlock;
    if (sb) sb.editingTarget = null;
    onClose();
  };

  const runUploadCleanup = async (file: File, threshold: number) => {
    setError(null);
    try {
      const cleaned = await cleanupUploadedImageToPng(file, { luminanceThreshold: threshold, targetInkColor: inkColor });
      setUploadedSrc(cleaned.pngDataUrl);
      setMode('upload');
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to process uploaded image'); }
  };

  const handleUploadChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    lastUploadFileRef.current = file;
    await runUploadCleanup(file, lumThreshold);
  };

  const resolvePayload = (): { src: string; svgPath: string } | null => {
    if (mode === 'draw') {
      if (strokes.length > 0) {
        const res = rasterizeStrokesToPng(strokes, { inkColor });
        return { src: res.pngDataUrl, svgPath: res.svgPath };
      }
      return isSafeSignaturePngDataUrl(existingDrawSrc) ? { src: existingDrawSrc, svgPath: seed.svgPath ?? '' } : null;
    }
    if (mode === 'upload') return isSafeSignaturePngDataUrl(uploadedSrc) ? { src: uploadedSrc, svgPath: '' } : null;
    const text = typedText.trim();
    if (!text) return null;
    try {
      return { src: rasterizeTypedSignatureToPng(text, { inkColor, fontStyle }).pngDataUrl, svgPath: '' };
    } catch (err) {
      if (err instanceof Error && err.message.includes('2D canvas unavailable')) return { src: fallbackTypedPng(inkColor), svgPath: '' };
      throw err;
    }
  };

  const previewSrc = useMemo(() => {
    try { return resolvePayload()?.src ?? ''; } catch { return ''; }
  }, [mode, strokes, existingDrawSrc, uploadedSrc, typedText, inkColor, fontStyle]);

  const handleSaveToVault = async () => {
    if (!keepingEnabled) return;
    setError(null);
    try {
      const payload = resolvePayload();
      if (!payload) { setError(tr('signature.drawHint', 'Sign inside the box using mouse, touch, or pen.')); return; }
      const res = await saveSignatureToVault(vaultStore, {
        label: signerName.trim() || typedText.trim() || 'Signature',
        signerName: signerName.trim(), signerRole: signerRole.trim(), signedPlace: signedPlace.trim(),
        captureMode: mode, src: payload.src, inkColor, fontStyle, svgPath: payload.svgPath,
      });
      setVaultEntries(res.entries);
    } catch (err) { setError(err instanceof Error ? err.message : 'Vault error'); }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editor) return;
    setError(null);
    try {
      const payload = resolvePayload();
      if (!payload && status !== 'pending') { setError(tr('signature.drawHint', 'Sign inside the box using mouse, touch, or pen.')); return; }
      const nextAttrs = normalizeSignatureAttributes({
        src: payload?.src ?? '', svgPath: payload?.svgPath ?? '',
        signerName, signerRole, signedDate, signedPlace, status, captureMode: mode, width: widthPct, inkColor, fontStyle,
      });
      if (typeof resolvedEditPos === 'number') editor.chain().focus().updateSignatureBlock(nextAttrs, resolvedEditPos).run();
      else editor.chain().focus().setSignatureBlock(nextAttrs).run();
      handleClose();
    } catch (err) { setError(err instanceof Error ? err.message : 'Invalid signature'); }
  };

  const pickVaultEntry = (entry: SignatureVaultEntry) => {
    setExistingDrawSrc(entry.src);
    setUploadedSrc(entry.src);
    setMode(entry.captureMode === 'upload' ? 'upload' : 'draw');
    setStrokes([]);
    if (entry.signerName) setSignerName(entry.signerName);
    if (entry.signerRole) setSignerRole(entry.signerRole);
    if (entry.signedPlace) setSignedPlace(entry.signedPlace);
    if (entry.inkColor) setInkColor(entry.inkColor);
  };

  const statusChoices: ReadonlyArray<{ id: SignatureStatus; label: string; Icon: typeof Clock }> = [
    { id: 'pending', label: tr('signature.statusPending', 'Pending'), Icon: Clock },
    { id: 'signed', label: tr('signature.statusSigned', 'Signed'), Icon: CheckCircle2 },
    { id: 'approved', label: tr('signature.statusApproved', 'Approved'), Icon: ShieldCheck },
  ];

  return (
    <SuiteModal
      title={typeof resolvedEditPos === 'number' ? tr('signature.editTitle', 'Edit Signature & Approval Block') : tr('signature.title', 'Insert Signature & Approval Block')}
      titleId="ow-signature-modal-title"
      closeLabel={tr('signature.closeLabel', 'Close Signature dialog')}
      onClose={handleClose}
      size="wide"
      dialogClassName="ow-signature-modal"
      initialFocusRef={signerInputRef}
      footer={(
        <div className="ow-signature-actions" style={{ justifyContent: 'flex-end', width: '100%' }}>
          <button type="button" className="ow-btn" onClick={handleClose}>{tr('signature.cancel', 'Cancel')}</button>
          <button type="submit" form="ow-signature-form" className="ow-btn ow-btn-primary">
            {typeof resolvedEditPos === 'number' ? tr('signature.updateAction', 'Update Signature Block') : tr('signature.insertAction', 'Insert Signature Block')}
          </button>
        </div>
      )}
    >
      <form id="ow-signature-form" onSubmit={handleSubmit}>
        <div className="ow-signature-tabs" role="tablist">
          {(['draw', 'upload', 'typed'] as SignatureMode[]).map((tab) => (
            <button key={tab} type="button" role="tab" aria-selected={mode === tab} className="ow-signature-tab" onClick={() => { setMode(tab); setError(null); }}>
              {tab === 'draw' ? tr('signature.tabDraw', 'Draw') : tab === 'upload' ? tr('signature.tabUpload', 'Upload PNG') : tr('signature.tabType', 'Type')}
            </button>
          ))}
        </div>

        {mode === 'draw' && (
          <>
            <SignatureDrawPad strokes={strokes} onStrokesChange={setStrokes} inkColor={inkColor} onInkColorChange={setInkColor} />
            {strokes.length === 0 && existingDrawSrc && (
              <div className="ow-signature-media"><img src={existingDrawSrc} alt={tr('signature.previewAlt', 'Signature preview')} className="ow-signature-img" /></div>
            )}
          </>
        )}

        {mode === 'upload' && (
          <div className="ow-signature-pad-wrap">
            <input ref={uploadInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp" style={{ display: 'none' }} onChange={handleUploadChange} aria-label={tr('signature.uploadPrompt', 'Select a PNG, JPEG, or WebP signature image')} />
            <div className="ow-signature-pad-tools">
              <button type="button" className="ow-btn" onClick={() => uploadInputRef.current?.click()}>
                <Upload size={14} aria-hidden="true" />
                <span>{tr('signature.uploadPrompt', 'Select a PNG, JPEG, or WebP signature image')}</span>
              </button>
              <label className="ow-signature-field ow-signature-inline-field">
                <span>{tr('signature.cleanupThreshold', 'Paper cleanup')}: {lumThreshold}</span>
                <input type="range" min={160} max={245} value={lumThreshold} onChange={(e) => {
                  const next = Number(e.target.value);
                  setLumThreshold(next);
                  if (lastUploadFileRef.current) void runUploadCleanup(lastUploadFileRef.current, next);
                }} />
              </label>
            </div>
            <p className="ow-setup-hint">{tr('signature.uploadHint', 'Light paper backgrounds are removed automatically.')}</p>
            {uploadedSrc && <div className="ow-signature-media ow-signature-media-preview"><img src={uploadedSrc} alt={tr('signature.previewAlt', 'Signature preview')} className="ow-signature-img" /></div>}
          </div>
        )}

        {mode === 'typed' && (
          <div className="ow-signature-pad-wrap">
            <div className="ow-signature-fields" style={{ marginTop: 0 }}>
              <label className="ow-signature-field">
                <span>{tr('signature.typedLabel', 'Typed signature text')}</span>
                <input type="text" value={typedText} onChange={(e) => setTypedText(e.target.value)} placeholder={tr('signature.typedPlaceholder', 'Enter full name for calligraphic signature')} />
              </label>
              <label className="ow-signature-field">
                <span>{tr('signature.fontLabel', 'Font style')}</span>
                <select value={fontStyle} onChange={(e) => setFontStyle(e.target.value)}>
                  <option value="script">{tr('signature.fontScript', 'Script')}</option>
                  <option value="classic">{tr('signature.fontClassic', 'Classic (Serif)')}</option>
                  <option value="clean">{tr('signature.fontClean', 'Clean (Sans)')}</option>
                </select>
              </label>
            </div>
            {previewSrc && <div className="ow-signature-media ow-signature-media-preview"><img src={previewSrc} alt={tr('signature.previewAlt', 'Signature preview')} className="ow-signature-img" /></div>}
          </div>
        )}

        <div className="ow-signature-fields">
          <label className="ow-signature-field"><span>{tr('signature.signerNameLabel', 'Signer name')}</span><input ref={signerInputRef} type="text" value={signerName} onChange={(e) => setSignerName(e.target.value)} placeholder={tr('signature.signerNamePlaceholder', 'e.g. Jane Doe')} /></label>
          <label className="ow-signature-field"><span>{tr('signature.signerRoleLabel', 'Role / Title')}</span><input type="text" value={signerRole} onChange={(e) => setSignerRole(e.target.value)} placeholder={tr('signature.signerRolePlaceholder', 'e.g. Managing Director')} /></label>
          <label className="ow-signature-field"><span>{tr('signature.signedPlaceLabel', 'Place')}</span><input type="text" value={signedPlace} onChange={(e) => setSignedPlace(e.target.value)} placeholder={tr('signature.signedPlacePlaceholder', 'e.g. Berlin')} /></label>
          <label className="ow-signature-field"><span>{tr('signature.signedDateLabel', 'Date')}</span><input type="text" value={signedDate} onChange={(e) => setSignedDate(e.target.value)} /></label>
        </div>

        <div className="ow-signature-pad-tools" style={{ marginTop: '12px' }}>
          <div className="ow-signature-actions" role="group" aria-label={tr('signature.statusLabel', 'Approval status')}>
            {statusChoices.map(({ id, label, Icon }) => (
              <button key={id} type="button" aria-pressed={status === id} className={`ow-btn${status === id ? ' ow-btn-primary' : ''}`} onClick={() => setStatus(id)}>
                <Icon size={13} aria-hidden="true" style={{ marginRight: '4px', verticalAlign: 'middle' }} />
                <span>{label}</span>
              </button>
            ))}
          </div>
          <label className="ow-signature-field ow-signature-inline-field">
            <span>{tr('signature.widthLabel', 'Block width (%)')}: {widthPct}%</span>
            <input type="range" min={25} max={100} value={widthPct} onChange={(e) => setWidthPct(Number(e.target.value))} />
          </label>
        </div>

        <section className="ow-signature-vault" aria-label={tr('signature.vaultTitle', 'Saved signatures (local browser only)')}>
          <div className="ow-signature-pad-tools">
            <span className="ow-setup-label">{tr('signature.vaultTitle', 'Saved signatures (local browser only)')}</span>
            <button type="button" className="ow-btn ow-btn-compact" disabled={!keepingEnabled} onClick={() => void handleSaveToVault()}>
              <BookmarkPlus size={13} aria-hidden="true" />
              <span>{tr('signature.vaultSave', 'Save to local vault')}</span>
            </button>
          </div>
          {!keepingEnabled ? (
            <p className="ow-setup-hint">{tr('signature.vaultDisabled', 'Turn on Keep in the top bar to save reusable signatures.')}</p>
          ) : vaultEntries.length === 0 ? (
            <p className="ow-setup-hint">{tr('signature.vaultEmpty', 'No saved signatures yet.')}</p>
          ) : (
            <div className="ow-signature-actions" style={{ flexWrap: 'wrap', marginTop: '8px' }}>
              {vaultEntries.map((entry) => (
                <div key={entry.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <button type="button" className="ow-btn ow-btn-compact" title={tr('signature.vaultUse', 'Use saved')} onClick={() => pickVaultEntry(entry)}>
                    <img src={entry.src} alt={entry.label} style={{ height: '20px', verticalAlign: 'middle', marginRight: '6px' }} />
                    <span>{entry.label}</span>
                  </button>
                  <button type="button" className="ow-btn ow-btn-compact ow-btn-danger-subtle" aria-label={tr('signature.vaultDelete', 'Remove saved signature')} onClick={() => void removeSignatureFromVault(vaultStore, entry.id).then((r) => setVaultEntries(r.entries))}>
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {error && <div className="ow-equation-error" role="alert" style={{ marginTop: '10px' }}>{error}</div>}
      </form>
    </SuiteModal>
  );
};
