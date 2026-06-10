import { config } from "../../config.js";
import { LLMError, type ChatMessage, type LLMProvider } from "./types.js";

/**
 * Local Ollama adapter (free, no API key). Talks to Ollama's native
 * /api/chat endpoint. Default model phi3.5 matches the rest of this repo.
 */
export class OllamaProvider implements LLMProvider {
  readonly name = "ollama";
  private readonly baseUrl = config.llm.ollama.baseUrl.replace(/\/$/, "");
  private readonly model = config.llm.ollama.model;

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
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), config.llm.timeoutMs);
    if (signal) signal.addEventListener("abort", () => controller.abort());

    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          model: this.model,
          messages,
          stream: true,
          keep_alive: "30m",
          options: {
            temperature: 0.2,
            num_predict: config.llm.maxTokens,
          },
        }),
      });
    } catch (err) {
      clearTimeout(timeout);
      throw new LLMError(
        "Could not reach the local Ollama server. Is `ollama serve` running?",
        err
      );
    }

    if (!res.ok || !res.body) {
      clearTimeout(timeout);
      throw new LLMError(`Ollama responded with HTTP ${res.status}.`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        // Ollama streams newline-delimited JSON objects.
        let nl: number;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (!line) continue;
          try {
            const json = JSON.parse(line);
            const token: string | undefined = json?.message?.content;
            if (token) yield token;
          } catch {
            // ignore partial/non-JSON lines
          }
        }
      }
    } catch (err) {
      throw new LLMError("Ollama stream was interrupted.", err);
    } finally {
      clearTimeout(timeout);
      reader.releaseLock();
    }
  }
}
