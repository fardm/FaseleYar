import { describe, expect, it } from "vitest";
import {
  buildFeedbackMessage,
  buildGithubIssueUrl,
  FEEDBACK_TITLES,
  GITHUB_REPO,
  TELEGRAM_DIRECT_URL,
} from "../src/ui/feedback";

describe("feedback message", () => {
  it("builds an error report with and without notes", () => {
    const msg = buildFeedbackMessage("error", [
      { word: "کتاب ها", note: "این عبارت به‌درستی اصلاح نمی‌شود." },
      { word: "برنامه نویسی", note: "" },
    ]);
    expect(msg).toBe(
      "گزارش اشتباه | فاصله‌یار\n\n۱. کتاب ها\nاین عبارت به‌درستی اصلاح نمی‌شود.\n\n۲. برنامه نویسی",
    );
  });

  it("builds a word suggestion report with the word header", () => {
    const msg = buildFeedbackMessage("word", [
      { word: "کتاب ها", note: "" },
      { word: "خانه ها", note: "این واژه در فهرست اصلاحات وجود ندارد." },
      { word: "برنامه نویسی", note: "" },
    ]);
    expect(msg).toBe(
      "پیشنهاد واژه جدید | فاصله‌یار\n\n۱. کتاب ها\n\n۲. خانه ها\nاین واژه در فهرست اصلاحات وجود ندارد.\n\n۳. برنامه نویسی",
    );
  });

  it("uses Persian digits for row numbers beyond 9", () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ word: `واژه ${i + 1}`, note: "" }));
    const msg = buildFeedbackMessage("word", rows);
    expect(msg).toContain("۱۲. واژه 12");
    expect(msg).not.toMatch(/[0-9]\. /);
  });

  it("trims values and drops blank words", () => {
    const msg = buildFeedbackMessage("error", [
      { word: "  کتاب ها  ", note: "  توضیح  " },
      { word: "   ", note: "بدون واژه" },
    ]);
    expect(msg).toBe("گزارش اشتباه | فاصله‌یار\n\n۱. کتاب ها\nتوضیح");
  });

  it("does not add a label before the note", () => {
    const msg = buildFeedbackMessage("error", [{ word: "کتاب ها", note: "توضیح" }]);
    expect(msg).not.toContain("توضیحات:");
  });
});

describe("telegram direct link", () => {
  it("uses the direct chat link without text in the URL", () => {
    expect(TELEGRAM_DIRECT_URL).toBe("https://t.me/ifard_ir?direct");
  });
});

describe("github issue link", () => {
  it("prefills the title and body for both report kinds", () => {
    for (const kind of ["error", "word"] as const) {
      const msg = buildFeedbackMessage(kind, [
        { word: "کتاب ها", note: "خط اول\nخط دوم" },
      ]);
      const url = buildGithubIssueUrl(kind, msg);
      const prefix = `https://github.com/${GITHUB_REPO}/issues/new?title=`;
      expect(url.startsWith(prefix)).toBe(true);
      expect(url).not.toContain(" ");
      expect(url).not.toContain("\n");
      const query = url.slice(url.indexOf("?") + 1);
      const [titlePart, bodyPart] = query.split("&body=");
      expect(decodeURIComponent(titlePart.slice("title=".length))).toBe(FEEDBACK_TITLES[kind]);
      expect(decodeURIComponent(bodyPart)).toBe(msg);
    }
  });
});
