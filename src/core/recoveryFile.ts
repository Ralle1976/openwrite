import type { DocumentComment, PageSetup, TipTapNode } from '../types/document';
import { buildSidecarDocument } from './exportHelpers';

export const RECOVERY_FILENAME = 'openwrite-stored-copy.openwrite.json';

/** A generated file, ready for `downloadBlob`. */
export interface RecoveryFile {
  filename: string;
  content: string;
  type: string;
}

/**
 * The file offered for a stored document the editor could not read: the value
 * as it was stored, wrapped in OpenWrite's exchange format together with the
 * title, the notes and the page setup the session still holds. A build whose
 * schema knows the stored nodes imports the file and gets the whole document
 * back; otherwise the value is still in the file's `doc`, untouched.
 */
export function buildRecoveryFile(
  title: string,
  value: unknown,
  comments: DocumentComment[],
  pageSetup: PageSetup,
): RecoveryFile {
  return {
    filename: RECOVERY_FILENAME,
    // The cast is deliberate: this build cannot read the value, which is why
    // the file carries it untouched instead of a validated document.
    content: JSON.stringify(
      buildSidecarDocument(title, value as TipTapNode, comments, pageSetup),
      null,
      2,
    ),
    type: 'application/json;charset=utf-8',
  };
}
