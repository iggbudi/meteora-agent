import { aggregateSignals, weightedConfidence } from "./aggregate.js";
import type { AgentSignal } from "../types.js";

export type TestCheck = [string, boolean];

function buySignals(): AgentSignal[] {
  return [
    { agent: "Scout", action: "BUY", confidence: 0.8, reasoning: "", recommendations: [] },
    { agent: "Analyst", action: "BUY", confidence: 0.75, reasoning: "", recommendations: [] },
    { agent: "Narrative Desk", action: "HOLD", confidence: 0.5, reasoning: "", recommendations: [] },
    { agent: "Dip Catcher", action: "WAIT", confidence: 0.4, reasoning: "", recommendations: [] },
  ];
}

export function runAggregateTests(): TestCheck[] {
  const buy = aggregateSignals(buySignals());
  const avoid = aggregateSignals([
    ...buySignals().slice(0, 2),
    { agent: "Narrative Desk", action: "AVOID", confidence: 0.9, reasoning: "", recommendations: [] },
    buySignals()[3],
  ]);
  const sell = aggregateSignals([
    { agent: "Scout", action: "SELL", confidence: 0.8, reasoning: "", recommendations: [] },
    { agent: "Analyst", action: "SELL", confidence: 0.7, reasoning: "", recommendations: [] },
    { agent: "Narrative Desk", action: "WAIT", confidence: 0.3, reasoning: "", recommendations: [] },
    { agent: "Dip Catcher", action: "WAIT", confidence: 0.3, reasoning: "", recommendations: [] },
  ]);
  const hold = aggregateSignals([
    { agent: "Scout", action: "HOLD", confidence: 0.6, reasoning: "", recommendations: [] },
    { agent: "Analyst", action: "HOLD", confidence: 0.6, reasoning: "", recommendations: [] },
    { agent: "Narrative Desk", action: "WAIT", confidence: 0.3, reasoning: "", recommendations: [] },
    { agent: "Dip Catcher", action: "WAIT", confidence: 0.3, reasoning: "", recommendations: [] },
  ]);
  const blockedBuy = aggregateSignals([
    { agent: "Scout", action: "BUY", confidence: 0.9, reasoning: "", recommendations: [] },
    { agent: "Analyst", action: "BUY", confidence: 0.9, reasoning: "", recommendations: [] },
    { agent: "Narrative Desk", action: "AVOID", confidence: 0.5, reasoning: "", recommendations: [] },
    { agent: "Dip Catcher", action: "WAIT", confidence: 0.3, reasoning: "", recommendations: [] },
  ]);

  return [
    ["BUY when 2+ BUY and no AVOID", buy.action === "BUY"],
    ["AVOID on strong avoid", avoid.action === "AVOID"],
    ["SELL when 2+ SELL", sell.action === "SELL"],
    ["HOLD when 2+ HOLD", hold.action === "HOLD"],
    ["no BUY when any AVOID present", blockedBuy.action !== "BUY"],
    ["weighted confidence > 0.5 for buy set", weightedConfidence(buySignals()) > 0.5],
    ["confidence capped at 1", weightedConfidence(buySignals()) <= 1],
    ["manager agent name", buy.agent === "Decision Manager"],
  ];
}