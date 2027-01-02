const BRAND="charminJermaine";
const headers={"Content-Type":"application/json","Cache-Control":"no-store, private","X-Robots-Tag":"noindex, nofollow"};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
function settings(){
 if(process.env.VERCEL_ENV==="production"||process.env.ENTERTAINMENT_STORE_PREVIEW!=="1")return null;
 const secret=process.env.ENTERTAINMENT_PROXY_SECRET||"",base=process.env.ENTERTAINMENT_WGOS_PREVIEW_ORIGIN||"";
 if(secret.length<32||!base)return null;
 const u=new URL(base);
 if(u.protocol!=="https:"||u.origin!==u.href.replace(/\/$/,"")||["wgos.app","www.wgos.app"].includes(u.hostname))return null;
 return {base:u.origin,secret};
}

async function forward(req,method){
 try{
  const s=settings();if(!s)return json(method==="GET"?{enabled:false,items:[]}:{ok:false,error:"Store is not open."},method==="GET"?200:503);
  const op=new URL(req.url).searchParams.get("op")||"catalog";
  if((method==="GET"&&op!=="catalog")||(method==="POST"&&!["checkout","receipt","download"].includes(op)))return json({ok:false},400);
  const body=method==="POST"?await req.text():undefined;
  if(body&&new TextEncoder().encode(body).length>4096)return json({ok:false},413);
  const u=new URL("/api/public/entertainment/catalog",s.base);
  u.searchParams.set("brand",BRAND);u.searchParams.set("op",op);
  const r=await fetch(u,{method,headers:{"Content-Type":"application/json","Authorization":"Bearer "+s.secret},body,cache:"no-store",redirect:"error"});
  if(op==="download"&&r.ok){const disposition=r.headers.get("content-disposition")||'attachment; filename="download"';return new Response(r.body,{status:r.status,headers:{...headers,"Content-Type":"application/octet-stream","Content-Disposition":disposition,"X-Content-Type-Options":"nosniff"}});}
  return new Response(await r.text(),{status:r.status,headers});
 }catch{return json(method==="GET"?{enabled:false,items:[]}:{ok:false,error:"Store temporarily unavailable."},503);}
}
export async function GET(req){return forward(req,"GET")}
export async function POST(req){return forward(req,"POST")}
