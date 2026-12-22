// Strict I2 LanguageSourceAsset schema used in stripped Unity player builds.
// Non-English field ranges are skipped, not decoded or reserialized.
const td=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}),te=new TextEncoder();
const align=n=>Math.ceil(n/4)*4;
function ok(x){if(!x)throw Error('Cấu trúc bảng I2 Localization không hỗ trợ; chưa sửa tệp gốc.')}
export function parseI2English(body,preferred=null){
 const d=new DataView(body.buffer,body.byteOffset,body.byteLength);
 let p=28;
 function u(){ok(p+4<=body.length);const v=d.getUint32(p,true);p+=4;return v}
 function span(){const at=p,n=u(),start=p;p=align(p+n);ok(n<=1048576&&p<=body.length);return {at,start,n}}
 function text(f){return td.decode(body.subarray(f.start,f.start+f.n))}
 function str(){return text(span())}
 ok(body.length>=64&&d.getBigUint64(0,true)===0n&&str()==='I2Languages');
 // The LanguageSourceData envelope in this serialized version.
 ok(u()===0&&u()===0&&u()===1);
 const n=u();ok(n>0&&n<=100000);
 const terms=[],seen=new Set();let width=0;
 for(let i=0;i<n;i++){
  const key=str(),type=u(),count=u();ok(key.length>0&&!seen.has(key)&&count>0&&count<=128&&type<=32);seen.add(key);
  if(!width)width=count;ok(count===width);
  const fields=[];for(let j=0;j<count;j++)fields.push(span());
  const flags=u();ok(flags===count);p=align(p+flags);ok(p<=body.length);
  const touch=u();ok(touch===0||touch===count);for(let j=0;j<touch;j++)span();
  terms.push({key,type,fields,line:i+1});
 }
 ok(u()===0&&u()===1&&u()===0);
 const count=u();ok(count===width);const langs=[];
 for(let i=0;i<count;i++){const name=str(),code=str().toLowerCase();u();ok(/^[a-z][a-z0-9-]{1,14}$/.test(code)&&!langs.includes(code));langs.push(code)}
 const available=code=>langs.includes(code)&&terms.some(t=>t.type===0&&t.fields[langs.indexOf(code)]?.n>0);
 const locale=preferred||(available('en')?'en':'ja'),idx=langs.indexOf(locale);ok(['en','ja'].includes(locale)&&idx>=0);
 const records=new Map();
 for(const t of terms){
  if(t.type!==0)continue; // Text only, never font, sprites, sound or other references.
  const f=t.fields[idx],raw=text(f),s=raw.trim();if(!s)continue;
  const sub=te.encode(raw.slice(0,raw.length-raw.trimStart().length)).length;
  records.set(t.key,{text:raw,at:f.at,sub:0,fieldOffset:f.at,old:s,trimmedOffset:sub,line:t.line,kind:'i2Text'});
 }
 return {records,locale,languageCount:count,termCount:n};
}
