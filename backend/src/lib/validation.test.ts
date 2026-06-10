import { describe, it, expect } from "vitest";
import { chatMessageSchema, wasTruncated } from "./validation.js";
import { config } from "../config.js";

describe("chatMessageSchema", () => {
  it("accepts a normal message", () => {
    const result = chatMessageSchema.safeParse({ message: "Hello there" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.message).toBe("Hello there");
  });

  it("rejects an empty message", () => {
    expect(chatMessageSchema.safeParse({ message: "" }).success).toBe(false);
  });

  it("rejects a whitespace-only message", () => {
    expect(chatMessageSchema.safeParse({ message: "    " }).success).toBe(false);
  });

  it("rejects a missing message", () => {
    expect(chatMessageSchema.safeParse({}).success).toBe(false);
  });

  it("truncates an over-long message instead of rejecting it", () => {
    const long = "a".repeat(config.limits.maxMessageLength + 500);
    const result = chatMessageSchema.safeParse({ message: long });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.message.length).toBe(config.limits.maxMessageLength);
    }
  });

  it("accepts an optional sessionId and channel", () => {
    const result = chatMessageSchema.safeParse({
      message: "hi",
      sessionId: "abc123",
      channel: "web",
    });
    expect(result.success).toBe(true);
  });

  it("rejects an unknown channel", () => {
    const result = chatMessageSchema.safeParse({
      message: "hi",
      channel: "telegram",
    });
    expect(result.success).toBe(false);
  });
});

describe("wasTruncated", () => {
  it("is true for over-long input", () => {
    expect(wasTruncated("a".repeat(config.limits.maxMessageLength + 1))).toBe(true);
  });
  it("is false for short input", () => {
    expect(wasTruncated("short")).toBe(false);
  });
  it("is false for non-strings", () => {
    expect(wasTruncated(undefined)).toBe(false);
    expect(wasTruncated(123)).toBe(false);
  });
});
