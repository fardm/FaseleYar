import verbsJson from "../dictionaries/verbs.json";
import colloquialJson from "../dictionaries/colloquial-verbs.json";
import ezafeJson from "../dictionaries/ezafe.json";
import compoundsJson from "../dictionaries/compounds.json";
import suffixExceptionsJson from "../dictionaries/suffix-exceptions.json";
import preverbVerbsJson from "../dictionaries/preverb-verbs.json";
import { stripKey } from "./normalizer";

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

export function presentFormsOf(verb: VerbEntry): string[] {
  if (verb.presentForms && verb.presentForms.length > 0) return verb.presentForms;
  const stem = verb.present;
  if (stem.endsWith("ا") || stem.endsWith("آ")) {
    return GLIDE_ENDINGS.map((e) => stem + e);
  }
  return PRESENT_ENDINGS.map((e) => stem + e);
}

export function pastFormsOf(verb: VerbEntry): string[] {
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

interface PreverbVerbEntry extends VerbEntry {
  preverb: string;
}

export interface PreverbVerbIndex {
  /** Forms of the verb part (after the preverb) for one preverb */
  forms: Set<string>;
  /** Forms that may also read as non-verbs; propose them only */
  ambiguous: Set<string>;
}

/** Approved preverb + verb pairs; forms are generated from stems after the preverb. */
function buildPreverbVerbIndex(): Map<string, PreverbVerbIndex> {
  const map = new Map<string, PreverbVerbIndex>();
  for (const verb of (preverbVerbsJson as { verbs: PreverbVerbEntry[] }).verbs) {
    let bucket = map.get(verb.preverb);
    if (!bucket) {
      bucket = { forms: new Set<string>(), ambiguous: new Set<string>() };
      map.set(verb.preverb, bucket);
    }
    for (const f of [...presentFormsOf(verb), ...pastFormsOf(verb)]) {
      if (!f) continue;
      bucket.forms.add(f);
      if (verb.ambiguous) bucket.ambiguous.add(f);
    }
  }
  return map;
}

export const PREVERB_VERB_INDEX: Map<string, PreverbVerbIndex> = buildPreverbVerbIndex();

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
      const form = f;
      if (form) forms.add(form);
    }
  }
  return {
    forms,
    ambiguous: new Set(doc.ambiguousForms),
    nonVerbs: new Set(doc.nonVerbs),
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
export const EZAFE_SILENT_HE = new Set<string>(ezafeDoc.silentHe);
export const EZAFE_PRONOUNCED_HE = new Set<string>(ezafeDoc.pronouncedHe);
export const EZAFE_INDEFINITE_HE = new Set<string>(ezafeDoc.indefiniteHe);
export const EZAFE_LETTER_CONTEXT = new Set<string>(ezafeDoc.letterContext);

export function buildCompoundMap(): Map<string, string> {
  const map = new Map<string, string>();
  for (const entry of compoundsJson.entries as CompoundEntry[]) {
    const form = entry.form;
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
