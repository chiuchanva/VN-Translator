import {detectSingleLocaleText,exactPathLocale} from './single-locale.js';
import {localeFromPath,localeTag,fieldLocale} from './locale-policy.js';
// Conservative format detector used by archive and embedded TextAsset readers.
import {extractLocalizationRows,writeLocalizationRows} from './localization.js';
import {readUnityKeyValue} from './keyvalue.js';
import {readExtraRows,rereadExtraRows,writeExtraRows,isCompiledInk,isDecryptTranslate,isXUnityName,proseLanguage} from './extra-text.js';
import {writeScenarioLines} from './scenario-lines.js';
import {xliffRows,writeXliff} from './xliff.js';
export function pathLanguage(path){
 if(/BepInEx\/Translation\//i.test(String(path).replaceAll('\\','/'))||/\.(?:xlf|xliff)$/i.test(path))return null;
 return localeFromPath(String(path||''));
}
const marker=/(?:locali[sz]ation|locales?|languages?|i18n|strings?|dialogue|dialog|scenario|story|yarn|ink|translations?|text(?:s)?)/i;
export const isOpaqueTextPath=path=>/\.(?:bytes|loc|lang|strings|dat)$/i.test(String(path||''));
export function plausibleLoosePath(path){
 const n=String(path).replaceAll('\\','/'),lang=pathLanguage(n),base=n.split('/').at(-1);
 if(lang==='other'&&!exactPathLocale(n)||/(?:^|\/)(?:meta|metadata|manifest|catalog|settings|config|package|version|readme|license|changelog|ScriptingAssemblies|RuntimeInitializeOnLoads|AndroidManifest|unityservices)[^/]*\.(?:json|txt|xml)$/i.test(n))return false;
 if(/\.(?:yarn|xlf|xliff|srt|resx)$/i.test(n)||isXUnityName(n)||/\.json$/i.test(n)&&/(?:^|\/)unity_text(?:_apk)?(?:\/|$)/i.test(n))return true;
 if(!/\.(?:json|csv|tsv|txt|xml)$/i.test(n)&&!isOpaqueTextPath(n))return false;
 if(isOpaqueTextPath(n)&&/(?:^|\/)(?:StreamingAssets|Localization|locales?|language|lang|i18n)(?:\/|$)/i.test(n))return true;
 return (/(?:^|\/)(?:StreamingAssets|assets|Localization|locales?|language|lang|i18n)(?:\/|$)/i.test(n)||!!lang)&&
   (marker.test(n)||!!lang||/\.ink\.json$/i.test(base));
}
function detectPreferredStructuredText(raw,name,{embedded=false}={}){
 const p=String(name||''),lang=pathLanguage(p),opaque=isOpaqueTextPath(p);if(lang==='other')return null;
 if(raw.length>2*1024*1024||raw.includes('\0'))return null;
 let virtual=p;
 if(isCompiledInk(raw)||isDecryptTranslate(raw)){virtual=p+'.json';}
 else if(/^\s*(?:\ufeff)?title:\s*[^\r\n]+[\s\S]{0,6000}?^---\s*$/im.test(raw)&&/^===\s*$/m.test(raw)){virtual=p+'.yarn';}
 else if(/<(?:\w+:)?xliff\b/i.test(raw.slice(0,1200)))virtual=p+'.xlf';
 else if(/<(?:resources|locali[sz]ation|strings|language|texts)\b/i.test(raw.slice(0,1200))&&(/\.xml$/i.test(p)||marker.test(p)||lang||opaque&&/\b(?:lang|locale)\s*=/.test(raw.slice(0,1200))))virtual=p+'.xml';
 else if(!/\.(?:csv|tsv|json|txt|yarn|xlf|xliff|xml|srt|resx)$/i.test(p)){
  if(/^\s*[\[{]/.test(raw)&&(marker.test(p)||lang))virtual=p+'.json';
  else if(opaque&&/^\s*[\[{]/.test(raw)){
   // An unnamed .bytes/ .dat JSON needs explicit localization shape.
   try{
    const o=JSON.parse(raw.replace(/^\ufeff/,''));
    if(!o||typeof o!=='object'||!Object.entries(o).some(([k,v])=>localeTag(k)||fieldLocale(k)||/^(?:translations|localizations|locales|languages|localizedstrings)$/i.test(k)&&v&&typeof v==='object'))return null;
    virtual=p+'.json';
   }catch{return null}
  }
  else if((lang||marker.test(p))&&/^(?:\ufeff)?[\w][\w.\-/:]*[;,][^\r\n]+(?:\r?\n|$)/.test(raw))virtual=p+'.csv';
  else if(/^(?:\ufeff)?[^\r\n]*(?:english|japanese|\ben\b|\bja\b)[^\r\n]*[,;\t]/i.test(raw))virtual=p+'.csv';
  else if(!opaque&&(lang||marker.test(p))&&/^[\s\S]*[A-Za-z\p{Script=Hiragana}\p{Script=Katakana}]/u.test(raw))virtual=p+'.txt';
  else return null;
 }
 // Sparse arbitrary JSON is not a localization table. Only obvious language
 // sources, known file names or compiled Ink are considered.
 if(/\.json$/i.test(virtual)&&!isCompiledInk(raw)&&!isDecryptTranslate(raw)&&!lang&&!marker.test(p)&&!opaque)return null;
 if(/\.txt$/i.test(virtual)&&!isXUnityName(p)&&!lang&&!marker.test(p))return null;
 try{
  let rows;if(/\.(?:xlf|xliff)$/i.test(virtual))rows=xliffRows(raw);
  else rows=readExtraRows(raw,virtual,lang||undefined);
  if(rows===null)rows=extractLocalizationRows(virtual,raw,{lineReaders:{},readKeyValue:readUnityKeyValue,writeSourceColumn:true,strictLocale:true});
  if(!rows.length)return null;
  if(lang&&rows.some(r=>r.lang!==lang))rows=rows.filter(r=>r.lang===lang);
  if(!rows.length)return null;
  // Source-only extraction even when a loose CSV has a target column.
  return {name:virtual,rows:rows.map(r=>({...r,v:''})),lang:rows.some(r=>r.lang==='en')?'en':'ja'};
 }catch{return null}
}
export function detectStructuredText(raw,name,options={}){
 return detectPreferredStructuredText(raw,name,options)||detectSingleLocaleText(raw,name);
}
export function writeStructuredText(raw,desc,rows){
 const valid=new Map(desc.rows.map(r=>[r.start,r]));
 const changes=rows.map(e=>{const r=valid.get(e.start);if(!r||r.s!==e.s||r.end!==e.end)throw Error('Vị trí text không khớp.');return {...r,v:e.v,st:2}});
 const q=changes[0]?.q;
 if(q==='unityScenarioLine')return writeScenarioLines(raw,desc,changes);
 if(q==='unityXliff')return writeXliff(raw,changes.map(r=>({location:r,quote:r.s,translated:r.v})),()=>false);
 const original=rereadExtraRows(raw,q,desc.name);
 if(original!==null)return writeExtraRows(raw,changes,original,()=>false);
 return writeLocalizationRows(raw,changes);
}
