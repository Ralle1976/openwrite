import { Component, type ReactNode } from 'react';
import { useI18n } from '../i18n/context';

/**
 * The shell stays up when a lazily loaded part fails: the boundary catches
 * what a dynamic import or its render throws and names it, so a broken chunk
 * shows a readable notice instead of a blank page. The reload button brings
 * the part back — the document itself never sat in the failed code.
 */
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: unknown }
> {
  state: { error: unknown } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidCatch(error: unknown) {
    console.error('A part of the app failed:', error);
  }

  render() {
    if (this.state.error) {
      return <BoundaryNotice onReload={() => window.location.reload()} />;
    }
    return this.props.children;
  }
}

function BoundaryNotice({ onReload }: { onReload: () => void }) {
  const { t } = useI18n();
  return (
    <div className="ow-boundary" role="alert">
      <h2>{t('boundary.title')}</h2>
      <p>{t('boundary.notice')}</p>
      <button type="button" className="ow-btn" onClick={onReload}>
        {t('boundary.reload')}
      </button>
    </div>
  );
}
