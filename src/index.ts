import { runDecision, runDecisionSync } from "./orchestrator.js";
import { validateInputs, ValidationError } from "./lib/validate.js";

const args = process.argv.slice(2);

function getArg(name: string): string | undefined {
  const idx = args.indexOf(name);
  return idx >= 0 ? args[idx + 1] : undefined;
}

function hasFlag(name: string): boolean {
  return args.includes(name);
}

async function main() {
  const dryRun = hasFlag("--dry-run");
  const json = hasFlag("--json");

  if (hasFlag("--help")) {
    console.log(`
pi-meteora-agents — Multi-Agent Meteora DLMM Decision Layer

Usage:
  node --import tsx src/index.ts --token SOL --pool SOL-USDC [--dry-run] [--json]

Options:
  --token TOKEN    Base token symbol (default: SOL)
  --pool POOL      Pool pair or address (default: SOL-USDC)
  --dry-run        Use simulated data (no API calls)
  --json           Output final decision as JSON
  --help           Show this help
`);
    return;
  }

  let token: string;
  let pool: string;
  try {
    ({ token, pool } = validateInputs(
      getArg("--token") || "SOL",
      getArg("--pool") || "SOL-USDC",
    ));
  } catch (err) {
    if (err instanceof ValidationError) {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    }
    throw err;
  }

  if (json) {
    const decision = await runDecisionSync(token, pool, dryRun);
    console.log(JSON.stringify(decision, null, 2));
    return;
  }

  console.log(`\n🤖 Pi Multi-Agent Decision: ${token} / ${pool}`);
  console.log("─".repeat(50));

  for await (const event of runDecision(token, pool, dryRun)) {
    if (event.type === "progress") {
      const icon = event.status === "done" ? "✅" : "⏳";
      console.log(`${icon} ${event.title}: ${event.message}`);
    } else if (event.type === "agent_result" && event.signal) {
      const s = event.signal;
      const conf = (s.confidence * 100).toFixed(0);
      console.log(`   → ${s.agent}: ${s.action} (${conf}%) — ${s.reasoning}`);
    } else if (event.type === "final" && event.decision) {
      const d = event.decision;
      console.log("\n" + "═".repeat(50));
      console.log(`📊 FINAL DECISION: ${d.action} (${(d.confidence * 100).toFixed(0)}%)`);
      console.log(`💬 ${d.reasoning}`);
      if (d.recommendations.length) {
        console.log("\n📋 Recommendations:");
        d.recommendations.forEach((r) => console.log(`   • ${r}`));
      }
      console.log("\n🔎 Agent Breakdown:");
      d.agentSignals.forEach((s) => {
        console.log(`   ${s.agent.padEnd(16)} ${s.action.padEnd(6)} ${(s.confidence * 100).toFixed(0).padStart(3)}%`);
      });
      console.log("═".repeat(50));
    }
  }
}

main().catch(console.error);