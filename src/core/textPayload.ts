/**
 * Binary and size guards shared by file import and Document Compare.
 *
 * A document larger than 50 MiB is beyond interactive editing and risks
 * freezing the tab; disguised binary streams (PDF, PNG, ZIP, legacy Office,
 * NUL/control bytes) must never be parsed as UTF-8 Markdown, HTML, or JSON.
 */
export const MAX_IMPORT_BYTES = 50 * 1024 * 1024;

function startsWithBytes(bytes: Uint8Array, prefix: readonly number[], offset = 0): boolean {
  if (bytes.length < offset + prefix.length) return false;
  for (let i = 0; i < prefix.length; i += 1) {
    if (bytes[offset + i] !== prefix[i]) return false;
  }
  return true;
}

/** Detect binary magic headers so disguised archives, PDFs, images, or legacy Office files never import as text. */
export function hasBinaryMagicHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 2) return false;
  return (
    // PDF (%PDF-)
    startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]) ||
    // PNG (\x89PNG)
    startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47]) ||
    // JPEG (\xFF\xD8\xFF)
    startsWithBytes(bytes, [0xff, 0xd8, 0xff]) ||
    // GIF (GIF87a / GIF89a)
    startsWithBytes(bytes, [0x47, 0x49, 0x46, 0x38, 0x37, 0x61]) ||
    startsWithBytes(bytes, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61]) ||
    // WebP (RIFF....WEBP)
    (startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46]) &&
      startsWithBytes(bytes, [0x57, 0x45, 0x42, 0x50], 8)) ||
    // ZIP / OOXML / ODF (PK\x03\x04, PK\x05\x06, PK\x07\x08)
    startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04]) ||
    startsWithBytes(bytes, [0x50, 0x4b, 0x05, 0x06]) ||
    startsWithBytes(bytes, [0x50, 0x4b, 0x07, 0x08]) ||
    // Legacy Office Compound File Binary (.doc, .xls, .ppt)
    startsWithBytes(bytes, [0xd0, 0xcf, 0x11, 0xe0]) ||
    // GZIP (\x1F\x8B)
    startsWithBytes(bytes, [0x1f, 0x8b]) ||
    // 7-Zip
    startsWithBytes(bytes, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]) ||
    // RAR
    startsWithBytes(bytes, [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07]) ||
    // ELF
    startsWithBytes(bytes, [0x7f, 0x45, 0x4c, 0x46]) ||
    // UTF-32 BOMs (contain NUL pairs)
    startsWithBytes(bytes, [0xff, 0xfe, 0x00, 0x00]) ||
    startsWithBytes(bytes, [0x00, 0x00, feByte(), 0xff])
  );
}

function feByte(): number {
  return 0xfe;
}

/**
 * Decode a plain-text / HTML / Markdown / JSON payload, returning `null` when
 * the bytes are binary (known magic header, NUL bytes, binary control noise, or
 * non-text byte streams).
 */
export function decodeTextPayload(bytes: Uint8Array): string | null {
  if (bytes.length === 0) return '';
  if (hasBinaryMagicHeader(bytes)) return null;

  // Allow genuine UTF-16LE / UTF-16BE text files with BOM unless they carry embedded NUL code units.
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    const decoded = new TextDecoder('utf-16le').decode(bytes);
    return decoded.includes('\u0000') ? null : decoded;
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    const decoded = new TextDecoder('utf-16be').decode(bytes);
    return decoded.includes('\u0000') ? null : decoded;
  }

  // Any NUL byte in a non-UTF-16 text stream indicates binary content.
  if (bytes.includes(0)) return null;

  const sampleLen = Math.min(bytes.length, 8192);
  let binaryControls = 0;
  for (let i = 0; i < sampleLen; i += 1) {
    const b = bytes[i];
    if (b < 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0b && b !== 0x0c && b !== 0x0d) {
      binaryControls += 1;
    }
  }
  if (binaryControls > 0 && (sampleLen <= 32 || binaryControls / sampleLen > 0.05)) {
    return null;
  }

  const decoded = new TextDecoder('utf-8').decode(bytes);
  if (decoded.includes('\ufffd')) {
    let replacements = 0;
    for (let i = 0; i < decoded.length; i += 1) {
      if (decoded.charCodeAt(i) === 0xfffd) replacements += 1;
    }
    // Reject high-density invalid UTF-8 byte streams (e.g. raw binary buffers without NULs).
    if (replacements / decoded.length > 0.2) return null;
  }

  return decoded;
}
