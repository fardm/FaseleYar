import { DEFAULT_PREFERENCES } from "../core/dictionaries";
import type { CategoryToggles, ExceptionRule, Preference, PreferenceMode } from "../core/types";
import { getBrowserStorage, MemoryStorage, readJson, removeKey, writeJson, type StorageLike } from "./storage";

export const SETTINGS_VERSION = 1;
export const SETTINGS_KEY = "fasehlenegar.settings";
export const INPUT_KEY = "fasehlenegar.input";
export const APP_MARK = "fasehlenegar";

export type ThemeMode = "light" | "dark" | "system";

export interface AppSettings {
  app: typeof APP_MARK;
  version: number;
  theme: ThemeMode;
  categories: CategoryToggles;
  preferences: Preference[];
  exceptions: ExceptionRule[];
  /** When true the input text is kept in localStorage (off by default for privacy) */
  saveInputText: boolean;
}

export const DEFAULT_CATEGORIES: CategoryToggles = {
  prefix: true,
  suffix: true,
  compound: true,
  normalization: true,
};

export function defaultSettings(): AppSettings {
  return {
    app: APP_MARK,
    version: SETTINGS_VERSION,
    theme: "system",
    categories: { ...DEFAULT_CATEGORIES },
    preferences: DEFAULT_PREFERENCES.map((p) => ({ ...p })),
    exceptions: [],
    saveInputText: false,
  };
}

const MODES: PreferenceMode[] = ["joined", "zwnj", "space", "custom"];
const CATEGORIES = ["prefix", "suffix", "compound", "normalization"] as const;

function sanitizePreference(raw: unknown, index: number): Preference | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim() : undefined);
  const selected = MODES.includes(r.selected as PreferenceMode) ? (r.selected as PreferenceMode) : "joined";
  const category = CATEGORIES.includes(r.category as (typeof CATEGORIES)[number])
    ? (r.category as Preference["category"])
    : "compound";
  const pref: Preference = {
    id: str(r.id) ?? `imported-pref-${index}`,
    title: str(r.title) ?? str(r.joined) ?? str(r.zwnj) ?? "ترجیح",
    joined: str(r.joined),
    zwnj: str(r.zwnj),
    space: str(r.space),
    custom: str(r.custom),
    selected,
    category,
  };
  if (!pref.joined && !pref.zwnj && !pref.space && !pref.custom) return null;
  return pref;
}

function sanitizeException(raw: unknown, index: number): ExceptionRule | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const phrase = typeof r.phrase === "string" ? r.phrase.trim() : "";
  if (!phrase) return null;
  const type = r.type === "force" ? "force" : "ignore";
  const replacement = typeof r.replacement === "string" ? r.replacement : undefined;
  if (type === "force" && !replacement) return null;
  return {
    id: typeof r.id === "string" && r.id ? r.id : `imported-ex-${index}`,
    type,
    phrase,
    replacement,
    enabled: r.enabled !== false,
    note: typeof r.note === "string" ? r.note : undefined,
  };
}

/** Validates and fills defaults for any object read from storage or imported from a file. */
export function normalizeSettings(raw: unknown): AppSettings {
  const base = defaultSettings();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Record<string, unknown>;

  const theme: ThemeMode = r.theme === "light" || r.theme === "dark" || r.theme === "system" ? r.theme : base.theme;

  const categories = { ...base.categories };
  if (r.categories && typeof r.categories === "object") {
    const c = r.categories as Record<string, unknown>;
    for (const key of CATEGORIES) {
      if (typeof c[key] === "boolean") categories[key] = c[key] as boolean;
    }
  }

  let preferences = base.preferences;
  if (Array.isArray(r.preferences)) {
    const list = r.preferences
      .map((p, i) => sanitizePreference(p, i))
      .filter((p): p is Preference => p !== null);
    // make ids unique
    const seen = new Set<string>();
    preferences = list.map((p, i) => {
      let id = p.id;
      while (seen.has(id)) id = `${p.id}-${i}`;
      seen.add(id);
      return { ...p, id };
    });
  }

  let exceptions: ExceptionRule[] = [];
  if (Array.isArray(r.exceptions)) {
    exceptions = r.exceptions
      .map((e, i) => sanitizeException(e, i))
      .filter((e): e is ExceptionRule => e !== null);
  }

  const saveInputText = r.saveInputText === true;
  const version = typeof r.version === "number" && r.version > 0 ? SETTINGS_VERSION : SETTINGS_VERSION;

  return {
    app: APP_MARK,
    version,
    theme,
    categories,
    preferences,
    exceptions,
    saveInputText,
  };
}

export function loadSettings(storage: StorageLike = getBrowserStorage()): AppSettings {
  const raw = readJson<unknown>(storage, SETTINGS_KEY);
  return normalizeSettings(raw);
}

export function saveSettings(settings: AppSettings, storage: StorageLike = getBrowserStorage()): boolean {
  return writeJson(storage, SETTINGS_KEY, { ...settings, app: APP_MARK, version: SETTINGS_VERSION });
}

/** Serialises settings to a versioned JSON document for export. */
export function exportSettingsJson(settings: AppSettings): string {
  const doc = {
    app: APP_MARK,
    version: SETTINGS_VERSION,
    exportedAt: new Date().toISOString(),
    theme: settings.theme,
    categories: settings.categories,
    preferences: settings.preferences,
    exceptions: settings.exceptions,
    saveInputText: settings.saveInputText,
  };
  return JSON.stringify(doc, null, 2);
}

/** Parses an exported JSON document. Throws an Error with a Persian message when invalid. */
export function importSettingsJson(json: string): AppSettings {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error("فایل تنظیمات یک JSON معتبر نیست.");
  }
  if (!raw || typeof raw !== "object") throw new Error("ساختار فایل تنظیمات درست نیست.");
  const r = raw as Record<string, unknown>;
  if (r.app !== undefined && r.app !== APP_MARK) {
    throw new Error("این فایل مربوط به فاصله‌نگار نیست.");
  }
  if (r.version !== undefined) {
    if (typeof r.version !== "number" || r.version < 1) throw new Error("نسخه فایل تنظیمات معتبر نیست.");
    if (r.version > SETTINGS_VERSION) {
      throw new Error("این فایل با نسخه جدیدتری از فاصله‌نگار ساخته شده و این نسخه نمی‌تواند آن را بخواند.");
    }
  }
  if (r.app === undefined && r.version === undefined && !Array.isArray(r.preferences) && !Array.isArray(r.exceptions)) {
    throw new Error("فایل تنظیمات فاصله‌نگار تشخیص داده نشد.");
  }
  return normalizeSettings(r);
}

export function loadSavedInput(storage: StorageLike = getBrowserStorage()): string | null {
  const raw = readJson<{ text?: unknown }>(storage, INPUT_KEY);
  return raw && typeof raw.text === "string" ? raw.text : null;
}

export function saveInput(text: string, storage: StorageLike = getBrowserStorage()): void {
  writeJson(storage, INPUT_KEY, { text });
}

export function clearSavedInput(storage: StorageLike = getBrowserStorage()): void {
  removeKey(storage, INPUT_KEY);
}

export { MemoryStorage };
