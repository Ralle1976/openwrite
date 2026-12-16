import React from 'react';
import {
  groupCommandsForShortcuts,
  type SuiteCommand,
  type ShortcutGroup,
} from '../../core/commands';

/** The keyboard shortcuts, grouped as the ribbon orders them. */
export const ShortcutsTab: React.FC<{ commands: SuiteCommand[] }> = ({ commands }) => (
  <div className="ow-help-tab-content">
    <div className="ow-help-shortcuts-all" role="list">
      {groupCommandsForShortcuts(commands).map((group: ShortcutGroup, i: number) => (
        <section
          key={group.title}
          className="ow-help-shortcut-section"
          aria-labelledby={`shortcut-group-${i}`}
        >
          <h3 id={`shortcut-group-${i}`} className="ow-shortcut-group-title">
            {group.title}
          </h3>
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
