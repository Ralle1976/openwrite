import { describe, expect, it } from 'vitest';
import {
  isCommandAllowedWithModal,
  toggleActiveModal,
  type ActiveModal,
} from '../src/core/modalGuards';

/**
 * What the suite promises of every modal of the slot: the one command that may
 * still run while it is open — the shortcut that closes it — or none. A modal
 * that joins `ActiveModal` without a line here fails the type check.
 */
const SELF_CLOSING: Record<ActiveModal, string | null> = {
  palette: 'palette.toggle',
  shortcuts: 'help.shortcuts',
  tour: 'tour.open',
  help: 'help.open',
  pageSetup: null,
  templates: null,
  clearAll: null,
  // The source modal closes over its dialog; the command that opened it stays blocked behind it.
  merge: null,
  // The library keeps no shortcut of its own: Escape and the backdrop close it.
  library: null,
  compare: null,
  equation: null,
  goto: null,
  symbols: null,
  signature: null,
};

const ALL_MODALS = Object.keys(SELF_CLOSING) as ActiveModal[];

describe('Modal exclusivity guards', () => {
  it('allows every command when no modal is open', () => {
    expect(isCommandAllowedWithModal('find.open', null)).toBe(true);
    expect(isCommandAllowedWithModal('file.print', null)).toBe(true);
    expect(isCommandAllowedWithModal('help.shortcuts', null)).toBe(true);
    expect(isCommandAllowedWithModal('file.mailMerge', null)).toBe(true);
  });

  it('blocks competing commands while any modal owns focus', () => {
    for (const modal of ALL_MODALS) {
      expect(isCommandAllowedWithModal('find.open', modal), modal).toBe(false);
      expect(isCommandAllowedWithModal('find.replace', modal), modal).toBe(false);
      expect(isCommandAllowedWithModal('file.saveSnapshot', modal), modal).toBe(false);
      expect(isCommandAllowedWithModal('file.print', modal), modal).toBe(false);
      expect(isCommandAllowedWithModal('file.newFromTemplate', modal), modal).toBe(false);
      expect(isCommandAllowedWithModal('file.pageSetup', modal), modal).toBe(false);
      expect(isCommandAllowedWithModal('file.mailMerge', modal), modal).toBe(false);
    }
  });

  it('keeps only the self-closing shortcut of the active modal available', () => {
    const shortcuts = ['palette.toggle', 'help.shortcuts', 'tour.open', 'help.open'];
    for (const [modal, own] of Object.entries(SELF_CLOSING) as [ActiveModal, string | null][]) {
      for (const shortcut of shortcuts) {
        expect(isCommandAllowedWithModal(shortcut, modal), `${modal}: ${shortcut}`).toBe(shortcut === own);
      }
    }
  });

  it('toggles a modal slot so two SuiteModals can never be active', () => {
    expect(toggleActiveModal(null, 'pageSetup')).toBe('pageSetup');
    expect(toggleActiveModal('pageSetup', 'pageSetup')).toBeNull();
    expect(toggleActiveModal('pageSetup', 'shortcuts')).toBe('shortcuts');
    expect(toggleActiveModal('palette', 'merge')).toBe('merge');
  });
});
