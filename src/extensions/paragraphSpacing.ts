import { HeadingWithLayout, ParagraphWithLayout } from './paragraphLayout';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    paragraphSpacing: {
      setParagraphSpacing: (spaceBefore: number | null, spaceAfter: number | null) => ReturnType;
      setParagraphIndent: (firstLineIndent: number | null, hangingIndent: number | null) => ReturnType;
    };
  }
}

/** Paragraph spacing before/after in points. */
const MIN_SPACING_PT = 0;
const MAX_SPACING_PT = 120;

/** Indent values in mm (for first-line and hanging indent). */
const MIN_INDENT_MM = -50;
const MAX_INDENT_MM = 50;

function normalizeSpacingPt(value: unknown): number | null {
  const numeric = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''));
  if (!Number.isFinite(numeric)) return null;
  if (numeric < MIN_SPACING_PT || numeric > MAX_SPACING_PT) return null;
  return Math.round(numeric);
}

function normalizeIndentMm(value: unknown): number | null {
  const numeric = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''));
  if (!Number.isFinite(numeric)) return null;
  if (numeric < MIN_INDENT_MM || numeric > MAX_INDENT_MM) return null;
  return Math.round(numeric * 10) / 10;
}

function parseCssSpacing(value: string): number | null {
  const match = /^(-?\d+(?:\.\d+)?)\s*(pt|px|em|rem|%)?$/.exec(value.trim().toLowerCase());
  if (!match) return null;
  const amount = Number.parseFloat(match[1]);
  const unit = match[2] ?? 'pt';
  if (unit === 'px') return normalizeSpacingPt(amount * 0.75);
  if (unit === 'pt') return normalizeSpacingPt(amount);
  if (unit === 'em') return normalizeSpacingPt(amount * 12);
  if (unit === 'rem') return normalizeSpacingPt(amount * 12);
  return null;
}

function parseCssIndent(value: string): number | null {
  const match = /^(-?\d+(?:\.\d+)?)\s*(mm|cm|in|pt|px|em|rem|%)?$/.exec(value.trim().toLowerCase());
  if (!match) return null;
  const amount = Number.parseFloat(match[1]);
  const unit = match[2] ?? 'mm';
  let mm: number;
  switch (unit) {
    case 'mm': mm = amount; break;
    case 'cm': mm = amount * 10; break;
    case 'in': mm = amount * 25.4; break;
    case 'pt': mm = amount * (25.4 / 72); break;
    case 'px': mm = amount * (25.4 / 96); break;
    case 'em': mm = amount * 4.23; break;
    case 'rem': mm = amount * 4.23; break;
    case '%': return null;
    default: return null;
  }
  return normalizeIndentMm(mm);
}

const spacingAttributes = {
  spaceBefore: {
    default: null,
    parseHTML: (element: HTMLElement) =>
      parseCssSpacing(element.style.marginTop ?? element.getAttribute('style')?.match(/margin-top:\s*([^;]+)/)?.[1] ?? ''),
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.spaceBefore !== null && attributes.spaceBefore !== undefined
        ? { style: `margin-top: ${attributes.spaceBefore}pt` }
        : {},
  },
  spaceAfter: {
    default: null,
    parseHTML: (element: HTMLElement) =>
      parseCssSpacing(element.style.marginBottom ?? element.getAttribute('style')?.match(/margin-bottom:\s*([^;]+)/)?.[1] ?? ''),
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.spaceAfter !== null && attributes.spaceAfter !== undefined
        ? { style: `margin-bottom: ${attributes.spaceAfter}pt` }
        : {},
  },
  firstLineIndent: {
    default: null,
    parseHTML: (element: HTMLElement) =>
      parseCssIndent(element.style.textIndent ?? element.getAttribute('style')?.match(/text-indent:\s*([^;]+)/)?.[1] ?? ''),
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.firstLineIndent !== null && attributes.firstLineIndent !== undefined
        ? { style: `text-indent: ${attributes.firstLineIndent}mm` }
        : {},
  },
  hangingIndent: {
    default: null,
    parseHTML: (element: HTMLElement) => {
      const style = element.getAttribute('style') ?? '';
      const textIndentMatch = style.match(/text-indent:\s*([^;]+)/);
      const paddingLeftMatch = style.match(/padding-left:\s*([^;]+)/);
      if (textIndentMatch && paddingLeftMatch) {
        const indent = parseCssIndent(textIndentMatch[1]);
        const padding = parseCssIndent(paddingLeftMatch[1]);
        if (indent !== null && padding !== null && indent < 0 && padding === -indent) {
          return padding;
        }
      }
      return null;
    },
    renderHTML: (attributes: Record<string, unknown>) =>
      attributes.hangingIndent !== null && attributes.hangingIndent !== undefined
        ? { style: `text-indent: -${attributes.hangingIndent}mm; padding-left: ${attributes.hangingIndent}mm` }
        : {},
  },
};

/**
 * The spacing rides on the paragraph and the heading the editor already
 * registers: a second extension of the same name would replace the first one
 * and take the layout attributes with it.
 */
export const ParagraphWithSpacing = ParagraphWithLayout.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...spacingAttributes,
    };
  },
  addCommands() {
    return {
      ...this.parent?.(),
      setParagraphSpacing:
        (spaceBefore: number | null, spaceAfter: number | null) =>
        ({ commands }) => {
          return commands.updateAttributes('paragraph', {
            spaceBefore: spaceBefore ?? null,
            spaceAfter: spaceAfter ?? null,
          });
        },
      setParagraphIndent:
        (firstLineIndent: number | null, hangingIndent: number | null) =>
        ({ commands }) => {
          return commands.updateAttributes('paragraph', {
            firstLineIndent: firstLineIndent ?? null,
            hangingIndent: hangingIndent ?? null,
          });
        },
    };
  },
});

export const HeadingWithSpacing = HeadingWithLayout.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...spacingAttributes,
    };
  },
  addCommands() {
    return {
      ...this.parent?.(),
      setParagraphSpacing:
        (spaceBefore: number | null, spaceAfter: number | null) =>
        ({ commands }) => {
          return commands.updateAttributes('heading', {
            spaceBefore: spaceBefore ?? null,
            spaceAfter: spaceAfter ?? null,
          });
        },
      setParagraphIndent:
        (firstLineIndent: number | null, hangingIndent: number | null) =>
        ({ commands }) => {
          return commands.updateAttributes('heading', {
            firstLineIndent: firstLineIndent ?? null,
            hangingIndent: hangingIndent ?? null,
          });
        },
    };
  },
});