export interface SuiteCommand {
  id: string;
  label: string;
  group: string;
  shortcut?: string;
  shortcutAliases?: string[];
  /**
   * When true, the shortcut is shown in the UI (ShortcutsModal / Palette)
   * but not intercepted by the global window keydown dispatcher
   * (e.g. TipTap-native shortcuts like Mod+B or Mod+Z).
   */
  passiveShortcut?: boolean;
  /** Additional search terms for the Ctrl+K Command Palette. */
  keywords?: string[];
  /** Context guard for global keybinding execution. */
  when?: () => boolean;
  /** Whether to include in the Command Palette (default: true). */
  showInPalette?: boolean;
  /** Whether to include in the Shortcuts modal when a shortcut is defined (default: true). */
  showInShortcuts?: boolean;
  run: () => unknown | Promise<unknown>;
}

export interface ParsedShortcut {
  mod: boolean;
  shift: boolean;
  alt: boolean;
  key: string;
}

export interface KeyEventLike {
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  key: string;
  code?: string;
  getModifierState?: (key: string) => boolean;
}

export interface ShortcutGroup {
  title: string;
  items: {
    id: string;
    keys: string;
    description: string;
  }[];
}

/** Parse a declarative shortcut string like "Mod+Shift+P" or "F1". */
export function parseShortcut(shortcut: string): ParsedShortcut {
  const parts = shortcut
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean);

  let mod = false;
  let shift = false;
  let alt = false;
  let key = '';

  for (const part of parts) {
    const lower = part.toLowerCase();
    if (lower === 'mod' || lower === 'ctrl' || lower === 'cmd') {
      mod = true;
    } else if (lower === 'shift') {
      shift = true;
    } else if (lower === 'alt' || lower === 'option') {
      alt = true;
    } else {
      key = lower;
    }
  }

  return { mod, shift, alt, key };
}

function formatSingleShortcut(shortcut: string): string {
  const parsed = parseShortcut(shortcut);
  const tokens: string[] = [];
  if (parsed.mod) tokens.push('Ctrl');
  if (parsed.alt) tokens.push('Alt');
  if (parsed.shift) tokens.push('Shift');

  const keyLabel =
    parsed.key === 'escape'
      ? 'Esc'
      : parsed.key.length === 1
        ? parsed.key.toUpperCase()
        : parsed.key.replace(/^f(\d+)$/i, 'F$1');

  if (keyLabel) {
    tokens.push(keyLabel);
  }
  return tokens.join(' + ');
}

/**
 * Format a shortcut (and optional aliases) into a human-readable key label.
 * A middle dot parts the alternatives: it reads the same in every language.
 */
export function formatShortcut(shortcut: string, aliases?: string[]): string {
  const all = [shortcut, ...(aliases ?? [])].map(formatSingleShortcut).filter(Boolean);
  return all.join(' · ');
}

/** Check whether a keyboard event matches a declarative shortcut string. */
export function matchesShortcutEvent(event: KeyEventLike, shortcut: string): boolean {
  const parsed = parseShortcut(shortcut);
  if (!parsed.key) return false;

  // On German / European QWERTZ layouts AltGr reports Ctrl+Alt+AltGraph for
  // characters like {, }, [, ], @, €. Never intercept AltGraph typing as a shortcut.
  if (typeof event.getModifierState === 'function' && event.getModifierState('AltGraph')) {
    return false;
  }

  const eventMod = event.ctrlKey || event.metaKey;
  if (eventMod !== parsed.mod) return false;
  // A symbol carries the Shift of the keyboard layout inside its character: on
  // a German keyboard "/" sits on Shift+7, so the flag is set although the
  // shortcut names no Shift.
  const symbol = parsed.key.length === 1 && !/[a-z0-9]/.test(parsed.key) && !parsed.shift;
  if (!symbol && event.shiftKey !== parsed.shift) return false;
  if (event.altKey !== parsed.alt) return false;

  if (event.key.toLowerCase() === parsed.key) return true;
  if (parsed.mod && parsed.alt && /^[0-9]$/.test(parsed.key) && event.code === `Digit${parsed.key}`) {
    return true;
  }
  return false;
}

/**
 * Match and execute the first active, non-passive SuiteCommand for a KeyboardEvent.
 * Returns the executed command, or null if none matched.
 */
export function dispatchSuiteCommand(
  event: KeyboardEvent,
  commands: SuiteCommand[],
): SuiteCommand | null {
  for (const cmd of commands) {
    if (cmd.passiveShortcut) continue;
    const candidates = [cmd.shortcut, ...(cmd.shortcutAliases ?? [])].filter(
      (s): s is string => Boolean(s),
    );
    if (candidates.length === 0) continue;

    const matched = candidates.some((s) => matchesShortcutEvent(event, s));
    if (!matched) continue;

    if (cmd.when && !cmd.when()) continue;

    event.preventDefault();
    void cmd.run();
    return cmd;
  }

  return null;
}

/**
 * Filter commands for the Ctrl+K Command Palette using multi-term case-insensitive matching
 * across label, group, id, keywords, and formatted shortcut.
 */
export function filterSuiteCommands(commands: SuiteCommand[], query: string): SuiteCommand[] {
  const paletteCommands = commands.filter((cmd) => cmd.showInPalette !== false);
  const terms = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  if (terms.length === 0) {
    return paletteCommands;
  }

  return paletteCommands.filter((cmd) => {
    const haystack = [
      cmd.label,
      cmd.group,
      cmd.id,
      ...(cmd.keywords ?? []),
      cmd.shortcut ? formatShortcut(cmd.shortcut, cmd.shortcutAliases) : '',
    ]
      .join(' ')
      .toLowerCase();

    return terms.every((term) => haystack.includes(term));
  });
}

/** Build grouped shortcut sections for the ShortcutsModal directly from SuiteCommand[]. */
export function groupCommandsForShortcuts(commands: SuiteCommand[]): ShortcutGroup[] {
  const groups = new Map<string, ShortcutGroup['items']>();

  for (const cmd of commands) {
    if (cmd.showInShortcuts === false || !cmd.shortcut) continue;
    const keys = formatShortcut(cmd.shortcut, cmd.shortcutAliases);
    const list = groups.get(cmd.group) ?? [];
    // Two bars that close with the same key read as one line: `Escape` is listed once.
    if (list.some((item) => item.keys === keys && item.description === cmd.label)) continue;
    list.push({
      id: cmd.id,
      keys,
      description: cmd.label,
    });
    groups.set(cmd.group, list);
  }

  return Array.from(groups.entries()).map(([title, items]) => ({
    title,
    items,
  }));
}
