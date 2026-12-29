import { describe, expect, it } from "vitest";
import { fixText } from "../src/core/fixer";
import {
  buildPreferenceIndex,
  createPreference,
  removePreference,
  resolvePreferenceTarget,
  updatePreference,
  validatePreference,
} from "../src/preferences/preferences";
import { DEFAULT_PREFERENCES } from "../src/core/dictionaries";
import type { Preference } from "../src/core/types";

function withOverride(id: string, patch: Partial<Preference>): Preference[] {
  return DEFAULT_PREFERENCES.map((p) => (p.id === id ? { ...p, ...patch } : p));
}

describe("user writing preferences", () => {
  it("uses the default (joined) spelling for آنکه and اینکه", () => {
    expect(fixText("آن‌که آمد").text).toBe("آنکه آمد");
    expect(fixText("این‌که گفت").text).toBe("اینکه گفت");
    expect(fixText("آن که آمد").text).toBe("آنکه آمد");
  });

  it("follows a user preference with ZWNJ", () => {
    const prefs = withOverride("default-anke", { selected: "zwnj" });
    const res = fixText("آنکه آمد و اینکه رفت", { preferences: prefs });
    expect(res.text).toBe("آن‌که آمد و اینکه رفت");
    expect(res.stats.compounds).toBe(1);
  });

  it("follows user preferences for both آنکه and اینکه with ZWNJ", () => {
    const prefs = withOverride("default-anke", { selected: "zwnj" }).map((p) =>
      p.id === "default-inke" ? { ...p, selected: "zwnj" as const } : p,
    );
    const res = fixText("آنکه و اینکه و همانکه", { preferences: prefs });
    expect(res.text).toBe("آن‌که و این‌که و همانکه");
    expect(res.changes).toHaveLength(2);
  });

  it("lets a preference override the compound dictionary (به‌هرحال ↔ به هر حال)", () => {
    const space = withOverride("default-beharchal", { selected: "space" });
    expect(fixText("به‌هرحال", { preferences: space }).text).toBe("به هر حال");
    expect(fixText("بههرحال", { preferences: space }).text).toBe("به هر حال");

    const zwnj = withOverride("default-beharchal", { selected: "zwnj" });
    expect(fixText("به هر حال", { preferences: zwnj }).text).toBe("به‌هرحال");
  });

  it("supports a manually typed spelling (custom)", () => {
    const prefs = withOverride("default-inke", {
      selected: "custom",
      custom: "این‌که",
    });
    expect(fixText("اینکه", { preferences: prefs }).text).toBe("این‌که");
  });

  it("applies preferences before general rules, so prefix/suffix rules keep the result", () => {
    const pref: Preference = {
      id: "p1",
      title: "کتاب ها",
      joined: "کتابها",
      zwnj: "کتاب‌ها",
      selected: "joined",
      category: "suffix",
    };
    // Preference wins over the suffix rule
    const res = fixText("کتاب ها", { preferences: [pref] });
    expect(res.text).toBe("کتابها");
    expect(res.changes).toHaveLength(1);
    expect(res.stats.suffixes).toBe(1);
    expect(res.changes[0].rule).toBe("preference:p1");
  });

  it("ignores preferences when useDefaultPreferences is false", () => {
    expect(fixText("به هر حال", { useDefaultPreferences: false }).text).toBe("به‌هرحال");
    expect(fixText("آن‌که", { preferences: [] }).text).toBe("آن‌که");
  });

  it("CRUD helpers work and validate input", () => {
    let list: Preference[] = [];
    const created = createPreference({ title: "هم‌زمان", joined: "همزمان", zwnj: "هم‌زمان", selected: "zwnj" }, list);
    expect(validatePreference(created)).toBeNull();
    expect(resolvePreferenceTarget(created)).toBe("هم‌زمان");
    list = [...list, created];

    list = updatePreference(list, created.id, { selected: "joined" });
    expect(resolvePreferenceTarget(list[0])).toBe("همزمان");

    const other = createPreference({ title: "x", joined: "x", zwnj: "x", selected: "zwnj" }, list);
    expect(other.id).not.toBe(created.id);

    list = removePreference(list, created.id);
    expect(list).toHaveLength(0);
  });

  it("reports validation errors for incomplete preferences", () => {
    expect(validatePreference({ title: "", joined: "x", selected: "joined" })).not.toBeNull();
    expect(validatePreference({ title: "x", joined: "x", selected: "zwnj" })).not.toBeNull();
    expect(validatePreference({ title: "x", zwnj: "x‌y", selected: "zwnj" })).toBeNull();
  });

  it("builds an index that recognises every variant spelling", () => {
    const index = buildPreferenceIndex(DEFAULT_PREFERENCES);
    expect(index.map.get("آنکه")?.target).toBe("آنکه");
    expect(index.map.get("اینکه")?.target).toBe("اینکه");
    expect(index.maxTokens).toBeGreaterThanOrEqual(2);
  });
});
