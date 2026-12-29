import { CONF_HIGH, CONF_MEDIUM } from "../core/confidence";
import { VERB_INDEX } from "../core/dictionaries";
import { gapIsSpaces } from "../core/matcher";
import { unifyChars, ZWNJ } from "../core/normalizer";
import type { Token } from "../core/tokenizer";
import type { Edit } from "../core/types";

/** Words that, right before «می», make the wine reading of «می» likely. */
const WINE_CONTEXT = new Set(
  ["یک", "این", "آن", "جام", "لیوان", "باده", "شراب", "پیمانه", "ساقی", "کوزه", "خم", "پیاله", "جرعه", "نوش", "اندر", "قدح"].map(
    (w) => unifyChars(w).text,
  ),
);

/**
 * Prefix rule for «می» / «نمی».
 *
 * Attached (میکند، نمیرود، میخواهم): a change is made only when the remainder is a
 * conjugated verb form from the verb lexicon. This protects words like «میانه»،
 * «میدان»، «میراث» and «میمون».
 *
 * Spaced (می کند، نمی رود): the next token must be a conjugated verb form. When that
 * form can also follow the noun «می» (wine) — e.g. «می نوشید» — the change becomes a
 * medium-confidence suggestion, and in a clear wine context it is not proposed at all.
 */
export function collectPrefixEdits(working: string, tokens: Token[]): Edit[] {
  const edits: Edit[] = [];
  const { forms, ambiguous } = VERB_INDEX;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.protected) continue;
    const text = tok.text;
    if (text.includes(ZWNJ)) continue;

    // 1. Attached form
    let prefix: string | null = null;
    if (text.startsWith("نمی")) prefix = "نمی";
    else if (text.startsWith("می")) prefix = "می";
    if (prefix && text.length > prefix.length + 1) {
      const rest = text.slice(prefix.length);
      if (isVerbForm(rest, forms)) {
        edits.push({
          start: tok.start,
          end: tok.end,
          replacement: prefix + ZWNJ + rest,
          category: "prefix",
          confidence: CONF_HIGH,
          rule: "prefix-attached",
          priority: 50,
        });
        continue;
      }
    }

    // 2. Spaced form
    if (text === "می" || text === "نمی") {
      const next = tokens[i + 1];
      if (!next || next.protected) continue;
      if (!gapIsSpaces(working, tok, next)) continue;
      if (next.text.includes(ZWNJ)) continue;
      if (!isVerbForm(next.text, forms)) continue;

      // Wine reading of «می» before verbs like خورد / نوشید / چشید
      if (ambiguous.has(next.text) && text === "می") {
        const prev = tokens[i - 1];
        const wineContext = prev !== undefined && !prev.protected && gapIsSpaces(working, prev, tok) && WINE_CONTEXT.has(prev.text);
        if (wineContext) continue; // low confidence → no change, no suggestion
        edits.push({
          start: tok.start,
          end: next.end,
          replacement: text + ZWNJ + next.text,
          category: "prefix",
          confidence: CONF_MEDIUM,
          rule: "prefix-spaced-suggestion",
          priority: 50,
        });
        continue;
      }

      edits.push({
        start: tok.start,
        end: next.end,
        replacement: text + ZWNJ + next.text,
        category: "prefix",
        confidence: CONF_HIGH,
        rule: "prefix-spaced",
        priority: 50,
      });
    }
  }

  return edits;
}

function isVerbForm(rest: string, forms: Set<string>): boolean {
  if (rest.length < 2) return false;
  return forms.has(rest);
}
