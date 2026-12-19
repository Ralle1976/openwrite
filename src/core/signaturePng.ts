/**
 * Pure-JS transparent RGBA-to-PNG encoder and headless stroke rasterizer.
 * Used as a zero-DOM fallback and by signatureRasterizer for deterministic PNG output.
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function pngChunk(type: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + body.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, body.length);
  for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i);
  out.set(body, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < 8 + body.length; i += 1) crc = CRC_TABLE[(crc ^ out[i]) & 0xff] ^ (crc >>> 8);
  view.setUint32(8 + body.length, (crc ^ 0xffffffff) >>> 0);
  return out;
}

/** Encode an RGBA pixel buffer into a valid transparent `data:image/png;base64,...` URI. */
export function encodeRgbaToPngDataUrl(rgba: Uint8ClampedArray, width: number, height: number): string {
  const rowStride = width * 4 + 1;
  const raw = new Uint8Array(rowStride * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * rowStride] = 0;
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * rowStride + 1);
  }
  let s1 = 1;
  let s2 = 0;
  const parts: Uint8Array[] = [new Uint8Array([0x78, 0x01])];
  for (let pos = 0; pos < raw.length; ) {
    const len = Math.min(65535, raw.length - pos);
    const hdr = new Uint8Array([
      pos + len >= raw.length ? 1 : 0,
      len & 0xff,
      (len >>> 8) & 0xff,
      (~len) & 0xff,
      ((~len) >>> 8) & 0xff,
    ]);
    parts.push(hdr, raw.subarray(pos, pos + len));
    for (let i = pos; i < pos + len; i += 1) {
      s1 = (s1 + raw[i]) % 65521;
      s2 = (s2 + s1) % 65521;
    }
    pos += len;
  }
  const adler = new Uint8Array(4);
  new DataView(adler.buffer).setUint32(0, ((s2 << 16) | s1) >>> 0);
  parts.push(adler);
  const idat = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    idat.set(p, offset);
    offset += p.length;
  }
  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width);
  ihdrView.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const chunks = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', new Uint8Array(0)),
  ];
  const png = new Uint8Array(chunks.reduce((sum, c) => sum + c.length, 0));
  let ptr = 0;
  for (const c of chunks) {
    png.set(c, ptr);
    ptr += c.length;
  }
  let bin = '';
  for (let i = 0; i < png.length; i += 0x8000) bin += String.fromCharCode(...png.subarray(i, i + 0x8000));
  const b64 = typeof btoa === 'function' ? btoa(bin) : Buffer.from(png).toString('base64');
  return `data:image/png;base64,${b64}`;
}

/** Paint a solid anti-aliased-free ink disc into an RGBA buffer. */
export function drawInkDisc(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  rgb: readonly [number, number, number],
): void {
  const x0 = Math.max(0, Math.floor(cx - radius));
  const x1 = Math.min(width - 1, Math.ceil(cx + radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const y1 = Math.min(height - 1, Math.ceil(cy + radius));
  const rSq = radius * radius + 0.5;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= rSq) {
        const idx = (y * width + x) * 4;
        rgba[idx] = rgb[0];
        rgba[idx + 1] = rgb[1];
        rgba[idx + 2] = rgb[2];
        rgba[idx + 3] = 255;
      }
    }
  }
}

/** Paint strokes into a fresh transparent RGBA pixel buffer. */
export function paintStrokesToRgba(
  strokes: ReadonlyArray<{ points: ReadonlyArray<{ x: number; y: number }> }>,
  width: number,
  height: number,
  strokeWidth: number,
  rgb: readonly [number, number, number],
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (const stroke of strokes) {
    const pts = stroke.points;
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i];
      const b = i + 1 < pts.length ? pts[i + 1] : a;
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 2));
      for (let s = 0; s <= steps; s += 1) {
        const t = s / steps;
        drawInkDisc(rgba, width, height, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, strokeWidth * 0.5, rgb);
      }
    }
  }
  return rgba;
}
