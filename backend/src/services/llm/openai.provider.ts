import { config } from "../../config.js";
import { LLMError, type ChatMessage, type LLMProvider } from "./types.js";

/**
 * OpenAI-compatible adapter. Works with OpenAI, Groq, Together, OpenRouter,
 * etc. — anything exposing the /chat/completions API. Pick the host via
 * OPENAI_BASE_URL and the model via OPENAI_MODEL. Used for the deployed demo
 * (the local Ollama provider can't be reached from a cloud host).
 */
export class OpenAIProvider implements LLMProvider {
  readonly name = "openai";
  private readonly baseUrl = config.llm.openai.baseUrl.replace(/\/$/, "");
  private readonly model = config.llm.openai.model;
  private readonly apiKey = config.llm.openai.apiKey;

  private ensureKey() {
    if (!this.apiKey) {
      throw new LLMError(
        "Missing OPENAI_API_KEY. Set it in the backend environment."
      );
    }
  }

  async generateReply(messages: ChatMessage[]): Promise<string> {
    let text = "";
    for await (const chunk of this.generateReplyStream(messages)) {
      text += chunk;
    }
    return text.trim();
  }

  async *generateReplyStream(
    messages: ChatMessage[],
    signal?: AbortSignal
  ): AsyncGenerator<string, void, unknown> {
    this.ensureKey();

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), config.llm.timeoutMs);
    if (signal) signal.addEventListener("abort", () => controller.abort());

    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: this.model,
          messages,
          stream: true,
          temperature: 0.2,
          max_tokens: config.llm.maxTokens,
        }),
      });
    } catch (err) {
      clearTimeout(timeout);
      throw new LLMError("Could not reach the LLM provider.", err);
    }

    if (!res.ok || !res.body) {
      clearTimeout(timeout);
      const detail = await res.text().catch(() => "");
      if (res.status === 401) throw new LLMError("Invalid LLM API key.");
      if (res.status === 429) throw new LLMError("LLM rate limit reached. Please retry shortly.");
      throw new LLMError(`LLM provider error (HTTP ${res.status}). ${detail.slice(0, 200)}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        // SSE: lines beginning with "data: ", terminated by blank lines.
        let nl: number;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (!line.startsWith("data:")) continue;
          const data = line.slice(5).trim();
          if (data === "[DONE]") return;
          try {
            const json = JSON.parse(data);
            const token: string | undefined = json?.choices?.[0]?.delta?.content;
            if (token) yield token;
          } catch {
            // ignore keep-alive / partial chunks
          }
        }
      }
    } catch (err) {
      throw new LLMError("LLM stream was interrupted.", err);
    } finally {
      clearTimeout(timeout);
      reader.releaseLock();
    }
  }
}
