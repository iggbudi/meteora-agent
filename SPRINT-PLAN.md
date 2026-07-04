# Sprint Plan — Persona Alignment

Gap analysis: persona "Alex" (DeFi Trader Solana semi-otomatis) vs app saat ini.
Skor kesesuaian: **4/10**. App bagus di screening, lemah di action layer.

---

## Sprint 9 — Quick Wins (UI Polish)

**Goal:** Alex langsung paham output tanpa bingung "ini artinya apa?"
**Effort:** ~1 hari | **Impact:** 🔴 Tinggi

| # | Task | Detail | File |
|---|------|--------|------|
| 9-1 | Confidence legend | Tooltip/badge: <40% = "Ragu-ragu", 40-70% = "Cukup yakin", >70% = "Sangat yakin". Warna: merah/kuning/hijau. | `public/js/app.js`, `public/css/beginner.css` |
| 9-2 | Token suggestions | Default chip populer: SOL, USDC, JTO, BONK, WEN, ORCA. Sudah ada chip tapi perlu ditambah. | `public/index.html` |
| 9-3 | Risk warning di result | Di bawah rekomendasi: ⚠️ "Trading DLMM punya risiko impermanent loss. Mulai dari jumlah kecil." | `public/js/app.js` |
| 9-4 | History → localStorage | Ganti `sessionStorage` → `localStorage` + tombol "Hapus riwayat". Max 50 entries. | `public/js/app.js` |
| 9-5 | Export decision JSON | Tombol "Unduh hasil" → download JSON berisi full decision + agent signals. | `public/js/app.js` |

**Verifikasi:**
- Confidence legend muncul di result card
- Chip SOL/USDC/JTO/BONK/WEN/ORCA clickable
- Risk warning di setiap result
- History survive browser close
- Export JSON berisi lengkap

---

## Sprint 10 — Action Layer

**Goal:** Alex tahu persis "setelah ini gue ngapain"
**Effort:** ~2 hari | **Impact:** 🔴 Tinggi

| # | Task | Detail | File |
|---|------|--------|------|
| 10-1 | Action Plan section | Di result card, tambah section "📝 Langkah Selanjutnya" dengan 3 langkah: (1) Buka Meteora link, (2) Pilih shape, (3) Masukkan jumlah. | `public/js/app.js`, `public/css/beginner.css` |
| 10-2 | Meteora deep link | Link langsung ke `https://app.meteora.ag/dlmm/{poolAddress}` dari result card. | `public/js/app.js` |
| 10-3 | Liquidity shape suggestion | Berdasarkan bin step: <10bps → "Curve (cocok untuk stable pair)", >50bps → "Bid-Ask (cocok untuk volatile)", 10-50 → "Spot (seimbang)". | `public/js/app.js` |
| 10-4 | Position sizing tip | Berdasarkan confidence: <40% → "Mulai kecil (1-2% portfolio)", 40-70% → "Moderat (3-5%)", >70% → "Bisa lebih besar (5-10%)". | `public/js/app.js` |
| 10-5 | Exit guidance | Di recommendations, tambah template: "Take profit: pertimbangkan exit saat harga naik X%", "Cut loss: pertimbangkan exit jika TVL turun >20%". | `src/agents/manager.ts` prompt |

**Verifikasi:**
- "Langkah Selanjutnya" muncul di setiap result
- Link ke Meteora berfungsi (click → buka app.meteora.ag)
- Shape suggestion sesuai bin step pool
- Sizing tip sesuai confidence level
- Manager prompt menghasilkan exit guidance

---

## Sprint 11 — Data Quality: Narrative & Token Intel

**Goal:** Alex percaya rekomendasi karena ada data real, bukan "opini kosong"
**Effort:** ~2 hari | **Impact:** 🔴 Tinggi

| # | Task | Detail | File |
|---|------|--------|------|
| 11-1 | Wire `getTokenInfo` ke Narrative | `jupiter.ts` sudah punya `getTokenInfo(mint)`. Tambah custom tool `get_token_info` di Narrative Desk. | `src/agents/narrative.ts` |
| 11-2 | Jupiter token response enrichment | Extend `JupiterTokenResponse` → tambah field: `marketCap`, `holder`, `audit` (kalau Jupiter API support). | `src/tools/api-types.ts`, `src/tools/jupiter.ts` |
| 11-3 | Narrative prompt upgrade | Update system prompt: "Use get_token_info to check market cap, holder count, and audit status before making narrative assessment." | `src/agents/narrative.ts` |
| 11-4 | Narrative confidence boost | Jika `getTokenInfo` return data valid → naikkan confidence floor. Jika null → turunkan confidence ceiling. | `src/agents/narrative.ts` |
| 11-5 | UI: Token info card | Di result card, tambah ringkasan: "Token: SOL | Market Cap: $X | Holders: Y". | `public/js/app.js` |

**Verifikasi:**
- Narrative Desk akses `get_token_info` tool
- Output reasoning mention market cap / holder count
- Jika token tidak ditemukan → Narrative gak hallucinate, return WAIT/AVOID
- Token info muncul di UI result

---

## Sprint 12 — Dip Catcher: Price Data

**Goal:** Dip Catcher bisa deteksi pullback real, bukan cuma tebak dari metrics
**Effort:** ~2 hari | **Impact:** 🟡 Medium

| # | Task | Detail | File |
|---|------|--------|------|
| 12-1 | Birdeye/Jupiter price history tool | Tambah tool `get_price_history` — fetch OHLCV atau price points dari Birdeye API (`public-api.birdeye.so/defi/ohlcv`) atau Jupiter. | `src/tools/birdeye.ts` (baru) |
| 12-2 | Wire ke Dip Catcher | Tambah `get_price_history` sebagai custom tool di Dip Catcher. | `src/agents/dip-catcher.ts` |
| 12-3 | Dip Catcher prompt upgrade | "Use get_price_history to check: (1) price drop % in 24h, (2) volume spike, (3) support level. Only BUY if drop >5% AND volume spike AND liquidity maintained." | `src/agents/dip-catcher.ts` |
| 12-4 | Price change badge di UI | Di Scout card: tampilkan "24h: -5.2% 🔴" atau "24h: +12.3% 🟢". | `public/js/app.js` |
| 12-5 | Config: BIRDEYE_API_KEY | Optional env var. Jika tidak ada → fallback ke Dexscreener price change. | `src/config.ts`, `.env.example` |

**Verifikasi:**
- Dip Catcher akses `get_price_history`
- Output reasoning mention actual price drop %
- Badge 24h change muncul di Scout card
- Tanpa API key → tetap jalan (fallback)

---

## Sprint 13 — Pool Comparison & Decision Memory

**Goal:** Alex bisa bandingkan 2+ pool & review keputusan lama
**Effort:** ~2 hari | **Impact:** 🟡 Medium

| # | Task | Detail | File |
|---|------|--------|------|
| 13-1 | Compare mode UI | Checkbox "Bandingkan" di pool selection → pilih 2-3 pool → tampilkan side-by-side result. | `public/js/app.js`, `public/css/beginner.css` |
| 13-2 | Compare API endpoint | `GET /api/compare?token=SOL&pools=addr1,addr2,addr3` → return array of decisions. | `src/web.ts` |
| 13-3 | Decision log persistent | `src/lib/decision-log.ts` — append JSONL ke `data/decisions.jsonl`. Setiap run: `{timestamp, token, pool, action, confidence, agentSignals}`. | `src/lib/decision-log.ts` (baru), `src/orchestrator.ts` |
| 13-4 | History view: filter & search | Filter by token, action, date range. Sort by timestamp. | `public/js/app.js` |
| 13-5 | Accuracy tracking | Hitung: dari N keputusan BUY, berapa yang harga naik dalam 24h/7d? (perlu price follow-up). | `src/lib/decision-log.ts` (stretch goal) |

**Verifikasi:**
- Bisa pilih 2 pool → side-by-side comparison
- `decisions.jsonl` bertambah setiap run
- History bisa filter by token/action
- Accuracy tracking (stretch) — bisa di-skip

---

## Sprint 14 — Risk & Education Integration

**Goal:** Alex paham risiko DLMM, bukan cuma "BUY karena app bilang BUY"
**Effort:** ~1 hari | **Impact:** 🟡 Medium

| # | Task | Detail | File |
|---|------|--------|------|
| 14-1 | IL risk calculator | Estimasi IL berdasarkan harga entry vs range. Formula: IL = 2*sqrt(price_ratio)/(1+price_ratio) - 1. | `src/lib/risk.ts` (baru) |
| 14-2 | Risk badge di result | Di result card: "Risiko IL: Rendah/Sedang/Tinggi" berdasarkan bin step + volatilitas. | `public/js/app.js` |
| 14-3 | Disclaimer modal | First-visit disclaimer: "Ini decision support, bukan financial advice. DYOR." + checkbox "Saya mengerti". | `public/js/app.js`, `public/index.html` |
| 14-4 | Edukasi link dari result | Di setiap result: "Pelajari lebih lanjut →" link ke section Edukasi yang relevan (bin step → section 06, risk → section 08). | `public/js/app.js` |

**Verifikasi:**
- IL risk badge muncul di result
- Disclaimer modal muncul sekali (first visit)
- Link edukasi mengarah ke section yang tepat

---

## Ringkasan

| Sprint | Focus | Effort | Impact | Tasks |
|--------|-------|--------|--------|-------|
| **9** | Quick Wins (UI) | ~1 hari | 🔴 High | 5 |
| **10** | Action Layer | ~2 hari | 🔴 High | 5 |
| **11** | Narrative Data Quality | ~2 hari | 🔴 High | 5 |
| **12** | Dip Catcher Price Data | ~2 hari | 🟡 Medium | 5 |
| **13** | Compare & Memory | ~2 hari | 🟡 Medium | 5 |
| **14** | Risk & Education | ~1 hari | 🟡 Medium | 4 |
| | **Total** | **~10 hari** | | **29 tasks** |

**Estimasi skor kesesuaian setelah semua sprint: 8/10**

---

## Dependencies

```
Sprint 9  ──────┐
                 ├──→ Sprint 10 (butuh UI foundation dari 9)
Sprint 11 ──────┤
                 ├──→ Sprint 12 (Dip Catcher butuh pattern dari 11)
Sprint 13 ──────┘
                 └──→ Sprint 14 (risk calc butuh data dari 12)
```

Sprint 9 bisa mulai langsung. Sprint 11 bisa paralel dengan 10. Sprint 12 butuh 11 selesai. Sprint 13 bisa paralel dengan 12. Sprint 14 terakhir (depends on semua).

---

*Dibuat: 2026-07-03 · Based on persona gap analysis vs PERSONA.md*
