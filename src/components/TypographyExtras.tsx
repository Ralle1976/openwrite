import React, { useState, useRef, useEffect } from 'react';
import type { Editor } from '@tiptap/react';
import { useI18n } from '../i18n/context';
import {
  Superscript,
  Subscript,
  Type,
  Paintbrush,
  Pilcrow,
  Smile,
} from 'lucide-react';
import { changeCaseCommand, type CaseMode } from '../core/changeCase';
import { captureFormat, applyFormat, hasCapturedFormat } from '../core/formatPainter';
import { SymbolPickerModal } from './SymbolPickerModal';

interface TypographyExtrasProps {
  editor: Editor | null;
  disabled?: boolean;
}

export const TypographyExtras: React.FC<TypographyExtrasProps> = ({
  editor,
  disabled,
}) => {
  const { t } = useI18n();
  const [formatPainterActive, setFormatPainterActive] = useState(false);
  const [formatPainterLocked, setFormatPainterLocked] = useState(false);
  const [capturedFormat, setCapturedFormat] = useState<any>(null);
  const [formattingMarksEnabled, setFormattingMarksEnabled] = useState(false);
  const [showSymbolPicker, setShowSymbolPicker] = useState(false);
  const [changeCaseMenu, setChangeCaseMenu] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setChangeCaseMenu(null);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!editor) return null;

  const handleFormatPainterClick = (_e: React.MouseEvent) => {
    if (formatPainterLocked) {
      setFormatPainterLocked(false);
      setFormatPainterActive(false);
      setCapturedFormat(null);
      return;
    }

    if (formatPainterActive) {
      const format = capturedFormat;
      if (format && applyFormat(editor, format)) {
        if (!formatPainterLocked) {
          setFormatPainterActive(false);
          setCapturedFormat(null);
        }
      }
      return;
    }

    const format = captureFormat(editor);
    if (format) {
      setCapturedFormat(format);
      setFormatPainterActive(true);
    }
  };

  const handleFormatPainterDoubleClick = () => {
    const format = captureFormat(editor);
    if (format) {
      setCapturedFormat(format);
      setFormatPainterActive(true);
      setFormatPainterLocked(true);
    }
  };

  const handleChangeCase = (mode: CaseMode) => {
    editor.chain().focus().command(changeCaseCommand(mode)).run();
    setChangeCaseMenu(null);
  };

  return (
    <div className="ow-tool-group">
      {/* Subscript */}
      <button
        type="button"
        className={`ow-tool-btn ${editor.isActive('subscript') ? 'is-active' : ''}`}
        disabled={disabled}
        onClick={() => editor.chain().focus().toggleSubscript().run()}
        title={t('typography.subscript')}
      >
        <Subscript size={14} />
      </button>

      {/* Superscript */}
      <button
        type="button"
        className={`ow-tool-btn ${editor.isActive('superscript') ? 'is-active' : ''}`}
        disabled={disabled}
        onClick={() => editor.chain().focus().toggleSuperscript().run()}
        title={t('typography.superscript')}
      >
        <Superscript size={14} />
      </button>

      {/* Change Case dropdown */}
      <div className="ow-tool-dropdown" ref={dropdownRef}>
        <button
          type="button"
          className={`ow-tool-btn ${changeCaseMenu ? 'is-active' : ''}`}
          disabled={disabled}
          onClick={() => setChangeCaseMenu(changeCaseMenu ? null : 'case')}
          aria-expanded={Boolean(changeCaseMenu)}
          aria-haspopup="true"
          title={t('typography.changeCase')}
        >
          <Type size={14} />
        </button>
        {changeCaseMenu === 'case' && (
          <div className="ow-tool-dropdown-menu" role="menu">
            <button
              type="button"
              role="menuitem"
              className="ow-tool-dropdown-item"
              onClick={() => handleChangeCase('upper')}
            >
              {t('typography.caseUpper')}
            </button>
            <button
              type="button"
              role="menuitem"
              className="ow-tool-dropdown-item"
              onClick={() => handleChangeCase('lower')}
            >
              {t('typography.caseLower')}
            </button>
            <button
              type="button"
              role="menuitem"
              className="ow-tool-dropdown-item"
              onClick={() => handleChangeCase('title')}
            >
              {t('typography.caseTitle')}
            </button>
          </div>
        )}
      </div>

      {/* Format Painter */}
      <button
        type="button"
        className={`ow-tool-btn ${formatPainterActive ? 'is-active' : ''} ${formatPainterLocked ? 'is-locked' : ''}`}
        disabled={disabled || !hasCapturedFormat(capturedFormat)}
        onClick={handleFormatPainterClick}
        onDoubleClick={handleFormatPainterDoubleClick}
        title={t('typography.formatPainterTitle')}
      >
        <Paintbrush size={14} />
      </button>

      {/* Formatting Marks */}
      <button
        type="button"
        className={`ow-tool-btn ${formattingMarksEnabled ? 'is-active' : ''}`}
        disabled={disabled}
        onClick={() => setFormattingMarksEnabled(!formattingMarksEnabled)}
        title={t('typography.formattingMarksTitle')}
      >
        <Pilcrow size={14} />
      </button>

      {/* Symbols */}
      <button
        type="button"
        className={`ow-tool-btn ${showSymbolPicker ? 'is-active' : ''}`}
        disabled={disabled}
        onClick={() => setShowSymbolPicker(!showSymbolPicker)}
        title={t('typography.symbolsTitle')}
      >
        <Smile size={14} />
      </button>

      {/* Symbol Picker Modal */}
      {showSymbolPicker && (
        <SymbolPickerModal
          editor={editor}
          onClose={() => setShowSymbolPicker(false)}
        />
      )}
    </div>
  );
};