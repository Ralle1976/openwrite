/**
 * The pixel size of a picture, read from its bytes.
 *
 * The editor shows a picture with the proportions it has. A file only gets
 * the bytes, so the size is read from the header of the image.
 */

/** The pixel size of a JPEG, read from its start-of-frame marker. */
export function readJpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = bytes[offset + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    const isStartOfFrame =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isStartOfFrame) {
      const height = (bytes[offset + 5] << 8) | bytes[offset + 6];
      const width = (bytes[offset + 7] << 8) | bytes[offset + 8];
      return { width, height };
    }
    offset += 2 + length;
  }
  return null;
}

/** The pixel size of a PNG, read from its IHDR chunk. */
export function readPngSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24) return null;
  const readUint32 = (at: number) =>
    ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;
  return { width: readUint32(16), height: readUint32(20) };
}

/** The pixel size of a picture, whatever the format it has. */
export function readImageSize(
  bytes: Uint8Array,
  type: string | null | undefined,
): { width: number; height: number } | null {
  if (type === 'png') return readPngSize(bytes);
  if (type === 'jpg' || type === 'jpeg') return readJpegSize(bytes);
  return null;
}
