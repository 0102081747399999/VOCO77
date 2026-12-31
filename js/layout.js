// VOCO ERP — Shared RTL Layout Shell, Blurred Atmospheric Background,
// Admin Email/Password Auth Modal, Mobile Bottom Nav & WhatsApp Support Widget

import {
  store,
  subscribe,
  uploadAndSaveImage,
  initDataService,
  setupAdminAccount,
  loginAdmin,
  logoutAdmin
} from "./firebase-service.js";
import { mountCameraStudio } from "./camera-studio.js";

const NAV_ITEMS = [
  { id: "dashboard", href: "index.html", icon: "dashboard", label: "لوحة التحكم", short: "الرئيسية" },
  { id: "materials", href: "materials.html", icon: "inventory_2", label: "الخامات والوارد", short: "الخامات" },
  { id: "products", href: "products.html", icon: "cookie", label: "الإنتاج والطلبات", short: "الطلبات" },
  { id: "accounting", href: "accounting.html", icon: "receipt_long", label: "الحسابات والسجل", short: "السجل" },
  { id: "settings", href: "settings.html", icon: "admin_panel_settings", label: "إدارة الموقع", short: "الإدارة" }
];

const getLogoSrc = () => escapeHtml(store.branding.logoUrl || "assets/images/voco-official-logo.png");

const WHATSAPP_SVG = `
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 2.75C6.89 2.75 2.75 6.84 2.75 11.9c0 1.72.48 3.33 1.32 4.71L2.9 21.1l4.64-1.14A9.28 9.28 0 0 0 12 21.05c5.11 0 9.25-4.09 9.25-9.15S17.11 2.75 12 2.75Z" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>
    <path d="M9.38 8.32c-.23-.46-.45-.47-.68-.48-.17-.01-.37-.01-.56-.01-.2 0-.51.07-.77.35-.27.28-1.01.98-1.01 2.38s1.03 2.76 1.18 2.95c.14.19 2 3.17 4.94 4.32 2.44.95 2.94.76 3.47.72.53-.05 1.7-.69 1.94-1.36.24-.66.24-1.23.17-1.35-.07-.12-.27-.19-.56-.34-.3-.14-1.7-.84-1.97-.93-.26-.1-.46-.14-.65.14-.19.29-.75.93-.92 1.13-.17.19-.34.21-.63.07-.29-.15-1.22-.45-2.32-1.43-.86-.76-1.44-1.7-1.6-1.99-.17-.29-.02-.44.13-.59.13-.13.29-.34.44-.5.14-.17.19-.29.29-.48.1-.19.05-.36-.02-.5-.07-.15-.63-1.56-.89-2.12Z" fill="currentColor"/>
  </svg>
`;

export function formatArabicDate() {
  try {
    return new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "long", year: "numeric" }).format(new Date());
  } catch {
    return "30 ديسمبر 2026";
  }
}

export function getTodayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

let toastTimer = null;
export function showToast(msg, duration = 3200) {
  let el = document.getElementById("toastBanner");
  if (!el) {
    el = document.createElement("div");
    el.id = "toastBanner";
    el.className = "toast-banner";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, duration);
}

export function openAdminAuthModal(defaultTab = null) {
  const modal = document.getElementById("adminAuthModal");
  if (!modal) return;
  const tab = defaultTab || (store.adminConfigured === false ? "setup" : "login");
  switchAuthTab(tab);
  document.getElementById("authErrorBox").hidden = true;
  modal.showModal();
}

function switchAuthTab(tab) {
  const loginForm = document.getElementById("adminLoginForm");
  const setupForm = document.getElementById("adminSetupForm");
  const loginBtn = document.getElementById("authTabLogin");
  const setupBtn = document.getElementById("authTabSetup");
  const isLogin = tab === "login";
  loginForm.hidden = !isLogin;
  setupForm.hidden = isLogin;
  loginBtn.classList.toggle("active", isLogin);
  setupBtn.classList.toggle("active", !isLogin);
}

export function buildWhatsAppHref() {
  const num = String(store.branding.whatsappNumber || "201145554163").replace(/[^\d]/g, "");
  const msg = store.branding.whatsappMessage || "مرحباً شركة فوكو للصناعات الغذائية (VOCO)";
  return `https://wa.me/${num}?text=${encodeURIComponent(msg)}`;
}

export function mountLayout({
  activePage,
  pageTitle,
  searchPlaceholder = "ابحث عن خامة، منتج ويفر، مورد، أو طلب...",
  showHeroBanner = false,
  onSearch = null
}) {
  const pageContentEl = document.getElementById("pageContent");
  if (!pageContentEl) return;

  const currentShift = new Date().getHours() < 16 ? "الوردية الصباحية" : "الوردية المسائية";
  const pendingCount = store.orders.filter((o) => o.status !== "تم الشحن").length;

  const buildNavLinks = (cls = "nav-link") =>
    NAV_ITEMS.map((item) => {
      const isActive = item.id === activePage;
      const badge =
        (item.id === "products" || item.id === "settings") && pendingCount > 0
          ? `<span class="nav-badge-count" data-pending-badge>${pendingCount}</span>`
          : "";
      return `
        <a href="${item.href}" class="${cls} ${isActive ? "active" : ""}" ${isActive ? 'aria-current="page"' : ""}>
          <span class="nav-icon-box"><span class="material-symbols-outlined" aria-hidden="true">${item.icon}</span></span>
          <span class="nav-label-text">${item.label}</span>
          ${badge}
        </a>
      `;
    }).join("");

  const mobileBottomLinks = NAV_ITEMS.map((item) => {
    const isActive = item.id === activePage;
    return `
      <a href="${item.href}" class="mobile-bottom-link ${isActive ? "active" : ""}" ${isActive ? 'aria-current="page"' : ""}>
        <span class="material-symbols-outlined" style="font-size: 21px;" aria-hidden="true">${item.icon}</span>
        <span>${item.short}</span>
      </a>
    `;
  }).join("");

  const heroHtml = showHeroBanner
    ? `
      <section class="hero-banner" aria-label="واجهة المصنع">
        <img id="heroBannerImg" data-img-key="hero_banner" src="${escapeHtml(store.branding.heroBannerUrl)}" alt="خطوط إنتاج شركة فوكو للصناعات الغذائية" class="hero-banner-img">
        <div class="hero-banner-overlay"></div>
        <div class="hero-banner-body">
          <div class="hero-top-row">
            <div class="hero-badge">
              <img data-img-key="official_logo" src="${getLogoSrc()}" alt="VOCO" class="hero-badge-logo voco-logo-sync">
              <div class="hero-badge-copy">
                <span class="hero-badge-text" id="heroBadgeSubtext">${escapeHtml(store.branding.factoryName)}</span>
                <span class="hero-badge-sub">نظام إدارة المخزون والإنتاج والمبيعات B2B</span>
              </div>
            </div>
            <button type="button" class="edit-img-btn admin-only" style="position: static;" data-edit-img="hero_banner">
              <span class="material-symbols-outlined" style="font-size: 16px;" aria-hidden="true">photo_camera</span>
              <span>تغيير صورة البانر</span>
            </button>
          </div>
          <div>
            <h2 class="hero-title" id="heroTitleText">${escapeHtml(store.branding.heroTitle)}</h2>
            <p class="hero-desc" id="heroDescText">${escapeHtml(store.branding.heroDesc)}</p>
            <div class="hero-cta-row">
              <a href="products.html" class="btn btn-hero-white">
                <span class="material-symbols-outlined" style="font-size: 18px;" aria-hidden="true">shopping_cart</span>
                <span>اطلب كمية جملة / تصدير</span>
              </a>
              <a href="materials.html" class="btn btn-glass">
                <span class="material-symbols-outlined" style="font-size: 18px;" aria-hidden="true">inventory_2</span>
                <span>قسم الخامات والوارد</span>
              </a>
            </div>
          </div>
        </div>
      </section>
    `
    : "";

  // Global full-site transparent watermark backdrop (Biscuit Factory architectural drawing + Official VOCO Logo + Soft Red/Blue veil)
  const bgLayer = document.createElement("div");
  bgLayer.className = "voco-bg-canvas";
  bgLayer.setAttribute("aria-hidden", "true");
  const initialFactoryBg =
    !store.branding.bgBlurUrl || store.branding.bgBlurUrl === "assets/images/hero-factory.png"
      ? "assets/images/voco-factory-backdrop.png"
      : store.branding.bgBlurUrl;
  bgLayer.innerHTML = `
    <img id="globalBgPhoto" class="voco-bg-photo" src="${escapeHtml(initialFactoryBg)}" alt="">
    <div id="globalBgLogoPattern" class="voco-bg-logo-pattern" style="background-image: url('${getLogoSrc()}');"></div>
    <img id="globalBgLogoCenter" class="voco-bg-logo-center voco-logo-sync" src="${getLogoSrc()}" alt="">
    <div class="voco-bg-mesh"></div>
  `;

  const shell = document.createElement("div");
  shell.className = "erp-shell";
  shell.innerHTML = `
    <input id="globalImagePicker" type="file" accept="image/*" hidden aria-label="اختيار صورة جديدة">

    <!-- Persistent Right-Side Desktop Sidebar (RTL) -->
    <aside class="erp-sidebar" aria-label="القائمة الجانبية">
      <div class="sidebar-brand">
        <a href="index.html" class="sidebar-official-brand" aria-label="شركة فوكو للصناعات الغذائية">
          <div class="sidebar-logo-medallion">
            <img data-img-key="official_logo" src="${getLogoSrc()}" alt="شعار شركة فوكو للصناعات الغذائية" class="voco-logo-sync">
          </div>
          <div class="sidebar-brand-copy">
            <span class="sidebar-brand-title" id="sidebarFactoryName">${escapeHtml(store.branding.factoryName)}</span>
            <span class="sidebar-brand-pill">نظام المصنع والإنتاج • VOCO</span>
          </div>
        </a>
      </div>

      <nav class="sidebar-nav" aria-label="التنقل الرئيسي">
        ${buildNavLinks("nav-link")}
      </nav>

      <div class="sidebar-footer">
        <div class="plant-status-box">
          <div class="plant-status-head">
            <span>حالة خطوط الإنتاج</span>
            <span class="badge badge-success" style="font-size: 11px; padding: 2px 8px;">
              <span style="width: 6px; height: 6px; border-radius: 50%; background: var(--success);"></span>
              <span id="sidebarLineStatus">${escapeHtml(store.branding.lineStatus)}</span>
            </span>
          </div>
          <p class="plant-status-title" id="sidebarActiveLines">${escapeHtml(store.branding.activeLines)}</p>
        </div>

        <button type="button" class="btn btn-primary" data-open-camera="incoming" style="width: 100%; justify-content: center;">
          <span class="material-symbols-outlined" style="font-size: 18px;" aria-hidden="true">photo_camera</span>
          <span>تصوير وارد / عربية / كشف</span>
        </button>

        <button type="button" id="sidebarAuthBtn" class="btn btn-sidebar-outline" style="width: 100%; justify-content: center;">
          <span class="material-symbols-outlined" style="font-size: 18px;" aria-hidden="true">lock</span>
          <span id="sidebarAuthLabel">دخول الإدارة</span>
        </button>
      </div>
    </aside>

    <!-- Main Workspace Area -->
    <div class="erp-main-wrap">
      <header class="erp-topbar">
        <div class="topbar-inner">
          <div class="topbar-title-group">
            <button id="mobileMenuBtn" type="button" class="mobile-menu-btn" aria-label="فتح القائمة">
              <span class="material-symbols-outlined" aria-hidden="true">menu</span>
            </button>
            <a href="index.html" class="mobile-brand-mini" aria-label="الرئيسية VOCO">
              <img data-img-key="official_logo" src="${getLogoSrc()}" alt="VOCO" class="mobile-topbar-logo voco-logo-sync">
            </a>
            <div style="min-width: 0;">
              <h1 class="page-title">${escapeHtml(pageTitle)}</h1>
              <p class="page-subtitle">${currentShift} • ${formatArabicDate()}</p>
            </div>
          </div>

          <div class="topbar-search">
            <span class="material-symbols-outlined" aria-hidden="true">search</span>
            <input id="globalSearch" type="search" placeholder="${escapeHtml(searchPlaceholder)}" autocomplete="off">
          </div>

          <div class="topbar-actions">
            <span id="firebaseSyncPill" class="sync-pill" title="حالة الاتصال بقاعدة بيانات Firebase">
              <span class="sync-dot"></span>
              <span class="sync-label" id="firebaseSyncText">اتصال...</span>
            </span>

            <button type="button" id="headerCameraBtn" class="camera-header-btn" data-open-camera="incoming" title="كاميرا المصنع وتوثيق الواردات والعربيات وتقارير الكاش">
              <span class="material-symbols-outlined" style="font-size: 18px;" aria-hidden="true">photo_camera</span>
              <span class="camera-btn-label">كاميرا التوثيق</span>
            </button>

            <button type="button" id="headerAdminBtn" class="admin-header-btn">
              <span class="material-symbols-outlined" style="font-size: 17px;" aria-hidden="true">admin_panel_settings</span>
              <span id="headerAdminText">دخول الإدارة</span>
            </button>
          </div>
        </div>
      </header>

      <main class="erp-content" id="erpContentMount">
        ${heroHtml}
      </main>
    </div>

    <!-- Mobile App Bottom Navigation Bar -->
    <nav class="mobile-bottom-nav no-print" aria-label="تنقل الجوال السريع">
      ${mobileBottomLinks}
    </nav>

    <!-- Mobile Slide-Over Drawer -->
    <dialog id="mobileDrawer" class="mobile-drawer" aria-label="قائمة الجوال">
      <div style="display: flex; align-items: center; justify-content: space-between; padding-bottom: 14px; border-bottom: 1px solid rgba(29, 78, 216, 0.14); margin-bottom: 12px; gap: 10px;">
        <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1;">
          <img data-img-key="official_logo" src="${getLogoSrc()}" alt="VOCO" class="drawer-logo-img voco-logo-sync">
          <div class="sidebar-brand-copy" style="align-items: flex-start; text-align: right; min-width: 0;">
            <span class="sidebar-brand-title" style="font-size: 13px;">${escapeHtml(store.branding.factoryName)}</span>
            <span class="sidebar-brand-pill">VOCO Official</span>
          </div>
        </div>
        <button type="button" id="closeDrawerBtn" class="modal-close-btn" aria-label="إغلاق القائمة">
          <span class="material-symbols-outlined" aria-hidden="true">close</span>
        </button>
      </div>
      <nav style="display: flex; flex-direction: column; gap: 6px;">
        ${buildNavLinks("nav-link")}
      </nav>
      <div style="margin-top: 20px; padding-top: 14px; border-top: 1px solid rgba(29, 78, 216, 0.14); display: flex; flex-direction: column; gap: 8px;">
        <button type="button" class="btn btn-sidebar-outline" data-open-camera="incoming" style="width: 100%;">
          <span class="material-symbols-outlined" style="font-size: 18px;" aria-hidden="true">photo_camera</span>
          <span>تصوير وارد / عربية / كشف</span>
        </button>
        <button type="button" id="drawerAuthBtn" class="btn btn-primary" style="width: 100%;">
          <span class="material-symbols-outlined" style="font-size: 18px;" aria-hidden="true">lock</span>
          <span id="drawerAuthLabel">دخول الإدارة</span>
        </button>
      </div>
    </dialog>

    <!-- Admin Email & Password Login / First-Time Setup Modal -->
    <dialog id="adminAuthModal" class="erp-modal" aria-label="تسجيل دخول الإدارة">
      <div class="modal-header">
        <div style="display: flex; align-items: center; gap: 10px;">
          <img data-img-key="official_logo" src="${getLogoSrc()}" alt="VOCO" class="voco-modal-logo voco-logo-sync">
          <div>
            <h2 class="modal-title">لوحة تحكم المالك والإدارة</h2>
            <p class="modal-desc">أدخل بريدك وكلمة السر لتعديل الموقع والصور والطلبات بنفسك.</p>
          </div>
        </div>
        <button type="button" id="closeAuthModalBtn" class="modal-close-btn" aria-label="إغلاق">
          <span class="material-symbols-outlined" aria-hidden="true">close</span>
        </button>
      </div>
      <div class="modal-body">
        <div class="auth-tabs" role="tablist">
          <button type="button" id="authTabLogin" class="auth-tab active">تسجيل الدخول</button>
          <button type="button" id="authTabSetup" class="auth-tab">إعداد حساب المدير</button>
        </div>

        <div id="authErrorBox" hidden style="background: var(--critical-bg); color: var(--critical-text); padding: 10px 12px; border-radius: 8px; font-size: 12.5px; font-weight: 700; margin-bottom: 12px;"></div>

        <form id="adminLoginForm" class="form-stack">
          <div class="form-group">
            <label for="loginEmail" class="form-label">البريد الإلكتروني للمدير</label>
            <input id="loginEmail" type="email" dir="ltr" required placeholder="admin@voco-food.com" class="form-control">
          </div>
          <div class="form-group">
            <label for="loginPassword" class="form-label">كلمة السر</label>
            <input id="loginPassword" type="password" dir="ltr" required placeholder="••••••••" class="form-control">
          </div>
          <button type="submit" class="btn btn-primary" style="width: 100%; padding: 11px;">
            <span class="material-symbols-outlined" style="font-size: 18px;" aria-hidden="true">login</span>
            <span>دخول لوحة الإدارة</span>
          </button>
        </form>

        <form id="adminSetupForm" class="form-stack" hidden>
          <div style="background: rgba(27, 75, 143, 0.08); border: 1px solid rgba(27, 75, 143, 0.22); color: var(--voco-navy); padding: 10px 12px; border-radius: 8px; font-size: 12px; font-weight: 600;">
            حدد إيميلك وكلمة السر الخاصة بك لتفعيل وضع المالك والقدرة على تعديل الموقع، الصور، المنتجات، ومتابعة الطلبات دون الرجوع لمبرمج.
          </div>
          <div class="form-group">
            <label for="setupEmail" class="form-label">البريد الإلكتروني الجديد للمالك</label>
            <input id="setupEmail" type="email" dir="ltr" required placeholder="owner@voco-food.com" class="form-control">
          </div>
          <div class="form-group">
            <label for="setupPassword" class="form-label">كلمة السر (6 أحرف على الأقل)</label>
            <input id="setupPassword" type="password" dir="ltr" minlength="6" required placeholder="اختر كلمة سر قوية" class="form-control">
          </div>
          <div class="form-group">
            <label for="setupPasswordConfirm" class="form-label">تأكيد كلمة السر</label>
            <input id="setupPasswordConfirm" type="password" dir="ltr" minlength="6" required placeholder="أعد كتابة كلمة السر" class="form-control">
          </div>
          <button type="submit" class="btn btn-dark" style="width: 100%; padding: 11px;">
            <span class="material-symbols-outlined" style="font-size: 18px;" aria-hidden="true">verified_user</span>
            <span>حفظ وتفعيل حساب المدير</span>
          </button>
        </form>
      </div>
    </dialog>

    <!-- Floating Modern WhatsApp Button + Quick Customer Service Popover (Left Side) -->
    <div id="waPopover" class="wa-popover no-print" hidden>
      <div class="wa-popover-head">
        <div>
          <strong style="display: block; font-size: 14px;">خدمة عملاء VOCO</strong>
          <span style="font-size: 11.5px; opacity: 0.9;">متاحون الآن للرد على استفساراتكم</span>
        </div>
        <button type="button" id="closeWaPopover" class="modal-close-btn" style="color: #fff;" aria-label="إغلاق">
          <span class="material-symbols-outlined" style="font-size: 18px;" aria-hidden="true">close</span>
        </button>
      </div>
      <div class="wa-popover-body">
        <div class="wa-msg-bubble" id="waPopoverGreeting">${escapeHtml(store.branding.supportGreeting)}</div>
        <div style="font-size: 12.5px; color: var(--text-muted); display: flex; justify-content: space-between; align-items: center;">
          <span>رقم التواصل المباشر:</span>
          <strong class="tabular-nums" dir="ltr" id="waPopoverPhone">${escapeHtml(store.branding.supportPhoneDisplay)}</strong>
        </div>
        <a id="waDirectLaunch" href="${buildWhatsAppHref()}" target="_blank" rel="noopener noreferrer" class="btn" style="background: #25D366; color: #fff; width: 100%;">
          ${WHATSAPP_SVG}
          <span>بدء محادثة واتساب الآن</span>
        </a>
      </div>
    </div>

    <div class="wa-fab-wrap no-print">
      <button type="button" id="waFabToggle" class="wa-fab" aria-label="تواصل معنا عبر واتساب">
        <span class="wa-pulse-ring" aria-hidden="true"></span>
        <span class="wa-online-dot" aria-hidden="true"></span>
        <span class="wa-icon-glyph">${WHATSAPP_SVG}</span>
        <span class="wa-fab-text">واتساب</span>
      </button>
      <span class="wa-tooltip">خدمة العملاء • رد فوري</span>
    </div>
  `;

  const contentMount = shell.querySelector("#erpContentMount");
  contentMount.appendChild(pageContentEl);
  pageContentEl.hidden = false;

  const footerEl = document.createElement("footer");
  footerEl.className = "erp-footer card no-print";
  footerEl.setAttribute("aria-label", "تذييل شركة فوكو للصناعات الغذائية");
  footerEl.innerHTML = `
    <div class="footer-top">
      <div class="footer-brand">
        <img data-img-key="official_logo" src="${getLogoSrc()}" alt="VOCO" class="footer-logo-img voco-logo-sync">
        <div class="footer-brand-copy">
          <strong class="footer-brand-title">${escapeHtml(store.branding.factoryName)}</strong>
          <span class="footer-flavors">
            <span><i style="background:#0F294A;"></i> شوكولاتة</span>
            <span><i style="background:#1D4ED8;"></i> فانيليا</span>
            <span><i style="background:#C8102E;"></i> فراولة</span>
          </span>
        </div>
      </div>
      <nav class="footer-links" aria-label="روابط سريعة">
        ${NAV_ITEMS.map((item) => `<a href="${item.href}">${item.label}</a>`).join("")}
      </nav>
    </div>
    <div class="footer-bottom">
      <p class="footer-policies">سياسة الجودة والسلامة الغذائية • خصوصية الطلبات والعملاء • شروط التوريد والتصدير</p>
      <p class="footer-copy">© 2026 شركة فوكو للصناعات الغذائية (VOCO) — جميع الحقوق محفوظة</p>
    </div>
  `;
  contentMount.appendChild(footerEl);

  document.body.prepend(shell);
  document.body.prepend(bgLayer);

  // Mobile Drawer bindings
  const drawer = document.getElementById("mobileDrawer");
  document.getElementById("mobileMenuBtn")?.addEventListener("click", () => drawer.showModal());
  document.getElementById("closeDrawerBtn")?.addEventListener("click", () => drawer.close());
  drawer?.addEventListener("click", (e) => {
    if (e.target === drawer) drawer.close();
  });

  // WhatsApp Popover toggle
  const waPop = document.getElementById("waPopover");
  document.getElementById("waFabToggle")?.addEventListener("click", () => {
    waPop.hidden = !waPop.hidden;
  });
  document.getElementById("closeWaPopover")?.addEventListener("click", () => {
    waPop.hidden = true;
  });

  // Search input binding
  const searchEl = document.getElementById("globalSearch");
  if (searchEl && typeof onSearch === "function") {
    searchEl.addEventListener("input", () => onSearch(searchEl.value.trim()));
  }

  // Admin Auth bindings
  const authModal = document.getElementById("adminAuthModal");
  const authErr = document.getElementById("authErrorBox");
  const showAuthErr = (msg) => {
    authErr.textContent = msg;
    authErr.hidden = false;
  };

  async function handleAuthTrigger() {
    if (drawer?.open) drawer.close();
    if (store.isAdmin) {
      if (activePage !== "settings") {
        window.location.href = "settings.html";
      } else {
        await logoutAdmin();
        showToast("تم تسجيل الخروج من وضع الإدارة");
      }
    } else {
      openAdminAuthModal();
    }
  }

  document.getElementById("headerAdminBtn")?.addEventListener("click", handleAuthTrigger);
  document.getElementById("sidebarAuthBtn")?.addEventListener("click", handleAuthTrigger);
  document.getElementById("drawerAuthBtn")?.addEventListener("click", handleAuthTrigger);
  document.getElementById("closeAuthModalBtn")?.addEventListener("click", () => authModal.close());
  document.getElementById("authTabLogin")?.addEventListener("click", () => switchAuthTab("login"));
  document.getElementById("authTabSetup")?.addEventListener("click", () => switchAuthTab("setup"));

  document.getElementById("adminLoginForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    authErr.hidden = true;
    try {
      await loginAdmin({
        email: document.getElementById("loginEmail").value,
        password: document.getElementById("loginPassword").value
      });
      authModal.close();
      showToast("مرحباً بك! تم تفعيل صلاحيات المالك وتعديل الموقع");
    } catch (err) {
      showAuthErr(err.message || "بيانات الدخول غير صحيحة");
    }
  });

  document.getElementById("adminSetupForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    authErr.hidden = true;
    const p1 = document.getElementById("setupPassword").value;
    const p2 = document.getElementById("setupPasswordConfirm").value;
    if (p1 !== p2) {
      showAuthErr("كلمتا السر غير متطابقتين");
      return;
    }
    try {
      await setupAdminAccount({
        email: document.getElementById("setupEmail").value,
        password: p1
      });
      authModal.close();
      showToast("تم إنشاء وتفعيل حساب المدير بنجاح! يمكنك الآن تعديل الموقع بحرية.");
    } catch (err) {
      showAuthErr(err.message || "تعذر إنشاء الحساب");
    }
  });

  // Global Inline Image Editing (admin-only gated!)
  const fileInput = document.getElementById("globalImagePicker");
  let activeImgKey = null;

  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-edit-img]");
    if (!btn) return;
    if (!store.isAdmin) {
      openAdminAuthModal();
      showToast("سجّل دخول الإدارة لتعديل الصور");
      return;
    }
    activeImgKey = btn.getAttribute("data-edit-img");
    fileInput.value = "";
    fileInput.click();
  });

  fileInput.addEventListener("change", async function () {
    const file = this.files && this.files[0];
    if (!file || !activeImgKey) return;
    showToast("جاري رفع الصورة وحفظها في Firebase...");
    try {
      const url = await uploadAndSaveImage({ imgKey: activeImgKey, file });
      document.querySelectorAll(`[data-img-key="${activeImgKey}"]`).forEach((img) => {
        img.src = url;
      });
      if (activeImgKey === "bg_blur") {
        const bgEl = document.getElementById("globalBgPhoto");
        if (bgEl) bgEl.src = url;
      }
      showToast("تم تحديث الصورة وحفظها بنجاح في قاعدة البيانات");
    } catch (err) {
      console.error(err);
      showToast("تعذر تحديث الصورة، يرجى المحاولة بصورة أخرى");
    }
  });

  // Real-time alert when a client submits a new order while owner is viewing!
  window.addEventListener("voco:new-order", (e) => {
    const o = e.detail;
    if (o?.client) {
      showToast(`طلب جديد وصل الآن: ${o.client} — ${o.qty} كرتونة (${o.flavor})`, 5500);
    }
  });

  window.addEventListener("voco:new-camera-log", (e) => {
    const c = e.detail;
    if (c?.title) {
      showToast(`تم حفظ توثيق كاميرا جديد: ${c.title}`, 4500);
    }
  });

  // Mount global Camera Studio & Lightbox Photo Viewer
  mountCameraStudio({ showToast, openAdminAuthModal, escapeHtml });

  // Reactive sync with Firebase state
  subscribe((state) => {
    document.body.classList.toggle("is-admin", Boolean(state.isAdmin));

    const pill = document.getElementById("firebaseSyncPill");
    const text = document.getElementById("firebaseSyncText");
    if (pill && text) {
      pill.className = `sync-pill ${state.connectionStatus === "connected" ? "connected" : state.connectionStatus === "offline" ? "offline" : ""}`;
      text.textContent =
        state.connectionStatus === "connected"
          ? "Firebase متصل"
          : state.connectionStatus === "offline"
          ? "وضع محلي"
          : "اتصال...";
      pill.title = state.connectionMessage;
    }

    // Update Admin buttons
    const hBtn = document.getElementById("headerAdminBtn");
    const hTxt = document.getElementById("headerAdminText");
    const sLbl = document.getElementById("sidebarAuthLabel");
    const dLbl = document.getElementById("drawerAuthLabel");
    if (state.isAdmin) {
      hBtn?.classList.add("logged-in");
      if (hTxt) hTxt.textContent = activePage === "settings" ? "تسجيل الخروج" : "وضع المدير نشط";
      if (sLbl) sLbl.textContent = activePage === "settings" ? "تسجيل الخروج" : "إعدادات المالك";
      if (dLbl) dLbl.textContent = activePage === "settings" ? "تسجيل الخروج" : "إعدادات المالك";
    } else {
      hBtn?.classList.remove("logged-in");
      if (hTxt) hTxt.textContent = "دخول الإدارة";
      if (sLbl) sLbl.textContent = "دخول الإدارة";
      if (dLbl) dLbl.textContent = "دخول الإدارة";
    }

    // Update dynamic branding
    const b = state.branding;
    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el && val !== undefined) el.textContent = val;
    };
    setTxt("sidebarWordmark", b.brandEn || "VOCO");
    setTxt("sidebarFactoryName", b.factoryName);
    setTxt("sidebarLineStatus", b.lineStatus);
    setTxt("sidebarActiveLines", b.activeLines);
    setTxt("heroBadgeSubtext", b.factoryName);
    setTxt("heroTitleText", b.heroTitle);
    setTxt("heroDescText", b.heroDesc);
    setTxt("waPopoverGreeting", b.supportGreeting);
    setTxt("waPopoverPhone", b.supportPhoneDisplay);

    const waLaunch = document.getElementById("waDirectLaunch");
    if (waLaunch) waLaunch.href = buildWhatsAppHref();

    const logoSrc = b.logoUrl || "assets/images/voco-official-logo.png";
    document.querySelectorAll(".voco-logo-sync").forEach((img) => {
      if (img.getAttribute("src") !== logoSrc) img.src = logoSrc;
    });
    const bgLogoPattern = document.getElementById("globalBgLogoPattern");
    if (bgLogoPattern) {
      bgLogoPattern.style.backgroundImage = `url('${logoSrc}')`;
    }

    const heroImg = document.getElementById("heroBannerImg");
    if (heroImg && b.heroBannerUrl && heroImg.getAttribute("src") !== b.heroBannerUrl) {
      heroImg.src = b.heroBannerUrl;
    }
    const bgPhoto = document.getElementById("globalBgPhoto");
    const targetBg =
      !b.bgBlurUrl || b.bgBlurUrl === "assets/images/hero-factory.png"
        ? "assets/images/voco-factory-backdrop.png"
        : b.bgBlurUrl;
    if (bgPhoto && targetBg && bgPhoto.getAttribute("src") !== targetBg) {
      bgPhoto.src = targetBg;
    }
    const showcaseImg = document.getElementById("showcaseBoxesImg");
    const targetShowcase = b.showcaseBoxesUrl || "assets/images/voco-boxes-showcase.jpg";
    if (showcaseImg && showcaseImg.getAttribute("src") !== targetShowcase) {
      showcaseImg.src = targetShowcase;
    }

    const pendingNow = state.orders.filter((o) => o.status !== "تم الشحن").length;
    document.querySelectorAll("[data-pending-badge]").forEach((badgeEl) => {
      badgeEl.textContent = pendingNow;
      badgeEl.hidden = pendingNow <= 0;
    });
  });

  initDataService();
}
