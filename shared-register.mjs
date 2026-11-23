import {renderInvoiceTemplate,INVOICE_TYPES} from "./invoice-templates.mjs";
const taka=n=>"৳"+(n/100).toFixed(2);
function cents(input){
 const value=String(input??"0");
 if(!/^\d+(\.\d{1,2})?$/.test(value)||Number(value)>10000000)throw Error("Enter a valid amount in taka.");
 return Math.round(Number(value)*100);
}
export function sharedRegister({api,el,action,row,user}){
 let business="",role="",catalog=[],cart=[],version=0,timer;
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
  if(v!==version)return;catalog=items;
  el("catalogOptions").replaceChildren(...items.map(x=>new Option(x.name+" · "+x.stock+" pcs · "+taka(x.price),x.sku)));
  el("tickets").replaceChildren();for(const x of tickets)row("tickets","INV-"+String(x.serial).padStart(5,"0")+" · "+taka(x.receipt.total),"View invoice",()=>showReceipt(x.receipt));
 }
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
  close(){++version;clearInterval(timer);role=business="";catalog=[];cart=[];el("invoicePaper").replaceChildren();el("shared").hidden=true;el("settle").reset();el("addLine").reset();},
  async open(b,r){business=b;role=r;el("shared").hidden=false;el("newProduct").hidden=!["Owner","Admin","Manager"].includes(role);el("sell").hidden=!canSell();drawCart();await refresh();if(b===business)timer=setInterval(()=>{if(!document.hidden)refresh().catch(e=>status(e.message));},15000);}
 };
}
