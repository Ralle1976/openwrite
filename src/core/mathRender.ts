/**
 * Offline Math Renderer: LaTeX subset to MathML, carried as an SVG image.
 *
 * Zero CDN - uses dynamic import of KaTeX (MIT licensed) in a lazy-loaded chunk.
 * Renders locally in the browser with no network calls.
 */

export interface MathRenderResult {
  mathml: string;
  svg: string;
  error?: string;
}

export interface MathRenderOptions {
  displayMode?: boolean;
  throwOnError?: boolean;
  strict?: boolean;
}

/** Check if KaTeX is available (for testing). */
let katexModule: any = null;
let katexLoadPromise: Promise<void> | null = null;

/** Load KaTeX dynamically. */
async function loadKatex(): Promise<void> {
  if (katexModule) return;

  if (!katexLoadPromise) {
    katexLoadPromise = import('katex').then((mod) => {
      katexModule = mod;
    }).catch((err) => {
      katexLoadPromise = null;
      throw new Error(`Failed to load KaTeX: ${err.message}`);
    });
  }

  await katexLoadPromise;
}

/** Render LaTeX to MathML and SVG. */
export async function renderMath(
  latex: string,
  options: MathRenderOptions = {}
): Promise<MathRenderResult> {
  const { displayMode = false, throwOnError = false, strict = false } = options;

  try {
    await loadKatex();

    if (!katexModule) {
      throw new Error('KaTeX not loaded');
    }

    // Render to MathML
    const mathml = katexModule.renderToString(latex, {
      displayMode,
      throwOnError,
      strict,
      output: 'mathml',
    });

    return { mathml, svg: mathmlToSvg(mathml) };
  } catch (err) {
    const error = err instanceof Error ? err.message : 'Unknown math rendering error';
    if (throwOnError) throw err;

    // Return fallback
    const mathml = `<math xmlns="http://www.w3.org/1998/Math/MathML"><merror><mtext>${escapeXml(error)}</mtext></merror></math>`;
    return { mathml, svg: mathmlToSvg(mathml), error };
  }
}

/** Render LaTeX synchronously if KaTeX is already loaded. */
export function renderMathSync(
  latex: string,
  options: MathRenderOptions = {}
): MathRenderResult {
  if (!katexModule) {
    return {
      mathml: '',
      svg: '',
      error: 'KaTeX not loaded - call renderMath first',
    };
  }

  try {
    const { displayMode = false, throwOnError = false, strict = false } = options;

    const mathml = katexModule.renderToString(latex, {
      displayMode,
      throwOnError,
      strict,
      output: 'mathml',
    });

    return { mathml, svg: mathmlToSvg(mathml) };
  } catch (err) {
    const error = err instanceof Error ? err.message : 'Unknown math rendering error';
    // throwOnError is captured from options in the try block
    if (options.throwOnError) throw err;

    const mathml = `<math xmlns="http://www.w3.org/1998/Math/MathML"><merror><mtext>${escapeXml(error)}</mtext></merror></math>`;
    return { mathml, svg: mathmlToSvg(mathml), error };
  }
}

/** Preload KaTeX (call on app init or before first use). */
export async function preloadMathRenderer(): Promise<void> {
  await loadKatex();
}

/** Check if renderer is ready. */
export function isMathRendererReady(): boolean {
  return katexModule !== null;
}

/** Supported LaTeX commands (subset). */
export const SUPPORTED_LATEX = {
  // Basic
  fractions: ['\\frac', '\\dfrac', '\\tfrac'],
  roots: ['\\sqrt', '\\sqrt[n]'],
  superscript: ['^'],
  subscript: ['_'],
  // Greek letters
  greek: ['\\alpha', '\\beta', '\\gamma', '\\delta', '\\epsilon', '\\varepsilon',
    '\\zeta', '\\eta', '\\theta', '\\vartheta', '\\iota', '\\kappa',
    '\\lambda', '\\mu', '\\nu', '\\xi', '\\omicron', '\\pi', '\\varpi',
    '\\rho', '\\varrho', '\\sigma', '\\varsigma', '\\tau', '\\upsilon',
    '\\phi', '\\varphi', '\\chi', '\\psi', '\\omega',
    '\\Gamma', '\\Delta', '\\Theta', '\\Lambda', '\\Xi', '\\Pi',
    '\\Sigma', '\\Upsilon', '\\Phi', '\\Psi', '\\Omega'],
  // Operators
  operators: ['\\sum', '\\prod', '\\int', '\\oint', '\\lim', '\\limsup', '\\liminf',
    '\\sin', '\\cos', '\\tan', '\\log', '\\ln', '\\exp',
    '\\min', '\\max', '\\sup', '\\inf', '\\det', '\\gcd'],
  // Relations
  relations: ['=', '\\neq', '\\leq', '\\geq', '\\lt', '\\gt',
    '\\approx', '\\sim', '\\simeq', '\\cong', '\\equiv', '\\propto',
    '\\in', '\\notin', '\\subset', '\\supset', '\\subseteq', '\\supseteq'],
  // Arrows
  arrows: ['\\to', '\\rightarrow', '\\leftarrow', '\\leftrightarrow',
    '\\Rightarrow', '\\Leftarrow', '\\Leftrightarrow',
    '\\mapsto', '\\hookrightarrow', '\\hookleftarrow'],
  // Delimiters
  delimiters: ['(', ')', '[', ']', '{', '}', '\\langle', '\\rangle',
    '\\lvert', '\\rvert', '\\lVert', '\\rVert', '\\lfloor', '\\rfloor',
    '\\lceil', '\\rceil'],
  // Functions
  functions: ['\\frac', '\\binom', '\\sqrt', '\\overline', '\\underline',
    '\\hat', '\\tilde', '\\dot', '\\ddot', '\\vec', '\\bar'],
  // Spacing
  spacing: ['\\,', '\\;', '\\quad', '\\qquad', '\\,', '\\!'],
  // Text
  text: ['\\text', '\\mathrm', '\\mathbf', '\\mathit', '\\mathsf',
    '\\mathtt', '\\mathbb', '\\mathcal', '\\mathfrak'],
} as const;

/** Validate LaTeX contains only supported commands (basic check). */
export function validateLatex(latex: string): { valid: boolean; unsupported: string[] } {
  const unsupported: string[] = [];
  // This is a simple heuristic - real validation would need a proper parser
  const suspicious = latex.match(/\\[a-zA-Z]+/g) ?? [];
  const categories: readonly (readonly string[])[] = Object.values(SUPPORTED_LATEX);
  for (const cmd of suspicious) {
    let found = false;
    for (const category of categories) {
      if (category.includes(cmd)) {
        found = true;
        break;
      }
    }
    if (!found && !cmd.match(/^\\?[a-zA-Z]$/)) { // Single letters are usually variables
      unsupported.push(cmd);
    }
  }
  return { valid: unsupported.length === 0, unsupported };
}

/**
 * KaTeX has no SVG output of its own, so the MathML travels in a
 * `foreignObject`: the equation stays an image a document can hold, and the
 * markup stays the one a browser renders natively.
 */
function mathmlToSvg(mathml: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg"><foreignObject width="100%" height="100%">${mathml}</foreignObject></svg>`;
}

/** Escape XML special characters. */
function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}