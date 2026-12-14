/**
 * English strings of the change review.
 *
 * Kept in its own file so the dictionaries stay inside the file-size budget.
 * The keys become part of the `Dictionary` type through the spread in `en.ts`,
 * so a typo here fails the build gate.
 */
export const enChanges = {
  // Tracked changes
  'changes.panelLabel': 'Tracked changes',
  'changes.title': 'Changes',
  'changes.pending': '{count} open',
  'changes.author': 'Author',
  'changes.authorPlaceholder': 'Your name',
  'changes.empty': 'No open changes.',
  'changes.insertion': 'Inserted',
  'changes.deletion': 'Deleted',
  'changes.paragraph': 'Paragraph break',
  'changes.accept': 'Accept',
  'changes.reject': 'Reject',
  'changes.acceptAll': 'Accept all',
  'changes.rejectAll': 'Reject all',
  'changes.jumpToChange': 'Show the change in the document',
  'changes.trackingOn': 'Tracking changes ON',
  'changes.trackingOff': 'Tracking changes OFF',
  'changes.sidebarAriaLabel': 'Track Changes Review Sidebar',
  'changes.sidebarTitle': 'Track Changes',
  'changes.closeSidebarAriaLabel': 'Close Track Changes sidebar',
  'changes.railAriaLabel': 'Track Changes Review Sidebar',
  'changes.railToggleLabel': 'Review Cards',
  'changes.railToggleTitle': 'Open Track Changes review sidebar',
  'changes.railEmptyHint':
    'Toggle Track Changes above or load the Review Proposal example to record and review edits with author cards.',
} as const;
