/**
 * Reference-inspired monochrome receipt and challan templates.
 * Printing never changes stored sales or financial records.
 */
import {amountText,code39Svg,CODE39} from "./business-core.mjs";

export const INVOICE_FORMATS=Object.freeze([
 {id:"invoice",label:"A4 Sales Invoice",paper:"a4",kind:"invoice"},
 {id:"challan",label:"A4 Delivery Challan",paper:"a4",kind:"challan"},
 {id:"thermal58",label:"58mm Thermal Receipt",paper:"58",kind:"thermal"},
 {id:"thermal80",label:"80mm Thermal Receipt",paper:"80",kind:"thermal"},
 {id:"return",label:"A4 Return Memo",paper:"a4",kind:"return"}
]);
export const invoiceEscape=v=>String(v??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const e=invoiceEscape;
const money=v=>amountText(Number.isFinite(v)?v:0);
const qty=n=>Number((Number(n)||0)/1000).toLocaleString("en-BD",{maximumFractionDigits:3});
const qtySum=lines=>(lines||[]).reduce((s,l)=>s+(Number(l.qty)||0),0);
const date=v=>new Date(v).toLocaleDateString("en-GB",{timeZone:"Asia/Dhaka"});
const time=v=>new Date(v).toLocaleTimeString("en-GB",{timeZone:"Asia/Dhaka",hour:"2-digit",minute:"2-digit"});
const fullDate=v=>new Date(v).toLocaleString("en-GB",{timeZone:"Asia/Dhaka",dateStyle:"medium",timeStyle:"short"});
const st=(obj,key,fallback="")=>String(obj?.[key]||fallback).trim().slice(0,160);
const logoSafe=v=>typeof v==="string"&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v)&&v.length<1400000?v:"";
export function invoiceNumber(sale){
 const n=Number(sale?.serial);
 if(!Number.isSafeInteger(n)||n<0)throw new Error("Invalid invoice number.");
 return "INV-"+String(n).padStart(5,"0");
}
const findFormat=id=>INVOICE_FORMATS.find(f=>f.id===id)||INVOICE_FORMATS[0];
function getMeta(shop,sale,settings){
 const paid=Number.isSafeInteger(sale.paid)?sale.paid:sale.total;
 return {
  business:st(shop,"name","Business"),branch:st(settings,"branch"),address:st(settings,"address"),
  phone:st(settings,"phone"),footer:st(settings,"footer","Thank you for your purchase."),
  remarks:st(settings,"remarks"),prepared:st(settings,"preparedBy","ADMIN"),authorized:st(settings,"authorizedBy","AUTHORIZED"),
  cashier:st(sale,"cashier",st(settings,"operator","ADMIN")),customer:st(sale,"customer","Walk-in Customer"),
  customerAddress:st(sale,"customerAddress"),customerPhone:st(sale,"customerPhone"),
  logo:logoSafe(settings.logoDataUrl),number:invoiceNumber(sale),date:date(sale.created),
  time:time(sale.created),method:st(sale,"method","Not recorded"),
  paid,due:Math.max(0,sale.total-paid)
 };
}
const labelValue=(label,value)=>'<div class="print-info-line"><span>'+e(label)+'</span><strong>'+e(value)+'</strong></div>';
const amountRow=(label,value,major=false)=>'<div class="print-total-row'+(major?" major":"")+'"><span>'+e(label)+'</span><strong>'+e(value)+'</strong></div>';
const logo=m=>m.logo?'<img class="print-logo" src="'+e(m.logo)+'" alt="Business logo">':'<div class="print-logo logo-letter">'+e(m.business.charAt(0).toUpperCase())+'</div>';
const barcode=id=>'<div class="print-barcode">'+code39Svg(id)+'</div>';
export function invoiceMarkup(shop,sale,settings={},refund=0,options={}){
 if(!shop||!sale||!Array.isArray(sale.lines))throw new Error("Select a saved POS invoice.");
 const o=typeof options==="string"?{format:options}:options||{};
 const f=findFormat(o.format),m=getMeta(shop,sale,settings);
 const returns=Array.isArray(o.returns)?o.returns.filter(x=>x.saleId===sale.id):[];
 const lines=f.kind==="return"?returns.map(x=>{
   const original=sale.lines.find(l=>l.id===x.productId)||{};
   return {name:x.productName||original.name||"Returned item",sku:original.sku||"",
     unit:original.unit||"each",qty:x.qty,price:original.price||0,amount:x.refund};
 }):sale.lines;
 const returned=Number.isFinite(refund)?Math.max(0,refund):0;
 const paymentRows=Array.isArray(sale.payments)?sale.payments.map(p=>amountRow(p.account,money(p.amount))).join(""):"";
 const quantity=qty(qtySum(lines));
 if(f.kind==="thermal"){
   const rows=lines.map(l=>'<tr><td><strong>'+e(l.name)+'</strong><small>'+e(qty(l.qty))+' × '+e(money(l.price))+'</small></td><td>'+e(qty(l.qty))+'</td><td class="align-right">'+e(money(l.amount))+'</td></tr>').join("");
   return '<article class="invoice-paper print-thermal print-'+f.paper+'" data-format="'+e(f.id)+'">'+
     '<header class="thermal-header">'+logo(m)+'<h2>'+e(m.business)+'</h2>'+
       (m.branch?'<strong>'+e(m.branch)+'</strong>':'')+
       (m.address?'<p>'+e(m.address)+'</p>':'')+
       (m.phone?'<p>Tel: '+e(m.phone)+'</p>':'')+
       '<div class="dashed-rule"></div><h3>SALES RECEIPT</h3><strong class="thermal-number">'+e(m.number)+'</strong></header>'+
     '<div class="thermal-details">'+labelValue("Date",m.date+" "+m.time)+
       labelValue("Cashier",m.cashier)+labelValue("Customer",m.customer)+'</div>'+
     '<table class="print-items thermal-items"><thead><tr><th>ITEM</th><th>QTY</th><th class="align-right">AMOUNT</th></tr></thead><tbody>'+rows+'</tbody></table>'+
     '<div class="thermal-summary">'+amountRow("Subtotal ("+quantity+" items)",money(sale.subtotal??sale.total))+
       (sale.discount?amountRow("Discount","− "+money(sale.discount)):"")+
       (sale.tax?amountRow("VAT",money(sale.tax)):"")+
       (sale.shipping?amountRow("Shipping",money(sale.shipping)):"")+
       amountRow("THIS BILL",money(sale.total),true)+
       '<div class="thermal-payment"><h4>PAYMENT</h4>'+(paymentRows||amountRow(m.method,money(m.paid)))+
       amountRow("Total Paid",money(m.paid))+
       (m.due?amountRow("Due",money(m.due)):"")+
       (sale.method==="Cash"&&Number.isInteger(sale.change)?amountRow("Change",money(sale.change)):"")+'</div>'+
       (returned?amountRow("Refunds recorded later",money(returned)):"")+'</div>'+
     '<footer class="thermal-footer">'+barcode(m.number)+'<strong>'+e(m.number)+'</strong>'+
       '<p>'+e(m.footer)+'</p><small>Printed '+e(fullDate(Date.now()))+'</small></footer></article>';
 }
 const challan=f.kind==="challan",returnDoc=f.kind==="return";
 const title=challan?"DELIVERY CHALLAN":returnDoc?"RETURN MEMO":"INVOICE";
 const productHeaders='<tr><th>#</th><th>PRODUCT DESCRIPTION</th><th>QTY</th>'+
    (challan?"":"<th>PRICE</th><th class=\"align-right\">AMOUNT</th>")+'</tr>';
 const productRows=lines.map((l,i)=>'<tr><td class="item-serial">'+(i+1)+'</td><td><strong>'+e(l.name)+'</strong>'+
    (l.sku?'<small>SKU: '+e(l.sku)+'</small>':"")+'</td>'+
    '<td>'+e(qty(l.qty))+' '+e(l.unit==="each"?"Pcs":(l.unit||"Unit"))+'</td>'+
    (challan?"":'<td>'+e(money(l.price))+'</td><td class="align-right">'+e(money(l.amount))+'</td>')+'</tr>').join("");
 const metaDetails=challan?labelValue("Date",m.date)+labelValue("Total Items",String(lines.length))+labelValue("Total Qty",quantity):
    labelValue("Date",m.date)+labelValue("Time",m.time)+labelValue("Created By",m.cashier)+labelValue("Sale Status",st(sale,"status","CONFIRMED"));
 const totals=returnDoc?amountRow("Returned items",String(lines.length))+amountRow("Refund recorded",money(returned),true)+amountRow("Original invoice",m.number):
    challan?amountRow("Total Item(s)",String(lines.length))+amountRow("Total Quantity",quantity,true):
    amountRow("Subtotal",money(sale.subtotal??sale.total))+
    (sale.discount?amountRow("Discount","− "+money(sale.discount)):"")+
    (sale.tax?amountRow("VAT",money(sale.tax)):"")+
    (sale.shipping?amountRow("Shipping",money(sale.shipping)):"")+
    amountRow("THIS BILL",money(sale.total),true)+paymentRows+
    amountRow(returnDoc?"Refund recorded":"Paid",money(returnDoc?returned:m.paid))+
    (sale.method==="Cash"&&sale.change?amountRow("Change",money(sale.change)):"")+
    amountRow("Due",money(m.due));
 const notes=challan?'<p class="delivery-note">Goods received in satisfactory condition.</p>':
    '<div class="print-notes"><h4>REMARKS & NOTES</h4><p>'+e(m.remarks||"—")+'</p>'+
    '<small>Payment: '+e(m.method)+' · Total Qty: '+e(quantity)+'</small></div>';
 const signatures=challan?
    [["RECEIVED BY","RECEIVED BY"],[m.prepared,"DELIVERED BY"],[m.authorized,"AUTHORIZED"]]:
    [["CUSTOMER","CUSTOMER"],[m.prepared,"PREPARED BY"],[m.authorized,"AUTHORIZED"]];
 return '<article class="invoice-paper print-a4 print-a4-'+e(f.kind)+'" data-format="'+e(f.id)+'">'+
   '<header class="print-head"><div class="print-brand">'+logo(m)+'</div><div class="print-business">'+
     '<h1>'+e(title)+'</h1><h2>'+e(m.business)+(m.branch?' ('+e(m.branch)+')':"")+'</h2>'+
     (m.address?'<p>'+e(m.address)+'</p>':"")+
     (m.phone?'<p>Tel: '+e(m.phone)+'</p>':"")+'</div></header>'+
   '<div class="print-top-rule"></div>'+
   '<section class="print-meta"><div class="print-meta-cell"><h3>'+e(challan?"DELIVER TO":"BILL TO")+'</h3>'+
     '<strong>'+e(m.customer)+'</strong>'+
     (m.customerAddress?'<p>'+e(m.customerAddress)+'</p>':"")+
     (m.customerPhone?'<p>'+e(m.customerPhone)+'</p>':"")+'</div>'+
     '<div class="print-meta-cell"><h3>'+e(challan?"CHALLAN DETAILS":"INVOICE DETAILS")+'</h3>'+metaDetails+'</div>'+
     '<div class="print-meta-cell meta-id"><h3>'+e(challan?"CHALLAN NO":"INVOICE NO")+'</h3>'+
       barcode(m.number)+'<strong>'+e(m.number)+'</strong></div></section>'+
   '<table class="print-items"><thead>'+productHeaders+'</thead><tbody>'+productRows+'</tbody></table>'+
   '<section class="print-bottom"><div>'+notes+'</div><div class="print-totals">'+totals+'</div></section>'+
   '<div class="print-signatures">'+signatures.map(x=>'<div class="print-signature"><div></div><strong>'+e(x[0])+'</strong><small>'+e(x[1])+'</small></div>').join("")+'</div>'+
   '<footer class="print-footer">Printed on '+e(fullDate(Date.now()))+' by '+e(m.cashier)+'</footer></article>';
}
export function printInvoice(shop,sale,settings={},refund=0,options={}){
 const opts=typeof options==="string"?{format:options}:options||{};
 const f=findFormat(opts.format);
 const win=window.open("","_blank");
 if(!win)throw new Error("Allow pop-ups to print this invoice.");
 const css="@page{size:"+(f.paper==="a4"?"A4; margin:10mm":f.paper+"mm auto; margin:0")+"}html,body{margin:0;padding:0;background:white}"+
    "@media print{.invoice-paper{box-shadow:none!important;border:0!important;margin:0!important}.print-a4{width:100%!important;min-height:270mm!important;padding:9mm!important}.print-thermal{width:"+f.paper+"mm!important;max-width:none!important}}";
 const markup=invoiceMarkup(shop,sale,settings,refund,{format:f.id,returns:opts.returns});
 win.document.open();
 win.document.write('<!doctype html><html><head><meta charset="utf-8"><title>'+e(f.label)+' '+e(invoiceNumber(sale))+'</title>'+
    '<link rel="stylesheet" href="/invoice-template.css"><style>'+css+'</style></head><body>'+markup+'</body></html>');
 win.document.close();
 win.focus();
 let scheduled=false;
 const doPrint=()=>{if(scheduled)return;scheduled=true;win.setTimeout(()=>{try{win.print();}catch{}},350);};
 const link=win.document.querySelector('link[rel="stylesheet"]');
 if(link){link.addEventListener("load",doPrint,{once:true});link.addEventListener("error",doPrint,{once:true});}
 win.setTimeout(doPrint,1500);
 return win;
}
function canvasBarcode(c,label,x,y,width,height){
 const letters=("*"+label+"*").split("").map(ch=>CODE39[ch]||"");
 const total=letters.reduce((sum,p)=>sum+p.split("").reduce((n,q)=>n+(q==="w"?3:1),0)+1,0);
 if(!total)return;
 const one=width/total;
 c.fillStyle="#111";let px=x;
 for(const pattern of letters){for(let i=0;i<pattern.length;i++){const w=one*(pattern[i]==="w"?3:1);if(i%2===0)c.fillRect(px,y,w,height);px+=w;}px+=one;}
}
export function drawInvoiceImage(shop,sale,settings={},refund=0,options={}){
 const opts=typeof options==="string"?{format:options}:options||{};
 const f=findFormat(opts.format),m=getMeta(shop,sale,settings),isThermal=f.kind==="thermal";
 const lines=f.kind==="return"?(Array.isArray(opts.returns)?opts.returns.filter(x=>x.saleId===sale.id).map(x=>({...sale.lines.find(l=>l.id===x.productId),name:x.productName,qty:x.qty,amount:x.refund})):[]):sale.lines;
 const W=isThermal?(f.paper==="58"?420:560):1000;
 const H=isThermal?Math.max(m.logo?880:800,(m.logo?620:540)+lines.length*70):Math.max(1200,1080+Math.max(0,lines.length-8)*55);
 const canvas=document.createElement("canvas");canvas.width=W*2;canvas.height=H*2;
 const c=canvas.getContext("2d");if(!c)return Promise.reject(new Error("Canvas export unavailable."));
 c.scale(2,2);c.fillStyle="#fff";c.fillRect(0,0,W,H);
 if(isThermal&&m.logo)c.translate(0,75);
 const pad=isThermal?22:52;
 const write=(v,x,y,size=17,bold=false,align="left",width=W-2*pad,color="#111")=>{
   c.font=(bold?"bold ":"")+size+"px Arial, sans-serif";c.fillStyle=color;c.textAlign=align;
   c.fillText(String(v??""),x,y,width);c.textAlign="left";
 };
 const line=(y,dashed=false)=>{c.strokeStyle="#333";c.lineWidth=dashed?2:1;c.setLineDash(dashed?[8,6]:[]);c.beginPath();c.moveTo(pad,y);c.lineTo(W-pad,y);c.stroke();c.setLineDash([]);};
 let y=60;
 if(isThermal){
   write(m.business,W/2,y,24,true,"center");
   if(m.branch){y+=27;write(m.branch,W/2,y,17,true,"center");}
   if(m.address){y+=24;write(m.address,W/2,y,13,false,"center");}
   if(m.phone){y+=20;write("Tel: "+m.phone,W/2,y,13,false,"center");}
   y+=28;line(y,true);y+=38;write("SALES RECEIPT",W/2,y,22,true,"center");
   y+=34;write(m.number,W/2,y,20,true,"center");y+=39;
   write(m.date+" "+m.time,pad,y,13);write(m.cashier,W-pad,y,13,true,"right");y+=28;line(y,true);
   y+=30;write("ITEM",pad,y,14,true);write("QTY",W*.7,y,14,true);write("AMOUNT",W-pad,y,14,true,"right");y+=16;line(y);
   for(const l of lines){y+=38;write(l.name,pad,y,15,true,"left",W*.48);write(qty(l.qty),W*.70,y,14);write(money(l.amount),W-pad,y,14,true,"right");y+=22;write(qty(l.qty)+" × "+money(l.price),pad,y,12);y+=16;line(y,true);}
   y+=34;write("Subtotal",pad,y,15);write(money(sale.subtotal??sale.total),W-pad,y,15,true,"right");y+=22;line(y);
   y+=37;write("THIS BILL",pad,y,21,true);write(money(sale.total),W-pad,y,21,true,"right");y+=30;line(y,true);
   y+=40;write("PAYMENT",pad,y,18,true);y+=30;write(m.method,pad,y,15);write(money(m.paid),W-pad,y,15,true,"right");
   y+=50;canvasBarcode(c,m.number,pad+24,y,W-2*pad-48,54);y+=80;write(m.footer,W/2,y,13,false,"center");
 }else{
   write(f.kind==="challan"?"DELIVERY CHALLAN":f.kind==="return"?"RETURN MEMO":"INVOICE",W-pad,79,35,true,"right");
   write(m.business,W-pad,118,22,true,"right");if(m.address)write(m.address,W-pad,145,15,false,"right");if(m.phone)write(m.phone,W-pad,168,15,false,"right");
   write(m.business.slice(0,1).toUpperCase(),pad+38,129,68,true);y=211;line(y);y+=32;
   const x1=pad,x2=W*.43,x3=W*.76,xe=W-pad;
   c.strokeStyle="#ccc";c.strokeRect(pad,y-22,W-2*pad,158);
   [x2,x3].forEach(x=>{c.beginPath();c.moveTo(x,y-22);c.lineTo(x,y+136);c.stroke();});
   write(f.kind==="challan"?"DELIVER TO":"BILL TO",x1+13,y,18,true);write(m.customer,x1+13,y+38,16,true);
   write("DETAILS",x2+12,y,18,true);write("Date: "+m.date,x2+12,y+38,14);write("Time: "+m.time,x2+12,y+66,14);write("Cashier: "+m.cashier,x2+12,y+94,13);
   write("INVOICE NO",x3+12,y,16,true);canvasBarcode(c,m.number,x3+12,y+12,xe-x3-22,46);write(m.number,x3+12,y+91,15,true);
   y+=193;c.fillStyle="#111";c.fillRect(pad,y-25,W-2*pad,48);
   write("#",pad+9,y+5,14,true,"left",100,"#fff");write("PRODUCT DESCRIPTION",pad+50,y+5,15,true,"left",400,"#fff");
   write("QTY",W*.65,y+5,15,true,"left",100,"#fff");
   if(f.kind!=="challan"){write("PRICE",W*.79,y+5,15,true,"left",100,"#fff");write("AMOUNT",W-pad-6,y+5,15,true,"right",100,"#fff");}
   for(let i=0;i<lines.length;i++){
     const l=lines[i];y+=60;write(i+1,pad+9,y,15);write(l.name,pad+50,y,16,true,"left",400);if(l.sku)write("SKU: "+l.sku,pad+50,y+18,11);
     write(qty(l.qty),W*.65,y,15);if(f.kind!=="challan"){write(money(l.price),W*.79,y,14);write(money(l.amount),W-pad-6,y,15,true,"right");}
     line(y+29);
   }
   y+=88;
   if(f.kind==="challan"){
     write("Total Items",W*.64,y,17);write(lines.length,W-pad,y,17,true,"right");y+=42;write("Total Quantity",W*.64,y,18,true);write(qty(qtySum(lines)),W-pad,y,18,true,"right");
   }else if(f.kind==="return"){
     write("RETURN MEMO",pad+9,y,16,true);
     write("Original invoice: "+m.number,pad+9,y+28,14);
     write("Returned items",W*.67,y,17);write(lines.length,W-pad,y,17,true,"right");
     y+=45;write("REFUND RECORDED",W*.67,y,19,true);
     write(money(Number.isFinite(refund)?refund:0),W-pad,y,19,true,"right");
   }else{
     write("REMARKS & NOTES",pad+9,y,16,true);write(m.remarks||"—",pad+9,y+28,14);
     write("Subtotal",W*.67,y,17);write(money(sale.subtotal??sale.total),W-pad,y,17,true,"right");
     y+=40;write("THIS BILL",W*.67,y,19,true);write(money(sale.total),W-pad,y,19,true,"right");
     y+=42;write("Paid",W*.67,y,17);write(money(m.paid),W-pad,y,17,true,"right");
     y+=42;write("Due",W*.67,y,17);write(money(m.due),W-pad,y,17,true,"right");
   }
   const yy=Math.max(H-133,y+110);
   ["RECEIVED BY",m.prepared,"AUTHORIZED"].forEach((label,i)=>{
     const block=(W-2*pad)/3;const x=pad+i*block;c.strokeStyle="#222";c.beginPath();c.moveTo(x+8,yy-22);c.lineTo(x+block-8,yy-22);c.stroke();write(label,x+block/2,yy+6,13,true,"center");
   });
   line(H-69);write("Printed "+fullDate(Date.now())+" by "+m.cashier,W/2,H-40,13,false,"center",W-2*pad,"#777");
 }
 return new Promise((resolve,reject)=>{
  const finish=()=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Could not export invoice image.")),"image/png");
  if(!m.logo||typeof Image!=="function"){finish();return;}
  const img=new Image();
  img.onload=()=>{
    try{
      c.save();c.setTransform(2,0,0,2,0,0);
      const rect=isThermal?{x:W/2-39,y:8,w:78,h:68}:{x:pad,y:48,w:120,h:133};
      c.fillStyle="#fff";c.fillRect(rect.x,rect.y,rect.w,rect.h);
      const ratio=Math.min(rect.w/img.naturalWidth,rect.h/img.naturalHeight);
      const w=img.naturalWidth*ratio,h=img.naturalHeight*ratio;
      c.drawImage(img,rect.x+(rect.w-w)/2,rect.y+(rect.h-h)/2,w,h);
      c.restore();finish();
    }catch(error){reject(error);}
  };
  img.onerror=()=>finish();
  img.src=m.logo;
 });
}
