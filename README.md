# Pi Multi-Agent Meteora DLMM

Multi-agent trading decision layer built with **Pi SDK** (`createAgentSession`).

## Architecture

```
┌─────────────┐   ┌─────────────┐
│  Scout       │   │  Analyst     │
│  (pool data) │──▶│  (metrics)   │──┐
└─────────────┘   └─────────────┘  │
┌─────────────┐                    ├─▶┌──────────────┐
│  Narrative   │──────────────────────▶│  Manager      │
│  (sentiment) │                    │  │  (aggregate)  │──▶ DECISION
└─────────────┘                    │  └──────────────┘
┌─────────────┐                    │
│  Dip Catcher │──────────────────────┘
│  (pullback)  │
└─────────────┘
```

Each agent = Pi `createAgentSession` with:
- Custom system prompt (specialist role)
- Custom tools (Dexscreener, Meteora DLMM, Jupiter APIs)
- Structured JSON output

## Prerequisites

**Pi SDK** is a peer dependency (required for live agent runs, not dry-run):

```bash
# Install globally (recommended)
npm install -g @earendil-works/pi-coding-agent

# Or link a local build
npm link @earendil-works/pi-coding-agent
```

## Quick Start

```bash
cd pi-meteora-agents
npm install
cp .env.example .env   # optional: PORT, API_KEY, timeouts

# Typecheck
npm run typecheck

# Run tests (unit + dry-run integration)
npm test

# CLI dry-run (no LLM calls, no Pi SDK needed)
npx tsx src/index.ts --token SOL --pool SOL-USDC --dry-run

# CLI live (needs LLM API key)
npx tsx src/index.ts --token SOL --pool SOL-USDC

# JSON output
npx tsx src/index.ts --token SOL --pool SOL-USDC --json

# Web UI
npx tsx src/web.ts
# Open http://127.0.0.1:8081
```

## API

### REST
```
GET /api/decision?token=SOL&pool=SOL-USDC&dry_run=true
GET /api/health
```

### Authentication (optional)

Set `API_KEY` in `.env` to require auth on `/api/decision` and `/api/decision/stream`:

```
X-API-Key: your-secret-key
# or ?api_key=your-secret-key
```

### Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `8081` | Web server port |
| `HOST` | `127.0.0.1` | Bind address |
| `API_KEY` | _(empty)_ | Optional API auth |
| `AGENT_TIMEOUT_MS` | `120000` | Per-agent timeout |
| `FETCH_TIMEOUT_MS` | `15000` | External API timeout |
| `RATE_LIMIT_MAX` | `10` | Requests per window |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Rate limit window |
| `LOG_LEVEL` | `info` | `debug` / `info` / `warn` / `error` |

### SSE (real-time streaming)
```
GET /api/decision/stream?token=SOL&pool=SOL-USDC&dry_run=true
```

## Agents

| Agent | Role | Tools |
|-------|------|-------|
| Scout | Pool discovery & validation | Dexscreener, Meteora DLMM |
| Analyst | TVL/volume/fee analysis | Dexscreener, Meteora DLMM, Jupiter price |
| Narrative Desk | Token narrative & sentiment | None (reasoning) |
| Dip Catcher | Pullback entry detection | Dexscreener, Meteora DLMM |
| Manager | Signal aggregation | Deterministic rules + LLM narrative |

## Decision Rules

Final `action` and `confidence` are computed **deterministically** in `aggregateSignals()`:

- **BUY**: ≥2 agents say BUY AND no agent says AVOID
- **AVOID**: any agent says AVOID with confidence > 0.7
- **SELL**: ≥2 agents say SELL
- **HOLD**: ≥2 agents say HOLD
- **WAIT**: mixed signals (default)
- **Confidence**: weighted average (Analyst 35%, Scout 25%, Narrative 20%, Dip 20%)

The Manager LLM only writes `reasoning` and `recommendations` text — it cannot override the deterministic action.

## Files

```
src/
├── index.ts          # CLI entry
├── web.ts            # Express web server
├── test.ts           # Dry-run + unit tests
├── orchestrator.ts   # Multi-agent orchestrator (lazy agent import)
├── dry-run.ts        # Dry-run pipeline (no Pi SDK)
├── types.ts          # Shared types
├── lib/
│   ├── aggregate.ts  # Deterministic decision rules
│   ├── parse-signal.ts # Robust JSON parsing
│   ├── validate.ts   # Input validation
│   ├── logger.ts     # Structured JSON logging
│   └── *.test.ts     # Unit tests (no Pi SDK)
├── config.ts         # Environment configuration
├── agents/
│   ├── scout.ts      # Scout agent
│   ├── analyst.ts    # Analyst agent
│   ├── narrative.ts  # Narrative desk
│   ├── dip-catcher.ts # Dip catcher
│   └── manager.ts    # Decision manager
└── tools/
    ├── dexscreener.ts # Dexscreener + Meteora DLMM API
    └── jupiter.ts     # Jupiter API
public/
└── index.html        # Web UI
```
