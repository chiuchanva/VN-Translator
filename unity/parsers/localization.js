import {jsonLeafLocale,prioritizeLocaleRows,localeFromPath,localeTag,fieldLocale,isNaturalDisplayHyphen} from './locale-policy.js';
import {unityJsonDisplayField} from './unity-json-safety.js';
"use strict";
// Offsets always refer to the original unmodified UTF-16 string.
const jp=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const island=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}々ー。、！？「」『』【】〜・…]+/gu;
const locks=/(?:\\+(?:[A-Za-z]+\[[^\]\r\n]*\]|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[A-Z]+\d+|[a-zA-Z]|[^\r\n])|%\([^)]+\)[a-zA-Z]|%(?:\d+\$)?[-+0 #]*\d*(?:\.\d+)?[diuoxXfFeEgGcsrp]|%\d+|%%|\$\{[^}]*\}|\$[\w.]+|\{\{[^}]*\}\}|\{(?:[^{}\r\n]|\{[^{}\r\n]*\})*\}|\[(?:[^\[\]\r\n]|\[[^\]]*\])*\]|<\/?[\w!][^>\r\n]*>|&(?:#?\w+);|https?:\/\/\S+|⟦[^⟧\n]*⟧|\b[\w]*_[\w-]+|\b(?:HP|MP|SP|TP|EXP|LV|ATK|DEF|AGI|MAT|MDF|LUK)\b|\b[A-Za-z]+\d+[\w-]*\b|\b[a-z]+[A-Z]\w*|\b[\w]+(?:-[\w]+)+\b|\b(?:[Bb]attlebacks?2?|[Pp]lugin[Cc]ommand|[a-zA-Z_]\w*(?:\.\w+)+)\b|\r\n|[\r\n\t]| {2,})/g;
function tokenize(s,lang,table){
 let result=[],p=0;
 function plain(t){
  if(lang!=='en'){if(t)result.push([false,t]);return}
  let i=0;for(const j of t.matchAll(island)){if(j.index>i)result.push([false,t.slice(i,j.index)]);result.push([!['Naninovel','I2Localization','UtageLocalization','UnityXliff','UnityProse','UnityStringTable'].includes(table)||jp.test(j[0]),j[0]]);i=j.index+j[0].length}
  if(i<t.length)result.push([false,t.slice(i)])
 }
 for(const m of s.matchAll(locks)){
  if(table==='TalkData'&&/^[a-zA-Z]+(?:-[a-zA-Z]+)+$/.test(m[0]))continue;
  if(['Naninovel','I2Localization','UtageLocalization','UnityXliff','UnityProse','UnityStringTable'].includes(table)){
   const token=m[0];
   // Extra ordinary spaces and punctuation are prose, not runtime controls.
   if(/^ {2,}$/.test(token))continue;
   // The generic ASCII matcher can split Vietnamese words at diacritics.
   if(/^[A-Za-z][A-Za-z-]*$/.test(token)&&(/[^\x00-\x7f]/.test(s[m.index-1]||'')&&/\p{L}/u.test(s[m.index-1])||/[^\x00-\x7f]/.test(s[m.index+token.length]||'')&&/\p{L}/u.test(s[m.index+token.length])))continue;
   if(/^[A-Za-z]+(?:-[A-Za-z]+)+$/.test(token)){
    const parts=token.toLowerCase().split('-'),last=parts.at(-1);
    const stutter=parts.slice(0,-1).every(x=>last.startsWith(x)&&x.length<=3);
    const code=/(?:^|-)(?:id|key|code|cmd|flag|asset|script|scene|sprite|resource|path|token|var|event|plugin|config|object|quest)(?:$|-)/i.test(token)||/^[A-Z-]+$/.test(token);
    // In a typed dialogue field, hyphenated natural words are translatable,
    // while standalone identifiers and explicit code-like names stay locked.
    if(stutter||table==='UnityStringTable'&&isNaturalDisplayHyphen(token)||(!code&&/[A-Za-z]/.test(s.slice(0,m.index)+s.slice(m.index+token.length))))continue;
   }
  }
  if(table==='UnityKeyValue'&&/^[A-Z][a-z]+(?:-[a-z]+)+$/.test(m[0]))continue;
  plain(s.slice(p,m.index));result.push([true,m[0]]);p=m.index+m[0].length}
 plain(s.slice(p));return result
}
function keys(s,l,t){return tokenize(s,l,t).filter(x=>x[0]).map(x=>x[1])}
function valid(row,v=row.v){
 return (row.q!=='unityScenario'||(!/[\r\n]/.test(v)&&(!['choice','quote'].includes(row.kind)||!/[「」|]/.test(v))&&!/^[@#;\\]/.test(v)))&&(row.q!=='keyvalue'||!/[;\r\n]/.test(v))&&!!v.trim()&&v===v.trim()&&(!/[\\]/.test(v.replace(locks,'')))&&JSON.stringify(keys(row.s,row.lang,row.table))===JSON.stringify(keys(v,row.lang,row.table))&&(!row.q||!/(?<!\\)(?:\\\\)*\\$/.test(v))&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v)}
function skip(s){
 if(!s||/^(?:HP|MP|SP|TP|EXP|LV|ATK|DEF|AGI|MAT|MDF|LUK)$/.test(s)||/^(?:#|\/\/|\/\*|;|--|\$|@|[◆◇①-⑳★※●■]|(?:plugin\s*command|plugin|script|battlebacks?\d*|var|const|function|label|define|default|play sound|show picture|setvariable|control switches)\b[\s:(]|[a-z_$][\w.$]*(?:\s*=|\(|:\/)|.*(?:=>|===|&&|\|\||[;{}]\s*\/\/))/i.test(s))return true;
 if(/^(?:[\p{L}\d_.()$-]*[_$-][\p{L}\d_.()$-]*|[a-z]+[A-Z]\w*|[A-Z][A-Z_]+\d+|[A-Fa-f0-9]{16,}|[A-Za-z0-9+/]{24,}={0,2})$/u.test(s))return true;
 if(/^(?:[a-z]+\w*_[\w-]+|[a-z]+[A-Z]\w+|[A-Z]+\w*_[A-Z_]+)\s+(?:[:=]|[-\d]+$)|^[A-Z][a-z]+(?:[A-Z][a-z]+)+\s+[\w.: -]+$/.test(s))return true;
 return /^(?:\S+\.(?:rpy|json|png|ogg|mp3|webp|jpg|wav|js|exe)|[A-Za-z\d+/]{8,}={1,2}|(?:img|audio|data|js|www)\/\S+)$/i.test(s)
}
function extract(name,raw,formats,chapter=''){
 const ext=name.toLowerCase().split('.').pop(), rows=[];
 const strict=!!formats.strictLocale;let fileLocale=strict?localeFromPath(name):null;
 if(strict&&['asset','unity','prefab','yaml','yml'].includes(ext)){const m=raw.match(/(?:^|\n)[ \t]*m_LocaleId:\s*(?:\{\s*)?(?:\r?\n[ \t]*)?m_Code:\s*['"]?([^\s,}]+)/);if(m)fileLocale=localeTag(m[1])||fileLocale;}
 if(strict&&fileLocale==='other')return {name,raw,chapter,lang:'en',rows:[]};
 let ch=chapter;
 function add(start,end,s,q='',context='',previous=null){
  const a=s.length-s.trimStart().length,b=s.trim()?s.length-s.trimEnd().length:0;
  const src=previous??s.trim();if(skip(src))return;
  if(q!=='json'){start+=a;end-=b}
  rows.push({start,end,s:src,q,ch:ch||chapter||'Chưa phân chương',ctx:context,pre:q==='json'?s.slice(0,a):'',post:q==='json'&&b?s.slice(-b):'',v:previous?s.trim():'',st:previous&&s.trim()?2:0})
 }
 if(ext==='json'){
  const bom=raw.charCodeAt(0)===65279?1:0;
  const jsonRoot=JSON.parse(raw.slice(bom));
  const dialogueDB=strict&&Array.isArray(jsonRoot?.conversations)&&Array.isArray(jsonRoot?.actors);
  const displayFields=new Set(['Dialogue Text','Menu Text','Display Name','Name','Description','Title','Success Description','Failure Description']);
  const re=/"(?:\\[\s\S]|[^"\\])*"|[{}[\],:]|[^\s{}[\],:"]+/g;let m;const next=()=>{m=re.exec(raw);return m?.[0]};
  const leaves=[];
  function parse(path,anc){
   const t=next();
   if(t==='{'||t==='['){
    const obj=Object.create(null),arr=t==='[';let i=0;
    for(;;){
     const pos=re.lastIndex,k=next();if(k==='}'||k===']')break;if(k===',')continue;
     if(arr)re.lastIndex=pos;else next();
     const key=arr?i++:JSON.parse(k);
     obj[key]=parse([...path,key],[...anc,obj])
    }return obj
   }
   const v=JSON.parse(t);if(typeof v==='string')leaves.push({v,path,anc,start:m.index+1,end:re.lastIndex-1});return v
  }
  parse([],[]);
  for(const {v,path,anc,start,end} of leaves){
   const key=path.filter(k=>typeof k==='string').at(-1)||'';
   if(dialogueDB){const parent=anc.at(-1);if(key!=='value'||path.at(-3)!=='fields'||!displayFields.has(parent?.title))continue;}
   if(strict&&path.some(k=>typeof k==='string'&&/^(?:m_(?:TableCollectionName|ClassName|Namespace|AssemblyName|Metadata|SharedTableData|FontData|Material|Sprite|EventId|MethodName|TargetAssemblyTypeName|ObjectArgumentAssemblyTypeName)|conditionsString|userScript|sequence|sequenceString|scriptCode|assemblyName|inputBindingPath)$/i.test(k)))continue;
   if(strict&&(/^(?:lang|language|languagecode|langcode|locale|localeid|localeidentifier|localecode|sourcelanguage|targetlanguage|sourcelang|targetlang|srclang|trglang|culture|culturecode|m_code)$/i.test(key)||typeof path.at(-1)==='number'&&/^(?:languages|locales|languagecodes|localecodes)$/i.test(String(path.at(-2)))))continue;
   ch=chapter;
   for(const o of anc)if(['string','number'].includes(typeof o.chapter))ch=String(o.chapter);
   const ev=anc.findLastIndex((o,i)=>Number.isInteger(o.code)&&path[i]==='parameters');
   if(ev>=0){
    const code=anc[ev].code,idx=path[ev+1];
    if(!([401,405].includes(code)&&idx===0||code===102&&idx===0||code===402&&idx===1||[320,324,325].includes(code)&&idx===1||code===101&&idx===4))continue
   }else{
    if(path.some(k=>typeof k==='string'&&/^(?:m_(?:Name|Key|Id|Script|GameObject|EditorClassIdentifier|LocaleId|ObjectHideFlags)|guid|resource_path|resource_name|keyId|internalId|assetId|className|nodePath|sprite|scriptName|sceneName|objectName|bundleName|fileID|uid|reference|assetBundleName|dependencies|m_AssetGUID|address|Shader|components?|prefab|materials?)$/i.test(k)))continue;
    if(/^(?:res|uid|user):\/\/|^[a-fA-F\d]{24,}|^(?:Assets|Resources)\//.test(v))continue;
    if(path.some((k,idx)=>typeof k==='string'&&!(k==='commands'&&path[idx-1]==='terms')&&/^(?:id|key|uuid|code|tags?|note|meta|params?|parameters|commands?|plugin.*|scripts?|.*script|formula|expression|condition|class|type|url|path|.*file(?:name)?|.*(?:image|sound|face|picture|sprite|graphic|character|battleback\d?|animation|battler|parallax)name|.*(?:path|url|token|config)|variables?|var|variableName|switches|icons?|audio|bg[ms]|se|me|label|chapter|language|locale|index|symbol|font|hash|dataURI|password|base64|commandName|asset|flags?|handler|function|eventId|varName|identifier)$/i.test(k)))continue;
    if(key==='name'&&(path.some(k=>['events','bgm','bgs','se','me','sounds','battleBgm','titleBgm','gameoverMe','victoryMe','defeatMe','vehicles','boat','ship','airship'].includes(k))||/^(?:CommonEvents|Troops|Animations|Map\d+)\.json$/i.test(name)))continue
    if(/^(?:plugins|package)\.json$/i.test(name))continue
   }
   const tag=strict?jsonLeafLocale(path,anc):null;
   if(strict&&!unityJsonDisplayField({name,path,anc,declared:tag,fileLocale,dialogueDB}))continue;
   const before=rows.length;add(start,end,v,'json',path.join('.'));
   if(strict&&rows.length>before&&tag)rows.at(-1).declaredLocale=tag;
  }
 }else if(['csv','tsv','tscn','tres','po','asset','unity','prefab','yaml','yml'].includes(ext)){
  for(const r of engineRows(ext,raw,chapter,formats,name))rows.push(r)
 }else throw Error('Định dạng chưa hỗ trợ')
 const filtered=strict?prioritizeLocaleRows(rows,{fileLocale}):rows;
 const english=strict?filtered.some(r=>r.lang==='en'):rows.some(r=>tokenize(r.s,'en',r.table).some(([k,t])=>!k&&/[a-z]/i.test(t)));
 const lang=english?'en':'ja';
 const items=filtered.filter(r=>{
  r.lang=lang;
  if(r.v&&!valid(r))r.st=1;
  return tokenize(r.s,lang,r.table).some(([k,t])=>!k&&(english?/[a-zA-Z]/.test(t):jp.test(t)))
 });
 return {name,raw,chapter,lang,rows:items}
}
function output(file,drafts=false){
 let p=0,parts=[];
 for(const r of file.rows){
  if(r.st!==2&&!(drafts&&r.v))continue;
  if(!valid(r))throw Error('Sai mã hoặc thiếu nội dung ở '+file.name+' · '+r.ctx);
  let value=r.v;
  if(r.q==='json')value=JSON.stringify(r.pre+value+r.post).slice(1,-1);
  else if(r.q&&r.q!=="'"&&r.q!=='"')value=escapeEngine(r);
  else if(r.q)value=value.replace(/\\.|["']/g,s=>s===r.q?'\\'+s:s);
  parts.push(file.raw.slice(p,r.start),value);p=r.end
 }
 const text=parts.join('')+file.raw.slice(p);
 if(/\.json$/i.test(file.name))JSON.parse(text.replace(/^\ufeff/,''));
 return text
}
function engineRows(ext,raw,chapter,formats,name){
 const rows=[],bom=raw.startsWith('\ufeff')?1:0,body=raw.slice(bom);
 let section=chapter;
 function put(start,end,source,q,ctx,extra={}){
  const s=source.trim();const naturalHyphen=q==='keyvalue'&&/^[A-Z][a-z]+(?:-[a-z]+)+[.!?]*$/.test(s);if((skip(s)&&!naturalHyphen)||/^(?:res|user|uid):\/\/|^[\w./-]+\.(?:png|jpg|tres|mp3|ogg|wav|gd|ks)$/i.test(s))return;
  rows.push({start,end,s,q,ch:chapter||section||'Chưa phân chương',ctx,v:'',st:0,pre:source.slice(0,source.length-source.trimStart().length),post:source.slice(source.trimEnd().length),...extra})
 }
 if(ext==='csv'||ext==='tsv'){
  if(ext==='csv'&&formats.readKeyValue?.({name,raw,put}))return rows;
  const first=body.split(/\r?\n/,1)[0];
  const counts={',':0,';':0,'\t':0};let quoted=false;
  for(let n=0;n<first.length;n++){const c=first[n];if(c==='"'){if(quoted&&first[n+1]==='"'){n++;continue}quoted=!quoted}else if(!quoted&&Object.hasOwn(counts,c))counts[c]++}
  const sep=ext==='tsv'||counts['\t']>0?'\t':counts[';']>counts[',']?';':',';
  const table=[];let p=bom;
  while(p<raw.length){
   const row=[];
   for(;;){
    let start=p,val='',quoted=raw[p]==='"';
    if(quoted){
     p++;let closed=false;
     while(p<raw.length){if(raw[p]!=='"'){val+=raw[p++];continue}
      p++;if(raw[p]==='"'){p++;val+='"'}else{closed=true;break}}
     if(!closed||p<raw.length&&![sep,'\r','\n'].includes(raw[p]))throw Error('Dấu nháy CSV không khớp ở dòng '+(table.length+1))
    }else{while(p<raw.length&&![sep,'\r','\n'].includes(raw[p]))val+=raw[p++]}
    row.push({start,end:p,val,quoted});
    if(raw[p]!==sep)break;p++
   }
   if(raw[p]==='\r')p++;if(raw[p]==='\n')p++;
   if(row.length>1)table.push(row)
  }
  if(!table.length)throw Error('Thiếu tiêu đề hoặc cột dữ liệu.');
  const head=table[0].map(c=>c.val.trim().toLowerCase().replace(/\s+(?:comments?|notes?)$/,'__skip'));
  const column=re=>head.findIndex(s=>!s.endsWith('__skip')&&re.test(s));
  const en=column(/^(?:english|en|eng)(?:$|[-_ (])|\(en(?:[-_]\w+)?\)$/),ja=column(/^(?:japanese|日本語|ja|jp|jpn)(?:$|[-_ (])|\(ja(?:[-_]\w+)?\)$/),vi=column(/^(?:vietnamese|tiếng việt|vi|vn|vie)(?:$|[-_ (])|\(vi(?:[-_]\w+)?\)$/);
  const tags=formats.strictLocale?head.map(h=>h.endsWith('__skip')?null:localeTag(h)||fieldLocale(h)):null;
  const enCol=tags?tags.indexOf('en'):en,jaCol=tags?tags.indexOf('ja'):ja;
  if(tags&&tags.some(Boolean)&&enCol<0&&jaCol<0)throw Error('Bảng chỉ có ngôn ngữ khác, không có English/Japanese.');

  const src=enCol!==-1&&table.slice(1).some(row=>row[enCol]?.val.trim())?enCol:jaCol!==-1?jaCol:column(/^(?:text|source|original|message|dialogue|value|line|source text)$/);
  if(src<0)throw Error('CSV cần cột en, ja, English, Japanese, Text hoặc Source.');
  const dst=formats.writeSourceColumn?src:vi>=0?vi:src;
  table.slice(1).forEach((row,i)=>{
   if(!row[src]||!row[dst])throw Error('Thiếu cột tại hàng '+(i+2)+'.');
   const a=row[src],b=row[dst],v=dst!==src?b.val.trim():'';
   put(b.start,b.end,a.val,'table','Hàng '+(i+2)+' · '+head[src]+' → '+head[dst],{sep,quoted:b.quoted,v,st:v?1:0,...(formats.strictLocale&&tags?.[src]?{declaredLocale:tags[src]}:{})})
  });
  return rows
 }
 if(ext==='po')return formats.readPo({body,bom,rows,put});
 let lineNo=0;
 for(const line of body.matchAll(/[^\r\n]*(?:\r\n|\r|\n|$)/g)){
  const t=line[0].replace(/[\r\n]+$/,''),trim=t.trim(),pos=bom+line.index,ctx='Dòng '+(++lineNo);
  if(!trim)continue;
  const readLine=formats.lineReaders[ext];
  if(readLine)readLine(t,pos,ctx,put);

 }
 return rows
}
function escapeEngine(r){
 const value=r.pre+r.v+r.post;
 switch(r.q){
 case 'keyvalue':return value;
 case 'table':return r.quoted||value.includes(r.sep)||/["\r\n]|^\s|\s$/.test(value)?'"'+value.replace(/"/g,'""')+'"':value;
 case 'scene':return value.replace(/\\.|"/g,x=>x==='"'?'\\"':x);
 case 'yamls':return "'"+value.replace(/'/g,"''")+"'";
 case 'yaml':case 'yamld':case 'po':return JSON.stringify(value)
 }
 throw Error('Không nhận dạng được kiểu dữ liệu.')
}
export function makeLocalizationDialog(r,index){
 const placeholderMap={};let n=0;
 const maskedQuote=tokenize(r.s,r.lang,r.table).map(([locked,value])=>{if(!locked)return value;placeholderMap[n]=value;return '⟦PH{'+(n++)+'}⟧'}).join('');
 return {lineIndex:index,quote:r.s,maskedQuote,placeholderMap,cacheKey:r.s,translated:r.v||null,location:r};
}
export function localizationEngine(id,label,exts,unmaskTagsInText,phTestRe,oldPhTestRe,formats){
 const core={
  invalid(d,value){return Boolean(d?.location&&value.trim()&&(!valid(d.location,value)||phTestRe.test(value)))},
  explainInvalid(d,value){
   if(!core.invalid(d,value))return '';
   const r=d.location;
   if(phTestRe.test(value))return 'Còn ký hiệu PH chưa được khôi phục.';
   const expected=keys(r.s,r.lang,r.table),actual=keys(value,r.lang,r.table);
   const missing=[...expected],extra=[];
   for(const token of actual){const i=missing.indexOf(token);if(i>=0)missing.splice(i,1);else extra.push(token)}
   const show=xs=>xs.slice(0,5).map(x=>JSON.stringify(x)).join(', ')+(xs.length>5?'…':'');
   if(missing.length||extra.length)return [missing.length?'Thiếu mã: '+show(missing):'',extra.length?'Thừa mã: '+show(extra):''].filter(Boolean).join('\n');
   if(JSON.stringify(expected)!==JSON.stringify(actual))return 'Thứ tự các biến hoặc tag không khớp nguyên bản.';
   return 'Kiểm tra dấu xuống dòng, dấu thoát hoặc ký tự điều khiển.';
  },
  extractDialogs(raw,name){
   const binary=!!formats.assetRows && raw instanceof Uint8Array;
   const file=binary?{rows:formats.assetRows(raw).filter(r=>tokenize(r.s,r.lang,r.table).some(([lock,t])=>!lock&&(r.lang==='en'?/[A-Za-z]/.test(t):r.lang==='ja'?jp.test(t):/\p{L}/u.test(t))))}:extract(name,raw,formats);
   let cursor=0,line=0;
   return file.rows.map(r=>{
    if(binary)line++;else while(cursor<r.start)if(raw[cursor++]==='\n')line++;
    const placeholderMap={};let index=0;
    const maskedQuote=tokenize(r.s,r.lang,r.table).map(([locked,value])=>{
     if(!locked)return value;
     placeholderMap[index]=value;return '⟦PH{'+(index++)+'}⟧'
    }).join('');
    return {lineIndex:line,quote:r.s,maskedQuote,placeholderMap,cacheKey:r.s,translated:r.v||null,location:r}
   })
  },
  applyTranslations(raw,dialogs){
   const rows=dialogs.map((d,i)=>{
    const r=d.location;
    if(!r)throw Error('Thiếu vị trí câu '+(i+1)+'. Hãy nhập lại tệp.');
    const v=String(d.translated??'');
    if(!v.trim()||v===r.v)return {...r,st:0};
    if(core.invalid(d,v))throw Error('Đoạn '+(i+1)+' · '+r.ctx+' — kiểm tra biến, tag, khoảng trắng và xuống dòng trước khi xuất.');
    return {...r,v,st:2}
   });
   if(raw instanceof Uint8Array){
    if(!formats.writeAssets)throw Error('Định dạng nhị phân chưa hỗ trợ');
    return formats.writeAssets(raw,rows);
   }
   return output({name:rows.some(r=>r.q==='json')?'strings.json':'text',raw,rows})
  }
 };
 return {id,label,exts,needsFileName:true,core,unmaskTagsInText,phTestRe,oldPhTestRe,creditLine:'',supportsExtractMode:false}
}

export function extractLocalizationRows(name,raw,formats={lineReaders:{}}){return extract(name,raw,formats).rows}
export function writeLocalizationRows(raw,rows){return output({name:rows.some(r=>r.q==='json')?'strings.json':'text',raw,rows})}
