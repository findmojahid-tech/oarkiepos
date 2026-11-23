import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {adjustmentSlip} from '../invoice-templates.mjs';

test('bundled offline register validates discounts and keeps charges through recall and settlement',()=>{
 const html=readFileSync(new URL('../pos.html',import.meta.url),'utf8');
 const script=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].find(match=>match[1].includes('function xd('))[1];
 const prefix=script.slice(0,script.indexOf('function Jy('));
 const ctx={crypto:globalThis.crypto,console,Date,TextEncoder,setTimeout,clearTimeout};
 vm.runInNewContext(prefix+'globalThis.register={apply:xd,draft:ql};})();',ctx);
 const product={id:crypto.randomUUID(),unit:'each',name:'Mug',sku:'MG',stock:2000,price:65000};
 const state={shop:{id:'test',name:'Test Store',kind:'retail',revision:0,nextReceipt:8},products:[product],held:[],backOffice:{catalog:{[product.id]:{cost:31000}}}};
 const draft={...ctx.register.draft(),lines:[{id:product.id,price:65000,qty:1000,itemDiscount:500}],discount:1000,vat:1500,shipping:2000};
 const held=ctx.register.apply(state,{type:'hold',draft,label:'Front desk'},1).state;
 assert.equal(held.held[0].total,67000);
 const payment={type:'checkout',method:'Cash',draft:held.held[0].draft,tender:70000};
 const result=ctx.register.apply(held,payment,2);
 assert.equal(result.receipt.total,67000);
 assert.equal(result.receipt.change,3000);
 assert.equal(result.receipt.lines[0].costAtSale,31000);
 assert.equal(result.receipt.lines[0].amount,64500);
 assert.equal(result.state.products[0].stock,1000);
 assert.equal(result.state.held.length,0);
 assert.throws(()=>ctx.register.apply(held,{...payment,tender:66999},2));
 assert.throws(()=>ctx.register.apply(state,{...payment,draft:{...draft,lines:[{...draft.lines[0],itemDiscount:65001}]}},2));
});
test('adjustment slip uses its original sale and settlement direction',()=>{
 const sale={id:'sale',serial:8};
 const adjustment={id:'exchange',saleId:'sale',at:1,replacementId:'new',returnQty:1000,newQty:2000,productName:'Mug',replacementName:'Cup',oldValue:64000,newValue:35000,difference:-29000,account:'Cash'};
 const html=adjustmentSlip({name:'Example'},sale,adjustment);
 assert.match(html,/Refunded/);assert.match(html,/Cup/);assert.match(html,/INV-00008/);
 assert.throws(()=>adjustmentSlip({name:'Other'},{id:'other',serial:8},adjustment));
});
