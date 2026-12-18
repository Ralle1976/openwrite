/**
 * Converts rendered math SVG/MathML + LaTeX into a raster PNG data URL so equations
 * pass the HTML sanitizer and embed cleanly in DOCX, ODT, PDF, and HTML exports.
 */
export async function renderEquationPngDataUrl(
  svg: string,
  latex: string,
  displayMode: boolean,
): Promise<string> {
  if (typeof document === 'undefined') {
    return fallbackMinimalPngDataUrl();
  }

  const canvas = document.createElement('canvas');
  const scale = 2;
  const paddingX = 16;
  const paddingY = displayMode ? 12 : 6;
  const fontSize = displayMode ? 22 : 16;

  // Attempt native browser SVG foreignObject rasterization first
  const svgBitmap = await tryRasterizeSvg(svg, displayMode);
  if (svgBitmap) {
    return svgBitmap;
  }

  // Deterministic canvas fallback (always crisp, never taints canvas, valid PNG)
  const text = latex.replace(/\\([a-zA-Z]+)/g, '$1').trim() || 'formula';
  const ctx = canvas.getContext('2d');
  if (!ctx) return fallbackMinimalPngDataUrl();

  const font = `italic ${fontSize}px Georgia, "Times New Roman", serif`;
  ctx.font = font;
  const measured = ctx.measureText(text);
  const width = Math.max(48, Math.ceil(measured.width + paddingX * 2));
  const height = Math.max(28, Math.ceil(fontSize * 1.6 + paddingY * 2));

  canvas.width = width * scale;
  canvas.height = height * scale;
  ctx.scale(scale, scale);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.font = font;
  ctx.fillStyle = '#1c1917';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(text, width / 2, height / 2);

  const dataUrl = canvas.toDataURL('image/png');
  return dataUrl.startsWith('data:image/png;base64,') ? dataUrl : fallbackMinimalPngDataUrl();
}

async function tryRasterizeSvg(svg: string, displayMode: boolean): Promise<string | null> {
  if (typeof Image === 'undefined' || !svg.includes('<svg')) return null;

  const width = displayMode ? 360 : 220;
  const height = displayMode ? 96 : 44;
  const sizedSvg = svg.replace(
    '<svg ',
    `<svg width="${width}" height="${height}" `,
  );
  const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sizedSvg)}`;

  return new Promise<string | null>((resolve) => {
    let settled = false;
    const finish = (value: string | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), 250);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const scale = 2;
        canvas.width = width * scale;
        canvas.height = height * scale;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0, width, height);
        const png = canvas.toDataURL('image/png');
        finish(png.startsWith('data:image/png;base64,') ? png : null);
      } catch {
        finish(null);
      }
    };
    img.onerror = () => finish(null);
    img.src = svgUrl;
  });
}

function fallbackMinimalPngDataUrl(): string {
  return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
}
