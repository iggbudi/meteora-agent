import type { AgentSignal } from "../types.js";

export const AGENT_WEIGHTS: Record<string, number> = {
  Analyst: 0.35,
  Scout: 0.25,
  "Narrative Desk": 0.2,
  "Dip Catcher": 0.2,
};

export function weightedConfidence(signals: AgentSignal[]): number {
  let sum = 0;
  let total = 0;

  for (const signal of signals) {
    const weight = AGENT_WEIGHTS[signal.agent] ?? 0.2;
    sum += signal.confidence * weight;
    total += weight;
  }

  return total > 0 ? Math.min(1, sum / total) : 0;
}

export function aggregateSignals(signals: AgentSignal[]): AgentSignal {
  const hasStrongAvoid = signals.some(
    (s) => s.action === "AVOID" && s.confidence > 0.7,
  );
  const hasAnyAvoid = signals.some((s) => s.action === "AVOID");
  const buyCount = signals.filter((s) => s.action === "BUY").length;
  const sellCount = signals.filter((s) => s.action === "SELL").length;
  const holdCount = signals.filter((s) => s.action === "HOLD").length;

  let action: AgentSignal["action"] = "WAIT";
  if (hasStrongAvoid) action = "AVOID";
  else if (buyCount >= 2 && !hasAnyAvoid) action = "BUY";
  else if (sellCount >= 2) action = "SELL";
  else if (holdCount >= 2) action = "HOLD";

  const recommendations = [
    ...new Set(signals.flatMap((s) => s.recommendations)),
  ].slice(0, 5);

  const reasoning = signals
    .map((s) => `${s.agent}: ${s.action}(${s.confidence.toFixed(2)})`)
    .join("; ");

  return {
    agent: "Decision Manager",
    action,
    confidence: weightedConfidence(signals),
    reasoning,
    recommendations,
  };
}