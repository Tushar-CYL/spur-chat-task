import { STORE_NAME, type FaqEntry } from "../knowledge/faq.js";
import { retrieveRelevant } from "../knowledge/retriever.js";
import { listToolSpecsForPrompt } from "./tools/index.js";
import type { ChatMessage } from "./llm/types.js";

/**
 * Builds the message array sent to the LLM:
 *   [ system prompt + grounding ]  +  [ recent conversation history ]
 *
 * The system prompt defines the persona, injects only the most relevant FAQ
 * entries (RAG-lite), and tells the model how to request a tool call.
 */

interface HistoryItem {
  sender: string; // "user" | "ai"
  text: string;
}

function renderFaq(entries: FaqEntry[]): string {
  return entries
    .map((e) => `- ${e.topic}: ${e.answer}`)
    .join("\n");
}

export function buildSystemPrompt(): string {
  return [
    `You are a friendly, helpful customer support agent for "${STORE_NAME}", a small online store.`,
    "",
    "How to behave:",
    "- Read the customer's LATEST message and answer THAT question specifically.",
    "- Each message may be a brand-new topic — never assume it continues the previous one.",
    "- Be warm and concise (1–4 sentences). Sound like a real human support rep.",
    "- Use only the store information you are given. If something isn't covered, say you're not sure and offer to connect a human.",
    "- Never invent prices, dates, tracking numbers, or policies.",
    "- Do not bring up orders, shipping, or returns unless the customer's latest message is about them.",
    "",
    "Tools (use only when clearly relevant to the latest message):",
    listToolSpecsForPrompt(),
    "",
    "To use a tool, reply with ONLY one line of raw JSON (no markdown, no code fences, nothing else):",
    '{"tool":"<name>","args":{...}}',
    "Only call orderLookup when the customer provides an order number. After the tool result, write the final natural-language answer.",
  ].join("\n");
}

/**
 * Fresh, question-specific grounding injected right before the latest user
 * message. Keeping the relevant FAQ next to the current question (rather than
 * only at the top) stops small models from drifting back to earlier topics.
 */
function buildContextForQuestion(userMessage: string): string {
  const relevant = retrieveRelevant(userMessage, 3);
  return [
    "Relevant store information for the customer's current question:",
    renderFaq(relevant),
    "",
    "Now answer ONLY this new question:",
    userMessage,
  ].join("\n");
}

export function buildMessages(
  userMessage: string,
  history: HistoryItem[]
): ChatMessage[] {
  const messages: ChatMessage[] = [
    { role: "system", content: buildSystemPrompt() },
  ];

  // Prior turns give conversational context, but exclude the just-added latest
  // user message — we re-add it below wrapped in fresh grounding.
  const priorTurns =
    history.length && history[history.length - 1].sender === "user"
      ? history.slice(0, -1)
      : history;

  for (const item of priorTurns) {
    messages.push({
      role: item.sender === "ai" ? "assistant" : "user",
      content: item.text,
    });
  }

  // Latest user message + its fresh, retrieved grounding.
  messages.push({ role: "user", content: buildContextForQuestion(userMessage) });

  return messages;
}
