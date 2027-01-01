import { CONF_HIGH, CONF_MEDIUM } from "../core/confidence";
import { COLLOQUIAL_INDEX, PREVERB_VERB_INDEX, VERB_INDEX } from "../core/dictionaries";
import { gapIsSpaces } from "../core/matcher";
import { ZWNJ } from "../core/normalizer";
import type { Token } from "../core/tokenizer";
import type { Edit } from "../core/types";

/** Verb preverbs that can come before «می» / «نمی» (درمی‌یابیم، برمی‌گردد، ...). */
const PREVERBS = ["در", "بر", "باز", "فرو", "وا", "فرا", "پس"];

/** Words that, right before «می», make the wine reading of «می» likely. */
const WINE_CONTEXT = new Set(
  ["یک", "این", "آن", "جام", "لیوان", "باده", "شراب", "پیمانه", "ساقی", "کوزه", "خم", "پیاله", "جرعه", "نوش", "اندر", "قدح"],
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

  edits.push(...collectPreverbSpacedEdits(working, tokens));
  return edits;
}

/**
 * Spaced preverb form: «پیشوند + می/نمی + فعل» (بر می گردد، در نمی آید) and
 * «پیشوند + می‌فعل» (بر می‌گردد). Only approved preverb + verb pairs from
 * PREVERB_VERB_INDEX are changed, so «در می زند» stays untouched.
 * The preverb never changes: it joins «می» without ZWNJ, and «می» joins the verb with ZWNJ.
 */
function collectPreverbSpacedEdits(working: string, tokens: Token[]): Edit[] {
  const edits: Edit[] = [];

  const addEdit = (
    start: number,
    end: number,
    preverb: string,
    miPart: string,
    verbText: string,
    bucket: { forms: Set<string>; ambiguous: Set<string> },
  ) => {
    if (!bucket.forms.has(verbText)) return;
    const isAmbiguous = bucket.ambiguous.has(verbText);
    edits.push({
      start,
      end,
      replacement: preverb + miPart + ZWNJ + verbText,
      category: "prefix",
      confidence: isAmbiguous ? CONF_MEDIUM : CONF_HIGH,
      rule: isAmbiguous ? "preverb-spaced-suggestion" : "preverb-spaced",
      priority: 55,
    });
  };

  for (let i = 0; i < tokens.length; i++) {
    const pvTok = tokens[i];
    if (pvTok.protected) continue;
    if (!PREVERBS.includes(pvTok.text)) continue;
    const bucket = PREVERB_VERB_INDEX.get(pvTok.text);
    if (!bucket) continue;
    const next = tokens[i + 1];
    if (!next || next.protected || !gapIsSpaces(working, pvTok, next)) continue;

    // Case A: پیشوند + «می/نمی» + فعل (سه کلمه)
    if (next.text === "می" || next.text === "نمی") {
      const verbTok = tokens[i + 2];
      if (!verbTok || verbTok.protected) continue;
      if (!gapIsSpaces(working, next, verbTok)) continue;
      if (verbTok.text.includes(ZWNJ)) continue;
      addEdit(pvTok.start, verbTok.end, pvTok.text, next.text, verbTok.text, bucket);
      continue;
    }

    // Case B/C: پیشوند + «می‌فعل» یا «میفعل» (دو کلمه)
    let miPart: string | null = null;
    let rest: string | null = null;
    if (next.text.includes(ZWNJ)) {
      const z = next.text.indexOf(ZWNJ);
      const head = next.text.slice(0, z);
      const tail = next.text.slice(z + 1);
      if ((head === "می" || head === "نمی") && tail && !tail.includes(ZWNJ)) {
        miPart = head;
        rest = tail;
      }
    } else if (next.text.startsWith("نمی") && next.text.length > 3) {
      miPart = "نمی";
      rest = next.text.slice(3);
    } else if (next.text.startsWith("می") && next.text.length > 2) {
      miPart = "می";
      rest = next.text.slice(2);
    }
    if (miPart && rest) {
      addEdit(pvTok.start, next.end, pvTok.text, miPart, rest, bucket);
    }
  }

  return edits;
}

function isVerbForm(rest: string, forms: Set<string>): boolean {
  if (rest.length < 2) return false;
  return forms.has(rest);
}
