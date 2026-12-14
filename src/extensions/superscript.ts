import { Mark } from '@tiptap/core';

/** Superscript mark (x²). */
export const Superscript = Mark.create({
  name: 'superscript',

  addOptions() {
    return {
      HTMLAttributes: {},
    };
  },

  parseHTML() {
    return [
      { tag: 'sup' },
      {
        tag: 'span[style]',
        getAttrs: (element) => {
          if (typeof element === 'string') return false;
          const style = element.getAttribute('style') ?? '';
          return /vertical-align:\s*super/i.test(style) ? {} : false;
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ['sup', HTMLAttributes, 0];
  },

  addCommands() {
    return {
      setSuperscript:
        () =>
        ({ commands }: any) => {
          return commands.setMark(this.name);
        },
      toggleSuperscript:
        () =>
        ({ commands }: any) => {
          return commands.toggleMark(this.name);
        },
      unsetSuperscript:
        () =>
        ({ commands }: any) => {
          return commands.unsetMark(this.name);
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      'Mod-Shift-.': () => this.editor.commands.toggleSuperscript(),
    };
  },
});