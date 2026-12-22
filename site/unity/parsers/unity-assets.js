// Unity serialized files v22/v23, little-endian player builds without a type tree.
// v23 modifies TypeTree encoding; stripped player files retain this directory layout.
// Read only known ScriptableObject schemas. All positions are byte offsets.
const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
const encoder=new TextEncoder();
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const align=(n,k)=>Math.ceil(n/k)*k;
const schemas={
 Lang:{width:2,columns:[1],label:'Giao diện'},
 TalkData:{width:5,columns:[2],label:'Hội thoại'},
 TaskData:{width:3,columns:[1,2],label:'Nhiệm vụ'}
};
function check(ok){
 if(!ok)throw Error('Cấu trúc Unity không khớp hoặc tệp bị cắt. Không thể ghi an toàn.');
}
function directory(b){
 const d=view(b);
 if(b.length<64)throw Error('Tệp Unity bị cắt hoặc không phải SerializedFile.');
 const version=d.getUint32(8);
 if(![22,23].includes(version)||d.getUint8(16)!==0)
   throw Error('Định dạng tệp Unity này chưa được hỗ trợ. Hãy thử mở ZIP/APK game hoặc thư mục Localization.');
 const dataOffset=d.getBigUint64(32),base=Number(dataOffset),end=48+d.getUint32(20);
 check(d.getBigUint64(24)===BigInt(b.length)&&dataOffset<=BigInt(b.length)&&end<=base&&base<=b.length);
 let p=b.indexOf(0,48);
 check(p>48&&p<100&&p+10<=end);
 const unityVersion=decoder.decode(b.subarray(48,p));
 p+=5;
 if(b[p++]!==0)throw Error('Cấu trúc tệp Unity này chưa được hỗ trợ. Hãy thử mở ZIP/APK game hoặc thư mục Localization.');
 const count=d.getUint32(p,true);p+=4;
 check(count<65536&&p+count*23<=end);
 const types=[];
 for(let i=0;i<count;i++){
  check(p+23<=end);
  const id=d.getInt32(p,true);types.push(id);
  p+=23+(id===114?16:0);
  check(p<=end);
 }
 check(p+4<=end);
 const size=d.getUint32(p,true);p=align(p+4,4);
 check(p+size*24<=end&&size<500000);
 const entries=[];
 for(let i=0;i<size;i++,p+=24){
  const offset=d.getBigUint64(p+8,true),len=d.getUint32(p+16,true),type=d.getUint32(p+20,true);
  check(type<types.length&&offset<=BigInt(b.length-base));
  const start=base+Number(offset);
  check(start+len<=b.length);
  entries.push({pos:p,start,end:start+len,id:types[type]});
 }
 entries.sort((a,b)=>a.start-b.start);
 for(let j=1;j<entries.length;j++)check(entries[j-1].end<=entries[j].start);
 return {base,entries,version,unityVersion};
}
function tables(bytes){
 const dir=directory(bytes),d=view(bytes),tables=[];
 for(const obj of dir.entries){
  if(obj.id!==114||obj.end-obj.start<44||d.getBigUint64(obj.start,true)!==0n)continue;
  let p=obj.start+28;
  function int(){check(p+4<=obj.end);p+=4;return d.getUint32(p-4,true)}
  function field(){
   const start=p,len=int();check(len<=1048576&&p+len<=obj.end);
   const text=decoder.decode(bytes.subarray(p,p+len));p=align(p+len,4);
   return {text,start,end:p};
  }
  if(![4,8].includes(d.getUint32(p,true)))continue;
  // Only interpret an exact known table name; do not decode arbitrary MonoBehaviour data.
  const nameLen=d.getUint32(p,true);
  if(p+4+nameLen>obj.end)continue;
  const candidate=bytes.subarray(p+4,p+4+nameLen);
  if(!candidate.every(x=>x>=32&&x<127))continue;
  const name=field().text;
  if(!Object.hasOwn(schemas,name))continue;
  const schema=schemas[name],count=int();
  check(count>0&&count<=128);
  const locales=new Set();
  for(let i=0;i<count;i++){
   const locale=field().text.toLowerCase(),n=int();
   check(/^[a-z][a-z0-9_-]{1,14}$/.test(locale)&&!locales.has(locale)&&n<=100000&&p+4*n*schema.width<=obj.end);
   locales.add(locale);
   const lang=/^(en|eng|en[-_]us|english)$/.test(locale)?'en':/^(jp|ja|jpn|japanese)$/.test(locale)?'ja':'';
   const rows=[];
   for(let j=0;j<n;j++){
    const row=[];
    for(let k=0;k<schema.width;k++)row.push(field());
    if(lang)rows.push(row);
   }
   if(lang)tables.push({name,schema,obj,rows,lang,locale});
  }
  check(p===obj.end);
 }
 return {dir,tables};
}
export function inspectUnityAssets(bytes){
 const {dir,tables:all}=tables(bytes);
 const types={};for(const entry of dir.entries)types[entry.id]=(types[entry.id]||0)+1;
 return {version:dir.version,unityVersion:dir.unityVersion,objectCount:dir.entries.length,textAssets:types[49]||0,monoBehaviours:types[114]||0,supportedTables:all.length};
}
export function assetRows(bytes){
 const {tables:all}=tables(bytes),result=[];
 const lang=all.some(t=>t.lang==='en')?'en':'ja';
 for(const {name,schema,rows,lang:l,locale} of all){
  if(l!==lang)continue;
  let section='';
  for(let j=0;j<rows.length;j++){
   const row=rows[j];
   if(name!=='Lang'&&j===0)continue; // field names, not dialogue
   if(name==='TalkData'&&row[0].text)section=row[0].text;
   for(const col of schema.columns){
    const {text,start,end}=row[col],s=text.trim();
    if(!s)continue;
    result.push({start,end,s,lang,q:'unityBinary',table:name,locale,
     ch:section||schema.label,group:schema.label,ctx:name+' · '+(section||row[0].text)+' · '+(j+1)+'/'+col,
     pre:text.slice(0,text.length-text.trimStart().length),post:text.slice(text.trimEnd().length),v:'',st:0});
   }
  }
 }
 return result;
}
export function writeAssets(bytes,rows){
 const edits=rows.filter(r=>r.st===2&&r.v!==r.s).sort((a,b)=>a.start-b.start);
 if(!edits.length)return bytes;
 const {entries,base}=directory(bytes);
 const allowed=new Map(assetRows(bytes).map(r=>[r.start,r]));
 const header=bytes.slice(0,base),d=view(header),chunks=[header];
 let cursor=base,len=base,index=0;
 const add=part=>{chunks.push(part);len+=part.length};
 for(const obj of entries){
  add(bytes.subarray(cursor,obj.start));
  const start=len;
  d.setBigUint64(obj.pos+8,BigInt(start-base),true);
  cursor=obj.start;
  while(index<edits.length&&edits[index].start<obj.end){
   const edit=edits[index++],r=allowed.get(edit.start);
   check(r&&r.s===edit.s&&r.end===edit.end&&cursor<=r.start&&r.end<=obj.end);
   add(bytes.subarray(cursor,r.start));
   const raw=encoder.encode(r.pre+edit.v+r.post);
   check(raw.length<=1048576);
   const encoded=new Uint8Array(4+align(raw.length,4));
   view(encoded).setUint32(0,raw.length,true);encoded.set(raw,4);
   add(encoded);cursor=r.end;
  }
  add(bytes.subarray(cursor,obj.end));cursor=obj.end;
  d.setUint32(obj.pos+16,len-start,true);
  // Preserve the alignment of every subsequent object without rewriting unrelated data.
  add(new Uint8Array(((obj.end-len)%16+16)%16));
 }
 check(index===edits.length);
 add(bytes.subarray(cursor));d.setBigUint64(24,BigInt(len));
 const out=new Uint8Array(len);let at=0;
 for(const part of chunks){out.set(part,at);at+=part.length}
 const reread=new Map(assetRows(out).map(r=>[r.ctx,r]));
 for(const e of edits)check(reread.get(e.ctx)?.s===e.v);
 return out;
}
