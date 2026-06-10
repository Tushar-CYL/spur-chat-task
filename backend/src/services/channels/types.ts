/**
 * Channel abstraction.
 *
 * Spur runs the same agent across WhatsApp, Instagram, live chat & Facebook.
 * This layer is where each surface plugs in: a Channel normalises an inbound
 * payload into plain text and formats the agent's reply for that surface.
 *
 * Today only `web` is fully implemented; WhatsApp/Instagram are intentional
 * stubs that document exactly where their adapters would live.
 */
export interface InboundContext {
  text: string;
  sessionId?: string;
}

export interface Channel {
  readonly id: string;
  /** Extract plain user text + session from a channel-specific payload. */
  parseInbound(raw: { message: string; sessionId?: string }): InboundContext;
  /** Format the agent's plain-text reply for this channel. */
  formatOutbound(reply: string): string;
}
