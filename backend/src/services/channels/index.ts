import type { Channel, InboundContext } from "./types.js";

/** Live-chat web widget channel — the one fully implemented surface. */
export const webChannel: Channel = {
  id: "web",
  parseInbound(raw): InboundContext {
    return { text: raw.message, sessionId: raw.sessionId };
  },
  formatOutbound(reply: string): string {
    return reply;
  },
};

/**
 * Stub channels. They share the same interface so wiring a real adapter later
 * (verify webhook signature, map sender id -> session, format rich replies) is
 * a drop-in — no orchestration changes needed.
 */
function notImplemented(id: string): Channel {
  return {
    id,
    parseInbound() {
      throw new Error(`${id} channel is not implemented yet.`);
    },
    formatOutbound(reply) {
      return reply;
    },
  };
}

export const whatsappChannel = notImplemented("whatsapp");
export const instagramChannel = notImplemented("instagram");

const CHANNELS = new Map<string, Channel>([
  [webChannel.id, webChannel],
  [whatsappChannel.id, whatsappChannel],
  [instagramChannel.id, instagramChannel],
]);

/** Resolve a channel by id, defaulting to web. */
export function getChannel(id: string | undefined): Channel {
  return CHANNELS.get(id ?? "web") ?? webChannel;
}
