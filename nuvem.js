// The office's database, opened once for the main page.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
const fb = initializeApp({
  apiKey: "AIzaSyD5IJUcFz9DqfY6tz_EyNwERFZPsm-uDSc",
  authDomain: "escritorio-f20fa.firebaseapp.com",
  projectId: "escritorio-f20fa",
  storageBucket: "escritorio-f20fa.firebasestorage.app",
  messagingSenderId: "521776994949",
  appId: "1:521776994949:web:a68abec804bb99eab5e7ec"
});
export const auth = getAuth(fb);
export const fs = initializeFirestore(fb, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
