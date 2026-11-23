import {reportWorkbook} from "./document-downloads.mjs";
import {renderInvoiceTemplate,INVOICE_TYPES} from "./invoice-templates.mjs";
const taka=n=>"৳"+(n/100).toFixed(2);
const operations={
 purchase:["Stock purchase (paid)","Owner Admin Manager Accountant"],purchase_return:["Purchase return","Owner Admin Manager Accountant"],return:["Invoice return (restock)","Owner Admin Manager Accountant"],
 customer_due:["Customer credit","Owner Admin Manager Accountant Cashier"],collection:["Collect customer dues","Owner Admin Manager Accountant Cashier"],supplier_credit:["Record supplier dues","Owner Admin Manager Accountant"],supplier_payment:["Pay supplier","Owner Admin Manager Accountant"],
 income:["Income","Owner Admin Manager Accountant"],expense:["Expense","Owner Admin Manager Accountant"],attendance:["Log own attendance","Owner Admin Manager Staff"],salary:["Salary payment","Owner Admin Accountant"]
};
function cents(input){
 const value=String(input??"0");
 if(!/^\d+(\.\d{1,2})?$/.test(value)||Number(value)>10000000)throw Error("Enter a valid amount in taka.");
 return Math.round(Number(value)*100);
}
export function sharedRegister({api,el,action,row,user}){
 let business="",role="",catalog=[],recent=[],cart=[],version=0,timer;
 const status=msg=>el("status").textContent=msg;
 const canSell=()=>["Owner","Admin","Manager","Cashier"].includes(role);
 const key=()=>["oarkie.pending",user(),business].join(".");
 const pending=()=>JSON.parse(localStorage.getItem(key())||"null");
 const moneyFields=()=>Object.fromEntries(["discount","vat","shipping"].map(name=>[name,cents(el("settle").elements[name].value||0)]));
 function drawCart(){
  el("cartLines").replaceChildren();
  for(const line of cart)row("cartLines",line.name+" × "+line.quantity+" · "+taka(line.price*line.quantity),"Remove",()=>{cart=cart.filter(x=>x.id!==line.id);drawCart();});
  try{const c=moneyFields();el("total").textContent=taka(cart.reduce((v,x)=>v+x.price*x.quantity,0)-c.discount+c.vat+c.shipping);}catch{el("total").textContent="—";}
  const waiting=Boolean(pending());el("recover").hidden=!waiting;el("settle").hidden=waiting;el("addLine").hidden=waiting;
 }
 function showReceipt(receipt){
  const area=el("invoicePaper");area.replaceChildren();
  const select=document.createElement("select");select.setAttribute("aria-label","Invoice paper");
  for(const [value,label] of INVOICE_TYPES)select.add(new Option(label,value));
  const paper=document.createElement("div"),button=document.createElement("button");
  function render(){paper.innerHTML=renderInvoiceTemplate({name:receipt.shopName},receipt,{author:receipt.operator},0,select.value);}
  select.onchange=render;button.textContent="Print invoice";button.onclick=()=>window.print();
  select.className=button.className="print-controls";area.append(select,button,paper);render();
 }
 async function refresh(){
  const v=version,b=business;if(!b)return;
  const items=[];for(let start=0;;start+=500){
   const page=await api("pos_items?select=id,sku,name,price,stock&business_id=eq."+b+"&order=id&limit=500&offset="+start);
   if(v!==version)return;items.push(...page);if(page.length<500)break;
  }
  const tickets=await api("pos_tickets?select=serial,receipt&business_id=eq."+b+"&order=serial.desc&limit=30");
  const journal=await api("pos_journal?business_id=eq."+b+"&select=created_at,kind,amount,party,note,quantity&order=created_at.desc&limit=50");
  if(v!==version)return;catalog=items;recent=tickets.map(x=>x.receipt);
  const xf=el("exchange"),previous=xf.elements.invoice.value,rep=xf.elements.replacement.value;
  xf.elements.invoice.replaceChildren(...recent.map(x=>new Option("INV-"+x.serial,x.id)));
  if(recent.some(x=>x.id===previous))xf.elements.invoice.value=previous;
  xf.elements.replacement.replaceChildren(...items.map(x=>new Option(x.name+" · "+taka(x.price),x.id)));
  if(items.some(x=>x.id===rep))xf.elements.replacement.value=rep;
  exchangeLines();
  el("journal").replaceChildren(...journal.map(entry=>{const li=document.createElement("li");li.textContent=[new Date(entry.created_at).toLocaleString(),operations[entry.kind]?.[0],entry.party,entry.kind==="attendance"?"":taka(entry.amount),entry.note].filter(Boolean).join(" · ");return li;}));
  const form=el("operation"),selectedProduct=form.elements.product.value,selectedTicket=form.elements.ticket.value;
  form.elements.product.replaceChildren(...items.map(x=>new Option(x.name+" · "+x.sku,x.id)));
  form.elements.ticket.replaceChildren(...tickets.map(x=>new Option("INV-"+x.serial,x.receipt.id)));
  if(items.some(x=>x.id===selectedProduct))form.elements.product.value=selectedProduct;
  if(tickets.some(x=>x.receipt.id===selectedTicket))form.elements.ticket.value=selectedTicket;
  el("catalogOptions").replaceChildren(...items.map(x=>new Option(x.name+" · "+x.stock+" pcs · "+taka(x.price),x.sku)));
  el("tickets").replaceChildren();for(const x of tickets)row("tickets","INV-"+String(x.serial).padStart(5,"0")+" · "+taka(x.receipt.total),"View invoice",()=>showReceipt(x.receipt));
 }
 function exchangeLines(){
  const f=el("exchange").elements,id=f.returned.value,sale=recent.find(x=>x.id===f.invoice.value);
  f.returned.replaceChildren(...(sale?.lines||[]).map(l=>new Option(l.name,l.id)));
  if(sale?.lines.some(x=>x.id===id))f.returned.value=id;
 }
 el("exchange").elements.invoice.onchange=exchangeLines;
 async function finishExchange(payload){
  const storage=key()+".exchange",b=business;
  try{
   const result=await api("rpc/pos_exchange","POST",payload);localStorage.removeItem(storage);
   if(b===business){el("recoverExchange").hidden=true;showReceipt(result.receipt);status("Exchange recorded. Settlement: "+taka(result.difference));await refresh();}
  }catch(e){if(e.definitive)localStorage.removeItem(storage);if(b===business)el("recoverExchange").hidden=!localStorage.getItem(storage);throw e;}
 }
 el("recoverExchange").onclick=()=>finishExchange(JSON.parse(localStorage.getItem(key()+".exchange"))).catch(e=>status(e.message));
 action("exchange",async data=>{
  const storage=key()+".exchange",saved=JSON.parse(localStorage.getItem(storage)||"null");if(saved){await finishExchange(saved);return;}
  const b=business,sale=recent.find(x=>x.id===data.get("invoice")),line=sale?.lines.find(x=>x.id===data.get("returned")),item=catalog.find(x=>x.id===data.get("replacement"));
  if(!sale||!line||!item||line.id===item.id)throw Error("Choose a different replacement item.");
  const returned=Number(data.get("returnQty")),newQty=Number(data.get("newQty"));
  const previous=await api("pos_journal?select=quantity&business_id=eq."+b+"&ticket=eq."+sale.id+"&product=eq."+line.id+"&kind=eq.return");
  if(b!==business)return;
  const before=previous.reduce((sum,x)=>sum+x.quantity,0),allocated=qty=>sale.subtotal?Math.round(line.price*qty*(sale.total-sale.shipping)/sale.subtotal):0;
  if((before+returned)*1000>line.qty||newQty>item.stock)throw Error("Quantity exceeds remaining invoice or replacement stock.");
  const credit=allocated(before+returned)-allocated(before),difference=item.price*newQty-credit;
  if(!confirm((difference<0?"Refund ":difference>0?"Collect ":"Even exchange: ")+taka(Math.abs(difference))+" via "+data.get("account")+". Confirm settlement and record exchange?"))return;
  const payload={b,event_id:crypto.randomUUID(),original_ticket:sale.id,returned:line.id,return_qty:returned,replacement:item.id,new_qty:newQty,expected_price:item.price,account_name:data.get("account"),expected_difference:difference};
  localStorage.setItem(storage,JSON.stringify(payload));await finishExchange(payload);
 });
 function fields(){
  const f=el("operation"),kind=f.elements.kind.value,stock=["purchase","purchase_return","return"].includes(kind);
  for(const [name,visible] of Object.entries({product:stock,quantity:stock,ticket:kind==="return",party:!["return","attendance"].includes(kind),amount:kind!=="attendance",account:kind!=="attendance"})){
   f.elements[name].disabled=!visible;f.elements[name].closest("label").hidden=!visible;
  }
 }
 el("operation").elements.kind.onchange=fields;
 action("operation",async data=>{
  const b=business,k=data.get("kind");
  const detail={kind:k,party:data.get("party")||"",amount:cents(data.get("amount")||0),account:data.get("account")||"Cash",note:data.get("note"),product:data.get("product")||null,ticket:data.get("ticket")||null,quantity:data.get("quantity")?Number(data.get("quantity")):null};
  const opKey=key()+".operation";
  const previous=JSON.parse(localStorage.getItem(opKey)||"null");
  if(previous&&JSON.stringify(previous.detail)!==JSON.stringify(detail))throw Error("Verify the previous pending entry before submitting a different one.");
  const payload=previous||{b,event_id:crypto.randomUUID(),detail};localStorage.setItem(opKey,JSON.stringify(payload));
  try{await api("rpc/pos_record_event","POST",payload);localStorage.removeItem(opKey);}
  catch(e){if(e.definitive)localStorage.removeItem(opKey);else el("recoverEvent").hidden=false;throw e;}
  if(b===business){status("Entry saved.");await refresh();}
 });
 el("recoverEvent").onclick=async()=>{
  const opKey=key()+".operation",payload=JSON.parse(localStorage.getItem(opKey)||"null");if(!payload)return;
  try{await api("rpc/pos_record_event","POST",payload);localStorage.removeItem(opKey);el("recoverEvent").hidden=true;status("Entry verified.");await refresh();}
  catch(e){if(e.definitive){localStorage.removeItem(opKey);el("recoverEvent").hidden=true;}status(e.message);}
 };
 let summary;
 el("runSummary").onclick=async()=>{
  const v=version,b=business,from=el("summaryFrom").value,to=el("summaryTo").value;
  if(!from||!to||from>to){status("Choose a valid date range.");return;}
  try{
   const start=Date.parse(from+"T00:00:00+06:00"),end=Date.parse(to+"T00:00:00+06:00")+86400000;
   const rows=[];let gross=0,cursor=0;
   for(;;){
    const batch=await api("pos_tickets?business_id=eq."+b+"&serial=gt."+cursor+"&select=serial,receipt&order=serial&limit=500");
    if(v!==version)return;
    for(const {serial,receipt:r} of batch)if(r.created>=start&&r.created<end){
     rows.push([serial,r.customer||"Walk-in",r.method,r.subtotal/100,r.discount/100,r.vat/100,r.shipping/100,r.total/100]);gross+=r.total;
    }
    if(batch.length<500)break;cursor=batch.at(-1).serial;
   }
   summary={columns:["Invoice","Customer","Account","Subtotal BDT","Discount BDT","VAT BDT","Shipping BDT","Total BDT"],rows};
   el("summaryResult").textContent=rows.length+" invoices · total "+taka(gross);el("downloadSummary").hidden=false;
  }catch(e){status(e.message);}
 };
 el("downloadSummary").onclick=()=>{
  if(!summary)return;const url=URL.createObjectURL(reportWorkbook(summary)),a=document.createElement("a");a.href=url;a.download="shared-invoice-report.xlsx";a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
 };
 action("historySearch",async data=>{
  const b=business,v=version,serial=Number(data.get("serial"));
  if(!Number.isSafeInteger(serial)||serial<1)throw Error("Enter the original invoice number.");
  const records=await api("pos_imported_invoices?select=receipt&business_id=eq."+b+"&serial=eq."+serial);
  if(v!==version)return;
  if(!records.length)throw Error("No imported invoice with this number in this business.");
  showReceipt(records[0].receipt);el("invoicePaper").scrollIntoView({block:"start"});
 });
 action("newProduct",async data=>{await api("pos_items","POST",{business_id:business,name:data.get("name").trim(),sku:data.get("sku").trim(),price:cents(data.get("price")),stock:Number(data.get("stock"))});el("newProduct").reset();await refresh();});
 action("addLine",async data=>{
  const search=el("lookup").value.trim().toLowerCase(),product=catalog.find(x=>x.sku.toLowerCase()===search)||catalog.find(x=>x.name.toLowerCase()===search);
  if(!product)throw Error("Choose a product from the shared catalog.");
  const qty=Number(data.get("qty")),line=cart.find(x=>x.id===product.id);
  if(!Number.isInteger(qty)||qty<1||qty+(line?.quantity||0)>product.stock)throw Error("Quantity exceeds available stock.");
  if(line)line.quantity+=qty;else cart.push({...product,quantity:qty});
  el("addLine").reset();drawCart();el("lookup").focus();
 });
 async function submit(payload){
  const v=version,storedKey=key();
  try{
   const receipt=await api("rpc/pos_checkout","POST",payload);localStorage.removeItem(storedKey);
   if(v!==version)return;cart=[];el("settle").reset();drawCart();showReceipt(receipt);
   status("Saved invoice "+receipt.serial+".");await refresh();
  }catch(e){
   // A rejected transaction rolls back. A network failure can follow a successful
   // commit; retain the same ticket and payload for a safe retry in that case.
   if(e.definitive)localStorage.removeItem(storedKey);
   if(v===version){drawCart();status(e.message);}
  }
 }
 action("settle",async data=>{
  if(!cart.length)throw Error("Add a product first.");
  const payload={b:business,ticket:crypto.randomUUID(),cart:cart.map(({id,quantity,price})=>({id,quantity,price})),customer:data.get("customer").trim(),method:data.get("method"),...moneyFields()};
  if(!pending())localStorage.setItem(key(),JSON.stringify(payload));drawCart();await submit(pending());
 });
 el("recover").onclick=async()=>{const saved=pending();if(saved)await submit(saved);};
 el("settle").oninput=drawCart;
 el("reloadShared").onclick=()=>refresh().catch(e=>status(e.message));
 return {
  close(){++version;clearInterval(timer);summary=null;el("summaryResult").textContent="";el("downloadSummary").hidden=true;role=business="";catalog=[];cart=[];el("invoicePaper").replaceChildren();el("shared").hidden=true;el("settle").reset();el("addLine").reset();},
  async open(b,r){business=b;role=r;el("exchange").hidden=!["Owner","Admin","Manager"].includes(role);el("recoverExchange").hidden=!localStorage.getItem(key()+".exchange");el("recoverEvent").hidden=!localStorage.getItem(key()+".operation");el("historySearch").hidden=!["Owner","Admin","Manager","Accountant"].includes(role);el("sharedSummary").hidden=!["Owner","Admin","Manager","Accountant"].includes(role);const day=new Date(Date.now()+21600000).toISOString().slice(0,10);el("summaryFrom").value=el("summaryTo").value=day;el("shared").hidden=false;el("operation").elements.kind.replaceChildren(...Object.entries(operations).filter(([,entry])=>entry[1].split(" ").includes(r)).map(([k,entry])=>new Option(entry[0],k)));fields();el("newProduct").hidden=!["Owner","Admin","Manager"].includes(role);el("sell").hidden=!canSell();drawCart();await refresh();if(b===business)timer=setInterval(()=>{if(!document.hidden)refresh().catch(e=>status(e.message));},15000);}
 };
}
