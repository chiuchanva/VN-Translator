// Rebuild only changed serialized nodes. All complete unaffected compressed
// blocks are copied byte-for-byte, never materializing the whole UnityFS.
import {openLargeBundle} from './naninovel-large.js';
import {compressUnityLZ4} from './unityfs.js';
import {crc32} from '../../aio/zip.js';
const ok=x=>{if(!x)throw Error('Không thể xác minh bản vá UnityFS lớn.')};
const te=new TextEncoder();
const num=(n,w)=>{const a=new Uint8Array(w),d=new DataView(a.buffer);if(w===8)d.setBigUint64(0,BigInt(n));else if(w===4)d.setUint32(0,n);else d.setUint16(0,n);return a};
const zs=s=>new Uint8Array([...te.encode(s),0]);
const concat=p=>{const b=new Uint8Array(p.reduce((s,x)=>s+x.length,0));let at=0;for(const a of p){b.set(a,at);at+=a.length}return b};
export async function bundleCRC(blob,onProgress=async()=>{}){
 const b=await openLargeBundle(blob);let crc=0;
 for(let i=0;i<b.blocks.length;i++){const x=b.blocks[i];crc=crc32(await b.fetch(x.off,x.len),crc);if(i%128===0)await onProgress('Đang kiểm tra CRC gói Unity…')}
 return crc;
}
export async function repackRange(blob,b,replacements){
 const ordered=[...b.nodes].sort((a,c)=>a.off-c.off);ok(new Set(ordered.map(n=>n.name)).size===ordered.length);for(let i=1;i<ordered.length;i++)ok(ordered[i-1].off+ordered[i-1].len<=ordered[i].off);
 const targets=[...replacements].map(([i,bytes])=>({node:b.nodes[i],i,bytes})).sort((a,c)=>a.node.off-c.node.off);
 const desc=[],pieces=[],nodes=b.nodes.map(n=>({...n}));let cursor=0,delta=0;
 const mode=b.flags&63;ok([0,2,3].includes(mode));
 const dataMode=b.blocks.some(x=>(x.f&63)===3)?3:b.blocks.some(x=>(x.f&63)===2)?2:0;
 function encode(bytes){
  for(let p=0;p<bytes.length;p+=131072){const raw=bytes.subarray(p,p+131072),c=dataMode?compressUnityLZ4(raw):raw,packed=c.length<raw.length?c:raw;desc.push([raw.length,packed.length,packed===raw?0:dataMode]);pieces.push(packed)}
 }
 async function unchanged(a,z){
  for(const x of b.blocks){
   if(x.off+x.len<=a)continue;if(x.off>=z)break;
   const p=Math.max(a,x.off),q=Math.min(z,x.off+x.len);if(p>=q)continue;
   if(p===x.off&&q===x.off+x.len){desc.push([x.len,x.cl,x.f]);pieces.push(blob.slice(x.cp,x.cp+x.cl))}
   else encode(await b.fetch(p,q-p))
  }
 }
 for(const {node,bytes} of targets){ok(node.off>=cursor);await unchanged(cursor,node.off);encode(bytes);cursor=node.off+node.len;delta+=bytes.length-node.len;}
 await unchanged(cursor,b.total);
 ok(desc.reduce((a,x)=>a+x[0],0)===b.total+delta);
 for(const n of nodes){n.off+=targets.reduce((d,t)=>d+(t.node.off+t.node.len<=n.off?t.bytes.length-t.node.len:0),0);const target=targets.find(t=>t.node.name===n.name);if(target)n.len=target.bytes.length;}
 const metadata=concat([new Uint8Array(16),num(desc.length,4),...desc.flatMap(([s,c,f])=>[num(s,4),num(c,4),num(f,2)]),num(nodes.length,4),...nodes.flatMap(n=>[num(n.off,8),num(n.len,8),num(n.flags,4),zs(n.name)])]);
 const packedMeta=mode?compressUnityLZ4(metadata):metadata,flags=b.flags,end=!!(flags&0x80);
 let header=concat([zs('UnityFS'),num(b.format,4),zs(b.packer),zs(b.revision),num(0,8),num(packedMeta.length,4),num(metadata.length,4),num(flags,4)]),at=header.length-20;
 if(b.format>=7)header=concat([header,new Uint8Array((16-header.length%16)%16)]);
 const pad=new Uint8Array(flags&0x200?(16-(header.length+(end?0:packedMeta.length))%16)%16:0);
 const size=header.length+packedMeta.length+pad.length+desc.reduce((a,x)=>a+x[1],0);new DataView(header.buffer).setBigUint64(at,BigInt(size));
 const out=new Blob(end?[header,pad,...pieces,packedMeta]:[header,packedMeta,pad,...pieces]);ok(out.size===size);
 const reread=await openLargeBundle(out);ok(reread.nodes.length===nodes.length&&reread.nodes.every((n,i)=>n.name===nodes[i].name&&n.flags===nodes[i].flags&&n.off===nodes[i].off&&n.len===nodes[i].len));
 for(const {i,bytes} of targets){const n=reread.nodes[i],r=await reread.fetch(n.off,n.len);ok(r.length===bytes.length&&r.every((v,j)=>v===bytes[j]));}
 return out;
}
