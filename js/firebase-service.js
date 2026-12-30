// FOCO ERP — Firebase Firestore & Storage Data Service Layer
// Syncs all raw materials, wafer products, B2B orders, ledger movements, and custom images in real time.

import { db, storage } from "./firebase-config.js";
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  addDoc,
  updateDoc,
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
  DEFAULT_BRANDING,
  INITIAL_RAW_MATERIALS,
  INITIAL_WAFER_PRODUCTS,
  INITIAL_ORDERS,
  INITIAL_LEDGER
} from "./seed-data.js";

const CACHE_KEY = "foco_erp_cache_v1";

function loadCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveCache(snapshotState) {
  try {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        rawMaterials: snapshotState.rawMaterials,
        waferProducts: snapshotState.waferProducts,
        orders: snapshotState.orders,
        ledger: snapshotState.ledger,
        branding: snapshotState.branding
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

const cached = loadCache();

export const store = {
  rawMaterials: cached?.rawMaterials || structuredClone(INITIAL_RAW_MATERIALS),
  waferProducts: cached?.waferProducts || structuredClone(INITIAL_WAFER_PRODUCTS),
  orders: cached?.orders || structuredClone(INITIAL_ORDERS),
  ledger: cached?.ledger || structuredClone(INITIAL_LEDGER),
  branding: cached?.branding || structuredClone(DEFAULT_BRANDING),
  connectionStatus: "connecting", // 'connecting' | 'connected' | 'offline'
  connectionMessage: "جاري الاتصال بـ Firebase...",
  initialized: false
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
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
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
    const matSnap = await getDocs(collection(db, "raw_materials"));
    if (!matSnap.empty) return;

    const batch = writeBatch(db);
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
    batch.set(doc(db, "site_settings", "branding"), DEFAULT_BRANDING);

    await batch.commit();
  } catch (err) {
    console.warn("Firestore seed skipped or failed:", err?.message || err);
    if (err?.code === "permission-denied") {
      store.connectionStatus = "offline";
      store.connectionMessage = "يرجى تفعيل صلاحيات Firestore Rules — يعمل الآن بالكاش المحلي";
      notify();
    }
  }
}

let started = false;
export async function initDataService() {
  if (started) return;
  started = true;

  notify();

  // Seed database on first run if empty
  await seedFirestoreIfEmpty();

  const handleSnapError = (err) => {
    console.warn("Firestore snapshot warning:", err?.code, err?.message);
    store.connectionStatus = "offline";
    store.connectionMessage =
      err?.code === "permission-denied"
        ? "صلاحيات Firestore مقيدة — يعمل بالكاش المحلي"
        : "وضع عدم الاتصال — مزامنة محلية";
    notify();
  };

  // 1. Raw Materials real-time listener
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

  // 2. Wafer Products real-time listener
  onSnapshot(
    collection(db, "wafer_products"),
    (snap) => {
      if (!snap.empty) {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
        store.waferProducts = list;
      }
      store.connectionStatus = "connected";
      store.connectionMessage = "متصل بـ Firebase • مزامنة لحظية";
      notify();
    },
    handleSnapError
  );

  // 3. Orders real-time listener
  onSnapshot(
    query(collection(db, "orders"), orderBy("createdAt", "desc"), limit(100)),
    (snap) => {
      if (!snap.empty) {
        store.orders = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      }
      notify();
    },
    handleSnapError
  );

  // 4. Accounting Ledger real-time listener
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

  // 5. Site Branding & Hero Banner real-time listener
  onSnapshot(
    doc(db, "site_settings", "branding"),
    (snap) => {
      if (snap.exists()) {
        store.branding = { ...DEFAULT_BRANDING, ...snap.data() };
        notify();
      }
    },
    handleSnapError
  );
}

// ==========================================================================
// Write Operations (Firestore + Immediate Local Reactivity)
// ==========================================================================

export async function recordMaterialMovement({ materialId, opType, qty, partner, date }) {
  const mat = store.rawMaterials.find((m) => m.id === materialId);
  if (!mat) throw new Error("لم يتم العثور على الخامة المطلوبة");

  const delta = Number(qty);
  if (!delta || delta <= 0) throw new Error("يرجى إدخال كمية صحيحة");

  const entryDate = date || getTodayISO();
  const nextQty =
    opType === "incoming"
      ? +(Number(mat.qty) + delta).toFixed(2)
      : Math.max(0, +(Number(mat.qty) - delta).toFixed(2));
  const nextSubQty = computeSubQty(nextQty, mat.unit, mat.bagWeightKg);

  // Optimistic local update
  mat.qty = nextQty;
  mat.subQty = nextSubQty;
  mat.date = entryDate;
  if (opType === "incoming" && partner) {
    mat.supplier = partner;
  }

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
    flavor: "الكل",
    status: "معتمد",
    createdAt: Date.now()
  };

  store.ledger.unshift({ id: `local-${Date.now()}`, ...ledgerItem });
  notify();

  try {
    await updateDoc(doc(db, "raw_materials", mat.id), {
      qty: nextQty,
      subQty: nextSubQty,
      date: entryDate,
      supplier: mat.supplier
    });
    await addDoc(collection(db, "ledger"), ledgerItem);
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

export async function recordWaferProduction({ productId, qty, lineName, date }) {
  const prod = store.waferProducts.find((p) => p.id === productId);
  if (!prod) throw new Error("لم يتم العثور على خط الإنتاج");

  const cartons = parseInt(qty, 10);
  if (!cartons || cartons <= 0) throw new Error("يرجى إدخال عدد كراتين صحيح");

  const entryDate = date || getTodayISO();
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
    flavor: prod.flavorKey,
    status: "معتمد",
    createdAt: Date.now()
  };

  store.ledger.unshift({ id: `local-${Date.now()}`, ...ledgerItem });
  notify();

  try {
    await updateDoc(doc(db, "wafer_products", prod.id), {
      stock: prod.stock,
      dailyProduction: prod.dailyProduction
    });
    await addDoc(collection(db, "ledger"), ledgerItem);
  } catch (err) {
    console.warn("Production saved locally:", err?.message);
  }
}

export async function submitB2BOrder({ flavor, qty, dest, client, phone, notes }) {
  const cartons = parseInt(qty, 10);
  if (!cartons || cartons <= 0) throw new Error("يرجى إدخال كمية صالحة بالكرتونة");

  const today = getTodayISO();
  const orderNum = 885 + store.orders.length;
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

  // Deduct stock from matching wafer product(s)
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

// Helper: compress image file to clean JPEG Data URL (<350 KB) for Firestore fallback
function compressImageToDataUrl(file, maxWidth = 960, quality = 0.78) {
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

  // Attempt Firebase Storage upload first
  try {
    const storageRef = ref(storage, `foco-media/${imgKey}_${Date.now()}.jpg`);
    const uploadPromise = uploadBytes(storageRef, file);
    const timeoutPromise = new Promise((_, rej) =>
      setTimeout(() => rej(new Error("Storage upload timeout")), 6000)
    );
    const snap = await Promise.race([uploadPromise, timeoutPromise]);
    finalUrl = await getDownloadURL(snap.ref);
  } catch {
    // Fallback to compressed Data URL saved straight into Firestore
    finalUrl = await compressImageToDataUrl(file);
  }

  // Persist URL to the corresponding Firestore document & local state
  if (imgKey === "hero_banner") {
    store.branding.heroBannerUrl = finalUrl;
    notify();
    try {
      await setDoc(doc(db, "site_settings", "branding"), { heroBannerUrl: finalUrl }, { merge: true });
    } catch (err) {
      console.warn("Hero banner saved locally:", err?.message);
    }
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
