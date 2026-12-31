import type { Edit, NormalizationSubToggles } from "./types";

export const ZWNJ = "\u200C";

/** Persian/Arabic word character class (includes ZWNJ, excludes punctuation and digits). */
export const WORD_CHARS = "\\u0621-\\u063A\\u0641-\\u064A\\u066E-\\u06D3";

/** No-op: Arabic-to-Persian character unification has been removed. */
export function unifyChars(text: string): { text: string; changed: boolean[] } {
  return { text, changed: new Array(text.length).fill(false) };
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
  protectedArr: Uint8Array,
  enabled: boolean,
  sub?: Partial<NormalizationSubToggles>,
): Edit[] {
  if (!enabled) return [];
  const subPunct = sub?.punctuation !== false;
  const subPairs = sub?.pairs !== false;
  const subSpaces = sub?.extraSpaces !== false;
  const edits: Edit[] = [];
  const base = { category: "normalization" as const, priority: 10 };
  void input;
  void working;

  // 2. Runs of 2+ spaces between words on a line (not indentation, not line ends,
  //    and not on table rows that contain "|").
  const multiSpace = /[ \t]{2,}/g;
  let m: RegExpExecArray | null;
  while (subSpaces && (m = multiSpace.exec(working))) {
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
  const beforePunct = /[ \t]+(?=[،؛:;؟.!])/g;
  while (subPunct && (m = beforePunct.exec(working))) {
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

  // 3b. Spaces just inside paired punctuation: « », ( ), [ ], { }
  const pairs: Record<string, string> = { "«": "»", "(": ")", "[": "]", "{": "}" };
  const closers: Record<string, string> = { "»": "«", ")": "(", "]": "[", "}": "{" };
  const stacks: Record<string, number[]> = { "«": [], "(": [], "[": [], "{": [] };
  const insideBase = { ...base, priority: 11, confidence: 0.9, rule: "space-inside-pairs" };
  for (let i = 0; subPairs && i < working.length; i++) {
    if (isProtectedRange(protectedArr, i, i + 1)) continue;
    const ch = working[i];
    if (pairs[ch]) {
      stacks[ch].push(i);
      continue;
    }
    const opener = closers[ch];
    if (!opener) continue;
    const stack = stacks[opener];
    const open = stack.pop();
    if (open === undefined) continue;
    const innerStart = open + 1;
    const innerEnd = i;
    if (innerEnd <= innerStart) continue;
    const inner = working.slice(innerStart, innerEnd);
    const lead = inner.match(/^[ \t]+(?=[^ \t\r\n])/);
    if (lead) {
      const start = innerStart;
      const end = start + lead[0].length;
      if (!isProtectedRange(protectedArr, start, end)) {
        edits.push({ ...insideBase, start, end, replacement: "" });
      }
    }
    const trail = inner.match(/(?<=[^ \t\r\n])[ \t]+$/);
    if (trail) {
      const start = innerEnd - trail[0].length;
      const end = innerEnd;
      if (!isProtectedRange(protectedArr, start, end)) {
        edits.push({ ...insideBase, start, end, replacement: "" });
      }
    }
  }

  // 4. Stray spaces around ZWNJ between Persian letters
  const aroundZwnj = new RegExp(`(?<=[${WORD_CHARS}])[ \\t]*\\u200C[ \\t]*(?=[${WORD_CHARS}])`, "g");
  while (subSpaces && (m = aroundZwnj.exec(working))) {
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
