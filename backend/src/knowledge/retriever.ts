import { FAQ, type FaqEntry } from "./faq.js";

/**
 * Naive keyword-overlap retriever (RAG-lite).
 *
 * We intentionally avoid embeddings here: the FAQ set is tiny, so a transparent
 * keyword scorer is cheaper, dependency-free, and easy to reason about. The
 * interface (retrieveRelevant) is the seam where a real vector store would slot
 * in later without touching callers.
 */
// Common words carry no topical signal and would otherwise create false
// matches (e.g. "how" matching the keyword phrase "how long").
const STOPWORDS = new Set([
  "how", "the", "you", "your", "are", "for", "with", "what", "does", "did",
  "can", "have", "and", "get", "got", "was", "were", "this", "that", "from",
  "about", "would", "could", "should", "will", "any", "out", "now", "when",
  "where", "who", "why", "our", "their", "them", "they", "but", "not",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOPWORDS.has(t));
}

function scoreEntry(queryTokens: string[], entry: FaqEntry): number {
  const haystack = [
    entry.topic,
    entry.question,
    entry.answer,
    ...entry.keywords,
  ]
    .join(" ")
    .toLowerCase();

  let score = 0;
  for (const token of queryTokens) {
    // Strong signal: the token matches a keyword at the word level (so "how"
    // does not match the keyword phrase "how long"). Weaker: appears anywhere.
    const keywordHit = entry.keywords.some((k) => {
      const words = k.toLowerCase().split(/\s+/);
      return words.some((w) => w === token || (token.length > 3 && w.startsWith(token)));
    });
    if (keywordHit) {
      score += 3;
    } else if (haystack.includes(token)) {
      score += 1;
    }
  }
  return score;
}

/**
 * Return the top-K most relevant FAQ entries for a user query.
 * Falls back to all entries when nothing matches, so the agent is never
 * left without grounding context.
 */
export function retrieveRelevant(query: string, k = 3): FaqEntry[] {
  const tokens = tokenize(query);
  if (tokens.length === 0) return FAQ.slice(0, k);

  const ranked = FAQ.map((entry) => ({ entry, score: scoreEntry(tokens, entry) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);

  if (ranked.length === 0) return FAQ.slice(0, k);
  return ranked.slice(0, k).map((r) => r.entry);
}
