import verbsJson from "../dictionaries/verbs.json";
import colloquialJson from "../dictionaries/colloquial-verbs.json";
import ezafeJson from "../dictionaries/ezafe.json";
import compoundsJson from "../dictionaries/compounds.json";
import suffixExceptionsJson from "../dictionaries/suffix-exceptions.json";
import { stripKey, unifyChars } from "./normalizer";

interface VerbEntry {
  infinitive: string;
  past: string;
  present: string;
  presentForms?: string[];
  ambiguous?: boolean;
}

interface CompoundEntry {
  form: string;
  aliases?: string[];
}

const PAST_ENDINGS = ["م", "ی", "", "یم", "ید", "ند"];
const PRESENT_ENDINGS = ["م", "ی", "د", "یم", "ید", "ند"];
// Stems ending in ا/آ take a ی glide before the ending (نما + ید → نماید، آ + یند → آیند).
const GLIDE_ENDINGS = ["یم", "یی", "ید", "ییم", "یید", "یند"];

function presentFormsOf(verb: VerbEntry): string[] {
  if (verb.presentForms && verb.presentForms.length > 0) return verb.presentForms;
  const stem = verb.present;
  if (stem.endsWith("ا") || stem.endsWith("آ")) {
    return GLIDE_ENDINGS.map((e) => stem + e);
  }
  return PRESENT_ENDINGS.map((e) => stem + e);
}

function pastFormsOf(verb: VerbEntry): string[] {
  return PAST_ENDINGS.map((e) => verb.past + e);
}

export interface VerbFormIndex {
  /** All simple conjugated forms that can follow می / نمی */
  forms: Set<string>;
  /** Forms that could also be read as a verb after the noun «می» (wine) */
  ambiguous: Set<string>;
}

function buildVerbIndex(): VerbFormIndex {
  const forms = new Set<string>();
  const ambiguous = new Set<string>();
  for (const verb of verbsJson.verbs as VerbEntry[]) {
    const list = [...presentFormsOf(verb), ...pastFormsOf(verb)];
    for (const f of list) {
      if (!f) continue;
      forms.add(f);
      if (verb.ambiguous) ambiguous.add(f);
    }
  }
  return { forms, ambiguous };
}

export const VERB_INDEX: VerbFormIndex = buildVerbIndex();

interface ColloquialDocument {
  nonVerbs: string[];
  ambiguousForms: string[];
  verbs: Array<{ infinitive: string; forms: string[] }>;
}

export interface ColloquialIndex {
  /** Colloquial forms that can follow می / نمی */
  forms: Set<string>;
  /** Forms that are also used as non-verbs or names; propose them only */
  ambiguous: Set<string>;
  /** Whole tokens that start with می / نمی but are never verbs */
  nonVerbs: Set<string>;
}

function buildColloquialIndex(): ColloquialIndex {
  const doc = colloquialJson as ColloquialDocument;
  const forms = new Set<string>();
  for (const verb of doc.verbs) {
    for (const f of verb.forms) {
      const form = unifyChars(f).text;
      if (form) forms.add(form);
    }
  }
  return {
    forms,
    ambiguous: new Set(doc.ambiguousForms.map((f) => unifyChars(f).text)),
    nonVerbs: new Set(doc.nonVerbs.map((w) => unifyChars(w).text)),
  };
}

export const COLLOQUIAL_INDEX: ColloquialIndex = buildColloquialIndex();

interface EzafeDocument {
  silentHe: string[];
  pronouncedHe: string[];
  indefiniteHe: string[];
  letterContext: string[];
}

const ezafeDoc = ezafeJson as EzafeDocument;
export const EZAFE_SILENT_HE = new Set<string>(ezafeDoc.silentHe.map((w) => unifyChars(w).text));
export const EZAFE_PRONOUNCED_HE = new Set<string>(ezafeDoc.pronouncedHe.map((w) => unifyChars(w).text));
export const EZAFE_INDEFINITE_HE = new Set<string>(ezafeDoc.indefiniteHe.map((w) => unifyChars(w).text));
export const EZAFE_LETTER_CONTEXT = new Set<string>(ezafeDoc.letterContext.map((w) => unifyChars(w).text));

export function buildCompoundMap(): Map<string, string> {
  const map = new Map<string, string>();
  for (const entry of compoundsJson.entries as CompoundEntry[]) {
    const form = unifyChars(entry.form).text;
    map.set(stripKey(form), form);
    for (const alias of entry.aliases ?? []) {
      const key = stripKey(alias);
      if (key && key !== stripKey(form)) map.set(key, form);
    }
  }
  return map;
}

export const COMPOUND_MAP: Map<string, string> = buildCompoundMap();

export const NO_PLURAL_SUFFIX = new Set<string>(suffixExceptionsJson.noPluralSuffix.map(stripKey));
export const NO_COMPARATIVE_SUFFIX = new Set<string>(suffixExceptionsJson.noComparativeSuffix.map(stripKey));
export const ADJECTIVES = new Set<string>(suffixExceptionsJson.adjectives.map(stripKey));
// Bases that make an attached «های» ambiguous (خانهای could be خانه‌ای) → leave untouched.
export const NO_PLURAL_BASE = new Set<string>(["خان"]);
