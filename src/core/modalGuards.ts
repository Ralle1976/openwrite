export type ActiveModal =
  | 'palette'
  | 'pageSetup'
  | 'shortcuts'
  | 'templates'
  | 'tour'
  | 'help'
  | 'clearAll'
  | 'merge'
  | 'library'
  | 'compare'
  | 'equation'
  | 'goto'
  | 'symbols'
  | 'signature';

/**
 * Commands that may still run while their own modal is open, so the same shortcut
 * can close the modal again. Everything else is blocked while a modal owns focus,
 * which keeps a second SuiteModal (and its focus trap) from mounting.
 */
const SELF_CLOSING_COMMANDS: Partial<Record<ActiveModal, string>> = {
  palette: 'palette.toggle',
  shortcuts: 'help.shortcuts',
  tour: 'tour.open',
  help: 'help.open',
  goto: 'nav.goTo',
  compare: 'review.compareDocs',
  equation: 'insert.equation',
  symbols: 'insert.symbol',
  signature: 'insert.signature',
};

/** Whether a global command may run while `activeModal` is mounted. */
export function isCommandAllowedWithModal(
  commandId: string,
  activeModal: ActiveModal | null,
): boolean {
  if (!activeModal) return true;
  return SELF_CLOSING_COMMANDS[activeModal] === commandId;
}

/** Toggle a modal, guaranteeing at most one modal is active at any time. */
export function toggleActiveModal(
  current: ActiveModal | null,
  target: ActiveModal,
): ActiveModal | null {
  return current === target ? null : target;
}
