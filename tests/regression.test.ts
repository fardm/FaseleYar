import { describe, expect, it } from "vitest";
import { fixText } from "../src/core/fixer";
import { filterCorrections, formatReportText } from "../src/core/reporter";
import { ZWNJ } from "../src/core/normalizer";

describe("regression: protected content", () => {
  it("does not change English text, numbers, URLs, e-mails and paths", () => {
    const text =
      "Version 2.5 of the app is ready. See https://example.com/کتابها?x=1 and mail me at test@example.com or src/core/fixer.ts. میکرد";
    const res = fixText(text);
    expect(res.text).toBe(
      "Version 2.5 of the app is ready. See https://example.com/کتابها?x=1 and mail me at test@example.com or src/core/fixer.ts. می‌کرد",
    );
    expect(res.changes).toHaveLength(1);
  });

  it("keeps Markdown structure and protects code", () => {
    const md = [
      "---",
      "title: میکرد",
      "---",
      "",
      "# عنوان میکرد",
      "",
      "- مورد کتاب ها",
      "- [کتاب ها](https://example.com/میکند)",
      "",
      "```ts",
      "const x = 'میکرد کتاب ها';",
      "```",
      "",
      "متن `میکرد` داخل کد و متن میکرد بیرون کد.",
      "",
      "| ستون میکرد | ستون کتاب ها |",
      "| --- | --- |",
      "| مقدار می کند | مقدار بزرگ تر |",
      "",
    ].join("\n");
    const res = fixText(md, { markdown: true });
    expect(res.text).toContain("title: میکرد"); // front matter untouched
    expect(res.text).toContain("# عنوان می‌کرد");
    expect(res.text).toContain("- مورد کتاب‌ها");
    expect(res.text).toContain("- [کتاب‌ها](https://example.com/میکند)");
    expect(res.text).toContain("const x = 'میکرد کتاب ها';");
    expect(res.text).toContain("متن `میکرد` داخل کد و متن می‌کرد بیرون کد.");
    expect(res.text).toContain("| ستون می‌کرد | ستون کتاب‌ها |");
    expect(res.text).toContain("| --- | --- |");
    expect(res.text).toContain("| مقدار می‌کند | مقدار بزرگ‌تر |");
    // idempotent
    const again = fixText(res.text, { markdown: true });
    expect(again.text).toBe(res.text);
    expect(again.changes).toHaveLength(0);
  });

  it("keeps indented code blocks in Markdown", () => {
    const md = "پاراگراف میکرد\n\n    کد میکرد کتاب ها\n\nپاراگراف دوم می کند";
    const res = fixText(md, { markdown: true });
    expect(res.text).toBe("پاراگراف می‌کرد\n\n    کد میکرد کتاب ها\n\nپاراگراف دوم می‌کند");
  });

  it("keeps paragraphs, line breaks and punctuation", () => {
    const text = "خط اول می کند.\n\nخط دوم کتاب ها، بزرگ تر؛ تمام!\nخط سوم نمی رود";
    const res = fixText(text);
    expect(res.text).toBe(
      `خط اول می${ZWNJ}کند.\n\nخط دوم کتاب${ZWNJ}ها، بزرگ${ZWNJ}تر؛ تمام!\nخط سوم نمی${ZWNJ}رود`,
    );
    expect(res.text.split("\n")).toHaveLength(4);
  });

  it("keeps two trailing spaces of a Markdown line break", () => {
    const md = "خط میکرد  \nخط بعد می کند";
    const res = fixText(md, { markdown: true });
    expect(res.text).toBe("خط می‌کرد  \nخط بعد می‌کند");
  });
});

describe("regression: normalization", () => {
  it("does not unify Arabic characters", () => {
    const res = fixText("كتاب من");
    expect(res.text).toBe("كتاب من");
    expect(res.stats.normalization).toBe(0);
    expect(res.changes).toHaveLength(0);
  });

  it("applies prefix without double reporting", () => {
    const res = fixText("می کند");
    expect(res.text).toBe("می‌کند");
    expect(res.changes).toHaveLength(1);
    expect(res.changes[0].category).toBe("prefix");
    expect(res.changes[0].original).toBe("می کند");
  });

  it("keeps Arabic characters when normalization is disabled", () => {
    const res = fixText("كتاب", { categories: { normalization: false } });
    expect(res.text).toBe("كتاب");
    expect(res.changes).toHaveLength(0);
  });

  it("collapses redundant spaces and removes space before Persian punctuation", () => {
    const res = fixText("سلام   دنیا ، خوبی؟");
    expect(res.text).toBe("سلام دنیا، خوبی؟");
    expect(res.stats.normalization).toBe(2);
  });

  it("removes space before period and exclamation mark", () => {
    const res = fixText("سلام . خوبی ؟ عالی !");
    expect(res.text).toBe("سلام. خوبی؟ عالی!");
    expect(res.stats.normalization).toBe(3);
  });

  it("removes spaces just inside paired punctuation and keeps outer spaces", () => {
    const input = "این یک « متن نمونه » است. عبارت ( یک مثال ) و [ یک نکته ] و { یک مقدار } هم دارد.";
    expect(fixText(input).text).toBe("این یک «متن نمونه» است. عبارت (یک مثال) و [یک نکته] و {یک مقدار} هم دارد.");
    expect(fixText("قبل « داخل » بعد و ( داخل ) و ' داخل ' و \" داخل \"").text).toBe("قبل «داخل» بعد و (داخل) و ' داخل ' و \" داخل \"");
  });

  it("normalizes spaces around ZWNJ", () => {
    expect(fixText("می‌ کند").text).toBe("می‌کند");
    expect(fixText("کتاب ‌ها").text).toBe("کتاب‌ها");
  });

  it("preserves leading indentation", () => {
    const res = fixText("    خط با فاصله میکرد", { markdown: false });
    expect(res.text).toBe("    خط با فاصله می‌کرد");
  });

  it("does not touch Persian digits", () => {
    const res = fixText("سال ۱۴۰۳ و 12345 میکرد");
    expect(res.text).toBe("سال ۱۴۰۳ و 12345 می‌کرد");
  });
});

describe("regression: report and stats", () => {
  it("counts categories and unique changes", () => {
    const res = fixText("می کند و می کند و کتاب ها و دانش آموز و كتاب");
    expect(res.stats.total).toBe(res.changes.length);
    expect(res.stats.prefixes).toBe(2);
    expect(res.stats.suffixes).toBe(1);
    expect(res.stats.compounds).toBe(1);
    expect(res.stats.normalization).toBe(0);
    expect(res.stats.uniqueChanges).toBe(3);
    expect(res.changes.map((c) => c.position)).toEqual([...res.changes.map((c) => c.position)].sort((a, b) => a - b));
  });

  it("filters changes by category and query", () => {
    const res = fixText("می کند و کتاب ها و دانش آموز");
    expect(filterCorrections(res.changes, { category: "suffix" })).toHaveLength(1);
    expect(filterCorrections(res.changes, { query: "دانش" })).toHaveLength(1);
    expect(filterCorrections(res.changes, { query: "ناموجود" })).toHaveLength(0);
  });

  it("formats a plain-text report", () => {
    const res = fixText("می کند");
    const report = formatReportText(res.changes);
    const lines = report.split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain("می کند");
    expect(lines[1]).toContain("پیشوند");
  });
});

describe("regression: long text and idempotency", () => {
  it("handles a long text and is idempotent", () => {
    const line = "دانش آموز کتاب ها را می خواند و بزرگ تر می شود، نمیرود.\n";
    const text = line.repeat(1500);
    const first = fixText(text);
    expect(first.text).toBe("دانش‌آموز کتاب‌ها را می‌خواند و بزرگ‌تر می‌شود، نمی‌رود.\n".repeat(1500));
    expect(first.stats.prefixes).toBe(1500 * 3);
    expect(first.stats.suffixes).toBe(1500 * 2);
    expect(first.stats.compounds).toBe(1500);

    const second = fixText(first.text);
    expect(second.text).toBe(first.text);
    expect(second.changes).toHaveLength(0);
    expect(second.suggestions).toHaveLength(0);
  });

  it("is idempotent on a mixed sample with suggestions and exceptions", () => {
    const text = "او می نوشید. میانه خوب است. كتاب ها و گفت و گو. بزرگترین و سریع تر. به هر حال tests.";
    const opts = { exceptions: [{ id: "e1", type: "ignore" as const, phrase: "میانه", enabled: true }] };
    const first = fixText(text, opts);
    expect(first.text).toBe(
      `او می نوشید. میانه خوب است. كتاب${ZWNJ}ها و گفت${ZWNJ}وگو. بزرگ${ZWNJ}ترین و سریع${ZWNJ}تر. به${ZWNJ}هرحال tests.`,
    );
    const second = fixText(first.text, { ...opts, accepted: [] });
    expect(second.text).toBe(first.text);
    expect(second.changes).toHaveLength(0);
    // only the ambiguous suggestion remains
    expect(second.suggestions.map((s) => s.original)).toEqual(["می نوشید"]);
  });

  it("handles empty text", () => {
    const res = fixText("");
    expect(res.text).toBe("");
    expect(res.changes).toHaveLength(0);
    expect(res.stats.total).toBe(0);
  });
});
