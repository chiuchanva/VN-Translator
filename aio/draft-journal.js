import {draftIdentity,mergeDraftBackups} from '../unity/parsers/locale-policy.js';
export function createDraftJournal(projectId,storage){
 const key='vntranslator:pending-drafts:'+projectId;
 let counter=0;
 const read=()=>{try{const x=JSON.parse(storage.getItem(key)||'[]');return Array.isArray(x)?x:[]}catch{return []}};
 const write=rows=>{try{if(rows.length)storage.setItem(key,JSON.stringify(rows));else storage.removeItem(key);return true}catch{return false}};
 function record(path,dialogs,indexes){
  const map=new Map(read().map(x=>[JSON.stringify([x.path,x.id]),x]));
  for(const idx of indexes){const d=dialogs[idx];if(!d)continue;
   const id=draftIdentity(d),entry={path,id,nonce:Date.now()+':'+(++counter)+':'+Math.random(),row:{lineIndex:d.lineIndex,contentStart:d.contentStart,contentEnd:d.contentEnd,quote:d.quote,location:d.location,translated:d.translated??null,flagged:!!d.flagged}};
   map.set(JSON.stringify([path,id]),entry);
  }return write([...map.values()]);
 }
 function acknowledge(entries){const nonces=new Set(entries.map(x=>x.nonce));return write(read().filter(x=>!nonces.has(x.nonce)))}
 function restore(path,dialogs,backup=[]){
  const all=read().filter(x=>x.path===path),byId=new Map(all.map(x=>[x.id,x])),used=new Set();
  const restored=dialogs.map(d=>{const x=byId.get(draftIdentity(d));if(!x)return d;used.add(x);return {...d,translated:x.row.translated,flagged:x.row.flagged}});
  return {dialogs:restored,backup:mergeDraftBackups(backup,all.filter(x=>!used.has(x)).map(x=>x.row)),entries:all};
 }
 return {read,record,acknowledge,restore,clearPath:path=>write(read().filter(x=>x.path!==path)),clear:()=>write([])};
}
