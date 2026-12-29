import type { Edit } from "./types";

export const ZWNJ = "\u200C";

/**
 * Arabic characters that have a Persian equivalent, plus their Persian form.
 * The mapping is 1:1 (one code unit → one code unit) so offsets stay valid.
 */
const CHAR_MAP: Record<string, string> = {
  "\u0643": "\u06A9", // ك → ک
  "\u06AA": "\u06A9", // ڪ → ک
  "\u064A": "\u06CC", // ي → ی
  "\u0649": "\u06CC", // ى → ی
  "\u06D2": "\u06CC", // ے → ی
  "\u0629": "\u0647", // ة → ه
};

/** Persian/Arabic word character class (includes ZWNJ, excludes punctuation and digits). */
export const WORD_CHARS = "\\u0621-\\u063A\\u0641-\\u064A\\u066E-\\u06D3";

/** Unify Arabic ي/ك/... with Persian forms. Length-preserving (1:1). */
export function unifyChars(text: string): { text: string; changed: boolean[] } {
  const changed: boolean[] = new Array(text.length).fill(false);
  let out = "";
  let touched = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const mapped = CHAR_MAP[ch];
    if (mapped) {
      out += mapped;
      changed[i] = true;
      touched = true;
    } else {
      out += ch;
    }
  }
  return { text: touched ? out : text, changed };
}

/** Remove ZWNJ and whitespace from a phrase; used for dictionary keys. */
export function stripKey(s: string): string {
  return unifyChars(s).text.replace(/[\u200C\s]+/g, "");
}

/** True when the string is made only of Persian letters and ZWNJ and has a letter. */
export function isPersianWord(s: string): boolean {
  return /^[\u0621-\u063A\u0641-\u064A\u066E-\u06D3\u200C]+$/.test(s) && /[\u0621-\u063A\u0641-\u064A\u066E-\u06D3]/.test(s);
}

/** True when the string has no ZWNJ and no spaces. */
export function isJoined(s: string): boolean {
  return !/[\u200C\s]/.test(s);
}

function isProtectedRange(protectedArr: Uint8Array, start: number, end: number): boolean {
  for (let i = start; i < end; i++) {
    if (protectedArr[i]) return true;
  }
  return false;
}

/** Line boundaries around an index, ignoring the line terminator. */
export function lineOf(text: string, index: number): { start: number; end: number } {
  const start = text.lastIndexOf("\n", index - 1) + 1;
  let end = text.indexOf("\n", index);
  if (end === -1) end = text.length;
  if (end > start && text[end - 1] === "\r") end -= 1;
  return { start, end };
}

/**
 * Normalization edits: character unification, redundant spaces, space before
 * Persian punctuation and stray spaces around ZWNJ.
 */
export function collectNormalizationEdits(
  input: string,
  working: string,
  charChanged: boolean[],
  protectedArr: Uint8Array,
  enabled: boolean,
): Edit[] {
  if (!enabled) return [];
  const edits: Edit[] = [];
  const base = { category: "normalization" as const, priority: 10 };

  // 1. Character unification (one edit per character)
  for (let i = 0; i < working.length; i++) {
    if (charChanged[i] && !protectedArr[i]) {
      edits.push({
        ...base,
        start: i,
        end: i + 1,
        replacement: working[i],
        confidence: 0.99,
        rule: "normalize-char",
        priority: 30,
      });
    }
  }
  void input;

  // 2. Runs of 2+ spaces between words on a line (not indentation, not line ends,
  //    and not on table rows that contain "|").
  const multiSpace = /[ \t]{2,}/g;
  let m: RegExpExecArray | null;
  while ((m = multiSpace.exec(working))) {
    const start = m.index;
    const end = start + m[0].length;
    const prev = working[start - 1];
    const next = working[end];
    if (prev === undefined || next === undefined) continue;
    if (prev === "\n" || prev === "\r" || next === "\n" || next === "\r") continue;
    if (isProtectedRange(protectedArr, start, end)) continue;
    const line = lineOf(working, start);
    if (working.slice(line.start, line.end).includes("|")) continue;
    edits.push({
      ...base,
      start,
      end,
      replacement: " ",
      confidence: 0.9,
      rule: "collapse-spaces",
    });
  }

  // 3. Space before Persian punctuation
  const beforePunct = /[ \t]+(?=[،؛؟])/g;
  while ((m = beforePunct.exec(working))) {
    const start = m.index;
    const end = start + m[0].length;
    if (isProtectedRange(protectedArr, start, end + 1)) continue;
    edits.push({
      ...base,
      start,
      end,
      replacement: "",
      confidence: 0.9,
      rule: "space-before-punctuation",
    });
  }

  // 4. Stray spaces around ZWNJ between Persian letters
  const aroundZwnj = new RegExp(`(?<=[${WORD_CHARS}])[ \\t]*\\u200C[ \\t]*(?=[${WORD_CHARS}])`, "g");
  while ((m = aroundZwnj.exec(working))) {
    const start = m.index;
    const end = start + m[0].length;
    if (m[0] === ZWNJ) continue;
    if (isProtectedRange(protectedArr, start, end)) continue;
    edits.push({
      ...base,
      start,
      end,
      replacement: ZWNJ,
      confidence: 0.9,
      rule: "space-around-zwnj",
    });
  }

  return edits;
}
