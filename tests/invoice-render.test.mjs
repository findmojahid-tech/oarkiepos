import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {invoiceMarkup,INVOICE_FORMATS,invoiceNumber} from "../invoice-render.mjs";
const sale={id:"sale-1",serial:42,created:1795287000000,customer:"<script>alert(1)</script>",mode:"Counter",table:"",
 lines:[{id:"item",name:"<img src=x>",sku:"R001",unit:"each",qty:2000,price:25000,amount:50000},
 {id:"other",name:"Separate Product",sku:"R002",unit:"each",qty:1000,price:12000,amount:12000}],
 subtotal:62000,discount:5000,total:57000,method:"Cash",tender:60000,change:3000};
const business={name:"Local Shop"};
test("five invoice/challan/thermal formats are supported and invoice barcode has matching serial",()=>{
 assert.equal(INVOICE_FORMATS.length,5);
 assert.equal(new Set(INVOICE_FORMATS.map(x=>x.id)).size,5);
 assert.equal(invoiceNumber(sale),"INV-00042");
 for(const format of INVOICE_FORMATS){
  const html=invoiceMarkup(business,sale,{},0,{format:format.id});
  assert.match(html,/INV-00042/);
  assert.match(html,/print-barcode/);
  assert.match(html,/<svg /);
  assert.match(html,/Local Shop/);
 }
});
test("A4 invoice follows referenced header, customer/meta blocks, full product table and signature structure",()=>{
 const html=invoiceMarkup(business,sale,{phone:"01700000000",address:"Barishal",branch:"Branch 2",preparedBy:"ADMIN",authorizedBy:"SUPERVISOR"},0,{format:"invoice"});
 for(const text of ["INVOICE","BILL TO","INVOICE DETAILS","INVOICE NO","PRODUCT DESCRIPTION","QTY","PRICE","AMOUNT","THIS BILL","CUSTOMER","PREPARED BY","AUTHORIZED"]){
  assert.ok(html.includes(text),text+" missing");
 }
 assert.match(html,/Branch 2/);
 assert.match(html,/৳570/);
 assert.match(html,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
 assert.match(html,/&lt;img src=x&gt;/);
 assert.doesNotMatch(html,/<script>|<img src=x>/);
});
test("delivery challan includes quantities and signature but hides product prices",()=>{
 const html=invoiceMarkup(business,sale,{},0,{format:"challan"});
 assert.match(html,/DELIVERY CHALLAN/);
 assert.match(html,/DELIVER TO/);
 assert.match(html,/CHALLAN DETAILS/);
 assert.match(html,/Total Quantity/);
 assert.match(html,/DELIVERED BY/);
 assert.doesNotMatch(html,/৳250/);
 assert.doesNotMatch(html,/THIS BILL/);
});
test("both thermal sizes include bill and payment structure",()=>{
 for(const type of ["thermal58","thermal80"]){
  const html=invoiceMarkup(business,sale,{},0,{format:type});
  assert.match(html,/SALES RECEIPT/);
  assert.match(html,/THIS BILL/);
  assert.match(html,/Total Paid/);
  assert.match(html,/PAYMENT/);
  assert.match(html,/print-thermal/);
  assert.match(html,/INV-00042/);
 }
});
test("return memo shows only returned product and actual refund, not entire original invoice",()=>{
 const returns=[{saleId:"sale-1",productId:"item",productName:"Returned Item",qty:1000,refund:20000}];
 const html=invoiceMarkup(business,sale,{},20000,{format:"return",returns});
 assert.match(html,/RETURN MEMO/);
 assert.match(html,/Returned Item/);
 assert.match(html,/Refund recorded/);
 assert.match(html,/৳200/);
 assert.doesNotMatch(html,/Separate Product/);
 assert.doesNotMatch(html,/THIS BILL/);
});
test("print CSS has pure grayscale template palette and print rules",()=>{
 const css=fs.readFileSync("invoice-template.css","utf8");
 assert.match(css,/\.print-a4/);
 assert.match(css,/\.print-thermal/);
 assert.match(css,/@media print/);
 for(const hex of css.match(/#[a-fA-F0-9]{6}\b/g)||[]){
   const h=hex.slice(1).toLowerCase();
   assert.equal(h.slice(0,2),h.slice(2,4),"non-grayscale color "+hex);
   assert.equal(h.slice(2,4),h.slice(4,6),"non-grayscale color "+hex);
 }
});
