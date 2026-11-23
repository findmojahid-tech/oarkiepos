import {parseBackupFile} from "./business-backup.mjs";
const host="https://jydvvribrfheyxbvtodk.supabase.co";
const key="sb_publishable_0l39Xrmp9OeRBWDzPpnWjA_unzD7RZ9";
const el=id=>document.getElementById(id);
let session=null, generation=0;
async function request(path,method="GET",body){
 const response=await fetch(host+path,{method,cache:"no-store",headers:{apikey:key,"Content-Type":"application/json",...(session?{Authorization:"Bearer "+session.access_token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const value=await response.text();const data=value?JSON.parse(value):null;
 if(!response.ok)throw Error(data?.msg||data?.message||data?.error_description||"Request failed");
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
async function refreshBusiness(){
 const version=++generation,b=el("business").value;
 for(const id of ["team","vault"])el(id).hidden=true;
 for(const id of ["members","copies"])el(id).replaceChildren();
 el("role").textContent="";if(!b)return;
 const role=await api("rpc/pos_role","POST",{b});if(version!==generation)return;
 el("role").textContent="Your role: "+role;
 if(role==="Owner"){
  const members=await api("pos_members?select=user_id,role&business_id=eq."+b);
  if(version!==generation)return;el("team").hidden=false;
  for(const member of members)row("members",member.user_id+" · "+member.role,"Remove access",async()=>{await api("pos_members?business_id=eq."+b+"&user_id=eq."+member.user_id,"DELETE");await refreshBusiness();});
 }
 if(["Owner","Admin"].includes(role)){
  const copies=await api("pos_snapshots?select=id,created_at&business_id=eq."+b+"&order=created_at.desc");
  if(version!==generation)return;el("vault").hidden=false;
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
 session=auth;el("uid").textContent=auth.user.id;el("auth").hidden=true;el("account").hidden=false;await businesses();
});
el("logout").onclick=async()=>{try{await request("/auth/v1/logout","POST");}finally{session=null;location.reload();}};
action("create",async data=>{await api("pos_businesses","POST",{name:data.get("name").trim()});el("create").reset();await businesses();});
el("business").onchange=()=>refreshBusiness().catch(e=>el("status").textContent=e.message);
action("invite",async data=>{
 const user=data.get("user").trim();if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(user))throw Error("Enter the account ID shown on the member’s Business accounts page.");
 const b=el("business").value;const resource="pos_members?business_id=eq."+b+"&user_id=eq."+user;
 const exists=await api(resource+"&select=user_id");if(exists.length)await api(resource,"PATCH",{role:data.get("role")});else await api("pos_members","POST",{business_id:b,user_id:user,role:data.get("role")});
 await refreshBusiness();
});
action("upload",async data=>{
 const b=el("business").value,name=el("business").selectedOptions[0].textContent;
 const {backup,summary}=await parseBackupFile(data.get("file"));
 if(!confirm("Upload the complete backup of "+summary.businessName+" to "+name+"? Owners and admins of this cloud business can download it."))return;
 await api("pos_snapshots","POST",{business_id:b,payload:backup});await refreshBusiness();el("status").textContent="Backup uploaded.";
});
