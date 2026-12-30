import { VERB_INDEX } from "../core/dictionaries";
import { gapIsSpaces } from "../core/matcher";
import { isPersianWord, ZWNJ } from "../core/normalizer";
import type { Token } from "../core/tokenizer";
import type { Edit } from "../core/types";

import verbsJson from "../dictionaries/verbs.json";
import colloquialJson from "../dictionaries/colloquial-verbs.json";

const STOP_WORDS = new Set([
  "من", "تو", "او", "ما", "شما", "ایشان", "وی",
  "این", "آن", "آنها", "اینها",
  "در", "به", "از", "با", "تا", "بر", "را", "هم", "یا", "اما", "اگر", "چون", "پس", "نه",
  "زیر", "روی", "بین", "پیش", "پس", "طی", "علاوه", "بدون", "مانند", "مثل", "غیر",
  "که", "چه", "چرا", "کی", "کجا", "کدام", "چند", "چگونه",
  "همه", "هیچ", "هر", "برخی", "بسیار", "بسی",
  "می", "نمی",
  "ها", "های", "هایی", "تر", "ترین",
]);

const VERB_INFINITIVES = new Set<string>();
for (const v of (verbsJson as { verbs: Array<{ infinitive: string }> }).verbs) {
  if (v.infinitive) VERB_INFINITIVES.add(v.infinitive);
}
for (const v of (colloquialJson as { verbs: Array<{ infinitive: string }> }).verbs) {
  if (v.infinitive) VERB_INFINITIVES.add(v.infinitive);
}

const LIGHT_VERB_TOKENS = new Set(["کردن", "بودن", "دادن", "شدن"]);

export function collectLightVerbEdits(working: string, tokens: Token[]): Edit[] {
  const edits: Edit[] = [];

  for (let i = 1; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.protected) continue;
    if (!LIGHT_VERB_TOKENS.has(tok.text)) continue;

    const prev = tokens[i - 1];
    if (!prev || prev.protected) continue;
    if (!gapIsSpaces(working, prev, tok)) continue;

    const base = prev.text;
    if (base.length < 2 || base.includes(ZWNJ)) continue;
    if (!isPersianWord(base)) continue;
    if (STOP_WORDS.has(base)) continue;
    if (VERB_INFINITIVES.has(base)) continue;
    if (VERB_INDEX.forms.has(base)) continue;

    const replacement = base + ZWNJ + tok.text;
    edits.push({
      start: prev.start,
      end: tok.end,
      replacement,
      category: "compound",
      confidence: 0.9,
      rule: "light-verb",
      priority: 55,
    });
  }

  return edits;
}