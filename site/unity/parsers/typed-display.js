// Bounded TypeTree reader for actual display string fields. No blind byte scan.
// Unknown managed-reference layouts are never eligible for writing.
import {commonStrings} from './unity-common-strings.js';
import {isTechnicalDisplayText,isDeveloperPlaceholderText} from './technical-text.js';
import {prioritizeLocaleRows,localeTag,fieldLocale,localeFromPath,textLanguage} from './locale-policy.js';
const td=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}),te=new TextEncoder();
const dv=b=>new DataView(b.buffer,b.byteOffset,b.byteLength),align=n=>Math.ceil(n/4)*4;
const ok=(x)=>{if(!x)throw Error('TypeTree không khớp cấu trúc đối tượng.')};
const fixedSize={SInt8:1,UInt8:1,char:1,bool:1,short:2,SInt16:2,'unsigned short':2,UInt16:2,int:4,SInt32:4,'unsigned int':4,UInt32:4,'Type*':4,float:4,'long long':8,SInt64:8,'unsigned long long':8,UInt64:8,FileSize:8,double:8};
export function decodeDisplayTree(buffer,at,count,stringsAt,strings,version){
 if(count<1||count>10000)return null;
 try{
  const d=dv(buffer),width=version>=19?32:24,stack=[];let root=null;
  const name=o=>{if(o&0x80000000)return commonStrings[o&0x7fffffff]||'@'+(o&0x7fffffff);ok(o<strings);const s=stringsAt+o,e=buffer.indexOf(0,s);ok(e>=s&&e<stringsAt+strings);return td.decode(buffer.subarray(s,e))};
  for(let i=0;i<count;i++){
   const p=at+i*width,level=buffer[p+2];ok(level<=64&&level<=stack.length);
   const node={type:name(d.getUint32(p+4,true)),name:name(d.getUint32(p+8,true)),size:d.getInt32(p+12,true),flags:d.getUint32(p+20,true),children:[]};
   if(level===0){ok(!root);root=node;}else stack[level-1].children.push(node);
   stack.length=level;stack.push(node);
  }
  const f=new Map(root.children.map(n=>[n.name,n.type]));
  let kind=null;
  if(f.get('m_text')==='string'&&/TMP_FontAsset/.test(f.get('m_fontAsset')||'')&&f.get('m_fontSize')==='float'&&f.has('m_isRichText')&&f.has('m_sharedMaterial'))kind='tmp';
  else if(f.get('m_Text')==='string'&&f.has('m_FontData')&&f.has('m_RaycastTarget'))kind='ui';
  else if(f.get('m_Text')==='string'&&f.has('m_Font')&&f.has('m_CharacterSize'))kind='textmesh';
  else if(f.has('m_Options')&&f.has('m_CaptionText')&&f.has('m_ItemText')&&f.has('m_Value'))kind='dropdown';
  else if(f.has('actors')&&f.has('conversations')&&f.has('items'))kind='dialoguedb';
  // Candidate custom schemas are parsed only with independently resolved MonoScript
  // identity and explicit player-facing field names; never raw string harvesting.
  if(!kind&&root.type==='MonoBehaviour'&&root.children.some(n=>hasDisplayField(n)))kind='custom';
  return kind?{root,kind}:null;
 }catch{return null}
}
const fieldName=k=>String(k).replace(/^m[_-]/i,'').replace(/[^A-Za-z0-9]/g,'').toLowerCase();
const displayFields=new Set('text texts dialog dialogue dialogues dialoguetext dialoguecontent dialogtext line lines linestext message messages messagetext subtitle subtitles subtitletext caption captions captiontext displaytext description descriptions itemdescription questdescription title titles questtitle tooltip tooltiptext hint hinttext prompt question answer choice choices choicetext optiontext menutext speakername charactername displayname localizedtext localizedstring successdescription failuredescription objective objectiveText narration narrative narrationtext'.toLowerCase().split(' '));
const dangerousFields=/^(?:m_)?(?:key|keys|id|ids|guid|hash|code|script|scriptname|condition|conditions|command|commands|sequence|sequences|action|actions|event|events|callback|callbacks|method|function|argument|arguments|parameter|parameters|path|paths|asset|assets|resource|resources|reference|references|metadata|debug|logs?|developer|config|settings|animation|animations|animator|trigger|triggers|state|states|expression|expressions|variable|variables|flags?|bindings?|persistentcalls|on[a-z]+|namespace|assembly|classname|internal|identifier|filename)(?:$|[_A-Z])/;
const unsafeField=k=>typeof k==='string'&&(dangerousFields.test(k)||/^(?:debug|internal|developer|technical|runtime|serialized|asset|script|condition|command|event|action|callback|argument|parameter|resource|reference|metadata|config|animation|trigger|state|expression|variable|binding|identifier|file|path|method|function|hash|key|guid|on(?:click|submit|valuechanged|enter|exit|complete|select))/i.test(fieldName(k))||/^m_(?:Name|Editor|Script|GameObject)/i.test(k));
function customFieldLocale(k){
 const known=fieldLocale(k);if(known)return known;
 const bits=String(k).replace(/^m[_-]/i,'').replace(/([a-z])([A-Z])/g,'$1_$2').split(/[_ .-]+/);
 for(let i=1;i<bits.length;i++){
  const left=bits.slice(0,i).join(''),right=bits.slice(i).join('');
  if(displayFields.has(fieldName(right))&&localeTag(left))return localeTag(left);
  if(displayFields.has(fieldName(left))&&localeTag(right))return localeTag(right);
 }
 return null;
}
const localeContainers=new Set('translations translation localizedtexts localizedtext localizedstrings localizedstring localization localisation locales languages localizedvalues localizedvalue dialogue dialogues texts subtitles captions messages'.split(' '));
function localePath(path){
 const keys=path.filter(k=>typeof k==='string');
 for(let i=1;i<keys.length;i++)if(localeContainers.has(fieldName(keys[i-1]))){
  const tag=localeTag(keys[i]);if(tag)return {tag,index:i,last:i===keys.length-1};
 }
 return null;
}
function hasDisplayField(n,parents=[]){
 if(unsafeField(n.name))return false;
 const path=[...parents,n.name];
 return n.type==='string'&&(displayFields.has(fieldName(n.name))||!!customFieldLocale(n.name)||!!localePath(path)?.last)||n.children.some(c=>hasDisplayField(c,path));
}
function customClass(cls){
 if(!cls||!cls.assembly||/^(?:Unity(?:Engine|Editor|\.)|System|TMPro|Microsoft|Mono(?:\.|$)|Newtonsoft)/i.test(cls.assembly))return false;
 const short=cls.className.split('.').at(-1);
 return /(?:Dialogue|Dialog|Conversation|Story|Scenario|Subtitle|Caption|Narrative|Quest|Journal|Tutorial|ItemData|ItemDefinition|MenuData|MessageData|TextData|TextTable|LocalizationData|LanguageData)/i.test(short)&&!/(?:Debug|Editor|Test|Command|Condition|Trigger|Event|Action|Controller|Manager|Handler|Compiler|Parser|Loader|Save|Runtime)/i.test(short);
}
function customLocale(f,byPath){
 // Require explicit language column names or a recognized locale sibling on
 // the same record; use the nearest ancestor, never an unrelated object.
 const path=f.path,keys=path.filter(k=>typeof k==='string');
 const direct=customFieldLocale(keys.at(-1));if(direct)return direct;
 const column=localePath(path);if(column)return column.tag;
 for(let i=path.length-1;i>=0;i--){
  const parent=path.slice(0,i);
  for(const name of ['language','Language','lang','Lang','locale','Locale','languageCode','LanguageCode','localeCode','LocaleCode','m_Language','m_Locale','Culture','culture']){
   const t=localeTag(byPath.get(JSON.stringify([...parent,name])));if(t)return t;
  }
 }
 return null;
}
export function canReadTypedDisplay(kind,id,cls){
 if(kind==='textmesh')return id===102;
 if(id!==114)return false;
 if(kind==='custom')return customClass(cls);
 if(kind==='tmp')return !cls||/^TMPro\.(?:TextMeshProUGUI|TextMeshPro)$/.test(cls.className)&&/^(?:Unity\.TextMeshPro|Unity\.ugui)(?:\.dll)?$/.test(cls.assembly);
 if(kind==='ui')return !cls||cls.className==='UnityEngine.UI.Text'&&/^UnityEngine\.UI(?:\.dll)?$/.test(cls.assembly);
 if(kind==='dropdown')return !cls||/^(?:UnityEngine\.UI\.Dropdown|TMPro\.TMP_Dropdown)$/.test(cls.className);
 // Custom dialogue framework: a genuine MonoScript is required.
 if(kind==='dialoguedb')return !!cls&&/^PixelCrushers\.DialogueSystem\.DialogueDatabase$/.test(cls.className);
 return false;
}
function collectStrings(body,root){
 const d=dv(body),fields=[];let p=0,visits=0;
 function skip(n){ok(Number.isSafeInteger(n)&&n>=0&&p+n<=body.length);p+=n;}
 const u=()=>{ok(p+4<=body.length);const n=d.getUint32(p,true);p+=4;return n};
 function alignment(n){if(n.flags&0x4000)skip(align(p)-p)}
 function read(n,path,depth=0,bulk=false){
  ok(++visits<=250000&&depth<=65);
  if(n.type==='string'){
   const start=p,len=u();ok(len<=1048576&&p+len<=body.length);
   const text=td.decode(body.subarray(p,p+len));skip(len);skip(align(p)-p);
   ok(!text.includes('\0'));fields.push({path:[...path],text,start,end:p});
  }else if(n.type==='TypelessData'){skip(u());}
  else if(Object.hasOwn(fixedSize,n.type)){skip(fixedSize[n.type]);}
  else if(['ReferencedObject','ReferencedObjectData','ManagedReferencesRegistry'].includes(n.type))throw Error('Managed reference chưa hỗ trợ.');
  else if(n.children[0]?.type==='Array'){
   const array=n.children[0];ok(array.children.length===2&&array.children[0].name==='size');const count=u(),item=array.children[1];
   ok(count<=100000);
   if(Object.hasOwn(fixedSize,item.type))skip(count*fixedSize[item.type]);
   else for(let i=0;i<count;i++)read(item,[...path,i],depth+1,true);
   alignment(item);alignment(array);
  }else if(n.children.length){for(const c of n.children)read(c,[...path,c.name],depth+1);}
  else{ok(n.size>=0);skip(n.size);}
  if(!bulk)alignment(n);
 }
 for(const n of root.children)read(n,[n.name]);
 ok(p===body.length);return fields;
}
const allowedDialogueTitles=new Set(['Dialogue Text','Menu Text','Display Name','Description','Title','Success Description','Failure Description']);
export function typedDisplayRows(body,tree,id,cls,path){
 if(!tree||!canReadTypedDisplay(tree.kind,id,cls)||/(?:^|[\\/_. -])(?:debug(?:ger)?|test(?:ing)?|sample|developer)(?:[\\/_. -]|$)/i.test(path||''))return null;
 let fields;try{fields=collectStrings(body,tree.root)}catch{return null}
 const kind=tree.kind,byPath=new Map(fields.map(f=>[JSON.stringify(f.path),f.text]));
 const rows=[];
 for(const f of fields){
  const a=f.path,leaf=a.at(-1);
  const shown=kind==='tmp'?a.length===1&&leaf==='m_text':kind==='ui'||kind==='textmesh'?a.length===1&&leaf==='m_Text':
   kind==='dropdown'?leaf==='m_Text'&&a[0]==='m_Options'&&a.slice(1,-1).some(x=>typeof x==='number'):
   kind==='dialoguedb'?leaf==='value'&&a.at(-3)==='fields'&&allowedDialogueTitles.has(byPath.get(JSON.stringify([...a.slice(0,-1),'title']))):
   kind==='custom'?!a.some(unsafeField)&&(displayFields.has(fieldName(a.filter(k=>typeof k==='string').at(-1)))||!!customFieldLocale(a.filter(k=>typeof k==='string').at(-1))||!!localePath(a)?.last):false;
  if(!shown)continue;
  if(kind!=='dialoguedb'&&/^(?:v(?:ersion)?\s*\d+(?:\.\d+)+|\d{2,5}\s*[x×]\s*\d{2,5}|Option [A-Z]|HEADER)$/i.test(f.text.trim()))continue;
  const s=f.text.trim();if(!s||isTechnicalDisplayText(s)||isDeveloperPlaceholderText(s)||/^(?:New Text|Sample Text|TextMeshPro|Lorem ipsum.*|[A-Z]|\d{1,2}\/\d{1,2}\/\d{2,4}(?:\s+\d{2}:\d{2}:\d{2})?)$/i.test(s))continue;
  const declared=kind==='custom'?customLocale(f,byPath):null;
  if(kind==='custom'&&(declared==='other'||declared&&localeFromPath(path)&&declared!==localeFromPath(path)))continue;
  // Ignore uncertain isolated words in unlabelled custom fields, rather than
  // accepting arbitrary Latin identifiers as English.
  if(kind==='custom'&&!declared&&!localeFromPath(path)&&!['en','ja'].includes(textLanguage(s)))continue;
  const key=JSON.stringify(a);
  rows.push({s,...(declared?{declaredLocale:declared}:{}),start:f.start,end:f.end,key,q:'unityTypedDisplay',table:'UnityProse',group:kind==='dialoguedb'?'Dialogue Database':kind==='custom'?'Kịch bản / nội dung game':'Giao diện',ch:kind,ctx:a.join('.'),pre:f.text.slice(0,f.text.length-f.text.trimStart().length),post:f.text.slice(f.text.trimEnd().length),v:'',st:0});
 }
 const fileLocale=localeFromPath(path);
 if(kind==='custom'){
  const explicit=prioritizeLocaleRows(rows.filter(r=>r.declaredLocale),{fileLocale});
  const neutral=prioritizeLocaleRows(rows.filter(r=>!r.declaredLocale),{fileLocale,allowUnknown:!!fileLocale});
  const selected=[...explicit,...neutral],lang=selected.some(r=>r.lang==='en')?'en':'ja';
  return {body,rows:selected.filter(r=>r.lang===lang).sort((a,b)=>a.start-b.start),kind};
 }
 return {body,rows:prioritizeLocaleRows(rows,{fileLocale}),kind};
}
