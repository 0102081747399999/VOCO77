// VOCO ERP — Owner Self-Service Admin & Site Settings Hub (settings.html)
import { mountLayout, showToast, openAdminAuthModal } from "./layout.js";
import {
  subscribe,
  store,
  saveBrandingSettings,
  updateAdminCredentials,
  logoutAdmin
} from "./firebase-service.js";

mountLayout({
  activePage: "settings",
  pageTitle: "إدارة الموقع وإعدادات المالك",
  searchPlaceholder: "إعدادات الهوية، الصور، الواتساب، وكلمة السر...",
  showHeroBanner: false
});

let populated = false;

function populateFields(state) {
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
