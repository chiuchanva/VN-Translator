// Utage AdvImportBook serialized Excel-style grid. Never expose command,
// argument, voice, comment or non-English columns.
const td=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}),te=new TextEncoder();
const align=n=>Math.ceil(n/4)*4;
function ok(x){if(!x)throw Error('Cấu trúc bảng Utage chưa hỗ trợ. Không sửa tệp gốc.')}
export function parseUtageEnglish(body,preferred=null){
 const d=new DataView(body.buffer,body.byteOffset,body.byteLength);let p=28;
 function u(){ok(p+4<=body.length);const v=d.getUint32(p,true);p+=4;return v}
 function span(){const at=p,n=u(),start=p;p=align(p+n);ok(n<=1048576&&p<=body.length);return {at,start,n}}
 function text(f){return td.decode(body.subarray(f.start,f.start+f.n))}
 function str(){return text(span())}
 ok(body.length>=64&&d.getBigUint64(0,true)===0n&&/\.book$/i.test(str())&&u()===0);
 const sheets=u();ok(sheets>0&&sheets<=256);const sets={en:new Map(),ja:new Map()};
 for(let sheet=0;sheet<sheets;sheet++){
  const count=u();ok(count>0&&count<=100000);let en=-1,ja=-1,command=-1,source=-1;const pending=[];
  for(let i=0;i<count;i++){
   const index=u(),n=u();ok(n<=256);const fields=[];for(let j=0;j<n;j++)fields.push(span());
   const a=u(),b=u();ok(a<=1&&b<=1);
   if(i===0){
    const header=fields.map(text);en=header.findIndex(x=>x.trim().toLowerCase()==='english');ja=header.findIndex(x=>x.trim().toLowerCase()==='japanese');command=header.findIndex(x=>x==='Command');source=header.findIndex(x=>x==='Text');
    if(en>=0||ja>=0)ok(command>=0&&source>=0&&en!==source&&ja!==source);
   }else if(fields[command]){
    const cmd=text(fields[command]).trim();if(!['','Selection','WaitPopup'].includes(cmd))continue;
    for(const [locale,idx] of [['en',en],['ja',ja]])if(idx>=0&&fields[idx]?.n)pending.push({locale,key:sheet+':'+index,f:fields[idx],line:index});
   }
  }
  const bookPath=str();ok(bookPath.length>0&&bookPath.includes(':'));
  const chapter=bookPath.slice(bookPath.lastIndexOf(':')+1);for(let i=0;i<5;i++)u();
  for(const row of pending){ok(!sets[row.locale].has(row.key));sets[row.locale].set(row.key,{...row,chapter})}
 }
 ok(p===body.length);const locale=preferred||(sets.en.size?'en':'ja'),records=new Map();ok(sets[locale]);
 for(const [key,row] of sets[locale]){const f=row.f,raw=text(f),s=raw.trim();if(!s)continue;const sub=te.encode(raw.slice(0,raw.length-raw.trimStart().length)).length;records.set(key,{text:raw,at:f.at,sub:0,fieldOffset:f.at,old:s,trimmedOffset:sub,line:row.line,kind:'utageText',chapter:row.chapter})}
 return {records,sheets,locale};
}
