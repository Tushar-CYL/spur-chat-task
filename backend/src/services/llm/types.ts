/**
 * Shared LLM types. Defining the contract here keeps providers (Ollama,
 * OpenAI, future ones) interchangeable and the rest of the app decoupled from
 * any single vendor's SDK.
 */
export type ChatRole = "system" | "user" | "assistant";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface LLMProvider {
  /** Human-readable id for logging/diagnostics. */
  readonly name: string;

  /** Generate a full reply (used by the required JSON endpoint). */
  generateReply(messages: ChatMessage[]): Promise<string>;

  /** Stream a reply token-by-token (used by the SSE endpoint). */
  generateReplyStream(
    messages: ChatMessage[],
    signal?: AbortSignal
  ): AsyncGenerator<string, void, unknown>;
}

/** Thrown when an LLM call fails for a known reason (timeout, auth, etc.). */
export class LLMError extends Error {
  constructor(message: string, public readonly cause?: unknown) {
    super(message);
    this.name = "LLMError";
  }
}
