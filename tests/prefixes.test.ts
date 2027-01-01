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
    for (const word of ["میانه", "میدان", "میراث", "میمون", "میزان", "میلیون", "مینا", "میاد"]) {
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

describe("prefix rule: colloquial forms", () => {
  it.each([
    ["میتونم", "می‌تونم"],
    ["می تونم", "می‌تونم"],
    ["نمیتونم", "نمی‌تونم"],
    ["میرم", "می‌رم"],
    ["می رم", "می‌رم"],
    ["نمی رم", "نمی‌رم"],
    ["میگم", "می‌گم"],
    ["میشه", "می‌شه"],
    ["میخوام", "می‌خوام"],
    ["می خوام", "می‌خوام"],
    ["میام", "می‌ام"],
    ["میذارم", "می‌ذارم"],
    ["میدونم", "می‌دونم"],
    ["میدم", "می‌دم"],
    ["میاره", "می‌اره"],
    ["میره", "می‌ره"],
    ["میکنه", "می‌کنه"],
    ["می کنه", "می‌کنه"],
    ["نمی کنه", "نمی‌کنه"],
    ["میکنن", "می‌کنن"],
  ])("%s → %s (keeps user spelling)", (input, expected) => {
    const res = fix(input);
    expect(res.text).toBe(expected);
    expect(res.stats.prefixes).toBe(1);
    expect(res.changes[0].category).toBe("prefix");
  });

  it("leaves non-verb words that look like colloquial forms untouched", () => {
    for (const word of ["میان", "میدان", "میانه", "میراث", "میمون", "میزان", "میلیون", "مینا", "میوه", "میهن", "میری", "میران"]) {
      const res = fix(word);
      expect(res.text).toBe(word);
      expect(res.changes).toHaveLength(0);
      expect(res.suggestions).toHaveLength(0);
    }
  });

  describe("spaced preverb + می/نمی + verb (بر می گردد)", () => {
    it.each([
      ["بر می گردد", "برمی‌گردد"],
      ["بر می گردم", "برمی‌گردم"],
      ["بر می گردند", "برمی‌گردند"],
      ["بر می گشت", "برمی‌گشت"],
      ["بر می گشتیم", "برمی‌گشتیم"],
      ["بر می آید", "برمی‌آید"],
      ["فرو می رود", "فرومی‌رود"],
      ["در می آید", "درمی‌آید"],
      ["در می یابد", "درمی‌یابد"],
      ["باز می گردد", "بازمی‌گردد"],
      ["باز می دارد", "بازمی‌دارد"],
      ["فرو می افتد", "فرومی‌افتد"],
      ["وا می دارد", "وامی‌دارد"],
      ["فرا می رسد", "فرامی‌رسد"],
      ["بر می‌گردد", "برمی‌گردد"],
      ["بر میگردد", "برمی‌گردد"],
    ])("%s → %s", (input, expected) => {
      const res = fix(input);
      expect(res.text).toBe(expected);
      expect(res.stats.prefixes).toBe(1);
      expect(res.changes).toHaveLength(1);
      expect(res.changes[0].category).toBe("prefix");
      expect(res.changes[0].rule).toBe("preverb-spaced");
    });

    it.each([
      ["بر نمی گردد", "برنمی‌گردد"],
      ["بر نمی گردم", "برنمی‌گردم"],
      ["در نمی آید", "درنمی‌آید"],
      ["باز نمی گردد", "بازنمی‌گردد"],
      ["فرو نمی رود", "فرونمی‌رود"],
      ["بر نمی‌گردد", "برنمی‌گردد"],
      ["بر نمیگردد", "برنمی‌گردد"],
    ])("نمی: %s → %s", (input, expected) => {
      const res = fix(input);
      expect(res.text).toBe(expected);
      expect(res.changes).toHaveLength(1);
      expect(res.changes[0].rule).toBe("preverb-spaced");
    });

    it("keeps the preverb exactly as written", () => {
      for (const [input, expected, preverb] of [
        ["بر می گردد", "برمی‌گردد", "بر"],
        ["فرو می رود", "فرومی‌رود", "فرو"],
        ["در می آید", "درمی‌آید", "در"],
        ["وا می دارد", "وامی‌دارد", "وا"],
        ["فرا می رسد", "فرامی‌رسد", "فرا"],
      ] as const) {
        const res = fix(input);
        expect(res.text).toBe(expected);
        expect(res.changes[0].corrected.startsWith(preverb + "می")).toBe(true);
        expect(res.changes[0].corrected).not.toContain(preverb + "\u200C" + "می");
      }
    });

    it("does not join unapproved preverb + verb pairs", () => {
      for (const [input, expected] of [
        ["در می زند", "در می‌زند"],
        ["بر می خورد", "بر می‌خورد"],
        ["سر می رسد", "سر می‌رسد"],
        ["باز می خورد", "باز می‌خورد"],
      ] as const) {
        const res = fix(input);
        expect(res.text).toBe(expected);
        expect(res.changes.some((c) => c.rule === "preverb-spaced")).toBe(false);
      }
    });

    it("is idempotent and leaves correct forms unchanged", () => {
      for (const ok of ["برمی‌گردد", "درمی‌آید", "برنمی‌گردد", "وامی‌دارد"]) {
        const res = fix(ok);
        expect(res.text).toBe(ok);
        expect(res.changes).toHaveLength(0);
      }
    });
  });

  it("only suggests ambiguous colloquial forms like میمونم", () => {
    const first = fix("میمونم");
    expect(first.text).toBe("میمونم");
    expect(first.changes).toHaveLength(0);
    expect(first.suggestions).toHaveLength(1);
    expect(first.suggestions[0].corrected).toBe("می‌مونم");
    expect(first.suggestions[0].level).toBe("medium");
    const second = fix("میمونم", { accepted: [first.suggestions[0].id] });
    expect(second.text).toBe("می‌مونم");
  });
});
