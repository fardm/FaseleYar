import { CONF_HIGH, CONF_MEDIUM } from "../core/confidence";
import {
  ADJECTIVES,
  NO_COMPARATIVE_SUFFIX,
  NO_PLURAL_BASE,
  NO_PLURAL_SUFFIX,
} from "../core/dictionaries";
import { gapIsSpaces } from "../core/matcher";
import { isPersianWord, stripKey, ZWNJ } from "../core/normalizer";
import type { Token } from "../core/tokenizer";
import type { Edit } from "../core/types";

/** Function words that cannot take the plural suffix ها. */
const STOP_BASE = new Set([
  "و", "در", "به", "از", "با", "که", "تا", "بر", "را", "هم", "یا", "اما", "اگر", "چون", "پس", "نه", "بی",
  "زیر", "روی", "بین", "پیش", "پس", "طی", "علاوه", "بدون", "مانند", "مثل", "غیر",
]);

const PLURAL_SUFFIXES = ["هایی", "های", "ها"];
const COMPARATIVE_SUFFIXES = ["ترین", "تر"];

/**
 * Suffix rule for ها / های / هایی / تر / ترین.
 *
 * Spaced suffixes (کتاب ها، بزرگ تر) are attached with ZWNJ.
 * Attached suffixes (کتابها، بزرگترین) get a ZWNJ only when the base is
 * plausible: not in an exception list, Persian letters, long enough.
 * For تر/ترین the base must be in the adjective lexicon (high confidence);
 * unknown bases give a medium-confidence suggestion only.
 */
export function collectSuffixEdits(working: string, tokens: Token[]): Edit[] {
  const edits: Edit[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.protected) continue;
    const text = tok.text;

    // ---------- Spaced suffixes: previous token + space + suffix token ----------
    if (PLURAL_SUFFIXES.includes(text) || COMPARATIVE_SUFFIXES.includes(text)) {
      const prev = tokens[i - 1];
      if (!prev || prev.protected) continue;
      if (!gapIsSpaces(working, prev, tok)) continue;
      const base = prev.text;
      if (base.includes(ZWNJ) || base.length < 2 || !isPersianWord(base)) continue;

      if (PLURAL_SUFFIXES.includes(text)) {
        if (STOP_BASE.has(stripKey(base))) continue;
        if (NO_PLURAL_SUFFIX.has(stripKey(base + text))) continue;
        edits.push({
          start: prev.start,
          end: tok.end,
          replacement: base + ZWNJ + text,
          category: "suffix",
          confidence: CONF_HIGH,
          rule: "suffix-spaced",
          priority: 40,
        });
        continue;
      }

      // تر / ترین
      const joinedWhole = stripKey(base + text);
      if (NO_COMPARATIVE_SUFFIX.has(joinedWhole)) {
        // lexicalised forms such as بهتر، بیشتر، کمترین stay joined
        edits.push({
          start: prev.start,
          end: tok.end,
          replacement: stripKey(base + text),
          category: "suffix",
          confidence: CONF_HIGH,
          rule: "suffix-lexical-joined",
          priority: 40,
        });
        continue;
      }
      if (STOP_BASE.has(stripKey(base))) continue;
      if (ADJECTIVES.has(stripKey(base))) {
        edits.push({
          start: prev.start,
          end: tok.end,
          replacement: base + ZWNJ + text,
          category: "suffix",
          confidence: CONF_HIGH,
          rule: "suffix-spaced",
          priority: 40,
        });
      } else if (base.length >= 3) {
        edits.push({
          start: prev.start,
          end: tok.end,
          replacement: base + ZWNJ + text,
          category: "suffix",
          confidence: CONF_MEDIUM,
          rule: "suffix-spaced-suggestion",
          priority: 40,
        });
      }
      continue;
    }

    // ---------- Attached suffixes ----------
    if (text.includes(ZWNJ)) continue;

    // Plural
    if (!NO_PLURAL_SUFFIX.has(stripKey(text))) {
      for (const suf of PLURAL_SUFFIXES) {
        if (!text.endsWith(suf)) continue;
        const base = text.slice(0, -suf.length);
        if (base.length < 2 || !isPersianWord(base)) break;
        if (STOP_BASE.has(stripKey(base))) break;
        if (NO_PLURAL_BASE.has(stripKey(base)) && suf === "های") break;
        if (NO_PLURAL_SUFFIX.has(stripKey(base + "ها"))) break;
        edits.push({
          start: tok.start,
          end: tok.end,
          replacement: base + ZWNJ + suf,
          category: "suffix",
          confidence: CONF_HIGH,
          rule: "suffix-attached",
          priority: 40,
        });
        break;
      }
    }

    // Comparative / superlative
    if (!NO_COMPARATIVE_SUFFIX.has(stripKey(text))) {
      for (const suf of COMPARATIVE_SUFFIXES) {
        if (!text.endsWith(suf)) continue;
        const base = text.slice(0, -suf.length);
        if (base.length < 2 || !isPersianWord(base)) break;
        if (STOP_BASE.has(stripKey(base))) break;
        if (ADJECTIVES.has(stripKey(base))) {
          edits.push({
            start: tok.start,
            end: tok.end,
            replacement: base + ZWNJ + suf,
            category: "suffix",
            confidence: CONF_HIGH,
            rule: "suffix-attached",
            priority: 40,
          });
        } else if (base.length >= 3) {
          edits.push({
            start: tok.start,
            end: tok.end,
            replacement: base + ZWNJ + suf,
            category: "suffix",
            confidence: CONF_MEDIUM,
            rule: "suffix-attached-suggestion",
            priority: 40,
          });
        }
        break;
      }
    }
  }

  return edits;
}
