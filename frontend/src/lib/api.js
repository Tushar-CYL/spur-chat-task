import { PUBLIC_API_BASE_URL } from "$env/static/public";

const BASE = PUBLIC_API_BASE_URL ?? "http://localhost:8787";

/**
 * @typedef {{ id?: string, sender: "user" | "ai", text: string, createdAt?: string }} ChatMessage
 */

/**
 * Fetch the full message history for a session (used on reload).
 * @param {string} sessionId
 * @returns {Promise<{ sessionId: string, messages: ChatMessage[] }>}
 */
export async function fetchHistory(sessionId) {
  const res = await fetch(`${BASE}/chat/${encodeURIComponent(sessionId)}/messages`);
  if (!res.ok) throw new Error(`History request failed (${res.status})`);
  return res.json();
}

/**
 * Stream an AI reply token-by-token over SSE.
 * Calls `onToken` for each chunk and resolves with the final sessionId.
 *
 * @param {{ message: string, sessionId?: string }} params
 * @param {(token: string) => void} onToken
 * @param {AbortSignal} [signal]
 * @returns {Promise<{ sessionId: string }>}
 */
export async function streamReply({ message, sessionId }, onToken, signal) {
  const res = await fetch(`${BASE}/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, sessionId }),
    signal,
  });

  if (!res.ok || !res.body) {
    // Surface validation errors (e.g. empty message) cleanly.
    let detail = "";
    try {
      const j = await res.json();
      detail = Array.isArray(j.details) ? j.details.join(", ") : j.error ?? "";
    } catch {
      /* ignore */
    }
    throw new Error(detail || `Request failed (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let resolvedSession = sessionId ?? "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let nl;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      try {
        const event = JSON.parse(line.slice(5).trim());
        if (event.sessionId) resolvedSession = event.sessionId;
        if (event.token) onToken(event.token);
      } catch {
        /* ignore keep-alive / partial lines */
      }
    }
  }

  return { sessionId: resolvedSession };
}
