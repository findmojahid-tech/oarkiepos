/**
 * OarkieOS restore safety gate.
 * Import a full original-format business export into a NEW local business.
 * Never overwrite an existing shop or mutate the source backup.
 */
import { openDb, ensureSuite, makeId, DB_NAME, DB_VERSION } from "./business-core.mjs";

export const BACKUP_FORMAT = "posora-register-backup";
export const BACKUP_MAX_BYTES = 50 * 1024 * 1024;
const validText = (value, max) => typeof value === "string" &&
  value.trim().length > 0 && value.length <= max;
const int = n => Number.isSafeInteger(n);
const amount = n => int(n) && n >= 0 && n <= 1000000000000;
const stamp = n => typeof n === "number" && Number.isFinite(n) && n > 0;

export function validateBusinessBackup(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("This is not a valid business backup.");
  if (data.format !== BACKUP_FORMAT || data.version !== 1) {
    throw new Error("Unsupported backup format/version. Export a complete business JSON from OarkieOS first.");
  }
  const state = data.state;
  if (!state || typeof state !== "object" || !state.shop || typeof state.shop !== "object") {
    throw new Error("Business metadata is missing.");
  }
  const shop = state.shop;
  if (!validText(shop.id, 100) || !validText(shop.name, 120)) throw new Error("Invalid business identity.");
  if (!Array.isArray(state.products) || state.products.length > 100000) throw new Error("Product catalog is invalid.");
  if (!Array.isArray(data.receipts) || data.receipts.length > 250000) throw new Error("Receipt list is invalid.");
  if (state.held !== undefined && !Array.isArray(state.held)) throw new Error("Held sales must be a list.");
  if (state.backOffice !== undefined &&
      (!state.backOffice || typeof state.backOffice !== "object" || Array.isArray(state.backOffice))) {
    throw new Error("Business Suite data is invalid.");
  }
  if (state.backOffice) {
    // Validate critical ledgers before allowing a restore. Preserve versioned fields intact.
    const s = ensureSuite(state.backOffice);
    if (s.purchases.some(x=>!x || !amount(x.total) || !amount(x.paid) || x.paid>x.total)) {
      throw new Error("Invalid purchases in backup.");
    }
    if (s.payroll.some(x=>!x || !amount(x.payable) || !amount(x.paid) || x.paid>x.payable)) {
      throw new Error("Invalid payroll data in backup.");
    }
    if (s.onlineOrders.some(x=>!x || !amount(x.total) || !amount(x.paid) || x.paid>x.total)) {
      throw new Error("Invalid online orders in backup.");
    }
  }
  const productIds = new Set();
  for (const product of state.products) {
    if (!product || !validText(product.id, 120) || !validText(product.name, 240) ||
        !amount(product.price) || (product.stock !== null &&
        (!int(product.stock) || product.stock < 0))) {
      throw new Error("Invalid product values in backup.");
    }
    if (productIds.has(product.id)) throw new Error("Duplicate product ID in backup.");
    productIds.add(product.id);
  }
  const receiptIds = new Set(), serials = new Set();
  let latest = 0;
  for (const receipt of data.receipts) {
    if (!receipt || !validText(receipt.id, 120) ||
        (receipt.shop !== undefined && receipt.shop !== shop.id) ||
        !int(receipt.serial) || receipt.serial < 1 ||
        !stamp(receipt.created) || !amount(receipt.total) ||
        !Array.isArray(receipt.lines) || receipt.lines.length > 1000) {
      throw new Error("Invalid receipt identity, dates or totals.");
    }
    if (receiptIds.has(receipt.id) || serials.has(receipt.serial)) {
      throw new Error("Duplicate receipt or invoice serial in backup.");
    }
    receiptIds.add(receipt.id);
    serials.add(receipt.serial);
    latest = Math.max(latest,receipt.serial);
    for (const line of receipt.lines) {
      if (!line || !validText(line.id,120) || !validText(line.name,240) ||
          !int(line.qty) || line.qty <= 0 || !amount(line.amount)) {
        throw new Error("Invalid item line in receipt.");
      }
    }
  }
  return {
    businessName: shop.name,
    originalBusinessId: shop.id,
    products: state.products.length,
    invoices: data.receipts.length,
    hasBackOffice: Boolean(state.backOffice),
    lastSerial: latest
  };
}

export function planBusinessRestore(backup, businessName, id = makeId()) {
  const summary = validateBusinessBackup(backup);
  const label = String(businessName || summary.businessName + " (Restored)").trim();
  if (!validText(label, 90)) throw new Error("Restored business name must be 1–90 characters.");
  if (!validText(id, 120) || id === summary.originalBusinessId) {
    throw new Error("Restore requires a new, unique business identity.");
  }
  // JSON round-trip limits the import to plain data and protects the in-memory input.
  const state = JSON.parse(JSON.stringify(backup.state));
  const receipts = JSON.parse(JSON.stringify(backup.receipts));
  state.shop.id = id;
  state.shop.name = label;
  state.shop.revision = Math.max(1, (int(state.shop.revision) ? state.shop.revision : 0) + 1);
  state.shop.nextReceipt = Math.max(summary.lastSerial + 1,
    int(state.shop.nextReceipt) ? state.shop.nextReceipt : 1);
  if (!Array.isArray(state.held)) state.held = [];
  for (const r of receipts) r.shop = id;
  return { state, receipts, summary };
}


/** The original POS creates v1 stores on first run; enable recovery on a new device
 *  even if the user has not created a local business there yet. */
export async function ensureRestoreDatabase() {
 if (!globalThis.indexedDB) throw new Error("IndexedDB is unavailable in this browser.");
 return new Promise((resolve,reject)=>{
   const request=indexedDB.open(DB_NAME, DB_VERSION);
   request.onupgradeneeded=()=>{
     const database=request.result;
     if (!database.objectStoreNames.contains("stores")) {
       database.createObjectStore("stores",{keyPath:"shop.id"});
     }
     if (!database.objectStoreNames.contains("sales")) {
       const store=database.createObjectStore("sales",{keyPath:["shop","id"]});
       store.createIndex("bySerial",["shop","serial"],{unique:true});
       store.createIndex("byTime",["shop","created"]);
     }
   };
   request.onsuccess=()=>{
     const database=request.result;
     const valid=database.objectStoreNames.contains("stores") && database.objectStoreNames.contains("sales");
     database.close();
     if(valid) resolve();
     else reject(new Error("The existing POS database is incomplete; no data was changed."));
   };
   request.onerror=()=>reject(request.error||new Error("Could not prepare local recovery storage."));
   request.onblocked=()=>reject(new Error("Close other POS tabs before restoring."));
 });
}

export async function restoreBusinessFromBackup(backup, businessName) {
  // All verification runs before the IndexedDB transaction starts.
  const { state, receipts, summary } = planBusinessRestore(backup, businessName);
  await ensureRestoreDatabase();
  const db = await openDb();
  await new Promise((resolve,reject) => {
    let tx,fail;
    try {
      tx = db.transaction(["stores","sales"],"readwrite");
      const stores=tx.objectStore("stores"), sales=tx.objectStore("sales");
      // add() aborts instead of overwriting on an accidental collision.
      stores.add(state);
      for(const receipt of receipts) sales.add(receipt);
      tx.oncomplete=resolve;
      tx.onabort=()=>reject(fail||tx.error||new Error("Backup restore was cancelled."));
      tx.onerror=()=>{fail=tx.error||new Error("Cannot restore this backup.");};
    } catch(e) {
      if (tx) try { tx.abort(); } catch {}
      reject(e);
    }
  });
  return {shop:state.shop,summary};
}

export async function parseBackupFile(file) {
  if (!file || typeof file.size !== "number" || !file.size) throw new Error("Choose a JSON business backup.");
  if (file.size > BACKUP_MAX_BYTES) {
    throw new Error("Backup file exceeds 50 MB. Use a smaller valid business backup.");
  }
  const raw=await file.text();
  let backup;
  try { backup=JSON.parse(raw); }
  catch { throw new Error("This file is not readable JSON."); }
  const summary=validateBusinessBackup(backup);
  return {backup,summary};
}
