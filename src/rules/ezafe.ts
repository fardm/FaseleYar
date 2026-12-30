import { CONF_HIGH, CONF_MEDIUM } from "../core/confidence";
import { EZAFE_INDEFINITE_HE, EZAFE_LETTER_CONTEXT, EZAFE_PRONOUNCED_HE, EZAFE_SILENT_HE } from "../core/dictionaries";
import { gapIsSpaces } from "../core/matcher";
import { isPersianWord, ZWNJ } from "../core/normalizer";
import type { Token } from "../core/tokenizer";
import type { Edit } from "../core/types";

/**
 * Ezafe rule for a standalone «ی» after a word ending in «ه».
 *
 * «کلمه ی» → «کلمه‌ی», «درباره ی» → «درباره‌ی».
 * Only words with a silent final «ه» (خانه، کلمه، درباره، ...) apply; words with a
 * pronounced final «ه» (ماه، راه، شاه، ...) are listed in a blocklist and never
 * change. An unknown «ه»-ending word only gets a medium-confidence suggestion.
 * Contexts where «ی» names the letter (حرف ی، نشانه ی) are left untouched.
 */
export function collectEzafeEdits(working: string, tokens: Token[]): Edit[] {
  const edits: Edit[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.protected) continue;
    if (tok.text !== "ی") continue;

    const prev = tokens[i - 1];
    if (!prev || prev.protected) continue;
    if (!gapIsSpaces(working, prev, tok)) continue;

    const base = prev.text;
    if (base.length < 2 || base.includes(ZWNJ) || !isPersianWord(base)) continue;
    if (!base.endsWith("ه")) continue;
    if (EZAFE_PRONOUNCED_HE.has(base)) continue;

    // «حرف ی»، «نشانه ی»: «ی» is the name of the letter, not ezafe
    const before = tokens[i - 2];
    if (before && !before.protected && gapIsSpaces(working, before, prev) && EZAFE_LETTER_CONTEXT.has(before.text)) continue;

    const known = EZAFE_SILENT_HE.has(base);
    edits.push({
      start: prev.start,
      end: tok.end,
      replacement: base + ZWNJ + "ی",
      category: "suffix",
      confidence: known ? CONF_HIGH : CONF_MEDIUM,
      rule: known ? "ezafe-y" : "ezafe-y-suggestion",
      priority: 40,
    });
  }

  return edits;
}

/**
 * Indefinite rule for a standalone «ای» after a word ending in a silent «ه».
 *
 * «خانه ای» → «خانه‌ای», «نامه ای» → «نامه‌ای», «کاشانه ای» → «کاشانه‌ای».
 * Words with a pronounced final «ه» (ماه، راه، ...), letter-name contexts and
 * vocative «ای» at the start of a sentence are left untouched. Known words get
 * a high-confidence change; unknown «ه»-ending words only get a suggestion.
 */
export function collectIndefiniteEdits(working: string, tokens: Token[]): Edit[] {
  const edits: Edit[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.protected) continue;
    if (tok.text !== "ای") continue;

    const prev = tokens[i - 1];
    if (!prev || prev.protected) continue;
    if (!gapIsSpaces(working, prev, tok)) continue;

    const base = prev.text;
    if (base.length < 2 || base.includes(ZWNJ) || !isPersianWord(base)) continue;
    if (!base.endsWith("ه")) continue;
    if (EZAFE_PRONOUNCED_HE.has(base)) continue;

    const before = tokens[i - 2];
    if (before && !before.protected && gapIsSpaces(working, before, prev) && EZAFE_LETTER_CONTEXT.has(before.text)) continue;

    const known = EZAFE_INDEFINITE_HE.has(base);
    edits.push({
      start: prev.start,
      end: tok.end,
      replacement: base + ZWNJ + "ای",
      category: "suffix",
      confidence: known ? CONF_HIGH : CONF_MEDIUM,
      rule: known ? "indefinite-ai" : "indefinite-ai-suggestion",
      priority: 40,
    });
  }

  return edits;
}
