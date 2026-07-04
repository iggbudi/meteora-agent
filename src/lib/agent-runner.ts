import type { AgentResult } from "../types.js";
import {
  AGENT_TIMEOUT_MS,
  AbortError,
  TimeoutError,
  checkAbort,
  withTimeout,
} from "./timeout.js";

export interface RunAgentOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

function fallbackResult(agent: string, reasoning: string): AgentResult {
  return {
    signal: {
      agent,
      action: "WAIT",
      confidence: 0.1,
      reasoning,
      recommendations: [],
    },
    raw: "",
  };
}

export async function runAgentSafe(
  agentName: string,
  fn: () => Promise<AgentResult>,
  options?: RunAgentOptions,
): Promise<AgentResult> {
  checkAbort(options?.signal);
  try {
    return await withTimeout(
      fn(),
      options?.timeoutMs ?? AGENT_TIMEOUT_MS,
      agentName,
    );
  } catch (err) {
    if (err instanceof AbortError) {
      return fallbackResult(agentName, "Request aborted");
    }
    if (err instanceof TimeoutError) {
      return fallbackResult(agentName, "Agent timed out");
    }
    throw err;
  }
}