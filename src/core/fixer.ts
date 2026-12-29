import { DEFAULT_PREFERENCES } from "./dictionaries";
import { applyExceptions } from "../rules/exceptions";
import { collectCompoundEdits } from "../rules/compounds";
import { collectPrefixEdits } from "../rules/prefixes";
import { collectSuffixEdits } from "../rules/suffixes";
import { collectPreferenceEdits } from "../preferences/preferences";
import { levelOf } from "./confidence";
import { collectNormalizationEdits, unifyChars } from "./normalizer";
import { computeProtected } from "./protected";
import { buildStats } from "./reporter";
import { tokenize } from "./tokenizer";
import type { CategoryToggles, Correction, Edit, EngineOptions, FixResult } from "./types";

function makeId(rule: string, start: number, original: string): string {
  return `${rule}@${start}:${original}`;
}

function resolveCategories(partial?: Partial<CategoryToggles>): CategoryToggles {
  return { prefix: true, suffix: true, compound: true, normalization: true, ...(partial ?? {}) };
}

/**
 * Runs the correction pipeline on the input text.
 *
 * Order (higher priority first when edits overlap):
 *  1. personal exceptions (force / ignore)      priority 100
 *  2. user writing preferences                  priority 80
 *  3. character normalization (ك، ي، ...)       priority 30
 *  4. compound dictionary                        priority 60
 *  5. verb prefix rules (می / نمی)               priority 50
 *  6. suffix rules (ها، تر، ترین)                priority 40
 *  7. spacing / punctuation normalization        priority 10
 *
 * The function is pure and idempotent for applied (high-confidence) changes.
 */
export function fixText(input: string, options: EngineOptions = {}): FixResult {
  const cats = resolveCategories(options.categories);
  const working = unifyChars(input);
  const workingText = working.text;

  const markdown = options.markdown === true;
  const baseProtection = computeProtected(workingText, markdown);

  // 1. personal exceptions
  const exceptions = (options.exceptions ?? []).filter((e) => e.enabled && e.phrase.trim() !== "");
  const { edits: exceptionEdits, protectedArr } = applyExceptions(workingText, exceptions, baseProtection);

  const tokens = tokenize(workingText, protectedArr);
  const edits: Edit[] = [...exceptionEdits];

  // 2. user preferences
  const preferences =
    options.preferences ?? (options.useDefaultPreferences === false ? [] : DEFAULT_PREFERENCES);
  const prefResult = collectPreferenceEdits(workingText, tokens, preferences);
  edits.push(...prefResult.edits);

  // 4. compounds
  if (cats.compound) {
    edits.push(...collectCompoundEdits(workingText, tokens, prefResult.keys));
  }

  // 5. prefixes (verb forms)
  if (cats.prefix) {
    edits.push(...collectPrefixEdits(workingText, tokens));
  }

  // 6. suffixes
  if (cats.suffix) {
    edits.push(...collectSuffixEdits(workingText, tokens));
  }

  // 7. normalization (character unification, redundant spaces, punctuation)
  edits.push(...collectNormalizationEdits(input, workingText, working.changed, protectedArr, cats.normalization));

  // Drop edits that would not change the user's text
  const candidates = edits.filter((e) => {
    if (e.end <= e.start) return false;
    if (e.start < 0 || e.end > workingText.length) return false;
    return input.slice(e.start, e.end) !== e.replacement;
  });

  // Resolve overlaps: higher priority, then longer span, then earlier position.
  candidates.sort(
    (a, b) =>
      b.priority - a.priority ||
      b.end - b.start - (a.end - a.start) ||
      a.start - b.start,
  );
  const accepted: Edit[] = [];
  for (const e of candidates) {
    if (accepted.some((a) => e.start < a.end && a.start < e.end)) continue;
    accepted.push(e);
  }

  const acceptedIds = new Set(options.accepted ?? []);
  const applied: Edit[] = [];
  const suggestions: Edit[] = [];
  const correctionByEdit = new Map<Edit, Correction>();

  for (const e of accepted) {
    const level = levelOf(e.confidence);
    if (level === "low") continue;
    const original = input.slice(e.start, e.end);
    const id = makeId(e.rule, e.start, workingText.slice(e.start, e.end));
    const isApplied = level === "high" || acceptedIds.has(id);
    const correction: Correction = {
      original,
      corrected: e.replacement,
      category: e.category,
      confidence: e.confidence,
      level: isApplied ? "high" : "medium",
      position: e.start,
      applied: isApplied,
      rule: e.rule,
      id,
    };
    correctionByEdit.set(e, correction);
    if (isApplied) applied.push(e);
    else suggestions.push(e);
  }

  // Build the output text from the original input (positions are 1:1 with the working text)
  applied.sort((a, b) => a.start - b.start);
  let output = "";
  let cursor = 0;
  for (const e of applied) {
    output += input.slice(cursor, e.start);
    output += e.replacement;
    cursor = e.end;
  }
  output += input.slice(cursor);

  const changes = applied
    .map((e) => correctionByEdit.get(e) as Correction)
    .sort((a, b) => a.position - b.position);
  const suggestionList = suggestions
    .map((e) => correctionByEdit.get(e) as Correction)
    .sort((a, b) => a.position - b.position);

  return {
    text: output,
    changes,
    suggestions: suggestionList,
    stats: buildStats(changes, suggestionList),
  };
}
