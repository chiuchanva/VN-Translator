// Verified typed ScriptableObject schemas containing locale-tagged records.
// Only value fields are exposed, never record keys, locale IDs or source hashes.
import {localeTag} from './locale-policy.js';
const td=new TextDecoder('utf-8',{fatal:true}),te=new TextEncoder();
const assert=x=>{if(!x)throw Error('Cấu trúc bảng ngôn ngữ không khớp.')};
export function readLocalizedRecords(body,kind){
 const d=new DataView(body.buffer,body.byteOffset,body.byteLength);let p=28;
 const readU=()=>{assert(p+4<=body.length);const n=d.getUint32(p,true);p+=4;return n};
 const readS=()=>{const at=p,n=readU();assert(n<=1048576&&p+n<=body.length);const t=td.decode(body.subarray(p,p+n));p=(p+n+3)&~3;assert(p<=body.length&&!t.includes('\0'));return {t,at}};
 const name=readS().t,rows=[],seen=new Set(),records=[];
 assert(name&&name.length<=256);
 function cell(key,lang,value,hash){
  assert(key&&key.length<=512&&localeTag(lang)&&/^[a-f0-9]{64}$|^$/i.test(hash));
  const id=key+'|'+lang.toLowerCase();assert(!seen.has(id));seen.add(id);
  records.push({key,lang,value:value.t,hash});
  if(localeTag(lang)!=='en')return;
  const s=value.t.trim();if(!s)return;
  rows.push({s,old:s,sub:te.encode(value.t.slice(0,value.t.length-value.t.trimStart().length)).length,fieldOffset:value.at,key:id,lang:'en',declaredLocale:'en',ch:kind==='story'?key.split('|')[0]:'Interface',group:kind==='story'?'Kịch bản':'Giao diện',ctx:key});
 }
 if(kind==='story'){
  const n=readU();assert(n>0&&n<=50000);
  for(let i=0;i<n;i++){
   const key=readS().t,lang=readS().t,val=readS(),hash=readS().t;
   assert(/^[^|]+\|[a-f0-9]{32}\|(?:OBJECTIVE|(?:DIALOGUE|CHOICE|[A-Z_]+):[a-f0-9]+)$/i.test(key));cell(key,lang,val,hash);
  }
 }else if(kind==='catalog'){
  const fallback=readS().t;assert(localeTag(fallback));
  const n=readU();assert(n>0&&n<=128);const langs=new Set();
  for(let i=0;i<n;i++){const lang=readS().t;assert(localeTag(lang)&&!langs.has(lang));langs.add(lang);readS();p+=36;assert(p<=body.length)}
  const count=readU();assert(count>0&&count<=30000);
  for(let i=0;i<count;i++){const key=readS().t;assert(/^[A-Za-z0-9_.:-]+$/.test(key));const k=readU();assert(k>0&&k<=n);for(let j=0;j<k;j++){const lang=readS().t;assert(langs.has(lang));cell(key,lang,readS(),readS().t)}}
 }else throw Error('Bảng chưa hỗ trợ.');
 assert(p===body.length);return {rows,records,name};
}
