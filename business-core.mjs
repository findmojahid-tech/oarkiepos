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
  exchanges: [],
  staff: [],
  salesAttribution: [],
  attendance: [],
  payroll: [],
  payrollPayments: [],
  cashClosings: [],
  transfers: [],
  onlineOrders: [],
  codSettlements: [],
  accountOpening: {},
  businessSettings: {},
  pricingMode: "retail"
});
export function ensureSuite(source) {
  const a = source && typeof source === "object" ? source : {};
  const empty = blankSuite();
  for (const key of Object.keys(empty)) {
    if (Array.isArray(empty[key])) empty[key] = Array.isArray(a[key]) ? a[key] : [];
    else if (key === "catalog" || key === "accountOpening" || key === "businessSettings") empty[key] = a[key] && typeof a[key] === "object" && !Array.isArray(a[key]) ? a[key] : {};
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
  const used = s.returns.filter(x => x.saleId === sale.id && x.productId === productId).reduce((a, x) => a + x.qty, 0)
    + (s.exchanges||[]).filter(x => x.saleId === sale.id && x.productId === productId).reduce((a,x)=>a+x.returnQty,0);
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
  const entry = {id: makeId(), at: Date.now(), supplierId: supplier.id, productId: p.id, productName: p.name, qty, cost, total, paid, method: String(details.method || "Cash"), note: String(details.note || "").slice(0, 240)};
  suite.purchases.unshift(entry);
  return entry;
}
export function recordReturn(state, suite, sale, details) {
  const line = sale.lines.find(x => x.id === details.productId);
  if (!line) throw new Error("Choose an item from this receipt.");
  const qty = milli(details.quantity, line.unit);
  if (qty > returnableQty(suite, sale, line.id)) throw new Error("Return quantity exceeds unsurrendered quantity.");
  const refund = cents(details.refund);
  const maxLineRefund = Math.round(line.amount * qty / line.qty * (sale.subtotal ? (sale.total-(sale.shipping||0)) / sale.subtotal : 0));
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
  const entry = {id: makeId(), at: Date.now(), saleId: sale.id, saleSerial: sale.serial, productId: line.id, productName: line.name, qty, refund, refundAccount: String(details.refundAccount || "Cash"), restock: Boolean(details.restock), reason: String(details.reason || "").slice(0, 120)};
  suite.returns.unshift(entry);
  return entry;
}

/**
 * Invoice-linked exchange. Fully settled at the moment of recording, not
 * a new sale or an edit of an immutable original invoice.
 * Money delta: positive = additional collection; negative = refund.
 * Source inventory and replacement stock change atomically via mutateShop.
 */
export function recordExchange(state,suite,sale,d) {
 const original=sale.lines.find(l=>l.id===d.productId);
 if(!original)throw new Error("Select a product from the original invoice.");
 const replacement=requireProduct(state,d.replacementId);
 if(!replacement||["service","hour"].includes(replacement.unit))throw new Error("Choose a stockable replacement product.");
 if(original.id===replacement.id)throw new Error("Choose a different replacement product.");
 const returnQty=milli(d.returnQty,original.unit);
 const newQty=milli(d.newQty,replacement.unit);
 if(returnQty>returnableQty(suite,sale,original.id))throw new Error("Exchange quantity exceeds available invoice quantity.");
 if(replacement.stock!==null && replacement.stock<newQty)throw new Error("Insufficient replacement stock.");
 const originalProduct=state.products.find(x=>x.id===original.id);
 const restock=d.restock!==false;
 if(restock && (!originalProduct||originalProduct.stock===null))throw new Error("Original item cannot be restocked. Select damaged/no restock.");
 if(restock&&originalProduct.stock+returnQty>999999999)throw new Error("Restocking would exceed capacity.");
 const ratio=Number(sale.subtotal)>0 ? (Number(sale.subtotal)-Number(sale.discount||0)+Number(sale.vat||0))/Number(sale.subtotal) : 1;
 const oldValue=Math.round(original.amount*returnQty/original.qty*ratio);
 const newValue=Math.round(replacement.price*newQty/1000);
 const difference=newValue-oldValue;
 const account=String(d.account||"Cash");
 if(!ACCOUNTS.includes(account))throw new Error("Invalid settlement account.");
 // Operator confirms the delta is fully collected or refunded externally.
 if(!d.settled)throw new Error("Confirm the additional payment/refund is already settled before recording.");
 if(restock)originalProduct.stock+=returnQty;
 if(replacement.stock!==null)replacement.stock-=newQty;
 const entry={id:makeId(),saleId:sale.id,saleSerial:sale.serial,at:Date.now(),
   productId:original.id,productName:original.name,returnQty,restock,
   replacementId:replacement.id,replacementName:replacement.name,newQty,
   oldValue,newValue,difference,account,note:String(d.note||"").slice(0,160)};
 suite.exchanges.unshift(entry);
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


/* Management records — local device only; not an authentication or permission system. */
export const ACCOUNTS = Object.freeze(["Cash", "Bank", "bKash", "Nagad", "Card"]);
export function toMonth(value) {
  const s=String(value||"");
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(s)) throw new Error("Month must be YYYY-MM.");
  return s;
}
export function toDay(value) {
  const s=String(value||"");
  if(!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s)) throw new Error("Date must be YYYY-MM-DD.");
  if(new Date(s+"T00:00:00Z").toISOString().slice(0,10)!==s)throw new Error("Invalid calendar date.");
  return s;
}
export function recordStaff(suite,details) {
  const name=requireName(details.name,"Employee name");
  const role=requireName(details.role||"Staff","Role");
  const salary=cents(details.salary||0);
  const employee={id:makeId(),name,role,salary,phone:String(details.phone||"").slice(0,40),active:true,at:Date.now()};
  suite.staff.push(employee);
  return employee;
}
export function checkStaffIn(suite,staffId,date,time=Date.now()) {
  if(!suite.staff.some(x=>x.id===staffId&&x.active))throw new Error("Select an active employee.");
  toDay(date);
  if(suite.attendance.some(x=>x.staffId===staffId&&x.date===date))throw new Error("Attendance has already been started for this date.");
  const entry={id:makeId(),staffId,date,checkIn:time,checkOut:null};
  suite.attendance.unshift(entry);
  return entry;
}
export function checkStaffOut(suite,staffId,date,time=Date.now()){
  const entry=suite.attendance.find(x=>x.staffId===staffId&&x.date===date);
  if(!entry||entry.checkOut!==null)throw new Error("No open attendance for this employee and date.");
  if(time < entry.checkIn)throw new Error("Check-out cannot be earlier than check-in.");
  entry.checkOut=time;
  return entry;
}
export function recordPayroll(suite,details) {
  const staff=suite.staff.find(x=>x.id===details.staffId&&x.active);
  if(!staff)throw new Error("Select an active employee.");
  const month=toMonth(details.month);
  if(suite.payroll.some(x=>x.staffId===staff.id&&x.month===month))throw new Error("Payroll for this employee and month already exists.");
  const bonus=cents(details.bonus||0), deduction=cents(details.deduction||0), paid=cents(details.paid||0);
  const payable=staff.salary+bonus-deduction;
  if(payable<0)throw new Error("Deduction exceeds salary and bonus.");
  if(paid>payable)throw new Error("Paid amount cannot exceed payroll payable.");
  const account=String(details.account||"Cash");
  if(!ACCOUNTS.includes(account))throw new Error("Invalid payroll payment account.");
  const item={id:makeId(),staffId:staff.id,month,base:staff.salary,bonus,deduction,payable,paid,account,at:Date.now()};
  suite.payroll.unshift(item);
  if(paid) suite.cashbook.unshift({id:makeId(),at:item.at,kind:"expense",account,category:"Payroll",amount:paid,note:staff.name+" · "+month,sourceId:item.id});
  return item;
}
/**
 * Payroll can be paid in installments. Historical payroll records and initial
 * payments remain immutable; subsequent payments are independent postings.
 */
export function payrollOutstanding(suite, payrollId) {
  const payroll = suite.payroll.find(x => x.id === payrollId);
  if (!payroll) throw new Error("Payroll record not found.");
  const paidLater = (suite.payrollPayments || [])
    .filter(x => x.payrollId === payrollId)
    .reduce((sum, x) => sum + x.amount, 0);
  return Math.max(0, payroll.payable - payroll.paid - paidLater);
}
export function recordPayrollPayment(suite, payrollId, details) {
  const payroll = suite.payroll.find(x => x.id === payrollId);
  if (!payroll) throw new Error("Payroll record not found.");
  const amount = requirePositiveAmount(details.amount);
  if (amount > payrollOutstanding(suite, payrollId)) {
    throw new Error("Salary payment exceeds remaining payable amount.");
  }
  const account = String(details.account || "Cash");
  if (!ACCOUNTS.includes(account)) throw new Error("Invalid salary payment account.");
  const reference = String(details.reference || "").trim().slice(0, 160);
  const at = Date.now();
  const entry = {
    id: makeId(), at, payrollId, staffId: payroll.staffId,
    amount, account, reference
  };
  suite.payrollPayments.unshift(entry);
  const employee = suite.staff.find(x => x.id === payroll.staffId);
  suite.cashbook.unshift({
    id: makeId(), at, kind: "expense", account,
    category: "Payroll", amount,
    note: (employee?.name || "Employee") + " · " + payroll.month +
      (reference ? " · " + reference : ""),
    sourceId: entry.id
  });
  return entry;
}

export function recordTransfer(suite,details) {
 const amount=requirePositiveAmount(details.amount);
 const from=String(details.from),to=String(details.to);
 if(!ACCOUNTS.includes(from)||!ACCOUNTS.includes(to)||from===to)throw new Error("Select two different valid accounts.");
 const entry={id:makeId(),at:Date.now(),from,to,amount,note:String(details.note||"").slice(0,160)};
 suite.transfers.unshift(entry);
 return entry;
}
export function accountMovement(suite,sales,account){
  if(!ACCOUNTS.includes(account))throw new Error("Invalid account.");
  const norm=s=>String(s||"").trim().toLowerCase();
  const sold=sales.filter(x=>norm(x.method)===norm(account)).reduce((sum,x)=>sum+x.total,0);
  const other=suite.cashbook.filter(x=>norm(x.account)===norm(account)).reduce((sum,x)=>sum+(x.kind==="income"?x.amount:-x.amount),0);
  const supplier=suite.supplierPayments.filter(x=>norm(x.method)===norm(account)).reduce((sum,x)=>sum-x.amount,0)
    - suite.purchases.filter(x=>norm(x.method||"Cash")===norm(account)).reduce((sum,x)=>sum-x.paid,0);
  const collections=suite.customerLedger.filter(x=>x.kind==="collection"&&norm(x.account||"Cash")===norm(account)).reduce((sum,x)=>sum+x.amount,0);
  const refunds=suite.returns.filter(x=>norm(x.refundAccount||"Cash")===norm(account)).reduce((sum,x)=>sum-x.refund,0);
  const exchanges=(suite.exchanges||[]).filter(x=>norm(x.account||"Cash")===norm(account)).reduce((sum,x)=>sum+x.difference,0);
  const onlinePaid=suite.onlineOrders.filter(x=>x.payment==="Prepaid"&&norm(x.account||"bKash")===norm(account)&&x.status!=="Cancelled").reduce((sum,x)=>sum+x.paid,0);
  const cod=suite.codSettlements.filter(x=>norm(x.account||"Bank")===norm(account)).reduce((sum,x)=>sum+x.net,0);
  const transfers=suite.transfers.reduce((sum,x)=>sum+(x.to===account?x.amount:0)-(x.from===account?x.amount:0),0);
  const opening=Number(suite.accountOpening?.[account]||0);
  return {opening,sold,other,supplier,collections,refunds,exchanges,onlinePaid,cod,transfers,recorded:opening+sold+other+supplier+collections+refunds+exchanges+onlinePaid+cod+transfers};
}


/**
 * Manual e-commerce order fulfillment; no courier API or payment verification.
 * Reserved stock is debited at order creation and restored exactly once if cancelled.
 */
export const ONLINE_CHANNELS = Object.freeze(["Facebook","WhatsApp","Website","Instagram","Phone","Other"]);
export const ONLINE_STATUS = Object.freeze(["New","Confirmed","Packed","Shipped","Delivered","Cancelled","RTO"]);
export const COURIERS = Object.freeze(["Not assigned","Steadfast","Pathao","REDX","Other"]);
export function createOnlineOrder(state,suite,d) {
 const product=requireProduct(state,d.productId);
 if(product.unit==="service"||product.unit==="hour")throw new Error("Choose a physical stock item.");
 const qty=milli(d.quantity,product.unit);
 const channel=String(d.channel||"Facebook"),payment=String(d.payment||"COD");
 if(!ONLINE_CHANNELS.includes(channel))throw new Error("Unknown sales channel.");
 if(!["COD","Prepaid"].includes(payment))throw new Error("Invalid payment type.");
 const unitPrice=cents(d.unitPrice ?? (product.price/100));
 const shipping=cents(d.shipping||0),discount=cents(d.discount||0);
 const amount=Math.round(qty*unitPrice/1000);
 const total=amount+shipping-discount;
 if(total<0)throw new Error("Discount exceeds merchandise and delivery total.");
 const paid=payment==="Prepaid"?cents(d.paid||0):0;
 if(paid>total)throw new Error("Paid amount exceeds online order total.");
 if(payment==="Prepaid"&&paid!==total)throw new Error("Prepaid orders must be paid in full. Use COD for unpaid orders.");
 const account=String(d.account||"bKash");
 if(!ACCOUNTS.includes(account))throw new Error("Invalid payment account.");
 const name=requireName(d.customer,"Customer name"),phone=String(d.phone||"").trim();
 if(phone.length<7||phone.length>30)throw new Error("Enter a valid contact number.");
 const address=requireName(d.address,"Delivery address");
 if(product.stock!==null&&product.stock<qty)throw new Error("Not enough stock. No online order created.");
 if(product.stock!==null)product.stock-=qty;
 const order={id:makeId(),at:Date.now(),channel,customer:name,phone,address,productId:product.id,productName:product.name,sku:product.sku,unit:product.unit,
   qty,unitPrice,amount,shipping,discount,total,payment,paid,account,stockReserved:product.stock!==null,
   status:"New",courier:"Not assigned",tracking:"",remarks:String(d.remarks||"").slice(0,240),events:[{status:"New",at:Date.now()}]};
 suite.onlineOrders.unshift(order);
 return order;
}
export function updateOnlineOrder(state,suite,orderId,next,courier="Not assigned",tracking="",restock=true) {
 const order=suite.onlineOrders.find(o=>o.id===orderId);
 if(!order)throw new Error("Order not found.");
 const allowed={
  New:["Confirmed","Cancelled"],Confirmed:["Packed","Cancelled"],Packed:["Shipped","Cancelled"],
  Shipped:["Delivered","RTO"],Delivered:[],Cancelled:[],RTO:[]
 };
 if(!allowed[order.status]?.includes(next))throw new Error("Invalid order transition. Follow the fulfillment sequence.");
 if((next==="Cancelled"||next==="RTO") && order.paid>0)throw new Error("Refund prepaid funds before cancelling or returning this order.");
 if(next==="Shipped"){
   if(!COURIERS.includes(courier)||courier==="Not assigned")throw new Error("Select a courier.");
   if(!String(tracking||"").trim())throw new Error("Enter tracking reference for shipped parcels.");
   order.courier=courier;order.tracking=String(tracking).trim().slice(0,120);
 }
 if((next==="Cancelled"||next==="RTO")&&order.stockReserved){
   const product=state.products.find(x=>x.id===order.productId);
   if(product&&product.stock!==null && (next==="Cancelled"||restock)){
     if(product.stock+order.qty>999999999)throw new Error("Stock capacity exceeded. Investigate manually.");
     product.stock+=order.qty;
   }
   order.stockReserved=false;
 }
 order.status=next;
 if(next==="RTO")order.rtoDisposition=restock?"Resellable":"Damaged";
 order.events.push({status:next,at:Date.now()});
 return order;
}
export function recordCodSettlement(suite,orderId,details){
 const order=suite.onlineOrders.find(o=>o.id===orderId);
 if(!order||order.payment!=="COD"||order.status!=="Delivered")throw new Error("Only delivered COD orders can be settled.");
 const gross=requirePositiveAmount(details.gross),fee=cents(details.fee||0);
 if(fee>gross)throw new Error("Courier fee cannot exceed settled amount.");
 const collected=suite.codSettlements.filter(x=>x.orderId===order.id).reduce((a,x)=>a+x.gross,0);
 if(gross>order.total-collected)throw new Error("Settlement exceeds remaining COD receivable.");
 const account=String(details.account||"Bank");
 if(!ACCOUNTS.includes(account))throw new Error("Invalid receiving account.");
 const item={id:makeId(),at:Date.now(),orderId:order.id,courier:order.courier,gross,fee,net:gross-fee,account,reference:String(details.reference||"").slice(0,160)};
 suite.codSettlements.unshift(item);
 return item;
}
export function remainingCod(suite,orderId){
 const order=suite.onlineOrders.find(o=>o.id===orderId);
 if(!order||order.payment!=="COD"||order.status==="Cancelled"||order.status==="RTO")return 0;
 return Math.max(0,order.total-suite.codSettlements.filter(x=>x.orderId===order.id).reduce((sum,x)=>sum+x.gross,0));
}


/**
 * Daily cash-count reconciliation, by Asia/Dhaka business day.
 * Snapshot is immutable and marked as local/recorded, not bank-verified.
 */
export function dayKey(timestamp) {
 const date=new Date(timestamp);
 if(!Number.isFinite(date.getTime()))throw new Error("Invalid transaction timestamp.");
 return date.toLocaleDateString("en-CA",{timeZone:"Asia/Dhaka",year:"numeric",month:"2-digit",day:"2-digit"});
}
export function cashMovementsForDay(suite, sales, date) {
 toDay(date);
 const onDate=x=>dayKey(x.at??x.created)===date;
 const sum=(list,amount)=>list.filter(onDate).reduce((n,x)=>n+amount(x),0);
 const saleCash=sum(sales.filter(x=>x.method==="Cash"),x=>x.total);
 const income=sum(suite.cashbook.filter(x=>x.kind==="income"&&x.account==="Cash"),x=>x.amount);
 const expenses=sum(suite.cashbook.filter(x=>x.kind==="expense"&&x.account==="Cash"),x=>x.amount);
 const supplierPurchases=sum(suite.purchases.filter(x=>(x.method||"Cash")==="Cash"),x=>x.paid);
 const supplierSettlements=sum(suite.supplierPayments.filter(x=>x.method==="Cash"),x=>x.amount);
 const refunds=sum(suite.returns.filter(x=>(x.refundAccount||"Cash")==="Cash"),x=>x.refund);
 const exchanges=sum((suite.exchanges||[]).filter(x=>(x.account||"Cash")==="Cash"),x=>x.difference);
 const collections=sum(suite.customerLedger.filter(x=>x.kind==="collection"&&(x.account||"Cash")==="Cash"),x=>x.amount);
 const onlinePrepaid=sum(suite.onlineOrders.filter(x=>x.payment==="Prepaid"&&x.status!=="Cancelled"&&x.account==="Cash"),x=>x.paid);
 const cod=sum(suite.codSettlements.filter(x=>x.account==="Cash"),x=>x.net);
 const transferIn=sum(suite.transfers.filter(x=>x.to==="Cash"),x=>x.amount);
 const transferOut=sum(suite.transfers.filter(x=>x.from==="Cash"),x=>x.amount);
 const net=saleCash+income+collections+onlinePrepaid+cod+transferIn+exchanges-
   expenses-supplierPurchases-supplierSettlements-refunds-transferOut;
 return {saleCash,income,expenses,supplierPurchases,supplierSettlements,refunds,exchanges,collections,onlinePrepaid,cod,transferIn,transferOut,net};
}
export function recordCashClose(suite,sales,details) {
 const date=toDay(details.date);
 if(date>dayKey(Date.now()))throw new Error("Cannot close a future business day.");
 if(suite.cashClosings.some(x=>x.date===date))throw new Error("Cash closing for this date already exists.");
 const opening=cents(details.opening||0);
 const counted=cents(details.counted);
 const movements=cashMovementsForDay(suite,sales,date);
 const expected=opening+movements.net;
 const variance=counted-expected;
 const entry={id:makeId(),at:Date.now(),date,opening,counted,expected,variance,movements,
   note:String(details.note||"").slice(0,240)};
 suite.cashClosings.unshift(entry);
 return entry;
}

/* Manual employee attribution of an immutable saved POS sale; this does not
 * authenticate the cashier. Server-enforced role controls require a backend. */
export function assignSaleToStaff(suite,sale,staffId) {
 if(!sale||!sale.id||!Array.isArray(sale.lines))throw new Error("Select a saved invoice.");
 const employee=suite.staff.find(x=>x.id===staffId);
 if(!employee||!employee.active)throw new Error("Choose an active employee.");
 const exists=suite.salesAttribution.find(x=>x.saleId===sale.id);
 if(exists){exists.staffId=employee.id;exists.updatedAt=Date.now();return exists;}
 const record={id:makeId(),saleId:sale.id,saleSerial:sale.serial,staffId:employee.id,at:Date.now()};
 suite.salesAttribution.unshift(record);
 return record;
}
