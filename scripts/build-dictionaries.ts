/**
 * Dictionary build / validation script.
 *
 * Run with:  npm run dict:build   (Node 22.18+ / 24 runs TypeScript directly)
 *
 * What it does:
 *  1. Reads the source dictionaries in src/dictionaries/.
 *  2. Validates them (stems, duplicate keys, alias collisions, preference targets,
 *     suffix exception lists).
 *  3. Regenerates the verb form index with the same conjugation rules as the engine
 *     and prints a summary.
 *  4. Writes the dictionaries back in a deterministic, sorted, de-duplicated form.
 *
 * Exit code 1 on any validation error.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const dictDir = join(here, "..", "src", "dictionaries");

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

const ZWNJ = "\u200C";
const PERSIAN_WORD = /^[\u0621-\u063A\u0641-\u064A\u066E-\u06D3\u200C]+$/;

const errors: string[] = [];
const fail = (msg: string) => errors.push(msg);

function stripKey(s: string): string {
  return s.replace(/[\u200C\s]+/g, "");
}

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(join(dictDir, file), "utf8")) as T;
}

function writeJson(file: string, data: unknown): void {
  writeFileSync(join(dictDir, file), JSON.stringify(data, null, 2) + "\n", "utf8");
}

// ---------------------------------------------------------------------------
// 1. Verbs
// ---------------------------------------------------------------------------

const PAST_ENDINGS = ["م", "ی", "", "یم", "ید", "ند"];
const PRESENT_ENDINGS = ["م", "ی", "د", "یم", "ید", "ند"];
const GLIDE_ENDINGS = ["یم", "یی", "ید", "ییم", "یید", "یند"];

function presentFormsOf(v: VerbEntry): string[] {
  if (v.presentForms && v.presentForms.length > 0) return v.presentForms;
  if (v.present.endsWith("ا") || v.present.endsWith("آ")) return GLIDE_ENDINGS.map((e) => v.present + e);
  return PRESENT_ENDINGS.map((e) => v.present + e);
}

function pastFormsOf(v: VerbEntry): string[] {
  return PAST_ENDINGS.map((e) => v.past + e);
}

const verbsDoc = readJson<{ version: number; description?: string; verbs: VerbEntry[] }>("verbs.json");
const seenInfinitives = new Set<string>();
const seenForms = new Map<string, string>();
const verbs: VerbEntry[] = [];
let formCount = 0;
let ambiguousCount = 0;

for (const v of verbsDoc.verbs) {
  if (!v.infinitive || !PERSIAN_WORD.test(v.infinitive)) fail(`verb: infinitive نامعتبر: ${JSON.stringify(v)}`);
  if (!v.past || !PERSIAN_WORD.test(v.past)) fail(`verb: past stem نامعتبر برای ${v.infinitive}`);
  if (!v.present || !PERSIAN_WORD.test(v.present)) fail(`verb: present stem نامعتبر برای ${v.infinitive}`);
  if (seenInfinitives.has(v.infinitive)) {
    fail(`verb: مصدر تکراری: ${v.infinitive}`);
    continue;
  }
  seenInfinitives.add(v.infinitive);

  const entry: VerbEntry = { infinitive: v.infinitive, past: v.past, present: v.present };
  if (v.presentForms) entry.presentForms = v.presentForms;
  if (v.ambiguous) entry.ambiguous = true;

  const forms = [...presentFormsOf(entry), ...pastFormsOf(entry)].filter(Boolean);
  // Forms are keyed by the *verb*; a form shared by two verbs (e.g. برد from بردن/بریدن) is fine.
  for (const f of forms) {
    if (!PERSIAN_WORD.test(f)) fail(`verb: form نامعتبر «${f}» برای ${v.infinitive}`);
    formCount++;
    if (entry.ambiguous) ambiguousCount++;
    if (!seenForms.has(f)) seenForms.set(f, v.infinitive);
  }
  verbs.push(entry);
}

verbs.sort((a, b) => a.infinitive.localeCompare(b.infinitive, "fa"));
writeJson("verbs.json", { version: verbsDoc.version ?? 1, description: verbsDoc.description, verbs });

// ---------------------------------------------------------------------------
// 1b. Colloquial verb forms
// ---------------------------------------------------------------------------

const colloquialDoc = readJson<{
  version: number;
  description?: string;
  nonVerbs: string[];
  ambiguousForms: string[];
  verbs: Array<{ infinitive: string; forms: string[] }>;
}>("colloquial-verbs.json");
const colloquialClean: typeof colloquialDoc = {
  version: colloquialDoc.version ?? 1,
  description: colloquialDoc.description,
  nonVerbs: [],
  ambiguousForms: [],
  verbs: [],
};
const seenColloquial = new Set<string>();
const nonVerbs = new Set<string>();
for (const w of colloquialDoc.nonVerbs) {
  const word = String(w).trim();
  if (!word) { fail("colloquial: nonVerb خالی"); continue; }
  if (!PERSIAN_WORD.test(word)) { fail(`colloquial: nonVerb نامعتبر «${word}»`); continue; }
  if (nonVerbs.has(word)) { fail(`colloquial: nonVerb تکراری «${word}»`); continue; }
  nonVerbs.add(word);
  colloquialClean.nonVerbs.push(word);
}
for (const f of colloquialDoc.ambiguousForms) {
  const form = String(f).trim();
  if (!form) { fail("colloquial: ambiguousForm خالی"); continue; }
  if (!PERSIAN_WORD.test(form)) { fail(`colloquial: ambiguousForm نامعتبر «${form}»`); continue; }
  colloquialClean.ambiguousForms.push(form);
}
const seenInfinitivesCol = new Set<string>();
let colloquialFormCount = 0;
for (const v of colloquialDoc.verbs) {
  const infinitive = String(v.infinitive).trim();
  if (!infinitive || !PERSIAN_WORD.test(infinitive)) { fail(`colloquial: مصدر نامعتبر «${v.infinitive}»`); continue; }
  if (seenInfinitivesCol.has(infinitive)) { fail(`colloquial: مصدر تکراری «${infinitive}»`); continue; }
  seenInfinitivesCol.add(infinitive);
  const forms: string[] = [];
  for (const raw of v.forms) {
    const form = String(raw).trim();
    if (!form) continue;
    if (!PERSIAN_WORD.test(form)) { fail(`colloquial: صورت نامعتبر «${form}» برای ${infinitive}`); continue; }
    if (seenColloquial.has(form)) { fail(`colloquial: صورت تکراری «${form}» برای ${infinitive}`); continue; }
    seenColloquial.add(form);
    forms.push(form);
    colloquialFormCount++;
  }
  colloquialClean.verbs.push({ infinitive, forms });
}
colloquialClean.nonVerbs.sort((a, b) => a.localeCompare(b, "fa"));
colloquialClean.ambiguousForms = Array.from(new Set(colloquialClean.ambiguousForms)).sort((a, b) => a.localeCompare(b, "fa"));
colloquialClean.verbs.sort((a, b) => a.infinitive.localeCompare(b.infinitive, "fa"));
writeJson("colloquial-verbs.json", colloquialClean);

// ---------------------------------------------------------------------------
// 1c. Preverb + verb pairs (spaced preverb forms)
// ---------------------------------------------------------------------------

const PREVERBS = ["در", "بر", "باز", "فرو", "وا", "فرا", "پس"];
const preverbDoc = readJson<{
  version: number;
  description?: string;
  verbs: Array<VerbEntry & { preverb: string }>;
}>("preverb-verbs.json");
const preverbVerbs: Array<VerbEntry & { preverb: string }> = [];
const seenPreverbKeys = new Set<string>();
let preverbFormCount = 0;

for (const v of preverbDoc.verbs) {
  const preverb = String(v.preverb ?? "").trim();
  if (!PREVERBS.includes(preverb)) {
    fail(`preverb: پیشوند نامعتبر «${v.preverb}» برای ${v.infinitive}`);
    continue;
  }
  if (!v.infinitive || !PERSIAN_WORD.test(v.infinitive)) {
    fail(`preverb: infinitive نامعتبر: ${JSON.stringify(v)}`);
    continue;
  }
  if (!v.past || !PERSIAN_WORD.test(v.past)) fail(`preverb: past stem نامعتبر برای ${v.infinitive}`);
  if (!v.present || !PERSIAN_WORD.test(v.present)) fail(`preverb: present stem نامعتبر برای ${v.infinitive}`);
  const key = `${preverb}:${v.infinitive}`;
  if (seenPreverbKeys.has(key)) {
    fail(`preverb: تکراری «${preverb} + ${v.infinitive}»`);
    continue;
  }
  seenPreverbKeys.add(key);

  const entry: VerbEntry & { preverb: string } = {
    infinitive: v.infinitive,
    preverb,
    past: v.past,
    present: v.present,
  };
  if (v.presentForms && v.presentForms.length > 0) {
    for (const f of v.presentForms) {
      if (!f || !PERSIAN_WORD.test(f)) fail(`preverb: presentForm نامعتبر «${f}» برای ${v.infinitive}`);
    }
    entry.presentForms = v.presentForms;
  }
  if (v.ambiguous) entry.ambiguous = true;

  for (const f of [...presentFormsOf(entry), ...pastFormsOf(entry)]) {
    if (!f) continue;
    if (!PERSIAN_WORD.test(f)) fail(`preverb: form نامعتبر «${f}» برای ${v.infinitive}`);
    preverbFormCount++;
  }
  preverbVerbs.push(entry);
}

preverbVerbs.sort(
  (a, b) => a.preverb.localeCompare(b.preverb, "fa") || a.infinitive.localeCompare(b.infinitive, "fa"),
);
writeJson("preverb-verbs.json", {
  version: preverbDoc.version ?? 1,
  description: preverbDoc.description,
  verbs: preverbVerbs,
});

// ---------------------------------------------------------------------------
// 2. Compounds
// ---------------------------------------------------------------------------

const compoundsDoc = readJson<{ version: number; description?: string; entries: CompoundEntry[] }>("compounds.json");
const keyOwner = new Map<string, string>();
const compounds: CompoundEntry[] = [];
const seenCompoundForms = new Set<string>();

for (const entry of compoundsDoc.entries) {
  const form = entry.form.trim();
  if (!form) {
    fail("compound: مدخل خالی");
    continue;
  }
  if (/\s/.test(form)) fail(`compound: شکل استاندارد نباید فاصله داشته باشد: «${form}»`);
  if (!PERSIAN_WORD.test(form)) fail(`compound: شکل استاندارد نامعتبر: «${form}»`);
  if (seenCompoundForms.has(form)) {
    fail(`compound: مدخل تکراری: «${form}»`);
    continue;
  }
  seenCompoundForms.add(form);

  const keys = new Set<string>([stripKey(form)]);
  for (const alias of entry.aliases ?? []) {
    const key = stripKey(alias);
    if (!key) {
      fail(`compound: نام مستعار خالی برای «${form}»`);
      continue;
    }
    if (key === stripKey(form)) {
      fail(`compound: نام مستعار «${alias}» کلید یکسانی با «${form}» دارد و لازم نیست`);
      continue;
    }
    keys.add(key);
  }
  for (const key of keys) {
    if (key.length < 2) fail(`compound: کلید خیلی کوتاه «${key}» برای «${form}»`);
    const owner = keyOwner.get(key);
    if (owner && owner !== form) {
      fail(`compound: تداخل کلید «${key}» بین «${owner}» و «${form}»`);
    } else {
      keyOwner.set(key, form);
    }
  }

  const clean: CompoundEntry = { form };
  if (entry.aliases && entry.aliases.length > 0) {
    clean.aliases = Array.from(new Set(entry.aliases.map((a) => String(a).trim()))).sort((a, b) => a.localeCompare(b, "fa"));
  }
  compounds.push(clean);
}

compounds.sort((a, b) => a.form.localeCompare(b.form, "fa"));
writeJson("compounds.json", { version: compoundsDoc.version ?? 1, description: compoundsDoc.description, entries: compounds });

// ---------------------------------------------------------------------------
// 4. Suffix exceptions
// ---------------------------------------------------------------------------

const suffixDoc = readJson<{
  version: number;
  description?: string;
  noPluralSuffix: string[];
  noComparativeSuffix: string[];
  adjectives: string[];
}>("suffix-exceptions.json");

function cleanList(name: string, list: string[]): string[] {
  const out = new Set<string>();
  for (const raw of list) {
    const w = String(raw).trim();
    if (!w) continue;
    if (!PERSIAN_WORD.test(w)) {
      fail(`suffix.${name}: واژه نامعتبر «${w}»`);
      continue;
    }
    out.add(w);
  }
  return Array.from(out).sort((a, b) => a.localeCompare(b, "fa"));
}

const suffixClean = {
  version: suffixDoc.version ?? 1,
  description: suffixDoc.description,
  noPluralSuffix: cleanList("noPluralSuffix", suffixDoc.noPluralSuffix),
  noComparativeSuffix: cleanList("noComparativeSuffix", suffixDoc.noComparativeSuffix),
  adjectives: cleanList("adjectives", suffixDoc.adjectives),
};
writeJson("suffix-exceptions.json", suffixClean);

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

console.log("فرهنگ‌های فاصله‌یار ساخته و بررسی شدند:");
console.log(`  افعال: ${verbs.length} مصدر → ${seenForms.size} صورت صرفی یکتا (${ambiguousCount} صورت مبهم)`);
console.log(`  محاوره‌ای: ${colloquialClean.verbs.length} مصدر → ${colloquialFormCount} صورت (${nonVerbs.size} کلمه غیرفعل)`);
console.log(`  پیشوندی: ${preverbVerbs.length} جفت پیشوند + فعل → ${preverbFormCount} صورت`);
console.log(`  ترکیبات: ${compounds.length} مدخل → ${keyOwner.size} کلید`);
console.log(
  `  استثناهای پسوند: ${suffixClean.noPluralSuffix.length} بدون جمع، ${suffixClean.noComparativeSuffix.length} بدون مقایسه‌ای، ${suffixClean.adjectives.length} صفت`,
);

if (errors.length > 0) {
  console.error(`\n${errors.length} خطا پیدا شد:`);
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}
console.log("\nهمه بررسی‌ها موفق بود.");
