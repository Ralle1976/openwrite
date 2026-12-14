import React, { useMemo } from 'react';
import { groupCommandsForShortcuts, type SuiteCommand } from '../core/commands';
import { useI18n } from '../i18n/context';
import { SuiteModal } from './SuiteModal';

interface ShortcutsModalProps {
  commands: SuiteCommand[];
  onClose: () => void;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ commands, onClose }) => {
  const { t } = useI18n();
  const groups = useMemo(() => groupCommandsForShortcuts(commands), [commands]);

  return (
    <SuiteModal
      title={t('shortcuts.title')}
      titleId="ow-shortcuts-title"
      closeLabel={t('shortcuts.closeLabel')}
      size="compact"
      onClose={onClose}
      footer={
        <button type="button" className="ow-btn ow-btn-primary" onClick={onClose}>
          {t('shortcuts.close')}
        </button>
      }
    >
      {groups.map((group) => (
        <section key={group.title} className="ow-shortcut-section">
          <h3 className="ow-shortcut-group-title">{group.title}</h3>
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
    </SuiteModal>
  );
};
