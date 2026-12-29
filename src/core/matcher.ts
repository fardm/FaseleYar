import type { Token } from "./tokenizer";

/**
 * Two tokens are adjacent for phrase matching when only spaces/tabs separate them
 * (no newline, punctuation, digits or protected text in between).
 */
export function gapIsSpaces(text: string, a: Token, b: Token): boolean {
  if (b.start < a.end) return false;
  const gap = text.slice(a.end, b.start);
  return /^[ \t]+$/.test(gap);
}

export interface Phrase {
  /** First token index in the token list */
  tokenStart: number;
  tokenCount: number;
  start: number;
  end: number;
}

/** Returns the phrase of n consecutive tokens starting at index i, or null when they are not adjacent. */
export function phraseAt(text: string, tokens: Token[], i: number, n: number): Phrase | null {
  if (i + n > tokens.length) return null;
  const first = tokens[i];
  if (first.protected) return null;
  for (let k = 1; k < n; k++) {
    const prev = tokens[i + k - 1];
    const cur = tokens[i + k];
    if (cur.protected) return null;
    if (!gapIsSpaces(text, prev, cur)) return null;
  }
  return {
    tokenStart: i,
    tokenCount: n,
    start: first.start,
    end: tokens[i + n - 1].end,
  };
}
