import test from "node:test";
import assert from "node:assert/strict";
import {REPORTS, getReport, reportSections} from "../business-reports.mjs";
import {blankSuite} from "../business-core.mjs";
const product="00000000-0000-4000-8000-000000000007";
const shop={shop:{id:"biz-1",name:"Test Shop",kind:"retail",revision:2,nextReceipt:2},products:[
  {id:product,sku:"TEST-7",name:"Rice bag",category:"Grocery",unit:"each",stock:3000,price:40000}
]};
const b=blankSuite();
b.catalog[product]={cost:25000,retailPrice:40000,wholesalePrice:35000,lowStock:2000,expiry:"2027-05-01"};
b.suppliers.push({id:"supplier-1",name:"Supplier One"});
b.purchases.push({id:"purchase-1",at:1795287000000,productId:product,productName:"Rice bag",supplierId:"supplier-1",qty:3000,cost:25000,total:75000,paid:25000,method:"Cash"});
const sales=[{id:"sale-1",created:1795287000000,serial:1,customer:"Jane",mode:"Counter",method:"Cash",
    total:80000,subtotal:80000,discount:0,lines:[{id:product,sku:"TEST-7",name:"Rice bag",qty:2000,amount:80000,price:40000,unit:"each"}]}];
test("report catalogue has over 40 distinct real-data reports",()=>{
  assert.ok(REPORTS.length>=40);
  assert.equal(new Set(REPORTS.map(x=>x.id)).size,REPORTS.length);
  assert.ok(reportSections().length>=6);
});
test("every report works with current real business data",()=>{
  for(const def of REPORTS){
    const r=getReport(def.id,{shop,sales,backOffice:b});
    assert.deepEqual(r.columns,def.columns);
    for(const row of r.rows){
      assert.ok(Array.isArray(row));
      assert.equal(row.length,def.columns.length,def.id);
      assert.ok(row.every(cell=>cell!==undefined&&cell!==null),def.id);
    }
  }
});
test("reports work with an empty new store and return empty rows where appropriate",()=>{
  const empty={shop:{id:"new",name:"New Shop"},products:[]};
  for(const def of REPORTS){
    const x=getReport(def.id,{shop:empty,sales:[],backOffice:blankSuite()});
    assert.ok(Array.isArray(x.rows),def.id);
  }
});
test("invoice, purchase and estimated profit use stored values only",()=>{
  const rows=getReport("sales-register",{shop,sales,backOffice:b}).rows;
  assert.equal(rows.length,1);
  assert.equal(rows[0][5],"800.00");
  assert.equal(rows[0][7],"800.00");
  const purchase=getReport("purchase-register",{shop,sales,backOffice:b}).rows;
  assert.equal(purchase[0][5],"750.00");
  const profit=getReport("profit-products",{shop,sales,backOffice:b}).rows;
  assert.equal(profit[0][1],"800.00");
  assert.equal(profit[0][2],"500.00");
  assert.equal(profit[0][3],"300.00");
});
