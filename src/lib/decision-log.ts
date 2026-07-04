import { appendFileSync, existsSync, readFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import type { Decision } from "../types.js";

const DATA_DIR = join(process.cwd(), "data");
const LOG_FILE = join(DATA_DIR, "decisions.jsonl");

export interface DecisionLogEntry {
  timestamp: string;
  token: string;
  pool: string;
  action: Decision["action"];
  confidence: number;
  poolData?: {
    liquidity?: number;
    volume24h?: number;
    score?: number;
  };
}

function ensureDataDir(): void {
  if (!existsSync(DATA_DIR)) {
    mkdirSync(DATA_DIR, { recursive: true });
  }
}

/**
 * Append a decision to the JSONL log file.
 * Each line is a self-contained JSON object.
 */
export function logDecision(token: string, pool: string, decision: Decision): void {
  try {
    ensureDataDir();
    const entry: DecisionLogEntry = {
      timestamp: decision.timestamp || new Date().toISOString(),
      token,
      pool,
      action: decision.action,
      confidence: decision.confidence,
      poolData: decision.poolData
        ? {
            liquidity: decision.poolData.liquidity,
            volume24h: decision.poolData.volume24h,
            score: decision.poolData.score,
          }
        : undefined,
    };
    appendFileSync(LOG_FILE, JSON.stringify(entry) + "\n", "utf-8");
  } catch {
    // Silent fail — logging is non-critical
  }
}

/**
 * Read all decision log entries.
 * Returns newest first.
 */
export function readDecisionLog(limit = 100): DecisionLogEntry[] {
  try {
    if (!existsSync(LOG_FILE)) return [];
    const lines = readFileSync(LOG_FILE, "utf-8").trim().split("\n").filter(Boolean);
    const entries: DecisionLogEntry[] = [];
    for (const line of lines.slice(-limit)) {
      try {
        entries.push(JSON.parse(line));
      } catch {
        // Skip malformed lines
      }
    }
    return entries.reverse();
  } catch {
    return [];
  }
}

/**
 * Get summary stats from decision log.
 */
export function getDecisionStats(): {
  total: number;
  byAction: Record<string, number>;
  avgConfidence: number;
} {
  const entries = readDecisionLog(1000);
  const byAction: Record<string, number> = {};
  let confSum = 0;

  for (const e of entries) {
    byAction[e.action] = (byAction[e.action] || 0) + 1;
    confSum += e.confidence;
  }

  return {
    total: entries.length,
    byAction,
    avgConfidence: entries.length > 0 ? Math.round((confSum / entries.length) * 100) : 0,
  };
}
