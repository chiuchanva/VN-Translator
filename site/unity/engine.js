import {detectSingleLocaleText,exactPathLocale} from './parsers/single-locale.js';
import {isTechnicalDisplayText,isDeveloperPlaceholderText,duplicateTutorialTemplates} from './parsers/technical-text.js';
import {textLanguage,draftIdentity} from './parsers/locale-policy.js';
import {pathLanguage,detectStructuredText,isOpaqueTextPath} from './parsers/structured-text.js';
import {readExtraRows,rereadExtraRows,writeExtraRows,exportXUnity} from './parsers/extra-text.js';
import {xliffRows,writeXliff} from './parsers/xliff.js';
import {localizationEngine,makeLocalizationDialog,extractLocalizationRows} from './parsers/localization.js';
import {unmaskTagsInText} from '../aio/parsers/txt.js';
import {PH_TEST_RE,OLD_PH_TEST_RE} from '../aio/parsers/masking.js';
import {isUnityFS} from './parsers/unityfs.js';
import {bundleRows,writeBundle,structuredAssetRows,writeStructuredAsset,isRangeSource,parseRangeSource} from './parsers/bundle-textassets.js';
import {assetRows,writeAssets} from './parsers/unity-assets.js';
import {readUnityKeyValue} from './parsers/keyvalue.js';
import {readUnityLine} from './parsers/yaml.js';
export const unityEngine = localizationEngine('unity','Unity (.zip, .apk, .rar, .bin, .bundle, .assets, .csv, .json, .asset, .prefab, .unity, .xlf, .xliff)',['.zip', '.apk', '.rar', '.bin', '.bundle', '.ab', '.assetbundle', '.unity3d', '.assets', '.csv', '.tsv', '.json', '.asset', '.unity', '.prefab', '.yaml', '.yml', '.xlf', '.xliff', '.yarn', '.xml', '.txt', '.bytes', '.loc', '.lang', '.strings', '.dat', '.srt', '.resx'],unmaskTagsInText,PH_TEST_RE,OLD_PH_TEST_RE,{strictLocale:true,assetRows:b=>{if(isUnityFS(b))return bundleRows(b);let rows=[];try{rows=assetRows(b)}catch{}return rows.length?rows:structuredAssetRows(b)},writeAssets:(b,rows)=>isUnityFS(b)?writeBundle(b,rows):rows.some(r=>r.structuredAsset)?writeStructuredAsset(b,rows):writeAssets(b,rows),readKeyValue:readUnityKeyValue,lineReaders:Object.fromEntries(['unity','prefab','asset','yaml','yml'].map(ext=>[ext,readUnityLine]))});

import {isNaninovelSource,parseNaninovelSource,createNaninovelPatch,isUnityCapture,parseUnityCapture} from './parsers/naninovel-large.js';
const baseExtract=unityEngine.core.extractDialogs,baseApply=unityEngine.core.applyTranslations;
const strictRows=(rows,declared=null)=>{const templates=duplicateTutorialTemplates(rows);return rows.filter(d=>!templates.has(d)&&!isTechnicalDisplayText(d.quote)&&!isDeveloperPlaceholderText(d.quote)&&(d.location?.lang!=='en'||['en','latin'].includes(textLanguage(d.quote,{declaredLocale:d.location?.declaredLocale||declared||(['Naninovel','I2Localization','UtageLocalization','UnityStringTable'].includes(d.location?.table)?d.location?.lang:null)}))));};
unityEngine.core.extractDialogs=(raw,name)=>{
 const declared=pathLanguage(name);const alternate=()=>typeof raw==='string'?(detectSingleLocaleText(raw,name)?.rows||[]).map(makeLocalizationDialog):[];if(declared==='other'){if(raw instanceof Uint8Array){const lang=exactPathLocale(name);return lang?strictRows(baseExtract(raw,name).filter(d=>d.location?.lang===lang)):[];}return alternate();}
 if(raw instanceof Uint8Array&&declared)return strictRows(baseExtract(raw,name).filter(d=>d.location?.lang===declared),declared);
 if(isRangeSource(raw))return strictRows(parseRangeSource(raw).rows.map((r,i)=>makeLocalizationDialog({...r,v:''},i)),declared);
 if(isNaninovelSource(raw))return strictRows(parseNaninovelSource(raw).rows.map((r,i)=>makeLocalizationDialog({...r,v:''},i)));
 if(isUnityCapture(raw))return strictRows(parseUnityCapture(raw).rows.map(makeLocalizationDialog));
 if(typeof raw==='string'){
  if(isOpaqueTextPath(name)){
   const desc=detectStructuredText(raw,name);
   return desc?strictRows(desc.rows.map(makeLocalizationDialog),declared):[];
  }
  if(/\.(?:xlf|xliff)$/i.test(name||'')||/<(?:\w+:)?xliff\b/i.test(raw.slice(0,1200)))return strictRows(xliffRows(raw).map(makeLocalizationDialog),declared);
  const detectedLocale=pathLanguage(name);const extra=readExtraRows(raw,name,detectedLocale==='en'||detectedLocale==='ja'?detectedLocale:undefined);if(extra!==null){const rows=strictRows(extra.map(makeLocalizationDialog),declared);return rows.length?rows:alternate();}
  if(/\.(?:csv|tsv)$/i.test(name||'')){
   try{const rows=strictRows(extractLocalizationRows(name,raw,{lineReaders:{},readKeyValue:readUnityKeyValue,writeSourceColumn:true,strictLocale:true}).map(makeLocalizationDialog),declared);return rows.length?rows:alternate();}
   catch(e){const rows=alternate();if(rows.length)return rows;throw e;}
  }
 }
 try{const rows=strictRows(baseExtract(raw,name),declared);return rows.length?rows:alternate()}catch(e){const rows=alternate();if(rows.length)return rows;throw e}
};
unityEngine.core.applyTranslations=(raw,rows,_eol,_credit,sourceName)=>{
 if(isRangeSource(raw))throw Error('Gói lớn cần xuất từ tệp gốc đang mở.');
 // Revalidate editable locations against the original file and current
 // schema before writing; a stale draft must not patch an unsafe field.
 if(sourceName&&typeof raw==='string'&&!isNaninovelSource(raw)&&!isUnityCapture(raw)&&rows.some(d=>String(d.translated??'').trim())){
  const allowed=new Map(),ambiguous=new Set();
  for(const d of unityEngine.core.extractDialogs(raw,sourceName)){const id=draftIdentity(d);if(allowed.has(id))ambiguous.add(id);else allowed.set(id,d)}
  rows=rows.filter(d=>String(d.translated??'').trim()).map(d=>{
   const id=draftIdentity(d),fresh=allowed.get(id);
   if(!fresh||ambiguous.has(id))throw Error('Bản dịch có dòng không còn xác minh được. Mở lại tệp gốc để giữ bản dịch trong sao lưu và xuất an toàn.');
   return {...fresh,translated:d.translated,flagged:!!d.flagged};
  });
 }
 if(isNaninovelSource(raw))return createNaninovelPatch(raw,rows,unityEngine.core.invalid);
 if(isUnityCapture(raw)){const result=exportXUnity(rows,unityEngine.core.invalid);if(!result.count)throw Error('Chưa có bản dịch hợp lệ cho từ điển.');return result.text;}
 if(typeof raw==='string'){
  const q=rows[0]?.location?.q;if(q==='unityXliff')return writeXliff(raw,rows,unityEngine.core.invalid);
  const original=rereadExtraRows(raw,q);if(original!==null)return writeExtraRows(raw,rows,original,unityEngine.core.invalid);
 }
 return baseApply(raw,rows)
};
