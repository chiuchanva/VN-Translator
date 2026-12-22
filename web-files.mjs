import fs from 'node:fs';
const roots = ['LICENSE', 'README.md', 'ace-editor.html', 'aio', 'analytics.js', 'api', 'artemis', 'assets', 'docs', 'favicon.ico', 'game-text-editor', 'godot', 'index.html', 'kag', 'prenpy', 'prpgm', 'renpy', 'renpyc', 'robots.txt', 'rpgm', 'rpgmu', 'script.js', 'sitemap.xml', 'style.css', 'translation-common.js', 'unity'];
export function webFiles(){
 return roots.flatMap(root=>fs.statSync(root).isDirectory()?fs.readdirSync(root,{recursive:true}).map(file=>root+'/'+file).filter(file=>fs.statSync(file).isFile()):[root]).sort();
}
