import type { Tool, ToolCall } from "./types.js";
import { orderLookupTool } from "./orderLookup.js";

/** Registry of all tools available to the agent. */
const TOOLS: Tool<any>[] = [orderLookupTool];

const REGISTRY = new Map(TOOLS.map((t) => [t.name, t]));

/** Human-readable tool list injected into the system prompt. */
export function listToolSpecsForPrompt(): string {
  if (TOOLS.length === 0) return "(none)";
  return TOOLS.map(
    (t) => `- ${t.name}: ${t.description} Args: ${t.argsHint}`
  ).join("\n");
}

/**
 * Detect whether the model's raw output is a tool-call request.
 * The model is instructed to emit a single JSON line: {"tool":"...","args":{...}}
 * Some models append prose after it, so we extract the first brace-balanced
 * JSON object rather than relying on a naive regex.
 */
export function parseToolCall(raw: string): ToolCall | null {
  const trimmed = stripCodeFences(raw.trim());
  if (!trimmed.startsWith("{") || !trimmed.includes('"tool"')) return null;

  const json = extractFirstJsonObject(trimmed);
  if (!json) return null;

  try {
    const parsed = JSON.parse(json);
    if (parsed && typeof parsed.tool === "string") {
      return { tool: parsed.tool, args: parsed.args ?? {} };
    }
  } catch {
    return null;
  }
  return null;
}

/** Remove a leading ```json / ``` markdown code fence wrapper if present. */
function stripCodeFences(text: string): string {
  if (!text.startsWith("```")) return text;
  return text
    .replace(/^```[a-zA-Z]*\s*/, "")
    .replace(/```\s*$/, "")
    .trim();
}

/**
 * True if the model's output looks like it is (or is starting to be) a
 * tool-call request — used to decide whether to buffer before streaming.
 */
export function looksLikeToolCall(start: string): boolean {
  const s = start.trimStart();
  return s.startsWith("{") || s.startsWith("```");
}

/**
 * Weak models sometimes append a spurious tool-call JSON blob AFTER a perfectly
 * good natural-language answer. Strip any trailing `{"tool"...}` (optionally
 * fenced) so it never leaks into the displayed/persisted reply.
 */
export function stripTrailingToolJson(text: string): string {
  // Remove a trailing fenced code block containing a tool call.
  let cleaned = text.replace(/```[a-zA-Z]*\s*\{[\s\S]*"tool"[\s\S]*$/m, "");
  // Remove a bare trailing tool-call object.
  const idx = cleaned.search(/\{\s*"tool"\s*:/);
  if (idx >= 0) cleaned = cleaned.slice(0, idx);
  // Remove any dangling code-fence markers (e.g. an empty trailing ```json).
  cleaned = cleaned.replace(/```[a-zA-Z]*\s*$/m, "");
  return cleaned.trimEnd();
}

/** Extract the first complete, brace-balanced JSON object from a string. */
function extractFirstJsonObject(text: string): string | null {
  const start = text.indexOf("{");
  if (start < 0) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

/** Run a parsed tool call, returning the tool's textual result. */
export async function runToolCall(call: ToolCall): Promise<string> {
  const tool = REGISTRY.get(call.tool);
  if (!tool) {
    return `Unknown tool "${call.tool}". Answer the customer directly instead.`;
  }
  return tool.run(call.args);
}

export { TOOLS };
