import type { AgentResult, AgentSignal } from "../types.js";

const VALID_ACTIONS = new Set<AgentSignal["action"]>([
  "BUY", "SELL", "HOLD", "WAIT", "AVOID",
]);

export function extractJsonObject(raw: string): Record<string, unknown> | null {
  const start = raw.indexOf("{");
  if (start < 0) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < raw.length; i++) {
    const ch = raw[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        try {
          const parsed = JSON.parse(raw.slice(start, i + 1));
          return typeof parsed === "object" && parsed !== null
            ? parsed as Record<string, unknown>
            : null;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function validateAction(value: unknown): AgentSignal["action"] {
  return typeof value === "string" && VALID_ACTIONS.has(value as AgentSignal["action"])
    ? value as AgentSignal["action"]
    : "WAIT";
}

export function parseAgentSignal(raw: string, agent: string): AgentResult {
  const parsed = extractJsonObject(raw);
  if (!parsed) {
    return {
      signal: {
        agent,
        action: "WAIT",
        confidence: 0.1,
        reasoning: "No JSON output",
        recommendations: [],
      },
      raw,
    };
  }

  return {
    signal: {
      agent: typeof parsed.agent === "string" ? parsed.agent : agent,
      action: validateAction(parsed.action),
      confidence: Math.min(1, Math.max(0, Number(parsed.confidence) || 0)),
      reasoning: String(parsed.reasoning || ""),
      recommendations: Array.isArray(parsed.recommendations)
        ? parsed.recommendations.map(String)
        : [],
    },
    raw,
  };
}

export function extractNarrativeFields(raw: string): {
  reasoning?: string;
  recommendations?: string[];
} | null {
  const parsed = extractJsonObject(raw);
  if (!parsed) return null;
  return {
    reasoning: typeof parsed.reasoning === "string" ? parsed.reasoning : undefined,
    recommendations: Array.isArray(parsed.recommendations)
      ? parsed.recommendations.map(String)
      : undefined,
  };
}