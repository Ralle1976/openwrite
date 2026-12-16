import React, { useState, useMemo } from 'react';
import { BookOpen, ExternalLink, Keyboard, Film, Zap } from 'lucide-react';
import { useI18n } from '../i18n/context';
import { SuiteModal } from './SuiteModal';
import {
  HELP_FEATURES,
  HELP_PAGES,
  HELP_QUICK_START,
  HELP_WALKTHROUGHS,
  featuresOfPage,
} from '../core/helpContent.mjs';
import type { HelpFeature, HelpPage, HelpWalkthrough } from '../core/helpContent.mjs';
import { groupCommandsForShortcuts, type SuiteCommand } from '../core/commands';
import type { ShortcutGroup } from '../core/commands';

interface HelpModalProps {
  onClose: () => void;
  onRestartTour: () => void;
  onOpenShortcuts: () => void;
  onOpenTemplates?: () => void;
  commands: SuiteCommand[];
}

const REPO_DOCS_URL = 'https://github.com/Ralle1976/openwrite/blob/main/docs/wiki/Home.md';
const PRO_GUIDE_URL = 'https://github.com/Ralle1976/openwrite/blob/main/docs/wiki/Pro-Workflows.md';
const GITHUB_WIKI_URL = 'https://github.com/Ralle1976/openwrite/wiki';

type HelpTab = 'quickStart' | 'features' | 'shortcuts' | 'videos';

const tabsConfig: Array<{ id: HelpTab; de: string; en: string; icon: React.ReactNode }> = [
  { id: 'quickStart', de: 'Schnellstart', en: 'Quick start', icon: <Zap size={16} /> },
  { id: 'features', de: 'Funktionen', en: 'Features', icon: <BookOpen size={16} /> },
  { id: 'shortcuts', de: 'Tastenkürzel', en: 'Shortcuts', icon: <Keyboard size={16} /> },
  { id: 'videos', de: 'Videos', en: 'Videos', icon: <Film size={16} /> },
];

/**
 * 4-Tab Help Center Modal:
 * - Quick Start: First steps + links to online docs / offline help
 * - Features: Searchable list of all features with steps, shortcuts, tips
 * - Shortcuts: All keyboard shortcuts grouped by ribbon tab
 * - Videos: Walkthrough films with chapters and captions
 */
export const HelpModal: React.FC<HelpModalProps> = ({
  onClose,
  onRestartTour,
  onOpenShortcuts,
  onOpenTemplates,
  commands,
}) => {
  const { t, tWith, locale } = useI18n();
  const [activeTab, setActiveTab] = useState<HelpTab>('quickStart');
  const [searchQuery, setSearchQuery] = useState('');

  const tabs = useMemo(() => tabsConfig.map((tab) => ({
    id: tab.id,
    label: locale === 'de' ? tab.de : tab.en,
    icon: tab.icon,
  })), [locale]);

  const filteredFeatures = useMemo(() => {
    if (!searchQuery.trim()) return HELP_FEATURES;
    const q = searchQuery.toLowerCase();
    return HELP_FEATURES.filter((f: HelpFeature) => {
      const text = f[locale as 'de' | 'en'];
      return (
        text.title.toLowerCase().includes(q) ||
        text.summary.toLowerCase().includes(q) ||
        text.steps.some((s: string) => s.toLowerCase().includes(q)) ||
        (text.tip?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [searchQuery, locale]);

  const shortcutGroups = useMemo(() => groupCommandsForShortcuts(commands), [commands]);

  const renderTab = () => {
    switch (activeTab) {
      case 'quickStart':
        return (
          <div className="ow-help-tab-content">
            <section className="ow-help-section ow-help-quickstart" aria-labelledby="quickstart-title">
              <h3 id="quickstart-title">{t('help.tab.quickStart')}</h3>
              <ol className="ow-help-steps">
                {HELP_QUICK_START.map((step: { de: string; en: string }, i: number) => (
                  <li key={i}>{step[locale]}</li>
                ))}
              </ol>
            </section>

            <section className="ow-help-section ow-help-online-box" aria-labelledby="online-title">
              <div className="ow-help-online-head">
                <BookOpen size={15} aria-hidden="true" />
                <h3 id="online-title">{t('help.onlineTitle')}</h3>
              </div>
              <p>{t('help.onlineBody')}</p>
              <div className="ow-help-links">
                <a href={REPO_DOCS_URL} target="_blank" rel="noopener noreferrer" className="ow-btn ow-btn-compact">
                  {t('help.linkDocsHome')} <ExternalLink size={12} aria-hidden="true" />
                </a>
                <a href={PRO_GUIDE_URL} target="_blank" rel="noopener noreferrer" className="ow-btn ow-btn-compact">
                  {t('help.linkProGuide')} <ExternalLink size={12} aria-hidden="true" />
                </a>
                <a href={GITHUB_WIKI_URL} target="_blank" rel="noopener noreferrer" className="ow-btn ow-btn-compact">
                  {t('help.linkWiki')} <ExternalLink size={12} aria-hidden="true" />
                </a>
              </div>
            </section>

            <section className="ow-help-section ow-help-offline-box" aria-labelledby="offline-title">
              <h3 id="offline-title">{t('help.offlineTitle')}</h3>
              <p>{t('help.offlineBody')}</p>
              <a href="./hilfe.html" className="ow-btn ow-btn-primary" download>
                {t('help.offlineDownload')}
              </a>
            </section>
          </div>
        );

      case 'features':
        return (
          <div className="ow-help-tab-content">
            <div className="ow-help-search">
              <input
                type="search"
                placeholder={t('help.searchPlaceholder')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label={t('help.searchAriaLabel')}
              />
            </div>
            <div className="ow-help-features-list" role="list">
              {HELP_PAGES.map((page: HelpPage) => {
                const features = featuresOfPage(page.id);
                const filtered = features.filter((f: HelpFeature) =>
                  filteredFeatures.some((ff: HelpFeature) => ff.id === f.id)
                );
                if (filtered.length === 0) return null;
                return (
                  <section key={page.id} className="ow-help-page-section" aria-labelledby={`page-${page.id}-title`}>
                    <h3 id={`page-${page.id}-title`}>{page[locale as 'de' | 'en']}</h3>
                    <p className="ow-help-page-intro">{page.intro[locale as 'de' | 'en']}</p>
                    <ul className="ow-help-feature-cards" role="list">
                      {filtered.map((feature: HelpFeature) => {
                        const text = feature[locale as 'de' | 'en'];
                        return (
                          <li key={feature.id} className="ow-help-feature-card">
                            <h4>{text.title}</h4>
                            <p className="ow-help-where"><strong>{t('help.where')}:</strong> {text.where}</p>
                            <p className="ow-help-summary">{text.summary}</p>
                            <details className="ow-help-details">
                              <summary>{t('help.showSteps')}</summary>
                              <ol className="ow-help-steps">
                                {text.steps.map((step: string, i: number) => (
                                  <li key={i}>{step}</li>
                                ))}
                              </ol>
                              {text.tip && (
                                <p className="ow-help-tip"><strong>{t('help.tip')}:</strong> {text.tip}</p>
                              )}
                              {feature.shortcuts.length > 0 && (
                                <table className="ow-help-shortcuts-table">
                                  <caption className="vh">{text.title}: {t('help.tab.shortcuts')}</caption>
                                  <thead>
                                    <tr>
                                      <th scope="col">{t('help.keys')}</th>
                                      <th scope="col">{t('help.action')}</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {feature.shortcuts.map((s) => (
                                      <tr key={s.command}>
                                        <td><kbd>{s.keys}</kbd></td>
                                        <td>{s[locale as 'de' | 'en']}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              )}
                              <p className="ow-help-wiki-link">
                                <a href={`https://github.com/Ralle1976/openwrite/blob/main/docs/wiki/${page.file}.md#f-${feature.id}`} target="_blank" rel="noopener noreferrer">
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
            </div>
          </div>
        );

      case 'shortcuts':
        return (
          <div className="ow-help-tab-content">
            <div className="ow-help-shortcuts-all" role="list">
              {shortcutGroups.map((group: ShortcutGroup) => (
                <section key={group.title} className="ow-help-shortcut-section" aria-labelledby={`shortcut-${group.title}`}>
                  <h3 id={`shortcut-${group.title}`}>{group.title}</h3>
                  <ul className="ow-shortcut-list">
                    {group.items.map((item) => (
                      <li key={item.id} className="ow-shortcut-row">
                        <span>{item.description}</span>
                        <kbd className="ow-kbd">{item.keys}</kbd>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        );

      case 'videos':
        return (
          <div className="ow-help-tab-content">
            <div className="ow-help-videos" role="list">
              {HELP_WALKTHROUGHS.map((walkthrough: HelpWalkthrough) => {
                const text = walkthrough[locale as 'de' | 'en'];
                const files = {
                  video: `help/videos/${walkthrough.id}.mp4`,
                  poster: `help/videos/${walkthrough.id}.png`,
                  captions: `help/videos/${walkthrough.id}.vtt`,
                };
                const duration = 3 + 4 * walkthrough.steps.length;
                return (
                  <article key={walkthrough.id} className="ow-help-video-card" aria-labelledby={`video-${walkthrough.id}-title`}>
                    <h3 id={`video-${walkthrough.id}-title`}>{text.title}</h3>
                    <p className="ow-help-video-summary">{text.summary}</p>
                    <video
                      controls
                      preload="none"
                      width="1280"
                      height="800"
                      poster={files.poster}
                      aria-label={text.title}
                    >
                      <source src={files.video} type="video/mp4" />
                      <track kind="captions" src={files.captions} srcLang={locale} label={locale === 'de' ? 'Deutsch' : 'English'} default />
                    </video>
                    <p className="ow-help-film-meta">
                      {tWith('help.silentFilm', { seconds: String(duration) })}
                    </p>
                    <details className="ow-help-video-chapters">
                      <summary>{t('help.chapters')}</summary>
                      <ol className="ow-help-steps">
                        {walkthrough.steps.map((step, i: number) => (
                          <li key={i}>{step[locale as 'de' | 'en']}</li>
                        ))}
                      </ol>
                    </details>
                  </article>
                );
              })}
            </div>
          </div>
        );
    }
  };

  return (
    <SuiteModal
      title={t('help.title')}
      titleId="ow-help-title"
      closeLabel={t('help.closeLabel')}
      size="wide"
      onClose={onClose}
      footer={
        <div className="ow-help-footer">
          {onOpenTemplates && (
            <button type="button" className="ow-btn ow-btn-primary" onClick={() => { onClose(); onOpenTemplates(); }}>
              {t('help.openTemplates')}
            </button>
          )}
          <button type="button" className="ow-btn" onClick={onRestartTour}>
            {t('help.restartTour')}
          </button>
          <button type="button" className="ow-btn" onClick={onOpenShortcuts}>
            {t('help.openShortcuts')}
          </button>
        </div>
      }
    >
      <div className="ow-help-center">
        <nav className="ow-help-tabs" role="tablist" aria-label={t('help.tabsLabel')}>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-controls={`panel-${tab.id}`}
              id={`tab-${tab.id}`}
              className={`ow-help-tab ${activeTab === tab.id ? 'is-active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <span className="ow-help-tab-icon" aria-hidden="true">{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          ))}
        </nav>

        <div className="ow-help-tab-panels" role="tabpanel" id={`panel-${activeTab}`} aria-labelledby={`tab-${activeTab}`}>
          {renderTab()}
        </div>
      </div>
    </SuiteModal>
  );
};