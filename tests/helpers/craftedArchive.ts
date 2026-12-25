/**
 * A ZIP written byte by byte.
 *
 * JSZip always writes an honest directory. The limits of an import are about
 * archives whose directory lies, so the tests of the guard need a writer that
 * states any claim.
 */
import zlib from 'node:zlib';

export interface ArchivePart {
  name: string;
  /** The bytes the entry carries: the content of a stored entry, or the raw DEFLATE stream of a deflated one. */
  data: Uint8Array;
  method?: 'store' | 'deflate';
  /** The unpacked size the directory claims; the data length by default. */
  claimedSize?: number;
}

const u16 = (value: number): Buffer => {
  const bytes = Buffer.alloc(2);
  bytes.writeUInt16LE(value);
  return bytes;
};

const u32 = (value: number): Buffer => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(value >>> 0);
  return bytes;
};

/** A ZIP whose parts, methods and claimed sizes are exactly what the caller states. */
export function craftArchive(parts: ArchivePart[]): ArrayBuffer {
  const locals: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const part of parts) {
    const name = Buffer.from(part.name, 'utf8');
    const method = part.method === 'deflate' ? 8 : 0;
    const claim = part.claimedSize ?? part.data.length;
    const data = Buffer.from(part.data.buffer, part.data.byteOffset, part.data.byteLength);
    locals.push(
      Buffer.concat([
        u32(0x04034b50), u16(20), u16(0), u16(method), u16(0), u16(0), u32(0),
        u32(data.length), u32(claim), u16(name.length), u16(0), name, data,
      ]),
    );
    directory.push(
      Buffer.concat([
        u32(0x02014b50), u16(20), u16(20), u16(0), u16(method), u16(0), u16(0), u32(0),
        u32(data.length), u32(claim), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0),
        u32(offset), name,
      ]),
    );
    offset += 30 + name.length + data.length;
  }
  const central = Buffer.concat(directory);
  const local = Buffer.concat(locals);
  const end = Buffer.concat([
    u32(0x06054b50), u16(0), u16(0), u16(parts.length), u16(parts.length), u32(central.length),
    u32(local.length), u16(0),
  ]);
  const bytes = Buffer.concat([local, central, end]);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

/**
 * A raw DEFLATE stream that unpacks to `size` bytes of one letter.
 *
 * An unfinished stream ends on a byte boundary, so pieces of it join into one
 * stream that unpacks to any multiple of `size`.
 */
export function deflatedBytes(size: number, { level = 1, finished = true } = {}): Uint8Array {
  const stream = zlib.deflateRawSync(Buffer.alloc(size, 0x61), {
    level,
    finishFlush: finished ? zlib.constants.Z_FINISH : zlib.constants.Z_SYNC_FLUSH,
  });
  return new Uint8Array(stream.buffer, stream.byteOffset, stream.byteLength);
}
