import React from 'react';
import { ImportNotice } from './ImportNotice';
import { RecoveryNotice } from './RecoveryNotice';
import type { PageSetupLoss } from '../core/importPageSetup';
import type { DocumentComment, PageSetup, UnreadableDocument } from '../types/document';

export interface AppNoticesProps {
  /** The stored document the editor could not read. */
  unreadable: UnreadableDocument | null;
  /** What an imported file carried that OpenWrite could not take over. */
  importNotice: { fileName: string; losses: PageSetupLoss[] } | null;
  title: string;
  comments: DocumentComment[];
  pageSetup: PageSetup;
  onDismissUnreadable: () => void;
  onDismissImport: () => void;
  onOpenPageSetup: () => void;
}

/**
 * The notices of the app: the recovery notice of a document the editor could
 * not read, and the notice of an import that left something out.
 *
 * The recovery notice comes first: a document that could not be read is a
 * bigger problem than a page setup that was only partly taken over.
 */
export const AppNotices: React.FC<AppNoticesProps> = ({
  unreadable,
  importNotice,
  title,
  comments,
  pageSetup,
  onDismissUnreadable,
  onDismissImport,
  onOpenPageSetup,
}) => (
  <>
    {unreadable && (
      <RecoveryNotice
        unreadable={unreadable}
        title={title}
        comments={comments}
        pageSetup={pageSetup}
        onDismiss={onDismissUnreadable}
      />
    )}

    {importNotice && (
      <ImportNotice
        fileName={importNotice.fileName}
        losses={importNotice.losses}
        onOpenPageSetup={onOpenPageSetup}
        onDismiss={onDismissImport}
      />
    )}
  </>
);
