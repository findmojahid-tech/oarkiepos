import test from "node:test";
import assert from "node:assert/strict";
import {
  ensureSuite, blankSuite, cents, milli, qtyText, supplierDue, customerDue, saleRefund,
  returnableQty, summarize, csv, recordPurchase, recordReturn, recordPurchaseReturn, code39Svg, CODE39
} from "../business-core.mjs";

function fixture() {
  const productId = "f3d1b81e-0186-4d41-b3bf-555555555555";
  const supplierId = "b1d1b81e-0186-4d41-b3bf-777777777777";
  const state = {
    shop:{id:"test",name:"Fixture",kind:"retail",revision:0,nextReceipt:2},
    products:[{id:productId,name:"Rice",sku:"R001",unit:"each",price:50000,stock:3000}],
    held:[]
  };
  const suite = blankSuite();
  suite.suppliers.push({id:supplierId,name:"Supplier A",phone:""});
  const sale = {
    id:"a1d1b81e-0186-4d41-b3bf-888888888888",serial:1,
    created:Date.now(),total:100000,subtotal:100000,
    lines:[{id:productId,name:"Rice",unit:"each",qty:2000,price:50000,amount:100000}]
  };
  return {state,suite,sale,productId,supplierId};
}
test("money is stored in integer poisha, quantities in thousandths", () => {
  assert.equal(cents("13.25"),1325);
  assert.equal(milli("2.5","kg"),2500);
  assert.equal(milli("2","each"),2000);
  assert.equal(qtyText(2500),"2.5");
  assert.throws(()=>milli("2.5","each"));
  assert.throws(()=>cents("-2"));
});
test("existing metadata is preserved and missing arrays safely default",()=>{
  const s=ensureSuite({suppliers:[{id:"1"}],catalog:{x:{cost:123}}});
  assert.equal(s.catalog.x.cost,123);
  assert.equal(s.suppliers.length,1);
  assert.deepEqual(s.purchases,[]);
});
test("purchase atomically adds stock and payable, never charges more than paid",()=>{
  const x=fixture();
  const e=recordPurchase(x.state,x.suite,{supplierId:x.supplierId,productId:x.productId,quantity:"4",unitCost:"20",paid:"25",note:"Invoice #2"});
  assert.equal(e.total,8000);
  assert.equal(e.paid,2500);
  assert.equal(x.state.products[0].stock,7000);
  assert.equal(supplierDue(x.suite,x.supplierId),5500);
  assert.equal(x.suite.catalog[x.productId].cost,2000);
});
test("bad purchases don't change product stock",()=>{
  const x=fixture();
  assert.throws(()=>recordPurchase(x.state,x.suite,{supplierId:x.supplierId,productId:x.productId,quantity:"1.5",unitCost:"20",paid:0}));
  assert.equal(x.state.products[0].stock,3000);
});
test("invoice returns cannot be refunded or restocked twice",()=>{
  const x=fixture();
  recordReturn(x.state,x.suite,x.sale,{productId:x.productId,quantity:1,refund:"50",restock:true,reason:"wrong item"});
  assert.equal(x.state.products[0].stock,4000);
  assert.equal(saleRefund(x.suite,x.sale.id),5000);
  assert.equal(returnableQty(x.suite,x.sale,x.productId),1000);
  assert.throws(()=>recordReturn(x.state,x.suite,x.sale,{productId:x.productId,quantity:2,refund:"50",restock:true}));
  assert.equal(x.state.products[0].stock,4000);
});
test("customer dues and CSV formula injection guard",()=>{
  const x=fixture(),id="abc";
  x.suite.customerLedger.push({customerId:id,kind:"due",amount:80000},{customerId:id,kind:"collection",amount:30000});
  assert.equal(customerDue(x.suite,id),50000);
  assert.match(csv([["SKU","Name"],["=1+1","safe"]]),/"'=1\+1"/);
});
test("summary uses receipt values and separate adjustment ledgers",()=>{
  const x=fixture();
  x.suite.returns.push({saleId:x.sale.id,refund:2500});
  x.suite.cashbook.push({kind:"expense",amount:1500});
  x.suite.suppliers[0].id=x.supplierId;
  const v=summarize({...x.state,backOffice:x.suite},[x.sale]);
  assert.equal(v.grossSales,100000);
  assert.equal(v.returns,2500);
  assert.equal(v.expenses,1500);
});

test("supplier purchase return reduces stock and supplier payable safely",()=>{
  const x=fixture();
  const original=recordPurchase(x.state,x.suite,{supplierId:x.supplierId,productId:x.productId,quantity:"4",unitCost:"20",paid:"25"});
  const r=recordPurchaseReturn(x.state,x.suite,original.id,"2","damaged stock");
  assert.equal(r.credit,4000);
  assert.equal(x.state.products[0].stock,5000);
  assert.equal(supplierDue(x.suite,x.supplierId),1500);
  assert.throws(()=>recordPurchaseReturn(x.state,x.suite,original.id,"3","too many"));
  assert.equal(x.state.products[0].stock,5000);
});
test("invoice return cannot refund more than proportional item amount",()=>{
  const x=fixture();
  assert.throws(()=>recordReturn(x.state,x.suite,x.sale,{productId:x.productId,quantity:1,refund:"999",restock:true}),/Refund exceeds/);
  assert.equal(x.state.products[0].stock,3000);
});
test("Code39 patterns are nine elements with three wide and start stop",()=>{
  for(const pattern of Object.values(CODE39)) {
    assert.equal(pattern.length,9);
    assert.equal(pattern.split("w").length-1,3);
  }
  const svg=code39Svg("sku-12");
  assert.match(svg,/<svg/);
  assert.match(svg,/rect/);
  assert.throws(()=>code39Svg("বাংলা"));
});
