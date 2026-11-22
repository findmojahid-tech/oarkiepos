import test from "node:test";
import assert from "node:assert/strict";
import {
  ensureSuite, blankSuite, cents, milli, qtyText, supplierDue, customerDue, saleRefund,
  returnableQty, summarize, csv, recordPurchase, recordReturn, recordPurchaseReturn, code39Svg, CODE39,
  recordStaff, checkStaffIn, checkStaffOut, recordPayroll, recordTransfer, accountMovement, recordExchange,
  createOnlineOrder, updateOnlineOrder, recordCodSettlement, remainingCod,
  payrollOutstanding, recordPayrollPayment, cashMovementsForDay, recordCashClose, dayKey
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

test("staff attendance cannot have double check-ins",()=>{
  const s=blankSuite();
  const e=recordStaff(s,{name:"Ayesha Ahmed",role:"Cashier",salary:"18000",phone:"01800000000"});
  const a=checkStaffIn(s,e.id,"2026-11-22",1000);
  assert.equal(a.checkOut,null);
  assert.throws(()=>checkStaffIn(s,e.id,"2026-11-22",1001),/already/);
  assert.throws(()=>checkStaffOut(s,e.id,"2026-11-22",999),/earlier/);
  checkStaffOut(s,e.id,"2026-11-22",9000000);
  assert.equal(s.attendance.length,1);
  assert.throws(()=>checkStaffOut(s,e.id,"2026-11-22",9500000));
});
test("monthly payroll is unique per employee, posts actual paid amount once",()=>{
  const s=blankSuite(),e=recordStaff(s,{name:"Rahim Uddin",role:"Manager",salary:15000});
  const p=recordPayroll(s,{staffId:e.id,month:"2026-11",bonus:1000,deduction:500,paid:10000,account:"Bank"});
  assert.equal(p.payable,1550000);
  assert.equal(p.paid,1000000);
  assert.equal(s.cashbook.length,1);
  assert.equal(s.cashbook[0].amount,1000000);
  assert.equal(s.cashbook[0].sourceId,p.id);
  assert.throws(()=>recordPayroll(s,{staffId:e.id,month:"2026-11",paid:1000}),/already/);
  assert.equal(s.cashbook.length,1);
});
test("account transfers preserve combined recorded balances",()=>{
  const s=blankSuite();s.accountOpening.Cash=50000;s.accountOpening.Bank=30000;
  recordTransfer(s,{from:"Cash",to:"Bank",amount:100, note:"Till deposit"});
  const cash=accountMovement(s,[],"Cash"),bank=accountMovement(s,[],"Bank");
  assert.equal(cash.recorded,40000);
  assert.equal(bank.recorded,40000);
  assert.equal(cash.recorded+bank.recorded,80000);
  assert.throws(()=>recordTransfer(s,{from:"Bank",to:"Bank",amount:50}),/different/);
});
test("legacy saved suite is safely upgraded with new staff and account arrays",()=>{
  const old=ensureSuite({purchases:[{id:"a"}],catalog:{prod:{cost:500}}});
  assert.equal(old.purchases.length,1);
  assert.equal(old.catalog.prod.cost,500);
  assert.deepEqual(old.staff,[]);
  assert.deepEqual(old.transfers,[]);
  assert.deepEqual(old.accountOpening,{});
});

test("manual e-commerce order reserves stock and cancelling restores it exactly once",()=>{
  const x=fixture();
  const order=createOnlineOrder(x.state,x.suite,{channel:"Facebook",productId:x.productId,quantity:1,unitPrice:"500",customer:"Jahan Ara",phone:"01710000000",address:"Chattogram City",payment:"COD",shipping:60,discount:10});
  assert.equal(order.total,55000);
  assert.equal(x.state.products[0].stock,2000);
  updateOnlineOrder(x.state,x.suite,order.id,"Cancelled");
  assert.equal(x.state.products[0].stock,3000);
  assert.equal(remainingCod(x.suite,order.id),0);
  assert.throws(()=>updateOnlineOrder(x.state,x.suite,order.id,"Cancelled"));
  assert.equal(x.state.products[0].stock,3000);
});
test("delivered COD cannot be paid out twice and fees reduce recorded account balance",()=>{
  const x=fixture();
  const order=createOnlineOrder(x.state,x.suite,{channel:"Website",productId:x.productId,quantity:1,unitPrice:500,customer:"Jahan Ara",phone:"01710000000",address:"Dhaka City",payment:"COD",shipping:60});
  updateOnlineOrder(x.state,x.suite,order.id,"Confirmed");
  updateOnlineOrder(x.state,x.suite,order.id,"Packed");
  assert.throws(()=>updateOnlineOrder(x.state,x.suite,order.id,"Shipped"),/courier/);
  updateOnlineOrder(x.state,x.suite,order.id,"Shipped","Pathao","TEST-ABC-123");
  updateOnlineOrder(x.state,x.suite,order.id,"Delivered");
  assert.equal(remainingCod(x.suite,order.id),56000);
  const settlement=recordCodSettlement(x.suite,order.id,{gross:560,fee:50,account:"Bank",reference:"Bank confirmed"});
  assert.equal(settlement.net,51000);
  assert.equal(remainingCod(x.suite,order.id),0);
  assert.equal(accountMovement(x.suite,[],"Bank").recorded,51000);
  assert.throws(()=>recordCodSettlement(x.suite,order.id,{gross:50}),/exceeds/);
});
test("RTO damages do not add stock and prepaid orders cannot cancel with funds",()=>{
  const x=fixture();
  const prepaid=createOnlineOrder(x.state,x.suite,{channel:"WhatsApp",productId:x.productId,quantity:1,customer:"Jahan Ara",phone:"01710000000",address:"Dhaka City",payment:"Prepaid",paid:500,unitPrice:500,account:"bKash"});
  assert.throws(()=>updateOnlineOrder(x.state,x.suite,prepaid.id,"Cancelled"),/Refund prepaid/);
  assert.equal(accountMovement(x.suite,[],"bKash").recorded,50000);
  const rto=createOnlineOrder(x.state,x.suite,{channel:"Facebook",productId:x.productId,quantity:1,customer:"Someone Else",phone:"01720000000",address:"Sylhet City",payment:"COD",unitPrice:500});
  updateOnlineOrder(x.state,x.suite,rto.id,"Confirmed");
  updateOnlineOrder(x.state,x.suite,rto.id,"Packed");
  updateOnlineOrder(x.state,x.suite,rto.id,"Shipped","Steadfast","RTO1234");
  updateOnlineOrder(x.state,x.suite,rto.id,"RTO","Not assigned","",false);
  assert.equal(rto.rtoDisposition,"Damaged");
  assert.equal(x.state.products[0].stock,1000);
  assert.equal(remainingCod(x.suite,rto.id),0);
});

test("payroll installment payments update outstanding and cashbook exactly once",()=>{
 const st=blankSuite(),employee=recordStaff(st,{name:"Kamal Hasan",role:"Cashier",salary:20000});
 const payroll=recordPayroll(st,{staffId:employee.id,month:"2026-11",bonus:1000,deduction:500,paid:4000,account:"Cash"});
 assert.equal(payrollOutstanding(st,payroll.id),1650000);
 const one=recordPayrollPayment(st,payroll.id,{amount:10000,account:"Bank",reference:"bank receipt"});
 assert.equal(one.amount,1000000);
 assert.equal(payrollOutstanding(st,payroll.id),650000);
 const two=recordPayrollPayment(st,payroll.id,{amount:6500,account:"bKash"});
 assert.equal(payrollOutstanding(st,payroll.id),0);
 assert.equal(st.payrollPayments.length,2);
 assert.equal(st.cashbook.filter(x=>x.category==="Payroll").length,3);
 assert.equal(accountMovement(st,[],"Bank").recorded,-1000000);
 assert.equal(accountMovement(st,[],"bKash").recorded,-650000);
 assert.throws(()=>recordPayrollPayment(st,payroll.id,{amount:1}),/exceeds/);
 assert.equal(st.cashbook.filter(x=>x.category==="Payroll").length,3);
});
test("salary payment fails before creating any financial transaction",()=>{
 const st=blankSuite(),employee=recordStaff(st,{name:"Sarah Ahmed",role:"Manager",salary:10000});
 const payroll=recordPayroll(st,{staffId:employee.id,month:"2026-10",paid:0,account:"Cash"});
 assert.throws(()=>recordPayrollPayment(st,payroll.id,{amount:15000}),/exceeds/);
 assert.throws(()=>recordPayrollPayment(st,payroll.id,{amount:10,account:"Invalid"}),/Invalid/);
 assert.equal(st.payrollPayments.length,0);
 assert.equal(st.cashbook.length,0);
});

test("daily cash reconciliation uses only recorded cash movements and prevents duplicate closes",()=>{
 const s=blankSuite(),now=Date.now(),date=dayKey(now);
 const sale={id:"sale-1",created:now,total:50000,method:"Cash"};
 s.cashbook.push({id:"expense-1",at:now,kind:"expense",account:"Cash",amount:5000});
 s.cashbook.push({id:"income-1",at:now,kind:"income",account:"Cash",amount:1000});
 s.returns.push({id:"return-1",at:now,refund:2500,refundAccount:"Cash"});
 s.customerLedger.push({id:"due-1",at:now,kind:"collection",account:"Cash",amount:3000});
 s.supplierPayments.push({id:"supplier-1",at:now,method:"Cash",amount:10000});
 s.transfers.push({id:"transfer-1",at:now,from:"Cash",to:"Bank",amount:4000});
 s.cashbook.push({id:"bank-expense",at:now,kind:"expense",account:"Bank",amount:90000});
 const movements=cashMovementsForDay(s,[sale],date);
 assert.equal(movements.net,32500);
 const closing=recordCashClose(s,[sale],{date,opening:100,counted:400,note:"Checked drawer"});
 assert.equal(closing.expected,42500);
 assert.equal(closing.counted,40000);
 assert.equal(closing.variance,-2500);
 assert.equal(s.cashClosings.length,1);
 assert.throws(()=>recordCashClose(s,[sale],{date,opening:100,counted:425}),/already/);
 assert.equal(s.cashClosings.length,1);
});
test("cash closing rejects invalid calendar dates and negative cash",()=>{
 const s=blankSuite();
 assert.throws(()=>recordCashClose(s,[],{date:"2026-02-31",opening:100,counted:100}),/Invalid/);
 assert.throws(()=>recordCashClose(s,[],{date:dayKey(Date.now()),opening:-100,counted:100}),/valid amount/);
 assert.equal(s.cashClosings.length,0);
});

test("invoice-linked exchange preserves original receipt, updates both stocks and posts positive price difference",()=>{
 const x=fixture();
 const id="66666666-6666-4666-8666-666666666666";
 x.state.products.push({id,name:"New Design",sku:"NEW01",unit:"each",price:100000,stock:3000});
 const exchange=recordExchange(x.state,x.suite,x.sale,{
  oldProductId:x.productId,oldQuantity:1,newProductId:id,newQuantity:1,restock:true,
  account:"Cash",reason:"Customer preferred new design"
 });
 assert.equal(exchange.oldCredit,50000);
 assert.equal(exchange.newCharge,100000);
 assert.equal(exchange.balance,50000);
 assert.equal(x.state.products[0].stock,4000);
 assert.equal(x.state.products[1].stock,2000);
 assert.equal(x.suite.exchanges.length,1);
 assert.equal(returnableQty(x.suite,x.sale,x.productId),1000);
 assert.equal(accountMovement(x.suite,[],"Cash").exchangeNet,50000);
 assert.equal(saleRefund(x.suite,x.sale.id),0,"Exchange credit is not a cash refund");
 assert.throws(()=>recordExchange(x.state,x.suite,x.sale,{oldProductId:x.productId,oldQuantity:2,newProductId:id,newQuantity:1}),/already returned or exchanged/);
 assert.equal(x.state.products[1].stock,2000);
});
test("exchanges can refund price difference and prevent oversold replacement",()=>{
 const x=fixture();
 const id="77777777-7777-4777-8777-777777777777";
 x.state.products.push({id,name:"Cheaper Replacement",sku:"CHEAP",unit:"each",price:10000,stock:1000});
 const one=recordExchange(x.state,x.suite,x.sale,{oldProductId:x.productId,oldQuantity:1,newProductId:id,newQuantity:1,restock:false,account:"Bank"});
 assert.equal(one.balance,-40000);
 assert.equal(x.state.products[0].stock,3000,"Damaged original stock not restored");
 assert.equal(x.state.products[1].stock,0);
 assert.equal(accountMovement(x.suite,[],"Bank").exchangeNet,-40000);
 assert.throws(()=>recordExchange(x.state,x.suite,x.sale,{oldProductId:x.productId,oldQuantity:1,newProductId:id,newQuantity:1}),/out of stock/);
 assert.equal(x.suite.exchanges.length,1);
});
test("old-item return quantity must not overlap exchange quantities",()=>{
 const x=fixture();
 const id="88888888-8888-4888-8888-888888888888";
 x.state.products.push({id,name:"Replacement",sku:"R",unit:"each",price:50000,stock:2000});
 recordReturn(x.state,x.suite,x.sale,{productId:x.productId,quantity:1,refund:50,restock:true});
 assert.throws(()=>recordExchange(x.state,x.suite,x.sale,{oldProductId:x.productId,oldQuantity:2,newProductId:id,newQuantity:1}),/already returned or exchanged/);
 assert.equal(returnableQty(x.suite,x.sale,x.productId),1000);
});
