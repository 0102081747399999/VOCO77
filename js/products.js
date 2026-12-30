// VOCO ERP — Wafer Products, Production Entry & B2B/Export Order Portal Controller (products.html)
import { mountLayout, escapeHtml, showToast, getTodayISO, openAdminAuthModal } from "./layout.js";
import {
  subscribe,
  store,
  submitB2BOrder,
  recordWaferProduction,
  updateOrderStatus,
  deleteOrder,
  saveWaferProduct
} from "./firebase-service.js";

let latestState = null;
let searchQuery = "";

mountLayout({
  activePage: "products",
  pageTitle: "الإنتاج والويفر والطلبات (B2B)",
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
            <button type="button" class="edit-img-btn admin-only" data-edit-img="${escapeHtml(p.imgKey)}">
              <span class="material-symbols-outlined" style="font-size: 15px;" aria-hidden="true">photo_camera</span>
              <span>تغيير الصورة</span>
            </button>
            <span class="badge ${isLow ? "badge-warning" : "badge-success"} card-status-badge">${isLow ? "رصيد محدود" : "جاهز للشحن"}</span>
          </div>

          <div class="wafer-body">
            <div>
              <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 8px;">
                <h3 style="margin: 0; font-size: 18px; font-weight: 800; color: var(--charcoal);">${escapeHtml(p.name)}</h3>
                <button type="button" class="modal-close-btn admin-only" title="تعديل بيانات المنتج" data-edit-prod="${escapeHtml(p.id)}">
                  <span class="material-symbols-outlined" style="font-size: 18px;" aria-hidden="true">edit</span>
                </button>
              </div>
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
                <span class="stat-val" style="font-size: 13px; font-weight: 700;">${escapeHtml(p.specs)}</span>
                <span class="stat-sub">إنتاج اليوم: <strong class="tabular-nums">${Number(p.dailyProduction || 0).toLocaleString("en-US")}</strong></span>
              </div>
            </div>

            <div style="display: flex; gap: 8px;">
              <button type="button" class="btn btn-dark" style="flex: 1;" data-select-flavor="${escapeHtml(p.name)}">
                طلب توريد الصنف
              </button>
              <button type="button" class="btn btn-outline admin-only" data-add-prod="${escapeHtml(p.id)}" title="تسجيل إنتاج جديد">
                <span class="material-symbols-outlined" style="font-size: 18px;" aria-hidden="true">add_circle</span>
                <span>إنتاج</span>
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");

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
  if (status === "تصدير") return "badge-navy";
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
          <td class="tabular-nums" data-label="رقم الطلب" style="font-weight: 700;">${escapeHtml(o.code)}</td>
          <td class="cell-full" data-label="العميل" style="font-weight: 800;">${escapeHtml(o.client)}</td>
          <td data-label="النكهة">${escapeHtml(o.flavor)}</td>
          <td class="tabular-nums" data-label="الكمية" style="font-weight: 700;">${Number(o.qty).toLocaleString("en-US")} كرتونة</td>
          <td data-label="الوجهة">${escapeHtml(o.dest)}</td>
          <td data-label="الحالة">
            ${
              store.isAdmin
                ? `<select class="form-control" style="padding: 4px 24px 4px 8px; font-size: 12px; width: auto;" data-status-order="${escapeHtml(o.id || o.code)}" aria-label="حالة الطلب">
                    <option value="قيد التنفيذ" ${o.status === "قيد التنفيذ" ? "selected" : ""}>قيد التنفيذ</option>
                    <option value="تصدير" ${o.status === "تصدير" ? "selected" : ""}>تصدير</option>
                    <option value="تم الشحن" ${o.status === "تم الشحن" ? "selected" : ""}>تم الشحن</option>
                  </select>`
                : `<span class="badge ${getStatusBadge(o.status)}">${escapeHtml(o.status)}</span>`
            }
          </td>
          <td class="cell-actions" data-label="إجراء" style="white-space: nowrap;">
            <button type="button" class="btn btn-outline btn-sm" data-invoice-id="${escapeHtml(o.id || o.code)}">
              الفاتورة
            </button>
            <button type="button" class="modal-close-btn admin-only" data-del-order="${escapeHtml(o.id || o.code)}" title="حذف الطلب">
              <span class="material-symbols-outlined" style="font-size: 17px; color: var(--critical);" aria-hidden="true">delete</span>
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
    document.getElementById("orderFlavor").value = selectBtn.getAttribute("data-select-flavor");
    document.getElementById("orderQty").focus();
    document.getElementById("b2bOrderForm").scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  const prodBtn = e.target.closest("[data-add-prod]");
  if (prodBtn) {
    openProductionModal(prodBtn.getAttribute("data-add-prod"));
    return;
  }
  const editProdBtn = e.target.closest("[data-edit-prod]");
  if (editProdBtn) {
    openEditProductModal(editProdBtn.getAttribute("data-edit-prod"));
  }
});

// B2B Order Form Submission (Open for ALL visitors & clients!)
const orderForm = document.getElementById("b2bOrderForm");
orderForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const created = await submitB2BOrder({
      flavor: document.getElementById("orderFlavor").value,
      qty: document.getElementById("orderQty").value,
      dest: document.getElementById("orderDestination").value,
      client: document.getElementById("orderClient").value,
      phone: document.getElementById("orderPhone").value,
      notes: document.getElementById("orderNotes").value
    });
    orderForm.reset();
    showToast(`تم إرسال طلبك ${created.code} بنجاح! سيتم التواصل معكم قريباً.`);
    openInvoiceModal(created);
  } catch (err) {
    showToast(err.message || "تعذر إرسال الطلب");
  }
});

// Invoice Preview
const invoiceModal = document.getElementById("invoiceModal");
function openInvoiceModal(order) {
  if (!order) return;
  document.getElementById("invCode").textContent = `${order.code} • ${order.date}`;
  document.getElementById("invoiceBody").innerHTML = `
    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; background: var(--surface-low); padding: 14px; border-radius: 10px; border: 1px solid var(--slate-border);">
      <div><span class="stat-caption">العميل / شركة التوزيع</span><strong style="font-size: 14.5px;">${escapeHtml(order.client)}</strong></div>
      <div><span class="stat-caption">رقم التواصل</span><strong class="tabular-nums" dir="ltr">${escapeHtml(order.phone)}</strong></div>
      <div><span class="stat-caption">الوجهة</span><strong>${escapeHtml(order.dest)}</strong></div>
      <div><span class="stat-caption">حالة الطلب</span><span class="badge ${getStatusBadge(order.status)}">${escapeHtml(order.status)}</span></div>
    </div>
    <div style="margin-top: 12px; border: 1px solid var(--slate-border); border-radius: 10px; padding: 14px;">
      <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px; margin-bottom: 6px;">
        <span style="font-weight: 800;">الصنف: ${escapeHtml(order.flavor)}</span>
        <span class="badge badge-neutral">بسكوت ويفر كلاسيك (غير محشي)</span>
      </div>
      <div style="font-size: 12.5px; color: var(--text-muted);">مواصفة التعبئة: 24 علبة × 12 قطعة / كرتونة</div>
      ${order.notes ? `<div style="font-size: 12.5px; color: var(--text-muted); margin-top: 6px;">ملاحظات: ${escapeHtml(order.notes)}</div>` : ""}
    </div>
    <div style="margin-top: 12px; display: flex; justify-content: space-between; align-items: center; padding: 14px 16px; background: var(--surface-low); border: 1px solid var(--slate-border); border-radius: 10px;">
      <span style="font-weight: 800; font-size: 15px;">إجمالي الكمية المطلوبة</span>
      <span class="tabular-nums" style="font-size: 22px; font-weight: 800; color: var(--voco-red);">${Number(order.qty).toLocaleString("en-US")} كرتونة</span>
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

document.getElementById("ordersLedgerBody")?.addEventListener("click", async (e) => {
  const invBtn = e.target.closest("[data-invoice-id]");
  if (invBtn && latestState) {
    const id = invBtn.getAttribute("data-invoice-id");
    openInvoiceModal(latestState.orders.find((o) => o.id === id || o.code === id));
    return;
  }
  const delBtn = e.target.closest("[data-del-order]");
  if (delBtn) {
    await deleteOrder(delBtn.getAttribute("data-del-order"));
    showToast("تم حذف الطلب من السجل");
  }
});

// Production Entry Modal (Admin only)
const prodModal = document.getElementById("productionModal");
const prodForm = document.getElementById("productionForm");

function openProductionModal(productId) {
  if (!store.isAdmin) {
    openAdminAuthModal();
    return;
  }
  if (productId) document.getElementById("prodLineSelect").value = productId;
  document.getElementById("prodDateInput").value = getTodayISO();
  prodModal.showModal();
}

document.getElementById("openProductionBtn")?.addEventListener("click", () => openProductionModal());
document.getElementById("closeProdModalBtn")?.addEventListener("click", () => prodModal.close());
document.getElementById("cancelProdModalBtn")?.addEventListener("click", () => prodModal.close());

prodForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const photoFile = document.getElementById("prodPhotoInput")?.files?.[0] || null;
    await recordWaferProduction({
      productId: document.getElementById("prodLineSelect").value,
      qty: document.getElementById("prodQtyInput").value,
      lineName: document.getElementById("prodShiftLineInput").value.trim(),
      date: document.getElementById("prodDateInput").value,
      plateNumber: document.getElementById("prodPlateInput")?.value.trim() || "",
      fileOrBlob: photoFile
    });
    prodModal.close();
    prodForm.reset();
    showToast(photoFile ? "تم تسجيل الإنتاج وتوثيق الصورة في خزينة الكاميرا وFirebase" : "تم تسجيل إنتاج الويفر وإضافته للرصيد في Firebase");
  } catch (err) {
    showToast(err.message || "حدث خطأ أثناء تسجيل الإنتاج");
  }
});

// Edit Product Modal (Admin only)
const editProdModal = document.getElementById("editProdModal");
function openEditProductModal(prodId) {
  if (!store.isAdmin) {
    openAdminAuthModal();
    return;
  }
  const p = latestState?.waferProducts.find((x) => x.id === prodId);
  if (!p) return;
  document.getElementById("editProdId").value = p.id;
  document.getElementById("editProdName").value = p.name;
  document.getElementById("editProdSub").value = p.subtitle;
  document.getElementById("editProdSpecs").value = p.specs;
  document.getElementById("editProdStock").value = p.stock;
  editProdModal.showModal();
}

document.getElementById("closeEditProdBtn")?.addEventListener("click", () => editProdModal.close());
document.getElementById("cancelEditProdBtn")?.addEventListener("click", () => editProdModal.close());
document.getElementById("editProdForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  await saveWaferProduct({
    id: document.getElementById("editProdId").value,
    name: document.getElementById("editProdName").value,
    subtitle: document.getElementById("editProdSub").value,
    specs: document.getElementById("editProdSpecs").value,
    stock: document.getElementById("editProdStock").value
  });
  editProdModal.close();
  showToast("تم حفظ تعديلات المنتج في Firebase بنجاح");
});
