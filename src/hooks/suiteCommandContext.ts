import type { Editor } from '@tiptap/react';
import type { LocalSessionStore } from '../core/sessionStore';
import type { ActiveModal } from '../core/modalGuards';
import type { BandTarget } from '../core/headerFooterEditing';
import type { EditorMode, PageSetup } from '../types/document';

/**
 * Everything the command registry needs to know.
 *
 * The registry is split into three groups — navigation, file and editing — and
 * all of them read the same context.
 */
export interface SuiteCommandsContext {
  editor: Editor | null;
  mode: EditorMode;
  activeModal: ActiveModal | null;
  showFind: boolean;
  docStore: LocalSessionStore<unknown>;
  /** False until the stored session is loaded; nothing may be persisted before that. */
  isSessionHydrated: () => boolean;
  paletteImportInputRef: React.RefObject<HTMLInputElement | null>;
  setActiveModal: React.Dispatch<React.SetStateAction<ActiveModal | null>>;
  setMode: React.Dispatch<React.SetStateAction<EditorMode>>;
  setShowOutline: React.Dispatch<React.SetStateAction<boolean>>;
  setShowComments: React.Dispatch<React.SetStateAction<boolean>>;
  setShowChangesRail?: React.Dispatch<React.SetStateAction<boolean>>;
  setShowReferencesRail?: React.Dispatch<React.SetStateAction<boolean>>;
  setShowStatsDrawer?: React.Dispatch<React.SetStateAction<boolean>>;
  setShowFind: React.Dispatch<React.SetStateAction<boolean>>;
  setStatusMessage: React.Dispatch<React.SetStateAction<string>>;
  /** Toggles the recording of the changes on and off. */
  toggleTrackingChanges: () => void;
  openFindBar: (target: 'find' | 'replace') => void;
  /** The record navigator of the mail merge stands above the sheet; `Escape` closes it as it closes the find bar. */
  mergeNavigatorOpen: boolean;
  closeMergeNavigator: () => void;
  startDraftFromSelection: () => void;
  /** Opens the local document library. */
  openLibrary: () => void;
  handleNewDocument: () => void;
  handleExportDocx: () => void;
  handleExportOdt: () => void;
  handleExportMarkdown: () => void;
  handleExportHtml: () => void;
  handleExportSidecar: () => void;
  handleExportPdf: () => void;
  handlePrint: () => void;
  /** The page setup decides whether the header or the footer command shows at all. */
  pageSetup: PageSetup;
  /** Opens a band for on-page editing. */
  openBandAt: (target: BandTarget) => void;
  /** Opens the proofing panel of the formatting toolbar. */
  openProofing: () => void;
}
