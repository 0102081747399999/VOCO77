// VOCO ERP — Executive Dashboard Page Controller (index.html)
import { mountLayout, escapeHtml, showToast, getTodayISO, buildWhatsAppHref, openAdminAuthModal } from "./layout.js";
import {
  subscribe,
  store,
  recordMaterialMovement,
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

function renderBarChart(ledger) {
  const days = ["السبت", "الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس"];
  const baseIncoming = [12, 16, 11, 17, 14, 15.5];
  const baseOutgoing = [3.6, 3.1, 3.9, 3.4, 4.25, 3.8];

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

  const maxIn = 24;
  const maxOut = 6.5;
  const chartBottom = 160;
  const chartHeight = 135;

  const bars = days
    .map((day, idx) => {
      const x = 68 + idx * 94;
      const inH = Math.max(12, Math.round((baseIncoming[idx] / maxIn) * chartHeight));
      const outH = Math.max(12, Math.round((baseOutgoing[idx] / maxOut) * chartHeight));
      return `
        <g>
          <rect x="${x}" y="${chartBottom - inH}" width="22" height="${inH}" rx="4" fill="#0D213F">
            <title>وارد خامات (${day}): ${baseIncoming[idx]} طن</title>
          </rect>
          <rect x="${x + 26}" y="${chartBottom - outH}" width="22" height="${outH}" rx="4" fill="#C8102E">
            <title>منصرف إنتاج (${day}): ${baseOutgoing[idx]} ألف كرتونة</title>
          </rect>
          <text x="${x + 24}" y="184" text-anchor="middle" fill="#475569" font-size="12" font-family="Cairo">${day}</text>
        </g>
      `;
    })
    .join("");

  const svg = document.getElementById("weeklyComparisonSvg");
  if (!svg) return;
  svg.innerHTML = `
    <line x1="36" y1="25" x2="624" y2="25" stroke="#E2E8F0" stroke-dasharray="4 4"></line>
    <line x1="36" y1="70" x2="624" y2="70" stroke="#E2E8F0" stroke-dasharray="4 4"></line>
    <line x1="36" y1="115" x2="624" y2="115" stroke="#E2E8F0" stroke-dasharray="4 4"></line>
    <line x1="36" y1="${chartBottom}" x2="624" y2="${chartBottom}" stroke="#CBD5E1"></line>
    ${bars}
  `;
}

function renderDonutChart(waferProducts) {
  const totalDaily = waferProducts.reduce((s, p) => s + (Number(p.dailyProduction) || 0), 0) || 1;
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const colors = ["#0D213F", "#B45309", "#C8102E"];

  let offset = 0;
  const arcs = waferProducts
    .map((p, idx) => {
      const val = Number(p.dailyProduction) || 0;
      const len = (val / totalDaily) * circumference;
      const arc = `<circle cx="80" cy="80" r="${radius}" fill="none" stroke="${colors[idx % colors.length]}" stroke-width="22" stroke-dasharray="${len.toFixed(1)} ${circumference.toFixed(1)}" stroke-dashoffset="-${offset.toFixed(1)}" transform="rotate(-90 80 80)"></circle>`;
      offset += len;
      return arc;
    })
    .join("");

  const svg = document.getElementById("flavorDonutSvg");
  if (svg) {
    svg.innerHTML = `
      <circle cx="80" cy="80" r="${radius}" fill="none" stroke="#E2E8F0" stroke-width="22"></circle>
      ${arcs}
      <text x="80" y="76" text-anchor="middle" fill="#111827" font-size="18" font-weight="800" font-family="Inter">${totalDaily.toLocaleString("en-US")}</text>
      <text x="80" y="96" text-anchor="middle" fill="#475569" font-size="11" font-family="Cairo">كرتونة اليوم</text>
    `;
  }

  const legend = document.getElementById("flavorDonutLegend");
  if (legend) {
    legend.innerHTML = waferProducts
      .map((p, idx) => {
        const pct = Math.round(((Number(p.dailyProduction) || 0) / totalDaily) * 100);
        return `
          <div style="display: flex; align-items: center; justify-content: space-between; font-size: 13px;">
            <span style="display: inline-flex; align-items: center; gap: 7px; font-weight: 700;">
              <span style="width: 10px; height: 10px; border-radius: 50%; background: ${colors[idx % colors.length]};"></span>
              ${escapeHtml(p.name)}
            </span>
            <span class="tabular-nums" style="font-weight: 800;">${pct}%</span>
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
      <a href="products.html" class="card" style="text-decoration: none; color: inherit; overflow: hidden; display: flex; flex-direction: column;">
        <div class="img-editable-wrap" style="height: 150px;">
          <img data-img-key="${escapeHtml(p.imgKey)}" src="${escapeHtml(p.imgUrl)}" alt="${escapeHtml(p.name)}" loading="lazy">
          <span class="badge badge-success card-status-badge">متاح ${Number(p.stock).toLocaleString("en-US")}</span>
        </div>
        <div style="padding: 12px 14px; display: flex; justify-content: space-between; align-items: center; gap: 8px;">
          <div>
            <strong style="font-size: 14.5px; display: block;">${escapeHtml(p.name)}</strong>
            <span style="font-size: 11.5px; color: var(--text-muted);">بسكوت ويفر غير محشي</span>
          </div>
          <span class="material-symbols-outlined" style="color: var(--voco-red); font-size: 18px;" aria-hidden="true">arrow_back</span>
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
          <div style="border-top: 1px solid var(--slate-border); padding-top: 8px; display: flex; justify-content: space-between; align-items: flex-end; gap: 8px;">
            <div>
              <strong style="display: block; font-size: 13px;">${escapeHtml(r.name)}</strong>
              <span style="font-size: 11.5px; color: var(--text-muted);">${escapeHtml(r.company)}</span>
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
          <td class="tabular-nums">${escapeHtml(r.date)}</td>
          <td><span class="badge ${opBadge}">${escapeHtml(r.op)}</span></td>
          <td style="font-weight: 700;">${escapeHtml(r.item)}</td>
          <td class="tabular-nums" style="font-weight: 700;">${escapeHtml(r.qty)}</td>
          <td style="color: var(--text-muted);">${escapeHtml(r.weight)}</td>
          <td>${escapeHtml(r.partner)}</td>
          <td><span class="badge badge-neutral">${escapeHtml(r.status)}</span></td>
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
    await recordMaterialMovement({
      materialId: document.getElementById("quickMatSelect").value,
      opType: "incoming",
      qty: parseFloat(document.getElementById("quickQtyInput").value),
      partner: document.getElementById("quickPartnerInput").value.trim(),
      date: document.getElementById("quickDateInput").value
    });
    quickModal.close();
    quickForm.reset();
    showToast("تم تسجيل الوارد الجديد وتحديث الرصيد في Firebase بنجاح");
  } catch (err) {
    showToast(err.message || "حدث خطأ أثناء الحفظ");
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
