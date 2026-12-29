export type Category = "prefix" | "suffix" | "compound" | "normalization";

export type ConfidenceLevel = "high" | "medium" | "low";

export type PreferenceMode = "joined" | "zwnj" | "space" | "custom";

export interface Correction {
  /** Form of the text in the user's input */
  original: string;
  /** Form after the correction */
  corrected: string;
  category: Category;
  /** 0..1 — high auto-applies, medium becomes a suggestion, low is ignored */
  confidence: number;
  level: ConfidenceLevel;
  /** Offset of the change in the original input (UTF-16 code units) */
  position: number;
  /** True for applied changes, false for suggestions that need user approval */
  applied: boolean;
  /** Identifier of the rule that produced the change */
  rule: string;
  /** Stable id of the change; used to accept a suggestion */
  id: string;
}

export interface FixStats {
  /** Number of applied changes */
  total: number;
  /** Number of distinct original→corrected pairs among applied changes */
  uniqueChanges: number;
  prefixes: number;
  suffixes: number;
  compounds: number;
  normalization: number;
  /** Number of medium-confidence suggestions that were not applied */
  suggestions: number;
}

export interface FixResult {
  text: string;
  changes: Correction[];
  suggestions: Correction[];
  stats: FixStats;
}

export interface Preference {
  id: string;
  title: string;
  joined?: string;
  zwnj?: string;
  space?: string;
  custom?: string;
  selected: PreferenceMode;
  category?: Category;
}

export type ExceptionType = "ignore" | "force";

export interface ExceptionRule {
  id: string;
  type: ExceptionType;
  /** Phrase in the input text */
  phrase: string;
  /** Replacement, only for type "force" */
  replacement?: string;
  enabled: boolean;
  note?: string;
}

export interface CategoryToggles {
  prefix: boolean;
  suffix: boolean;
  compound: boolean;
  normalization: boolean;
}

export interface EngineOptions {
  categories?: Partial<CategoryToggles>;
  /** Complete list of user preferences. Undefined → default preferences. */
  preferences?: Preference[];
  exceptions?: ExceptionRule[];
  /** Ids of suggestions the user accepted */
  accepted?: string[];
  /** Force Markdown protection rules */
  markdown?: boolean;
  /** When false, the default preferences are not used */
  useDefaultPreferences?: boolean;
}

export interface Edit {
  start: number;
  end: number;
  replacement: string;
  category: Category;
  confidence: number;
  rule: string;
  priority: number;
}
