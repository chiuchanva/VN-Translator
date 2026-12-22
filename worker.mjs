const security={'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'strict-origin-when-cross-origin','Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=()','Strict-Transport-Security':'max-age=31536000; includeSubDomains; preload'};
function send(data,status,extra={}){
 const headers=new Headers(extra);for(const [k,v] of Object.entries(security))headers.set(k,v);
 return new Response(data,{status,headers})
}
export default {
 async fetch(request,env,ctx){
  const url=new URL(request.url);
  let key;
  try{key=decodeURIComponent(url.pathname)}catch{return send('Invalid URL',400)}
  if(Object.hasOwn(router,key)){
   const fn=router[key][request.method];
   if(!fn)return send('Method not allowed',405);
   const result=await fn({request,env,params:{},waitUntil:p=>ctx.waitUntil(p)});
   const headers=new Headers(result.headers);headers.set('Cache-Control','no-store');
   return send(result.body,result.status,headers)
  }
  if(!['GET','HEAD'].includes(request.method))return send('Method not allowed',405);
  if(assets[key+'/index.html']){url.pathname+='/';return Response.redirect(url.href,308)}
  if(key.endsWith('/'))key+='index.html';
  if(['/aio/index.html','/aio/pro.html','/aio/pro'].includes(key)&&['unity','godot'].includes(url.searchParams.get('engine'))){
   const engine=url.searchParams.get('engine');url.searchParams.delete('engine');url.pathname='/'+engine+'/';return Response.redirect(url.href,302);
  }
  const asset=assets[key]||assets[key+'.html'];
  if(!asset)return send('Not found',404);
  const headers={'Content-Type':asset[1],'Cache-Control':key.startsWith('/api/')||/\.(?:html|js|css)$/.test(key)?'no-store':'private, no-cache'};
  if(request.method==='HEAD')return send(null,200,headers);
  const binary=atob(blobs[asset[0]]),data=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)data[i]=binary.charCodeAt(i);
  return send(data,200,headers)
 }
}
