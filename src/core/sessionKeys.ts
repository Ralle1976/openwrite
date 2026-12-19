/** Keys of the session store (IndexedDB database `openwrite.session.v1`, store `kv`). */
export const DOCUMENT_KEY = 'openwrite.document.v1';
/** Keeps the last stored document the editor could not read. */
export const DOCUMENT_RECOVERY_KEY = `${DOCUMENT_KEY}.recovery`;
export const TITLE_KEY = 'openwrite.title.v1';
export const COMMENTS_KEY = 'openwrite.comments.v1';
export const PAGE_SETUP_KEY = 'openwrite.pageSetup.v1';
/** The proofing language and the words the writer asked to be left alone. */
export const PROOFING_KEY = 'openwrite.proofing.v1';
/**
 * Whether the changes are recorded and under which name. The changes themselves
 * travel with the document; this key keeps the recording across sessions.
 */
export const TRACK_CHANGES_KEY = 'openwrite.trackChanges.v1';
export const SOURCES_KEY = 'openwrite.sources.v1';
/** Reusable local signatures stored in the opt-in Signature Vault. */
export const SIGNATURE_VAULT_KEY = 'openwrite.signatures.v1';
