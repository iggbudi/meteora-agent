import express from "express";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { config } from "./config.js";
import { runDecision, runDecisionSync } from "./orchestrator.js";
import { createRateLimiter } from "./lib/rate-limit.js";
import { logger } from "./lib/logger.js";
import { AbortError } from "./lib/timeout.js";
import { validateInputs, ValidationError, validateToken } from "./lib/validate.js";
import { discoverPoolsByToken } from "./tools/dexscreener.js";
import { getTokenInfo, getTokenPrice } from "./tools/jupiter.js";
import { readDecisionLog, getDecisionStats } from "./lib/decision-log.js";

const app = express();
const checkRateLimit = createRateLimiter({
  maxRequests: config.rateLimitMax,
  windowMs: config.rateLimitWindowMs,
});

const __dirname = dirname(fileURLToPath(import.meta.url));

function getClientIp(req: express.Request): string {
  return req.ip || req.socket.remoteAddress || "unknown";
}

function parseDecisionQuery(req: express.Request) {
  const token = String(req.query.token || "SOL");
  const pool = String(req.query.pool || "SOL-USDC");
  const dryRun = req.query.dry_run === "true";
  return { ...validateInputs(token, pool), dryRun };
}

function rateLimitMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  if (!checkRateLimit(getClientIp(req))) {
    logger.warn("rate_limit.exceeded", { ip: getClientIp(req) });
    res.status(429).json({ error: "Rate limit exceeded" });
    return;
  }
  next();
}

function authMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  if (!config.apiKey) return next();

  const headerKey = req.headers["x-api-key"];
  const queryKey = req.query.api_key;
  const provided = String(
    (Array.isArray(headerKey) ? headerKey[0] : headerKey)
    || (Array.isArray(queryKey) ? queryKey[0] : queryKey)
    || "",
  );
  if (provided !== config.apiKey) {
    logger.warn("auth.failed", { ip: getClientIp(req), path: req.path });
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}

app.get("/api/decision/stream", authMiddleware, rateLimitMiddleware, async (req, res) => {
  let token: string;
  let pool: string;
  let dryRun: boolean;

  try {
    ({ token, pool, dryRun } = parseDecisionQuery(req));
  } catch (err) {
    if (err instanceof ValidationError) {
      res.status(400).json({ error: err.message });
      return;
    }
    throw err;
  }

  const abortController = new AbortController();
  req.on("close", () => abortController.abort());

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  logger.info("api.stream.start", { token, pool, dryRun, ip: getClientIp(req) });

  try {
    for await (const event of runDecision(token, pool, dryRun, {
      signal: abortController.signal,
    })) {
      if (abortController.signal.aborted) break;
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    }
  } catch (err: unknown) {
    if (err instanceof AbortError) return;
    const message = err instanceof Error ? err.message : "Unknown error";
    res.write(`data: ${JSON.stringify({ type: "error", message })}\n\n`);
  }
  res.end();
});

app.get("/api/decision", authMiddleware, rateLimitMiddleware, async (req, res) => {
  let token: string;
  let pool: string;
  let dryRun: boolean;

  try {
    ({ token, pool, dryRun } = parseDecisionQuery(req));
  } catch (err) {
    if (err instanceof ValidationError) {
      res.status(400).json({ error: err.message });
      return;
    }
    throw err;
  }

  const abortController = new AbortController();
  req.on("close", () => abortController.abort());

  logger.info("api.decision.start", { token, pool, dryRun, ip: getClientIp(req) });

  try {
    const decision = await runDecisionSync(token, pool, dryRun, {
      signal: abortController.signal,
    });
    res.json(decision);
  } catch (err: unknown) {
    if (err instanceof AbortError) {
      res.status(499).json({ error: "Client closed request" });
      return;
    }
    const message = err instanceof Error ? err.message : "Unknown error";
    res.status(500).json({ error: message });
  }
});

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "pi-meteora-agents",
    version: config.serviceVersion,
    authRequired: Boolean(config.apiKey),
  });
});

app.get("/api/pools", authMiddleware, rateLimitMiddleware, async (req, res) => {
  let token: string;

  try {
    token = validateToken(String(req.query.token || "SOL"));
  } catch (err) {
    if (err instanceof ValidationError) {
      res.status(400).json({ error: err.message });
      return;
    }
    throw err;
  }

  logger.info("api.pools.start", { token, ip: getClientIp(req) });

  try {
    const pools = await discoverPoolsByToken(token, 3);
    logger.info("api.pools.done", { token, count: pools.length });
    res.json({ token, pools });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    logger.error("api.pools.error", { token, error: message });
    res.status(500).json({ error: message });
  }
});

app.get("/", (_req, res) => {
  res.sendFile(join(__dirname, "..", "public", "index.html"));
});

app.get("/api/token-info", authMiddleware, rateLimitMiddleware, async (req, res) => {
  const mint = String(req.query.mint || "");
  if (!mint || mint.length < 32) {
    res.status(400).json({ error: "Missing or invalid mint address" });
    return;
  }
  try {
    const [info, price] = await Promise.all([
      getTokenInfo(mint),
      getTokenPrice(mint).catch(() => 0),
    ]);
    if (!info) {
      res.json({ found: false });
      return;
    }
    res.json({ found: true, ...info, price });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    res.status(500).json({ error: message });
  }
});

app.get("/api/compare", authMiddleware, rateLimitMiddleware, async (req, res) => {
  const token = String(req.query.token || "SOL");
  const poolsParam = String(req.query.pools || "");
  const dryRun = req.query.dry_run === "true";

  if (!poolsParam) {
    res.status(400).json({ error: "Missing pools parameter (comma-separated addresses)" });
    return;
  }

  const pools = poolsParam.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 3);
  if (pools.length < 2) {
    res.status(400).json({ error: "At least 2 pool addresses required" });
    return;
  }

  logger.info("api.compare.start", { token, pools: pools.length, dryRun, ip: getClientIp(req) });

  try {
    const results = await Promise.all(
      pools.map((pool) => runDecisionSync(token, pool, dryRun).catch((err) => ({
        error: err instanceof Error ? err.message : "Unknown error",
        pool,
      }))),
    );
    res.json({ token, results });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    res.status(500).json({ error: message });
  }
});

app.get("/api/decision-log", authMiddleware, rateLimitMiddleware, (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 500);
  const entries = readDecisionLog(limit);
  const stats = getDecisionStats();
  res.json({ entries, stats });
});

// Static assets with PWA-friendly caching
app.use(
  express.static(join(__dirname, "..", "public"), {
    maxAge: "1h",
    setHeaders(res, path) {
      // Service worker must NOT be cached
      if (path.endsWith("sw.js")) {
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        res.setHeader("Service-Worker-Allowed", "/");
      }
      // Cache-busted assets (CSS/JS have cache-busting via query strings)
      if (path.endsWith(".css") || path.endsWith(".js")) {
        res.setHeader("Cache-Control", "public, max-age=3600");
      }
      // Icons and manifest — cache longer
      if (path.endsWith(".svg") || path.endsWith(".json")) {
        res.setHeader("Cache-Control", "public, max-age=86400");
      }
    },
  }),
);

app.listen(config.port, config.host, () => {
  logger.info("server.start", {
    host: config.host,
    port: config.port,
    authRequired: Boolean(config.apiKey),
  });
  console.log(`🤖 Pi Multi-Agent Web UI: http://${config.host}:${config.port}`);
});