import { CONF_PREFERENCE } from "../core/confidence";
import { phraseAt } from "../core/matcher";
import { stripKey } from "../core/normalizer";
import type { Token } from "../core/tokenizer";
import type { Edit, Preference, PreferenceMode } from "../core/types";

export const PREFERENCE_MODES: PreferenceMode[] = ["joined", "zwnj", "space", "custom"];

export const MODE_LABELS: Record<PreferenceMode, string> = {
  joined: "سرهم",
  zwnj: "با نیم‌فاصله",
  space: "با فاصله",
  custom: "دستی",
};

/** All spellings that the engine recognises for a preference. */
export function preferenceVariants(pref: Preference): string[] {
  const list = [pref.joined, pref.zwnj, pref.space, pref.custom].filter(
    (v): v is string => typeof v === "string" && v.trim() !== "",
  );
  return Array.from(new Set(list.map((v) => v.trim())));
}

/** The spelling the user chose, or null when it is missing. */
export function resolvePreferenceTarget(pref: Preference): string | null {
  switch (pref.selected) {
    case "joined":
      return pref.joined?.trim() || null;
    case "zwnj":
      return pref.zwnj?.trim() || null;
    case "space":
      return pref.space?.trim() || null;
    case "custom":
      return pref.custom?.trim() || null;
    default:
      return null;
  }
}

function wordCount(s: string): number {
  const parts = s.trim().split(/[\s\u200C]+/).filter(Boolean);
  return Math.max(1, parts.length);
}

export interface PreferenceIndexEntry {
  target: string;
  pref: Preference;
}

export interface PreferenceIndex {
  map: Map<string, PreferenceIndexEntry>;
  maxTokens: number;
}

export function buildPreferenceIndex(preferences: Preference[]): PreferenceIndex {
  const map = new Map<string, PreferenceIndexEntry>();
  let maxTokens = 1;
  for (const pref of preferences) {
    const target = resolvePreferenceTarget(pref);
    if (!target) continue;
    for (const variant of preferenceVariants(pref)) {
      const key = stripKey(variant);
      if (!key) continue;
      map.set(key, { target, pref });
      maxTokens = Math.max(maxTokens, wordCount(variant));
    }
  }
  return { map, maxTokens: Math.min(maxTokens, 5) };
}

export interface PreferenceRuleResult {
  edits: Edit[];
  /** Keys managed by a preference; compound lookups skip them. */
  keys: Set<string>;
}

/**
 * Applies user preferences. A preference can match any of its spellings
 * (including multi-word phrases) and rewrites it to the chosen spelling.
 */
export function collectPreferenceEdits(
  working: string,
  tokens: Token[],
  preferences: Preference[],
): PreferenceRuleResult {
  const index = buildPreferenceIndex(preferences);
  const edits: Edit[] = [];
  const consumed = new Set<number>();
  const keys = new Set(index.map.keys());

  for (let i = 0; i < tokens.length; i++) {
    if (consumed.has(i) || tokens[i].protected) continue;
    for (let n = index.maxTokens; n >= 1; n--) {
      const phrase = phraseAt(working, tokens, i, n);
      if (!phrase) continue;
      let overlaps = false;
      for (let k = 0; k < n; k++) {
        if (consumed.has(phrase.tokenStart + k)) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;
      const key = tokens
        .slice(phrase.tokenStart, phrase.tokenStart + n)
        .map((t) => stripKey(t.text))
        .join("");
      const entry = index.map.get(key);
      if (!entry) continue;
      for (let k = 0; k < n; k++) consumed.add(phrase.tokenStart + k);
      const original = working.slice(phrase.start, phrase.end);
      if (original !== entry.target) {
        edits.push({
          start: phrase.start,
          end: phrase.end,
          replacement: entry.target,
          category: entry.pref.category ?? "compound",
          confidence: CONF_PREFERENCE,
          rule: `preference:${entry.pref.id}`,
          priority: 80,
        });
      }
      break;
    }
  }

  return { edits, keys };
}

/** Creates a preference with a unique id. */
export function createPreference(input: Omit<Preference, "id">, existing: Preference[] = []): Preference {
  let id = "";
  do {
    id = `pref-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  } while (existing.some((p) => p.id === id));
  return {
    id,
    title: input.title.trim(),
    joined: input.joined?.trim() || undefined,
    zwnj: input.zwnj?.trim() || undefined,
    space: input.space?.trim() || undefined,
    custom: input.custom?.trim() || undefined,
    selected: input.selected,
    category: input.category ?? "compound",
  };
}

export function updatePreference(list: Preference[], id: string, patch: Partial<Omit<Preference, "id">>): Preference[] {
  return list.map((p) => {
    if (p.id !== id) return p;
    const next: Preference = { ...p, ...patch, id: p.id };
    next.title = (next.title ?? "").trim();
    next.joined = next.joined?.trim() || undefined;
    next.zwnj = next.zwnj?.trim() || undefined;
    next.space = next.space?.trim() || undefined;
    next.custom = next.custom?.trim() || undefined;
    return next;
  });
}

export function removePreference(list: Preference[], id: string): Preference[] {
  return list.filter((p) => p.id !== id);
}

/** A preference is usable when it has a title, a target for the selected mode and at least one spelling. */
export function validatePreference(pref: Omit<Preference, "id">): string | null {
  if (!pref.title || !pref.title.trim()) return "عنوان ترجیح را وارد کنید.";
  if (!resolvePreferenceTarget(pref as Preference)) {
    return `شکل نوشتاری «${MODE_LABELS[pref.selected]}» را وارد کنید یا حالت دیگری را انتخاب کنید.`;
  }
  if (preferenceVariants(pref as Preference).length === 0) return "حداقل یک شکل نوشتاری لازم است.";
  return null;
}
