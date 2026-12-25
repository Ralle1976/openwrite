import { Editor } from '@tiptap/core';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import StarterKit from '@tiptap/starter-kit';
import TaskItem from '@tiptap/extension-task-item';
import TaskList from '@tiptap/extension-task-list';
import TableRow from '@tiptap/extension-table-row';
import Underline from '@tiptap/extension-underline';
import { Bibliography } from '../../src/extensions/bibliography';
import { Citation } from '../../src/extensions/citation';
import { CommentMark } from '../../src/extensions/commentMark';
import { FootnoteExtension } from '../../src/extensions/footnote';
import { FormattingMarks } from '../../src/extensions/formattingMarks';
import { ImageBlock } from '../../src/extensions/imageBlock';
import { PageBreak } from '../../src/extensions/pageBreak';
import { HeadingWithSpacing, ParagraphWithSpacing } from '../../src/extensions/paragraphSpacing';
import { Proofing } from '../../src/extensions/proofing';
import { ResizableTable } from '../../src/extensions/resizableTable';
import { TableColumnShares } from '../../src/extensions/tableColumnWidths';
import { SearchHighlight } from '../../src/extensions/searchHighlight';
import { SignatureBlock } from '../../src/extensions/signatureBlock';
import { Subscript } from '../../src/extensions/subscript';
import { Superscript } from '../../src/extensions/superscript';
import { TableCell, TableHeader } from '../../src/extensions/tableCell';
import { TableOfContents } from '../../src/extensions/tableOfContents';
import { TextStyle } from '../../src/extensions/textStyle';
import { Deletion, Insertion, TrackChanges } from '../../src/extensions/trackChanges';
import { DEFAULT_PAGE_SETUP } from '../../src/core/pageSetup';

/** The extensions the editor builds in `useDocumentEditor`, for the tests that read a whole flow. */
export function appExtensions() {
  return [
    StarterKit.configure({ paragraph: false, heading: false }),
    ParagraphWithSpacing,
    HeadingWithSpacing,
    Underline,
    TaskList,
    TaskItem.configure({ nested: true }),
    ResizableTable,
    TableColumnShares,
    TableRow,
    TableHeader,
    TableCell,
    Link.configure({ openOnClick: false }),
    CommentMark,
    ImageBlock,
    SignatureBlock,
    PageBreak,
    FootnoteExtension,
    Citation,
    Bibliography.configure({ getSources: () => [], onOpenSourcesPanel: () => {} }),
    TableOfContents.configure({ getPageSetup: () => DEFAULT_PAGE_SETUP }),
    SearchHighlight,
    TextStyle,
    Insertion,
    Deletion,
    TrackChanges,
    Proofing,
    Subscript,
    Superscript,
    FormattingMarks,
    Placeholder.configure({ placeholder: () => '' }),
  ];
}

/** An editor that reads a document the way the editor of the app does. */
export function createAppEditor(content: string): Editor {
  return new Editor({ extensions: appExtensions(), content });
}
