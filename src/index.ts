// Public API of the correction engine — independent from the UI.
export { fixText } from "./core/fixer";
export { levelOf, CONF_HIGH, CONF_MEDIUM, CONF_LOW } from "./core/confidence";
export { unifyChars, stripKey, ZWNJ } from "./core/normalizer";
export { tokenize } from "./core/tokenizer";
export { computeProtected } from "./core/protected";
export { buildStats, filterCorrections, formatReportText, CATEGORY_LABELS } from "./core/reporter";
export { VERB_INDEX, COMPOUND_MAP } from "./core/dictionaries";
export * from "./preferences/settings";
export type {
  Category,
  ConfidenceLevel,
  Correction,
  FixResult,
  FixStats,
  ExceptionRule,
  ExceptionType,
  EngineOptions,
  CategoryToggles,
} from "./core/types";
