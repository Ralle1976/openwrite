export interface LeakRule {
  id: string;
  re: RegExp;
  msg: string;
}

export interface LeakFinding {
  rule: string;
  msg: string;
  line: number;
}

export interface ForbiddenFilename {
  id: string;
  re: RegExp;
  msg: string;
}

export const FORBIDDEN_FILENAMES: ForbiddenFilename[];
export const SIGNATURE_RULES: LeakRule[];
export const TEXT_RULES: LeakRule[];
export const SELF_EXEMPT_RULE_IDS: Set<string>;
export const CURRENT_ONLY_RULE_IDS: Set<string>;
export const MINIFIED_NOISE_RULE_IDS: Set<string>;
export const BINARY_NOISE_RULE_IDS: Set<string>;
export const BINARY_PAYLOAD_EXTENSIONS: Set<string>;
export const ALL_RULES: LeakRule[];
export function scanText(text: string, options?: { skipRuleIds?: Set<string> }): LeakFinding[];
export function scanBinary(buffer: Buffer): Omit<LeakFinding, 'line'>[];
