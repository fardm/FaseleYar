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
