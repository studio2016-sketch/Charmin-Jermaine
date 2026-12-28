import {randomBytes} from "node:crypto";
const upstream=process.env.CJ_PORTAL_UPSTREAM_URL||"https://wgos.app/api/public/cj-founders",cookieName="__Host-cj_fan",challengeName="__Host-cj_challenge";
const jsonHeaders={"Content-Type":"application/json","Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
function reply(body,status=200,headers={}){return new Response(JSON.stringify(body),{status,headers:{...jsonHeaders,...headers}})}
function cookie(req,name=cookieName){return (req.headers.get("cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith(name+"="))?.slice(name.length+1)||""}
function sessionCookie(v,maxAge){return cookieName+"="+v+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age="+maxAge}
async function proxy(req,action,body){
const secret=process.env.CJ_PORTAL_PROXY_SECRET;if(!secret||secret.length<32)return reply({ok:false,error:"The collection service is not yet open."},503);
const token=cookie(req);const binding=action==="request-link"?randomBytes(32).toString("hex"):cookie(req,challengeName);const headers={"Accept":"application/json","X-CJ-Proxy":secret};
if(/^[a-f0-9]{64}$/.test(binding))headers["X-CJ-Login-Binding"]=binding;
if(/^[a-f0-9]{64}$/.test(token))headers.Authorization="Bearer "+token;
const ip=(req.headers.get("x-vercel-forwarded-for")||"").split(",")[0].trim();if(ip)headers["X-CJ-Client-IP"]=ip.slice(0,80);
const url=new URL(upstream);if(url.protocol!=="https:"||url.username||url.password||url.hash||url.search)return reply({ok:false,error:"The collection service is not yet open."},503);if(body===undefined)url.searchParams.set("action",action);
if(action==="media"){const id=new URL(req.url).searchParams.get("id")||"";if(!/^[a-zA-Z0-9_-]{1,80}$/.test(id))return reply({ok:false,error:"Invalid media."},400);url.searchParams.set("id",id);const range=req.headers.get("range");if(range&&/^bytes=\d*-\d*$/.test(range))headers.Range=range}
const init={method:body===undefined?"GET":"POST",headers,cache:"no-store",redirect:"error"};if(body!==undefined){headers["Content-Type"]="application/json";init.body=JSON.stringify(body)}
const r=await fetch(url,init);
if(action==="media"&&r.ok){const type=r.headers.get("content-type")||"";if(!/^(image\/(jpeg|png|webp|avif)|video\/(mp4|webm))(;|$)/i.test(type))return reply({ok:false,error:"Media unavailable."},404);const h={...jsonHeaders,"Content-Type":type};for(const k of ["content-length","content-range","accept-ranges"])if(r.headers.has(k))h[k]=r.headers.get(k);return new Response(r.body,{status:r.status,headers:h})}
let data;try{data=await r.json()}catch{return reply({ok:false,error:"The collection service is temporarily unavailable."},502)}
const out={};if(action==="request-link"&&r.ok&&data.ok)out["Set-Cookie"]=challengeName+"="+binding+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=900";if(action==="verify"&&r.ok&&data.ok&&/^[a-f0-9]{64}$/.test(data.session||""))out["Set-Cookie"]=sessionCookie(data.session,604800);if(action==="logout")out["Set-Cookie"]=sessionCookie("",0);delete data.session;return reply(data,r.status,out)
}
export async function GET(req){try{const action=new URL(req.url).searchParams.get("action")||"";if(!["catalog","status","media"].includes(action))return reply({ok:false,error:"Not found."},404);return await proxy(req,action)}catch{return reply({ok:false,error:"The collection service is temporarily unavailable."},503)}}
export async function POST(req){try{const origin=req.headers.get("origin");if(!origin||origin!==new URL(req.url).origin)return reply({ok:false,error:"Invalid request origin."},403);if(!/^application\/json(?:;|$)/i.test(req.headers.get("content-type")||""))return reply({ok:false,error:"Invalid request type."},415);const text=await req.text();if(text.length>16000)return reply({ok:false,error:"Request too large."},413);const body=JSON.parse(text);if(!body||!["request-link","verify","subscribe","checkout","billing","logout"].includes(body.action))return reply({ok:false,error:"Not found."},404);return await proxy(req,body.action,body)}catch{return reply({ok:false,error:"The collection service is temporarily unavailable."},503)}}
