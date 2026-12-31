import type { CategoryToggles, ExceptionRule, NormalizationSubToggles } from "../core/types";
import { getBrowserStorage, MemoryStorage, readJson, removeKey, writeJson, type StorageLike } from "./storage";

export const SETTINGS_VERSION = 1;
export const SETTINGS_KEY = "fasele-yar.settings";
export const INPUT_KEY = "fasele-yar.input";
export const APP_MARK = "fasele-yar";

export type ThemeMode = "light" | "dark" | "system";

export interface AppSettings {
  app: typeof APP_MARK;
  version: number;
  theme: ThemeMode;
  categories: CategoryToggles;
  normalizationSub: NormalizationSubToggles;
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

export const DEFAULT_NORMALIZATION_SUB: NormalizationSubToggles = {
  punctuation: true,
  pairs: true,
  extraSpaces: true,
};

export function defaultSettings(): AppSettings {
  return {
    app: APP_MARK,
    version: SETTINGS_VERSION,
    theme: "system",
    categories: { ...DEFAULT_CATEGORIES },
    normalizationSub: { ...DEFAULT_NORMALIZATION_SUB },
    exceptions: [],
    saveInputText: false,
  };
}

const CATEGORIES = ["prefix", "suffix", "compound", "normalization"] as const;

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

  const normalizationSub = { ...base.normalizationSub };
  if (r.normalizationSub && typeof r.normalizationSub === "object") {
    const n = r.normalizationSub as Record<string, unknown>;
    for (const key of ["punctuation", "pairs", "extraSpaces"] as const) {
      if (typeof n[key] === "boolean") normalizationSub[key] = n[key] as boolean;
    }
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
    normalizationSub,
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
    normalizationSub: settings.normalizationSub,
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
    throw new Error("این فایل مربوط به فاصله‌یار نیست.");
  }
  if (r.version !== undefined) {
    if (typeof r.version !== "number" || r.version < 1) throw new Error("نسخه فایل تنظیمات معتبر نیست.");
    if (r.version > SETTINGS_VERSION) {
      throw new Error("این فایل با نسخه جدیدتری از فاصله‌یار ساخته شده و این نسخه نمی‌تواند آن را بخواند.");
    }
  }
  if (r.app === undefined && r.version === undefined && !Array.isArray(r.exceptions)) {
    throw new Error("فایل تنظیمات فاصله‌یار تشخیص داده نشد.");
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
