import {localizationPath} from '../localization-paths.js';
const identifier=/^[\w][\w.\-/:%]*$/u;
const header=/^(?:key|keys|id|identifier|name|token)$/i;
const valueHeader=/^(?:text|value|string|source|original|message|dialogue|english|en|japanese|ja|vi|vietnamese)(?:\s*\([a-z-]+\))?$/i;
export function readUnityKeyValue({name,raw,put}){
 const bom=raw.startsWith('\ufeff')?1:0;
 const lines=[...raw.slice(bom).matchAll(/[^\r\n]+/g)];
 if(!lines.length)return false;
 const entries=[];
 for(const [i,m] of lines.entries()){
  if(!m[0].trim())continue;
  const split=m[0].indexOf(';');
  if(split<1)return false;
  const key=m[0].slice(0,split),value=m[0].slice(split+1);
  if(!identifier.test(key)||value.includes(';'))return false;
  if(!entries.length&&header.test(key)&&valueHeader.test(value.trim().replace(/^"|"$/g,'')))return false;
  entries.push({key,value,start:bom+m.index+split+1,end:bom+m.index+m[0].length,line:i+1});
 }
 // A recognized localization directory supplies format context; for standalone
 // files require multiple key-like records to avoid treating arbitrary text as data.
 const recognized=!!localizationPath(name,{bareLocale:true});
 if(!entries.length||(!recognized&&(entries.length<2||!entries.some(r=>/[_\d]/.test(r.key)))))return false;
 const keys=new Set(entries.map(r=>r.key));
 if(keys.size!==entries.length)throw Error('Bảng key;value có mã trùng lặp. Hãy kiểm tra tệp.');
 for(const r of entries)put(r.start,r.end,r.value,'keyvalue','Hàng '+r.line+' · '+r.key,{key:r.key,sep:';',table:'UnityKeyValue'});
 return true;
}
