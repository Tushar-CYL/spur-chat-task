<script>
  import { tick } from "svelte";
  import { fetchHistory, streamReply } from "$lib/api.js";

  const STORAGE_KEY = "spur-chat-session";
  const SUGGESTIONS = [
    "What's your return policy?",
    "Do you ship to the USA?",
    "When is support open?",
    "Where is my order ORD-1002?",
    "What payment methods do you accept?",
    "Do you have any discounts?",
    "How do I cancel my order?",
    "How long does delivery take?",
  ];

  /** @type {{ sender: "user" | "ai", text: string }[]} */
  let messages = $state([]);
  let input = $state("");
  let sending = $state(false);
  let errorMsg = $state("");
  let sessionId = $state("");
  /** @type {HTMLDivElement | undefined} */
  let scroller;
  /** @type {HTMLTextAreaElement | undefined} */
  let inputEl;

  // Load any prior conversation on mount.
  $effect(() => {
    const saved =
      typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    if (saved) {
      sessionId = saved;
      fetchHistory(saved)
        .then((data) => {
          messages = data.messages.map((m) => ({
            sender: m.sender === "ai" ? "ai" : "user",
            text: m.text,
          }));
          scrollToBottom();
        })
        .catch(() => {
          // Stale/unknown session — start fresh.
          localStorage.removeItem(STORAGE_KEY);
          sessionId = "";
        });
    }
  });

  async function scrollToBottom() {
    await tick();
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }

  async function send() {
    const text = input.trim();
    if (!text || sending) return;

    errorMsg = "";
    sending = true;
    input = "";

    // Local working copy keeps indices unambiguous while tokens stream in.
    const history = [...messages, { sender: /** @type {const} */ ("user"), text }];
    messages = history;
    scrollToBottom();

    let aiText = "";

    try {
      const { sessionId: sid } = await streamReply(
        { message: text, sessionId: sessionId || undefined },
        (token) => {
          aiText += token;
          messages = [...history, { sender: "ai", text: aiText }];
          scrollToBottom();
        }
      );

      if (sid && sid !== sessionId) {
        sessionId = sid;
        localStorage.setItem(STORAGE_KEY, sid);
      }

      if (!aiText) {
        messages = [
          ...history,
          { sender: "ai", text: "Sorry, I didn't catch that. Could you try rephrasing?" },
        ];
      }
    } catch (err) {
      // Drop any partial AI bubble and surface a friendly error.
      messages = history;
      errorMsg =
        err instanceof Error ? err.message : "Something went wrong. Please try again.";
    } finally {
      sending = false;
      await tick();
      inputEl?.focus();
    }
  }

  /** @param {KeyboardEvent} e */
  function onKeydown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  /** @param {string} s */
  function useSuggestion(s) {
    input = s;
    send();
  }

  function resetChat() {
    localStorage.removeItem(STORAGE_KEY);
    sessionId = "";
    messages = [];
    errorMsg = "";
    inputEl?.focus();
  }

  // Quick replies shown above the composer throughout the chat (Amazon/Flipkart
  // style). Hides ones the user has already asked so the list stays fresh.
  const asked = $derived(
    new Set(messages.filter((m) => m.sender === "user").map((m) => m.text.toLowerCase()))
  );
  const quickReplies = $derived(
    SUGGESTIONS.filter((s) => !asked.has(s.toLowerCase())).slice(0, 4)
  );
</script>

<div class="flex min-h-screen items-center justify-center p-4">
  <main
    class="flex h-[88vh] max-h-[760px] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-slate-200"
  >
    <!-- Header -->
    <header
      class="flex items-center gap-3 border-b border-slate-200 bg-brand-600 px-5 py-4 text-white"
    >
      <div
        class="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-lg font-semibold"
      >
        N
      </div>
      <div class="flex-1">
        <h1 class="text-sm font-semibold leading-tight">Northwind Goods Support</h1>
        <p class="flex items-center gap-1.5 text-xs text-white/80">
          <span class="inline-block h-2 w-2 rounded-full bg-emerald-300"></span>
          AI agent · online 24/7
        </p>
      </div>
      <button
        onclick={resetChat}
        class="rounded-md px-2 py-1 text-xs text-white/80 transition hover:bg-white/15 hover:text-white"
        title="Start a new conversation"
      >
        New chat
      </button>
    </header>

    <!-- Messages -->
    <div bind:this={scroller} class="flex-1 space-y-3 overflow-y-auto bg-slate-50 px-4 py-5">
      {#if messages.length === 0}
        <div class="mt-6 text-center">
          <p class="text-sm text-slate-500">
            👋 Hi! I'm your support assistant. Ask me anything, or try:
          </p>
          <div class="mt-4 flex flex-wrap justify-center gap-2">
            {#each SUGGESTIONS.slice(0, 4) as s}
              <button
                onclick={() => useSuggestion(s)}
                class="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 transition hover:border-brand-500 hover:text-brand-600"
              >
                {s}
              </button>
            {/each}
          </div>
        </div>
      {/if}

      {#each messages as m, i (i)}
        <div class="flex {m.sender === 'user' ? 'justify-end' : 'justify-start'}">
          <div
            class="bubble-in max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm {m.sender ===
            'user'
              ? 'rounded-br-sm bg-brand-600 text-white'
              : 'rounded-bl-sm bg-white text-slate-800 ring-1 ring-slate-200'}"
          >
            {m.text}
          </div>
        </div>
      {/each}

      <!-- Typing indicator: shown while waiting for the first streamed token. -->
      {#if sending && (messages.length === 0 || messages[messages.length - 1].sender === "user")}
        <div class="flex justify-start">
          <div
            class="bubble-in rounded-2xl rounded-bl-sm bg-white px-4 py-3 shadow-sm ring-1 ring-slate-200"
          >
            <span class="flex gap-1">
              <span class="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.3s]"></span>
              <span class="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.15s]"></span>
              <span class="h-2 w-2 animate-bounce rounded-full bg-slate-400"></span>
            </span>
          </div>
        </div>
      {/if}
    </div>

    <!-- Error banner -->
    {#if errorMsg}
      <div class="border-t border-rose-100 bg-rose-50 px-4 py-2 text-xs text-rose-600">
        {errorMsg}
      </div>
    {/if}

    <!-- Quick replies (persistent, Amazon/Flipkart style) -->
    {#if messages.length > 0 && !sending && quickReplies.length > 0}
      <div class="flex gap-2 overflow-x-auto border-t border-slate-200 bg-white px-3 pt-2.5 pb-0.5">
        {#each quickReplies as s}
          <button
            onclick={() => useSuggestion(s)}
            class="shrink-0 whitespace-nowrap rounded-full border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 transition hover:border-brand-500 hover:bg-brand-50 hover:text-brand-600"
          >
            {s}
          </button>
        {/each}
      </div>
    {/if}

    <!-- Composer -->
    <div class="border-t border-slate-200 bg-white px-3 py-3">
      <div class="flex items-end gap-2">
        <textarea
          bind:this={inputEl}
          bind:value={input}
          onkeydown={onKeydown}
          rows="1"
          maxlength="4000"
          placeholder="Type your message…"
          class="max-h-32 flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
        ></textarea>
        <button
          onclick={send}
          disabled={sending || input.trim().length === 0}
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-40"
          title="Send"
          aria-label="Send message"
        >
          {#if sending}
            <span class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"></span>
          {:else}
            <svg viewBox="0 0 24 24" class="h-5 w-5" fill="currentColor">
              <path d="M3.4 20.4l17.45-7.48a1 1 0 000-1.84L3.4 3.6a.993.993 0 00-1.39.91L2 9.12c0 .5.37.93.87.99L17 12 2.87 13.88c-.5.07-.87.5-.87 1l.01 4.61c0 .71.73 1.2 1.39.91z" />
            </svg>
          {/if}
        </button>
      </div>
      <p class="mt-1.5 px-1 text-[11px] text-slate-400">
        Press Enter to send · Shift+Enter for a new line
      </p>
    </div>
  </main>
</div>
