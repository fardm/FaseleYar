import { describe, expect, it } from "vitest";
import { fixText } from "../src/core/fixer";
import type { ExceptionRule } from "../src/core/types";

function ex(rule: Partial<ExceptionRule> & Pick<ExceptionRule, "type" | "phrase">): ExceptionRule {
  return { id: rule.phrase + rule.type, enabled: true, ...rule };
}

describe("user exceptions", () => {
  it("ignore keeps the phrase unchanged", () => {
    const res = fixText("او می نوشید و کتاب ها را دید", {
      exceptions: [ex({ type: "ignore", phrase: "می نوشید" })],
    });
    expect(res.text).toBe("او می نوشید و کتاب‌ها را دید");
    // no suggestion for the ignored phrase
    expect(res.suggestions.filter((s) => s.original.includes("نوشید"))).toHaveLength(0);
  });

  it("ignore works for phrases that would otherwise be corrected", () => {
    const res = fixText("میکند و می کند", {
      exceptions: [ex({ type: "ignore", phrase: "میکند" })],
    });
    expect(res.text).toBe("میکند و می‌کند");
    expect(res.changes).toHaveLength(1);
  });

  it("force rewrites the phrase to the user's form", () => {
    const res = fixText("او می نوشید", {
      exceptions: [ex({ type: "force", phrase: "می نوشید", replacement: "مینوشید" })],
    });
    expect(res.text).toBe("او مینوشید");
    expect(res.changes).toHaveLength(1);
    expect(res.changes[0].rule).toBe("exception-force");
    expect(res.changes[0].confidence).toBe(1);
  });

  it("force wins over preferences and general rules", () => {
    const res = fixText("به هر حال", {
      exceptions: [ex({ type: "force", phrase: "به هر حال", replacement: "در هر صورت" })],
    });
    expect(res.text).toBe("در هر صورت");
    expect(res.changes).toHaveLength(1);
  });

  it("forced output is not changed again on a second run", () => {
    const opts = { exceptions: [ex({ type: "force", phrase: "می نوشید", replacement: "می‌نوشید" })] };
    const first = fixText("می نوشید", opts);
    expect(first.text).toBe("می‌نوشید");
    const second = fixText(first.text, opts);
    expect(second.text).toBe(first.text);
    expect(second.changes).toHaveLength(0);
  });

  it("disabled exceptions are ignored", () => {
    const res = fixText("میکند", {
      exceptions: [ex({ type: "ignore", phrase: "میکند", enabled: false })],
    });
    expect(res.text).toBe("می‌کند");
  });

  it("force with an empty replacement is skipped", () => {
    const res = fixText("میکند", {
      exceptions: [ex({ type: "force", phrase: "میکند", replacement: "" })],
    });
    expect(res.text).toBe("می‌کند");
  });

  it("matches phrases containing ZWNJ and multiple words literally", () => {
    const text = "آن‌که آمد، آن‌که رفت";
    const res = fixText(text, {
      exceptions: [ex({ type: "ignore", phrase: "آن‌که" })],
    });
    expect(res.text).toBe(text);
    expect(res.changes).toHaveLength(0);
  });
});
