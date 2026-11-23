/* High-resolution, dependency-free PNG export with the same document data and
 * hierarchy as the print templates; physical dimensions remain the print CSS's job. */
import {amountText,qtyText,CODE39} from "./business-core.mjs";
const t=x=>String(x??"");
const money=amountText;
const dt=x=>new Date(x).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Dhaka"});
const prefix=(sale,s)=>((t(s.prefix||"INV").toUpperCase().replace(/[^A-Z0-9-]/g,"").slice(0,8)||"INV")+"-"+String(sale.serial).padStart(5,"0"));
function drawCode39(c,value,x,y,width,height){
 const str="*"+t(value).toUpperCase()+"*",bars=[];
 let unit=0;
 for(const ch of str){
   const pattern=CODE39[ch];
   if(!pattern)return;
   for(let i=0;i<9;i++){
     const w=pattern[i]==="w"?3:1;
     if(i%2===0)bars.push([unit,w]);
     unit+=w;
   }
   unit+=1;
 }
 const barWidth=width/unit;
 c.fillStyle="#111";
 for(const [start,w]of bars)c.fillRect(x+start*barWidth,y,Math.max(.55,w*barWidth),height);
}
export async function renderInvoiceImage(shop,sale,s={},refund=0,type="invoice"){
 if(!shop||!sale||!Array.isArray(sale.lines)||!sale.lines.length)throw new Error("Select a saved receipt.");
 if(!["invoice","challan","thermal58","thermal80"].includes(type))throw new Error("Unknown invoice type.");
 const thermal=type.startsWith("thermal"),challan=type==="challan";
 const W=thermal?(type==="thermal58"?440:560):1120;
 const H=thermal?(1200+sale.lines.length*88):Math.max(1520,1230+sale.lines.length*82);
 const canvas=document.createElement("canvas"),scale=2;
 canvas.width=W*scale;canvas.height=H*scale;
 const c=canvas.getContext("2d");
 if(!c)throw new Error("Invoice PNG cannot be rendered in this browser.");
 c.scale(scale,scale);c.fillStyle="#fff";c.fillRect(0,0,W,H);
 const margin=thermal?30:60,inner=W-margin*2;
 const line=(x1,y1,x2,y2,w=1)=>{c.strokeStyle="#111";c.lineWidth=w;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();};
 const rect=(x,y,w,h,fill="#fff",stroke="#ddd")=>{c.fillStyle=fill;c.fillRect(x,y,w,h);if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.strokeRect(x,y,w,h)}};
 const text=(content,x,y,font="20px Arial",color="#111",align="left")=>{c.font=font;c.textAlign=align;c.textBaseline="alphabetic";c.fillStyle=color;c.fillText(t(content),x,y)};
 const fit=(content,maxW,font="20px Arial")=>{
  c.font=font;let val=t(content);
  if(c.measureText(val).width<=maxW)return val;
  while(val.length>1&&c.measureText(val+"…").width>maxW)val=val.slice(0,-1);
  return val+"…";
 };
 const header=async()=>{
  if(s.logoDataUrl&&/^data:image\/(png|jpeg|webp);base64,/.test(s.logoDataUrl)&&s.logoDataUrl.length<300000){
   try{const img=new Image();img.src=s.logoDataUrl;await img.decode();const x=thermal?W/2-45:margin;const y=thermal?30:58;c.save();c.filter="grayscale(1)";c.drawImage(img,x,y,thermal?90:95,thermal?90:95);c.restore();}catch{}
  }else{
   const x=thermal?W/2-42:margin,y=thermal?30:58;
   rect(x,y,thermal?84:95,thermal?84:95,"#fff","#111");text(t(shop.name).slice(0,1).toUpperCase(),x+42,y+62,"bold 58px Arial","#111","center");
  }
 };
 await header();
 if(thermal){
  let y=158;
  text(fit(shop.name,inner,"bold 28px Arial"),W/2,y,"bold 28px Arial","#111","center");y+=33;
  if(s.branch){text(fit(s.branch,inner,"18px Arial"),W/2,y,"18px Arial","#111","center");y+=27;}
  if(s.address){text(fit(s.address,inner,"16px Arial"),W/2,y,"16px Arial","#555","center");y+=25;}
  if(s.phone){text("Tel: "+fit(s.phone,inner-50,"16px Arial"),W/2,y,"16px Arial","#555","center");y+=29;}
  line(margin,y,W-margin,y,2);y+=40;
  text("SALES RECEIPT",W/2,y,"bold 27px Arial","#111","center");y+=37;
  text(prefix(sale,s),W/2,y,"bold 25px Arial","#111","center");y+=40;
  text("Date:",margin,y,"18px Arial");text(dt(sale.created),W-margin,y,"bold 17px Arial","#111","right");y+=29;
  text("Cashier:",margin,y,"18px Arial");text(fit(s.author||"Cashier",inner/2,"bold 17px Arial"),W-margin,y,"bold 17px Arial","#111","right");y+=23;
  line(margin,y,W-margin,y);y+=41;
  rect(margin,y-27,inner,49,"#fff","#111");
  text("CUSTOMER",margin+12,y+2,"bold 20px Arial");y+=35;
  text(fit(sale.customer||"Walk-in Customer",inner-25),margin+12,y,"19px Arial");y+=48;
  text("ITEM",margin,y,"bold 20px Arial");text("AMOUNT",W-margin,y,"bold 20px Arial","#111","right");y+=13;
  line(margin,y,W-margin,y,3);y+=34;
  for(const l of sale.lines){
   text(fit(l.name,inner*0.68,"bold 21px Arial"),margin,y,"bold 21px Arial");
   text(money(l.amount),W-margin,y,"bold 21px Arial","#111","right");y+=28;
   text(qtyText(l.qty)+" × "+money(l.price),margin,y,"17px Arial","#777");y+=30;line(margin,y,W-margin,y,1);y+=24;
  }
  text("Subtotal",margin,y,"20px Arial");text(money(sale.subtotal??sale.total),W-margin,y,"bold 20px Arial","#111","right");y+=34;
  if(sale.discount){text("Discount",margin,y,"20px Arial");text("−"+money(sale.discount),W-margin,y,"bold 20px Arial","#111","right");y+=30;}
  for(const [label,charge] of [["VAT",sale.vat],["Shipping",sale.shipping]])if(charge){text(label,margin,y,"20px Arial");text(money(charge),W-margin,y,"bold 20px Arial","#111","right");y+=30;}
  line(margin,y,W-margin,y,4);y+=45;
  text("THIS BILL",margin,y,"bold 27px Arial");text(money(sale.total),W-margin,y,"bold 27px Arial","#111","right");y+=36;
  line(margin,y,W-margin,y);y+=46;
  rect(margin,y-25,inner,86,"#fff","#111");
  text("PAYMENT",margin+12,y,"bold 21px Arial");y+=34;
  text(sale.method||"Cash",margin+12,y,"20px Arial");text(money(sale.total),W-margin-12,y,"bold 21px Arial","#111","right");y+=58;
  text("Total Paid",margin,y,"bold 20px Arial");text(money(sale.paid??sale.total),W-margin,y,"bold 21px Arial","#111","right");
  if(refund){y+=38;text("Later refunds",margin,y,"19px Arial");text(money(refund),W-margin,y,"bold 19px Arial","#111","right");}
  drawCode39(c,prefix(sale,s),margin+inner*.12,y+30,inner*.76,40);
  text(fit(s.footer||"Thank you for shopping.",inner,"18px Arial"),W/2,Math.min(H-35,y+100),"18px Arial","#555","center");
 }else{
  text(challan?"DELIVERY CHALLAN":"INVOICE",W-margin,95,"bold 39px Arial","#111","right");
  text(fit(shop.name,inner*0.66,"bold 30px Arial"),W-margin,136,"bold 30px Arial","#111","right");
  if(s.branch)text(fit(s.branch,inner*.6,"22px Arial"),W-margin,168,"22px Arial","#444","right");
  if(s.address)text(fit(s.address,inner*.75,"21px Arial"),W-margin,198,"21px Arial","#666","right");
  if(s.phone)text(fit("Tel: "+s.phone,inner*.65,"20px Arial"),W-margin,226,"20px Arial","#666","right");
  line(margin,257,W-margin,257,4);
  const top=289,boxH=195,xA=margin,xB=margin+inner*.43,xC=margin+inner*.74;
  rect(margin,top,inner,boxH);
  line(xB,top,xB,top+boxH);line(xC,top,xC,top+boxH);
  text(challan?"DELIVER TO":"BILL TO",xA+17,top+37,"bold 20px Arial");
  text(fit(sale.customer||"Walk-in Customer",inner*.4-28,"bold 22px Arial"),xA+17,top+75,"bold 22px Arial");
  text(challan?"CHALLAN DETAILS":"INVOICE DETAILS",xB+17,top+37,"bold 19px Arial");
  text(dt(sale.created),xB+17,top+77,"18px Arial");
  text(challan?"Total items: "+sale.lines.length:"Prepared: "+(s.author||"Cashier"),xB+17,top+117,"17px Arial");
  text(challan?"Total Qty: "+qtyText(sale.lines.reduce((v,l)=>v+l.qty,0)):"Status: CONFIRMED",xB+17,top+149,"17px Arial");
  text(challan?"CHALLAN NO":"INVOICE NO",xC+inner*.13,top+37,"bold 18px Arial","#111","center");
  drawCode39(c,prefix(sale,s),xC+8,top+65,inner*.26-16,48);
  text(prefix(sale,s),xC+inner*.13,top+148,"bold 21px monospace","#111","center");
  let y=522;
  rect(margin,y,inner,44,"#111",null);text("#",margin+13,y+29,"bold 18px Arial","#fff");
  text("PRODUCT DESCRIPTION",margin+57,y+29,"bold 17px Arial","#fff");
  text("QTY",W-margin-(challan?40:280),y+29,"bold 17px Arial","#fff","right");
  if(!challan){text("PRICE",W-margin-156,y+29,"bold 17px Arial","#fff","right");text("AMOUNT",W-margin-8,y+29,"bold 17px Arial","#fff","right");}
  y+=44;
  for(let i=0;i<sale.lines.length;i++){
   const l= sale.lines[i];
   text(String(i+1),margin+13,y+31,"18px Arial");
   text(fit(l.name,challan?inner*.75:inner*.47,"bold 20px Arial"),margin+57,y+29,"bold 20px Arial");
   if(l.sku)text(fit("SKU: "+l.sku,inner*.42,"15px Arial"),margin+57,y+52,"15px Arial","#888");
   text(qtyText(l.qty),W-margin-(challan?35:280),y+31,"18px Arial","#111","right");
   if(!challan){text(money(l.price),W-margin-156,y+31,"18px Arial","#111","right");text(money(l.amount),W-margin-8,y+31,"bold 18px Arial","#111","right");}
   y+=72;line(margin,y,W-margin,y); 
  }
  y+=42;
  const left=margin+inner*.61,right=W-margin;
  if(challan){
   text("Total item(s)",left,y,"21px Arial","#666");text(String(sale.lines.length),right,y,"bold 22px Arial","#111","right");y+=45;
   rect(left-12,y-26,right-left+12,56,"#ececec",null);text("Total Quantity",left,y+9,"bold 22px Arial");text(qtyText(sale.lines.reduce((v,l)=>v+l.qty,0)),right-10,y+9,"bold 23px Arial","#111","right");
  }else{
   text("Total Qty: "+qtyText(sale.lines.reduce((v,l)=>v+l.qty,0)),margin,y,"bold 21px Arial");
   text("Payment: "+(sale.method||"Cash"),margin,y+38,"20px Arial");
   rect(margin,y+57,inner*.52,125,"#fafafa","#ccc");text("REMARKS & NOTES",margin+14,y+87,"bold 18px Arial");
   text(fit(sale.notes||s.notes||"",inner*.48-28,"17px Arial"),margin+14,y+121,"17px Arial","#555");
   text("Subtotal",left,y,"21px Arial","#666");text(money(sale.subtotal??sale.total),right,y,"bold 22px Arial","#111","right");y+=43;
   for(const [label,charge] of [["Discount",-(sale.discount||0)],["VAT",sale.vat],["Shipping",sale.shipping]])if(charge){text(label,left,y,"20px Arial");text(money(charge),right,y,"bold 20px Arial","#111","right");y+=36;}
   rect(left-12,y-24,right-left+12,62,"#ededed",null);text("THIS BILL",left,y+15,"bold 22px Arial");text(money(sale.total),right-10,y+15,"bold 24px Arial","#111","right");y+=78;
   text("Paid",left,y,"20px Arial","#777");text(money(sale.paid??sale.total),right,y,"bold 20px Arial","#111","right");y+=40;
   text("Due",left,y,"20px Arial","#777");text(money(Math.max(0,sale.total-(sale.paid??sale.total))),right,y,"bold 20px Arial","#111","right");
   if(refund){y+=45;text("Later refunded",left,y,"20px Arial");text(money(refund),right,y,"bold 20px Arial","#111","right");}
  }
  const sigY=Math.max(H-210,y+100);
  for(let i=0;i<3;i++){const x=margin+i*(inner/3);line(x,sigY,x+inner/3-27,sigY,2);}
  text("RECEIVED BY",margin+inner/6-15,sigY+34,"18px Arial","#333","center");
  text(s.author||"CASHIER",margin+inner/2-15,sigY+28,"bold 18px Arial","#111","center");
  text(challan?"DELIVERED BY":"PREPARED BY",margin+inner/2-15,sigY+55,"16px Arial","#333","center");
  text(s.authorized||"AUTHORIZED",W-margin-inner/6-15,sigY+32,"18px Arial","#333","center");
  line(margin,H-92,W-margin,H-92);
  text(fit(s.footer||"Thank you for shopping.",inner,"17px Arial"),W/2,H-57,"17px Arial","#777","center");
 }
 return await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("PNG encoding failed.")),"image/png"));
}
