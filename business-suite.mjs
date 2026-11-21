import {
  ensureSuite, cents, milli, qtyText, amountText, supplierDue, customerDue, saleRefund,
  returnableQty, summarize, csv, download, makeId, listShops, readShop, readSales,
  mutateShop, requireName, requirePositiveAmount, recordPurchase, recordReturn,
  recordPurchaseReturn, code39Svg, ACCOUNTS, recordStaff, checkStaffIn, checkStaffOut, recordPayroll, accountMovement, recordTransfer, toDay, toMonth
} from "./business-core.mjs";

const TABS = [
  ["overview","Overview"],["checkout","POS Counter"],["orders","Orders & invoices"],
  ["catalog","Inventory & pricing"],["purchases","Purchases"],
  ["suppliers","Suppliers"],["customers","Customers"],["cashbook","Income & expenses"],
  ["accounts","Payment accounts"],["staff","Staff & payroll"],["reminders","SMS reminders"],
  ["returns","Returns & exchanges"],["labels","Barcode labels"],["reports","Reports"]
];
const WORKSPACE_MODE = document.documentElement.dataset.oarkieWorkspace === "1";
const NAV_PATHS = {
 overview:"M3 13h8V3H3zm10 8h8V3h-8zM3 21h8v-6H3z",
 checkout:"M4 7h16M4 12h16M4 17h16M6 4v16m12-16v16",
 orders:"M7 3h10l4 4v14H3V3h4zm-1 8h12m-12 4h12",
 catalog:"M4 7l8-4 8 4v10l-8 4-8-4V7zm0 0 8 4 8-4m-8 4v10",
 purchases:"M3 4h2l2 11h12l2-8H6m3 12h.01M18 19h.01",
 suppliers:"M3 7l9-4 9 4v10l-9 4-9-4V7zm9 4v10",
 customers:"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m13-13a4 4 0 1 1-8 0 4 4 0 0 1 8 0zm3 4a4 4 0 0 1 4 4v5",
 cashbook:"M3 6h18v13H3zM3 10h18m-13 5h4",
 accounts:"M3 6h18v13H3zM3 10h18m-13 5h4",
 staff:"M12 12a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2",
 reminders:"M3 5h18v13H8l-5 3V5zM7 9h10m-10 4h7",
 returns:"M3 7v5h5m-5 0a9 9 0 1 0 3-7",
 labels:"M3 6v12m4-12v12m3-12v12m4-12v12m3-12v12m4-12v12",
 reports:"M4 20V4m0 16h16M8 15l4-6 3 3 4-7"
};
const navIcon = id => '<svg class="nav-icon" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(NAV_PATHS[id]||NAV_PATHS.overview)+'"/></svg>';
const rootHost = document.createElement("div");
rootHost.id = "oarkieos-business-suite";
if(WORKSPACE_MODE) rootHost.classList.add("workspace-mode");
document.body.append(rootHost);
const shadow = rootHost.attachShadow({mode:"open"});
const css = document.createElement("link");
css.rel = "stylesheet";
css.href = "/business-suite.css";
shadow.append(css);
const app = document.createElement("div");
shadow.append(app);
let opened = WORKSPACE_MODE, busy = false, tab = "overview", shop = null, sales = [], shops = [];
let flash = "", error = "", needReload = false, selectedSale = "";
const safe = value => String(value ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const date = ts => new Date(ts).toLocaleString("en-BD",{timeZone:"Asia/Dhaka",dateStyle:"medium",timeStyle:"short"});
const bdDate = ts => new Date(ts).toLocaleDateString("en-CA",{timeZone:"Asia/Dhaka"});
const num = n => Number(n || 0).toLocaleString("en-BD");
const field = (label,name,type="text",value="",extra="") => '<label class="field"><span>'+safe(label)+'</span><input name="'+safe(name)+'" type="'+type+'" value="'+safe(value)+'" '+extra+'></label>';
const select = (label,name,entries,selected="",extra="") => '<label class="field"><span>'+safe(label)+'</span><select name="'+safe(name)+'" '+extra+'>'+entries.map(e=>'<option value="'+safe(e[0])+'"'+(String(e[0])===String(selected)?' selected':'')+'>'+safe(e[1])+'</option>').join("")+'</select></label>';
const rows = (heads, entries, empty="No records yet.") => {
  if (!entries.length) return '<p class="empty">'+safe(empty)+'</p>';
  return '<div class="table-wrap"><table><thead><tr>'+heads.map(h=>'<th>'+safe(h)+'</th>').join("")+'</tr></thead><tbody>'+
    entries.map(c=>'<tr>'+c.map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
};
const box = (title, body, description="") => '<section class="panel"><div class="panel-heading"><h3>'+safe(title)+'</h3>'+(description?'<p>'+safe(description)+'</p>':'')+'</div>'+body+'</section>';
const button = (label,action,cls="secondary",attrs="") => '<button type="button" class="'+cls+'" data-action="'+action+'" '+attrs+'>'+safe(label)+'</button>';
const submit = label => '<button class="primary" type="submit"'+(busy?' disabled':'')+'>'+safe(label)+'</button>';
const foot = note => '<p class="notice">'+safe(note)+'</p>';
const head = () => '<header class="suite-header"><div class="brand"><span class="brand-icon">↗</span><div><strong>OarkieOS <em>Workspace</em></strong><small>BUSINESS OPERATING SYSTEM · v3.0 Beta</small></div></div>'+
  '<div class="suite-actions">'+(shops.length>1?select("","suiteShop",shops.map(s=>[s.id,s.name]),shop?.shop.id||"",'aria-label="Choose business"'):'')+
  button("Refresh","refresh","quiet")+(WORKSPACE_MODE?button("Open POS","go-pos","primary"):button("Close","close","quiet close"))+'</div></header>';
const suite = () => ensureSuite(shop?.backOffice);
const getMeta = id => suite().catalog[id] || {};
const productLabel = p => p.name + (p.sku?" · "+p.sku:"");
const inventoryCount = p => p.stock === null ? "Not tracked" : qtyText(p.stock)+" "+(p.unit==="each"?"pcs":p.unit);
const receiptLabel = sale => "#"+sale.serial+" · "+date(sale.created)+" · "+amountText(sale.total);
const readActiveId = () => {
  try { return localStorage.getItem("posora.v1.offline.active"); } catch { return null; }
};
const warnReload = () => {
  needReload = true;
  flash = "Saved in the same POS database. Hold any active cart, then reload the POS to refresh its checkout data.";
};
async function load(initial=false, requestedId=null) {
  shops = await listShops();
  const id = requestedId || readActiveId() || shop?.shop?.id;
  const previousId = shop?.shop?.id;
  const selected = shops.find(s=>s.id===id) || shops[0];
  if(requestedId && selected){try{localStorage.setItem("posora.v1.offline.active",selected.id)}catch{}}
  shop = selected ? await readShop(selected.id) : null;
  sales = selected ? await readSales(selected.id) : [];
  if (initial) { needReload=false; error=""; flash=""; }
  if (selected && (!selectedSale || previousId !== selected.id)) selectedSale=sales[0]?.id || "";
}
function overview() {
  const s=suite(), m=summarize(shop,sales);
  const cards=[["Today's sales",m.todaySales],["Recorded sales",m.grossSales],["Recorded refunds",m.returns],["Supplier net balance",m.supplierDueTotal],["Customer dues (manual)",m.customerDueTotal],["Recorded expenses",m.expenses]];
  const alerts=shop.products.filter(p=>p.stock!==null && p.stock <= (s.catalog[p.id]?.lowStock||0) && s.catalog[p.id]?.lowStock>0);
  const expired=shop.products.filter(p=>s.catalog[p.id]?.expiry && s.catalog[p.id].expiry < bdDate(Date.now()));
  return '<div class="metrics">'+cards.map((m,i)=>'<div class="metric"><span>'+safe(m[0])+'</span><strong>'+amountText(m[1])+'</strong></div>').join("")+'</div>'+
    '<div class="two">'+
    box("Stock alerts", rows(["Product","On hand","Reorder point"],alerts.slice(0,10).map(p=>[safe(p.name),safe(inventoryCount(p)),qtyText(s.catalog[p.id].lowStock)]),"No low-stock alerts."), "Configure reorder levels under Stock & pricing.")+
    box("Expiry watch",rows(["Product","Expiry date"],expired.slice(0,10).map(p=>[safe(p.name),safe(s.catalog[p.id].expiry)]),"No expired products in tracked product-level dates."),"Product-level dates; batch/lot expiry is a later module.")+
    '</div>'+
    box("Recent purchases",rows(["Date","Product","Supplier","Total"],s.purchases.slice(0,8).map(p=>[safe(date(p.at)),safe(p.productName),safe(s.suppliers.find(x=>x.id===p.supplierId)?.name||"Removed supplier"),amountText(p.total)])))+
    foot("Revenue comes from recorded POS sales. Manual cashbook entries, purchases and refunds are shown separately; this is not yet a certified accounting ledger.");
}
function catalog() {
  const s=suite();
  const table=shop.products.map(p=>{
    const m=s.catalog[p.id]||{}, retail=(m.retailPrice??p.price)/100, wholesale=(m.wholesalePrice??p.price)/100;
    return '<form class="item-form" data-form="catalog" data-id="'+safe(p.id)+'"><div class="item-title"><strong>'+safe(p.name)+'</strong><small>'+safe(p.sku||p.unit)+'</small><span>'+safe(inventoryCount(p))+'</span></div><div class="item-grid">'+
      field("Cost ৳","cost","number",(m.cost??0)/100,'min="0" step="0.01" required')+
      field("Retail ৳","retailPrice","number",retail,'min="0" step="0.01" required')+
      field("Wholesale ৳","wholesalePrice","number",wholesale,'min="0" step="0.01" required')+
      field("Reorder at","lowStock","number",(m.lowStock||0)/1000,'min="0" step="0.001"')+
      field("Expiry date","expiry","date",m.expiry||"")+
      '<div class="form-button">'+submit("Save")+'</div></div></form>';
  }).join("");
  return box("Catalog cost & selling prices",
    '<div class="mode"><span>Active POS price: <strong>'+safe(s.pricingMode||"retail")+'</strong></span>'+
      button("Use retail prices","retail","secondary")+button("Use wholesale prices","wholesale","secondary")+'</div>'+
      '<p class="hint">Saving cost, reorder threshold and expiry does not change checkout. Switching selling tiers changes the POS price; hold any open cart and reload before selling.</p>'+
      (table||'<p class="empty">Add a product in Catalog first.</p>'),
    "Your existing SKU, product image, category and stock stay in the original POS.");
}
function purchases() {
  const s=suite();
  const eligible=shop.products.filter(p=>p.unit!=="service"&&p.unit!=="hour");
  const options=eligible.map(p=>[p.id,productLabel(p)]);
  const form= !s.suppliers.length?foot("Add a supplier first under Suppliers."):
    !options.length?foot("Add stockable products in POS Catalog first."):
    '<form class="form-grid" data-form="purchase">'+
    select("Supplier","supplierId",s.suppliers.map(x=>[x.id,x.name]))+
    select("Stock item","productId",options)+
    field("Quantity","quantity","number",1,'min="0.001" step="0.001" required')+
    field("Unit cost ৳","unitCost","number","","min=\"0.01\" step=\"0.01\" required")+
    field("Paid now ৳","paid","number",0,'min="0" step="0.01" required')+
    select("Payment account","method",ACCOUNTS.map(a=>[a,a]))+
    field("Reference / note","note","text","",'maxlength="240"')+
    submit("Record purchase & restock")+'</form>';
  const entries=s.purchases.slice(0,60).map(p=>[safe(date(p.at)),safe(p.productName),qtyText(p.qty),amountText(p.total),amountText(p.total-p.paid)]);
  const purchaseReturn = !s.purchases.length?foot("Record a purchase before returning stock to suppliers."):
    '<form class="form-grid" data-form="purchaseReturn">'+
      select("Purchase","purchaseId",s.purchases.slice(0,100).map(x=>[x.id,x.productName+" · "+date(x.at)+" · "+qtyText(x.qty)]))+
      field("Return quantity","quantity","number",1,'min="0.001" step="0.001" required')+
      field("Reason","reason","text","",'maxlength="160"')+submit("Return goods to supplier")+"</form>";
  return box("Purchase entry",form,"Updates POS stock and supplier payables atomically.")+
    box("Purchase history",rows(["Date","Product","Qty","Total","Initial due"],entries))+
    box("Purchase return",purchaseReturn,"Reduces available stock and creates supplier credit. Only stock still on hand may be returned.")+
    box("Supplier returns",rows(["Date","Product","Qty","Credit"],s.purchaseReturns.slice(0,30).map(x=>[safe(date(x.at)),safe(x.productName),qtyText(x.qty),amountText(x.credit)])));
}
function suppliers() {
  const s=suite();
  const list=rows(["Supplier","Contact","Outstanding"],s.suppliers.map(p=>[safe(p.name),safe(p.phone||"—"),'<strong>'+amountText(supplierDue(s,p.id))+'</strong>']));
  const add='<form class="form-grid" data-form="supplier">'+field("Supplier name","name","text","",'maxlength="90" required')+
    field("Phone / contact","phone","text","",'maxlength="40"')+submit("Add supplier")+'</form>';
  const pay = !s.suppliers.length?foot("Add a supplier to record payments."):'<form class="form-grid" data-form="supplierPay">'+
    select("Supplier","supplierId",s.suppliers.map(x=>[x.id,x.name+" · "+amountText(supplierDue(s,x.id))]))+
    field("Amount ৳","amount","number","","min=\"0.01\" step=\"0.01\" required")+
    select("Payment channel","method",[["Cash","Cash"],["bKash","bKash"],["Nagad","Nagad"],["Bank","Bank"],["Card","Card"]])+
    submit("Record supplier payment")+'</form>';
  return '<div class="two">'+box("New supplier",add)+box("Pay supplier",pay)+'</div>'+
    box("Supplier ledger balances",list,"Negative balances represent supplier credit owed back to this business.")+
    box("Recent settlements",rows(["Date","Supplier","Method","Amount"],s.supplierPayments.slice(0,30).map(x=>[safe(date(x.at)),safe(s.suppliers.find(p=>p.id===x.supplierId)?.name||"—"),safe(x.method),amountText(x.amount)])));
}
function customers() {
  const s=suite();
  const add='<form class="form-grid" data-form="customer">'+field("Customer name","name","text","",'maxlength="90" required')+
    field("Phone","phone","text","",'maxlength="40"')+submit("Add customer")+'</form>';
  const form=!s.customers.length?foot("Add a customer first."):'<form class="form-grid" data-form="customerLedger">'+
    select("Customer","customerId",s.customers.map(x=>[x.id,x.name]))+
    select("Entry type","kind",[["due","New due / credit"],["collection","Due collection"]])+
    select("Payment account (collection)","account",ACCOUNTS.map(a=>[a,a]))+
    field("Amount ৳","amount","number","","min=\"0.01\" step=\"0.01\" required")+
    field("Reference / note","note","text","",'maxlength="160"')+submit("Save ledger entry")+'</form>';
  const profiles=s.customers.map(x=>{
    const matching=sales.filter(z=>z.customer?.trim().toLowerCase()===x.name.toLowerCase());
    return [safe(x.name),safe(x.phone||"—"),amountText(customerDue(s,x.id)),String(matching.length)];
  });
  return '<div class="two">'+box("Add customer",add)+box("Manual dues & collection",form)+'</div>'+
    box("Customer ledger",rows(["Customer","Phone","Manual balance","POS receipts by name"],profiles),"Manual dues are not automatically deducted from cash checkout invoices.")+
    box("Recent due entries",rows(["Date","Customer","Entry","Amount"],s.customerLedger.slice(0,40).map(x=>[safe(date(x.at)),safe(s.customers.find(p=>p.id===x.customerId)?.name||"—"),x.kind==="due"?"Due":"Collected",amountText(x.amount)])));
}
function cashbook() {
  const s=suite();
  const add='<form class="form-grid" data-form="cashbook">'+
    select("Entry type","kind",[["expense","Expense"],["income","Other income"]])+
    select("Account","account",[["Cash","Cash"],["Bank","Bank"],["bKash","bKash"],["Nagad","Nagad"],["Card","Card"]])+
    field("Category","category","text","",'maxlength="60" required')+
    field("Amount ৳","amount","number","","min=\"0.01\" step=\"0.01\" required")+
    field("Description","note","text","",'maxlength="160"')+submit("Save entry")+'</form>';
  const totals=["Cash","Bank","bKash","Nagad","Card"].map(x=>{
    const n=s.cashbook.filter(z=>z.account===x).reduce((v,z)=>v+(z.kind==="income"?z.amount:-z.amount),0);
    return [x,amountText(n)];
  });
  return box("Record income / expense",add,"Manual cashbook only. POS sales, purchase payments and opening balances are not silently counted twice.")+
    '<div class="two">'+box("Manual cashbook movements",rows(["Account","Net change"],totals))+
    box("Recent entries",rows(["Date","Type","Category","Amount"],s.cashbook.slice(0,20).map(x=>[safe(date(x.at)),safe(x.kind),safe(x.category),amountText(x.amount)])))+'</div>';
}

function accounts() {
 const s=suite();
 const info=ACCOUNTS.map(a=>[safe(a),amountText(s.accountOpening[a]||0),amountText(accountMovement(s,sales,a).recorded)]);
 const opening='<form data-form="opening" class="form-grid">'+
   select("Account","account",ACCOUNTS.map(a=>[a,a]))+
   field("Opening balance ৳","opening","number",0,'min="0" step="0.01" required')+
   submit("Set opening balance")+'</form>';
 const transfer='<form data-form="transfer" class="form-grid">'+
   select("From","from",ACCOUNTS.map(a=>[a,a]))+
   select("To","to",ACCOUNTS.map(a=>[a,a]))+
   field("Amount ৳","amount","number","","min=\"0.01\" step=\"0.01\" required")+
   field("Reference","note","text","",'maxlength="160"')+
   submit("Record transfer")+'</form>';
 const recent=s.transfers.map(x=>[safe(date(x.at)),safe(x.from),safe(x.to),amountText(x.amount)]);
 return box("Recorded account movements",
   rows(["Account","Opening","Recorded balance"],info),
   "Calculated from the selected business's recorded POS sales, supplier payments, due collections, manual income/expenses and transfers; not bank-verified.")+
   '<div class="two">'+box("Opening balances",opening)+box("Transfer between accounts",transfer)+'</div>'+
   box("Transfer history",rows(["Date","From","To","Amount"],recent))+
   foot("Card/MFS records are not payment settlement confirmation. Refunds remain in separate return records until manually paid and reconciled.");
}
function staff() {
 const s=suite(), active=s.staff.filter(x=>x.active),today=bdDate(Date.now());
 const add='<form data-form="staff" class="form-grid">'+
   field("Employee name","name","text","",'maxlength="90" required')+
   select("Role","role",[["Cashier","Cashier"],["Manager","Manager"],["Accountant","Accountant"],["Inventory","Inventory"],["Salesperson","Salesperson"],["Staff","Staff"]])+
   field("Monthly salary ৳","salary","number",0,'min="0" step="0.01" required')+
   field("Phone","phone","text","",'maxlength="40"')+submit("Add employee")+'</form>';
 const attend=!active.length?foot("Create an employee first."):'<form data-form="attendance" class="form-grid">'+
   select("Employee","staffId",active.map(e=>[e.id,e.name]))+
   select("Action","action",[["in","Check in"],["out","Check out"]])+
   field("Date","date","date",today,'required')+
   submit("Save attendance")+'</form>';
 const payroll=!active.length?foot("Add staff before preparing payroll."):'<form data-form="payroll" class="form-grid">'+
   select("Employee","staffId",active.map(e=>[e.id,e.name+" · "+amountText(e.salary)+"/month"]))+
   field("Salary month","month","month",today.slice(0,7),'required')+
   field("Bonus ৳","bonus","number",0,'min="0" step="0.01" required')+
   field("Deduction ৳","deduction","number",0,'min="0" step="0.01" required')+
   field("Paid now ৳","paid","number",0,'min="0" step="0.01" required')+
   select("Paid from","account",ACCOUNTS.map(a=>[a,a]))+
   submit("Record payroll")+'</form>';
 const rowsStaff=s.staff.map(e=>[safe(e.name),safe(e.role),safe(e.phone||"—"),amountText(e.salary),e.active?"Active":"Inactive"]);
 const rowsAttendance=s.attendance.slice(0,45).map(x=>[safe(x.date),safe(s.staff.find(e=>e.id===x.staffId)?.name||"—"),safe(date(x.checkIn)),x.checkOut?safe(date(x.checkOut)):"Checked in"]);
 const payrollRows=s.payroll.slice(0,40).map(x=>[safe(x.month),safe(s.staff.find(e=>e.id===x.staffId)?.name||"—"),amountText(x.payable),amountText(x.paid),amountText(x.payable-x.paid)]);
 return '<div class="two">'+box("New employee",add)+box("Attendance",attend)+'</div>'+
   box("Staff directory",rows(["Name","Role","Phone","Monthly salary","Status"],rowsStaff))+
   '<div class="two">'+box("Payroll",payroll,"Monthly pay less deductions plus bonus; recorded payments also enter the cashbook once.")+
   box("Recent attendance",rows(["Date","Employee","Check in","Check out"],rowsAttendance))+'</div>'+
   box("Salary history",rows(["Month","Employee","Payable","Paid","Remaining"],payrollRows))+
   foot("These are local employee records, not real access-controlled user logins. Secure permissions need cloud authentication and server enforcement.");
}
function reminders(){
 const s=suite(), debtors=s.customers.map(x=>({...x,due:customerDue(s,x.id)})).filter(x=>x.due>0);
 const list=rows(["Customer","Phone","Outstanding","SMS"],debtors.map(x=>[
   safe(x.name),safe(x.phone||"No number"),amountText(x.due),
   x.phone?button("Draft SMS","sms-"+x.id,"secondary"):"—"
 ]),"No outstanding customer dues in the manual ledger.");
 return box("Customer due reminders",list,
   "Compose an SMS with the customer's due amount. This opens the device's SMS application; it does not send messages automatically.")+
   box("Bulk reminder export",'<div class="report-actions">'+button("Download SMS queue CSV","sms-export","primary")+'</div>'+
   foot("Use this CSV with your own authorized SMS gateway after confirming customer consent. No delivery is claimed."),
   "Exports phone, name, amount and message for customers with unpaid dues.")+
   foot("Marketing SMS and automated gateway delivery are not enabled. Respect customer opt-out preferences and local consent requirements.");
}
function reminderText(item){
 return "Hello "+item.name+", your outstanding balance with "+shop.shop.name+" is "+amountText(customerDue(suite(),item.id))+". Please contact us if you have already paid. Thank you.";
}
function downloadReminders(){
 const s=suite(),list=s.customers.filter(x=>x.phone&&customerDue(s,x.id)>0).map(x=>[x.name,x.phone,(customerDue(s,x.id)/100).toFixed(2),reminderText(x)]);
 download("oarkieos-due-reminders-"+bdDate(Date.now())+".csv",new Blob([csv([["Name","Phone","Due BDT","Message"],...list])],{type:"text/csv;charset=utf-8"}));
 flash="Reminder CSV exported. No SMS was sent.";render();
}

function returns() {
  const s=suite(), sale=sales.find(x=>x.id===selectedSale);
  const available=sale?.lines.filter(x=>returnableQty(s,sale,x.id)>0)||[];
  const form=!sales.length?foot("Create a sale in POS before recording a return.") :
    '<form class="form-grid" data-form="return">'+
    select("Original invoice","saleId",sales.slice(0,300).map(x=>[x.id,receiptLabel(x)]),selectedSale,'data-return-sale="1"')+
    (available.length?select("Product","productId",available.map(x=>[x.id,x.name+" · "+qtyText(returnableQty(s,sale,x.id))+" available"])):'<p class="hint">All items on this invoice have already been returned.</p>')+
    (available.length?field("Return quantity","quantity","number",1,'min="0.001" step="0.001" required'):"")+
    (available.length?field("Refund amount ৳","refund","number",0,'min="0" step="0.01" required'):"")+
    (available.length?select("Stock disposition","restock",[["yes","Resellable: return to stock"],["no","Damaged: no restock"]]):"")+
    (available.length?select("Refund account","refundAccount",ACCOUNTS.map(a=>[a,a])):"")+
    (available.length?field("Reason / note","reason","text","",'maxlength="120"'):"")+
    (available.length?submit("Record invoice-linked return"):"")+'</form>';
  return box("Sales return",form,"Checks the original receipt and prevents excess quantity or duplicate refunds. Refund recording does not send money through a payment provider.")+
    box("Return history",rows(["Date","Invoice","Product","Quantity","Refund","Disposition"],s.returns.slice(0,50).map(x=>[safe(date(x.at)),"#"+x.saleSerial,safe(x.productName),qtyText(x.qty),amountText(x.refund),x.restock?"Restocked":"Damaged"])))+
    foot("Original receipts remain immutable. Return adjustments appear in Business Suite reports; legacy POS analytics still show gross sales.");
}

function labels(){
  const available=shop.products.filter(p=>p.sku&&p.sku.trim());
  const form=!available.length?foot("Add SKU / barcode text to products in the POS Catalog first."):
   '<form data-form="labels" class="form-grid">'+
     select("Product / SKU","productId",available.map(p=>[p.id,productLabel(p)]))+
     field("Label count","count","number",6,'min="1" max="90" step="1" required')+
     submit("Open printable labels")+"</form>";
  return box("Barcode label printer",form,
    "Standard Code 39 with start/stop guards. A4 grid labels. Use a supported SKU, then print at 100% scale.")+
    foot("Scannability depends on printer resolution, paper and SKU length. Test labels with the actual scanner before commercial use.");
}
function printLabels(form){
  const f=Object.fromEntries(new FormData(form).entries());
  const p=shop.products.find(x=>x.id===f.productId);
  if(!p)throw new Error("Product not found.");
  const count=Number(f.count);
  if(!Number.isInteger(count)||count<1||count>90)throw new Error("Use between 1 and 90 labels.");
  const svg=code39Svg(p.sku);
  const cell='<div class="label"><div class="brandline">'+safe(shop.shop.name)+'</div><div class="name">'+safe(p.name)+'</div><div class="barcode">'+svg+'</div><div class="footline"><span>'+safe(p.sku.toUpperCase())+'</span><b>'+amountText(p.price)+'</b></div></div>';
  const popup=window.open("","_blank");
  if(!popup)throw new Error("Allow pop-ups for the printable label sheet.");
  const css='@page{size:A4;margin:10mm}*{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif;color:#111}.grid{display:grid;grid-template-columns:repeat(3,58mm);gap:3mm 4mm}.label{width:58mm;height:27mm;border:1px dashed #ddd;overflow:hidden;padding:2.2mm 2.5mm;page-break-inside:avoid;break-inside:avoid}.brandline{font-size:7px;color:#777;white-space:nowrap}.name{font-size:10px;font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:1mm 0}.barcode svg{display:block;width:100%;height:11mm}.footline{display:flex;justify-content:space-between;font-size:8px;margin-top:1mm}.footline b{font-size:10px}@media screen{body{background:#f7f8f6;padding:20px}.label{background:white}}';
  popup.document.open();
  popup.document.write('<!doctype html><html><head><meta charset="utf-8"><title>'+safe(shop.shop.name)+' Labels</title><style>'+css+'</style></head><body><div class="grid">'+Array(count).fill(cell).join("")+'</div></body></html>');
  popup.document.close();
  popup.focus();
  popup.setTimeout(()=>{try{popup.print();}catch{}},500);
}

function reports() {
  const s=suite();
  const costOfGoods = sales.reduce((sum, sale) => sum + sale.lines.reduce((t,l) => t + Math.round((s.catalog[l.id]?.cost||0)*l.qty/1000),0),0);
  const returnedCost = s.returns.filter(x=>x.restock).reduce((sum,x)=>sum+Math.round((s.catalog[x.productId]?.cost||0)*x.qty/1000),0);
  const summary=summarize(shop,sales), net=summary.grossSales-summary.returns;
  const grossMargin=net-costOfGoods+returnedCost;
  const afterExpenses=grossMargin-summary.expenses;
  const blocks=[["Gross POS sales",summary.grossSales],["Returns / refunds",-summary.returns],["Net sales",net],["Estimated cost of goods",-costOfGoods+returnedCost],["Estimated gross margin",grossMargin],["After recorded expenses",afterExpenses]];
  return '<div class="metrics">'+blocks.map(([label,v])=>'<div class="metric"><span>'+safe(label)+'</span><strong>'+amountText(v)+'</strong></div>').join("")+'</div>'+
    box("Download CSV reports",'<div class="report-actions">'+
      [["sales","Sales"],["inventory","Inventory"],["purchases","Purchases"],["suppliers","Supplier balances"],["customers","Customer dues"],["cashbook","Income & expenses"],["returns","Returns"],["purchaseReturns","Purchase returns"],["profit","Product profit estimate"]]
        .map(([id,label])=>button(label+" ↓","export-"+id)).join("")+'</div>',
      "Exports open in Excel or Sheets. CSV includes all records in the selected business.")+
    box("Full business backup",'<div class="report-actions">'+button("Download complete business JSON","backup","primary")+'</div>'+
      foot("Includes the current POS catalog, receipts, back-office transactions and pricing metadata. Store it outside this browser."),
      "Existing Posora restore can import this format after the back-office preservation patch.")+
    foot("Profit is an estimate based on current product costs, not historical cost batches. Expenses are manual entries. Do not use as tax-certified accounting.");
}
function content() {
  if (!shop) return '<div class="no-shop"><div class="welcome-icon">↗</div><div class="eyebrow">WELCOME TO OARKIEOS</div><h1>Your business, all in one place.</h1><p>Set up a business first. Once created, your dashboard, sales, purchases, suppliers and reports appear here automatically. Your business data stays on this browser.</p><div class="welcome-actions">'+button("Create business in POS","go-pos","primary")+button("Refresh workspace","refresh","secondary")+'</div><div class="onboarding-grid"><div><span>01</span><strong>Set up business</strong><p>Business name, currency and business type.</p></div><div><span>02</span><strong>Add products</strong><p>Barcode, stock, retail prices and categories.</p></div><div><span>03</span><strong>Track everything</strong><p>Sales, expenses, orders, purchases and reports.</p></div></div></div>';
  const body=tab==="overview"?overview():tab==="catalog"?catalog():tab==="purchases"?purchases():tab==="suppliers"?suppliers():tab==="customers"?customers():tab==="cashbook"?cashbook():tab==="accounts"?accounts():tab==="staff"?staff():tab==="reminders"?reminders():tab==="returns"?returns():tab==="labels"?labels():reports();
  return '<div class="workspace"><aside class="sidebar"><span class="nav-title">WORKSPACE</span>'+
    TABS.map(([id,label])=>'<button class="nav-item'+(tab===id?' active':'')+'" data-tab="'+id+'">'+navIcon(id)+'<span>'+safe(label)+'</span></button>').join("")+
    '<div class="nav-help"><strong>Local by design</strong><p>Business records remain on this device. Back up regularly.</p></div></aside>'+
    '<main class="main-area"><div class="page-heading"><div><small>'+safe(shop.shop.kind)+' / '+safe(shop.shop.name)+'</small><h2>'+safe(TABS.find(x=>x[0]===tab)?.[1]||"Business Suite")+'</h2></div><span class="status-chip">Offline first</span></div>'+
    (error?'<div role="alert" class="banner danger">'+safe(error)+'</div>':"")+
    (flash?'<div role="status" class="banner">'+safe(flash)+'</div>':"")+
    (needReload?'<div class="banner reload"><span>POS checkout has older data in memory.</span>'+button("Reload POS","reload","primary")+'</div>':"")+
    body+
    '<footer class="suite-footer">OarkieOS · Business Suite beta · Local data only · No cloud synchronization</footer></main></div>';
}
function render() {
  app.innerHTML=(WORKSPACE_MODE?"":'<div class="launcher">'+button("↗ Workspace","go-home","launcher-button")+'</div>')+
    (opened?'<div class="overlay" role="presentation"><section role="dialog" aria-modal="true" aria-label="OarkieOS Business Suite" class="suite '+(busy?"is-busy":"")+'">'+
      head()+content()+'</section></div>':"");
}
async function openSuite() {
  opened=true; error=""; render();
  try { busy=true; render(); await load(true); }
  catch(e) { error=e.message||String(e); shop=null; }
  finally {busy=false; render();}
}
async function refresh() {
  try {busy=true; render(); await load(); error="";}
  catch(e){error=e.message||String(e);} finally {busy=false;render();}
}
function reportRows(which) {
  const s=suite();
  const headers = {
    sales:["Date","Invoice","Customer","Payment","Gross","Refund","Net"],
    inventory:["SKU","Product","Unit","Stock","Selling price","Unit cost","Wholesale","Reorder at","Expiry"],
    purchases:["Date","Supplier","Product","Quantity","Cost","Total","Paid","Due"],
    suppliers:["Supplier","Phone","Due"],
    customers:["Customer","Phone","Manual due"],
    cashbook:["Date","Type","Account","Category","Note","Amount"],
    returns:["Date","Invoice","Product","Qty","Refund","Restock","Reason"],
    purchaseReturns:["Date","Supplier","Product","Qty","Credit","Reason"],
    profit:["Product","Sold qty","Revenue pre discounts","Estimated COGS","Estimated gross margin"]
  };
  const d = which==="sales"?sales.map(x=>[date(x.created),x.serial,x.customer||"Walk-in",x.method,(x.total/100).toFixed(2),(saleRefund(s,x.id)/100).toFixed(2),((x.total-saleRefund(s,x.id))/100).toFixed(2)]):
    which==="inventory"?shop.products.map(p=>[p.sku,p.name,p.unit,p.stock===null?"untracked":qtyText(p.stock),(p.price/100).toFixed(2),((s.catalog[p.id]?.cost||0)/100).toFixed(2),((s.catalog[p.id]?.wholesalePrice??p.price)/100).toFixed(2),qtyText(s.catalog[p.id]?.lowStock||0),s.catalog[p.id]?.expiry||""]):
    which==="purchases"?s.purchases.map(x=>[date(x.at),s.suppliers.find(y=>y.id===x.supplierId)?.name||"",x.productName,qtyText(x.qty),(x.cost/100).toFixed(2),(x.total/100).toFixed(2),(x.paid/100).toFixed(2),((x.total-x.paid)/100).toFixed(2)]):
    which==="suppliers"?s.suppliers.map(x=>[x.name,x.phone||"",(supplierDue(s,x.id)/100).toFixed(2)]):
    which==="customers"?s.customers.map(x=>[x.name,x.phone||"",(customerDue(s,x.id)/100).toFixed(2)]):
    which==="cashbook"?s.cashbook.map(x=>[date(x.at),x.kind,x.account,x.category,x.note||"",(x.amount/100).toFixed(2)]):
    which==="returns"?s.returns.map(x=>[date(x.at),x.saleSerial,x.productName,qtyText(x.qty),(x.refund/100).toFixed(2),x.restock?"yes":"no",x.reason||""]):
    which==="purchaseReturns"?s.purchaseReturns.map(x=>[date(x.at),s.suppliers.find(v=>v.id===x.supplierId)?.name||"",x.productName,qtyText(x.qty),(x.credit/100).toFixed(2),x.reason||""]):
    shop.products.map(p=>{
      const lines=sales.flatMap(x=>x.lines.filter(l=>l.id===p.id));
      const sold=lines.reduce((a,x)=>a+x.qty,0), gross=lines.reduce((a,x)=>a+x.amount,0);
      const cost=Math.round((s.catalog[p.id]?.cost||0)*sold/1000);
      return[p.name,qtyText(sold),(gross/100).toFixed(2),(cost/100).toFixed(2),((gross-cost)/100).toFixed(2)];
    });
  return [headers[which]||[],...d];
}
function exportReport(which) {
  const content=csv(reportRows(which));
  download("oarkieos-"+which+"-"+bdDate(Date.now())+".csv",new Blob([content],{type:"text/csv;charset=utf-8"}));
  flash="Exported "+which+" report.";render();
}
function fullBackup() {
  const payload = {format:"posora-register-backup",version:1,exported:new Date().toISOString(),state:shop,receipts:sales};
  download("oarkieos-"+shop.shop.name.replace(/[^a-zA-Z0-9_-]/g,"-")+"-full-"+bdDate(Date.now())+".posora.json",
    new Blob([JSON.stringify(payload)],{type:"application/json"}));
  flash="Backup downloaded. Keep copies outside this browser.";render();
}
async function updatePricing(mode) {
  if (!confirm("This updates the POS selling prices. Hold any open cart first. Continue?")) return;
  await mutateShop(shop.shop.id,(st,s)=>{
    for (const p of st.products) {
      const m=s.catalog[p.id]||{};
      if (m.retailPrice===undefined) m.retailPrice=p.price;
      if (mode==="retail") p.price=m.retailPrice;
      else if (Number.isSafeInteger(m.wholesalePrice)) p.price=m.wholesalePrice;
      s.catalog[p.id]=m;
    }
    s.pricingMode=mode;
  });
  warnReload();
}
async function handleForm(form) {
  const type=form.dataset.form;
  const f=Object.fromEntries(new FormData(form).entries());
  let stockTouched=false;
  await mutateShop(shop.shop.id,(st,s)=>{
    if(type==="supplier") {
      const name=requireName(f.name,"Supplier name");
      if (s.suppliers.some(x=>x.name.toLowerCase()===name.toLowerCase())) throw new Error("Supplier already exists.");
      s.suppliers.push({id:makeId(),name,phone:String(f.phone||"").slice(0,40)});
    } else if(type==="customer") {
      const name=requireName(f.name,"Customer name");
      if(s.customers.some(x=>x.name.toLowerCase()===name.toLowerCase())) throw new Error("Customer already exists.");
      s.customers.push({id:makeId(),name,phone:String(f.phone||"").slice(0,40)});
    } else if(type==="supplierPay") {
      const supplier=s.suppliers.find(x=>x.id===f.supplierId);
      if(!supplier) throw new Error("Supplier missing.");
      const amount=requirePositiveAmount(f.amount);
      if(amount>supplierDue(s,supplier.id)) throw new Error("Payment exceeds outstanding supplier balance.");
      s.supplierPayments.unshift({id:makeId(),at:Date.now(),supplierId:supplier.id,amount,method:f.method});
    } else if(type==="purchase") {
      recordPurchase(st,s,f); stockTouched=true;
    } else if(type==="purchaseReturn") {
      recordPurchaseReturn(st,s,f.purchaseId,f.quantity,f.reason);stockTouched=true;
    } else if(type==="opening") {
      if(!ACCOUNTS.includes(f.account))throw new Error("Invalid account.");
      s.accountOpening[f.account]=cents(f.opening);
    } else if(type==="transfer") {
      recordTransfer(s,f);
    } else if(type==="staff") {
      recordStaff(s,f);
    } else if(type==="attendance") {
      if(f.action==="in")checkStaffIn(s,f.staffId,f.date);
      else if(f.action==="out")checkStaffOut(s,f.staffId,f.date);
      else throw new Error("Invalid attendance action.");
    } else if(type==="payroll") {
      recordPayroll(s,f);
    } else if(type==="customerLedger") {
      if(!s.customers.some(x=>x.id===f.customerId)) throw new Error("Customer missing.");
      if(!["due","collection"].includes(f.kind)) throw new Error("Invalid ledger entry.");
      const amount=requirePositiveAmount(f.amount);
      if(f.kind==="collection"&&amount>customerDue(s,f.customerId)) throw new Error("Collection exceeds outstanding balance.");
      s.customerLedger.unshift({id:makeId(),at:Date.now(),customerId:f.customerId,kind:f.kind,account:f.account||"Cash",amount,note:String(f.note||"").slice(0,160)});
    } else if(type==="cashbook") {
      if(!["expense","income"].includes(f.kind)) throw new Error("Invalid entry.");
      if(!["Cash","Bank","bKash","Nagad","Card"].includes(f.account)) throw new Error("Invalid account.");
      s.cashbook.unshift({id:makeId(),at:Date.now(),kind:f.kind,account:f.account,category:requireName(f.category,"Category"),amount:requirePositiveAmount(f.amount),note:String(f.note||"").slice(0,160)});
    } else if(type==="return") {
      const receipt=sales.find(x=>x.id===f.saleId);
      if(!receipt) throw new Error("Original receipt was not found.");
      recordReturn(st,s,receipt,{...f,restock:f.restock==="yes"});stockTouched=true;
    } else if(type==="catalog") {
      const p=st.products.find(x=>x.id===form.dataset.id);
      if(!p) throw new Error("Product was removed.");
      const retailPrice=cents(f.retailPrice), wholesalePrice=cents(f.wholesalePrice);
      const rawLow=Number(f.lowStock||0);
      if(!Number.isFinite(rawLow)||rawLow<0||rawLow>999999)throw new Error("Invalid reorder threshold.");
      const lowStock=Math.round(rawLow*1000);
      if(p.unit==="each"&&lowStock%1000!==0)throw new Error("Whole pieces need a whole reorder threshold.");
      if(f.expiry && !/^\d{4}-\d{2}-\d{2}$/.test(f.expiry))throw new Error("Invalid expiry date.");
      s.catalog[p.id]={...(s.catalog[p.id]||{}),cost:cents(f.cost||0),retailPrice,wholesalePrice,lowStock,expiry:f.expiry||""};
      p.price=s.pricingMode==="wholesale"?wholesalePrice:retailPrice;
      stockTouched=true;
    } else throw new Error("Unsupported action.");
  });
  warnReload();
  await load();
}
app.addEventListener("click",async event=>{
  const tabButton=event.target.closest("[data-tab]");
  if(tabButton) {const next=tabButton.dataset.tab;if(next==="checkout"||next==="orders"){window.location.assign("/pos.html"+(next==="orders"?"?view=orders":""));return;}tab=next;error="";flash="";render();return;}
  const action=event.target.closest("[data-action]")?.dataset.action;
  if(!action||busy)return;
  if(action==="open"){await openSuite();return;}
  if(action==="go-pos"){window.location.assign("/pos.html");return;}
  if(action==="go-home"){window.location.assign("/");return;}
  if(action==="close"){opened=false;error="";render();return;}
  if(action==="reload"){window.location.reload();return;}
  if(action==="refresh"){await refresh();return;}
  if(action==="backup"){fullBackup();return;}
  if(action==="sms-export"){downloadReminders();return;}
  if(action.startsWith("sms-")){
    const person=suite().customers.find(x=>x.id===action.slice(4));
    if(!person||!person.phone||customerDue(suite(),person.id)<=0){error="No valid customer due and phone for this reminder.";render();return;}
    window.location.href="sms:"+encodeURIComponent(person.phone)+"?body="+encodeURIComponent(reminderText(person));return;
  }
  if(action.startsWith("export-")){exportReport(action.slice(7));return;}
  if(action==="retail"||action==="wholesale"){
    busy=true;error="";render();
    try{await updatePricing(action);await load();}
    catch(e){error=e.message||String(e);}
    finally{busy=false;render();}
  }
});
app.addEventListener("change",async event=>{
  if(event.target.matches('select[data-return-sale]')){selectedSale=event.target.value;render();}
  if(event.target.matches('select[name="suiteShop"]')){
    busy=true;render();
    try {await load(false,event.target.value);selectedSale=sales[0]?.id||"";error="";tab="overview";}
    catch(e){error=e.message||String(e);}
    finally{busy=false;render();}
  }
});
app.addEventListener("submit",async event=>{
  const form=event.target.closest("form[data-form]");
  if(!form)return;
  event.preventDefault();if(busy||!shop)return;
  if(form.dataset.form==="labels"){try{printLabels(form);error="";}catch(e){error=e.message||String(e);}render();return;}
  busy=true;error="";flash="";render();
  try{await handleForm(form);}catch(e){error=e.message||String(e);}
  finally{busy=false;render();}
});
document.addEventListener("keydown",event=>{
  if(opened&&!WORKSPACE_MODE&&event.key==="Escape"&&!busy){opened=false;render();}
});
if(WORKSPACE_MODE){
  void openSuite();
  if("serviceWorker" in navigator && location.protocol==="https:"){
    navigator.serviceWorker.register("/sw.js").catch(()=>{});
  }
}else render();
