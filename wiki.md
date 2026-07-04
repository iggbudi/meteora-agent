# Wiki — Pi Meteora Agents

**Sesi terakhir:** 2026-07-04 (Sesi 13)  
**Proyek:** `pi-meteora-agents` v0.1.0  
**Ringkasan percakapan:** Persona alignment → Sprint 9-12 → Sprint 13 Compare & Memory

---

## 1. Gambaran Proyek

**pi-meteora-agents** adalah lapisan keputusan trading multi-agent untuk pool **Meteora DLMM** di Solana. Bukan bot eksekusi — hanya menghasilkan rekomendasi `BUY | SELL | HOLD | WAIT | AVOID`.

### Arsitektur

```
Scout → Analyst + Narrative (paralel) → Dip Catcher → Manager → DECISION
```

| Komponen | Peran |
|----------|-------|
| **Scout** | Discovery & validasi pool (Dexscreener, Meteora) |
| **Analyst** | TVL, volume, fee/TVL, bin step (+ Jupiter price) |
| **Narrative Desk** | Narasi & sentimen (reasoning murni) |
| **Dip Catcher** | Deteksi pullback entry |
| **Manager** | Agregasi sinyal → keputusan final |

### Entry points

| File | Fungsi |
|------|--------|
| `src/index.ts` | CLI |
| `src/web.ts` | Express + SSE (port 8081) |
| `src/test.ts` | Unit + integration tests |
| `public/index.html` | Web UI |

### Tech stack

- TypeScript, Pi SDK (`@earendil-works/pi-coding-agent`)
- Express, Dexscreener API, Meteora DLMM API, Jupiter API
- Termux / Linux dev environment

---

## 2. Audit (Temuan Awal)

### Critical
- **C1** Narrative agent punya akses `bash` + `read` → risiko shell RCE
- **C2** XSS di Web UI (`innerHTML` dengan output LLM)

### High
- Prompt injection dari input user (`token`/`pool`)
- Indirect prompt injection antar agent (raw `reasoning` diteruskan)
- Tidak ada timeout LLM / fetch
- SSE tidak abort saat client disconnect
- Tidak ada auth / rate limiting
- Dry-run tetap load Pi SDK (~20s cold start)

### Medium / Low
- Jupiter tools dead code, `poolData` tidak terisi, JSON parser rapuh, logika keputusan tidak konsisten, duplikasi kode, tidak ada `.gitignore` / `tsc`

---

## 3. Sprint 1 — Security Hardening ✅

| Task | Perubahan |
|------|-----------|
| S1-1 | Hapus `bash`/`read` dari Narrative (`tools: []`) |
| S1-2 | Web UI: `textContent` + DOM API, bukan `innerHTML` mentah |
| S1-3 | Validasi input `token`/`pool` → `src/lib/validate.ts` |
| S1-4 | Safe prompts dengan `<user_data>` delimiter → `src/lib/prompt.ts` |
| S1-5 | Antar agent hanya kirim `{agent, action, confidence}` |
| S1-6 | Timeout agent 120s + fetch 15s → `src/lib/timeout.ts`, `agent-runner.ts` |
| S1-7 | Abort SSE on client disconnect (`AbortController`) |
| S1-8 | Rate limit 10 req/menit per IP |

**Modul baru:** `validate.ts`, `timeout.ts`, `prompt.ts`, `rate-limit.ts`, `agent-runner.ts`

---

## 4. Sprint 2 — Reliability & Decision Consistency ✅

| Task | Perubahan |
|------|-----------|
| S2-1 | Lazy import agent — dry-run tanpa Pi SDK → `src/dry-run.ts` |
| S2-2 | Shared `parseAgentSignal()` + brace-counting JSON → `src/lib/parse-signal.ts` |
| S2-3 | Manager deterministik: `action`/`confidence` dari `aggregateSignals()`, LLM hanya `reasoning` |
| S2-4 | README ↔ aturan keputusan disinkronkan |
| S2-5 | `ApiError` typed, tidak `return null` silent → `src/tools/api-error.ts` |
| S2-6 | `Decision.poolData` diisi via `resolvePoolData()` |
| S2-7 | Error recovery per-step + event `step_error` |
| S2-8 | Jupiter `get_token_price` di-wire ke Analyst |

### Aturan keputusan (deterministik)

- **BUY:** ≥2 agent BUY **dan** tidak ada AVOID
- **AVOID:** ada AVOID dengan confidence > 0.7
- **SELL:** ≥2 SELL | **HOLD:** ≥2 HOLD | **WAIT:** default
- **Confidence:** weighted avg (Analyst 35%, Scout 25%, Narrative 20%, Dip 20%)

### Metrik setelah Sprint 2

| Metrik | Sebelum | Sesudah |
|--------|---------|---------|
| Dry-run | ~20s | **~2,5s** |
| Tests | 9 checks | 17 checks |

---

## 5. Sprint 3 — Production Readiness ✅

| Task | Perubahan |
|------|-----------|
| S3-1 | `typescript` devDep + `npm run typecheck` |
| S3-2 | Typed API responses → `src/tools/api-types.ts` |
| S3-3 | `.gitignore` + `.env.example` |
| S3-4 | `src/config.ts` — env-based config |
| S3-5 | Optional `API_KEY` auth (`X-API-Key` / `?api_key=`) |
| S3-6 | Structured JSON logging → `src/lib/logger.ts` |
| S3-7 | `express.json()` sudah dihapus (Sprint 1) |
| S3-8 | Pi SDK → `peerDependencies` + docs di README |
| S3-9 | Unit tests terpisah: `aggregate.test.ts`, `parse-signal.test.ts`, `validate.test.ts` |

### Env vars

| Variable | Default | Keterangan |
|----------|---------|------------|
| `PORT` | `8081` | Web server port |
| `HOST` | `127.0.0.1` | Bind address |
| `API_KEY` | _(kosong)_ | Auth opsional untuk `/api/decision*` |
| `AGENT_TIMEOUT_MS` | `120000` | Timeout per agent |
| `FETCH_TIMEOUT_MS` | `15000` | Timeout API eksternal |
| `RATE_LIMIT_MAX` | `10` | Max request per window |
| `LOG_LEVEL` | `info` | `debug` / `info` / `warn` / `error` |

### Verifikasi akhir

```
npm run typecheck  → EXIT 0
npm test           → 30/30 passed
```

---

## 6. Q&A Sesi

### `API_KEY` di `.env` diisi apa?

**Bukan** API key Dexscreener/Jupiter/Pi SDK. Itu **password rahasia buatan sendiri** untuk proteksi endpoint `/api/decision` dan `/api/decision/stream`.

- Dev lokal: kosongkan → auth nonaktif
- Production: isi secret string, contoh `openssl rand -hex 32`
- Header: `X-API-Key: <secret>` atau query `?api_key=<secret>`
- `/api/health` tetap publik

### Apa arti dry run?

**Simulasi** tanpa LLM dan tanpa fetch API eksternal. Pipeline tetap jalan, output dari data mock.

| | Dry run | Live run |
|---|---------|----------|
| LLM | Tidak | Ya (butuh Pi SDK) |
| Data | Mock | Dexscreener + Meteora |
| Kecepatan | ~2,5s | Menit + biaya LLM |

Flag: `--dry-run`, checkbox Web UI, `dry_run=true` di API.

### Sinyal mock dari mana?

**Hardcoded** di `src/dry-run.ts`:

| Agent | Action | Confidence |
|-------|--------|------------|
| Scout | BUY | 0.65 |
| Analyst | BUY | 0.70 |
| Narrative Desk | HOLD | 0.50 |
| Dip Catcher | WAIT | 0.40 |

Hanya `token`/`pool` dari input user yang disisipkan ke `reasoning` Scout dan `poolData`. Keputusan final dihitung `aggregateSignals()` → **BUY** (~59% confidence).

### Bug: Decision Manager "running" terus di Web UI (dry run)

**Penyebab:** Dry-run mengirim `progress` untuk Manager tapi **tidak** mengirim `agent_result`. UI hanya menghapus spinner saat `agent_result` diterima.

**Perbaikan:**
1. `dry-run.ts` — tambah `agent_result` untuk Manager sebelum `final`
2. `index.html` — hapus sisa `.step.running` saat `final`

---

## 7. Struktur File (Setelah 3 Sprint)

```
src/
├── index.ts              # CLI
├── web.ts                # Express + SSE + auth + rate limit
├── test.ts               # Test runner (unit + integration)
├── orchestrator.ts       # Pipeline (lazy import agents)
├── dry-run.ts            # Simulasi tanpa Pi SDK
├── config.ts             # Environment config
├── types.ts
├── lib/
│   ├── aggregate.ts      # Aturan keputusan deterministik
│   ├── parse-signal.ts   # JSON parser robust
│   ├── validate.ts       # Input validation
│   ├── logger.ts         # Structured logging
│   ├── timeout.ts
│   ├── prompt.ts
│   ├── rate-limit.ts
│   ├── agent-runner.ts
│   └── *.test.ts         # Unit tests
├── agents/
│   ├── scout.ts
│   ├── analyst.ts
│   ├── narrative.ts
│   ├── dip-catcher.ts
│   └── manager.ts
└── tools/
    ├── api-types.ts
    ├── api-error.ts
    ├── dexscreener.ts
    └── jupiter.ts
public/
└── index.html
.env.example
.gitignore
```

---

## 8. Cara Menjalankan

```bash
# Setup
npm install
cp .env.example .env          # API_KEY opsional
npm install -g @earendil-works/pi-coding-agent   # untuk live run

# Dev
npm run typecheck
npm test
npm start -- --dry-run --token SOL --pool SOL-USDC
npm run web                   # http://127.0.0.1:8081
```

---

## 9. Status & Langkah Berikutnya (Opsional)

| Area | Status |
|------|--------|
| Security (Sprint 1) | ✅ |
| Reliability (Sprint 2) | ✅ |
| Production DX (Sprint 3) | ✅ |
| Dry-run Manager UI bug | ✅ Fixed |
| Scout pool discovery (live run) | ✅ Fixed (Sesi 3) |
| UI reasoning readability | ✅ Fixed (Sesi 4) |
| Live trading execution | ❌ Belum ada |
| Solana pool address di validasi input | ❌ Belum (hanya `SOL-USDC` style; alamat base58 sudah didukung di `resolvePoolData`) |

**Kandidat improvement berikutnya:** eksekusi trade, validasi base58 pool address, caching pool data, CI/CD, deploy dengan reverse proxy + TLS.

---

## 10. Sprint 4 — PWA & UI/UX Refactor ✅

| Task | Perubahan |
|------|-----------|
| S4-1 | Web App Manifest — `manifest.json` (standalone display, `#00d4ff` theme, SVG icons) |
| S4-2 | Service worker — `sw.js` (cache-first static assets, network-first API, offline fallback) |
| S4-3 | SVG icons — 192px, 512px, favicon (agent/brain motif, gradient glow) |
| S4-4 | CSS design system — `css/app.css` (glassmorphism, custom properties, animated bg, responsive grid) |
| S4-5 | JS application layer — `js/app.js` (modular state, SSE manager, history, validation) |
| S4-6 | HTML semantic split — `index.html` (clean shell, meta tags, accessible landmarks) |
| S4-7 | Decision history — `sessionStorage` (last 20 decisions, clickable replay) |
| S4-8 | Keyboard shortcuts — `Ctrl+Enter` run, `D` toggle dry run, `Escape` dismiss error |
| S4-9 | Mobile-first responsive — stacked inputs, `16px` font (no iOS zoom), `100dvh`, viewport-fit |
| S4-10 | Server caching — tiered `Cache-Control` (sw.js no-cache, CSS/JS 1h, SVG/manifest 24h) |
| S4-11 | Form validation — real-time inline feedback, blocking submit on invalid input |
| S4-12 | Animated UI — slide-in timeline steps, confidence bar fill, shimmer badge, floating bg |

### Struktur file baru

```
public/
├── index.html           # Refactored — semantic shell, PWA meta tags
├── manifest.json        # Web app manifest (installable PWA)
├── sw.js                # Service worker (offline cache strategies)
├── css/
│   └── app.css          # Full design system (glassmorphism, responsive)
├── js/
│   └── app.js           # App logic (SSE, history, validation, keyboard)
└── icons/
    ├── icon.svg         # Favicon (512 SVG)
    ├── icon-192.svg     # 192px PWA icon
    └── icon-512.svg     # 512px PWA icon
```

### Design system highlights

| Elemen | Detail |
|--------|--------|
| Background | Fixed radial gradient + grid dot overlay, `float-bg` animation |
| Cards | `backdrop-filter: blur(12px)`, glass border, subtle hover lift |
| Actions | Color-coded pills: BUY=`#00ff88`, SELL=`#ff4444`, HOLD=`#ffd700`, AVOID=`#ff8844` |
| Final decision | Animated confidence bar, 2-column grid (reasoning + recommendations), agent chips |
| History | `sessionStorage`-backed, click to replay, max 20 entries |

### Keyboard shortcuts

| Shortcut | Aksi |
|----------|------|
| `Ctrl+Enter` / `⌘+Enter` | Jalankan decision |
| `D` | Toggle dry run (tidak di input field) |
| `Escape` | Tutup error toast |

### Verifikasi

```
npm run typecheck  → EXIT 0
npm test           → 30/30 passed
All static assets  → 200 OK (HTML, CSS, JS, manifest, sw.js, SVG)
SSE streaming      → All agents + final decision delivered
```

---

## 11. Sesi 3 — Fix Scout Pool Discovery (Live Run) ✅

**Timestamp:** 2026-07-02T03:19:00Z

### Konteks

User menjalankan aplikasi **tanpa dry run** (`token=SOL`, `pool=SOL-USDC`). Scout mengembalikan:

> No Meteora DLMM pools found for SOL-USDC. The search returned empty results and pool discovery service is unavailable.

Dry run tetap berjalan normal karena memakai mock data di `dry-run.ts`.

### Diagnosa

| Komponen | Masalah |
|----------|---------|
| `searchPools()` via Dexscreener | Query `SOL-USDC` mengembalikan pool **Raydium**, bukan Meteora. Setelah filter `dexId=meteora`, hasil **kosong**. |
| `discoverPools()` via Meteora API | Parameter usang: `sort_by=volume&limit=N`. API baru butuh `sort_by=volume_24h:desc&page_size=N`. |
| Parsing respons Meteora | API mengembalikan `{ data: [...] }` (paginated) dengan field snake_case (`token_x`, `tvl`, `volume.24h`), bukan array flat + camelCase lama. |
| `getPoolByAddress()` | Mapping field tidak cocok dengan schema API terbaru → metrik pool (bin step, fee/TVL) tidak terbaca. |

**Verifikasi manual:** Meteora API `?query=SOL-USDC` mengembalikan 10+ pool (contoh: `5rCf1DM8...`, TVL ~$3.6M, vol 24h ~$49M).

### Perbaikan

File yang diubah: `src/tools/dexscreener.ts`, `src/tools/api-types.ts`

| Perubahan | Detail |
|-----------|--------|
| Pencarian utama | `searchMeteoraPools()` via `GET /pools?query=...&sort_by=volume_24h:desc` |
| `searchPools()` | Gabung Meteora (prioritas) + Dexscreener (fallback, filter `chainId=solana` + meteora dexId) |
| `discoverPools()` | `sort_by=volume_24h:desc&page_size=N`, parse `response.data` |
| `mapMeteoraPool()` | Support schema baru (`token_x/y`, `current_price`, `tvl`, `volume["24h"]`, `fee_tvl_ratio["24h"]`, `pool_config.bin_step`) + backward compat |
| Types | Tambah `MeteoraPoolRecord`, `MeteoraPoolsListResponse`, `MeteoraTimeWindowData` |

### Verifikasi setelah fix

```
searchPools("SOL-USDC")  → 10 pool (SOL-USDC, TVL ~3.6M)
discoverPools(3)         → SOL-USDC, ANSEM-SOL, SPCX-USDC
resolvePoolData(SOL, SOL-USDC) → vol24h ~49M
npm run typecheck        → EXIT 0
npm test                 → 30/30 passed
```

### Tips operasional

- Input `pool` sebagai **pair label** (`SOL-USDC`) sekarang berfungsi di live run.
- Untuk akurasi maksimal, bisa langsung pakai **alamat pool base58**, contoh: `5rCf1DM8LjKTw4YqhnoLcngyZYeNnQqztScTogYHAS6`.
- Scout memanggil tool `search_pools` → `discover_pools` → `get_pool`; ketiga tool sekarang terhubung ke API Meteora yang valid.

---

## 12. Sesi 4 — Frontend Readability Improvement ✅

**Timestamp:** 2026-07-02T03:36:00Z

### Arsitektur Frontend

Backend Node.js/Express (`src/web.ts`) melayani frontend SPA vanilla JS dari `public/`. Komunikasi via **Server-Sent Events (SSE)** untuk streaming real-time.

**Pipeline agent (src/orchestrator.ts):**
1. **Scout Agent** — cari pool, evaluasi kelayakan
2. **Analyst Agent** — analisa metrik pool (TVL, volume, fee efficiency)
3. **Narrative Desk** — evaluasi narasi token, sentimen komunitas
4. **Dip Catcher** — deteksi buy opportunity saat harga turun
5. **Decision Manager** — agregasi sinyal, output keputusan final

### Tipe Data Utama (`src/types.ts`)

| Tipe | Field | Deskripsi |
|------|-------|-----------|
| `AgentSignal` | `agent`, `action`, `confidence`, `reasoning`, `recommendations[]` | Output tiap agent |
| `Decision` | `action`, `confidence`, `reasoning`, `recommendations[]`, `agentSignals[]`, `poolData`, `timestamp` | Keputusan final |
| `OrchestratorEvent` | `type`, `step`, `signal`, `decision`, dll | Event SSE dari orchestrator |

### Event SSE & Handler (`public/js/app.js`)

| Event | Handler | Elemen |
|-------|---------|--------|
| `progress` | `renderProgress()` | Timeline step + spinner + badge "running" |
| `agent_result` | `renderSignal()` | Signal card (agent, action, confidence, reasoning) |
| `step_error` | `renderStepError()` | Error card merah |
| `final` | `renderFinalDecision()` + `addHistory()` | Final decision card lengkap |

### Komponen Visual

**Signal Card** (`.signal-card`):
- Header: agent name (cyan) + action badge (warna sesuai aksi) + confidence %
- Body: reasoning text di-render dengan `renderMarkdown()`

**Final Decision Card** (`.final-card`):
- Action text besar dengan warna sesuai aksi
- Confidence bar animasi
- Grid 2 kolom (desktop): Reasoning + Recommendations
- Agent breakdown chips di bagian bawah

**History**:
- Tersimpan di `sessionStorage` (max 20 entries)
- Tampil sebagai list item, bisa diklik untuk re-render

### Markdown Renderer (`renderMarkdown()`)

Fungsi parsing teks reasoning agent jadi HTML terstruktur. Mendukung:

| Format | Deteksi | Output |
|--------|---------|--------|
| Heading | `## text` atau `**text**` sendiri | `<h3>`/`<h4>` dengan class `.md-heading` |
| Paragraph | Teks biasa dipisah blank line | `<p>` dengan class `.md-para` |
| Bullet list | Baris mulai `- ` atau `* ` | `<ul>` dengan class `.md-list` |
| Numbered list | Baris mulai `1. ` atau `1)` | `<ol>` dengan class `.md-list` |
| Bold inline | `**text**` | `<strong>` |
| Inline code | `` `code` `` | `<code>` |

### CSS Design System (`public/css/app.css`)

**Tema**: Dark, cyan/blue primary, glassmorphism effects.

**CSS Custom Properties** (`:root`):
- `--primary: #00d4ff` — cyan aksen utama
- `--bg-deep: #0a0a2e` — background gelap
- `--bg-glass: rgba(255,255,255,0.04)` — efek glass
- Warna aksi: `--green` (BUY), `--red` (SELL), `--yellow` (HOLD), `--orange` (AVOID), grey (WAIT)

**Overflow Protection** — semua container card punya:
- `max-width: 100%`
- `overflow: hidden`
- `word-break: break-word`
- `overflow-wrap: break-word`

### Masalah & Solusi

**Masalah**: Teks reasoning agent ditampilkan sebagai plain text dalam satu blok — tidak ada paragraph break, heading, atau format. Teks juga overflow dari card.

**Solusi**:
1. Menambahkan fungsi `renderMarkdown()` di `app.js` untuk parsing teks → HTML
2. Mengganti `setText(reason, ...)` dengan `renderMarkdown()` di `renderSignal()` dan `renderFinalDecision()`
3. Menambahkan CSS overflow protection di semua card
4. Menambahkan styling untuk elemen markdown (heading, paragraph, list, code, bold)

---

## 13. Sesi 5 — Merge Wiki & Aturan AGENTS.md ✅

**Timestamp:** 2026-07-02T04:00:00Z

### Konteks

User meminta menggabungkan kembali isi `wiki.md` yang sempat ter-overwrite (hanya berisi dokumentasi frontend) dengan dokumentasi lengkap sesi sebelumnya (sprint 1–4, Q&A, fix pool discovery).

### Perubahan

1. `wiki.md` — digabungkan: section 1–10 (sprint & Q&A) + section 11 (pool discovery) + section 12 (readability) + section ini
2. `AGENTS.md` — dibuat dengan aturan penyimpanan wiki (append-only, timestamp wajib)

---

## 14. Sesi 6 — Inspirasi Meridian Agent ✅

**Timestamp:** 2026-07-02T05:30:00Z

User menginformasikan codebase ini terinspirasi dari **[Meridian](https://github.com/yunus-0x/meridian)** — autonomous Meteora DLMM liquidity management agent untuk Solana oleh `yunus-0x`.

### 1. Catatan Inspirasi Meridian

| Aspek | Meridian | pi-meteora-agents |
|-------|----------|-------------------|
| **Repo** | https://github.com/yunus-0x/meridian | repo lokal ini |
| **Tujuan** | Bot LP otonom 24/7 — deploy, monitor, claim, close on-chain | **Lapisan keputusan saja** — rekomendasi, bukan eksekusi |
| **Output** | Transaksi on-chain (deploy/close/swap) | `BUY \| SELL \| HOLD \| WAIT \| AVOID` |
| **LLM harness** | ReAct loop (`agent.js`) via OpenRouter | Pi SDK `createAgentSession` per specialist agent |
| **Agent model** | 2 role otomatis: `SCREENER` + `MANAGER` (+ `GENERAL` chat) | 5 specialist pipeline: Scout → Analyst + Narrative → Dip Catcher → Manager |
| **Runtime** | Daemon `index.js` + cron + REPL + Telegram + PM2 | CLI + Express Web UI (SSE), on-demand |
| **Wallet** | Wajib (`WALLET_PRIVATE_KEY`) | Tidak perlu |
| **Belajar** | `lessons.json`, pool memory, threshold evolution, HiveMind | Belum ada |
| **Bahasa** | JavaScript (ESM) | TypeScript |

**Links Meridian:** [Website](https://agentmeridian.xyz) · [Telegram](https://t.me/agentmeridian) · [X](https://x.com/meridian_agent)

**Posisi pi-meteora-agents:** versi ringan *decision-only* — mengambil ide screening & analisis multi-sudut Meteora DLMM dari Meridian, berhenti di rekomendasi tanpa deploy capital.

#### Mapping agent (perkiraan)

| pi-meteora-agents | Terinspirasi dari Meridian |
|-------------------|----------------------------|
| **Scout** | `search_pools`, `getTopCandidates`, screening recon |
| **Analyst** | Pool metrics: TVL, fee/TVL, bin step, volume |
| **Narrative Desk** | `get_token_narrative` (Jupiter ChainInsight) |
| **Dip Catcher** | Entry timing / chart indicators (`confirmIndicatorPreset`) |
| **Manager** | Agregasi sinyal — deterministik di kita, tanpa `deploy_position` |

#### Arsitektur Meridian (referensi)

```
index.js (daemon)
  ├─ cron screening (default 30 min) → runScreeningCycle()
  ├─ cron management (default 10 min) → runManagementCycle()
  └─ agentLoop() — ReAct: LLM → tool call → repeat
        ├─ tools/dlmm.js       — deploy, close, claim (on-chain)
        ├─ tools/screening.js — discoverPools, getTopCandidates, scoring
        ├─ tools/token.js      — narrative, holders, audit (Jupiter)
        └─ tools/wallet.js     — balance, swap
```

---

### 2. Perbandingan Tool-by-Tool

#### Pool discovery & screening

| Meridian (`tools/screening.js`, `tools/dlmm.js`) | pi-meteora-agents (`src/tools/dexscreener.ts`) | Status |
|--------------------------------------------------|------------------------------------------------|--------|
| `discoverPools` — Meteora API + hard filters (TVL, fee/TVL, organic, holders, mcap, bin step) | `discoverPools()` — Meteora API `sort_by=volume_24h:desc` | ⚠️ Kita: tanpa hard filter & scoring |
| `getTopCandidates` — enrich + score + Discord merge | `searchPools()` — Meteora query + Dexscreener fallback | ⚠️ Kita: tanpa scoring/ranking |
| `getPoolDetail` — detail per pool + timeframe | `getPoolByAddress()` — single pool Meteora API | ✅ Setara dasar |
| `searchPools` — Meteora + DexScreener | `searchPools()` — sama konsep, sudah diperbaiki Sesi 3 | ✅ |
| `getActiveBin` — on-chain active bin | — | ❌ Belum ada |
| PVP-rival detection, cooldown logic | — | ❌ Belum ada |

#### Token research

| Meridian (`tools/token.js`) | pi-meteora-agents | Status |
|-----------------------------|-------------------|--------|
| `getTokenInfo` — Jupiter datapi (audit, mcap, launchpad) | Jupiter `get_token_price` di Analyst saja | ⚠️ Parsial |
| `getTokenHolders` — top holders + filter pool-tagged | — | ❌ Belum ada |
| `getTokenNarrative` — Jupiter ChainInsight | Narrative Desk (reasoning murni, tanpa tool) | ⚠️ Konsep sama, implementasi beda |
| `check_smart_wallets_on_pool` | — | ❌ Belum ada |

#### Position & execution (Meridian only)

| Meridian | pi-meteora-agents | Catatan |
|----------|-------------------|---------|
| `deploy_position` | — | **Sengaja tidak diadopsi** (bukan bot eksekusi) |
| `close_position` | — | Sama |
| `claim_fees` | — | Sama |
| `swap_token` | — | Sama |
| `get_position_pnl` | — | Sama |
| `get_my_positions` | — | Sama |

#### Learning & memory (Meridian only)

| Meridian | pi-meteora-agents | Catatan |
|----------|-------------------|---------|
| `lessons.json` + `evolveThresholds` | — | Kandidat adopsi (decision layer) |
| `pool-memory.js` — deploy history per pool | — | Kandidat adopsi |
| `decision-log.js` — rolling 100 entries | History di `sessionStorage` (max 20, client-side) | ⚠️ Kita: ephemeral, bukan persistent |
| HiveMind sync | — | Opsional, low priority |
| `signal-weights.js` — Darwinian weighting | `aggregateSignals()` — fixed weights | ⚠️ Kita: static (Analyst 35%, Scout 25%, Narrative 20%, Dip 20%) |

#### Chart & timing

| Meridian (`tools/chart-indicators.js`) | pi-meteora-agents | Status |
|----------------------------------------|-------------------|--------|
| `confirmIndicatorPreset` — 8 presets (supertrend, RSI, bollinger, fibo) via Agent Meridian API | Dip Catcher — LLM reasoning + pool tools | ⚠️ Kita: belum wire chart indicators |

---

### 3. Rencana Adopsi Fitur (Decision Layer Only)

Prinsip: **ambil intelijen & analisis dari Meridian, tanpa jadi bot eksekusi penuh.**

#### Prioritas tinggi (value langsung untuk live run)

| # | Fitur Meridian | Target di pi-meteora-agents | Agent terdampak |
|---|----------------|----------------------------|-----------------|
| H1 | Hard screening filters (`minTvl`, `minFeeTvlRatio`, `minOrganic`, bin step range) | `src/lib/screening.ts` — filter deterministik sebelum/sesudah Scout | Scout, Analyst |
| H2 | Candidate scoring (`fee_tvl*1000 + organic*10 + vol/100 + holders/100`) | Ranking di `searchPools()` / `resolvePoolData()` | Scout |
| H3 | `getTokenInfo` + `getTokenHolders` (Jupiter) | Wire ke Analyst & Narrative sebagai custom tools | Analyst, Narrative |
| H4 | `getTokenNarrative` tool | Wire ke Narrative Desk (ganti reasoning-only) | Narrative |
| H5 | Validasi input pool address base58 | Extend `validate.ts` + docs | Semua |

#### Prioritas menengah (kualitas keputusan)

| # | Fitur Meridian | Target | Catatan |
|---|----------------|--------|---------|
| M1 | `decision-log.json` persistent | `src/lib/decision-log.ts` — log setiap run dengan reasoning per agent | Server-side, inject ke prompt Manager |
| M2 | Pool memory (cooldown, win rate per pool) | `src/lib/pool-memory.ts` — lightweight, tanpa deploy history | Scout/Dip: hindari pool buruk berulang |
| M3 | Chart indicators (`confirmIndicatorPreset`) | Tool baru di Dip Catcher | Butuh Agent Meridian API atau alternatif |
| M4 | Smart wallet check | Tool opsional di Scout | Confidence boost, bukan gate wajib |
| M5 | Lessons dari closed positions → adapt thresholds | **Tidak applicable** tanpa eksekusi; ganti dengan lessons dari decision history user | Manager weights evolution |

#### Prioritas rendah / tidak diadopsi

| # | Fitur Meridian | Alasan skip |
|---|----------------|-------------|
| L1 | `deploy_position`, `close_position`, `claim_fees`, `swap_token` | Di luar scope — ini bot eksekusi |
| L2 | Wallet + RPC + `@meteora-ag/dlmm` SDK | Butuh private key & on-chain infra |
| L3 | Telegram bot + Discord listener | Bisa jadi integrasi terpisah, bukan core |
| L4 | HiveMind sync | Opsional; dependency eksternal `api.agentmeridian.xyz` |
| L5 | Cron autonomous 24/7 | On-demand decision layer tidak butuh daemon |
| L6 | PM2 / envcrypt / setup wizard | Overkill untuk decision tool saat ini |

#### Roadmap sprint yang disarankan

```
Sprint 5 — Screening parity + UI enhancement
  H1 hard filters + H2 scoring + H5 base58 validation
  + Visual pool quality indicator di Scout signal card

Sprint 6 — Token intel
  H3 getTokenInfo/holders + H4 getTokenNarrative wired to agents

Sprint 7 — Decision memory
  M1 decision-log persistent + M2 pool memory lightweight

Sprint 8 — Timing signals
  M3 chart indicators di Dip Catcher + M4 smart wallet (opsional)
```

### Yang pi-meteora-agents sudah punya, Meridian tidak

- Pipeline multi-agent terpisah (specialist prompts)
- Pi SDK harness
- Web UI PWA + SSE streaming real-time
- Keputusan deterministik (`aggregateSignals`) — Manager LLM tidak bisa override action
- Dry-run cepat tanpa Pi SDK (~2,5s)
- Security hardening (validasi input, rate limit, anti-XSS, timeout, safe prompts)

### Verifikasi

- Repo Meridian dibaca: https://github.com/yunus-0x/meridian (README + CLAUDE.md)
- Tidak ada referensi "meridian" di codebase saat ini — dokumentasi ini pertama kali mencatat lineage

---

## 15. Sesi 7 — Codebase Study, Edukasi DLMM & UI Refactor Multi-View ✅

**Timestamp:** 2026-07-02T07:00:00Z

### Konteks

User meminta: (1) mempelajari codebase, (2) riset Meteora DLMM & LP Army via firecrawl, (3) refactor UI untuk menambah menu Edukasi, (4) fix cache & mobile responsive.

### 1. Codebase Study

Membaca seluruh source code: `src/`, `public/`, `wiki.md`, `AGENTS.md`. Memahami arsitektur pipeline, agent system, tools, dan frontend.

### 2. Riset Edukasi (firecrawl)

Scrape dari:
- **docs.meteora.ag** — DLMM concepts, strategies, formulas, developer guides
- **lparmy.com** — LP Army community, academy curriculum, strategy library (366 strategies), tools ecosystem

Hasil: `edukasi.md` — 13 section dokumentasi edukasi (DLMM intro, fitur, shapes, fees, modes, bin step, use cases, risk, LP Army, academy, strategies, tools, relevansi).

### 3. UI Refactor — 3 Step

#### Step 1: Nav Bar + View Switcher

| File | Perubahan |
|------|----------|
| `public/index.html` | Nav bar (3 tab), wrap existing ke `<div class="view">`, placeholder Edukasi & About |
| `public/css/nav.css` | **Baru** — nav bar glassmorphism, mobile hamburger, view transitions |
| `public/js/app.js` | View switcher (hash-based), mobile nav toggle, keyboard 1/2/3 |

Fitur: sticky nav, tab active = cyan glow, hamburger mobile, hash routing (`#decision`, `#edu`, `#about`), keyboard `1`/`2`/`3` switch view.

#### Step 2: Edukasi View

| File | Perubahan |
|------|----------|
| `public/css/edu.css` | **Baru** — edu layout, TOC sidebar, section cards, search, responsive |
| `public/js/app.js` | `EDU_SECTIONS` (13 section), `renderEduView()`, search, IntersectionObserver |

Fitur: 13 section cards, TOC sidebar (sticky desktop, collapsible mobile), real-time search, scroll highlight, back-to-top button.

#### Step 3: About View

| File | Perubahan |
|------|----------|
| `public/css/about.css` | **Baru** — about cards, pipeline visual, sprint status, links |
| `public/index.html` | About content: project info, tech stack, pipeline, agents, sprints, links |

### 4. Cache & Mobile Fix

**Bug:** Setelah restart server, UI tidak berubah.  
**Penyebab:** Service worker cache `pi-agents-v1` menyajikan file lama (cache-first strategy).  
**Fix:** Bump `CACHE = "pi-agents-v3"`, tambah file baru ke ASSETS, network-update strategy.

**Bug:** About view melebar di mobile.  
**Fix:** `min-width: 0` di grid, breakpoint 768px, info rows vertikal, agents single column, sprint labels hidden.

### Preferensi Tersimpan

- User suka style **"Cyber Glass"** (dark futuristic + glassmorphism + cyan neon)
- Selalu bump `sw.js` cache version setelah perubahan frontend

### Verifikasi

```
npm run typecheck  → EXIT 0
npm test           → 30/30 passed
```

### Struktur file baru

```
public/
├── index.html           # Multi-view SPA (Decision, Edukasi, About)
├── manifest.json
├── sw.js                # Cache v3
├── css/
│   ├── app.css          # Design system utama
│   ├── nav.css          # Nav bar + view switcher
│   ├── edu.css          # Edukasi view
│   └── about.css        # About view
├── js/
│   └── app.js           # App logic + view router + edu data
└── icons/
    ├── icon.svg
    ├── icon-192.svg
    └── icon-512.svg
```

### Keyboard shortcuts (updated)

| Shortcut | Aksi |
|----------|------|
| `Ctrl+Enter` | Run analysis (Decision view) |
| `D` | Toggle dry run (Decision view) |
| `Escape` | Close toast / mobile nav |
| `1` / `2` / `3` | Switch view: Decision / Edukasi / About |

---

## 16. Sesi 8 — Sprint 5: Screening Parity & Pool Quality ✅

**Timestamp:** 2026-07-02T07:30:00Z

### Konteks

Melanjutkan roadmap dari Sesi 6 (Inspirasi Meridian), Sprint 5 fokus pada implementasi screening filters dan pool quality scoring untuk meningkatkan kualitas keputusan Scout agent.

**Goal Sprint 5:**
- H1: Hard screening filters (TVL, volume, fee/TVL, bin step)
- H2: Pool quality scoring system
- H5: Base58 address validation
- UI: Pool quality badge di Scout card

### Perubahan

#### 1. Screening Module (`src/lib/screening.ts`)

**Screening Filters:**
```typescript
export interface ScreeningFilters {
  minTvl?: number;           // default: 10_000
  minVolume24h?: number;     // default: 1_000
  minFeeTvlRatio?: number;   // default: 0.01
  maxBinStep?: number;       // default: 100
  verified?: boolean;        // default: false
}
```

**Scoring Formula:**
```typescript
score = (feeTvlRatio * 1000) + min(volume24h / 100, 100) + (log10(liquidity) * 10)
```

**Functions:**
- `applyScreeningFilters(pools, filters)` - Filter pool berdasarkan kriteria minimum
- `scorePool(pool)` - Hitung quality score (0-100+)
- `rankPools(pools)` - Sort pool by score descending
- `getTopPools(pools, limit)` - Get top N pools after filtering

#### 2. Scout Agent Integration (`src/agents/scout.ts`)

**Perubahan:**
- Import `applyScreeningFilters` dan `rankPools` dari screening module
- Apply screening sebelum return hasil search
- Return ranked pools dengan score

**Flow baru:**
```
searchPools() → applyScreeningFilters() → rankPools() → return top pools
```

#### 3. Pool Quality Badge UI (`public/js/app.js`)

**Perubahan:**
- Tambah `renderPoolQualityBadge(score)` function
- Badge muncul di Scout card jika ada score
- Color coding: green (≥70), yellow (40-69), red (<40)

**Visual:**
```
┌─────────────────────────────────────┐
│ 🔭 Scout                            │
│ Action: BUY  Confidence: 75%        │
│ Pool Quality: [●●●●●] 85/100        │  ← Badge baru
│ Reasoning: ...                      │
└─────────────────────────────────────┘
```

#### 4. Base58 Validation (`src/lib/validate.ts`)

**Perubahan:**
- Tambah regex untuk Solana base58 address
- Accept both pair label (SOL-USDC) dan base58 address
- Reject invalid characters

**Regex:**
```typescript
const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
```

#### 5. Tests (`src/lib/screening.test.ts`)

**Coverage:**
- ✅ Filter by minTvl
- ✅ Filter by minVolume24h
- ✅ Filter by minFeeTvlRatio
- ✅ Filter by maxBinStep
- ✅ Filter by verified
- ✅ Combine multiple filters
- ✅ Return empty array when no pools pass
- ✅ Use default filters
- ✅ Score calculation
- ✅ Higher fee/TVL increases score
- ✅ Higher volume increases score
- ✅ Higher liquidity increases score
- ✅ Sort by score descending
- ✅ Include score in returned pools
- ✅ Return top N pools
- ✅ Default to top 3

**Total: 16 tests**

### Diagnosa

**Masalah:**
- Scout agent menerima semua pool tanpa filter → noise tinggi
- Tidak ada quality indicator → user tidak tahu pool mana yang bagus
- Base58 address tidak divalidasi → bisa input invalid address

**Solusi:**
- Implementasi screening module dengan configurable filters
- Add scoring system berdasarkan fee efficiency, volume, liquidity
- Integrate screening ke Scout agent flow
- Add base58 validation di validate.ts
- Add visual quality badge di UI

### Verifikasi

```bash
npm run typecheck  → EXIT 0
npm test           → 48/48 passed
```

**Test breakdown:**
- Aggregate: 8/8
- Parse-signal: 6/6
- Validate: 8/8 (termasuk base58 tests)
- Screening: 16/16 (baru)
- Integration: 10/10

**Manual verification:**
- ✅ Scout agent menggunakan screening filters
- ✅ Pool quality badge muncul di UI
- ✅ Base58 address diterima
- ✅ Invalid address ditolak

### File yang Diubah

**New files:**
- `src/lib/screening.ts` - Screening module
- `src/lib/screening.test.ts` - Screening tests

**Modified files:**
- `src/agents/scout.ts` - Integrate screening
- `src/lib/validate.ts` - Add base58 validation
- `src/lib/validate.test.ts` - Add base58 tests
- `src/test.ts` - Add screening tests
- `public/js/app.js` - Add pool quality badge

### Metrik

| Metrik | Sebelum | Sesudah |
|--------|---------|---------|
| Tests | 32/32 | **48/48** |
| Screening coverage | 0% | **100%** |
| Base58 validation | ❌ | ✅ |
| Pool quality score | ❌ | ✅ |

### Catatan Implementasi

**Scoring Formula Rationale:**
- `feeTvlRatio * 1000` - Fee efficiency adalah indikator utama profitability
- `min(volume24h / 100, 100)` - Volume penting tapi cap di 100 untuk avoid dominance
- `log10(liquidity) * 10` - Liquidity penting tapi diminishing returns

**Default Filters Rationale:**
- `minTvl: 10_000` - Minimum viable pool untuk trading
- `minVolume24h: 1_000` - Minimum activity indicator
- `minFeeTvlRatio: 0.01` - Minimum 1% fee efficiency
- `maxBinStep: 100` - Avoid pools dengan bin step terlalu besar (volatility tinggi)

**Future Improvements:**
- Configurable filters via environment variables
- Historical score tracking
- Score decay over time
- Multi-factor scoring (add more metrics)

---

## 17. Sesi 9 — Sprint 9: Quick Wins (Persona Alignment) ✅

**Timestamp:** 2026-07-03T16:15:00Z

### Konteks

Gap analysis antara persona "Alex" (DeFi Trader Solana semi-otomatis) dan app menunjukkan skor kesesuaian **4/10**. App kuat di screening layer, lemah di action layer, interpretasi hasil, dan risk communication.

Sprint 9 adalah quick wins untuk meningkatkan kesesuaian persona tanpa mengubah backend agent pipeline.

### Perubahan

| Task | Perubahan | File |
|------|-----------|------|
| 9-1 | Confidence legend — badge "Ragu-ragu" / "Cukup yakin" / "Sangat yakin" + color-coded bar + scale indicator | `public/js/app.js`, `public/css/beginner.css` |
| 9-2 | Token suggestions — 5 chip baru: USDC, JTO, WEN, ORCA, PYTH (total 10 chip) | `public/index.html` |
| 9-3 | Risk warning — disclaimer permanen di setiap result card: IL risk, DYOR | `public/js/app.js`, `public/css/beginner.css` |
| 9-4 | History → localStorage — persistent (max 50), survive browser close | `public/js/app.js` |
| 9-5 | Export decision JSON — tombol "Unduh Hasil" download file `pi-agents-{token}-{date}.json` | `public/js/app.js`, `public/index.html` |

### Detail Implementasi

#### 9-1: Confidence Legend

Tiga level kepercayaan:
- `<40%` → "Ragu-ragu" (merah)
- `40-69%` → "Cukup yakin" (kuning)
- `≥70%` → "Sangat yakin" (hijau)

Confidence bar sekarang berubah warna sesuai level. Scale indicator di bawah bar menunjukkan range 0-100%.

#### 9-3: Risk Warning

Setiap result card sekarang menampilkan:
> ⚠️ **Peringatan Risiko:** Trading DLMM memiliki risiko *impermanent loss*. Harga bisa keluar dari range dan posisi berhenti menghasilkan fee. Mulai dari jumlah kecil yang siap Anda tanggung risikonya. Ini adalah *decision support*, bukan nasihat keuangan. Selalu DYOR.

#### 9-4: History

- `sessionStorage` → `localStorage` (persistent)
- Max 20 → Max 50 entries
- Fungsi `addHistory()`, `getHistory()`, `clearHistory()`
- Setiap `displayBeginnerResult()` otomatis simpan ke history

#### 9-5: Export

Tombol "Unduh Hasil" di Step 3 action buttons. Export JSON berisi:
- Token, pool, action, confidence
- Agent signals (Scout, Analyst, Narrative, Dip Catcher)
- Pool data (TVL, volume, fee/TVL, score)
- Timestamp

### QA Check

```
npm run typecheck  → EXIT 0
npm test           → 48/48 passed
```

### Security Check

- ✅ All innerHTML uses `escapeHtml()` for user-controlled data
- ✅ No `eval()`, `new Function()`, `document.write()`
- ✅ localStorage stores only non-sensitive decision history (no PII, no keys)
- ✅ Export creates local blob only (no network request)
- ✅ Risk warning is static HTML

### Files yang Diubah

| File | Perubahan |
|------|-----------|
| `public/index.html` | +5 token chips, +export button, +Sprint 9 di About view |
| `public/js/app.js` | +confidence legend, +risk warning, +localStorage history, +export |
| `public/css/beginner.css` | +confidence badge/scale, +risk-warning style, +action-buttons gap |

### Metrik

| Metrik | Sebelum | Sesudah |
|--------|---------|--------|
| Token chips | 5 | **10** |
| Confidence interpretation | None | **3-level legend + scale** |
| Risk disclaimer | None | **Always visible** |
| History persistence | sessionStorage (ephemeral) | **localStorage (persistent)** |
| History max | 20 | **50** |
| Export capability | None | **JSON download** |

---

## 18. Sesi 10 — Sprint 10: Action Layer ✅

**Timestamp:** 2026-07-03T16:20:00Z

### Konteks

Melanjutkan sprint plan persona alignment. Sprint 9 meningkatkan interpretasi hasil (confidence legend, risk warning). Sprint 10 fokus pada **action layer** — membantu Alex tahu persis "setelah dapat rekomendasi, gue ngapain?"

### Perubahan

| Task | Perubahan | File |
|------|-----------|------|
| 10-1 | Action Plan section — "Langkah Selanjutnya" dengan 3 langkah berurutan | `public/js/app.js`, `public/css/beginner.css` |
| 10-2 | Meteora deep link — link langsung ke `https://app.meteora.ag/dlmm/{poolAddress}` | `public/js/app.js` |
| 10-3 | Liquidity shape suggestion — berdasarkan bin step: <10bps → Curve, 10-49 → Spot, ≥50 → Bid-Ask | `public/js/app.js` |
| 10-4 | Position sizing tip — berdasarkan confidence: <40% → 1-2%, 40-69% → 3-5%, ≥70% → 5-10% | `public/js/app.js` |
| 10-5 | Exit guidance — Manager prompt diupdate: wajib include take-profit & cut-loss di recommendations | `src/agents/manager.ts`, `src/dry-run.ts` |

### Detail Implementasi

#### 10-1: Action Plan Section

Section baru di result card:

```
📋 Langkah Selanjutnya:
  1. Buka Meteora DLMM → [link]
  2. Pilih Liquidity Shape: Spot/Curve/Bid-Ask → [penjelasan]
  3. Position Sizing → [tip berdasarkan confidence]
```

#### 10-3: Shape Suggestion Logic

```typescript
binStep < 10   → Curve (stable pair, concentrated center)
binStep 10-49  → Spot (balanced, equal distribution)
binStep ≥ 50   → Bid-Ask (volatile pair, edges range)
binStep = 0    → "Data tidak tersedia"
```

#### 10-4: Sizing Logic

```typescript
confidence ≥ 70  → 5-10% portfolio
confidence 40-69 → 3-5% portfolio  
confidence < 40  → 1-2% portfolio
```

#### 10-5: Manager Prompt Update

System prompt ditambah instruksi:
> Your recommendations MUST include exit guidance:
> - For BUY: take-profit suggestion + cut-loss suggestion
> - For SELL: re-entry suggestion if applicable
> - For HOLD: monitoring criteria

Dry-run mock signals juga ditambah exit guidance recommendation.

### QA Check

```
npm run typecheck  → EXIT 0
npm test           → 48/48 passed
```

### Security Check

- ✅ `meteoraLink` = hardcoded base URL + base58-validated address → no injection
- ✅ All innerHTML uses `escapeHtml()` (11 instances)
- ✅ Link uses `target="_blank" rel="noopener"` → no tabnapping
- ✅ Shape/sizing tips are pre-defined safe strings (no user input)
- ✅ No eval/Function/document.write

### Files yang Diubah

| File | Perubahan |
|------|-----------|
| `public/js/app.js` | +Action Plan section (Meteora link, shape, sizing) |
| `public/css/beginner.css` | +action-plan, action-steps, step-num, step-content, meteora-link styles |
| `src/agents/manager.ts` | +exit guidance instruction in SYSTEM_PROMPT |
| `src/dry-run.ts` | +exit guidance in Dip Catcher mock recommendations |
| `public/sw.js` | Cache bumped v9 → v10 |

### Metrik

| Metrik | Sebelum | Sesudah |
|--------|---------|--------|
| "Langkah selanjutnya" | None | **3-step action plan** |
| Meteora deep link | None | **Direct link to pool** |
| Shape suggestion | None | **Based on bin step** |
| Sizing guidance | None | **Based on confidence** |
| Exit guidance | None | **Take-profit + cut-loss** |

---

## 19. Sesi 11 — Sprint 11: Token Intel (Narrative Data Quality) ✅

**Timestamp:** 2026-07-03T23:05:00Z

### Konteks

Narrative Desk sebelumnya punya `tools: []` (kosong) — pure LLM reasoning tanpa data real. Output = "opini kosong" tanpa evidence. Sprint 11 mengintegrasikan data Jupiter ke Narrative agent dan menampilkan info token di UI.

### Perubahan

| Task | Perubahan | File |
|------|-----------|------|
| 11-1 | Wire `getTokenInfo` ke Narrative — tambah 3 tools: `search_pools`, `get_token_info`, `get_token_price` | `src/agents/narrative.ts` |
| 11-2 | Jupiter token response enrichment — tambah `address`, `daily_volume`, `created_at`, `freeze_authority`, `mint_authority`, `permanent_delegate`, `minted_at`, `extensions` | `src/tools/api-types.ts` |
| 11-3 | Narrative prompt upgrade — instruksi: search pools → extract mint → get token info → cite specific numbers | `src/agents/narrative.ts` |
| 11-4 | Narrative confidence — rules: AVOID jika freeze_authority ada, WAIT jika data insufficient, BUY hanya jika established + active trading | `src/agents/narrative.ts` |
| 11-5 | Token info card di UI — async fetch `/api/token-info`, tampilkan: nama, harga, volume 24h, usia token, freeze/mint authority | `public/js/app.js`, `public/css/beginner.css`, `src/web.ts` |

### Detail Implementasi

#### 11-1: Narrative Tools

Narrative agent sekarang punya 3 tools:
- `search_pools` — cari pool → extract base token mint address
- `get_token_info` — Jupiter `/tokens/v1/{mint}` → metadata + price
- `get_token_price` — Jupiter `/price` → harga USD

Workflow Narrative:
```
search_pools("SOL") → extract mint address → get_token_info(mint) → get_token_price(mint) → reasoning berdasarkan data real
```

#### 11-2: Jupiter Response Fields

```typescript
interface JupiterTokenResponse {
  address?: string;      // mint address
  symbol?: string;       // e.g. "SOL"
  name?: string;         // e.g. "Solana"
  decimals?: number;
  daily_volume?: number; // 24h volume
  created_at?: string;   // ISO date
  freeze_authority?: string | null;  // null = decentralized
  mint_authority?: string | null;    // null = no extra minting
  permanent_delegate?: string | null;
  minted_at?: string;
  extensions?: Record<string, unknown>;
}
```

#### 11-5: Token Info Card

UI menampilkan card setelah action plan:
```
🪙 Info Token: SOL
┌──────────┬──────────┬──────────┐
│ Nama     │ Harga    │ Volume24h│
│ Solana   │ $150.23  │ $1.2B    │
├──────────┼──────────┼──────────┤
│ Usia     │ Freeze   │ Mint     │
│ 5 tahun  │ ✅ Tidak │ ✅ Tidak │
└──────────┴──────────┴──────────┘
```

Card muncul async (loading spinner → data). Jika mint tidak tersedia (dry-run, Dexscreener fallback) → card tidak ditampilkan.

#### API Endpoint Baru

```
GET /api/token-info?mint={base58_address}
→ { found: true, symbol, name, price, daily_volume, created_at, freeze_authority, mint_authority }
```

Protected by auth + rate limit.

#### PoolData Extension

`PoolData` type ditambah `baseTokenMint?` dan `quoteTokenMint?` field. `mapMeteoraPool()` mengisi dari `data.token_x.address` / `data.token_y.address`.

### QA Check

```
npm run typecheck  → EXIT 0
npm test           → 48/48 passed
```

### Security Check

- ✅ Narrative tools: hanya `search_pools`, `get_token_info`, `get_token_price` (TIDAK ada `bash`/`read`)
- ✅ `/api/token-info` protected by `authMiddleware` + `rateLimitMiddleware`
- ✅ Mint parameter validated (length ≥ 32)
- ✅ Mint encoded with `encodeURIComponent()` in fetch URL
- ✅ All innerHTML uses `escapeHtml()` (13 instances)
- ✅ Token info displayed as text content, not executable
- ✅ No eval/Function/document.write

### Files yang Diubah

| File | Perubahan |
|------|-----------|
| `src/agents/narrative.ts` | +3 tools (search_pools, get_token_info, get_token_price), +system prompt upgrade |
| `src/tools/api-types.ts` | +JupiterTokenResponse fields (address, daily_volume, created_at, authorities) |
| `src/types.ts` | +PoolData.baseTokenMint, quoteTokenMint |
| `src/tools/dexscreener.ts` | +mapMeteoraPool: populate baseTokenMint/quoteTokenMint |
| `src/web.ts` | +`/api/token-info` endpoint |
| `public/js/app.js` | +fetchAndDisplayTokenInfo(), +token info card, +formatAge() |
| `public/css/beginner.css` | +token-info-card, token-info-grid, token-info-item styles |
| `public/sw.js` | Cache bumped v10 → v11 |

### Metrik

| Metrik | Sebelum | Sesudah |
|--------|---------|--------|
| Narrative tools | 0 (empty) | **3 tools** |
| Narrative data source | Pure LLM reasoning | **Jupiter API real data** |
| Token info in UI | None | **Nama, harga, volume, usia, authorities** |
| API endpoint | — | `/api/token-info` (auth + rate limit) |

---

## 20. Sesi 12 — Sprint 12: Dip Catcher Price Data ✅

**Timestamp:** 2026-07-03T23:20:00Z

### Konteks

Dip Catcher sebelumnya hanya punya `search_pools` dan `get_pool` — tanpa data harga historis. Tidak bisa deteksi *actual* pullback, hanya tebak dari pool metrics. Sprint 12 menambahkan data harga real ke Dip Catcher.

### Perubahan

| Task | Perubahan | File |
|------|-----------|------|
| 12-1 | Birdeye price history tool — `getPriceHistory()` fetch OHLCV, `analyzePriceHistory()` hitung drop % | `src/tools/birdeye.ts` (baru) |
| 12-2 | Wire ke Dip Catcher — tambah `get_price_history` tool | `src/agents/dip-catcher.ts` |
| 12-3 | Dip Catcher prompt upgrade — instruksi: search pools → get_price_history → cite price drop % | `src/agents/dip-catcher.ts` |
| 12-4 | Price change badge — `🟢 24h: +5.2%` atau `🔴 24h: -3.1%` di pool cards | `public/js/app.js`, `public/css/beginner.css` |
| 12-5 | Config: `BIRDEYE_API_KEY` optional env var | `src/config.ts`, `.env.example` |

### Detail Implementasi

#### 12-1: Birdeye Tool

File baru: `src/tools/birdeye.ts`

- `getPriceHistory(mint, hours=24)` — fetch OHLCV dari Birdeye API, return `PricePoint[]`
- `analyzePriceHistory(points)` — hitung `priceDrop24h`, `lowestPrice`, `currentPrice`
- Graceful fallback: return empty array jika API key tidak ada atau error

#### 12-2: Dip Catcher Tools

Dip Catcher sekarang punya 3 tools:
- `search_pools` — cari pool
- `get_pool` — detail pool
- `get_price_history` — 24h price history + analysis

#### 12-3: Prompt Upgrade

Dip Catcher prompt:
> Use get_price_history to check actual price movement. Only BUY if price drop >5% AND liquidity maintained AND near support.

Rules:
- BUY: drop >5% + liquidity ok + near support
- AVOID: crash >20% (not a dip)
- WAIT: no price data available

#### 12-4: Price Change Badge

Di pool cards (Step 2), tampilkan perubahan harga 24h dari Dexscreener data:
- `🟢 24h: +5.2%` (hijau)
- `🔴 24h: -3.1%` (merah)

Data dari `DexscreenerPair.priceChange.h24` yang sudah ada di API response.

#### 12-5: Birdeye API Key

- Optional: `BIRDEYE_API_KEY` di `.env`
- Jika tidak ada → Birdeye tool return empty array → Dip Catcher fallback ke WAIT
- Tidak mempengaruhi pipeline lain

### Perubahan Infra

- `src/lib/timeout.ts` — `fetchWithTimeout()` extended: tambah optional `init?: RequestInit` parameter (backward compatible)
- `src/tools/api-types.ts` — tambah `DexscreenerPriceChange`, `DexscreenerTxns`, `pairCreatedAt` di `DexscreenerPair`
- `src/types.ts` — `PoolData.priceChange24h?: number`
- `src/tools/dexscreener.ts` — `mapDexscreenerPair()` isi `priceChange24h`

### QA Check

```
npm run typecheck  → EXIT 0
npm test           → 48/48 passed
```

### Security Check

- ✅ Birdeye API key from env only, not logged or exposed
- ✅ Dip Catcher tools: search_pools, get_pool, get_price_history (no bash/read)
- ✅ fetchWithTimeout backward compatible (init is optional)
- ✅ All innerHTML uses escapeHtml (13 instances)
- ✅ Price change data is numeric only, displayed as text
- ✅ No eval/Function/document.write

### Files yang Diubah

| File | Perubahan |
|------|-----------|
| `src/tools/birdeye.ts` | **Baru** — getPriceHistory, analyzePriceHistory |
| `src/tools/api-types.ts` | +DexscreenerPriceChange, DexscreenerTxns |
| `src/types.ts` | +PoolData.priceChange24h |
| `src/tools/dexscreener.ts` | +mapDexscreenerPair: priceChange24h |
| `src/agents/dip-catcher.ts` | +get_price_history tool, +prompt upgrade |
| `src/lib/timeout.ts` | +fetchWithTimeout init parameter |
| `src/config.ts` | +birdeyeApiKey |
| `.env.example` | +BIRDEYE_API_KEY |
| `public/js/app.js` | +price change badge di pool cards |
| `public/css/beginner.css` | +pool-price-change styles |
| `public/sw.js` | Cache bumped v11 → v12 |

### Metrik

| Metrik | Sebelum | Sesudah |
|--------|---------|--------|
| Dip Catcher tools | 2 (search_pools, get_pool) | **3 (+get_price_history)** |
| Price data source | None (LLM guessing) | **Birdeye OHLCV (optional)** |
| Price change in UI | None | **24h badge di pool cards** |
| Dip detection | Pure LLM reasoning | **Real price data + rules** |

---

## 21. Sesi 13 — Sprint 13: Compare & Decision Memory ✅

**Timestamp:** 2026-07-04T00:05:00Z

### Konteks

Alex sering menemukan 2-3 pool untuk token yang sama dan perlu membandingkan. Saat ini harus analisis satu-satu. Juga, keputusan lama hilang saat tutup browser (sessionStorage). Sprint 13 menambahkan fitur compare dan persistent decision log.

### Perubahan

| Task | Perubahan | File |
|------|-----------|------|
| 13-1 | Compare mode UI — checkbox di pool cards, toggle "Mode Bandingkan", side-by-side result grid | `public/js/app.js`, `public/css/beginner.css` |
| 13-2 | Compare API endpoint — `GET /api/compare?token=SOL&pools=addr1,addr2&dry_run=true` | `src/web.ts` |
| 13-3 | Decision log persistent — JSONL file `data/decisions.jsonl`, logged setiap pipeline run | `src/lib/decision-log.ts` (baru), `src/orchestrator.ts` |
| 13-4 | History view — filter by action, search by token, tombol hapus | `public/js/app.js`, `public/index.html`, `public/css/beginner.css` |
| 13-5 | Accuracy tracking — **stretch goal, skip** | — |

### Detail Implementasi

#### 13-1: Compare Mode

Flow:
1. User toggle "Mode Bandingkan" di Step 2
2. Checkbox muncul di setiap pool card (max 3)
3. Klik "🔍 Bandingkan" → call `/api/compare` → side-by-side result grid
4. Setiap card menampilkan: pool name, action badge, confidence bar, metrics table, reasons

#### 13-2: Compare API

```
GET /api/compare?token=SOL&pools=addr1,addr2,addr3&dry_run=true
→ { token: "SOL", results: [decision1, decision2, decision3] }
```

- Max 3 pools (slice + rate limit)
- Parallel execution via `Promise.all()`
- Auth + rate limit protected

#### 13-3: Decision Log

File: `src/lib/decision-log.ts`

- `logDecision(token, pool, decision)` — append JSONL ke `data/decisions.jsonl`
- `readDecisionLog(limit)` — read entries, newest first
- `getDecisionStats()` — total, byAction, avgConfidence
- `data/` directory ditambah ke `.gitignore`
- Orchestrator memanggil `logDecision()` setelah `yield { type: "final" }`

Format JSONL:
```json
{"timestamp":"2026-07-04T00:05:00Z","token":"SOL","pool":"SOL-USDC","action":"BUY","confidence":0.65,"poolData":{"liquidity":250000,"volume24h":50000,"score":72}}
```

#### 13-4: History View

UI section di bawah Step 3:
- Search input (filter by token)
- Dropdown filter by action (BUY/SELL/HOLD/WAIT/AVOID/Avoid)
- Tombol "🗑️ Hapus" (confirm → clear localStorage)
- List item: action badge, token, pool, confidence, timestamp
- Auto-refresh setelah setiap analisis baru

### API Endpoints Baru

| Endpoint | Auth | Rate Limit | Description |
|----------|------|------------|-------------|
| `GET /api/compare` | ✅ | ✅ | Compare 2-3 pools side-by-side |
| `GET /api/decision-log` | ✅ | ✅ | Read persistent decision log + stats |

### QA Check

```
npm run typecheck  → EXIT 0
npm test           → 48/48 passed
```

### Security Check

- ✅ Decision log: no PII/sensitive data (only token/pool/action/confidence/poolData)
- ✅ `/api/compare` + `/api/decision-log`: auth + rate limit
- ✅ Compare endpoint: max 3 pools (slice), min 2 validated
- ✅ `data/` dir gitignored (no committed decision logs)
- ✅ 20 `escapeHtml` calls, no eval/Function
- ✅ localStorage: non-sensitive history only
- ✅ History "Hapus" requires `confirm()` dialog

### Files yang Diubah

| File | Perubahan |
|------|-----------|
| `src/lib/decision-log.ts` | **Baru** — logDecision, readDecisionLog, getDecisionStats |
| `src/orchestrator.ts` | +logDecision() call after final decision |
| `src/web.ts` | +`/api/compare`, +`/api/decision-log` endpoints |
| `public/js/app.js` | +compare mode (toggle, checkbox, comparePools), +history view (filter, search, render) |
| `public/index.html` | +history panel (search, filter dropdown, clear btn, list) |
| `public/css/beginner.css` | +compare-bar, compare-grid, compare-card, history-* styles |
| `.gitignore` | +data/ |
| `public/sw.js` | Cache bumped v12 → v13 |

### Metrik

| Metrik | Sebelum | Sesudah |
|--------|---------|--------|
| Pool comparison | Manual (1-by-1) | **Side-by-side (2-3 pools)** |
| Decision persistence | localStorage (browser only) | **JSONL file (server-side)** |
| History view | None | **Filter by action + search by token** |
| API endpoints | 6 | **8 (+compare, +decision-log)** |

---

*Dokumen ini dibuat otomatis sebagai ringkasan sesi percakapan development pi-meteora-agents. Lihat `AGENTS.md` untuk aturan update.*

| Sesi | Tanggal | Fokus |
|------|---------|-------|
| 1 | 2026-07-01 | Eksplorasi codebase → audit → 3 sprint perbaikan → Q&A |
| 2 | 2026-07-01 | PWA optimization + UI/UX refactor |
| 3 | 2026-07-02 | Fix Scout pool discovery (Meteora API + Dexscreener fallback) |
| 4 | 2026-07-02 | Frontend readability — `renderMarkdown()`, overflow CSS |
| 5 | 2026-07-02 | Merge wiki + aturan `AGENTS.md` |
| 6 | 2026-07-02 | Inspirasi Meridian — lineage, tool comparison, adoption roadmap |
| 7 | 2026-07-02 | Codebase study → edukasi DLMM & LP Army → UI refactor multi-view |
| 8 | 2026-07-02 | Sprint 5: screening parity, pool quality scoring, base58 validation |
| 9 | 2026-07-03 | Sprint 9: Quick Wins — confidence legend, risk warning, localStorage, export |
| 10 | 2026-07-03 | Sprint 10: Action Layer — langkah selanjutnya, Meteora link, shape, sizing, exit guidance |
| 11 | 2026-07-03 | Sprint 11: Token Intel — Narrative tools, Jupiter integration, token info card |
| 12 | 2026-07-03 | Sprint 12: Dip Catcher Price Data — Birdeye API, price history tool, 24h badge |
| 13 | 2026-07-04 | Sprint 13: Compare & Memory — pool comparison, persistent decision log, history view |