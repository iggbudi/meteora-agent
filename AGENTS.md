# AGENTS.md — Instruksi untuk AI Agent

Panduan ini berlaku untuk semua AI agent yang bekerja di repo `pi-meteora-agents`.

---

## Proyek

**pi-meteora-agents** — lapisan keputusan trading multi-agent untuk pool Meteora DLMM di Solana. Output: `BUY | SELL | HOLD | WAIT | AVOID`. Bukan bot eksekusi.

Dokumentasi lengkap ada di [`wiki.md`](wiki.md).

---

## Aturan Menyimpan ke `wiki.md`

Saat user meminta menyimpan ringkasan sesi ke `wiki.md`, **WAJIB** mengikuti aturan berikut:

### 1. Append-only — jangan hapus isi lama

- **Tambahkan** entri baru di **paling bawah** file.
- **Jangan** menghapus, menimpa, atau mengganti isi wiki sebelumnya.
- **Jangan** merapikan ulang section lama kecuali user secara eksplisit meminta reorganisasi.

### 2. Timestamp wajib

Setiap entri sesi baru **harus** menyertakan timestamp ISO 8601:

```markdown
**Timestamp:** 2026-07-02T04:00:00Z
```

Gunakan waktu UTC. Jika tidak yakin, gunakan tanggal sesi dari konteks percakapan.

### 3. Format entri sesi baru

Tambahkan section bernomor berurutan di bagian bawah (sebelum tabel sesi):

```markdown
---

## N. Sesi X — Judul Singkat ✅

**Timestamp:** YYYY-MM-DDTHH:MM:SSZ

### Konteks
...

### Perubahan / Diagnosa / Solusi
...

### Verifikasi (jika ada)
...
```

### 4. Update tabel sesi

Setelah menambah section, **tambahkan baris baru** di tabel sesi di paling bawah — jangan hapus baris lama:

```markdown
| Sesi | Tanggal | Fokus |
|------|---------|-------|
| ...  | ...     | ...   |
| X    | YYYY-MM-DD | Ringkasan singkat |
```

### 5. Update header (opsional)

Boleh memperbarui baris `**Sesi terakhir:**` dan `**Ringkasan percakapan:**` di header wiki, **tanpa** menghapus section lain.

---

## Prinsip Umum

- Jalankan perintah sendiri — jangan hanya memberi instruksi ke user.
- Perubahan kode fokus pada task yang diminta; hindari refactor tidak perlu.
- Setelah perubahan signifikan: `npm run typecheck` dan `npm test`.
- Baca `wiki.md` terlebih dahulu untuk konteks historis sebelum mengubah codebase.

---

## Entry Points

| Perintah | Fungsi |
|----------|--------|
| `npm start -- --dry-run --token SOL --pool SOL-USDC` | CLI dry-run |
| `npm run web` | Web UI di `http://127.0.0.1:8081` |
| `npm test` | Unit + integration tests |
| `npm run typecheck` | TypeScript check |

---

## File Penting

| File | Peran |
|------|-------|
| `src/orchestrator.ts` | Pipeline multi-agent |
| `src/tools/dexscreener.ts` | Pool discovery (Meteora + Dexscreener) |
| `src/dry-run.ts` | Simulasi tanpa LLM |
| `public/js/app.js` | Web UI + SSE |
| `wiki.md` | Dokumentasi sesi (append-only) |