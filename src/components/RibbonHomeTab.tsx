import React from 'react';
import type { Editor } from '@tiptap/react';
import { ClipboardPaste, Copy, LayoutGrid, Scissors, Search } from 'lucide-react';
import {
  FONT_FAMILY_OPTIONS,
  FONT_SIZE_OPTIONS_PT,
  LINE_HEIGHT_OPTIONS,
  normalizeLineHeight,
  normalizeTextAlign,
  type TextAlignment,
  type TextStyleAttributes,
} from '../core/typography';
import {
  applyTypography,
  selectionHasTextBlock,
  selectionIsCode,
  selectionTypography,
} from '../core/typographySelection';
import { useI18n } from '../i18n/context';
import { byNumber, resolvedBlockTypography, withCurrentValue } from './ribbon/typographyValues';
import { RibbonStyleGallery } from './ribbon/StyleGallery';
import { RibbonTypographyCluster } from './ribbon/TypographyCluster';

export interface RibbonHomeTabProps {
  editor: Editor;
  disabled?: boolean;
  onNewDocument?: () => void;
  onToggleFind: () => void;
  onClipboardCut: () => void;
  onClipboardCopy: () => void;
  onClipboardPaste: () => void;
  onOpenSymbols?: () => void;
}

export const RibbonHomeTab: React.FC<RibbonHomeTabProps> = ({
  editor,
  disabled,
  onNewDocument,
  onToggleFind,
  onClipboardCut,
  onClipboardCopy,
  onClipboardPaste,
  onOpenSymbols,
}) => {
  const { t } = useI18n();

  const { selection, storedMarks, schema } = editor.state;
  const { values: style, mixed } = selectionTypography(selection, storedMarks, schema.marks.textStyle);

  const inText = !disabled && selectionHasTextBlock(selection);
  const styleEnabled = inText && !selectionIsCode(selection, storedMarks, schema.marks.code);

  const block = selection.$from.parent;
  const resolved = resolvedBlockTypography(block);
  const align = normalizeTextAlign(block.attrs.textAlign) ?? 'left';
  const lineHeight = normalizeLineHeight(block.attrs.lineHeight);
  const fontFamilies = withCurrentValue<string>(FONT_FAMILY_OPTIONS, style.fontFamily);
  const fontSizes = withCurrentValue<number>(FONT_SIZE_OPTIONS_PT, style.fontSize).sort(byNumber);
  const lineHeights = withCurrentValue<number>(LINE_HEIGHT_OPTIONS, lineHeight).sort(byNumber);

  const applyTextStyle = (patch: TextStyleAttributes, refocus = false) => {
    const chain = editor.chain();
    if (refocus) chain.focus();
    chain
      .command(({ tr, state }) => {
        applyTypography(tr, tr.selection, state.schema.marks.textStyle, patch);
        return true;
      })
      .run();
  };

  const applyLayout = (patch: Record<string, unknown>, refocus = false) => {
    const chain = editor.chain();
    if (refocus) chain.focus();
    chain.updateAttributes('paragraph', patch).updateAttributes('heading', patch).run();
  };

  const pickFont = (value: string, viaPointer: boolean) =>
    applyTextStyle({ fontFamily: value || null }, viaPointer);
  const pickSize = (value: string, viaPointer: boolean) =>
    applyTextStyle({ fontSize: value ? Number(value) : null }, viaPointer);
  const pickLineHeight = (value: string, viaPointer: boolean) =>
    applyLayout({ lineHeight: value ? Number(value) : null }, viaPointer);

  const toggleAlign = (value: TextAlignment) => {
    if (value === 'left' && block.attrs.textAlign == null) return;
    applyLayout({ textAlign: align === value ? null : value }, true);
  };

  return (
    <>
      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body ow-ribbon-clipboard">
          <button
            type="button"
            className="ow-tool-btn ow-ribbon-hero-btn"
            disabled={disabled}
            onClick={onClipboardPaste}
            title={t('ribbon.paste')}
          >
            <ClipboardPaste size={16} />
            <span>{t('ribbon.pasteLabel')}</span>
          </button>
          <div className="ow-ribbon-col">
            <button
              type="button"
              className="ow-tool-btn ow-tool-btn-sm"
              disabled={disabled || selection.empty}
              onClick={onClipboardCut}
              title={t('ribbon.cut')}
            >
              <Scissors size={13} />
            </button>
            <button
              type="button"
              className="ow-tool-btn ow-tool-btn-sm"
              disabled={disabled || selection.empty}
              onClick={onClipboardCopy}
              title={t('ribbon.copy')}
            >
              <Copy size={13} />
            </button>
          </div>
        </div>
        <span className="ow-ribbon-group-label">{t('ribbon.group.clipboard')}</span>
      </div>

      <RibbonTypographyCluster
        editor={editor}
        disabled={disabled}
        styleEnabled={styleEnabled}
        inText={inText}
        style={style}
        mixed={mixed}
        resolved={resolved}
        align={align}
        lineHeight={lineHeight}
        fontFamilies={fontFamilies}
        fontSizes={fontSizes}
        lineHeights={lineHeights}
        pickFont={pickFont}
        pickSize={pickSize}
        pickLineHeight={pickLineHeight}
        toggleAlign={toggleAlign}
        applyTextStyle={applyTextStyle}
        onOpenSymbols={onOpenSymbols}
      />

      <RibbonStyleGallery editor={editor} disabled={disabled} />

      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body">
          {onNewDocument && (
            <button
              type="button"
              className="ow-tool-btn ow-ribbon-text-btn"
              disabled={disabled}
              onClick={onNewDocument}
              title={t('ribbon.examplesTitle')}
            >
              <LayoutGrid size={14} />
              <span>{t('ribbon.examplesLabel')}</span>
            </button>
          )}
          <button
            type="button"
            className="ow-tool-btn ow-ribbon-hero-btn"
            disabled={disabled}
            onClick={onToggleFind}
            title={t('topbar.findTitle')}
          >
            <Search size={16} />
            <span>{t('ribbon.findReplace')}</span>
          </button>
        </div>
        <span className="ow-ribbon-group-label">{t('ribbon.group.editing')}</span>
      </div>
    </>
  );
};
