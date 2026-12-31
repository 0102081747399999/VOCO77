// VOCO ERP — Executive Dashboard Page Controller (index.html)
import { mountLayout, escapeHtml, showToast, getTodayISO, buildWhatsAppHref, openAdminAuthModal } from "./layout.js";
import {
  subscribe,
  store,
  recordMaterialMovement,
  submitB2BOrder,
  submitCustomerReview,
  deleteCustomerReview
} from "./firebase-service.js";

let searchQuery = "";
let selectedRating = 5;

mountLayout({
  activePage: "dashboard",
  pageTitle: "لوحة التحكم الرئيسية",
  showHeroBanner: true,
  onSearch: (q) => {
    searchQuery = q.toLowerCase();
    renderDashboard(window.__vocoLatestState);
  }
});

function computeRawTotalTons(rawMaterials) {
  return rawMaterials.reduce((sum, m) => {
    const val = Number(m.qty) || 0;
    return sum + (m.unit === "طن" ? val : val / 1000);
  }, 0);
}

let chartMode = "both";
let activeChartDayIdx = 5;
let chartEventsBound = false;

function buildSmoothPath(points) {
  if (!points.length) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? i : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function buildAreaPath(points, baselineY) {
  if (!points.length) return "";
  const line = buildSmoothPath(points);
  const last = points[points.length - 1];
  const first = points[0];
  return `${line} L ${last.x.toFixed(1)} ${baselineY.toFixed(1)} L ${first.x.toFixed(1)} ${baselineY.toFixed(1)} Z`;
}

function bindChartInteractionsOnce() {
  if (chartEventsBound) return;
  chartEventsBound = true;

  const switcher = document.getElementById("chartModeSwitch");
  switcher?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-chart-mode]");
    if (!btn) return;
    chartMode = btn.getAttribute("data-chart-mode") || "both";
    switcher.querySelectorAll("[data-chart-mode]").forEach((b) => {
      const isActive = b === btn;
      b.classList.toggle("active", isActive);
      b.setAttribute("aria-selected", String(isActive));
    });
    renderBarChart(window.__vocoLatestState?.ledger || store.ledger);
  });

  const svg = document.getElementById("weeklyComparisonSvg");
  const selectDay = (e) => {
    const hit = e.target.closest("[data-day-idx]");
    if (!hit) return;
    const idx = Number(hit.getAttribute("data-day-idx"));
    if (Number.isNaN(idx) || idx === activeChartDayIdx) return;
    activeChartDayIdx = idx;
    renderBarChart(window.__vocoLatestState?.ledger || store.ledger);
  };
  svg?.addEventListener("click", selectDay);
  svg?.addEventListener("pointerenter", selectDay, true);
}

function renderBarChart(ledger) {
  bindChartInteractionsOnce();

  const days = ["السبت", "الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];
  const baseIncoming = [12, 16, 11, 17, 14, 15.5, 13.2];
  const baseOutgoing = [3.6, 3.1, 3.9, 3.4, 4.25, 3.8, 3.3];

  const today = getTodayISO();
  let extraIn = 0;
  let extraOut = 0;
  ledger.forEach((e) => {
    if (e.date !== today) return;
    const n = Number(e.numericQty) || 0;
    if (e.cat === "خامات" && e.op === "وارد") extraIn += e.unit === "طن" ? n : n / 1000;
    else if (e.cat === "منتج تام" && e.op === "منصرف") extraOut += n / 1000;
  });
  baseIncoming[5] = Math.min(24, +(baseIncoming[5] + extraIn * 0.2).toFixed(1));
  baseOutgoing[5] = Math.min(6.5, +(baseOutgoing[5] + extraOut * 0.15).toFixed(2));

  // Update mini KPI pills
  const totalIn = baseIncoming.reduce((s, v) => s + v, 0);
  const totalOut = baseOutgoing.reduce((s, v) => s + v, 0);
  let peakIdx = 0;
  baseIncoming.forEach((v, i) => {
    if (v > baseIncoming[peakIdx]) peakIdx = i;
  });
  const inEl = document.getElementById("statWeekIn");
  const outEl = document.getElementById("statWeekOut");
  const peakEl = document.getElementById("statWeekPeak");
  if (inEl) inEl.textContent = `${totalIn.toFixed(1)} طن`;
  if (outEl) outEl.textContent = `${totalOut.toFixed(2)} ألف كرتونة`;
  if (peakEl) peakEl.textContent = `${days[peakIdx]} (${baseIncoming[peakIdx]} طن)`;

  const safeIdx = Math.max(0, Math.min(days.length - 1, activeChartDayIdx));
  const readoutEl = document.getElementById("weeklyChartReadout");
  if (readoutEl) {
    readoutEl.innerHTML = `
      <span class="readout-day">يوم ${days[safeIdx]}</span>
      <span class="readout-sep">•</span>
      <span class="readout-item blue"><i style="background:#2563EB;"></i>الوارد: <strong class="tabular-nums">${baseIncoming[safeIdx]}</strong> طن</span>
      <span class="readout-item red"><i style="background:#C8102E;"></i>المنصرف: <strong class="tabular-nums">${baseOutgoing[safeIdx]}</strong> ألف كرتونة</span>
    `;
  }

  const maxIn = 22;
  const maxOut = 5.6;
  const padLeft = 42;
  const padRight = 42;
  const chartTop = 30;
  const chartBottom = 200;
  const chartHeight = chartBottom - chartTop;
  const stepX = (680 - padLeft - padRight) / (days.length - 1);

  const inPts = baseIncoming.map((val, idx) => ({
    x: padLeft + idx * stepX,
    y: chartBottom - Math.max(12, (Math.min(maxIn, val) / maxIn) * chartHeight),
    val
  }));
  const outPts = baseOutgoing.map((val, idx) => ({
    x: padLeft + idx * stepX,
    y: chartBottom - Math.max(12, (Math.min(maxOut, val) / maxOut) * chartHeight),
    val
  }));

  const showIn = chartMode === "both" || chartMode === "in";
  const showOut = chartMode === "both" || chartMode === "out";
  const activeX = padLeft + safeIdx * stepX;

  const gridLines = [0.25, 0.5, 0.75, 1]
    .map((ratio) => {
      const y = chartBottom - ratio * chartHeight;
      return `<line x1="20" y1="${y.toFixed(1)}" x2="660" y2="${y.toFixed(1)}" stroke="rgba(15, 41, 74, 0.08)" stroke-dasharray="4 5" stroke-width="1"></line>`;
    })
    .join("");

  const dayLabelsAndHits = days
    .map((day, idx) => {
      const x = padLeft + idx * stepX;
      const isAct = idx === safeIdx;
      return `
        <g data-day-idx="${idx}" style="cursor: pointer;">
          <rect x="${(x - stepX / 2).toFixed(1)}" y="8" width="${stepX.toFixed(1)}" height="232" fill="transparent"></rect>
          <text x="${x.toFixed(1)}" y="228" text-anchor="middle" fill="${isAct ? "#0F294A" : "#64748B"}" font-size="${isAct ? "14" : "13"}" font-weight="${isAct ? "800" : "700"}" font-family="Cairo">${day}</text>
        </g>
      `;
    })
    .join("");

  const inNodes = showIn
    ? inPts
        .map((p, i) => {
          const isAct = i === safeIdx;
          return `
            <g>
              ${isAct ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="12" fill="rgba(37,99,235,0.18)"></circle>` : ""}
              <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${isAct ? "6.5" : "4.5"}" fill="#FFFFFF" stroke="#2563EB" stroke-width="${isAct ? "3.2" : "2.4"}"></circle>
              ${isAct ? `<text x="${p.x.toFixed(1)}" y="${(p.y - 14).toFixed(1)}" text-anchor="middle" fill="#1E3A8A" font-size="11.5" font-weight="800" font-family="Plus Jakarta Sans">${p.val} طن</text>` : ""}
            </g>
          `;
        })
        .join("")
    : "";

  const outNodes = showOut
    ? outPts
        .map((p, i) => {
          const isAct = i === safeIdx;
          return `
            <g>
              ${isAct ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="12" fill="rgba(200,16,46,0.16)"></circle>` : ""}
              <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${isAct ? "6.5" : "4.5"}" fill="#FFFFFF" stroke="#C8102E" stroke-width="${isAct ? "3.2" : "2.4"}"></circle>
              ${isAct && chartMode !== "both" ? `<text x="${p.x.toFixed(1)}" y="${(p.y - 14).toFixed(1)}" text-anchor="middle" fill="#B91C2E" font-size="11.5" font-weight="800" font-family="Plus Jakarta Sans">${p.val} ألف</text>` : ""}
            </g>
          `;
        })
        .join("")
    : "";

  const svg = document.getElementById("weeklyComparisonSvg");
  if (!svg) return;
  svg.innerHTML = `
    <defs>
      <linearGradient id="vocoAreaBlue" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="rgba(37, 99, 235, 0.30)"></stop>
        <stop offset="100%" stop-color="rgba(37, 99, 235, 0.01)"></stop>
      </linearGradient>
      <linearGradient id="vocoAreaRed" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="rgba(200, 16, 46, 0.26)"></stop>
        <stop offset="100%" stop-color="rgba(200, 16, 46, 0.01)"></stop>
      </linearGradient>
    </defs>
    ${gridLines}
    <line x1="20" y1="${chartBottom}" x2="660" y2="${chartBottom}" stroke="rgba(15, 41, 74, 0.16)" stroke-width="1.2"></line>
    <line x1="${activeX.toFixed(1)}" y1="${chartTop - 6}" x2="${activeX.toFixed(1)}" y2="${chartBottom}" stroke="rgba(29, 78, 216, 0.26)" stroke-dasharray="3 4" stroke-width="1.5"></line>
    ${showIn ? `<path d="${buildAreaPath(inPts, chartBottom)}" fill="url(#vocoAreaBlue)"></path>` : ""}
    ${showOut ? `<path d="${buildAreaPath(outPts, chartBottom)}" fill="url(#vocoAreaRed)"></path>` : ""}
    ${showIn ? `<path d="${buildSmoothPath(inPts)}" fill="none" stroke="#2563EB" stroke-width="3" stroke-linecap="round"></path>` : ""}
    ${showOut ? `<path d="${buildSmoothPath(outPts)}" fill="none" stroke="#C8102E" stroke-width="3" stroke-linecap="round"></path>` : ""}
    ${inNodes}
    ${outNodes}
    ${dayLabelsAndHits}
  `;
}

function renderDonutChart(waferProducts) {
  const totalDaily = waferProducts.reduce((s, p) => s + (Number(p.dailyProduction) || 0), 0) || 1;
  const palette = ["#5C2812", "#2563EB", "#C8102E"];

  const totalEl = document.getElementById("flavorTotalToday");
  if (totalEl) totalEl.textContent = totalDaily.toLocaleString("en-US");

  const segBar = document.getElementById("flavorSegmentedBar");
  if (segBar) {
    segBar.innerHTML = waferProducts
      .map((p, idx) => {
        const val = Number(p.dailyProduction) || 0;
        const pct = Math.max(4, Math.round((val / totalDaily) * 100));
        const col = palette[idx % palette.length];
        return `<span class="flavor-seg-piece" style="width:${pct}%; background: linear-gradient(90deg, ${col}, ${col}cc);" title="${escapeHtml(p.name)}: ${pct}%"></span>`;
      })
      .join("");
  }

  const listEl = document.getElementById("flavorCockpitList");
  if (listEl) {
    listEl.innerHTML = waferProducts
      .map((p, idx) => {
        const val = Number(p.dailyProduction) || 0;
        const pct = Math.round((val / totalDaily) * 100);
        const col = palette[idx % palette.length];
        return `
          <div class="flavor-row-card">
            <div class="flavor-row-top">
              <div class="flavor-row-identity">
                <img src="${escapeHtml(p.imgUrl)}" alt="${escapeHtml(p.name)}" class="flavor-row-thumb" loading="lazy">
                <div>
                  <strong class="flavor-row-name">${escapeHtml(p.name)}</strong>
                  <span class="flavor-row-meta"><span class="tabular-nums">${val.toLocaleString("en-US")}</span> كرتونة / يوم</span>
                </div>
              </div>
              <span class="flavor-row-pct tabular-nums" style="color:${col}; background:${col}18; border-color:${col}33;">${pct}%</span>
            </div>
            <div class="flavor-row-track">
              <div class="flavor-row-fill" style="width:${pct}%; background: linear-gradient(90deg, ${col}, ${col}bb);"></div>
            </div>
          </div>
        `;
      })
      .join("");
  }
}

function renderWaferMiniGallery(waferProducts) {
  const wrap = document.getElementById("dashboardWaferStrip");
  if (!wrap) return;
  wrap.innerHTML = waferProducts
    .map(
      (p) => `
      <a href="products.html" class="card wafer-mini-card" style="text-decoration: none; color: inherit; overflow: hidden; display: flex; flex-direction: column;">
        <div class="img-editable-wrap" style="height: 150px;">
          <img data-img-key="${escapeHtml(p.imgKey)}" src="${escapeHtml(p.imgUrl)}" alt="${escapeHtml(p.name)}" loading="lazy">
          <span class="badge badge-success card-status-badge">متاح ${Number(p.stock).toLocaleString("en-US")}</span>
        </div>
        <div style="padding: 12px 14px; display: flex; justify-content: space-between; align-items: center; gap: 8px;">
          <div>
            <strong style="font-size: 14.5px; display: block;">${escapeHtml(p.name)}</strong>
            <span style="font-size: 11.5px; color: var(--text-muted);">بسكوت ويفر غير محشي</span>
          </div>
          <span class="material-symbols-outlined" style="color: var(--voco-blue); font-size: 18px;" aria-hidden="true">arrow_back</span>
        </div>
      </a>
    `
    )
    .join("");
}

function renderReviews(reviews) {
  const listEl = document.getElementById("reviewsList");
  const avgEl = document.getElementById("reviewsAvgValue");
  const countEl = document.getElementById("reviewsCountLabel");
  if (!listEl) return;

  const avg = reviews.length
    ? (reviews.reduce((s, r) => s + (Number(r.rating) || 5), 0) / reviews.length).toFixed(1)
    : "5.0";
  if (avgEl) avgEl.textContent = avg;
  if (countEl) countEl.textContent = `${reviews.length} تقييم موثق`;

  if (reviews.length === 0) {
    listEl.innerHTML = `<div class="review-card" style="color: var(--text-muted);">كن أول من يشاركنا رأيه في منتجات VOCO.</div>`;
    return;
  }

  listEl.innerHTML = reviews
    .slice(0, 6)
    .map((r) => {
      const stars = "★".repeat(Number(r.rating) || 5) + "☆".repeat(Math.max(0, 5 - (Number(r.rating) || 5)));
      const initial = escapeHtml((r.name || "ع").replace(/^أ\.\s*/, "").trim().charAt(0) || "ع");
      return `
        <article class="review-card">
          <div>
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px;">
              <span style="color: #F59E0B; font-size: 15px; letter-spacing: 1px;" aria-label="تقييم ${r.rating} من 5">${stars}</span>
              <button type="button" class="modal-close-btn admin-only" data-del-review="${escapeHtml(r.id)}" title="حذف التقييم">
                <span class="material-symbols-outlined" style="font-size: 16px; color: var(--critical);" aria-hidden="true">delete</span>
              </button>
            </div>
            <p style="margin: 0; font-size: 13px; color: var(--charcoal); line-height: 1.55;">"${escapeHtml(r.comment)}"</p>
          </div>
          <div style="border-top: 1px solid var(--slate-border); padding-top: 9px; display: flex; justify-content: space-between; align-items: center; gap: 8px;">
            <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
              <span class="review-avatar" aria-hidden="true">${initial}</span>
              <div style="min-width: 0;">
                <strong style="display: block; font-size: 13px;">${escapeHtml(r.name)}</strong>
                <span style="font-size: 11.5px; color: var(--text-muted);">${escapeHtml(r.company)}</span>
              </div>
            </div>
            <span class="tabular-nums" style="font-size: 11px; color: var(--text-subtle); white-space: nowrap;">${escapeHtml(r.date)}</span>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderDashboard(state) {
  if (!state) return;
  window.__vocoLatestState = state;
  const { rawMaterials, waferProducts, orders, ledger, reviews, branding } = state;

  // KPIs
  const totalRawTons = computeRawTotalTons(rawMaterials);
  const lowCount = rawMaterials.filter((m) => Number(m.qty) <= Number(m.min)).length;
  document.getElementById("kpiTotalRaw").textContent = totalRawTons.toFixed(1);
  const rawBadge = document.getElementById("kpiRawBadge");
  if (rawBadge) {
    rawBadge.className = lowCount > 0 ? "badge badge-warning" : "badge badge-success";
    rawBadge.textContent = lowCount > 0 ? `${lowCount} أصناف منخفضة` : "مخزون آمن";
  }
  document.getElementById("kpiRawCount").textContent = `${rawMaterials.length} صنف نشط`;

  const today = getTodayISO();
  const incomingToday = ledger.filter((e) => e.cat === "خامات" && e.op === "وارد" && e.date === today);
  const incomingTons = incomingToday.reduce((sum, e) => {
    const n = Number(e.numericQty) || 0;
    return sum + (e.unit === "طن" ? n : n / 1000);
  }, 0);
  document.getElementById("kpiIncomingToday").textContent = (incomingTons || 8.4).toFixed(1);
  document.getElementById("kpiIncomingCount").textContent = incomingToday.length > 0 ? `+${incomingToday.length} شحنات` : "+1 شحنة";

  const totalDailyProd = waferProducts.reduce((s, p) => s + (Number(p.dailyProduction) || 0), 0);
  document.getElementById("kpiProductionToday").textContent = totalDailyProd.toLocaleString("en-US");

  const pendingOrders = orders.filter((o) => o.status !== "تم الشحن" && o.status !== "ملغي");
  const pendingCartons = pendingOrders.reduce((s, o) => s + (Number(o.qty) || 0), 0);
  document.getElementById("kpiPendingOrders").textContent = pendingOrders.length;
  document.getElementById("kpiPendingCartons").textContent = `${pendingCartons.toLocaleString("en-US")} كرتونة`;

  // Charts & Wafer Showcase
  renderBarChart(ledger);
  renderDonutChart(waferProducts);
  renderWaferMiniGallery(waferProducts);
  renderReviews(reviews || []);

  // Admin-only Quick Camera Vault on Dashboard (latest 4 captures)
  const camGrid = document.getElementById("dashCameraGrid");
  if (camGrid) {
    const camItems = (state.cameraLogs || []).slice(0, 4);
    camGrid.innerHTML = camItems.length
      ? camItems
          .map(
            (c) => `
            <article class="cam-vault-card">
              <button type="button" class="cam-vault-thumb" data-view-photo="1"
                data-photo-url="${escapeHtml(c.photoUrl)}"
                data-photo-title="${escapeHtml(c.title)}"
                data-photo-cat="${escapeHtml(c.categoryLabel)}"
                data-photo-plate="${escapeHtml(c.plateNumber || "")}"
                data-photo-qty="${escapeHtml(c.amountOrQty || "")}"
                data-photo-date="${escapeHtml(c.date || "")}"
                data-photo-time="${escapeHtml(c.timeLabel || "")}"
                data-photo-notes="${escapeHtml(c.notes || "")}">
                ${c.photoUrl ? `<img src="${escapeHtml(c.photoUrl)}" alt="${escapeHtml(c.title)}" loading="lazy">` : `<span class="material-symbols-outlined" style="font-size: 32px; color: #94A3B8;">image</span>`}
                <span class="badge badge-navy cam-cat-badge">${escapeHtml(c.categoryLabel)}</span>
              </button>
              <div class="cam-vault-body">
                <strong style="font-size: 13px; line-height: 1.35;">${escapeHtml(c.title)}</strong>
                ${c.plateNumber ? `<span class="plate-badge">🚛 ${escapeHtml(c.plateNumber)}</span>` : ""}
                <span class="tabular-nums" style="font-size: 11px; color: var(--text-subtle); margin-top: auto;">${escapeHtml(c.date)} • ${escapeHtml(c.timeLabel || "")}</span>
              </div>
            </article>
          `
          )
          .join("")
      : `<div style="grid-column: 1 / -1; text-align: center; padding: 20px; color: var(--text-muted);">لا توجد صور موثقة بعد — اضغط "تصوير واردات" لالتقاط أول صورة.</div>`;
  }

  // Live Website Orders Table on Dashboard
  const hoBody = document.getElementById("homeOrdersBody");
  if (hoBody) {
    const orderRows = (orders || []).slice(0, 5);
    hoBody.innerHTML = orderRows.length
      ? orderRows
          .map((o) => {
            const stCls =
              o.status === "تم الشحن"
                ? "badge-success"
                : o.status === "تصدير"
                ? "badge-navy"
                : "badge-warning";
            return `
              <tr>
                <td class="tabular-nums" data-label="رقم الطلب" style="font-weight: 700;">${escapeHtml(o.code)}</td>
                <td class="cell-full" data-label="العميل" style="font-weight: 800;">${escapeHtml(o.client)}</td>
                <td data-label="النكهة">${escapeHtml(o.flavor)}</td>
                <td class="tabular-nums" data-label="الكمية" style="font-weight: 700;">${Number(o.qty).toLocaleString("en-US")} كرتونة</td>
                <td data-label="الوجهة">${escapeHtml(o.dest)}</td>
                <td data-label="الحالة"><span class="badge ${stCls}">${escapeHtml(o.status)}</span></td>
              </tr>
            `;
          })
          .join("")
      : `<tr><td colspan="6" style="text-align: center; padding: 24px; color: var(--text-muted);">لا توجد طلبات مسجلة بعد.</td></tr>`;
  }

  // Support CTA sync
  const supMsg = document.getElementById("supportBannerGreeting");
  const supPhone = document.getElementById("supportBannerPhone");
  const supWaBtn = document.getElementById("supportBannerWaBtn");
  if (supMsg) supMsg.textContent = branding.supportGreeting;
  if (supPhone) supPhone.textContent = branding.supportPhoneDisplay;
  if (supWaBtn) supWaBtn.href = buildWhatsAppHref();

  // Recent Transactions Table
  const tbody = document.getElementById("recentLedgerBody");
  const rows = ledger
    .filter((r) => {
      if (!searchQuery) return true;
      return (
        String(r.item).toLowerCase().includes(searchQuery) ||
        String(r.partner).toLowerCase().includes(searchQuery) ||
        String(r.op).toLowerCase().includes(searchQuery)
      );
    })
    .slice(0, 6);

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 28px; color: var(--text-muted);">لا توجد حركات مطابقة للبحث.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows
    .map((r) => {
      const opBadge = r.op === "وارد" ? "badge-success" : "badge-warning";
      return `
        <tr>
          <td class="tabular-nums" data-label="التاريخ">${escapeHtml(r.date)}</td>
          <td data-label="نوع العملية"><span class="badge ${opBadge}">${escapeHtml(r.op)}</span></td>
          <td class="cell-full" data-label="اسم الصنف" style="font-weight: 800;">
            <span>${escapeHtml(r.item)}</span>
            ${
              r.photoUrl
                ? ` <button type="button" class="btn btn-outline btn-sm" style="padding: 2px 8px; font-size: 11px; margin-right: 4px;" data-view-photo="1" data-photo-url="${escapeHtml(r.photoUrl)}" data-photo-title="${escapeHtml(r.item)}" data-photo-cat="${escapeHtml(r.weight || r.cat)}" data-photo-plate="${escapeHtml(r.plateNumber || "")}" data-photo-qty="${escapeHtml(r.qty || "")}" data-photo-date="${escapeHtml(r.date || "")}">📷 عرض الصورة</button>`
                : ""
            }
          </td>
          <td class="tabular-nums" data-label="الكمية" style="font-weight: 700;">${escapeHtml(r.qty)}</td>
          <td data-label="وزن الوحدة" style="color: var(--text-muted);">${escapeHtml(r.weight)}</td>
          <td data-label="المورد / العميل">
            <span>${escapeHtml(r.partner)}</span>
            ${r.plateNumber ? `<div style="margin-top: 3px;"><span class="plate-badge">🚛 ${escapeHtml(r.plateNumber)}</span></div>` : ""}
          </td>
          <td data-label="الحالة"><span class="badge badge-neutral">${escapeHtml(r.status)}</span></td>
        </tr>
      `;
    })
    .join("");
}

subscribe(renderDashboard);

// Quick Incoming Raw Material Modal (Admin gated)
const quickModal = document.getElementById("quickStockModal");
const quickForm = document.getElementById("quickStockForm");

document.getElementById("openQuickIncomingBtn")?.addEventListener("click", () => {
  if (!store.isAdmin) {
    openAdminAuthModal();
    showToast("يرجى تسجيل دخول الإدارة أولاً لتسجيل وارد جديد");
    return;
  }
  const select = document.getElementById("quickMatSelect");
  const state = window.__vocoLatestState;
  if (!state) return;
  select.innerHTML = state.rawMaterials
    .map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)} (المتاح: ${m.qty} ${escapeHtml(m.unit)})</option>`)
    .join("");
  document.getElementById("quickDateInput").value = getTodayISO();
  quickModal.showModal();
});

document.getElementById("closeQuickStockBtn")?.addEventListener("click", () => quickModal.close());
document.getElementById("cancelQuickStockBtn")?.addEventListener("click", () => quickModal.close());

quickForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const photoFile = document.getElementById("quickPhotoInput")?.files?.[0] || null;
    await recordMaterialMovement({
      materialId: document.getElementById("quickMatSelect").value,
      opType: "incoming",
      qty: parseFloat(document.getElementById("quickQtyInput").value),
      partner: document.getElementById("quickPartnerInput").value.trim(),
      date: document.getElementById("quickDateInput").value,
      plateNumber: document.getElementById("quickPlateInput")?.value.trim() || "",
      fileOrBlob: photoFile
    });
    quickModal.close();
    quickForm.reset();
    showToast(photoFile ? "تم تسجيل الوارد وتوثيق الصورة في خزينة الكاميرا وFirebase" : "تم تسجيل الوارد الجديد وتحديث الرصيد في Firebase بنجاح");
  } catch (err) {
    showToast(err.message || "حدث خطأ أثناء الحفظ");
  }
});

// Quick Website Order Modal on Dashboard (Open for all clients & visitors!)
const homeOrderModal = document.getElementById("homeQuickOrderModal");
const homeOrderForm = document.getElementById("homeQuickOrderForm");

document.getElementById("openHomeOrderBtn")?.addEventListener("click", () => {
  const sel = document.getElementById("hoFlavor");
  const prods = window.__vocoLatestState?.waferProducts || store.waferProducts || [];
  if (sel) {
    sel.innerHTML =
      prods
        .map((p) => `<option value="${escapeHtml(p.name)}">${escapeHtml(p.name)} (متاح ${Number(p.stock).toLocaleString("en-US")} كرتونة)</option>`)
        .join("") + `<option value="تشكيلة متنوعة (شوكولاتة + فانيليا + فراولة)">تشكيلة متنوعة (3 نكهات)</option>`;
  }
  homeOrderModal?.showModal();
});

document.getElementById("closeHomeOrderBtn")?.addEventListener("click", () => homeOrderModal?.close());
document.getElementById("cancelHomeOrderBtn")?.addEventListener("click", () => homeOrderModal?.close());

homeOrderForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const created = await submitB2BOrder({
      flavor: document.getElementById("hoFlavor").value,
      qty: document.getElementById("hoQty").value,
      dest: document.getElementById("hoDest").value,
      client: document.getElementById("hoClient").value,
      phone: document.getElementById("hoPhone").value,
      notes: document.getElementById("hoNotes").value
    });
    homeOrderModal?.close();
    homeOrderForm.reset();
    showToast(`تم تسجيل الأوردر ${created.code} وحفظه في لوحة الإدارة وFirebase بنجاح!`);
  } catch (err) {
    showToast(err.message || "تعذر إرسال الأوردر");
  }
});

// Star Rating Picker & Review Form (Open for all clients & visitors!)
function paintStars(val) {
  document.querySelectorAll("#reviewStarPicker .star-btn").forEach((btn) => {
    btn.classList.toggle("active", Number(btn.getAttribute("data-star")) <= val);
  });
}
paintStars(selectedRating);

document.getElementById("reviewStarPicker")?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-star]");
  if (!btn) return;
  selectedRating = Number(btn.getAttribute("data-star"));
  paintStars(selectedRating);
});

document.getElementById("reviewForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await submitCustomerReview({
      name: document.getElementById("revName").value,
      company: document.getElementById("revCompany").value,
      rating: selectedRating,
      comment: document.getElementById("revComment").value
    });
    e.target.reset();
    selectedRating = 5;
    paintStars(5);
    showToast("شكراً لك! تم إضافة تقييمك ونشره بنجاح");
  } catch (err) {
    showToast(err.message || "تعذر إرسال التقييم");
  }
});

document.getElementById("reviewsList")?.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-del-review]");
  if (!btn) return;
  await deleteCustomerReview(btn.getAttribute("data-del-review"));
  showToast("تم حذف التقييم");
});
