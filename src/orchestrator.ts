import { runDryRun } from "./dry-run.js";
import { runAgentSafe } from "./lib/agent-runner.js";
import { logger } from "./lib/logger.js";
import { logDecision } from "./lib/decision-log.js";
import { checkAbort } from "./lib/timeout.js";
import { resolvePoolData } from "./tools/dexscreener.js";
import type {
  AgentResult,
  AgentSignal,
  Decision,
  OrchestratorEvent,
  RunDecisionOptions,
} from "./types.js";

export type { OrchestratorEvent };

interface AgentModule {
  runScout: (token: string, pool: string) => Promise<AgentResult>;
  runAnalyst: (
    token: string,
    pool: string,
    scoutSignal: AgentSignal,
  ) => Promise<AgentResult>;
  runNarrative: (token: string, pool: string) => Promise<AgentResult>;
  runDipCatcher: (
    token: string,
    pool: string,
    analystSignal: AgentSignal,
  ) => Promise<AgentResult>;
  runManager: (signals: AgentSignal[]) => Promise<AgentResult>;
}

let agentsPromise: Promise<AgentModule> | null = null;

function loadAgents(): Promise<AgentModule> {
  if (!agentsPromise) {
    agentsPromise = Promise.all([
      import("./agents/scout.js"),
      import("./agents/analyst.js"),
      import("./agents/narrative.js"),
      import("./agents/dip-catcher.js"),
      import("./agents/manager.js"),
    ]).then(([scout, analyst, narrative, dip, manager]) => ({
      runScout: scout.runScout,
      runAnalyst: analyst.runAnalyst,
      runNarrative: narrative.runNarrative,
      runDipCatcher: dip.runDipCatcher,
      runManager: manager.runManager,
    }));
  }
  return agentsPromise;
}

function errorFallback(agent: string, message: string): AgentResult {
  return {
    signal: {
      agent,
      action: "WAIT",
      confidence: 0.1,
      reasoning: message,
      recommendations: ["Retry after resolving the error"],
    },
    raw: "",
  };
}

async function runStep(
  step: string,
  title: string,
  agentName: string,
  runner: () => Promise<AgentResult>,
  context: { token: string; pool: string; dryRun: boolean },
  options?: RunDecisionOptions,
): Promise<{ events: OrchestratorEvent[]; result: AgentResult }> {
  const events: OrchestratorEvent[] = [];
  const agentOpts = { signal: options?.signal };
  const started = Date.now();

  logger.info("agent.start", {
    step,
    agent: agentName,
    token: context.token,
    pool: context.pool,
    dryRun: context.dryRun,
  });

  try {
    const result = await runAgentSafe(agentName, runner, agentOpts);
    logger.info("agent.done", {
      step,
      agent: agentName,
      action: result.signal.action,
      confidence: result.signal.confidence,
      durationMs: Date.now() - started,
    });
    events.push({ type: "agent_result", step, title, signal: result.signal });
    return { events, result };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown agent error";
    const result = errorFallback(agentName, message);
    logger.error("agent.error", {
      step,
      agent: agentName,
      error: message,
      durationMs: Date.now() - started,
    });
    events.push({ type: "step_error", step, title, message, error: message });
    events.push({ type: "agent_result", step, title, signal: result.signal });
    return { events, result };
  }
}

export async function* runDecision(
  token: string,
  pool: string,
  dryRun = false,
  options?: RunDecisionOptions,
): AsyncGenerator<OrchestratorEvent> {
  const pipelineStarted = Date.now();
  logger.info("pipeline.start", { token, pool, dryRun });

  if (dryRun) {
    yield* runDryRun(token, pool, options?.signal);
    logger.info("pipeline.done", {
      token,
      pool,
      dryRun: true,
      durationMs: Date.now() - pipelineStarted,
    });
    return;
  }

  const agents = await loadAgents();
  let poolData = await resolvePoolData(token, pool);
  const ctx = { token, pool, dryRun };

  checkAbort(options?.signal);
  yield { type: "progress", step: "scout", title: "Scout Agent", status: "running", message: "Scanning pools..." };
  const scoutStep = await runStep("scout", "Scout Agent", "Scout", () => agents.runScout(token, pool), ctx, options);
  for (const event of scoutStep.events) {
    // Attach poolData to Scout's agent_result event
    if (event.type === "agent_result" && event.signal) {
      event.signal.poolData = poolData;
    }
    yield event;
  }
  const scout = scoutStep.result;

  checkAbort(options?.signal);
  yield { type: "progress", step: "analyst", title: "Analyst Agent", status: "running", message: "Analyzing metrics..." };
  yield { type: "progress", step: "narrative", title: "Narrative Desk", status: "running", message: "Evaluating narrative..." };

  const [analystStep, narrativeStep] = await Promise.all([
    runStep("analyst", "Analyst Agent", "Analyst", () => agents.runAnalyst(token, pool, scout.signal), ctx, options),
    runStep("narrative", "Narrative Desk", "Narrative Desk", () => agents.runNarrative(token, pool), ctx, options),
  ]);

  for (const event of analystStep.events) yield event;
  for (const event of narrativeStep.events) yield event;

  const analyst = analystStep.result;

  if (!poolData) {
    poolData = await resolvePoolData(token, pool);
  }

  checkAbort(options?.signal);
  yield { type: "progress", step: "dip", title: "Dip Catcher", status: "running", message: "Looking for dip setups..." };
  const dipStep = await runStep(
    "dip",
    "Dip Catcher",
    "Dip Catcher",
    () => agents.runDipCatcher(token, pool, analyst.signal),
    ctx,
    options,
  );
  for (const event of dipStep.events) yield event;
  const dip = dipStep.result;

  checkAbort(options?.signal);
  yield { type: "progress", step: "manager", title: "Decision Manager", status: "running", message: "Aggregating signals..." };
  const signals = [scout.signal, analyst.signal, narrativeStep.result.signal, dip.signal];
  const managerStep = await runStep(
    "manager",
    "Decision Manager",
    "Decision Manager",
    () => agents.runManager(signals),
    ctx,
    options,
  );
  for (const event of managerStep.events) yield event;
  const manager = managerStep.result;

  const decision: Decision = {
    action: manager.signal.action,
    confidence: manager.signal.confidence,
    reasoning: manager.signal.reasoning,
    recommendations: manager.signal.recommendations,
    agentSignals: signals,
    poolData,
    timestamp: new Date().toISOString(),
  };

  logger.info("pipeline.done", {
    token,
    pool,
    dryRun: false,
    action: decision.action,
    confidence: decision.confidence,
    durationMs: Date.now() - pipelineStarted,
  });

  // 13-3: Log decision to persistent file
  logDecision(token, pool, decision);

  yield { type: "final", decision };
}

export async function runDecisionSync(
  token: string,
  pool: string,
  dryRun = false,
  options?: RunDecisionOptions,
): Promise<Decision> {
  let last: Decision | undefined;
  for await (const event of runDecision(token, pool, dryRun, options)) {
    if (event.type === "final" && event.decision) last = event.decision;
  }
  if (!last) throw new Error("No decision produced");
  return last;
}