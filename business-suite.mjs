import {invoicePdf,reportWorkbook,zipFiles} from "./document-downloads.mjs";
import {
  ensureSuite, cents, milli, qtyText, amountText, supplierDue, customerDue, saleRefund,
  returnableQty, summarize, csv, download, makeId, listShops, readShop, readSales,
  mutateShop, requireName, requirePositiveAmount, recordPurchase, recordReturn, recordExchange, assignSaleToStaff,
  recordPurchaseReturn, code39Svg, ACCOUNTS, recordStaff, checkStaffIn, checkStaffOut, recordPayroll, accountMovement, recordTransfer, toDay, toMonth,
  ONLINE_CHANNELS, ONLINE_STATUS, COURIERS, createOnlineOrder, updateOnlineOrder, recordCodSettlement, remainingCod,
  payrollOutstanding, recordPayrollPayment, cashMovementsForDay, recordCashClose
} from "./business-core.mjs";
import { REPORTS, getReport } from "./business-reports.mjs";
import {invoiceMarkup, drawInvoiceImage, printInvoice} from "./invoice-render.mjs";
import {INVOICE_TYPES, adjustmentSlip, renderInvoiceTemplate} from "./invoice-templates.mjs";
import {renderInvoiceImage} from "./invoice-export.mjs";
import {parseBackupFile, restoreBusinessFromBackup} from "./business-backup.mjs";

const TABS = [
  ["overview","Overview"],["checkout","POS Counter"],["orders","Orders & invoices"],["invoices","Invoice Studio"],
  ["catalog","Inventory & pricing"],["purchases","Purchases"],["online","Online orders"],
  ["suppliers","Suppliers"],["customers","Customers"],["cashbook","Income & expenses"],
  ["accounts","Payment accounts"],["staff","Staff & payroll"],["reminders","SMS reminders"],
  ["returns","Returns & exchanges"],["labels","Barcode labels"],["reports","Reports"],["backups","Backup & restore"]
];
const WORKSPACE_MODE = document.documentElement.dataset.oarkieWorkspace === "1";
if(!WORKSPACE_MODE){const posMono=document.createElement("link");posMono.rel="stylesheet";posMono.href="/pos-monochrome.css";document.head.append(posMono);}
if(!WORKSPACE_MODE){const invLink=document.createElement("a");invLink.href="/?view=invoices";invLink.className="pos-invoice-shortcut";invLink.textContent="Invoice Studio";document.body.append(invLink);}
const NAV_PATHS = {
 overview:"M3 13h8V3H3zm10 8h8V3h-8zM3 21h8v-6H3z",
 checkout:"M4 7h16M4 12h16M4 17h16M6 4v16m12-16v16",
 orders:"M7 3h10l4 4v14H3V3h4zm-1 8h12m-12 4h12",
 invoices:"M4 3h13l4 4v14H4zM8 12h9m-9 4h9",
 catalog:"M4 7l8-4 8 4v10l-8 4-8-4V7zm0 0 8 4 8-4m-8 4v10",
 purchases:"M3 4h2l2 11h12l2-8H6m3 12h.01M18 19h.01",
 online:"M3 5h18v14H3V5zM7 9h10m-10 4h6m4 0h2",
 suppliers:"M3 7l9-4 9 4v10l-9 4-9-4V7zm9 4v10",
 customers:"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m13-13a4 4 0 1 1-8 0 4 4 0 0 1 8 0zm3 4a4 4 0 0 1 4 4v5",
 cashbook:"M3 6h18v13H3zM3 10h18m-13 5h4",
 accounts:"M3 6h18v13H3zM3 10h18m-13 5h4",
 staff:"M12 12a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2",
 reminders:"M3 5h18v13H8l-5 3V5zM7 9h10m-10 4h7",
 returns:"M3 7v5h5m-5 0a9 9 0 1 0 3-7",
 labels:"M3 6v12m4-12v12m3-12v12m4-12v12m3-12v12m4-12v12",
 reports:"M4 20V4m0 16h16M8 15l4-6 3 3 4-7",
 backups:"M5 4h14v16H5zM8 8h8m-8 4h8m-8 4h5"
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
const invoiceCss=document.createElement("link");invoiceCss.rel="stylesheet";invoiceCss.href="/invoice-print.css";shadow.append(invoiceCss);
const monochromeCss=document.createElement("link");monochromeCss.rel="stylesheet";monochromeCss.href="/oarkie-monochrome.css";shadow.append(monochromeCss);
const app = document.createElement("div");
shadow.append(app);
let opened = WORKSPACE_MODE, busy = false, tab = (WORKSPACE_MODE && TABS.some(x=>x[0]===new URLSearchParams(location.search).get("view"))?new URLSearchParams(location.search).get("view"):"overview"), shop = null, sales = [], shops = [];
let flash = "", error = "", needReload = false, selectedSale = "";
let reportId="sales-register",reportSearch="",reportFrom="",reportTo="";
let invoiceTemplate="invoice",invoicePopup=false,invoicePrinting=false;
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
const head = () => '<header class="suite-header"><div class="brand"><span class="brand-icon">↗</span><div><strong>OarkieOS <em>Workspace</em></strong><small>BUSINESS OPERATING SYSTEM · v3.2 Beta</small></div></div>'+
  '<div class="suite-actions"><a class="secondary" href="/cloud.html">Business accounts</a>'+(shops.length>1?select("","suiteShop",shops.map(s=>[s.id,s.name]),shop?.shop.id||"",'aria-label="Choose business"'):'')+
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

function transactionTrend(records,title,label,dateField){
 const days=Array.from({length:14},(_,i)=>bdDate(Date.now()-(13-i)*86400000));
 const sums=Object.fromEntries(days.map(x=>[x,0]));
 for(const x of records){const d=bdDate(x[dateField]);if(d in sums)sums[d]+=x.total;}
 const data=days.map(day=>sums[day]),maximum=Math.max(100,...data),width=750,height=170,pad=22;
 const points=data.map((value,i)=>({x:pad+(width-2*pad)*i/13,y:height-pad-(height-2*pad)*value/maximum}));
 const path=points.map((p,i)=>(i?"L":"M")+p.x.toFixed(1)+" "+p.y.toFixed(1)).join(" ");
 const area=path+" L"+points.at(-1).x+" "+(height-pad)+" L"+points[0].x+" "+(height-pad)+" Z";
 const dots=points.map((p,i)=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="3.8" fill="#333333"><title>'+safe(days[i])+' · '+amountText(data[i])+'</title></circle>').join("");
 return '<div class="trend"><div class="trend-head"><div><h3>'+safe(title)+'</h3><p>Last 14 days</p></div><span>'+amountText(data.reduce((a,b)=>a+b,0))+'<small>'+safe(label)+'</small></span></div>'+
  '<svg viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+safe(title)+' over the past 14 days" preserveAspectRatio="none">'+
  '<path d="'+area+'" fill="#e8e8e8" opacity=".78"/><path d="'+path+'" stroke="#444444" stroke-width="3" fill="none" stroke-linejoin="round" stroke-linecap="round"/>'+dots+'</svg>'+
  '<div class="trend-axis"><span>'+safe(days[0])+'</span><span>'+safe(days.at(-1))+'</span></div></div>';
}

function overview() {
  const s=suite(), m=summarize(shop,sales);
  const delivered=s.onlineOrders.filter(x=>x.status==="Delivered");
  const onlineRevenue=delivered.reduce((a,x)=>a+x.total,0);
  const codReceivable=delivered.filter(x=>x.payment==="COD").reduce((a,x)=>a+remainingCod(s,x.id),0);
  const today=bdDate(Date.now()),daily=sales.filter(x=>bdDate(x.created)===today);
  const dayTotal=(entries,kind)=>entries.filter(x=>x.kind===kind&&bdDate(x.at)===today).reduce((sum,x)=>sum+x.amount,0);
  const margin=daily.reduce((sum,x)=>sum+x.total-(x.vat||0)-(x.shipping||0)-x.lines.reduce((cost,l)=>cost+Math.round(l.qty*(l.costAtSale??s.catalog[l.id]?.cost??0)/1000),0),0);
  const methods=new Map(),units=new Map();
  for(const sale of daily){
    methods.set(sale.method,(methods.get(sale.method)||0)+sale.total);
    for(const line of sale.lines){const item=units.get(line.id)||{name:line.name,qty:0};item.qty+=line.qty;units.set(line.id,item);}
  }
  const cards=[["Today’s estimated gross margin",margin],["Today’s expenses",dayTotal(s.cashbook,"expense")],["Today’s dues collected",dayTotal(s.customerLedger,"collection")],["Today's POS sales",m.todaySales],["All POS sales",m.grossSales],["Delivered online",onlineRevenue],
    ["Outstanding COD",codReceivable],["Customer dues",m.customerDueTotal],["Supplier balance",m.supplierDueTotal],
    ["Recorded refunds",m.returns],["Recorded expenses",m.expenses]];
  const alerts=shop.products.filter(p=>p.stock!==null && p.stock <= (s.catalog[p.id]?.lowStock||0) && s.catalog[p.id]?.lowStock>0);
  const expired=shop.products.filter(p=>s.catalog[p.id]?.expiry && s.catalog[p.id].expiry < bdDate(Date.now()));
  const missingCost=shop.products.filter(p=>!s.catalog[p.id]?.cost).length;
  const pendingOnline=s.onlineOrders.filter(o=>!["Delivered","Cancelled","RTO"].includes(o.status)).length;
  const quick='<div class="quick-actions">'+
    button("New sale","go-pos","primary")+
    button("Add purchase","quick-purchases","secondary")+
    button("Online order","quick-online","secondary")+
    button("Record expense","quick-cashbook","secondary")+
    button("Reports","quick-reports","secondary")+'</div>';
  const notes=[
    alerts.length?["Low stock",alerts.length+" product(s) below reorder level","catalog"]:null,
    missingCost?["Missing product costs",missingCost+" product(s) need purchase cost","catalog"]:null,
    codReceivable>0?["COD payouts",amountText(codReceivable)+" still receivable","online"]:null,
    pendingOnline?["Pending online orders",pendingOnline+" order(s) need processing","online"]:null
  ].filter(Boolean);
  const actionCenter='<div class="action-center"><div class="action-head"><h3>Action center</h3><p>Your next actions, based on recorded business data</p></div>'+
    (notes.length?'<div class="attention-grid">'+notes.map(([title,desc,to])=>'<button class="attention-item" data-tab="'+to+'"><strong>'+safe(title)+'</strong><span>'+safe(desc)+'</span><em>Review →</em></button>').join("")+'</div>':'<p class="empty">No alerts in the available records.</p>')+'</div>';
  return quick+'<div class="metrics">'+cards.map((m,i)=>'<div class="metric"><span>'+safe(m[0])+'</span><strong>'+amountText(m[1])+'</strong></div>').join("")+'</div>'+transactionTrend(sales,'Sales trend','Invoiced sales','created')+transactionTrend(s.purchases,'Purchase trend','Recorded purchases','at')+actionCenter+
    '<div class="two">'+
    box("Stock alerts", rows(["Product","On hand","Reorder point"],alerts.slice(0,10).map(p=>[safe(p.name),safe(inventoryCount(p)),qtyText(s.catalog[p.id].lowStock)]),"No low-stock alerts."), "Configure reorder levels under Stock & pricing.")+
    box("Expiry watch",rows(["Product","Expiry date"],expired.slice(0,10).map(p=>[safe(p.name),safe(s.catalog[p.id].expiry)]),"No expired products in tracked product-level dates."),"Product-level dates; batch/lot expiry is a later module.")+
    '</div>'+
    box("Recent invoices",rows(["Invoice","Customer","Total"],sales.slice(0,8).map(x=>[safe(receiptLabel(x)),safe(x.customer||"Walk-in"),amountText(x.total)])))+
    '<div class="two">'+box("Today’s payments",rows(["Method","Received"],[...methods].map(([method,total])=>[safe(method),amountText(total)])))+
    box("Today’s top products",rows(["Product","Qty sold"],[...units.values()].sort((a,b)=>b.qty-a.qty).slice(0,8).map(x=>[safe(x.name),qtyText(x.qty)])))+'</div>'+
    box("Recent purchases",rows(["Date","Product","Supplier","Total"],s.purchases.slice(0,8).map(p=>[safe(date(p.at)),safe(p.productName),safe(s.suppliers.find(x=>x.id===p.supplierId)?.name||"Removed supplier"),amountText(p.total)])))+
    box("Recent online orders",rows(["Date","Customer","Channel","Status","Total"],s.onlineOrders.slice(0,8).map(o=>[safe(date(o.at)),safe(o.customer),safe(o.channel),safe(o.status),amountText(o.total)])))+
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



function activeInvoice(){
 const receipt=sales.find(x=>x.id===selectedSale)||sales[0];
 if(!receipt)throw new Error("Choose a saved invoice first.");
 const refund=suite().returns.filter(x=>x.saleId===receipt.id).reduce((sum,x)=>sum+x.refund,0);
 return {receipt,refund,settings:suite().businessSettings||{}};
}
function invoiceMarkupSelected(){
 const {receipt,settings,refund}=activeInvoice();
 return renderInvoiceTemplate(shop.shop,receipt,settings,refund,invoiceTemplate);
}
function invoiceStudioModal(){
 if(!invoicePopup)return "";
 return '<div class="invoice-modal-scrim"><section role="dialog" aria-modal="true" aria-label="Invoice and print preview" class="invoice-print-modal">'+
  '<div class="invoice-modal-header"><div><strong>Invoice & Print</strong><span>Preview before printing · Black & white</span></div>'+
  button("Close preview","invoice-preview-close","quiet")+'</div>'+
  '<div class="invoice-modal-controls">'+select("Document template","popupInvoiceTemplate",INVOICE_TYPES,invoiceTemplate,'data-invoice-template="1"')+
  button("Print document","invoice-print","primary")+button("Download image","invoice-png","secondary")+button("Share image","invoice-share")+button("Download PDF","invoice-pdf")+'</div>'+
  '<div class="printer-animation '+(invoicePrinting?"printing":"")+'" aria-label="Illustrated printer showing a receipt emerging">'+
  '<div class="printer-body"><span class="printer-light"></span><span class="printer-slot"></span></div><div class="printer-paper"><span>OARKIEOS</span><i></i><i></i><i></i><i></i></div>'+
  '<p>Animated preview only — printing is handled by your browser and printer.</p></div>'+
  '<div class="invoice-modal-document">'+invoiceMarkupSelected()+'</div></section></div>';
}
function invoiceCenter(){
 const settings=suite().businessSettings||{}, receipt=sales.find(x=>x.id===selectedSale)||sales[0];
 const setup='<form data-form="invoiceSettings" class="form-grid invoice-branding">'+
  field("Business contact","phone","text",settings.phone||"",'maxlength="40"')+
  field("Business address","address","text",settings.address||"",'maxlength="160"')+
  field("Branch name","branch","text",settings.branch||"",'maxlength="90"')+
  field("Invoice prefix","prefix","text",settings.prefix||"INV",'maxlength="8" pattern="[A-Za-z0-9-]+"')+
  field("Prepared by","author","text",settings.author||"Cashier",'maxlength="80"')+
  field("Authorized signature","authorized","text",settings.authorized||"Authorized",'maxlength="80"')+
  field("Receipt footer","footer","text",settings.footer||"Thank you for shopping.",'maxlength="180"')+
  field("Default remarks","notes","text",settings.notes||"",'maxlength="240"')+
  '<label class="field invoice-logo-field"><span>Upload business logo (PNG/JPG/WebP, max 180 KB)</span><input type="file" accept="image/png,image/jpeg,image/webp" data-invoice-logo="1"></label>'+
  submit("Save invoice branding")+'</form>';
 const picker=receipt?select("Select original POS sale","invoiceId",sales.slice(0,300).map(x=>[x.id,"INV-"+String(x.serial).padStart(5,"0")+" · "+date(x.created)+" · "+amountText(x.total)]),receipt.id,'data-invoice-select="1"'):"";
 const toolbar=receipt?'<div class="invoice-toolbar">'+
  select("Template / paper size","invoiceTemplate",INVOICE_TYPES,invoiceTemplate,'data-invoice-template="1"')+
  button("Preview & print","invoice-preview","primary")+button("Print now","invoice-print","secondary")+
  button("Download image","invoice-png","secondary")+
  button("Share image","invoice-share","secondary")+
  button("Original Studio / Ledger receipts","invoice-legacy","secondary")+
  '</div>':foot("Complete a sale at the POS counter first; its saved receipts will appear here.");
 return box("Invoice & delivery documents",picker+toolbar+
  foot("A4 Invoice, A4 Delivery Challan and 58/80mm receipts. Print sizes use actual millimeters. No colored accent is used."),
  "Reference-based invoice structure. All totals come from the original sale, without inventing VAT or due amounts.")+
  (receipt?'<div class="invoice-reference-stage"><div class="invoice-reference-paper">'+invoiceMarkupSelected()+'</div></div>':"")+
  box("Business identity & branding",setup,"Changes are saved separately for this business. Print your own name, logo, branch, prepared-by and footer.")+
  invoiceStudioModal();
}
async function invoiceImageBlob(){
 const {receipt,refund,settings}=activeInvoice();
 // The existing accessible PNG renderer is a safe fallback for browser image
 // export. The precisely dimensioned reference layouts are printed from HTML.
 return {receipt,blob:await renderInvoiceImage(shop.shop,receipt,settings,refund,invoiceTemplate)};
}
async function invoiceDownloadImage(){
 const {receipt,blob}=await invoiceImageBlob();
 download("oarkieos-invoice-"+String(receipt.serial).padStart(5,"0")+".png",blob);
 flash="Monochrome invoice image exported in the selected template.";
 render();
}
async function invoiceNativeShare(){
 const {receipt,blob}=await invoiceImageBlob();
 if(!navigator.share||!navigator.canShare)throw new Error("Native image share is unavailable; download the image instead.");
 const file=new File([blob],"oarkieos-invoice-"+receipt.serial+".png",{type:"image/png"});
 if(!navigator.canShare({files:[file]}))throw new Error("This device does not support image-file sharing.");
 await navigator.share({files:[file],title:"OarkieOS invoice "+receipt.serial,text:"Invoice from "+shop.shop.name});
}
function printSelectedInvoice(markupOverride, titleOverride){
 const {receipt,refund,settings}=activeInvoice();
 const popup=window.open("","_blank");
 if(!popup)throw new Error("Pop-ups are blocked. Allow printing for this website.");
 const page=markupOverride?"A4":invoiceTemplate==="thermal58"?"58mm":invoiceTemplate==="thermal80"?"80mm":"A4";
 const sizes=page==="A4"?"size:A4;margin:10mm":"size:auto;margin:0";
 const markup=markupOverride||renderInvoiceTemplate(shop.shop,receipt,settings,refund,invoiceTemplate);
 popup.document.open();
 popup.document.write('<!doctype html><html><head><meta charset="utf-8"><title>'+safe(titleOverride||String(receipt.serial)+' · '+invoiceTemplate)+'</title>'+
 '<link rel="stylesheet" href="/invoice-print.css"><style>@page{'+sizes+'}body{margin:0;background:white!important}</style></head><body>'+markup+'</body></html>');
 popup.document.close();
 let invoked=false;
 const triggerPrint=()=>{if(invoked)return;invoked=true;popup.focus();popup.print();};
 popup.addEventListener("load",()=>popup.setTimeout(triggerPrint,250),{once:true});
 popup.setTimeout(triggerPrint,1000);
}

function onlineOrders(){
 const s=suite();
 const items=shop.products.filter(p=>p.unit!=="service"&&p.unit!=="hour");
 const eligible=s.onlineOrders.filter(x=>x.status==="Delivered"&&x.payment==="COD"&&remainingCod(s,x.id)>0);
 const form=!items.length?foot("Add a physical product in POS Catalog before recording online orders."):'<form data-form="onlineNew" class="form-grid online-form">'+
  select("Source","channel",ONLINE_CHANNELS.map(c=>[c,c]))+
  select("Product","productId",items.map(p=>[p.id,productLabel(p)]),"",'data-online-product="1"')+
  field("Quantity","quantity","number",1,'min="0.001" step="0.001" required')+
  field("Unit selling price ৳","unitPrice","number",items[0].price/100,'min="0.01" step="0.01" required')+
  field("Customer name","customer","text","",'maxlength="90" required')+
  field("Customer phone","phone","tel","",'maxlength="30" required')+
  field("Delivery address","address","text","",'maxlength="240" required')+
  field("Delivery charge to customer ৳","shipping","number",0,'min="0" step="0.01" required')+
  field("Discount ৳","discount","number",0,'min="0" step="0.01" required')+
  select("Payment type","payment",[["COD","Cash on delivery"],["Prepaid","Prepaid"]])+
  field("Already received ৳","paid","number",0,'min="0" step="0.01" required')+
  select("Received into","account",ACCOUNTS.map(a=>[a,a]),"bKash")+
  field("Remarks / order reference","remarks","text","",'maxlength="240"')+
  submit("Create order & reserve stock")+'</form>';
 const activeOrders=s.onlineOrders.filter(x=>!["Delivered","Cancelled","RTO"].includes(x.status));
 const stage= !activeOrders.length?foot("No active orders need fulfillment."):'<form data-form="onlineStatus" class="form-grid">'+
  select("Order","orderId",activeOrders.map(x=>[x.id,x.customer+" · "+x.productName+" · "+x.status]))+
  select("Move to status","status",ONLINE_STATUS.filter(x=>x!=="New").map(x=>[x,x]))+
  select("Courier for Shipped status","courier",COURIERS.map(x=>[x,x]))+
  field("Courier tracking reference","tracking","text","",'maxlength="120"')+
  select("RTO item condition","restock",[["yes","Resellable: restock"],["no","Damaged: do not restock"]])+
  submit("Update order status")+'</form>';
 const settlement= !eligible.length?foot("No delivered COD orders are awaiting settlement."):'<form data-form="codSettlement" class="form-grid">'+
  select("Delivered COD order","orderId",eligible.map(x=>[x.id,x.customer+" · "+amountText(remainingCod(s,x.id))+" remaining"]))+
  field("Collected COD ৳","gross","number","","min=\"0.01\" step=\"0.01\" required")+
  field("Courier fee deducted ৳","fee","number",0,'min="0" step="0.01" required')+
  select("Payout into","account",ACCOUNTS.map(a=>[a,a]),"Bank")+
  field("Payout / transaction reference","reference","text","",'maxlength="160"')+
  submit("Record received COD payout")+'</form>';
 const open=s.onlineOrders.filter(x=>!["Cancelled","RTO","Delivered"].includes(x.status));
 const delivered=s.onlineOrders.filter(x=>x.status==="Delivered");
 const stats='<div class="metrics">'+[
  ["Online orders",s.onlineOrders.length,0],["Awaiting fulfillment",open.length,0],
  ["Delivered value",delivered.reduce((n,x)=>n+x.total,0),1],
  ["COD still receivable",eligible.reduce((n,x)=>n+remainingCod(s,x.id),0),1]
 ].map(([title,value,isMoney])=>'<div class="metric"><span>'+safe(title)+'</span><strong>'+(isMoney?amountText(value):num(value))+'</strong></div>').join("")+'</div>';
 const list=s.onlineOrders.slice(0,100).map(x=>[safe(date(x.at)),safe(x.customer),safe(x.channel),safe(x.productName),
  qtyText(x.qty),amountText(x.total),'<span class="order-chip '+safe(x.status.toLowerCase())+'">'+safe(x.status)+'</span>',
  x.payment==="COD"?amountText(remainingCod(s,x.id)):"Prepaid",
  safe(x.courier!=="Not assigned"?x.courier+" · "+x.tracking:"—")]);
 const settlements=s.codSettlements.slice(0,40).map(x=>[safe(date(x.at)),safe(s.onlineOrders.find(o=>o.id===x.orderId)?.customer||"Removed"),amountText(x.gross),amountText(x.fee),amountText(x.net),safe(x.account)]);
 return stats+
   box("New online order",form,"Manual Facebook, WhatsApp, Instagram, phone and website orders. Reserves existing product stock. No API auto-import yet.")+
   '<div class="two">'+box("Order fulfillment",stage,"New → Confirmed → Packed → Shipped → Delivered, or Cancelled / RTO with safe stock restoration.")+
   box("COD reconciliation",settlement,"Enter a courier payout only after funds have actually arrived. Gross minus fee is added to the recorded destination account.")+'</div>'+
   box("All online orders",rows(["Date","Customer","Channel","Product","Qty","Total","Status","COD due","Courier"],list))+
   box("Received courier settlements",rows(["Date","Customer","Gross","Fee","Net","Account"],settlements))+
   foot("Courier names and tracking IDs are manually recorded. This module does not automatically book, verify or track parcels using courier APIs. COD payment records are also manual and must be reconciled with real statements.");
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
 const today=bdDate(Date.now()),todayCash=cashMovementsForDay(s,sales,today);
 const closingForm='<form data-form="cashClose" class="form-grid">'+
   field("Closing date","date","date",today,'required')+
   field("Opening cash ৳","opening","number",0,'min="0" step="0.01" required')+
   field("Cash physically counted ৳","counted","number","","min=\"0\" step=\"0.01\" required")+
   field("Notes / discrepancy reason","note","text","",'maxlength="240"')+
   submit("Record end-of-day cash closing")+'</form>';
 const closings=s.cashClosings.slice(0,50).map(x=>[safe(x.date),amountText(x.opening),amountText(x.expected),amountText(x.counted),
   '<strong class="'+(x.variance===0?"":"variance-alert")+'">'+amountText(x.variance)+'</strong>']);
 const recent=s.transfers.map(x=>[safe(date(x.at)),safe(x.from),safe(x.to),amountText(x.amount)]);
 return box("Recorded account movements",
   rows(["Account","Opening","Recorded balance"],info),
   "Calculated from the selected business's recorded POS sales, supplier payments, due collections, manual income/expenses and transfers; not bank-verified.")+
   '<div class="two">'+box("Opening balances",opening)+box("Transfer between accounts",transfer)+'</div>'+
   '<div class="two">'+box("End-of-day cash count",closingForm,
    "Today’s recorded cash movements: "+amountText(todayCash.net)+". Enter your physical opening float and counted cash.")+
    box("Cash closing history",rows(["Date","Opening","Expected","Counted","Variance"],closings))+'</div>'+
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
 const attribution=(!active.length||!sales.length)?foot("Add staff and a saved POS sale to attribute revenue."):'<form data-form="salesAttribution" class="form-grid">'+
   select("Saved invoice","saleId",sales.slice(0,300).map(x=>[x.id,"#"+x.serial+" · "+amountText(x.total)]))+
   select("Employee","staffId",active.map(x=>[x.id,x.name]))+
   submit("Attribute invoice to staff")+'</form>';
 const attributionRows=s.salesAttribution.slice(0,60).map(x=>["#"+x.saleSerial,safe(s.staff.find(e=>e.id===x.staffId)?.name||"Unknown"),safe(date(x.updatedAt||x.at))]);
 const unpaid=s.payroll.filter(x=>payrollOutstanding(s,x.id)>0);
 const settlement=!unpaid.length?foot("No outstanding salary payments. Record payroll first."):'<form data-form="payrollPayment" class="form-grid">'+
   select("Employee / salary month","payrollId",unpaid.map(x=>[x.id,(s.staff.find(e=>e.id===x.staffId)?.name||"Employee")+" · "+x.month+" · "+amountText(payrollOutstanding(s,x.id))+" due"]))+
   field("Payment amount ৳","amount","number","","min=\"0.01\" step=\"0.01\" required")+
   select("Paid from account","account",ACCOUNTS.map(a=>[a,a]))+
   field("Payment reference","reference","text","",'maxlength="160"')+submit("Record salary installment")+'</form>';
 const rowsStaff=s.staff.map(e=>[safe(e.name),safe(e.role),safe(e.phone||"—"),amountText(e.salary),e.active?"Active":"Inactive"]);
 const rowsAttendance=s.attendance.slice(0,45).map(x=>[safe(x.date),safe(s.staff.find(e=>e.id===x.staffId)?.name||"—"),safe(date(x.checkIn)),x.checkOut?safe(date(x.checkOut)):"Checked in"]);
 const payrollRows=s.payroll.slice(0,40).map(x=>[safe(x.month),safe(s.staff.find(e=>e.id===x.staffId)?.name||"—"),amountText(x.payable),amountText(x.payable-payrollOutstanding(s,x.id)),amountText(payrollOutstanding(s,x.id))]);
 const installmentRows=s.payrollPayments.slice(0,40).map(x=>[safe(date(x.at)),safe(s.staff.find(e=>e.id===x.staffId)?.name||"—"),amountText(x.amount),safe(x.account),safe(x.reference||"—")]);
 return '<div class="two">'+box("New employee",add)+box("Attendance",attend)+'</div>'+
   box("Staff directory",rows(["Name","Role","Phone","Monthly salary","Status"],rowsStaff))+
   box("Attribute POS invoices to staff",attribution,"Manual attribution of existing receipts only. Staff identification is not an authenticated cashier login.")+
   box("Staff sales assignments",rows(["Invoice","Employee","Assigned on"],attributionRows))+
   '<div class="two">'+box("Payroll",payroll,"Monthly pay less deductions plus bonus; recorded payments also enter the cashbook once.")+
   box("Recent attendance",rows(["Date","Employee","Check in","Check out"],rowsAttendance))+'</div>'+
   '<div class="two">'+box("Pay outstanding salaries",settlement,"Supports partial salary payments. Each payment posts to the selected account exactly once.")+
   box("Salary installment history",rows(["Date","Employee","Amount","Account","Reference"],installmentRows))+'</div>'+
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
 const s=suite(),sale=sales.find(x=>x.id===selectedSale)||sales[0];
 const available=sale?.lines.filter(x=>returnableQty(s,sale,x.id)>0)||[];
 const options=sales.slice(0,300).map(x=>[x.id,receiptLabel(x)]);
 const invoicePick=select("Original invoice","saleId",options,selectedSale,'data-return-sale="1"');
 const form=!sales.length?foot("Create a sale in POS before recording a return.") :
  '<form class="form-grid" data-form="return">'+invoicePick+
  (available.length?select("Returned product","productId",available.map(x=>[x.id,x.name+" · "+qtyText(returnableQty(s,sale,x.id))+" available"])):'<p class="hint">Every item on this invoice has already been returned or exchanged.</p>')+
  (available.length?field("Return quantity","quantity","number",1,'min="0.001" step="0.001" required'):"")+
  (available.length?field("Refund amount ৳","refund","number",0,'min="0" step="0.01" required'):"")+
  (available.length?select("Stock disposition","restock",[["yes","Resellable: return to stock"],["no","Damaged: no restock"]]):"")+
  (available.length?select("Refund account","refundAccount",ACCOUNTS.map(a=>[a,a])):"")+
  (available.length?field("Reason","reason","text","",'maxlength="120"'):"")+
  (available.length?submit("Record invoice-linked return"):"")+'</form>';
 const physical=shop.products.filter(x=>x.unit!=="service"&&x.unit!=="hour");
 const exchange=!sale||!available.length||!physical.length?foot("Choose an invoice with returnable products and catalog replacement stock.") :
  '<form data-form="exchange" class="form-grid">'+invoicePick+
  select("Original product","productId",available.map(x=>[x.id,x.name+" · "+qtyText(returnableQty(s,sale,x.id))+" available"]))+
  field("Returned quantity","returnQty","number",1,'min="0.001" step="0.001" required')+
  select("Replacement product","replacementId",physical.map(x=>[x.id,x.name+" · "+amountText(x.price)]))+
  field("Replacement quantity","newQty","number",1,'min="0.001" step="0.001" required')+
  select("Returned item condition","restock",[["yes","Resellable, return to stock"],["no","Damaged, do not restock"]])+
  select("Settlement account","account",ACCOUNTS.map(x=>[x,x]))+
  field("Reason / reference","note","text","",'maxlength="160"')+
  '<label class="field confirm-field"><span>Settlement confirmation</span><label class="check-row"><input type="checkbox" name="settled" value="yes" required> I have collected or refunded the price difference shown by the exchange confirmation.</label></label>'+
  submit("Record exchange")+'</form>';
 return box("Invoice-linked sales return",form,
   "Refunds cannot exceed the original invoice or remaining returnable quantity. Refund disbursement must actually occur before recording.")+
  box("Exchange against an invoice",exchange,
   "Price difference is calculated using the original invoice's discount-adjusted item value and the current replacement selling price. Stock changes atomically.")+
  box("Return history",rows(["Date","Invoice","Product","Qty","Refund","Disposition","Document"],s.returns.slice(0,50).map(x=>[safe(date(x.at)),"#"+x.saleSerial,safe(x.productName),qtyText(x.qty),amountText(x.refund),x.restock?"Restocked":"Damaged",button("Print return slip","return-slip","secondary",'data-record="'+safe(x.id)+'"')])))+
  box("Exchange history",rows(["Date","Invoice","Returned","New product","Difference","Account","Document"],s.exchanges.slice(0,50).map(x=>[safe(date(x.at)),"#"+x.saleSerial,safe(x.productName)+" × "+qtyText(x.returnQty),safe(x.replacementName)+" × "+qtyText(x.newQty),(x.difference>=0?"+":"−")+amountText(Math.abs(x.difference)),safe(x.account),button("Print exchange slip","exchange-slip","secondary",'data-record="'+safe(x.id)+'"')])))+
  foot("Original POS receipts are immutable. The additional payment/refund is recorded separately; historical checkout totals are not rewritten.");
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


function currentReport(){
 const report=getReport(reportId,{shop,sales,backOffice:shop.backOffice,from:reportFrom,to:reportTo});
 let indices=report.rows.map((r,i)=>i);
 if(reportSearch.trim()){
  const query=reportSearch.trim().toLowerCase();
  indices=indices.filter(i=>report.rows[i].some(cell=>String(cell||"").toLowerCase().includes(query)));
 }
 const dateCol=report.columns.findIndex(c=>/^(Date|Day|Month|Year|Week starting)$/i.test(c));
 if(dateCol>=0 && (reportFrom||reportTo)){
  indices=indices.filter(i=>{
    const raw=String(report.rows[i][dateCol]||"");
    const key=raw.length===4?raw+"-01-01":raw.length===7?raw+"-01":raw;
    const end=raw.length===4?raw+"-12-31":raw.length===7?raw+"-31":report.columns[dateCol]==="Week starting"?bdDate(Date.parse(key)+6*86400000):key;
    return (!reportFrom||end>=reportFrom)&&(!reportTo||key<=reportTo);
  });
 }
 return {...report, rows: indices.map(i=>report.rows[i])};
}

function restoreForm(){
 return '<form data-form="restoreBackup" class="form-grid restore-form">'+
  '<label class="field"><span>Complete business backup (.json)</span><input name="backupFile" type="file" accept=".json,.posora.json,application/json" required></label>'+
  field("New business name (optional)","restoreName","text","",'maxlength="90" placeholder="Original business (Restored)"')+
  submit("Validate & restore as new business")+'</form>';
}
function backups(){
 const metrics='<div class="metrics">'+[
  ["Catalog products",shop.products.length],["Saved invoices",sales.length],
  ["Suppliers",suite().suppliers.length],["Customers",suite().customers.length]
 ].map(([k,v])=>'<div class="metric"><span>'+safe(k)+'</span><strong>'+num(v)+'</strong></div>').join("")+'</div>';
 return metrics+
   box("Complete business backup",'<div class="backup-actions">'+button("Download full JSON backup","backup","primary")+button("Export sales CSV","export-sales","secondary")+'</div>'+
    foot("Contains receipts, catalog, stock, ledgers, payments, payroll, online orders, invoice branding and saved business settings."),
    "Keep two dated backup copies outside your browser. This device is not a cloud backup.")+
   box("Restore without overwriting",restoreForm(),"Import as a separate business with a new ID. Existing shops and receipts remain unchanged.")+
   '<div class="backup-help"><strong>Moving to another computer?</strong><p>Download the full JSON on the original device, open OarkieOS in a browser on the new device, and import the file here. Restoring does not turn on automatic synchronization.</p></div>';
}
async function restoreFromForm(form){
 const file=form.querySelector('input[name="backupFile"]')?.files?.[0];
 const name=form.querySelector('input[name="restoreName"]')?.value||"";
 const {backup,summary}=await parseBackupFile(file);
 const yes=window.confirm("Restore "+summary.businessName+" as a NEW separate business?\\n"+summary.products+
  " products, "+summary.invoices+" saved invoices.\\nNo existing business will be replaced.");
 if(!yes)return false;
 const result=await restoreBusinessFromBackup(backup,name);
 await load(false,result.shop.id);
 selectedSale=sales[0]?.id||"";
 tab="overview";needReload=true;
 flash="Backup restored as '"+result.shop.name+"'. Open POS Counter to check receipts and balances.";
 return true;
}

function reports(){
 const report=currentReport();
 const categories=[...new Set(REPORTS.map(x=>x.section))];
 const metrics='<div class="reports-summary"><div><span class="reports-number">'+REPORTS.length+'</span><span>data-backed report types</span></div><div><span class="reports-number">'+report.rows.length+'</span><span>matching records</span></div><div><span class="reports-number">'+categories.length+'</span><span>business categories</span></div></div>';
 const choice=select("Select report","reportId",REPORTS.map(x=>[x.id,x.section+" · "+x.name]),reportId,'data-report-select="1"');
 const filter='<form class="filter-form" data-form="reportFilter">'+
   field("Search rows","query","search",reportSearch,'placeholder="Search values"')+
   field("From","from","date",reportFrom)+field("To","to","date",reportTo)+submit("Apply filters")+
   '</form>';
 const th='<tr>'+report.columns.map(c=>'<th>'+safe(c)+'</th>').join("")+'</tr>';
 const body=report.rows.slice(0,150).map(row=>'<tr>'+row.map(v=>'<td>'+safe(v)+'</td>').join("")+'</tr>').join("");
 const preview='<div class="table-wrap"><table class="report-preview"><thead>'+th+'</thead><tbody>'+body+'</tbody></table></div>';
 const nav='<div class="report-actions">'+button("Download Excel","report-xlsx","primary")+button("CSV","report-csv")+
   button("Print report","report-print","secondary")+button("Download report image","report-png","secondary")+'</div>';
 return metrics+box("Business report explorer",choice+filter+
   '<div class="report-heading"><div><strong>'+safe(report.name)+'</strong><small>'+safe(report.section)+' · '+num(report.rows.length)+' matching rows</small></div>'+nav+'</div>'+
   (report.rows.length?preview:'<p class="empty">No transactions match this report and filters.</p>')+
   (report.rows.length>150?foot("Showing first 150 rows. CSV export includes all matching rows."):""),
   "Every report is calculated from the current business's actual recorded data. Select a report and choose export or print.")+
   box("Full business backup",'<div class="report-actions">'+button("Download complete business JSON","backup","primary")+'</div>'+
   foot("Includes original POS catalog/receipts plus back-office transactions and pricing metadata. Keep it outside this browser."))+
   foot("Profit uses current cost estimates, not historical FIFO/batch costs. Unrecorded transactions cannot appear in reports.");
}
function reportFilename(suffix){
 return "oarkieos-"+reportId+"-"+bdDate(Date.now())+suffix;
}
function reportToCsv(){
 const r=currentReport(),content=csv([r.columns,...r.rows]);
 download(reportFilename(".csv"),new Blob([content],{type:"text/csv;charset=utf-8"}));
 flash="Report exported as Excel-compatible CSV (all matching rows).";render();
}
function printReport(){
 const r=currentReport(),popup=window.open("","_blank");
 if(!popup)throw new Error("Allow pop-ups to print your report.");
 const rows=r.rows;
 const style='@page{size:A4 landscape;margin:12mm}body{font:11px Arial,sans-serif;margin:20px;color:#202020}h1{font-size:23px;margin:0 0 4px}p{color:#626262;margin:0 0 18px}table{border-collapse:collapse;width:100%;font-size:10px}th{background:#ededed;font-weight:700}th,td{padding:7px 8px;border:1px solid #dedede;text-align:left;overflow-wrap:anywhere}tr{break-inside:avoid}thead{display:table-header-group}';
 const table='<table><thead><tr>'+r.columns.map(c=>'<th>'+safe(c)+'</th>').join("")+'</tr></thead><tbody>'+
   rows.map(row=>'<tr>'+row.map(cell=>'<td>'+safe(cell)+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
 popup.document.open();
 popup.document.write('<!doctype html><html><head><meta charset="utf-8"><title>'+safe(r.name)+'</title><style>'+style+'</style></head><body><h1>OarkieOS · '+safe(r.name)+'</h1><p>'+safe(shop.shop.name)+' · '+safe(bdDate(Date.now()))+' · '+r.rows.length+' matching rows'+'</p>'+table+'</body></html>');
 popup.document.close();popup.focus();
 popup.setTimeout(()=>{try{popup.print()}catch{}},450);
}
async function imageReport(){
 const r=currentReport(),pages=Math.max(1,Math.ceil(r.rows.length/50)),files={};
 for(let page=0;page<pages;page++){
 const rows=r.rows.slice(page*50,page*50+50);
 const width=1440,pad=40,cols=r.columns.length,colWidth=(width-pad*2)/Math.max(1,cols),rh=34;
 const height=145+(rows.length+1)*rh+34;
 const canvas=document.createElement("canvas");
 canvas.width=width;canvas.height=Math.max(260,height);
 const ctx=canvas.getContext("2d");
 if(!ctx)throw new Error("This device does not support canvas image export.");
 ctx.fillStyle="#fff";ctx.fillRect(0,0,width,canvas.height);
 ctx.fillStyle="#222222";ctx.font="bold 28px system-ui";ctx.fillText("OarkieOS",pad,48);
 ctx.fillStyle="#666666";ctx.font="15px system-ui";ctx.fillText(r.name+" · "+shop.shop.name,pad,77);
 ctx.fillStyle="#777777";ctx.font="12px system-ui";ctx.fillText(bdDate(Date.now())+" · page "+(page+1)+" / "+pages+" · "+r.rows.length+" matching rows",pad,101);
 const y0=121;ctx.fillStyle="#ededed";ctx.fillRect(pad,y0,width-pad*2,rh);
 function write(row,y,bold){
   ctx.font=(bold?"bold ":"")+"12px system-ui";
   for(let i=0;i<r.columns.length;i++){
     const x=pad+i*colWidth+8;
     let value=String(row[i]??"");
     while(value.length>3&&ctx.measureText(value).width>colWidth-18)value=value.slice(0,-2)+"…";
     ctx.fillStyle=bold?"#222222":"#333333";
     ctx.fillText(value,x,y+23);
   }
 }
 write(r.columns,y0,true);
 rows.forEach((row,i)=>{
   const y=y0+(i+1)*rh;
   if(i%2){ctx.fillStyle="#f7f7f7";ctx.fillRect(pad,y,width-pad*2,rh);}
   write(row,y,false);
 });
 const blob=await new Promise((resolve,reject)=>canvas.toBlob(image=>image?resolve(image):reject(Error("Image export failed.")),"image/png"));
 if(pages===1){download(reportFilename(".png"),blob);return;}
 files["page-"+String(page+1).padStart(3,"0")+".png"]=new Uint8Array(await blob.arrayBuffer());
 }
 download(reportFilename("-images.zip"),zipFiles(files));
}

function content() {
  if (!shop) return '<div class="no-shop"><div class="welcome-icon">↗</div><div class="eyebrow">WELCOME TO OARKIEOS</div><h1>Your business, all in one place.</h1><p>Set up a business first. Once created, your dashboard, sales, purchases, suppliers and reports appear here automatically. Your business data stays on this browser.</p><div class="welcome-actions">'+button("Create business in POS","go-pos","primary")+button("Refresh workspace","refresh","secondary")+'</div><div class="restore-welcome">'+restoreForm()+'</div><div class="onboarding-grid"><div><span>01</span><strong>Set up business</strong><p>Business name, currency and business type.</p></div><div><span>02</span><strong>Add products</strong><p>Barcode, stock, retail prices and categories.</p></div><div><span>03</span><strong>Track everything</strong><p>Sales, expenses, orders, purchases and reports.</p></div></div></div>';
  const body=tab==="overview"?overview():tab==="invoices"?invoiceCenter():tab==="catalog"?catalog():tab==="purchases"?purchases():tab==="online"?onlineOrders():tab==="suppliers"?suppliers():tab==="customers"?customers():tab==="cashbook"?cashbook():tab==="accounts"?accounts():tab==="staff"?staff():tab==="reminders"?reminders():tab==="returns"?returns():tab==="labels"?labels():tab==="backups"?backups():reports();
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
  if(type==="exchange"){
    const receipt=sales.find(x=>x.id===f.saleId),original=receipt?.lines.find(x=>x.id===f.productId),replacement=shop.products.find(x=>x.id===f.replacementId);
    if(!receipt||!original||!replacement)throw new Error("Select original and replacement products.");
    const q=milli(f.returnQty,original.unit),n=milli(f.newQty,replacement.unit);
    const oldAmount=Math.round(original.amount*q/original.qty*(receipt.subtotal>0?(receipt.subtotal-(receipt.discount||0))/receipt.subtotal:1));
    const delta=Math.round(replacement.price*n/1000)-oldAmount;
    if(!window.confirm("Exchange settlement: "+(delta>=0?"Collect ":"Refund ")+amountText(Math.abs(delta))+" via "+f.account+". Has this payment been completed?"))
      throw new Error("Exchange cancelled. No stock was changed.");
  }
  await mutateShop(shop.shop.id,(st,s)=>{
    if(type==="invoiceSettings") {
      const fields={phone:50,address:160,branch:90,prefix:8,author:80,authorized:80,footer:180,notes:240};
      const next={...s.businessSettings};
      for(const [key,max] of Object.entries(fields)){
        const v=String(f[key]||"").trim();
        if(v.length>max)throw new Error("Invoice "+key+" exceeds "+max+" characters.");
        next[key]=v;
      }
      if(next.prefix&&!/^[a-z0-9-]{1,8}$/i.test(next.prefix))throw new Error("Invoice prefix must be letters, digits or hyphen.");
      s.businessSettings=next;
    } else if(type==="supplier") {
      const name=requireName(f.name,"Supplier name");
      if (s.suppliers.some(x=>x.name.toLowerCase()===name.toLowerCase())) throw new Error("Supplier already exists.");
      s.suppliers.push({id:makeId(),name,phone:String(f.phone||"").slice(0,40)});
    } else if(type==="customer") {
      const name=requireName(f.name,"Customer name");
      if(s.customers.some(x=>x.name.toLowerCase()===name.toLowerCase())) throw new Error("Customer already exists.");
      s.customers.push({id:makeId(),name,phone:String(f.phone||"").slice(0,40)});
    } else if(type==="onlineNew") {
      createOnlineOrder(st,s,f); stockTouched=true;
    } else if(type==="onlineStatus") {
      updateOnlineOrder(st,s,f.orderId,f.status,f.courier,f.tracking,f.restock==="yes");stockTouched=true;
    } else if(type==="codSettlement") {
      recordCodSettlement(s,f.orderId,f);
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
    } else if(type==="cashClose") {
      recordCashClose(s,sales,f);
    } else if(type==="staff") {
      recordStaff(s,f);
    } else if(type==="salesAttribution") {
      const receipt=sales.find(x=>x.id===f.saleId);
      assignSaleToStaff(s,receipt,f.staffId);
    } else if(type==="attendance") {
      if(f.action==="in")checkStaffIn(s,f.staffId,f.date);
      else if(f.action==="out")checkStaffOut(s,f.staffId,f.date);
      else throw new Error("Invalid attendance action.");
    } else if(type==="payroll") {
      recordPayroll(s,f);
    } else if(type==="payrollPayment") {
      recordPayrollPayment(s,f.payrollId,f);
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
    } else if(type==="exchange") {
      const receipt=sales.find(x=>x.id===f.saleId);
      if(!receipt)throw new Error("Original exchange invoice not found.");
      const original=receipt.lines.find(x=>x.id===f.productId);
      const replacement=st.products.find(x=>x.id===f.replacementId);
      if(!original||!replacement)throw new Error("Select valid original and replacement items.");
      recordExchange(st,s,receipt,{...f,settled:f.settled==="yes",restock:f.restock==="yes"});
      stockTouched=true;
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
  if(action.startsWith("quick-")){tab=action.slice(6);error="";flash="";render();return;}
  if(action==="return-slip"||action==="exchange-slip"){
    try {
      const entries=action==="return-slip"?suite().returns:suite().exchanges;
      const entry=entries.find(item=>item.id===event.target.closest("[data-record]").dataset.record);
      const original=sales.find(item=>item.id===entry?.saleId);
      if(!original)throw new Error("Original receipt unavailable.");
      printSelectedInvoice(adjustmentSlip(shop.shop,original,entry,suite().businessSettings),action+"-"+entry.saleSerial);
    }catch(err){error=err.message;render();}
    return;
  }
  if(action==="invoice-legacy"){window.location.assign("/pos.html?view=orders");return;}
  if(action==="invoice-preview"){invoicePopup=true;invoicePrinting=false;render();return;}
  if(action==="invoice-preview-close"){invoicePopup=false;invoicePrinting=false;render();return;}
  if(action==="invoice-print"){
    try{
      printSelectedInvoice();
      invoicePrinting=true;error="";
      // Animation shows print intent only; no claim of physical printer success.
      render();
    }catch(e){invoicePrinting=false;error=e.message||String(e);render();}
    return;
  }
  if(action==="invoice-pdf"){
    try{
      const paper={thermal58:"58mm",thermal80:"80mm"}[invoiceTemplate]||"A4";
      const type=invoiceTemplate,{receipt,blob}=await invoiceImageBlob();
      download(type+"-"+receipt.serial+".pdf",await invoicePdf(blob,paper));
    }catch(err){error=err.message;render();}
    return;
  }
  if(action==="invoice-png"){
    try{await invoiceDownloadImage();error="";}
    catch(e){error=e.message||String(e);render();}
    return;
  }
  if(action==="invoice-share"){
    try{await invoiceNativeShare();error="";}
    catch(e){if(e.name!=="AbortError"){error=e.message||String(e);render();}}
    return;
  }
  if(action==="close"){opened=false;error="";render();return;}
  if(action==="reload"){window.location.reload();return;}
  if(action==="refresh"){await refresh();return;}
  if(action==="backup"){fullBackup();return;}
  if(action==="sms-export"){downloadReminders();return;}
  if(action==="report-xlsx"){download(reportFilename(".xlsx"),reportWorkbook(currentReport()));return;}
  if(action==="report-csv"){reportToCsv();return;}
  if(action==="report-print"){try{printReport();error="";}catch(e){error=e.message||String(e);render();}return;}
  if(action==="report-png"){try{await imageReport();error="";}catch(e){error=e.message||String(e);render();}return;}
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
  if(event.target.matches('select[data-invoice-template]')){invoiceTemplate=event.target.value;invoicePrinting=false;render();return;}
  if(event.target.matches('input[data-invoice-logo]')){
    const file=event.target.files?.[0];
    if(!file)return;
    if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>180*1024){error="Select PNG, JPG or WebP under 180 KB.";render();return;}
    try{
      const data=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(String(reader.result||""));
        reader.onerror=()=>reject(new Error("Unable to read image."));
        reader.readAsDataURL(file);
      });
      await mutateShop(shop.shop.id,(st,s)=>{s.businessSettings={...s.businessSettings,logoDataUrl:data};});
      flash="Business logo saved. Download a full business backup.";error="";
      await load();
    }catch(e){error=e.message||String(e);}render();return;
  }
  if(event.target.matches('select[data-invoice-select]')){selectedSale=event.target.value;render();return;}
  if(event.target.matches('select[data-online-product]')){
    const p=shop?.products.find(x=>x.id===event.target.value),field=event.target.closest("form")?.querySelector('input[name="unitPrice"]');
    if(p&&field)field.value=(p.price/100).toFixed(2);
    return;
  }
  if(event.target.matches('select[data-report-select]')){reportId=event.target.value;reportSearch="";reportFrom="";reportTo="";render();return;}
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
  event.preventDefault();if(busy)return;
  if(form.dataset.form==="restoreBackup"){
    busy=true;error="";flash="";
    try{await restoreFromForm(form);}catch(e){error=e.message||String(e);}
    finally{busy=false;render();}
    return;
  }
  if(!shop)return;
  if(form.dataset.form==="labels"){try{printLabels(form);error="";}catch(e){error=e.message||String(e);}render();return;}
  if(form.dataset.form==="reportFilter"){
    const f=Object.fromEntries(new FormData(form).entries());
    reportSearch=String(f.query||"").slice(0,160);
    reportFrom=String(f.from||"");reportTo=String(f.to||"");
    if(reportFrom && reportTo && reportFrom>reportTo){error="Report date range is invalid.";render();return;}
    error="";render();return;
  }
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
