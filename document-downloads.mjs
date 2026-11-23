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
export function zipFiles(files,type="application/zip"){
 const chunks=[],directory=[];let offset=0;
 for(const [path,content] of Object.entries(files)){
  const name=utf8.encode(path),data=typeof content==="string"?utf8.encode(content):content;
  let crc=0xffffffff;
  for(const byte of data)crc=(crc>>>8)^crcTable[(crc^byte)&255];
  crc=(crc^0xffffffff)>>>0;
  chunks.push(header(30,[[0,4,0x04034b50],[4,2,20],[12,2,33],[14,4,crc],[18,4,data.length],[22,4,data.length],[26,2,name.length]]),name,data);
  directory.push(header(46,[[0,4,0x02014b50],[4,2,20],[6,2,20],[14,2,33],[16,4,crc],[20,4,data.length],[24,4,data.length],[28,2,name.length],[42,4,offset]]),name);
  offset+=30+name.length+data.length;
 }
 const count=Object.keys(files).length;
 return new Blob([...chunks,...directory,header(22,[[0,4,0x06054b50],[8,2,count],[10,2,count],[12,4,directory.reduce((sum,b)=>sum+b.length,0)],[16,4,offset]])],{type});
}
export function reportWorkbook(report){
 const rows=[report.columns,...report.rows].map((row,index)=>'<row>'+row.map((value,col)=>{
  const numeric=typeof value==="number"&&Number.isFinite(value)||index>0&&/BDT/i.test(report.columns[col])&&/^-?\d+(\.\d+)?$/.test(value);
  return numeric?'<c><v>'+value+'</v></c>':'<c t="inlineStr"><is><t xml:space="preserve">'+xml(value)+'</t></is></c>';
 }).join("")+'</row>').join("");
 return zipFiles({
  "[Content_Types].xml":'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
  "_rels/.rels":rels("officeDocument","xl/workbook.xml"),
  "xl/workbook.xml":'<workbook xmlns="'+sheet+'" xmlns:r="'+office+'"><sheets><sheet name="Report" sheetId="1" r:id="rId1"/></sheets></workbook>',
  "xl/_rels/workbook.xml.rels":rels("worksheet","worksheets/sheet1.xml"),
  "xl/worksheets/sheet1.xml":'<worksheet xmlns="'+sheet+'"><sheetData>'+rows+'</sheetData></worksheet>'
 },"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}

// Embed the existing invoice raster once. Each PDF page clips the next vertical
// section so a long invoice keeps its paper width and remains legible.
export function jpegPdf(jpeg,width,height,paper="A4"){
 const points=72/25.4;
 const pageWidth=paper==="58mm"?58*points:paper==="80mm"?80*points:210*points;
 const scaled=height*pageWidth/width;
 const pageHeight=paper==="A4"?297*points:Math.min(scaled,14400);
 const pages=Math.max(1,Math.ceil(scaled/pageHeight));
 const chunks=[],offsets=[0];let length=0;
 function append(value){const data=typeof value==="string"?utf8.encode(value):value;chunks.push(data);length+=data.length;}
 function object(id,parts){offsets[id]=length;append(id+" 0 obj\n");for(const part of parts)append(part);append("\nendobj\n");}
 append("%PDF-1.4\n");
 object(1,["<< /Type /Catalog /Pages 2 0 R >>"]);
 object(2,["<< /Type /Pages /Count "+pages+" /Kids ["+Array.from({length:pages},(_,i)=>(4+i*2)+" 0 R").join(" ")+"] >>"]);
 object(3,["<< /Type /XObject /Subtype /Image /Width "+width+" /Height "+height+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+jpeg.length+" >>\nstream\n",jpeg,"\nendstream"]);
 for(let i=0;i<pages;i++){
  const id=4+i*2;
  object(id,["<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+pageWidth+" "+pageHeight+"] /Resources << /XObject << /Invoice 3 0 R >> >> /Contents "+(id+1)+" 0 R >>"]);
  const draw="q "+pageWidth+" 0 0 "+scaled+" 0 "+(pageHeight*(i+1)-scaled)+" cm /Invoice Do Q";
  object(id+1,["<< /Length "+draw.length+" >>\nstream\n"+draw+"\nendstream"]);
 }
 const start=length;
 append("xref\n0 "+offsets.length+"\n0000000000 65535 f \n");
 for(const pos of offsets.slice(1))append(String(pos).padStart(10,"0")+" 00000 n \n");
 append("trailer\n<< /Size "+offsets.length+" /Root 1 0 R >>\nstartxref\n"+start+"\n%%EOF\n");
 return new Blob(chunks,{type:"application/pdf"});
}
export async function invoicePdf(png,paper){
 const bitmap=await createImageBitmap(png);
 try{
  const canvas=document.createElement("canvas");canvas.width=bitmap.width;canvas.height=bitmap.height;
  const context=canvas.getContext("2d");if(!context)throw Error("PDF export unavailable.");
  context.fillStyle="#fff";context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0);
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(data=>data?resolve(data):reject(Error("Could not encode invoice.")),"image/jpeg",0.96));
  return jpegPdf(new Uint8Array(await blob.arrayBuffer()),canvas.width,canvas.height,paper);
 }finally{bitmap.close();}
}
