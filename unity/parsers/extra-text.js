import {prioritizeLocaleRows,localeTag,textLanguage} from './locale-policy.js';
// Focused text readers for standard Unity dialogue/interchange files.
// Text ranges refer to the original file; commands, IDs and metadata stay put.
const jp=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const hasEnglish=s=>/[A-Za-z]/.test(s);
export function proseLanguage(s){const t=String(s).replace(/<[^>]*>|\{[^}]*\}|\[[^\]]*\]|\\[A-Za-z]+(?:\[[^\]]*\])?|[A-Za-z0-9]+_[\w-]+/g,'');return /[A-Za-z]/.test(t)?'en':/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(t)?'ja':jp.test(t)?'cjk':null}
function ok(x,msg='Cấu trúc tệp văn bản chưa hỗ trợ.'){if(!x)throw Error(msg)}
function prose(s){if(/^(?:OK|YES|NO|START|EXIT|BACK|MENU|SAVE|LOAD)$/i.test(s))return true;return (hasEnglish(s)||jp.test(s))&&!/^\s*(?:\/\/|#|@|;|https?:\/\/|[\w.]+\s*=|[\w.$-]+\(|[A-Z_]+\d*\b$)/u.test(s)&&!/^[\w.$-]*[_$-][\w.$-]*$/.test(s)&&!/^[a-z]+[A-Z]\w*$/.test(s)}
function add(out,raw,start,end,kind,group,ctx,extra={}){
 const value=raw.slice(start,end),lead=value.length-value.trimStart().length,tail=value.trim()?value.length-value.trimEnd().length:0;
 const s=extra.s??value.trim();if(!s||(!prose(s)&&!extra.literalDisplay))return;
 out.push({s,v:'',lang:'en',q:kind,table:'UnityProse',start:start+(extra.exact?0:lead),end:end-(extra.exact?0:tail),group,ch:group,ctx,pre:'',post:'',...extra});
}
const safeLines=raw=>raw.matchAll(/[^\r\n]*(?:\r\n|\n|\r|$)/g);
export function yarnRows(raw){
 const rows=[];let inBody=false,node='Yarn',line=0,seen=false;
 for(const m of safeLines(raw)){
  const txt=m[0].replace(/[\r\n]+$/,''),t=txt.trim();line++;
  if(!inBody&&/^title:\s*/i.test(t)){node=t.replace(/^title:\s*/i,'');continue}
  if(t==='---'){inBody=true;seen=true;continue}if(t==='==='){inBody=false;continue}
  if(!inBody||!t||/^(?:<<|\/\/|#)/.test(t))continue;
  let a=txt.length-txt.trimStart().length,z=txt.length;
  const option=txt.slice(a).match(/^->\s*/);if(option)a+=option[0].length;
  const speaker=txt.slice(a).match(/^[\p{L}\w][\p{L}\w .'-]{0,39}:\s+/u);if(speaker)a+=speaker[0].length;
  const tail=txt.slice(a).match(/\s+(?:#|\/\/|<<if\b)/);if(tail)z=a+tail.index;
  const value=txt.slice(a,z);if(/<<|>>|^\s*\$/.test(value))continue;
  add(rows,txt,a,z,'unityYarn','Yarn',node+' · '+line,{start:m.index+a,end:m.index+z,exact:true,s:value.trim(),pre:value.slice(0,value.length-value.trimStart().length),post:value.slice(value.trimEnd().length),ch:node})
 }
 ok(seen,'Tệp .yarn không có node hợp lệ.');return rows;
}
export function isCompiledInk(raw){try{const j=JSON.parse(raw.replace(/^\ufeff/,''));return Number.isInteger(j?.inkVersion)&&Array.isArray(j.root)}catch{return false}}
export function inkRows(raw){
 ok(isCompiledInk(raw),'Không phải Ink JSON đã biên dịch.');
 const tokens=[...raw.matchAll(/"(?:\\[\s\S]|[^"\\])*"|[{}\[\],:]|[^\s{}\[\],:"]+/g)];let p=0,depth=0;const rows=[];
 function walk(active=false,inArray=false,state={eval:0,tag:false}){
  ok(++depth<=200);const m=tokens[p++];ok(m);const t=m[0];
  if(t==='{'){
   while(tokens[p]?.[0]!=='}'){const k=JSON.parse(tokens[p++][0]);ok(tokens[p++][0]===':');walk(active||k==='root',false,state);if(tokens[p]?.[0]===',')p++;else break}ok(tokens[p++][0]==='}');
  }else if(t==='['){
   const st={eval:state.eval,tag:state.tag};
   while(tokens[p]?.[0]!==']'){walk(active,true,st);if(tokens[p]?.[0]===',')p++;else break}ok(tokens[p++][0]===']');
  }else if(inArray&&active&&t.startsWith('"')){
   const v=JSON.parse(t);
   if(v==='ev')state.eval++;else if(v==='/ev')state.eval=Math.max(0,state.eval-1);else if(v==='#')state.tag=true;else if(v==='/#')state.tag=false;
   else if(!state.eval&&!state.tag&&v.startsWith('^')){
    const body=v.slice(1);add(rows,raw,m.index,m.index+t.length,'unityInk','Ink','Ink · '+(rows.length+1),{exact:true,s:body.trim(),pre:body.slice(0,body.length-body.trimStart().length),post:body.slice(body.trimEnd().length)})
   }
  }
  depth--;
 }
 walk();return rows;
}
// XUnity dictionaries use source=translation. Decode the public escape format,
// never execute regex directives, and keep untranslated entries intact.
export function xunityEncode(s){return String(s).replace(/\\|=|\r|\n|\/\/|%3D/g,x=>({'\\':'\\\\','=':'\\=','\r':'\\r','\n':'\\n','//':'\\u002F\\u002F','%3D':'\\u00253D'})[x])}
function decodeX(s){return s.replace(/\\u([0-9a-fA-F]{4})|\\([=\\nr])|%3D/g,(m,n,e)=>n?String.fromCharCode(parseInt(n,16)):e?({'=':'=','\\':'\\','n':'\n','r':'\r'})[e]:'=')}
function delimit(s){let eq=-1,comment=s.length;for(let i=0;i<s.length;i++){if(s[i]==='\\'){i++;continue}if(s[i]==='/'&&s[i+1]==='/'){comment=i;break}if(s[i]==='='){if(eq!==-1)return null;eq=i}}return eq>=0&&eq<comment?{eq,comment}:null}
export function xunityRows(raw){
 const rows=[];let line=0;
 for(const m of safeLines(raw)){line++;const t=m[0].replace(/[\r\n]+$/,'').replace(/^\ufeff/,'');if(!t||/^\s*(?:#|\/\/|r:|sr:)/i.test(t))continue;
  const d=delimit(t);if(!d)continue;const s=decodeX(t.slice(0,d.eq));const literalDisplay=/^[A-Za-z][A-Za-z ]+\s=\s[^\r\n]+$/.test(s);if(!prose(s.trim())&&!literalDisplay)continue;
  const bom=m[0].startsWith('\ufeff')?1:0,a=m.index+bom+d.eq+1,z=m.index+bom+d.comment;
  add(rows,raw,a,z,'unityXUnity','XUnity','Line '+line,{exact:true,s:s.trim(),dictionaryKey:s,literalDisplay});
 }
 return rows;
}
function xmlDecode(s){return s.replace(/&(?:amp|lt|gt|quot|apos|#[0-9]+|#x[0-9a-fA-F]+);/g,m=>{const x=m.slice(1,-1);return ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"})[x]??(x[0]==='#'?String.fromCodePoint(x[1]==='x'?parseInt(x.slice(2),16):Number(x.slice(1))):m)})}
const xmlEncode=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function xmlRows(raw,name){
 ok(!/<!DOCTYPE|<!ENTITY/i.test(raw),'DTD/XML entity không được hỗ trợ.');
 const root=raw.match(/<(?:resources|localization|localisation|strings|language|texts)\b([^>]*)>/i);ok(root,'Chỉ hỗ trợ XML bảng Localization rõ ràng.');
 const lang=root[1].match(/(?:xml:lang|lang|language|locale)\s*=\s*["']([^"']+)/i)?.[1];
 if(lang&&!/^(?:en|ja)(?:[-_][\w]+)*$/i.test(lang))throw Error('XML không phải bảng English.');
 const rows=[];
 for(const m of raw.matchAll(/<(string|entry|text)\b([^<>]*?)>([^<]*)<\/\1\s*>/gi)){
  const attrs=m[2];if(!/\b(?:name|id|key)\s*=\s*["']/.test(attrs))continue;
  const l=attrs.match(/(?:xml:lang|lang|language|locale)\s*=\s*["']([^"']+)/i)?.[1];const tag=localeTag(l||lang);if(tag==='other')continue;
  const a=m.index+m[0].indexOf('>')+1,z=a+m[3].length;const s=xmlDecode(m[3]).trim();
  add(rows,raw,a,z,'unityXml','XML Localization',name,{exact:true,s,pre:m[3].slice(0,m[3].length-m[3].trimStart().length),post:m[3].slice(m[3].trimEnd().length),...(tag?{declaredLocale:tag}:{})});
 }
 return rows;
}
export function isXUnityName(name){return /(?:^|\/)(?:_AutoGeneratedTranslations[^/]*|UnityLocalizer|XUnity[^/]*|translations?)\.txt$/i.test(name)||/BepInEx\/Translation\//i.test(name)}
export function plainRows(raw,name){
 const rows=[];let line=0;
 for(const m of safeLines(raw)){line++;const t=m[0].replace(/[\r\n]+$/,'');if(!t.trim()||/^\s*(?:#|@|;|\/\/|\[|\{|\})/.test(t))continue;
  const pair=t.match(/^\s*[\w.$-]+\s*[=;,]\s*/);const a=m.index+(pair?pair[0].length:0);const z=m.index+t.length;
  add(rows,raw,a,z,'unityPlain','Text',name+' · '+line);
 }
 return rows;
}
function languageRows(rows,forced){return prioritizeLocaleRows(rows,{fileLocale:forced})}
export function isDecryptTranslate(raw){
 try{const j=JSON.parse(raw.replace(/^\ufeff/,''));return typeof j?.file==='string'&&Array.isArray(j.entries)&&('obj_index' in j||'path_id' in j)&&j.entries.every(x=>x&&typeof x==='object'&&typeof x.text==='string')}catch{return false}
}
export function decryptTranslateRows(raw){
 ok(isDecryptTranslate(raw),'Không phải JSON Decrypt-Translate.');
 const clean=raw.replace(/^\ufeff/,''),j=JSON.parse(clean),tokens=[...raw.matchAll(/"(?:\\[\s\S]|[^"\\])*"|[{}\[\],:]|[^\s{}\[\],:"]+/g)];let p=0;const rows=[];
 function walk(path){
  const m=tokens[p++];ok(m);const t=m[0];
  if(t==='{'){while(tokens[p]?.[0]!=='}'){const k=JSON.parse(tokens[p++][0]);ok(tokens[p++][0]===':');walk([...path,k]);if(tokens[p]?.[0]===',')p++;else break}ok(tokens[p++][0]==='}')}
  else if(t==='['){let i=0;while(tokens[p]?.[0]!==']'){walk([...path,i++]);if(tokens[p]?.[0]===',')p++;else break}ok(tokens[p++][0]===']')}
  else if(path.length===3&&path[0]==='entries'&&path[2]==='text'&&t.startsWith('"')&&!j.entries[path[1]]?.ui_audit){
   const s=JSON.parse(t);add(rows,raw,m.index,m.index+t.length,'unityDecryptJSON','Decrypt-Translate',j.file+' · '+(path[1]+1),{exact:true,s:s.trim(),pre:s.slice(0,s.length-s.trimStart().length),post:s.slice(s.trimEnd().length),ch:j.file});
  }
 }walk([]);return rows;
}
export function leanRows(raw,name){
 const rows=[];let count=0;
 for(const m of safeLines(raw)){const line=m[0].replace(/[\r\n]+$/,''),split=line.indexOf(',');if(!line.trim())continue;
  const key=line.slice(0,split).replace(/^\ufeff/,'');if(split<1||!/^[\w][\w.\-/:%]*$/.test(key))return null;
  if(!count&&/^(?:key|keys|id|name|identifier)$/i.test(key))return null;
  count++;add(rows,raw,m.index+split+1,m.index+line.length,'unityLean','Lean Localization',name+' · '+key);
 }
 return count?rows:null;
}
// SubRip cues have a numeric sequence and time range. Never expose either.
function subtitleRows(raw){
 const rows=[];
 // Scan full cue blocks instead of importing arbitrary dialogue-looking strings.
 for(const b of raw.matchAll(/(?:^|\r?\n\r?\n)(?:\ufeff)?(\d+)[ \t]*\r?\n(\d{2}:\d{2}:\d{2},\d{3}[ \t]+-->[ \t]+\d{2}:\d{2}:\d{2},\d{3}[^\r\n]*)\r?\n([\s\S]*?)(?=\r?\n\r?\n|$)/g)){
  const body=b[3],a=b.index+b[0].length-body.length,z=a+body.trimEnd().length;
  add(rows,raw,a,z,'unitySrt','Subtitles','Cue '+b[1]);
 }return rows;
}
function resxRows(raw,name){
 ok(!/<!DOCTYPE|<!ENTITY/i.test(raw)&&/<root\b[^>]*>/i.test(raw),'RESX không hợp lệ.');
 const rows=[];
 for(const m of raw.matchAll(/<data\b([^<>]*)>\s*<value\s*>([^<]*)<\/value\s*>(?:\s*<comment>[^<]*<\/comment\s*>)?\s*<\/data\s*>/gi)){
  const attrs=m[1],key=attrs.match(/\bname\s*=\s*["']([^"']+)["']/i)?.[1];
  if(!key||/^[$>]/.test(key)||/\b(?:type|mimetype)\s*=/i.test(attrs))continue;
  const a=m.index+m[0].indexOf('>',m[0].indexOf('<value'))+1,z=a+m[2].length;
  add(rows,raw,a,z,'unityResx','RESX',key,{exact:true,s:xmlDecode(m[2]).trim(),pre:m[2].slice(0,m[2].length-m[2].trimStart().length),post:m[2].slice(m[2].trimEnd().length)});
 }return rows;
}
export function readExtraRows(raw,name,forced){
 const n=String(name||'').toLowerCase();
 if(n.endsWith('.srt'))return languageRows(subtitleRows(raw),forced);
 if(n.endsWith('.resx'))return languageRows(resxRows(raw,name),forced);
 if(n.endsWith('.yarn')||/^\s*title:\s*[^\r\n]+[\s\S]{0,6000}?^---\s*$/im.test(raw)&&/^===\s*$/m.test(raw))return languageRows(yarnRows(raw),forced);
 if(isDecryptTranslate(raw))return languageRows(decryptTranslateRows(raw),forced);
 if(n.endsWith('.csv')&&/(?:lean|locali[sz]ation|english|japanese|language)(?:[^/]*\.csv|\/)/i.test(n)){const lr=leanRows(raw,name);if(lr&&lr.length)return languageRows(lr,forced);}
 if(isCompiledInk(raw))return languageRows(inkRows(raw),forced);
 if(n.endsWith('.xml'))return languageRows(xmlRows(raw,name),forced);
 if(n.endsWith('.txt')&&isXUnityName(name))return languageRows(xunityRows(raw),forced);
 if(n.endsWith('.txt')&&/(?:english|locali[sz]ation|strings?|dialogue|scenario|story|text(?:s)?)(?:[^/]*\.txt|\/)/i.test(n))return languageRows(plainRows(raw,name),forced);
 return null;
}
export function writeExtraRows(raw,rows,original,invalid){
 const map=new Map(original.map(r=>[r.start,r])),edits=[];
 for(const d of rows){const v=String(d.translated??d.v??'').trim();if(!v)continue;const r=map.get(d.location?.start??d.start);ok(r&&r.s===(d.quote??d.s)&&r.end===(d.location?.end??d.end));ok(!invalid(d,v),'Bản dịch không giữ nguyên mã · '+r.ctx);
  let value=v;
  if(r.q==='unityInk')value=JSON.stringify('^'+r.pre+v+r.post);
  else if(r.q==='unityDecryptJSON')value=JSON.stringify(r.pre+v+r.post);
  else if(r.q==='unityLean'){ok(!/[\r\n]/.test(v),'Lean CSV không được chèn xuống dòng.');}
  else if(r.q==='unityXml'||r.q==='unityResx')value=r.pre+xmlEncode(v)+r.post;
  else if(r.q==='unitySrt'){ok(!/\r?\n[ \t]*\r?\n|(?:^|\n)\d{2}:\d{2}:\d{2},\d{3}[^\n]*-->/m.test(v),'Bản dịch không được tạo cue mới.');value=v.replace(/\r?\n/g,raw.includes('\r\n')?'\r\n':'\n')}
  else if(r.q==='unityXUnity')value=xunityEncode(v);
  else if(r.q==='unityPlain'){ok(!/[\r\n]/.test(v),'Dòng TXT không được chèn xuống dòng.')}
  else if(r.q==='unityYarn'){ok(!/[\r\n]|<<|>>|(?:^|\s)#|\/\//.test(v),'Bản dịch Yarn có lệnh hoặc ký tự điều khiển mới.');value=r.pre+v+r.post}
  edits.push({...r,value});
 }
 let at=0,out='';for(const r of edits.sort((a,b)=>a.start-b.start)){ok(r.start>=at);out+=raw.slice(at,r.start)+r.value;at=r.end}return out+raw.slice(at);
}
export function rereadExtraRows(raw,q,ctx='text'){
 if(q==='unitySrt')return subtitleRows(raw);
 if(q==='unityResx')return resxRows(raw,ctx);
 if(q==='unityYarn')return yarnRows(raw);
 if(q==='unityInk')return inkRows(raw);
 if(q==='unityDecryptJSON')return decryptTranslateRows(raw);
 if(q==='unityLean')return leanRows(raw,ctx);
 if(q==='unityXml')return xmlRows(raw,ctx);
 if(q==='unityXUnity')return xunityRows(raw);
 if(q==='unityPlain')return plainRows(raw,ctx);
 return null;
}
export function exportXUnity(rows,invalid){
 const m=new Map(),conflicts=new Set();let skipped=0;
 for(const d of rows){const src=String(d.location?.dictionaryKey??d.quote??''),v=String(d.translated??'').trim();if(!src||!v||invalid(d,v)||/^(?:r:|sr:|#|\/\/)/i.test(src)){skipped++;continue}
  if(m.has(src)&&m.get(src)!==v){conflicts.add(src);m.delete(src)}else if(!conflicts.has(src))m.set(src,v);
 }
 return {text:[...m].map(([k,v])=>xunityEncode(k)+'='+xunityEncode(v)).join('\n')+(m.size?'\n':''),count:m.size,conflicts:conflicts.size,skipped};
}
