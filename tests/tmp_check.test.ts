import { describe, it } from "vitest";
import { fixText } from "../src/core/fixer";

describe("idempotency", () => {
  it("zwnj stays", () => {
    const input = "می‌وزید";
    const r = fixText(input);
    console.log("IN:", JSON.stringify(input));
    console.log("OUT:", JSON.stringify(r.text));
  });
});