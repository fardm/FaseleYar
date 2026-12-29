import { describe, expect, it } from "vitest";
import { fixText } from "../src/core/fixer";

const fix = (t: string, opts = {}) => fixText(t, opts);

describe("suffix rule: ها / های / هایی / تر / ترین", () => {
  it.each([
    ["کتاب ها", "کتاب‌ها"],
    ["زود تر", "زودتر"],
    ["کتابهای", "کتاب‌های"],
    ["کتاب های", "کتاب‌های"],
    ["کتاب هایی", "کتاب‌هایی"],
    ["کتابهایی", "کتاب‌هایی"],
    ["بزرگ تر", "بزرگ‌تر"],
    ["بزرگترین", "بزرگ‌ترین"],
    ["بزرگ ترین", "بزرگ‌ترین"],
    ["سریع تر", "سریع‌تر"],
    ["سریعتر", "سریع‌تر"],
    ["خانهها", "خانه‌ها"],
    ["آنها", "آن‌ها"],
    ["آن ها", "آن‌ها"],
  ])("%s → %s", (input, expected) => {
    const res = fix(input);
    expect(res.text).toBe(expected);
    expect(res.stats.suffixes).toBe(1);
    expect(res.changes[0].category).toBe("suffix");
  });

  it("does not split words where the ending is not a suffix", () => {
    for (const word of ["تنها", "تنهایی", "بها", "رها", "انتها", "انتهای", "دختر", "دفتر", "اختر", "بهتر", "بیشتر", "کمتر", "بهترین", "بیشترین", "کمترین", "خانهای", "زودتر", "بارها"]) {
      const res = fix(word);
      expect(res.text, word).toBe(word);
      expect(res.changes, word).toHaveLength(0);
    }
  });

  it("keeps lexicalised comparative forms joined", () => {
    expect(fix("کم تر").text).toBe("کمتر");
    expect(fix("به تر").text).toBe("بهتر");
    expect(fix("بیش ترین").text).toBe("بیشترین");
    expect(fix("کمترین").text).toBe("کمترین");
  });

  it("gives a suggestion for a spaced suffix on an unknown adjective", () => {
    const res = fix("دلچسب تر");
    expect(res.text).toBe("دلچسب تر");
    expect(res.suggestions).toHaveLength(1);
    expect(res.suggestions[0].corrected).toBe("دلچسب‌تر");
    expect(res.suggestions[0].category).toBe("suffix");
  });

  it("does not join ها after a preposition", () => {
    expect(fix("در ها").text).toBe("در ها");
    expect(fix("به ها").text).toBe("به ها");
  });

  it("is idempotent on suffix outputs", () => {
    const once = fix("کتابها و بزرگترین و کتاب ها و بزرگ تر");
    expect(once.text).toBe("کتاب‌ها و بزرگ‌ترین و کتاب‌ها و بزرگ‌تر");
    expect(fix("خانه‌ها").changes).toHaveLength(0);
    const twice = fix(once.text);
    expect(twice.text).toBe(once.text);
    expect(twice.changes).toHaveLength(0);
  });

  it("does not touch words that already have ZWNJ before ها", () => {
    const res = fix("کتاب‌ها");
    expect(res.text).toBe("کتاب‌ها");
    expect(res.changes).toHaveLength(0);
  });
});
