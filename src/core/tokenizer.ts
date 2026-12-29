import { isPersianWord } from "./normalizer";

export interface Token {
  text: string;
  start: number;
  end: number;
  /** True when any character of the token lies in a protected span */
  protected: boolean;
}

/** Matches runs of Persian letters (with ZWNJ inside a word). ASCII, digits and punctuation break tokens. */
const WORD_RE = /[\u0621-\u063A\u0641-\u064A\u066E-\u06D3\u200C]+/g;

export function tokenize(text: string, protectedArr: Uint8Array): Token[] {
  const tokens: Token[] = [];
  WORD_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = WORD_RE.exec(text))) {
    const start = m.index;
    const end = start + m[0].length;
    if (!isPersianWord(m[0])) continue;
    let isProtected = false;
    for (let i = start; i < end; i++) {
      if (protectedArr[i]) {
        isProtected = true;
        break;
      }
    }
    tokens.push({ text: m[0], start, end, protected: isProtected });
  }
  return tokens;
}
