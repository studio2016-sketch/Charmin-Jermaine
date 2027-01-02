const protectedBackend="https://wgos-integrat-git-ec14e5-team-3-ku-mv-7i9yosu-hct-hc-gah-ap-1-q.vercel.app";
const BRAND="charminJermaine";
const headers={"Cache-Control":"no-store, private","Content-Type":"application/json","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer"};
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
export async function handleServiceBooking(req,env=process.env,fetcher=fetch){
 if(env.VERCEL_ENV!=="preview"||env.WGOS_SERVICE_BOOKING_SITE_SANDBOX_ENABLED!=="true")return reply({ok:false,error:"SANDBOX_DISABLED"},404);
 try{
  const site=new URL(req.url).origin,upstream=env.WGOS_SERVICE_BOOKING_API_ORIGIN;
  if(site!==env.WGOS_SERVICE_BOOKING_SITE_ORIGIN||!/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(site)||req.headers.get("origin")!==site||req.headers.get("sec-fetch-site")==="cross-site")return reply({ok:false,error:"ORIGIN_REJECTED"},403);
  if(upstream!==protectedBackend && !/^https:\/\/wgos-integration-staging-[a-z0-9-]+\.vercel\.app$/.test(upstream||""))return reply({ok:false,error:"STAGING_UNAVAILABLE"},503);
  if(req.method!=="POST"||req.headers.get("content-type")?.split(";")[0]!=="application/json")return reply({ok:false,error:"INVALID_REQUEST"},400);
  const raw=await req.text();if(raw.length>512)return reply({ok:false,error:"INVALID_REQUEST"},400);
  const d=JSON.parse(raw);
  const reviewing=d?.action==="agreement";
  if(!d||Object.keys(d).length!==(reviewing?3:2)||!uuid(d.agreementId)||typeof d.access!=="string"||! /^[A-Za-z0-9_-]{43}$/.test(d.access))return reply({ok:false,error:"INVALID_REQUEST"},400);
  const routing={"content-type":"application/json","x-wgos-booking-origin":site};
  if(env.WGOS_BOOKING_PREVIEW_AUTH){
   if(upstream!==protectedBackend)return reply({ok:false,error:"STAGING_UNAVAILABLE"},503);
   routing["x-vercel-protection-bypass"]=env.WGOS_BOOKING_PREVIEW_AUTH;
  }
  const r=await fetcher(upstream+"/api/public/service-bookings/"+encodeURIComponent(d.agreementId),{method:"POST",headers:routing,body:JSON.stringify({brand:BRAND,access:d.access,...(reviewing?{action:"agreement"}:{})}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(25000)});
  if(!r.ok)return reply({ok:false,error:"BOOKING_UNAVAILABLE"},r.status===403?403:503);
  const result=await r.json(),b=result?.booking;
  if(reviewing){
   const a=result?.agreement;
   if(result?.ok!==true||a?.mode!=="TEST"||a.brandId!==BRAND||a.agreementId!==d.agreementId||
      typeof a.title!=="string"||!["PREPARING","VERIFYING","READY_TO_SIGN","SIGNED"].includes(a.state))
    return reply({ok:false,error:"AGREEMENT_UNAVAILABLE"},503);
   const agreement={brandId:BRAND,agreementId:d.agreementId,mode:"TEST",title:a.title,state:a.state};
   if(a.state==="READY_TO_SIGN"){
    const url=new URL(a.signingUrl);
    if(url.origin!=="https://www.signwell.com"||url.username||url.password||!url.pathname.startsWith("/docs/"))
     return reply({ok:false,error:"SIGNATURE_UNAVAILABLE"},503);
    agreement.signingUrl=url.href;
   }
   return reply({ok:true,agreement});
  }
  if(result?.ok!==true||b?.mode!=="TEST"||b.brandId!==BRAND||b.agreementId!==d.agreementId||typeof b.bookingConfirmed!=="boolean"||(b.bookingConfirmed&&b.state!=="PAYMENT_RECORDED")||b.currency!=="USD"||!Number.isSafeInteger(b.amountMinor)||b.amountMinor<=0||!["DEPOSIT","FULL_PAYMENT"].includes(b.paymentKind)||!/^cs_test_[A-Za-z0-9_]+$/.test(b.sessionId||"")||!["PAYMENT_OPEN","PAYMENT_PROCESSING","PAYMENT_RECORDED","REVIEW_REQUIRED"].includes(b.state))return reply({ok:false,error:"EVIDENCE_REJECTED"},503);
  const safe={brandId:b.brandId,agreementId:b.agreementId,mode:"TEST",bookingConfirmed:b.bookingConfirmed,amountMinor:b.amountMinor,currency:"USD",paymentKind:b.paymentKind,sessionId:b.sessionId,state:b.state};
  if(b.state==="PAYMENT_OPEN"){
   const e=b.embeddedCheckout;
   if(typeof e?.clientSecret!=="string"||!e.clientSecret.startsWith(b.sessionId+"_secret_")||typeof e?.publishableKey!=="string"||!/^pk_test_[A-Za-z0-9]+$/.test(e.publishableKey))return reply({ok:false,error:"CHECKOUT_UNAVAILABLE"},503);
   safe.embeddedCheckout={clientSecret:e.clientSecret,publishableKey:e.publishableKey};
  }
  return reply({ok:true,booking:safe});
 }catch{return reply({ok:false,error:"BOOKING_UNAVAILABLE"},503)}
}
