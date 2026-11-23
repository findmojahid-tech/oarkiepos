export function remindersFromCsv(input){
 const data=input.replace(/^\uFEFF/,""),rows=[];let row=[],cell="",quoted=false;
 for(let i=0;i<data.length;i++){
  const ch=data[i];
  if(ch==='"'){if(quoted&&data[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
  else if(!quoted&&ch===","){row.push(cell);cell="";}
  else if(!quoted&&ch==="\n"){row.push(cell.replace(/\r$/,""));rows.push(row);row=[];cell="";}
  else cell+=ch;
 }
 if(quoted)throw Error("Unclosed CSV quote.");
 if(cell||row.length){row.push(cell.replace(/\r$/,""));rows.push(row);}
 const names=rows.shift()||[],phoneIndex=names.indexOf("Phone"),messageIndex=names.indexOf("Message");
 if(phoneIndex<0||messageIndex<0)throw Error("Choose the reminder CSV exported from the offline workspace.");
 if(!rows.length||rows.length>100)throw Error("Choose 1–100 reminders per batch.");
 return rows.map((values,index)=>{
  let phone=(values[phoneIndex]||"").replace(/^'/,"").replace(/[\s()+-]/g,"");if(/^01/.test(phone))phone="88"+phone;
  const message=values[messageIndex]?.trim();
  if(!/^8801[3-9]\d{8}$/.test(phone)||!message||message.length>800)throw Error("Check phone or message in row "+(index+2)+".");
  return {phone,message};
 });
}
