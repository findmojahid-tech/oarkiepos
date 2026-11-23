/**
 * OarkieOS local reports — derived only from real stored business records.
 * Financial values use integer poisha. This module does not synthesize transactions.
 */
import { ensureSuite, supplierDue, customerDue, accountMovement, ACCOUNTS, saleRefund, payrollOutstanding } from "./business-core.mjs";
const money = n => (Number(n||0)/100).toFixed(2);
const qty = n => (Number(n||0)/1000).toFixed(3);
const fmtDate = (ts) => new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Dhaka",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(ts));
const fmtHour = (ts) => new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Dhaka",hour:"2-digit",hour12:false}).format(new Date(ts));
const dow = (ts) => new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Dhaka",weekday:"long"}).format(new Date(ts));
const week = ts => {const s=fmtDate(ts);const d=new Date(s+"T00:00:00Z"), day=d.getUTCDay();d.setUTCDate(d.getUTCDate()-((day+6)%7));return d.toISOString().slice(0,10);};
const lineList = sales => sales.flatMap(s => s.lines.map(l => ({...l,sale:s})));
const group = (records,keyFn,amountFn=()=>0,quantityFn=()=>0) => {
 const map=new Map();
 for(const r of records){
   const k=String(keyFn(r)||"Unspecified");const v=map.get(k)||{key:k,count:0,amount:0,qty:0};
   v.count++;v.amount+=Number(amountFn(r)||0);v.qty+=Number(quantityFn(r)||0);map.set(k,v);
 }
 return [...map.values()].sort((a,b)=>b.amount-a.amount||b.count-a.count||a.key.localeCompare(b.key));
};
const arows=(items,labels=["Group","Records","Amount BDT"])=>({
 columns:labels,rows:items.map(x=>[x.key,x.count,money(x.amount)])
});
const r=(id,section,name,columns,make)=>({id,section,name,columns,make});
export const REPORTS=[
/* SALES */
r("sales-vat","Sales","VAT and shipping by invoice",["Date","Invoice","Subtotal BDT","Discount BDT","VAT BDT","Shipping BDT","Total BDT"],
 c=>c.sales.map(s=>[fmtDate(s.created),s.serial,money(s.subtotal),money(s.discount),money(s.vat),money(s.shipping),money(s.total)])),
r("sales-register","Sales","Sales invoice register",["Date","Invoice","Customer","Mode","Payment","Gross BDT","Refund BDT","Net BDT"],
 c=>c.sales.map(s=>[fmtDate(s.created),s.serial,s.customer||"Walk-in",s.mode,s.method,money(s.total),money(saleRefund(c.suite,s.id)),money(s.total-saleRefund(c.suite,s.id))])),
r("sales-day","Sales","Daily sales",["Day","Invoices","Gross BDT"],
 c=>arows(group(c.sales,s=>fmtDate(s.created),s=>s.total)).rows),
r("sales-week","Sales","Weekly sales (Monday start)",["Week starting","Invoices","Gross BDT"],
 c=>arows(group(c.sales,s=>week(s.created),s=>s.total)).rows),
r("sales-month","Sales","Monthly sales",["Month","Invoices","Gross BDT"],
 c=>arows(group(c.sales,s=>fmtDate(s.created).slice(0,7),s=>s.total)).rows),
r("sales-year","Sales","Yearly sales",["Year","Invoices","Gross BDT"],
 c=>arows(group(c.sales,s=>fmtDate(s.created).slice(0,4),s=>s.total)).rows),
r("sales-payment","Sales","Sales by payment method",["Method","Invoices","Gross BDT"],
 c=>arows(group(c.sales,s=>s.method,s=>s.total)).rows),
r("sales-mode","Sales","Sales by counter / dine-in / takeaway",["Sale mode","Invoices","Gross BDT"],
 c=>arows(group(c.sales,s=>s.mode,s=>s.total)).rows),
r("sales-customer","Sales","Sales by named customer",["Customer","Invoices","Gross BDT"],
 c=>arows(group(c.sales,s=>s.customer||"Walk-in",s=>s.total)).rows),
r("sales-hour","Sales","Sales by hour",["Hour","Invoices","Gross BDT"],
 c=>arows(group(c.sales,s=>fmtHour(s.created)+":00",s=>s.total)).rows),
r("sales-weekday","Sales","Sales by weekday",["Day","Invoices","Gross BDT"],
 c=>arows(group(c.sales,s=>dow(s.created),s=>s.total)).rows),
r("sales-discounts","Sales","Invoice discounts",["Date","Invoice","Customer","Discount BDT","Total BDT"],
 c=>c.sales.filter(s=>s.discount>0).map(s=>[fmtDate(s.created),s.serial,s.customer||"Walk-in",money(s.discount),money(s.total)])),
r("sales-high","Sales","High-value invoices (above average)",["Date","Invoice","Customer","Gross BDT"],
 c=>{const avg=c.sales.reduce((sum,s)=>sum+s.total,0)/Math.max(1,c.sales.length);return c.sales.filter(s=>s.total>avg).map(s=>[fmtDate(s.created),s.serial,s.customer||"Walk-in",money(s.total)]);}),
r("sales-net-month","Sales","Monthly net sales after returns",["Month","Invoices","Net BDT"],
 c=>arows(group(c.sales,s=>fmtDate(s.created).slice(0,7),s=>s.total-saleRefund(c.suite,s.id))).rows),
r("sales-products","Sales","Product revenue ranking",["Product","Lines","Revenue BDT"],
 c=>arows(group(lineList(c.sales),l=>l.name,l=>l.amount)).rows),
r("sales-quantity","Sales","Product quantity ranking",["Product","Sale lines","Quantity"],
 c=>group(lineList(c.sales),l=>l.name,()=>0,l=>l.qty).map(x=>[x.key,x.count,qty(x.qty)])),
r("sales-categories","Sales","Revenue by product category",["Category","Sale lines","Revenue BDT"],
 c=>arows(group(lineList(c.sales),l=>c.productById[l.id]?.category||"Uncategorized",l=>l.amount)).rows),
r("sales-skus","Sales","Revenue by SKU",["SKU","Sale lines","Revenue BDT"],
 c=>arows(group(lineList(c.sales),l=>l.sku||"Unassigned",l=>l.amount)).rows),
r("sales-avg-day","Sales","Average invoice by day",["Day","Invoices","Average bill BDT"],
 c=>group(c.sales,s=>fmtDate(s.created),s=>s.total).map(x=>[x.key,x.count,money(x.amount/x.count)])),
r("sales-tables","Sales","Dine-in table sales",["Table","Invoices","Gross BDT"],
 c=>arows(group(c.sales.filter(s=>s.mode==="Dine-in"),s=>s.table||"Unspecified",s=>s.total)).rows),
/* RETURNS */
r("return-register","Returns","Invoice-linked return register",["Date","Invoice","Product","Quantity","Refund BDT","Restocked","Reason"],
 c=>c.suite.returns.map(x=>[fmtDate(x.at),x.saleSerial,x.productName,qty(x.qty),money(x.refund),x.restock?"Yes":"No",x.reason||""])),
r("return-day","Returns","Refunds by day",["Day","Returns","Refund BDT"],
 c=>arows(group(c.suite.returns,x=>fmtDate(x.at),x=>x.refund)).rows),
r("return-product","Returns","Refunds by product",["Product","Returns","Refund BDT"],
 c=>arows(group(c.suite.returns,x=>x.productName,x=>x.refund)).rows),
r("return-reason","Returns","Refunds by reason",["Reason","Returns","Refund BDT"],
 c=>arows(group(c.suite.returns,x=>x.reason||"Unspecified",x=>x.refund)).rows),
r("return-disposition","Returns","Restocked vs damaged returns",["Disposition","Returns","Refund BDT"],
 c=>arows(group(c.suite.returns,x=>x.restock?"Returned to stock":"Not restocked",x=>x.refund)).rows),
r("exchange-register","Returns","Invoice-linked exchange register",["Date","Invoice","Returned","Replacement","Value difference BDT","Account"],
 c=>c.suite.exchanges.map(x=>[fmtDate(x.at),x.saleSerial,x.productName,x.replacementName,money(x.difference),x.account])),
r("exchange-product","Returns","Exchanges by replacement product",["Replacement","Events","Value difference BDT"],
 c=>arows(group(c.suite.exchanges,x=>x.replacementName,x=>x.difference)).rows),
/* INVENTORY */
r("inventory-all","Inventory","Complete stock snapshot",["SKU","Product","Category","Unit","Stock","Retail BDT","Wholesale BDT","Cost BDT"],
 c=>c.shop.products.map(p=>[p.sku,p.name,p.category,p.unit,p.stock===null?"Untracked":qty(p.stock),money(c.suite.catalog[p.id]?.retailPrice??p.price),money(c.suite.catalog[p.id]?.wholesalePrice??p.price),money(c.suite.catalog[p.id]?.cost||0)])),
r("inventory-low","Inventory","Low-stock reorder list",["SKU","Product","On hand","Reorder at"],
 c=>c.shop.products.filter(p=>p.stock!==null&&(c.suite.catalog[p.id]?.lowStock||0)>0&&p.stock<=(c.suite.catalog[p.id]?.lowStock||0)).map(p=>[p.sku,p.name,qty(p.stock),qty(c.suite.catalog[p.id].lowStock)])),
r("inventory-zero","Inventory","Out-of-stock products",["SKU","Product","Category","Unit"],
 c=>c.shop.products.filter(p=>p.stock===0).map(p=>[p.sku,p.name,p.category,p.unit])),
r("inventory-untracked","Inventory","Products without stock tracking",["SKU","Product","Category","Unit"],
 c=>c.shop.products.filter(p=>p.stock===null).map(p=>[p.sku,p.name,p.category,p.unit])),
r("inventory-expired","Inventory","Expired product dates",["SKU","Product","Expiry"],
 c=>c.shop.products.filter(p=>c.suite.catalog[p.id]?.expiry&&c.suite.catalog[p.id].expiry<fmtDate(Date.now())).map(p=>[p.sku,p.name,c.suite.catalog[p.id].expiry])),
r("inventory-expiring","Inventory","Expiring within 30 days",["SKU","Product","Expiry"],
 c=>{const t=fmtDate(Date.now()),end=fmtDate(Date.now()+30*86400000);return c.shop.products.filter(p=>c.suite.catalog[p.id]?.expiry&&c.suite.catalog[p.id].expiry>=t&&c.suite.catalog[p.id].expiry<=end).map(p=>[p.sku,p.name,c.suite.catalog[p.id].expiry]);}),
r("inventory-value","Inventory","Inventory stock value by product",["SKU","Product","Stock","Cost BDT","Stock value BDT"],
 c=>c.shop.products.filter(p=>p.stock!==null).map(p=>[p.sku,p.name,qty(p.stock),money(c.suite.catalog[p.id]?.cost||0),money(Math.round(p.stock*(c.suite.catalog[p.id]?.cost||0)/1000))])),
r("inventory-category-value","Inventory","Inventory value by category",["Category","Products","Stock value BDT"],
 c=>arows(group(c.shop.products.filter(p=>p.stock!==null),p=>p.category||"Uncategorized",p=>Math.round(p.stock*(c.suite.catalog[p.id]?.cost||0)/1000))).rows),
r("inventory-cost-missing","Inventory","Products missing cost price",["SKU","Product","Selling price BDT"],
 c=>c.shop.products.filter(p=>!c.suite.catalog[p.id]?.cost).map(p=>[p.sku,p.name,money(p.price)])),
r("inventory-price-diff","Inventory","Retail vs wholesale price comparison",["SKU","Product","Retail BDT","Wholesale BDT","Difference BDT"],
 c=>c.shop.products.map(p=>{const retail=c.suite.catalog[p.id]?.retailPrice??p.price,wholesale=c.suite.catalog[p.id]?.wholesalePrice??p.price;return[p.sku,p.name,money(retail),money(wholesale),money(retail-wholesale)]})),
/* PURCHASES */
r("purchase-register","Purchases","Purchase entry register",["Date","Product","Supplier","Quantity","Unit cost BDT","Total BDT","Paid BDT"],
 c=>c.suite.purchases.map(x=>[fmtDate(x.at),x.productName,c.supplierById[x.supplierId]?.name||"Removed",qty(x.qty),money(x.cost),money(x.total),money(x.paid)])),
r("purchase-product","Purchases","Purchased amount by product",["Product","Entries","Amount BDT"],
 c=>arows(group(c.suite.purchases,x=>x.productName,x=>x.total)).rows),
r("purchase-supplier","Purchases","Purchases by supplier",["Supplier","Entries","Amount BDT"],
 c=>arows(group(c.suite.purchases,x=>c.supplierById[x.supplierId]?.name||"Removed",x=>x.total)).rows),
r("purchase-month","Purchases","Monthly purchase value",["Month","Entries","Amount BDT"],
 c=>arows(group(c.suite.purchases,x=>fmtDate(x.at).slice(0,7),x=>x.total)).rows),
r("purchase-return","Purchases","Purchase return register",["Date","Product","Quantity","Credit BDT","Reason"],
 c=>c.suite.purchaseReturns.map(x=>[fmtDate(x.at),x.productName,qty(x.qty),money(x.credit),x.reason||""])),
r("purchase-payments","Purchases","Supplier payment ledger",["Date","Supplier","Method","Paid BDT"],
 c=>c.suite.supplierPayments.map(x=>[fmtDate(x.at),c.supplierById[x.supplierId]?.name||"Removed",x.method,money(x.amount)])),
r("supplier-due","Purchases","Supplier outstanding and credits",["Supplier","Contact","Balance BDT"],
 c=>c.suite.suppliers.map(x=>[x.name,x.phone||"",money(supplierDue(c.suite,x.id))])),
/* CUSTOMERS */
r("customers-directory","Customers","Customer directory",["Customer","Phone","Manual due BDT"],
 c=>c.suite.customers.map(x=>[x.name,x.phone||"",money(customerDue(c.suite,x.id))])),
r("customers-due","Customers","Customers with outstanding due",["Customer","Phone","Due BDT"],
 c=>c.suite.customers.filter(x=>customerDue(c.suite,x.id)>0).map(x=>[x.name,x.phone||"",money(customerDue(c.suite,x.id))])),
r("customers-collections","Customers","Customer due collections",["Date","Customer","Payment account","Collected BDT"],
 c=>c.suite.customerLedger.filter(x=>x.kind==="collection").map(x=>[fmtDate(x.at),c.customerById[x.customerId]?.name||"Removed",x.account||"Cash",money(x.amount)])),
r("customers-credit","Customers","Manual credit entries",["Date","Customer","Note","Due BDT"],
 c=>c.suite.customerLedger.filter(x=>x.kind==="due").map(x=>[fmtDate(x.at),c.customerById[x.customerId]?.name||"Removed",x.note||"",money(x.amount)])),
/* FINANCE */
r("expense-register","Finance","Expense register",["Date","Category","Account","Note","Amount BDT"],
 c=>c.suite.cashbook.filter(x=>x.kind==="expense").map(x=>[fmtDate(x.at),x.category,x.account,x.note||"",money(x.amount)])),
r("expense-category","Finance","Expenses by category",["Category","Entries","Amount BDT"],
 c=>arows(group(c.suite.cashbook.filter(x=>x.kind==="expense"),x=>x.category,x=>x.amount)).rows),
r("expense-account","Finance","Expenses by payment account",["Account","Entries","Amount BDT"],
 c=>arows(group(c.suite.cashbook.filter(x=>x.kind==="expense"),x=>x.account,x=>x.amount)).rows),
r("expense-month","Finance","Expenses by month",["Month","Entries","Amount BDT"],
 c=>arows(group(c.suite.cashbook.filter(x=>x.kind==="expense"),x=>fmtDate(x.at).slice(0,7),x=>x.amount)).rows),
r("income-register","Finance","Additional income register",["Date","Category","Account","Note","Amount BDT"],
 c=>c.suite.cashbook.filter(x=>x.kind==="income").map(x=>[fmtDate(x.at),x.category,x.account,x.note||"",money(x.amount)])),
r("income-category","Finance","Additional income by category",["Category","Entries","Amount BDT"],
 c=>arows(group(c.suite.cashbook.filter(x=>x.kind==="income"),x=>x.category,x=>x.amount)).rows),
r("account-balances","Finance","Recorded payment account balances",["Account","Opening BDT","Recorded balance BDT"],
 c=>ACCOUNTS.map(a=>[a,money(c.suite.accountOpening[a]||0),money(accountMovement(c.suite,c.sales,a).recorded)])),
r("account-transfers","Finance","Account transfer register",["Date","From","To","Amount BDT","Reference"],
 c=>c.suite.transfers.map(x=>[fmtDate(x.at),x.from,x.to,money(x.amount),x.note||""])),
r("cash-close","Finance","Daily cash closing and variance",["Date","Opening BDT","Expected BDT","Counted BDT","Variance BDT"],
 c=>c.suite.cashClosings.map(x=>[x.date,money(x.opening),money(x.expected),money(x.counted),money(x.variance)])),
r("cash-close-movements","Finance","Cash register movements at closing",["Date","Cash POS sales BDT","Collected dues BDT","Expenses BDT","Supplier payments BDT","Refunds BDT","Net change BDT"],
 c=>c.suite.cashClosings.map(x=>[x.date,money(x.movements.saleCash),money(x.movements.collections),money(x.movements.expenses),
   money(x.movements.supplierPurchases+x.movements.supplierSettlements),money(x.movements.refunds),money(x.movements.net)])),
/* HUMAN RESOURCES */
r("staff-directory","Staff","Employee directory",["Name","Role","Phone","Monthly salary BDT","Status"],
 c=>c.suite.staff.map(x=>[x.name,x.role,x.phone||"",money(x.salary),x.active?"Active":"Inactive"])),
r("staff-attendance","Staff","Attendance event register",["Date","Name","Check in","Check out"],
 c=>c.suite.attendance.map(x=>[x.date,c.staffById[x.staffId]?.name||"Removed",new Date(x.checkIn).toISOString(),x.checkOut?new Date(x.checkOut).toISOString():"Open"])),
r("staff-attendance-days","Staff","Attendance days by employee",["Employee","Attendance events","Days"],
 c=>group(c.suite.attendance,x=>c.staffById[x.staffId]?.name||"Removed").map(x=>[x.key,x.count,x.count])),
r("staff-payroll","Staff","Payroll register",["Month","Employee","Payable BDT","Paid BDT","Remaining BDT"],
 c=>c.suite.payroll.map(x=>[x.month,c.staffById[x.staffId]?.name||"Removed",money(x.payable),money(x.payable-payrollOutstanding(c.suite,x.id)),money(payrollOutstanding(c.suite,x.id))])),
r("staff-payroll-month","Staff","Payroll payable by month",["Month","Payroll entries","Payable BDT"],
 c=>arows(group(c.suite.payroll,x=>x.month,x=>x.payable)).rows),
r("staff-salary-dues","Staff","Outstanding employee payroll",["Month","Employee","Outstanding BDT"],
 c=>c.suite.payroll.filter(x=>payrollOutstanding(c.suite,x.id)>0).map(x=>[x.month,c.staffById[x.staffId]?.name||"Removed",money(payrollOutstanding(c.suite,x.id))])),
r("staff-payroll-installments","Staff","Salary installment payments",["Date","Employee","Account","Amount BDT","Reference"],
 c=>c.suite.payrollPayments.map(x=>[fmtDate(x.at),c.staffById[x.staffId]?.name||"Removed",x.account,money(x.amount),x.reference||""])),
r("staff-sales","Staff","Manually attributed sales by staff",["Employee","Invoices","Revenue BDT"],
 c=>arows(group(c.sales.filter(x=>c.suite.salesAttribution.some(a=>a.saleId===x.id)),x=>{
 const attribution=c.suite.salesAttribution.find(a=>a.saleId===x.id);
 return c.staffById[attribution?.staffId]?.name||"Unknown staff";
 },x=>x.total)).rows),
r("staff-profit","Profit estimates","Estimated gross profit by attributed staff",["Employee","Invoices","Gross margin BDT"],
 c=>arows(group(c.sales.filter(x=>c.suite.salesAttribution.some(a=>a.saleId===x.id)),x=>{
 const attribution=c.suite.salesAttribution.find(a=>a.saleId===x.id);
 return c.staffById[attribution?.staffId]?.name||"Unknown staff";
 },x=>x.total-(x.vat||0)-(x.shipping||0)-x.lines.reduce((sum,l)=>sum+Math.round(l.qty*(l.costAtSale??c.suite.catalog[l.id]?.cost??0)/1000),0))).rows),
/* PROFIT ESTIMATES */
r("profit-products","Profit estimates","Estimated product gross profit",["Product","Gross revenue BDT","Est. COGS BDT","Est. margin BDT"],
 c=>{const map=new Map();for(const l of lineList(c.sales)){const rec=map.get(l.id)||{name:l.name,revenue:0,cost:0};rec.revenue+=l.amount;rec.cost+=Math.round(l.qty*(l.costAtSale??c.suite.catalog[l.id]?.cost??0)/1000);map.set(l.id,rec);}return [...map.values()].sort((a,b)=>b.revenue-a.revenue).map(x=>[x.name,money(x.revenue),money(x.cost),money(x.revenue-x.cost)]);}),
r("profit-invoices","Profit estimates","Estimated invoice gross profit",["Invoice","Date","Sale BDT","Est. COGS BDT","Est. margin BDT"],
 c=>c.sales.map(s=>{const cost=s.lines.reduce((sum,l)=>sum+Math.round(l.qty*(l.costAtSale??c.suite.catalog[l.id]?.cost??0)/1000),0);return[s.serial,fmtDate(s.created),money(s.total),money(cost),money(s.total-(s.vat||0)-(s.shipping||0)-cost)];})),
r("profit-month","Profit estimates","Estimated margin by sales month",["Month","Sales","Estimated margin BDT"],
 c=>arows(group(c.sales,s=>fmtDate(s.created).slice(0,7),s=>s.total-(s.vat||0)-(s.shipping||0)-s.lines.reduce((sum,l)=>sum+Math.round(l.qty*(l.costAtSale??c.suite.catalog[l.id]?.cost??0)/1000),0))).rows),
/* E-COMMERCE — manually recorded orders, not connected marketplaces */
r("online-register","E-commerce","Online order register",["Date","Customer","Channel","Product","Status","Courier","Order BDT"],
 c=>c.suite.onlineOrders.map(x=>[fmtDate(x.at),x.customer,x.channel,x.productName,x.status,x.courier,money(x.total)])),
r("online-channel","E-commerce","Online orders by channel",["Channel","Orders","Value BDT"],
 c=>arows(group(c.suite.onlineOrders,x=>x.channel,x=>x.total)).rows),
r("online-status","E-commerce","Fulfillment status summary",["Status","Orders","Value BDT"],
 c=>arows(group(c.suite.onlineOrders,x=>x.status,x=>x.total)).rows),
r("online-delivered","E-commerce","Delivered online orders",["Date","Customer","Channel","Product","Total BDT"],
 c=>c.suite.onlineOrders.filter(x=>x.status==="Delivered").map(x=>[fmtDate(x.at),x.customer,x.channel,x.productName,money(x.total)])),
r("online-rto","E-commerce","RTO / cancelled parcels",["Date","Customer","Product","Status","Disposition","Value BDT"],
 c=>c.suite.onlineOrders.filter(x=>["RTO","Cancelled"].includes(x.status)).map(x=>[fmtDate(x.at),x.customer,x.productName,x.status,x.rtoDisposition||"",money(x.total)])),
r("online-courier","E-commerce","Courier shipment summary",["Courier","Orders","Order BDT"],
 c=>arows(group(c.suite.onlineOrders.filter(x=>x.courier!=="Not assigned"),x=>x.courier,x=>x.total)).rows),
r("online-cod-dues","E-commerce","COD receivables awaiting payout",["Customer","Courier","Order total BDT","Outstanding BDT"],
 c=>c.suite.onlineOrders.filter(x=>x.payment==="COD"&&x.status==="Delivered").map(x=>[x.customer,x.courier,money(x.total),money(Math.max(0,x.total-c.suite.codSettlements.filter(z=>z.orderId===x.id).reduce((a,z)=>a+z.gross,0)))]).filter(x=>Number(x[3])>0)),
r("online-payouts","E-commerce","Received courier COD settlements",["Date","Courier","Gross BDT","Fee BDT","Net BDT","Account"],
 c=>c.suite.codSettlements.map(x=>[fmtDate(x.at),x.courier,money(x.gross),money(x.fee),money(x.net),x.account])),
r("online-payout-fees","E-commerce","Courier fees by provider",["Courier","Settlements","Fee BDT"],
 c=>arows(group(c.suite.codSettlements,x=>x.courier,x=>x.fee)).rows),
r("online-prepaid","E-commerce","Prepaid online orders",["Date","Customer","Channel","Amount BDT","Account","Status"],
 c=>c.suite.onlineOrders.filter(x=>x.payment==="Prepaid").map(x=>[fmtDate(x.at),x.customer,x.channel,money(x.paid),x.account,x.status])),
r("online-reserved","E-commerce","Inventory reserved by pending online orders",["Product","Orders","Reserved qty"],
 c=>group(c.suite.onlineOrders.filter(x=>x.stockReserved&&!["Cancelled","RTO"].includes(x.status)),x=>x.productName,()=>0,x=>x.qty).map(x=>[x.key,x.count,qty(x.qty)])),
r("online-gross-margin","E-commerce","Estimated merchandise margin online",["Date","Product","Total BDT","Estimated COGS BDT","Estimated margin BDT"],
 c=>c.suite.onlineOrders.filter(x=>x.status==="Delivered").map(x=>{const cost=Math.round(x.qty*(c.suite.catalog[x.productId]?.cost||0)/1000);return[fmtDate(x.at),x.productName,money(x.total),money(cost),money(x.total-cost)];}))
];
export function reportSections() {return [...new Set(REPORTS.map(r=>r.section))];}
export function getReport(id,{shop,sales,backOffice,from="",to=""}){
 const def=REPORTS.find(x=>x.id===id);
 if(!def)throw new Error("Unknown report.");
 const suite=ensureSuite(backOffice||shop.backOffice);
 if(from||to){
  const inRange=date=>(!from||date>=from)&&(!to||date<=to);
  if(def.section==="Sales"||def.section==="Profit estimates"||id==="staff-sales")sales=sales.filter(x=>inRange(fmtDate(x.created)));
  const sources=[
   [/^return-/,"returns","at"],[/^exchange-/,"exchanges","at"],[/^purchase-(register|product|supplier|month)$/,"purchases","at"],
   [/^purchase-return$/,"purchaseReturns","at"],[/^purchase-payments$/,"supplierPayments","at"],[/^customers-(credit|collections)$/,"customerLedger","at"],
   [/^(expense|income)-/,"cashbook","at"],[/^account-transfers$/,"transfers","at"],[/^cash-close/,"cashClosings","date"],
   [/^staff-attendance/,"attendance","date"],[/^staff-payroll-installments$/,"payrollPayments","at"]
  ];
  for(const [pattern,key,field] of sources)if(pattern.test(id))suite[key]=suite[key].filter(x=>inRange(field==="date"?x.date:fmtDate(x[field])));
 }
 const ctx={shop,sales,suite,
  productById:Object.fromEntries(shop.products.map(x=>[x.id,x])),
  supplierById:Object.fromEntries(suite.suppliers.map(x=>[x.id,x])),
  customerById:Object.fromEntries(suite.customers.map(x=>[x.id,x])),
  staffById:Object.fromEntries(suite.staff.map(x=>[x.id,x]))
 };
 const rows=def.make(ctx);
 if(!Array.isArray(rows)||rows.some(row=>!Array.isArray(row)||row.length!==def.columns.length))throw new Error("Report data mismatch: "+id);
 return {id:def.id,section:def.section,name:def.name,columns:def.columns,rows};
}
