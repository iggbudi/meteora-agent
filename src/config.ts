function readInt(name: string, fallback: number): number {
  const value = process.env[name];
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const config = {
  port: readInt("PORT", 8081),
  host: process.env.HOST || "127.0.0.1",
  agentTimeoutMs: readInt("AGENT_TIMEOUT_MS", 120_000),
  fetchTimeoutMs: readInt("FETCH_TIMEOUT_MS", 15_000),
  apiKey: process.env.API_KEY || "",
  rateLimitMax: readInt("RATE_LIMIT_MAX", 10),
  rateLimitWindowMs: readInt("RATE_LIMIT_WINDOW_MS", 60_000),
  logLevel: (process.env.LOG_LEVEL || "info") as "debug" | "info" | "warn" | "error",
  serviceVersion: "0.1.0",
  birdeyeApiKey: process.env.BIRDEYE_API_KEY || "",
} as const;