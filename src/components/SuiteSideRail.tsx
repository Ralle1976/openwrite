import React from 'react';

export interface SuiteSideRailItem {
  id: string;
  badge?: React.ReactNode;
  label: string;
  level?: number;
}

export interface SuiteSideRailProps {
  title: string;
  ariaLabel?: string;
  items: SuiteSideRailItem[];
  activeId?: string | null;
  onSelect: (id: string, index: number) => void;
  emptyText?: string;
  showCount?: boolean;
  className?: string;
}

/**
 * Shared navigation side rail (`@open-suite/ui` preview) for:
 * - Document headings (OpenWrite)
 * - Pages / bookmarks (OpenPDF Studio)
 * - Worksheets (OpenGrid)
 */
export const SuiteSideRail: React.FC<SuiteSideRailProps> = ({
  title,
  ariaLabel,
  items,
  activeId = null,
  onSelect,
  emptyText = 'No items available.',
  showCount = true,
  className = '',
}) => {
  return (
    <aside className={`ow-outline-rail ${className}`.trim()} aria-label={ariaLabel ?? title}>
      <div className="ow-outline-header">
        <span>{title}</span>
        {showCount && <span className="ow-outline-count">{items.length}</span>}
      </div>
      {items.length === 0 ? (
        <div className="ow-outline-empty">{emptyText}</div>
      ) : (
        <ul className="ow-outline-list">
          {items.map((item, idx) => {
            const isActive = activeId !== null && activeId === item.id;
            const levelClass = item.level !== undefined ? ` level-${item.level}` : '';
            return (
              <li key={item.id}>
                <button
                  type="button"
                  className={`ow-outline-item${levelClass}${isActive ? ' is-active' : ''}`}
                  aria-current={isActive ? 'location' : undefined}
                  onClick={() => onSelect(item.id, idx)}
                  title={item.label}
                >
                  {item.badge !== undefined && (
                    <span className="ow-outline-level">{item.badge}</span>
                  )}
                  <span className="ow-outline-text">{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
};
