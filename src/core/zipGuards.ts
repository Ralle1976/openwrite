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
 * Thrown when an archive exceeds the entry-count, single-part, or total
 * unpacked byte budget (either in its directory claims or during actual
 * DEFLATE inflation).
 */
export class ArchiveLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ArchiveLimitError';
  }
}

/**
 * The size the directory of the archive claims for one entry.
 *
 * The ZIP directory carries the unpacked size of every entry, so an honest
 * oversize claim can be rejected before unpacking a single byte.
 */
interface ArchiveInternalStream {
  on(event: 'data', handler: (chunk: Uint8Array) => void): ArchiveInternalStream;
  on(event: 'error', handler: (err: unknown) => void): ArchiveInternalStream;
  on(event: 'end', handler: () => void): ArchiveInternalStream;
  pause(): ArchiveInternalStream;
  resume(): ArchiveInternalStream;
}

interface ArchiveEntry {
  _data?: { uncompressedSize?: number };
  internalStream(type: 'uint8array'): ArchiveInternalStream;
}

function claimedSize(entry: JSZip.JSZipObject): number {
  const raw = (entry as unknown as ArchiveEntry)._data?.uncompressedSize ?? 0;
  return Number.isFinite(raw) && raw > 0 ? raw : 0;
}

/**
 * Stream-inflate one archive entry in small chunks and abort as soon as its
 * real unpacked byte count exceeds the per-part or remaining archive budget.
 *
 * A crafted ZIP can understate `uncompressedSize` in its central directory
 * (e.g. claiming 100 bytes for an 80 MiB DEFLATE stream); streaming stops
 * inflation on the first chunk past the limit without buffering the whole part.
 */
function measureInflatedEntryBytes(
  entry: JSZip.JSZipObject,
  maxEntryBytes: number,
  maxRemainingTotal: number,
): Promise<number> {
  if (entry.dir) return Promise.resolve(0);

  return new Promise<number>((resolve, reject) => {
    let entryBytes = 0;
    let settled = false;
    const stream = (entry as unknown as ArchiveEntry).internalStream('uint8array');

    stream
      .on('data', (chunk: Uint8Array) => {
        if (settled) return;
        entryBytes += chunk.byteLength;
        if (entryBytes > maxEntryBytes) {
          settled = true;
          stream.pause();
          reject(new ArchiveLimitError('A part of the file is too large'));
          return;
        }
        if (entryBytes > maxRemainingTotal) {
          settled = true;
          stream.pause();
          reject(new ArchiveLimitError('The file unpacks to too much'));
        }
      })
      .on('error', (err: unknown) => {
        if (settled) return;
        settled = true;
        const message = err instanceof Error ? err.message : String(err);
        if (/uncompressed data size mismatch/i.test(message)) {
          reject(new ArchiveLimitError('Archive directory size does not match unpacked part size'));
          return;
        }
        reject(err instanceof Error ? err : new Error(message));
      })
      .on('end', () => {
        if (settled) return;
        settled = true;
        resolve(entryBytes);
      })
      .resume();
  });
}

/**
 * Load the archive of an imported document.
 *
 * Throws `ArchiveLimitError` when the archive claims or actually inflates to
 * more than a document may hold; the caller turns that into an import error.
 */
export async function loadDocumentArchive(arrayBuffer: ArrayBuffer): Promise<JSZip> {
  const zip = await JSZip.loadAsync(arrayBuffer);
  const entries = Object.values(zip.files);

  if (entries.length > MAX_ARCHIVE_ENTRIES) {
    throw new ArchiveLimitError('The file carries too many parts');
  }

  let claimedTotal = 0;
  for (const entry of entries) {
    const size = claimedSize(entry);
    if (size > MAX_ARCHIVE_PART_BYTES) {
      throw new ArchiveLimitError('A part of the file is too large');
    }
    claimedTotal += size;
  }
  if (claimedTotal > MAX_ARCHIVE_TOTAL_BYTES) {
    throw new ArchiveLimitError('The file unpacks to too much');
  }

  let realTotal = 0;
  for (const entry of entries) {
    if (entry.dir) continue;
    const remaining = MAX_ARCHIVE_TOTAL_BYTES - realTotal;
    const inflatedBytes = await measureInflatedEntryBytes(
      entry,
      MAX_ARCHIVE_PART_BYTES,
      remaining,
    );
    realTotal += inflatedBytes;
  }

  return zip;
}
