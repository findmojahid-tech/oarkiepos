/**
 * Offline-first advanced checkout uses the same POS IndexedDB records.
 * Tax, shipping, item/invoice discounts, split payments and customer credit are
 * committed together with stock changes in a single readwrite transaction.
 */
import {openDb,ensureSuite,cents,milli,makeId,ACCOUNTS} from "./business-core.mjs";
const safeName=value=>String(value??"").trim().slice(0,120);
export function calculateAdvancedSale(state,details) {
 if(!state||!Array.isArray(state.products))throw new Error("Business catalog missing.");
 const items=Array.isArray(details.items)?details.items:[];
 if(!items.length||items.length>80)throw new Error("Add between 1 and 80 items.");
 const s=ensureSuite(state.backOffice),seen=new Set();
 const lines=items.map(item=>{
  if(seen.has(item.productId))throw new Error("Duplicate product line. Edit the quantity instead.");
  seen.add(item.productId);
  const product=state.products.find(x=>x.id===item.productId);
  if(!product)throw new Error("Product was deleted. Refresh checkout.");
  const q=milli(item.quantity,product.unit);
  if(product.stock!==null&&product.stock<q)throw new Error(product.name+" has insufficient stock.");
  const tier=item.tier==="wholesale"?"wholesalePrice":"retailPrice";
  const price=s.catalog[product.id]?.[tier]??product.price;
  if(!Number.isSafeInteger(price)||price<0)throw new Error("Invalid product selling price.");
  const gross=Math.round(q*price/1000);
  const discount=cents(item.discount||0);
  if(discount>gross)throw new Error("Line discount is greater than item value.");
  return {id:product.id,name:product.name,sku:product.sku||"",unit:product.unit,qty:q,
    price,discount,amount:gross-discount};
 });
 const subtotal=lines.reduce((a,x)=>a+x.amount,0);
 const discount=cents(details.discount||0);
 if(discount>subtotal)throw new Error("Invoice discount exceeds subtotal.");
 const taxable=subtotal-discount;
 const vatRate=Number(details.vatRate||0);
 if(!Number.isFinite(vatRate)||vatRate<0||vatRate>100)throw new Error("VAT rate must be 0–100%.");
 const tax=Math.round(taxable*vatRate/100);
 const shipping=cents(details.shipping||0);
 const total=taxable+tax+shipping;
 if(total>1000000000000)throw new Error("Invoice amount is too large.");
 const paymentInputs=details.payments&&typeof details.payments==="object"?details.payments:{};
 const payments=ACCOUNTS.map(account=>({account,amount:cents(paymentInputs[account]||0)})).filter(x=>x.amount>0);
 const paid=payments.reduce((sum,p)=>sum+p.amount,0);
 if(paid>total)throw new Error("Payments exceed the amount due.");
 const cashApplied=payments.find(p=>p.account==="Cash")?.amount||0;
 const cashTendered=details.cashTendered===undefined||details.cashTendered===""?cashApplied:cents(details.cashTendered);
 if(cashTendered<cashApplied)throw new Error("Cash tendered is less than the applied cash payment.");
 if(!cashApplied&&cashTendered)throw new Error("Enter a cash payment before recording cash change.");
 const change=cashTendered-cashApplied;
 const due=total-paid;
 const customer=details.customerId?s.customers.find(x=>x.id===details.customerId):null;
 if(details.customerId&&!customer)throw new Error("Customer record missing.");
 if(due>0&&!customer)throw new Error("Credit sales need a registered customer.");
 if(customer&&customer.name.length>80)throw new Error("Customer name exceeds the legacy receipt limit (80 characters).");
 const cashierId=String(details.cashierId||"");
 const employee=cashierId?s.staff.find(x=>x.id===cashierId&&x.active):null;
 if(cashierId&&!employee)throw new Error("Selected staff record is inactive or missing.");
 return {lines,subtotal,discount,tax,shipping,vatRate,total,paid,due,payments,
   customer:customer?.name||"Walk-in Customer",customerId:customer?.id||null,
   cashier:employee?.name||"Owner",cashierId:employee?.id||null,
   cashTendered,change,method:payments.length===0?"Due":payments.length===1?payments[0].account:"Split"};
}
export async function recordAdvancedSale(shopId,details){
 const db=await openDb();
 const requestId=String(details.requestId||makeId());
 if(!/^[a-zA-Z0-9_-]{12,80}$/.test(requestId))throw new Error("Invalid checkout request ID.");
 return new Promise((resolve,reject)=>{
  let fail,finishedSale;
  const tx=db.transaction(["stores","sales"],"readwrite");
  const stores=tx.objectStore("stores"),saleStore=tx.objectStore("sales");
  const req=stores.get(shopId);
  req.onsuccess=()=>{
   try{
    const st=req.result;
    if(!st)throw new Error("Business missing; reopen POS.");
    st.backOffice=ensureSuite(st.backOffice);
    const seen=st.backOffice.posOperations||[];
    if(seen.includes(requestId))throw new Error("This sale was already saved. Reopen Orders to view the invoice.");
    const result=calculateAdvancedSale(st,details);
    if(!Number.isSafeInteger(st.shop.nextReceipt)||st.shop.nextReceipt<1)throw new Error("Invalid next receipt number.");
    for(const item of result.lines){
      const product=st.products.find(x=>x.id===item.id);
      if(product.stock!==null)product.stock-=item.qty;
    }
    const serial=st.shop.nextReceipt,at=Date.now();
    const sale={
      shop:shopId,id:makeId(),serial,created:at,shopName:st.shop.name,mode:"Counter",table:"",
      source:"Advanced Checkout",customer:result.customer,customerId:result.customerId,
      cashier:result.cashier,cashierId:result.cashierId,
      subtotal:result.subtotal,discount:result.discount,tax:result.tax,vatRate:result.vatRate,
      shipping:result.shipping,total:result.total,paid:result.paid,due:result.due,
      method:result.method,payments:result.payments,
      tender:result.cashTendered,change:result.change,lines:result.lines,requestId
    };
    if(result.due>0){
      st.backOffice.customerLedger.unshift({id:makeId(),at,
        customerId:result.customerId,kind:"due",amount:result.due,
        note:"Invoice "+serial+" · Advanced checkout",saleId:sale.id});
    }
    seen.push(requestId);
    st.backOffice.posOperations=seen.slice(-2500);
    st.shop.nextReceipt+=1;
    st.shop.revision+=1;
    stores.put(st);
    saleStore.add(sale);
    finishedSale=sale;
   }catch(err){fail=err;try{tx.abort();}catch{}}
  };
  req.onerror=()=>{fail=req.error;};
  tx.oncomplete=()=>resolve(finishedSale);
  tx.onabort=()=>reject(fail||tx.error||new Error("Checkout was cancelled."));
  tx.onerror=()=>{if(!fail)fail=tx.error;};
 });
}
