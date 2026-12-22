/* Godot text scene/resource UI properties. */
export function readSceneLine(t,pos,ctx,put){
   const field=t.match(/^\s*(text|placeholder_text|tooltip_text|hint_tooltip|title|bbcode_text|dialogue|description|message|button_text)\s*=\s*("(?:\\.|[^"\\])*")\s*(?:;.*)?$/);
   if(!field)return;
   const start=pos+t.indexOf(field[2]),value=field[2].slice(1,-1);
   if(/^[A-Z0-9]+(?:_[A-Z0-9]+)+$/.test(value))return;
   put(start+1,start+field[2].length-1,value,'scene',ctx+' · '+field[1]);
}
