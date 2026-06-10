import { describe, it, expect } from "vitest";
import {
  parseToolCall,
  looksLikeToolCall,
  stripTrailingToolJson,
  runToolCall,
} from "./index.js";

describe("parseToolCall", () => {
  it("parses a bare JSON tool call", () => {
    const call = parseToolCall('{"tool":"orderLookup","args":{"orderId":"ORD-1001"}}');
    expect(call).toEqual({ tool: "orderLookup", args: { orderId: "ORD-1001" } });
  });

  it("parses a fenced JSON tool call", () => {
    const call = parseToolCall('```json\n{"tool":"orderLookup","args":{"orderId":"ORD-1002"}}\n```');
    expect(call?.tool).toBe("orderLookup");
    expect(call?.args.orderId).toBe("ORD-1002");
  });

  it("returns null for normal prose", () => {
    expect(parseToolCall("You can return items within 30 days.")).toBeNull();
  });

  it("returns null for malformed JSON", () => {
    expect(parseToolCall('{"tool": ')).toBeNull();
  });
});

describe("looksLikeToolCall", () => {
  it("flags a leading brace", () => {
    expect(looksLikeToolCall('  {"tool"')).toBe(true);
  });
  it("flags a leading fence", () => {
    expect(looksLikeToolCall("```json")).toBe(true);
  });
  it("does not flag prose", () => {
    expect(looksLikeToolCall("Hello!")).toBe(false);
  });
});

describe("stripTrailingToolJson", () => {
  it("removes a trailing bare tool-call blob", () => {
    const out = stripTrailingToolJson(
      'Sure, returns are within 30 days. {"tool":"returns","args":{}}'
    );
    expect(out).toBe("Sure, returns are within 30 days.");
  });

  it("removes a trailing fenced tool-call blob", () => {
    const out = stripTrailingToolJson(
      'We ship to the USA. ```json\n{"tool":"x"}\n```'
    );
    expect(out).toBe("We ship to the USA.");
  });

  it("removes a dangling empty fence", () => {
    expect(stripTrailingToolJson("We ship to the USA. ```json")).toBe(
      "We ship to the USA."
    );
  });

  it("leaves clean prose untouched", () => {
    expect(stripTrailingToolJson("All good here.")).toBe("All good here.");
  });
});

describe("runToolCall", () => {
  it("returns order info for a known order", async () => {
    const result = await runToolCall({ tool: "orderLookup", args: { orderId: "ORD-1001" } });
    expect(result).toContain("ORD-1001");
    expect(result).toContain("Shipped");
  });

  it("handles an unknown order id gracefully", async () => {
    const result = await runToolCall({ tool: "orderLookup", args: { orderId: "ORD-9999" } });
    expect(result.toLowerCase()).toContain("no order found");
  });

  it("handles an unknown tool gracefully", async () => {
    const result = await runToolCall({ tool: "doesNotExist", args: {} });
    expect(result.toLowerCase()).toContain("unknown tool");
  });
});
