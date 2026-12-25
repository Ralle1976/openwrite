/**
 * The limits of an imported archive.
 *
 * A Word or an OpenDocument file is a ZIP. A file that holds more entries or
 * more unpacked bytes than a document could ever hold is a zip bomb: reading
 * it would freeze the tab or fill the memory. The directory of the archive
 * states a size for every entry, and it may lie — so an archive is checked
 * twice: against the claims, before a single part is unpacked, and against
 * what the parts really unpack to, read as a stream that stops at the limit.
 */
import JSZip from 'jszip';

/** The most entries an imported archive may carry. */
export const MAX_ARCHIVE_ENTRIES = 2000;

/** The most bytes one part of an imported archive may unpack to. */
export const MAX_ARCHIVE_PART_BYTES = 64 * 1024 * 1024;

/** The most bytes all parts of an imported archive may unpack to. */
export const MAX_ARCHIVE_TOTAL_BYTES = 256 * 1024 * 1024;

interface ArchiveEntry {
  _data?: { uncompressedSize?: number };
}

/**
 * `internalStream` hands out a part as chunks instead of unpacking it whole;
 * the types of the library leave it out.
 */
interface StreamedEntry {
  internalStream(type: 'uint8array'): {
    on(event: 'data' | 'end' | 'error', listener: (chunk: Uint8Array) => void): unknown;
    pause(): void;
    resume(): void;
  };
}

function checkClaims(zip: JSZip): JSZip {
  const entries = Object.values(zip.files);

  if (entries.length > MAX_ARCHIVE_ENTRIES) {
    throw new Error('The file carries too many parts');
  }

  let total = 0;
  for (const entry of entries) {
    const size = (entry as unknown as ArchiveEntry)._data?.uncompressedSize ?? 0;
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

/**
 * Load the archive of an import and trust its directory.
 *
 * For the readers that follow `loadDocumentArchive` on the same file: its
 * parts have been measured by then, so the claims are checked again but the
 * parts are not unpacked a second time.
 */
export async function loadArchiveByClaims(arrayBuffer: ArrayBuffer): Promise<JSZip> {
  return checkClaims(await JSZip.loadAsync(arrayBuffer));
}

/**
 * Load the archive of an imported document.
 *
 * Throws when the archive claims or holds more than a document may hold; the
 * caller turns that into an import error.
 */
export async function loadDocumentArchive(arrayBuffer: ArrayBuffer): Promise<JSZip> {
  const zip = await loadArchiveByClaims(arrayBuffer);

  let total = 0;
  for (const entry of Object.values(zip.files)) {
    if (entry.dir) continue;
    const room = Math.min(MAX_ARCHIVE_PART_BYTES, MAX_ARCHIVE_TOTAL_BYTES - total);
    total += await unpackedSizeWithin(entry, room);
  }

  return zip;
}

/**
 * The bytes a part really unpacks to, or a rejection once it passes `room`.
 *
 * A stream that breaks has shown all it holds: a reader of that part fails on
 * its own, and a part nothing reads does not fail the import.
 */
function unpackedSizeWithin(entry: JSZip.JSZipObject, room: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const stream = (entry as unknown as StreamedEntry).internalStream('uint8array');
    let size = 0;
    let done = false;

    stream.on('data', (chunk: Uint8Array) => {
      if (done) return;
      size += chunk.length;
      if (size <= room) return;
      done = true;
      // Left paused: nothing unpacks the rest of the part.
      stream.pause();
      reject(new Error(size > MAX_ARCHIVE_PART_BYTES ? 'A part of the file is too large' : 'The file unpacks to too much'));
    });
    stream.on('end', () => {
      if (done) return;
      done = true;
      resolve(size);
    });
    stream.on('error', () => {
      if (done) return;
      done = true;
      resolve(size);
    });
    stream.resume();
  });
}
