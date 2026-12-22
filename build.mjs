import fs from 'node:fs';
import path from 'node:path';
const read=f=>fs.readFileSync(f,'utf8');
const formats={'.wasm':'application/wasm','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.html':'text/html; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.ico':'image/x-icon','.jpeg':'image/jpeg','.woff2':'font/woff2','.xml':'application/xml'};
const assets={},blobs=[],ids=new Map();
for(const file of fs.readdirSync('site',{recursive:true}).sort()){
 if(/^(\.github\/|\.gitignore|functions\/|_headers|vercel\.json|\.well-known\/|\.nojekyll)/.test(file))continue;
 const name=path.join('site',file);
 if(!fs.statSync(name).isFile())continue;
 const data=fs.readFileSync(name).toString('base64');
 if(!ids.has(data)){ids.set(data,blobs.length);blobs.push(data)}
 assets['/'+file]=[ids.get(data),formats[path.extname(file)]||'text/plain; charset=utf-8']
}
let bundle='const assets='+JSON.stringify(assets)+',blobs='+JSON.stringify(blobs)+';\nconst router={};\n';
for(const name of fs.readdirSync('site/functions/api')){
 if(!name.endsWith('.js'))continue;
 const code=read('site/functions/api/'+name).replace(/^export async function /gm,'async function ');
 bundle+='router["/api/'+name.slice(0,-3)+'"]=(()=>{\n'+code+'\nreturn {POST:onRequestPost,OPTIONS:typeof onRequestOptions==="function"?onRequestOptions:null};})();\n'
}
bundle+=read('worker.mjs');
fs.mkdirSync('dist/server',{recursive:true});fs.writeFileSync('dist/server/index.js',bundle);
fs.mkdirSync('dist/.openai',{recursive:true});fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
console.log(Object.keys(assets).length,'paths,',Object.keys(assets).filter(x=>x.endsWith('.html')).length,'HTML pages')
