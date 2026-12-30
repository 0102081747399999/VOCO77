// VOCO ERP — Owner Command Dashboard & Site Settings Controller (settings.html)
import { mountLayout, escapeHtml, showToast, openAdminAuthModal } from "./layout.js";
import {
  subscribe,
  store,
  saveBrandingSettings,
  updateAdminCredentials,
  logoutAdmin,
  updateOrderStatus,
  deleteOrder,
  deleteCameraDocument
} from "./firebase-service.js";

mountLayout({
  activePage: "settings",
  pageTitle: "إدارة الموقع وإعدادات المالك",
  searchPlaceholder: "إعدادات الهوية، الصور، الطلبات، والكاميرا...",
  showHeroBanner: false
});

let populated = false;
let activeVaultFilter = "all";
let latestState = null;

function buildClientWaLink(order) {
  const digits = String(order.phone || "").replace(/[^\d]/g, "");
  if (!digits) return "#";
  const intl = digits.startsWith("0") ? "2" + digits : digits;
  const text = `مرحباً ${order.client}، تم استلام طلبكم رقم ${order.code} (${order.qty} كرتونة ${order.flavor}) في شركة فوكو للصناعات الغذائية (VOCO). حالة الطلب الحالية: ${order.status}.`;
  return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
}

function renderAdminOrders(orders) {
  const body = document.getElementById("adminOrdersBody");
  if (!body) return;
  if (!orders || orders.length === 0) {
    body.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 26px; color: var(--text-muted);">لا توجد طلبات واردة حالياً.</td></tr>`;
    return;
  }

  body.innerHTML = orders
    .map(
      (o) => `
        <tr>
          <td class="tabular-nums" data-label="رقم الطلب" style="font-weight: 700;">${escapeHtml(o.code)}</td>
          <td class="cell-full" data-label="العميل والتواصل">
            <strong style="display: block;">${escapeHtml(o.client)}</strong>
            <span class="tabular-nums" dir="ltr" style="font-size: 12px; color: var(--text-muted);">${escapeHtml(o.phone)} • ${escapeHtml(o.date)}</span>
          </td>
          <td data-label="الصنف المطلوب">${escapeHtml(o.flavor)}</td>
          <td class="tabular-nums" data-label="الكمية" style="font-weight: 800;">${Number(o.qty).toLocaleString("en-US")} كرتونة</td>
          <td data-label="الوجهة">${escapeHtml(o.dest)}</td>
          <td data-label="الحالة">
            <select class="form-control" style="padding: 4px 24px 4px 8px; font-size: 12px; width: auto;" data-adm-order-status="${escapeHtml(o.id || o.code)}" aria-label="حالة الطلب">
              <option value="قيد التنفيذ" ${o.status === "قيد التنفيذ" ? "selected" : ""}>قيد التنفيذ</option>
              <option value="تم التأكيد" ${o.status === "تم التأكيد" ? "selected" : ""}>تم التأكيد</option>
              <option value="تصدير" ${o.status === "تصدير" ? "selected" : ""}>تصدير</option>
              <option value="تم الشحن" ${o.status === "تم الشحن" ? "selected" : ""}>تم الشحن</option>
            </select>
          </td>
          <td class="cell-actions" data-label="إجراء" style="white-space: nowrap;">
            <a href="${buildClientWaLink(o)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm" style="background: #25D366; color: #fff;">واتساب العميل</a>
            <button type="button" class="modal-close-btn" data-adm-del-order="${escapeHtml(o.id || o.code)}" title="حذف الطلب">
              <span class="material-symbols-outlined" style="font-size: 18px; color: var(--critical);" aria-hidden="true">delete</span>
            </button>
          </td>
        </tr>
      `
    )
    .join("");
}

function renderCameraVault(cameraLogs) {
  const grid = document.getElementById("adminCameraGrid");
  if (!grid) return;
  const list = (cameraLogs || []).filter(
    (c) => activeVaultFilter === "all" || c.category === activeVaultFilter
  );

  if (list.length === 0) {
    grid.innerHTML = `<div style="grid-column: 1 / -1; text-align: center; padding: 28px; color: var(--text-muted); border: 1px dashed var(--slate-border-strong); border-radius: 12px;">لا توجد صور في هذا التصنيف بعد — اضغط "تصوير جديد بالكاميرا" لإضافة أول مستند أو صورة سيارة.</div>`;
    return;
  }

  grid.innerHTML = list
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
            ${
              c.photoUrl
                ? `<img src="${escapeHtml(c.photoUrl)}" alt="${escapeHtml(c.title)}" loading="lazy">`
                : `<span class="material-symbols-outlined" style="font-size: 36px; color: #94A3B8;">image</span>`
            }
            <span class="badge badge-navy cam-cat-badge">${escapeHtml(c.categoryLabel)}</span>
          </button>
          <div class="cam-vault-body">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 6px;">
              <strong style="font-size: 14px; line-height: 1.35;">${escapeHtml(c.title)}</strong>
              <button type="button" class="modal-close-btn" data-del-cam="${escapeHtml(c.id)}" title="حذف الصورة">
                <span class="material-symbols-outlined" style="font-size: 17px; color: var(--critical);" aria-hidden="true">delete</span>
              </button>
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 6px; align-items: center;">
              ${c.plateNumber ? `<span class="plate-badge">🚛 ${escapeHtml(c.plateNumber)}</span>` : ""}
              ${c.amountOrQty ? `<span class="badge badge-success">${escapeHtml(c.amountOrQty)}</span>` : ""}
            </div>
            ${c.notes ? `<p style="margin: 0; font-size: 12px; color: var(--text-muted);">${escapeHtml(c.notes)}</p>` : ""}
            <span class="tabular-nums" style="font-size: 11px; color: var(--text-subtle); margin-top: auto;">${escapeHtml(c.date)} • ${escapeHtml(c.timeLabel || "")}</span>
          </div>
        </article>
      `
    )
    .join("");
}

function populateFields(state) {
  latestState = state;
  const gate = document.getElementById("settingsLockedGate");
  const panel = document.getElementById("settingsUnlockedPanel");

  if (!state.isAdmin) {
    gate.hidden = false;
    panel.hidden = true;
    return;
  }

  gate.hidden = true;
  panel.hidden = false;

  const emailEl = document.getElementById("ownerLoggedEmail");
  if (emailEl) emailEl.textContent = state.adminEmail || "حساب المدير";

  // Live Admin KPIs
  const orders = state.orders || [];
  const pendingOrders = orders.filter((o) => o.status !== "تم الشحن").length;
  const setTxt = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.textContent = v;
  };
  setTxt("admKpiOrders", orders.length);
  setTxt("admKpiOrdersPending", `${pendingOrders} قيد التنفيذ`);
  setTxt("admKpiCamera", (state.cameraLogs || []).length);
  setTxt("admKpiLedger", (state.ledger || []).length);
  setTxt("admKpiReviews", (state.reviews || []).length);

  renderAdminOrders(orders);
  renderCameraVault(state.cameraLogs || []);

  // Previews
  const logoPrev = document.getElementById("previewOfficialLogo");
  const heroPrev = document.getElementById("previewHeroBanner");
  const bgPrev = document.getElementById("previewBgBlur");
  if (logoPrev) logoPrev.src = state.branding.logoUrl || "assets/images/voco-official-logo.png";
  if (heroPrev) heroPrev.src = state.branding.heroBannerUrl;
  if (bgPrev) bgPrev.src = state.branding.bgBlurUrl || state.branding.heroBannerUrl;

  if (!populated) {
    populated = true;
    const b = state.branding;
    document.getElementById("setBrandEn").value = b.brandEn || "VOCO";
    document.getElementById("setFactoryName").value = b.factoryName || "";
    document.getElementById("setHeroTitle").value = b.heroTitle || "";
    document.getElementById("setHeroDesc").value = b.heroDesc || "";
    document.getElementById("setLineStatus").value = b.lineStatus || "نشط";
    document.getElementById("setActiveLines").value = b.activeLines || "";
    document.getElementById("setWaNumber").value = b.whatsappNumber || "";
    document.getElementById("setSupportPhone").value = b.supportPhoneDisplay || "";
    document.getElementById("setSupportGreeting").value = b.supportGreeting || "";
    document.getElementById("setWaMsg").value = b.whatsappMessage || "";
    document.getElementById("setCredEmail").value = state.adminEmail || "";
  }
}

subscribe(populateFields);

// Orders inbox actions
document.getElementById("adminOrdersBody")?.addEventListener("change", async (e) => {
  const sel = e.target.closest("[data-adm-order-status]");
  if (!sel) return;
  const id = sel.getAttribute("data-adm-order-status");
  await updateOrderStatus(id, sel.value);
  showToast(`تم تحديث حالة الطلب ${id} إلى: ${sel.value}`);
});

document.getElementById("adminOrdersBody")?.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-adm-del-order]");
  if (!btn) return;
  await deleteOrder(btn.getAttribute("data-adm-del-order"));
  showToast("تم حذف الطلب من الصندوق");
});

// Camera vault filter pills & delete
document.getElementById("adminCamFilterPills")?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-vault-cat]");
  if (!btn) return;
  activeVaultFilter = btn.getAttribute("data-vault-cat");
  document.querySelectorAll("#adminCamFilterPills [data-vault-cat]").forEach((b) => {
    b.classList.toggle("active", b === btn);
  });
  renderCameraVault(latestState?.cameraLogs || []);
});

document.getElementById("adminCameraGrid")?.addEventListener("click", async (e) => {
  const delBtn = e.target.closest("[data-del-cam]");
  if (!delBtn) return;
  await deleteCameraDocument(delBtn.getAttribute("data-del-cam"));
  showToast("تم حذف الصورة من خزينة الكاميرا");
});

// Auth & Settings Forms
document.getElementById("unlockSettingsBtn")?.addEventListener("click", () => {
  openAdminAuthModal();
});

document.getElementById("settingsLogoutBtn")?.addEventListener("click", async () => {
  await logoutAdmin();
  populated = false;
  showToast("تم تسجيل الخروج من لوحة الإدارة");
});

document.getElementById("brandingSettingsForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await saveBrandingSettings({
      brandEn: document.getElementById("setBrandEn").value.trim().toUpperCase() || "VOCO",
      factoryName: document.getElementById("setFactoryName").value.trim(),
      heroTitle: document.getElementById("setHeroTitle").value.trim(),
      heroDesc: document.getElementById("setHeroDesc").value.trim(),
      lineStatus: document.getElementById("setLineStatus").value,
      activeLines: document.getElementById("setActiveLines").value.trim()
    });
    showToast("تم حفظ بيانات الهوية والمصنع وتحديث جميع الصفحات فوراً");
  } catch (err) {
    showToast(err.message || "تعذر الحفظ");
  }
});

document.getElementById("whatsappSettingsForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await saveBrandingSettings({
      whatsappNumber: document.getElementById("setWaNumber").value.replace(/[^\d]/g, ""),
      supportPhoneDisplay: document.getElementById("setSupportPhone").value.trim(),
      supportGreeting: document.getElementById("setSupportGreeting").value.trim(),
      whatsappMessage: document.getElementById("setWaMsg").value.trim()
    });
    showToast("تم حفظ إعدادات الواتساب وخدمة العملاء بنجاح");
  } catch (err) {
    showToast(err.message || "تعذر الحفظ");
  }
});

document.getElementById("adminCredsForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const newEmail = document.getElementById("setCredEmail").value.trim();
  const newPassword = document.getElementById("setCredPass").value;
  try {
    await updateAdminCredentials({ newEmail, newPassword });
    document.getElementById("setCredPass").value = "";
    showToast("تم تحديث إيميل / كلمة السر بنجاح في Firebase");
  } catch (err) {
    showToast(err.message || "تعذر تحديث بيانات الدخول");
  }
});
