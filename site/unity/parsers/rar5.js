// RAR 5.0 structural reader (RARLAB technical specification).
// Use Blob slices; never place an entire multi-GB archive in JS/WASM memory.
import {crc32} from '../../aio/zip.js';
const signature=Uint8Array.of(82,97,114,33,26,7,1,0);
const assert=(x,msg='Cấu trúc RAR bị lỗi hoặc chưa hỗ trợ.')=>{if(!x)throw Error(msg)};
const dv=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
function vint(b,c){let v=0,factor=1;for(let i=0;i<8;i++){assert(c.p<b.length);const a=b[c.p++];v+=(a&127)*factor;assert(Number.isSafeInteger(v));if(a<128)return v;factor*=128}throw Error('RAR có số quá lớn.')}
function block(type){const s=Uint8Array.of(3,type,0,0),out=new Uint8Array(8);dv(out).setUint32(0,crc32(s),true);out.set(s,4);return out}
const safePath=p=>p&&!p.startsWith('/')&&!/[\\\x00-\x1f:]/.test(p)&&p.split('/').every(x=>x&&x!=='.'&&x!=='..')&&!/(?:^|\/)__MACOSX(?:\/|$)/i.test(p);
const equal=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
async function decodeOne(blob,expected){
 if(typeof Worker==='undefined'){const {decodeRarMember}=await import('./rar-decode.js');return decodeRarMember(blob,expected)}
 const w=new Worker(new URL('./rar-worker.js',import.meta.url),{type:'module'});
 try{return await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Giải nén RAR quá lâu. Hãy giải nén ngoài rồi mở thư mục.')),60000);w.onmessage=({data})=>{clearTimeout(timer);data.error?reject(Error(data.error)):resolve(data.bytes)};w.onerror=()=>{clearTimeout(timer);reject(Error('Không khởi động được bộ giải nén RAR.'))};w.postMessage({blob,expected})})}finally{w.terminate()}
}
export async function isRar5(file){return equal(new Uint8Array(await file.slice(0,8).arrayBuffer()),signature)}
// Android's document provider can make each Blob.slice read expensive.
// Mobile reads a single sequential stream, discarding compressed/media data
// in bounded chunks. Desktop keeps the efficient seek-based header scan.
function streamHeaderReader(file,progress){
 const reader=file.stream().getReader();let chunk=new Uint8Array(),at=0,pos=0,nextProgress=0;
 async function available(){
  while(at===chunk.length){const v=await reader.read();assert(!v.done,'RAR bị cắt khi đọc dữ liệu.');chunk=v.value;at=0;}
 }
 async function advance(n,copy){
  const out=copy?new Uint8Array(n):null;let used=0;
  while(used<n){await available();const count=Math.min(n-used,chunk.length-at);
   if(out)out.set(chunk.subarray(at,at+count),used);
   at+=count;pos+=count;used+=count;
   if(!copy&&pos>=nextProgress){nextProgress=pos+4*1024*1024;await progress(pos);}
  }
  return out;
 }
 return {async header(p){
  assert(p>=pos&&p<=file.size);await advance(p-pos,false);
  const pre=await advance(4,true),v=[];let size=0,factor=1,ok=false;
  for(let i=0;i<3;i++){const b=(await advance(1,true))[0];v.push(b);size+=(b&127)*factor;if(b<128){ok=true;break}factor*=128}
  assert(ok&&size>0&&size<=2*1024*1024&&pos+size<=file.size);
  const body=await advance(size,true),all=new Uint8Array(4+v.length+size);all.set(pre);all.set(v,4);all.set(body,4+v.length);
  return {all,c:{p:4+v.length}};
 },close:()=>reader.cancel().catch(()=>{})}
}
export async function readRar5Directory(file,onProgress=async()=>{},{sequential=file.size>=32*1024*1024&&/Android|iPhone|iPad|Mobile/i.test(globalThis.navigator?.userAgent||'')}={}){
 const read=async(p,n)=>{assert(Number.isSafeInteger(p)&&Number.isSafeInteger(n)&&p>=0&&n>=0&&p+n<=file.size);return new Uint8Array(await file.slice(p,p+n).arrayBuffer())};
 assert(await isRar5(file),'Chỉ hỗ trợ RAR5 không chia phần. Hãy giải nén RAR cũ rồi mở thư mục game.');
 const entries=[],seen=new Set();let p=8,main=false,ended=false,lastProgress=0;
 const report=async(pos,force=false)=>{const now=Date.now();if(force||now-lastProgress>=350){lastProgress=now;await onProgress('Đang đọc RAR: '+Math.min(100,Math.floor(pos/file.size*100))+'% · '+entries.length+' tệp');}};
 const stream=sequential?streamHeaderReader(file,report):null;
 try{
 for(let i=0;i<30000&&p<file.size;i++){
  const start=p;
  let all,c;
  if(stream){({all,c}=await stream.header(p));}
  else{
   // Usually the whole header fits in this first read, halving I/O calls.
   const h=await read(p,Math.min(1024,file.size-p));assert(h.length>=6);c={p:4};const size=vint(h,c);assert(size<=2*1024*1024&&size>0);
   const n=c.p+size;all=n<=h.length?h.subarray(0,n):await read(p,n);
  }
  assert(crc32(all.subarray(4))===dv(all).getUint32(0,true),'CRC tiêu đề RAR không khớp.');
  const headerEnd=p+all.length,type=vint(all,c),flags=vint(all,c),extra=flags&1?vint(all,c):0,packed=flags&2?vint(all,c):0;assert(extra<=all.length-c.p&&headerEnd+packed<=file.size);
  if(type===4)throw Error('RAR có mật khẩu. Hãy giải nén rồi mở thư mục.');
  if(type===1){assert(!main);main=true;const f=vint(all,c);assert(!(f&7),'RAR solid hoặc chia nhiều phần: hãy giải nén rồi Open Folder.')}
  else if(type===2){
   assert(main);const ff=vint(all,c),length=vint(all,c);vint(all,c);if(ff&2)c.p+=4;let crc=null;if(ff&4){assert(c.p+4<=all.length);crc=dv(all).getUint32(c.p,true);c.p+=4}
   const comp=vint(all,c);vint(all,c);const nl=vint(all,c);assert(nl<=4096&&c.p+nl<=all.length-extra);const path=new TextDecoder('utf-8',{fatal:true}).decode(all.subarray(c.p,c.p+nl));c.p+=nl;
   let unsupported=(ff&9)!==0||(flags&0x18)!==0||(comp&0x40)!==0||(comp&63)!==0||((comp>>>10)&15)>9||crc===null;
   // Reject encrypted or redirected entries. Additional harmless time/hash
   // records are not interpreted and are retained for decompression.
   let ep=all.length-extra;while(ep<all.length){const ec={p:ep},len=vint(all,ec),end=ec.p+len;assert(len>0&&end<=all.length);const et=vint(all,ec);if(et===1||et===5)unsupported=true;ep=end}
   if(!(ff&1)&&safePath(path)){
    assert(!seen.has(path),'RAR có tên tệp trùng.');seen.add(path);
    entries.push({path,length,packed,crc,method:(comp&0x380)?8:0,start,headerEnd,unsupported});
   }
  }else if(type===5){ended=true;break}
  else if(type!==3&&!(flags&4))throw Error('Khối RAR chưa hỗ trợ.');
  p=headerEnd+packed;await report(p);
 }
 }finally{if(stream)await stream.close();}
 assert(main&&ended,'RAR chưa đầy đủ hoặc có quá nhiều tệp.');await report(file.size,true);
 const inflate=async(e,limit)=>{assert(!e.unsupported&&e.length>0&&e.length<=limit&&e.packed<=limit,'Mục RAR quá lớn, mã hóa hoặc nén chưa hỗ trợ: '+e.path);
  if(e.method===0){assert(e.packed===e.length);const bytes=await read(e.headerEnd,e.length);assert(crc32(bytes)===e.crc);return bytes}
  const mini=new Blob([signature,block(1),file.slice(e.start,e.headerEnd+e.packed),block(5)]);
  return decodeOne(mini,{path:e.path,length:e.length,crc:e.crc});
 };
 const storedBlob=async e=>{assert(!e.unsupported&&e.method===0&&e.length===e.packed);return file.slice(e.headerEnd,e.headerEnd+e.length)};
 return {entries,inflate,storedBlob};
}
