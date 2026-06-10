# Northwind Goods — AI Live Chat Support Agent

A small, production-shaped web app that simulates an **e-commerce customer
support chat** powered by a real LLM. A customer asks questions in a chat
widget; an AI support agent answers using grounded store knowledge, can call
tools (e.g. order lookup), streams its reply token-by-token, and every message
is persisted to a database.

Built for the Spur Founding Full-Stack Engineer take-home.

```
┌─────────────────────┐     POST /chat/stream (SSE)      ┌───────────────────────┐
│ SvelteKit + Tailwind │ ───────────────────────────────▶ │ Express + TypeScript   │
│ chat widget          │     GET  /chat/:id/messages     │ (REST API)             │
│ (token streaming)    │ ◀─────────────────────────────── │                        │
└─────────────────────┘                                  └───────────┬───────────┘
                                                                      │
                              ┌───────────────────────────────────────┼────────────────┐
                              ▼                     ▼                  ▼                ▼
                      Conversation service   LLM adapter        Channel layer     Tool layer
                      (Prisma / SQLite)      (Ollama|OpenAI)    (web|wa|ig)       (orderLookup)
                                                   │
                                          grounded prompt ◀── FAQ retriever (RAG-lite)
```

---

## Table of contents

1. [Features](#features)
2. [Tech stack](#tech-stack)
3. [Run it locally](#run-it-locally)
4. [Database setup (migrations & seed)](#database-setup-migrations--seed)
5. [Environment variables](#environment-variables)
6. [API reference](#api-reference)
7. [Architecture & design decisions](#architecture--design-decisions)
8. [LLM notes](#llm-notes)
9. [Robustness](#robustness)
10. [Trade-offs & "If I had more time…"](#trade-offs--if-i-had-more-time)

---

## Features

- **Real LLM replies**, streamed token-by-token over Server-Sent Events.
- **Persistence** — conversations + messages stored in SQLite via Prisma;
  reload restores the full history by `sessionId`.
- **Grounded answers** — a small FAQ knowledge base (shipping, returns, support
  hours, payments, orders, discounts) is retrieved per-question (RAG-lite) and
  injected into the prompt next to the current question, so the agent stays on
  topic even after several turns.
- **Tool / function calling** — the agent can call a mock `orderLookup` tool to
  answer "where is my order ORD-1002?".
- **Swappable LLM provider** — `Ollama` (free, local) or any OpenAI-compatible
  host (OpenAI, Groq, Together…) selected with a single env var.
- **Channel abstraction** — `web` is fully implemented; `whatsapp` / `instagram`
  are documented stubs showing exactly where new channels plug in.
- **Polished UX** — auto-scroll, "agent is typing…" indicator, Enter-to-send,
  disabled send while in flight, and a persistent quick-reply bar (Amazon /
  Flipkart style) that hides questions already asked.
- **Robustness** — input validation, long-message truncation, graceful LLM
  error handling, per-IP rate limiting, security headers, and a central error
  handler so bad input never crashes the server.
- **Tests** — 30 Vitest unit tests covering validation, retrieval, and tools.

---

## Tech stack

| Layer     | Choice                                            |
| --------- | ------------------------------------------------- |
| Frontend  | SvelteKit (Svelte 5 runes) + Tailwind CSS         |
| Backend   | Node.js + TypeScript + Express                    |
| Database  | SQLite via Prisma (swap to Postgres for deploy)   |
| LLM       | Ollama (local) **or** OpenAI-compatible (hosted)  |
| Tests     | Vitest                                            |

---

## Run it locally

### Prerequisites

- **Node.js 18+** (developed on Node 24).
- One LLM option:
  - **Ollama** (free, local) — install from <https://ollama.com>, then
    `ollama pull phi3.5` and make sure `ollama serve` is running. *(default)*
  - **or** an API key for any OpenAI-compatible provider (OpenAI, Groq, etc.).

Open two terminals.

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env          # adjust if needed (see "Environment variables")
npx prisma migrate dev        # creates the SQLite DB + runs the seed
npm run dev                   # API on http://localhost:8787
```

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env          # PUBLIC_API_BASE_URL defaults to localhost:8787
npm run dev                   # UI on http://localhost:5173
```

Open <http://localhost:5173> and start chatting. Try:

- "What's your return policy?"
- "Do you ship to the USA?"
- "When is support open?"
- "Do you have any discounts?"
- "Where is my order ORD-1002?" (triggers the `orderLookup` tool)

Demo order IDs: `ORD-1001`, `ORD-1002`, `ORD-1003`.

### Run the tests

```bash
cd backend
npm test
```

---

## Database setup (migrations & seed)

The app uses **SQLite via Prisma** — no external database to install.

```bash
cd backend
npx prisma migrate dev        # 1. applies the schema, creates prisma/dev.db
                              # 2. automatically runs the seed (prisma/seed.ts)
```

- **Schema:** [backend/prisma/schema.prisma](backend/prisma/schema.prisma) —
  `Conversation` and `Message` models.
- **Seed:** [backend/prisma/seed.ts](backend/prisma/seed.ts) inserts one demo
  conversation so the DB is non-empty on first run. It's idempotent (skips if
  data already exists). Re-run manually with `npm run db:seed`.
- **Inspect data:** `npm run studio` opens Prisma Studio.
- **Reset:** `npx prisma migrate reset` (drops, re-migrates, re-seeds).

**Schema overview**

```prisma
model Conversation {
  id        String    @id @default(cuid())
  channel   String    @default("web")
  metadata  String?   // optional JSON blob
  createdAt DateTime  @default(now())
  updatedAt DateTime  @updatedAt
  messages  Message[]
}

model Message {
  id             String   @id @default(cuid())
  conversationId String
  conversation   Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  sender         String   // "user" | "ai"
  text           String
  createdAt      DateTime @default(now())

  @@index([conversationId, createdAt])
}
```

The client-facing `sessionId` **is** `Conversation.id`, so reloading the page
fetches that conversation's messages and rehydrates the chat.

---

## Environment variables

All backend config lives in `backend/.env`. **No secrets are committed** —
`.env` is gitignored; `.env.example` documents every key.

| Variable             | Default                      | Purpose                                            |
| -------------------- | ---------------------------- | -------------------------------------------------- |
| `PORT`               | `8787`                       | API port                                           |
| `CORS_ORIGIN`        | `http://localhost:5173`      | Allowed frontend origin(s), comma-separated        |
| `DATABASE_URL`       | `file:./dev.db`              | Prisma datasource                                  |
| `LLM_PROVIDER`       | `ollama`                     | `ollama` or `openai`                               |
| `OLLAMA_BASE_URL`    | `http://localhost:11434`     | Ollama server URL                                  |
| `OLLAMA_MODEL`       | `phi3.5`                     | Local model name                                   |
| `OPENAI_API_KEY`     | *(empty)*                    | Key for the OpenAI-compatible provider             |
| `OPENAI_BASE_URL`    | `https://api.openai.com/v1`  | Provider base URL (Groq: `https://api.groq.com/openai/v1`) |
| `OPENAI_MODEL`       | `gpt-4o-mini`                | Hosted model name                                  |
| `LLM_TIMEOUT_MS`     | `60000`                      | Abort LLM calls after this many ms                 |
| `LLM_MAX_TOKENS`     | `512`                        | Max output tokens (cost control)                   |
| `MAX_MESSAGE_LENGTH` | `4000`                       | Long user messages are truncated to this length    |
| `HISTORY_LIMIT`      | `12`                         | Max prior messages sent to the LLM (cost control)  |

The frontend uses a single variable in `frontend/.env`:
`PUBLIC_API_BASE_URL` (the backend base URL).

### Using a hosted LLM (OpenAI / Anthropic-style key)

The LLM layer speaks the **OpenAI-compatible** Chat Completions API, so any
provider exposing that interface works by setting three vars:

```env
LLM_PROVIDER=openai
OPENAI_API_KEY=sk-...                          # your key (OpenAI, Groq, etc.)
OPENAI_BASE_URL=https://api.openai.com/v1      # or https://api.groq.com/openai/v1
OPENAI_MODEL=gpt-4o-mini                        # or e.g. llama-3.1-8b-instant
```

> Anthropic (Claude) uses a different request shape; it would slot in as a new
> `anthropic.provider.ts` implementing the same `LLMProvider` interface — see
> [Architecture](#architecture--design-decisions).

---

## API reference

### `POST /chat/message`
The required JSON contract. Always returns a complete reply.

```jsonc
// Request
{ "message": "What's your return policy?", "sessionId": "optional", "channel": "web" }
// Response
{ "reply": "You can return any unused item within 30 days…", "sessionId": "clx…", "truncated": false }
```

### `POST /chat/stream`
Same body, but streams the reply as Server-Sent Events (used by the UI):

```
data: {"sessionId":"clx…"}
data: {"token":"You"}
data: {"token":" can"}
…
data: {"done":true,"sessionId":"clx…"}
```

### `GET /chat/:sessionId/messages`
Returns the full persisted history for a conversation (used on reload):

```jsonc
{ "sessionId": "clx…", "createdAt": "…", "messages": [ { "sender": "user", "text": "…" }, … ] }
```

### `GET /health`
Liveness probe; reports the active LLM provider.

---

## Architecture & design decisions

The backend is **layered** so each concern is independently swappable and
testable:

```
backend/src/
  index.ts                         server bootstrap (helmet, CORS, logging, routes)
  config.ts                        validated env config (single source of truth)
  logger.ts                        pino logger
  routes/chat.ts                   HTTP layer only — validate, persist, delegate
  middleware/
    errorHandler.ts                central error -> clean JSON (404 + 400 + 500)
    rateLimit.ts                   per-IP rate limiting
  lib/
    prisma.ts                      shared Prisma client
    validation.ts                  zod schemas (input guardrails)
  knowledge/
    faq.ts                         store knowledge (data)
    retriever.ts                   RAG-lite keyword retriever
  services/
    conversation.service.ts        ALL db reads/writes (no Prisma elsewhere)
    chat.service.ts                agent orchestration (prompt -> LLM -> tool -> reply)
    prompt.ts                      system prompt + per-question grounding + history
    llm/
      types.ts                     LLMProvider interface
      ollama.provider.ts           local adapter
      openai.provider.ts           OpenAI-compatible adapter
      index.ts                     factory (selects provider from config)
    channels/
      types.ts                     Channel interface
      index.ts                     web (live) + whatsapp/instagram (stubs)
    tools/
      types.ts                     Tool interface
      orderLookup.ts               mock order-status tool
      index.ts                     registry + JSON tool-call parser/sanitizer
```

**Key decisions**

- **Routes are thin.** They validate input, persist messages, and delegate to
  services. All business logic lives in services, keeping the HTTP layer trivial
  to read and the logic unit-testable.
- **LLM behind an interface.** Nothing outside `services/llm` knows which vendor
  is in use. Adding Anthropic / Gemini = one new file implementing
  `LLMProvider` + one `switch` case in the factory.
- **Channel layer.** Spur runs the same agent across WhatsApp / Instagram / live
  chat. The `Channel` interface is the seam where each surface normalises its
  inbound payload and formats outbound replies — `web` is implemented; the
  others are intentional, documented stubs that throw `NotImplemented`.
- **Tool layer.** Each capability is a named `Tool` with a schema hint. The agent
  emits a one-line JSON tool request, we run it and feed the result back, then it
  writes the final answer. New tools (refund, create-ticket) drop in without
  touching orchestration. Only one tool round-trip per message bounds latency.
- **Per-question grounding.** The retrieved FAQ is injected right next to the
  *latest* user message (not only in the system prompt). This keeps a small
  local model from drifting back to an earlier topic as the conversation grows.
- **RAG-lite, on purpose.** With a tiny FAQ set, a transparent keyword scorer
  (with stop-word filtering) beats embeddings on cost and complexity. The
  `retrieveRelevant` function is the seam where a vector store would slot in.

---

## LLM notes

- **Provider used:** local **Ollama** running `phi3.5` by default (free,
  private, and runs on modest hardware). The exact same code path drives a
  hosted **OpenAI-compatible** model (e.g. OpenAI `gpt-4o-mini` or Groq's free
  tier) — selected with `LLM_PROVIDER=openai`.
- **Prompting strategy:**
  - A **system prompt** sets a concise, friendly support persona and the rules
    (answer the latest question only, never invent facts, how to request a
    tool).
  - The **conversation history** (capped at `HISTORY_LIMIT`) is replayed for
    context.
  - The **latest user message is wrapped with freshly retrieved FAQ context**
    and an explicit "answer ONLY this new question" instruction, which keeps
    answers grounded and on-topic.
  - Temperature is low (`0.2`) for faithful answers.
- **Tool calling** is prompt-based JSON: the model replies with
  `{"tool":"orderLookup","args":{"orderId":"ORD-1002"}}`; the server parses it
  (tolerating code fences / trailing text from small models), runs the tool, and
  asks the model to phrase the final answer.
- **Guardrails:** every LLM call has an `AbortController` timeout and is wrapped
  in try/catch. On any failure (timeout, invalid key, rate limit, server down)
  the user gets a friendly fallback message and the server stays up. A sanitizer
  strips stray tool-call JSON / code fences that small models sometimes leak
  into otherwise-good answers.

---

## Robustness

We expect reviewers to try to break it. Handled cases:

- **Empty / whitespace-only** messages → `400` (UI also disables send).
- **Missing `message` field / malformed JSON body** → `400`, never a crash.
- **Very long messages** (> `MAX_MESSAGE_LENGTH`) → truncated, the reply notes
  it, and the request still succeeds.
- **Unknown `sessionId`** on history fetch → `404`.
- **LLM down / bad key / timeout** → friendly fallback reply; process stays up.
- **Spam** → per-IP rate limit (30 req/min) returns `429`.
- **Oversized payloads** → JSON body capped at 256 KB.
- `helmet` security headers; CORS restricted to configured origins; a global
  `unhandledRejection` guard.

---

## Trade-offs & "If I had more time…"

- **SQLite** is used for zero-setup local dev. It's ephemeral on most free
  hosting tiers — for a real deploy I'd switch the Prisma datasource to
  **Postgres** (a provider/URL change only; no app-code rewrite).
- **RAG is keyword-based.** Great for a handful of FAQs; I'd move to embeddings +
  a vector store as the knowledge base grows.
- **Tooling is a single mock.** I'd add per-tool zod validation and use native
  provider function-calling where available, instead of prompt-based JSON.
- **Auth & multi-tenant.** None (not required). A real product would scope
  conversations to a user/store and add an agent-facing admin view.
- **More tests.** I'd add API integration tests (supertest) and a couple of
  Playwright E2E flows for the streaming UI.
- **Observability.** Structured logs exist; I'd add request tracing and basic
  metrics (latency, token usage, error rate).

---

## Project layout

```
spur-chat/
  backend/    Express + TypeScript API, Prisma, LLM adapters, tests
  frontend/   SvelteKit + Tailwind chat widget
  README.md   you are here
```
