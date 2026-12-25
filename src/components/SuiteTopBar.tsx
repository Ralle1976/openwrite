import React from 'react';
import { PanelLeft } from 'lucide-react';

export interface SuiteTopBarModeOption<TMode extends string = string> {
  id: TMode;
  label: string;
  icon?: React.ReactNode;
}

export interface SuiteTopBarProps<TMode extends string = string> {
  brandMark: React.ReactNode;
  brandName: string;
  title: string;
  onTitleChange: (title: string) => void;
  titlePlaceholder?: string;
  titleAriaLabel?: string;
  showSidebar?: boolean;
  onToggleSidebar?: () => void;
  sidebarToggleTitle?: string;
  sidebarToggleIcon?: React.ReactNode;
  modes?: SuiteTopBarModeOption<TMode>[];
  activeMode?: TMode;
  onModeChange?: (mode: TMode) => void;
  modeGroupAriaLabel?: string;
  trailingActions?: React.ReactNode;
  /** Optional quick status/toggle control rendered alongside the mode switch. */
  primaryAccessory?: React.ReactNode;
  /** Compact language switcher rendered at the far right of the action row. */
  localeSwitcher?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}

/**
 * Shared workbench top bar (`@open-suite/ui` preview) with:
 * - Left region: optional sidebar toggle, app brand mark/name, editable document title
 * - Right region: primary actions slot (`children`), segmented mode switcher, and optional trailing actions
 */
export function SuiteTopBar<TMode extends string = string>({
  brandMark,
  brandName,
  title,
  onTitleChange,
  titlePlaceholder = 'Untitled Document',
  titleAriaLabel = 'Document title',
  showSidebar = false,
  onToggleSidebar,
  sidebarToggleTitle = 'Toggle Sidebar',
  sidebarToggleIcon,
  modes,
  activeMode,
  onModeChange,
  modeGroupAriaLabel = 'View Mode',
  primaryAccessory,
  trailingActions,
  localeSwitcher,
  className = '',
  children,
}: SuiteTopBarProps<TMode>): React.ReactElement {
  return (
    <header className={`ow-topbar ${className}`.trim()}>
      <div className="ow-topbar-left">
        {onToggleSidebar && (
          <button
            type="button"
            className="ow-btn"
            onClick={onToggleSidebar}
            title={sidebarToggleTitle}
            aria-label={sidebarToggleTitle}
            aria-pressed={showSidebar}
          >
            {sidebarToggleIcon ?? <PanelLeft size={14} />}
          </button>
        )}

        <span className="ow-brand">
          <span className="ow-brand-mark">{brandMark}</span>
          <span className="ow-brand-name">{brandName}</span>
        </span>

        {/* The wrapper owns the flexible width so the input can shrink to
            zero and ellipsize instead of pushing the action buttons out. */}
        <div className="ow-title-field">
          <input
            type="text"
            className="ow-title-input"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            aria-label={titleAriaLabel}
            placeholder={titlePlaceholder}
          />
        </div>
      </div>

      <div className="ow-topbar-primary">
        {modes && modes.length > 0 && onModeChange && (
          <div className="ow-segmented" role="group" aria-label={modeGroupAriaLabel}>
            {modes.map((modeOption) => {
              const isActive = activeMode === modeOption.id;
              return (
                <button
                  key={modeOption.id}
                  type="button"
                  className={`ow-segmented-btn ${isActive ? 'is-active' : ''}`}
                  aria-pressed={isActive}
                  aria-label={modeOption.label}
                  title={modeOption.label}
                  onClick={() => onModeChange(modeOption.id)}
                >
                  {modeOption.icon}
                  <span>{modeOption.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {primaryAccessory}

        {localeSwitcher}
      </div>

      <div className="ow-topbar-actions">
        {children}

        {trailingActions}
      </div>
    </header>
  );
}
