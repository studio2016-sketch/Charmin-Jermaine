(()=>{"use strict";
const root=document.getElementById("store-products"),notice=document.getElementById("store-notice"),receipt=document.getElementById("store-receipt");
const money=c=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(Number(c)/100);
const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x};
const say=(s)=>{notice.textContent=s};
async function api(op,body){
 const r=await fetch("/api/entertainment?op="+encodeURIComponent(op),{method:body?"POST":"GET",headers:body?{"content-type":"application/json"}:undefined,body:body?JSON.stringify(body):undefined,cache:"no-store",credentials:"same-origin"});
 const data=await r.json();if(!r.ok)throw new Error(data.error||"Service unavailable");return data;
}
function card(p){
 const a=el("article",undefined,"product"),kind=p.kind==="TICKET"?"Concert ticket":p.kind==="DIGITAL"?"Digital merchandise":"Physical merchandise";
 a.append(el("p",kind,"eyebrow"),el("h3",p.title),el("p",p.description||""));
 if(p.event_at){a.append(el("p",new Date(p.event_at).toLocaleString("en-US",{timeZone:"America/Chicago",dateStyle:"medium",timeStyle:"short"})+" CT · "+(p.venue||"")));} 
 a.append(el("p",money(p.price_cents),"price"));
 if(p.remaining!==null)a.append(el("p",String(p.remaining)+" available","small"));
 const quantity=el("select");quantity.setAttribute("aria-label","Quantity for "+p.title);
 const limit=p.kind==="DIGITAL"?1:Math.min(8,Math.max(0,p.remaining??8));
 for(let i=1;i<=limit;i++){const opt=el("option",String(i));opt.value=String(i);quantity.append(opt);}
 const btn=el("button","Test checkout");btn.type="button";btn.disabled=limit===0;
 const actions=el("div",undefined,"actions");actions.append(quantity,btn);a.append(actions);
 btn.addEventListener("click",async()=>{
   btn.disabled=true;btn.textContent="Opening checkout…";
   try{
    const data=await api("checkout",{productId:p.id,quantity:Number(quantity.value),requestId:crypto.randomUUID()});
    const url=new URL(data.url);
    if(url.protocol!=="https:"||url.hostname!=="checkout.stripe.com")throw new Error("Invalid checkout destination");
    window.location.assign(url.href);
   }catch(e){say(e.message||"Checkout unavailable. Please try again.");btn.disabled=false;btn.textContent="Test checkout";}
 });
 return a;
}
async function showReceipt(){
 const q=new URLSearchParams(location.hash.slice(1)),id=q.get("receipt"),key=q.get("key");
 if(q.has("cancelled"))say("Checkout cancelled. Unpaid reservations will release after provider-confirmed expiry.");
 if(!id||!key)return;
 receipt.hidden=false;receipt.replaceChildren(el("h2","Your order"),el("p","Checking payment with Stripe…"));
 try{
 const data=await api("receipt",{orderId:id,key}),o=data.receipt;
 receipt.replaceChildren(el("h2",o.state==="PAID"?"Test payment confirmed":"Payment not confirmed"),el("p",o.title+" · "+o.quantity+" × "+money(o.unit_cents)),el("p","Order "+o.id,"small"));
 if(o.state==="PAID"&&o.tickets?.length){receipt.append(el("h3","Your ticket codes"));for(const t of o.tickets)receipt.append(el("p",t.id+(t.redeemed_at?" · Redeemed":""),"ticket-code"));}
 if(o.state==="PAID"&&o.kind==="DIGITAL"){
  if(o.fulfillment!=="DIGITAL_DOWNLOAD")receipt.append(el("p","Test order recorded. Download delivery is currently unavailable."));
  else {const button=el("button","Download purchase");button.type="button";button.addEventListener("click",async()=>{
   button.disabled=true;try{const r=await fetch("/api/entertainment?op=download",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({orderId:id,key}),cache:"no-store"});if(!r.ok)throw new Error("Download unavailable");const blob=await r.blob(),url=URL.createObjectURL(blob),a=el("a");a.href=url;const match=(r.headers.get("content-disposition")||"").match(/filename="([A-Za-z0-9._-]+)"/);a.download=match?.[1]||"purchase";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch{say("Download unavailable. Please refresh your receipt.");}finally{button.disabled=false;}
  });receipt.append(button);}
 }
 if(o.state==="PAID"&&o.kind==="PHYSICAL")receipt.append(el("p","Test order recorded for manual shipping review. No real merchandise will ship."));
 if(o.state==="HELD"){const b=el("button","Refresh payment status");b.type="button";b.addEventListener("click",showReceipt);receipt.append(b);}
 }catch{receipt.replaceChildren(el("h2","Receipt unavailable"),el("p","Payment is not confirmed on this page. Refresh or contact the booking team."));}
}
async function load(){
 try{
 const d=await api("catalog");
 if(!d.enabled){say("Ticket and merchandise sales are not open yet. Check back for confirmed dates and releases.");return;}
 say("Test environment only — no real money or real tickets.");
 const items=d.items||[];if(!items.length){say("No test inventory is currently available.");return;}
 for(const [label,kinds] of [["Tickets",["TICKET"]],["Music & merchandise",["DIGITAL","PHYSICAL"]]]){
  const itemsFor=items.filter(p=>kinds.includes(p.kind));if(!itemsFor.length)continue;
  const section=el("section");section.append(el("h2",label));const grid=el("div",undefined,"products");for(const p of itemsFor)grid.append(card(p));section.append(grid);root.append(section);
 }
 }catch{say("Store not open yet. Please check back for confirmed tickets and merchandise.");}
}
load();showReceipt();
})();