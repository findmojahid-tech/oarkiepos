/* Safe deep links into the preserved original POS navigation. */
const wanted = new URLSearchParams(window.location.search).get("view");
const names = {orders:"Orders",catalog:"Catalog",analytics:"Analytics",checkout:"Checkout",dashboard:"Dashboard"};
const target = names[wanted];
if (target) {
  const jump=()=>{
    const button=document.querySelector('.rail nav button[aria-label="'+target+'"]');
    if(button){button.click();return true;}
    return false;
  };
  if(!jump()){
    const watch=new MutationObserver(()=>{if(jump())watch.disconnect()});
    watch.observe(document.getElementById("app")||document.body,{childList:true,subtree:true});
    window.setTimeout(()=>watch.disconnect(),12000);
  }
}
