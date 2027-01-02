(()=>{"use strict";
const root=document.getElementById("store-products"),notice=document.getElementById("store-notice"),receipt=document.getElementById("store-receipt");
const money=c=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(Number(c)/100);
const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x};
const say=(s)=>{notice.textContent=s};
const pendingPanel=el("section");pendingPanel.hidden=true;root.before(pendingPanel);
const storageKey="wgos-entertainment-attempts-v2";
const isUuid=x=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
const validAttempt=a=>a&&isUuid(a.productId)&&isUuid(a.requestId)&&typeof a.receiptKey==="string"&&/^[a-f0-9]{64}$/.test(a.receiptKey)&&Number.isInteger(a.quantity)&&a.quantity>=1&&a.quantity<=8;
let attempts=[];
try{const saved=JSON.parse(sessionStorage.getItem(storageKey)||"[]");if(Array.isArray(saved))attempts=saved.filter(validAttempt).slice(0,30);}catch{}
function saveAttempts(){try{sessionStorage.setItem(storageKey,JSON.stringify(attempts));}catch{}}
function getAttempt(p,quantity){
 let a=attempts.find(x=>x.productId===p.id);
 if(a)return a;
 if(attempts.length>=30)throw new Error("Please finish or reconcile a pending checkout first.");
 a={productId:p.id,quantity,requestId:crypto.randomUUID(),receiptKey:Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join(""),title:String(p.title||"Purchase").slice(0,160)};
 attempts.push(a);saveAttempts();renderPending();return a;
}
async function resume(a){
 const data=await api("checkout",{productId:a.productId,quantity:a.quantity,requestId:a.requestId,receiptKey:a.receiptKey});
 if(data.receiptAvailable===true&&isUuid(data.orderId)){
  location.hash="receipt="+encodeURIComponent(data.orderId)+"&key="+encodeURIComponent(a.receiptKey);
  await showReceipt();return;
 }
 const url=new URL(data.url);if(url.protocol!=="https:"||url.hostname!=="checkout.stripe.com")throw new Error("Invalid checkout destination");
 location.assign(url.href);
}
function renderPending(){
 pendingPanel.replaceChildren();pendingPanel.hidden=!attempts.length;
 if(!attempts.length)return;
 pendingPanel.append(el("h2","Pending checkouts"),el("p","Resume the original purchase to avoid duplicate reservations. Only provider-confirmed payments produce tickets or downloads."));
 for(const a of attempts){
  const article=el("article",undefined,"product");
  article.append(el("p",a.quantity+" × "+String(a.title||"Purchase")));
  const btn=el("button","Resume checkout");btn.type="button";btn.addEventListener("click",async()=>{
   btn.disabled=true;
   try{await resume(a);}catch(e){say(e.message||"Unable to resume. Contact the booking team if the session remains unavailable.");}finally{btn.disabled=false;}
  });article.append(btn);pendingPanel.append(article);
 }
}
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
    const attempt=getAttempt(p,Number(quantity.value));
    quantity.value=String(attempt.quantity);quantity.disabled=true;
    await resume(attempt);
   }catch(e){say(e.message||"Checkout unavailable. Please try again.");btn.disabled=false;btn.textContent="Resume checkout";}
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
 if(o.state==="PAID"||o.state==="RELEASED"){attempts=attempts.filter(a=>a.receiptKey!==key);saveAttempts();renderPending();}
 const access=o.state==="PAID"&&o.entitlementState==="ACTIVE";
 const headline=o.entitlementState==="EVENT_CANCELLED"?"Event canceled":o.entitlementState==="REVOKED"?"Test payment refunded":o.entitlementState==="REVIEW"?"Payment under review":access?"Test payment confirmed":o.state==="RELEASED"?"Reservation released":o.state==="PAID"?"Payment verification required":"Payment not confirmed";
 receipt.replaceChildren(el("h2",headline),el("p",o.title+" · "+o.quantity+" × "+money(o.unit_cents)),el("p","Order "+o.id,"small"));
 if(Number(o.refundedCents)>0)receipt.append(el("p","Confirmed test refunds: "+money(o.refundedCents)));
 if(o.entitlementState==="EVENT_CANCELLED")receipt.append(el("p","Admission is no longer valid. Refunds are handled separately; contact the booking team."));
 else if(o.entitlementState==="REVIEW"||o.state==="PAID"&&!access&&o.entitlementState!=="REVOKED")receipt.append(el("p","Fulfillment is on hold pending verification. Please contact the booking team."));
 if(access&&o.tickets?.length){receipt.append(el("h3","Your ticket codes"));for(const t of o.tickets)receipt.append(el("p",t.id+(t.redeemed_at?" · Redeemed":""),"ticket-code"));}
 if(access&&o.kind==="DIGITAL"){
  if(o.fulfillment!=="DIGITAL_DOWNLOAD")receipt.append(el("p","Test order recorded. Download delivery is currently unavailable."));
  else {const button=el("button","Download purchase");button.type="button";button.addEventListener("click",async()=>{
   button.disabled=true;try{const r=await fetch("/api/entertainment?op=download",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({orderId:id,key}),cache:"no-store"});if(!r.ok)throw new Error("Download unavailable");const blob=await r.blob(),url=URL.createObjectURL(blob),a=el("a");a.href=url;const match=(r.headers.get("content-disposition")||"").match(/filename="([A-Za-z0-9._-]+)"/);a.download=match?.[1]||"purchase";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch{say("Download unavailable. Please refresh your receipt.");}finally{button.disabled=false;}
  });receipt.append(button);}
 }
 if(access&&o.kind==="PHYSICAL")receipt.append(el("p","Test order recorded for manual shipping review. No real merchandise will ship."));
 if(o.state==="RELEASED"){const b=el("button","Return to available products");b.type="button";b.addEventListener("click",()=>{location.hash="";location.reload();});receipt.append(b);}
 if(o.state==="HELD"||o.entitlementState==="REVIEW"){const b=el("button","Refresh payment status");b.type="button";b.addEventListener("click",showReceipt);receipt.append(b);}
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
renderPending();load();showReceipt();
})();