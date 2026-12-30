// FOCO ERP — Shared RTL Layout Shell, Navigation, Inline Image Editor, Toast & WhatsApp FAB
// Connects every page to the exact same design system and Firebase state.

import { store, subscribe, uploadAndSaveImage, initDataService } from "./firebase-service.js";

const NAV_ITEMS = [
  { id: "dashboard", href: "index.html", icon: "dashboard", label: "لوحة التحكم الرئيسية" },
  { id: "materials", href: "materials.html", icon: "inventory_2", label: "قسم الخامات والوارد" },
  { id: "products", href: "products.html", icon: "cookie", label: "الإنتاج والويفر والطلبات" },
  { id: "accounting", href: "accounting.html", icon: "receipt_long", label: "الحسابات وسجل الحركة" }
];

const FOCO_LOGO_SVG = `
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="2" y="2" width="20" height="20" rx="4" stroke="#C8102E" stroke-width="2"></rect>
    <path d="M2 9H22M2 15H22M9 2V22M15 2V22" stroke="#141414" stroke-width="1.5"></path>
  </svg>
`;

const WHATSAPP_SVG = `
  <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5l-1.406 5.156 5.281-1.375c1.469.797 3.109 1.219 4.75 1.219 5.516 0 9.969-4.453 9.969-9.969S17.547 2 12.031 2zm5.813 14.125c-.25.703-1.438 1.344-2 1.422-.531.078-1.203.109-1.938-.125-.453-.141-1.031-.344-1.766-.656-3.094-1.344-5.109-4.484-5.266-4.688-.156-.203-1.266-1.688-1.266-3.219s.797-2.281 1.078-2.594c.281-.313.609-.391.813-.391.203 0 .406.016.578.016.188 0 .438-.078.688.516.25.609.859 2.094.938 2.25.078.156.125.344.016.547-.109.203-.156.344-.313.516-.156.172-.328.391-.469.516-.156.156-.313.328-.141.641.172.313.781 1.297 1.672 2.094 1.156 1.031 2.125 1.344 2.438 1.5.313.156.484.125.672-.078.188-.203.766-.891.969-1.203.203-.313.406-.266.688-.156.281.109 1.797.844 2.109 1 .313.156.516.234.594.359.078.125.078.734-.172 1.438z"></path>
  </svg>
`;

export function formatArabicDate() {
  try {
    return new Intl.DateTimeFormat("ar-EG", {
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(new Date());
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
export function showToast(msg, duration = 3000) {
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

// Mount global shell around <main id="pageContent">
export function mountLayout({
  activePage,
  pageTitle,
  searchPlaceholder = "ابحث عن خامة، منتج ويفر، مورد، أو رقم فاتورة...",
  showHeroBanner = false,
  onSearch = null
}) {
  const pageContentEl = document.getElementById("pageContent");
  if (!pageContentEl) return;

  const currentShift = new Date().getHours() < 16 ? "الوردية الصباحية" : "الوردية المسائية";
  const waText = encodeURIComponent(store.branding.whatsappMessage);
  const waHref = `https://wa.me/${store.branding.whatsappNumber}?text=${waText}`;

  const navLinksHtml = NAV_ITEMS.map((item) => {
    const isActive = item.id === activePage;
    return `
      <a href="${item.href}" class="nav-link ${isActive ? "active" : ""}" ${isActive ? 'aria-current="page"' : ""}>
        <span class="material-symbols-outlined" aria-hidden="true">${item.icon}</span>
        <span>${item.label}</span>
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
              <span class="foco-wordmark">FOCO</span>
              <span class="hero-badge-text">نظام إدارة المخزون والمبيعات B2B</span>
            </div>
            <button type="button" class="edit-img-btn" style="position: static;" data-edit-img="hero_banner">
              <span class="material-symbols-outlined" style="font-size: 16px;" aria-hidden="true">photo_camera</span>
              <span>تغيير الصورة</span>
            </button>
          </div>
          <div>
            <h2 class="hero-title">شركة فوكو للصناعات الغذائية — بوابة الإنتاج وتوريد الويفر</h2>
            <p class="hero-desc">متابعة لحظية لأرصدة الخامات، خطوط بسكوت الويفر غير المحشي، وطلبات الموزعين والتصدير مع مزامنة فورية عبر Firebase.</p>
          </div>
        </div>
      </section>
    `
    : "";

  const shell = document.createElement("div");
  shell.className = "erp-shell";
  shell.innerHTML = `
    <input id="globalImagePicker" type="file" accept="image/*" hidden aria-label="اختيار صورة جديدة">

    <!-- Persistent Right-Side Navigation Sidebar (RTL) -->
    <aside class="erp-sidebar" aria-label="القائمة الجانبية">
      <div class="sidebar-brand">
        <a href="index.html" class="foco-logo-card">
          <div class="foco-logo-top">
            <span class="foco-wordmark">FOCO</span>
            ${FOCO_LOGO_SVG}
          </div>
          <span class="foco-subtext">شركة فوكو للصناعات الغذائية</span>
        </a>
      </div>

      <nav class="sidebar-nav" aria-label="التنقل الرئيسي">
        ${navLinksHtml}
      </nav>

      <div class="sidebar-footer">
        <div class="plant-status-box">
          <div class="plant-status-head">
            <span>حالة خطوط الإنتاج</span>
            <span class="badge badge-success" style="font-size: 11px; padding: 2px 8px;">
              <span style="width: 7px; height: 7px; border-radius: 50%; background: var(--success);"></span>
              <span id="sidebarLineStatus">${escapeHtml(store.branding.lineStatus)}</span>
            </span>
          </div>
          <p class="plant-status-title" id="sidebarActiveLines">${escapeHtml(store.branding.activeLines)}</p>
        </div>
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
            <div>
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
              <span id="firebaseSyncText">جاري الاتصال...</span>
            </span>

            <a href="index.html" class="topbar-brand-badge">
              <span class="foco-wordmark">FOCO</span>
              <span class="divider">|</span>
              <span class="brand-ar">شركة فوكو للصناعات الغذائية</span>
            </a>

            <div class="profile-btn" title="مدير المصنع والمخازن">
              <div class="profile-avatar">أم</div>
              <div class="profile-info">
                <p class="profile-name">م. أحمد منصور</p>
                <p class="profile-role">مدير المصنع والمخازن</p>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main class="erp-content" id="erpContentMount">
        ${heroHtml}
      </main>
    </div>

    <!-- Mobile Navigation Drawer -->
    <dialog id="mobileDrawer" class="mobile-drawer" aria-label="قائمة الجوال">
      <div style="display: flex; align-items: center; justify-content: space-between; padding-bottom: 16px; border-bottom: 1px solid rgba(255,255,255,0.1); margin-bottom: 14px;">
        <div class="foco-logo-card" style="padding: 6px 10px; flex: 1;">
          <div class="foco-logo-top">
            <span class="foco-wordmark" style="font-size: 18px;">FOCO</span>
            ${FOCO_LOGO_SVG}
          </div>
          <span class="foco-subtext" style="font-size: 11px;">شركة فوكو للصناعات الغذائية</span>
        </div>
        <button type="button" id="closeDrawerBtn" class="modal-close-btn" style="color: #fff; margin-right: 8px;" aria-label="إغلاق القائمة">
          <span class="material-symbols-outlined" aria-hidden="true">close</span>
        </button>
      </div>
      <nav style="display: flex; flex-direction: column; gap: 6px;">
        ${navLinksHtml}
      </nav>
    </dialog>

    <!-- Floating Modern WhatsApp Contact Button (Left Side) -->
    <div class="wa-fab-wrap no-print">
      <a href="${waHref}" target="_blank" rel="noopener noreferrer" class="wa-fab" aria-label="تواصل معنا عبر واتساب">
        <span class="wa-pulse-ring" aria-hidden="true"></span>
        ${WHATSAPP_SVG}
      </a>
      <span class="wa-tooltip">تواصل معنا عبر واتساب</span>
    </div>
  `;

  // Move page content inside mount point cleanly
  const contentMount = shell.querySelector("#erpContentMount");
  contentMount.appendChild(pageContentEl);
  pageContentEl.hidden = false;

  document.body.prepend(shell);

  // Mobile Drawer bindings
  const drawer = document.getElementById("mobileDrawer");
  document.getElementById("mobileMenuBtn")?.addEventListener("click", () => drawer.showModal());
  document.getElementById("closeDrawerBtn")?.addEventListener("click", () => drawer.close());
  drawer?.addEventListener("click", (e) => {
    if (e.target === drawer) drawer.close();
  });

  // Search input binding
  const searchEl = document.getElementById("globalSearch");
  if (searchEl && typeof onSearch === "function") {
    searchEl.addEventListener("input", () => onSearch(searchEl.value.trim()));
  }

  // Global Inline Image Editing (works on hero banner, raw materials, wafer products)
  const fileInput = document.getElementById("globalImagePicker");
  let activeImgKey = null;

  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-edit-img]");
    if (!btn) return;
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
      showToast("تم تحديث الصورة وحفظها بنجاح في قاعدة البيانات");
    } catch (err) {
      console.error(err);
      showToast("تعذر تحديث الصورة، يرجى المحاولة بصورة أخرى");
    }
  });

  // Keep sync status pill & branding synced in real time
  subscribe((state) => {
    const pill = document.getElementById("firebaseSyncPill");
    const text = document.getElementById("firebaseSyncText");
    if (pill && text) {
      pill.className = `sync-pill ${state.connectionStatus === "connected" ? "connected" : state.connectionStatus === "offline" ? "offline" : ""}`;
      text.textContent =
        state.connectionStatus === "connected"
          ? "Firebase متصل"
          : state.connectionStatus === "offline"
          ? "وضع محلي"
          : "جاري الاتصال...";
      pill.title = state.connectionMessage;
    }

    const heroImg = document.getElementById("heroBannerImg");
    if (heroImg && state.branding?.heroBannerUrl && heroImg.getAttribute("src") !== state.branding.heroBannerUrl) {
      heroImg.src = state.branding.heroBannerUrl;
    }
  });

  // Boot Firebase data service
  initDataService();
}
