// Player-facing lines from verified ScenarioData resources. Directives are
// metadata, not text. Preserve exact newline sequences and all command bytes.
import {isTechnicalDisplayText,isDeveloperPlaceholderText} from './technical-text.js';
import {textLanguage} from './locale-policy.js';
import {exactPathLocale,scriptLocale,chooseSourceLocale} from './single-locale.js';
export const isScenarioDataPath=path=>/(?:^|\/)scenariodata(?:\/|$)/i.test(String(path||'').replaceAll('\\','/'));
export function scanScenarioLines(raw,path){
 if(!isScenarioDataPath(path)||typeof raw!=='string'||raw.length>1024*1024||raw.includes('\0'))return null;
 const rows=[];let han=0,kana=0,en=0;const counts={},explicit=exactPathLocale(path);
 for(const m of raw.matchAll(/[^\r\n]+/g)){
  const line=m[0],s=line.trim(),start=m.index+line.length-line.trimStart().length,end=m.index+line.trimEnd().length;
  if(!s||/^(?:[#@;]|\/\/|\/\*|\{|\[|<\?)/.test(s)||isTechnicalDisplayText(s)||isDeveloperPlaceholderText(s)||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s))continue;
  // Do not turn bare machine assignments or script calls into editable lines.
  if(/^(?:[\w.$]+\s*=|(?:if|while|for|return|function|class)\s*\()/i.test(s))continue;
  const h=(s.match(/\p{Script=Han}/gu)||[]).length,k=(s.match(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu)||[]).length;
  const kind=explicit||(/\p{Script=Hangul}/u.test(s)?'ko':h||k?'cjk':scriptLocale(s)||(/\p{L}/u.test(s)?'unknown':null));
  if(!kind)continue;
  if(kind==='cjk'){han+=h;kana+=k;}if(kind==='en')en++;
  if(kind!=='unknown'&&kind!=='cjk')counts[kind]=(counts[kind]||0)+1;
  rows.push({s,start,end,q:'unityScenarioLine',kind,table:'UnityScenario',group:'Kịch bản',ctx:String(path),v:'',st:0});
 }
 return rows.length?{name:path,rows,han,kana,en,counts,explicit}:null;
}
export function scenarioCorpusLanguage(descs){
 const explicit=chooseSourceLocale(descs.map(d=>d.explicit));
 if(descs.some(d=>d.explicit))return explicit;
 const stats=descs.reduce((a,d)=>{a.han+=d.han;a.kana+=d.kana;a.en+=d.en;for(const [lang,n] of Object.entries(d.counts||{}))a.counts[lang]=(a.counts[lang]||0)+n;return a;},{han:0,kana:0,en:0,counts:{}});
 if(stats.en>=3||stats.en>0&&stats.han+stats.kana===0&&Object.keys(stats.counts).length===1)return 'en';
 if(stats.han+stats.kana>0)stats.counts[stats.kana>=Math.max(3,(stats.han+stats.kana)*0.02)?'ja':'zh']=(stats.counts[stats.kana>=Math.max(3,(stats.han+stats.kana)*0.02)?'ja':'zh']||0)+descs.reduce((n,d)=>n+d.rows.filter(r=>r.kind==='cjk').length,0);
 const ranked=Object.entries(stats.counts).filter(([lang,n])=>lang!=='en'||n>=3).sort((a,b)=>b[1]-a[1]);
 if(!ranked.length)return null;
 if(ranked.length===1)return ranked[0][0];
 return ranked[1][1]<=2&&ranked[0][1]>=10?ranked[0][0]:null;
}
export function selectScenarioLines(desc,lang){
 if(desc.explicit&&desc.explicit!==lang)return null;
 const rows=desc.rows.filter(r=>r.kind===lang||(['ja','zh'].includes(lang)&&r.kind==='cjk')||(lang!=='en'&&r.kind==='unknown'&&desc.rows.some(x=>x.kind===lang))).map(r=>({...r,lang,declaredLocale:lang}));
 return rows.length?{...desc,rows,lang}:null;
}
export function writeScenarioLines(raw,desc,changes){
 const allowed=new Map(desc.rows.map(r=>[r.start,r])),parts=[];let p=0;
 for(const e of [...changes].sort((a,b)=>a.start-b.start)){
  const r=allowed.get(e.start),v=String(e.v??'');
  if(!r||r.s!==e.s||r.end!==e.end||r.start<p||raw.slice(r.start,r.end)!==r.s||/[\r\n\0]/.test(v)||/^\s*[#@;]/.test(v))throw Error('Bản dịch kịch bản không khớp hoặc tạo lệnh mới.');
  parts.push(raw.slice(p,r.start),v);p=r.end;
 }
 parts.push(raw.slice(p));return parts.join('');
}
