import { Router, type Request, type Response } from "express";
import { chatMessageSchema, wasTruncated } from "../lib/validation.js";
import { getChannel } from "../services/channels/index.js";
import {
  addMessage,
  getConversationMessages,
  getOrCreateConversation,
  getRecentHistory,
} from "../services/conversation.service.js";
import {
  FRIENDLY_FALLBACK,
  generateReply,
  generateReplyStream,
} from "../services/chat.service.js";
import { stripTrailingToolJson } from "../services/tools/index.js";
import { logger } from "../logger.js";

export const chatRouter = Router();

const TRUNCATION_NOTE =
  "\n\n(Note: your message was very long, so I focused on the first part of it.)";

/**
 * POST /chat/message  — required JSON contract.
 * Body: { message, sessionId?, channel? }
 * Returns: { reply, sessionId, truncated? }
 *
 * Persists both the user message and the AI reply. LLM failures degrade to a
 * friendly fallback reply (still persisted) rather than a 500.
 */
chatRouter.post("/message", async (req: Request, res: Response) => {
  const parsed = chatMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: "Invalid request",
      details: parsed.error.issues.map((i) => i.message),
    });
  }

  const truncated = wasTruncated(req.body?.message);
  const channel = getChannel(parsed.data.channel);
  const { text } = channel.parseInbound({
    message: parsed.data.message,
    sessionId: parsed.data.sessionId,
  });

  const { id: sessionId } = await getOrCreateConversation(
    parsed.data.sessionId,
    channel.id
  );

  await addMessage(sessionId, "user", text);
  const history = await getRecentHistory(sessionId);

  let reply: string;
  try {
    reply = await generateReply(text, history);
  } catch (err) {
    logger.error({ err }, "LLM generateReply failed");
    reply = FRIENDLY_FALLBACK;
  }

  if (truncated) reply += TRUNCATION_NOTE;

  await addMessage(sessionId, "ai", reply);

  return res.json({ reply: channel.formatOutbound(reply), sessionId, truncated });
});

/**
 * POST /chat/stream — Server-Sent Events token stream (UX showcase).
 * Same body as /message. Emits `data: {"token": "..."}` events, a final
 * `data: {"done": true, "sessionId": "..."}`, then closes.
 */
chatRouter.post("/stream", async (req: Request, res: Response) => {
  const parsed = chatMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: "Invalid request",
      details: parsed.error.issues.map((i) => i.message),
    });
  }

  const truncated = wasTruncated(req.body?.message);
  const channel = getChannel(parsed.data.channel);
  const { text } = channel.parseInbound({
    message: parsed.data.message,
    sessionId: parsed.data.sessionId,
  });

  const { id: sessionId } = await getOrCreateConversation(
    parsed.data.sessionId,
    channel.id
  );
  await addMessage(sessionId, "user", text);
  const history = await getRecentHistory(sessionId);

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
  });
  res.write(`data: ${JSON.stringify({ sessionId })}\n\n`);

  // Abort the LLM call if the client disconnects.
  const ac = new AbortController();
  req.on("close", () => ac.abort());

  let full = "";
  try {
    for await (const token of generateReplyStream(text, history, ac.signal)) {
      full += token;
      res.write(`data: ${JSON.stringify({ token })}\n\n`);
    }
  } catch (err) {
    logger.error({ err }, "LLM stream failed");
    if (!full) {
      full = FRIENDLY_FALLBACK;
      res.write(`data: ${JSON.stringify({ token: full })}\n\n`);
    }
  }

  if (truncated) {
    full += TRUNCATION_NOTE;
    res.write(`data: ${JSON.stringify({ token: TRUNCATION_NOTE })}\n\n`);
  }

  // Persist the assembled reply (skip if the client bailed before any output).
  if (full) await addMessage(sessionId, "ai", stripTrailingToolJson(full));

  res.write(`data: ${JSON.stringify({ done: true, sessionId })}\n\n`);
  res.end();
});

/**
 * GET /chat/:sessionId/messages — history for reload.
 */
chatRouter.get("/:sessionId/messages", async (req: Request, res: Response) => {
  const { sessionId } = req.params;
  const conversation = await getConversationMessages(sessionId);
  if (!conversation) {
    return res.status(404).json({ error: "Conversation not found" });
  }
  return res.json({
    sessionId: conversation.id,
    createdAt: conversation.createdAt,
    messages: conversation.messages,
  });
});
