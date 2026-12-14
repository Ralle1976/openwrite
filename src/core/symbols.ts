/**
 * Special Characters / Symbols Picker data.
 *
 * Static Unicode map organized by category for the SymbolPickerModal.
 * All characters are plain Unicode - no dependencies.
 */

export interface SymbolEntry {
  char: string;
  name: string;
  category: 'general' | 'math' | 'greek' | 'currency' | 'arrows' | 'typography';
}

export const SYMBOLS: SymbolEntry[] = [
  // General symbols
  { char: '©', name: 'Copyright', category: 'general' },
  { char: '®', name: 'Registered trademark', category: 'general' },
  { char: '™', name: 'Trademark', category: 'general' },
  { char: '§', name: 'Section sign', category: 'general' },
  { char: '¶', name: 'Pilcrow (paragraph)', category: 'general' },
  { char: '†', name: 'Dagger', category: 'general' },
  { char: '‡', name: 'Double dagger', category: 'general' },
  { char: '•', name: 'Bullet', category: 'general' },
  { char: '…', name: 'Ellipsis', category: 'general' },
  { char: '¤', name: 'Currency sign', category: 'general' },
  { char: '№', name: 'Numero sign', category: 'general' },
  { char: '℗', name: 'Sound recording copyright', category: 'general' },
  { char: '℠', name: 'Service mark', category: 'general' },
  { char: 'ℹ', name: 'Information', category: 'general' },
  { char: '⚠', name: 'Warning', category: 'general' },
  { char: '✓', name: 'Check mark', category: 'general' },
  { char: '✗', name: 'Cross mark', category: 'general' },
  { char: '☐', name: 'Ballot box', category: 'general' },
  { char: '☑', name: 'Ballot box with check', category: 'general' },

  // Currency
  { char: '€', name: 'Euro', category: 'currency' },
  { char: '£', name: 'Pound', category: 'currency' },
  { char: '$', name: 'Dollar', category: 'currency' },
  { char: '¥', name: 'Yen', category: 'currency' },
  { char: '₹', name: 'Indian Rupee', category: 'currency' },
  { char: '₽', name: 'Russian Ruble', category: 'currency' },
  { char: '₩', name: 'Korean Won', category: 'currency' },
  { char: '₪', name: 'Israeli Shekel', category: 'currency' },
  { char: '₫', name: 'Vietnamese Dong', category: 'currency' },
  { char: '₦', name: 'Nigerian Naira', category: 'currency' },
  { char: '₵', name: 'Ghanaian Cedi', category: 'currency' },
  { char: '₸', name: 'Kazakhstani Tenge', category: 'currency' },

  // Math symbols
  { char: '±', name: 'Plus-minus', category: 'math' },
  { char: '×', name: 'Multiplication', category: 'math' },
  { char: '÷', name: 'Division', category: 'math' },
  { char: '≠', name: 'Not equal', category: 'math' },
  { char: '≈', name: 'Approximately equal', category: 'math' },
  { char: '≤', name: 'Less than or equal', category: 'math' },
  { char: '≥', name: 'Greater than or equal', category: 'math' },
  { char: '∞', name: 'Infinity', category: 'math' },
  { char: '∑', name: 'Summation', category: 'math' },
  { char: '∏', name: 'Product', category: 'math' },
  { char: '√', name: 'Square root', category: 'math' },
  { char: '∫', name: 'Integral', category: 'math' },
  { char: '∂', name: 'Partial derivative', category: 'math' },
  { char: '∆', name: 'Delta', category: 'math' },
  { char: '∈', name: 'Element of', category: 'math' },
  { char: '∉', name: 'Not element of', category: 'math' },
  { char: '⊂', name: 'Subset', category: 'math' },
  { char: '⊃', name: 'Superset', category: 'math' },
  { char: '∪', name: 'Union', category: 'math' },
  { char: '∩', name: 'Intersection', category: 'math' },
  { char: '∠', name: 'Angle', category: 'math' },
  { char: '°', name: 'Degree', category: 'math' },
  { char: 'π', name: 'Pi', category: 'math' },
  { char: '∴', name: 'Therefore', category: 'math' },
  { char: '∵', name: 'Because', category: 'math' },

  // Greek letters
  { char: 'α', name: 'Alpha', category: 'greek' },
  { char: 'β', name: 'Beta', category: 'greek' },
  { char: 'γ', name: 'Gamma', category: 'greek' },
  { char: 'δ', name: 'Delta', category: 'greek' },
  { char: 'ε', name: 'Epsilon', category: 'greek' },
  { char: 'ζ', name: 'Zeta', category: 'greek' },
  { char: 'η', name: 'Eta', category: 'greek' },
  { char: 'θ', name: 'Theta', category: 'greek' },
  { char: 'ι', name: 'Iota', category: 'greek' },
  { char: 'κ', name: 'Kappa', category: 'greek' },
  { char: 'λ', name: 'Lambda', category: 'greek' },
  { char: 'μ', name: 'Mu', category: 'greek' },
  { char: 'ν', name: 'Nu', category: 'greek' },
  { char: 'ξ', name: 'Xi', category: 'greek' },
  { char: 'ο', name: 'Omicron', category: 'greek' },
  { char: 'π', name: 'Pi', category: 'greek' },
  { char: 'ρ', name: 'Rho', category: 'greek' },
  { char: 'σ', name: 'Sigma', category: 'greek' },
  { char: 'τ', name: 'Tau', category: 'greek' },
  { char: 'υ', name: 'Upsilon', category: 'greek' },
  { char: 'φ', name: 'Phi', category: 'greek' },
  { char: 'χ', name: 'Chi', category: 'greek' },
  { char: 'ψ', name: 'Psi', category: 'greek' },
  { char: 'ω', name: 'Omega', category: 'greek' },
  { char: 'Α', name: 'Alpha (upper)', category: 'greek' },
  { char: 'Β', name: 'Beta (upper)', category: 'greek' },
  { char: 'Γ', name: 'Gamma (upper)', category: 'greek' },
  { char: 'Δ', name: 'Delta (upper)', category: 'greek' },
  { char: 'Ε', name: 'Epsilon (upper)', category: 'greek' },
  { char: 'Ζ', name: 'Zeta (upper)', category: 'greek' },
  { char: 'Η', name: 'Eta (upper)', category: 'greek' },
  { char: 'Θ', name: 'Theta (upper)', category: 'greek' },
  { char: 'Ι', name: 'Iota (upper)', category: 'greek' },
  { char: 'Κ', name: 'Kappa (upper)', category: 'greek' },
  { char: 'Λ', name: 'Lambda (upper)', category: 'greek' },
  { char: 'Μ', name: 'Mu (upper)', category: 'greek' },
  { char: 'Ν', name: 'Nu (upper)', category: 'greek' },
  { char: 'Ξ', name: 'Xi (upper)', category: 'greek' },
  { char: 'Ο', name: 'Omicron (upper)', category: 'greek' },
  { char: 'Π', name: 'Pi (upper)', category: 'greek' },
  { char: 'Ρ', name: 'Rho (upper)', category: 'greek' },
  { char: 'Σ', name: 'Sigma (upper)', category: 'greek' },
  { char: 'Τ', name: 'Tau (upper)', category: 'greek' },
  { char: 'Υ', name: 'Upsilon (upper)', category: 'greek' },
  { char: 'Φ', name: 'Phi (upper)', category: 'greek' },
  { char: 'Χ', name: 'Chi (upper)', category: 'greek' },
  { char: 'Ψ', name: 'Psi (upper)', category: 'greek' },
  { char: 'Ω', name: 'Omega (upper)', category: 'greek' },

  // Arrows
  { char: '←', name: 'Left arrow', category: 'arrows' },
  { char: '→', name: 'Right arrow', category: 'arrows' },
  { char: '↑', name: 'Up arrow', category: 'arrows' },
  { char: '↓', name: 'Down arrow', category: 'arrows' },
  { char: '↔', name: 'Left-right arrow', category: 'arrows' },
  { char: '↕', name: 'Up-down arrow', category: 'arrows' },
  { char: '⇐', name: 'Left double arrow', category: 'arrows' },
  { char: '⇒', name: 'Right double arrow', category: 'arrows' },
  { char: '⇔', name: 'Left-right double arrow', category: 'arrows' },
  { char: '↦', name: 'Maps to', category: 'arrows' },
  { char: '↪', name: 'Right arrow with hook', category: 'arrows' },
  { char: '↩', name: 'Left arrow with hook', category: 'arrows' },

  // Typography
  { char: '–', name: 'En dash', category: 'typography' },
  { char: '—', name: 'Em dash', category: 'typography' },
  { char: '‘', name: 'Left single quote', category: 'typography' },
  { char: '’', name: 'Right single quote', category: 'typography' },
  { char: '“', name: 'Left double quote', category: 'typography' },
  { char: '”', name: 'Right double quote', category: 'typography' },
  { char: '«', name: 'Left guillemet', category: 'typography' },
  { char: '»', name: 'Right guillemet', category: 'typography' },
  { char: '‹', name: 'Single left guillemet', category: 'typography' },
  { char: '›', name: 'Single right guillemet', category: 'typography' },
  { char: '·', name: 'Middle dot', category: 'typography' },
  { char: '◦', name: 'White bullet', category: 'typography' },
  { char: '‰', name: 'Per mille', category: 'typography' },
  { char: '‱', name: 'Per ten thousand', category: 'typography' },
  { char: '′', name: 'Prime', category: 'typography' },
  { char: '″', name: 'Double prime', category: 'typography' },
];

export const SYMBOL_CATEGORIES = [
  { id: 'general', label: 'General' },
  { id: 'currency', label: 'Currency' },
  { id: 'math', label: 'Math' },
  { id: 'greek', label: 'Greek' },
  { id: 'arrows', label: 'Arrows' },
  { id: 'typography', label: 'Typography' },
] as const;

export type SymbolCategory = (typeof SYMBOL_CATEGORIES)[number]['id'];

export function getSymbolsByCategory(category: SymbolCategory): SymbolEntry[] {
  return SYMBOLS.filter((s) => s.category === category);
}