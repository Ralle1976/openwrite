import React, { useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { useI18n } from '../i18n/context';
import { MERGE_FORMATS, type MailMerge } from '../hooks/useMailMerge';

export interface MergeBarProps {
  merge: MailMerge;
}

/** An element the focus can return to: focusable, and not the page itself. */
const focusTarget = (element: EventTarget | null): HTMLElement | null =>
  element instanceof HTMLElement && element !== document.body ? element : null;

/**
 * The record navigator of the mail merge (`AT-U28`) — the find-bar pattern:
 * a docked bar with previous, next, "Record x of y" (announced politely),
 * close, and the field list that inserts a placeholder at the caret. The bar
 * never touches the template; the preview and the metrics describe the
 * projected record while it stands. `Escape` closes it through the command
 * of the suite, like the find bar.
 */
export const MergeBar: React.FC<MergeBarProps> = ({ merge }) => {
  const { t, tWith } = useI18n();
  const { source, unknownFields, recordIndex, exporting } = merge;
  const barRef = useRef<HTMLDivElement>(null);
  // Where the focus stood before the bar took it; the close hands it back there (`AT-U29`).
  const returnFocusTo = useRef<HTMLElement | null>(null);
  const focusStoodInside = useRef(false);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    returnFocusTo.current = focusTarget(document.activeElement);
    const onFocusIn = (event: FocusEvent) => {
      focusStoodInside.current = true;
      // A focus that came from outside the bar names the place to return to.
      const from = focusTarget(event.relatedTarget);
      if (from && !bar.contains(from)) returnFocusTo.current = from;
    };
    const onFocusOut = (event: FocusEvent) => {
      // A focused control that leaves the page with its bar sends no event: the flag stays.
      if (!(event.relatedTarget instanceof Node && bar.contains(event.relatedTarget))) {
        focusStoodInside.current = false;
      }
    };
    bar.addEventListener('focusin', onFocusIn);
    bar.addEventListener('focusout', onFocusOut);
    return () => {
      bar.removeEventListener('focusin', onFocusIn);
      bar.removeEventListener('focusout', onFocusOut);
      // The focus stood in the bar, or it stands nowhere because the bar took its element along.
      if (!focusStoodInside.current && document.activeElement !== document.body) return;
      const known = returnFocusTo.current?.isConnected ? returnFocusTo.current : null;
      const home =
        known ??
        document.querySelector<HTMLElement>('.ProseMirror') ??
        document.querySelector<HTMLElement>('.ow-import-trigger');
      home?.focus();
    };
  }, []);

  if (!source) return null;
  const total = source.records.length;
  const safeIndex = Math.min(Math.max(recordIndex, 0), total - 1);

  return (
    <div className="ow-merge-bar" role="dialog" aria-label={t('merge.barAriaLabel')} ref={barRef}>
      {/* Three groups a wide screen lays out flat, as the bar's own controls; a
          phone gives each its line (`merge.css`). */}
      <div className="ow-merge-fields" role="group" aria-label={t('merge.fieldsAriaLabel')}>
        {source.fieldNames.map((field) => (
          <button
            key={field}
            type="button"
            className="ow-btn ow-btn-compact"
            title={`{{${field}}}`}
            // The caret stays in the surface that takes the placeholder — the body or the open band — as it does for the band tokens.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => merge.insertField(field)}
          >
            {'{{'}
            {field}
            {'}}'}
          </button>
        ))}
      </div>

      <div className="ow-merge-step">
        <button
          type="button"
          className={`ow-btn ow-btn-compact ${merge.previewActive ? 'is-active' : ''}`}
          aria-pressed={merge.previewActive}
          onClick={merge.togglePreview}
          title={t('merge.previewToggleTitle')}
        >
          {t('merge.previewToggleLabel')}
        </button>
        <span className="ow-find-count" aria-live="polite">
          {tWith('merge.recordCount', { current: safeIndex + 1, total })}
        </span>
        <button
          type="button"
          className="ow-tool-btn"
          disabled={total <= 1}
          onClick={() => merge.navigate(-1)}
          title={t('merge.prevTitle')}
          aria-label={t('merge.prevTitle')}
        >
          <ChevronUp size={14} />
        </button>
        <button
          type="button"
          className="ow-tool-btn"
          disabled={total <= 1}
          onClick={() => merge.navigate(1)}
          title={t('merge.nextTitle')}
          aria-label={t('merge.nextTitle')}
        >
          <ChevronDown size={14} />
        </button>
      </div>

      <div className="ow-merge-export">
        <select
          className="ow-select"
          value={merge.format}
          onChange={(e) => merge.setFormat(e.target.value as (typeof MERGE_FORMATS)[number])}
          aria-label={t('merge.formatAriaLabel')}
        >
          {MERGE_FORMATS.map((format) => (
            <option key={format} value={format}>
              .{format === 'markdown' ? 'md' : format}
            </option>
          ))}
        </select>
        {/* Blocked while one export runs by `aria-disabled`: a control that turns
            `disabled` drops the focus to the page. */}
        <button
          type="button"
          className="ow-btn"
          aria-disabled={exporting}
          onClick={() => void merge.exportRecord()}
        >
          {t('merge.exportLabel')}
        </button>
        <button
          type="button"
          className="ow-btn"
          aria-disabled={exporting}
          onClick={() => void merge.exportAllRecords()}
        >
          {t('merge.exportAllLabel')}
        </button>
        <button
          type="button"
          className="ow-btn ow-btn-compact"
          aria-disabled={exporting}
          onClick={() => void merge.exportCombinedPdf()}
          title={t('merge.bundlePdfTitle')}
        >
          {t('merge.bundlePdfLabel')}
        </button>
        <button
          type="button"
          className="ow-btn ow-btn-compact"
          aria-disabled={exporting}
          onClick={() => void merge.exportDocxZip()}
          title={t('merge.bundleZipTitle')}
        >
          {t('merge.bundleZipLabel')}
        </button>
      </div>

      <button
        type="button"
        className="ow-tool-btn ow-merge-close"
        onClick={merge.closeNavigator}
        title={t('find.closeTitle')}
        aria-label={t('merge.closeAriaLabel')}
      >
        <X size={14} />
      </button>

      {unknownFields.length > 0 && (
        <p className="ow-merge-unknown" role="status">
          {tWith('merge.unknownFields', { fields: unknownFields.join(', ') })}
        </p>
      )}
    </div>
  );
};
