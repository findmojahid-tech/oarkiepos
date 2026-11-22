import test from "node:test";
import assert from "node:assert/strict";
import {calculateAdvancedSale} from "../advanced-sale.mjs";
function fixture(){
 const productId="33333333-3333-4333-8333-333333333333";
 return {productId,shop:{
  shop:{id:"biz",name:"Black & White Shop",revision:1,nextReceipt:9},
  products:[{id:productId,name:"Rice Bag",sku:"RICE-10",unit:"each",price:10000,stock:15000}],
  backOffice:{
   catalog:{[productId]:{retailPrice:10000,wholesalePrice:8000}},
   customers:[{id:"customer-1",name:"Kamal Uddin"}],
   staff:[{id:"cashier-1",name:"Sara",active:true}]
  }
 }};
}
test("wholesale, VAT, item discount, invoice discount and shipping compute exactly in poisha",()=>{
 const {productId,shop}=fixture();
 const x=calculateAdvancedSale(shop,{
  items:[{productId,quantity:3,tier:"wholesale",discount:10}],
  discount:5,vatRate:10,shipping:20,
  payments:{Cash:100, Bank:100},customerId:"customer-1",cashierId:"cashier-1"
 });
 // 3*80=240; item discount 10 => 230; invoice discount 5 => 225; VAT 22.5; shipping 20 => 267.5.
 assert.equal(x.subtotal,23000);assert.equal(x.discount,500);assert.equal(x.tax,2250);
 assert.equal(x.shipping,2000);assert.equal(x.total,26750);
 assert.equal(x.paid,20000);assert.equal(x.due,6750);
 assert.equal(x.method,"Split");assert.equal(x.cashier,"Sara");
 assert.equal(x.lines[0].amount,23000);
});
test("full payment no customer and duplicate product guard",()=>{
 const {productId,shop}=fixture();
 const full=calculateAdvancedSale(shop,{items:[{productId,quantity:1,tier:"retail"}],payments:{Cash:100}});
 assert.equal(full.due,0);assert.equal(full.method,"Cash");
 assert.throws(()=>calculateAdvancedSale(shop,{items:[{productId,quantity:1}],payments:{Cash:10}}),/registered customer/);
 assert.throws(()=>calculateAdvancedSale(shop,{items:[{productId,quantity:1},{productId,quantity:1}],payments:{Cash:200}}),/Duplicate/);
});
test("checkout rejects VAT out of range, overpayment, over-discount and insufficient stock",()=>{
 const {productId,shop}=fixture();
 const make=changes=>({items:[{productId,quantity:1}],payments:{Cash:100},...changes});
 assert.throws(()=>calculateAdvancedSale(shop,make({vatRate:101})),/VAT rate/);
 assert.throws(()=>calculateAdvancedSale(shop,make({payments:{Cash:120}})),/exceed/);
 assert.throws(()=>calculateAdvancedSale(shop,make({items:[{productId,quantity:1,discount:101}]})),/Line discount/);
 assert.throws(()=>calculateAdvancedSale(shop,make({items:[{productId,quantity:16}]})),/insufficient stock/);
 assert.throws(()=>calculateAdvancedSale(shop,make({discount:101})),/Invoice discount/);
});
test("invalid customer and employee references cannot authorize credited transactions",()=>{
 const {productId,shop}=fixture();
 assert.throws(()=>calculateAdvancedSale(shop,{items:[{productId,quantity:1}],customerId:"missing"}),/Customer record missing/);
 assert.throws(()=>calculateAdvancedSale(shop,{items:[{productId,quantity:1}],cashierId:"missing",payments:{Cash:100}}),/staff record/);
});

test("cash change is computed from physical cash tendered without overstating revenue",()=>{
 const {productId,shop}=fixture();
 const x=calculateAdvancedSale(shop,{
   items:[{productId,quantity:1}],payments:{Cash:40,Bank:60},cashTendered:50
 });
 assert.equal(x.total,10000);
 assert.equal(x.paid,10000);
 assert.equal(x.cashTendered,5000);
 assert.equal(x.change,1000);
 assert.equal(x.payments.find(p=>p.account==="Cash").amount,4000);
 assert.throws(()=>calculateAdvancedSale(shop,{items:[{productId,quantity:1}],payments:{Cash:40,Bank:60},cashTendered:30}),/less than/);
});
