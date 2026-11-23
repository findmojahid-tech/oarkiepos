import {amountText,qtyText,code39Svg} from "./business-core.mjs";
export const INVOICE_TYPES=[["invoice","A4 Invoice"],["challan","Delivery Challan"],["thermal58","58mm Receipt"],["thermal80","80mm Receipt"]];
export const escapeInvoice=x=>String(x??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const e=escapeInvoice,fmt=amountText;
const dt=v=>new Date(v).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Dhaka"});
const identity=(sale,s={})=>(String(s.prefix||"INV").toUpperCase().replace(/[^A-Z0-9-]/g,"").slice(0,8)||"INV")+"-"+String(sale.serial).padStart(5,"0");
const qty=l=>qtyText(l.qty)+" "+({each:"Pcs",kg:"Kg",liter:"L",hour:"Hrs",session:"Sessions"}[l.unit]||l.unit||"Pcs");
const brand=(shop,s)=>'<div class="print-brand">'+
 (s.logoDataUrl&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s.logoDataUrl)&&s.logoDataUrl.length<300000?'<img src="'+e(s.logoDataUrl)+'" alt="Logo">':'<div class="brand-letter">'+e(String(shop.name||"O").slice(0,1))+'</div>')+
 '<div class="brand-details"><h2>'+e(shop.name)+(s.branch?' ('+e(s.branch)+')':'')+'</h2>'+
 (s.address?'<p>'+e(s.address)+'</p>':'')+(s.phone?'<p>Tel: '+e(s.phone)+'</p>':'')+'</div></div>';
const table=(sale,challan)=>'<table class="invoice-items"><thead><tr><th>#</th><th>PRODUCT DESCRIPTION</th><th>QTY</th>'+(challan?'':'<th>PRICE</th><th>AMOUNT</th>')+'</tr></thead><tbody>'+
 sale.lines.map((l,i)=>'<tr><td>'+(i+1)+'</td><td><b>'+e(l.name)+'</b>'+(l.itemDiscount?'<small>Item discount: '+fmt(l.itemDiscount)+'</small>':'')+(l.sku?'<small>SKU: '+e(l.sku)+'</small>':'')+'</td><td>'+e(qty(l))+'</td>'+(challan?'':'<td>'+fmt(l.price)+'</td><td>'+fmt(l.amount)+'</td>')+'</tr>').join("")+'</tbody></table>';
const signatures=s=>'<div class="doc-signatures"><div>RECEIVED BY</div><div><b>'+e(s.author||"CASHIER")+'</b><span>PREPARED / DELIVERED BY</span></div><div><b>'+e(s.authorized||"AUTHORIZED")+'</b><span>AUTHORIZED</span></div></div>';
function a4Header(shop,s,challan){
 const logo=s.logoDataUrl&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s.logoDataUrl)&&s.logoDataUrl.length<300000
  ?'<img class="a4-logo" src="'+e(s.logoDataUrl)+'" alt="Business logo">'
  :'<div class="brand-letter">'+e(String(shop.name||"O").slice(0,1))+'</div>';
 return '<header class="a4-head"><div class="a4-logo-holder">'+logo+'</div><div class="a4-company">'+
 '<h1>'+(challan?'DELIVERY CHALLAN':'INVOICE')+'</h1>'+
 '<h2>'+e(shop.name)+(s.branch?' ('+e(s.branch)+')':'')+'</h2>'+
 (s.address?'<p>'+e(s.address)+'</p>':'')+(s.phone?'<p>Tel: '+e(s.phone)+'</p>':'')+
 '</div></header>';
}
function a4(shop,sale,s,refund,challan){
 const code=identity(sale,s),totalQty=sale.lines.reduce((sum,l)=>sum+l.qty,0),items=sale.lines.length;
 const totalBlock=challan?'<div class="amounts"><div><span>Total item(s)</span><b>'+items+'</b></div><div class="amount-highlight"><strong>Total Quantity</strong><strong>'+e(qtyText(totalQty))+'</strong></div></div>':
 '<div class="totals-body"><div><b>Total Qty:</b> '+e(qtyText(totalQty))+'<p><b>Payment:</b> '+e(sale.method||"Cash")+'</p>'+
 '<div class="notes"><b>REMARKS & NOTES</b><p>'+e(sale.notes||s.notes||"")+'</p></div></div>'+
 '<div class="amounts"><div><span>Subtotal</span><b>'+fmt(sale.subtotal??sale.total)+'</b></div>'+
 (sale.discount?'<div><span>Discount</span><b>−'+fmt(sale.discount)+'</b></div>':'')+
 (sale.vat?'<div><span>VAT</span><b>'+fmt(sale.vat)+'</b></div>':'')+
 (sale.shipping?'<div><span>Shipping</span><b>'+fmt(sale.shipping)+'</b></div>':'')+
 '<div class="amount-highlight"><strong>THIS BILL</strong><strong>'+fmt(sale.total)+'</strong></div>'+
 '<div><span>Paid</span><b>'+fmt(sale.paid??sale.total)+'</b></div><div><span>Due</span><b>'+fmt(Math.max(0,sale.total-(sale.paid??sale.total)))+'</b></div>'+
 (refund?'<div><span>Later refunds</span><b>'+fmt(refund)+'</b></div>':'')+'</div></div>';
 return '<article class="oarkie-print a4-document">'+
 a4Header(shop,s,challan)+
 '<div class="document-details"><div><h3>'+(challan?'DELIVER TO':'BILL TO')+'</h3><b>'+e(sale.customer||"Walk-in Customer")+'</b></div>'+
 '<div><h3>'+(challan?'CHALLAN DETAILS':'INVOICE DETAILS')+'</h3><p>Date: <b>'+e(dt(sale.created))+'</b></p>'+
 (challan?'<p>Total items: <b>'+items+'</b></p><p>Total qty: <b>'+e(qtyText(totalQty))+'</b></p>':
 '<p>Created by: <b>'+e(s.author||"CASHIER")+'</b></p><p>Sale status: <b>CONFIRMED</b></p>')+'</div>'+
 '<div class="document-number"><h3>'+(challan?'CHALLAN':'INVOICE')+' NO</h3>'+
 '<div class="barcode">'+code39Svg(code)+'</div><b>'+e(code)+'</b></div></div>'+
 table(sale,challan)+totalBlock+signatures(s)+
 '<footer class="doc-footer">'+e(s.footer||"Thank you for shopping.")+'<span>Printed '+e(dt(Date.now()))+' by '+e(s.author||"CASHIER")+'</span></footer></article>';
}
function thermal(shop,sale,s,refund,paper){
 const code=identity(sale,s),totalQty=sale.lines.reduce((sum,l)=>sum+l.qty,0);
 return '<article class="oarkie-print thermal-receipt '+paper+'"><div class="thermal-brand">'+brand(shop,s)+'</div>'+
 '<div class="dash"></div><h3>SALES RECEIPT</h3><h2>'+e(code)+'</h2>'+
 '<div class="thermal-facts"><div>Date: <b>'+e(dt(sale.created))+'</b></div><div>Cashier: <b>'+e(s.author||"CASHIER")+'</b></div></div>'+
 '<div class="dash"></div><div class="thermal-customer"><b>CUSTOMER</b><p>'+e(sale.customer||"Walk-in Customer")+'</p></div>'+
 '<div class="thermal-head"><b>ITEM</b><b>QTY</b><b>AMOUNT</b></div>'+
 sale.lines.map(l=>'<div class="thermal-item"><div><b>'+e(l.name)+'</b><b>'+qtyText(l.qty)+'</b><b>'+fmt(l.amount)+'</b></div><small>'+e(qty(l))+' × '+fmt(l.price)+(l.sku?' · '+e(l.sku):'')+'</small></div>').join("")+
 '<div class="dash"></div><div class="thermal-row"><span>Subtotal ('+e(qtyText(totalQty))+' items)</span><b>'+fmt(sale.subtotal??sale.total)+'</b></div>'+
 (sale.discount?'<div class="thermal-row"><span>Discount</span><b>−'+fmt(sale.discount)+'</b></div>':'')+
 (sale.vat?'<div class="thermal-row"><span>VAT</span><b>'+fmt(sale.vat)+'</b></div>':'')+
 (sale.shipping?'<div class="thermal-row"><span>Shipping</span><b>'+fmt(sale.shipping)+'</b></div>':'')+
 '<div class="thermal-grand"><b>THIS BILL</b><b>'+fmt(sale.total)+'</b></div>'+
 '<div class="dash"></div><div class="thermal-payment"><b>PAYMENT</b><div class="thermal-row"><span>'+e(sale.method||"Cash")+'</span><b>'+fmt(sale.paid??sale.total)+'</b></div>'+
 '<div class="thermal-row"><b>Total Paid</b><b>'+fmt(sale.paid??sale.total)+'</b></div>'+
 (refund?'<div class="thermal-row"><span>Later refunds</span><b>'+fmt(refund)+'</b></div>':'')+'</div>'+
 '<div class="barcode">'+code39Svg(code)+'</div><p class="thermal-footer">'+e(s.footer||"Thank you for shopping.")+'<br>Printed '+e(dt(Date.now()))+' by '+e(s.author||"Cashier")+'</p></article>';
}
export function renderInvoiceTemplate(shop,sale,settings={},refund=0,type="invoice"){
 if(!shop||!sale||!Array.isArray(sale.lines)||!sale.lines.length||!Number.isInteger(sale.serial))throw new Error("Choose a valid saved receipt.");
 if(type==="invoice"||type==="challan")return a4(shop,sale,settings,refund,type==="challan");
 if(type==="thermal58"||type==="thermal80")return thermal(shop,sale,settings,refund,type);
 throw new Error("Unknown invoice template.");
}

export function adjustmentSlip(shop,sale,entry,settings={}) {
 if(!entry || entry.saleId!==sale.id) throw new Error("Choose a transaction from this invoice.");
 const exchange=entry.replacementId!=null;
 const signed=exchange?entry.difference:-entry.refund;
 const heading=exchange?"EXCHANGE SLIP":"RETURN INVOICE";
 const row=(kind,name,quantity,value)=>'<tr><td>'+kind+'</td><td>'+e(name)+'</td><td>'+qtyText(quantity)+'</td><td>'+fmt(value)+'</td></tr>';
 return '<article class="oarkie-print a4-document">'+a4Header(shop,settings,false).replace('<h1>INVOICE</h1>','<h1>'+heading+'</h1>')+
 '<div class="document-details"><div><h3>CUSTOMER</h3>'+e(sale.customer||"Walk-in Customer")+'</div><div><h3>TRANSACTION</h3>'+e(dt(entry.at))+'<p>'+e(entry.id)+'</p></div><div><h3>ORIGINAL INVOICE</h3><div class="barcode">'+code39Svg(identity(sale,settings))+'</div>'+e(identity(sale,settings))+'</div></div>'+
 '<table class="invoice-items"><thead><tr><th>Movement</th><th>Product</th><th>Qty</th><th>Value</th></tr></thead><tbody>'+
 row("Returned",entry.productName,exchange?entry.returnQty:entry.qty,exchange?entry.oldValue:entry.refund)+
 (exchange?row("Replacement",entry.replacementName,entry.newQty,entry.newValue):"")+'</tbody></table>'+
 '<div class="amounts"><div><span>'+ (signed<0?"Refunded":signed>0?"Collected":"Even exchange")+'</span><b>'+fmt(Math.abs(signed))+'</b></div><div>Account <b>'+e(entry.account||entry.refundAccount||"Cash")+'</b></div></div>'+
 '<div class="notes"><b>REMARKS</b><p>'+e(entry.note||entry.reason||"")+'</p></div>'+signatures(settings)+
 '<footer class="doc-footer">Printed '+e(dt(Date.now()))+' by '+e(settings.author||"Cashier")+'</footer></article>';
}
