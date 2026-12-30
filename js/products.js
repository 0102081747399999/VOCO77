// FOCO ERP — Wafer Products, Production Entry & B2B/Export Order Portal Controller (products.html)
import { mountLayout, escapeHtml, showToast, getTodayISO } from "./layout.js";
import { subscribe, submitB2BOrder, recordWaferProduction, updateOrderStatus } from "./firebase-service.js";

let latestState = null;
let searchQuery = "";

mountLayout({
  activePage: "products",
  pageTitle: "الإنتاج والويفر والطلبات (B2B والتصدير)",
  searchPlaceholder: "ابحث برقم الطلب، اسم العميل، أو الوجهة...",
  showHeroBanner: false,
  onSearch: (q) => {
    searchQuery = q.toLowerCase();
    renderOrders();
  }
});

function renderProducts() {
  if (!latestState) return;
  const grid = document.getElementById("waferProductsGrid");
  const select = document.getElementById("orderFlavor");
  const prodSelect = document.getElementById("prodLineSelect");

  grid.innerHTML = latestState.waferProducts
    .map((p) => {
      const stockNum = Number(p.stock) || 0;
      const isLow = stockNum < 1500;
      return `
        <article class="card wafer-card">
          <div class="img-editable-wrap">
            <img data-img-key="${escapeHtml(p.imgKey)}" src="${escapeHtml(p.imgUrl)}" alt="${escapeHtml(p.name)}" loading="lazy">
            <button type="button" class="edit-img-btn hover-reveal" data-edit-img="${escapeHtml(p.imgKey)}">
              <span class="material-symbols-outlined" style="font-size: 15px;" aria-hidden="true">photo_camera</span>
              <span>تغيير الصورة</span>
            </button>
            <span class="badge ${isLow ? "badge-warning" : "badge-success"} card-status-badge">${isLow ? "رصيد محدود" : "جاهز للشحن"}</span>
          </div>

          <div class="wafer-body">
            <div>
              <h3 style="margin: 0; font-size: 18px; font-weight: 700; color: var(--charcoal);">${escapeHtml(p.name)}</h3>
              <p style="margin: 3px 0 0; font-size: 12.5px; color: var(--text-muted);">${escapeHtml(p.subtitle)}</p>
            </div>

            <div class="material-stats">
              <div>
                <span class="stat-caption">الرصيد المتاح بالمخزن</span>
                <span class="stat-val tabular-nums" style="font-size: 18px;">${stockNum.toLocaleString("en-US")}</span>
                <span class="stat-sub">كرتونة جاهزة</span>
              </div>
              <div>
                <span class="stat-caption">مواصفة الكرتونة</span>
                <span class="stat-val" style="font-size: 13px; font-weight: 600;">${escapeHtml(p.specs)}</span>
                <span class="stat-sub">إنتاج اليوم: <strong class="tabular-nums">${Number(p.dailyProduction || 0).toLocaleString("en-US")}</strong></span>
              </div>
            </div>

            <div style="display: flex; gap: 8px;">
              <button type="button" class="btn btn-dark" style="flex: 1;" data-select-flavor="${escapeHtml(p.name)}">
                طلب توريد الصنف
              </button>
              <button type="button" class="btn btn-outline" data-add-prod="${escapeHtml(p.id)}" title="تسجيل إنتاج جديد">
                <span class="material-symbols-outlined" style="font-size: 18px;" aria-hidden="true">add_circle</span>
                <span>إنتاج</span>
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");

  // Keep order flavor select updated with live stock
  const prevFlavor = select.value;
  select.innerHTML =
    latestState.waferProducts
      .map(
        (p) =>
          `<option value="${escapeHtml(p.name)}">${escapeHtml(p.name)} (متاح ${Number(p.stock).toLocaleString("en-US")} كرتونة)</option>`
      )
      .join("") + `<option value="تشكيلة متنوعة (شوكولاتة + فانيليا + فراولة)">تشكيلة متنوعة (3 نكهات)</option>`;
  if (prevFlavor) select.value = prevFlavor;

  if (prodSelect) {
    prodSelect.innerHTML = latestState.waferProducts
      .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} — ${escapeHtml(p.lineName || "خط الإنتاج")}</option>`)
      .join("");
  }
}

function getStatusBadge(status) {
  if (status === "تم الشحن") return "badge-success";
  if (status === "تصدير") return "badge-neutral";
  if (status === "قيد التنفيذ") return "badge-warning";
  return "badge-neutral";
}

function renderOrders() {
  if (!latestState) return;
  const body = document.getElementById("ordersLedgerBody");
  const filtered = latestState.orders.filter((o) => {
    if (!searchQuery) return true;
    return (
      String(o.code).toLowerCase().includes(searchQuery) ||
      String(o.client).toLowerCase().includes(searchQuery) ||
      String(o.dest).toLowerCase().includes(searchQuery) ||
      String(o.flavor).toLowerCase().includes(searchQuery)
    );
  });

  if (filtered.length === 0) {
    body.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 28px; color: var(--text-muted);">لا توجد طلبات مسجلة مطابقة للبحث.</td></tr>`;
    return;
  }

  body.innerHTML = filtered
    .map(
      (o) => `
        <tr>
          <td class="tabular-nums" style="font-weight: 700;">${escapeHtml(o.code)}</td>
          <td style="font-weight: 600;">${escapeHtml(o.client)}</td>
          <td>${escapeHtml(o.flavor)}</td>
          <td class="tabular-nums" style="font-weight: 600;">${Number(o.qty).toLocaleString("en-US")} كرتونة</td>
          <td>${escapeHtml(o.dest)}</td>
          <td>
            <select class="form-control" style="padding: 4px 8px; font-size: 12px; width: auto;" data-status-order="${escapeHtml(o.id || o.code)}" aria-label="حالة الطلب">
              <option value="قيد التنفيذ" ${o.status === "قيد التنفيذ" ? "selected" : ""}>قيد التنفيذ</option>
              <option value="تصدير" ${o.status === "تصدير" ? "selected" : ""}>تصدير</option>
              <option value="تم الشحن" ${o.status === "تم الشحن" ? "selected" : ""}>تم الشحن</option>
            </select>
          </td>
          <td>
            <button type="button" class="btn btn-outline btn-sm" data-invoice-id="${escapeHtml(o.id || o.code)}">
              معاينة الفاتورة
            </button>
          </td>
        </tr>
      `
    )
    .join("");
}

subscribe((state) => {
  latestState = state;
  renderProducts();
  renderOrders();
});

// Delegated product actions
document.getElementById("waferProductsGrid")?.addEventListener("click", (e) => {
  const selectBtn = e.target.closest("[data-select-flavor]");
  if (selectBtn) {
    const flavor = selectBtn.getAttribute("data-select-flavor");
    document.getElementById("orderFlavor").value = flavor;
    document.getElementById("orderQty").focus();
    document.getElementById("b2bOrderForm").scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  const prodBtn = e.target.closest("[data-add-prod]");
  if (prodBtn) {
    openProductionModal(prodBtn.getAttribute("data-add-prod"));
  }
});

// B2B Order Form Submission
const orderForm = document.getElementById("b2bOrderForm");
orderForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    flavor: document.getElementById("orderFlavor").value,
    qty: document.getElementById("orderQty").value,
    dest: document.getElementById("orderDestination").value,
    client: document.getElementById("orderClient").value,
    phone: document.getElementById("orderPhone").value,
    notes: document.getElementById("orderNotes").value
  };

  try {
    const created = await submitB2BOrder(payload);
    orderForm.reset();
    showToast(`تم تسجيل الطلبية ${created.code} وحفظها في Firebase`);
    openInvoiceModal(created);
  } catch (err) {
    showToast(err.message || "تعذر إرسال الطلب");
  }
});

// Order status change & Invoice Preview
const invoiceModal = document.getElementById("invoiceModal");
function openInvoiceModal(order) {
  if (!order) return;
  document.getElementById("invCode").textContent = `${order.code} • ${order.date}`;
  document.getElementById("invoiceBody").innerHTML = `
    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; background: var(--cool-mist); padding: 16px; border-radius: var(--radius-btn); border: 1px solid var(--slate-border);">
      <div>
        <span class="stat-caption">العميل / شركة التوزيع</span>
        <strong style="font-size: 15px;">${escapeHtml(order.client)}</strong>
      </div>
      <div>
        <span class="stat-caption">رقم الهاتف / واتساب</span>
        <strong class="tabular-nums">${escapeHtml(order.phone)}</strong>
      </div>
      <div>
        <span class="stat-caption">الوجهة</span>
        <strong>${escapeHtml(order.dest)}</strong>
      </div>
      <div>
        <span class="stat-caption">حالة الطلب</span>
        <span class="badge ${getStatusBadge(order.status)}">${escapeHtml(order.status)}</span>
      </div>
    </div>

    <div style="margin-top: 14px; border: 1px solid var(--slate-border); border-radius: var(--radius-btn); padding: 14px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
        <span style="font-weight: 700;">الصنف: ${escapeHtml(order.flavor)}</span>
        <span class="badge badge-neutral">بسكوت ويفر كلاسيك (غير محشي)</span>
      </div>
      <div style="font-size: 12.5px; color: var(--text-muted);">مواصفة التعبئة: 24 علبة × 12 قطعة / كرتونة</div>
      ${order.notes ? `<div style="font-size: 12.5px; color: var(--text-muted); margin-top: 6px;">ملاحظات: ${escapeHtml(order.notes)}</div>` : ""}
    </div>

    <div style="margin-top: 14px; display: flex; justify-content: space-between; align-items: center; padding: 14px 16px; background: var(--surface-low); border: 1px solid var(--slate-border); border-radius: var(--radius-btn);">
      <span style="font-weight: 700; font-size: 15px;">إجمالي الكمية المطلوبة</span>
      <span class="tabular-nums" style="font-size: 22px; font-weight: 800; color: var(--foco-red);">${Number(order.qty).toLocaleString("en-US")} كرتونة</span>
    </div>
  `;
  invoiceModal.showModal();
}

document.getElementById("closeInvoiceBtn")?.addEventListener("click", () => invoiceModal.close());
document.getElementById("dismissInvoiceBtn")?.addEventListener("click", () => invoiceModal.close());

document.getElementById("ordersLedgerBody")?.addEventListener("change", async (e) => {
  const sel = e.target.closest("[data-status-order]");
  if (!sel) return;
  const id = sel.getAttribute("data-status-order");
  await updateOrderStatus(id, sel.value);
  showToast(`تم تحديث حالة الطلب ${id} إلى: ${sel.value}`);
});

document.getElementById("ordersLedgerBody")?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-invoice-id]");
  if (!btn || !latestState) return;
  const id = btn.getAttribute("data-invoice-id");
  const order = latestState.orders.find((o) => o.id === id || o.code === id);
  openInvoiceModal(order);
});

// Daily Production Entry Modal
const prodModal = document.getElementById("productionModal");
const prodForm = document.getElementById("productionForm");

function openProductionModal(productId) {
  if (productId) {
    document.getElementById("prodLineSelect").value = productId;
  }
  document.getElementById("prodDateInput").value = getTodayISO();
  prodModal.showModal();
}

document.getElementById("openProductionBtn")?.addEventListener("click", () => openProductionModal());
document.getElementById("closeProdModalBtn")?.addEventListener("click", () => prodModal.close());
document.getElementById("cancelProdModalBtn")?.addEventListener("click", () => prodModal.close());

prodForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await recordWaferProduction({
      productId: document.getElementById("prodLineSelect").value,
      qty: document.getElementById("prodQtyInput").value,
      lineName: document.getElementById("prodShiftLineInput").value.trim(),
      date: document.getElementById("prodDateInput").value
    });
    prodModal.close();
    prodForm.reset();
    showToast("تم تسجيل إنتاج الويفر وإضافته للرصيد في Firebase");
  } catch (err) {
    showToast(err.message || "حدث خطأ أثناء تسجيل الإنتاج");
  }
});
