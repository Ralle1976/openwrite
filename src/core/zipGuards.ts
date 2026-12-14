/**
 * The limits of an imported archive.
 *
 * A Word or an OpenDocument file is a ZIP. A file that claims more entries or
 * more unpacked bytes than a document could ever hold is a zip bomb: reading
 * it would freeze the tab or fill the memory. The claims are checked against
 * the directory of the archive, before a single part is unpacked.
 */
import JSZip from 'jszip';

/** The most entries an imported archive may carry. */
export const MAX_ARCHIVE_ENTRIES = 2000;

/** The most bytes one part of an imported archive may unpack to. */
export const MAX_ARCHIVE_PART_BYTES = 64 * 1024 * 1024;

/** The most bytes all parts of an imported archive may unpack to. */
export const MAX_ARCHIVE_TOTAL_BYTES = 256 * 1024 * 1024;

/**
 * The size the directory of the archive claims for one entry.
 *
 * The ZIP directory carries the unpacked size of every entry, so the claim can
 * be read without unpacking the entry itself.
 */
interface ArchiveEntry {
  _data?: { uncompressedSize?: number };
}

function claimedSize(entry: JSZip.JSZipObject): number {
  return (entry as unknown as ArchiveEntry)._data?.uncompressedSize ?? 0;
}

/**
 * Load the archive of an imported document.
 *
 * Throws when the archive claims more than a document may hold; the caller
 * turns that into an import error.
 */
export async function loadDocumentArchive(arrayBuffer: ArrayBuffer): Promise<JSZip> {
  const zip = await JSZip.loadAsync(arrayBuffer);
  const entries = Object.values(zip.files);

  if (entries.length > MAX_ARCHIVE_ENTRIES) {
    throw new Error('The file carries too many parts');
  }

  let total = 0;
  for (const entry of entries) {
    const size = claimedSize(entry);
    if (size > MAX_ARCHIVE_PART_BYTES) {
      throw new Error('A part of the file is too large');
    }
    total += size;
  }
  if (total > MAX_ARCHIVE_TOTAL_BYTES) {
    throw new Error('The file unpacks to too much');
  }

  return zip;
}
