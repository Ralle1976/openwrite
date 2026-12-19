import React from 'react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { CheckCircle2, Clock, PenLine, ShieldCheck, Trash2 } from 'lucide-react';
import { formatSignatureBadge, normalizeSignatureAttributes } from '../core/signatureBlock';
import { useOptionalI18n } from '../i18n/context';
import type { SignatureStatus } from '../types/document';

export const SignatureBlockView: React.FC<NodeViewProps> = ({
  node,
  selected,
  deleteNode,
  updateAttributes,
  editor,
  extension,
  getPos,
}) => {
  const i18n = useOptionalI18n();
  const locale = i18n?.locale ?? 'en';
  const tr = (key: Parameters<NonNullable<typeof i18n>['t']>[0], fallback: string): string =>
    i18n ? i18n.t(key) : fallback;

  const attrs = normalizeSignatureAttributes(node.attrs);
  const statusLabels: Record<SignatureStatus, string> = {
    signed: tr('signature.statusSigned', 'Signed'),
    approved: tr('signature.statusApproved', 'Approved'),
    pending: tr('signature.statusPending', 'Pending'),
  };
  const badge = formatSignatureBadge(attrs.status, statusLabels[attrs.status]);
  const BadgeIcon =
    attrs.status === 'approved' ? ShieldCheck : attrs.status === 'pending' ? Clock : CheckCircle2;

  const handleToggleStatus = () => {
    const nextStatus: SignatureStatus = attrs.status === 'pending' ? 'signed' : 'pending';
    updateAttributes(normalizeSignatureAttributes({ ...attrs, status: nextStatus }));
  };

  const handleEdit = () => {
    const pos = typeof getPos === 'function' ? getPos() : undefined;
    const onEditSignature = (
      extension.options as { onEditSignature?: (t: { pos: number; attrs: typeof attrs }) => void }
    )?.onEditSignature;
    if (typeof pos === 'number') {
      if (extension.storage && typeof extension.storage === 'object') {
        (extension.storage as { editingTarget?: { pos: number; attrs: typeof attrs } }).editingTarget = {
          pos,
          attrs,
        };
      }
      onEditSignature?.({ pos, attrs });
    }
  };

  const placeDate = [attrs.signedPlace, attrs.signedDate].filter(Boolean).join(', ');
  const toggleLabel =
    attrs.status === 'pending'
      ? statusLabels.signed
      : locale === 'de'
        ? 'Entwurf'
        : 'Draft';

  return (
    <NodeViewWrapper
      className={`ow-signature-block ow-signature-status-${attrs.status}${selected ? ' ProseMirror-selectednode is-selected' : ''}`}
      data-ow-signature="true"
      data-signer-name={attrs.signerName}
      data-signer-role={attrs.signerRole}
      data-signed-date={attrs.signedDate}
      data-signed-place={attrs.signedPlace}
      data-status={attrs.status}
      data-capture-mode={attrs.captureMode}
      data-width={String(attrs.width)}
      style={{ width: `${attrs.width}%`, maxWidth: '100%' }}
      contentEditable={false}
    >
      <div className="ow-signature-card">
        {attrs.src ? (
          <div className="ow-signature-media">
            <img
              src={attrs.src}
              alt={attrs.signerName ? `Signature: ${attrs.signerName}` : 'Signature'}
              className="ow-signature-img"
            />
          </div>
        ) : (
          <div className="ow-signature-placeholder">
            <span>{tr('signature.cardPlaceholder', 'Pending signature')}</span>
          </div>
        )}

        <div className="ow-signature-meta">
          <span
            className={`ow-signature-badge ow-signature-badge--${attrs.status}`}
            data-signature-badge={attrs.status}
          >
            <BadgeIcon size={12} aria-hidden="true" style={{ marginRight: '4px' }} />
            <span>{badge.label}</span>
          </span>
          {attrs.signerName && <span className="ow-signature-name">{attrs.signerName}</span>}
          {attrs.signerRole && <span className="ow-signature-role">{attrs.signerRole}</span>}
          {placeDate && <span className="ow-signature-place-date">{placeDate}</span>}
        </div>

        {editor.isEditable && (
          <div className="ow-signature-actions">
            <button
              type="button"
              className="ow-btn ow-btn-compact"
              onClick={handleToggleStatus}
              title={toggleLabel}
              aria-label={toggleLabel}
            >
              <span>{toggleLabel}</span>
            </button>
            <button
              type="button"
              className="ow-btn ow-btn-compact"
              onClick={handleEdit}
              title={tr('signature.cardEdit', 'Edit')}
              aria-label={tr('signature.cardEdit', 'Edit')}
            >
              <PenLine size={12} aria-hidden="true" style={{ marginRight: '4px', verticalAlign: 'middle' }} />
              <span>{tr('signature.cardEdit', 'Edit')}</span>
            </button>
            <button
              type="button"
              className="ow-btn ow-btn-compact ow-btn-danger-subtle"
              onClick={deleteNode}
              title={tr('signature.cardDelete', 'Remove')}
              aria-label={tr('signature.cardDelete', 'Remove')}
            >
              <Trash2 size={12} aria-hidden="true" style={{ marginRight: '4px', verticalAlign: 'middle' }} />
              <span>{tr('signature.cardDelete', 'Remove')}</span>
            </button>
          </div>
        )}
      </div>
    </NodeViewWrapper>
  );
};
