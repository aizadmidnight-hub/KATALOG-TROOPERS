import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  EmailAuthProvider, initializeAuth, inMemoryPersistence, reauthenticateWithCredential,
  signInWithEmailAndPassword, signOut,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  getDatabase, onValue, ref, runTransaction, serverTimestamp, update,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";

export const MAX_QUANTITY = 999999;

export function connectOrders(config) {
  const app = initializeApp(config.firebase, "troopers-orders");
  const auth = initializeAuth(app, { persistence: inMemoryPersistence });
  const database = getDatabase(app);
  const orderRef = (key) => ref(database, "troopersCatalogOrders/" + key);

  async function verifyPassword(password) {
    const user = auth.currentUser;
    if (!user || user.uid !== config.adminUid) throw new Error("Login semula sebagai admin.");
    const credential = EmailAuthProvider.credential(config.adminEmail, password);
    await reauthenticateWithCredential(user, credential);
    await user.getIdToken(true);
  }

  return {
    async login(password) {
      const { user } = await signInWithEmailAndPassword(auth, config.adminEmail, password);
      if (user.uid !== config.adminUid) {
        await signOut(auth);
        throw new Error("Akaun ini tiada akses admin.");
      }
    },

    logout() {
      return signOut(auth);
    },

    watchConnection(callback) {
      return onValue(ref(database, ".info/connected"), (snapshot) => callback(snapshot.val() === true));
    },

    watchOrder(key, callback, onError) {
      return onValue(orderRef(key), (snapshot) => callback(snapshot.val()?.quantities ?? {}), onError);
    },

    async saveSize(key, jobName, size, value, isDelta) {
      const result = await runTransaction(orderRef(key), (current) => {
        const quantities = { ...current?.quantities };
        const previous = Number.isInteger(quantities[size]) ? quantities[size] : 0;
        const next = Math.min(MAX_QUANTITY, Math.max(0, isDelta ? previous + value : value));

        if (next === 0) delete quantities[size];
        else quantities[size] = next;

        return { jobName, quantities, updatedAt: serverTimestamp() };
      }, { applyLocally: false });

      if (!result.committed) throw new Error("Perubahan belum disimpan.");
      return result.snapshot.val()?.quantities ?? {};
    },

    async reset(key, password) {
      await verifyPassword(password);
      const result = await runTransaction(orderRef(key), () => null, { applyLocally: false });
      if (!result.committed) throw new Error("Reset belum disimpan.");
    },

    async resetOrders(keys, password) {
      await verifyPassword(password);
      const changes = Object.fromEntries(keys.map((key) => [key, null]));
      await update(ref(database, "troopersCatalogOrders"), changes);
    },
  };
}
