const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {strict:assert}=require("node:assert");
const {chromium}=require("playwright");
const root=join(__dirname,"..");
(async()=>{
 const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const origin="https://charmin-jermaine-rehearsal.vercel.app",id="909aab96-74ab-4943-a819-4d3a6ab59fe8",access="a".repeat(43);
  const base={mode:"TEST",brandId:"charminJermaine",agreementId:id};
  let reads=0,pays=0,verified=false,recorded=false,confirmed=false;
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",async r=>{
   const url=r.request().url();
   if(url.startsWith(origin+"/sign/")){return r.fulfill({contentType:"text/html",body:readFileSync(join(root,"service-booking.html"),"utf8")});}
   if(url===origin+"/service-booking.js"){return r.fulfill({contentType:"text/javascript",body:readFileSync(join(root,"service-booking.js"),"utf8")});}
   if(url===origin+"/api/service-booking"){
    const body=r.request().postDataJSON();assert.equal(body.access,access);assert.equal(body.agreementId,id);
    if(body.action==="agreement"){
     reads++;return r.fulfill({json:{ok:true,agreement:{...base,title:"Private rehearsal",state:verified?"SIGNED":"READY_TO_SIGN",signingUrl:"https://www.signwell.com/docs/test/"}}});
    }
    assert.ok(verified);pays++;
    return r.fulfill({json:{ok:true,booking:{...base,currency:"USD",amountMinor:30000,paymentKind:"DEPOSIT",bookingConfirmed:confirmed,state:recorded?"PAYMENT_RECORDED":"PAYMENT_OPEN",embeddedCheckout:{publishableKey:"pk_test_fixture",clientSecret:"cs_test_fixture_secret_demo"}}}});
   }
   if(url==="https://static.signwell.com/assets/embedded.js")return r.fulfill({contentType:"text/javascript",body:`window.SignWellEmbed=class {constructor(options){this.options=options}open(){const btn=document.createElement("button");btn.textContent="Complete test signature";btn.onclick=()=>{btn.remove();this.options.events.completed()};document.body.append(btn)}}`});
   if(url==="https://js.stripe.com/dahlia/stripe.js")return r.fulfill({contentType:"text/javascript",body:`window.Stripe=()=>({createEmbeddedCheckoutPage:async o=>{await o.fetchClientSecret();return {mount:el=>{const b=document.createElement("button");b.textContent="Submit test deposit";b.onclick=o.onComplete;el.append(b)},destroy:()=>document.getElementById("checkout").replaceChildren()}}})`});
   throw Error("Unexpected external request: "+url.split("?")[0]);
  });
  await page.goto(origin+"/sign/"+id+"#access="+access);
  await page.getByRole("button",{name:"Review and sign"}).click();
  assert.equal(new URL(page.url()).hash,"");
  assert.equal(pays,0);
  await page.getByText("Complete test signature").click();
  await page.getByText("Your signature was submitted.",{exact:false}).waitFor();
  assert.equal(pays,0);
  verified=true;await page.getByRole("button",{name:"Check signature status"}).click();
  await page.getByRole("button",{name:"View booking payment"}).click();
  await page.getByText("Booking deposit · $300.00").waitFor();
  await page.getByRole("button",{name:"Submit test deposit"}).click();
  recorded=true;await page.getByRole("button",{name:"Check receipt"}).click();
  await page.getByText("WGOS recorded your test payment.",{exact:false}).waitFor();
  confirmed=true;
  await page.getByRole("button",{name:"Check booking confirmation"}).click();
  await page.getByText("The booking team confirmed the engagement in your signed test agreement.").waitFor();
  assert.equal(pays,3);assert.equal(new URL(page.url()).origin,origin);assert.deepEqual(errors,[]);
  console.log("Mobile browser passed: one private link, embedded signing, delayed confirmation, checkout, receipt. "+reads+" agreement reads.");
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
