import { CONF_HIGH, CONF_MEDIUM } from "../core/confidence";
import { COLLOQUIAL_INDEX, VERB_INDEX } from "../core/dictionaries";
import { gapIsSpaces } from "../core/matcher";
import { unifyChars, ZWNJ } from "../core/normalizer";
import type { Token } from "../core/tokenizer";
import type { Edit } from "../core/types";

/** Verb preverbs that can come before «می» / «نمی» (درمی‌یابیم، برمی‌گردد، ...). */
const PREVERBS = ["در", "بر", "باز", "فرو", "وا", "فرا", "پس"];

/** Words that, right before «می», make the wine reading of «می» likely. */
const WINE_CONTEXT = new Set(
  ["یک", "این", "آن", "جام", "لیوان", "باده", "شراب", "پیمانه", "ساقی", "کوزه", "خم", "پیاله", "جرعه", "نوش", "اندر", "قدح"].map(
    (w) => unifyChars(w).text,
  ),
);

/**
 * Prefix rule for «می» / «نمی».
 *
 * Attached (میکند، نمیرود، میخواهم، میرم، میتونم): a change is made only when the
 * remainder is a conjugated verb form from the formal or colloquial verb lexicon.
 * Colloquial forms keep the user's own spelling; only a ZWNJ is added. Words in the
 * non-verb list (میانه، میدان، میراث، میری، ...) are never touched, and ambiguous
 * colloquial forms only produce a suggestion.
 *
 * Spaced (می کند، نمی رود، می رم): the next token must be a conjugated verb form. When that
 * medium-confidence suggestion, and in a clear wine context it is not proposed at all.
 */
export function collectPrefixEdits(working: string, tokens: Token[]): Edit[] {
  const edits: Edit[] = [];
  const { forms, ambiguous } = VERB_INDEX;
  const {
    forms: colloquialForms,
    ambiguous: colloquialAmbiguous,
    nonVerbs: colloquialNonVerbs,
  } = COLLOQUIAL_INDEX;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.protected) continue;
    const text = tok.text;
    if (text.includes(ZWNJ)) continue;
    if (colloquialNonVerbs.has(text)) continue;

    // 1. Attached form (also with a verb preverb, e.g. برمیگشتیم)
    let prefix: string | null = null;
    let preverbAttached = false;
    if (text.startsWith("نمی")) prefix = "نمی";
    else if (text.startsWith("می")) prefix = "می";
    else {
      for (const pv of PREVERBS) {
        if (text.startsWith(pv + "نمی")) {
          prefix = pv + "نمی";
          preverbAttached = true;
          break;
        }
        if (text.startsWith(pv + "می")) {
          prefix = pv + "می";
          preverbAttached = true;
          break;
        }
      }
    }
    if (prefix && text.length > prefix.length + 1) {
      const rest = text.slice(prefix.length);
      const formal = isVerbForm(rest, forms);
      const colloquial = !preverbAttached && !formal && colloquialForms.has(rest);
      if (formal || colloquial) {
        const isAmbiguous = colloquialAmbiguous.has(rest);
        edits.push({
          start: tok.start,
          end: tok.end,
          replacement: prefix + ZWNJ + rest,
          category: "prefix",
          confidence: isAmbiguous ? CONF_MEDIUM : CONF_HIGH,
          rule: formal
            ? isAmbiguous
              ? "prefix-ambiguous-suggestion"
              : "prefix-attached"
            : isAmbiguous
              ? "prefix-colloquial-suggestion"
              : "prefix-colloquial-attached",
          priority: 50,
        });
        continue;
      }
    }

    // 2. Spaced form (می / نمی, also after a verb preverb such as «درمی»)
    const preverb = text === "می" || text === "نمی" ? "" : PREVERBS.find((p) => text === p + "می" || text === p + "نمی");
    if (text === "می" || text === "نمی" || preverb !== undefined) {
      const next = tokens[i + 1];
      if (!next || next.protected) continue;
      if (!gapIsSpaces(working, tok, next)) continue;
      if (next.text.includes(ZWNJ)) continue;
      if (colloquialNonVerbs.has(next.text)) continue;
      const formal = isVerbForm(next.text, forms);
      const colloquial = !formal && colloquialForms.has(next.text);
      if (!formal && !colloquial) continue;

      // Colloquial ambiguous forms (e.g. «مونم») are only proposed, never auto-applied
      if (colloquial && colloquialAmbiguous.has(next.text)) {
        if (text === "می") {
          const prev = tokens[i - 1];
          const wineContext = prev !== undefined && !prev.protected && gapIsSpaces(working, prev, tok) && WINE_CONTEXT.has(prev.text);
          if (wineContext) continue;
        }
        edits.push({
          start: tok.start,
          end: next.end,
          replacement: text + ZWNJ + next.text,
          category: "prefix",
          confidence: CONF_MEDIUM,
          rule: "prefix-colloquial-spaced-suggestion",
          priority: 50,
        });
        continue;
      }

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
        rule: formal ? "prefix-spaced" : "prefix-colloquial-spaced",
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
