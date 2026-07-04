import { runDecisionSync } from "./orchestrator.js";
import { runAggregateTests } from "./lib/aggregate.test.js";
import { runParseSignalTests } from "./lib/parse-signal.test.js";
import { runValidateTests } from "./lib/validate.test.js";
import { runScreeningTests } from "./lib/screening.test.js";
import type { TestCheck } from "./lib/aggregate.test.js";

function printSuite(name: string, checks: TestCheck[]): number {
  console.log(`\n📦 ${name}`);
  let pass = 0;
  for (const [label, ok] of checks) {
    console.log(`  ${ok ? "✅" : "❌"} ${label}`);
    if (ok) pass++;
  }
  console.log(`  → ${pass}/${checks.length}`);
  return pass;
}

async function runIntegrationTests(): Promise<TestCheck[]> {
  const t0 = Date.now();
  const decision = await runDecisionSync("SOL", "SOL-USDC", true);
  const elapsed = Date.now() - t0;

  return [
    ["action is valid", ["BUY", "SELL", "HOLD", "WAIT", "AVOID"].includes(decision.action)],
    ["confidence in range", decision.confidence >= 0 && decision.confidence <= 1],
    ["has reasoning", decision.reasoning.length > 0],
    ["has agent signals", decision.agentSignals.length === 4],
    ["has timestamp", decision.timestamp.length > 0],
    ["has poolData", decision.poolData !== undefined],
    ["poolData has token", decision.poolData?.baseToken === "SOL"],
    ["agents present", decision.agentSignals.map((s) => s.agent).sort().join(",") === "Analyst,Dip Catcher,Narrative Desk,Scout"],
    ["dry-run under 5s", elapsed < 5000],
    ["dry-run uses aggregate", decision.action === "BUY"],
  ];
}

async function test() {
  console.log("🧪 Pi Multi-Agent Test Suite\n");

  let totalPass = 0;
  let totalChecks = 0;

  const unitSuites: Array<[string, TestCheck[]]> = [
    ["Unit: aggregate", runAggregateTests()],
    ["Unit: parse-signal", runParseSignalTests()],
    ["Unit: validate", runValidateTests()],
    ["Unit: screening", runScreeningTests()],
  ];

  for (const [name, checks] of unitSuites) {
    totalPass += printSuite(name, checks);
    totalChecks += checks.length;
  }

  const integration = await runIntegrationTests();
  totalPass += printSuite("Integration: dry-run", integration);
  totalChecks += integration.length;

  console.log(`\n${"═".repeat(40)}`);
  console.log(`TOTAL: ${totalPass}/${totalChecks} passed`);
  process.exit(totalPass === totalChecks ? 0 : 1);
}

test().catch((e) => { console.error(e); process.exit(1); });