// VOCO ERP — Firebase Initialization (v13.5.1 Modular SDK)
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-analytics.js";
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-storage.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

export const firebaseConfig = {
  apiKey: "AIzaSyAzwKCcfUWnWB0jTxHy9abQtRi5UE4zrKA",
  authDomain: "vvoco77.firebaseapp.com",
  projectId: "vvoco77",
  storageBucket: "vvoco77.firebasestorage.app",
  messagingSenderId: "817677487428",
  appId: "1:817677487428:web:ad036bf3c31e4658a2db11",
  measurementId: "G-MFKXLL1C5F"
};

// Initialize Firebase App
export const app = initializeApp(firebaseConfig);

// Initialize Firestore with multi-tab offline persistence
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager()
  })
});

// Initialize Firebase Storage & Auth
export const storage = getStorage(app);
export const auth = getAuth(app);

// Initialize Firebase Analytics safely (guards against adblockers/unsupported contexts)
export let analytics = null;
isSupported()
  .then((supported) => {
    if (supported) {
      analytics = getAnalytics(app);
    }
  })
  .catch(() => {
    analytics = null;
  });
