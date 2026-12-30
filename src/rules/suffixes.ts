import { CONF_HIGH, CONF_MEDIUM } from "../core/confidence";
import {
  ADJECTIVES,
  COMPOUND_MAP,
  EZAFE_PRONOUNCED_HE,
  EZAFE_SILENT_HE,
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
/** Plural suffix tokens, also with a possessive enclitic (هایشان، هایش، ...). */
const PLURAL_SUFFIX_TOKENS = new Set([
  "هایی", "های", "ها",
  "هایم", "هایت", "هایش", "هایمان", "هایتان", "هایشان",
]);
const COMPARATIVE_SUFFIXES = ["ترین", "تر"];
/** Standalone possessive/copula enclitics after words ending in ه or ی. */
const ENCLITICS = ["اش", "ام", "ات", "مان", "مون", "تان", "شان", "اند"];

/** Persian letters that do not connect to the following letter. */
const NON_CONNECTING_ENDINGS = new Set([
  "ا", "آ", "د", "ذ", "ر", "ز", "ژ", "و",
]);

function baseEndsNonConnecting(base: string): boolean {
  if (!base) return false;
  return NON_CONNECTING_ENDINGS.has(base[base.length - 1]);
}

function suffixSeparator(base: string): string {
  return baseEndsNonConnecting(base) ? "" : ZWNJ;
}

/**
 * Suffix rule for ها / های / هایی / تر / ترین.
 *
 * Spaced suffixes (کتاب ها، بزرگ تر) are attached with ZWNJ, except when the
 * base ends in a non-connecting letter, where they are joined without ZWNJ.
 * Attached suffixes get a ZWNJ only when the base is plausible and ends in a
 * connecting letter; bases ending in a non-connecting letter stay joined and
 * an existing ZWNJ is removed.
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
    if (PLURAL_SUFFIX_TOKENS.has(text) || COMPARATIVE_SUFFIXES.includes(text)) {
      const prev = tokens[i - 1];
      if (!prev || prev.protected) continue;
      if (!gapIsSpaces(working, prev, tok)) continue;
      const base = prev.text;
      if (base.length < 2 || !isPersianWord(base)) continue;
      const baseHasZwnj = base.includes(ZWNJ);

      if (PLURAL_SUFFIX_TOKENS.has(text)) {
        if (baseHasZwnj) continue;
        if (STOP_BASE.has(stripKey(base))) continue;
        if (NO_PLURAL_SUFFIX.has(stripKey(base + text))) continue;
        edits.push({
          start: prev.start,
          end: tok.end,
          replacement: base + suffixSeparator(base) + text,
          category: "suffix",
          confidence: CONF_HIGH,
          rule: "suffix-spaced",
          priority: 40,
        });
        continue;
      }

      // تر / ترین
      // A base that already has ZWNJ (e.g. «کم‌جمعیت ترین») is known from the adjective list.
      if (baseHasZwnj) {
        if (NO_COMPARATIVE_SUFFIX.has(stripKey(base + text))) continue;
        if (ADJECTIVES.has(stripKey(base))) {
          edits.push({
            start: prev.start,
            end: tok.end,
            replacement: base + suffixSeparator(base) + text,
            category: "suffix",
            confidence: CONF_HIGH,
            rule: "suffix-spaced",
            priority: 40,
          });
        }
        continue;
      }

      // A multi-word compound base (e.g. «کم جمعیت ترین»، «کم رنگ تر»، «پر سر و صدا تر»).
      const compMatch = findCompoundBase(working, tokens, i, base, 4, true);
      if (compMatch) {
        edits.push({
          start: compMatch.start,
          end: tok.end,
          replacement: compMatch.form + suffixSeparator(compMatch.form) + text,
          category: "suffix",
          confidence: CONF_HIGH,
          rule: "suffix-spaced",
          priority: 65,
        });
        continue;
      }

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
      const sep = suffixSeparator(base);
      if (ADJECTIVES.has(stripKey(base))) {
        edits.push({
          start: prev.start,
          end: tok.end,
          replacement: base + sep + text,
          category: "suffix",
          confidence: CONF_HIGH,
          rule: "suffix-spaced",
          priority: 40,
        });
      } else if (base.length >= 3) {
        edits.push({
          start: prev.start,
          end: tok.end,
          replacement: base + sep + text,
          category: "suffix",
          confidence: CONF_MEDIUM,
          rule: "suffix-spaced-suggestion",
          priority: 40,
        });
      }
      continue;
    }

    // ---------- Attached suffixes with an existing ZWNJ ----------
    if (text.includes(ZWNJ)) {
      // Remove a ZWNJ that sits immediately before ها/های/هایی/تر/ترین when the
      // base ends in a non-connecting letter.
      for (const suf of PLURAL_SUFFIXES) {
        if (!text.endsWith(suf)) continue;
        const rawBase = text.slice(0, -suf.length);
        if (!rawBase.endsWith(ZWNJ)) continue;
        const base = rawBase.slice(0, -1);
        if (base.includes(ZWNJ) || base.length < 2 || !isPersianWord(base)) continue;
        if (STOP_BASE.has(stripKey(base))) continue;
        if (NO_PLURAL_BASE.has(stripKey(base)) && suf === "های") continue;
        if (baseEndsNonConnecting(base)) {
          edits.push({
            start: tok.start,
            end: tok.end,
            replacement: base + suf,
            category: "suffix",
            confidence: CONF_HIGH,
            rule: "suffix-attached-remove-zwnj",
            priority: 40,
          });
        }
        break;
      }
      for (const suf of COMPARATIVE_SUFFIXES) {
        if (!text.endsWith(suf)) continue;
        const rawBase = text.slice(0, -suf.length);
        if (!rawBase.endsWith(ZWNJ)) continue;
        const base = rawBase.slice(0, -1);
        if (base.includes(ZWNJ) || base.length < 2 || !isPersianWord(base)) continue;
        if (STOP_BASE.has(stripKey(base))) continue;
        if (baseEndsNonConnecting(base)) {
          edits.push({
            start: tok.start,
            end: tok.end,
            replacement: base + suf,
            category: "suffix",
            confidence: CONF_HIGH,
            rule: "suffix-attached-remove-zwnj",
            priority: 40,
          });
        }
        break;
      }
      continue;
    }

    // ---------- Attached suffixes without ZWNJ ----------
    // Plural
    if (!NO_PLURAL_SUFFIX.has(stripKey(text))) {
      for (const suf of PLURAL_SUFFIXES) {
        if (!text.endsWith(suf)) continue;
        const base = text.slice(0, -suf.length);
        if (base.length < 2 || !isPersianWord(base)) break;
        if (STOP_BASE.has(stripKey(base))) break;
        if (NO_PLURAL_BASE.has(stripKey(base)) && suf === "های") break;
        if (NO_PLURAL_SUFFIX.has(stripKey(base + "ها"))) break;
        if (baseEndsNonConnecting(base)) {
          // already joined correctly; do not add ZWNJ
          break;
        }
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
        // Attached suffix on a spaced compound base (e.g. «کم نورتر»)
        const compMatch = baseEndsNonConnecting(base)
          ? findCompoundBase(working, tokens, i, base, 4, false)
          : null;
        if (compMatch) {
          edits.push({
            start: compMatch.start,
            end: tok.end,
            replacement: compMatch.form + suffixSeparator(compMatch.form) + suf,
            category: "suffix",
            confidence: CONF_HIGH,
            rule: "suffix-attached",
            priority: 65,
          });
          break;
        }
        if (baseEndsNonConnecting(base)) {
          // already joined correctly; do not add ZWNJ
          break;
        }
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

  // ---------- Spaced enclitics: قدیمی اش → قدیمی‌اش، بوده اند → بوده‌اند ----------
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.protected) continue;
    if (!ENCLITICS.includes(tok.text)) continue;
    const prev = tokens[i - 1];
    if (!prev || prev.protected) continue;
    if (!gapIsSpaces(working, prev, tok)) continue;
    const base = prev.text;
    if (base.includes(ZWNJ) || base.length < 2 || !isPersianWord(base)) continue;
    const endsHe = base.endsWith("ه");
    const endsYe = base.endsWith("ی");

    // Possessive «مان/مون» after a base ending in a consonant: X مان → Xمان (attached).
    if ((tok.text === "مان" || tok.text === "مون") && !endsHe && !endsYe) {
      edits.push({
        start: prev.start,
        end: tok.end,
        replacement: base + tok.text,
        category: "suffix",
        confidence: CONF_HIGH,
        rule: "enclitic-attached-man",
        priority: 40,
      });
      continue;
    }

    if (!endsHe && !endsYe) continue;
    if (endsHe && EZAFE_PRONOUNCED_HE.has(stripKey(base))) continue;
    if (tok.text === "اند" && !endsHe) continue;
    const known = endsYe || EZAFE_SILENT_HE.has(stripKey(base));
    edits.push({
      start: prev.start,
      end: tok.end,
      replacement: base + ZWNJ + tok.text,
      category: "suffix",
      confidence: known ? CONF_HIGH : CONF_MEDIUM,
      rule: known ? "enclitic-spaced" : "enclitic-spaced-suggestion",
      priority: 40,
    });
  }

  // ---------- Spaced گرا suffix: X گرا → X‌گرا / Xگرا ----------
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.protected) continue;
    if (tok.text !== "گرا") continue;
    const prev = tokens[i - 1];
    if (!prev || prev.protected) continue;
    if (!gapIsSpaces(working, prev, tok)) continue;
    const base = prev.text;
    if (base.includes(ZWNJ) || base.length < 2 || !isPersianWord(base)) continue;
    if (STOP_BASE.has(stripKey(base))) continue;
    edits.push({
      start: prev.start,
      end: tok.end,
      replacement: base + suffixSeparator(base) + "گرا",
      category: "suffix",
      confidence: CONF_HIGH,
      rule: "suffix-gra",
      priority: 40,
    });
  }

  return edits;
}

/**
 * Looks back up to `maxTokens` tokens before the suffix token and finds a
 * spaced compound (in COMPOUND_MAP) that is also a known adjective.
 * For spaced suffixes the last token before the suffix is part of the compound;
 * for attached suffixes that base is passed in as `base`.
 */
function findCompoundBase(
  working: string,
  tokens: Token[],
  suffixIndex: number,
  base: string,
  maxTokens: number,
  spacedSuffix: boolean,
): { start: number; form: string } | null {
  // Spaced suffix: tokens [startIdx .. suffixIndex-1] make the compound (last is base).
  // Attached suffix: tokens [startIdx .. suffixIndex-1] followed by base.
  const limit = Math.min(maxTokens, spacedSuffix ? suffixIndex : suffixIndex + 1);
  for (let n = limit; n >= 2; n--) {
    const startIdx = spacedSuffix ? suffixIndex - n : suffixIndex - (n - 1);
    if (startIdx < 0) continue;
    const count = spacedSuffix ? n : n - 1;
    const previous = tokens.slice(startIdx, startIdx + count);
    let ok = true;
    for (let k = 0; k < previous.length; k++) {
      const t = previous[k];
      if (!t || t.protected || t.text.includes(ZWNJ) || t.text.length < 1 || !isPersianWord(t.text)) {
        ok = false;
        break;
      }
      if (k > 0 && !gapIsSpaces(working, previous[k - 1], t)) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    const parts = spacedSuffix ? previous.map((t) => t.text) : [...previous.map((t) => t.text), base];
    const form = COMPOUND_MAP.get(parts.map(stripKey).join(""));
    if (form && ADJECTIVES.has(stripKey(form))) {
      return { start: previous[0].start, form };
    }
  }
  return null;
}
