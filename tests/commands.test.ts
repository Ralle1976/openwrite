import { describe, expect, it, vi } from 'vitest';
import {
  dispatchSuiteCommand,
  filterSuiteCommands,
  formatShortcut,
  groupCommandsForShortcuts,
  matchesShortcutEvent,
  parseShortcut,
  type SuiteCommand,
} from '../src/core/commands';

describe('SuiteCommand registry & Command Palette helpers', () => {
  it('parses and formats declarative shortcuts including aliases', () => {
    expect(parseShortcut('Mod+Shift+P')).toEqual({
      mod: true,
      shift: true,
      alt: false,
      key: 'p',
    });
    expect(formatShortcut('Mod+Shift+P')).toBe('Ctrl + Shift + P');
    expect(formatShortcut('Mod+/', ['F1'])).toBe('Ctrl + / or F1');
    expect(formatShortcut('Escape')).toBe('Esc');
  });

  it('matches keyboard events strictly against modifiers and key', () => {
    expect(
      matchesShortcutEvent(
        { ctrlKey: true, metaKey: false, shiftKey: true, altKey: false, key: 'P' },
        'Mod+Shift+P',
      ),
    ).toBe(true);

    expect(
      matchesShortcutEvent(
        { ctrlKey: true, metaKey: false, shiftKey: false, altKey: false, key: 'p' },
        'Mod+Shift+P',
      ),
    ).toBe(false);

    expect(
      matchesShortcutEvent(
        { ctrlKey: false, metaKey: true, shiftKey: false, altKey: true, key: 'o' },
        'Mod+Alt+O',
      ),
    ).toBe(true);
  });

  it('matches a symbol shortcut on a layout that needs Shift to type the symbol', () => {
    // On a German keyboard "/" sits on Shift+7: the event carries the flag,
    // although the shortcut names no Shift.
    expect(
      matchesShortcutEvent(
        { ctrlKey: true, metaKey: false, shiftKey: true, altKey: false, key: '/' },
        'Mod+/',
      ),
    ).toBe(true);

    // Another symbol is still another key: on a US keyboard Shift+/ types "?".
    expect(
      matchesShortcutEvent(
        { ctrlKey: true, metaKey: false, shiftKey: true, altKey: false, key: '?' },
        'Mod+/',
      ),
    ).toBe(false);

    // For a letter the flag keeps its meaning.
    expect(
      matchesShortcutEvent(
        { ctrlKey: true, metaKey: false, shiftKey: true, altKey: false, key: 'P' },
        'Mod+P',
      ),
    ).toBe(false);
  });

  it('ignores German QWERTZ AltGraph character inputs and matches DigitN fallback for Ctrl+Alt+1..3', () => {
    expect(
      matchesShortcutEvent(
        {
          ctrlKey: true,
          metaKey: false,
          shiftKey: false,
          altKey: true,
          key: '²',
          code: 'Digit2',
          getModifierState: (mod) => mod === 'AltGraph',
        },
        'Mod+Alt+2',
      ),
    ).toBe(false);

    expect(
      matchesShortcutEvent(
        {
          ctrlKey: true,
          metaKey: false,
          shiftKey: false,
          altKey: true,
          key: '¡',
          code: 'Digit1',
          getModifierState: () => false,
        },
        'Mod+Alt+1',
      ),
    ).toBe(true);
  });

  it('dispatches non-passive commands respecting when() guards and skips passive shortcuts', () => {
    const runPreview = vi.fn();
    const runBold = vi.fn();
    const runBlocked = vi.fn();

    const commands: SuiteCommand[] = [
      {
        id: 'format.bold',
        label: 'Bold text',
        group: 'Editing & Formatting',
        shortcut: 'Mod+B',
        passiveShortcut: true,
        run: runBold,
      },
      {
        id: 'modal.blocked',
        label: 'Blocked command',
        group: 'Document & Navigation',
        shortcut: 'Mod+K',
        when: () => false,
        run: runBlocked,
      },
      {
        id: 'view.preview',
        label: 'Toggle Paged Preview',
        group: 'Document & Navigation',
        shortcut: 'Mod+Shift+P',
        run: runPreview,
      },
    ];

    const boldEvent = {
      ctrlKey: true,
      metaKey: false,
      shiftKey: false,
      altKey: false,
      key: 'b',
      preventDefault: vi.fn(),
    } as unknown as KeyboardEvent;
    expect(dispatchSuiteCommand(boldEvent, commands)).toBeNull();
    expect(runBold).not.toHaveBeenCalled();

    const blockedEvent = {
      ctrlKey: true,
      metaKey: false,
      shiftKey: false,
      altKey: false,
      key: 'k',
      preventDefault: vi.fn(),
    } as unknown as KeyboardEvent;
    expect(dispatchSuiteCommand(blockedEvent, commands)).toBeNull();
    expect(runBlocked).not.toHaveBeenCalled();

    const previewEvent = {
      ctrlKey: true,
      metaKey: false,
      shiftKey: true,
      altKey: false,
      key: 'P',
      preventDefault: vi.fn(),
    } as unknown as KeyboardEvent;
    const matched = dispatchSuiteCommand(previewEvent, commands);
    expect(matched?.id).toBe('view.preview');
    expect(previewEvent.preventDefault).toHaveBeenCalledTimes(1);
    expect(runPreview).toHaveBeenCalledTimes(1);
  });

  it('filters Command Palette entries by multi-term query across label, group, keywords, and shortcut', () => {
    const commands: SuiteCommand[] = [
      {
        id: 'palette.toggle',
        label: 'Open Command Palette',
        group: 'Document & Navigation',
        shortcut: 'Mod+K',
        showInPalette: false,
        run: () => {},
      },
      {
        id: 'file.exportDocx',
        label: 'Export Word Document (.docx)',
        group: 'Export & File',
        keywords: ['export', 'docx', 'word'],
        run: () => {},
      },
      {
        id: 'file.exportOdt',
        label: 'Export OpenDocument Text (.odt)',
        group: 'Export & File',
        keywords: ['export', 'odt', 'libreoffice'],
        run: () => {},
      },
      {
        id: 'file.pageSetup',
        label: 'Page Setup (Paper, Margins, Header & Footer)',
        group: 'Export & File',
        keywords: ['a4', 'letter', 'margins'],
        run: () => {},
      },
    ];

    expect(filterSuiteCommands(commands, '').map((c) => c.id)).toEqual([
      'file.exportDocx',
      'file.exportOdt',
      'file.pageSetup',
    ]);

    expect(filterSuiteCommands(commands, 'export word').map((c) => c.id)).toEqual([
      'file.exportDocx',
    ]);

    expect(filterSuiteCommands(commands, 'libreoffice odt').map((c) => c.id)).toEqual([
      'file.exportOdt',
    ]);

    expect(filterSuiteCommands(commands, 'margins a4').map((c) => c.id)).toEqual([
      'file.pageSetup',
    ]);
  });

  it('groups commands with shortcuts for ShortcutsModal without duplicating data', () => {
    const commands: SuiteCommand[] = [
      {
        id: 'find.open',
        label: 'Find in document',
        group: 'Document & Navigation',
        shortcut: 'Mod+F',
        run: () => {},
      },
      {
        id: 'file.exportDocx',
        label: 'Export Word Document (.docx)',
        group: 'Export & File',
        run: () => {},
      },
      {
        id: 'format.bold',
        label: 'Bold text',
        group: 'Editing & Formatting',
        shortcut: 'Mod+B',
        passiveShortcut: true,
        run: () => {},
      },
    ];

    expect(groupCommandsForShortcuts(commands)).toEqual([
      {
        title: 'Document & Navigation',
        items: [{ id: 'find.open', keys: 'Ctrl + F', description: 'Find in document' }],
      },
      {
        title: 'Editing & Formatting',
        items: [{ id: 'format.bold', keys: 'Ctrl + B', description: 'Bold text' }],
      },
    ]);
  });

  it('lists a key with the same description once, however many bars it closes', () => {
    const close = (id: string): SuiteCommand => ({
      id,
      label: 'Close active dialog or search bar',
      group: 'Document & Navigation',
      shortcut: 'Escape',
      run: () => {},
    });

    const [group] = groupCommandsForShortcuts([close('find.close'), close('merge.close')]);

    expect(group.items.map((item) => item.id)).toEqual(['find.close']);
  });
});
