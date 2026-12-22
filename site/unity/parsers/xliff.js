// Unity Localization interchange files (XLIFF 1.2 and 2.0).
// Work on the exact original XML ranges; never parse DTDs or external entities.
const local=n=>n.split(':').at(-1);
const english=s=>/^en(?:[-_][A-Za-z0-9]+)*$/i.test(s||'');
const japanese=s=>/^ja(?:[-_][A-Za-z0-9]+)*$/i.test(s||'');
const vietnamese=s=>/^vi(?:[-_][A-Za-z0-9]+)*$/i.test(s||'');
function ok(x,msg='Cấu trúc XLIFF chưa hỗ trợ.'){if(!x)throw Error(msg)}
function decode(s){
 return s.replace(/&([^;\s<]+);/g,(_,x)=>{
  const named={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};
  if(Object.hasOwn(named,x))return named[x];
  if(/^#(?:x[0-9a-f]+|[0-9]+)$/i.test(x)){
   const n=x[1].toLowerCase()==='x'?parseInt(x.slice(2),16):Number(x.slice(1));
   ok(n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff));return String.fromCodePoint(n)
  }
  throw Error('XLIFF chứa entity chưa hỗ trợ.')
 })
}
function encode(s){return s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')}
function parse(raw){
 ok(!/<!DOCTYPE|<!ENTITY/i.test(raw),'Không hỗ trợ XLIFF chứa DTD/entity bên ngoài.');
 const stack=[],nodes=[];let root;
 for(const m of raw.matchAll(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<\/?[A-Za-z_][\w:.-]*(?:[^<>"']|"[^"]*"|'[^']*')*>/g)){
  const token=m[0];if(/^<\?|^<!/.test(token))continue;
  const name=token.match(/^<\/?([\w:.-]+)/)[1],kind=local(name);
  if(token.startsWith('</')){const n=stack.pop();ok(n&&n.name===name);n.close=m.index;n.end=m.index+token.length;continue}
  const attrs={};for(const a of token.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))attrs[a[1]]=decode(a[2]??a[3]);
  const parent=stack.at(-1),n={name,kind,attrs,parent,start:m.index,open:m.index+token.length,close:m.index+token.length,end:m.index+token.length,children:[],self:/\/\s*>$/.test(token)};
  if(parent)parent.children.push(n);else{ok(!root);root=n}
  nodes.push(n);ok(nodes.length<=500000);
  if(!n.self)stack.push(n)
 }
 ok(root?.kind==='xliff'&&!stack.length);
 return {root,nodes};
}
export function xliffRows(raw){
 const {root,nodes}=parse(raw),v=root.attrs.version;
 ok(v==='1.2'||v==='2.0','Chỉ hỗ trợ XLIFF 1.2/2.0.');
 const rows=[];let supportedFile=false,viFile=false;
 for(const unit of nodes.filter(n=>n.kind===(v==='1.2'?'trans-unit':'segment'))){
  let file=unit;while(file&&file.kind!=='file')file=file.parent;
  if(!file)continue;
  const srcLang=v==='1.2'?file.attrs['source-language']:root.attrs.srcLang;
  const dstLang=v==='1.2'?file.attrs['target-language']:root.attrs.trgLang;
  if(!english(srcLang)&&!japanese(srcLang))continue;supportedFile=true;const lang=english(srcLang)?'en':'ja';
  if(!vietnamese(dstLang))continue;viFile=true;
  if(unit.attrs.translate==='no'||unit.parent?.attrs.translate==='no')continue;
  const source=unit.children.find(x=>x.kind==='source'),target=unit.children.find(x=>x.kind==='target');
  if(!source||source.self||source.children.length||target?.children.length)continue;
  if(source.attrs['xml:lang']&&!(lang==='en'?english:japanese)(source.attrs['xml:lang'])||target?.attrs['xml:lang']&&!vietnamese(target.attrs['xml:lang']))continue;
  const srcRaw=raw.slice(source.open,source.close);
  if(srcRaw.includes('<'))continue; // Inline XLIFF XML codes must not be flattened.
  const s=decode(srcRaw).trim();if(!s||!(lang==='en'?/[A-Za-z]/:/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u).test(s))continue;
  if(target&&!target.self&&raw.slice(target.open,target.close).includes('<'))continue;
  const tag=source.name.includes(':')?source.name.split(':')[0]+':target':'target';
  const start=target?(target.self?target.start:target.open):source.end;
  const end=target?(target.self?target.end:target.close):source.end;
  const opening=target?.self?raw.slice(target.start,target.end).replace(/\/\s*>$/, '>'):target?'':'<'+tag+'>';
  const closing=target?.self?'</'+target.name+'>':target?'':'</'+tag+'>';
  const key=unit.attrs.id||unit.parent?.attrs.id||String(rows.length+1);
  rows.push({s,v:'',lang,q:'unityXliff',table:'UnityXliff',start,end,opening,closing,key,ctx:'XLIFF · '+key,ch:file.attrs.original||file.attrs.id||'String Table',group:'XLIFF',pre:'',post:''});
 }
 ok(supportedFile,'XLIFF cần nguồn tiếng Anh hoặc Nhật.');
 ok(viFile,'XLIFF cần đích Vietnamese (vi). Không ghi đè ngôn ngữ khác.');
 return rows.some(r=>r.lang==='en')?rows.filter(r=>r.lang==='en'):rows;
}
export function writeXliff(raw,dialogs,invalid){
 const allowed=new Map(xliffRows(raw).map(r=>[r.start,r])),edits=[];
 for(const d of dialogs){const r=allowed.get(d.location?.start),v=String(d.translated??'').trim();if(!v)continue;
  ok(r&&r.s===d.quote&&r.end===d.location.end);ok(!invalid(d,v),'Bản dịch XLIFF thiếu biến hoặc tag · '+r.ctx);
  edits.push({...r,value:r.opening+encode(v)+r.closing});
 }
 let out='',p=0;for(const r of edits.sort((a,b)=>a.start-b.start)){ok(r.start>=p);out+=raw.slice(p,r.start)+r.value;p=r.end}
 out+=raw.slice(p);parse(out);return out;
}
