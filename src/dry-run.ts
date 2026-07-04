import { aggregateSignals } from "./lib/aggregate.js";
import { scorePool } from "./lib/screening.js";
import { checkAbort } from "./lib/timeout.js";
import type { AgentSignal, Decision, OrchestratorEvent, PoolData } from "./types.js";

function mockPoolData(token: string, pool: string): PoolData {
  const data: PoolData = {
    address: "dry-run-pool",
    pairLabel: pool,
    baseToken: token,
    quoteToken: "USDC",
    price: 0,
    liquidity: 250_000,
    volume24h: 50_000,
    feeTvlRatio: 0.8,
    binStep: 5,
    verified: false,
  };
  data.score = scorePool(data);
  return data;
}

export async function* runDryRun(
  token: string,
  pool: string,
  signal?: AbortSignal,
): AsyncGenerator<OrchestratorEvent> {
  const poolData = mockPoolData(token, pool);
  
  const mockSignals: AgentSignal[] = [
    { agent: "Scout", action: "BUY", confidence: 0.65, reasoning: `Dry run: found pool ${pool} for ${token}. Score: ${poolData.score}/100`, recommendations: ["Verify pool on Meteora"], poolData },
    { agent: "Analyst", action: "BUY", confidence: 0.7, reasoning: "Dry run: good TVL/volume ratio", recommendations: ["Check bin step"] },
    { agent: "Narrative Desk", action: "HOLD", confidence: 0.5, reasoning: "Dry run: neutral narrative", recommendations: ["Monitor community"] },
    { agent: "Dip Catcher", action: "WAIT", confidence: 0.4, reasoning: "Dry run: no clear dip setup", recommendations: ["Wait for pullback", "Cut loss jika harga turun >10% dari entry"] },
  ];

  for (const mockSignal of mockSignals) {
    checkAbort(signal);
    const step = mockSignal.agent.toLowerCase().replace(" ", "");
    yield { type: "progress", step, title: mockSignal.agent, status: "running", message: "Simulating..." };
    await new Promise((r) => setTimeout(r, 500));
    yield { type: "agent_result", step, title: mockSignal.agent, signal: mockSignal };
  }

  checkAbort(signal);
  yield { type: "progress", step: "manager", title: "Decision Manager", status: "running", message: "Aggregating..." };
  await new Promise((r) => setTimeout(r, 500));

  const managerSignal = aggregateSignals(mockSignals);
  yield { type: "agent_result", step: "manager", title: "Decision Manager", signal: managerSignal };

  const decision: Decision = {
    action: managerSignal.action,
    confidence: managerSignal.confidence,
    reasoning: managerSignal.reasoning,
    recommendations: managerSignal.recommendations,
    agentSignals: mockSignals,
    poolData: mockPoolData(token, pool),
    timestamp: new Date().toISOString(),
  };

  yield { type: "final", decision };
}