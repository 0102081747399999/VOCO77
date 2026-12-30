// VOCO ERP — Accounting & Strict Movement Log Controller (accounting.html)
import { mountLayout, escapeHtml, showToast, getTodayISO } from "./layout.js";
import { subscribe } from "./firebase-service.js";

let latestState = null;
let searchQuery = "";
let currentFiltered = [];

mountLayout({
  activePage: "accounting",
  pageTitle: "الحسابات وسجل الوارد والمنصرف",
  searchPlaceholder: "ابحث في القيود باسم الصنف أو المورد أو العميل...",
  showHeroBanner: false,
  onSearch: (q) => {
    searchQuery = q.toLowerCase();
    renderLedger();
  }
});

function getFilteredEntries() {
  if (!latestState) return [];
  const fCat = document.getElementById("filterCategory").value;
  const fOp = document.getElementById("filterOpType").value;
  const fFlavor = document.getElementById("filterFlavor").value;
  const fFrom = document.getElementById("filterDateFrom").value;
  const fTo = document.getElementById("filterDateTo").value;

  return latestState.ledger.filter((r) => {
    const catOk = fCat === "all" || r.cat === fCat;
    const opOk = fOp === "all" || r.op === fOp;
    const flavorOk = fFlavor === "all" || r.flavor === fFlavor;
    const fromOk = !fFrom || r.date >= fFrom;
    const toOk = !fTo || r.date <= fTo;
    const searchOk =
      !searchQuery ||
      String(r.item).toLowerCase().includes(searchQuery) ||
      String(r.partner).toLowerCase().includes(searchQuery) ||
      String(r.status).toLowerCase().includes(searchQuery);
    return catOk && opOk && flavorOk && fromOk && toOk && searchOk;
  });
}

function renderLedger() {
  currentFiltered = getFilteredEntries();
  const body = document.getElementById("accountingTableBody");

  document.getElementById("accTotalOps").textContent = currentFiltered.length;
  document.getElementById("accIncomingOps").textContent = currentFiltered.filter((r) => r.op === "وارد").length;
  document.getElementById("accOutgoingOps").textContent = currentFiltered.filter((r) => r.op === "منصرف").length;

  if (currentFiltered.length === 0) {
    body.innerHTML = `<tr><td colspan="8" style="text-align: center; padding: 32px; color: var(--text-muted);">لا توجد قيود مطابقة لمعايير التصفية المحددة.</td></tr>`;
    return;
  }

  body.innerHTML = currentFiltered
    .map((r) => {
      const opClass = r.op === "وارد" ? "badge-success" : "badge-warning";
      return `
        <tr>
          <td class="tabular-nums" data-label="التاريخ">${escapeHtml(r.date)}</td>
          <td data-label="التصنيف"><span class="badge badge-neutral">${escapeHtml(r.cat)}</span></td>
          <td data-label="نوع العملية"><span class="badge ${opClass}">${escapeHtml(r.op)}</span></td>
          <td class="cell-full" data-label="الصنف" style="font-weight: 800;">
            <span>${escapeHtml(r.item)}</span>
            ${
              r.photoUrl
                ? ` <button type="button" class="btn btn-outline btn-sm" style="padding: 2px 8px; font-size: 11px; margin-right: 4px;" data-view-photo="1" data-photo-url="${escapeHtml(r.photoUrl)}" data-photo-title="${escapeHtml(r.item)}" data-photo-cat="${escapeHtml(r.weight || r.cat)}" data-photo-plate="${escapeHtml(r.plateNumber || "")}" data-photo-qty="${escapeHtml(r.qty || "")}" data-photo-date="${escapeHtml(r.date || "")}">📷 عرض الصورة</button>`
                : ""
            }
          </td>
          <td class="tabular-nums" data-label="الكمية" style="font-weight: 700;">${escapeHtml(r.qty)}</td>
          <td data-label="الوزن / العبوة" style="color: var(--text-muted);">${escapeHtml(r.weight)}</td>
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

subscribe((state) => {
  latestState = state;
  renderLedger();
});

["filterCategory", "filterOpType", "filterFlavor", "filterDateFrom", "filterDateTo"].forEach((id) => {
  document.getElementById(id)?.addEventListener("change", renderLedger);
});

document.getElementById("resetFiltersBtn")?.addEventListener("click", () => {
  document.getElementById("filterCategory").value = "all";
  document.getElementById("filterOpType").value = "all";
  document.getElementById("filterFlavor").value = "all";
  document.getElementById("filterDateFrom").value = "2026-12-01";
  document.getElementById("filterDateTo").value = "";
  const search = document.getElementById("globalSearch");
  if (search) search.value = "";
  searchQuery = "";
  renderLedger();
});

document.getElementById("exportPdfBtn")?.addEventListener("click", () => {
  showToast("جاري تجهيز التقرير للطباعة / PDF...");
  setTimeout(() => window.print(), 250);
});

document.getElementById("exportExcelBtn")?.addEventListener("click", () => {
  if (currentFiltered.length === 0) {
    showToast("لا توجد بيانات لتصديرها");
    return;
  }
  const headers = ["التاريخ", "التصنيف", "نوع العملية", "الصنف", "الكمية", "الوزن / العبوة", "المورد / العميل", "الحالة"];
  const lines = [
    headers.join(","),
    ...currentFiltered.map((r) =>
      [r.date, r.cat, r.op, r.item, r.qty, r.weight, r.partner, r.status]
        .map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`)
        .join(",")
    )
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `VOCO_Ledger_${getTodayISO()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast("تم تصدير سجل الحركة إلى Excel (CSV) بنجاح");
});
