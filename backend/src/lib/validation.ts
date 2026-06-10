import { z } from "zod";
import { config } from "../config.js";

/**
 * Validation for the chat endpoint.
 *
 * Guardrails enforced here (so the route stays clean):
 *  - message must be a non-empty string after trimming
 *  - very long messages are truncated rather than rejected, so the user
 *    still gets an answer (assumption documented in README)
 *  - sessionId / channel are optional
 */
export const chatMessageSchema = z.object({
  message: z
    .string({ required_error: "message is required" })
    .trim()
    .min(1, "message cannot be empty")
    .transform((s) =>
      s.length > config.limits.maxMessageLength
        ? s.slice(0, config.limits.maxMessageLength)
        : s
    ),
  sessionId: z.string().trim().min(1).optional(),
  channel: z.enum(["web", "whatsapp", "instagram"]).optional(),
});

export type ChatMessageInput = z.infer<typeof chatMessageSchema>;

/** True when the original input exceeded the max length (was truncated). */
export function wasTruncated(original: unknown): boolean {
  return (
    typeof original === "string" &&
    original.trim().length > config.limits.maxMessageLength
  );
}
