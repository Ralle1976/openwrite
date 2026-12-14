import React, { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { ChevronDown, Eraser } from 'lucide-react';
import { useI18n } from '../../i18n/context';

/**
 * The styles gallery of the home tab: the Aa tiles, the overflow menu and the
 * paragraph roles (title, subtitle). It owns its own open state and the
 * outside-click/Escape handling for the popover.
 */
export const RibbonStyleGallery: React.FC<{ editor: Editor; disabled?: boolean }> = ({
  editor,
  disabled,
}) => {
  const { t } = useI18n();
  const [stylesOpen, setStylesOpen] = useState(false);
  const stylesMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!stylesOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (stylesMenuRef.current && !stylesMenuRef.current.contains(event.target as Node)) {
        setStylesOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setStylesOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [stylesOpen]);

  const block = editor.state.selection.$from.parent;

  const applyParagraphRole = (role: 'title' | 'subtitle' | null) => {
    editor.chain().focus().setParagraph().updateAttributes('paragraph', { styleRole: role }).run();
    setStylesOpen(false);
  };

  const clearFormatting = () => {
    const chain = editor.chain().focus().unsetAllMarks();
    if (!editor.isActive('bulletList') && !editor.isActive('orderedList') && !editor.isActive('taskList')) {
      chain.setParagraph();
    }
    chain
      .updateAttributes('paragraph', { textAlign: null, lineHeight: null, styleRole: null })
      .updateAttributes('heading', { textAlign: null, lineHeight: null })
      .run();
    setStylesOpen(false);
  };

  const isTitleStyle = editor.isActive('paragraph') && block.attrs.styleRole === 'title';
  const isSubtitleStyle = editor.isActive('paragraph') && block.attrs.styleRole === 'subtitle';
  const isNormalParagraph =
    editor.isActive('paragraph') &&
    !block.attrs.styleRole &&
    !editor.isActive('heading') &&
    !editor.isActive('codeBlock') &&
    !editor.isActive('blockquote');

  return (
    <>
      <div className="ow-ribbon-group">
        <div className="ow-ribbon-group-body ow-style-gallery" ref={stylesMenuRef}>
          <button
            type="button"
            className={`ow-style-tile ${isNormalParagraph ? 'is-active' : ''}`}
            disabled={disabled}
            onClick={() => applyParagraphRole(null)}
            title={t('ribbon.styleNormalTitle')}
          >
            <span className="ow-style-tile-sample is-normal">Aa</span>
            <span className="ow-style-tile-name">{t('ribbon.styleNormal')}</span>
          </button>
          <button
            type="button"
            className={`ow-tool-btn ow-style-tile ${editor.isActive('heading', { level: 1 }) ? 'is-active' : ''}`}
            disabled={disabled}
            onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
            title={t('toolbar.h1')}
          >
            <span className="ow-style-tile-sample is-h1">Aa</span>
            <span className="ow-style-tile-name">{t('ribbon.styleH1Label')}</span>
          </button>
          <button
            type="button"
            className={`ow-tool-btn ow-style-tile ${editor.isActive('heading', { level: 2 }) ? 'is-active' : ''}`}
            disabled={disabled}
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            title={t('toolbar.h2')}
          >
            <span className="ow-style-tile-sample is-h2">Aa</span>
            <span className="ow-style-tile-name">{t('ribbon.styleH2Label')}</span>
          </button>
          <button
            type="button"
            className={`ow-tool-btn ow-style-tile ${editor.isActive('heading', { level: 3 }) ? 'is-active' : ''}`}
            disabled={disabled}
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
            title={t('toolbar.h3')}
          >
            <span className="ow-style-tile-sample is-h3">Aa</span>
            <span className="ow-style-tile-name">{t('ribbon.styleH3Label')}</span>
          </button>
          <div className="ow-ribbon-col ow-style-actions">
            <button
              type="button"
              className={`ow-tool-btn ow-style-more-btn${stylesOpen ? ' is-active' : ''}`}
              disabled={disabled}
              aria-haspopup="menu"
              aria-expanded={stylesOpen}
              onClick={() => setStylesOpen((open) => !open)}
              title={t('ribbon.styleMoreTitle')}
              aria-label={t('ribbon.styleMoreTitle')}
            >
              <ChevronDown size={13} />
            </button>
            <button
              type="button"
              className="ow-tool-btn ow-style-clear-btn"
              disabled={disabled}
              onClick={clearFormatting}
              title={t('ribbon.clearFormatting')}
              aria-label={t('ribbon.clearFormatting')}
            >
              <Eraser size={13} />
            </button>
          </div>

          {stylesOpen && (
            <div className="ow-style-popover" role="menu" aria-label={t('ribbon.styleMoreTitle')}>
              <button
                type="button"
                role="menuitem"
                className={`ow-style-menu-item${isNormalParagraph ? ' is-active' : ''}`}
                onClick={() => applyParagraphRole(null)}
              >
                <span className="ow-style-menu-sample is-normal">AaBb</span>
                <span>{t('ribbon.styleNormal')}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={`ow-style-menu-item${isTitleStyle ? ' is-active' : ''}`}
                onClick={() => applyParagraphRole('title')}
              >
                <span className="ow-style-menu-sample is-title">AaBb</span>
                <span>{t('ribbon.styleTitle')}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={`ow-style-menu-item${isSubtitleStyle ? ' is-active' : ''}`}
                onClick={() => applyParagraphRole('subtitle')}
              >
                <span className="ow-style-menu-sample is-subtitle">AaBb</span>
                <span>{t('ribbon.styleSubtitle')}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={`ow-style-menu-item${editor.isActive('heading', { level: 1 }) ? ' is-active' : ''}`}
                onClick={() => {
                  editor.chain().focus().toggleHeading({ level: 1 }).run();
                  setStylesOpen(false);
                }}
              >
                <span className="ow-style-menu-sample is-h1">AaBb</span>
                <span>{t('toolbar.h1')}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={`ow-style-menu-item${editor.isActive('heading', { level: 2 }) ? ' is-active' : ''}`}
                onClick={() => {
                  editor.chain().focus().toggleHeading({ level: 2 }).run();
                  setStylesOpen(false);
                }}
              >
                <span className="ow-style-menu-sample is-h2">AaBb</span>
                <span>{t('toolbar.h2')}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={`ow-style-menu-item${editor.isActive('heading', { level: 3 }) ? ' is-active' : ''}`}
                onClick={() => {
                  editor.chain().focus().toggleHeading({ level: 3 }).run();
                  setStylesOpen(false);
                }}
              >
                <span className="ow-style-menu-sample is-h3">AaBb</span>
                <span>{t('toolbar.h3')}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={`ow-style-menu-item${editor.isActive('blockquote') ? ' is-active' : ''}`}
                onClick={() => {
                  editor.chain().focus().toggleBlockquote().run();
                  setStylesOpen(false);
                }}
              >
                <span className="ow-style-menu-sample is-quote">AaBb</span>
                <span>{t('toolbar.blockquote')}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className={`ow-style-menu-item${editor.isActive('codeBlock') ? ' is-active' : ''}`}
                onClick={() => {
                  editor.chain().focus().toggleCodeBlock().run();
                  setStylesOpen(false);
                }}
              >
                <span className="ow-style-menu-sample is-code">AaBb</span>
                <span>{t('toolbar.codeBlock')}</span>
              </button>
              <div className="ow-menu-divider" />
              <button
                type="button"
                role="menuitem"
                className="ow-style-menu-item"
                onClick={clearFormatting}
              >
                <Eraser size={14} />
                <span>{t('ribbon.clearFormatting')}</span>
              </button>
            </div>
          )}
        </div>
        <span className="ow-ribbon-group-label">{t('ribbon.group.styles')}</span>
      </div>
    </>
  );
};
