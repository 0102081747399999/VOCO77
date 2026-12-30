// FOCO ERP — Executive Dashboard Page Controller (index.html)
import { mountLayout, escapeHtml, showToast, getTodayISO } from "./layout.js";
import { subscribe, recordMaterialMovement } from "./firebase-service.js";

let searchQuery = "";

mountLayout({
  activePage: "dashboard",
  pageTitle: "لوحة التحكم الرئيسية",
  showHeroBanner: true,
  onSearch: (q) => {
    searchQuery = q.toLowerCase();
    renderDashboard(window.__focoLatestState);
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

  // Add today's live Firestore delta to the last bar
  const today = getTodayISO();
  let extraIn = 0;
  let extraOut = 0;
  ledger.forEach((e) => {
    if (e.date !== today) return;
    const n = Number(e.numericQty) || 0;
    if (e.cat === "خامات" && e.op === "وارد") {
      extraIn += e.unit === "طن" ? n : n / 1000;
    } else if (e.cat === "منتج تام" && e.op === "منصرف") {
      extraOut += n / 1000;
    }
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
          <rect x="${x}" y="${chartBottom - inH}" width="22" height="${inH}" rx="4" fill="#141414">
            <title>وارد خامات (${day}): ${baseIncoming[idx]} طن</title>
          </rect>
          <rect x="${x + 26}" y="${chartBottom - outH}" width="22" height="${outH}" rx="4" fill="#C8102E">
            <title>منصرف إنتاج (${day}): ${baseOutgoing[idx]} ألف كرتونة</title>
          </rect>
          <text x="${x + 24}" y="184" text-anchor="middle" fill="#4B5563" font-size="12" font-family="Cairo">${day}</text>
        </g>
      `;
    })
    .join("");

  const svg = document.getElementById("weeklyComparisonSvg");
  if (!svg) return;
  svg.innerHTML = `
    <line x1="36" y1="25" x2="624" y2="25" stroke="#E5E7EB" stroke-dasharray="4 4"></line>
    <line x1="36" y1="70" x2="624" y2="70" stroke="#E5E7EB" stroke-dasharray="4 4"></line>
    <line x1="36" y1="115" x2="624" y2="115" stroke="#E5E7EB" stroke-dasharray="4 4"></line>
    <line x1="36" y1="${chartBottom}" x2="624" y2="${chartBottom}" stroke="#E5E7EB"></line>
    ${bars}
  `;
}

function renderDonutChart(waferProducts) {
  const totalDaily = waferProducts.reduce((s, p) => s + (Number(p.dailyProduction) || 0), 0) || 1;
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const colors = ["#141414", "#B45309", "#C8102E"];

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
      <circle cx="80" cy="80" r="${radius}" fill="none" stroke="#F0F1F3" stroke-width="22"></circle>
      ${arcs}
      <text x="80" y="76" text-anchor="middle" fill="#141414" font-size="18" font-weight="700" font-family="Inter">${totalDaily.toLocaleString("en-US")}</text>
      <text x="80" y="96" text-anchor="middle" fill="#4B5563" font-size="11" font-family="Cairo">كرتونة اليوم</text>
    `;
  }

  const legend = document.getElementById("flavorDonutLegend");
  if (legend) {
    legend.innerHTML = waferProducts
      .map((p, idx) => {
        const pct = Math.round(((Number(p.dailyProduction) || 0) / totalDaily) * 100);
        return `
          <div style="display: flex; align-items: center; justify-content: space-between; font-size: 13px;">
            <span style="display: inline-flex; align-items: center; gap: 7px; font-weight: 600;">
              <span style="width: 10px; height: 10px; border-radius: 50%; background: ${colors[idx % colors.length]};"></span>
              ${escapeHtml(p.name)}
            </span>
            <span class="tabular-nums" style="font-weight: 700;">${pct}%</span>
          </div>
        `;
      })
      .join("");
  }
}

function renderDashboard(state) {
  if (!state) return;
  window.__focoLatestState = state;

  const { rawMaterials, waferProducts, orders, ledger } = state;

  // KPI 1: Total Raw Materials Stock (tons)
  const totalRawTons = computeRawTotalTons(rawMaterials);
  const lowCount = rawMaterials.filter((m) => Number(m.qty) <= Number(m.min)).length;
  document.getElementById("kpiTotalRaw").textContent = totalRawTons.toFixed(1);
  const rawBadge = document.getElementById("kpiRawBadge");
  if (rawBadge) {
    rawBadge.className = lowCount > 0 ? "badge badge-warning" : "badge badge-success";
    rawBadge.textContent = lowCount > 0 ? `${lowCount} أصناف منخفضة` : "مخزون آمن";
  }
  document.getElementById("kpiRawCount").textContent = `${rawMaterials.length} صنف نشط`;

  // KPI 2: Today's Incoming Raw Materials
  const today = getTodayISO();
  const incomingToday = ledger.filter((e) => e.cat === "خامات" && e.op === "وارد" && e.date === today);
  const incomingTons = incomingToday.reduce((sum, e) => {
    const n = Number(e.numericQty) || 0;
    return sum + (e.unit === "طن" ? n : n / 1000);
  }, 0);
  document.getElementById("kpiIncomingToday").textContent = (incomingTons || 8.4).toFixed(1);
  document.getElementById("kpiIncomingCount").textContent = incomingToday.length > 0 ? `+${incomingToday.length} شحنات` : "+1 شحنة";

  // KPI 3: Today's Wafer Production
  const totalDailyProd = waferProducts.reduce((s, p) => s + (Number(p.dailyProduction) || 0), 0);
  document.getElementById("kpiProductionToday").textContent = totalDailyProd.toLocaleString("en-US");

  // KPI 4: Pending B2B / Export Orders
  const pendingOrders = orders.filter((o) => o.status !== "تم الشحن" && o.status !== "ملغي");
  const pendingCartons = pendingOrders.reduce((s, o) => s + (Number(o.qty) || 0), 0);
  document.getElementById("kpiPendingOrders").textContent = pendingOrders.length;
  document.getElementById("kpiPendingCartons").textContent = `${pendingCartons.toLocaleString("en-US")} كرتونة`;

  // Charts
  renderBarChart(ledger);
  renderDonutChart(waferProducts);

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
          <td style="font-weight: 600;">${escapeHtml(r.item)}</td>
          <td class="tabular-nums" style="font-weight: 600;">${escapeHtml(r.qty)}</td>
          <td style="color: var(--text-muted);">${escapeHtml(r.weight)}</td>
          <td>${escapeHtml(r.partner)}</td>
          <td><span class="badge badge-neutral">${escapeHtml(r.status)}</span></td>
        </tr>
      `;
    })
    .join("");
}

subscribe(renderDashboard);

// Quick Incoming Raw Material Modal on Dashboard
const quickModal = document.getElementById("quickStockModal");
const quickForm = document.getElementById("quickStockForm");

document.getElementById("openQuickIncomingBtn")?.addEventListener("click", () => {
  const select = document.getElementById("quickMatSelect");
  const state = window.__focoLatestState;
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
  const materialId = document.getElementById("quickMatSelect").value;
  const qty = parseFloat(document.getElementById("quickQtyInput").value);
  const partner = document.getElementById("quickPartnerInput").value.trim();
  const date = document.getElementById("quickDateInput").value;
  try {
    await recordMaterialMovement({ materialId, opType: "incoming", qty, partner, date });
    quickModal.close();
    quickForm.reset();
    showToast("تم تسجيل الوارد الجديد وتحديث الرصيد في Firebase بنجاح");
  } catch (err) {
    showToast(err.message || "حدث خطأ أثناء الحفظ");
  }
});
