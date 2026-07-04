import {
  createAgentSession,
  DefaultResourceLoader,
  SessionManager,
  getAgentDir,
} from "@earendil-works/pi-coding-agent";
import { aggregateSignals } from "../lib/aggregate.js";
import { formatSignalsForManager } from "../lib/prompt.js";
import { extractNarrativeFields } from "../lib/parse-signal.js";
import type { AgentResult, AgentSignal } from "../types.js";

const SYSTEM_PROMPT = `You are the Decision Manager for Meteora DLMM trading on Solana.

Your job: write a clear narrative explaining the final trading decision.

You receive structured signals from specialist agents. The final action and confidence
are computed deterministically — you only provide reasoning text and recommendations.

Your recommendations MUST include exit guidance:
- For BUY: include a take-profit suggestion (e.g., "pertimbangkan exit saat harga naik 10-20%")
- For BUY: include a cut-loss suggestion (e.g., "cut loss jika TVL turun >20% atau harga keluar range")
- For SELL: include a re-entry suggestion if applicable
- For HOLD: include monitoring criteria

Output ONLY a JSON object (no markdown, no code fences):
{
  "reasoning": "final decision rationale combining all signals",
  "recommendations": ["actionable item 1", "exit guidance", "risk management tip"]
}`;

export async function runManager(signals: AgentSignal[]): Promise<AgentResult> {
  const base = aggregateSignals(signals);
  const loader = new DefaultResourceLoader({
    cwd: process.cwd(),
    agentDir: getAgentDir(),
    systemPromptOverride: () => SYSTEM_PROMPT,
    appendSystemPromptOverride: () => [],
  });
  await loader.reload();

  const { session } = await createAgentSession({
    resourceLoader: loader,
    sessionManager: SessionManager.inMemory(),
    tools: [],
  });

  let output = "";
  session.subscribe((event) => {
    if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta") {
      output += event.assistantMessageEvent.delta;
    }
  });

  const signalsText = formatSignalsForManager(signals);

  try {
    await session.prompt(`Explain this final decision.

Deterministic outcome: action=${base.action}, confidence=${base.confidence.toFixed(2)}

<agent_signals>
${signalsText}
</agent_signals>

Output JSON with reasoning and recommendations only.`);
    return mergeManagerOutput(output, base);
  } catch {
    return { signal: base, raw: output };
  } finally {
    session.dispose();
  }
}

function mergeManagerOutput(raw: string, base: AgentSignal): AgentResult {
  const narrative = extractNarrativeFields(raw);
  return {
    signal: {
      ...base,
      reasoning: narrative?.reasoning || base.reasoning,
      recommendations: narrative?.recommendations?.length
        ? narrative.recommendations
        : base.recommendations,
    },
    raw,
  };
}