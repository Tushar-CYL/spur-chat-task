import { buildMessages } from "./prompt.js";
import { getLLMProvider } from "./llm/index.js";
import {
  looksLikeToolCall,
  parseToolCall,
  runToolCall,
  stripTrailingToolJson,
} from "./tools/index.js";
import type { ChatMessage } from "./llm/types.js";

/**
 * Agent orchestration: turn conversation history + a user message into a reply.
 *
 * Flow:
 *   1. Build grounded prompt (system + history + user).
 *   2. Ask the LLM.
 *   3. If the model requested a tool, run it, append the result, ask again.
 *   4. Return the final natural-language answer.
 *
 * Only one tool round-trip is allowed to keep latency/cost bounded.
 */
interface HistoryItem {
  sender: string;
  text: string;
}

const FRIENDLY_FALLBACK =
  "Sorry — I'm having trouble responding right now. Please try again in a " +
  "moment, or email support@northwindgoods.example and a human will help.";

export { FRIENDLY_FALLBACK };

/** Non-streaming reply (used by the required JSON endpoint). */
export async function generateReply(
  userMessage: string,
  history: HistoryItem[]
): Promise<string> {
  const provider = getLLMProvider();
  const messages = buildMessages(userMessage, history);

  const first = await provider.generateReply(messages);

  const toolCall = parseToolCall(first);
  if (!toolCall) return stripTrailingToolJson(first);

  const finalMessages = await withToolResult(messages, first, toolCall);
  return stripTrailingToolJson(await provider.generateReply(finalMessages));
}

/**
 * Streaming reply. Tool calls can't be streamed mid-flight, so we buffer the
 * first response; if it's a tool call we resolve it then stream the final
 * answer, otherwise we stream the answer directly.
 */
export async function* generateReplyStream(
  userMessage: string,
  history: HistoryItem[],
  signal?: AbortSignal
): AsyncGenerator<string, void, unknown> {
  const provider = getLLMProvider();
  const messages = buildMessages(userMessage, history);

  // Accumulate a small lookahead so we can reliably tell a tool-call (which
  // may begin with `{` or a ```json fence) from a normal answer before we
  // start streaming tokens to the client.
  const stream = provider.generateReplyStream(messages, signal);
  let lookahead = "";
  let decided = false;

  while (!decided) {
    const next = await stream.next();
    if (next.done) {
      // Stream ended within the lookahead window — emit whatever we have.
      if (lookahead) yield lookahead;
      return;
    }
    lookahead += next.value;
    if (lookahead.trim().length >= 12 || lookahead.includes("\n")) {
      decided = true;
    }
  }

  if (!looksLikeToolCall(lookahead)) {
    // Normal answer — flush the buffer and stream the rest, guarding against a
    // spurious trailing tool-call JSON the model might append.
    yield* guardTrailingJson(prepend(lookahead, stream));
    return;
  }

  // Likely a tool call: drain the rest of this response, then run the tool.
  let buffered = lookahead;
  for await (const token of stream) buffered += token;

  const toolCall = parseToolCall(buffered);
  if (!toolCall) {
    yield stripTrailingToolJson(buffered); // false alarm — emit what we got
    return;
  }

  const finalMessages = await withToolResult(messages, buffered, toolCall);
  yield* guardTrailingJson(
    provider.generateReplyStream(finalMessages, signal)
  );
}

/** Prepend an already-read chunk back onto an async token stream. */
async function* prepend(
  first: string,
  rest: AsyncGenerator<string, void, unknown>
): AsyncGenerator<string, void, unknown> {
  yield first;
  for await (const token of rest) yield token;
}

/**
 * Pass tokens through, but the moment a `{` or a code-fence backtick appears,
 * hold everything after it back: if it turns into a tool-call JSON blob (or an
 * empty trailing fence) we drop it; otherwise (legit prose) we flush it. This
 * stops trailing `{"tool":...}` / ```` ```json ```` artifacts from weak models
 * reaching the user.
 */
async function* guardTrailingJson(
  stream: AsyncGenerator<string, void, unknown>
): AsyncGenerator<string, void, unknown> {
  let held = "";
  let holding = false;

  const triggerIndex = (s: string) => {
    const a = s.indexOf("{");
    const b = s.indexOf("`");
    if (a < 0) return b;
    if (b < 0) return a;
    return Math.min(a, b);
  };

  for await (const token of stream) {
    if (!holding) {
      const at = triggerIndex(token);
      if (at < 0) {
        yield token;
      } else {
        yield token.slice(0, at);
        held = token.slice(at);
        holding = true;
      }
      continue;
    }

    held += token;
    // Release only if it's clearly neither a tool-call nor a code fence.
    const looksSuspicious = /\{\s*"?t/.test(held) || held.includes("`");
    if (held.length > 16 && !looksSuspicious) {
      yield held;
      held = "";
      holding = false;
    }
  }

  // Flush leftover unless it's a tool-call / fence artifact.
  const isArtifact = /\{\s*"tool"/.test(held) || /```/.test(held);
  if (held && !isArtifact) yield held;
}

/** Append the assistant's tool request + the tool result to the message list. */
async function withToolResult(
  messages: ChatMessage[],
  assistantToolRequest: string,
  toolCall: ReturnType<typeof parseToolCall>
): Promise<ChatMessage[]> {
  const result = await runToolCall(toolCall!);
  return [
    ...messages,
    { role: "assistant", content: assistantToolRequest },
    {
      role: "user",
      content: `Tool "${toolCall!.tool}" result: ${result}\n\nNow reply to the customer in plain language.`,
    },
  ];
}
