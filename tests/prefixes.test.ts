import { describe, expect, it } from "vitest";
import { fixText } from "../src/core/fixer";
import { ZWNJ } from "../src/core/normalizer";

const fix = (t: string, opts = {}) => fixText(t, opts);

describe("prefix rule: می / نمی", () => {
  it.each([
    ["میکند", "می‌کند"],
    ["می کند", "می‌کند"],
    ["میکرد", "می‌کرد"],
    ["می کرد", "می‌کرد"],
    ["میرود", "می‌رود"],
    ["می رود", "می‌رود"],
    ["نمی رود", "نمی‌رود"],
    ["نمیکند", "نمی‌کند"],
    ["نمی تواند", "نمی‌تواند"],
    ["می خواهم", "می‌خواهم"],
    ["میخواهم", "می‌خواهم"],
    ["میشود", "می‌شود"],
    ["می آید", "می‌آید"],
    ["می خورم", "می‌خورم"],
    ["می خوردم", "می‌خوردم"],
  ])("%s → %s", (input, expected) => {
    const res = fix(input);
    expect(res.text).toBe(expected);
    expect(res.stats.prefixes).toBe(1);
    expect(res.changes[0].category).toBe("prefix");
  });

  it("leaves already-correct forms unchanged", () => {
    for (const ok of ["می‌کند", "نمی‌رود"]) {
      const res = fix(ok);
      expect(res.text).toBe(ok);
      expect(res.changes).toHaveLength(0);
    }
  });

  it("does not touch words that only look like می + verb", () => {
    for (const word of ["میانه", "میدان", "میراث", "میمون", "میزان", "میلیون", "مینا"]) {
      const res = fix(word);
      expect(res.text).toBe(word);
      expect(res.changes).toHaveLength(0);
    }
  });

  it("does not join standalone می when no verb follows", () => {
    expect(fix("می خوب است").text).toBe("می خوب است");
    expect(fix("می").text).toBe("می");
    expect(fix("یک می خوشمزه").text).toBe("یک می خوشمزه");
  });

  it("treats «می نوشید» as ambiguous and only suggests it", () => {
    const res = fix("او می نوشید");
    expect(res.text).toBe("او می نوشید");
    expect(res.changes).toHaveLength(0);
    expect(res.suggestions).toHaveLength(1);
    const s = res.suggestions[0];
    expect(s.corrected).toBe("می‌نوشید");
    expect(s.level).toBe("medium");
    expect(res.stats.suggestions).toBe(1);
  });

  it("applies an accepted suggestion", () => {
    const first = fix("او می نوشید");
    const id = first.suggestions[0].id;
    const second = fix("او می نوشید", { accepted: [id] });
    expect(second.text).toBe("او می‌نوشید");
    expect(second.changes).toHaveLength(1);
    expect(second.changes[0].rule).toBe("prefix-spaced-suggestion");
    expect(second.suggestions).toHaveLength(0);
  });

  it("does not suggest anything in a clear wine context", () => {
    const res = fix("یک جام می نوشید");
    expect(res.text).toBe("یک جام می نوشید");
    expect(res.suggestions).toHaveLength(0);
  });

  it("joins attached ambiguous forms like مینوشید", () => {
    expect(fix("مینوشید").text).toBe("می‌نوشید");
    expect(fix("میخورد").text).toBe("می‌خورد");
  });

  it("reports the original span and position", () => {
    const res = fix("سلام میکرد خوب است");
    expect(res.text).toBe(`سلام می${ZWNJ}کرد خوب است`);
    expect(res.changes[0].original).toBe("میکرد");
    expect(res.changes[0].corrected).toBe(`می${ZWNJ}کرد`);
    expect(res.changes[0].position).toBe(5);
    expect(res.changes[0].confidence).toBeGreaterThanOrEqual(0.85);
  });

  it("can be disabled with categories.prefix = false", () => {
    expect(fix("میکند", { categories: { prefix: false } }).text).toBe("میکند");
  });
});
