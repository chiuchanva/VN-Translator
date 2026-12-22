// Exact locale evidence for the Auto fallback. Separate from the existing
// English/Japanese-only gate, so a foreign table cannot leak into English.
import {localeTag,textLanguage} from './locale-policy.js';
import {detectAll} from './vendor/tinyld/tinyld.js';
import {isTechnicalDisplayText,isDeveloperPlaceholderText} from './technical-text.js';
import {unityJsonDisplayField} from './unity-json-safety.js';
const names={english:'en',japanese:'ja','日本語':'ja',chinese:'zh',simplifiedchinese:'zh',traditionalchinese:'zh','中文':'zh','简体中文':'zh','繁體中文':'zh',korean:'ko','한국어':'ko',french:'fr','français':'fr',german:'de',deutsch:'de',spanish:'es','español':'es',portuguese:'pt',italian:'it',russian:'ru','русский':'ru',ukrainian:'uk',thai:'th','ไทย':'th',vietnamese:'vi','tiếngviệt':'vi',indonesian:'id',malay:'ms',turkish:'tr',polish:'pl',arabic:'ar',hebrew:'he',hindi:'hi',dutch:'nl',swedish:'sv',danish:'da',norwegian:'no',finnish:'fi',greek:'el',czech:'cs',romanian:'ro',hungarian:'hu',bulgarian:'bg',persian:'fa',filipino:'fil',bengali:'bn',catalan:'ca',croatian:'hr',serbian:'sr',slovak:'sk',slovenian:'sl',lithuanian:'lt',latvian:'lv',estonian:'et',afrikaans:'af',burmese:'my',khmer:'km',lao:'lo',swahili:'sw',tamil:'ta',telugu:'te',urdu:'ur'};
const aliases={eng:'en',jpn:'ja',jp:'ja',zho:'zh',chi:'zh',chs:'zh',cht:'zh',cn:'zh',tw:'zh',zhcn:'zh',zhtw:'zh',kor:'ko',kr:'ko',fra:'fr',fre:'fr',deu:'de',ger:'de',spa:'es',por:'pt',rus:'ru',ita:'it',vie:'vi',vn:'vi',ind:'id',ell:'el',gre:'el'};
const known=new Set([...Object.values(names),'am','az','be','bs','cy','eo','eu','ga','gl','gu','hy','is','ka','kk','kn','ky','mk','ml','mn','mr','mt','ne','pa','si','sq','tg','tl','uz','yue','zu']);
export function exactLocaleTag(value){
 if(typeof value!=='string')return null;
 const old=localeTag(value);if(old==='en'||old==='ja')return old;
 let s=value.trim().normalize('NFKC').toLowerCase();const par=s.match(/\(([a-z]{2,3}(?:[-_][a-z0-9]{2,8})*)\)$/);if(par)s=par[1];
 const cleaned=s.replace(/[\s_-]+/g,'');if(names[cleaned]||aliases[cleaned])return names[cleaned]||aliases[cleaned];
 const code=s.split(/[-_]/)[0];return aliases[code]||(known.has(code)?code:null);
}
export function exactFieldLocale(k){
 if(typeof k!=='string')return null;
 const s=k.replace(/([a-z])([A-Z])/g,'$1_$2'),terms='(?:text|value|translation|translated|localized|localised|message|dialogue|description|name|title|subtitle|content|line|string|caption)';
 const m=s.match(new RegExp('^'+terms+'[-_ .]*(.+)$','i'))||s.match(new RegExp('^(.+?)[-_ .]*'+terms+'$','i'));
 return m?exactLocaleTag(m[1]):null;
}
const localeDir=/^(?:locale|locales|localization|localisation|language|languages|lang|translations?|i18n|l10n)$/i;
export function exactPathLocale(path){
 const parts=String(path||'').replaceAll('\\','/').split('/');
 for(let i=parts.length-1;i>=0;i--){
  const stem=parts[i].replace(/\.(?:json|csv|tsv|txt|xml|asset|assets|bundle|ab|bin|bytes|loc|lang|strings|dat)$/i,'');
  const tag=exactLocaleTag(stem);
  if(tag&&(localeDir.test(parts[i-1]||'')||stem.length>3&&!/^[a-z]{2,3}[-_]/i.test(stem)||/^[a-z]{2,3}[-_][a-z]{2,8}$/i.test(stem)||/^(?:en|ja|jp|zh|ko|ru|fr|es|de|pt|vi|th|ar|pl|tr)$/i.test(stem)))return tag;
  const m=stem.match(/(?:^|[_. -])([a-z]{2,3}(?:[-_][a-z]{2,8})?(?:[-_][a-z]{2,8})?)$/i);
  if(m&&/(?:loc|lang|text|dialog|strings?|story|scenario|table|translation)/i.test(stem.slice(0,m.index)+' '+parts.slice(0,i).join('/'))) {const t=exactLocaleTag(m[1]);if(t)return t;}
  const p=stem.match(/\(([a-z]{2,3}(?:[-_][a-z]{2,8})*)\)/i);if(p){const t=exactLocaleTag(p[1]);if(t)return t;}
 }
 return null;
}
export function chooseSourceLocale(languages){
 const a=[...new Set(languages.filter(Boolean))];return a.includes('en')?'en':a.includes('ja')?'ja':a.length===1?a[0]:null;
}
export function scriptLocale(s){
 if(/\p{Script=Hangul}/u.test(s))return 'ko';
 if(/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(s))return 'ja';
 if(/\p{Script=Han}/u.test(s))return 'zh';
 if(/\p{Script=Thai}/u.test(s))return 'th';
 if(/\p{Script=Hebrew}/u.test(s))return 'he';
 if(/\p{Script=Greek}/u.test(s))return 'el';
 if(/\p{Script=Tamil}/u.test(s))return 'ta';
 if(/\p{Script=Telugu}/u.test(s))return 'te';
 if(/\p{Script=Bengali}/u.test(s))return 'bn';
 if(/\p{Script=Myanmar}/u.test(s))return 'my';
 if(/\p{Script=Khmer}/u.test(s))return 'km';
 if(/\p{Script=Lao}/u.test(s))return 'lo';
 if(/[\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Devanagari}]/u.test(s)){
  try{const t=detectAll(s.slice(0,800))[0];if(t?.accuracy>=0.42&&known.has(t.lang))return t.lang}catch{}
  return null;
 }
 if(textLanguage(s)==='en')return 'en';
 try{const a=detectAll(s.slice(0,800)),t=a[0];if(s.length>=12&&t?.accuracy>=0.42&&t.accuracy-(a[1]?.accuracy||0)>=0.07&&known.has(t.lang))return t.lang}catch{}
 return null;
}
const foreign=tag=>tag&&tag!=='en'&&tag!=='ja';
function inferSingleLocale(values){
 const sample=values.filter(visible).slice(0,300),detected=sample.map(scriptLocale).filter(Boolean);
 const unique=[...new Set(detected)];
 if(unique.length!==1||!foreign(unique[0]))return null;
 const corpus=sample.join(' ');
 return detected.length>=2||detected.length===1&&corpus.length>=30?unique[0]:null;
}
const technical=/^(?:id|key|guid|path|filename|script|command|condition|code|event|method|hash|config|settings|metadata|debug|internal|asset|resource|language|locale)(?:$|[_A-Z])/;
const visible=s=>!!s.trim()&&/\p{L}/u.test(s)&&!isTechnicalDisplayText(s)&&!isDeveloperPlaceholderText(s)&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s);
const row=(s,start,end,q,lang,extra={})=>({s:s.trim(),start,end,q,lang,declaredLocale:lang,table:'UnityProse',ctx:'Localization · '+lang,pre:s.slice(0,s.length-s.trimStart().length),post:s.slice(s.trimEnd().length),v:'',st:0,...extra});
function csv(raw,name,fileLocale){
 const header=raw.split(/\r?\n/,1)[0],sep=name.endsWith('.tsv')||header.includes('\t')?'\t':header.split(';').length>header.split(',').length?';':',',rows=[];let p=raw.charCodeAt(0)===65279?1:0;
 while(p<raw.length){const cells=[];for(;;){const start=p,quoted=raw[p]==='"';let val='';
  if(quoted){p++;let closed=false;while(p<raw.length){if(raw[p]!=='"'){val+=raw[p++];continue}p++;if(raw[p]==='"'){p++;val+='"'}else{closed=true;break}}if(!closed||p<raw.length&&![sep,'\r','\n'].includes(raw[p]))return null;}
  else while(p<raw.length&&![sep,'\r','\n'].includes(raw[p]))val+=raw[p++];
  cells.push({start,end:p,val,quoted});if(raw[p]!==sep)break;p++;
 }if(raw[p]==='\r')p++;if(raw[p]==='\n')p++;if(cells.length>1)rows.push(cells)}
 if(!rows.length)return null;
 const head=rows[0].map(c=>c.val.trim()),tags=head.map(h=>/^(?:id|key|index|no\.?|code|name|comment|notes?)$/i.test(h)?null:exactLocaleTag(h)||exactFieldLocale(h)),active=tags.filter((tag,i)=>tag&&rows.slice(1).some(r=>r[i]?.val.trim()));
 const sourceColumn=head.findIndex(h=>/^(?:text|source|original|message|dialogue|value|line)$/i.test(h));
 const inferred=!active.length&&!fileLocale&&sourceColumn>=0?inferSingleLocale(rows.slice(1).map(r=>r[sourceColumn]?.val||'')):null;
 const lang=chooseSourceLocale(active.length?active:[fileLocale||inferred]);if(!foreign(lang)||fileLocale&&fileLocale!==lang)return null;
 const index=tags.indexOf(lang)>=0?tags.indexOf(lang):sourceColumn;
 if(index<0||tags.filter(t=>t===lang).length>1||rows.slice(1).some(x=>x.length!==head.length))return null;
 return rows.slice(1).flatMap(r=>{const c=r[index];return visible(c.val)?[row(c.val,c.start,c.end,'table',lang,{sep,quoted:c.quoted})]:[]});
}
function json(raw,name,fileLocale){
 let original;try{original=JSON.parse(raw.replace(/^\ufeff/,''))}catch{return null}
 if(!original||typeof original!=='object')return null;
 const tokens=[...raw.matchAll(/"(?:\\[\s\S]|[^"\\])*"|[{}\[\],:]|[^\s{}\[\],:"]+/g)];let p=0;const leaves=[];
 function walk(obj,path,anc,depth){if(depth>100)throw Error('depth');const t=tokens[p++];if(!t)throw Error('token');
  if(t[0]==='{'){while(tokens[p]?.[0]!=='}'){const k=JSON.parse(tokens[p++][0]);if(tokens[p++][0]!==':')throw Error('colon');walk(obj[k],[...path,k],[...anc,obj],depth+1);if(tokens[p]?.[0]===',')p++;else break}if(tokens[p++][0]!=='}')throw Error('brace')}
  else if(t[0]==='['){let i=0;while(tokens[p]?.[0]!==']'){walk(obj[i],[...path,i++],[...anc,obj],depth+1);if(tokens[p]?.[0]===',')p++;else break}if(tokens[p++][0]!==']')throw Error('array')}
  else if(typeof obj==='string')leaves.push({s:obj,path,anc,start:t.index+1,end:t.index+t[0].length-1});
 }
 try{walk(original,[],[],0)}catch{return null}
 const found=[],untagged=[];
 for(const x of leaves){const keys=x.path.filter(k=>typeof k==='string');if(keys.some(k=>technical.test(k)||/^(?:commands|conditions|variables|m_Name|m_Script|m_Id|m_Key|m_GameObject|m_EditorClassIdentifier|metadata)$/i.test(k)))continue;
  let tag=fileLocale;for(let i=0;i<x.path.length;i++){const k=x.path[i],o=x.anc[i];if(!o||typeof o!=='object')continue;
   for(const name of ['locale','language','languageCode','localeCode','lang','culture']){const z=exactLocaleTag(o[name]);if(z)tag=z}
   if(typeof k==='string'){const field=exactFieldLocale(k),label=exactLocaleTag(k);if(field)tag=field;else if(label&&(i===0||/^(?:translations|localizations|locales|languages|strings|texts|values)$/i.test(String(x.path[i-1]))||Object.keys(o).filter(n=>exactLocaleTag(n)).length>=2))tag=label}
  }
  if(!visible(x.s)||!unityJsonDisplayField({name,path:x.path,anc:x.anc,declared:tag?'other':null,fileLocale:fileLocale?'other':null}))continue;
  if(tag)found.push({...x,tag});else untagged.push(x);
 }
 const inferred=!found.length?inferSingleLocale(untagged.map(x=>x.s)):null;
 const lang=chooseSourceLocale(found.length?found.map(x=>x.tag):[inferred]);if(!foreign(lang)||fileLocale&&fileLocale!==lang)return null;
 // Only add an inferred row whose observed language agrees or whose short
 // string is ambiguous; never add a confidently different language.
 const selected=found.length?found.filter(x=>x.tag===lang):untagged.filter(x=>!scriptLocale(x.s)||scriptLocale(x.s)===lang);
 return selected.map(x=>row(x.s,x.start,x.end,'json',lang));
}
export function detectSingleLocaleText(raw,name){
 if(typeof raw!=='string'||raw.length>2*1024*1024||raw.includes('\0'))return null;
 const fileLocale=exactPathLocale(name),ext=String(name).split('.').at(-1).toLowerCase();let rows=null;
 if(/^(csv|tsv)$/.test(ext))rows=csv(raw,name,fileLocale);
 else if(ext==='json'||/^(bytes|loc|lang|strings|dat)$/.test(ext)&&/^\s*[\[{]/.test(raw.replace(/^\ufeff/,'')))rows=json(raw,name,fileLocale);
 if(!rows?.length)return null;
 return {name,lang:rows[0].lang,rows};
}
