import {chooseSourceLocale,scriptLocale,exactPathLocale} from './single-locale.js';
// Range-based reader for large, standard UnityFS player data. No whole-file allocation.
import {decompressUnityBlock,isUnityFS} from './unityfs.js';
import {detectStructuredText,writeStructuredText,pathLanguage} from './structured-text.js';
import {parseUtageEnglish} from './utage-book.js';
import {parseI2English} from './i2-localization.js';
import {makeLocalizationDialog} from './localization.js';
import {prioritizeLocaleRows} from './locale-policy.js';
import {isScenarioDataPath,scanScenarioLines,scenarioCorpusLanguage,selectScenarioLines} from './scenario-lines.js';
import {readLocalizedRecords} from './localized-records.js';
const td=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}),te=new TextEncoder();
const dv=b=>new DataView(b.buffer,b.byteOffset,b.byteLength),align=n=>Math.ceil(n/4)*4;
function ok(x,s='Không đọc được cấu trúc kịch bản Unity này.'){if(!x)throw Error(s)}
function num(n){ok(n<=BigInt(Number.MAX_SAFE_INTEGER));return Number(n)}
function zs(b,p){const q=b.indexOf(0,p);ok(q>=p&&q-p<4096);return [td.decode(b.subarray(p,q)),q+1]}
function str(b,p){const d=dv(b);ok(p>=0&&p+4<=b.length);const n=d.getUint32(p,true),q=align(p+4+n);ok(q<=b.length);return {text:td.decode(b.subarray(p+4,p+4+n)),next:q,n}}
async function sha(b){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('')}
export async function openLargeBundle(blob){
 async function read(p,n){ok(Number.isSafeInteger(p)&&p>=0&&n>=0&&p+n<=blob.size);return new Uint8Array(await blob.slice(p,p+n).arrayBuffer())}
 const b=await read(0,Math.min(blob.size,512));ok(isUnityFS(b));
 const d=dv(b),v=d.getUint32(8);ok(v===6||v===7||v===8);let p=12,packer,revision;[packer,p]=zs(b,p);[revision,p]=zs(b,p);ok(p+20<=b.length);
 const size=num(d.getBigUint64(p)),packed=d.getUint32(p+8),raw=d.getUint32(p+12),flags=d.getUint32(p+16);p+=20;
 ok(size===blob.size&&raw<=8*1024*1024&&packed<=8*1024*1024&&(flags&64)&&(!(flags&0x200)||v===8));
 if(v>=7)p=Math.ceil(p/16)*16;
 const mp=flags&128?size-packed:p;let dp=flags&128?p:p+packed;
 if(flags&0x200)dp=Math.ceil(dp/16)*16;
 const dataEnd=flags&128?mp:size;
 const info=decompressUnityBlock(await read(mp,packed),raw,flags),m=dv(info);
 ok(info.length>=24);let q=16,total=0;const count=m.getUint32(q);q+=4;ok(count<200000&&q+count*10+4<=info.length);
 const blocks=[];
 for(let i=0;i<count;i++){const len=m.getUint32(q),cl=m.getUint32(q+4),f=m.getUint16(q+8);q+=10;ok(len<=16*1024*1024&&dp+cl<=dataEnd);blocks.push({off:total,len,cp:dp,cl,f});total+=len;dp+=cl;}
 const nn=m.getUint32(q);q+=4;ok(nn<20000);const nodes=[];
 for(let i=0;i<nn;i++){ok(q+20<=info.length);const off=num(m.getBigUint64(q)),len=num(m.getBigUint64(q+8)),flags=m.getUint32(q+16);q+=20;let name;[name,q]=zs(info,q);ok(off+len<=total);nodes.push({off,len,flags,name});}
 let cached=new Map();
 async function fetch(off,n){
  ok(Number.isSafeInteger(off)&&Number.isSafeInteger(n)&&off>=0&&n>=0&&n<=32*1024*1024&&off+n<=total);
  const out=new Uint8Array(n);let lo=0,hi=blocks.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(blocks[mid].off+blocks[mid].len<=off)lo=mid+1;else hi=mid}
  for(let i=lo;i<blocks.length&&blocks[i].off<off+n;i++){
   const x=blocks[i];let v=cached.get(i);if(!v){v=decompressUnityBlock(await read(x.cp,x.cl),x.len,x.f);cached.set(i,v);if(cached.size>8)cached.delete(cached.keys().next().value);}
   const a=Math.max(x.off,off),b=Math.min(x.off+x.len,off+n);out.set(v.subarray(a-x.off,b-x.off),a-off);
  }
  return out;
 }
 return {nodes,fetch,size,format:v,packer,revision,flags,blocks,total,blob};
}
async function serialized(bundle,node){
 const h=await bundle.fetch(node.off,48),d=dv(h),v=d.getUint32(8);ok(v===22||v===23);ok(d.getUint8(16)===0);
 const size=num(d.getBigUint64(24)),base=num(d.getBigUint64(32));ok(size===node.len&&base<=16*1024*1024);
 const metadata=await bundle.fetch(node.off,base),m=dv(metadata);let p=48;[,p]=zs(metadata,p);p+=4;ok(metadata[p++]===0);
 const count=m.getUint32(p,true);p+=4;ok(count<65536);const types=[];
 for(let i=0;i<count;i++){ok(p+23<=base);const id=m.getInt32(p,true);types.push(id);p+=23+(id===114?16:0);ok(p<=base)}
 const n=m.getUint32(p,true);p=align(p+4);ok(n<500000&&p+n*24<=base);
 const objects=new Map();for(let i=0;i<n;i++,p+=24){const pid=m.getBigInt64(p,true).toString(),at=base+num(m.getBigUint64(p+8,true)),len=m.getUint32(p+16,true),type=m.getUint32(p+20,true);ok(type<types.length&&at+len<=size);objects.set(pid,{pid,at,len,entry:p,typeIndex:type,type:types[type]})}
 let externals=[];try{let q=p;const scripts=m.getUint32(q,true);q+=4;ok(scripts<=500000);for(let i=0;i<scripts;i++){q=align(q+4)+8;ok(q<=base)}const count=m.getUint32(q,true);q+=4;ok(count<10000);for(let i=0;i<count;i++){[,q]=zs(metadata,q);q+=20;let path;[path,q]=zs(metadata,q);externals.push(path.split('/').at(-1));}}catch{externals=[]}
 return {metadata,objects,externals,async get(obj){return bundle.fetch(node.off+obj.at,obj.len)}};
}
function resourcePaths(b,all=false){
 const d=dv(b),n=d.getUint32(0,true);ok(n<1000000);let p=4;const paths=new Map();
 for(let i=0;i<n;i++){const s=str(b,p);p=s.next;ok(p+12<=b.length);const fid=d.getInt32(p,true),pid=d.getBigInt64(p+4,true).toString();p+=12;if(all||/^naninovel\/localization\/(?:en|ja)\/(?:scripts|text)\//i.test(s.text)||s.text.toLowerCase()==='i2languages')paths.set(s.text.toLowerCase(),{fid,pid})}
 return paths;
}
const typePattern=te.encode('Naninovel.Commands');
function commandFields(b){
 const d=dv(b),out=new Map();
 for(let i=0;i+80<=b.length;i+=4){
  if(d.getUint32(i,true)!==9)continue;
  const first=b[i+4];if(first!==80&&first!==65)continue;
  const c=String.fromCharCode(...b.subarray(i+4,i+13));if(c!=='PrintText'&&c!=='AddChoice')continue;
  try{
   const ns=str(b,align(i+13));if(ns.text!=='Naninovel.Commands')continue;
   const asm=str(b,ns.next);if(asm.text!=='Elringus.Naninovel.Runtime')continue;
   const path=str(b,asm.next+56);if(!/^[\w./ -]+$/u.test(path.text))continue;
   const line=d.getUint32(path.next,true),idx=d.getUint32(path.next+4,true),at=path.next+8;
   const field=str(b,at);if(!field.text||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(field.text))continue;
   const key=[c,path.text,line,idx].join(':');ok(!out.has(key),'Có lệnh trùng khóa trong kịch bản.');out.set(key,{text:field.text,at,kind:c,line});
  }catch(e){if(String(e.message).includes('trùng khóa'))throw e}
 }
 return out;
}
function managedText(b){
 const name=str(b,0),p=name.next,field=str(b,p),result=new Map();let line=0;
 for(const m of field.text.matchAll(/[^\r\n]+/g)){
  line++;const x=m[0].match(/^([\w.-]+):([ \t]*)(.*)$/u);if(!x)continue;
  const label=x[1],raw=x[3],offset=m.index+x[1].length+1+x[2].length;
  if(result.has(label))throw Error('Mã văn bản trùng lặp.');
  result.set(label,{text:raw,at:p,sub:te.encode(field.text.slice(0,offset)).length,kind:'key',line});
 }
 return result;
}
const PREFIX='VN_NANINOVEL_PATCH_SOURCE\n';
export const isNaninovelSource=s=>typeof s==='string'&&s.startsWith(PREFIX);
export const parseNaninovelSource=s=>JSON.parse(s.slice(PREFIX.length));
export const supportedNaninovelLocale=p=>['en','ja'].includes(p.targetLocale)||p.schema==='generic-text-ui'&&/^[a-z]{2,3}$/.test(p.targetLocale||'');
// Legacy projects stored the original Vietnamese as an auto-filled translation.
// Only clear values that still equal that auto-fill; keep distinct user edits.
export function migrateNaninovelDialogs(dialogs,legacy=false){
 return dialogs.map(d=>{
  const r=d.location;
  if(r?.q!=='naninovel')return d;
  const fresh=makeLocalizationDialog({...r,v:''},d.lineIndex);
  return {...d,maskedQuote:fresh.maskedQuote,placeholderMap:fresh.placeholderMap,translated:((r.v&&d.translated===r.v)||(legacy&&d.translated===r.old))?null:d.translated,location:fresh.location};
 });
}

// English resources are the only source AND destination. The Vietnamese
// objects are not read, paired, exposed, or used for writing.
function rowFromEnglish(a,path,pid,key,table='Naninovel',lang='en'){
 const s=a.text.trim(),v='';if(!s||!(lang==='en'?/[A-Za-z]/:/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u).test(s))return null;
 const leading=a.text.slice(0,a.text.length-a.text.trimStart().length);
 const fieldOffset=a.at,sub=(a.sub||0)+te.encode(leading).length;
 const row={s,v,lang,q:'naninovel',table,pid,fieldOffset,sub,old:s,key,kind:a.kind,path,group:table==='UtageLocalization'?'Kịch bản Utage':table==='I2Localization'?'I2 Localization':path.startsWith('scripts/')?'Kịch bản':'Giao diện',ch:table==='UtageLocalization'?a.chapter:table==='I2Localization'?(key.includes('/')?key.split('/')[0]:'Khác'):path,ctx:path+' · '+a.line,pre:'',post:''};
 // Do not present buttons/keys that consist solely of protected game codes.
 const masked=makeLocalizationDialog(row,0).maskedQuote.replace(/⟦PH\{\d+\}⟧/g,'');
 return (lang==='en'?/[A-Za-z]/:/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u).test(masked)?row:null;
}
// Resolve AdvImportBook by a MonoScript class name and its exact serialized
// reference before interpreting its data; this is not a string scan of assets.
async function utageBooks(bundle){
 const scriptNode=bundle.nodes.find(n=>n.name==='globalgamemanagers.assets'),bookNode=bundle.nodes.find(n=>n.name==='sharedassets0.assets');
 if(!scriptNode||!bookNode||scriptNode.len>16*1024*1024)return null;
 const scripts=await serialized(bundle,scriptNode),raw=await bundle.fetch(scriptNode.off,scriptNode.len),ids=new Set();
 for(const obj of scripts.objects.values())if(obj.type===115){const name=str(raw,obj.at).text;if(name==='AdvImportBook')ids.add(obj.pid)}
 if(!ids.size)return null;
 const books=await serialized(bundle,bookNode),groups=new Map(),matches=[];
 for(const obj of books.objects.values())if(obj.type===114&&obj.len>=32){const group=groups.get(obj.typeIndex)||[];group.push(obj);groups.set(obj.typeIndex,group)}
 for(const group of groups.values()){
  const h=await bundle.fetch(bookNode.off+group[0].at,32),d=dv(h);
  if(d.getInt32(16,true)===1&&ids.has(d.getBigInt64(20,true).toString()))matches.push(...group);
 }
 return {node:bookNode,dir:books,ids:new Set(matches.map(x=>x.pid)),objects:matches};
}
export async function readNaninovelProject(blob){
 const bundle=await openLargeBundle(blob);
 const manager=bundle.nodes.find(n=>n.name==='globalgamemanagers'),resources=bundle.nodes.find(n=>n.name==='resources.assets');ok(manager&&resources,'Không tìm thấy thư mục tài nguyên Unity.');
 const gm=await serialized(bundle,manager),res=await serialized(bundle,resources),rm=[...gm.objects.values()].find(o=>o.type===147);ok(rm);
 const paths=resourcePaths(await gm.get(rm)),rows=[],objects=[];
 let scriptCount=0,textCount=0,matched=0,schema='naninovel';const nodeSignatures={};
 for(const language of ['en','ja']){
 const prefix='naninovel/localization/'+language+'/';
 for(const [path,from] of paths){
  if(!path.startsWith(prefix))continue;
  const rel=path.slice(prefix.length);if(rel==='text/characternames')continue;
  const a=res.objects.get(from.pid);if(!a||![49,114].includes(a.type))continue;
  const scripts=rel.startsWith('scripts/');if(scripts&&a.type!==114||!scripts&&a.type!==49)continue;
  const ab=await res.get(a),am=scripts?commandFields(ab):managedText(ab);
  const before=rows.length;
  for(const [key,x] of am){matched++;const row=rowFromEnglish(x,rel,a.pid,key,'Naninovel',language);if(row)rows.push(row)}
  if(rows.length>before){objects.push({pid:a.pid,sha256:await sha(ab),path:rel,locale:language});if(scripts)scriptCount++;else textCount++}
 }
 if(rows.length)break;
 }
 if(!rows.length&&paths.has('i2languages')){
  const ref=paths.get('i2languages'),a=res.objects.get(ref.pid);ok(a&&a.type===114);
  const ab=await res.get(a),parsed=parseI2English(ab);
  for(const [key,x] of parsed.records){const row=rowFromEnglish(x,'i2languages',a.pid,key,'I2Localization',parsed.locale);if(row)rows.push(row)}
  if(rows.length){objects.push({pid:a.pid,sha256:await sha(ab),path:'i2languages',locale:parsed.locale});schema='i2';textCount=1;matched=parsed.termCount}
 }
 if(schema==='i2'||!rows.length){
  const utage=await utageBooks(bundle);
  if(utage){
   for(const a of utage.objects){
    const ab=await utage.dir.get(a),parsed=parseUtageEnglish(ab),before=rows.length;
    for(const [key,x] of parsed.records){const row=rowFromEnglish(x,'utage/book',a.pid,key,'UtageLocalization',parsed.locale);if(row)rows.push({...row,node:utage.node.name})}
    if(rows.length>before){objects.push({pid:a.pid,sha256:await sha(ab),path:'utage/book',node:utage.node.name,locale:parsed.locale});scriptCount+=parsed.sheets;matched+=parsed.records.size;schema='i2-utage';nodeSignatures[utage.node.name]=await sha(utage.dir.metadata)}
   }
  }
 }
 ok(rows.length>0,'Không tìm thấy kịch bản Anh/Nhật phù hợp.');
 const targetLocale=rows.some(r=>r.lang==='en')?'en':'ja';
 const source={format:'VN_NANINOVEL_PATCH_SOURCE',targetLocale,schema,nodeSignatures,bundleSize:blob.size,resourcesMetadataSHA256:await sha(res.metadata),entry:'assets/bin/Data/data.unity3d',scriptCount,textCount,matched,objects:objects.filter(o=>o.locale===targetLocale),rows:rows.filter(r=>r.lang===targetLocale)};
 return PREFIX+JSON.stringify(source);
}
export function rebaseNaninovelDialogs(previous,fresh){
 const edited=new Map(previous.map(d=>[(d.location?.node||'')+'|'+d.location?.path+'|'+d.location?.key,d]));
 return fresh.map(d=>{
  const old=edited.get((d.location.node||'')+'|'+d.location.path+'|'+d.location.key);
  if(!old||old.quote!==d.quote)return d;
  return {...d,translated:old.translated&&old.translated!==old.location.old&&old.translated!==old.location.v?old.translated:null,flagged:!!old.flagged};
 });
}
// Recognize UnityEngine.UI.Text via the actual MonoScript reference, not a blind string scan.
// The supported serialized UI.Text layout stores its final string after FontData.
// Identify both Unity UI.Text and developer-only debug UI from verified
// MonoScript class, namespace and assembly, not from displayed words.
async function uiTextClasses(bundle,dirs){
 const ui=new Map(),debug=new Map(),story=new Map(),catalog=new Map();
 function add(map,name,pid){const set=map.get(name)||new Set();set.add(pid);map.set(name,set)}
 for(const [name,dir] of dirs){
  if(!/globalgamemanagers|resources\.assets|sharedassets/i.test(name))continue;
  for(const obj of dir.objects.values())if(obj.type===115&&obj.len>=40&&obj.len<=512){
   try{
    const b=await dir.get(obj),a=str(b,0),c=str(b,a.next+20),ns=str(b,c.next),asm=str(b,ns.next);
    if(asm.next!==b.length||a.text!==c.text)continue;
    if(ns.text==='XSerum.Prototype'&&/^Assembly-CSharp(?:\.dll)?$/.test(asm.text)){if(c.text==='XSStoryTranslationTable')add(story,name,obj.pid);if(c.text==='XSLocalizationCatalog')add(catalog,name,obj.pid);}
    if(c.text==='Text'&&ns.text==='UnityEngine.UI'&&/^UnityEngine\.UI(?:\.dll)?$/.test(asm.text))add(ui,name,obj.pid);
    if(/^SRDebugger\.UI(?:\.|$)/.test(ns.text)&&/^(?:StompyRobot\.)?SRDebugger(?:\.dll)?$/i.test(asm.text)||ns.text==='UnityEngine.Rendering.UI'&&/^DebugUIHandler/.test(c.text)&&/^Unity\.RenderPipelines\.Core\.Runtime(?:\.dll)?$/.test(asm.text))add(debug,name,obj.pid);
   }catch{}
  }
 }
 return {ui,debug,story,catalog};
}
// Follow actual GameObject/component references and Transform parent links.
// If a known debug UI component owns this subtree, its labels are not game
// text. Never blacklist ordinary words such as "Close" or "Warning".
function debugUiDetector(bundle,dirs,debug){
 const memo=new Map();
 const ptr=(b,p)=>{const d=dv(b);return {fid:d.getInt32(p,true),pid:d.getBigInt64(p+4,true).toString()}};
 const resolve=(name,dir,ref)=>ref.fid===0?name:dir.externals[ref.fid-1];
 async function check(name,pid,seen=new Set()){
  const key=name+'|'+pid;if(memo.has(key))return memo.get(key);
  if(!name||pid==='0'||seen.has(key)||seen.size>=64)return false;
  seen.add(key);let yes=false;
  try{
   const dir=dirs.get(name),obj=dir?.objects.get(pid);if(!obj||obj.type!==1||obj.len<16||obj.len>65536)return false;
   const b=await dir.get(obj),d=dv(b),n=d.getUint32(0,true);ok(n<=256&&4+12*n+4<=b.length);
   // Validate component count and exact aligned name location.
   const label=str(b,8+12*n);ok(label.next+2<=b.length);
   let parent=null;
   for(let i=0;i<n;i++){
    const p=ptr(b,4+i*12),target=resolve(name,dir,p),tdir=dirs.get(target),co=tdir?.objects.get(p.pid);if(!co)continue;
    if(co.type===114&&co.len>=28){
     const head=await bundle.fetch(bundle.nodes.find(n=>n.name===target).off+co.at,28),script=ptr(head,16);
     if(debug.get(resolve(target,tdir,script))?.has(script.pid)){yes=true;break}
    }else if((co.type===4||co.type===224)&&co.len>=68&&co.len<=65536){
     const tb=await tdir.get(co),dd=dv(tb),children=dd.getUint32(52,true),at=56+12*children;
     if(children>5000||at+12+(co.type===224?40:0)!==tb.length)continue;
     const owner=ptr(tb,0);if(resolve(target,tdir,owner)!==name||owner.pid!==pid)continue;
     const father=ptr(tb,at),fName=resolve(target,tdir,father),fDir=dirs.get(fName),fo=fDir?.objects.get(father.pid);
     if(fo&&(fo.type===4||fo.type===224)&&fo.len>=12){const fh=await bundle.fetch(bundle.nodes.find(n=>n.name===fName).off+fo.at,12),go=ptr(fh,0);parent={name:resolve(fName,fDir,go),pid:go.pid}}
    }
   }
   if(!yes&&parent)yes=await check(parent.name,parent.pid,seen);
  }catch{}
  memo.set(key,yes);return yes;
 }
 return async(name,dir,head)=>{if(!debug.size)return false;const go=ptr(head,0);return check(resolve(name,dir,go),go.pid)};
}
// MonoScript-confirmed legacy uGUI has two observed serialized layouts:
// the latter adds RaycastPadding. Do not search arbitrary offsets.
function readVerifiedUiText(b){
 const display=str(b,28),p=display.next,d=dv(b),matches=[];
 for(const extra of [0,16])try{
  const at=p+96+extra;if(at+4>b.length)continue;
  // Graphic: material, color, boolean raycast/mask, zero persistent calls.
  if(d.getUint32(p+28,true)>1||d.getUint32(p+32+extra,true)>1||d.getUint32(p+36+extra,true)!==0)continue;
  if(![12,16,20,24].every(o=>Number.isFinite(d.getFloat32(p+o,true))))continue;
  const x=str(b,at);if(x.next!==b.length||x.text.includes('\0'))continue;
  matches.push({at,x});
 }catch{}
 return matches.length===1?matches[0]:null;
}
export async function readLargeTextProject(blob){
 const bundle=await openLargeBundle(blob),dirs=new Map(),found=[],objects=[],nodeSignatures={},scenarioCandidates=[];let examined=0,total=0,scenarioBytes=0;
 for(const node of bundle.nodes){if(/\.(?:resS|resource)$/i.test(node.name))continue;try{dirs.set(node.name,await serialized(bundle,node))}catch{}}
 const resourceNames=new Map();
 // ResourceManager maps logical game paths to exact object identities.
 const gm=dirs.get('globalgamemanagers');
 if(gm)for(const obj of gm.objects.values())if(obj.type===147&&obj.len<=16*1024*1024){
  try{for(const [path,{fid,pid}] of resourcePaths(await gm.get(obj),true)){
   const name=fid===0?'globalgamemanagers':gm.externals[fid-1];
   if(!name||dirs.get(name)?.objects.get(pid)?.type!==49)continue;
   const id=name+'|'+pid,prev=resourceNames.get(id);
   if(!prev||pathLanguage(path)==='en')resourceNames.set(id,path);
  }}catch{}
 }
 const classes=await uiTextClasses(bundle,dirs),isDebug=debugUiDetector(bundle,dirs,classes.debug),uiCandidates=[];let excludedDebug=0;
 for(const [name,dir] of dirs){
  for(const obj of dir.objects.values()){
   const exactResource=resourceNames.get(name+'|'+obj.pid),scenario=isScenarioDataPath(exactResource);
   if(obj.type===49&&obj.len>=12&&obj.len<=1024*1024&&(scenario?scenarioBytes+obj.len<=32*1024*1024:examined++<1200&&total<8*1024*1024)){
    try{const b=await dir.get(obj),n=str(b,0),x=str(b,n.next);
     if(scenario){
      scenarioBytes+=b.length;if(x.next!==b.length)continue;const desc=scanScenarioLines(x.text,exactResource);
      if(desc)scenarioCandidates.push({node:name,pid:obj.pid,body:b,path:n.text,fieldOffset:n.next,raw:x.text,desc,resourceName:exactResource});
      continue;
     }
     if(x.next!==b.length||pathLanguage(n.text)==='other'&&!exactPathLocale(n.text)||/(?:atlas|skeleton|spine|shader|font|texture|sprite|audio|manifest|config|metadata)/i.test(n.text))continue;
     total+=x.n;const resourceName=resourceNames.get(name+'|'+obj.pid)||n.text;
     if(pathLanguage(resourceName)==='other'&&!exactPathLocale(resourceName)||/(?:atlas|skeleton|spine|shader|font|texture|sprite|audio|manifest|config|metadata)/i.test(resourceName))continue;
     const desc=detectStructuredText(x.text,resourceName,{embedded:true})||detectStructuredText(x.text,n.text,{embedded:true});
     if(!desc||!desc.lang||!desc.rows.length||!desc.rows.every(r=>['json','table'].includes(r.q)&&r.declaredLocale===desc.lang))continue;
     const sourceFormat=desc.rows[0].q;if(!desc.rows.every(r=>r.q===sourceFormat))continue;
     const rows=desc.rows.map(r=>({...r,v:'',q:'naninovel',node:name,pid:obj.pid,key:r.q+':'+r.start,fieldOffset:n.next,sub:0,old:r.s,path:n.text,group:'TextAsset',ctx:n.text+' · '+r.ctx}));
     objects.push({node:name,pid:obj.pid,sha256:await sha(b),path:n.text,locale:desc.lang,kind:'textasset',fieldOffset:n.next,raw:x.text,desc,sourceFormat,resourceName,separator:desc.rows[0].sep});found.push(...rows);
    }catch{}
   }else if(obj.type===114&&obj.len>=32&&obj.len<=8*1024*1024&&(classes.ui.size||classes.story.size||classes.catalog.size)){
    try{const head=await bundle.fetch(bundle.nodes.find(n=>n.name===name).off+obj.at,32),d=dv(head),fid=d.getInt32(16,true),pid=d.getBigInt64(20,true).toString(),target=fid===0?name:dir.externals[fid-1];
     const kind=classes.story.get(target)?.has(pid)?'story':classes.catalog.get(target)?.has(pid)?'catalog':null;
     if(kind){
      const b=await dir.get(obj),table=readLocalizedRecords(b,kind),path=kind==='story'?'XSStoryTranslationTable':'XSLocalizationCatalog';
      const rows=table.rows.map(r=>({...r,v:'',q:'naninovel',node:name,pid:obj.pid,path,table:'UnityLocalizedRecords'}));
      if(rows.length){objects.push({node:name,pid:obj.pid,sha256:await sha(b),path,locale:'en',kind:'localized-records',recordKind:kind});found.push(...rows);}
      continue;
     }
     if(obj.len<132||obj.len>65536||!classes.ui.get(target)?.has(pid))continue;
     const b=await dir.get(obj),field=readVerifiedUiText(b);if(!field)continue;const {at,x}=field;
     if(x.next!==b.length||!x.text.trim()||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(x.text))continue;
     if(await isDebug(name,dir,head)){excludedDebug++;continue;}
     const t=x.text.trim();if(name==='resources.assets'&&/^(?:message|title|new text|sample text|all your base are belong to us)$/i.test(t))continue;if(/^(?:[\w.$-]*[_$-][\w.$-]*|[a-z]+[A-Z]\w*|https?:\/\/\S+|\S+\.(?:png|jpg|json|ogg|wav)|[A-Fa-f0-9]{16,})$/u.test(t))continue;
     const row={s:t,v:'',q:'naninovel',node:name,pid:obj.pid,key:'ui:'+obj.pid,fieldOffset:at,sub:te.encode(x.text.slice(0,x.text.length-x.text.trimStart().length)).length,old:t,path:'UnityEngine.UI.Text',table:'UnityProse',group:'Giao diện',ch:name,ctx:name+' · UI.Text '+obj.pid};
     const masked=makeLocalizationDialog({...row,lang:/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(t)?'zh':'en'},0).maskedQuote.replace(/⟦PH\{\d+\}⟧/g,'');if(!/\p{L}/u.test(masked))continue;
     uiCandidates.push({row,body:b});
    }catch{}
   }
  }
 }
 const scenarioLang=scenarioCorpusLanguage(scenarioCandidates.map(x=>x.desc));
 const targetLocale=chooseSourceLocale([...found.map(r=>r.lang),scenarioLang])||(!found.length&&!scenarioLang?'en':null);
 ok(targetLocale,'Nhiều ngôn ngữ nguồn trong dữ liệu, không thể tự chọn an toàn.');
 for(let i=found.length-1;i>=0;i--)if(found[i].lang!==targetLocale)found.splice(i,1);
 for(let i=objects.length-1;i>=0;i--)if(objects[i].locale!==targetLocale)objects.splice(i,1);
 const chosen=targetLocale==='en'?prioritizeLocaleRows(uiCandidates.map(x=>x.row)).filter(r=>r.lang==='en'):
  uiCandidates.map(x=>x.row).filter(r=>targetLocale==='zh'?/\p{Script=Han}/u.test(r.s)&&!/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(r.s):targetLocale==='ja'?/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(r.s):scriptLocale(r.s)===targetLocale).map(r=>({...r,lang:targetLocale,declaredLocale:targetLocale}));
 const selected=new Set(chosen.map(r=>r.node+'|'+r.pid));
 for(const {row,body} of uiCandidates)if(selected.has(row.node+'|'+row.pid)){objects.push({node:row.node,pid:row.pid,sha256:await sha(body),path:row.path,locale:targetLocale,kind:'ui',fieldOffset:row.fieldOffset});}
 found.push(...chosen);
 if(scenarioLang===targetLocale)for(const x of scenarioCandidates){
  const desc=selectScenarioLines(x.desc,targetLocale);if(!desc)continue;
  const rows=desc.rows.map(r=>({...r,v:'',q:'naninovel',node:x.node,pid:x.pid,key:'scenario:'+r.start,fieldOffset:x.fieldOffset,sub:0,old:r.s,path:x.path,ctx:x.resourceName+' · '+r.start}));
  const {body,...o}=x;objects.push({...o,desc,sha256:await sha(body),locale:targetLocale,kind:'textasset',sourceFormat:'unityScenarioLine'});found.push(...rows);
 }
 ok(found.length||excludedDebug,'Chưa thấy bảng TextAsset English hoặc chữ giao diện phù hợp.');
 for(const {node} of objects)if(!nodeSignatures[node])nodeSignatures[node]=await sha(dirs.get(node).metadata);
 const res=dirs.get('resources.assets');ok(res);
 return PREFIX+JSON.stringify({format:'VN_NANINOVEL_PATCH_SOURCE',targetLocale,schema:'generic-text-ui',excludedDebug,nodeSignatures,bundleSize:blob.size,resourcesMetadataSHA256:await sha(res.metadata),entry:'assets/bin/Data/data.unity3d',scriptCount:0,textCount:objects.length,matched:found.length,objects,rows:found});
}

function createGenericPatch(parsed,dialogs,invalid){
 const key=r=>r.node+'|'+r.pid+'|'+r.key,rows=new Map(parsed.rows.map(r=>[key(r),r])),groups=new Map(),edits=[];
 for(const d of dialogs){const r=rows.get(key(d.location));ok(r&&r.s===d.quote);const v=String(d.translated??'').trim();if(!v||v===r.s)continue;ok(!invalid(d,v),'Bản dịch không giữ nguyên mã.');
  const id=r.node+'|'+r.pid,group=groups.get(id)||[];group.push({...r,v});groups.set(id,group);
 }
 for(const o of parsed.objects){const list=groups.get(o.node+'|'+o.pid);if(!list)continue;
  if(o.kind==='textasset'){const value=writeStructuredText(o.raw,o.desc,list);edits.push({node:o.node,pid:o.pid,fieldOffset:o.fieldOffset,sub:0,old:o.raw,value,path:o.path,key:'textasset',sourceFormat:o.sourceFormat||'json',separator:o.separator,changes:list.map(({start,end,s,v})=>({start,end,s,v}))});}
  else for(const r of list)edits.push({node:o.node,pid:o.pid,fieldOffset:r.fieldOffset,sub:r.sub,old:r.s,value:r.v,path:r.path,key:r.key});
 }
 if(edits.length&&parsed.excludedDebug===undefined)throw Error('Mở lại data.unity3d hoặc APK gốc để cập nhật bộ lọc giao diện debug trước khi xuất.');
 return JSON.stringify({format:'VN_NANINOVEL_PATCH_V1',schema:parsed.schema,targetLocale:parsed.targetLocale,bundleSize:parsed.bundleSize,resourcesMetadataSHA256:parsed.resourcesMetadataSHA256,nodeSignatures:parsed.nodeSignatures,entry:parsed.entry,objects:parsed.objects.filter(o=>groups.has(o.node+'|'+o.pid)).map(({raw,desc,...o})=>o),edits});
}
export function createNaninovelPatch(source,dialogs,invalid){
 const parsed=parseNaninovelSource(source);if(parsed.schema==='generic-text-ui')return createGenericPatch(parsed,dialogs,invalid);ok(['en','ja'].includes(parsed.targetLocale),'Mở lại APK gốc để chuyển dự án cũ trước khi xuất.');const byKey=new Map(parsed.rows.map(r=>[(r.node||'resources.assets')+'|'+r.pid+'|'+r.key,r])),edits=[];
 for(const d of dialogs){
  const loc=d.location,r=loc&&byKey.get((loc.node||'resources.assets')+'|'+loc.pid+'|'+loc.key);ok(r&&r.s===d.quote);
  const v=String(d.translated??'').trim();
  if(!v||v===r.old)continue;
  if(invalid(d,v))throw Error('Bản dịch không giữ nguyên mã tại '+r.ctx);
  edits.push({pid:r.pid,...(r.node?{node:r.node}:{}),fieldOffset:r.fieldOffset,sub:r.sub,old:r.old,value:v,path:r.path,key:r.key});
 }
 const ids=new Set(edits.map(e=>(e.node||'resources.assets')+'|'+e.pid));
 return JSON.stringify({format:'VN_NANINOVEL_PATCH_V1',targetLocale:parsed.targetLocale,schema:parsed.schema||'naninovel',nodeSignatures:parsed.nodeSignatures||{},bundleSize:parsed.bundleSize,resourcesMetadataSHA256:parsed.resourcesMetadataSHA256,entry:parsed.entry,objects:parsed.objects.filter(x=>ids.has((x.node||'resources.assets')+'|'+x.pid)),edits});
}

// Rebuild large bundles using original compressed block slices, rather than
// allocating the multi-gigabyte expanded stream. Only changed objects/metadata
// and the few original block edges they intersect are copied or decompressed.
function joinBytes(parts){
 const len=parts.reduce((s,b)=>s+b.length,0),o=new Uint8Array(len);let p=0;
 for(const b of parts){o.set(b,p);p+=b.length}return o;
}
function equal(a,b){return a.length===b.length&&a.every((x,i)=>x===b[i])}
function rewriteFields(body,edits){
 const d=dv(body),groups=new Map(),parts=[];let cursor=0;
 for(const e of edits){const g=groups.get(e.fieldOffset)||[];g.push(e);groups.set(e.fieldOffset,g)}
 for(const [at,es] of [...groups].sort((a,b)=>a[0]-b[0])){
  ok(at>=cursor&&at%4===0&&at+4<=body.length);
  const n=d.getUint32(at,true),end=align(at+4+n);ok(end<=body.length);
  const old=body.subarray(at+4,at+4+n),chunks=[];let p=0;
  for(const e of es.sort((a,b)=>a.sub-b.sub)){
   const prior=te.encode(e.old),value=te.encode(e.value);ok(e.sub>=p&&e.sub+prior.length<=old.length&&equal(old.subarray(e.sub,e.sub+prior.length),prior),'Văn bản gốc không khớp patch.');
   ok(value.length<=1048576&&!value.includes(0));chunks.push(old.subarray(p,e.sub),value);p=e.sub+prior.length;
  }
  chunks.push(old.subarray(p));const payload=joinBytes(chunks),len=new Uint8Array(4);dv(len).setUint32(0,payload.length,true);
  parts.push(body.subarray(cursor,at),len,payload,new Uint8Array(align(payload.length)-payload.length));cursor=end;
 }
 parts.push(body.subarray(cursor));return joinBytes(parts);
}
function bigNum(n,width){const b=new Uint8Array(width),d=dv(b);if(width===8)d.setBigUint64(0,BigInt(n));else if(width===4)d.setUint32(0,n);else d.setUint16(0,n);return b}
function zeroString(t){return joinBytes([te.encode(t),new Uint8Array(1)])}
export async function rebuildNaninovelBlob(blob,patch){
 ok(patch.format==='VN_NANINOVEL_PATCH_V1'&&(['en','ja'].includes(patch.targetLocale)||patch.schema==='generic-text-ui'&&/^[a-z]{2,3}$/.test(patch.targetLocale))&&patch.bundleSize===blob.size,'Tệp gốc không khớp.');
 if(!patch.edits.length)return blob;
 const generic=patch.schema==='generic-text-ui',source=generic?parseNaninovelSource(await readLargeTextProject(blob)):null,allowedGeneric=new Map((source?.objects||[]).map(o=>[o.node+'|'+o.pid,o]));if(generic)ok(source.targetLocale===patch.targetLocale,'Ngôn ngữ gốc không khớp.');
 const bundle=await openLargeBundle(blob),resNode=bundle.nodes.find(n=>n.name==='resources.assets'),gmNode=bundle.nodes.find(n=>n.name==='globalgamemanagers');ok(resNode&&gmNode);
 const res=await serialized(bundle,resNode),gm=await serialized(bundle,gmNode);ok(await sha(res.metadata)===patch.resourcesMetadataSHA256,'Tệp gốc không khớp.');
 const rm=[...gm.objects.values()].find(o=>o.type===147);ok(rm||generic);const paths=generic?new Map():resourcePaths(await gm.get(rm));
 const groups=new Map(),signatures=new Map(patch.objects.map(o=>[(o.node||'resources.assets')+'|'+o.pid,o.sha256]));
 const i2=['i2','i2-utage'].includes(patch.schema),book=patch.schema==='i2-utage'?await utageBooks(bundle):null;
 for(const e of patch.edits){
  const node=e.node||'resources.assets';
  if(generic){const a=allowedGeneric.get(node+'|'+e.pid);ok(a&&(a.kind==='localized-records'||a.fieldOffset===e.fieldOffset)&&a.path===e.path&&a.sha256===signatures.get(node+'|'+e.pid),'Tệp text gốc không khớp.');if(a.kind==='textasset'){ok(e.key==='textasset'&&e.sub===0&&e.old===a.raw);if(e.changes){ok(Array.isArray(e.changes)&&e.changes.length&&writeStructuredText(a.raw,a.desc,e.changes)===e.value,'Bản vá TextAsset không khớp các ô nguồn.');}else{ok(a.sourceFormat==='json');JSON.parse(e.value);}}else{const row=source.rows.find(r=>r.node===node&&r.pid===e.pid&&r.key===e.key);ok(row&&row.s===e.old&&row.sub===e.sub&&row.fieldOffset===e.fieldOffset)}}else if(node==='resources.assets'){
   const path=i2&&e.path==='i2languages'?'i2languages':'naninovel/localization/'+patch.targetLocale+'/'+e.path;
   ok(paths.get(path)?.pid===e.pid,'Chỉ được thay đối tượng tiếng Anh đã chọn.');
  }else ok(book&&node===book.node.name&&e.path==='utage/book'&&book.ids.has(e.pid),'Không tìm thấy bảng Utage đích.');
  const group=groups.get(node)||new Map(),part=group.get(e.pid)||[];part.push(e);group.set(e.pid,part);groups.set(node,group);
 }
 let delta=0;const replacements=[],expected=new Map(),nodeDeltas=new Map();
 for(const [name,nodeGroups] of groups){
  const isResource=name==='resources.assets',node=isResource?resNode:generic?bundle.nodes.find(n=>n.name===name):book.node,dir=isResource?res:generic?await serialized(bundle,node):book.dir;
  if(!isResource)ok(await sha(dir.metadata)===patch.nodeSignatures?.[name],'Metadata bảng Utage không khớp.');
  const metadata=dir.metadata.slice(),dm=dv(metadata);let localDelta=0,count=0;
  for(const obj of [...dir.objects.values()].sort((a,b)=>a.at-b.at)){
   dm.setBigUint64(obj.entry+8,BigInt(obj.at-metadata.length+localDelta),true);
   const changes=nodeGroups.get(obj.pid);if(!changes)continue;
   const k=name+'|'+obj.pid;
   ok([49,114].includes(obj.type)&&signatures.has(k));
   const original=await dir.get(obj);ok(await sha(original)===signatures.get(k),'Đối tượng gốc không khớp.');
   if(i2){
    const {records}=isResource?parseI2English(original,patch.targetLocale):parseUtageEnglish(original,patch.targetLocale);
    for(const e of changes){const field=records.get(e.key);ok(field&&field.fieldOffset===e.fieldOffset&&field.trimmedOffset===e.sub&&field.old===e.old,'Chỉ được thay ô English.')}
   }
   const body=rewriteFields(original,changes),pad=((obj.len-body.length)%16+16)%16;
   dm.setUint32(obj.entry+16,body.length,true);expected.set(k,{name,pid:obj.pid,body});
   replacements.push({start:node.off+obj.at,end:node.off+obj.at+obj.len,data:joinBytes([body,new Uint8Array(pad)])});
   localDelta+=body.length+pad-obj.len;count++;
  }
  ok(count===nodeGroups.size);dm.setBigUint64(24,BigInt(node.len+localDelta));
  replacements.push({start:node.off,end:node.off+metadata.length,data:metadata});
  nodeDeltas.set(name,localDelta);delta+=localDelta;
 }
 replacements.sort((a,b)=>a.start-b.start);
 const desc=[],pieces=[];
 function emitRaw(data){for(let i=0;i<data.length;i+=131072){const part=data.subarray(i,i+131072);desc.push([part.length,part.length,0]);pieces.push({data:part});}}
 function copyPacked(x){desc.push([x.len,x.cl,x.f]);const last=pieces.at(-1);if(last&&!last.data&&last.at+last.size===x.cp)last.size+=x.cl;else pieces.push({at:x.cp,size:x.cl});}
 async function unchanged(a,end){
  let lo=0,hi=bundle.blocks.length;while(lo<hi){const mid=(lo+hi)>>1;if(bundle.blocks[mid].off+bundle.blocks[mid].len<=a)lo=mid+1;else hi=mid}
  for(let i=lo;i<bundle.blocks.length;i++){
   const x=bundle.blocks[i];if(x.off>=end)break;
   const p=Math.max(a,x.off),q=Math.min(end,x.off+x.len);if(q<=p)continue;
   if(p===x.off&&q===x.off+x.len)copyPacked(x);else emitRaw(await bundle.fetch(p,q-p));
  }
 }
 let cursor=0;
 for(const r of replacements){ok(r.start>=cursor);await unchanged(cursor,r.start);emitRaw(r.data);cursor=r.end}
 await unchanged(cursor,bundle.total);ok(desc.reduce((a,b)=>a+b[0],0)===bundle.total+delta);
 const nodes=bundle.nodes.map(n=>({...n,off:n.off+bundle.nodes.reduce((sum,x)=>sum+(x.off+x.len<=n.off?(nodeDeltas.get(x.name)||0):0),0),len:n.len+(nodeDeltas.get(n.name)||0)}));
 const info=joinBytes([new Uint8Array(16),bigNum(desc.length,4),...desc.flatMap(([s,c,f])=>[bigNum(s,4),bigNum(c,4),bigNum(f,2)]),bigNum(nodes.length,4),...nodes.flatMap(n=>[bigNum(n.off,8),bigNum(n.len,8),bigNum(n.flags,4),zeroString(n.name)])]);
 let head=joinBytes([zeroString('UnityFS'),bigNum(bundle.format,4),zeroString(bundle.packer),zeroString(bundle.revision),bigNum(0,8),bigNum(info.length,4),bigNum(info.length,4),bigNum(bundle.format===8?0x240:64,4)]),at=head.length-20;
 if(bundle.format>=7)head=joinBytes([head,new Uint8Array(Math.ceil(head.length/16)*16-head.length)]);
 const padding=new Uint8Array(bundle.format===8?(16-(head.length+info.length)%16)%16:0);
 const size=head.length+info.length+padding.length+desc.reduce((a,b)=>a+b[1],0);dv(head).setBigUint64(at,BigInt(size));
 const out=new Blob([head,info,padding,...pieces.map(p=>p.data||blob.slice(p.at,p.at+p.size))],{type:'application/octet-stream'});ok(out.size===size);
 const after=await openLargeBundle(out),dirs=new Map();
 for(const {name,pid,body} of expected.values()){if(!dirs.has(name))dirs.set(name,await serialized(after,after.nodes.find(n=>n.name===name)));const updated=dirs.get(name),obj=updated.objects.get(pid);ok(obj&&equal(await updated.get(obj),body),'Kiểm tra lại dữ liệu xuất không khớp.')}
 return out;
}

const CAPTURE='VN_UNITY_CAPTURE_V1\n';
export const isUnityCapture=s=>typeof s==='string'&&s.startsWith(CAPTURE);
export const parseUnityCapture=s=>JSON.parse(s.slice(CAPTURE.length));
export async function readLargeTextCapture(blob){
 const bundle=await openLargeBundle(blob),found=[];let examined=0,total=0,nodes=0;
 for(const node of bundle.nodes){
  if(/\.(?:resS|resource)$/i.test(node.name))continue;
  let dir;try{dir=await serialized(bundle,node)}catch{continue}nodes++;
  for(const obj of dir.objects.values()){
   if(obj.type!==49||obj.len>2*1024*1024||obj.len<12)continue;
   if(++examined>1200||total>32*1024*1024)break;
   try{
    const bytes=await dir.get(obj),name=str(bytes,0),d=dv(bytes),at=name.next;
    if(/(?:atlas|skeleton|spine|shader|font|texture|sprite|audio|manifest|config|metadata)/i.test(name.text)||pathLanguage(name.text)==='other')continue;
    ok(at+4<=bytes.length);const n=d.getUint32(at,true),end=at+4+n;ok(end<=bytes.length&&align(end)===bytes.length);
    const text=td.decode(bytes.subarray(at+4,end));total+=n;
    const desc=detectStructuredText(text,name.text,{embedded:true});if(!desc)continue;
    for(const r of desc.rows)found.push({s:r.s,v:'',lang:r.lang,q:'unityCapture',table:r.table||'UnityProse',group:node.name,ch:name.text,ctx:node.name+' / '+name.text+' · '+r.ctx});
   }catch{}
  }
 }
 const lang=found.some(r=>r.lang==='en')?'en':'ja',rows=found.filter(r=>r.lang===lang);
 ok(rows.length>0,'Đã quét '+nodes+' tệp SerializedFile, '+examined+' TextAsset nhưng chưa thấy bảng Anh/Nhật đã nhận dạng. Game có thể nén riêng hoặc lưu trong code; có thể nhập từ điển XUnity thu từ game.');
 return CAPTURE+JSON.stringify({rows,lang,examined,nodes});
}
