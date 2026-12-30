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

function renderBarChart(ledger) {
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

  const maxIn = 24;
  const maxOut = 6.5;
  const chartBottom = 186;
  const chartHeight = 142;

  const bars = days
    .map((day, idx) => {
      const x = 32 + idx * 92;
      const inH = Math.max(14, Math.round((baseIncoming[idx] / maxIn) * chartHeight));
      const outH = Math.max(14, Math.round((baseOutgoing[idx] / maxOut) * chartHeight));
      const inY = chartBottom - inH;
      const outY = chartBottom - outH;
      return `
        <g>
          <rect x="${x}" y="${inY}" width="21" height="${inH}" rx="5" fill="url(#vocoBarNavy)">
            <title>وارد خامات (${day}): ${baseIncoming[idx]} طن</title>
          </rect>
          <text x="${x + 10.5}" y="${inY - 6}" text-anchor="middle" fill="#1E3A8A" font-size="10.5" font-weight="700" font-family="Plus Jakarta Sans">${baseIncoming[idx]}</text>
          <rect x="${x + 26}" y="${outY}" width="21" height="${outH}" rx="5" fill="url(#vocoBarCocoa)">
            <title>منصرف إنتاج (${day}): ${baseOutgoing[idx]} ألف كرتونة</title>
          </rect>
          <text x="${x + 36.5}" y="${outY - 6}" text-anchor="middle" fill="#5C2812" font-size="10.5" font-weight="700" font-family="Plus Jakarta Sans">${baseOutgoing[idx]}</text>
          <text x="${x + 23.5}" y="214" text-anchor="middle" fill="#2B160C" font-size="14" font-weight="700" font-family="Cairo">${day}</text>
        </g>
      `;
    })
    .join("");

  const svg = document.getElementById("weeklyComparisonSvg");
  if (!svg) return;
  svg.innerHTML = `
    <defs>
      <linearGradient id="vocoBarNavy" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#2563EB"></stop>
        <stop offset="100%" stop-color="#1E3A8A"></stop>
      </linearGradient>
      <linearGradient id="vocoBarCocoa" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#854221"></stop>
        <stop offset="100%" stop-color="#4A2511"></stop>
      </linearGradient>
    </defs>
    <line x1="16" y1="42" x2="664" y2="42" stroke="#CBD5E1" stroke-dasharray="4 4"></line>
    <line x1="16" y1="90" x2="664" y2="90" stroke="#CBD5E1" stroke-dasharray="4 4"></line>
    <line x1="16" y1="138" x2="664" y2="138" stroke="#CBD5E1" stroke-dasharray="4 4"></line>
    <line x1="16" y1="${chartBottom}" x2="664" y2="${chartBottom}" stroke="#94A3B8" stroke-width="1.5"></line>
    ${bars}
  `;
}

function renderDonutChart(waferProducts) {
  const totalDaily = waferProducts.reduce((s, p) => s + (Number(p.dailyProduction) || 0), 0) || 1;
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const colors = ["#4A2511", "#1D4ED8", "#C8102E"];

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
      <circle cx="80" cy="80" r="${radius}" fill="none" stroke="rgba(148,163,184,0.28)" stroke-width="22"></circle>
      ${arcs}
      <text x="80" y="77" text-anchor="middle" fill="#2B160C" font-size="18" font-weight="800" font-family="Plus Jakarta Sans">${totalDaily.toLocaleString("en-US")}</text>
      <text x="80" y="97" text-anchor="middle" fill="#475569" font-size="11.5" font-weight="700" font-family="Cairo">كرتونة اليوم</text>
    `;
  }

  const legend = document.getElementById("flavorDonutLegend");
  if (legend) {
    legend.innerHTML = waferProducts
      .map((p, idx) => {
        const pct = Math.round(((Number(p.dailyProduction) || 0) / totalDaily) * 100);
        const col = colors[idx % colors.length];
        return `
          <div style="display: flex; flex-direction: column; gap: 4px;">
            <div style="display: flex; align-items: center; justify-content: space-between; font-size: 13px;">
              <span style="display: inline-flex; align-items: center; gap: 7px; font-weight: 700;">
                <span style="width: 10px; height: 10px; border-radius: 50%; background: ${col};"></span>
                ${escapeHtml(p.name)}
              </span>
              <span class="tabular-nums" style="font-weight: 800; color: ${col};">${pct}%</span>
            </div>
            <div style="width: 100%; height: 6px; border-radius: 999px; background: rgba(148,163,184,0.22); overflow: hidden;">
              <div style="width: ${pct}%; height: 100%; border-radius: 999px; background: linear-gradient(90deg, ${col}, ${col}cc);"></div>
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
          <span class="material-symbols-outlined" style="color: var(--voco-cocoa); font-size: 18px;" aria-hidden="true">arrow_back</span>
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
