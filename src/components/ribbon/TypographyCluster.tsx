import React from 'react';
import type { Editor } from '@tiptap/react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  CheckSquare,
  Code,
  FileCode2,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Minus,
  Quote,
  Strikethrough,
  Underline,
} from 'lucide-react';
import type { TextAlignment, TextStyleAttributes } from '../../core/typography';
import type { ResolvedTextStyle } from '../../core/typographySelection';
import { useI18n } from '../../i18n/context';
import { TypographyColourField } from '../TypographyColourField';
import { TypographyExtras } from '../TypographyExtras';
import { TypographyList } from '../TypographyList';
import { ParagraphSpacingPopover } from './ParagraphSpacingPopover';

interface TypographyClusterProps {
  editor: Editor;
  disabled?: boolean;
  styleEnabled: boolean;
  inText: boolean;
  style: ResolvedTextStyle;
  mixed: Record<keyof TextStyleAttributes, boolean>;
  resolved: { fontFamily: string; fontSizePt: number; lineHeight: number };
  align: TextAlignment;
  lineHeight: number | null;
  fontFamilies: string[];
  fontSizes: number[];
  lineHeights: number[];
  pickFont: (value: string, viaPointer: boolean) => void;
  pickSize: (value: string, viaPointer: boolean) => void;
  pickLineHeight: (value: string, viaPointer: boolean) => void;
  toggleAlign: (value: TextAlignment) => void;
  applyTextStyle: (patch: TextStyleAttributes, refocus?: boolean) => void;
  onOpenSymbols?: () => void;
}

/**
 * Font and paragraph groups of the home tab, wrapped in .ow-typography-bar
 * so the selection proofs keep their hook.
 */
export const RibbonTypographyCluster: React.FC<TypographyClusterProps> = ({
  editor,
  disabled,
  styleEnabled,
  inText,
  style,
  mixed,
  resolved,
  align,
  lineHeight,
  fontFamilies,
  fontSizes,
  lineHeights,
  pickFont,
  pickSize,
  pickLineHeight,
  toggleAlign,
  applyTextStyle,
  onOpenSymbols,
}) => {
  const { t } = useI18n();

  return (
    <>
      {/* Font & Paragraph typography cluster preserves .ow-typography-bar for selection proofs. */}
      <div className="ow-typography-bar">
        <div className="ow-ribbon-group">
          <div className="ow-ribbon-group-body ow-ribbon-stack">
            <div className="ow-ribbon-row">
              <TypographyList
                id="ow-font-family"
                label={t('typography.fontFamily')}
                value={style.fontFamily ?? ''}
                mixedLabel={mixed.fontFamily ? t('typography.mixed') : undefined}
                defaultLabel={resolved.fontFamily}
                options={fontFamilies}
                disabled={!styleEnabled}
                onPick={pickFont}
              />
              <TypographyList
                id="ow-font-size"
                label={t('typography.fontSize')}
                value={style.fontSize ?? ''}
                mixedLabel={mixed.fontSize ? t('typography.mixed') : undefined}
                defaultLabel={`${resolved.fontSizePt} pt`}
                options={fontSizes}
                disabled={!styleEnabled}
                onPick={pickSize}
              />
            </div>
            <div className="ow-ribbon-row">
              <button
                type="button"
                className={`ow-tool-btn ${editor.isActive('bold') ? 'is-active' : ''}`}
                disabled={disabled}
                onClick={() => editor.chain().focus().toggleBold().run()}
                title={t('toolbar.bold')}
              >
                <Bold size={14} />
              </button>
              <button
                type="button"
                className={`ow-tool-btn ${editor.isActive('italic') ? 'is-active' : ''}`}
                disabled={disabled}
                onClick={() => editor.chain().focus().toggleItalic().run()}
                title={t('toolbar.italic')}
              >
                <Italic size={14} />
              </button>
              <button
                type="button"
                className={`ow-tool-btn ${editor.isActive('underline') ? 'is-active' : ''}`}
                disabled={disabled}
                onClick={() => editor.chain().focus().toggleUnderline().run()}
                title={t('toolbar.underline')}
              >
                <Underline size={14} />
              </button>
              <button
                type="button"
                className={`ow-tool-btn ${editor.isActive('strike') ? 'is-active' : ''}`}
                disabled={disabled}
                onClick={() => editor.chain().focus().toggleStrike().run()}
                title={t('toolbar.strikethrough')}
              >
                <Strikethrough size={14} />
              </button>
              <button
                type="button"
                className={`ow-tool-btn ${editor.isActive('code') ? 'is-active' : ''}`}
                disabled={disabled}
                onClick={() => editor.chain().focus().toggleCode().run()}
                title={t('toolbar.inlineCode')}
              >
                <Code size={14} />
              </button>
              <span className="ow-ribbon-mini-sep" aria-hidden="true" />
              <div className="ow-tool-group" role="group" aria-label={t('typography.colours')}>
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
              <span className="ow-ribbon-mini-sep" aria-hidden="true" />
              <TypographyExtras editor={editor} disabled={disabled} onOpenSymbols={onOpenSymbols} />
            </div>
          </div>
          <span className="ow-ribbon-group-label">{t('ribbon.group.font')}</span>
        </div>

        <div className="ow-ribbon-group">
          <div className="ow-ribbon-group-body ow-ribbon-stack">
            <div className="ow-ribbon-row">
              <button
                type="button"
                className={`ow-tool-btn ${editor.isActive('bulletList') ? 'is-active' : ''}`}
                disabled={disabled}
                onClick={() => editor.chain().focus().toggleBulletList().run()}
                title={t('toolbar.bulletList')}
              >
                <List size={14} />
              </button>
              <button
                type="button"
                className={`ow-tool-btn ${editor.isActive('orderedList') ? 'is-active' : ''}`}
                disabled={disabled}
                onClick={() => editor.chain().focus().toggleOrderedList().run()}
                title={t('toolbar.orderedList')}
              >
                <ListOrdered size={14} />
              </button>
              <button
                type="button"
                className={`ow-tool-btn ${editor.isActive('taskList') ? 'is-active' : ''}`}
                disabled={disabled}
                onClick={() => editor.chain().focus().toggleTaskList().run()}
                title={t('toolbar.taskList')}
              >
                <CheckSquare size={14} />
              </button>
              <span className="ow-ribbon-mini-sep" aria-hidden="true" />
              <button
                type="button"
                className={`ow-tool-btn ${editor.isActive('blockquote') ? 'is-active' : ''}`}
                disabled={disabled}
                onClick={() => editor.chain().focus().toggleBlockquote().run()}
                title={t('toolbar.blockquote')}
              >
                <Quote size={14} />
              </button>
              <button
                type="button"
                className={`ow-tool-btn ${editor.isActive('codeBlock') ? 'is-active' : ''}`}
                disabled={disabled}
                onClick={() => editor.chain().focus().toggleCodeBlock().run()}
                title={t('toolbar.codeBlock')}
              >
                <FileCode2 size={14} />
              </button>
              <button
                type="button"
                className="ow-tool-btn"
                disabled={disabled}
                onClick={() => editor.chain().focus().setHorizontalRule().run()}
                title={t('toolbar.horizontalRule')}
              >
                <Minus size={14} />
              </button>
            </div>
            <div className="ow-ribbon-row">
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
                    className={`ow-align-btn ${align === value ? 'is-active' : ''}`}
                    aria-pressed={align === value}
                    disabled={!inText}
                    onClick={() => toggleAlign(value)}
                    title={t(`typography.${label}`)}
                  >
                    <Icon size={14} />
                  </button>
                ))}
              </div>
              <TypographyList
                id="ow-line-height"
                label={t('typography.lineHeight')}
                value={lineHeight ?? ''}
                defaultLabel={String(resolved.lineHeight)}
                options={lineHeights}
                disabled={!inText}
                onPick={pickLineHeight}
              />
              <ParagraphSpacingPopover editor={editor} disabled={!inText} />
            </div>
          </div>
          <span className="ow-ribbon-group-label">{t('ribbon.group.paragraph')}</span>
        </div>
      </div>
    </>
  );
};
