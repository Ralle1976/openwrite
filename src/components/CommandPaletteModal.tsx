import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Command, Search } from 'lucide-react';
import {
  filterSuiteCommands,
  formatShortcut,
  type SuiteCommand,
} from '../core/commands';
import { useI18n } from '../i18n/context';
import { SuiteModal } from './SuiteModal';

interface CommandPaletteModalProps {
  commands: SuiteCommand[];
  onClose: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  commands,
  onClose,
}) => {
  const { t, tWith } = useI18n();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const filtered = useMemo(
    () => filterSuiteCommands(commands, query),
    [commands, query],
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const activeEl = listRef.current?.querySelector<HTMLElement>(
      `[data-index="${activeIndex}"]`,
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, filtered.length]);

  const executeCommand = (cmd: SuiteCommand | undefined) => {
    if (!cmd) return;
    onClose();
    void cmd.run();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev + 1) % filtered.length);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
      }
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      executeCommand(filtered[activeIndex]);
    }
  };

  return (
    <SuiteModal
      ariaLabel={t('palette.ariaLabel')}
      backdropClassName="ow-palette-backdrop"
      dialogClassName="ow-command-palette"
      initialFocusRef={inputRef}
      onClose={onClose}
      onKeyDown={handleKeyDown}
    >
      <div className="ow-palette-search">
        <Search size={15} className="ow-palette-search-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          className="ow-palette-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('palette.placeholder')}
          aria-label={t('palette.filterAriaLabel')}
          aria-autocomplete="list"
          aria-controls="ow-palette-listbox"
        />
        <kbd className="ow-kbd">Esc</kbd>
      </div>

      <ul
        ref={listRef}
        id="ow-palette-listbox"
        className="ow-palette-list"
        role="listbox"
        aria-label={t('palette.listAriaLabel')}
      >
        {filtered.length === 0 ? (
          <li className="ow-palette-empty">{tWith('palette.empty', { query })}</li>
        ) : (
          filtered.map((cmd, idx) => {
            const isActive = idx === activeIndex;
            const shortcutText = cmd.shortcut
              ? formatShortcut(cmd.shortcut, cmd.shortcutAliases)
              : null;
            return (
              <li
                key={cmd.id}
                data-index={idx}
                role="option"
                aria-selected={isActive}
                className={`ow-palette-item ${isActive ? 'is-active' : ''}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  executeCommand(cmd);
                }}
              >
                <div className="ow-palette-item-main">
                  <span className="ow-palette-group">{cmd.group}</span>
                  <span className="ow-palette-label">{cmd.label}</span>
                </div>
                {shortcutText && <kbd className="ow-kbd">{shortcutText}</kbd>}
              </li>
            );
          })
        )}
      </ul>

      <div className="ow-palette-footer">
        <span className="ow-palette-hint">
          <Command size={12} aria-hidden="true" />
          <span>
            <strong>↑↓</strong> {t('palette.hintNavigate')} · <strong>Enter</strong>{' '}
            {t('palette.hintExecute')} · <strong>Esc</strong> {t('palette.hintClose')}
          </span>
        </span>
        <span className="ow-palette-count">
          {filtered.length === 1
            ? tWith('palette.countOne', { count: filtered.length })
            : tWith('palette.countMany', { count: filtered.length })}
        </span>
      </div>
    </SuiteModal>
  );
};
