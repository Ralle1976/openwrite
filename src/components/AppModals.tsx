import React from 'react';
import type { SuiteCommand } from '../core/commands';
import type { ActiveModal } from '../core/modalGuards';
import type { DocumentTemplate } from '../core/templates';
import type { PageSetup } from '../types/document';
import type { MailMerge } from '../hooks/useMailMerge';
import type { UseDocumentLibrary } from '../hooks/useDocumentLibrary';
import { CommandPaletteModal } from './CommandPaletteModal';
import { ClearAllModal } from './ClearAllModal';
import { HelpModal } from './HelpModal';
import { LibraryModal } from './LibraryModal';
import { MergeModal } from './MergeModal';
import { PageSetupModal } from './PageSetupModal';
import { ShortcutsModal } from './ShortcutsModal';
import { TemplatePickerModal } from './TemplatePickerModal';
import { TourModal } from './TourModal';

export interface AppModalsProps {
  activeModal: ActiveModal | null;
  pageSetup: PageSetup;
  onPageSetupChange: (next: PageSetup) => void;
  commands: SuiteCommand[];
  /** The mail merge session; the source modal works on it. */
  merge: MailMerge;
  /** The local document library; its modal lists and stores the entries. */
  library: UseDocumentLibrary;
  onSelectTemplate: (template: DocumentTemplate) => void;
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
  pageSetup,
  onPageSetupChange,
  commands,
  merge,
  library,
  onSelectTemplate,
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
    default:
      return null;
  }
};
