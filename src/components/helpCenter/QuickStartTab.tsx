import React from 'react';
import { BookOpen, Download, ExternalLink } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import {
  HELP_GITHUB_WIKI_URL,
  HELP_HOME_URL,
  HELP_PRO_GUIDE_URL,
  HELP_QUICK_START,
} from '../../core/helpContent.mjs';
import { Rich } from './Rich';

/** The first steps, and where the rest of the help lives: offline and online. */
export const QuickStartTab: React.FC = () => {
  const { t, locale } = useI18n();
  const lang = locale as 'de' | 'en';
  const external = { target: '_blank', rel: 'noopener noreferrer' } as const;

  return (
    <div className="ow-help-tab-content ow-help-quickstart">
      <section className="ow-help-quickstart-steps" aria-labelledby="quickstart-title">
        {/* The selected tab already names the steps; the heading is for readers of the page. */}
        <h3 id="quickstart-title" className="vh">
          {t('help.tab.quickStart')}
        </h3>
        <ol className="ow-help-steps">
          {HELP_QUICK_START.map((step: { de: string; en: string }, i: number) => (
            <li key={i}>
              <Rich text={step[lang]} />
            </li>
          ))}
        </ol>
      </section>

      {/* The offline help comes first: it is complete on its own, and on a phone it is still on the first screen. */}
      <section className="ow-help-box ow-help-offline-box" aria-labelledby="offline-title">
        <div className="ow-help-box-head">
          <Download size={15} aria-hidden="true" />
          <h3 id="offline-title">{t('help.offlineTitle')}</h3>
        </div>
        <p>
          <Rich text={t('help.offlineBody')} />
        </p>
        <a
          href={`./${locale === 'de' ? 'hilfe' : 'help'}.html`}
          className="ow-btn ow-btn-primary"
          download
        >
          {t('help.offlineDownload')}
        </a>
      </section>

      <section className="ow-help-box ow-help-online-box" aria-labelledby="online-title">
        <div className="ow-help-box-head">
          <BookOpen size={15} aria-hidden="true" />
          <h3 id="online-title">{t('help.onlineTitle')}</h3>
        </div>
        <p>
          <Rich text={t('help.onlineBody')} />
        </p>
        <div className="ow-help-links">
          <a href={HELP_HOME_URL} {...external} className="ow-btn ow-btn-compact">
            {t('help.linkDocsHome')} <ExternalLink size={12} aria-hidden="true" />
          </a>
          <a href={HELP_PRO_GUIDE_URL} {...external} className="ow-btn ow-btn-compact">
            {t('help.linkProGuide')} <ExternalLink size={12} aria-hidden="true" />
          </a>
          <a href={HELP_GITHUB_WIKI_URL} {...external} className="ow-btn ow-btn-compact">
            {t('help.linkWiki')} <ExternalLink size={12} aria-hidden="true" />
          </a>
        </div>
      </section>
    </div>
  );
};
