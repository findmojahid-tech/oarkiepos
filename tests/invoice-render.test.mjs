import test from "node:test";
import assert from "node:assert/strict";
import {invoiceMarkup} from "../invoice-render.mjs";
const sale={id:"sale",serial:42,created:1795287000000,customer:"<script>alert(1)</script>",mode:"Counter",table:"",
  lines:[{id:"item",name:"<img src=x>",sku:"R001",unit:"each",qty:2000,price:25000,amount:50000}],
  subtotal:50000,discount:5000,total:45000,method:"Cash",tender:50000,change:5000};
test("invoice markup uses real totals and escapes customer-provided content",()=>{
 const html=invoiceMarkup({name:"Local Shop"},sale,{phone:"+8801000000",address:"Chattogram",footer:"Thank you"},0);
 assert.match(html,/PS-00042/);
 assert.match(html,/৳450/);
 assert.match(html,/&lt;script&gt;/);
 assert.match(html,/&lt;img src=x&gt;/);
 assert.doesNotMatch(html,/<script>|<img src=x>/);
 assert.match(html,/Thank you/);
});
test("recorded later refunds are disclosed separately without altering original invoice total",()=>{
 const html=invoiceMarkup({name:"Local Shop"},sale,{},10000);
 assert.match(html,/Later recorded refunds/);
 assert.match(html,/৳100/);
 assert.match(html,/Total paid by Cash/);
});
