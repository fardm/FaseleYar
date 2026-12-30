import { describe, expect, it } from "vitest";
import { fixText } from "../src/core/fixer";
import { ZWNJ } from "../src/core/normalizer";

const fix = (t: string, opts = {}) => fixText(t, opts);

describe("ezafe rule: standalone ی after ه", () => {
  it.each([
    ["کلمه ی", `کلمه${ZWNJ}ی`],
    ["درباره ی", `درباره${ZWNJ}ی`],
    ["خانه ی بزرگ", `خانه${ZWNJ}ی بزرگ`],
    ["نامه ی من", `نامه${ZWNJ}ی من`],
    ["بچه ی کوچک", `بچه${ZWNJ}ی کوچک`],
  ])("%s → %s", (input, expected) => {
    const res = fix(input);
    expect(res.text).toBe(expected);
    expect(res.changes[0].category).toBe("suffix");
    expect(res.changes[0].rule).toBe("ezafe-y");
  });

  it("leaves words with pronounced ه untouched", () => {
    for (const phrase of ["ماه ی", "راه ی", "شاه ی", "کوه ی", "گناه ی", "نگاه ی", "پادشاه ی", "دستگاه ی"]) {
      const res = fix(phrase);
      expect(res.text).toBe(phrase);
      expect(res.changes).toHaveLength(0);
      expect(res.suggestions).toHaveLength(0);
    }
  });

  it("leaves letter-name contexts untouched", () => {
    const res = fix("حروف نشانه ی الفبا");
    expect(res.text).toBe("حروف نشانه ی الفبا");
    expect(res.changes).toHaveLength(0);
    expect(res.suggestions).toHaveLength(0);
  });

  it("only suggests unknown ه-ending words", () => {
    const first = fix("آستانه ی");
    expect(first.text).toBe("آستانه ی");
    expect(first.changes).toHaveLength(0);
    expect(first.suggestions).toHaveLength(1);
    expect(first.suggestions[0].corrected).toBe(`آستانه${ZWNJ}ی`);
    expect(first.suggestions[0].level).toBe("medium");
    const second = fix("آستانه ی", { accepted: [first.suggestions[0].id] });
    expect(second.text).toBe(`آستانه${ZWNJ}ی`);
  });

  it("leaves already-correct forms and code untouched", () => {
    expect(fix(`کلمه${ZWNJ}ی`).changes).toHaveLength(0);
    const code = fix("`کلمه ی`");
    expect(code.text).toBe("`کلمه ی`");
    expect(code.changes).toHaveLength(0);
  });

  it("can be disabled with categories.suffix = false", () => {
    expect(fix("کلمه ی", { categories: { suffix: false } }).text).toBe("کلمه ی");
  });
});

describe("indefinite rule: standalone ای after ه", () => {
  it.each([
    ["خانه ای", `خانه${ZWNJ}ای`],
    ["نامه ای", `نامه${ZWNJ}ای`],
    ["کاشانه ای", `کاشانه${ZWNJ}ای`],
    ["خانه ای بزرگ", `خانه${ZWNJ}ای بزرگ`],
    ["برنامه ای جدید", `برنامه${ZWNJ}ای جدید`],
    ["خسته ای", `خسته${ZWNJ}ای`],
  ])("%s → %s", (input, expected) => {
    const res = fix(input);
    expect(res.text).toBe(expected);
    expect(res.changes[0].category).toBe("suffix");
    expect(res.changes[0].rule).toBe("indefinite-ai");
  });

  it("leaves pronounced ه and vocative ای untouched", () => {
    for (const phrase of ["ماه ای", "راه ای", "شاه ای", "کوه ای", "ای دوست", "درباره ای", "همه ای"]) {
      const res = fix(phrase);
      expect(res.text).toBe(phrase);
      expect(res.changes).toHaveLength(0);
    }
  });

  it("skips phrases where ای is the letter name", () => {
    const res = fix("حروف نشانه ای");
    expect(res.text).toBe("حروف نشانه ای");
    expect(res.changes).toHaveLength(0);
    expect(res.suggestions).toHaveLength(0);
  });

  it("only suggests unknown ه-ending words", () => {
    const first = fix("پنجره ای");
    expect(first.changes).toHaveLength(1);
    const res = fix("آبله ای");
    expect(res.text).toBe("آبله ای");
    expect(res.changes).toHaveLength(0);
    expect(res.suggestions).toHaveLength(1);
    expect(res.suggestions[0].corrected).toBe(`آبله${ZWNJ}ای`);
    expect(res.suggestions[0].level).toBe("medium");
  });

  it("leaves already-correct forms and code untouched", () => {
    expect(fix(`خانه${ZWNJ}ای`).changes).toHaveLength(0);
    const code = fix("`خانه ای`");
    expect(code.text).toBe("`خانه ای`");
    expect(code.changes).toHaveLength(0);
  });
});
