const brand=document.documentElement.dataset.brand;
const agreementId=new URLSearchParams(location.search).get("agreement")||"",access=new URLSearchParams(location.hash.slice(1)).get("access")||"";
history.replaceState(null,"",location.pathname+"?agreement="+encodeURIComponent(agreementId));
const button=document.getElementById("open"),state=document.getElementById("state"),amount=document.getElementById("amount"),mount=document.getElementById("checkout");
let checkout=null,busy=false,stripeLoaded=null;
function loadStripe(){
 if(!stripeLoaded)stripeLoaded=new Promise((resolve,reject)=>{const script=document.createElement("script");script.src="https://js.stripe.com/dahlia/stripe.js";script.async=true;script.onload=()=>typeof window.Stripe==="function"?resolve(window.Stripe):reject(Error("Stripe unavailable"));script.onerror=()=>reject(Error("Stripe unavailable"));document.head.append(script)});
 return stripeLoaded;
}
async function open(){
 if(busy)return;busy=true;button.disabled=true;state.textContent="Checking signed agreement and payment status…";
 try{
  const r=await fetch("/api/service-booking",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({agreementId,access}),cache:"no-store",credentials:"same-origin",redirect:"error"});
  if(!r.ok)throw Error("Payment unavailable");
  const j=await r.json(),b=j.booking;
  if(j.ok!==true||b?.mode!=="TEST"||b.brandId!==brand||b.agreementId!==agreementId||b.bookingConfirmed!==false||b.currency!=="USD"||!Number.isSafeInteger(b.amountMinor)||b.amountMinor<=0||!/^cs_test_[A-Za-z0-9_]+$/.test(b.sessionId||""))throw Error("Payment evidence unavailable");
  amount.textContent=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(b.amountMinor/100)+" · "+(b.paymentKind==="DEPOSIT"?"Booking deposit":"Booking payment");
  if(checkout){checkout.destroy();checkout=null}mount.replaceChildren();
  if(b.state==="PAYMENT_RECORDED"){state.textContent="Test payment recorded in WGOS. Booking confirmation is separate.";button.hidden=true;return}
  if(b.state==="PAYMENT_PROCESSING"){state.textContent="Payment submitted. Waiting for verified WGOS receipt.";button.textContent="Check payment status";return}
  if(b.state==="REVIEW_REQUIRED"){state.textContent="Payment attempt requires review. No replacement payment will be created.";button.hidden=true;return}
  if(b.state!=="PAYMENT_OPEN"||!b.embeddedCheckout||!b.embeddedCheckout.publishableKey.startsWith("pk_test_")||!b.embeddedCheckout.clientSecret.startsWith(b.sessionId+"_secret_"))throw Error("Payment evidence unavailable");
  const Stripe=await loadStripe(),stripe=Stripe(b.embeddedCheckout.publishableKey);
  if(typeof stripe.createEmbeddedCheckoutPage!=="function")throw Error("Checkout unavailable");
  checkout=await stripe.createEmbeddedCheckoutPage({clientSecret:b.embeddedCheckout.clientSecret,onComplete:()=>{state.textContent="Payment submitted. Check the verified WGOS receipt.";button.hidden=false;button.textContent="Check payment status";}});
  checkout.mount(mount);state.textContent="Secure test checkout — use test card details only.";button.textContent="Check payment status";
 }catch{state.textContent="Booking payment is not available. Reopen the private staging link or contact the business.";button.textContent="Try again"}
 finally{busy=false;button.disabled=false}
}
if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(agreementId)||! /^[A-Za-z0-9_-]{43}$/.test(access)){state.textContent="A valid private staging agreement link is required.";button.hidden=true}
else if(!location.hostname.endsWith(".vercel.app")){state.textContent="This preview is not available on the live business site.";button.hidden=true}
else button.addEventListener("click",open);
