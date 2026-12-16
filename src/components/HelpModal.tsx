import React, { useState } from 'react';
import { BookOpen, Film, Keyboard, Zap } from 'lucide-react';
import { useI18n } from '../i18n/context';
import { SuiteModal } from './SuiteModal';
import type { SuiteCommand } from '../core/commands';
import { FeaturesTab } from './helpCenter/FeaturesTab';
import { QuickStartTab } from './helpCenter/QuickStartTab';
import { ShortcutsTab } from './helpCenter/ShortcutsTab';
import { VideosTab } from './helpCenter/VideosTab';
import '../styles/helpCenter.css';
import '../styles/helpCenterFeatures.css';
import '../styles/helpCenterTabs.css';

interface HelpModalProps {
  onClose: () => void;
  onRestartTour: () => void;
  onOpenShortcuts: () => void;
  onOpenTemplates?: () => void;
  commands: SuiteCommand[];
}

type HelpTab = 'quickStart' | 'features' | 'shortcuts' | 'videos';

type TabLabel = 'help.tab.quickStart' | 'help.tab.features' | 'help.tab.shortcuts' | 'help.tab.videos';

const tabsConfig: Array<{ id: HelpTab; label: TabLabel; icon: React.ReactNode }> = [
  { id: 'quickStart', label: 'help.tab.quickStart', icon: <Zap size={16} /> },
  { id: 'features', label: 'help.tab.features', icon: <BookOpen size={16} /> },
  { id: 'shortcuts', label: 'help.tab.shortcuts', icon: <Keyboard size={16} /> },
  { id: 'videos', label: 'help.tab.videos', icon: <Film size={16} /> },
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
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<HelpTab>('quickStart');
  const [searchQuery, setSearchQuery] = useState('');

  const tabs = tabsConfig.map((tab) => ({
    id: tab.id,
    label: t(tab.label),
    icon: tab.icon,
  }));

  // The arrows walk the tabs as the tab pattern asks; a focused tab opens at once.
  const onTabsKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    const current = tabs.findIndex((tab) => tab.id === activeTab);
    const targetOf: Record<string, number> = {
      ArrowRight: (current + 1) % tabs.length,
      ArrowLeft: (current - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    if (!(event.key in targetOf)) return;
    event.preventDefault();
    const next = tabs[targetOf[event.key]];
    setActiveTab(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  };

  const renderTab = () => {
    switch (activeTab) {
      case 'quickStart':
        return <QuickStartTab />;
      case 'features':
        return <FeaturesTab query={searchQuery} onQueryChange={setSearchQuery} />;
      case 'shortcuts':
        return <ShortcutsTab commands={commands} />;
      case 'videos':
        return <VideosTab />;
    }
  };

  return (
    <SuiteModal
      title={t('help.title')}
      titleId="ow-help-title"
      closeLabel={t('help.closeLabel')}
      dialogClassName="ow-modal-help"
      onClose={onClose}
      footer={
        <div className="ow-help-footer">
          {onOpenTemplates && (
            <button
              type="button"
              className="ow-btn ow-btn-primary"
              onClick={() => {
                onClose();
                onOpenTemplates();
              }}
            >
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
        <nav
          className="ow-help-tabs"
          role="tablist"
          aria-label={t('help.tabsLabel')}
          onKeyDown={onTabsKeyDown}
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-controls={`panel-${tab.id}`}
              id={`tab-${tab.id}`}
              className={`ow-help-tab ${activeTab === tab.id ? 'is-active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <span className="ow-help-tab-icon" aria-hidden="true">
                {tab.icon}
              </span>
              <span>{tab.label}</span>
            </button>
          ))}
        </nav>

        <div
          className="ow-help-tab-panels"
          role="tabpanel"
          id={`panel-${activeTab}`}
          aria-labelledby={`tab-${activeTab}`}
          tabIndex={0}
        >
          {renderTab()}
        </div>
      </div>
    </SuiteModal>
  );
};
