import React, { useState, useRef, useEffect } from 'react';
import { useI18n } from '../i18n/context';
import type { TranslationKey } from '../i18n/types';
import { SYMBOLS, SYMBOL_CATEGORIES, type SymbolCategory } from '../core/symbols';
import { SuiteModal } from './SuiteModal';

interface SymbolPickerModalProps {
  editor: any;
  onClose: () => void;
}

const CATEGORY_LABEL_KEYS: Record<SymbolCategory, TranslationKey> = {
  general: 'symbols.categoryGeneral',
  currency: 'symbols.categoryCurrency',
  math: 'symbols.categoryMath',
  greek: 'symbols.categoryGreek',
  arrows: 'symbols.categoryArrows',
  typography: 'symbols.categoryTypography',
};

export const SymbolPickerModal: React.FC<SymbolPickerModalProps> = ({
  editor,
  onClose,
}) => {
  const { t } = useI18n();
  const [activeCategory, setActiveCategory] = useState<SymbolCategory>('general');
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    searchInputRef.current?.focus();
  }, []);

  const trimmedSearch = searchQuery.trim().toLowerCase();
  const filteredSymbols = SYMBOLS.filter((symbol) => {
    if (trimmedSearch) {
      return (
        symbol.name.toLowerCase().includes(trimmedSearch) ||
        symbol.char.toLowerCase().includes(trimmedSearch)
      );
    }
    return symbol.category === activeCategory;
  });

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const delta = e.key === 'ArrowRight' ? 1 : -1;
    const next = SYMBOL_CATEGORIES[(idx + delta + SYMBOL_CATEGORIES.length) % SYMBOL_CATEGORIES.length];
    if (next) setActiveCategory(next.id);
  };

  const insertSymbol = (char: string) => {
    if (!editor) return;
    editor.chain().focus().insertContent(char).run();
    onClose();
  };

  return (
    <SuiteModal
      title={t('symbols.title')}
      titleId="ow-symbol-picker-title"
      closeLabel={t('symbols.closeLabel')}
      onClose={onClose}
      size="medium"
    >
      <div className="ow-symbol-picker">
        <div className="ow-symbol-search">
          <input
            ref={searchInputRef}
            type="search"
            placeholder={t('symbols.searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label={t('symbols.searchAria')}
          />
        </div>

        <div className="ow-symbol-categories" role="tablist" aria-label={t('symbols.categoriesLabel')}>
          {SYMBOL_CATEGORIES.map((cat, idx) => (
            <button
              key={cat.id}
              role="tab"
              aria-selected={activeCategory === cat.id}
              aria-controls={`ow-symbol-panel-${cat.id}`}
              id={`ow-symbol-tab-${cat.id}`}
              className={`ow-symbol-category-tab ${activeCategory === cat.id ? 'is-active' : ''}`}
              onClick={() => setActiveCategory(cat.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
            >
              {t(CATEGORY_LABEL_KEYS[cat.id])}
            </button>
          ))}
        </div>

        <div
          className="ow-symbol-grid"
          role="tabpanel"
          id={`ow-symbol-panel-${activeCategory}`}
          aria-labelledby={`ow-symbol-tab-${activeCategory}`}
        >
          {filteredSymbols.length === 0 ? (
            <p className="ow-symbol-empty">{t('symbols.noResults')}</p>
          ) : (
            filteredSymbols.map((symbol) => (
              <button
                key={symbol.char}
                type="button"
                className="ow-symbol-btn"
                onClick={() => insertSymbol(symbol.char)}
                title={symbol.name}
                aria-label={`${symbol.name} (${symbol.char})`}
              >
                <span className="ow-symbol-char">{symbol.char}</span>
                <span className="ow-symbol-name">{symbol.name}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </SuiteModal>
  );
};