/**
 * Formatting Marks (Pilcrow/Line-break indicators) plugin.
 *
 * Shows non-printing characters:
 * - ¶ (pilcrow) at paragraph ends
 * - ↩ (line break) at hard breaks
 * - · (space) for spaces (optional)
 *
 * Uses ProseMirror Decoration API for visual indicators.
 */

import { Extension } from '@tiptap/core';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export const formattingMarksKey = new PluginKey('formattingMarks');

export interface FormattingMarksConfig {
  enabled: boolean;
  showPilcrow: boolean;
  showLineBreak: boolean;
  showSpaces: boolean;
}

const DEFAULT_CONFIG: FormattingMarksConfig = {
  enabled: false,
  showPilcrow: true,
  showLineBreak: true,
  showSpaces: false,
};

function createDecorations(doc: any, config: FormattingMarksConfig): DecorationSet {
  if (!config.enabled) return DecorationSet.empty;

  const decorations: Decoration[] = [];

  doc.descendants((node: any, pos: number) => {
    // Paragraph ends - add pilcrow
    if ((node.type.name === 'paragraph' || node.type.name === 'heading') && config.showPilcrow) {
      const endPos = pos + node.nodeSize - 1;
      decorations.push(
        Decoration.widget(endPos, () => {
          const span = document.createElement('span');
          span.className = 'ow-formatting-mark ow-pilcrow';
          span.textContent = '¶';
          span.setAttribute('aria-hidden', 'true');
          return span;
        }, { key: `pilcrow-${pos}` })
      );
    }

    // Hard breaks - add line break symbol
    if (node.type.name === 'hardBreak' && config.showLineBreak) {
      const startPos = pos + 1;
      decorations.push(
        Decoration.widget(startPos, () => {
          const span = document.createElement('span');
          span.className = 'ow-formatting-mark ow-line-break';
          span.textContent = '↩';
          span.setAttribute('aria-hidden', 'true');
          return span;
        }, { key: `linebreak-${pos}` })
      );
    }

    // Spaces (optional) - add middle dot
    if (node.isText && config.showSpaces) {
      const text = node.text ?? '';
      for (let i = 0; i < text.length; i++) {
        if (text[i] === ' ') {
          decorations.push(
            Decoration.inline(pos + i, pos + i + 1, {
              class: 'ow-formatting-mark ow-space',
            })
          );
        }
      }
    }

    return true;
  });

  return DecorationSet.create(doc, decorations);
}

export interface FormattingMarksState {
  config: FormattingMarksConfig;
  decorations: DecorationSet;
}

export function createFormattingMarksPlugin(config: Partial<FormattingMarksConfig> = {}): Plugin<FormattingMarksState> {
  const fullConfig = { ...DEFAULT_CONFIG, ...config };

  return new Plugin<FormattingMarksState>({
    key: formattingMarksKey,
    state: {
      init: (_, { doc }) => ({
        config: fullConfig,
        decorations: fullConfig.enabled ? createDecorations(doc, fullConfig) : DecorationSet.empty,
      }),
      apply: (tr, prev) => {
        const meta = tr.getMeta(formattingMarksKey) as Partial<FormattingMarksConfig> | boolean | undefined;
        let nextConfig = prev.config;
        if (meta !== undefined) {
          nextConfig = typeof meta === 'boolean'
            ? { ...prev.config, enabled: meta }
            : { ...prev.config, ...meta };
          return {
            config: nextConfig,
            decorations: nextConfig.enabled ? createDecorations(tr.doc, nextConfig) : DecorationSet.empty,
          };
        }
        if (tr.docChanged || tr.selectionSet) {
          return {
            config: nextConfig,
            decorations: nextConfig.enabled ? createDecorations(tr.doc, nextConfig) : DecorationSet.empty,
          };
        }
        return {
          config: nextConfig,
          decorations: prev.decorations.map(tr.mapping, tr.doc),
        };
      },
    },
    props: {
      decorations(state) {
        return formattingMarksKey.getState(state)?.decorations ?? DecorationSet.empty;
      },
    },
  });
}

/** Whether formatting marks are currently visible in the editor. */
export function isFormattingMarksEnabled(state: EditorState): boolean {
  return Boolean(formattingMarksKey.getState(state)?.config.enabled);
}

/** Toggle formatting marks visibility via a ProseMirror transaction. */
export function setFormattingMarksEnabled(editor: any, enabled: boolean): boolean {
  if (!editor?.view || !editor?.state) return false;
  const tr = editor.state.tr.setMeta(formattingMarksKey, { enabled });
  editor.view.dispatch(tr);
  return true;
}

/** TipTap extension registering the formatting marks plugin (off by default). */
export const FormattingMarks = Extension.create({
  name: 'formattingMarks',
  addProseMirrorPlugins() {
    return [createFormattingMarksPlugin({ enabled: false, showSpaces: true })];
  },
});

/** The decorations the plugin currently holds. */
export function getFormattingMarksState(state: any): DecorationSet | undefined {
  return formattingMarksKey.getState(state)?.decorations;
}
