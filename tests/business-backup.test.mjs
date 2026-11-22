import test from "node:test";
import assert from "node:assert/strict";
import {validateBusinessBackup,planBusinessRestore,BACKUP_FORMAT} from "../business-backup.mjs";
function fixture(){
 const productId="10000000-1000-4000-8000-100000000001",shopId="20000000-2000-4000-8000-200000000002";
 return {format:BACKUP_FORMAT,version:1,exported:"2026-11-22T12:00:00Z",
  state:{shop:{id:shopId,name:"Original Business",kind:"retail",revision:5,nextReceipt:3},products:[
    {id:productId,name:"Test Product",sku:"T-001",price:25000,stock:6000,unit:"each"}],
    held:[],backOffice:{version:1,staff:[],payroll:[],payrollPayments:[],onlineOrders:[],purchases:[],catalog:{[productId]:{cost:15000}},returns:[]}},
  receipts:[{shop:shopId,id:"30000000-3000-4000-8000-300000000003",serial:2,created:Date.now(),
    total:50000,subtotal:50000,discount:0,method:"Cash",mode:"Counter",
    lines:[{id:productId,name:"Test Product",qty:2000,price:25000,amount:50000}]}]};
}
test("valid export has a concise verified summary",()=>{
 const b=fixture(),s=validateBusinessBackup(b);
 assert.equal(s.products,1);assert.equal(s.invoices,1);assert.equal(s.hasBackOffice,true);
});
test("restore plans a new shop, retains sales, back office and never mutates source",()=>{
 const b=fixture(),str=JSON.stringify(b);
 const restored=planBusinessRestore(b,"A different business","40000000-4000-4000-8000-400000000004");
 assert.equal(restored.state.shop.id,"40000000-4000-4000-8000-400000000004");
 assert.equal(restored.state.shop.revision,6);
 assert.equal(restored.state.shop.nextReceipt,3);
 assert.equal(restored.receipts[0].shop,restored.state.shop.id);
 assert.equal(restored.receipts[0].lines[0].id,b.state.products[0].id);
 assert.equal(restored.state.backOffice.catalog[b.state.products[0].id].cost,15000);
 assert.equal(JSON.stringify(b),str);
});
test("refuse duplicate serials and corrupted negative transaction amounts",()=>{
 const b=fixture();b.receipts.push({...b.receipts[0],id:"50000000-5000-4000-8000-500000000005"});
 assert.throws(()=>validateBusinessBackup(b),/Duplicate/);
 b.receipts.pop();b.receipts[0].total=-1;
 assert.throws(()=>validateBusinessBackup(b),/Invalid receipt/);
});
test("invalid or malformed payload never enters restore",()=>{
 const b=fixture();b.format="posora-v999";
 assert.throws(()=>validateBusinessBackup(b),/Unsupported/);
 b.format=BACKUP_FORMAT;b.state.products[0].stock=-4000;
 assert.throws(()=>validateBusinessBackup(b),/Invalid product/);
});
test("restoration cannot reuse the same business ID",()=>{
 const b=fixture();
 assert.throws(()=>planBusinessRestore(b,"Restored",b.state.shop.id),/unique/);
});
