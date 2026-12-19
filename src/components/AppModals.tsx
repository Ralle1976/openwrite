import React, { Suspense } from 'react';
import type { Editor } from '@tiptap/react';
import type { SuiteCommand } from '../core/commands';
import type { DiffOp } from '../core/docCompare';
import type { ActiveModal } from '../core/modalGuards';
import type { DocumentTemplate } from '../core/templates';
import type { PageSetup, TipTapNode } from '../types/document';
import type { MailMerge } from '../hooks/useMailMerge';
import type { UseDocumentLibrary } from '../hooks/useDocumentLibrary';
import { CommandPaletteModal } from './CommandPaletteModal';
import { ClearAllModal } from './ClearAllModal';
import { ErrorBoundary } from './ErrorBoundary';
import { GoToModal } from './GoToModal';
import { HelpModal } from './HelpModal';
import { LibraryModal } from './LibraryModal';
import { MergeModal } from './MergeModal';
import { PageSetupModal } from './PageSetupModal';
import { ShortcutsModal } from './ShortcutsModal';
import { SymbolPickerModal } from './SymbolPickerModal';
import { TemplatePickerModal } from './TemplatePickerModal';
import { TourModal } from './TourModal';

const CompareDocsModal = React.lazy(() =>
  import('./CompareDocsModal').then((m) => ({ default: m.CompareDocsModal })),
);
const EquationModal = React.lazy(() =>
  import('./EquationModal').then((m) => ({ default: m.EquationModal })),
);
const SignatureModal = React.lazy(() =>
  import('./SignatureModal').then((m) => ({ default: m.SignatureModal })),
);

export interface AppModalsProps {
  activeModal: ActiveModal | null;
  editor?: Editor | null;
  docSnapshot?: TipTapNode;
  author?: string;
  pageSetup: PageSetup;
  onPageSetupChange: (next: PageSetup) => void;
  commands: SuiteCommand[];
  /** The mail merge session; the source modal works on it. */
  merge: MailMerge;
  /** The local document library; its modal lists and stores the entries. */
  library: UseDocumentLibrary;
  onSelectTemplate: (template: DocumentTemplate) => void;
  onInsertCompareTrackedChanges?: (diff: DiffOp[]) => void;
  onClose: () => void;
  onRestartTour: () => void;
  onOpenShortcuts: () => void;
  onOpenTemplates?: () => void;
  /** The accepted clear-all click. */
  onConfirmClearAll: () => void;
}

/**
 * Renders the one modal that may be open.
 *
 * Keeping them in a single slot guarantees that only one focus trap exists
 * at a time (see `core/modalGuards.ts`).
 */
export const AppModals: React.FC<AppModalsProps> = ({
  activeModal,
  editor = null,
  docSnapshot,
  author,
  pageSetup,
  onPageSetupChange,
  commands,
  merge,
  library,
  onSelectTemplate,
  onInsertCompareTrackedChanges,
  onClose,
  onRestartTour,
  onOpenShortcuts,
  onOpenTemplates,
  onConfirmClearAll,
}) => {
  switch (activeModal) {
    case 'pageSetup':
      return (
        <PageSetupModal pageSetup={pageSetup} onChange={onPageSetupChange} onClose={onClose} />
      );
    case 'shortcuts':
      return <ShortcutsModal commands={commands} onClose={onClose} />;
    case 'palette':
      return <CommandPaletteModal commands={commands} onClose={onClose} />;
    case 'templates':
      return <TemplatePickerModal onSelectTemplate={onSelectTemplate} onClose={onClose} />;
    case 'tour':
      return <TourModal onClose={onClose} />;
    case 'help':
      return (
        <HelpModal
          onClose={onClose}
          onRestartTour={onRestartTour}
          onOpenShortcuts={onOpenShortcuts}
          onOpenTemplates={onOpenTemplates}
          commands={commands}
        />
      );
    case 'clearAll':
      return <ClearAllModal onClose={onClose} onConfirm={onConfirmClearAll} />;
    case 'merge':
      return <MergeModal merge={merge} onClose={onClose} />;
    case 'library':
      return <LibraryModal library={library} onClose={onClose} />;
    case 'compare':
      return (
        <ErrorBoundary>
          <Suspense fallback={null}>
            <CompareDocsModal
              currentDoc={docSnapshot ?? { type: 'doc', content: [] }}
              onClose={onClose}
              onInsertAsTrackedChanges={onInsertCompareTrackedChanges}
              author={author}
            />
          </Suspense>
        </ErrorBoundary>
      );
    case 'equation':
      return (
        <ErrorBoundary>
          <Suspense fallback={null}>
            <EquationModal editor={editor} onClose={onClose} />
          </Suspense>
        </ErrorBoundary>
      );
    case 'goto':
      return <GoToModal editor={editor} pageSetup={pageSetup} onClose={onClose} />;
    case 'symbols':
      return <SymbolPickerModal editor={editor} onClose={onClose} />;
    case 'signature':
      return (
        <ErrorBoundary>
          <Suspense fallback={null}>
            <SignatureModal editor={editor} author={author} onClose={onClose} />
          </Suspense>
        </ErrorBoundary>
      );
    default:
      return null;
  }
};
