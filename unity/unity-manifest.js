// Update only size/SHA-256 of actually replaced bundle entries in a matching manifest.
export function readUnityManifest(path,source){
 const data=JSON.parse(source.replace(/^\ufeff/,''));
 if(!data||!Array.isArray(data.files)||!Number.isSafeInteger(data.bytes)||data.files.some(x=>typeof x.path!=='string'||!Number.isSafeInteger(x.size)||!/^[0-9a-f]{64}$/i.test(x.sha256)))throw Error('Manifest Unity không đúng cấu trúc.');
 if(data.files.reduce((sum,x)=>sum+x.size,0)!==data.bytes)throw Error('Tổng kích thước trong manifest không khớp.');
 return {path,source};
}
async function hash(bytes){
 const result=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(result),x=>x.toString(16).padStart(2,'0')).join('');
}
export async function updateUnityManifest(manifest,changes){
 const checked=readUnityManifest(manifest.path,manifest.source),json=JSON.parse(checked.source.replace(/^\ufeff/,''));
 const prefix=checked.path.slice(0,checked.path.lastIndexOf('/')+1);
 let updated=0;
 for(const change of changes){
  if(!change.path.startsWith(prefix))continue;
  const path=change.path.slice(prefix.length);
  const item=json.files.find(e=>e.path===path);
  if(!item)continue;
  if(item.size!==change.original.length||item.sha256.toLowerCase()!==await hash(change.original))throw Error('Manifest không khớp với gói '+path+'. Hãy nhập đúng APK gốc.');
  item.size=change.output.length;item.sha256=await hash(change.output);updated++;
 }
 if(!updated)return null;
 json.bytes=json.files.reduce((sum,x)=>sum+x.size,0);
 return {name:checked.path,data:new TextEncoder().encode(JSON.stringify(json))};
}
