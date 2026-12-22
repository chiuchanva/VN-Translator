import {detectAll} from './vendor/tinyld/tinyld.js';
// Locale declarations take precedence over guesses from the writing system.
// This is intentionally conservative: unlabeled Latin text is not proof of English.
const enNames=/^(?:en|eng|english|englishlanguage|英語|英文|英语|英語版)$/iu;
const jaNames=/^(?:ja|jp|jpn|japanese|日本語|日文|日语|日語)$/iu;
const others=new Set(('af am ar az be bg bn bs ca cs cz cy da de deu ger el ell gre es spa et eu fa fi fil fr fra fre ga gl gu he hi hr hu hy id ind is it ita ka kk km kn ko kor kr ku ky la lo lt lv mk ml mn mr ms my nb ne nl nn no or pa pl ps pt por ro ru rus si sk sl sq sr sv sw ta te th tl tr uk ur uz vi vie vn zh zho chi cn cht chs tw yue zhcn zhtw zhhans zhhant').split(' '));
const otherNames=/^(?:afrikaans|arabic|belarusian|bengali|bulgarian|catalan|chinese|simplifiedchinese|traditionalchinese|中文|简体中文|簡體中文|繁體中文|繁体中文|简体|簡體|繁体|繁體|韩语|韓語|한국어|korean|french|français|francais|german|deutsch|spanish|español|espanol|italian|italiano|portuguese|português|portugues|russian|русский|ukrainian|українська|thai|ไทย|vietnamese|tiếngviệt|tiengviet|indonesian|bahasaindonesia|malay|turkish|türkçe|polish|polski|czech|čeština|dutch|nederlands|swedish|danish|norwegian|finnish|greek|hebrew|hindi|romanian|hungarian|croatian|serbian|persian|filipino)$/iu;
export function localeTag(value){
 if(typeof value!=='string')return null;
 let s=value.trim().normalize('NFKC').toLowerCase();
 if(/^(?:english|anglais|englisch|ingl[eé]s|inglese|英語|英文|英语)(?:\s*[-_/]?\s*(?:\((?:us|uk|gb|au|ca|en[-_]?(?:us|gb|au|ca))\)|us|uk|gb|au|ca|united states|united kingdom|american|british))$/iu.test(s))return 'en';
 if(/^(?:american|british|australian|canadian)\s+english$/i.test(s))return 'en';
 // Unity CSV headers often say "English (en-US)".
 const par=s.match(/\(([a-z]{2,3}(?:[-_][a-z0-9]{2,8})*)\)$/i);if(par)s=par[1];
 s=s.replace(/\s+/g,'');
 if(enNames.test(s))return 'en';if(jaNames.test(s))return 'ja';if(otherNames.test(s)||others.has(s))return 'other';
 let match=s.match(/^([a-z]{2,3})(?:[-_][a-z0-9]{2,8})+$/i);
 if(!match)match=s.match(/^(en|ja|jp|zh|ko|vi|fr|es|pt|de|ru)(?:us|gb|uk|au|ca|jp|cn|tw|kr|vn|br|pt|fr|es|de|ru)$/i);
 if(match){if(enNames.test(match[1]))return 'en';if(jaNames.test(match[1]))return 'ja';if(others.has(match[1]))return 'other'}
 return null;
}
export function fieldLocale(key){
 if(typeof key!=='string')return null;
 // Locale-suffixed/prefixed text fields, not arbitrary identifiers.
 const k=key.trim().replace(/([a-z])([A-Z])/g,'$1_$2');
 const terms='(?:text|value|translation|translated|localized|localised|message|dialogue|description|name|title|subtitle|content|line|string)';
 let m=k.match(new RegExp('^'+terms+'[-_ .]+(.+)$','i'))||k.match(new RegExp('^(.+?)[-_ .]+'+terms+'$','i'));
 if(m){const x=localeTag(m[1]);if(x)return x}
 m=k.match(new RegExp('^'+terms+'([a-z]+)$','i'))||k.match(new RegExp('^([a-z]+)'+terms+'$','i'));return m?localeTag(m[1]):null;
}
export function localeFromPath(path){
 if(typeof path!=='string')return null;
 const parts=path.replaceAll('\\','/').split('/').filter(Boolean);
 for(let i=parts.length-1;i>=0;i--){
  const stem=parts[i].replace(/\.(?:json|csv|tsv|txt|xml|xlf|xliff|yarn|asset|assets|bundle|assetbundle|ab|bin|unity3d|bytes|loc|lang|strings|dat)$/i,'');
  const direct=localeTag(stem);
  // id/no/it are ambiguous as generic filenames: recognize only in locale context.
  if(direct&&(!/^(?:id|no|it|is|in|as)$/i.test(stem)||i>0&&/(?:locale|language|localization|translation|lang|i18n)/i.test(parts[i-1])))return direct;
  const par=stem.match(/\(([A-Za-z]{2,3}(?:[-_][A-Za-z0-9]+)*)\)/);if(par){const t=localeTag(par[1]);if(t)return t}
  const suffix=stem.match(/(?:^|[_. -])((?:en|eng|ja|jp|jpn|zh|zho|cn|tw|ko|kr|vi|vn|fr|es|de|ru|pt|it|th|id|pl|tr)(?:[-_][A-Za-z0-9]{2,5})?)(?:$|[_. -](?:assets|strings|text|table|localization|locale|all|[0-9a-f]{8,}))/i);
  if(suffix){const t=localeTag(suffix[1]);if(t)return t}
  const name=stem.match(/(?:^|[_. -])(english|japanese|simplified chinese|traditional chinese|chinese|korean|french|german|spanish|italian|portuguese|russian|vietnamese|thai|indonesian|turkish)(?:$|[_. ()-])/i);
  if(name){const t=localeTag(name[1]);if(t)return t}
 }
 return null;
}
const localeField=/^(?:lang|language|languagecode|langcode|locale|localeid|localecode|localeidentifier|culture|culturecode|sourcelang|sourcelanguage|srclang|m_localeid|m_localeidentifier|m_code)$/i;
function declaredLocale(obj){
 if(!obj||typeof obj!=='object')return null;
 for(const [k,v] of Object.entries(obj)){
  if(!localeField.test(k))continue;
  if(typeof v==='string'){const c=localeTag(v);if(c)return c}
  else if(v&&typeof v==='object'){const c=localeTag(v.m_Code??v.Code??v.code??v.locale??v.language??v.name);if(c)return c}
 }
 return null;
}
const group=/^(?:translations?|locali[sz]ations?|localized(?:strings|texts|values)?|localised(?:strings|texts|values)?|languages?|locales?|i18n|l10n|strings?|texts?|dialogues?|values?)$/i;
export function jsonLeafLocale(path,anc){
 let chosen=null;
 for(let i=0;i<anc.length;i++){
  const parent=anc[i],key=path[i];if(!parent||typeof parent!=='object')continue;
  const d=declaredLocale(parent);if(d)chosen=d;
  if(typeof key==='string'){
   const f=fieldLocale(key);if(f)chosen=f;
   const tag=localeTag(key);
   if(tag){
    const candidates=Object.keys(parent).filter(k=>localeTag(k));
    if(candidates.length>=2||i===0||group.test(String(path[i-1]??''))||['en','ja'].includes(tag))chosen=tag;
   }
   // Parallel arrays: {languages:["en","ja"], values:["Hello","…"]}.
   const idx=path[i+1];if(typeof idx==='number'&&group.test(key)){
    const names=parent.languages??parent.locales??parent.languageCodes??parent.localeCodes;
    if(names&&Array.isArray(parent[key])&&typeof names==='object'){
     const v=names[idx],t=typeof v==='object'?localeTag(v?.code??v?.locale??v?.language):localeTag(v);if(t)chosen=t;
    }
   }
  }
 }
 return chosen;
}
// In an explicitly typed display table, permit clearly name-like or prose
// hyphenation, not identifier-shaped tokens or runtime action names.
export function isNaturalDisplayHyphen(token){
 if(!/^[A-Z][a-z]*(?:-[A-Za-z][a-z]+)+$/.test(token))return false;
 if(/(?:^|-)(?:id|key|code|cmd|flag|asset|script|scene|sprite|resource|path|token|var|event|plugin|config|object|quest)(?:$|-)/i.test(token))return false;
 return /[a-z]{2,}/.test(token);
}
const enWords=new Set('the a an this that these those i you he she we they it my your his her our their is am are was were be been being can could will would shall should may might must do does did don\'t doesn\'t didn\'t have has had to of in on at from for and or but not with without about as if then than when where why what how who all some any no yes here there now again please thank thanks hello hi welcome start continue resume exit save load settings options menu back next previous new game quit cancel confirm close open select choose play pause stop help sound music volume language english search find replace press click try go come look see know think feel want need make take get give good bad big small commercial requirements preparation preparations bookstore um uh hmm very too much more less really just still even only day night time today tomorrow now okay ok'.split(' '));
const foreignWords=[
 ['fr','le la les un une des du de dans est sont je tu vous nous ils elles merci bonjour salut avec pour pas mais que qui quoi quand comment cette ces mon ton son votre notre plus bien allez encore alors oui non jouer enregistrer quitter suivant retour paramètres choisissez continuer nouveau partie bienvenue démarrer reprendre personnage inventaire difficulté sauvegarde charger annuler confirmer option'],
 ['es','el los las una uno de del en por para con sin que como cuando donde usted ustedes nosotros ellos ellas gracias hola adiós porfavor juego jugar continuar volver guardar salir ajustes siguiente cancelar aceptar vale bien nada nunca mucho ahora tiene estoy soy eres es son se lo mi tu su bienvenido bienvenida bienvenidos comenzar empezar cargar jugador inventario personaje dificultad aventura bosque encantado guardar partida ajustes'],
 ['de','der die das den dem des ein eine einen einem eines ich du sie wir ihr nicht und oder mit ohne für von auf ist sind war waren haben hast danke bitte hallo guten spiel spielen weiter zurück speichern laden verlassen einstellungen abbruch bestätigen nein ja heute jetzt sehr willkommen einstellungen spieleinstellungen schnell speichern laden charakter inventar schwierigkeit fortsetzen abbrechen bestätigen'],
 ['pt','uma um os as do da dos das em por para com sem voce você voces vocês obrigado obrigada olá jogar continuar voltar salvar sair configurações seguinte cancelar aceitar sim não estou sou está são muito agora'],
 ['it','il lo gli le un una uno del della dei delle che per con senza sono sei sei siamo siete grazie ciao salve gioco gioca continua avanti indietro salva carica esci impostazioni annulla conferma molto ora'],
 ['nl','de het een van voor met zonder niet en of dat dit deze ik jij wij zij zijn was hebben dank hallo spel spelen verder terug opslaan laden afsluiten instellingen annuleren'],
 ['vi','tôi anh em chị bạn mình họ chúng không có là và của được cho với từ vào một những này đó vậy đã sẽ đang xin chào cảm ơn tiếp tục lưu thoát'],
 ['tr','bir bu şu ve ile için değil ben sen siz merhaba teşekkür oyun devam geri kaydet çıkış'],
 ['pl','jest nie tak się dla oraz ale tego ten tutaj dziękuję cześć gra dalej zapisz wyjdź ustawienia'],
].map(([code,words])=>[code,new Set(words.split(' '))]);
const kana=/[\p{Script=Hiragana}\p{Script=Katakana}]/u,han=/\p{Script=Han}/u;
// TinyLD (MIT, vendored offline) is a second opinion on sufficiently
// substantial Latin-script text. Short UI words and names are ambiguous.
const languageCache=new Map();
function statisticalLanguage(text){
 const t=text.trim().slice(0,500);if(languageCache.has(t))return languageCache.get(t);
 let result=null;
 try{
  const list=detectAll(t),top=list[0],second=list[1],en=list.find(r=>r.lang==='en');
  if(top){
   const gap=top.accuracy-(second?.accuracy||0),eng=en?.accuracy||0;
   if(top.lang==='en'&&top.accuracy>=0.60&&gap>=0.28)result='en';
   else if(top.lang!=='en'&&top.accuracy>=0.60&&gap>=0.28&&eng<0.15)result='other';
  }
 }catch{}
 if(languageCache.size>=12000)languageCache.clear();languageCache.set(t,result);return result;
}
export function textLanguage(s,{declaredLocale=null}={}){
 const t=String(s).replace(/<[^>]*>|\{[^}]*\}|\[[^\]]*\]|\\[A-Za-z]+(?:\[[^\]]*\])?|https?:\/\/\S+|\b[\w]+_[\w-]+/g,' ');
 const words=t.toLowerCase().match(/\p{Script=Latin}+(?:'\p{Script=Latin}+)?/gu)||[];
 const en=words.filter(w=>enWords.has(w)).length;
 const f=Math.max(0,...foreignWords.map(([,set])=>words.filter(w=>set.has(w)).length));
 const latin=words.join('');
 // Kana, Han-only, Korean, Cyrillic and other scripts are distinct.
 if(!latin){if(kana.test(t))return 'ja';if(han.test(t))return 'cjk';return /\p{L}/u.test(t)?'other':null}
 if(/[\p{Script=Hangul}\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Thai}\p{Script=Hebrew}\p{Script=Devanagari}\p{Script=Greek}]/u.test(t)&&en<2)return 'other';
 if(/[ăđơưắằẳẵặớờởỡợứừửữự]/i.test(t)&&en===0)return 'other';
 if(/[ăâđêôơưắằẳẵặấầẩẫậếềểễệốồổỗộớờởỡợứừửữựạảấầẩẫậếềểễệỉịọỏủụỳỵỷỹ]/i.test(t)&&f>en)return 'other';
 if(f>=2&&f>en)return 'other';
 const cjkCount=(t.match(/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/gu)||[]).length;
 if(kana.test(t)&&(en<1||en<2&&cjkCount>latin.length))return 'ja';
 if(han.test(t)&&(en<1||en<2&&cjkCount>latin.length))return 'cjk';
 if(!declaredLocale&&words.length>=2&&latin.length>=10&&(en===0||en<=1&&f>0||words.length>=7&&f>=2)){
  const detected=statisticalLanguage(t);
  if(detected==='other')return 'other';
  if(detected==='en')return 'en';
 }
 if(en>0)return 'en';
 if(f>=1&&words.length<=3)return 'other';
 return 'latin';
}
// Explicit table/field labels beat the heuristic. Untagged Latin rows are
// treated as uncertain when a document contains clear foreign-language rows.
export function prioritizeLocaleRows(rows,{fileLocale=null,allowUnknown=true}={}){
 if(fileLocale==='other')return [];
 const tagged=rows.filter(r=>r.declaredLocale);
 if(tagged.length){
  if(tagged.some(r=>r.declaredLocale==='en'))return tagged.filter(r=>r.declaredLocale==='en'&&['en','latin'].includes(textLanguage(r.s,{declaredLocale:'en'}))).map(r=>({...r,lang:'en'}));
  const neutralEnglish=rows.filter(r=>!r.declaredLocale&&textLanguage(r.s)==='en');
  if(neutralEnglish.length)return neutralEnglish.map(r=>({...r,lang:'en'}));
  return tagged.filter(r=>r.declaredLocale==='ja').map(r=>({...r,lang:'ja'}));
 }
 const classified=rows.map(r=>({r,kind:textLanguage(r.s,{declaredLocale:fileLocale})}));
 if(fileLocale==='en')return classified.filter(({kind})=>kind==='en'||kind==='latin').map(({r})=>({...r,lang:'en',declaredLocale:'en'}));
 if(fileLocale==='ja')return classified.filter(({kind})=>kind==='ja'||kind==='cjk').map(({r})=>({...r,lang:'ja',declaredLocale:'ja'}));
 const hasEnglish=classified.some(x=>x.kind==='en'),hasForeign=classified.some(x=>['ja','cjk','other'].includes(x.kind));
 if(hasEnglish||!hasForeign&&classified.some(x=>x.kind==='latin')){
  return classified.filter(x=>x.kind==='en'||allowUnknown&&!hasForeign&&x.kind==='latin').map(({r})=>({...r,lang:'en'}));
 }
 if(classified.some(x=>x.kind==='ja'))return classified.filter(x=>x.kind==='ja'||x.kind==='cjk').map(({r})=>({...r,lang:'ja'}));
 return [];
}

// Stable row identity includes source text and location, never translated text.
// Backups preserve unmatched edits, but cannot override an active row.
export function draftIdentity(d){
 const r=d.location||{};return JSON.stringify([r.node??'',r.pid??'',r.path??'',r.start??r.fieldOffset??d.contentStart??d.lineIndex??'',r.end??r.sub??d.contentEnd??'',r.key??'',d.quote??'']);
}
const stableDraftKey=d=>{const r=d.location||{};return r.key==null?null:JSON.stringify([r.node??'',r.path??'',r.key,d.quote])};
export function mergeDraftBackups(...lists){
 const out=new Map();
 for(const list of lists)for(const d of list||[]){
  if(!String(d.translated??'').trim()&&!d.flagged)continue;
  out.set(JSON.stringify([draftIdentity(d),d.translated??null,!!d.flagged]),d);
 }
 return [...out.values()];
}
export function carryLocaleDrafts(previous,fresh,backup=[]){
 const active=[...previous],saved=mergeDraftBackups(backup);
 const index=(rows,key)=>{const m=new Map();for(const row of rows){const k=key(row);if(k===null)continue;const a=m.get(k)||[];a.push(row);m.set(k,a)}return m};
 const indexes=rows=>[index(rows,draftIdentity),index(rows,stableDraftKey),index(rows,d=>d.quote)];
 const a=indexes(active),b=indexes(saved),f=indexes(fresh),used=new Set();
 const match=(d,ii)=>{
  const keys=[draftIdentity(d),stableDraftKey(d),d.quote];
  for(let i=0;i<keys.length;i++){
   const k=keys[i];if(k===null)continue;
   const list=ii[i].get(k)||[];
   if(list.length===1&&(f[i].get(k)||[]).length===1)return list[0];
   // Ambiguous matching at a more precise level is not safe to guess.
   if(list.length>1)return null;
  }return null;
 };
 const dialogs=fresh.map(d=>{
  const old=match(d,a)||match(d,b);
  const previousLang=old?.location?.declaredLocale||old?.location?.lang;
  const freshLang=d.location?.declaredLocale||d.location?.lang;
  if(!old||old.quote!==d.quote||used.has(old)||previousLang&&freshLang&&previousLang!==freshLang)return d;
  used.add(old);const v=old.translated;
  // Legacy imported target text is not a user edit. Preserve it in the
  // backup rather than silently treating it as a new translation.
  if(v&&v===old.location?.v){used.delete(old);return {...d,translated:null,flagged:!!old.flagged}}
  return {...d,translated:v??null,flagged:!!old.flagged};
 });
 return {dialogs,excluded:mergeDraftBackups(active.filter(d=>!used.has(d)),saved.filter(d=>!used.has(d)))};
}
