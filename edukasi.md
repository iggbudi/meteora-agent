# Edukasi — Meteora DLMM & LP Army

Dokumentasi edukasi tentang **Meteora DLMM** dan komunitas **LP Army** (lparmy.com).
Dikumpulkan dari docs.meteora.ag dan lparmy.com.

**Timestamp:** 2026-07-02T06:00:00Z

---

## 1. Apa itu Meteora DLMM?

**DLMM (Dynamic Liquidity Market Maker)** adalah produk concentrated liquidity berperforma tinggi dari Meteora di Solana. Tidak seperti traditional AMM yang menyebarkan likuiditas ke seluruh harga, DLMM mengorganisasi likuiditas ke **discrete price bins** — setiap bin merepresentasikan satu titik harga untuk token pair.

### Konsep Inti

| Konsep | Penjelasan |
|--------|------------|
| **Price Bins** | Setiap pool terdiri dari banyak bin yang berdampingan. Setiap bin = satu titik harga tetap. Trader berdagang di active bin dengan zero slippage. |
| **Active Bin** | Bin yang menampung harga pasar saat ini. Ketika likuiditas di active bin habis, pool berpindah ke bin berikutnya. |
| **Bin Step** | Selisih harga antara bin tetangga. Dalam basis points (bps). Max 400 bps. Kecil = ladder ketat (stable pairs), besar = wide jumps (volatile). |
| **Bin Array** | Bin dikelompokkan dalam array berisi 70 bin. PositionV2 bisa mengalokasikan hingga 1.400 bin. |
| **Concentrated Liquidity** | LP menempatkan likuiditas di range harga tertentu, bukan seluruh curve → lebih capital efficient. |

### Kenapa DLMM Ada?

> Liquidity paling berharga di mana trading benar-benar terjadi. Di banyak AMM, likuiditas besar duduk jauh dari harga saat ini dan jarang menghasilkan fee. DLMM memecahkan masalah ini dengan membiarkan LP menempatkan likuiditas di specific price bins.

### Program On-Chain

- **Program ID (mainnet & devnet):** `LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo`
- **Program name:** `lb_clmm`
- **Source:** Tidak open-sourced. Public integration pakai IDL, TypeScript SDK, on-chain data, dan Data API.

---

## 2. Fitur Utama DLMM

| Fitur | Detail |
|-------|--------|
| **Capital Efficiency** | Concentrate likuiditas di harga yang paling mungkin trading → setiap dollar support lebih banyak volume |
| **Zero-Slippage Bins** | Trade dalam bin = harga tetap. Harga berubah hanya saat active bin habis |
| **Dynamic Fees** | Fee naik saat volatilitas tinggi, turun saat market calm → LP price risk lebih cerdas |
| **Flexible Liquidity Shapes** | Spot, Curve, Bid-Ask — pilih sesuai market view |
| **Pool Function Modes** | Liquidity Mining (reward distribution) ATAU Limit Order (on-chain buy/sell) — tidak keduanya |
| **Single-Sided Deposits** | Deposit hanya base ATAU quote token |
| **Launch Pool Ready** | Pool untuk bootstrapping liquidity dengan configurable ranges & activation controls |
| **Token 2022 Support** | Mendukung SPL Token 2022, transfer hooks, metadata extensions |
| **Dynamic Positions** | PositionV2 bisa resize hingga 1.400 bin, track fees, rewards, operators |

---

## 3. Liquidity Shapes (Bentuk Likuiditas)

### Spot (Uniform)
Distribusi merata across selected bins. Paling straightforward. Cocok untuk broad exposure tanpa over-concentrating.

### Curve (Concentrated)
Distribusi terkonsentrasi di tengah range. Dirancang untuk fee capture lebih tinggi saat harga stays near current market.

### Bid-Ask (Inverse Curve)
Distribusi dengan lebih banyak likuiditas di edges range. Cocok untuk volatile markets dan DCA-style strategies.

### Perbandingan Strategy

| Strategy | Best For | Strength | Watch Out |
|----------|----------|----------|-----------|
| **Curve** | Stable pairs, pegged assets, calm markets | High capital efficiency (more liquidity near active price) | Higher out-of-range risk jika harga menjauh |
| **Bid-Ask** | Volatile markets, DCA entries/exits | Liquidity di mana price swings terjadi | Lebih advanced; mungkin duduk jauh dari active price |
| **Spot-Concentrated** | Tight stablecoin strategies (1-3 bin) | Maximum concentration around active price | Highest out-of-range risk; butuh monitoring ketat |
| **Spot-Spread** | Moderate daily movement (20-30 bin) | Balance fee capture + breathing room | Bisa out-of-range saat strong trends |
| **Spot-Wide** | Resilient range, less rebalancing (≈50 bin) | Durable coverage across price movement | Lower fee capture per dollar |

---

## 4. Dynamic Fees

DLMM fees beradaptasi dengan kondisi market:

1. **Base Fee** — minimum trading fee yang dikenakan per swap
2. **Variable Fee** — naik saat volatilitas meningkat (swap cross banyak bin atau terjadi berurutan), turun saat activity melambat
3. **Volatility Measurement** — decay seiring waktu → fee kembali normal

> **Penting saat launch:** DLMM bisa raise fees saat volatile periods → LP capture lebih banyak value saat trading demand tinggi.

---

## 5. Pool Function Modes

| Mode | Aktifkan | Program Behavior |
|------|----------|------------------|
| **Liquidity Mining** | Reward mints, fund rewards, distribute ke eligible active liquidity | Support reward accounting, TIDAK support limit order |
| **Limit Order** | User place bid/ask liquidity di selected bins | Support limit order liquidity, TIDAK support liquidity mining |

> Pool lama: mode ditentukan oleh apakah reward info sudah di-init. Jika tidak → limit order mode.

---

## 6. Memilih Bin Step

| Bin Step | Karakteristik | Cocok Untuk |
|----------|---------------|-------------|
| **Kecil** (<10 bps) | Tight price ladder, more continuous trading | Stable pairs, highly liquid markets |
| **Besar** (>50 bps) | Wide range, fewer bins | Volatile pairs, harga bisa bergerak cepat |

**Bin Step & Fee:**
- Lower base fee → attract lebih banyak volume
- Higher base fee → earn lebih per unit volume
- Smaller bin step → tighter, more active markets
- Larger bin step → wider, volatile markets

---

## 7. Use Cases

| Use Case | Strategi |
|----------|----------|
| **Stable pairs** | Small bin step + Curve atau Spot-Concentrated. High efficiency, monitor saat peg melemah. |
| **Volatile pairs** | Large bin step atau wide Spot range. Bid-Ask untuk capture movement ke edges. |
| **DCA into a token** | Single-sided quote token + Bid-Ask di bawah current price. Harga turun → quote convert ke base. |
| **DCA out of a token** | Single-sided base token + liquidity di atas current price. Harga naik → base convert ke quote. |
| **Token launches** | Wide range untuk price discovery + dynamic fees untuk capture high demand periods. |

---

## 8. Risk & Impermanent Loss

> **Penting:** DLMM strategies bisa meningkatkan capital efficiency, TAPI tidak menghilangkan impermanent loss atau out-of-range risk.

- Jika harga bergerak keluar dari range → position **berhenti menghasilkan trading fees**
- Rebalance diperlukan ketika market conditions berubah
- Out-of-range risk makin tinggi untuk range yang makin ketat

---

## 9. LP Army (lparmy.com)

### Tentang

**LP Army** adalah komunitas Liquidity Provider terbesar di crypto, berpusat di sekitar Meteora DLMM.

| Stat | Angka |
|------|-------|
| Active Members | 22.000+ |
| Academy Graduates | 18.500+ |
| Fees Generated | $1.6B+ |
| Strategy Library | 366 strategi |
| Contributors | 111 |

### Links

- **Website:** https://www.lparmy.com
- **Discord:** https://discord.gg/lparmy
- **Academy:** https://www.lparmy.com/academy
- **Strategy Library:** https://www.lparmy.com/strategies
- **Twitter/X:** @met_lparmy

### Komunitas Regional

| Komunitas | Regional |
|-----------|----------|
| Meteora IDN | Indonesia 🇮🇩 |
| Meteora PH | Philippines 🇵🇭 |
| Meteora Naija | Nigeria 🇳🇬 |
| Meteora MY | Malaysia 🇲🇾 |
| Meteora ES | Spanish-speaking 🇪🇸 |
| Meteora FR | French-speaking 🇫🇷 |
| Meteora CIS | CIS region |

---

## 10. LP Army Academy — Kurikulum

### Path Belajar

| Level | Fokus | Durasi | Konten |
|-------|-------|--------|--------|
| **Basics** (5 lessons) | DeFi foundation — coins vs tokens, exchanges, swaps, AMM/CLMM/DLMM, key terms | 30 menit | 15 quiz questions |
| **Fundamentals** (8 lessons) | DLMM mechanics, DAMM v1/v2, impermanent loss, methods of profit, DLMM playground | 1-2 jam | 23 quiz questions |
| **Practical** (11 lessons) | LP safety, chart tools, DLMM strategies, finding opportunities, managing positions, PnL cards | 2-3 jam | 27 quiz questions |

### Topik Praktis

| Topik | Detail |
|-------|--------|
| **LP Safety** | Verifikasi token safety, hindari scam |
| **Price Charts & Tools** | Charting tools, analytics, market structure |
| **DLMM Strategies** | Advanced strategies untuk maximum returns |
| **Finding Opportunities** | Identifikasi & evaluasi profitable LP opportunities |
| **Managing Positions & Fees** | Position management & fee optimization |
| **Practical DLMM** | Rent, pool selection, range width |
| **Monitoring Portfolio** | Track seluruh LP portfolio & individual positions |
| **PnL Cards** | Create professional PnL cards |

### Graduation

1. Complete courses self-paced
2. Complete ≥80% quizzes di Practical
3. Pass graduation task → earn LP Army Private role
4. Open first position
5. Start earning

---

## 11. Strategy Library — Strategi Populer

### Kategori Strategi

| Kategori | Contoh Strategi |
|----------|-----------------|
| **DLMM Standard** | Curve, Bid-Ask, Spot variations |
| **Bear Market** | Accumulation strategy, SOL stacking, capital preservation |
| **Limit Orders** | On-chain DCA, automated buy/sell ranges |
| **Ape In** | Fast entry untuk new low MC tokens |
| **Fibonacci** | Range selection pakai fibonacci levels |
| **Risk Management** | Multi-risk approach: market, inventory, IL, volatility, execution |

### Contoh Strategi dari Komunitas

#### 1. Bear Market Survival (bengsharksol)
> Treat LP sebagai bisnis, bukan trading. Sistem > emosi. Capital preservation first, yield second.

#### 2. Deep Winter Stacking (MichaelZogot)
> DCA into SOL via SOL-USDC DLMM fees. Use volatility downtrend untuk lower cost basis hampir nol.

#### 3. Bid-Ask Bounce Play (MichaelZogot)
> Classic Bid-Ask untuk daily flow + token-sided bounce play untuk potential 100%+ di right chart.

#### 4. Fibonacci DLMM (Jajajakbtc)
> Pakai fibonacci levels untuk tentukan range entry/exit. 10 SOL → 60+ SOL profits across 4 wallets.

#### 5. Lazy LP Bear Market (bengsharksol)
> Stay calm saat SOL drop. Sistem LP otomatis generate yield regardless of market direction.

#### 6. Ape In Strategy (HeavyMetalCook)
> New low MC token pumping → Ape In untuk buy + enter 50/50 position dalam 1 click. Entry criteria: 10k+ volume on 1m, strong 5m vol.

---

## 12. Tools & Ekosistem

### Tools dari Komunitas

| Tool | Fungsi |
|------|--------|
| **MetEngine** | Create & manage DLMM/DAMM positions instantly |
| **Decoder Farmer** | Automated DLMM farmer, social trading via Discord |
| **Rocket Scan** | Discover early opportunities & capture maximum fees |
| **Fabriq** | Intelligent trading platform untuk DeFi users |
| **Metlex** | DLMM trading support tool |
| **DLMM Profit** | PnL analysis — find out how much you're printing |
| **UltraLP** | Real-time analytics & PnL — The LP Copilot |
| **Liquid Nova** | Custom auto strategies + real-time monitoring |
| **UnifAI Network** | AI native infrastructure untuk automate strategy execution |
| **Meteorology** | AI assistant yang explain tentang LP |
| **CLOBr** | Support & resistance levels untuk any token |
| **Tokleo** | Real-time analytics untuk Meteora pools |
| **DAMMIT** | Monitor pool health, execute maintenance, coordinate capital |
| **DLMM Alert** | Real-time alerts & PnL for DLMM positions |

### Meteora Ecosystem

| Produk | Fungsi |
|--------|--------|
| **DLMM** | Concentrated liquidity (yang kita pakai di pi-meteora-agents) |
| **DAMM v1** | Dynamic AMM (legacy) |
| **DAMM v2** | Configurable constant-product pools |
| **DBC** | Dynamic Bonding Curve (token launches) |
| **Alpha Vault** | Pre-launch quote deposits |
| **Stake2Earn** | Stake project tokens → earn fees |
| **Zap** | Zap-in/zap-out for DAMM v2 & DLMM positions |
| **Dynamic Vault** | Single-asset vault (legacy) |

---

## 13. Relevansi dengan pi-meteora-agents

### Mapping Konsep DLMM ke Agent Kita

| Konsep DLMM | Agent yang Menangani |
|-------------|---------------------|
| Pool discovery & TVL/volume | **Scout** |
| Bin step, fee/TVL ratio, bin analysis | **Analyst** |
| Token narrative, community sentiment | **Narrative Desk** |
| Pullback entry, dip detection | **Dip Catcher** |
| Aggregate semua sinyal | **Manager** |

### Insight untuk Improvement

| Insight | Potensi Adopsi |
|---------|----------------|
| **Dynamic Fees** — fee naik saat volatile | Scout bisa track fee volatility sebagai signal |
| **Liquidity Shapes** — Curve/Bid-Ask/Spot | Analyst bisa rekomendasikan strategy berdasarkan shape |
| **Bin Step selection** — kecil vs besar | Analyst bisa evaluate apakah bin step cocok untuk market condition |
| **Out-of-range risk** | Dip Catcher bisa warning jika position sudah out of range |
| **Strategy Library** — 366 strategies dari komunitas | Potensi untuk training data atau rule-based recommendation |
| **LP Army tools** — MetEngine, UltraLP, Rocket Scan | Beberapa tool bisa diintegrasikan sebagai data source |

---

## Referensi

| Sumber | URL |
|--------|-----|
| Meteora Docs | https://docs.meteora.ag |
| DLMM Developer Guide | https://docs.meteora.ag/developer-guides/dlmm/index |
| What is DLMM | https://docs.meteora.ag/core-products/dlmm/what-is-dlmm |
| DLMM Strategies | https://docs.meteora.ag/core-products/dlmm/strategies-and-use-cases |
| DLMM Formulas | https://docs.meteora.ag/core-products/dlmm/formulas |
| DLMM Data API | https://docs.meteora.ag/developer-guides/dlmm/api-reference/overview |
| DLMM TS SDK | https://docs.meteora.ag/developer-guides/dlmm/typescript-sdk/getting-started |
| LP Army | https://www.lparmy.com |
| LP Army Academy | https://www.lparmy.com/academy |
| LP Army Strategies | https://www.lparmy.com/strategies |
| LP Army Discord | https://discord.gg/lparmy |
| DLMM SDK (GitHub) | https://github.com/MeteoraAg/dlmm-sdk |
