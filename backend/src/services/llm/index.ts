import { config } from "../../config.js";
import { logger } from "../../logger.js";
import { OllamaProvider } from "./ollama.provider.js";
import { OpenAIProvider } from "./openai.provider.js";
import type { LLMProvider } from "./types.js";

/**
 * Factory that selects the active LLM provider from config (LLM_PROVIDER).
 * Swapping providers — or adding Anthropic/Gemini later — happens here only;
 * callers depend solely on the LLMProvider interface.
 */
let cached: LLMProvider | null = null;

export function getLLMProvider(): LLMProvider {
  if (cached) return cached;

  switch (config.llm.provider) {
    case "openai":
      cached = new OpenAIProvider();
      break;
    case "ollama":
      cached = new OllamaProvider();
      break;
    default:
      logger.warn(
        { provider: config.llm.provider },
        "Unknown LLM_PROVIDER, defaulting to ollama"
      );
      cached = new OllamaProvider();
  }

  logger.info({ provider: cached.name }, "LLM provider initialised");
  return cached;
}

export type { LLMProvider } from "./types.js";
export { LLMError } from "./types.js";
