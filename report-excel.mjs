/**
 * Offline native XLSX writer, ZIP STORED archives. No dependency or network.
 * Strings are inlineStr values, so user-controlled "=..." values never execute
 * as formulas in Excel. Numeric columns retain numeric cell types.
 */
const encoder=new TextEncoder();
const xmlEscape=s=>String(s??"").replace(/[<>&"']/g,c=>({"<":"&lt;",">":"&gt;","&":"&amp;",'"':"&quot;","'":"&apos;"}[c]))
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"");
const bytes=s=>encoder.encode(s);
const le16=n=>[n&255,(n>>>8)&255];
const le32=n=>[n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255];
function crc32(data){
 let c=0xffffffff;
 for(const b of data){
  c^=b;
  for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);
 }
 return (c^0xffffffff)>>>0;
}
function columnName(index){
 let n=index+1,s="";
 while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26);}
 return s;
}
function sheetXml(headers,rows){
 const head=headers.map((x,i)=>{
   const ref=columnName(i)+"1";
   return '<c r="'+ref+'" t="inlineStr" s="1"><is><t xml:space="preserve">'+xmlEscape(x)+'</t></is></c>';
 }).join("");
 const numeric=(header,value)=>/BDT|price|amount|cost|qty|quantity|margin|revenue|stock value|profit|gross|net|fee|collected|refund|count/i.test(String(header))&&
   typeof value!=="boolean"&&String(value).trim()!==""&&Number.isFinite(Number(value));
 const body=rows.map((row,idx)=>{
   const cells=headers.map((h,i)=>{
     const val=row[i]??"",ref=columnName(i)+(idx+2);
     if(numeric(h,val))return '<c r="'+ref+'"><v>'+Number(val)+'</v></c>';
     return '<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+xmlEscape(val)+'</t></is></c>';
   }).join("");
   return '<row r="'+(idx+2)+'">'+cells+'</row>';
 }).join("");
 const end=columnName(Math.max(0,headers.length-1))+(rows.length+1);
 return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
  '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
  '<dimension ref="A1:'+end+'"/>'+
  '<sheetViews><sheetView tabSelected="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'+
  '<sheetFormatPr defaultRowHeight="15"/><sheetData><row r="1">'+head+'</row>'+body+'</sheetData></worksheet>';
}
function zipStore(entries){
 let current=0;const files=[],central=[];
 for(const [path,text] of entries){
  const name=bytes(path),data=bytes(text),crc=crc32(data),len=data.length;
  const local=new Uint8Array([
   0x50,0x4b,0x03,0x04,20,0,0,0,0,0,0,0,0,0,...le32(crc),...le32(len),...le32(len),...le16(name.length),0,0
  ]);
  files.push(local,name,data);
  const directory=new Uint8Array([
   0x50,0x4b,0x01,0x02,20,0,20,0,0,0,0,0,0,0,0,0,...le32(crc),...le32(len),...le32(len),
   ...le16(name.length),0,0,0,0,0,0,0,0,0,0,0,0,...le32(current)
  ]);
  central.push(directory,name);
  current+=local.length+name.length+data.length;
 }
 const centralLen=central.reduce((a,x)=>a+x.length,0);
 const end=new Uint8Array([0x50,0x4b,0x05,0x06,0,0,0,0,...le16(entries.length),...le16(entries.length),...le32(centralLen),...le32(current),0,0]);
 const all=[...files,...central,end],total=all.reduce((a,x)=>a+x.length,0),out=new Uint8Array(total);
 let at=0;for(const part of all){out.set(part,at);at+=part.length;}
 return out;
}
export function buildXlsx(sheetName,headers,rows){
 if(!Array.isArray(headers)||!headers.length||headers.length>90)throw new Error("Invalid report headers.");
 if(!Array.isArray(rows)||rows.length>50000)throw new Error("XLSX export is limited to 50,000 rows; use CSV for more.");
 const name=String(sheetName||"Report").replace(/[\\/*?[\]:]/g," ").slice(0,31)||"Report";
 const workbook='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
  '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'+
  '<sheets><sheet name="'+xmlEscape(name)+'" sheetId="1" r:id="rId1"/></sheets></workbook>';
 const rels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
 const wbRels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'+
  '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
 const styles='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
  '<fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts>'+
  '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'+
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'+
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
  '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'+
  '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0"/></cellXfs></styleSheet>';
 const ct='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
  '<Default Extension="xml" ContentType="application/xml"/>'+
  '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+
  '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'+
  '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>';
 return zipStore([
  ["[Content_Types].xml",ct],["_rels/.rels",rels],["xl/workbook.xml",workbook],
  ["xl/_rels/workbook.xml.rels",wbRels],["xl/styles.xml",styles],
  ["xl/worksheets/sheet1.xml",sheetXml(headers,rows)]
 ]);
}
