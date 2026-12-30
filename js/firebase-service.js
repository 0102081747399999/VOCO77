// VOCO ERP — Firebase Firestore, Storage & Admin Auth Data Service Layer
// Syncs raw materials, wafer products, B2B orders, ledger, customer reviews, branding, and images in real time.

import { db, storage, auth } from "./firebase-config.js";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  query,
  orderBy,
  limit
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import {
  ref,
  uploadBytes,
  getDownloadURL
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-storage.js";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updatePassword,
  updateEmail
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  DEFAULT_BRANDING,
  INITIAL_RAW_MATERIALS,
  INITIAL_WAFER_PRODUCTS,
  INITIAL_ORDERS,
  INITIAL_LEDGER,
  INITIAL_REVIEWS,
  INITIAL_CAMERA_LOGS
} from "./seed-data.js";

const CACHE_KEY = "voco_erp_cache_v5";
const SESSION_ADMIN_KEY = "voco_admin_session_v2";

export const CAMERA_CATEGORIES = {
  incoming: "واردات داخلة",
  outgoing: "منتجات طالعة",
  truck_plate: "عربية ونمرة السيارة",
  cash_report: "تقرير الكاش والخزينة",
  ledger_sheet: "كشف / مستند ورقي"
};

function loadCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveCache(s) {
  try {
    const safeCameraLogs = (s.cameraLogs || []).slice(0, 40).map((item, idx) => {
      const isBigDataUrl = typeof item.photoUrl === "string" && item.photoUrl.startsWith("data:") && item.photoUrl.length > 50000;
      if (isBigDataUrl && idx >= 6) {
        return { ...item, photoUrl: "" };
      }
      return item;
    });
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        rawMaterials: s.rawMaterials,
        waferProducts: s.waferProducts,
        orders: s.orders,
        ledger: s.ledger,
        reviews: s.reviews,
        cameraLogs: safeCameraLogs,
        branding: s.branding
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function loadAdminSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_ADMIN_KEY) || localStorage.getItem(SESSION_ADMIN_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveAdminSession(sessionObj) {
  try {
    if (sessionObj) {
      localStorage.setItem(SESSION_ADMIN_KEY, JSON.stringify(sessionObj));
    } else {
      localStorage.removeItem(SESSION_ADMIN_KEY);
      sessionStorage.removeItem(SESSION_ADMIN_KEY);
    }
  } catch {
    // Ignore
  }
}

async function sha256Hex(str) {
  const buf = new TextEncoder().encode(str);
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const LEGACY_WAFER_IMAGES = {
  "assets/images/wafer-chocolate.jpg": "assets/images/voco-box-chocolate.jpg",
  "assets/images/wafer-vanilla.jpg": "assets/images/voco-box-vanilla.jpg",
  "assets/images/wafer-strawberry.jpg": "assets/images/voco-box-strawberry.jpg"
};

function normalizeWaferProduct(p) {
  if (!p) return p;
  const imgUrl = LEGACY_WAFER_IMAGES[p.imgUrl] || p.imgUrl;
  return { ...p, imgUrl };
}

function normalizeBranding(b) {
  const merged = { ...DEFAULT_BRANDING, ...(b || {}) };
  if (!merged.brandEn || merged.brandEn.toUpperCase() === "FOCO") {
    merged.brandEn = "VOCO";
  }
  if (typeof merged.whatsappMessage === "string" && merged.whatsappMessage.includes("FOCO")) {
    merged.whatsappMessage = merged.whatsappMessage.replace(/FOCO/g, "VOCO");
  }
  if (!merged.showcaseBoxesUrl || merged.showcaseBoxesUrl === "assets/images/wafer-boxes-pack.jpg") {
    merged.showcaseBoxesUrl = "assets/images/voco-boxes-showcase.jpg";
  }
  if (!merged.logoUrl) {
    merged.logoUrl = "assets/images/voco-official-logo.png";
  }
  return merged;
}

const cached = loadCache();
const savedSession = loadAdminSession();

export const store = {
  rawMaterials: cached?.rawMaterials || structuredClone(INITIAL_RAW_MATERIALS),
  waferProducts: (cached?.waferProducts || structuredClone(INITIAL_WAFER_PRODUCTS)).map(normalizeWaferProduct),
  orders: cached?.orders || structuredClone(INITIAL_ORDERS),
  ledger: cached?.ledger || structuredClone(INITIAL_LEDGER),
  reviews: cached?.reviews || structuredClone(INITIAL_REVIEWS),
  cameraLogs: cached?.cameraLogs || structuredClone(INITIAL_CAMERA_LOGS),
  branding: normalizeBranding(cached?.branding),
  connectionStatus: "connecting",
  connectionMessage: "جاري الاتصال بـ Firebase...",
  initialized: false,
  // Admin auth state
  adminConfigured: null, // null = checking, true = account exists, false = first-time setup
  isAdmin: Boolean(savedSession?.loggedIn),
  adminEmail: savedSession?.email || "",
  adminMode: savedSession?.mode || "" // 'firebase-auth' | 'firestore-hash'
};

const listeners = new Set();

export function subscribe(fn) {
  listeners.add(fn);
  fn(store);
  return () => listeners.delete(fn);
}

function notify() {
  saveCache(store);
  listeners.forEach((fn) => {
    try {
      fn(store);
    } catch (err) {
      console.error("Subscriber render error:", err);
    }
  });
}

function getTodayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function computeSubQty(qty, unit, bagWeightKg) {
  const weight = Number(bagWeightKg) || 50;
  if (unit === "طن") {
    if (weight === 1000) {
      const liters = Math.round(qty * 1086);
      return `${liters.toLocaleString("en-US")} لتر`;
    }
    const count = Math.max(0, Math.round((qty * 1000) / weight));
    const containerName = weight >= 200 ? "برميل" : "شكارة";
    return `${count.toLocaleString("en-US")} ${containerName}`;
  }
  const count = Math.max(0, Math.round(qty / weight));
  const containerName = weight >= 200 ? "برميل" : weight >= 25 ? "شكارة" : weight >= 10 ? "جركن" : "عبوة";
  return `${count.toLocaleString("en-US")} ${containerName}`;
}

async function seedFirestoreIfEmpty() {
  try {
    const [matSnap, revSnap, camSnap, brandSnap] = await Promise.all([
      getDocs(collection(db, "raw_materials")),
      getDocs(collection(db, "reviews")),
      getDocs(collection(db, "camera_logs")),
      getDoc(doc(db, "site_settings", "branding"))
    ]);

    const batch = writeBatch(db);
    let dirty = false;

    if (matSnap.empty) {
      INITIAL_RAW_MATERIALS.forEach((item, idx) => {
        batch.set(doc(db, "raw_materials", item.id), { ...item, sortOrder: idx });
      });
      INITIAL_WAFER_PRODUCTS.forEach((prod, idx) => {
        batch.set(doc(db, "wafer_products", prod.id), { ...prod, sortOrder: idx });
      });
      INITIAL_ORDERS.forEach((ord) => {
        batch.set(doc(db, "orders", ord.id), ord);
      });
      INITIAL_LEDGER.forEach((entry) => {
        batch.set(doc(db, "ledger", entry.id), entry);
      });
      dirty = true;
    }

    if (revSnap.empty) {
      INITIAL_REVIEWS.forEach((rev) => {
        batch.set(doc(db, "reviews", rev.id), rev);
      });
      dirty = true;
    }

    if (camSnap.empty) {
      INITIAL_CAMERA_LOGS.forEach((cam) => {
        batch.set(doc(db, "camera_logs", cam.id), cam);
      });
      dirty = true;
    }

    if (!brandSnap.exists()) {
      batch.set(doc(db, "site_settings", "branding"), DEFAULT_BRANDING);
      dirty = true;
    } else if (
      brandSnap.data()?.brandEn === "FOCO" ||
      !brandSnap.data()?.showcaseBoxesUrl ||
      !brandSnap.data()?.logoUrl
    ) {
      batch.set(
        doc(db, "site_settings", "branding"),
        {
          brandEn: "VOCO",
          showcaseBoxesUrl: brandSnap.data()?.showcaseBoxesUrl || "assets/images/voco-boxes-showcase.jpg",
          logoUrl: brandSnap.data()?.logoUrl || "assets/images/voco-official-logo.png"
        },
        { merge: true }
      );
      dirty = true;
    }

    // Migrate legacy wafer product image paths in Firestore to branded VOCO carton photos
    if (!matSnap.empty) {
      const prodSnap = await getDocs(collection(db, "wafer_products"));
      prodSnap.forEach((pd) => {
        const data = pd.data();
        const mapped = LEGACY_WAFER_IMAGES[data?.imgUrl];
        if (mapped) {
          batch.update(doc(db, "wafer_products", pd.id), { imgUrl: mapped });
          dirty = true;
        }
      });
    }

    if (dirty) await batch.commit();
  } catch (err) {
    console.warn("Firestore seed check warning:", err?.message || err);
  }
}

async function checkAdminConfigured() {
  try {
    const snap = await getDoc(doc(db, "site_settings", "admin_auth"));
    store.adminConfigured = snap.exists() && Boolean(snap.data()?.email);
  } catch {
    store.adminConfigured = store.adminConfigured ?? false;
  }
  notify();
}

let started = false;
export async function initDataService() {
  if (started) return;
  started = true;

  notify();

  // Track Firebase Auth user session if enabled
  onAuthStateChanged(auth, (user) => {
    if (user) {
      store.isAdmin = true;
      store.adminEmail = user.email || "";
      store.adminMode = "firebase-auth";
      saveAdminSession({ loggedIn: true, email: store.adminEmail, mode: "firebase-auth" });
      notify();
    }
  });

  await Promise.all([seedFirestoreIfEmpty(), checkAdminConfigured()]);

  const handleSnapError = (err) => {
    console.warn("Firestore snapshot warning:", err?.code, err?.message);
    store.connectionStatus = "offline";
    store.connectionMessage =
      err?.code === "permission-denied"
        ? "صلاحيات Firestore مقيدة — يعمل بالكاش المحلي"
        : "وضع عدم الاتصال — مزامنة محلية";
    notify();
  };

  // 1. Raw Materials
  onSnapshot(
    collection(db, "raw_materials"),
    (snap) => {
      if (!snap.empty) {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
        store.rawMaterials = list;
      }
      store.connectionStatus = "connected";
      store.connectionMessage = "متصل بـ Firebase • مزامنة لحظية";
      store.initialized = true;
      notify();
    },
    handleSnapError
  );

  // 2. Wafer Products
  onSnapshot(
    collection(db, "wafer_products"),
    (snap) => {
      if (!snap.empty) {
        const list = snap.docs.map((d) => normalizeWaferProduct({ id: d.id, ...d.data() }));
        list.sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
        store.waferProducts = list;
      }
      store.connectionStatus = "connected";
      store.connectionMessage = "متصل بـ Firebase • مزامنة لحظية";
      notify();
    },
    handleSnapError
  );

  // 3. Orders (live real-time incoming alerts!)
  let ordersFirstLoad = true;
  onSnapshot(
    query(collection(db, "orders"), orderBy("createdAt", "desc"), limit(100)),
    (snap) => {
      if (!snap.empty) {
        store.orders = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      }
      if (!ordersFirstLoad) {
        snap.docChanges().forEach((change) => {
          if (change.type === "added") {
            const ord = change.doc.data();
            window.dispatchEvent(new CustomEvent("voco:new-order", { detail: ord }));
          }
        });
      }
      ordersFirstLoad = false;
      notify();
    },
    handleSnapError
  );

  // 4. Ledger
  onSnapshot(
    query(collection(db, "ledger"), orderBy("createdAt", "desc"), limit(200)),
    (snap) => {
      if (!snap.empty) {
        store.ledger = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      }
      notify();
    },
    handleSnapError
  );

  // 5. Customer Reviews
  onSnapshot(
    query(collection(db, "reviews"), orderBy("createdAt", "desc"), limit(100)),
    (snap) => {
      if (!snap.empty) {
        store.reviews = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      }
      notify();
    },
    handleSnapError
  );

  // 6. Branding / Site Settings
  onSnapshot(
    doc(db, "site_settings", "branding"),
    (snap) => {
      if (snap.exists()) {
        store.branding = normalizeBranding(snap.data());
        notify();
      }
    },
    handleSnapError
  );

  // 7. Admin config existence
  onSnapshot(
    doc(db, "site_settings", "admin_auth"),
    (snap) => {
      store.adminConfigured = snap.exists() && Boolean(snap.data()?.email);
      notify();
    },
    () => {}
  );

  // 8. Camera Logs (real-time field captures, trucks, plates, cash reports)
  let camFirstLoad = true;
  onSnapshot(
    query(collection(db, "camera_logs"), orderBy("createdAt", "desc"), limit(100)),
    (snap) => {
      if (!snap.empty) {
        store.cameraLogs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      }
      if (!camFirstLoad) {
        snap.docChanges().forEach((change) => {
          if (change.type === "added") {
            const cam = change.doc.data();
            window.dispatchEvent(new CustomEvent("voco:new-camera-log", { detail: cam }));
          }
        });
      }
      camFirstLoad = false;
      notify();
    },
    handleSnapError
  );
}

// ==========================================================================
// Admin Authentication (Firebase Auth + Automatic Firestore Salted Hash Fallback)
// Lets the owner set their own email & password directly inside the dashboard!
// ==========================================================================

export async function setupAdminAccount({ email, password }) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanPass = String(password || "");
  if (!cleanEmail.includes("@")) throw new Error("يرجى إدخال بريد إلكتروني صحيح");
  if (cleanPass.length < 6) throw new Error("كلمة السر يجب ألا تقل عن 6 أحرف أو أرقام");

  const salt = `voco_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const passwordHash = await sha256Hex(`${salt}:${cleanPass}`);

  let mode = "firestore-hash";
  try {
    await createUserWithEmailAndPassword(auth, cleanEmail, cleanPass);
    mode = "firebase-auth";
  } catch (err) {
    // If Firebase Auth Email/Password provider isn't enabled yet in Console, fallback gracefully
    if (err?.code === "auth/email-already-in-use") {
      try {
        await signInWithEmailAndPassword(auth, cleanEmail, cleanPass);
        mode = "firebase-auth";
      } catch {
        // Proceed with Firestore credential record check
      }
    }
  }

  await setDoc(doc(db, "site_settings", "admin_auth"), {
    email: cleanEmail,
    salt,
    passwordHash,
    mode,
    updatedAt: Date.now()
  });

  store.adminConfigured = true;
  store.isAdmin = true;
  store.adminEmail = cleanEmail;
  store.adminMode = mode;
  saveAdminSession({ loggedIn: true, email: cleanEmail, mode });
  notify();
  return { email: cleanEmail, mode };
}

export async function loginAdmin({ email, password }) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanPass = String(password || "");
  if (!cleanEmail || !cleanPass) throw new Error("يرجى إدخال البريد الإلكتروني وكلمة السر");

  // Try Firebase Auth first
  try {
    await signInWithEmailAndPassword(auth, cleanEmail, cleanPass);
    store.isAdmin = true;
    store.adminEmail = cleanEmail;
    store.adminMode = "firebase-auth";
    saveAdminSession({ loggedIn: true, email: cleanEmail, mode: "firebase-auth" });
    notify();
    return { email: cleanEmail, mode: "firebase-auth" };
  } catch {
    // Fallback to Firestore salted hash verification
  }

  const snap = await getDoc(doc(db, "site_settings", "admin_auth"));
  if (!snap.exists()) {
    throw new Error("لم يتم إعداد حساب المدير بعد — اضغط تبويب (إعداد حساب المدير لأول مرة)");
  }
  const data = snap.data();
  const candidateHash = await sha256Hex(`${data.salt}:${cleanPass}`);
  if (cleanEmail !== String(data.email || "").toLowerCase() || candidateHash !== data.passwordHash) {
    throw new Error("البريد الإلكتروني أو كلمة السر غير صحيحة");
  }

  store.isAdmin = true;
  store.adminEmail = cleanEmail;
  store.adminMode = "firestore-hash";
  saveAdminSession({ loggedIn: true, email: cleanEmail, mode: "firestore-hash" });
  notify();
  return { email: cleanEmail, mode: "firestore-hash" };
}

export async function logoutAdmin() {
  try {
    await signOut(auth);
  } catch {
    // Ignore
  }
  store.isAdmin = false;
  store.adminEmail = "";
  store.adminMode = "";
  saveAdminSession(null);
  notify();
}

export async function updateAdminCredentials({ newEmail, newPassword }) {
  if (!store.isAdmin) throw new Error("يجب تسجيل الدخول أولاً");
  const cleanEmail = String(newEmail || store.adminEmail).trim().toLowerCase();
  const cleanPass = String(newPassword || "");
  if (!cleanEmail.includes("@")) throw new Error("يرجى إدخال بريد إلكتروني صحيح");
  if (cleanPass && cleanPass.length < 6) throw new Error("كلمة السر الجديدة يجب ألا تقل عن 6 أحرف");

  const payload = { email: cleanEmail, updatedAt: Date.now() };
  if (cleanPass) {
    const salt = `voco_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    payload.salt = salt;
    payload.passwordHash = await sha256Hex(`${salt}:${cleanPass}`);
  }

  if (auth.currentUser) {
    try {
      if (cleanEmail !== auth.currentUser.email) await updateEmail(auth.currentUser, cleanEmail);
      if (cleanPass) await updatePassword(auth.currentUser, cleanPass);
    } catch {
      // Recent login required or auth disabled; Firestore hash still updates cleanly
    }
  }

  await setDoc(doc(db, "site_settings", "admin_auth"), payload, { merge: true });
  store.adminEmail = cleanEmail;
  saveAdminSession({ loggedIn: true, email: cleanEmail, mode: store.adminMode || "firestore-hash" });
  notify();
}

// ==========================================================================
// Branding & Site Settings Write
// ==========================================================================

export async function saveBrandingSettings(partial) {
  const next = normalizeBranding({ ...store.branding, ...partial });
  store.branding = next;
  notify();
  try {
    await setDoc(doc(db, "site_settings", "branding"), next, { merge: true });
  } catch (err) {
    console.warn("Branding saved locally:", err?.message);
  }
  return next;
}

// ==========================================================================
// Raw Materials CRUD & Movements
// ==========================================================================

export async function recordMaterialMovement({
  materialId,
  opType,
  qty,
  partner,
  date,
  plateNumber = "",
  fileOrBlob = null
}) {
  const mat = store.rawMaterials.find((m) => m.id === materialId);
  if (!mat) throw new Error("لم يتم العثور على الخامة المطلوبة");

  const delta = Number(qty);
  if (!delta || delta <= 0) throw new Error("يرجى إدخال كمية صحيحة");

  const entryDate = date || getTodayISO();
  const cleanPlate = String(plateNumber || "").trim();
  const nextQty =
    opType === "incoming"
      ? +(Number(mat.qty) + delta).toFixed(2)
      : Math.max(0, +(Number(mat.qty) - delta).toFixed(2));
  const nextSubQty = computeSubQty(nextQty, mat.unit, mat.bagWeightKg);

  let photoUrl = "";
  if (fileOrBlob) {
    const stampText = `VOCO • ${entryDate}${cleanPlate ? " • " + cleanPlate : ""}`;
    photoUrl = await processAndUploadCameraImage(fileOrBlob, { prefix: "stock", stampText });
  }

  mat.qty = nextQty;
  mat.subQty = nextSubQty;
  mat.date = entryDate;
  if (opType === "incoming" && partner) mat.supplier = partner;

  const ledgerItem = {
    date: entryDate,
    cat: "خامات",
    op: opType === "incoming" ? "وارد" : "منصرف",
    item: mat.name,
    qty: `${delta} ${mat.unit}`,
    numericQty: delta,
    unit: mat.unit,
    weight: mat.unitWeight,
    partner: partner || (opType === "incoming" ? mat.supplier : "خط إنتاج ويفر 1"),
    plateNumber: cleanPlate,
    photoUrl,
    flavor: "الكل",
    status: "معتمد",
    createdAt: Date.now()
  };

  store.ledger.unshift({ id: `local-${Date.now()}`, ...ledgerItem });

  let camDoc = null;
  if (photoUrl) {
    const timeLabel = new Intl.DateTimeFormat("ar-EG", { hour: "2-digit", minute: "2-digit" }).format(new Date());
    camDoc = {
      id: `CAM-${Date.now()}`,
      category: opType === "incoming" ? "incoming" : "outgoing",
      categoryLabel: opType === "incoming" ? CAMERA_CATEGORIES.incoming : CAMERA_CATEGORIES.outgoing,
      title: `${opType === "incoming" ? "وارد" : "منصرف"}: ${mat.name}`,
      plateNumber: cleanPlate,
      amountOrQty: `${delta} ${mat.unit}`,
      notes: partner || "",
      photoUrl,
      date: entryDate,
      timeLabel,
      recordedInLedger: true,
      createdAt: Date.now()
    };
    store.cameraLogs.unshift(camDoc);
  }
  notify();

  try {
    await updateDoc(doc(db, "raw_materials", mat.id), {
      qty: nextQty,
      subQty: nextSubQty,
      date: entryDate,
      supplier: mat.supplier
    });
    await addDoc(collection(db, "ledger"), ledgerItem);
    if (camDoc) await setDoc(doc(db, "camera_logs", camDoc.id), camDoc);
  } catch (err) {
    console.warn("Saved locally; Firestore write failed:", err?.message);
  }
}

export async function saveMaterialSettings(payload) {
  const id = payload.id || `mat_${Date.now()}`;
  const existing = store.rawMaterials.find((m) => m.id === id);
  const bagWeight = Number(payload.bagWeightKg) || existing?.bagWeightKg || 50;
  const qty = payload.qty !== undefined ? Number(payload.qty) : existing?.qty ?? 0;

  const docData = {
    id,
    name: payload.name.trim(),
    cat: payload.cat,
    qty,
    unit: payload.unit,
    subQty: computeSubQty(qty, payload.unit, bagWeight),
    unitWeight: payload.unitWeight.trim(),
    bagWeightKg: bagWeight,
    date: existing?.date || getTodayISO(),
    supplier: payload.supplier.trim(),
    min: Number(payload.min) || 0,
    imgKey: existing?.imgKey || `raw_${id}`,
    imgUrl:
      existing?.imgUrl ||
      (payload.cat === "oils"
        ? "assets/images/raw-oils-ghee.jpg"
        : payload.cat === "essences" || payload.cat === "colors"
        ? "assets/images/raw-flavors-colors.jpg"
        : "assets/images/raw-flour-sugar.jpg"),
    sortOrder: existing?.sortOrder ?? store.rawMaterials.length
  };

  if (existing) {
    Object.assign(existing, docData);
  } else {
    store.rawMaterials.push(docData);
  }
  notify();

  try {
    await setDoc(doc(db, "raw_materials", id), docData, { merge: true });
  } catch (err) {
    console.warn("Material settings saved locally:", err?.message);
  }
  return docData;
}

export async function deleteMaterial(matId) {
  store.rawMaterials = store.rawMaterials.filter((m) => m.id !== matId);
  notify();
  try {
    await deleteDoc(doc(db, "raw_materials", matId));
  } catch (err) {
    console.warn("Delete material local only:", err?.message);
  }
}

// ==========================================================================
// Wafer Products & B2B Orders
// ==========================================================================

export async function saveWaferProduct(payload) {
  const prod = store.waferProducts.find((p) => p.id === payload.id);
  if (!prod) return;
  const updated = {
    ...prod,
    name: payload.name.trim(),
    subtitle: payload.subtitle.trim(),
    specs: payload.specs.trim(),
    stock: Number(payload.stock) || 0
  };
  Object.assign(prod, updated);
  notify();
  try {
    await updateDoc(doc(db, "wafer_products", prod.id), {
      name: updated.name,
      subtitle: updated.subtitle,
      specs: updated.specs,
      stock: updated.stock
    });
  } catch (err) {
    console.warn("Product update local only:", err?.message);
  }
}

export async function recordWaferProduction({
  productId,
  qty,
  lineName,
  date,
  plateNumber = "",
  fileOrBlob = null
}) {
  const prod = store.waferProducts.find((p) => p.id === productId);
  if (!prod) throw new Error("لم يتم العثور على خط الإنتاج");

  const cartons = parseInt(qty, 10);
  if (!cartons || cartons <= 0) throw new Error("يرجى إدخال عدد كراتين صحيح");

  const entryDate = date || getTodayISO();
  const cleanPlate = String(plateNumber || "").trim();
  let photoUrl = "";
  if (fileOrBlob) {
    const stampText = `VOCO • ${entryDate}${cleanPlate ? " • " + cleanPlate : ""}`;
    photoUrl = await processAndUploadCameraImage(fileOrBlob, { prefix: "prod", stampText });
  }

  prod.stock = Number(prod.stock) + cartons;
  prod.dailyProduction = Number(prod.dailyProduction || 0) + cartons;

  const ledgerItem = {
    date: entryDate,
    cat: "منتج تام",
    op: "وارد",
    item: `${prod.name} (إنتاج يومي - غير محشي)`,
    qty: `${cartons.toLocaleString("en-US")} كرتونة`,
    numericQty: cartons,
    unit: "كرتونة",
    weight: prod.specs,
    partner: lineName || prod.lineName || "خط الإنتاج",
    plateNumber: cleanPlate,
    photoUrl,
    flavor: prod.flavorKey,
    status: "معتمد",
    createdAt: Date.now()
  };

  store.ledger.unshift({ id: `local-${Date.now()}`, ...ledgerItem });

  let camDoc = null;
  if (photoUrl) {
    const timeLabel = new Intl.DateTimeFormat("ar-EG", { hour: "2-digit", minute: "2-digit" }).format(new Date());
    camDoc = {
      id: `CAM-${Date.now()}`,
      category: "outgoing",
      categoryLabel: CAMERA_CATEGORIES.outgoing,
      title: `إنتاج: ${prod.name}`,
      plateNumber: cleanPlate,
      amountOrQty: `${cartons.toLocaleString("en-US")} كرتونة`,
      notes: lineName || prod.lineName || "",
      photoUrl,
      date: entryDate,
      timeLabel,
      recordedInLedger: true,
      createdAt: Date.now()
    };
    store.cameraLogs.unshift(camDoc);
  }
  notify();

  try {
    await updateDoc(doc(db, "wafer_products", prod.id), {
      stock: prod.stock,
      dailyProduction: prod.dailyProduction
    });
    await addDoc(collection(db, "ledger"), ledgerItem);
    if (camDoc) await setDoc(doc(db, "camera_logs", camDoc.id), camDoc);
  } catch (err) {
    console.warn("Production saved locally:", err?.message);
  }
}

export async function submitB2BOrder({ flavor, qty, dest, client, phone, notes }) {
  const cartons = parseInt(qty, 10);
  if (!cartons || cartons <= 0) throw new Error("يرجى إدخال كمية صالحة بالكرتونة");

  const today = getTodayISO();
  const orderNum = 885 + Math.floor(Math.random() * 90 + store.orders.length);
  const code = `ORD-${today.slice(0, 4)}-${orderNum}`;
  const isExport = dest.includes("تصدير");

  const orderData = {
    code,
    client: client.trim(),
    phone: phone.trim(),
    flavor,
    qty: cartons,
    dest,
    date: today,
    status: isExport ? "تصدير" : "قيد التنفيذ",
    notes: (notes || "").trim(),
    createdAt: Date.now()
  };

  const stockUpdates = [];
  if (flavor.includes("تشكيلة")) {
    const share = Math.round(cartons / store.waferProducts.length);
    store.waferProducts.forEach((p) => {
      p.stock = Math.max(0, Number(p.stock) - share);
      stockUpdates.push({ id: p.id, stock: p.stock });
    });
  } else {
    const targetProd = store.waferProducts.find((p) => flavor.includes(p.name) || p.name === flavor);
    if (targetProd) {
      targetProd.stock = Math.max(0, Number(targetProd.stock) - cartons);
      stockUpdates.push({ id: targetProd.id, stock: targetProd.stock });
    }
  }

  const flavorTag = flavor.includes("شوكولاتة")
    ? "شوكولاتة"
    : flavor.includes("فانيليا")
    ? "فانيليا"
    : flavor.includes("فراولة")
    ? "فراولة"
    : "الكل";

  const ledgerItem = {
    date: today,
    cat: "منتج تام",
    op: "منصرف",
    item: `${flavor} (غير محشي)`,
    qty: `${cartons.toLocaleString("en-US")} كرتونة`,
    numericQty: cartons,
    unit: "كرتونة",
    weight: "24 علبة × 12 قطعة / كرتونة",
    partner: `${client.trim()} — ${dest}`,
    flavor: flavorTag,
    status: orderData.status,
    createdAt: Date.now()
  };

  const localOrder = { id: code, ...orderData };
  store.orders.unshift(localOrder);
  store.ledger.unshift({ id: `local-${Date.now()}`, ...ledgerItem });
  notify();

  try {
    await setDoc(doc(db, "orders", code), orderData);
    await addDoc(collection(db, "ledger"), ledgerItem);
    await Promise.all(
      stockUpdates.map((u) => updateDoc(doc(db, "wafer_products", u.id), { stock: u.stock }))
    );
  } catch (err) {
    console.warn("Order saved locally:", err?.message);
  }

  return localOrder;
}

export async function updateOrderStatus(orderId, newStatus) {
  const order = store.orders.find((o) => o.id === orderId || o.code === orderId);
  if (order) {
    order.status = newStatus;
    notify();
  }
  try {
    await updateDoc(doc(db, "orders", orderId), { status: newStatus });
  } catch (err) {
    console.warn("Order status saved locally:", err?.message);
  }
}

export async function deleteOrder(orderId) {
  store.orders = store.orders.filter((o) => o.id !== orderId && o.code !== orderId);
  notify();
  try {
    await deleteDoc(doc(db, "orders", orderId));
  } catch (err) {
    console.warn("Delete order local only:", err?.message);
  }
}

// ==========================================================================
// Customer Reviews & Ratings
// ==========================================================================

export async function submitCustomerReview({ name, company, rating, comment }) {
  const id = `REV-${Date.now()}`;
  const review = {
    id,
    name: name.trim(),
    company: (company || "عميل VOCO").trim(),
    rating: Math.max(1, Math.min(5, Number(rating) || 5)),
    comment: comment.trim(),
    date: getTodayISO(),
    createdAt: Date.now()
  };
  store.reviews.unshift(review);
  notify();
  try {
    await setDoc(doc(db, "reviews", id), review);
  } catch (err) {
    console.warn("Review saved locally:", err?.message);
  }
  return review;
}

export async function deleteCustomerReview(reviewId) {
  store.reviews = store.reviews.filter((r) => r.id !== reviewId);
  notify();
  try {
    await deleteDoc(doc(db, "reviews", reviewId));
  } catch (err) {
    console.warn("Delete review local only:", err?.message);
  }
}

// ==========================================================================
// Image Upload & Persistence (Hero Banner, Global Blur BG, Products, Materials)
// ==========================================================================

function compressImageToDataUrl(file, maxWidth = 1100, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export async function uploadAndSaveImage({ imgKey, file }) {
  let finalUrl = "";

  try {
    const storageRef = ref(storage, `voco-media/${imgKey}_${Date.now()}.jpg`);
    const uploadPromise = uploadBytes(storageRef, file);
    const timeoutPromise = new Promise((_, rej) =>
      setTimeout(() => rej(new Error("Storage upload timeout")), 6000)
    );
    const snap = await Promise.race([uploadPromise, timeoutPromise]);
    finalUrl = await getDownloadURL(snap.ref);
  } catch {
    finalUrl = await compressImageToDataUrl(file);
  }

  if (imgKey === "hero_banner") {
    await saveBrandingSettings({ heroBannerUrl: finalUrl });
    return finalUrl;
  }

  if (imgKey === "bg_blur") {
    await saveBrandingSettings({ bgBlurUrl: finalUrl });
    return finalUrl;
  }

  if (imgKey === "showcase_boxes") {
    await saveBrandingSettings({ showcaseBoxesUrl: finalUrl });
    return finalUrl;
  }

  if (imgKey === "official_logo") {
    await saveBrandingSettings({ logoUrl: finalUrl });
    return finalUrl;
  }

  const mat = store.rawMaterials.find((m) => m.imgKey === imgKey);
  if (mat) {
    mat.imgUrl = finalUrl;
    notify();
    try {
      await updateDoc(doc(db, "raw_materials", mat.id), { imgUrl: finalUrl });
    } catch (err) {
      console.warn("Material image saved locally:", err?.message);
    }
    return finalUrl;
  }

  const prod = store.waferProducts.find((p) => p.imgKey === imgKey);
  if (prod) {
    prod.imgUrl = finalUrl;
    notify();
    try {
      await updateDoc(doc(db, "wafer_products", prod.id), { imgUrl: finalUrl });
    } catch (err) {
      console.warn("Product image saved locally:", err?.message);
    }
    return finalUrl;
  }

  return finalUrl;
}

// ==========================================================================
// Factory Camera Studio Upload, Watermark Stamping & Vault Management
// ==========================================================================

function renderStampedImage(fileOrBlob, { maxWidth = 1280, quality = 0.78, stampText = "" } = {}) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(fileOrBlob);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxWidth / (img.width || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);

        if (stampText) {
          const barH = Math.max(30, Math.round(h * 0.068));
          const fontSize = Math.max(13, Math.round(barH * 0.48));
          ctx.fillStyle = "rgba(12, 20, 38, 0.80)";
          ctx.fillRect(0, h - barH, w, barH);
          ctx.fillStyle = "#C8102E";
          ctx.fillRect(0, h - barH, w, 3);
          ctx.fillStyle = "#FFFFFF";
          ctx.font = `700 ${fontSize}px Cairo, Arial, sans-serif`;
          ctx.textAlign = "right";
          ctx.textBaseline = "middle";
          ctx.fillText(stampText, w - 14, h - barH / 2 + 1);
        }

        let dataUrl = canvas.toDataURL("image/jpeg", quality);
        if (dataUrl.length > 720000) {
          dataUrl = canvas.toDataURL("image/jpeg", 0.62);
        }
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            resolve({ blob: blob || fileOrBlob, dataUrl });
          },
          "image/jpeg",
          quality
        );
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err);
    };
    img.src = objectUrl;
  });
}

export async function processAndUploadCameraImage(fileOrBlob, { prefix = "cam", stampText = "" } = {}) {
  const { blob, dataUrl } = await renderStampedImage(fileOrBlob, { stampText });

  try {
    const storageRef = ref(storage, `voco-media/${prefix}_${Date.now()}.jpg`);
    const uploadPromise = uploadBytes(storageRef, blob);
    const timeoutPromise = new Promise((_, rej) =>
      setTimeout(() => rej(new Error("Storage upload timeout")), 5000)
    );
    const snap = await Promise.race([uploadPromise, timeoutPromise]);
    return await getDownloadURL(snap.ref);
  } catch {
    // Seamless fallback to compressed watermarked Data URL saved directly in Firestore
    return dataUrl;
  }
}

export async function saveCameraDocument({
  category,
  title,
  plateNumber = "",
  amountOrQty = "",
  notes = "",
  fileOrBlob,
  stampTimestamp = true,
  alsoRecordLedger = false
}) {
  if (!fileOrBlob) throw new Error("يرجى التقاط صورة أو اختيار ملف أولاً");
  const cleanTitle = String(title || "").trim();
  if (!cleanTitle) throw new Error("يرجى كتابة عنوان التوثيق أو البيان");

  const today = getTodayISO();
  const timeLabel = new Intl.DateTimeFormat("ar-EG", { hour: "2-digit", minute: "2-digit" }).format(new Date());
  const cleanPlate = String(plateNumber || "").trim();
  const cleanQty = String(amountOrQty || "").trim();
  const cleanNotes = String(notes || "").trim();
  const catLabel = CAMERA_CATEGORIES[category] || "توثيق مصور";

  const stampText = stampTimestamp
    ? `VOCO • ${today} ${timeLabel}${cleanPlate ? " • " + cleanPlate : ""}`
    : "";

  const photoUrl = await processAndUploadCameraImage(fileOrBlob, { prefix: category, stampText });
  const id = `CAM-${Date.now()}`;

  const docData = {
    id,
    category,
    categoryLabel: catLabel,
    title: cleanTitle,
    plateNumber: cleanPlate,
    amountOrQty: cleanQty,
    notes: cleanNotes,
    photoUrl,
    date: today,
    timeLabel,
    recordedInLedger: Boolean(alsoRecordLedger),
    createdAt: Date.now()
  };

  store.cameraLogs.unshift(docData);

  let ledgerItem = null;
  if (alsoRecordLedger) {
    ledgerItem = {
      date: today,
      cat: category === "outgoing" ? "منتج تام" : "خامات",
      op: category === "outgoing" ? "منصرف" : "وارد",
      item: cleanTitle,
      qty: cleanQty || "مستند مصور",
      numericQty: parseFloat(cleanQty.replace(/,/g, "")) || 0,
      unit: "",
      weight: catLabel,
      partner: cleanPlate ? `سيارة: ${cleanPlate}` : "توثيق كاميرا المصنع",
      plateNumber: cleanPlate,
      photoUrl,
      cameraLogId: id,
      flavor: "الكل",
      status: "موثق بالكاميرا",
      createdAt: Date.now()
    };
    store.ledger.unshift({ id: `local-${Date.now()}`, ...ledgerItem });
  }
  notify();

  try {
    await setDoc(doc(db, "camera_logs", id), docData);
    if (ledgerItem) await addDoc(collection(db, "ledger"), ledgerItem);
  } catch (err) {
    console.warn("Camera doc saved locally:", err?.message);
  }

  return docData;
}

export async function deleteCameraDocument(docId) {
  store.cameraLogs = store.cameraLogs.filter((c) => c.id !== docId);
  notify();
  try {
    await deleteDoc(doc(db, "camera_logs", docId));
  } catch (err) {
    console.warn("Delete camera log local only:", err?.message);
  }
}
