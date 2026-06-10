/**
 * Domain knowledge for our fictional store, "Northwind Goods".
 *
 * Kept as structured entries (not one big string) so the retriever can score
 * and inject only the most relevant facts into the prompt — this keeps prompts
 * small/cheap and answers grounded.
 */
export interface FaqEntry {
  id: string;
  topic: string;
  /** Extra keywords to improve retrieval matching. */
  keywords: string[];
  question: string;
  answer: string;
}

export const STORE_NAME = "Northwind Goods";

export const FAQ: FaqEntry[] = [
  {
    id: "shipping",
    topic: "Shipping",
    keywords: ["ship", "shipping", "delivery", "deliver", "usa", "us", "uk", "canada", "india", "europe", "international", "worldwide", "abroad", "overseas", "tracking", "track", "how long", "arrive", "shipping cost", "free shipping", "postage"],
    question: "What are your shipping options and times?",
    answer:
      "We ship worldwide. Domestic (US) orders arrive in 3–5 business days; " +
      "international orders take 7–14 business days. Standard shipping is free " +
      "on orders over $50, otherwise it's a flat $5. You'll get a tracking link " +
      "by email once your order ships.",
  },
  {
    id: "returns",
    topic: "Returns & Refunds",
    keywords: ["return", "returns", "refund", "refunds", "exchange", "replace", "money back", "send back", "give back", "damaged", "defective", "broken", "faulty", "wrong item", "warranty", "return policy"],
    question: "What is your return and refund policy?",
    answer:
      "You can return any unused item within 30 days of delivery for a full " +
      "refund. Keep the original packaging. Refunds are issued to your original " +
      "payment method within 5–7 business days of us receiving the return. " +
      "Damaged or defective items are replaced free of charge.",
  },
  {
    id: "support-hours",
    topic: "Support Hours",
    keywords: ["hours", "open", "support", "contact", "phone", "email", "reach", "available", "when"],
    question: "When is customer support available?",
    answer:
      "Our human support team is available Monday–Friday, 9am–6pm EST. This AI " +
      "assistant is available 24/7. You can also email support@northwindgoods.example " +
      "and we'll reply within one business day.",
  },
  {
    id: "payments",
    topic: "Payments",
    keywords: ["pay", "payment", "payments", "card", "credit card", "debit", "visa", "mastercard", "amex", "paypal", "stripe", "razorpay", "upi", "cod", "cash on delivery", "apple pay", "google pay", "checkout"],
    question: "What payment methods do you accept?",
    answer:
      "We accept all major credit/debit cards (Visa, Mastercard, Amex), PayPal, " +
      "and Apple/Google Pay. All payments are processed securely; we never store " +
      "your card details.",
  },
  {
    id: "orders",
    topic: "Order Status",
    keywords: ["order", "orders", "status", "where", "track", "tracking", "cancel", "cancellation", "change order", "modify", "update order", "my order", "order number"],
    question: "How do I check or change my order?",
    answer:
      "Share your order number (e.g. ORD-1001) and I can look up its current " +
      "status. Orders can be changed or cancelled within 1 hour of being placed, " +
      "before they enter fulfillment.",
  },
  {
    id: "discounts",
    topic: "Discounts & Coupons",
    keywords: ["discount", "coupon", "promo", "promo code", "voucher", "offer", "sale", "deal", "cheaper", "first order", "newsletter"],
    question: "Do you offer any discounts?",
    answer:
      "Yes! New customers get 10% off their first order with code WELCOME10. We " +
      "also share seasonal deals with newsletter subscribers, so it's worth " +
      "signing up at checkout.",
  },
];
