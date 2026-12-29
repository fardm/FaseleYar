import { describe, expect, it } from "vitest";
import { fixText } from "../src/core/fixer";

const fix = (t: string, opts = {}) => fixText(t, opts);

describe("compound rule", () => {
  it.each([
    ["دانش آموز", "دانش‌آموز"],
    ["دانش گاه", "دانشگاه"],
    ["دانش‌گاه", "دانشگاه"],
    ["دانش  آموز", "دانش‌آموز"],
    ["گفت و گو", "گفت‌وگو"],
    ["جست و جو", "جست‌وجو"],
    ["نرم افزار", "نرم‌افزار"],
    ["کتاب خانه", "کتاب‌خانه"],
    ["پیش نویس", "پیش‌نویس"],
    ["چهار چوب", "چارچوب"],
    ["چهارچوب", "چارچوب"],
    ["راه حل", "راه‌حل"],
    ["زبان شناسی", "زبان‌شناسی"],
    ["بهرحال", "به‌هرحال"],
    ["بویژه", "به‌ویژه"],
    ["بکارگیری", "به‌کارگیری"],
    ["بروزرسانی", "به‌روزرسانی"],
  ])("%s → %s", (input, expected) => {
    const res = fix(input);
    expect(res.text).toBe(expected);
    expect(res.stats.compounds).toBe(1);
    expect(res.changes[0].category).toBe("compound");
  });

  it("leaves already-correct compounds unchanged", () => {
    const res = fix("نرم‌افزار و دانش‌آموز");
    expect(res.text).toBe("نرم‌افزار و دانش‌آموز");
    expect(res.changes).toHaveLength(0);
  });

  it("corrects به هر حال through the default preference", () => {
    const res = fix("به هر حال");
    expect(res.text).toBe("به‌هرحال");
    expect(res.changes[0].confidence).toBeGreaterThanOrEqual(0.9);
  });

  it("does not join ordinary adjacent words", () => {
    const text = "کتاب قلم دفتر میز صندلی غذا آب";
    const res = fix(text);
    expect(res.text).toBe(text);
    expect(res.changes).toHaveLength(0);
  });

  it("does not touch spaced forms that are not in the dictionary", () => {
    const text = "دانش آموزان کتاب ها را بردند";
    const res = fix(text);
    // دانش آموزان is not a dictionary entry; کتاب ها is a suffix rule
    expect(res.text).toBe("دانش آموزان کتاب‌ها را بردند");
    expect(res.stats.compounds).toBe(0);
    expect(res.stats.suffixes).toBe(1);
  });

  it("is idempotent on compound outputs", () => {
    const once = fix("دانش آموز با نرم افزار و گفت و گو و جست و جو");
    expect(once.text).toBe("دانش‌آموز با نرم‌افزار و گفت‌وگو و جست‌وجو");
    const twice = fix(once.text);
    expect(twice.text).toBe(once.text);
    expect(twice.changes).toHaveLength(0);
  });

  it("does not change compounds when the compound category is disabled", () => {
    const res = fix("دانش آموز", { categories: { compound: false } });
    expect(res.text).toBe("دانش آموز");
  });
});
