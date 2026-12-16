import React from 'react';
import { Search, X } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import { HELP_FEATURES, HELP_PAGES, featuresOfPage, wikiUrl } from '../../core/helpContent.mjs';
import type { HelpFeature, HelpPage } from '../../core/helpContent.mjs';
import { Rich } from './Rich';

interface FeaturesTabProps {
  query: string;
  onQueryChange: (query: string) => void;
}

/** Every feature of the reference, grouped by its page and narrowed by the search. */
export const FeaturesTab: React.FC<FeaturesTabProps> = ({ query, onQueryChange }) => {
  const { t, locale } = useI18n();
  const lang = locale as 'de' | 'en';

  const filteredFeatures = HELP_FEATURES.filter((feature: HelpFeature) => {
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    const text = feature[lang];
    return (
      text.title.toLowerCase().includes(needle) ||
      text.summary.toLowerCase().includes(needle) ||
      text.steps.some((step: string) => step.toLowerCase().includes(needle)) ||
      (text.tip?.toLowerCase().includes(needle) ?? false)
    );
  });

  return (
    <div className="ow-help-tab-content">
      <div className="ow-help-search">
        <Search size={14} aria-hidden="true" />
        <input
          type="search"
          placeholder={t('help.searchPlaceholder')}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          aria-label={t('help.searchAriaLabel')}
        />
        {query !== '' && (
          <button
            type="button"
            className="ow-help-search-clear"
            aria-label={t('help.clearSearch')}
            onClick={() => onQueryChange('')}
          >
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="ow-help-features-list" role="list">
        {HELP_PAGES.map((page: HelpPage) => {
          const filtered = featuresOfPage(page.id).filter((feature: HelpFeature) =>
            filteredFeatures.some((match) => match.id === feature.id),
          );
          if (filtered.length === 0) return null;
          return (
            <section
              key={page.id}
              className="ow-help-page-section"
              aria-labelledby={`page-${page.id}-title`}
            >
              <h3 id={`page-${page.id}-title`}>{page[lang]}</h3>
              <p className="ow-help-page-intro">{page.intro[lang]}</p>
              <ul className="ow-help-feature-cards" role="list">
                {filtered.map((feature: HelpFeature) => {
                  const text = feature[lang];
                  return (
                    <li key={feature.id} className="ow-help-feature-card">
                      <h4>{text.title}</h4>
                      <p className="ow-help-where">
                        <strong>{t('help.where')}:</strong> <Rich text={text.where} />
                      </p>
                      <p className="ow-help-summary">
                        <Rich text={text.summary} />
                      </p>
                      <details className="ow-help-details">
                        <summary>{t('help.showSteps')}</summary>
                        <ol className="ow-help-steps">
                          {text.steps.map((step: string, i: number) => (
                            <li key={i}>
                              <Rich text={step} />
                            </li>
                          ))}
                        </ol>
                        {text.tip && (
                          <p className="ow-help-tip">
                            <strong>{t('help.tip')}:</strong> <Rich text={text.tip} />
                          </p>
                        )}
                        {feature.shortcuts.length > 0 && (
                          <table className="ow-help-shortcuts-table">
                            <caption className="vh">
                              {text.title}: {t('help.tab.shortcuts')}
                            </caption>
                            <thead>
                              <tr>
                                <th scope="col">{t('help.keys')}</th>
                                <th scope="col">{t('help.action')}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {feature.shortcuts.map((shortcut) => (
                                <tr key={shortcut.command}>
                                  <td>
                                    <kbd>{shortcut.keys}</kbd>
                                  </td>
                                  <td>{shortcut[lang]}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                        <p className="ow-help-wiki-link">
                          <a
                            href={wikiUrl(page.id, feature.id)}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {t('help.inWiki')}
                          </a>
                        </p>
                      </details>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
        {filteredFeatures.length === 0 && <p className="ow-help-empty">{t('help.noResults')}</p>}
      </div>
    </div>
  );
};
