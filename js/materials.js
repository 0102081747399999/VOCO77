// VOCO ERP — Raw Materials Inventory & Incoming Ledger Controller (materials.html)
import { mountLayout, escapeHtml, showToast, getTodayISO, openAdminAuthModal } from "./layout.js";
import { subscribe, store, recordMaterialMovement, saveMaterialSettings, deleteMaterial } from "./firebase-service.js";

let activeFilter = "all";
let searchQuery = "";
let latestState = null;

mountLayout({
  activePage: "materials",
  pageTitle: "قسم الخامات والوارد",
  searchPlaceholder: "ابحث باسم الخامة أو المورد...",
  showHeroBanner: false,
  onSearch: (q) => {
    searchQuery = q.toLowerCase();
    renderMaterials();
  }
});

const CATEGORY_LABELS = {
  all: "الكل",
  basic: "خامات أساسية",
  oils: "زيوت وسمنة وليسيسين",
  essences: "الأسانسات والنكهات",
  colors: "الألوان الصناعية"
};

function renderMaterials() {
  if (!latestState) return;
  const grid = document.getElementById("materialsGrid");
  const summaryBar = document.getElementById("materialsSummary");
  const all = latestState.rawMaterials;

  const lowItems = all.filter((m) => Number(m.qty) <= Number(m.min)).length;
  const outItems = all.filter((m) => Number(m.qty) <= 0).length;

  if (summaryBar) {
    summaryBar.innerHTML = `
      <span class="badge badge-neutral">إجمالي الأصناف: <strong class="tabular-nums">${all.length}</strong></span>
      <span class="badge ${lowItems > 0 ? "badge-warning" : "badge-success"}">منخفضة الرصيد: <strong class="tabular-nums">${lowItems}</strong></span>
      <span class="badge ${outItems > 0 ? "badge-critical" : "badge-success"}">نافذة: <strong class="tabular-nums">${outItems}</strong></span>
    `;
  }

  document.querySelectorAll(".mat-filter-btn").forEach((btn) => {
    const cat = btn.getAttribute("data-cat");
    const count = cat === "all" ? all.length : all.filter((m) => m.cat === cat).length;
    btn.textContent = `${CATEGORY_LABELS[cat]} (${count})`;
  });

  const filtered = all.filter((m) => {
    const catMatch = activeFilter === "all" || m.cat === activeFilter;
    const searchMatch =
      !searchQuery ||
      m.name.toLowerCase().includes(searchQuery) ||
      m.supplier.toLowerCase().includes(searchQuery) ||
      m.unitWeight.toLowerCase().includes(searchQuery);
    return catMatch && searchMatch;
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="card card-pad" style="grid-column: 1 / -1; text-align: center; color: var(--text-muted);">لا توجد خامات مطابقة للتصفية الحالية.</div>`;
    return;
  }

  grid.innerHTML = filtered
    .map((m) => {
      const qtyNum = Number(m.qty) || 0;
      const minNum = Number(m.min) || 0;
      const isOut = qtyNum <= 0;
      const isLow = qtyNum > 0 && qtyNum <= minNum;
      const statusClass = isOut ? "badge-critical" : isLow ? "badge-warning" : "badge-success";
      const statusText = isOut ? "نفذ من المخزن" : isLow ? "رصيد منخفض" : "متوفر بالمخزن";

      return `
        <article class="card material-card">
          <div class="img-editable-wrap">
            <img data-img-key="${escapeHtml(m.imgKey)}" src="${escapeHtml(m.imgUrl)}" alt="${escapeHtml(m.name)}" loading="lazy">
            <button type="button" class="edit-img-btn admin-only" data-edit-img="${escapeHtml(m.imgKey)}">
              <span class="material-symbols-outlined" style="font-size: 15px;" aria-hidden="true">photo_camera</span>
              <span>تغيير الصورة</span>
            </button>
            <span class="badge ${statusClass} card-status-badge">${statusText}</span>
          </div>

          <div class="material-body">
            <div>
              <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 8px;">
                <h3 class="material-title">${escapeHtml(m.name)}</h3>
                <button type="button" class="modal-close-btn admin-only" title="تعديل بيانات الخامة" data-edit-mat="${escapeHtml(m.id)}">
                  <span class="material-symbols-outlined" style="font-size: 18px;" aria-hidden="true">settings</span>
                </button>
              </div>
              <p class="material-supplier">المورد: ${escapeHtml(m.supplier)}</p>
            </div>

            <div class="material-stats">
              <div>
                <span class="stat-caption">الرصيد الحالي</span>
                <span class="stat-val tabular-nums">${qtyNum.toLocaleString("en-US")} <small style="font-family: var(--font-ar); font-weight: 600;">${escapeHtml(m.unit)}</small></span>
                <span class="stat-sub">${escapeHtml(m.subQty || "")}</span>
              </div>
              <div>
                <span class="stat-caption">وزن الوحدة / التعبئة</span>
                <span class="stat-val" style="font-size: 13.5px; font-weight: 600;">${escapeHtml(m.unitWeight)}</span>
                <span class="stat-sub tabular-nums">آخر حركة: ${escapeHtml(m.date)}</span>
              </div>
            </div>

            <div class="material-alert-row">
              <span>حد التنبيه الأدنى: <strong class="tabular-nums" style="color: var(--charcoal);">${minNum} ${escapeHtml(m.unit)}</strong></span>
              <span class="badge badge-navy" style="font-size: 11px;">${escapeHtml(CATEGORY_LABELS[m.cat] || m.cat)}</span>
            </div>

            <div class="material-actions admin-only">
              <button type="button" class="btn btn-primary" data-stock-op="incoming" data-mat-id="${escapeHtml(m.id)}">
                تسجيل وارد جديد
              </button>
              <button type="button" class="btn btn-outline" data-stock-op="outgoing" data-mat-id="${escapeHtml(m.id)}">
                منصرف للإنتاج
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

subscribe((state) => {
  latestState = state;
  renderMaterials();
});

document.querySelectorAll(".mat-filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    activeFilter = btn.getAttribute("data-cat");
    document.querySelectorAll(".mat-filter-btn").forEach((b) => b.classList.toggle("active", b === btn));
    renderMaterials();
  });
});

// Stock Movement Modal
const stockModal = document.getElementById("stockModal");
const stockForm = document.getElementById("stockForm");

function openStockModal(opType, matId) {
  if (!store.isAdmin) {
    openAdminAuthModal();
    return;
  }
  if (!latestState) return;
  const sel = document.getElementById("stockMatSelect");
  sel.innerHTML = latestState.rawMaterials
    .map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)} (${m.qty} ${escapeHtml(m.unit)})</option>`)
    .join("");
  if (matId) sel.value = matId;

  const selectedMat = latestState.rawMaterials.find((m) => m.id === (matId || sel.value));
  document.getElementById("stockOpType").value = opType;
  document.getElementById("stockModalTitle").textContent =
    opType === "incoming" ? "تسجيل وارد خامات جديد" : "تسجيل منصرف خامات للإنتاج";
  document.getElementById("stockPartnerLabel").textContent =
    opType === "incoming" ? "اسم المورد" : "خط الإنتاج / القسم المستلم";
  document.getElementById("stockPartnerInput").value =
    opType === "incoming" ? selectedMat?.supplier || "مطاحن مصر الوسطى" : "خط إنتاج ويفر 1";
  document.getElementById("stockDateInput").value = getTodayISO();
  stockModal.showModal();
}

document.getElementById("openTopIncomingBtn")?.addEventListener("click", () => openStockModal("incoming"));
document.getElementById("closeStockModalBtn")?.addEventListener("click", () => stockModal.close());
document.getElementById("cancelStockModalBtn")?.addEventListener("click", () => stockModal.close());

stockForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const photoFile = document.getElementById("stockPhotoInput")?.files?.[0] || null;
    await recordMaterialMovement({
      materialId: document.getElementById("stockMatSelect").value,
      opType: document.getElementById("stockOpType").value,
      qty: parseFloat(document.getElementById("stockQtyInput").value),
      partner: document.getElementById("stockPartnerInput").value.trim(),
      date: document.getElementById("stockDateInput").value,
      plateNumber: document.getElementById("stockPlateInput")?.value.trim() || "",
      fileOrBlob: photoFile
    });
    stockModal.close();
    stockForm.reset();
    showToast(photoFile ? "تم حفظ الحركة وتوثيق الصورة في خزينة الكاميرا وFirebase" : "تم تحديث رصيد الخامة وتسجيل القيد في Firebase بنجاح");
  } catch (err) {
    showToast(err.message || "تعذر حفظ الحركة");
  }
});

// Add / Edit Raw Material Settings Modal
const matSettingsModal = document.getElementById("matSettingsModal");
const matSettingsForm = document.getElementById("matSettingsForm");

function openSettingsModal(matId = "") {
  if (!store.isAdmin) {
    openAdminAuthModal();
    return;
  }
  const mat = matId && latestState ? latestState.rawMaterials.find((m) => m.id === matId) : null;
  document.getElementById("matSettingsTitle").textContent = mat ? "تعديل بيانات الخامة" : "إضافة خامة جديدة";
  document.getElementById("setMatId").value = mat?.id || "";
  document.getElementById("setMatName").value = mat?.name || "";
  document.getElementById("setMatCat").value = mat?.cat || "basic";
  document.getElementById("setMatUnit").value = mat?.unit || "طن";
  document.getElementById("setMatQty").value = mat?.qty ?? 0;
  document.getElementById("setMatMin").value = mat?.min ?? 5;
  document.getElementById("setMatWeightLabel").value = mat?.unitWeight || "50 كجم / شكارة";
  document.getElementById("setMatBagKg").value = mat?.bagWeightKg ?? 50;
  document.getElementById("setMatSupplier").value = mat?.supplier || "";

  const imgRow = document.getElementById("setMatImgRow");
  const imgBtn = document.getElementById("setMatChangeImgBtn");
  if (imgRow && imgBtn) {
    if (mat?.imgKey) {
      imgRow.style.display = "flex";
      imgBtn.setAttribute("data-edit-img", mat.imgKey);
    } else {
      imgRow.style.display = "none";
    }
  }
  const delBtn = document.getElementById("deleteMatBtn");
  if (delBtn) delBtn.hidden = !mat;

  matSettingsModal.showModal();
}

document.getElementById("openAddMaterialBtn")?.addEventListener("click", () => openSettingsModal(""));
document.getElementById("closeSettingsModalBtn")?.addEventListener("click", () => matSettingsModal.close());
document.getElementById("cancelSettingsModalBtn")?.addEventListener("click", () => matSettingsModal.close());

document.getElementById("deleteMatBtn")?.addEventListener("click", async () => {
  const id = document.getElementById("setMatId").value;
  if (!id) return;
  await deleteMaterial(id);
  matSettingsModal.close();
  showToast("تم حذف الخامة من المخزن");
});

matSettingsForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await saveMaterialSettings({
      id: document.getElementById("setMatId").value || undefined,
      name: document.getElementById("setMatName").value,
      cat: document.getElementById("setMatCat").value,
      unit: document.getElementById("setMatUnit").value,
      qty: parseFloat(document.getElementById("setMatQty").value) || 0,
      min: parseFloat(document.getElementById("setMatMin").value) || 0,
      unitWeight: document.getElementById("setMatWeightLabel").value,
      bagWeightKg: parseFloat(document.getElementById("setMatBagKg").value) || 50,
      supplier: document.getElementById("setMatSupplier").value
    });
    matSettingsModal.close();
    showToast("تم حفظ بيانات الخامة في Firebase بنجاح");
  } catch (err) {
    showToast(err.message || "حدث خطأ أثناء الحفظ");
  }
});

document.getElementById("materialsGrid")?.addEventListener("click", (e) => {
  const stockBtn = e.target.closest("[data-stock-op]");
  if (stockBtn) {
    openStockModal(stockBtn.getAttribute("data-stock-op"), stockBtn.getAttribute("data-mat-id"));
    return;
  }
  const editBtn = e.target.closest("[data-edit-mat]");
  if (editBtn) {
    openSettingsModal(editBtn.getAttribute("data-edit-mat"));
  }
});
