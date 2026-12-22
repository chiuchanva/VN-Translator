/* Godot gettext: singular msgid/msgstr, preserving comments, headers and plural blocks. */
export function readPo({body,bom,rows,put}){
  for(const block of body.matchAll(/(?:^|\r?\n[ \t]*\r?\n)([\s\S]*?)(?=\r?\n[ \t]*\r?\n|$)/g)){
   const text=block[1];if(/^msgid_plural\b/m.test(text))continue;
   const fields=[...text.matchAll(/^(msgid|msgstr)[ \t]+("(?:\\.|[^"\\\r\n])*"(?:\r?\n[ \t]*"(?:\\.|[^"\\\r\n])*")*)/gm)];
   const src=fields.find(m=>m[1]==='msgid'),dst=fields.find(m=>m[1]==='msgstr');if(!src||!dst)continue;
   const unquote=x=>[...x.matchAll(/"(?:\\.|[^"\\])*"/g)].map(m=>JSON.parse(m[0])).join('');
   const s=unquote(src[2]),v=unquote(dst[2]).trim();
   const at=bom+block.index+block[0].length-text.length+dst.index+dst[0].length-dst[2].length;
   put(at,at+dst[2].length,s,'po','msgstr · '+(rows.length+1),{v,st:v?1:0})
  }
  return rows
}
