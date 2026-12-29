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

interface PreferenceEntry {
  id: string;
  title: string;
  joined?: string;
  zwnj?: string;
  space?: string;
  custom?: string;
  selected: string;
  category?: string;
}

const ZWNJ = "\u200C";
const PERSIAN_WORD = /^[\u0621-\u063A\u0641-\u064A\u066E-\u06D3\u200C]+$/;

const errors: string[] = [];
const fail = (msg: string) => errors.push(msg);

function unify(s: string): string {
  return s
    .replace(/\u0643|\u06AA/g, "\u06A9")
    .replace(/\u064A|\u0649|\u06D2/g, "\u06CC")
    .replace(/\u0629/g, "\u0647");
}

function stripKey(s: string): string {
  return unify(s).replace(/[\u200C\s]+/g, "");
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
// 2. Compounds
// ---------------------------------------------------------------------------

const compoundsDoc = readJson<{ version: number; description?: string; entries: CompoundEntry[] }>("compounds.json");
const keyOwner = new Map<string, string>();
const compounds: CompoundEntry[] = [];
const seenCompoundForms = new Set<string>();

for (const entry of compoundsDoc.entries) {
  const form = unify(entry.form).trim();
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
    clean.aliases = Array.from(new Set(entry.aliases.map((a) => unify(a).trim()))).sort((a, b) => a.localeCompare(b, "fa"));
  }
  compounds.push(clean);
}

compounds.sort((a, b) => a.form.localeCompare(b.form, "fa"));
writeJson("compounds.json", { version: compoundsDoc.version ?? 1, description: compoundsDoc.description, entries: compounds });

// ---------------------------------------------------------------------------
// 3. Default preferences
// ---------------------------------------------------------------------------

const prefsDoc = readJson<{ version: number; description?: string; preferences: PreferenceEntry[] }>("default-preferences.json");
const prefIds = new Set<string>();
const prefTitles = new Set<string>();
const MODES = ["joined", "zwnj", "space", "custom"];

for (const p of prefsDoc.preferences) {
  if (!p.id || prefIds.has(p.id)) fail(`preference: شناسه نامعتبر یا تکراری: ${p.id}`);
  prefIds.add(p.id);
  if (!p.title) fail(`preference: عنوان خالی برای ${p.id}`);
  if (prefTitles.has(p.title)) fail(`preference: عنوان تکراری: ${p.title}`);
  prefTitles.add(p.title);
  if (!MODES.includes(p.selected)) fail(`preference: حالت نامعتبر «${p.selected}» در ${p.id}`);
  const target = p[p.selected as "joined" | "zwnj" | "space" | "custom"];
  if (!target) fail(`preference: شکل انتخاب‌شده «${p.selected}» برای ${p.id} خالی است`);
  const variants = [p.joined, p.zwnj, p.space, p.custom].filter((v): v is string => !!v && v.trim() !== "");
  if (variants.length === 0) fail(`preference: ${p.id} هیچ شکل نوشتاری ندارد`);
  if (new Set(variants.map(stripKey)).size === 0) fail(`preference: کلید خالی برای ${p.id}`);
}
writeJson("default-preferences.json", prefsDoc);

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
    const w = unify(String(raw)).trim();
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

console.log("فرهنگ‌های فاصله‌نگار ساخته و بررسی شدند:");
console.log(`  افعال: ${verbs.length} مصدر → ${seenForms.size} صورت صرفی یکتا (${ambiguousCount} صورت مبهم)`);
console.log(`  ترکیبات: ${compounds.length} مدخل → ${keyOwner.size} کلید`);
console.log(`  ترجیحات پیش‌فرض: ${prefsDoc.preferences.length}`);
console.log(
  `  استثناهای پسوند: ${suffixClean.noPluralSuffix.length} بدون جمع، ${suffixClean.noComparativeSuffix.length} بدون مقایسه‌ای، ${suffixClean.adjectives.length} صفت`,
);

if (errors.length > 0) {
  console.error(`\n${errors.length} خطا پیدا شد:`);
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}
console.log("\nهمه بررسی‌ها موفق بود.");
