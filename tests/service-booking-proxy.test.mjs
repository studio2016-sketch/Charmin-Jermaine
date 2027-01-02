import test from "node:test";import assert from "node:assert/strict";import {handleServiceBooking} from "../lib/service-booking-proxy.mjs";
import { POST } from "../api/service-booking.mjs";
const site="https://brand-fixture.vercel.app",api="https://wgos-integration-staging-fixture.vercel.app",id="00000000-0000-4000-8000-000000000001",access="a".repeat(43),brand="charminJermaine";
const env={VERCEL_ENV:"preview",WGOS_SERVICE_BOOKING_SITE_SANDBOX_ENABLED:"true",WGOS_SERVICE_BOOKING_SITE_ORIGIN:site,WGOS_SERVICE_BOOKING_API_ORIGIN:api};
test("the serverless entry loads as native ESM with booking disabled by default", async () => {
 const response = await POST(new Request(site + "/api/service-booking", {method:"POST"}));
 assert.equal(response.status, 404);
});
const req=(body={agreementId:id,access},origin=site)=>new Request(site+"/api/service-booking",{method:"POST",headers:{"content-type":"application/json",origin},body:JSON.stringify(body)});
test("rejects production, wrong origin, client price and cross-brand override",async()=>{
 let calls=0;const mock=async()=>{calls++;throw Error("unexpected")};
 for(const [r,e] of [[req(),{...env,VERCEL_ENV:"production"}],[req({agreementId:id,access},"https://other.example.test"),env],[req({agreementId:id,access,brand:"dionnesBoutique"}),env],[req({agreementId:id,access,amount:1}),env],[req(),{...env,WGOS_SERVICE_BOOKING_API_ORIGIN:"https://wgos.app"}]])assert.ok((await handleServiceBooking(r,e,mock)).status>=400);
 assert.equal(calls,0);
});
test("pins brand and validates test checkout evidence",async()=>{
 const booking={brandId:brand,agreementId:id,mode:"TEST",bookingConfirmed:false,amountMinor:50000,currency:"USD",paymentKind:"DEPOSIT",sessionId:"cs_test_fixture",state:"PAYMENT_OPEN",embeddedCheckout:{publishableKey:"pk_test_fixture",clientSecret:"cs_test_fixture_secret_fixture"},unexpected:"not forwarded"};
 const r=await handleServiceBooking(req(),env,async(url,options)=>{assert.equal(url,api+"/api/public/service-bookings/"+id);assert.deepEqual(JSON.parse(options.body),{brand,access});assert.equal(options.redirect,"error");assert.equal(options.headers["x-wgos-booking-origin"],site);return Response.json({ok:true,booking})});
 assert.equal(r.status,200);const j=await r.json();assert.equal(j.booking.brandId,brand);assert.equal(j.booking.unexpected,undefined);
 assert.equal((await handleServiceBooking(req(),env,async()=>Response.json({ok:true,booking:{...booking,brandId:"other"}}))).status,503);
 const confirmed=state=>handleServiceBooking(req(),env,async()=>Response.json({ok:true,booking:{...booking,state,bookingConfirmed:true}}));
 assert.equal((await confirmed("PAYMENT_OPEN")).status,503);
 const recorded=await (await confirmed("PAYMENT_RECORDED")).json();
 assert.equal(recorded.booking.bookingConfirmed,true);
 assert.equal(recorded.booking.embeddedCheckout,undefined);
});

test("agreement review uses the same private link and never opens a payment",async()=>{
 const body={agreementId:id,access,action:"agreement"};
 const ready={mode:"TEST",brandId:brand,agreementId:id,title:"Sample show",state:"READY_TO_SIGN",signingUrl:"https://www.signwell.com/docs/test/"};
 const upstream=agreement=>async(url,options)=>{
  assert.deepEqual(JSON.parse(options.body),{brand,access,action:"agreement"});
  return Response.json({ok:true,agreement});
 };
 const readyResponse=await handleServiceBooking(req(body),env,upstream(ready));
 assert.equal((await readyResponse.json()).agreement.signingUrl,ready.signingUrl);
 for(const changed of [{brandId:"other"},{mode:"LIVE"},{agreementId:"other"},{signingUrl:"https://example.test/docs/test"}]){
  assert.equal((await handleServiceBooking(req(body),env,upstream({...ready,...changed}))).status,503);
 }
 const signed=await handleServiceBooking(req(body),env,upstream({...ready,state:"SIGNED"}));
 assert.equal((await signed.json()).agreement.signingUrl,undefined);
});

test("sends the private preview credential only to the paired WGOS project",async()=>{
 const body={agreementId:id,access,action:"agreement"};
 const paired="https://wgos-integrat-git-ec14e5-team-3-ku-mv-7i9yosu-hct-hc-gah-ap-1-q.vercel.app";
 let calls=0;
 const upstream=async(url,options)=>{
  calls++;
  assert.equal(url,paired+"/api/public/service-bookings/"+id);
  assert.equal(options.headers["x-vercel-protection-bypass"],"internal-fixture");
  return Response.json({ok:true,agreement:{mode:"TEST",brandId:brand,agreementId:id,title:"Rehearsal",state:"PREPARING"}});
 };
 const protectedEnv={...env,WGOS_BOOKING_PREVIEW_AUTH:"internal-fixture"};
 assert.equal((await handleServiceBooking(req(body),protectedEnv,upstream)).status,503);
 assert.equal(calls,0);
 assert.equal((await handleServiceBooking(req(body),{...protectedEnv,WGOS_SERVICE_BOOKING_API_ORIGIN:paired},upstream)).status,200);
 assert.equal(calls,1);
});
