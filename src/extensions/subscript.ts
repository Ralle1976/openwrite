import { Mark } from '@tiptap/core';

/** Subscript mark (x₂). */
export const Subscript = Mark.create({
  name: 'subscript',

  addOptions() {
    return {
      HTMLAttributes: {},
    };
  },

  parseHTML() {
    return [
      { tag: 'sub' },
      {
        tag: 'span[style]',
        getAttrs: (element) => {
          if (typeof element === 'string') return false;
          const style = element.getAttribute('style') ?? '';
          return /vertical-align:\s*sub/i.test(style) ? {} : false;
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ['sub', HTMLAttributes, 0];
  },

  addCommands() {
    return {
      setSubscript:
        () =>
        ({ commands }: any) => {
          return commands.setMark(this.name);
        },
      toggleSubscript:
        () =>
        ({ commands }: any) => {
          return commands.toggleMark(this.name);
        },
      unsetSubscript:
        () =>
        ({ commands }: any) => {
          return commands.unsetMark(this.name);
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      'Mod-.': () => this.editor.commands.toggleSubscript(),
    };
  },
});