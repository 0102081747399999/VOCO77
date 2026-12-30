// VOCO ERP — Integrated Factory Camera Studio & Fullscreen Photo Viewer
// Allows the Manager to photograph incoming shipments, outgoing products, delivery trucks & license plates,
// daily cash reports, and paper ledger sheets — and save them permanently to Firebase.

import { store, CAMERA_CATEGORIES, saveCameraDocument } from "./firebase-service.js";

let _showToast = () => {};
let _openAdminAuthModal = () => {};
let _escapeHtml = (s) => String(s ?? "");

let liveStream = null;
let currentFacing = "environment";
let activeCategory = "incoming";
let capturedFileOrBlob = null;
let previewObjectUrl = null;
let studioMounted = false;

const CATEGORY_META = {
  incoming: {
    label: "واردات داخلة",
    icon: "local_shipping",
    titlePh: "مثال: توريد دقيق فاخر — شحنة صباحية",
    qtyLabel: "الكمية / الوزن (اختياري)",
    qtyPh: "مثال: 10 طن أو 200 شكارة",
    plateLabel: "نمرة العربية / اسم السائق (اختياري)",
    platePh: "مثال: ق ر ب 8451 — سائق محمد",
    autoLedger: true
  },
  outgoing: {
    label: "منتجات طالعة",
    icon: "outbound",
    titlePh: "مثال: خروج طلبية ويفر شوكولاتة للتوزيع",
    qtyLabel: "عدد الكراتين (اختياري)",
    qtyPh: "مثال: 1,500 كرتونة",
    plateLabel: "نمرة العربية / اسم السائق (اختياري)",
    platePh: "مثال: أ ج د 3920 — شركة الدلتا",
    autoLedger: true
  },
  truck_plate: {
    label: "عربية ونمرة السيارة",
    icon: "airport_shuttle",
    titlePh: "مثال: دخول سيارة نقل خامات لبوابة المصنع",
    qtyLabel: "الحمولة / الوزن بالميزان (اختياري)",
    qtyPh: "مثال: 12.5 طن صافي",
    plateLabel: "نمرة العربية (موصى به)",
    platePh: "مثال: ط ن س 4729",
    autoLedger: true
  },
  cash_report: {
    label: "تقرير الكاش والخزينة",
    icon: "payments",
    titlePh: "مثال: تقرير تقفيل الكاش والخزينة اليومي",
    qtyLabel: "إجمالي مبلغ الكاش / الخزينة (اختياري)",
    qtyPh: "مثال: 48,500 جنيه",
    plateLabel: "اسم المسؤول / الوردية (اختياري)",
    platePh: "مثال: أمين الخزينة — الوردية المسائية",
    autoLedger: false
  },
  ledger_sheet: {
    label: "كشف / مستند ورقي",
    icon: "description",
    titlePh: "مثال: كشف استلام خامات موقع أو فاتورة مورد",
    qtyLabel: "إجمالي الكشف / المبلغ أو الكمية (اختياري)",
    qtyPh: "مثال: 12 صنف / 62,000 جنيه",
    plateLabel: "رقم الكشف أو اسم الجهة (اختياري)",
    platePh: "مثال: فاتورة #408 — مطاحن مصر",
    autoLedger: true
  }
};

function stopLiveStream() {
  if (liveStream) {
    try {
      liveStream.getTracks().forEach((t) => t.stop());
    } catch {
      // Ignore
    }
    liveStream = null;
  }
  const video = document.getElementById("camLiveVideo");
  if (video) {
    video.srcObject = null;
    video.hidden = true;
  }
  const liveControls = document.getElementById("camLiveControls");
  if (liveControls) liveControls.hidden = true;
}

function revokePreviewUrl() {
  if (previewObjectUrl) {
    URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = null;
  }
}

function setCapturedMedia(fileOrBlob) {
  stopLiveStream();
  revokePreviewUrl();
  capturedFileOrBlob = fileOrBlob;
  previewObjectUrl = URL.createObjectURL(fileOrBlob);

  const previewImg = document.getElementById("camPreviewImg");
  const placeholder = document.getElementById("camEmptyPlaceholder");
  const retakeBtn = document.getElementById("camRetakeBtn");
  const saveBtn = document.getElementById("camSaveSubmitBtn");

  if (previewImg) {
    previewImg.src = previewObjectUrl;
    previewImg.hidden = false;
  }
  if (placeholder) placeholder.hidden = true;
  if (retakeBtn) retakeBtn.hidden = false;
  if (saveBtn) saveBtn.disabled = false;
}

function clearCapturedMedia() {
  stopLiveStream();
  revokePreviewUrl();
  capturedFileOrBlob = null;

  const previewImg = document.getElementById("camPreviewImg");
  const placeholder = document.getElementById("camEmptyPlaceholder");
  const retakeBtn = document.getElementById("camRetakeBtn");
  const saveBtn = document.getElementById("camSaveSubmitBtn");

  if (previewImg) {
    previewImg.src = "";
    previewImg.hidden = true;
  }
  if (placeholder) placeholder.hidden = false;
  if (retakeBtn) retakeBtn.hidden = true;
  if (saveBtn) saveBtn.disabled = true;
}

function applyCategoryUI(cat) {
  activeCategory = CATEGORY_META[cat] ? cat : "incoming";
  const meta = CATEGORY_META[activeCategory];

  document.querySelectorAll("#camCategoryPills .pill-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-cam-cat") === activeCategory);
  });

  const titleInput = document.getElementById("camTitleInput");
  const qtyLabel = document.getElementById("camQtyLabel");
  const qtyInput = document.getElementById("camQtyInput");
  const plateLabel = document.getElementById("camPlateLabel");
  const plateInput = document.getElementById("camPlateInput");
  const ledgerCheck = document.getElementById("camAlsoLedgerCheck");

  if (titleInput) titleInput.placeholder = meta.titlePh;
  if (qtyLabel) qtyLabel.textContent = meta.qtyLabel;
  if (qtyInput) qtyInput.placeholder = meta.qtyPh;
  if (plateLabel) plateLabel.textContent = meta.plateLabel;
  if (plateInput) plateInput.placeholder = meta.platePh;
  if (ledgerCheck) ledgerCheck.checked = meta.autoLedger;
}

async function startLiveCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    _showToast("المتصفح لا يدعم البث المباشر هنا — تم فتح كاميرا الجهاز");
    document.getElementById("camNativeCaptureInput")?.click();
    return;
  }
  stopLiveStream();
  try {
    liveStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: currentFacing, width: { ideal: 1280 } },
      audio: false
    });
    const video = document.getElementById("camLiveVideo");
    const previewImg = document.getElementById("camPreviewImg");
    const placeholder = document.getElementById("camEmptyPlaceholder");
    const liveControls = document.getElementById("camLiveControls");
    const retakeBtn = document.getElementById("camRetakeBtn");

    if (previewImg) previewImg.hidden = true;
    if (placeholder) placeholder.hidden = true;
    if (retakeBtn) retakeBtn.hidden = true;
    if (video) {
      video.srcObject = liveStream;
      video.hidden = false;
      await video.play().catch(() => {});
    }
    if (liveControls) liveControls.hidden = false;
  } catch (err) {
    console.warn("Live camera fallback:", err?.message);
    _showToast("يرجى السماح بصلاحية الكاميرا أو استخدام كاميرا الموبايل الأساسية");
    document.getElementById("camNativeCaptureInput")?.click();
  }
}

function captureFrameFromVideo() {
  const video = document.getElementById("camLiveVideo");
  if (!video || !video.videoWidth) {
    _showToast("انتظر ثانية حتى تفتح عدسة الكاميرا");
    return;
  }
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

  canvas.toBlob(
    (blob) => {
      if (blob) {
        setCapturedMedia(blob);
        _showToast("تم التقاط الصورة بنجاح — اكتب التفاصيل واضغط حفظ");
      }
    },
    "image/jpeg",
    0.85
  );
}

export function openCameraStudio(defaultCategory = "incoming") {
  if (!store.isAdmin) {
    _openAdminAuthModal();
    _showToast("سجّل دخول الإدارة لاستخدام كاميرا المصنع ورفع الكشوفات");
    return;
  }
  const modal = document.getElementById("vocoCameraModal");
  if (!modal) return;
  document.getElementById("vocoCameraForm")?.reset();
  clearCapturedMedia();
  applyCategoryUI(defaultCategory);
  modal.showModal();
}

export function openPhotoViewer({
  photoUrl,
  title = "مستند مصور",
  categoryLabel = "",
  plateNumber = "",
  amountOrQty = "",
  date = "",
  timeLabel = "",
  notes = ""
}) {
  const modal = document.getElementById("vocoPhotoViewerModal");
  if (!modal || !photoUrl) return;

  const img = document.getElementById("pvImg");
  if (img) {
    img.src = photoUrl;
    img.alt = title;
  }
  document.getElementById("pvTitle").textContent = title || "توثيق مصور";
  document.getElementById("pvSubtitle").textContent = [categoryLabel, date, timeLabel].filter(Boolean).join(" • ");

  const metaEl = document.getElementById("pvMetaRow");
  if (metaEl) {
    const chips = [];
    if (plateNumber) {
      chips.push(`<span class="plate-badge">🚛 ${_escapeHtml(plateNumber)}</span>`);
    }
    if (amountOrQty) {
      chips.push(`<span class="badge badge-navy">${_escapeHtml(amountOrQty)}</span>`);
    }
    if (notes) {
      chips.push(`<p style="margin: 6px 0 0; width: 100%; font-size: 13px; color: var(--text-muted);">${_escapeHtml(notes)}</p>`);
    }
    metaEl.innerHTML = chips.join(" ");
  }

  modal.showModal();
}

export function mountCameraStudio({ showToast, openAdminAuthModal, escapeHtml }) {
  if (studioMounted) return;
  studioMounted = true;
  if (typeof showToast === "function") _showToast = showToast;
  if (typeof openAdminAuthModal === "function") _openAdminAuthModal = openAdminAuthModal;
  if (typeof escapeHtml === "function") _escapeHtml = escapeHtml;

  const pillsHtml = Object.entries(CATEGORY_META)
    .map(
      ([key, meta]) => `
        <button type="button" class="pill-btn cam-pill-btn ${key === "incoming" ? "active" : ""}" data-cam-cat="${key}">
          <span class="material-symbols-outlined" style="font-size: 16px;" aria-hidden="true">${meta.icon}</span>
          <span>${meta.label}</span>
        </button>
      `
    )
    .join("");

  const container = document.createElement("div");
  container.innerHTML = `
    <!-- Global Camera Studio Modal -->
    <dialog id="vocoCameraModal" class="erp-modal" style="max-width: 600px;" aria-label="كاميرا المصنع وتوثيق المستندات">
      <div class="modal-header">
        <div style="display: flex; align-items: center; gap: 10px;">
          <span class="kpi-icon red" style="width: 40px; height: 40px;">
            <span class="material-symbols-outlined" aria-hidden="true">photo_camera</span>
          </span>
          <div>
            <h2 class="modal-title">كاميرا المصنع وتوثيق الحركة والكشوفات</h2>
            <p class="modal-desc">صوّر الواردات، المنتجات، نمر العربيات، أو تقارير الكاش واحفظها في Firebase.</p>
          </div>
        </div>
        <button type="button" id="closeCameraModalBtn" class="modal-close-btn" aria-label="إغلاق">
          <span class="material-symbols-outlined" aria-hidden="true">close</span>
        </button>
      </div>

      <form id="vocoCameraForm">
        <div class="modal-body form-stack" style="max-height: 70vh; overflow-y: auto;">
          <!-- Category Pills -->
          <div class="form-group">
            <span class="form-label">اختر نوع التوثيق</span>
            <div id="camCategoryPills" class="cam-pills-row" role="tablist">${pillsHtml}</div>
          </div>

          <!-- Capture Stage -->
          <div class="camera-stage-box">
            <video id="camLiveVideo" autoplay playsinline muted hidden></video>
            <img id="camPreviewImg" alt="معاينة الصورة الملتقطة" hidden>
            <div id="camEmptyPlaceholder" style="padding: 24px 16px; text-align: center; color: rgba(255,255,255,0.88); display: flex; flex-direction: column; align-items: center; gap: 10px;">
              <span class="material-symbols-outlined" style="font-size: 42px; color: #FF5D76;" aria-hidden="true">add_a_photo</span>
              <strong style="font-size: 14px;">اختر طريقة التصوير أو ارفع صورة الكشف</strong>
              <span style="font-size: 12px; color: rgba(255,255,255,0.72);">يتم ضغط الصورة وختمها بالتاريخ والوقت تلقائياً</span>
            </div>
            <div id="camLiveControls" hidden style="display: flex; gap: 8px; padding: 10px; width: 100%; justify-content: center; background: rgba(0,0,0,0.58);">
              <button type="button" id="camSnapBtn" class="btn btn-primary btn-sm">
                <span class="material-symbols-outlined" style="font-size: 18px;" aria-hidden="true">camera</span>
                <span>التقاط الصورة الآن</span>
              </button>
              <button type="button" id="camSwitchLensBtn" class="btn btn-glass btn-sm">
                <span class="material-symbols-outlined" style="font-size: 18px;" aria-hidden="true">cameraswitch</span>
                <span>تبديل العدسة</span>
              </button>
              <button type="button" id="camStopLiveBtn" class="btn btn-glass btn-sm">إيقاف</button>
            </div>
          </div>

          <!-- 3 Capture Buttons -->
          <div class="cam-capture-actions">
            <button type="button" id="camStartLiveBtn" class="btn btn-dark btn-sm">
              <span class="material-symbols-outlined" style="font-size: 17px;" aria-hidden="true">videocam</span>
              <span>كاميرا مباشرة</span>
            </button>
            <button type="button" id="camNativeBtn" class="btn btn-primary btn-sm">
              <span class="material-symbols-outlined" style="font-size: 17px;" aria-hidden="true">photo_camera</span>
              <span>كاميرا الموبايل</span>
            </button>
            <button type="button" id="camGalleryBtn" class="btn btn-outline btn-sm">
              <span class="material-symbols-outlined" style="font-size: 17px;" aria-hidden="true">upload_file</span>
              <span>رفع من الجهاز</span>
            </button>
            <button type="button" id="camRetakeBtn" class="btn btn-outline btn-sm" hidden>
              <span class="material-symbols-outlined" style="font-size: 17px;" aria-hidden="true">refresh</span>
              <span>إعادة التصوير</span>
            </button>
          </div>

          <input id="camNativeCaptureInput" type="file" accept="image/*" capture="environment" hidden>
          <input id="camGalleryInput" type="file" accept="image/*" hidden>

          <!-- Metadata Form -->
          <div class="form-group">
            <label for="camTitleInput" class="form-label">عنوان التوثيق / البيان</label>
            <input id="camTitleInput" type="text" required class="form-control" placeholder="مثال: توريد دقيق فاخر — شحنة صباحية">
          </div>

          <div class="form-row-2">
            <div class="form-group">
              <label id="camPlateLabel" for="camPlateInput" class="form-label">نمرة العربية / اسم السائق (اختياري)</label>
              <input id="camPlateInput" type="text" class="form-control" placeholder="مثال: ق ر ب 8451">
            </div>
            <div class="form-group">
              <label id="camQtyLabel" for="camQtyInput" class="form-label">الكمية / الوزن (اختياري)</label>
              <input id="camQtyInput" type="text" class="form-control" placeholder="مثال: 10 طن">
            </div>
          </div>

          <div class="form-group">
            <label for="camNotesInput" class="form-label">ملاحظات إضافية (اختياري)</label>
            <textarea id="camNotesInput" rows="2" class="form-control" placeholder="أي تفاصيل عن الحالة أو الميزان أو الكشف..."></textarea>
          </div>

          <div style="display: flex; flex-direction: column; gap: 8px; background: var(--surface-low); padding: 12px; border-radius: 10px; border: 1px solid var(--slate-border);">
            <label style="display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; cursor: pointer;">
              <input id="camStampCheck" type="checkbox" checked>
              <span>ختم التاريخ والوقت ورقم السيارة على الصورة تلقائياً</span>
            </label>
            <label style="display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; cursor: pointer;">
              <input id="camAlsoLedgerCheck" type="checkbox" checked>
              <span>تسجيل حركة مرتبطة في سجل الحسابات والداشبورد تلقائياً</span>
            </label>
          </div>
        </div>

        <div class="modal-footer">
          <button type="button" id="cancelCameraModalBtn" class="btn btn-outline">إلغاء</button>
          <button type="submit" id="camSaveSubmitBtn" class="btn btn-primary" disabled>
            <span class="material-symbols-outlined" style="font-size: 18px;" aria-hidden="true">cloud_upload</span>
            <span>حفظ ورفع التوثيق في Firebase</span>
          </button>
        </div>
      </form>
    </dialog>

    <!-- Fullscreen Photo Viewer Lightbox Modal -->
    <dialog id="vocoPhotoViewerModal" class="erp-modal" style="max-width: 720px;" aria-label="عرض المستند المصور">
      <div class="modal-header">
        <div>
          <h2 id="pvTitle" class="modal-title">عرض الصورة</h2>
          <p id="pvSubtitle" class="modal-desc tabular-nums"></p>
        </div>
        <button type="button" id="closePvModalBtn" class="modal-close-btn" aria-label="إغلاق">
          <span class="material-symbols-outlined" aria-hidden="true">close</span>
        </button>
      </div>
      <div class="modal-body" style="display: flex; flex-direction: column; gap: 12px;">
        <div style="background: #0B1120; border-radius: 12px; overflow: hidden; display: flex; align-items: center; justify-content: center; max-height: 62vh;">
          <img id="pvImg" src="" alt="" style="max-width: 100%; max-height: 62vh; object-fit: contain;">
        </div>
        <div id="pvMetaRow" style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px;"></div>
      </div>
      <div class="modal-footer no-print">
        <button type="button" onclick="window.print()" class="btn btn-outline">
          <span class="material-symbols-outlined" style="font-size: 18px;" aria-hidden="true">print</span>
          <span>طباعة</span>
        </button>
        <button type="button" id="dismissPvModalBtn" class="btn btn-dark">إغلاق</button>
      </div>
    </dialog>
  `;
  document.body.appendChild(container);

  const camModal = document.getElementById("vocoCameraModal");
  const pvModal = document.getElementById("vocoPhotoViewerModal");

  camModal.addEventListener("close", () => {
    stopLiveStream();
  });

  document.getElementById("closeCameraModalBtn").addEventListener("click", () => camModal.close());
  document.getElementById("cancelCameraModalBtn").addEventListener("click", () => camModal.close());
  document.getElementById("closePvModalBtn").addEventListener("click", () => pvModal.close());
  document.getElementById("dismissPvModalBtn").addEventListener("click", () => pvModal.close());

  document.getElementById("camCategoryPills").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cam-cat]");
    if (btn) applyCategoryUI(btn.getAttribute("data-cam-cat"));
  });

  document.getElementById("camStartLiveBtn").addEventListener("click", startLiveCamera);
  document.getElementById("camSnapBtn").addEventListener("click", captureFrameFromVideo);
  document.getElementById("camSwitchLensBtn").addEventListener("click", () => {
    currentFacing = currentFacing === "environment" ? "user" : "environment";
    startLiveCamera();
  });
  document.getElementById("camStopLiveBtn").addEventListener("click", () => {
    stopLiveStream();
    if (!capturedFileOrBlob) {
      document.getElementById("camEmptyPlaceholder").hidden = false;
    }
  });

  document.getElementById("camNativeBtn").addEventListener("click", () => {
    document.getElementById("camNativeCaptureInput").click();
  });
  document.getElementById("camGalleryBtn").addEventListener("click", () => {
    document.getElementById("camGalleryInput").click();
  });
  document.getElementById("camRetakeBtn").addEventListener("click", clearCapturedMedia);

  ["camNativeCaptureInput", "camGalleryInput"].forEach((id) => {
    document.getElementById(id).addEventListener("change", function () {
      const f = this.files && this.files[0];
      if (f) {
        setCapturedMedia(f);
        _showToast("تم تجهيز الصورة — أضف التفاصيل واضغط حفظ");
      }
      this.value = "";
    });
  });

  document.getElementById("vocoCameraForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!capturedFileOrBlob) {
      _showToast("يرجى التقاط صورة أو رفع ملف أولاً");
      return;
    }
    const saveBtn = document.getElementById("camSaveSubmitBtn");
    const origText = saveBtn.innerHTML;
    saveBtn.disabled = true;
    saveBtn.textContent = "جاري الرفع والحفظ...";

    try {
      const saved = await saveCameraDocument({
        category: activeCategory,
        title: document.getElementById("camTitleInput").value,
        plateNumber: document.getElementById("camPlateInput").value,
        amountOrQty: document.getElementById("camQtyInput").value,
        notes: document.getElementById("camNotesInput").value,
        fileOrBlob: capturedFileOrBlob,
        stampTimestamp: document.getElementById("camStampCheck").checked,
        alsoRecordLedger: document.getElementById("camAlsoLedgerCheck").checked
      });
      camModal.close();
      _showToast(`تم حفظ "${saved.title}" (${CAMERA_CATEGORIES[saved.category] || ""}) في Firebase بنجاح`);
    } catch (err) {
      console.error(err);
      _showToast(err.message || "تعذر حفظ التوثيق، حاول مرة أخرى");
    } finally {
      saveBtn.innerHTML = origText;
      saveBtn.disabled = !capturedFileOrBlob;
    }
  });

  // Global delegated clicks for any Camera trigger or Photo Viewer trigger on any page
  document.addEventListener("click", (e) => {
    const camTrigger = e.target.closest("[data-open-camera]");
    if (camTrigger) {
      e.preventDefault();
      openCameraStudio(camTrigger.getAttribute("data-open-camera") || "incoming");
      return;
    }
    const viewTrigger = e.target.closest("[data-view-photo]");
    if (viewTrigger) {
      e.preventDefault();
      openPhotoViewer({
        photoUrl: viewTrigger.getAttribute("data-photo-url") || "",
        title: viewTrigger.getAttribute("data-photo-title") || "توثيق مصور",
        categoryLabel: viewTrigger.getAttribute("data-photo-cat") || "",
        plateNumber: viewTrigger.getAttribute("data-photo-plate") || "",
        amountOrQty: viewTrigger.getAttribute("data-photo-qty") || "",
        date: viewTrigger.getAttribute("data-photo-date") || "",
        timeLabel: viewTrigger.getAttribute("data-photo-time") || "",
        notes: viewTrigger.getAttribute("data-photo-notes") || ""
      });
    }
  });
}
