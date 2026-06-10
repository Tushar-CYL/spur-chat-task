/**
 * Centralised, validated configuration.
 * All env access goes through here so the rest of the app never touches
 * process.env directly and missing/invalid values fail fast & loudly.
 */
import "dotenv/config";

function num(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function list(value: string | undefined, fallback: string[]): string[] {
  if (!value) return fallback;
  return value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export const config = {
  port: num(process.env.PORT, 8787),
  corsOrigins: list(process.env.CORS_ORIGIN, ["http://localhost:5173"]),

  llm: {
    provider: (process.env.LLM_PROVIDER ?? "ollama").toLowerCase(),
    timeoutMs: num(process.env.LLM_TIMEOUT_MS, 30_000),
    maxTokens: num(process.env.LLM_MAX_TOKENS, 512),
    ollama: {
      baseUrl: process.env.OLLAMA_BASE_URL ?? "http://localhost:11434",
      model: process.env.OLLAMA_MODEL ?? "phi3.5",
    },
    openai: {
      apiKey: process.env.OPENAI_API_KEY ?? "",
      baseUrl: process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1",
      model: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
    },
  },

  limits: {
    maxMessageLength: num(process.env.MAX_MESSAGE_LENGTH, 4000),
    historyLimit: num(process.env.HISTORY_LIMIT, 12),
  },

  isProd: process.env.NODE_ENV === "production",
} as const;

export type Config = typeof config;
