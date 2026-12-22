import {localeTag,fieldLocale} from './locale-policy.js';
// Structural check for Unity JSON only. A language-shaped string is not
// enough: require a display field, a localization map or an explicit locale.
const norm=k=>String(k??'').replace(/^m[_-]/i,'').replace(/[^A-Za-z0-9]/g,'').toLowerCase();
const technicalTree=new Set('unityevent onclick onvaluechanged onsubmit onselect ondeselect ontrigger onenter onexit oncomplete persistentcalls calls arguments argumentcache methodname functionname targetassemblytypename objectargumentassemblytypename serializedgraph graphsource blackboard stategraph savestate savedata gameprogress gamestate runtimeconfig runtimestate buildsettings debugsettings debug profiler logging logs diagnostics stacktrace metadata manifest catalog shaderdata materialdata animationcontroller animator transitions parameters callbacks inputactions bindings'.split(' '));
const technicalLeaf=new Set('method callback methodname eventname eventid actionname actionid targettype targettypename argument stringargument objectargument intargument boolargument floatargument namespace classname assemblyname assemblyqualifiedname guid pathid fileid hash checksum crc resourceid objectid scriptid nodename statestring statename enumname enumvalue transitionname clipname bindingpath endpoint server url uri filename assetpath refid reference developercomment'.split(' '));
const display=new Set('text texts displaytext caption subtitle dialogue dialog dialoguetext menutext line lines message messages description title tooltip tooltiptext hint prompt question answer localized localizedtext localizedstring string localizedvalue successdescription failuredescription'.split(' '));
const localizedMap=new Set('localization localizations localisation localisations translation translations localizedstrings localizedtexts locales strings texts dialogues dialogue messages subtitles captions labels words dictionary lang languages values'.split(' '));
const contentMap=new Set('ui menu menus interface buttons options choices screens panels dialog dialogue dialogs dialogues story scenario text texts strings messages translation translations localization localizations locale locales subtitles captions'.split(' '));
const namedTextFile=/(?:^|[_ .-])(?:locali[sz]ation|locale|locales|strings?|dialogue|dialog|scenario|story|translations?|texts?|subtitles?|captions?|i18n|l10n)(?:$|[_ .-])/i;
const configFile=/^(?:config|configuration|settings|manifest|catalog|metadata|package|save(?:data|state)?|debug|profiler|runtimeinitializeonloads|scriptingassemblies)(?:[._-][a-z0-9]+)*\.json$/i;
export function unityJsonDisplayField({name,path,anc,declared,fileLocale,dialogueDB=false}){
 const keys=path.filter(k=>typeof k==='string'),leaf=keys.at(-1)||'',n=norm(leaf),parts=keys.map(norm);
 const base=String(name||'').replaceAll('\\','/').split('/').at(-1)||'';
 if(configFile.test(base)&&!fileLocale||parts.some(k=>technicalTree.has(k))||technicalLeaf.has(n))return false;
 if(dialogueDB)return true; // Caller already enforces the DialogueDatabase title allowlist.
 const explicitField=fieldLocale(leaf);
 if(explicitField)return declared===explicitField||declared==null;
 // A known localization language map (e.g. translations.en.title) has a
 // typed source language, not a guess from the Latin alphabet.
 if(declared&&keys.some(k=>localeTag(k)===declared))return true;
 if(display.has(n))return true;
 if(n==='name'||n==='displayname'||n==='value'||n==='label'){
  const parent=anc.at(-1);
  return !!declared||!!fileLocale||parts.slice(0,-1).some(k=>localizedMap.has(k)||['actors','characters','items','quests','choices','options'].includes(k))||
    (!!parent&&typeof parent==='object'&&Object.keys(parent).some(k=>fieldLocale(k)==='en'||display.has(norm(k))));
 }
 const known=namedTextFile.test(base)||!!fileLocale;
 // A direct scalar in a named language dictionary is allowed. A deeply
 // nested unknown record is not, even if its value looks like prose.
 if(known&&keys.length===1)return true;
 const parentKey=parts.at(-2);
 if(typeof path.at(-2)==='string'&&localizedMap.has(parentKey))return true;
 if(typeof path.at(-1)==='number'&&localizedMap.has(n))return true;
 if(known&&keys.length>1&&path.every(k=>typeof k==='string')&&parts.slice(0,-1).every(k=>contentMap.has(k)))return true;
 return false;
}
