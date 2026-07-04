/* ========================================
   Pi Multi-Agent Meteora DLMM — App
   ======================================== */

const VALID_ACTIONS = new Set(["BUY", "SELL", "HOLD", "WAIT", "AVOID"]);
const ACTION_MAP = {
  BUY: { text: "BELI", class: "buy", icon: "🟢", prefix: "▲" },
  SELL: { text: "JUAL", class: "sell", icon: "🔴", prefix: "▼" },
  HOLD: { text: "TAHAN", class: "hold", icon: "🟡", prefix: "◆" },
  WAIT: { text: "TUNGGU", class: "wait", icon: "⚪", prefix: "◷" },
  AVOID: { text: "HINDARI", class: "wait", icon: "🟠", prefix: "✕" },
};

const $ = (s, ctx = document) => ctx.querySelector(s);
const $$ = (s, ctx = document) => [...ctx.querySelectorAll(s)];

let currentView = "decision";
let currentToken = "";

// 9-4: History → localStorage (max 50, persistent)
const HISTORY_KEY = "pi-agents-history";
const HISTORY_MAX = 50;

function getHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
  } catch { return []; }
}

function addHistory(decision) {
  const history = getHistory();
  history.unshift({
    token: currentToken,
    pool: decision.poolData?.pairLabel || "",
    action: decision.action,
    confidence: decision.confidence,
    timestamp: decision.timestamp || new Date().toISOString(),
    poolData: decision.poolData,
  });
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, HISTORY_MAX)));
}

function clearHistory() {
  localStorage.removeItem(HISTORY_KEY);
  showError("Riwayat dihapus");
}

// ========================================
// View Switcher
// ========================================

function switchView(viewName) {
  $$(".view").forEach((v) => v.classList.remove("active"));
  const target = $(`#view-${viewName}`);
  if (target) {
    target.classList.add("active");
    currentView = viewName;
  }
  $$(".nav-link").forEach((btn) => {
    const isActive = btn.dataset.view === viewName;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-current", isActive ? "page" : "false");
  });
  history.replaceState(null, "", `#${viewName}`);
  closeMobileNav();
  if (viewName === "edu") renderEduView();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function closeMobileNav() {
  const navLinks = $("#navLinks");
  const navToggle = $("#navToggle");
  if (navLinks) navLinks.classList.remove("open");
  if (navToggle) {
    navToggle.classList.remove("open");
    navToggle.setAttribute("aria-expanded", "false");
  }
}

$$("[data-view]").forEach((btn) => {
  btn.addEventListener("click", () => switchView(btn.dataset.view));
});

const navToggle = $("#navToggle");
if (navToggle) {
  navToggle.addEventListener("click", () => {
    const navLinks = $("#navLinks");
    const isOpen = navLinks.classList.toggle("open");
    navToggle.classList.toggle("open", isOpen);
    navToggle.setAttribute("aria-expanded", String(isOpen));
  });
}

window.addEventListener("popstate", () => {
  const hash = location.hash.replace("#", "");
  const view = hash && $(`#view-${hash}`) ? hash : "decision";
  switchView(view);
});

(function initView() {
  const hash = location.hash.replace("#", "");
  const view = hash && $(`#view-${hash}`) ? hash : "decision";
  if (view !== "decision") {
    $$(".view").forEach((v) => v.classList.remove("active"));
    $(`#view-${view}`)?.classList.add("active");
    currentView = view;
    $$(".nav-link").forEach((btn) => {
      const isActive = btn.dataset.view === view;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-current", isActive ? "page" : "false");
    });
  }
})();

// ========================================
// Helpers
// ========================================

function escapeHtml(v) {
  return String(v).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}

function setText(el, v) {
  el.textContent = v == null ? "" : String(v);
}

function clearChildren(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
}

function formatNumber(num) {
  if (num >= 1_000_000) return (num / 1_000_000).toFixed(1) + "M";
  if (num >= 1_000) return (num / 1_000).toFixed(1) + "k";
  return String(Math.round(num));
}

function renderMarkdown(text) {
  if (!text) return document.createDocumentFragment();
  const lines = String(text).split("\n");
  const fragment = document.createDocumentFragment();
  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) { i++; continue; }
    if (/^#{1,3}\s/.test(line)) {
      const level = line.match(/^#+/)[0].length;
      const h = document.createElement(`h${Math.min(level + 2, 6)}`);
      h.className = "md-heading";
      h.innerHTML = escapeHtml(line.replace(/^#+\s*/, ""));
      fragment.appendChild(h);
      i++; continue;
    }
    if (/^[-*]\s/.test(line)) {
      const ul = document.createElement("ul");
      ul.className = "md-list";
      while (i < lines.length && /^[-*]\s/.test(lines[i].trim())) {
        const li = document.createElement("li");
        li.innerHTML = renderInline(lines[i].trim().replace(/^[-*]\s*/, ""));
        ul.appendChild(li); i++;
      }
      fragment.appendChild(ul); continue;
    }
    if (/^\d+[.)]\s/.test(line)) {
      const ol = document.createElement("ol");
      ol.className = "md-list";
      while (i < lines.length && /^\d+[.)]\s/.test(lines[i].trim())) {
        const li = document.createElement("li");
        li.innerHTML = renderInline(lines[i].trim().replace(/^\d+[.)]\s*/, ""));
        ol.appendChild(li); i++;
      }
      fragment.appendChild(ol); continue;
    }
    const p = document.createElement("p");
    p.className = "md-para";
    const paraLines = [];
    while (i < lines.length && lines[i].trim() !== "") {
      paraLines.push(lines[i].trim()); i++;
    }
    p.innerHTML = renderInline(paraLines.join(" "));
    fragment.appendChild(p);
  }
  return fragment;
}

function renderInline(text) {
  let result = escapeHtml(text);
  result = result.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  result = result.replace(/`(.+?)`/g, "<code>$1</code>");
  return result;
}

// ========================================
// Toast
// ========================================

let toastTimer = null;
function showError(msg) {
  const el = $("#errorToast");
  const text = el.querySelector(".toast-text");
  if (text) setText(text, msg);
  el.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("visible"), 5000);
}
function hideError() {
  $("#errorToast").classList.remove("visible");
  clearTimeout(toastTimer);
}

// ========================================
// Beginner Flow — Step 1: Input Token
// ========================================

const beginnerElements = {
  step1: $("#step1"),
  step2: $("#step2"),
  step3: $("#step3"),
  tokenInput: $("#beginnerTokenInput"),
  searchBtn: $("#beginnerSearchBtn"),
  loading1: $("#beginnerLoading1"),
  selectedToken: $("#beginnerSelectedToken"),
  poolList: $("#beginnerPoolList"),
  backBtn: $("#beginnerBackToStep1"),
  analysisResult: $("#beginnerAnalysisResult"),
  analyzeAnotherBtn: $("#beginnerAnalyzeAnother"),
  dryRun: $("#beginnerDryRun"),
};

function showBeginnerStep(step) {
  $$(".beginner-step").forEach((s) => s.classList.remove("active"));
  $(`#step${step}`)?.classList.add("active");
}

if (beginnerElements.searchBtn) {
  beginnerElements.searchBtn.addEventListener("click", searchPools);
  beginnerElements.tokenInput?.addEventListener("keypress", (e) => {
    if (e.key === "Enter") searchPools();
  });
}

$$(".beginner-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    beginnerElements.tokenInput.value = chip.dataset.token;
    searchPools();
  });
});

async function searchPools() {
  const token = beginnerElements.tokenInput.value.trim().toUpperCase();
  if (!token) { showError("Masukkan token terlebih dahulu"); return; }

  currentToken = token;
  beginnerElements.loading1.classList.remove("hidden");
  beginnerElements.searchBtn.disabled = true;

  try {
    const res = await fetch(`/api/pools?token=${token}`);
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    if (!data.pools?.length) { showError(`Tidak ditemukan pool untuk ${token}`); return; }
    displayPools(data.pools);
    showBeginnerStep(2);
  } catch (err) {
    showError(err.message);
  } finally {
    beginnerElements.loading1.classList.add("hidden");
    beginnerElements.searchBtn.disabled = false;
  }
}

// ========================================
// Beginner Flow — Step 2: Pilih Pool
// ========================================

// Compare mode state
let compareMode = false;
let selectedPools = [];

function displayPools(pools) {
  beginnerElements.selectedToken.textContent = currentToken;
  clearChildren(beginnerElements.poolList);
  const ranks = ["🥇", "🥈", "🥉"];
  selectedPools = [];
  compareMode = false;

  // Compare toggle + button
  const compareBar = document.createElement("div");
  compareBar.className = "compare-bar";
  compareBar.innerHTML = `
    <label class="toggle-label">
      <input type="checkbox" id="compareToggle">
      <span class="toggle-switch"></span>
      <span class="toggle-text">Mode Bandingkan <span class="toggle-hint">(pilih 2-3 pool)</span></span>
    </label>
    <button id="compareBtn" class="btn btn-primary compare-btn hidden">🔍 Bandingkan</button>`;
  beginnerElements.poolList.appendChild(compareBar);

  const compareToggle = compareBar.querySelector("#compareToggle");
  const compareBtn = compareBar.querySelector("#compareBtn");

  compareToggle.addEventListener("change", () => {
    compareMode = compareToggle.checked;
    selectedPools = [];
    $$(".pool-compare-cb").forEach((cb) => { cb.checked = false; });
    compareBtn.classList.toggle("hidden", !compareMode);
    $$(".pool-compare-cb").forEach((cb) => cb.classList.toggle("hidden", !compareMode));
  });

  compareBtn.addEventListener("click", () => {
    if (selectedPools.length < 2) { showError("Pilih minimal 2 pool untuk dibandingkan"); return; }
    comparePools(selectedPools);
  });

  pools.forEach((pool, i) => {
    const card = document.createElement("div");
    card.className = "pool-card" + (i === 0 ? " recommended" : "");
    const sc = pool.score >= 70 ? "high" : pool.score >= 40 ? "medium" : "low";
    const priceChange = pool.priceChange24h;
    const pcClass = priceChange > 0 ? "up" : priceChange < 0 ? "down" : "";
    const pcIcon = priceChange > 0 ? "🟢" : priceChange < 0 ? "🔴" : "⚪";
    const pcText = priceChange ? `${pcIcon} 24h: ${priceChange > 0 ? "+" : ""}${priceChange.toFixed(1)}%` : "";
    card.innerHTML = `
      <input type="checkbox" class="pool-compare-cb hidden" data-idx="${i}">
      <div class="pool-rank">${ranks[i] || "🏅"}</div>
      <div class="pool-info">
        <h3>${escapeHtml(pool.pairLabel)}</h3>
        <div class="pool-stats">
          <span>💰 Uang: $${formatNumber(pool.liquidity)}</span>
          <span>📊 Vol: $${formatNumber(pool.volume24h)}/hari</span>
          ${pcText ? `<span class="pool-price-change ${pcClass}">${pcText}</span>` : ""}
        </div>
        <div class="pool-score"><span class="score-badge ${sc}">Skor: ${pool.score}</span></div>
      </div>
      <button class="btn-select">Pilih →</button>`;

    const cb = card.querySelector(".pool-compare-cb");
    cb.addEventListener("change", () => {
      if (cb.checked) {
        if (selectedPools.length >= 3) { cb.checked = false; showError("Maksimal 3 pool"); return; }
        selectedPools.push(pool);
      } else {
        selectedPools = selectedPools.filter((p) => p.address !== pool.address);
      }
      compareBtn.disabled = selectedPools.length < 2;
    });

    card.querySelector(".btn-select").addEventListener("click", () => analyzePool(pool));
    beginnerElements.poolList.appendChild(card);
  });
}

if (beginnerElements.backBtn) {
  beginnerElements.backBtn.addEventListener("click", () => showBeginnerStep(1));
}

// 13-1: Compare pools side-by-side
async function comparePools(pools) {
  showBeginnerStep(3);
  const dryRun = beginnerElements.dryRun?.checked ?? true;
  const addresses = pools.map((p) => p.address).join(",");

  beginnerElements.analysisResult.innerHTML =
    `<div class="beginner-loading"><div class="spinner"></div><p>Membandingkan ${pools.length} pool...</p>${dryRun ? '<span class="sim-badge">⚡ Mode Simulasi</span>' : '<span class="sim-badge live">🔴 Mode Live</span>'}</div>`;

  try {
    const res = await fetch(`/api/compare?token=${encodeURIComponent(currentToken)}&pools=${encodeURIComponent(addresses)}&dry_run=${dryRun}`);
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    displayCompareResults(data.results, pools);
  } catch (err) {
    beginnerElements.analysisResult.innerHTML =
      `<div class="beginner-loading"><p style="color:var(--red)">Error: ${err.message}</p></div>`;
  }
}

function displayCompareResults(results, pools) {
  const cards = results.map((decision, i) => {
    if (decision.error) {
      return `<div class="compare-card">
        <h3>${escapeHtml(pools[i]?.pairLabel || "Pool " + (i + 1))}</h3>
        <p style="color:var(--red)">Error: ${escapeHtml(decision.error)}</p>
      </div>`;
    }
    const action = ACTION_MAP[decision.action] || ACTION_MAP.WAIT;
    const confidence = Math.round((decision.confidence || 0) * 100);
    const confClass = confidence >= 70 ? "high" : confidence >= 40 ? "medium" : "low";
    const confColor = confClass === "high" ? "var(--green)" : confClass === "medium" ? "var(--yellow)" : "var(--red)";
    const pool = decision.poolData || {};
    return `
      <div class="compare-card">
        <div class="compare-card-header">
          <h3>${escapeHtml(pool.pairLabel || pools[i]?.pairLabel || "Pool " + (i + 1))}</h3>
          <div class="recommendation-badge ${action.class}">${action.prefix} ${action.text}</div>
        </div>
        <div class="confidence-bar"><div class="confidence-fill" style="width:${confidence}%;background:${confColor}"></div></div>
        <div class="confidence-legend">
          <span class="confidence-text">${confidence}%</span>
          <span class="confidence-badge ${confClass}">${confidence >= 70 ? "Yakin" : confidence >= 40 ? "Cukup" : "Ragu"}</span>
        </div>
        <table class="metrics-table">
          <tr><td>Uang:</td><td>$${formatNumber(pool.liquidity || 0)}</td></tr>
          <tr><td>Volume:</td><td>$${formatNumber(pool.volume24h || 0)}/hari</td></tr>
          <tr><td>Fee:</td><td>${(pool.feeTvlRatio || 0).toFixed(2)}%</td></tr>
          <tr><td>Skor:</td><td>${pool.score || 0}/100</td></tr>
        </table>
        <div class="compare-reasons">
          <h4>Alasan:</h4>
          <ul>${(decision.recommendations || []).slice(0, 2).map((r) => `<li>${escapeHtml(r)}</li>`).join("")}</ul>
        </div>
      </div>`;
  }).join("");

  // Find best pool
  const validResults = results.filter((r) => !r.error);
  const bestIdx = results.findIndex((r) => !r.error && r.action === validResults.reduce((best, cur) => (cur.confidence > best.confidence ? cur : best), validResults[0])?.action && r.confidence === Math.max(...validResults.map((v) => v.confidence)));

  beginnerElements.analysisResult.innerHTML = `
    <div class="compare-header">
      <h2>📊 Perbandingan Pool — ${escapeHtml(currentToken)}</h2>
      <p class="subtitle">${results.length} pool dianalisis</p>
    </div>
    <div class="compare-grid">${cards}</div>
    <div class="beginner-action-buttons">
      <button id="beginnerAnalyzeAnother" class="btn btn-primary" onclick="(function(){showBeginnerStep(1)})();">Analisis Pool Lain</button>
    </div>`;
}

// ========================================
// Beginner Flow — Step 3: Hasil Analisis
// ========================================

async function analyzePool(pool) {
  showBeginnerStep(3);
  const dryRun = beginnerElements.dryRun.checked;
  beginnerElements.analysisResult.innerHTML =
    `<div class="beginner-loading"><div class="spinner"></div><p>Menganalisis pool...</p>${dryRun ? '<span class="sim-badge">⚡ Mode Simulasi</span>' : '<span class="sim-badge live">🔴 Mode Live</span>'}</div>`;

  try {
    // Gunakan pool address (base58) — lebih reliable dari pairLabel yang mungkin berisi "/"
    const poolId = pool.address || encodeURIComponent(pool.pairLabel.replace(/\//g, "-"));
    const res = await fetch(`/api/decision?token=${currentToken}&pool=${poolId}&dry_run=${dryRun}`);
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    displayBeginnerResult(data);
  } catch (err) {
    beginnerElements.analysisResult.innerHTML =
      `<div class="beginner-loading"><p style="color:var(--red)">Error: ${err.message}</p></div>`;
  }
}

// Last decision for export
let lastDecision = null;

function displayBeginnerResult(decision) {
  lastDecision = decision;
  const action = ACTION_MAP[decision.action] || ACTION_MAP.WAIT;
  const confidence = Math.round((decision.confidence || 0) * 100);
  const reasons = extractReasons(decision.reasoning);
  const advice = decision.recommendations?.slice(0, 3) || ["Cek kembali sebelum trading"];

  // 9-1: Confidence legend
  let confLevel, confClass;
  if (confidence >= 70) { confLevel = "Sangat yakin"; confClass = "high"; }
  else if (confidence >= 40) { confLevel = "Cukup yakin"; confClass = "medium"; }
  else { confLevel = "Ragu-ragu"; confClass = "low"; }

  // Dynamic confidence bar color
  const confColor = confClass === "high" ? "var(--green)" : confClass === "medium" ? "var(--yellow)" : "var(--red)";

  // 10-3: Liquidity shape suggestion based on bin step
  const binStep = decision.poolData?.binStep || 0;
  let shapeTip, shapeName;
  if (binStep > 0 && binStep < 10) { shapeName = "Curve"; shapeTip = "Cocok untuk stable pair — likuiditas terkonsentrasi di tengah range."; }
  else if (binStep >= 50) { shapeName = "Bid-Ask"; shapeTip = "Cocok untuk volatile pair — likuiditas di edges range."; }
  else if (binStep >= 10) { shapeName = "Spot"; shapeTip = "Distribusi merata — seimbang antara fee capture dan risiko."; }
  else { shapeName = "—"; shapeTip = "Data bin step tidak tersedia."; }

  // 10-4: Position sizing tip based on confidence
  let sizeTip;
  if (confidence >= 70) sizeTip = "Bisa mulai 5-10% dari portfolio. Tetap diversifikasi.";
  else if (confidence >= 40) sizeTip = "Mulai moderat, 3-5% dari portfolio. Jangan all-in.";
  else sizeTip = "Mulai kecil, 1-2% dari portfolio. Confidence masih rendah — hati-hati.";

  // 10-2: Meteora deep link
  const poolAddr = decision.poolData?.address || "";
  const meteoraLink = poolAddr && poolAddr !== "dry-run-pool"
    ? `https://app.meteora.ag/dlmm/${poolAddr}`
    : "https://app.meteora.ag";

  beginnerElements.analysisResult.innerHTML = `
    <div class="result-header">
      <h2>${escapeHtml(decision.poolData?.pairLabel || currentToken)}</h2>
      <div class="recommendation-badge ${action.class}">${action.prefix} ${action.text}</div>
    </div>
    <div class="confidence-section">
      <div class="confidence-bar"><div class="confidence-fill" style="width:${confidence}%;background:${confColor}"></div></div>
      <div class="confidence-legend">
        <span class="confidence-text">Kepercayaan: ${confidence}%</span>
        <span class="confidence-badge ${confClass}">${confLevel}</span>
      </div>
      <div class="confidence-scale">
        <span class="scale-label low">0% Ragu</span>
        <span class="scale-label medium">40%</span>
        <span class="scale-label high">70% Yakin</span>
        <span class="scale-label high">100%</span>
      </div>
    </div>
    <div class="why-section">
      <h3>💡 Kenapa pool ini ${action.text === "BELI" ? "bagus" : "perlu diperhatikan"}?</h3>
      <ul class="reasons-list">${reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}</ul>
    </div>
    <div class="advice-section">
      <h3>📝 Saran:</h3>
      <ul class="advice-list">${advice.map((a) => `<li>${escapeHtml(a)}</li>`).join("")}</ul>
    </div>
    <div class="action-plan">
      <h3>📋 Langkah Selanjutnya:</h3>
      <ol class="action-steps">
        <li>
          <span class="step-num">1</span>
          <div class="step-content">
            <strong>Buka Meteora DLMM</strong>
            <a href="${meteoraLink}" target="_blank" rel="noopener" class="meteora-link">${meteoraLink} ↗</a>
          </div>
        </li>
        <li>
          <span class="step-num">2</span>
          <div class="step-content">
            <strong>Pilih Liquidity Shape: ${escapeHtml(shapeName)}</strong>
            <span class="step-detail">${escapeHtml(shapeTip)}</span>
          </div>
        </li>
        <li>
          <span class="step-num">3</span>
          <div class="step-content">
            <strong>Position Sizing</strong>
            <span class="step-detail">${escapeHtml(sizeTip)}</span>
          </div>
        </li>
      </ol>
    </div>
    <div id="tokenInfoCard" class="token-info-card"></div>
    <div class="details-toggle"><button class="btn-link" onclick="toggleBeginnerDetails()">[Lihat detail ▼]</button></div>
    <div class="details-section hidden" id="beginnerDetails">
      <h3>📊 Data Lengkap:</h3>
      <table class="metrics-table">
        <tr><td>Uang di pool:</td><td>$${formatNumber(decision.poolData?.liquidity || 0)}</td></tr>
        <tr><td>Volume/hari:</td><td>$${formatNumber(decision.poolData?.volume24h || 0)}</td></tr>
        <tr><td>Fee:</td><td>${(decision.poolData?.feeTvlRatio || 0).toFixed(2)}%</td></tr>
        <tr><td>Bin step:</td><td>${binStep} bps</td></tr>
        <tr><td>Skor kualitas:</td><td>${decision.poolData?.score || 0}/100</td></tr>
      </table>
    </div>
    <div class="risk-warning">
      <span class="risk-icon">⚠️</span>
      <div class="risk-text">
        <strong>Peringatan Risiko:</strong> Trading DLMM memiliki risiko <em>impermanent loss</em>. Harga bisa keluar dari range dan posisi berhenti menghasilkan fee. Mulai dari jumlah kecil yang siap Anda tanggung risikonya. Ini adalah <em>decision support</em>, bukan nasihat keuangan. Selalu DYOR (Do Your Own Research).
      </div>
    </div>`;

  // Save to history
  addHistory(decision);
  renderHistory();

  // 11-5: Async fetch token info
  fetchAndDisplayTokenInfo(decision);
}

window.toggleBeginnerDetails = function () {
  $("#beginnerDetails")?.classList.toggle("hidden");
};

// 11-5: Token info fetch & display
async function fetchAndDisplayTokenInfo(decision) {
  const card = $("#tokenInfoCard");
  if (!card) return;
  const mint = decision.poolData?.baseTokenMint;
  if (!mint) { card.style.display = "none"; return; }

  card.innerHTML = `<div class="token-info-loading"><div class="spinner small"></div><span>Memuat info token...</span></div>`;

  try {
    const res = await fetch(`/api/token-info?mint=${encodeURIComponent(mint)}`);
    const data = await res.json();
    if (!data.found) { card.style.display = "none"; return; }

    const vol = data.daily_volume ? `$${formatNumber(data.daily_volume)}` : "—";
    const priceStr = data.price ? `$${Number(data.price).toFixed(6)}` : "—";
    const age = data.created_at ? formatAge(data.created_at) : "—";
    const freeze = data.freeze_authority ? "⚠️ Ada" : "✅ Tidak ada";
    const mintAuth = data.mint_authority ? "⚠️ Ada" : "✅ Tidak ada";

    card.innerHTML = `
      <h3>🪙 Info Token: ${escapeHtml(data.symbol || currentToken)}</h3>
      <div class="token-info-grid">
        <div class="token-info-item">
          <span class="token-info-label">Nama</span>
          <span class="token-info-value">${escapeHtml(data.name || "—")}</span>
        </div>
        <div class="token-info-item">
          <span class="token-info-label">Harga</span>
          <span class="token-info-value price">${priceStr}</span>
        </div>
        <div class="token-info-item">
          <span class="token-info-label">Volume 24h</span>
          <span class="token-info-value">${vol}</span>
        </div>
        <div class="token-info-item">
          <span class="token-info-label">Usia Token</span>
          <span class="token-info-value">${age}</span>
        </div>
        <div class="token-info-item">
          <span class="token-info-label">Freeze Authority</span>
          <span class="token-info-value">${freeze}</span>
        </div>
        <div class="token-info-item">
          <span class="token-info-label">Mint Authority</span>
          <span class="token-info-value">${mintAuth}</span>
        </div>
      </div>`;
  } catch {
    card.style.display = "none";
  }
}

function formatAge(dateStr) {
  try {
    const created = new Date(dateStr);
    const now = new Date();
    const days = Math.floor((now - created) / (1000 * 60 * 60 * 24));
    if (days < 1) return "< 1 hari";
    if (days < 30) return `${days} hari`;
    if (days < 365) return `${Math.floor(days / 30)} bulan`;
    return `${Math.floor(days / 365)} tahun`;
  } catch { return "—"; }
}

function extractReasons(reasoning) {
  if (!reasoning) return ["Pool ini memenuhi kriteria kualitas"];
  const reasons = [];
  const lower = reasoning.toLowerCase();
  if (lower.includes("liquidity") || lower.includes("tvl") || lower.includes("uang"))
    reasons.push("Liquidity besar (aman untuk trading)");
  if (lower.includes("volume")) reasons.push("Volume aktif (pool ramai digunakan)");
  if (lower.includes("fee")) reasons.push("Fee kompetitif (biaya rendah)");
  if (lower.includes("community") || lower.includes("narrative") || lower.includes("naratif"))
    reasons.push("Komunitas aktif");
  if (lower.includes("bin step") || lower.includes("stabil")) reasons.push("Bin step stabil");
  if (reasons.length === 0) {
    reasons.push("Pool ini memenuhi kriteria kualitas");
    reasons.push("Data menunjukkan potensi yang baik");
  }
  return reasons;
}

if (beginnerElements.analyzeAnotherBtn) {
  beginnerElements.analyzeAnotherBtn.addEventListener("click", () => {
    beginnerElements.tokenInput.value = "";
    showBeginnerStep(1);
  });
}

// 9-5: Export decision JSON
const exportBtn = $("#beginnerExportBtn");
if (exportBtn) {
  exportBtn.addEventListener("click", () => {
    if (!lastDecision) { showError("Belum ada hasil untuk diunduh"); return; }
    const blob = new Blob([JSON.stringify(lastDecision, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pi-agents-${currentToken}-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });
}

// 13-4: History view with filter & search
function renderHistory(filter = "", search = "") {
  const list = $("#historyList");
  if (!list) return;
  const history = getHistory();
  const searchLower = search.toLowerCase();

  const filtered = history.filter((h) => {
    if (filter && h.action !== filter) return false;
    if (searchLower && !h.token.toLowerCase().includes(searchLower) && !(h.pool || "").toLowerCase().includes(searchLower)) return false;
    return true;
  });

  clearChildren(list);

  if (filtered.length === 0) {
    list.innerHTML = `<p class="history-empty">Belum ada riwayat analisis.</p>`;
    return;
  }

  filtered.forEach((h) => {
    const action = ACTION_MAP[h.action] || ACTION_MAP.WAIT;
    const conf = Math.round((h.confidence || 0) * 100);
    const time = h.timestamp ? new Date(h.timestamp).toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
    const item = document.createElement("div");
    item.className = "history-item";
    item.innerHTML = `
      <span class="history-action ${action.class}">${action.prefix} ${action.text}</span>
      <span class="history-token">${escapeHtml(h.token)}</span>
      <span class="history-pool">${escapeHtml(h.pool || "—")}</span>
      <span class="history-conf">${conf}%</span>
      <span class="history-time">${time}</span>`;
    list.appendChild(item);
  });
}

// Init history controls
const historySearch = $("#historySearch");
const historyFilter = $("#historyFilter");
const historyClear = $("#historyClear");

if (historySearch) {
  historySearch.addEventListener("input", () => renderHistory(historyFilter?.value || "", historySearch.value));
}
if (historyFilter) {
  historyFilter.addEventListener("change", () => renderHistory(historyFilter.value, historySearch?.value || ""));
}
if (historyClear) {
  historyClear.addEventListener("click", () => {
    if (confirm("Hapus semua riwayat?")) {
      clearHistory();
      renderHistory();
    }
  });
}

// Render history on load
renderHistory();

// ========================================
// Keyboard Shortcuts
// ========================================

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { hideError(); closeMobileNav(); }
  if (!["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) {
    if (e.key === "1") switchView("decision");
    if (e.key === "2") switchView("edu");
    if (e.key === "3") switchView("about");
  }
});

// ========================================
// Nav scroll shadow
// ========================================

window.addEventListener("scroll", () => {
  const nav = $(".nav-bar");
  if (nav) nav.classList.toggle("scrolled", window.scrollY > 10);
}, { passive: true });

// ========================================
// Edukasi View
// ========================================

const EDU_SECTIONS = [
  { id: "dlmm-intro", num: "01", icon: "🔮", title: "Apa itu Meteora DLMM?",
    content: "DLMM (Dynamic Liquidity Market Maker) adalah produk concentrated liquidity berperforma tinggi dari Meteora di Solana. Tidak seperti traditional AMM yang menyebarkan likuiditas ke seluruh harga, DLMM mengorganisasi likuiditas ke **discrete price bins**.\n\n### Konsep Inti\n\n- **Price Bins** — Setiap pool terdiri dari banyak bin. Setiap bin = satu titik harga tetap.\n- **Active Bin** — Bin yang menampung harga pasar saat ini.\n- **Bin Step** — Selisih harga antar bin (bps). Max 400 bps.\n- **Concentrated Liquidity** — LP menempatkan likuiditas di range harga tertentu." },
  { id: "dlmm-features", num: "02", icon: "⚡", title: "Fitur Utama DLMM",
    content: "- **Capital Efficiency** — Concentrate likuiditas → setiap dollar support lebih banyak volume\n- **Zero-Slippage Bins** — Trade dalam bin = harga tetap\n- **Dynamic Fees** — Fee naik saat volatilitas tinggi\n- **Flexible Liquidity Shapes** — Spot, Curve, Bid-Ask\n- **Pool Function Modes** — Liquidity Mining ATAU Limit Order\n- **Single-Sided Deposits** — Deposit hanya base ATAU quote token" },
  { id: "liquidity-shapes", num: "03", icon: "📐", title: "Liquidity Shapes",
    content: "### Spot (Uniform)\nDistribusi merata across selected bins.\n\n### Curve (Concentrated)\nDistribusi terkonsentrasi di tengah range.\n\n### Bid-Ask (Inverse Curve)\nLebih banyak likuiditas di edges range. Cocok untuk volatile markets." },
  { id: "dynamic-fees", num: "04", icon: "💰", title: "Dynamic Fees",
    content: "1. **Base Fee** — minimum trading fee per swap\n2. **Variable Fee** — naik saat volatilitas meningkat\n3. **Volatility Measurement** — decay seiring waktu\n\n**Penting saat launch:** DLMM bisa raise fees saat volatile periods." },
  { id: "pool-modes", num: "05", icon: "⚙️", title: "Pool Function Modes",
    content: "### Liquidity Mining\nDistribute reward ke eligible active liquidity.\n\n### Limit Order\nUser place bid/ask liquidity di selected bins.\n\n> Pool lama: mode ditentukan oleh apakah reward info sudah di-init." },
  { id: "bin-step", num: "06", icon: "📏", title: "Memilih Bin Step",
    content: "### Bin Step Kecil (<10 bps)\nCocok untuk stable pairs.\n\n### Bin Step Besar (>50 bps)\nCocok untuk volatile pairs.\n\n- Lower fee → attract lebih banyak volume\n- Higher fee → earn lebih per unit volume" },
  { id: "use-cases", num: "07", icon: "🎯", title: "Use Cases",
    content: "- **Stable pairs** — Small bin step + Curve\n- **Volatile pairs** — Large bin step + Bid-Ask\n- **DCA into token** — Single-sided quote + Bid-Ask\n- **DCA out of token** — Single-sided base + liquidity di atas\n- **Token launches** — Wide range + dynamic fees" },
  { id: "risk-il", num: "08", icon: "⚠️", title: "Risk & Impermanent Loss",
    content: "**Penting:** DLMM tidak menghilangkan impermanent loss.\n\n- Harga keluar range → position berhenti generate fees\n- Rebalance diperlukan saat market berubah\n- Out-of-range risk makin tinggi untuk range makin ketat" },
  { id: "lp-army", num: "09", icon: "🎖️", title: "LP Army (lparmy.com)",
    content: "Komunitas Liquidity Provider terbesar di crypto.\n\n- Active Members: **22.000+**\n- Academy Graduates: **18.500+**\n- Fees Generated: **$1.6B+**\n- Strategy Library: **366 strategi**" },
  { id: "academy", num: "10", icon: "🎓", title: "LP Army Academy",
    content: "### Path Belajar\n- **Basics** (5 lessons) — DeFi foundation\n- **Fundamentals** (8 lessons) — DLMM mechanics\n- **Practical** (11 lessons) — LP safety, strategies, PnL" },
  { id: "strategies", num: "11", icon: "📊", title: "Strategy Library",
    content: "### Kategori Strategi\n- **DLMM Standard** — Curve, Bid-Ask, Spot\n- **Bear Market** — Accumulation, SOL stacking\n- **Limit Orders** — On-chain DCA\n- **Ape In** — Fast entry new tokens\n- **Fibonacci** — Range selection pakai fibonacci" },
  { id: "tools-eco", num: "12", icon: "🛠️", title: "Tools & Ekosistem",
    content: "### Tools\n- MetEngine, Decoder Farmer, Rocket Scan, Fabriq\n- DLMM Profit, UltraLP, Liquid Nova\n- CLOBr, Tokleo, DAMMIT, DLMM Alert\n\n### Meteora Ecosystem\n- DLMM, DAMM v1/v2, DBC, Alpha Vault, Zap" },
  { id: "relevance", num: "13", icon: "🔗", title: "Relevansi dengan Pi Agents",
    content: "- Pool discovery → **Scout**\n- Bin step, fee/TVL → **Analyst**\n- Token narrative → **Narrative Desk**\n- Pullback entry → **Dip Catcher**\n- Aggregate sinyal → **Manager**" },
];

let eduRendered = false;
function renderEduView() {
  if (eduRendered) return;
  eduRendered = true;
  const tocLinks = $("#tocLinks");
  const eduContent = $("#eduContent");
  const tocCount = $("#tocCount");
  if (!tocLinks || !eduContent) return;

  EDU_SECTIONS.forEach((s) => {
    const link = document.createElement("a");
    link.href = `#${s.id}`;
    link.className = "toc-link";
    link.dataset.section = s.id;
    link.innerHTML = `<span class="toc-link-icon">${s.icon}</span><span class="toc-link-text">${s.title}</span>`;
    link.addEventListener("click", (e) => {
      e.preventDefault();
      document.getElementById(s.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
      history.replaceState(null, "", `#edu-${s.id}`);
    });
    tocLinks.appendChild(link);
  });
  if (tocCount) tocCount.textContent = `${EDU_SECTIONS.length} topik`;

  EDU_SECTIONS.forEach((s) => {
    const section = document.createElement("div");
    section.id = s.id;
    section.className = "edu-section";
    section.dataset.searchText = `${s.title} ${s.content}`.toLowerCase();
    const header = document.createElement("div");
    header.className = "edu-section-header";
    header.innerHTML = `<span class="edu-section-num">${s.num}</span><span class="edu-section-icon">${s.icon}</span><span class="edu-section-title">${escapeHtml(s.title)}</span>`;
    section.appendChild(header);
    const body = document.createElement("div");
    body.className = "edu-section-body";
    body.appendChild(renderMarkdown(s.content));
    section.appendChild(body);
    eduContent.appendChild(section);
  });

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        $$(".toc-link").forEach((l) => l.classList.toggle("active", l.dataset.section === entry.target.id));
      }
    });
  }, { rootMargin: "-80px 0px -60% 0px", threshold: 0 });
  $$(".edu-section").forEach((s) => observer.observe(s));

  const searchInput = $("#eduSearch");
  const noResults = $("#eduNoResults");
  if (searchInput) {
    searchInput.addEventListener("input", () => {
      const q = searchInput.value.toLowerCase().trim();
      let visible = 0;
      $$(".edu-section").forEach((s) => {
        const match = !q || s.dataset.searchText.includes(q);
        s.style.display = match ? "" : "none";
        if (match) visible++;
      });
      $$(".toc-link").forEach((l) => {
        l.style.display = (!q || l.textContent.toLowerCase().includes(q)) ? "" : "none";
      });
      if (noResults) noResults.style.display = visible === 0 ? "" : "none";
    });
  }
  const tocToggle = $("#tocToggle");
  const eduToc = $("#eduToc");
  if (tocToggle && eduToc) tocToggle.addEventListener("click", () => eduToc.classList.toggle("collapsed"));
}

const backTopBtn = $("#eduBackTop");
if (backTopBtn) {
  window.addEventListener("scroll", () => {
    backTopBtn.classList.toggle("visible", window.scrollY > 300 && currentView === "edu");
  }, { passive: true });
  backTopBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
}

// ========================================
// Service Worker
// ========================================

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

// Init
showBeginnerStep(1);
