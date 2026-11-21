/*
 * OarkieOS Business Suite v2.1 — local business operations.
 * Uses the existing Posora IndexedDB v1 stores without changing its schema.
 * All monetary values are stored as integer poisha, quantities as thousandths.
 */
export const DB_NAME = "posora-offline-register";
export const DB_VERSION = 1;
export const SUITE_VERSION = 1;
const MAX = Number.MAX_SAFE_INTEGER;
const uuid = () => globalThis.crypto.randomUUID();
export const blankSuite = () => ({
  version: SUITE_VERSION,
  catalog: {},
  suppliers: [],
  purchases: [],
  purchaseReturns: [],
  supplierPayments: [],
  customers: [],
  customerLedger: [],
  cashbook: [],
  returns: [],
  pricingMode: "retail"
});
export function ensureSuite(source) {
  const a = source && typeof source === "object" ? source : {};
  const empty = blankSuite();
  for (const key of Object.keys(empty)) {
    if (Array.isArray(empty[key])) empty[key] = Array.isArray(a[key]) ? a[key] : [];
    else if (key === "catalog") empty.catalog = a.catalog && typeof a.catalog === "object" && !Array.isArray(a.catalog) ? a.catalog : {};
    else if (key === "pricingMode") empty.pricingMode = a.pricingMode === "wholesale" ? "wholesale" : "retail";
  }
  return empty;
}
export function cents(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 10000000) throw new Error("Enter a valid amount (0 to 10,000,000).");
  return Math.round(n * 100);
}
export function milli(value, unit = "each") {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0 || n > 100000) throw new Error("Enter a positive quantity.");
  const amount = Math.round(n * 1000);
  if (!amount || Math.abs(amount / 1000 - n) > 0.00001) throw new Error("Use at most three decimal places.");
  if (unit === "each" && amount % 1000 !== 0) throw new Error("Pieces must use whole quantities.");
  return amount;
}
export function qtyText(n) {
  return Number((n / 1000).toFixed(3)).toLocaleString("en-BD", { maximumFractionDigits: 3 });
}
export function amountText(n) {
  return "৳" + (n / 100).toLocaleString("en-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
export function supplierDue(s, id) {
  return s.purchases.filter(x => x.supplierId === id).reduce((a, x) => a + x.total - x.paid, 0)
    - s.purchaseReturns.filter(x => x.supplierId === id).reduce((a, x) => a + x.credit, 0)
    - s.supplierPayments.filter(x => x.supplierId === id).reduce((a, x) => a + x.amount, 0);
}
export function customerDue(s, id) {
  return s.customerLedger.filter(x => x.customerId === id).reduce((a, x) => a + (x.kind === "due" ? x.amount : -x.amount), 0);
}
export function saleRefund(s, saleId) {
  return s.returns.filter(x => x.saleId === saleId).reduce((a, x) => a + x.refund, 0);
}
export function returnableQty(s, sale, productId) {
  const original = sale.lines.filter(x => x.id === productId).reduce((a, x) => a + x.qty, 0);
  const used = s.returns.filter(x => x.saleId === sale.id && x.productId === productId).reduce((a, x) => a + x.qty, 0);
  return Math.max(0, original - used);
}
export function summarize(state, sales) {
  const b = ensureSuite(state.backOffice);
  const grossSales = sales.reduce((a, x) => a + x.total, 0);
  const returns = b.returns.reduce((a, x) => a + x.refund, 0);
  const expenses = b.cashbook.filter(x => x.kind === "expense").reduce((a, x) => a + x.amount, 0);
  const manualIncome = b.cashbook.filter(x => x.kind === "income").reduce((a, x) => a + x.amount, 0);
  const supplierDueTotal = b.suppliers.reduce((a, x) => a + supplierDue(b, x.id), 0);
  const customerDueTotal = b.customers.reduce((a, x) => a + customerDue(b, x.id), 0);
  const stockItems = state.products.filter(x => x.stock !== null);
  const low = stockItems.filter(x => x.stock <= (b.catalog[x.id]?.lowStock || 0)).length;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
  const todaySales = sales.filter(x => new Date(x.created).toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }) === today).reduce((a, x) => a + x.total, 0);
  return {grossSales, returns, expenses, manualIncome, supplierDueTotal, customerDueTotal, low, todaySales, salesCount: sales.length, stockCount: stockItems.length};
}
export function csvEscape(value) {
  let s = String(value ?? "");
  if (/^[ \t]*[=+\-@]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}
export function csv(rows) { return "\uFEFF" + rows.map(row => row.map(csvEscape).join(",")).join("\r\n"); }
export function download(filename, blob) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href; a.download = filename; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 3000);
}
export function makeId() { return uuid(); }

let connection;
export async function openDb() {
  if (!connection) connection = new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) { reject(new Error("Offline business storage is not available.")); return; }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => { try { req.transaction.abort(); } catch {} };
    req.onsuccess = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("stores") || !db.objectStoreNames.contains("sales")) {
        db.close(); connection = null; reject(new Error("Create a business in POS before opening Business Suite.")); return;
      }
      db.onversionchange = () => { db.close(); connection = null; };
      resolve(db);
    };
    req.onerror = () => { connection = null; reject(req.error || new Error("Could not open POS storage.")); };
    req.onblocked = () => { connection = null; reject(new Error("Close other POS tabs and retry.")); };
  });
  return connection;
}
export async function listShops() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("stores", "readonly");
    const req = tx.objectStore("stores").getAll();
    req.onsuccess = () => resolve(req.result.map(x => x.shop).sort((a, b) => a.name.localeCompare(b.name)));
    req.onerror = () => reject(req.error);
  });
}
export async function readShop(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction("stores", "readonly").objectStore("stores").get(id);
    req.onsuccess = () => req.result ? resolve(req.result) : reject(new Error("Business not found in this browser."));
    req.onerror = () => reject(req.error);
  });
}
export async function readSales(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("sales", "readonly");
    const req = tx.objectStore("sales").index("bySerial").getAll(IDBKeyRange.bound([id, 0], [id, MAX]));
    req.onsuccess = () => resolve(req.result.sort((a,b) => b.serial - a.serial));
    req.onerror = () => reject(req.error);
  });
}
/* Mutations and core stock changes commit in ONE existing IDB transaction. */
export async function mutateShop(id, handler) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    let output, handled = false, actualError;
    const tx = db.transaction("stores", "readwrite");
    const store = tx.objectStore("stores");
    const req = store.get(id);
    req.onsuccess = () => {
      try {
        const state = req.result;
        if (!state) throw new Error("Business was removed. Reopen your POS.");
        state.backOffice = ensureSuite(state.backOffice);
        output = handler(state, state.backOffice);
        if (!Number.isSafeInteger(state.shop.revision)) throw new Error("Invalid business revision.");
        state.shop.revision += 1;
        store.put(state);
      } catch (err) { actualError = err; handled = true; try { tx.abort(); } catch {} }
    };
    req.onerror = () => { actualError = req.error; };
    tx.oncomplete = () => resolve(output);
    tx.onabort = () => reject(actualError || tx.error || new Error("Update cancelled."));
    tx.onerror = () => { if (!handled) actualError = tx.error; };
  });
}
export function requireName(value, name = "Name") {
  const v = String(value || "").trim();
  if (v.length < 2 || v.length > 90) throw new Error(name + " must be 2–90 characters.");
  return v;
}
export function requirePositiveAmount(value) {
  const n = cents(value);
  if (!n) throw new Error("Amount must be greater than zero.");
  return n;
}
export function requireProduct(state, id) {
  const item = state.products.find(x => x.id === id);
  if (!item) throw new Error("Product was removed. Reload the list.");
  return item;
}
export function recordPurchase(state, suite, details) {
  const p = requireProduct(state, details.productId);
  const supplier = suite.suppliers.find(x => x.id === details.supplierId);
  if (!supplier) throw new Error("Select an existing supplier.");
  if (p.unit === "service" || p.unit === "hour") throw new Error("Services cannot be restocked.");
  const qty = milli(details.quantity, p.unit);
  const cost = requirePositiveAmount(details.unitCost);
  const total = Math.round(qty * cost / 1000);
  const paid = cents(details.paid || 0);
  if (paid > total) throw new Error("Paid amount exceeds purchase total.");
  if (p.stock !== null && p.stock + qty > 999999999) throw new Error("Stock capacity exceeded.");
  p.stock = (p.stock || 0) + qty;
  const m = suite.catalog[p.id] || {};
  suite.catalog[p.id] = {...m, cost};
  const entry = {id: makeId(), at: Date.now(), supplierId: supplier.id, productId: p.id, productName: p.name, qty, cost, total, paid, note: String(details.note || "").slice(0, 240)};
  suite.purchases.unshift(entry);
  return entry;
}
export function recordReturn(state, suite, sale, details) {
  const line = sale.lines.find(x => x.id === details.productId);
  if (!line) throw new Error("Choose an item from this receipt.");
  const qty = milli(details.quantity, line.unit);
  if (qty > returnableQty(suite, sale, line.id)) throw new Error("Return quantity exceeds unsurrendered quantity.");
  const refund = cents(details.refund);
  const maxLineRefund = Math.round(line.amount * qty / line.qty * (sale.subtotal ? sale.total / sale.subtotal : 0));
  if (refund > maxLineRefund + 1) throw new Error("Refund exceeds the adjusted value of returned items.");
  if (refund > sale.total - saleRefund(suite, sale.id)) throw new Error("Refund exceeds remaining invoice payment.");
  if (!refund && details.restock !== false) throw new Error("Enter an explicit refund amount (or mark as damaged and zero refund).");
  const p = state.products.find(x => x.id === line.id);
  if (details.restock && !p) throw new Error("Product is no longer in catalog. Choose no restock.");
  if (details.restock) {
    if (p.stock !== null) {
      if (p.stock + qty > 999999999) throw new Error("Stock capacity exceeded.");
      p.stock += qty;
    }
  }
  const entry = {id: makeId(), at: Date.now(), saleId: sale.id, saleSerial: sale.serial, productId: line.id, productName: line.name, qty, refund, restock: Boolean(details.restock), reason: String(details.reason || "").slice(0, 120)};
  suite.returns.unshift(entry);
  return entry;
}

export function recordPurchaseReturn(state, suite, purchaseId, quantity, reason = "") {
  const purchase=suite.purchases.find(x=>x.id===purchaseId);
  if (!purchase) throw new Error("Purchase record not found.");
  const product=requireProduct(state,purchase.productId);
  const qty=milli(quantity,product.unit);
  const already=suite.purchaseReturns.filter(x=>x.purchaseId===purchaseId).reduce((a,x)=>a+x.qty,0);
  if(qty > purchase.qty - already) throw new Error("Return exceeds the unreturned purchase quantity.");
  if(product.stock===null || product.stock < qty) throw new Error("Available stock is insufficient for this supplier return.");
  const credit=Math.round(qty*purchase.cost/1000);
  product.stock -= qty;
  const entry={id:makeId(),at:Date.now(),supplierId:purchase.supplierId,purchaseId,productId:product.id,productName:product.name,qty,credit,reason:String(reason).slice(0,160)};
  suite.purchaseReturns.unshift(entry);
  return entry;
}

/* Code 39 narrow/wide patterns. Printed labels require a physical scanner test. */
export const CODE39 = Object.freeze({
 "0":"nnnwwnwnn","1":"wnnwnnnnw","2":"nnwwnnnnw","3":"wnwwnnnnn","4":"nnnwwnnnw",
 "5":"wnnwwnnnn","6":"nnwwwnnnn","7":"nnnwnnwnw","8":"wnnwnnwnn","9":"nnwwnnwnn",
 "A":"wnnnnwnnw","B":"nnwnnwnnw","C":"wnwnnwnnn","D":"nnnnwwnnw","E":"wnnnwwnnn",
 "F":"nnwnwwnnn","G":"nnnnnwwnw","H":"wnnnnwwnn","I":"nnwnnwwnn","J":"nnnnwwwnn",
 "K":"wnnnnnnww","L":"nnwnnnnww","M":"wnwnnnnwn","N":"nnnnwnnww","O":"wnnnwnnwn",
 "P":"nnwnwnnwn","Q":"nnnnnnwww","R":"wnnnnnwwn","S":"nnwnnnwwn","T":"nnnnwnwwn",
 "U":"wwnnnnnnw","V":"nwwnnnnnw","W":"wwwnnnnnn","X":"nwnnwnnnw","Y":"wwnnwnnnn",
 "Z":"nwwnwnnnn","-":"nwnnnnwnw",".":"wwnnnnwnn"," ":"nwwnnnwnn",
 "$":"nwnwnwnnn","/":"nwnwnnnwn","+":"nwnnnwnwn","%":"nnnwnwnwn","*":"nwnnwnwnn"
});
export function code39Svg(input) {
 const text=String(input||"").trim().toUpperCase();
 if(!text || text.length>28 || !/^[A-Z0-9 .$/+%-]+$/.test(text)) throw new Error("Barcode supports up to 28 Code 39 characters (A-Z, digits and - . $ / + %).");
 let x=12, bars="";
 for(const ch of "*"+text+"*"){
   const pattern=CODE39[ch];
   if(!pattern) throw new Error("Unsupported Code 39 character.");
   for(let i=0;i<9;i++){
     const width=pattern[i]==="w"?3:1;
     if(i%2===0) bars+='<rect x="'+x+'" y="0" width="'+width+'" height="42" fill="#000"/>';
     x+=width;
   }
   x+=1;
 }
 return '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Code 39 barcode" viewBox="0 0 '+(x+12)+' 42" preserveAspectRatio="none">'+bars+'</svg>';
}
