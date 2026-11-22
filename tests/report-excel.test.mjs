import test from "node:test";
import assert from "node:assert/strict";
import {buildXlsx} from "../report-excel.mjs";
const decoder=new TextDecoder();
function files(bytes){
 const map=new Map();let i=0;
 const u16=at=>bytes[at]|bytes[at+1]<<8;
 const u32=at=>(bytes[at]|bytes[at+1]<<8|bytes[at+2]<<16|bytes[at+3]<<24)>>>0;
 while(i<bytes.length&&u32(i)===0x04034b50){
  const len=u32(i+18),nameLen=u16(i+26),extraLen=u16(i+28),name=decoder.decode(bytes.slice(i+30,i+30+nameLen));
  const offset=i+30+nameLen+extraLen;
  map.set(name,decoder.decode(bytes.slice(offset,offset+len)));i=offset+len;
 }
 return map;
}
test("actual XLSX contains valid zip records and workbook with worksheet and sheet styles",()=>{
 const data=buildXlsx("Daily sales",["Customer","Total BDT","Qty"],[["Rahim",120.25,3],["Karim",40,1]]);
 assert.ok(data instanceof Uint8Array);
 assert.equal(data[0],0x50);assert.equal(data[1],0x4b);
 const zipped=files(data);
 for(const name of ["[Content_Types].xml","_rels/.rels","xl/workbook.xml","xl/_rels/workbook.xml.rels","xl/styles.xml","xl/worksheets/sheet1.xml"])assert.ok(zipped.has(name),name);
 const sheet=zipped.get("xl/worksheets/sheet1.xml");
 assert.match(sheet,/<v>120\.25<\/v>/);
 assert.match(sheet,/Rahim/);
 assert.match(sheet,/r="C2"/);
});
test("untrusted Excel formulas become literal inline strings rather than executable formulas",()=>{
 const bytes=buildXlsx("Risky",["Name","Value BDT"],[["=SUM(A1:A2)",5],["@formula",10],["<invalid&",0]]);
 const sh=files(bytes).get("xl/worksheets/sheet1.xml");
 assert.match(sh,/\=SUM\(A1:A2\)/);
 assert.match(sh,/\&lt;invalid\&amp;/);
 assert.doesNotMatch(sh,/<f>/);
 assert.match(sh,/t="inlineStr"/);
});
test("xlsx export limits rows and sheets, sanitizes names",()=>{
 const b=buildXlsx("report/finance*",["A"],[["safe"]]);assert.match(files(b).get("xl/workbook.xml"),/report finance /);
 assert.throws(()=>buildXlsx("Bad",[],[]),/headers/);
 assert.throws(()=>buildXlsx("Too many",["a"],new Array(50001).fill(["a"])),/50,000/);
});
