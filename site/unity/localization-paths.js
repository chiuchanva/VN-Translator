const locale=s=>/^(?:english|en|eng|en[-_]us|en[-_]gb)$/i.test(s)?'en':/^(?:japanese|ja|jp|jpn|ja[-_]jp)$/i.test(s)?'ja':null;
export function localizationPath(path,{bareLocale=false}={}){
 const parts=String(path).replaceAll('\\','/').split('/');
 if(parts.length<2||!/\.(?:csv|tsv)$/i.test(parts.at(-1)))return null;
 const i=parts.findIndex((p,j)=>p.toLowerCase()==='localization'&&locale(parts[j+1]||''));
 if(i>=0)return {lang:locale(parts[i+1]),root:parts.slice(0,i+2).join('/')};
 if(bareLocale&&locale(parts[0]))return {lang:locale(parts[0]),root:parts[0]};
 return null;
}
export function chooseUnityLocalizationPaths(paths,options={}){
 const found=paths.map(path=>({path,info:localizationPath(path,options)})).filter(x=>x.info);
 const lang=found.some(x=>x.info.lang==='en')?'en':'ja';
 const selected=found.filter(x=>x.info.lang===lang);
 const roots=new Set(selected.map(x=>x.info.root.toLowerCase()));
 if(roots.size>1)throw Error('Có nhiều thư mục ngôn ngữ tương ứng. Hãy mở riêng thư mục cần dịch.');
 return selected.map(x=>x.path);
}
