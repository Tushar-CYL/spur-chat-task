import { prisma } from "../lib/prisma.js";
import { config } from "../config.js";

export type Sender = "user" | "ai";

/**
 * All conversation/message persistence lives here so routes never touch Prisma
 * directly (separation of concerns + a single place to swap the data layer).
 */

/** Get an existing conversation by id, or create a fresh one. */
export async function getOrCreateConversation(
  sessionId: string | undefined,
  channel: string
): Promise<{ id: string; created: boolean }> {
  if (sessionId) {
    const existing = await prisma.conversation.findUnique({
      where: { id: sessionId },
      select: { id: true },
    });
    if (existing) return { id: existing.id, created: false };
  }

  const conversation = await prisma.conversation.create({
    data: { channel },
    select: { id: true },
  });
  return { id: conversation.id, created: true };
}

export async function addMessage(
  conversationId: string,
  sender: Sender,
  text: string
) {
  return prisma.message.create({
    data: { conversationId, sender, text },
  });
}

/**
 * Return the most recent messages for a conversation, oldest-first.
 * Capped by HISTORY_LIMIT to bound prompt size / cost.
 */
export async function getRecentHistory(conversationId: string) {
  const messages = await prisma.message.findMany({
    where: { conversationId },
    orderBy: { createdAt: "desc" },
    take: config.limits.historyLimit,
    select: { sender: true, text: true },
  });
  return messages.reverse();
}

/** Full message history for a conversation (used by the GET endpoint). */
export async function getConversationMessages(conversationId: string) {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: {
      id: true,
      createdAt: true,
      messages: {
        orderBy: { createdAt: "asc" },
        select: { id: true, sender: true, text: true, createdAt: true },
      },
    },
  });
  return conversation;
}
