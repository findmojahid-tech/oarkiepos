import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {INVOICE_TYPES,renderInvoiceTemplate} from "../invoice-templates.mjs";
const shop={name:"Oarkie Store"};
const sale={id:"sale-42",serial:42,created:1795287000000,mode:"Counter",customer:"<script>evil()</script>",method:"Cash",
 total:4000,subtotal:5000,discount:1000,paid:4000,tender:5000,change:1000,
 lines:[{id:"product",name:"Example Nipple",sku:"1116528",qty:1000,price:5000,amount:5000,unit:"each"}]};
const settings={branch:"Branch 2",address:"Market Road, Chattogram",phone:"01700000000",author:"ADMIN",authorized:"MANAGER",prefix:"INV",footer:"Thank you!"};
test("four distinct monochrome invoice templates available",()=>{
 assert.deepEqual(INVOICE_TYPES.map(x=>x[0]),["invoice","challan","thermal58","thermal80"]);
 const css=fs.readFileSync("invoice-print.css","utf8");
 for(const token of [".a4-document",".document-details",".doc-signatures",".thermal58",".thermal80",".thermal-payment"])
  assert.ok(css.includes(token),token);
 assert.ok(!/#[0-9a-f]{3,8}\b/i.test(css.replace(/#(?:fff|111|555|888|999|aaa|ccc|ddd|e5e5e5|ededed|f8f8f8|666|333)\b/gi,"")), "No colorized invoice accents");
});
test("A4 invoice closely follows reference information hierarchy",()=>{
 const html=renderInvoiceTemplate(shop,sale,settings,0,"invoice");
 for(const token of ["INVOICE","BILL TO","INVOICE DETAILS","INVOICE NO","PRODUCT DESCRIPTION","SKU: 1116528","THIS BILL","Paid","Due","REMARKS & NOTES","RECEIVED BY","AUTHORIZED"])
  assert.ok(html.includes(token),"Missing "+token);
 assert.match(html,/INV-00042/);
 assert.match(html,/Oarkie Store \(Branch 2\)/);
 assert.match(html,/ADMIN/);
 assert.match(html,/৳40\.00/);
 assert.match(html,/&lt;script&gt;evil\(\)&lt;\/script&gt;/);
 assert.doesNotMatch(html,/<script>/);
});
test("Delivery Challan shows quantities and signatures without financial values",()=>{
 const html=renderInvoiceTemplate(shop,sale,settings,0,"challan");
 for(const token of ["DELIVERY CHALLAN","DELIVER TO","CHALLAN DETAILS","CHALLAN NO","Total Quantity","RECEIVED BY"])
  assert.ok(html.includes(token));
 assert.doesNotMatch(html,/৳/);
 assert.doesNotMatch(html,/PRICE/);
 assert.doesNotMatch(html,/AMOUNT/);
});
test("Thermal 58 and 80 display saved totals and payment",()=>{
 for(const type of ["thermal58","thermal80"]){
  const html=renderInvoiceTemplate(shop,sale,settings,0,type);
  for(const token of ["SALES RECEIPT","CUSTOMER","ITEM","QTY","AMOUNT","THIS BILL","PAYMENT","Total Paid","INV-00042"])
   assert.ok(html.includes(token),type+" missing "+token);
  assert.ok(html.includes(type));
 }
});
test("User-injected image URLs are not inserted into invoice HTML",()=>{
 const html=renderInvoiceTemplate(shop,sale,{...settings,logoDataUrl:"javascript:alert('bad')"},0,"invoice");
 assert.ok(html.includes("brand-letter"));
 assert.doesNotMatch(html,/javascript:/);
});
test("Unknown invoice type and malformed sales are rejected",()=>{
 assert.throws(()=>renderInvoiceTemplate(shop,sale,settings,0,"other"),/Unknown/);
 assert.throws(()=>renderInvoiceTemplate(shop,{...sale,lines:[]},settings),/valid saved/);
});
