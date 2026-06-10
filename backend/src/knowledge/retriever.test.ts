import { describe, it, expect } from "vitest";
import { retrieveRelevant } from "./retriever.js";

describe("retrieveRelevant", () => {
  it("ranks the returns FAQ first for a refund question", () => {
    const results = retrieveRelevant("how do I get a refund?", 1);
    expect(results[0].id).toBe("returns");
  });

  it("ranks the shipping FAQ first for a delivery question", () => {
    const results = retrieveRelevant("do you ship to the usa?", 1);
    expect(results[0].id).toBe("shipping");
  });

  it("ranks the support-hours FAQ first for an availability question", () => {
    const results = retrieveRelevant("when are you open?", 1);
    expect(results[0].id).toBe("support-hours");
  });

  it("returns at most k entries", () => {
    expect(retrieveRelevant("shipping refund hours", 2).length).toBeLessThanOrEqual(2);
  });

  it("falls back to entries when nothing matches", () => {
    const results = retrieveRelevant("zzzzz qqqqq", 3);
    expect(results.length).toBeGreaterThan(0);
  });

  it("handles empty queries without throwing", () => {
    expect(() => retrieveRelevant("", 3)).not.toThrow();
  });
});
