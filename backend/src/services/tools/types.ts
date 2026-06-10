/**
 * Tool (function-calling) abstraction.
 *
 * This is the seam that shows how the agent grows beyond chat: each Tool is a
 * named, schema-described capability the model can request. Today we ship a
 * mock orderLookup; tomorrow you'd add refundOrder, createTicket, etc. — without
 * changing the orchestration code.
 */
export interface Tool<Args = Record<string, unknown>> {
  name: string;
  description: string;
  /** Plain-English arg description shown to the model in the prompt. */
  argsHint: string;
  run(args: Args): Promise<string>;
}

export interface ToolCall {
  tool: string;
  args: Record<string, unknown>;
}
