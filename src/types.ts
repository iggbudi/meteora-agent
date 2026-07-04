export interface PoolData {
  address: string;
  pairLabel: string;
  baseToken: string;
  quoteToken: string;
  baseTokenMint?: string;
  quoteTokenMint?: string;
  price: number;
  priceChange24h?: number;
  liquidity: number;
  volume24h: number;
  feeTvlRatio: number;
  binStep: number;
  verified: boolean;
  score?: number;
}

export interface ScoredPool extends PoolData {
  score: number;
}

export interface AgentSignal {
  agent: string;
  action: "BUY" | "SELL" | "HOLD" | "WAIT" | "AVOID";
  confidence: number;
  reasoning: string;
  recommendations: string[];
  poolData?: PoolData;
}

export interface PriorSignalContext {
  agent: string;
  action: AgentSignal["action"];
  confidence: number;
}

export interface RunDecisionOptions {
  signal?: AbortSignal;
}

export interface Decision {
  action: "BUY" | "SELL" | "HOLD" | "WAIT" | "AVOID";
  confidence: number;
  reasoning: string;
  recommendations: string[];
  agentSignals: AgentSignal[];
  poolData?: PoolData;
  timestamp: string;
}

export interface AgentResult {
  signal: AgentSignal;
  raw: string;
}

export interface OrchestratorEvent {
  type: "progress" | "agent_result" | "step_error" | "final";
  step?: string;
  title?: string;
  status?: string;
  message?: string;
  error?: string;
  signal?: AgentSignal;
  decision?: Decision;
}
