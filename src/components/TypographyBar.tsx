import React from 'react';
import type { Editor } from '@tiptap/react';
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Highlighter } from 'lucide-react';
import { useI18n } from '../i18n/context';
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
import { TypographyColourField } from './TypographyColourField';
import { TypographyList } from './TypographyList';

export interface TypographyBarProps {
  editor: Editor | null;
  disabled?: boolean;
}

/** The offered values plus the one the document carries although the list does not offer it. */
function withCurrentValue<T extends string | number>(options: readonly T[], current: T | null): T[] {
  return current !== null && !options.includes(current) ? [...options, current] : [...options];
}

const byNumber = (a: number, b: number) => a - b;

export const TypographyBar: React.FC<TypographyBarProps> = ({ editor, disabled }) => {
  const { t } = useI18n();

  if (!editor) return null;

  const { selection, storedMarks, schema } = editor.state;

  // Each control shows what the whole selection carries, so a mixed selection
  // is reported instead of the formatting of its last text.
  const { values: style, mixed } = selectionTypography(selection, storedMarks, schema.marks.textStyle);

  // Inline code and code blocks keep their fixed font and colour, and a block
  // without text has no layout: the bar refuses there instead of accepting a
  // change that would never show.
  const inText = !disabled && selectionHasTextBlock(selection);
  const styleEnabled = inText && !selectionIsCode(selection, storedMarks, schema.marks.code);

  // Paragraphs and headings both carry a layout, so the block the selection
  // starts in holds the values the lists show.
  const block = selection.$from.parent;
  const align = normalizeTextAlign(block.attrs.textAlign) ?? 'left';
  const lineHeight = normalizeLineHeight(block.attrs.lineHeight);
  const fontFamilies = withCurrentValue<string>(FONT_FAMILY_OPTIONS, style.fontFamily);
  const fontSizes = withCurrentValue<number>(FONT_SIZE_OPTIONS_PT, style.fontSize).sort(byNumber);
  const lineHeights = withCurrentValue<number>(LINE_HEIGHT_OPTIONS, lineHeight).sort(byNumber);

  // A change that comes from a button puts the focus back into the document; one
  // that comes from a list does so only when the list was opened with the pointer.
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
    // Left is what a block without an alignment already is.
    if (value === 'left' && block.attrs.textAlign == null) return;
    applyLayout({ textAlign: align === value ? null : value }, true);
  };

  return (
    <div className="ow-typography-bar" role="toolbar" aria-label={t('typography.ariaLabel')}>
      <div className="ow-tool-group">
        <TypographyList
          id="ow-font-family"
          label={t('typography.fontFamily')}
          value={style.fontFamily ?? ''}
          mixedLabel={mixed.fontFamily ? t('typography.mixed') : undefined}
          defaultLabel={t('typography.defaultValue')}
          options={fontFamilies}
          disabled={!styleEnabled}
          onPick={pickFont}
        />
        <TypographyList
          id="ow-font-size"
          label={t('typography.fontSize')}
          value={style.fontSize ?? ''}
          mixedLabel={mixed.fontSize ? t('typography.mixed') : undefined}
          defaultLabel={t('typography.defaultValue')}
          options={fontSizes}
          disabled={!styleEnabled}
          onPick={pickSize}
        />
      </div>

      <span className="ow-tool-divider" />

      <div className="ow-tool-group" role="group" aria-label={t('typography.colours')}>
        <span className="ow-typography-label">{t('typography.textColor')}</span>
        <TypographyColourField
          id="ow-text-color"
          label={t('typography.textColor')}
          icon="A"
          fallbackColour="#1c1917"
          colour={style.color}
          mixed={mixed.color}
          mixedLabel={t('typography.mixed')}
          defaultLabel={t('typography.defaultValue')}
          resetLabel={t('typography.textColorReset')}
          disabled={!styleEnabled}
          canReset={Boolean(style.color) || mixed.color}
          onPick={(colour) => applyTextStyle({ color: colour })}
          onReset={() => applyTextStyle({ color: null }, true)}
          onDialogClosed={() => editor.commands.focus()}
        />
        <TypographyColourField
          id="ow-highlight-color"
          label={t('typography.highlight')}
          icon={<Highlighter size={13} className="ow-color-swatch-highlight" />}
          fallbackColour="#fff3c4"
          colour={style.backgroundColor}
          mixed={mixed.backgroundColor}
          mixedLabel={t('typography.mixed')}
          defaultLabel={t('typography.defaultValue')}
          resetLabel={t('typography.highlightReset')}
          disabled={!styleEnabled}
          canReset={Boolean(style.backgroundColor) || mixed.backgroundColor}
          onPick={(colour) => applyTextStyle({ backgroundColor: colour })}
          onReset={() => applyTextStyle({ backgroundColor: null }, true)}
          onDialogClosed={() => editor.commands.focus()}
        />
      </div>

      <span className="ow-tool-divider" />

      <div className="ow-tool-group" role="group" aria-label={t('typography.alignment')}>
        {(
          [
            ['left', 'alignLeft', AlignLeft],
            ['center', 'alignCenter', AlignCenter],
            ['right', 'alignRight', AlignRight],
            ['justify', 'alignJustify', AlignJustify],
          ] as const
        ).map(([value, label, Icon]) => (
          <button
            key={value}
            type="button"
            className={`ow-tool-btn ${align === value ? 'is-active' : ''}`}
            aria-pressed={align === value}
            disabled={!inText}
            onClick={() => toggleAlign(value)}
            title={t(`typography.${label}`)}
          >
            <Icon size={14} />
          </button>
        ))}
      </div>

      <span className="ow-tool-divider" />

      <div className="ow-tool-group">
        <TypographyList
          id="ow-line-height"
          label={t('typography.lineHeight')}
          value={lineHeight ?? ''}
          defaultLabel={t('typography.defaultValue')}
          options={lineHeights}
          disabled={!inText}
          onPick={pickLineHeight}
        />
      </div>
    </div>
  );
};
