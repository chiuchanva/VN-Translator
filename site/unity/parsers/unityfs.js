// UnityFS player bundles with standard uncompressed or LZ4/LZ4HC blocks.
// Read bounded metadata and data, preserve the serialized entries when rebuilding.
const td=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}),te=new TextEncoder();
const dv=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const align=(n,k)=>Math.ceil(n/k)*k;
const LIMIT=64*1024*1024;
function ok(test,msg='Cấu trúc gói Unity không hợp lệ.'){if(!test)throw Error(msg)}
export const isUnityFS=b=>b instanceof Uint8Array&&b.length>=8&&b[0]===85&&b[1]===110&&b[2]===105&&b[3]===116&&b[4]===121&&b[5]===70&&b[6]===83&&b[7]===0;
function join(parts){const size=parts.reduce((n,b)=>n+b.length,0);ok(size<=LIMIT+2*1024*1024,'Gói dữ liệu quá lớn.');const out=new Uint8Array(size);let p=0;for(const b of parts){out.set(b,p);p+=b.length}return out}
function zstr(s){return join([te.encode(s),new Uint8Array(1)])}
function num(n,width){const b=new Uint8Array(width),d=dv(b);if(width===8)d.setBigUint64(0,BigInt(n));else if(width===4)d.setUint32(0,n);else d.setUint16(0,n);return b}
function readZ(b,p){const e=b.indexOf(0,p);ok(e>=p&&e-p<=4096);return [td.decode(b.subarray(p,e)),e+1]}
function safeNum(n){ok(n<=BigInt(Number.MAX_SAFE_INTEGER));return Number(n)}
export function decompressUnityBlock(input,size,flag){
 ok(Number.isInteger(size)&&size>=0&&size<=LIMIT);
 const mode=flag&63;
 if(mode===0){ok(input.length===size);return input.slice()}
 if(mode!==2&&mode!==3)throw Error('Kiểu nén của gói Unity chưa hỗ trợ.');
 const out=new Uint8Array(size);let p=0,q=0;
 function length(n){if(n!==15)return n;let c;do{ok(p<input.length);c=input[p++];n+=c;ok(n<=size)}while(c===255);return n}
 while(p<input.length){
  const token=input[p++],lit=length(token>>4);ok(p+lit<=input.length&&q+lit<=size);
  out.set(input.subarray(p,p+lit),q);p+=lit;q+=lit;
  if(p===input.length)break;
  ok(p+2<=input.length);const distance=input[p]|input[p+1]<<8;p+=2;ok(distance>0&&distance<=q);
  const count=length(token&15)+4;ok(q+count<=size);
  for(let i=0;i<count;i++){out[q]=out[q-distance];q++}
 }
 ok(q===size&&p===input.length);
 return out;
}
// Standard independent LZ4 blocks, matching UnityFS mode 2/3 decoding.
// Greedy encoder observes LZ4's last-literals/last-match constraints and
// bounds every source reference to 16 bits. No game data is interpreted.
export function compressUnityLZ4(input){
 const n=input.length,dict=new Int32Array(65536).fill(-1),out=new Uint8Array(n+Math.ceil(n/255)+32);
 let p=0,anchor=0,z=0;
 const word=i=>(input[i]|input[i+1]<<8|input[i+2]<<16|input[i+3]<<24)>>>0;
 const hash=i=>Math.imul(word(i),0x9e3779b1)>>>16;
 const length=n=>{for(;n>=255;n-=255)out[z++]=255;out[z++]=n};
 function emit(literals,distance,match){
  const ml=match?match-4:0;out[z++]=(Math.min(literals,15)<<4)|Math.min(ml,15);
  if(literals>=15)length(literals-15);
  out.set(input.subarray(anchor,anchor+literals),z);z+=literals;
  if(match){out[z++]=distance&255;out[z++]=distance>>>8;if(ml>=15)length(ml-15);}
 }
 while(p<=n-12){
  const k=hash(p),prev=dict[k];dict[k]=p;
  if(prev<0||p-prev>65535||word(prev)!==word(p)){p++;continue}
  let end=p+4;while(end<n-5&&input[prev+end-p]===input[end])end++;
  const count=end-p;emit(p-anchor,p-prev,count);
  for(let j=p+1;j<end&&j<=n-12;j++)dict[hash(j)]=j;
  p=end;anchor=p;
 }
 emit(n-anchor,0,0);return out.slice(0,z);
}
export function readUnityFS(b){
 ok(isUnityFS(b),'Tệp không phải gói Unity hợp lệ.');
 ok(b.length<=LIMIT,'Gói Unity quá lớn; hãy chọn riêng gói văn bản.');
 const d=dv(b),format=d.getUint32(8);ok(format===6||format===7||format===8,'Dạng gói Unity này chưa được hỗ trợ.');
 let p=12,packer,revision;[packer,p]=readZ(b,p);[revision,p]=readZ(b,p);
 ok(p+20<=b.length);const size=safeNum(d.getBigUint64(p)),packed=d.getUint32(p+8),rawSize=d.getUint32(p+12),flags=d.getUint32(p+16);p+=20;
 ok(size===b.length&&rawSize<=8*1024*1024&&packed<=b.length&&(flags&0x40)!==0);
 // 0x200 on older generations may encode encryption, not padding: refuse it.
 ok(!(flags&0x200)||format===8,'Gói Unity có cấu trúc nén/bảo vệ chưa hỗ trợ.');
 if(format>=7)p=align(p,16);
 const metadataAt=flags&0x80?size-packed:p;
 ok(metadataAt>=p&&metadataAt+packed<=size);
 let dataStart=flags&0x80?p:p+packed;const dataEnd=flags&0x80?metadataAt:size;if(flags&0x200)dataStart=align(dataStart,16);
 const info=decompressUnityBlock(b.subarray(metadataAt,metadataAt+packed),rawSize,flags);
 const m=dv(info);ok(info.length>=24);let q=16,offset=dataStart,total=0;
 const count=m.getUint32(q);q+=4;ok(count<=200000&&q+count*10+4<=info.length);
 const blocks=[];
 for(let i=0;i<count;i++){
  const raw=m.getUint32(q),comp=m.getUint32(q+4),f=m.getUint16(q+8);q+=10;
  ok(offset+comp<=dataEnd&&total+raw<=LIMIT);
  blocks.push({raw,comp,f,offset,total});offset+=comp;total+=raw;
 }
 ok(offset<=dataEnd);
 const n=m.getUint32(q);q+=4;ok(n<=20000);
 const nodes=[];
 for(let i=0;i<n;i++){
  ok(q+20<=info.length);const off=safeNum(m.getBigUint64(q)),len=safeNum(m.getBigUint64(q+8)),f=m.getUint32(q+16);q+=20;
  let name;[name,q]=readZ(info,q);ok(off+len<=total);nodes.push({off,len,flags:f,name});
 }
 const data=new Uint8Array(total);
 for(const block of blocks)data.set(decompressUnityBlock(b.subarray(block.offset,block.offset+block.comp),block.raw,block.f),block.total);
 const sorted=[...nodes].sort((a,b)=>a.off-b.off);for(let i=1;i<sorted.length;i++)ok(sorted[i-1].off+sorted[i-1].len<=sorted[i].off);
 return {format,packer,revision,nodes,data,flags,blockFlags:blocks.map(b=>b.f)};
}
export function buildUnityFS(bundle,replacements){
 const sorted=bundle.nodes.map((n,i)=>({...n,i})).sort((a,b)=>a.off-b.off),pieces=[],nodes=bundle.nodes.map(n=>({...n}));
 let old=0,p=0;
 for(const n of sorted){
  const gap=bundle.data.subarray(old,n.off);pieces.push(gap);p+=gap.length;
  const bytes=replacements.get(n.i)||bundle.data.subarray(n.off,n.off+n.len);
  nodes[n.i]={...nodes[n.i],off:p,len:bytes.length};
  pieces.push(bytes);p+=bytes.length;old=n.off+n.len;
 }
 pieces.push(bundle.data.subarray(old));const data=join(pieces);
 // Preserve the original compression family and metadata placement. A
 // changed local Addressables bundle should remain LZ4 when its original
 // used LZ4, rather than forcing the entire result into raw blocks.
 const flags=bundle.flags??(bundle.format===8?0x240:0x40);
 const metadataMode=flags&63;ok([0,2,3].includes(metadataMode));
 const blocks=[];
 for(let pos=0;pos<data.length;pos+=131072){
  const raw=data.subarray(pos,Math.min(pos+131072,data.length));
  const prior=bundle.blockFlags?.[Math.min(blocks.length,bundle.blockFlags.length-1)]??0,mode=prior&63;
  ok([0,2,3].includes(mode));
  const compressed=mode?compressUnityLZ4(raw):raw;
  const packed=compressed.length<raw.length?compressed:raw;
  blocks.push({raw:raw.length,packed,flag:(prior&~63)|(packed===raw?0:mode)});
 }
 const metadata=join([new Uint8Array(16),num(blocks.length,4),...blocks.flatMap(b=>[num(b.raw,4),num(b.packed.length,4),num(b.flag,2)]),num(nodes.length,4),...nodes.flatMap(n=>[num(n.off,8),num(n.len,8),num(n.flags,4),zstr(n.name)])]);
 const packedMeta=metadataMode?compressUnityLZ4(metadata):metadata;
 let header=join([zstr('UnityFS'),num(bundle.format,4),zstr(bundle.packer),zstr(bundle.revision),num(0,8),num(packedMeta.length,4),num(metadata.length,4),num(flags,4)]);
 const sizeOffset=header.length-20;if(bundle.format>=7)header=join([header,new Uint8Array(align(header.length,16)-header.length)]);
 const atEnd=!!(flags&0x80),prefixLen=header.length+(atEnd?0:packedMeta.length);
 const pad=new Uint8Array(flags&0x200?(16-prefixLen%16)%16:0);
 dv(header).setBigUint64(sizeOffset,BigInt(header.length+packedMeta.length+pad.length+blocks.reduce((n,b)=>n+b.packed.length,0)));
 return join(atEnd?[header,pad,...blocks.map(b=>b.packed),packedMeta]:[header,packedMeta,pad,...blocks.map(b=>b.packed)]);
}
