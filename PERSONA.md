# Persona & Pain Points — Target Segmen 2

**Segmen:** DeFi Trader Solana — semi-otomatis, pakai rekomendasi sebagai decision support sebelum eksekusi manual.

---

## Persona: "Alex"

| Atribut | Detail |
|---------|--------|
| **Nama** | Alex |
| **Usia** | 25–35 |
| **Pekerjaan** | Trader part-time / Full-time DeFi enthusiast |
| **Pengalaman Kripto** | 1–3 tahun, paham AMM, sudah pernah jadi LP |
| **Portfolio** | $5k–$50k di Solana ecosystem |
| **Platform Favorit** | Meteora DLMM, Jupiter, Dexscreener, Birdeye |
| **Tools Harian** | Dexscreener (screening), Jupiter (swap), Meteora (LP), Phantom wallet |
| **Frekuensi Trading** | 3–10x screening per hari, 1–3x entry/exit per minggu |
| **Literasi Teknis** | Bisa baca chart, paham fee/TVL, bin step, impermanent loss. **Tidak bisa coding.** |
| **Akses** | Laptop (utama) + HP (monitoring). Browser-focused. |

---

## Behavioral Traits

- **Data-driven tapi overwhelmed** — buka 4–5 tab (Dexscreener, Meteora, Jupiter, Telegram, Twitter) buat 1 keputusan
- **Pernah rugi karena FOMO entry** — masuk pool hype, ternyata TVL tipis & volume aneh
- **Pernah kelewatan exit timing** — gak sempat monitor 24/7, harga balik & profit lenyap
- **Trust issue sama sinyal** — udah coba berbagai signal bot, kebanyakan noise/gak konsisten
- **Pengen framework konsisten** — bukan feeling, tapi aturan yang sama tiap kali screening
- **Prioritas keamanan** — gak mau konek wallet ke tool random. "Rekomendasi doang, saya execute manual."

---

## Goals

| Goal | Prioritas |
|------|-----------|
| Tahu pool DLMM mana yang layak di-entry dalam <1 menit | 🔴 **High** |
| Punya alasan objektif kenapa BUY / AVOID — bukan feeling | 🔴 **High** |
| Gak perlu buka 5 tab untuk 1 keputusan | 🟡 Medium |
| Deteksi kapan harga pullback siap entry tanpa stare chart 24/7 | 🟡 Medium |
| Belajar parameter pool (fee/TVL, bin step) dari rekomendasi yang dikasih | 🟢 Low |

---

## Pain Points

### 1. Overload Screening — 100+ pool, mana yang layak?
- Meteora punya puluhan pool DLMM aktif
- Cek TVL, volume 24h, fee/TVL ratio, bin step satu-satu di Dexscreener = **manual & capek**
- Akhirnya cuma lihat volume gede doang → masuk pool hype → IS loss
- **→ App:** Scout + Analyst auto-filter & compute metrik. Screening → ranking → top pools.

### 2. Keputusan Inkonsisten — beda hari beda feeling
- Hari ini "TVL 100k cukup", besok "harus 500k"
- Gak ada aturan tetap → keputusan emosional
- **→ App:** `aggregateSignals()` — aturan deterministik. BUY kalau ≥2 agent setuju & gak ada AVOID. Konsisten.

### 3. Timing Entry Sulit — kapan pullback selesai?
- Mau beli pas harga turun tapi takut "falling knife"
- Pantau chart 24/7 gak realistis buat part-time trader
- **→ App:** Dip Catcher agent khusus deteksi pullback entry

### 4. Noise Narasi & Sentimen — hype vs substance?
- Telegram/Discord/X: mana yang signal, mana yang shill?
- Sulit bedain token punya fundamental vs sekadar hype
- **→ App:** Narrative Desk kasih reasoning terstruktur (token utility, komunitas, timing market)

### 5. Informasi Tercecer — 5+ tab untuk 1 keputusan
- Harga di Jupiter, pool data di Dexscreener, narasi di Twitter
- Rentan salah baca / kelewatan
- **→ App:** One-shot decision: input `token` + `pool` → dapet lengkap (scout → analyst → narrative → dip → final)

### 6. Gak Ada Safety Net — AVOID baru sadar setelah loss
- Pool kelihatan okay dari TVL, tapi fee/TVL jelek → masuk → impermanent loss
- **→ App:** AVOID gate: kalau confidence > 0.7, langsung veto. Gak peduli sinyal lain.

### 7. Cold Start — malas screening karena ribet
- Buka Dexscreener + filter + baca satu-satu = 5–10 menit
- Kalo lagi sibuk, skip screening → entry asal
- **→ App:** Dry-run (2.5 detik) + live run. Bisa sambil ngopi.

### 8. Gak Bisa Simulasi — risiko real money tiap execute
- Mau coba strategi baru tapi gak berani direct entry
- **→ App:** Dry-run = simulasi keputusan tanpa on-chain risk

---

## Jobs To Be Done (JTBD)

| Situasi | Job | Solusi App |
|---------|-----|------------|
| "Lagi santai, pengen cek pool apa aja yang bagus hari ini" | Screening cepat tanpa ribet | Scout → ranking pool by score |
| "Nemuin pool menarik di Twitter, tapi ragu" | Validasi objektif sebelum entry | Full pipeline → BUY/AVOID recommendation |
| "Portfolio lagi merah, apa harus cut loss?" | Second opinion untuk exit decision | Dip Catcher + Manager → SELL/HOLD signal |
| "Baru pertama denger token ini, apa legit?" | Cek fundamental token + narasi | Narrative Desk + Analyst metrics |
| "Udah 2 minggu gak screening, mulai dari mana?" | Onboarding ulang tanpa baca ulang semua | Dry-run cepat, langsung liat hasil |

---

## Anti-Persona (Bukan Target)

| Siapa | Kenapa bukan target |
|-------|---------------------|
| **Trader institusional / hedge fund** | Butuh eksekusi on-chain, API rate tinggi, dedicated infra |
| **Pemula total (new to DeFi)** | Belum paham DLMM, bin step, IL — edukasi dulu via `edukasi.md` |
| **Bot operator 24/7** | Cari bot eksekusi otomatis (Meridian), bukan decision layer |
| **Developer yang mau fork** | Butuh source code & docs dev, bukan output trading |

---

## Metrik Sukses untuk Segmen Ini

| Metrik | Arti |
|--------|------|
| **Waktu screening → keputusan** | Target: <1 menit dari input token ke output rekomendasi |
| **Consistency rate** | Apakah keputusan trader konsisten dengan aturan app? |
| **Repeat usage** | Balik lagi besok untuk screening pool lain |
| **Trust score** | Seberapa sering trader *percaya* rekomendasi dan execute manual |

---

*Dibuat: 2026-07-03 · Untuk target segmen 2: DeFi Trader Solana (semi-otomatis, decision support).*
