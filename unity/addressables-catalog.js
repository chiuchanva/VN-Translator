// Update the actual CRC and stored byte count of edited local UnityFS bundles in
// supported Addressables binary catalogs. Never disable existing checks or
// rewrite names, dependencies, hashes, unrelated records, or unsupported files.
import {crc32} from '../aio/zip.js';
import {readUnityFS} from './parsers/unityfs.js';
const te=new TextEncoder(),td=new TextDecoder(),dv=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
function find(b,needle){const out=[];outer:for(let i=0;i<=b.length-needle.length;i++){if(b[i]!==needle[0])continue;for(let j=1;j<needle.length;j++)if(b[i+j]!==needle[j])continue outer;out.push(i)}return out}
const check=(x,msg='Catalog Addressables không khớp cấu trúc đã hỗ trợ. Không sửa catalog để tránh hỏng game.')=>{if(!x)throw Error(msg)};
export function updateAddressablesCatalog(catalog,bundleChanges){
 const raw=catalog?.bytes instanceof Uint8Array?catalog.bytes:new Uint8Array(catalog?.bytes||[]);
 const d=dv(raw);check(raw.length>=36&&d.getUint32(0,true)===0x0de38942&&d.getUint32(4,true)===2);const changed=raw.slice(),w=dv(changed);let count=0;
 for(const item of bundleChanges){
  if(!/(?:^|\/)aa\//i.test(item.path))continue;
  const base=item.path.split('/').at(-1),hash=base.match(/_([0-9a-f]{32})\.bundle$/i)?.[1];check(hash,'Tên bundle không có hash đã nhận diện: '+base);
  const name=te.encode(base),names=find(raw,name).filter(i=>i>=4&&d.getUint32(i-4,true)===name.length);check(names.length===1,'Không xác định duy nhất bundle trong catalog: '+base);
  const h=Uint8Array.from(hash.match(/../g),s=>parseInt(s,16)),hs=find(raw,h);check(hs.length===1);
  const isRange=Number.isSafeInteger(item.originalCRC)&&Number.isSafeInteger(item.outputCRC)&&Number.isSafeInteger(item.originalSize)&&Number.isSafeInteger(item.outputSize);
  const oldCRC=isRange?item.originalCRC:crc32(readUnityFS(item.original).data),newCRC=isRange?item.outputCRC:crc32(readUnityFS(item.output).data),oldSize=isRange?item.originalSize:item.original.length,newSize=isRange?item.outputSize:item.output.length;
  check(oldCRC>=0&&oldCRC<=0xffffffff&&newCRC>=0&&newCRC<=0xffffffff&&oldSize>0&&oldSize<=0xffffffff&&newSize>0&&newSize<=0xffffffff);
  const pointer=Uint8Array.of(hs[0]&255,(hs[0]>>>8)&255,(hs[0]>>>16)&255,(hs[0]>>>24)&255);
  const matches=find(raw,pointer).filter(i=>{
   if(i+16>raw.length||Math.abs(i-names[0])>512)return false;
   const label=d.getUint32(i+4,true);if(label<4||label+32>raw.length||d.getUint32(label-4,true)!==32||!/^[0-9a-f]{32}$/i.test(td.decode(raw.subarray(label,label+32))))return false;
   const crc=d.getUint32(i+8,true);return (crc===oldCRC||crc===0)&&d.getUint32(i+12,true)===oldSize;
  });
  check(matches.length===1,'CRC/kích thước catalog không khớp bundle gốc: '+base);const p=matches[0];
  if(d.getUint32(p+8,true)!==0)w.setUint32(p+8,newCRC,true);
  w.setUint32(p+12,newSize,true);count++;
 }
 return count?{name:catalog.path,data:changed,count}:null;
}
