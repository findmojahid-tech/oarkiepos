import {remindersFromCsv} from "./reminder-batch.mjs";
import {sharedRegister} from "./shared-register.mjs";
import {parseBackupFile} from "./business-backup.mjs";
const host="https://jydvvribrfheyxbvtodk.supabase.co";
const key="sb_publishable_0l39Xrmp9OeRBWDzPpnWjA_unzD7RZ9";
const el=id=>document.getElementById(id);
let session=null, generation=0,refreshing=null;
const sessionKey="oarkie.cloud.session";
function saveSession(next){
 session=next;
 if(next)sessionStorage.setItem(sessionKey,JSON.stringify(next));else sessionStorage.removeItem(sessionKey);
}
async function refreshSession(){
 if(!refreshing){
  const current=session;
  refreshing=request("/auth/v1/token?grant_type=refresh_token","POST",{refresh_token:current.refresh_token}).then(next=>{if(session===current)saveSession(next);}).finally(()=>refreshing=null);
 }
 return refreshing;
}
async function request(path,method="GET",body){
 if(session&&!path.startsWith("/auth/")&&session.expires_at*1000<Date.now()+60000)await refreshSession();
 const response=await fetch(host+path,{method,cache:"no-store",headers:{apikey:key,"Content-Type":"application/json",...(session?{Authorization:"Bearer "+session.access_token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const value=await response.text();const data=value?JSON.parse(value):null;
 if(!response.ok){const error=Error(data?.msg||data?.message||data?.error_description||"Request failed");error.definitive=Boolean(data?.code)&&response.status>=400&&response.status<500&&response.status!==401&&response.status!==403;throw error;}
 return data;
}
const api=(path,method,body)=>request("/rest/v1/"+path,method,body);
function action(form,fn){
 el(form).onsubmit=async event=>{
  event.preventDefault();const btn=event.submitter;if(btn.disabled)return;btn.disabled=true;
  try{el("status").textContent="";await fn(new FormData(event.target),btn.value);}
  catch(error){el("status").textContent=error.message;}finally{btn.disabled=false;}
 };
}
function row(list,label,caption,handler){
 const li=document.createElement("li"),button=document.createElement("button");li.append(label+" ");button.textContent=caption;button.onclick=async()=>{button.disabled=true;try{await handler();}catch(e){el("status").textContent=e.message;}finally{button.disabled=false;}};li.append(button);el(list).append(li);
}
const register=sharedRegister({api,action,el,row,user:()=>session?.user.id});
async function refreshBusiness(){
 register.close();smsBatch=[];el("smsPreview").replaceChildren();el("sendSms").reset();el("sendSms").hidden=true;el("messages").hidden=true;
 const version=++generation,b=el("business").value;
 for(const id of ["team","vault"])el(id).hidden=true;
 for(const id of ["members","copies"])el(id).replaceChildren();
 el("role").textContent="";if(!b)return;
 const role=await api("rpc/pos_role","POST",{b});if(version!==generation)return;
 el("role").textContent="Your role: "+role;
 await register.open(b,role);if(version!==generation)return;
 if(role==="Owner"){
  const members=await api("pos_members?select=user_id,role&business_id=eq."+b);
  if(version!==generation)return;el("team").hidden=false;
  for(const member of members)row("members",member.user_id+" · "+member.role,"Remove access",async()=>{await api("pos_members?business_id=eq."+b+"&user_id=eq."+member.user_id,"DELETE");await refreshBusiness();});
 }
 if(["Owner","Admin"].includes(role)){
  el("messages").hidden=false;await smsHistory(b);if(version!==generation)return;
  const copies=await api("pos_snapshots?select=id,created_at&business_id=eq."+b+"&order=created_at.desc");
  if(version!==generation)return;el("vault").hidden=false;
  el("openingCopy").replaceChildren(...copies.map(x=>new Option(new Date(x.created_at).toLocaleString(),x.id)));el("importBackup").hidden=!copies.length;
  for(const copy of copies)row("copies",new Date(copy.created_at).toLocaleString(),"Download",async()=>{
   const [record]=await api("pos_snapshots?select=payload&business_id=eq."+b+"&id=eq."+copy.id);
   const url=URL.createObjectURL(new Blob([JSON.stringify(record.payload)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="oarkie-"+copy.id+".posora.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
  });
 }
}
async function businesses(){
 const list=await api("pos_businesses?select=id,name&order=name");const select=el("business");select.replaceChildren(...list.map(x=>new Option(x.name,x.id)));await refreshBusiness();
}
action("login",async(data,mode)=>{
 const auth=await request(mode==="signup"?"/auth/v1/signup":"/auth/v1/token?grant_type=password","POST",Object.fromEntries(data));el("login").reset();
 if(!auth.access_token){el("status").textContent="Check your email to confirm your account, then sign in.";return;}
 saveSession(auth);el("uid").textContent=auth.user.id;el("auth").hidden=true;el("account").hidden=false;await businesses();
});
el("logout").onclick=async()=>{try{await request("/auth/v1/logout","POST");}finally{saveSession(null);location.reload();}};
action("create",async data=>{await api("pos_businesses","POST",{name:data.get("name").trim()});el("create").reset();await businesses();});
el("business").onchange=()=>refreshBusiness().catch(e=>el("status").textContent=e.message);
action("invite",async data=>{
 const user=data.get("user").trim();if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(user))throw Error("Enter the account ID shown on the member’s Business accounts page.");
 const b=el("business").value;const resource="pos_members?business_id=eq."+b+"&user_id=eq."+user;
 const exists=await api(resource+"&select=user_id");if(exists.length)await api(resource,"PATCH",{role:data.get("role")});else await api("pos_members","POST",{business_id:b,user_id:user,role:data.get("role")});
 await refreshBusiness();
});
action("importBackup",async()=>{
 const b=el("business").value,snapshot=el("openingCopy").value,view=generation;
 const result=await api("rpc/pos_import_register","POST",{b,snapshot,preview:true});
 if(view!==generation)return;
 if(result.imported){el("status").textContent="This backup has already been imported.";return;}
 const target=el("business").selectedOptions[0].textContent;
 const message="Open "+target+" from the backup of "+result.business+"?\n"+result.products+" products and "+result.receipts+" archived invoices. "+result.skipped+" products stay in the backup. First new invoice: "+result.nextSerial+".";
 if(!confirm(message))return;
 await api("rpc/pos_import_register","POST",{b,snapshot,preview:false});if(view!==generation)return;
 await refreshBusiness();el("status").textContent="Opening stock and invoice history imported.";
});
action("upload",async data=>{
 const b=el("business").value,name=el("business").selectedOptions[0].textContent;
 const {backup,summary}=await parseBackupFile(data.get("file"));
 if(!confirm("Upload the complete backup of "+summary.businessName+" to "+name+"? Owners and admins of this cloud business can download it."))return;
 await api("pos_snapshots","POST",{business_id:b,payload:backup});await refreshBusiness();el("status").textContent="Backup uploaded.";
});

const reminderGatewayActive=false;
let smsBatch=[];
async function smsHistory(b){
 const logs=await api("pos_sms_log?select=created_at,recipient,status,provider_code&business_id=eq."+b+"&order=created_at.desc&limit=50");
 if(el("business").value!==b)return;
 el("smsHistory").replaceChildren(...logs.map(x=>{
  const item=document.createElement("li");item.textContent=new Date(x.created_at).toLocaleString()+" · "+x.recipient+" · "+x.status+(x.provider_code?" ("+x.provider_code+")":"");return item;
 }));
}
action("reviewSms",async data=>{
 const file=data.get("csv");if(file.size>250000)throw Error("Choose a CSV smaller than 250 KB.");
 smsBatch=[];el("sendSms").hidden=true;el("smsPreview").replaceChildren();
 const view=generation,review=remindersFromCsv(await file.text());if(view!==generation)return;
 smsBatch=review;el("smsPreview").replaceChildren(...review.map(x=>{const item=document.createElement("li");item.textContent=x.phone+" · "+x.message;return item;}));el("sendSms").hidden=!reminderGatewayActive;if(!reminderGatewayActive)el("status").textContent="Reviewed. Gateway activation is pending. Use the offline reminder draft or CSV export.";
});
action("sendSms",async data=>{
 const b=el("business").value,view=generation,batch=smsBatch.slice();if(!batch.length)return;
 if(!confirm("Submit "+batch.length+" reminders through your BulkSMSBD account?"))return;
 const counts={};try{
  for(const item of batch){
   if(view!==generation)break;
   const result=await request("/functions/v1/pos-send-reminder","POST",{...item,business:b,sender:data.get("sender"),providerKey:data.get("providerKey"),consent:data.get("consent")==="on"});
   counts[result.status]=(counts[result.status]||0)+1;
  }
  if(view===generation)el("status").textContent=Object.entries(counts).map(([label,n])=>label+": "+n).join(" · ");
 }finally{el("sendSms").elements.providerKey.value="";if(view===generation)await smsHistory(b);}
});

async function resumeAccount(){
 const stored=sessionStorage.getItem(sessionKey);if(!stored)return;
 try{
  session=JSON.parse(stored);
  if(session.expires_at*1000<Date.now()+60000)await refreshSession();
  const identity=await request("/auth/v1/user");el("uid").textContent=identity.id;el("auth").hidden=true;el("account").hidden=false;await businesses();
 }catch(error){
  if(error.definitive){saveSession(null);}
  el("status").textContent="Sign in to reopen your cloud business.";
 }
}
resumeAccount();
