import express from "express";
import cors from "cors";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { config } from "./config.js";
import { logger } from "./logger.js";
import { chatRouter } from "./routes/chat.js";
import { chatRateLimiter } from "./middleware/rateLimit.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";

const app = express();

// Security headers + structured request logging.
app.use(helmet());
app.use(pinoHttp({ logger }));

// CORS — allow only configured frontend origins.
app.use(
  cors({
    origin: config.corsOrigins,
    methods: ["GET", "POST"],
  })
);

// Body parsing with a hard size cap (defence against huge payloads).
app.use(express.json({ limit: "256kb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true, provider: config.llm.provider });
});

app.use("/chat", chatRateLimiter, chatRouter);

app.use(notFound);
app.use(errorHandler);

// Guard against unexpected crashes taking the process down.
process.on("unhandledRejection", (reason) => {
  logger.error({ reason }, "Unhandled promise rejection");
});

const server = app.listen(config.port, () => {
  logger.info(
    `Spur chat backend listening on http://localhost:${config.port} (LLM: ${config.llm.provider})`
  );
});

process.on("SIGTERM", () => server.close(() => process.exit(0)));

export { app };
