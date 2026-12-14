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

import { Plugin, PluginKey, Decoration, DecorationSet } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';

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

export function createFormattingMarksPlugin(config: Partial<FormattingMarksConfig> = {}): Plugin {
  const fullConfig = { ...DEFAULT_CONFIG, ...config };

  return new Plugin({
    key: formattingMarksKey,
    state: {
      init: (_, { doc }) => createDecorations(doc, fullConfig),
      apply: (tr, decorations, oldState, newState) => {
        if (tr.docChanged || tr.selectionSet) {
          return createDecorations(tr.doc, fullConfig);
        }
        return decorations.map(tr.mapping, tr.doc);
      },
    },
    props: {
      decorations(state) {
        return formattingMarksKey.getState(state);
      },
    },
    view: (view: EditorView) => {
      return {
        update: (view: EditorView, prevState: any) => {
          const newConfig = formattingMarksKey.getState(view.state);
          // Config changes are handled by re-creating the plugin
        },
      };
    },
  });
}

/** Helper to get current formatting marks state. */
export function getFormattingMarksState(state: any): FormattingMarksConfig | undefined {
  return formattingMarksKey.getState(state);
}

/** Helper to update formatting marks config (requires plugin recreation). */
export function updateFormattingMarksConfig(
  _editor: any,
  _config: Partial<FormattingMarksConfig>
): void {
  // The plugin needs to be recreated with new config
  // This is handled by the editor's plugin management
}