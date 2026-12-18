import type { SuiteCommand } from '../core/commands';
import { isFormattingMarksEnabled, setFormattingMarksEnabled } from '../extensions/formattingMarks';
import type { I18nContextValue } from '../i18n/context';
import type { SuiteCommandsContext } from './suiteCommandContext';

/**
 * The commands that change the text of the document.
 *
 * They are passive for the keyboard: TipTap handles the key itself, so the
 * shortcut keeps working inside the document.
 */
export function formatCommands(
  ctx: SuiteCommandsContext,
  t: I18nContextValue['t'],
): SuiteCommand[] {
  const { editor } = ctx;
  const canFormatShortcut = (): boolean => {
    if (ctx.activeModal !== null || ctx.mode !== 'write' || !editor) return false;
    if (typeof document !== 'undefined') {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return false;
    }
    return true;
  };
  const applyAlignment = (textAlign: 'left' | 'center' | 'right' | 'justify') =>
    editor
      ?.chain()
      .focus()
      .updateAttributes('paragraph', { textAlign })
      .updateAttributes('heading', { textAlign })
      .run();
  const clearFormatting = () => {
    if (!editor) return;
    const chain = editor.chain().focus().unsetAllMarks();
    if (!editor.isActive('bulletList') && !editor.isActive('orderedList') && !editor.isActive('taskList')) {
      chain.setParagraph();
    }
    chain
      .updateAttributes('paragraph', { textAlign: null, lineHeight: null, styleRole: null })
      .updateAttributes('heading', { textAlign: null, lineHeight: null })
      .run();
  };

  return [
    {
      id: 'format.bold',
      label: t('cmd.bold'),
      group: t('cmd.group.editing'),
      shortcut: 'Mod+B',
      passiveShortcut: true,
      keywords: ['bold', 'strong', 'format'],
      run: () => editor?.chain().focus().toggleBold().run(),
    },
    {
      id: 'format.italic',
      label: t('cmd.italic'),
      group: t('cmd.group.editing'),
      shortcut: 'Mod+I',
      passiveShortcut: true,
      keywords: ['italic', 'em', 'format'],
      run: () => editor?.chain().focus().toggleItalic().run(),
    },
    {
      id: 'format.underline',
      label: t('cmd.underline'),
      group: t('cmd.group.editing'),
      shortcut: 'Mod+U',
      passiveShortcut: true,
      keywords: ['underline', 'u', 'format'],
      run: () => editor?.chain().focus().toggleUnderline().run(),
    },
    {
      id: 'format.subscript',
      label: t('cmd.subscript'),
      group: t('cmd.group.editing'),
      keywords: ['subscript', 'tiefgestellt', 'math'],
      run: () => editor?.chain().focus().toggleSubscript().run(),
    },
    {
      id: 'format.superscript',
      label: t('cmd.superscript'),
      group: t('cmd.group.editing'),
      keywords: ['superscript', 'hochgestellt', 'math'],
      run: () => editor?.chain().focus().toggleSuperscript().run(),
    },
    {
      id: 'view.formattingMarks',
      label: t('cmd.formattingMarks'),
      group: t('cmd.group.navigation'),
      keywords: ['formatting', 'marks', 'pilcrow', 'formatierungszeichen'],
      run: () => {
        if (!editor) return;
        setFormattingMarksEnabled(editor, !isFormattingMarksEnabled(editor.state));
      },
    },
    {
      id: 'format.undo',
      label: t('cmd.undo'),
      group: t('cmd.group.editing'),
      shortcut: 'Mod+Z',
      passiveShortcut: true,
      keywords: ['undo', 'history'],
      run: () => editor?.chain().focus().undo().run(),
    },
    {
      id: 'format.redo',
      label: t('cmd.redo'),
      group: t('cmd.group.editing'),
      shortcut: 'Mod+Shift+Z',
      shortcutAliases: ['Mod+Y'],
      passiveShortcut: true,
      keywords: ['redo', 'history'],
      run: () => editor?.chain().focus().redo().run(),
    },
    {
      id: 'format.paragraph',
      label: t('cmd.paragraph'),
      group: t('cmd.group.editing'),
      keywords: ['paragraph', 'normal', 'text'],
      run: () =>
        editor?.chain().focus().setParagraph().updateAttributes('paragraph', { styleRole: null }).run(),
    },
    {
      id: 'format.title',
      label: t('cmd.title'),
      group: t('cmd.group.editing'),
      keywords: ['title', 'titel', 'style'],
      run: () =>
        editor?.chain().focus().setParagraph().updateAttributes('paragraph', { styleRole: 'title' }).run(),
    },
    {
      id: 'format.subtitle',
      label: t('cmd.subtitle'),
      group: t('cmd.group.editing'),
      keywords: ['subtitle', 'untertitel', 'style'],
      run: () =>
        editor?.chain().focus().setParagraph().updateAttributes('paragraph', { styleRole: 'subtitle' }).run(),
    },
    {
      id: 'format.h1',
      label: t('cmd.h1'),
      group: t('cmd.group.editing'),
      shortcut: 'Mod+Alt+1',
      when: canFormatShortcut,
      keywords: ['heading', 'h1', 'title'],
      run: () => editor?.chain().focus().toggleHeading({ level: 1 }).run(),
    },
    {
      id: 'format.h2',
      label: t('cmd.h2'),
      group: t('cmd.group.editing'),
      shortcut: 'Mod+Alt+2',
      when: canFormatShortcut,
      keywords: ['heading', 'h2', 'section'],
      run: () => editor?.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      id: 'format.h3',
      label: t('cmd.h3'),
      group: t('cmd.group.editing'),
      shortcut: 'Mod+Alt+3',
      when: canFormatShortcut,
      keywords: ['heading', 'h3', 'subsection'],
      run: () => editor?.chain().focus().toggleHeading({ level: 3 }).run(),
    },
    {
      id: 'format.alignLeft',
      label: t('cmd.alignLeft'),
      group: t('cmd.group.editing'),
      shortcut: 'Mod+Shift+L',
      when: canFormatShortcut,
      keywords: ['align', 'left', 'links'],
      run: () => applyAlignment('left'),
    },
    {
      id: 'format.alignCenter',
      label: t('cmd.alignCenter'),
      group: t('cmd.group.editing'),
      shortcut: 'Mod+Shift+C',
      when: canFormatShortcut,
      keywords: ['align', 'center', 'zentriert'],
      run: () => applyAlignment('center'),
    },
    {
      id: 'format.alignRight',
      label: t('cmd.alignRight'),
      group: t('cmd.group.editing'),
      shortcut: 'Mod+Shift+R',
      when: canFormatShortcut,
      keywords: ['align', 'right', 'rechts'],
      run: () => applyAlignment('right'),
    },
    {
      id: 'format.alignJustify',
      label: t('cmd.alignJustify'),
      group: t('cmd.group.editing'),
      shortcut: 'Mod+Shift+J',
      when: canFormatShortcut,
      keywords: ['align', 'justify', 'blocksatz'],
      run: () => applyAlignment('justify'),
    },
    {
      id: 'format.clearFormatting',
      label: t('cmd.clearFormatting'),
      group: t('cmd.group.editing'),
      keywords: ['clear', 'reset', 'formatting', 'normal', 'loeschen'],
      run: clearFormatting,
    },
    {
      id: 'format.bulletList',
      label: t('cmd.bulletList'),
      group: t('cmd.group.editing'),
      keywords: ['list', 'bullet', 'ul'],
      run: () => editor?.chain().focus().toggleBulletList().run(),
    },
    {
      id: 'format.orderedList',
      label: t('cmd.orderedList'),
      group: t('cmd.group.editing'),
      keywords: ['list', 'ordered', 'numbered', 'ol'],
      run: () => editor?.chain().focus().toggleOrderedList().run(),
    },
    {
      id: 'format.taskList',
      label: t('cmd.taskList'),
      group: t('cmd.group.editing'),
      keywords: ['list', 'checklist', 'todo'],
      run: () => editor?.chain().focus().toggleTaskList().run(),
    },
    {
      id: 'format.blockquote',
      label: t('cmd.blockquote'),
      group: t('cmd.group.editing'),
      keywords: ['quote', 'blockquote'],
      run: () => editor?.chain().focus().toggleBlockquote().run(),
    },
    {
      id: 'format.codeBlock',
      label: t('cmd.codeBlock'),
      group: t('cmd.group.editing'),
      keywords: ['code', 'pre', 'snippet'],
      run: () => editor?.chain().focus().toggleCodeBlock().run(),
    },
    {
      id: 'format.horizontalRule',
      label: t('cmd.horizontalRule'),
      group: t('cmd.group.editing'),
      keywords: ['divider', 'hr', 'line'],
      run: () => editor?.chain().focus().setHorizontalRule().run(),
    },
    {
      id: 'format.pageBreak',
      label: t('cmd.pageBreak'),
      group: t('cmd.group.editing'),
      // The editor extension handles the key itself, so the shortcut keeps
      // working inside the document without a modal stealing it.
      shortcut: 'Mod+Enter',
      passiveShortcut: true,
      keywords: ['page break', 'new page', 'umbruch', 'seitenumbruch', 'seite'],
      run: () => editor?.chain().focus().setPageBreak().run(),
    },
    {
      id: 'format.insertTable',
      label: t('cmd.insertTable'),
      group: t('cmd.group.editing'),
      keywords: ['table', 'grid'],
      run: () =>
        editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
    },
    {
      id: 'format.insertFootnote',
      label: t('cmd.insertFootnote'),
      group: t('cmd.group.editing'),
      keywords: ['footnote', 'endnote', 'note', 'fussnote', 'note body'],
      // The editor extension handles the key itself, so the shortcut keeps
      // working inside the document without a modal stealing it.
      shortcut: 'Mod+Alt+F',
      passiveShortcut: true,
      run: () => editor?.chain().focus().insertFootnote().run(),
    },
    {
      id: 'format.insertBibliography',
      label: t('cmd.insertBibliography'),
      group: t('cmd.group.editing'),
      keywords: ['bibliography', 'sources', 'references', 'citations', 'literaturverzeichnis', 'quellen'],
      run: () => editor?.chain().focus().insertBibliography().run(),
    },
    {
      id: 'format.insertToc',
      label: t('cmd.insertToc'),
      group: t('cmd.group.editing'),
      keywords: ['toc', 'table of contents', 'inhaltsverzeichnis', 'index'],
      run: () => editor?.chain().focus().insertTableOfContents().run(),
    },
  ];
}
