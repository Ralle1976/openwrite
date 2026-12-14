import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useI18n } from '../i18n/context';
import { renderMath, MathRenderResult, preloadMathRenderer } from '../core/mathRender';
import { SuiteModal } from './SuiteModal';

interface EquationModalProps {
  editor: any;
  onClose: () => void;
  initialLatex?: string;
}

interface LatexExample {
  label: string;
  latex: string;
}

const LATEX_EXAMPLES: LatexExample[] = [
  { label: 'Fraction', latex: '\\frac{a}{b}' },
  { label: 'Square root', latex: '\\sqrt{x}' },
  { label: 'Sum', latex: '\\sum_{i=1}^{n} x_i' },
  { label: 'Integral', latex: '\\int_{a}^{b} f(x) \\, dx' },
  { label: 'Greek', latex: '\\alpha, \\beta, \\gamma, \\Delta, \\Sigma' },
  { label: 'Matrix', latex: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}' },
  { label: 'Align', latex: '\\begin{aligned} x &= y + z \\\\ &= w \\end{aligned}' },
];

export const EquationModal: React.FC<EquationModalProps> = ({
  editor,
  onClose,
  initialLatex = '',
}) => {
  const { t } = useI18n();
  const [latex, setLatex] = useState(initialLatex);
  const [result, setResult] = useState<MathRenderResult | null>(null);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'editor' | 'examples'>('editor');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Preload KaTeX on mount
  useEffect(() => {
    const load = async () => {
      await preloadMathRenderer().catch(console.error);
      textareaRef.current?.focus();
    };
    load();
  }, []);

  // Debounced render
  const renderLatex = useCallback(async (latexInput: string) => {
    if (!latexInput.trim()) {
      setResult(null);
      setError(null);
      return;
    }

    setRendering(true);
    setError(null);

    try {
      const res = await renderMath(latexInput, { displayMode: true });
      setResult(res);
      if (res.error) setError(res.error);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Render failed';
      setError(msg);
      setResult(null);
    } finally {
      setRendering(false);
    }
  }, []);

  const handleLatexChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setLatex(value);

    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      renderLatex(value);
    }, 300);
  };

  const handleInsert = () => {
    if (!editor || !result) return;

    // Insert as an image block with the SVG
    const svgDataUrl = `data:image/svg+xml;base64,${btoa(result.svg)}`;

    editor.chain()
      .focus()
      .insertContent({
        type: 'image',
        attrs: {
          src: svgDataUrl,
          alt: latex,
          title: `Equation: ${latex}`,
          width: result.svg.includes('width="') ? undefined : 300,
        },
      })
      .run();

    onClose();
  };

  const handleInsertInline = () => {
    if (!editor || !result) return;

    // Insert as inline image
    const svgDataUrl = `data:image/svg+xml;base64,${btoa(result.svg)}`;

    editor.chain()
      .focus()
      .insertContent({
        type: 'image',
        attrs: {
          src: svgDataUrl,
          alt: latex,
          title: `Equation: ${latex}`,
          width: 120,
        },
      })
      .run();

    onClose();
  };

  const useExample = (ex: typeof LATEX_EXAMPLES[0]) => {
    setLatex(ex.latex);
    setActiveTab('editor');
    textareaRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleInsert();
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <SuiteModal
      title={t('equation.title')}
      titleId="ow-equation-title"
      closeLabel={t('equation.closeLabel')}
      onClose={onClose}
      size="large"
      onKeyDown={handleKeyDown}
    >
      <div className="ow-equation-modal">
        <div className="ow-equation-tabs" role="tablist">
          <button
            role="tab"
            aria-selected={activeTab === 'editor'}
            aria-controls="ow-equation-editor-panel"
            id="ow-equation-editor-tab"
            className={`ow-equation-tab ${activeTab === 'editor' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('editor')}
          >
            {t('equation.editorTab')}
          </button>
          <button
            role="tab"
            aria-selected={activeTab === 'examples'}
            aria-controls="ow-equation-examples-panel"
            id="ow-equation-examples-tab"
            className={`ow-equation-tab ${activeTab === 'examples' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('examples')}
          >
            {t('equation.examplesTab')}
          </button>
        </div>

        <div
          role="tabpanel"
          id="ow-equation-editor-panel"
          aria-labelledby="ow-equation-editor-tab"
          className={activeTab === 'editor' ? '' : 'hidden'}
        >
          <div className="ow-equation-editor">
            <label className="ow-equation-label">
              {t('equation.latexLabel')}
              <textarea
                ref={textareaRef}
                className="ow-equation-textarea"
                value={latex}
                onChange={handleLatexChange}
                placeholder={t('equation.placeholder')}
                rows={8}
                spellCheck={false}
                aria-label={t('equation.latexAria')}
              />
            </label>

            {error && (
              <div className="ow-equation-error" role="alert">
                {t('equation.renderError')}: {error}
              </div>
            )}

            <div className="ow-equation-toolbar">
              <span className="ow-equation-hint">{t('equation.hint')}</span>
              <div className="ow-equation-actions">
                <button
                  type="button"
                  className="ow-btn"
                  onClick={handleInsertInline}
                  disabled={!result || rendering}
                >
                  {t('equation.insertInline')}
                </button>
                <button
                  type="button"
                  className="ow-btn ow-btn-primary"
                  onClick={handleInsert}
                  disabled={!result || rendering}
                >
                  {rendering ? t('equation.rendering') : t('equation.insertBlock')}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div
          role="tabpanel"
          id="ow-equation-examples-panel"
          aria-labelledby="ow-equation-examples-tab"
          className={activeTab === 'examples' ? '' : 'hidden'}
        >
          <div className="ow-equation-examples">
            <p className="ow-equation-examples-intro">{t('equation.examplesIntro')}</p>
            <div className="ow-equation-examples-grid">
              {LATEX_EXAMPLES.map((ex, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="ow-equation-example-card"
                  onClick={() => useExample(ex)}
                >
                  <span className="ow-equation-example-label">{ex.label}</span>
                  <code className="ow-equation-example-code">{ex.latex}</code>
                </button>
              ))}
            </div>
          </div>
        </div>

        {result && (
          <div className="ow-equation-preview" ref={previewRef}>
            <div className="ow-equation-preview-header">
              <span>{t('equation.preview')}</span>
              {rendering && <span className="ow-equation-spinner" aria-label={t('equation.rendering')} />}
            </div>
            <div
              className="ow-equation-preview-content"
              dangerouslySetInnerHTML={{ __html: result.svg }}
            />
            {result.mathml && (
              <details className="ow-equation-mathml">
                <summary>{t('equation.showMathML')}</summary>
                <pre>{result.mathml}</pre>
              </details>
            )}
          </div>
        )}
      </div>
    </SuiteModal>
  );
};