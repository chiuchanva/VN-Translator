/* Unity text serialized assets: only known text fields. */
export function readUnityLine(t,pos,ctx,put){
   let m=t.match(/^(\s*(?:-\s+)?(?:m_Text|m_text|m_Localized|m_Description|m_Message|m_Dialogue|text|dialogue|description|message|title|displayName):[ \t]+)(".+"|'.+'|[^#\r\n]+?)(?:[ \t]+#.*)?[ \t]*$/);
   if(!m)return;
   let v=m[2],at=pos+m[1].length;
   if(/^[&*!>|]|^\{(?:fileID|guid):|^(?:null|true|false)$/.test(v))return;
   let q='yaml';
   if(v.startsWith('"')){try{v=JSON.parse(v)}catch{return}q='yamld'}
   else if(v.startsWith("'")){if(!v.endsWith("'"))return;v=v.slice(1,-1).replace(/''/g,"'");q='yamls'}
   put(at,at+m[2].length,v,q,ctx+' · '+m[1].trim())
}
