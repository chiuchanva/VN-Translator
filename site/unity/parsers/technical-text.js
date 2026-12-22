// Unity-specific safety screen. Only high-confidence technical tokens are
// excluded; do not discard ordinary short UI words or arbitrary uppercase labels.
export function isTechnicalDisplayText(value){
 const raw=String(value??'').trim();if(!raw)return true;
 const stripped=raw.replace(/<\/?(?:b|i|u|s|color|size|font|sprite|link|align|alpha|material|mark|br|noparse|voffset|space)(?:\s+[^>]*)?(?:=[^>]*)?>/gi,' ').trim();
 if(!stripped)return true;
 // Paths, input bindings, namespace/type names, compiler-generated fields.
 if(/^(?:<(?:Keyboard|Gamepad|Mouse|Joystick|Touchscreen|XRController|Pointer|Pen)>\/|(?:Assets|Resources|Packages|Plugins|StreamingAssets|Library|Shaders|GUI|Hidden)\/)/i.test(stripped))return true;
 if(/^(?:UnityEngine|UnityEditor|System|TMPro|Microsoft|Mono|Newtonsoft|BepInEx|Il2CppSystem)\.[\w.+`<>\[\], ]+$/u.test(stripped))return true;
 if(/^<[^>]+>(?:k__BackingField|d__\d+|b__\d+.*|g__\w+.*|c__\w+.*)?$/.test(stripped)&&!/<\/?(?:b|i|color|size|sprite|br)(?:[= >])/i.test(raw))return true;
 if(/^https?:\/\/\S+$/i.test(stripped)||/^(?:file|jar|res|asset|content):\/\/\S+$/i.test(stripped))return true;
 if(/^(?:[A-Za-z]:[\\/]|[./~]*[\\/])[\w./\\ -]+\.(?:dll|exe|json|xml|asset|png|prefab|txt|unity|bin|csv)$/i.test(stripped))return true;
 if(/^[\w./\\ -]+\.(?:dll|exe|bytes|asset|prefab|shader|mat|tga|psd|png|jpe?g|gif|webp|wav|ogg|mp3|bank|otf|ttf|anim|controller|unity3d|unity|ress|resource)$/i.test(stripped))return true;
 // Standalone resource names/paths and script commands, rather than a
 // general ban on words like "test" or prose mentioning a filename.
 if(/^[\w.\/\\-]+\.(?:json|xml|csv|tsv|txt|ini|cfg|log|dat|sav|project|bin|bundle|ab|fbx|meta|unitypackage|yaml|yml|cs|lua|js|py|mp4|avi|webm|m4a|mid|midi)$/i.test(stripped))return true;
 if(/^@(?:jump|call|set|if|elif|else|endif|goto|wait|play|stop|hide|show|label)(?:\s|$)/i.test(stripped))return true;
 // Spine/texture atlas control fields have this exact machine syntax.
 if(/^(?:rotate|size|orig|offset|bounds|pma|index|split|pad|xy|scale):(?:true|false|-?\d+(?:[.,]-?\d+)*)(?:,\s*-?\d+(?:\.\d+)?)*$/i.test(stripped))return true;
 if(/^(?:filter|repeat|format):(?:[A-Za-z][A-Za-z0-9]*)(?:,[A-Za-z][A-Za-z0-9]*)*$/i.test(stripped))return true;
 if(/^(?:[A-Za-z_$][\w.$]*\([^)]*\)\s*;?|(?:return|throw|yield return|using)\s+(?:[\w.$]+|new\s+\w+)[^.!?]*;|[\w.$]+\s*(?:\+=|-=|\*=|\/=|==|!=|>=|<=)\s*[^.!?]+;?)$/u.test(stripped))return true;

 if(/^#[\da-f]{3,8}$/i.test(stripped)||/^(?:\{?[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\}?|[\da-f]{24,128})$/i.test(stripped))return true;
 if(/^(?:[\w.$-]*[_$][\w.$-]*|[a-z][\w]*[A-Z]\w*|[A-Z]+_\w+|[A-Z]+\d+)$/.test(stripped))return true;
 if(/^(?:[A-Za-z0-9]+-)*(?:id|key|code|cmd|flag|asset|script|scene|sprite|resource|path|token|var|event|plugin|config|object|quest)(?:-[A-Za-z0-9]+)+$/i.test(stripped)||/^[A-Z0-9]+(?:-[A-Z0-9]+)+$/.test(stripped))return true;
 if(/^(?:[a-z][\w]+|[A-Z][\w]+)(?:\.[A-Za-z_][\w]+){2,}$/u.test(stripped))return true;
 if(/^[A-Za-z0-9 ]+_\d+(?:\s+[^.!?]*)?$/.test(stripped))return true;
 if(/^(?:(?:private|public|protected|internal|static|const|var|let|function|namespace|using|class)\s+[\w.$]+(?:[\w.$ ]*)[=;{(]|[\w.$]+\s*\([^)]*\)\s*;|[\w.$]+\s*=(?!=)\s*[^=]+;|(?:if|while|for)\s*\([^)]*\)\s*\{|\/\/|\/\*)/u.test(stripped))return true;
 if(/^(?:[{}\[\]0-9#_.,:;+*\-\\/\s]|0x[\da-f]+)+$/i.test(stripped))return true;
 return false;
}

// Explicit unfinished developer notes, not placeholder variables or dialogue
// that happens to discuss a sample, test, or temporary item.
export function isDeveloperPlaceholderText(value){
 const s=String(value??'').trim();
 if(/^(?:\(\s*(?:placeholder|todo|developer note)\s*:[\s\S]*\)|\[\s*(?:placeholder|todo|developer note)\s*:[\s\S]*\])$/i.test(s))return true;
 if(/^\([\s\S]*\)$/.test(s)&&/(?:this is a placeholder\.?|(?:assets?|scenes?|animations?) (?:are |is )?not complet(?:e|ed) yet[^)]*placeholder)/i.test(s))return true;
 return false;
}
// Identical generic tutorial scaffolding repeated in a verified StringTable
// is not a real tutorial. Do not discard a unique tutorial title.
export function duplicateTutorialTemplates(dialogs){
 const count=new Map(),key=d=>JSON.stringify([d.location?.node,d.location?.pid,d.location?.ch,d.quote]);
 const isTemplate=d=>d.location?.q==='unityStringTable'&&/^Tutorial Content for [A-Za-z][A-Za-z -]+ System\. Page \d+$/i.test(String(d.quote??'').trim());
 for(const d of dialogs)if(isTemplate(d)){const k=key(d);count.set(k,(count.get(k)||0)+1)}
 return new Set(dialogs.filter(d=>isTemplate(d)&&(count.get(key(d))||0)>1));
}
