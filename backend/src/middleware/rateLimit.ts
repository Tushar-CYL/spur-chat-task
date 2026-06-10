import rateLimit from "express-rate-limit";

/**
 * Per-IP rate limit on chat endpoints to blunt abuse / runaway cost.
 * 30 requests/minute is generous for a single chat user but stops spam.
 */
export const chatRateLimiter = rateLimit({
  windowMs: 60_000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests. Please slow down and try again shortly." },
});
