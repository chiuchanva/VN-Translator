import {exactLocaleTag,exactPathLocale,chooseSourceLocale} from './single-locale.js';
import {detectStructuredText,writeStructuredText,pathLanguage} from './structured-text.js';
// SerializedFile inside UnityFS, using class IDs and AssetBundle container names.
// Only explicit English (or Japanese fallback) scenario TextAssets are editable.
import {readUnityFS,buildUnityFS,isUnityFS} from './unityfs.js';
import {openLargeBundle} from './naninovel-large.js';
import {localeTag,textLanguage} from './locale-policy.js';
import {decodeUnityText,encodeUnityText} from './text-encoding.js';
import {isTechnicalDisplayText} from './technical-text.js';
import {decodeDisplayTree,typedDisplayRows,canReadTypedDisplay} from './typed-display.js';
import {repackRange,bundleCRC} from './range-repack.js';
const td=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}),te=new TextEncoder();
const dv=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const align=(n,k)=>Math.ceil(n/k)*k;
function ok(x){if(!x)throw Error('Cấu trúc văn bản Unity không khớp; không thể ghi an toàn.')}
function concat(parts){const n=parts.reduce((a,b)=>a+b.length,0),o=new Uint8Array(n);let p=0;for(const b of parts){o.set(b,p);p+=b.length}return o}
// A standard embedded TypeTree can independently attest the exact locale
// and text-entry fields, even when the MonoScript lives in another bundle.
// Require the complete StringTable shape, not a substring or byte scan.
function stringTableTree(b,nodesAt,nodes,stringsAt,strings,version){
 try{
  const d=dv(b),width=version>=19?32:24,stack=[],fields=new Map();
  // Stable common-string offsets used in Unity 17-22 serialized files;
  // verified against AssetStudio and AnyLang common-string fixtures.
  const common={49:'Array',106:'data',231:'long long',814:'SInt64',840:'string',921:'UInt64',947:'unsigned long long'};
  const name=offset=>{
   // Critical Unity Localization field names are serialized in the local
   // string buffer. Do not guess unknown common-string identifiers.
   if(offset&0x80000000)return common[offset&0x7fffffff]||'';
   if(offset>=strings)return '';
   const start=stringsAt+offset,end=b.indexOf(0,start);
   return end>=start&&end<stringsAt+strings?td.decode(b.subarray(start,end)):'';
  };
  if(nodes>10000)return false;
  for(let i=0;i<nodes;i++){
   const p=nodesAt+i*width,level=b[p+2],type=name(d.getUint32(p+4,true)),field=name(d.getUint32(p+8,true));
   if(level>64||level>stack.length)return false;stack.length=level;stack.push(field);
   const key=stack.slice(1).join('.');if(key&&field)fields.set(key,type);
  }
  const locale=fields.get('m_LocaleId.m_Code'),shared=fields.get('m_SharedData');
  const localized=fields.get('m_TableData.Array.data.m_Localized'),id=fields.get('m_TableData.Array.data.m_Id');
  const sharedShape=typeof shared==='string'&&/^(?:PPtr<\$?SharedTableData>)$/.test(shared);
  // These four named paths plus the exact binary layout are required.
  return sharedShape&&locale==='string'&&localized==='string'&&['SInt64','UInt64','long long','unsigned long long'].includes(id);
 }catch{return false}
}
function directory(b,fileSize=b.length){
 if(b.length<20)return null;const d=dv(b),version=d.getUint32(8);
 if(version<17||version>23||d.getUint8(16)!==0)return null;
 let base,sz,meta,p;
 if(version>=22){if(b.length<48)return null;meta=d.getUint32(20);sz=Number(d.getBigUint64(24));base=Number(d.getBigUint64(32));p=48}
 else{meta=d.getUint32(0);sz=d.getUint32(4);base=d.getUint32(12);p=20}
 if(sz!==fileSize||base>b.length||base<p||meta>base)return null;
 const e=b.indexOf(0,p);ok(e>=p&&e+10<=base);p=e+5;const tree=b[p++];ok(tree===0||tree===1);
 const need=(n)=>ok(p+n<=base);
 need(4);const n=d.getUint32(p,true);p+=4;ok(n<65536);
 const types=[],typeTrees=[],displayTrees=[];
 for(let i=0;i<n;i++){
  need(23);const id=d.getInt32(p,true);types.push(id);p+=23+(id===114?16:0);need(0);
  if(tree){
   // Newer Unity uses a hashed TypeTree envelope, which may omit the
   // actual schema. Only accept complete embedded trees, not guessed layouts.
   let treeEnd=null,treeVersion=version,hasNodes=true;
   if(version>=23){
    need(20);const size=d.getUint32(p+16,true);p+=20;
    if(size===0)hasNodes=false;
    else{
     ok(size>=20&&size<=16*1024*1024);need(size);treeEnd=p+size;
     ok(b[p]===109&&b[p+1]===104&&b[p+2]===116&&b[p+3]===116);
     treeVersion=d.getUint32(p+4,true);ok(treeVersion>=19&&treeVersion<=26);p+=8;
    }
   }
   if(hasNodes){
    need(8);const nodes=d.getUint32(p,true),strings=d.getUint32(p+4,true);p+=8;
    ok(nodes<500000&&strings<=base);const width=treeVersion>=19?32:24,nodesAt=p,stringsAt=p+nodes*width;
    p=stringsAt+strings;need(0);
    if(treeEnd!==null){ok(p+4<=treeEnd);const refs=d.getUint32(p,true);ok(refs<=100000&&p+4+refs*16===treeEnd);}
    let shared=false;
    // A referenced/shared subtree requires more metadata than the embedded
    // field decoder has. Never attest or rewrite partially described fields.
    if(treeVersion>=23)for(let n=0;n<nodes;n++)if(b[nodesAt+n*width+3]&32){shared=true;break}
    if(!shared){
     typeTrees[i]=id===114&&stringTableTree(b,nodesAt,nodes,stringsAt,strings,treeVersion);
     if(id===114||id===102)displayTrees[i]=decodeDisplayTree(b,nodesAt,nodes,stringsAt,strings,treeVersion);
    }
    if(treeEnd!==null)p=treeEnd;
   }
   if(version>=21){need(4);const deps=d.getUint32(p,true);p+=4+deps*4;need(0)}
  }
 }
 need(4);const count=d.getUint32(p,true);p+=4;ok(count<500000);
 const objs=[];
 for(let i=0;i<count;i++){
  p=align(p,4);const entry=p;need(version>=22?24:20);
  const pid=d.getBigInt64(p,true).toString();p+=8;const off=version>=22?Number(d.getBigUint64(p,true)):d.getUint32(p,true);p+=version>=22?8:4;
  const len=d.getUint32(p,true),ti=d.getUint32(p+4,true);p+=8;
  ok(ti<types.length&&Number.isSafeInteger(off)&&base+off+len<=fileSize);
  objs.push({pid,id:types[ti],stringTableTree:!!typeTrees[ti],displayTree:displayTrees[ti],entry,start:base+off,end:base+off+len});
 }
 objs.sort((a,b)=>a.start-b.start);for(let i=1;i<objs.length;i++)ok(objs[i-1].end<=objs[i].start);
 // SerializedFile external references follow the object directory. Fail
 // closed for class resolution if metadata is missing; legacy path-based
 // readers remain available for known localization bundles.
 let externals=[];
 try{
  const z=()=>{const e=b.indexOf(0,p);ok(e>=p&&e<base);const v=td.decode(b.subarray(p,e));p=e+1;return v};
  need(4);const scriptCount=d.getUint32(p,true);p+=4;ok(scriptCount<=500000);
  for(let i=0;i<scriptCount;i++){need(4);p=align(p+4);need(8);p+=8}
  need(4);const ec=d.getUint32(p,true);p+=4;ok(ec<=10000);
  for(let i=0;i<ec;i++){z();need(20);p+=20;externals.push(z())}
 }catch{externals=[]}
 return {version,base,objs,externals};
}
function readAlignedString(b,p,end=b.length){
 ok(p+4<=end);const len=dv(b).getUint32(p,true);ok(len<=end-p-4);const start=p+4,after=align(start+len,4);ok(after<=end);
 return {text:td.decode(b.subarray(start,start+len)),start,end:start+len,after};
}
// AnyLang's class-reference approach: resolve the MonoBehaviour's script
// through the actual SerializedFile owner and path ID. Only the exact
// Unity Localization StringTable class is eligible without a named table path.
const classOwner=name=>String(name||'').split(/[\\/]/).at(-1).toLowerCase();
function monoScriptClass(b){
 try{
  const n=readAlignedString(b,0),c=readAlignedString(b,n.after+20),ns=readAlignedString(b,c.after),asm=readAlignedString(b,ns.after);
  if(asm.after!==b.length||!/^[A-Za-z_][\w`]*$/.test(c.text)||!/^[-.\w]+$/.test(asm.text))return null;
  return {className:ns.text?ns.text+'.'+c.text:c.text,assembly:asm.text};
 }catch{return null}
}
function classKey(owner,pid){return JSON.stringify([classOwner(owner),pid])}
function registerScript(classes,name,pid,b){
 const cls=monoScriptClass(b);if(!cls)return;
 const key=classKey(name,pid),prev=classes.get(key);
 if(!classes.has(key))classes.set(key,cls);
 else if(!prev||prev.className!==cls.className||prev.assembly!==cls.assembly)classes.set(key,null);
}
function localScripts(bytes,dir,name,classes){
 for(const o of dir.objs)if(o.id===115&&o.end-o.start<=1024)registerScript(classes,name,o.pid,bytes.subarray(o.start,o.end));
}
function behaviourClass(head,dir,name,classes){
 try{const d=dv(head),fid=d.getInt32(16,true),pid=d.getBigInt64(20,true).toString(),owner=fid===0?name:dir.externals[fid-1];
  return owner?classes.get(classKey(owner,pid))||null:null;
 }catch{return null}
}
function confirmedStringTable(cls){return cls?.className==='UnityEngine.Localization.Tables.StringTable'&&/^Unity\.Localization(?:\.dll)?$/i.test(cls.assembly)}
function containerPaths(bytes,dir){
 const obj=dir.objs.find(o=>o.id===142);if(!obj)return new Map();
 return pathsFromContainer(bytes.subarray(obj.start,obj.end));
}
function pathsFromContainer(b){
 const d=dv(b);let p=readAlignedString(b,0).after;
 ok(p+4<=b.length);const preload=d.getUint32(p,true);p+=4+preload*12;
 ok(p+4<=b.length);const count=d.getUint32(p,true);p+=4;ok(count<100000);
 const paths=new Map();
 for(let i=0;i<count;i++){
  const s=readAlignedString(b,p);p=s.after;ok(p+20<=b.length);
  const fid=d.getInt32(p+8,true),pid=d.getBigInt64(p+12,true).toString();p+=20;
  if(fid===0){if(paths.has(pid)&&paths.get(pid)!==s.text)paths.set(pid,'');else paths.set(pid,s.text);}
 }
 return paths;
}
function locale(path){
 const parts=path.toLowerCase().split('/');
 if(!path.endsWith('.txt')||!parts.some(x=>/^(?:sc|talks)(?:_[a-z]+)?$/.test(x)))return null;
 if(parts.some(x=>/^(?:english|en|sc_en|talks_en)$/.test(x)))return 'en';
 if(parts.some(x=>/^(?:japanese|ja|jp|sc_jp|talks_jp|sc_ja|talks_ja)$/.test(x)))return 'ja';
 return null;
}
function textAsset(bytes,obj){
 const b=bytes.subarray(obj.start,obj.end),d=dv(b);
 const name=readAlignedString(b,0),p=name.after;ok(p+4<=b.length);
 const n=d.getUint32(p,true),end=p+4+n;ok(end<=b.length&&align(end,4)===b.length);
 const decoded=decodeUnityText(b.subarray(p+4,end));return {...decoded,prefix:b.slice(0,p),name:name.text};
}
function rowsFromScript(text,lang,node,pid,path){
 const result=[];
 function add(value,start,line,kind){
  const lead=value.length-value.trimStart().length,tail=value.length-value.trimEnd().length;
  const s=value.trim();if(!s||!/[A-Za-z\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(s))return;
  if(/^(?:[A-Za-z0-9_.]+[_$-][\w.$-]+|[A-Z]{2,}\d+|https?:\/\/\S+|[a-zA-Z_][\w.]*\s*=\s*[^ ]+)$/u.test(s))return;
  result.push({s,start:start+lead,end:start+value.length-tail,lang,q:'unityScenario',table:'UnityScenario',kind,node,pid,path,ch:path.replace(/^assets\/txt\/(?:n\/)?/i,''),group:path.includes('/talks_')?'Hội thoại nhỏ':'Kịch bản',ctx:path+' · '+line+(kind==='choice'?' · Choice':kind==='title'?' · Title':''),pre:'',post:'',v:'',st:0});
 }
 let lineNo=0;
 for(const m of text.matchAll(/[^\r\n]*(?:\r\n|\n|\r|$)/g)){
  const line=m[0].replace(/[\r\n]+$/,''),s=line.trim();lineNo++;
  if(!s||/^(?:;|；|\/\/|#|【|\\|[{}\[\]])/.test(s))continue;
  const base=m.index;
  if(s.startsWith('@')){
   if(/^@chaptertitle\s+/i.test(s)){
    const a=line.match(/@chaptertitle\s+/i);add(line.slice(a.index+a[0].length),base+a.index+a[0].length,lineNo,'title');
   }else if(/^@select\s/i.test(s)){
    const v=line.indexOf('values=');
    if(v>=0)for(const x of line.slice(v+7).matchAll(/「([^」]*)」/g))add(x[1],base+v+7+x.index+1,lineNo,'choice');
   }
   continue;
  }
  if(s.startsWith('「')&&s.endsWith('」')){const start=line.indexOf('「');add(s.slice(1,-1),base+start+1,lineNo,'quote')}
  else if(!s.startsWith('"')||s.endsWith('"'))add(line,base,lineNo,'line');
 }
 return result;
}
// Unity Localization StringTable serialized fields (named StringTable asset path,
// exact locale, entry IDs and managed-reference metadata). AssetTable is excluded.
function isStringTablePath(path){return /(?:^|\/)(?:tables?[_ -]?strings?|string[_ -]?tables?)(?:\/|$)/i.test(path)&&!/tables?[_ -]?assets?/i.test(path)}
function stringTable(data,obj,path,cls=null){
 const isClass=confirmedStringTable(cls),verified=isClass||!cls&&obj.stringTableTree;
 if(cls&&!isClass||!verified&&!isStringTablePath(path))return null;
 const b=data.subarray(obj.start,obj.end),d=dv(b);ok(b.length>=64&&d.getBigUint64(0,true)===0n);
 let p=28;const name=readAlignedString(b,p);p=name.after;const langField=readAlignedString(b,p);p=langField.after;const lang=exactLocaleTag(langField.text);
 if(!lang||!verified&&(exactPathLocale(path)||pathLanguage(path))!==lang)return null;
 ok(p+12<=b.length);p+=12;
 function u(){ok(p+4<=b.length);const n=d.getUint32(p,true);p+=4;return n}
 function meta(){const n=u();ok(n<=10000&&p+n*8<=b.length);p+=n*8}
 meta();const count=u();ok(count<=100000&&p+count*16<=b.length);
 const rows=[],ids=new Set();
 for(let j=0;j<count;j++){
  ok(p+8<=b.length);const id=d.getBigInt64(p,true).toString();p+=8;ok(!ids.has(id));ids.add(id);
  const at=p,field=readAlignedString(b,p);p=field.after;meta();const s=field.text.trim();
  // The value is already a verified LocalizedString field, not arbitrary
  // memory. Preserve normal display labels with parenthetical suffixes or
  // natural hyphenation while rejecting technical identifiers and function calls.
  if(!s||isTechnicalDisplayText(s)||/^(?:[\w./-]+\.(?:json|xml|csv|tsv|txt|ini|log|lua|js|cs|py|yaml|yml|bin|bundle)|[A-Fa-f0-9]{16,})$/i.test(s)||/^(?:null|undefined|NaN|void|(?:var|const|let|function|class)\s+[\w.$]+(?:\s*[=;({]|$)|[\w.$]+\([^)]*\)\s*;?|[\w.$]+\s+\([^)]*\)\s*;|[\w.$]+\s*=\s*[^=]+;?)$/i.test(s)||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s))continue;
  if(lang==='en'&&!['en','latin'].includes(textLanguage(s,{declaredLocale:lang}))||lang==='ja'&&!['ja','cjk'].includes(textLanguage(s,{declaredLocale:lang})))continue;
  rows.push({s,start:at,end:field.after,lang,q:'unityStringTable',declaredLocale:lang,table:'UnityStringTable',key:id,ch:name.text,group:'Unity StringTable',ctx:name.text+' · '+id,pre:field.text.slice(0,field.text.length-field.text.trimStart().length),post:field.text.slice(field.text.trimEnd().length),v:'',st:0});
 }
 // Managed reference registry is preserved unchanged, including all Smart Format metadata.
 ok(p+8<=b.length&&d.getUint32(p,true)===2&&d.getUint32(p+4,true)<=10000);
 if(d.getUint32(p+4,true)===0)ok(p+8===b.length);
 return {body:b,rows,lang};
}
function rewriteStringTable(x,rs){
 const valid=new Map(selectedRows(x).map(r=>[r.start,r])),parts=[];let p=0;
 for(const r of rs.sort((a,b)=>a.start-b.start)){
  const a=valid.get(r.start);ok(a&&r.s===a.s&&r.key===a.key&&r.end===a.end&&r.path===x.path&&r.start>=p);
  const v=te.encode(a.pre+r.v+a.post),len=new Uint8Array(4);dv(len).setUint32(0,v.length,true);
  parts.push((x.stringTable||x.typedDisplay).body.subarray(p,r.start),len,v,new Uint8Array(align(v.length,4)-v.length));p=r.end;
 }
 parts.push((x.stringTable||x.typedDisplay).body.subarray(p));return concat(parts);
}
function selectTextAssets(data,dir,index,classes=new Map(),owner='self'){
 const selected=[];let paths;try{paths=containerPaths(data,dir)}catch{paths=new Map()}
 for(const obj of dir.objs){
  if(![49,102,114].includes(obj.id)||obj.end-obj.start>2*1024*1024)continue;
  let path=paths.get(obj.pid)||'';
  if(obj.id===114||obj.id===102){
   try{
    const cls=obj.id===114?behaviourClass(data.subarray(obj.start,obj.start+28),dir,owner,classes):null;
    if(obj.id===114){
     if(!path&&(confirmedStringTable(cls)||!cls&&obj.stringTableTree))path='StringTable:'+obj.pid;
     const t=stringTable(data,obj,path,cls);if(t&&t.rows.length){selected.push({node:index,dir,obj,path,lang:t.lang,stringTable:t});continue;}
    }
    if(obj.displayTree&&pathLanguage(path)!=='other'){
     const x=typedDisplayRows(data.subarray(obj.start,obj.end),obj.displayTree,obj.id,cls,path);
     if(x?.rows.length)selected.push({node:index,dir,obj,path:path||'TypedDisplay:'+obj.pid,lang:x.rows[0].lang,typedDisplay:x});
    }
   }catch{}continue;
  }
  if(pathLanguage(path)==='other'&&!exactPathLocale(path))continue;
  let asset;try{asset=textAsset(data,obj)}catch{continue}
  const name=path||asset.name,lang=locale(name);
  if(lang){selected.push({node:index,dir,obj,asset,path:name,lang});continue}
  const desc=detectStructuredText(asset.text,name,{embedded:true});
  if(desc)selected.push({node:index,dir,obj,asset,path:name,lang:desc.lang,desc});
 }
 return selected;
}
function selectedRows(x){
 if(x.typedDisplay)return x.typedDisplay.rows.map(r=>({...r,node:x.node,pid:x.obj.pid,path:x.path,structuredAsset:true}));
 if(x.stringTable)return x.stringTable.rows.map(r=>({...r,node:x.node,pid:x.obj.pid,path:x.path,structuredAsset:true}));
 if(x.desc)return x.desc.rows.map(r=>({...r,node:x.node,pid:x.obj.pid,path:x.path,structuredAsset:true,ctx:x.path+' · '+r.ctx}));
 return rowsFromScript(x.asset.text,x.lang,x.node,x.obj.pid,x.path);
}
function chooseLanguage(selected){
 const lang=chooseSourceLocale(selected.map(x=>x.lang));
 return selected.filter(x=>x.lang===lang);
}
function inspect(b){
 const bundle=readUnityFS(b),selected=[],classes=new Map(),dirs=[];
 for(let i=0;i<bundle.nodes.length;i++){
  const n=bundle.nodes[i];if(/\.(?:resS|resource)$/i.test(n.name))continue;
  const data=bundle.data.subarray(n.off,n.off+n.len);let dir;try{dir=directory(data)}catch{continue}if(!dir)continue;
  dirs.push({i,n,data,dir});localScripts(data,dir,n.name,classes);
 }
 for(const {i,n,data,dir} of dirs)selected.push(...selectTextAssets(data,dir,i,classes,n.name));
 return {bundle,selected:chooseLanguage(selected)};
}
// Scan UnityFS using small Blob ranges. SerializedFile directory entries
// identify object classes and locations without inflating texture/audio data.
// Actual edits still go through the existing CRC-verified writable parser.
export async function scanBundleTextRows(blob){
 const bundle=await openLargeBundle(blob),selected=[],classes=new Map(),dirs=[];
 let nodesRead=0,nodesUnread=0,objectsUnread=0;
 for(let i=0;i<bundle.nodes.length;i++){
  const node=bundle.nodes[i];
  if(/\.(?:resS|resource)$/i.test(node.name))continue;
  let dir;
  try{
   const h=await bundle.fetch(node.off,Math.min(node.len,48)),d=dv(h),v=d.getUint32(8);
   if(v<17||v>23)throw Error('SerializedFile chưa hỗ trợ');
   const base=v>=22?Number(d.getBigUint64(32)):d.getUint32(12);
   if(!Number.isSafeInteger(base)||base>16*1024*1024||base>node.len||base<h.length)throw Error('Metadata ngoài giới hạn an toàn');
   dir=directory(await bundle.fetch(node.off,base),node.len);
   if(!dir)throw Error('SerializedFile chưa hỗ trợ');
  }catch{nodesUnread++;continue}
  nodesRead++;
  dirs.push({i,node,dir});
  for(const o of dir.objs)if(o.id===115&&o.end-o.start<=1024)try{registerScript(classes,node.name,o.pid,await bundle.fetch(node.off+o.start,o.end-o.start))}catch{}
 }
 for(const {i,node,dir} of dirs){
  const get=o=>bundle.fetch(node.off+o.start,o.end-o.start);
  let paths=new Map();
  const container=dir.objs.find(o=>o.id===142);
  if(container){
   try{if(container.end-container.start>16*1024*1024)throw Error('Container lớn');paths=pathsFromContainer(await get(container))}
   catch{objectsUnread++}
  }
  for(const obj of dir.objs){
   if(![49,102,114].includes(obj.id))continue;
   let path=paths.get(obj.pid)||'',cls=null;
   if(obj.id===114){
    if(!classes.size&&!obj.stringTableTree&&!obj.displayTree&&!isStringTablePath(path))continue;
    try{if(obj.end-obj.start>=28)cls=behaviourClass(await bundle.fetch(node.off+obj.start,28),dir,node.name,classes)}catch{}
    if(!(obj.displayTree&&canReadTypedDisplay(obj.displayTree.kind,obj.id,cls))&&(cls&&!confirmedStringTable(cls)||!confirmedStringTable(cls)&&!obj.stringTableTree&&!isStringTablePath(path)))continue;
    if(!path&&(confirmedStringTable(cls)||!cls&&obj.stringTableTree))path='StringTable:'+obj.pid;
   }else if(pathLanguage(path)==='other'&&!exactPathLocale(path))continue;
   // Never scan an arbitrary MonoBehaviour or a texture/model payload.
   if(obj.id===49&&/(?:\.(?:skel|atlas|ress|resource)$|Baking Set\.|(?:^|\/)(?:shaders|textures|sprites|audio|video)(?:\/|$))/i.test(path))continue;
   if(obj.end-obj.start>2*1024*1024){if(obj.id===114||locale(path))objectsUnread++;continue}
   try{
    const body=await get(obj),local={...obj,start:0,end:body.length};
    if(obj.id===114||obj.id===102){
     if(obj.id===114){const t=stringTable(body,local,path,cls);if(t?.rows.length){selected.push({node:i,dir,obj,path,lang:t.lang,stringTable:t});continue;}}
     if(obj.displayTree&&pathLanguage(path)!=='other'){const x=typedDisplayRows(body,obj.displayTree,obj.id,cls,path);if(x?.rows.length)selected.push({node:i,dir,obj,path:path||'TypedDisplay:'+obj.pid,lang:x.rows[0].lang,typedDisplay:x});}
     continue;
    }
    let asset;try{asset=textAsset(body,local)}catch{continue}
    const name=path||asset.name,lang=locale(name);
    if(lang){selected.push({node:i,dir,obj,asset,path:name,lang});continue}
    const desc=detectStructuredText(asset.text,name,{embedded:true});
    if(desc)selected.push({node:i,dir,obj,asset,path:name,lang:desc.lang,desc});
   }catch{if(obj.id===114||locale(path))objectsUnread++}
  }
 }
 const chosen=chooseLanguage(selected);return {rows:chosen.flatMap(selectedRows),selected:chosen,nodeLengths:bundle.nodes.map(n=>n.len),rawSize:bundle.total,nodesRead,nodesUnread,objectsUnread};
}
export function bundleHasScenario(b){return inspect(b).selected.some(x=>selectedRows(x).length)}
export function bundleRows(b){return inspect(b).selected.flatMap(selectedRows)}
export function structuredAssetRows(bytes){
 const dir=directory(bytes);if(!dir)return [];
 const classes=new Map();localScripts(bytes,dir,'self',classes);
 return chooseLanguage(selectTextAssets(bytes,dir,0,classes,'self')).filter(x=>x.desc||x.stringTable||x.typedDisplay).flatMap(selectedRows);
}
function writeSerialized(bytes,dir,edited){
 const header=bytes.slice(0,dir.base),d=dv(header),chunks=[header];
 let p=dir.base,cursor=dir.base;
 const add=b=>{chunks.push(b);p+=b.length};
 for(const obj of dir.objs){
  add(bytes.subarray(cursor,obj.start));const start=p;
  if(dir.version>=22)d.setBigUint64(obj.entry+8,BigInt(start-dir.base),true);
  else d.setUint32(obj.entry+8,start-dir.base,true);
  const body=edited.get(obj.pid)||bytes.subarray(obj.start,obj.end);add(body);
  d.setUint32(obj.entry+(dir.version>=22?16:12),body.length,true);
  cursor=obj.end;add(new Uint8Array(((obj.end-p)%16+16)%16));
 }
 add(bytes.subarray(cursor));
 if(dir.version>=22)d.setBigUint64(24,BigInt(p));else d.setUint32(4,p);
 return concat(chunks);
}
export function writeBundle(b,rows){
 const changed=rows.filter(r=>r.st===2&&r.v!==r.s);
 if(!changed.length)return b;
 const {bundle,selected}=inspect(b),groups=new Map();
 for(const r of changed){
  const k=r.node+':'+r.pid;const a=groups.get(k)||[];a.push(r);groups.set(k,a);
 }
 const files=new Map(),expected=new Map();let edits=0;
 for(const x of selected){
  const rs=groups.get(x.node+':'+x.obj.pid);if(!rs)continue;
  if(x.stringTable||x.typedDisplay){const body=rewriteStringTable(x,rs);edits+=rs.length;expected.set(x.node+':'+x.obj.pid,{body});const f=files.get(x.node)||{dir:x.dir,edits:new Map()};f.edits.set(x.obj.pid,body);files.set(x.node,f);continue;}
  const original=x.asset.text,valid=new Map(selectedRows(x).map(r=>[r.start,r]));
  let p=0;const parts=[];let newText;
  if(x.desc){
   for(const r of rs){const v=valid.get(r.start);ok(v&&v.s===r.s&&v.end===r.end&&r.path===x.path);edits++}
   newText=writeStructuredText(original,x.desc,rs);
  }else{
   for(const r of rs.sort((a,b)=>a.start-b.start)){
    const v=valid.get(r.start);ok(v&&v.s===r.s&&v.end===r.end&&r.start>=p&&r.path===x.path);ok(!/[\r\n]/.test(r.v));
    parts.push(original.slice(p,r.start),r.v);p=r.end;edits++;
   }
   parts.push(original.slice(p));newText=parts.join('');
  }
  expected.set(x.node+':'+x.obj.pid,newText);
  const payload=encodeUnityText(newText,x.asset.encoding),len=new Uint8Array(4);dv(len).setUint32(0,payload.length,true);
  const data=concat([x.asset.prefix,len,payload,new Uint8Array(align(payload.length,4)-payload.length)]);
  const f=files.get(x.node)||{dir:x.dir,edits:new Map()};f.edits.set(x.obj.pid,data);files.set(x.node,f);
 }
 ok(edits===changed.length);
 const replacements=new Map();
 for(const [i,f] of files){const n=bundle.nodes[i];replacements.set(i,writeSerialized(bundle.data.subarray(n.off,n.off+n.len),f.dir,f.edits))}
 const result=buildUnityFS(bundle,replacements);
 // Re-read rewritten directory and exact edited TextAsset payloads before returning.
 const after=readUnityFS(result);
 // Fail closed if the repacker alters any non-target object, node identity,
 // or directory entry count. Validate against the original binary, not
 // the language filter (translated rows may no longer be English).
 ok(after.nodes.length===bundle.nodes.length);
 for(let i=0;i<bundle.nodes.length;i++){
  const old=bundle.nodes[i],next=after.nodes[i];
  ok(old.name===next.name&&old.flags===next.flags);
  const a=bundle.data.subarray(old.off,old.off+old.len),b=after.data.subarray(next.off,next.off+next.len),f=files.get(i);
  if(!f){ok(a.length===b.length&&a.every((v,j)=>v===b[j]));continue}
  const dir=directory(b);ok(dir&&dir.objs.length===f.dir.objs.length);
  const afterObjects=new Map(dir.objs.map(o=>[o.pid,o]));
  for(const original of f.dir.objs){
   const o=afterObjects.get(original.pid);ok(o&&o.id===original.id);
   if(f.edits.has(original.pid))continue;
   ok(o.end-o.start===original.end-original.start&&a.subarray(original.start,original.end).every((v,j)=>v===b[o.start+j]));
  }
 }
 for(const [k,t] of expected){const [index,pid]=k.split(':'),node=after.nodes[Number(index)],data=after.data.subarray(node.off,node.off+node.len),dir=directory(data);const obj=dir.objs.find(o=>o.pid===pid);ok(obj&&(typeof t==='string'?textAsset(data,obj).text===t:t.body.length===obj.end-obj.start&&t.body.every((v,j)=>data[obj.start+j]===v)));}
 return result;
}
export function writeStructuredAsset(bytes,rows){
 const dir=directory(bytes);ok(dir);
 const classes=new Map();localScripts(bytes,dir,'self',classes);
 const selected=chooseLanguage(selectTextAssets(bytes,dir,0,classes,'self')).filter(x=>x.desc||x.stringTable||x.typedDisplay),groups=new Map();
 for(const r of rows.filter(r=>r.st===2&&r.v!==r.s)){const arr=groups.get(r.pid)||[];arr.push(r);groups.set(r.pid,arr)}
 if(!groups.size)return bytes;
 const replacements=new Map(),expected=new Map();
 for(const x of selected){const rs=groups.get(x.obj.pid);if(!rs)continue;
  if(x.stringTable||x.typedDisplay){const body=rewriteStringTable(x,rs);replacements.set(x.obj.pid,body);expected.set(x.obj.pid,{body});continue;}
  const value=writeStructuredText(x.asset.text,x.desc,rs),payload=encodeUnityText(value,x.asset.encoding),len=new Uint8Array(4);dv(len).setUint32(0,payload.length,true);
  replacements.set(x.obj.pid,concat([x.asset.prefix,len,payload,new Uint8Array(align(payload.length,4)-payload.length)]));expected.set(x.obj.pid,value);
 }
 ok(replacements.size===groups.size);
 const result=writeSerialized(bytes,dir,replacements),after=directory(result);
 for(const [pid,value] of expected){const obj=after.objs.find(o=>o.pid===pid);ok(obj&&(typeof value==='string'?textAsset(result,obj).text===value:value.body.length===obj.end-obj.start&&value.body.every((v,j)=>result[obj.start+j]===v)))}
 return result;
}

const RANGE_PREFIX='VN_UNITY_RANGE_V1\n';
export const isRangeSource=s=>typeof s==='string'&&s.startsWith(RANGE_PREFIX);
export const parseRangeSource=s=>JSON.parse(s.slice(RANGE_PREFIX.length));
async function fingerprint(blob){const a=await blob.slice(0,Math.min(65536,blob.size)).arrayBuffer(),b=await blob.slice(Math.max(0,blob.size-65536)).arrayBuffer();const data=concat([new Uint8Array(a),new Uint8Array(b)]);return blob.size+':'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('')}
export async function makeRangeSource(blob,report,path){
 // Only fully verified length-prefixed fields in nodes small enough to
 // rebuild independently. Other objects/media stay in compressed Blob slices.
 const declared=exactPathLocale(path)||pathLanguage(path);
 const rows=report.rows.filter(r=>['unityTypedDisplay','unityStringTable'].includes(r.q)&&report.nodeLengths[r.node]<=16*1024*1024&&declared!=='other'&&(!declared||r.lang===declared));
 if(!rows.length)return null;
 return RANGE_PREFIX+JSON.stringify({path,fingerprint:await fingerprint(blob),rows});
}
export async function writeRangeSource(blob,source,dialogs,invalid,onProgress=async()=>{}){
 const parsed=parseRangeSource(source);ok(await fingerprint(blob)===parsed.fingerprint);
 const report=await scanBundleTextRows(blob),bundle=await openLargeBundle(blob),groups=new Map(),expected=new Map(parsed.rows.map(r=>[r.node+'|'+r.pid+'|'+r.key,r]));
 for(const d of dialogs){const l=d.location,r=expected.get(l.node+'|'+l.pid+'|'+l.key),v=String(d.translated??'').trim();ok(r&&r.s===d.quote&&r.start===l.start&&r.end===l.end);if(!v||v===r.s)continue;ok(!invalid({...d,location:r},v));const k=r.node+'|'+r.pid,m=groups.get(k)||[];m.push({...r,v,st:2});groups.set(k,m)}
 if(!groups.size)return {blob,changed:false};
 const files=new Map();let written=0;
 for(const x of report.selected){const rs=groups.get(x.node+'|'+x.obj.pid);if(!rs)continue;ok(x.typedDisplay||x.stringTable);
  const body=rewriteStringTable(x,rs),map=files.get(x.node)||new Map();map.set(x.obj.pid,body);files.set(x.node,map);written++;
 }
 ok(written===groups.size);const replacements=new Map();
 for(const [i,edits] of files){const n=bundle.nodes[i];ok(n.len<=16*1024*1024);const raw=await bundle.fetch(n.off,n.len),dir=directory(raw);ok(dir);
  const out=writeSerialized(raw,dir,edits),after=directory(out);ok(after&&after.objs.length===dir.objs.length);
  for(const o of dir.objs){const a=after.objs.find(x=>x.pid===o.pid),bytes=edits.get(o.pid)||raw.subarray(o.start,o.end);ok(a&&a.id===o.id&&a.end-a.start===bytes.length&&bytes.every((v,j)=>v===out[a.start+j]));}
  replacements.set(i,out);
 }
 const out=await repackRange(blob,bundle,replacements);
 return {blob:out,changed:true,originalCRC:await bundleCRC(blob,onProgress),outputCRC:await bundleCRC(out,onProgress),originalSize:blob.size,outputSize:out.size};
}
