import {amountText} from "./business-core.mjs";
const esc = value => String(value??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const displayDate = ms => new Date(ms).toLocaleString("en-BD",{timeZone:"Asia/Dhaka",dateStyle:"medium",timeStyle:"short"});
const initial = x => String(x||"O").trim().slice(0,1).toUpperCase();
export function invoiceMarkup(shop,sale,settings={},refund=0){
 if(!sale||!shop)throw new Error("Receipt not found.");
 const lines=sale.lines.map(l=>'<tr><td><strong>'+esc(l.name)+'</strong>'+(l.sku?'<small>'+esc(l.sku)+'</small>':'')+'</td><td>'+Number(l.qty/1000).toLocaleString("en-BD",{maximumFractionDigits:3})+'</td><td>'+esc(amountText(l.price))+'</td><td class="right">'+esc(amountText(l.amount))+'</td></tr>').join("");
 return '<article class="invoice-paper">'+
  '<div class="invoice-top"><div class="invoice-monogram">'+esc(initial(shop.name))+'</div><div><h2>'+esc(shop.name)+'</h2>'+
   (settings.address?'<p>'+esc(settings.address)+'</p>':'')+(settings.phone?'<p>'+esc(settings.phone)+'</p>':'')+'</div><span class="invoice-paid">RECEIPT</span></div>'+
  '<div class="invoice-meta"><div><small>INVOICE NUMBER</small><strong>PS-'+String(sale.serial).padStart(5,"0")+'</strong></div><div><small>DATE & TIME</small><strong>'+esc(displayDate(sale.created))+'</strong></div><div><small>CUSTOMER</small><strong>'+esc(sale.customer||"Walk-in customer")+'</strong></div><div><small>TYPE</small><strong>'+esc(sale.mode+(sale.table?" · "+sale.table:""))+'</strong></div></div>'+
  '<table class="invoice-lines"><thead><tr><th>ITEM</th><th>QTY</th><th>UNIT PRICE</th><th class="right">AMOUNT</th></tr></thead><tbody>'+lines+'</tbody></table>'+
  '<div class="invoice-summary"><div><span>Subtotal</span><strong>'+esc(amountText(sale.subtotal))+'</strong></div><div><span>Discount</span><strong>− '+esc(amountText(sale.discount))+'</strong></div>'+
   '<div class="invoice-grand"><span>Total paid by '+esc(sale.method)+'</span><strong>'+esc(amountText(sale.total))+'</strong></div>'+
   (sale.method==="Cash"?'<div><span>Cash received</span><strong>'+esc(amountText(sale.tender))+'</strong></div><div><span>Change</span><strong>'+esc(amountText(sale.change))+'</strong></div>':'')+
   (refund?'<div class="invoice-refunds"><span>Later recorded refunds</span><strong>'+esc(amountText(refund))+'</strong></div>':'')+
  '</div><div class="invoice-thanks"><strong>THANK YOU FOR YOUR BUSINESS</strong><p>'+esc(settings.footer||"We appreciate your visit. Please keep this receipt for your records.")+'</p><span>Powered by OarkieOS</span></div></article>';
}
export function drawInvoiceImage(shop,sale,settings={},refund=0){
 return new Promise((resolve,reject)=>{
  if(!sale||!shop){reject(new Error("Receipt not found."));return;}
  const lines=sale.lines;
  const canvas=document.createElement("canvas");
  const scale=2;
  const W=760,H=Math.max(1060,600+lines.length*49+280);
  canvas.width=W*scale;canvas.height=H*scale;
  const c=canvas.getContext("2d");
  if(!c){reject(new Error("Canvas export unavailable."));return;}
  c.scale(scale,scale);
  const pad=48;
  const text=(content,x,y,font,color="#273127")=>{c.fillStyle=color;c.font=font;c.fillText(String(content??""),x,y);};
  const line=(y)=>{c.strokeStyle="#e7ece5";c.lineWidth=1;c.beginPath();c.moveTo(pad,y);c.lineTo(W-pad,y);c.stroke();};
  c.fillStyle="#f3f5f1";c.fillRect(0,0,W,H);
  c.fillStyle="#fff";c.fillRect(20,20,W-40,H-40);
  c.fillStyle="#d3eccd";c.beginPath();c.roundRect(pad,48,62,62,18);c.fill();
  text(initial(shop.name),pad+21,90,"bold 34px sans-serif","#315935");
  text(shop.name,pad+82,80,"bold 27px sans-serif");
  if(settings.address)text(String(settings.address).slice(0,72),pad+82,102,"12px sans-serif","#819080");
  if(settings.phone)text(String(settings.phone).slice(0,50),pad+82,118,"12px sans-serif","#819080");
  text("INVOICE",W-170,85,"bold 20px sans-serif","#598351");
  line(150);
  text("INVOICE NUMBER",pad,185,"bold 10px sans-serif","#859184");
  text("PS-"+String(sale.serial).padStart(5,"0"),pad,213,"bold 17px sans-serif");
  text("DATE & TIME",340,185,"bold 10px sans-serif","#859184");
  text(displayDate(sale.created),340,213,"bold 15px sans-serif");
  text("CUSTOMER",pad,253,"bold 10px sans-serif","#859184");
  text(sale.customer||"Walk-in customer",pad,280,"bold 15px sans-serif");
  text("MODE",340,253,"bold 10px sans-serif","#859184");
  text(sale.mode+(sale.table?" · "+sale.table:""),340,280,"bold 15px sans-serif");
  line(313);
  let y=352;
  c.fillStyle="#f1f7ee";c.fillRect(pad,y-28,W-2*pad,38);
  text("ITEM",pad+12,y-3,"bold 11px sans-serif","#587055");
  text("QTY",420,y-3,"bold 11px sans-serif","#587055");
  text("TOTAL",W-pad-110,y-3,"bold 11px sans-serif","#587055");
  y+=28;
  for(const item of lines){
    const name=String(item.name||"").length>40?String(item.name).slice(0,37)+"…":item.name;
    text(name,pad+12,y,"14px sans-serif");
    text(String(Number(item.qty/1000).toLocaleString("en-BD",{maximumFractionDigits:3})),420,y,"14px sans-serif");
    text(amountText(item.amount),W-pad-115,y,"bold 14px sans-serif");
    y+=49;line(y-20);
  }
  y+=40;
  const totalRow=(label,value,bold=false)=>{text(label,pad+12,y,bold?"bold 18px sans-serif":"14px sans-serif");text(value,W-pad-165,y,bold?"bold 19px sans-serif":"bold 14px sans-serif");y+=39;};
  totalRow("Subtotal",amountText(sale.subtotal));
  totalRow("Discount","- "+amountText(sale.discount));
  line(y-20);y+=12;
  totalRow("TOTAL",amountText(sale.total),true);
  totalRow("Payment method",sale.method);
  if(sale.method==="Cash"){totalRow("Cash received",amountText(sale.tender));totalRow("Change",amountText(sale.change));}
  if(refund){totalRow("Recorded later refunds",amountText(refund));}
  y+=45;line(y);
  text("THANK YOU FOR YOUR BUSINESS",pad+12,y+33,"bold 15px sans-serif","#477341");
  const footer=String(settings.footer||"We appreciate your visit. Please keep this receipt for your records.").slice(0,90);
  text(footer,pad+12,y+57,"11px sans-serif","#90988e");
  text("Powered by OarkieOS",pad+12,y+83,"11px sans-serif","#a3aca1");
  canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Failed to encode invoice image.")),"image/png");
 });
}
export function printInvoice(shop,sale,settings,refund=0){
 const popup=window.open("","_blank");
 if(!popup)throw new Error("Allow pop-ups to print this invoice.");
 const style='@page{size:A4;margin:12mm}body{font:14px Arial,sans-serif;background:#fff;color:#253122;margin:0}.invoice-paper{max-width:760px;margin:auto;padding:24px}.invoice-top{display:flex;align-items:center;gap:16px;border-bottom:1px solid #dce9d7;padding-bottom:20px}.invoice-monogram{width:60px;height:60px;background:#d7ebd0;display:grid;place-items:center;border-radius:12px;font-size:30px;font-weight:bold}.invoice-top h2{margin:0;font-size:23px}.invoice-top p{margin:3px 0;color:#777;font-size:11px}.invoice-paid{margin-left:auto;letter-spacing:2px;font-weight:bold}.invoice-meta{display:grid;grid-template-columns:1fr 1fr;gap:20px;padding:26px 0}.invoice-meta small{display:block;color:#999;font-size:9px}.invoice-meta strong{display:block;margin-top:7px}.invoice-lines{border-collapse:collapse;width:100%}.invoice-lines th{font-size:10px;background:#f4f8f1;text-align:left;padding:12px}.invoice-lines td{padding:12px;border-bottom:1px solid #edf0eb}.invoice-lines small{display:block;color:#999}.right{text-align:right}.invoice-summary{margin-left:auto;width:310px;margin-top:24px}.invoice-summary>div{display:flex;justify-content:space-between;gap:15px;padding:9px 0}.invoice-grand{font-size:18px;border-top:2px solid #293e29;margin-top:10px}.invoice-thanks{text-align:center;margin-top:55px;color:#5a7753}.invoice-thanks p{font-size:12px}.invoice-thanks span{font-size:10px;color:#999}';
 popup.document.open();
 popup.document.write('<!doctype html><html><head><meta charset="utf-8"><title>Invoice '+sale.serial+'</title><style>'+style+'</style></head><body>'+invoiceMarkup(shop,sale,settings,refund)+'</body></html>');
 popup.document.close();popup.focus();
 popup.setTimeout(()=>{try{popup.print()}catch{}},400);
}
