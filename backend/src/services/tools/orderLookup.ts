import type { Tool } from "./types.js";

/**
 * Mock order-lookup tool. In a real system this would hit Shopify / an OMS;
 * here it returns deterministic fake data so the agentic flow is demonstrable
 * and testable without external dependencies.
 */
const FAKE_ORDERS: Record<
  string,
  { status: string; eta: string; items: string }
> = {
  "ORD-1001": {
    status: "Shipped",
    eta: "arriving in 2 days",
    items: "1x Wool Throw Blanket",
  },
  "ORD-1002": {
    status: "Processing",
    eta: "ships within 24 hours",
    items: "2x Ceramic Mug, 1x Coffee Sampler",
  },
  "ORD-1003": {
    status: "Delivered",
    eta: "delivered yesterday",
    items: "1x Desk Lamp",
  },
};

export const orderLookupTool: Tool<{ orderId?: string }> = {
  name: "orderLookup",
  description: "Look up the status of a customer order by its order ID.",
  argsHint: '{"orderId": "ORD-1001"}',
  async run({ orderId }) {
    if (!orderId || typeof orderId !== "string") {
      return "No order ID was provided. Ask the customer for their order number (e.g. ORD-1001).";
    }
    const normalized = orderId.trim().toUpperCase();
    const order = FAKE_ORDERS[normalized];
    if (!order) {
      return `No order found with ID ${normalized}. Double-check the order number; it usually looks like ORD-1001.`;
    }
    return `Order ${normalized}: ${order.status}, ${order.eta}. Items: ${order.items}.`;
  },
};
