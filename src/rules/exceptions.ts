import { unifyChars, ZWNJ } from "../core/normalizer";
import type { Category, Edit, ExceptionRule } from "../core/types";

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Turns a user phrase into a regex that matches it literally, except that
 * any run of spaces in the phrase matches any run of spaces/tabs.
 */
export function phraseRegex(phrase: string): RegExp {
  const unified = unifyChars(phrase.trim()).text;
  const parts = unified.split(/[ \t]+/).map(escapeRegex);
  return new RegExp(parts.join("[ \\t]+"), "g");
}

function heuristicCategory(phrase: string, replacement: string): Category {
  const p = phrase.trim();
  const r = replacement;
  if (/^(ن?می)(\s|\u200C)/.test(r) && /^(ن?می)/.test(p)) return "prefix";
  if (/(هایی|های|ها|ترین|تر)$/.test(p) && r.includes(ZWNJ)) return "suffix";
  return "compound";
}

export interface ExceptionResult {
  edits: Edit[];
  /** Combined protection mask (base protection + exception spans) */
  protectedArr: Uint8Array;
}

/**
 * Personal exceptions run before every other rule.
 * - ignore: the phrase is protected and never changed.
 * - force: the phrase is protected and replaced with the user's text.
 */
export function applyExceptions(working: string, exceptions: ExceptionRule[], baseProtection: Uint8Array): ExceptionResult {
  const protectedArr = new Uint8Array(baseProtection);
  const edits: Edit[] = [];
  const overlapsProtected = (start: number, end: number) => {
    for (let i = start; i < end; i++) if (protectedArr[i]) return true;
    return false;
  };
  const protect = (start: number, end: number) => {
    for (let i = start; i < end; i++) protectedArr[i] = 1;
  };

  for (const ex of exceptions) {
    if (!ex.enabled) continue;
    const phrase = ex.phrase.trim();
    if (!phrase) continue;
    if (ex.type === "force" && (ex.replacement === undefined || ex.replacement === "")) continue;

    const re = phraseRegex(phrase);
    let m: RegExpExecArray | null;
    const matches: Array<[number, number]> = [];
    while ((m = re.exec(working))) {
      if (m[0].length === 0) {
        re.lastIndex++;
        continue;
      }
      matches.push([m.index, m.index + m[0].length]);
    }
    for (const [start, end] of matches) {
      if (overlapsProtected(start, end)) continue;
      protect(start, end);
      if (ex.type === "force") {
        const replacement = ex.replacement as string;
        if (replacement !== working.slice(start, end)) {
          edits.push({
            start,
            end,
            replacement,
            category: heuristicCategory(phrase, replacement),
            confidence: 1,
            rule: "exception-force",
            priority: 100,
          });
        }
      }
    }
  }

  return { edits, protectedArr };
}
