import { describe, expect, it } from "vitest";
import {
  clearSavedInput,
  defaultSettings,
  exportSettingsJson,
  importSettingsJson,
  loadSavedInput,
  loadSettings,
  normalizeSettings,
  saveInput,
  saveSettings,
  SETTINGS_KEY,
  SETTINGS_VERSION,
} from "../src/preferences/settings";
import { MemoryStorage } from "../src/preferences/storage";

describe("settings storage and import/export", () => {
  it("returns defaults when storage is empty", () => {
    const s = loadSettings(new MemoryStorage());
    expect(s.version).toBe(SETTINGS_VERSION);
    expect(s.theme).toBe("system");
    expect(s.preferences.length).toBeGreaterThan(0);
    expect(s.exceptions).toHaveLength(0);
    expect(s.saveInputText).toBe(false);
    expect(s.categories).toEqual({ prefix: true, suffix: true, compound: true, normalization: true });
  });

  it("persists settings in storage and loads them back", () => {
    const storage = new MemoryStorage();
    const s = defaultSettings();
    s.theme = "dark";
    s.categories.prefix = false;
    s.exceptions = [{ id: "x1", type: "force", phrase: "می نوشید", replacement: "مینوشید", enabled: true }];
    s.preferences[0].selected = "zwnj";
    expect(saveSettings(s, storage)).toBe(true);
    expect(storage.getItem(SETTINGS_KEY)).toContain("fasehlenegar");

    const loaded = loadSettings(storage);
    expect(loaded.theme).toBe("dark");
    expect(loaded.categories.prefix).toBe(false);
    expect(loaded.categories.suffix).toBe(true);
    expect(loaded.exceptions).toEqual(s.exceptions);
    expect(loaded.preferences[0].selected).toBe("zwnj");
  });

  it("recovers from corrupted storage", () => {
    const storage = new MemoryStorage();
    storage.setItem(SETTINGS_KEY, "{not json");
    expect(loadSettings(storage).theme).toBe("system");
  });

  it("exports a versioned JSON and imports it back", () => {
    const s = defaultSettings();
    s.theme = "light";
    s.exceptions = [{ id: "e", type: "ignore", phrase: "می نوشید", enabled: true }];
    const json = exportSettingsJson(s);
    const parsed = JSON.parse(json);
    expect(parsed.app).toBe("fasehlenegar");
    expect(parsed.version).toBe(SETTINGS_VERSION);

    const imported = importSettingsJson(json);
    expect(imported.theme).toBe("light");
    expect(imported.exceptions).toHaveLength(1);
    expect(imported.preferences.length).toBe(s.preferences.length);
  });

  it("rejects invalid or newer settings files", () => {
    expect(() => importSettingsJson("not json")).toThrow();
    expect(() => importSettingsJson(JSON.stringify({ app: "other", version: 1 }))).toThrow();
    expect(() => importSettingsJson(JSON.stringify({ app: "fasehlenegar", version: SETTINGS_VERSION + 1 }))).toThrow();
    expect(() => importSettingsJson(JSON.stringify({ foo: "bar" }))).toThrow();
  });

  it("sanitizes malformed entries while importing", () => {
    const s = normalizeSettings({
      version: 1,
      preferences: [
        { title: "x", joined: "کتابها", zwnj: "کتاب‌ها", selected: "zwnj", category: "suffix" },
        { title: "empty" },
        null,
      ],
      exceptions: [
        { type: "force", phrase: "الف" }, // missing replacement → dropped
        { type: "ignore", phrase: "ب" },
        { type: "force", phrase: "ج", replacement: "چ" },
      ],
      categories: { prefix: false, bogus: true },
      theme: "neon",
    });
    expect(s.theme).toBe("system");
    expect(s.categories.prefix).toBe(false);
    expect(s.preferences).toHaveLength(1);
    expect(s.exceptions).toHaveLength(2);
  });

  it("stores input text only when the user saves it", () => {
    const storage = new MemoryStorage();
    expect(loadSavedInput(storage)).toBeNull();
    saveInput("متن آزمایشی", storage);
    expect(loadSavedInput(storage)).toBe("متن آزمایشی");
    clearSavedInput(storage);
    expect(loadSavedInput(storage)).toBeNull();
  });
});
