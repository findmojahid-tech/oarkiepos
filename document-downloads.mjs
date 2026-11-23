// The workbook uses inline strings so merchant/customer text cannot become a formula.
const utf8=new TextEncoder();
const xml=value=>String(value??"").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const office="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const sheet="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const rels=(type,target)=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+office+'/'+type+'" Target="'+target+'"/></Relationships>';
function header(size,fields){
 const bytes=new Uint8Array(size),view=new DataView(bytes.buffer);
 for(const [offset,width,value] of fields)view[width===4?"setUint32":"setUint16"](offset,value,true);
 return bytes;
}
const crcTable=Array.from({length:256},(_,n)=>{
 for(let bit=0;bit<8;bit++)n=(n>>>1)^((n&1)?0xedb88320:0);
 return n>>>0;
});
function zip(files){
 const chunks=[],directory=[];let offset=0;
 for(const [path,content] of Object.entries(files)){
  const name=utf8.encode(path),data=utf8.encode(content);
  let crc=0xffffffff;
  for(const byte of data)crc=(crc>>>8)^crcTable[(crc^byte)&255];
  crc=(crc^0xffffffff)>>>0;
  chunks.push(header(30,[[0,4,0x04034b50],[4,2,20],[12,2,33],[14,4,crc],[18,4,data.length],[22,4,data.length],[26,2,name.length]]),name,data);
  directory.push(header(46,[[0,4,0x02014b50],[4,2,20],[6,2,20],[14,2,33],[16,4,crc],[20,4,data.length],[24,4,data.length],[28,2,name.length],[42,4,offset]]),name);
  offset+=30+name.length+data.length;
 }
 const count=Object.keys(files).length;
 return new Blob([...chunks,...directory,header(22,[[0,4,0x06054b50],[8,2,count],[10,2,count],[12,4,directory.reduce((sum,b)=>sum+b.length,0)],[16,4,offset]])],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
}
export function reportWorkbook(report){
 const rows=[report.columns,...report.rows].map((row,index)=>'<row>'+row.map((value,col)=>{
  const numeric=typeof value==="number"&&Number.isFinite(value)||index>0&&/BDT/i.test(report.columns[col])&&/^-?\d+(\.\d+)?$/.test(value);
  return numeric?'<c><v>'+value+'</v></c>':'<c t="inlineStr"><is><t xml:space="preserve">'+xml(value)+'</t></is></c>';
 }).join("")+'</row>').join("");
 return zip({
  "[Content_Types].xml":'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
  "_rels/.rels":rels("officeDocument","xl/workbook.xml"),
  "xl/workbook.xml":'<workbook xmlns="'+sheet+'" xmlns:r="'+office+'"><sheets><sheet name="Report" sheetId="1" r:id="rId1"/></sheets></workbook>',
  "xl/_rels/workbook.xml.rels":rels("worksheet","worksheets/sheet1.xml"),
  "xl/worksheets/sheet1.xml":'<worksheet xmlns="'+sheet+'"><sheetData>'+rows+'</sheetData></worksheet>'
 });
}
