import { CONF_COMPOUND } from "../core/confidence";
import { COMPOUND_MAP } from "../core/dictionaries";
import { phraseAt } from "../core/matcher";
import { stripKey } from "../core/normalizer";
import type { Token } from "../core/tokenizer";
import type { Edit } from "../core/types";

const MAX_PHRASE_TOKENS = 4;

/**
 * Dictionary-based compound rule (دانش آموز → دانش‌آموز، گفت و گو → گفت‌وگو، ...).
 * Phrases are matched on a key without spaces/ZWNJ, so any spelling variant of the
 * same words maps to the dictionary form. Longest phrase wins; keys that are managed
 * by a user preference are skipped so the preference stays in control.
 */
export function collectCompoundEdits(
  working: string,
  tokens: Token[],
  preferenceKeys: Set<string>,
): Edit[] {
  const edits: Edit[] = [];
  const consumed = new Set<number>();

  for (let i = 0; i < tokens.length; i++) {
    if (consumed.has(i) || tokens[i].protected) continue;
    for (let n = MAX_PHRASE_TOKENS; n >= 1; n--) {
      const phrase = phraseAt(working, tokens, i, n);
      if (!phrase) continue;
      let overlapsConsumed = false;
      for (let k = 0; k < n; k++) {
        if (consumed.has(phrase.tokenStart + k)) {
          overlapsConsumed = true;
          break;
        }
      }
      if (overlapsConsumed) continue;
      const key = tokens
        .slice(phrase.tokenStart, phrase.tokenStart + n)
        .map((t) => stripKey(t.text))
        .join("");
      if (preferenceKeys.has(key)) continue;
      const target = COMPOUND_MAP.get(key);
      if (!target) continue;

      for (let k = 0; k < n; k++) consumed.add(phrase.tokenStart + k);
      const original = working.slice(phrase.start, phrase.end);
      if (original !== target) {
        edits.push({
          start: phrase.start,
          end: phrase.end,
          replacement: target,
          category: "compound",
          confidence: CONF_COMPOUND,
          rule: "compound",
          priority: 60,
        });
      }
      break;
    }
  }

  return edits;
}
