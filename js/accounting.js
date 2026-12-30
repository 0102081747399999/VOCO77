// FOCO ERP — Accounting & Strict Movement Log Controller (accounting.html)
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

  // Update summary KPIs
  const totalIn = currentFiltered.filter((r) => r.op === "وارد").length;
  const totalOut = currentFiltered.filter((r) => r.op === "منصرف").length;
  document.getElementById("accTotalOps").textContent = currentFiltered.length;
  document.getElementById("accIncomingOps").textContent = totalIn;
  document.getElementById("accOutgoingOps").textContent = totalOut;

  if (currentFiltered.length === 0) {
    body.innerHTML = `<tr><td colspan="8" style="text-align: center; padding: 32px; color: var(--text-muted);">لا توجد قيود مطابقة لمعايير التصفية المحددة.</td></tr>`;
    return;
  }

  body.innerHTML = currentFiltered
    .map((r) => {
      const opClass = r.op === "وارد" ? "badge-success" : "badge-warning";
      return `
        <tr>
          <td class="tabular-nums">${escapeHtml(r.date)}</td>
          <td><span class="badge badge-neutral">${escapeHtml(r.cat)}</span></td>
          <td><span class="badge ${opClass}">${escapeHtml(r.op)}</span></td>
          <td style="font-weight: 600;">${escapeHtml(r.item)}</td>
          <td class="tabular-nums" style="font-weight: 700;">${escapeHtml(r.qty)}</td>
          <td style="color: var(--text-muted);">${escapeHtml(r.weight)}</td>
          <td>${escapeHtml(r.partner)}</td>
          <td><span class="badge badge-neutral">${escapeHtml(r.status)}</span></td>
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

// Print / PDF Export
document.getElementById("exportPdfBtn")?.addEventListener("click", () => {
  showToast("جاري تجهيز التقرير للطباعة / PDF...");
  setTimeout(() => window.print(), 250);
});

// Real CSV / Excel Export (UTF-8 BOM so Arabic opens crisply in Microsoft Excel)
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
  a.download = `FOCO_Ledger_${getTodayISO()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast("تم تصدير سجل الحركة إلى Excel (CSV) بنجاح");
});
