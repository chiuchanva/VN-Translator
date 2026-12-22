import assert from 'node:assert/strict';
import fs from 'node:fs';
import worker from './dist/server/index.js';
import {extractDialogs as get,applyTranslations as put,ENGINES} from './site/aio/registry.js';
for(const [id,name,raw,original,vi,expected] of [
 ['unity','localization.csv','\ufeffKey,Id,English (en),Japanese (ja),Vietnamese (vi)\r\nBTN_FOO,12081111111111111111,"Hello, {0}!",こんにちは,\r\n','Hello, {0}!','Chào, {0}!','\ufeffKey,Id,English (en),Japanese (ja),Vietnamese (vi)\r\nBTN_FOO,12081111111111111111,"Chào, {0}!",こんにちは,\r\n'],
 ['unity','scene.prefab','m_Name: Button\nm_Text: <b>Start</b> # note\nm_Script: {fileID: 99}\n','<b>Start</b>','<b>Bắt đầu</b>','m_Name: Button\nm_Text: "<b>Bắt đầu</b>" # note\nm_Script: {fileID: 99}\n'],
 ['unity','game.asset','m_Id: 456\nm_Localized: "Continue"\n','Continue','Tiếp tục','m_Id: 456\nm_Localized: "Tiếp tục"\n'],
 ['unity','game.unity',"m_Text: 'Welcome!'\n",'Welcome!','Chào!',"m_Text: 'Chào!'\n"],
 ['unity','strings.json','{"key":"Main","m_Name":"Root","text":"Play","guid":"internal","jp":"ゲーム"}','Play','Chơi','{"key":"Main","m_Name":"Root","text":"Chơi","guid":"internal","jp":"ゲーム"}'],
 ['godot','message.tres','[resource]\ntext = "Hello %s!"\nscript = ExtResource("1")','Hello %s!','Xin chào %s!','[resource]\ntext = "Xin chào %s!"\nscript = ExtResource("1")'],
 ['godot','texts.tsv','keys\tja\tvi\nHELLO\tこんにちは\t\n','こんにちは','Xin chào','keys\tja\tvi\nHELLO\tこんにちは\tXin chào\n'],
 ['godot','menu.tscn','[node name="Button"]\r\ntext = "Go [name]!"\r\ntexture = "res://foo.png"\r\n','Go [name]!','Đi [name]!','[node name="Button"]\r\ntext = "Đi [name]!"\r\ntexture = "res://foo.png"\r\n'],
 ['godot','labels.po','msgid ""\nmsgstr ""\n"Language: vi\\n"\n\n#: path\nmsgid "Continue"\nmsgstr ""\n\nmsgid "Bird"\nmsgid_plural "Birds"\nmsgstr[0] ""\n','Continue','Tiếp tục','msgid ""\nmsgstr ""\n"Language: vi\\n"\n\n#: path\nmsgid "Continue"\nmsgstr "Tiếp tục"\n\nmsgid "Bird"\nmsgid_plural "Birds"\nmsgstr[0] ""\n'],
 ['godot','a.csv','keys,en,vi\nMENU,"Pick ""one""",\n','Pick "one"','Chọn "một"','keys,en,vi\nMENU,"Pick ""one""","Chọn ""một"""\n']
]){
 const rows=get(id,raw,name);assert.deepEqual(rows.map(d=>d.quote),[original],name);
 assert.equal(put(id,raw,rows),raw);
 const d=rows[0];
 assert.equal(ENGINES[id].unmaskTagsInText(d.maskedQuote,d.placeholderMap),original)
 d.translated=vi;assert.equal(put(id,raw,rows),expected,name)
 if(Object.keys(d.placeholderMap).length){d.translated='Thiếu mã';assert.throws(()=>put(id,raw,rows))}
 console.log('pass',name)
}
let pages=0;
for(const path of fs.readdirSync('site',{recursive:true}).filter(f=>f!=='vercel.json'&&/\.(?:html|css|js|png|jpeg|woff2|ico|json)$/i.test(f)&&!f.startsWith('functions/'))){
 const res=await worker.fetch(new Request('https://example.org/'+path.replace(/index\.html$/,'')));
 assert.equal(res.status,200,path);
 assert.ok(Buffer.from(await res.arrayBuffer()).equals(fs.readFileSync('site/'+path)),path);
 if(path.endsWith('.html'))pages++;
}
console.log('PASS static resources and '+pages+' pages')
for(const name of ['deepseek-proxy','deepl-trans','index-translate-proxy','lingva-proxy']){
 const r=await worker.fetch(new Request('https://example.org/api/'+name,{method:'POST',body:'{}'}));assert.equal(r.status,400,name)
}
console.log('PASS invalid request handling for 4 API routes')
for(const engine of ['unity','godot']){
 const legacy=await worker.fetch(new Request('https://example.org/aio/?engine='+engine+'&test=1'));
 assert.equal(legacy.status,302);
 assert.equal(new URL(legacy.headers.get('location')).pathname,'/'+engine+'/');
 assert.equal(new URL(legacy.headers.get('location')).search,'?test=1');
 const legacyPro=await worker.fetch(new Request('https://example.org/aio/pro.html?engine='+engine));
 assert.equal(legacyPro.status,302);
 const response=await worker.fetch(new Request('https://example.org/'+engine+'/'));
 assert.equal(response.status,200);
 const page=await response.text();
 assert.ok(page.includes('data-engine="'+engine+'"'));
 assert.ok(/src="\.\/app\.js(?:\?[^"]+)?"/.test(page));
 assert.ok(fs.existsSync('site/'+engine+'/engine.js'));
 assert.ok(fs.existsSync('site/'+engine+'/parsers'));
 assert.match(page,/prenpy\/prenpy\.css/);
 assert.match(page,/id="statFiles"[\s\S]*id="fileList"[\s\S]*id="engineSelect"/);
 assert.match(page,/<dialog id="localizationHelp"/);
}
const home=fs.readFileSync('site/index.html','utf8');
assert.match(home,/href="unity\/"/);
assert.match(home,/href="godot\/"/);
assert.match(fs.readFileSync('site/aio/app.js','utf8'),/document\.documentElement\.dataset\.engine/);
assert.match(fs.readFileSync('site/aio/app.js','utf8'),/\?'vn-'\+requestedEngine:'default'/);
console.log('PASS dedicated routes, legacy redirects, shared project keys and Pro layouts');
if(process.env.UNITY_TEST_ZIP){
 const {unityFromZip}=await import('./site/aio/unity-zip.js');
 const {bytes,path}=await unityFromZip(await fs.openAsBlob(process.env.UNITY_TEST_ZIP));
 const rows=get('unity',bytes,path);
 assert.ok(rows.length>0);
 assert.deepEqual(put('unity',bytes,rows),bytes);
 for(const r of rows)r.translated='Thử tiếng Việt '+r.quote;
 const edited=put('unity',bytes,rows);
 assert.deepEqual(get('unity',edited,path).map(d=>d.quote), rows.map(d=>d.translated));
 const protectedRow=rows.find(d=>Object.keys(d.placeholderMap).length);
 if(protectedRow){
  protectedRow.translated='Thiếu mã';
  assert.throws(()=>put('unity',bytes,rows));
 }
 console.log('PASS binary Unity round trip',rows.length);
}

// Synthetic Unity v22/v23 fixtures; verifies binary parser and ZIP extraction
// without downloading or executing any game.
{
 const {unityFromZip}=await import('./site/unity/unity-zip.js');
 const {buildZip}=await import('./site/aio/zip.js');
 const {assetRows,inspectUnityAssets}=await import('./site/unity/parsers/unity-assets.js');
 const enc=new TextEncoder();
 const uint32=(n)=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b};
 const field=(s)=>{const bytes=Buffer.from(enc.encode(s));return Buffer.concat([uint32(bytes.length),bytes,Buffer.alloc((4-bytes.length%4)%4)])};
 const obj=Buffer.concat([Buffer.alloc(28),field('Lang'),uint32(2),field('en'),uint32(1),field('MENU_PLAY'),field('Hello {0}!'),field('ja'),uint32(1),field('MENU_PLAY'),field('こんにちは')]);
 for(const format of [22,23]){
 const base=160,header=Buffer.alloc(base);
 header.writeUInt32BE(format,8);header.writeUInt32BE(base-48,20);header.writeBigUInt64BE(BigInt(base+obj.length),24);header.writeBigUInt64BE(BigInt(base),32);
 const version=Buffer.from((format===22?'2022.3.0f1':'6000.6.4f1')+'\0');version.copy(header,48);
 let p=48+version.length+4;header[p++]=0;
 header.writeUInt32LE(1,p);p+=4;header.writeInt32LE(114,p);p+=39;header.writeUInt32LE(1,p);p=Math.ceil((p+4)/4)*4;
 header.writeBigUInt64LE(1n,p);header.writeBigUInt64LE(0n,p+8);header.writeUInt32LE(obj.length,p+16);header.writeUInt32LE(0,p+20);
 const source=new Uint8Array(Buffer.concat([header,obj]));
 const zip=buildZip([{name:'Example_Data/resources.assets',data:source},{name:'README.txt',data:'not an asset'}]);
 const {bytes,path}=await unityFromZip(new Blob([zip]));
 assert.equal(path,'Example_Data/resources.assets');assert.deepEqual(bytes,source);
 assert.equal(inspectUnityAssets(bytes).version,format);
 assert.equal(inspectUnityAssets(bytes).supportedTables,2);
 const rows=get('unity',bytes,path);assert.deepEqual(rows.map(r=>r.quote),['Hello {0}!']);
 assert.deepEqual(put('unity',bytes,rows),bytes);
 rows[0].translated='Xin chào {0}!';
 const output=put('unity',bytes,rows);
 assert.deepEqual(assetRows(output).map(r=>r.s),['Xin chào {0}!']);
 assert.equal(inspectUnityAssets(output).version,format);
 assert.ok(Buffer.from(output).includes(Buffer.from('こんにちは')));
 assert.ok(Buffer.from(output).includes(Buffer.from('MENU_PLAY')));
 rows[0].translated='Xin chào!';assert.throws(()=>put('unity',bytes,rows));
 console.log('PASS synthetic Unity v'+format+' binary / ZIP round trip and placeholder protection');
 }
}

// Import graph paths, shared CSS and HTML controls are stable for both engines.
for(const id of ['unity','godot']){
 const html=fs.readFileSync('site/'+id+'/index.html','utf8');
 const original=fs.readFileSync('site/aio/pro.html','utf8');
 const controls=page=>[...page.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]).sort();
 assert.deepEqual(controls(html).filter(x=>!['btnExportXUnity','unitySourceLanguage'].includes(x)),controls(original),id);
 for(const m of html.matchAll(/(?:src|href)="([^"]+)"/g)){
  if(!m[1].startsWith('.')&&!m[1].startsWith('/'))continue;
  const target=new URL(m[1],'https://example.org/'+id+'/');
  const res=await worker.fetch(new Request(target));assert.equal(res.status,200,target.pathname);
 }
 assert.match(fs.readFileSync('site/'+id+'/style.css','utf8'),/\.\.\/aio\/pro\.css/);
}
console.log('PASS shared UI controls and local page resources');
const unityStyle=fs.readFileSync('site/unity/style.css','utf8');
assert.match(unityStyle,/@media \(max-width: 768px\), \(pointer: coarse\)\s*\{[\s\S]*?\.grid \.cell-src \.srcText/);
assert.match(unityStyle,/-webkit-line-clamp: unset;[\s\S]*?max-height: 64px;[\s\S]*?overflow-y: auto;/);
assert.doesNotMatch(fs.readFileSync('site/godot/style.css','utf8'),/max-height: 64px/);
console.log('PASS Unity mobile Source scrolling scoped to phone layouts');
assert.match(unityStyle,/body\{display:flex;flex-direction:column;height:100dvh/);
assert.match(unityStyle,/grid-template-rows:minmax\(0,3fr\) minmax\(0,2fr\)/);
assert.match(unityStyle,/\.statusbar\{flex:0 0 auto/);
assert.match(fs.readFileSync('site/unity/index.html','utf8'),/class="statusbar" role="status" aria-live="polite"/);
assert.match(unityStyle,/body:not\(\.unity-has-project\):not\(\.unity-import-feedback\) \.main\{display:none/);
assert.match(fs.readFileSync('site/aio/app.js','utf8'),/classList.toggle\('unity-has-project',!!state.activePath\)/);
console.log('PASS Unity mobile viewport and visible status footer');

// Localization folders from Windows ZIP / APK. Literal quote marks and exact
// separators must not be interpreted as RFC CSV; non-target languages ignored.
{
 const {unityFilesFromArchive}=await import('./site/unity/unity-zip.js');
 const {buildZip}=await import('./site/aio/zip.js');
 const {chooseUnityLocalizationPaths}=await import('./site/unity/localization-paths.js');
 const path='Demo_Data/StreamingAssets/Localization/english/ui.csv';
 const text='\ufeffui_start;Play\r\nui_hint;"Hello", then wait!\r\nui_extra;Auto-advance\nui_welcome;Welcome, {0}!\r\nui_code;{0}/{1}\r\n';
 const game=buildZip([{name:path,data:text},{name:'Demo_Data/StreamingAssets/Localization/japanese/ui.csv',data:'ui_start;開始\r\n'},{name:'Demo_Data/StreamingAssets/Localization/english/meta.txt',data:'do not edit'},{name:'Demo_Data/resources.assets',data:'unused'},{name:'Demo.exe',data:'not read'}]);
 const progress=[];const files=await unityFilesFromArchive(new Blob([game]),async msg=>progress.push(msg));
 assert.match(progress[0],/APK\/ZIP/);assert.ok(progress.some(p=>p.includes('tệp văn bản')));assert.ok(progress.some(p=>p.includes('assets')));
 assert.equal(files.length,1);assert.equal(files[0].path,path);
 const raw=new TextDecoder('utf-8',{ignoreBOM:true}).decode(files[0].bytes);assert.equal(raw,text);
 const rows=get('unity',raw,path);
 assert.deepEqual(rows.map(r=>r.quote),['Play','"Hello", then wait!','Auto-advance','Welcome, {0}!']);
 assert.equal(put('unity',raw,rows),raw);
 rows[0].translated='Chơi';rows[1].translated='"Xin chào", rồi chờ!';rows[2].translated='Tự chuyển';rows[3].translated='Chào mừng, {0}!';
 assert.equal(put('unity',raw,rows),'\ufeffui_start;Chơi\r\nui_hint;"Xin chào", rồi chờ!\r\nui_extra;Tự chuyển\nui_welcome;Chào mừng, {0}!\r\nui_code;{0}/{1}\r\n');
 rows[0].translated='Chơi; tiếp';assert.throws(()=>put('unity',raw,rows));rows[0].translated='Chơi\ntiếp';assert.throws(()=>put('unity',raw,rows));rows[0].translated='Chơi';
 rows[3].translated='Chào mừng!';assert.throws(()=>put('unity',raw,rows));
 const apkPath='assets/Localization/english/ui.csv';
 const apk=buildZip([{name:apkPath,data:text},{name:'assets/Localization/french/ui.csv',data:'ui_start;Jouer'},{name:'AndroidManifest.xml',data:'not read'}]);
 const selected=await unityFilesFromArchive(new Blob([apk]));assert.equal(selected[0].path,apkPath);
 assert.deepEqual(chooseUnityLocalizationPaths(['english/ui.csv','japanese/ui.csv'],{bareLocale:true}),['english/ui.csv']);
 assert.deepEqual(chooseUnityLocalizationPaths(['assets/Localization/japanese/ui.csv']),['assets/Localization/japanese/ui.csv']);
 assert.throws(()=>chooseUnityLocalizationPaths(['a/Localization/english/ui.csv','b/Localization/english/ui.csv']));
 const standalone=get('unity','menu_play;Play\nmenu_quit;Quit\n','ui.csv');
 assert.equal(standalone.length,2);assert.equal(standalone[0].quote,'Play');
 console.log('PASS localization-only ZIP/APK + headerless key;value; code/quotes/BOM/newlines protected');
}
if(process.env.UNITY_LOCALIZATION_TEST_ZIP){
 const {unityFilesFromArchive}=await import('./site/unity/unity-zip.js');
 const entries=await unityFilesFromArchive(await fs.openAsBlob(process.env.UNITY_LOCALIZATION_TEST_ZIP));
 let total=0,rowsTotal=0,checked=0;
 for(const entry of entries){
  const raw=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(entry.bytes);
  const rows=get('unity',raw,entry.path);
  assert.equal(put('unity',raw,rows),raw);
  const lines=raw.split(/\r\n|\r|\n/).filter(Boolean);
  const keys=lines.map(s=>s.slice(0,s.indexOf(';')));
  assert.equal(new Set(keys).size,keys.length);assert.ok(rows.every(d=>keys.includes(d.location.key)));
  // Use only benign UI fixture strings for modified-output testing.
  if(entry.path.endsWith('/ui.csv')){
   const benign=rows.find(d=>d.quote==='Continue'&&d.location.key==='ui_continueGame');
   if(benign){
    benign.translated='Tiếp tục';
    const out=put('unity',raw,rows);
    const newLines=out.split(/\r\n|\r|\n/).filter(Boolean);
    assert.equal(newLines.length,lines.length);
    assert.deepEqual(newLines.map(s=>s.slice(0,s.indexOf(';'))),keys);
    const idx=keys.indexOf(benign.location.key);
    assert.equal(newLines[idx],'ui_continueGame;Tiếp tục');
    newLines[idx]=lines[idx];assert.deepEqual(newLines,lines);
    assert.deepEqual(out.match(/\r\n|\r|\n/g),raw.match(/\r\n|\r|\n/g));checked++;
   }
  }
  total+=rows.length;rowsTotal+=lines.length;
  console.log('PASS source localization file',entry.path.split('/').at(-1),rows.length,'of',lines.length,'rows');
 }
 assert.ok(checked>=1);
 console.log('PASS real ZIP',entries.length,'files,',total,'translatable rows /',rowsTotal,'total, untouched keys and languages');
}

// Optional real player resources.assets without localization dialogue.
// The diagnostic path must distinguish valid file / no supported content from a broken header.
if(process.env.UNITY_ASSET_V23_TEST){
 const {inspectUnityAssets,assetRows}=await import('./site/unity/parsers/unity-assets.js');
 const b=new Uint8Array(fs.readFileSync(process.env.UNITY_ASSET_V23_TEST));
 const info=inspectUnityAssets(b);
 assert.equal(info.version,23);assert.equal(info.objectCount,1027);
 assert.equal(info.textAssets,4);assert.equal(info.supportedTables,0);
 assert.deepEqual(assetRows(b),[]);
 assert.deepEqual(get('unity',b,'resources.assets'),[]);
 assert.deepEqual(put('unity',b,[]),b);
 console.log('PASS real v23 file inspection:',info.objectCount,'objects, no supported dialogue tables, exact original bytes');
}

// Keep implementation-version details out of the user interface.
assert.doesNotMatch(fs.readFileSync('site/aio/app.js','utf8'),/SerializedFile v|info\.unityVersion|info\.objectCount/);
assert.match(fs.readFileSync('site/aio/app.js','utf8'),/Không tìm thấy văn bản cần dịch\. Hãy mở ZIP\/APK game hoặc thư mục Localization\/english\./);
assert.doesNotMatch(fs.readFileSync('site/unity/parsers/unity-assets.js','utf8'),/throw Error\([^\n]*v23/);
console.log('PASS short user-facing diagnostic; binary support unchanged');

// Synthetic UnityFS scenario bundle with English and Japanese TextAssets.
{
 const {readUnityFS,buildUnityFS}=await import('./site/unity/parsers/unityfs.js');
 const {unityFilesFromArchive}=await import('./site/unity/unity-zip.js');
 const {buildZip}=await import('./site/aio/zip.js');
 const {readUnityManifest,updateUnityManifest}=await import('./site/unity/unity-manifest.js');
 const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b};
 const i64=n=>{const b=Buffer.alloc(8);b.writeBigInt64LE(BigInt(n));return b};
 const str=s=>{const b=Buffer.from(s);return Buffer.concat([u32(b.length),b,Buffer.alloc((4-b.length%4)%4)])};
 const english='@chaptertitle Chapter 1\r\n@voice file=voice_001\r\n【Alice】\r\n「Hello, {0}!」\r\n@select labels=route1|route2 values=「Continue」|「Exit」\r\nThis is a test.\n#route1\n';
 const japanese='@chaptertitle 第1章\r\n【アリス】\r\n「こんにちは」\r\n';
 const container=Buffer.concat([str('t001.bin'),u32(0),u32(2),str('assets/txt/sc_en/0.txt'),u32(0),u32(1),u32(0),i64(1),str('assets/txt/sc_jp/0.txt'),u32(0),u32(1),u32(0),i64(2)]);
 const bodies=[Buffer.concat([str('0'),str(english)]),Buffer.concat([str('0'),str(japanese)]),container];
 const base=256,header=Buffer.alloc(base);let p=20;
 const ver=Buffer.from('2019.4.8f1\0');ver.copy(header,p);p+=ver.length+4;header[p++]=0;
 header.writeUInt32LE(2,p);p+=4;header.writeInt32LE(49,p);p+=23;header.writeInt32LE(142,p);p+=23;header.writeUInt32LE(3,p);p+=4;
 let offset=0;
 for(let i=0;i<3;i++){p=Math.ceil(p/4)*4;header.writeBigInt64LE(BigInt(i+1),p);header.writeUInt32LE(offset,p+8);header.writeUInt32LE(bodies[i].length,p+12);header.writeUInt32LE(i===2?1:0,p+16);p+=20;offset+=bodies[i].length;}
 header.writeUInt32BE(base-20,0);header.writeUInt32BE(base+offset,4);header.writeUInt32BE(21,8);header.writeUInt32BE(base,12);
 const data=new Uint8Array(Buffer.concat([header,...bodies]));
 const bundle=buildUnityFS({format:6,packer:'5.x.x',revision:'2019.4.8f1',nodes:[{off:0,len:data.length,flags:4,name:'CAB-fixture'}],data},new Map());
 assert.deepEqual(readUnityFS(bundle).data,data);
 const rows=get('unity',bundle,'t001.bin');
 assert.deepEqual(rows.map(r=>r.quote),['Chapter 1','Hello, {0}!','Continue','Exit','This is a test.']);
 assert.ok(rows.every(r=>r.location.path==='assets/txt/sc_en/0.txt'));
 assert.deepEqual(put('unity',bundle,rows),bundle);
 rows[0].translated='Chương 1';rows[1].translated='Xin chào, {0}!';rows[2].translated='Tiếp tục';
 const patched=put('unity',bundle,rows);const decoded=readUnityFS(patched).data,raw=Buffer.from(decoded);
 assert.ok(raw.includes(Buffer.from(japanese)));assert.ok(raw.includes(Buffer.from('@voice file=voice_001')));
 assert.ok(raw.includes(Buffer.from('【Alice】')));assert.ok(raw.includes(Buffer.from('@select labels=route1|route2 values=「Tiếp tục」|「Exit」')));
 assert.ok(raw.includes(Buffer.from('「Xin chào, {0}!」')));
 const {bundleRows}=await import('./site/unity/parsers/bundle-textassets.js');assert.deepEqual(bundleRows(patched).map(r=>r.s),['Chương 1','Xin chào, {0}!','Tiếp tục','Exit','This is a test.']);assert.deepEqual(get('unity',patched,'t001.bin').map(r=>r.quote),['Exit','This is a test.']);
 rows[2].translated='bad|command';assert.throws(()=>put('unity',bundle,rows));rows[2].translated='Tiếp tục';
 rows[1].translated='Xin chào!';assert.throws(()=>put('unity',bundle,rows));
 const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
 const manifest={version:'fixture',files:[{path:'patch/t001.bin',size:bundle.length,sha256:await sha(bundle)},{path:'other',size:1,sha256:'0'.repeat(64)}],bytes:bundle.length+1,scaledSprites:[]};
 const manifestRaw=JSON.stringify(manifest),apk=buildZip([{name:'assets/patch/t001.bin',data:bundle},{name:'assets/content-manifest.json',data:manifestRaw},{name:'assets/large-video.mp4',data:'not a script'}]);
 const extracted=await unityFilesFromArchive(new Blob([apk]));
 const addressablePaths=['Game_Data/StreamingAssets/aa/StandaloneWindows64/55abcdef112233445566778899aabbcc.bundle','assets/aa/Android/0123456789abcdef0123456789abcdef','assets/aa/Android/unknown.ab'];
 for(const path of addressablePaths){const archive=buildZip([{name:path,data:bundle},{name:'assets/aa/Android/french/dialogue.bundle',data:bundle},{name:'assets/aa/Android/fake.bundle',data:'not UnityFS'}]);const data=await unityFilesFromArchive(new Blob([archive]));assert.deepEqual(data.map(x=>x.path),[path]);assert.deepEqual(get('unity',data[0].bytes,path).map(r=>r.quote),['Chapter 1','Hello, {0}!','Continue','Exit','This is a test.']);}
 assert.equal(get('unity',bundle,'assets/aa/Android/zh-Hans/dialogue.bundle').length,0);
 console.log('PASS automatic hashed Addressables, extensionless bundles and foreign locale exclusion');

 assert.deepEqual(extracted.map(f=>f.kind),['bundle','manifest']);
 const updated=await updateUnityManifest(readUnityManifest(extracted[1].path,manifestRaw),[{path:extracted[0].path,original:bundle,output:patched}]);
 const newManifest=JSON.parse(new TextDecoder().decode(updated.data));assert.equal(newManifest.bytes,patched.length+1);assert.equal(newManifest.files[0].sha256,await sha(patched));assert.deepEqual(newManifest.files[1],manifest.files[1]);
 if(process.env.UNITY_BUNDLE_FIXTURE_OUT)fs.writeFileSync(process.env.UNITY_BUNDLE_FIXTURE_OUT,apk);
 console.log('PASS synthetic UnityFS TextAssets, scenario commands and manifest round trip');
 // Known StringTable path, exact locale and entries plus managed-reference tail;
 // asset table, foreign table and ID-like values must not enter the editor.
 const stable=(locale,values)=>Buffer.concat([Buffer.alloc(12),u32(1),u32(1),i64(77),str('Menu_'+locale),str(locale),u32(2),i64(88),u32(0),u32(values.length),...values.map((v,i)=>Buffer.concat([i64(100+i),str(v),u32(0)])),u32(2),u32(0)]);
 const sbodies=[stable('en',['Hello there','quest_internal_id','Continue {0}','E-Bookstore','N-nothing','Preparations (2)','Um...','Requirements Met','scene-load','Wait(10)','save_game','config.json','Player2899','こんにちは','Xin chào bạn']),stable('ja',['こんにちは']),stable('en',['Not a text table'])];
 const spaths=['assets/localization/Tables_String/Menu_en.asset','assets/localization/Tables_String/Menu_ja.asset','assets/localization/Tables_Asset/Icon_en.asset'];
 sbodies.push(Buffer.concat([str('localization.bundle'),u32(0),u32(3),...spaths.map((p,i)=>Buffer.concat([str(p),u32(0),u32(1),u32(0),i64(i+1)]))]));
 const sh=Buffer.alloc(512);let q=20;const sv=Buffer.from('2022.3.1f1\0');sv.copy(sh,q);q+=sv.length+4;sh[q++]=0;sh.writeUInt32LE(2,q);q+=4;sh.writeInt32LE(114,q);q+=39;sh.writeInt32LE(142,q);q+=23;sh.writeUInt32LE(4,q);q+=4;let so=0;
 for(let i=0;i<sbodies.length;i++){q=Math.ceil(q/4)*4;sh.writeBigInt64LE(BigInt(i+1),q);sh.writeUInt32LE(so,q+8);sh.writeUInt32LE(sbodies[i].length,q+12);sh.writeUInt32LE(i===3?1:0,q+16);q+=20;so+=sbodies[i].length;}
 sh.writeUInt32BE(492,0);sh.writeUInt32BE(512+so,4);sh.writeUInt32BE(21,8);sh.writeUInt32BE(512,12);const sd=new Uint8Array(Buffer.concat([sh,...sbodies]));
 const stb=buildUnityFS({format:6,packer:'5.x.x',revision:'2022.3.1f1',nodes:[{off:0,len:sd.length,flags:4,name:'CAB-stringtable'}],data:sd},new Map());
 // A single non-English/Japanese StringTable is now an Auto source.
 {
  const ru=stable('ru',['Начать игру','internal_id']),cont=Buffer.concat([str('localization.bundle'),u32(0),u32(1),str('assets/localization/Tables_String/Menu_ru.asset'),u32(0),u32(1),u32(0),i64(1)]);
  const hdr=Buffer.alloc(512);let x=20;sv.copy(hdr,x);x+=sv.length+4;hdr[x++]=0;hdr.writeUInt32LE(2,x);x+=4;hdr.writeInt32LE(114,x);x+=39;hdr.writeInt32LE(142,x);x+=23;hdr.writeUInt32LE(2,x);x+=4;
  let off=0;[ru,cont].forEach((b,i)=>{x=Math.ceil(x/4)*4;hdr.writeBigInt64LE(BigInt(i+1),x);hdr.writeUInt32LE(off,x+8);hdr.writeUInt32LE(b.length,x+12);hdr.writeUInt32LE(i,x+16);x+=20;off+=b.length});
  hdr.writeUInt32BE(492,0);hdr.writeUInt32BE(512+off,4);hdr.writeUInt32BE(21,8);hdr.writeUInt32BE(512,12);
  const d=new Uint8Array(Buffer.concat([hdr,ru,cont])),bundleRu=buildUnityFS({format:6,packer:'5.x.x',revision:'2022.3.1f1',nodes:[{off:0,len:d.length,flags:4,name:'CAB-ru'}],data:d},new Map());
  const path='assets/aa/localization-string-table-ru.bundle',rows=get('unity',bundleRu,path);assert.deepEqual(rows.map(r=>[r.quote,r.location.lang]),[['Начать игру','ru']]);rows[0].translated='Bắt đầu';const patched=put('unity',bundleRu,rows);const read=Buffer.from(readUnityFS(patched).data);assert.ok(read.includes(Buffer.from('Bắt đầu'))&&read.includes(Buffer.from('internal_id')));
  const files=await unityFilesFromArchive(new Blob([buildZip([{name:path,data:bundleRu}])]));assert.equal(files[0].lang,'ru');
  const both=await unityFilesFromArchive(new Blob([buildZip([{name:path,data:bundleRu},{name:'assets/aa/english.bundle',data:stb}])]));assert.ok(both.every(f=>f.lang==='en'));
  console.log('PASS Auto single Russian binary StringTable; internal ID preserved, archive English wins');
 }

 const hashCode='0123456789abcdef0123456789abcdef',bundleName='localization_'+hashCode+'.bundle',bundlePath='assets/aa/Android/'+bundleName;
 const sr=get('unity',stb,bundlePath);assert.deepEqual(sr.map(r=>r.quote),['Hello there','Continue {0}','E-Bookstore','N-nothing','Preparations (2)','Um...','Requirements Met']);assert.equal(ENGINES.unity.core.invalid(sr[2],'Hiệu sách điện tử'),false);sr[0].translated='Xin chào bạn';const stp=put('unity',stb,sr);
 const rewritten=Buffer.from(readUnityFS(stp).data);assert.ok(rewritten.includes(Buffer.from('Xin chào bạn')));assert.ok(rewritten.includes(sbodies[1]));assert.ok(rewritten.includes(sbodies[2]));
 sr[1].translated='Tiếp tục';assert.throws(()=>put('unity',stb,sr));
 const {crc32}=await import('./site/aio/zip.js');const {updateAddressablesCatalog}=await import('./site/unity/addressables-catalog.js');
 const cat=Buffer.alloc(512);cat.writeUInt32LE(0x0de38942,0);cat.writeUInt32LE(2,4);const nn=Buffer.from(bundleName);cat.writeUInt32LE(nn.length,60);nn.copy(cat,64);Buffer.from(hashCode,'hex').copy(cat,192);cat.writeUInt32LE(32,216);Buffer.from('fedcba9876543210fedcba9876543210').copy(cat,220);cat.writeUInt32LE(192,260);cat.writeUInt32LE(220,264);cat.writeUInt32LE(crc32(readUnityFS(stb).data),268);cat.writeUInt32LE(stb.length,272);
 const cu=updateAddressablesCatalog({path:'assets/aa/catalog.bin',bytes:cat},[{path:bundlePath,original:stb,output:stp}]);assert.equal(Buffer.from(cu.data).readUInt32LE(268),crc32(readUnityFS(stp).data));assert.equal(Buffer.from(cu.data).readUInt32LE(272),stp.length);
 const cx=cat.slice();cx.writeUInt32LE(123,268);assert.throws(()=>updateAddressablesCatalog({path:'assets/aa/catalog.bin',bytes:cx},[{path:bundlePath,original:stb,output:stp}]));
 const ar=await unityFilesFromArchive(new Blob([buildZip([{name:bundlePath,data:stb},{name:'assets/aa/catalog.bin',data:cat}])]));assert.deepEqual(ar.map(x=>x.kind),['bundle','addressablesCatalog']);assert.match(ar.scanReport,/Quét 1\/1/);
 // The range scanner must find the same safe rows without reading media,
 // and the archive must scan candidates beyond the former 128-bundle cap.
 const {scanBundleTextRows,bundleRows:normalBundleRows}=await import('./site/unity/parsers/bundle-textassets.js');
 const mediaSize=4*1024*1024,rangeData=new Uint8Array(sd.length+mediaSize);rangeData.set(sd);
 const rangeBundle=buildUnityFS({format:6,packer:'5.x.x',revision:'2022.3.1f1',nodes:[{off:0,len:sd.length,flags:4,name:'CAB-stringtable'},{off:sd.length,len:mediaSize,flags:0,name:'CAB-stringtable.resS'}],data:rangeData},new Map());
 let requested=0;const rangeBlob=new Blob([rangeBundle]),tracked={size:rangeBlob.size,slice(a,b){requested+=b-a;return rangeBlob.slice(a,b)}};
 const scannedRange=await scanBundleTextRows(tracked);
 assert.deepEqual(scannedRange.rows.map(r=>r.s),normalBundleRows(stb).map(r=>r.s));assert.equal(scannedRange.nodesRead,1);assert.equal(scannedRange.nodesUnread,0);assert.ok(requested<rangeBlob.size/4);
 const allBundles=Array.from({length:130},(_,i)=>({name:'assets/aa/test'+i+'.bundle',data:stb}));
 const allScanned=await unityFilesFromArchive(new Blob([buildZip(allBundles)]));assert.equal(allScanned.length,130);assert.match(allScanned.scanReport,/Quét 130\/130/);
 console.log('PASS range-based metadata scan ignores media and scans past 128 bundle candidates');
 console.log('PASS binary Unity Localization StringTable, English values only, IDs and other tables preserved, Addressables CRC update');
 {
 // AnyLang-style proof: a real StringTable MonoScript may live in a
 // differently named asset; the serialized locale is authoritative.
 const ms=(cls,space,asm)=>Buffer.concat([str(cls),Buffer.alloc(20),str(cls),str(space),str(asm)]);
 const tbl=(lang,values,script)=>{const b=stable(lang,values);b.writeInt32LE(0,16);b.writeBigInt64LE(BigInt(script),20);return b};
 const bodies=[ms('StringTable','UnityEngine.Localization.Tables','Unity.Localization.dll'),ms('FakeTable','Game.Runtime','Assembly-CSharp.dll'),tbl('en',['Welcome to the inn'],10),tbl('ja',['こんにちは'],10),tbl('en',['This is internal and not game text'],11)];
 const props=[{id:10,type:115},{id:11,type:115},{id:12,type:114},{id:13,type:114},{id:14,type:114}];
 bodies.push(Buffer.concat([str('arbitrary.bundle'),u32(0),u32(1),str('assets/Tables_String/Fake_en.asset'),u32(0),u32(1),u32(0),i64(14)]));props.push({id:15,type:142});
 const hh=Buffer.alloc(512);let hp=20;const version=Buffer.from('2022.3.1f1\0');version.copy(hh,hp);hp+=version.length+4;hh[hp++]=0;const tt=[115,114,142];hh.writeUInt32LE(tt.length,hp);hp+=4;for(const t of tt){hh.writeInt32LE(t,hp);hp+=23+(t===114?16:0)}
 hh.writeUInt32LE(props.length,hp);hp+=4;let off=0;for(let i=0;i<props.length;i++){hp=Math.ceil(hp/4)*4;hh.writeBigInt64LE(BigInt(props[i].id),hp);hh.writeUInt32LE(off,hp+8);hh.writeUInt32LE(bodies[i].length,hp+12);hh.writeUInt32LE(tt.indexOf(props[i].type),hp+16);hp+=20;off+=bodies[i].length}
 hh.writeUInt32BE(492,0);hh.writeUInt32BE(512+off,4);hh.writeUInt32BE(21,8);hh.writeUInt32BE(512,12);const data2=new Uint8Array(Buffer.concat([hh,...bodies]));
 const classBundle=buildUnityFS({format:6,packer:'5.x.x',revision:'2022.3.1f1',nodes:[{off:0,len:data2.length,flags:4,name:'CAB-arbitrary'}],data:data2},new Map());
 const typed=get('unity',classBundle,'01234567.bundle');assert.deepEqual(typed.map(r=>r.quote),['Welcome to the inn']);
 const typedScan=await scanBundleTextRows(new Blob([classBundle]));assert.deepEqual(typedScan.rows.map(x=>x.s),['Welcome to the inn']);
 const stand=get('unity',data2,'sharedassets0.assets');assert.deepEqual(stand.map(r=>r.quote),['Welcome to the inn']);
 typed[0].translated='Chào mừng đến nhà trọ';const patchedTyped=put('unity',classBundle,typed);const b2=Buffer.from(readUnityFS(patchedTyped).data);assert.ok(b2.includes(Buffer.from('Chào mừng đến nhà trọ')));assert.ok(b2.includes(bodies[3]));assert.ok(b2.includes(bodies[4]));
 console.log('PASS MonoScript-confirmed StringTable from arbitrary asset names; foreign and fake tables unchanged');
 // An embedded TypeTree can attest the same fields even without a script
 // bundle or a localized container path. The test includes common string IDs.
 {
 const nodes=[['StringTable','Base',0],['LocaleIdentifier','m_LocaleId',1],['string','m_Code',2],['PPtr<$SharedTableData>','m_SharedData',1],['vector','m_TableData',1],['Array','Array',2],['int','size',3],['TableEntry','data',3],['SInt64','m_Id',4],['string','m_Localized',4]];
 const common={'Array':49,'data':106,'SInt64':814,'string':840},map=new Map(),parts=[];let sp=0;
 const at=t=>{if(common[t]!=null)return (0x80000000+common[t])>>>0;if(!map.has(t)){map.set(t,sp);const b=Buffer.from(t+'\0');parts.push(b);sp+=b.length;}return map.get(t)};
 const tree=Buffer.alloc(nodes.length*32);for(let i=0;i<nodes.length;i++){const [type,name,depth]=nodes[i],p=i*32;tree[p+2]=depth;tree.writeUInt32LE(at(type),p+4);tree.writeUInt32LE(at(name),p+8)}
 const strings=Buffer.concat(parts),base=1024,header=Buffer.alloc(base);let q=48;
 const uv=Buffer.from('2022.3.1f1\0');uv.copy(header,q);q+=uv.length+4;header[q++]=1;header.writeUInt32LE(1,q);q+=4;header.writeInt32LE(114,q);q+=39;header.writeUInt32LE(nodes.length,q);header.writeUInt32LE(strings.length,q+4);q+=8;tree.copy(header,q);q+=tree.length;strings.copy(header,q);q+=strings.length;header.writeUInt32LE(0,q);q+=4;header.writeUInt32LE(1,q);q=Math.ceil((q+4)/4)*4;
 const body=stable('en',['A typed locale line.']);header.writeBigInt64LE(20n,q);header.writeBigUInt64LE(0n,q+8);header.writeUInt32LE(body.length,q+16);header.writeUInt32LE(0,q+20);header.writeUInt32BE(22,8);header.writeUInt32BE(base-48,20);header.writeBigUInt64BE(BigInt(base+body.length),24);header.writeBigUInt64BE(BigInt(base),32);
 const treeData=new Uint8Array(Buffer.concat([header,body]));
 const tr=get('unity',treeData,'sharedassets9.assets');assert.deepEqual(tr.map(d=>d.quote),['A typed locale line.']);tr[0].translated='Một dòng ngôn ngữ.';assert.ok(Buffer.from(put('unity',treeData,tr)).includes(Buffer.from('Một dòng ngôn ngữ.')));
 const wrong=treeData.slice();const textAt=Buffer.from(wrong).indexOf(Buffer.from('m_Localized\0'));wrong[textAt+2]=0x58;assert.equal(get('unity',wrong,'sharedassets9.assets').length,0);
 console.log('PASS embedded TypeTree proof with common strings; lookalike field rejected');
 }

 }


}
if(process.env.UNITY_BUNDLE_APK_TEST){
 const {unityFilesFromArchive}=await import('./site/unity/unity-zip.js');
 const {readUnityManifest,updateUnityManifest}=await import('./site/unity/unity-manifest.js');
 const files=await unityFilesFromArchive(await fs.openAsBlob(process.env.UNITY_BUNDLE_APK_TEST));
 const bundles=files.filter(f=>f.kind==='bundle'),manifest=files.find(f=>f.kind==='manifest');assert.equal(bundles.length,2);assert.ok(manifest);
 let count=0;const changes=[];
 for(const f of bundles){const rows=get('unity',f.bytes,f.path);
  assert.ok(rows.every(r=>/\/(?:sc_en|talks_en)\//.test(r.location.path)));assert.deepEqual(put('unity',f.bytes,rows),f.bytes);
  const title=rows.find(r=>r.location.kind==='title'&&/^Chapter \d+$/i.test(r.quote));assert.ok(title);
  title.translated='Chương '+title.quote.match(/\d+/)[0];
  const out=put('unity',f.bytes,rows);const reopened=get('unity',out,f.path);assert.equal(reopened.length,rows.length);
  assert.equal(reopened.find(r=>r.location.path===title.location.path&&r.location.kind==='title'&&r.location.start===title.location.start).quote,title.translated);
  changes.push({path:f.path,original:f.bytes,output:out});count+=rows.length;
  console.log('PASS real Unity bundle',f.path,rows.length,'rows');
 }
 const patched=await updateUnityManifest(readUnityManifest(manifest.path,new TextDecoder().decode(manifest.bytes)),changes);assert.ok(patched);
 console.log('PASS real APK selective import, safe bundle rewrite + manifest',count,'rows');
}

// English-only Naninovel fixture with a separate untouched Vietnamese resource.
{
 const {buildUnityFS}=await import('./site/unity/parsers/unityfs.js');
 const {readNaninovelProject,readLargeTextProject,parseNaninovelSource,rebuildNaninovelBlob,migrateNaninovelDialogs,rebaseNaninovelDialogs,openLargeBundle}=await import('./site/unity/parsers/naninovel-large.js');
 const {unityFilesFromArchive}=await import('./site/unity/unity-zip.js');
 const {buildZip}=await import('./site/aio/zip.js');
 const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b};
 const i64=n=>{const b=Buffer.alloc(8);b.writeBigInt64LE(BigInt(n));return b};
 const str=s=>{const b=Buffer.from(s);return Buffer.concat([u32(b.length),b,Buffer.alloc((4-b.length%4)%4)])};
 const mono=(text)=>Buffer.concat([Buffer.alloc(28),str('A_Test'),i64(1),str('PrintText'),str('Naninovel.Commands'),str('Elringus.Naninovel.Runtime'),Buffer.alloc(56),str('A_Test'),u32(12),u32(0),str(text),Buffer.alloc(16)]);
 const text=(language,label)=>Buffer.concat([str('DefaultUI'),str('; '+language+'\nbutton: '+label+'\n')]);
 function serialized(types,objects){
  const base=512,header=Buffer.alloc(base);let p=48;
  const v=Buffer.from('2021.1.9f1\0');v.copy(header,p);p+=v.length+4;header[p++]=0;
  header.writeUInt32LE(types.length,p);p+=4;for(const t of types){header.writeInt32LE(t,p);p+=23+(t===114?16:0)}
  header.writeUInt32LE(objects.length,p);p=Math.ceil((p+4)/4)*4;
  let offset=0;
  for(const obj of objects){header.writeBigInt64LE(BigInt(obj.id),p);header.writeBigUInt64LE(BigInt(offset),p+8);header.writeUInt32LE(obj.data.length,p+16);header.writeUInt32LE(types.indexOf(obj.kind),p+20);p+=24;offset+=obj.data.length}
  header.writeUInt32BE(22,8);header.writeUInt32BE(base-48,20);header.writeBigUInt64BE(BigInt(base+offset),24);header.writeBigUInt64BE(BigInt(base),32);
  return new Uint8Array(Buffer.concat([header,...objects.map(x=>x.data)]))
 }
 const rm=Buffer.concat([u32(4),str('naninovel/localization/en/scripts/a_test'),u32(4),i64(1),str('naninovel/localization/vi/scripts/a_test'),u32(4),i64(2),str('naninovel/localization/en/text/defaultui'),u32(4),i64(3),str('naninovel/localization/vi/text/defaultui'),u32(4),i64(4)]);
 const gm=serialized([147],[{id:1,kind:147,data:rm}]),res=serialized([114,49],[{id:1,kind:114,data:mono('Hello, {0}!')},{id:2,kind:114,data:mono('Xin chào, {0}!')},{id:3,kind:49,data:text('English','Continue')},{id:4,kind:49,data:text('Vietnamese','Continue')}]);
 const data=new Uint8Array(Buffer.concat([gm,res]));
 const b=buildUnityFS({format:7,packer:'5.x.x',revision:'2021.1.9f1',nodes:[{off:0,len:gm.length,flags:4,name:'globalgamemanagers'},{off:gm.length,len:res.length,flags:4,name:'resources.assets'}],data},new Map());
 const apk=buildZip([{name:'assets/bin/Data/data.unity3d',data:b}]);
 const [entry]=await unityFilesFromArchive(new Blob([apk]));assert.equal(entry.kind,'naninovel');
 const rows=get('unity',entry.virtualSource,entry.path);
 assert.deepEqual(rows.map(r=>[r.quote,r.translated]),[['Hello, {0}!',null],['Continue',null]]);
 assert.equal(JSON.parse(put('unity',entry.virtualSource,rows)).edits.length,0);
 rows[1].translated='Tiếp tục';const patch=JSON.parse(put('unity',entry.virtualSource,rows));assert.equal(patch.edits.length,1);
 const out=await rebuildNaninovelBlob(entry.bundleBlob,patch);
 const reread=parseNaninovelSource(await readNaninovelProject(out));
 assert.equal(reread.rows[0].old,'Hello, {0}!');assert.equal(reread.rows[1].old,'Tiếp tục');assert.ok(reread.rows.every(r=>!r.v));
 assert.equal(patch.targetLocale,'en');assert.equal(patch.edits[0].pid,'3');
 const outBundle=await openLargeBundle(out),resourceNode=outBundle.nodes.find(n=>n.name==='resources.assets');const rawOut=Buffer.from(await outBundle.fetch(resourceNode.off,resourceNode.len));assert.ok(rawOut.includes(mono('Xin chào, {0}!')));assert.ok(rawOut.includes(text('Vietnamese','Continue')));
 await assert.rejects(()=>rebuildNaninovelBlob(entry.bundleBlob,{...patch,edits:[{...patch.edits[0],pid:'4'}]}));
 const legacy={...rows[0],translated:'Xin chào, {0}!',location:{...rows[0].location,pid:'2',old:'Xin chào, {0}!',v:'Xin chào, {0}!'}};
 const changed={...legacy,translated:'Chào bạn, {0}!'};
 const migrated=migrateNaninovelDialogs([legacy,changed]);assert.equal(migrated[0].translated,null);assert.equal(migrated[1].translated,changed.translated);assert.equal(migrated[0].location.v,'');assert.equal(migrated[0].location.old,'Xin chào, {0}!');assert.equal(rebaseNaninovelDialogs([changed],[rows[0]])[0].translated,changed.translated);assert.equal(rebaseNaninovelDialogs([changed],[rows[0]])[0].location.pid,'1');
 const {makeLocalizationDialog}=await import('./site/unity/parsers/localization.js');
 const punctuation=makeLocalizationDialog({s:'Wait…  I work full-time.',v:'',table:'Naninovel',q:'naninovel',lang:'en'},0);assert.equal(Object.keys(punctuation.placeholderMap).length,0);assert.equal(ENGINES.unity.core.invalid(punctuation,'Đợi... Tôi làm toàn thời gian.'),false);
 const stammer=makeLocalizationDialog({s:'I-I feel fine.',v:'',table:'Naninovel',q:'naninovel',lang:'en'},0);
 assert.equal(Object.keys(stammer.placeholderMap).length,0);assert.equal(ENGINES.unity.core.invalid(stammer,'Tôi thấy ổn.'),false);
 const realCode=makeLocalizationDialog({s:'W-What? {0} <b>OK</b> quest-id',v:'',table:'Naninovel',q:'naninovel',lang:'en'},0);
 assert.deepEqual(Object.values(realCode.placeholderMap),['{0}','<b>','</b>','quest-id']);assert.equal(ENGINES.unity.core.invalid(realCode,'Gì vậy? {0} <b>Được</b> quest-id'),false);assert.equal(ENGINES.unity.core.invalid(realCode,'Gì vậy?'),true);assert.match(ENGINES.unity.core.explainInvalid(realCode,'Gì vậy?'),/Thiếu mã.*\{0\}/);
 if(process.env.UNITY_NANINOVEL_FIXTURE_OUT)fs.writeFileSync(process.env.UNITY_NANINOVEL_FIXTURE_OUT,apk);
 console.log('PASS English-only Naninovel, Vietnamese unchanged, protected codes and safe export');
 // V-Lover-like small fixture with English NOT first, and the scenario
 // stored in another serialized node. No game data is included.
 const term=(key,type,values)=>Buffer.concat([str(key),u32(type),u32(values.length),...values.map(str),u32(values.length),Buffer.alloc(Math.ceil(values.length/4)*4),u32(0)]);
 const i2=Buffer.concat([Buffer.alloc(28),str('I2Languages'),u32(0),u32(0),u32(1),u32(2),
  term('Menu/Start',0,['開始','Start','Bắt đầu']),term('FontName',9,['jpFont','enFont','viFont']),u32(0),u32(1),u32(0),u32(3),
  str('Japanese'),str('ja'),u32(0),str('English'),str('en'),u32(0),str('Vietnamese'),str('vi'),u32(0)]);
 const rr=(idx,cells)=>Buffer.concat([u32(idx),u32(cells.length),...cells.map(str),u32(0),u32(0)]);
 const bh=Buffer.alloc(28);bh.writeInt32LE(1,16);bh.writeBigInt64LE(44n,20);
 const book=Buffer.concat([bh,str('Sample.book'),u32(0),u32(1),u32(3),
  rr(0,['Command','Text','English','Vietnamese','Voice','Arg1']),rr(1,['','原文','Hello, {0}!','Xin chào cũ!','voice_ref','actor_id']),rr(2,['Jump','原文','Not dialogue','Không dịch','voice2','label_code']),
  str('Assets/sample.xlsx:Start'),u32(1),u32(0),u32(0),u32(0),u32(0)]);
 const rm2=Buffer.concat([u32(1),str('i2languages'),u32(5),i64(2)]);
 const nodesIn=[['globalgamemanagers',serialized([147],[{id:1,kind:147,data:rm2}])],['globalgamemanagers.assets',serialized([115],[{id:44,kind:115,data:str('AdvImportBook')}])],['sharedassets0.assets',serialized([114],[{id:2,kind:114,data:book}])],['resources.assets',serialized([114],[{id:2,kind:114,data:i2}])]];
 let off2=0;const nodes2=nodesIn.map(([name,bytes])=>{const r={name,off:off2,len:bytes.length,flags:4};off2+=bytes.length;return r});
 const bundle2=buildUnityFS({format:8,packer:'5.x.x',revision:'6000.0.85f2',nodes:nodes2,data:new Uint8Array(Buffer.concat(nodesIn.map(x=>x[1])))},new Map());
 const apk2=buildZip([{name:'assets/bin/Data/data.unity3d',data:bundle2}]);const [e2]=await unityFilesFromArchive(new Blob([apk2]));const d2=get('unity',e2.virtualSource,e2.path);
 assert.deepEqual(d2.map(x=>[x.quote,x.translated]),[['Start',null],['Hello, {0}!',null]]);
 d2[0].translated='Bắt đầu';d2[1].translated='Chào, {0}!';const p2=JSON.parse(put('unity',e2.virtualSource,d2));assert.equal(p2.edits.length,2);assert.equal(p2.schema,'i2-utage');
 const o2=await rebuildNaninovelBlob(e2.bundleBlob,p2),r2=parseNaninovelSource(await readNaninovelProject(o2));assert.deepEqual(r2.rows.map(x=>x.s),['Bắt đầu','Chào, {0}!']);
 const b2=await openLargeBundle(o2);for(const [node,values] of [['resources.assets',['開始','enFont','viFont']],['sharedassets0.assets',['Xin chào cũ!','Not dialogue','voice_ref','actor_id']]]){const x=b2.nodes.find(x=>x.name===node);const raw=Buffer.from(await b2.fetch(x.off,x.len));for(const v of values)assert.ok(raw.includes(Buffer.from(v)));}
 await assert.rejects(()=>rebuildNaninovelBlob(e2.bundleBlob,{...p2,edits:[{...p2.edits[0],fieldOffset:p2.edits[0].fieldOffset+4}]}));
 if(process.env.UNITY_VLOVER_FIXTURE_OUT)fs.writeFileSync(process.env.UNITY_VLOVER_FIXTURE_OUT,apk2);
 console.log('PASS Unity 6 I2 and Utage multi-node English-only export, other locales and commands unchanged');
 // Japanese-only player data must be accepted when there is no English.
 const rmJA=Buffer.concat([u32(1),str('naninovel/localization/ja/scripts/a_test'),u32(4),i64(1)]);
 const gmJA=serialized([147],[{id:1,kind:147,data:rmJA}]),resJA=serialized([114],[{id:1,kind:114,data:mono('こんにちは {0}！')}]);
 const bunJA=buildUnityFS({format:7,packer:'5.x.x',revision:'2021.1.9f1',nodes:[{off:0,len:gmJA.length,flags:4,name:'globalgamemanagers'},{off:gmJA.length,len:resJA.length,flags:4,name:'resources.assets'}],data:new Uint8Array(Buffer.concat([gmJA,resJA]))},new Map());
 const apkJA=buildZip([{name:'assets/bin/Data/data.unity3d',data:bunJA}]),[entryJA]=await unityFilesFromArchive(new Blob([apkJA]));
 assert.equal(parseNaninovelSource(entryJA.virtualSource).targetLocale,'ja');const dJA=get('unity',entryJA.virtualSource,entryJA.path);assert.equal(dJA[0].quote,'こんにちは {0}！');dJA[0].translated='Xin chào {0}!';
 const pJA=JSON.parse(put('unity',entryJA.virtualSource,dJA));assert.equal(pJA.targetLocale,'ja');await rebuildNaninovelBlob(entryJA.bundleBlob,pJA);
 // Generic JSON TextAsset in standalone assets, and runtime dictionary-only
 // fallback when a non-specialized large player bundle is discovered.
 const textJSON=Buffer.concat([str('strings_en.json'),str('{"message":"Hello {0}!","key":"menu_code"}')]);
 const resGeneric=serialized([49],[{id:5,kind:49,data:textJSON}]);
 const standalone=get('unity',resGeneric,'resources.assets');assert.deepEqual(standalone.map(r=>r.quote),['Hello {0}!']);standalone[0].translated='Xin chào {0}!';const outAsset=put('unity',resGeneric,standalone);assert.ok(Buffer.from(outAsset).includes(Buffer.from('Xin chào {0}!')));assert.ok(Buffer.from(outAsset).includes(Buffer.from('menu_code')));
 const gmEmpty=serialized([147],[{id:1,kind:147,data:u32(0)}]);
 const bunGeneric=buildUnityFS({format:7,packer:'5.x.x',revision:'2021.1.9f1',nodes:[{off:0,len:gmEmpty.length,flags:4,name:'globalgamemanagers'},{off:gmEmpty.length,len:resGeneric.length,flags:4,name:'resources.assets'}],data:new Uint8Array(Buffer.concat([gmEmpty,resGeneric]))},new Map());
 const [generic]=await unityFilesFromArchive(new Blob([buildZip([{name:'assets/bin/Data/data.unity3d',data:bunGeneric}])]));
 assert.equal(generic.kind,'naninovel');const gd=get('unity',generic.virtualSource,generic.path);assert.deepEqual(gd.map(r=>r.quote),['Hello {0}!']);gd[0].translated='Xin chào {0}!';
 const gp=JSON.parse(put('unity',generic.virtualSource,gd)),gout=await rebuildNaninovelBlob(generic.bundleBlob,gp);const gb=await openLargeBundle(gout),gn=gb.nodes.find(n=>n.name==='resources.assets'),gr=Buffer.from(await gb.fetch(gn.off,gn.len));assert.ok(gr.includes(Buffer.from('Xin chào {0}!'))&&gr.includes(Buffer.from('menu_code')));
 // Logical ResourceManager paths identify arbitrarily named TextAsset tables.
 const rmCsv=Buffer.concat([u32(1),str('Localization/english/dialogue.csv'),u32(0),i64(12)]);
 const csvBody='Key,English,Japanese,Vietnamese\nmenu_code,Hello world!,こんにちは,Xin chào\n';
 const gmCsv=serialized([147,49],[{id:1,kind:147,data:rmCsv},{id:12,kind:49,data:Buffer.concat([str('t001'),str(csvBody)])}]);
 const csvBundle=buildUnityFS({format:7,packer:'5.x.x',revision:'2021.1.9f1',nodes:[{off:0,len:gmCsv.length,flags:4,name:'globalgamemanagers'},{off:gmCsv.length,len:resGeneric.length,flags:4,name:'resources.assets'}],data:new Uint8Array(Buffer.concat([gmCsv,resGeneric]))},new Map());
 const [ce]=await unityFilesFromArchive(new Blob([buildZip([{name:'assets/bin/Data/data.unity3d',data:csvBundle}])]));const cdialogs=get('unity',ce.virtualSource,ce.path);
 assert.deepEqual(cdialogs.map(x=>x.quote),['Hello world!','Hello {0}!']);
 cdialogs[0].translated='Chào thế giới!';const cpatch=JSON.parse(put('unity',ce.virtualSource,cdialogs));
 const cout=await rebuildNaninovelBlob(ce.bundleBlob,cpatch),cob=await openLargeBundle(cout),cnode=cob.nodes.find(n=>n.name==='globalgamemanagers'),craw=Buffer.from(await cob.fetch(cnode.off,cnode.len));
 assert.ok(craw.includes(Buffer.from('menu_code,Chào thế giới!,こんにちは,Xin chào')));
 await assert.rejects(()=>rebuildNaninovelBlob(ce.bundleBlob,{...cpatch,edits:[{...cpatch.edits[0],value:cpatch.edits[0].value.replace('こんにちは','BAD')}]}));
 console.log('PASS direct UnityFS TextAsset CSV via ResourceManager logical path / English-only patch and tamper rejection');
 // Without a declared source locale the old dictionary-only fallback remains safe.
 const untagged=serialized([49],[{id:5,kind:49,data:Buffer.concat([str('strings.json'),str('{"message":"Hello {0}!","key":"menu_code"}')])}]);
 const captureBundle=buildUnityFS({format:7,packer:'5.x.x',revision:'2021.1.9f1',nodes:[{off:0,len:gmEmpty.length,flags:4,name:'globalgamemanagers'},{off:gmEmpty.length,len:untagged.length,flags:4,name:'resources.assets'}],data:new Uint8Array(Buffer.concat([gmEmpty,untagged]))},new Map());
 const [captureOnly]=await unityFilesFromArchive(new Blob([buildZip([{name:'assets/bin/Data/data.unity3d',data:captureBundle}])]));assert.equal(captureOnly.kind,'capture');const cd=get('unity',captureOnly.virtualSource,captureOnly.path);cd[0].translated='Xin chào {0}!';assert.equal(put('unity',captureOnly.virtualSource,cd),'Hello {0}!=Xin chào {0}!\n');
 // Explicit multilingual JSON + real MonoScript class reference + final UI.Text field.
 const ms=Buffer.concat([str('Text'),Buffer.alloc(20),str('Text'),str('UnityEngine.UI'),str('UnityEngine.UI')]);
 const ui=(id,txt)=>{const h=Buffer.alloc(28);h.writeBigInt64LE(BigInt(id),20);return Buffer.concat([h,str(''),Buffer.alloc(112),str(txt)]);};
 const multi=Buffer.concat([str('Strings'),str(JSON.stringify({entries:[{en:'Hello friend!',ja:'こんにちは',vi:'Xin chào',ko:'안녕하세요',sc:'你好'}]}))]);
 const mres=serialized([49,114,115],[{id:5,kind:49,data:multi},{id:6,kind:115,data:ms},{id:7,kind:114,data:ui(6,'Continue')},{id:8,kind:114,data:ui(6,'こんにちは')},{id:9,kind:114,data:ui(10,'Do not read this')},{id:10,kind:114,data:ui(6,'TITLE')}]);
 const mb=buildUnityFS({format:7,packer:'5.x.x',revision:'2022.3f2',nodes:[{off:0,len:gmEmpty.length,flags:4,name:'globalgamemanagers'},{off:gmEmpty.length,len:mres.length,flags:4,name:'resources.assets'}],data:new Uint8Array(Buffer.concat([gmEmpty,mres]))},new Map());
 const [me]=await unityFilesFromArchive(new Blob([buildZip([{name:'assets/bin/Data/data.unity3d',data:mb}])]));const md=get('unity',me.virtualSource,me.path);
 assert.equal(parseNaninovelSource(me.virtualSource).schema,'generic-text-ui');assert.deepEqual(md.map(x=>x.quote),['Hello friend!','Continue']);assert.ok(md.every(x=>!x.translated));
 md[0].translated='Xin chào bạn!';md[1].translated='Tiếp tục';const mp=JSON.parse(put('unity',me.virtualSource,md));const mo=await rebuildNaninovelBlob(me.bundleBlob,mp);
 const reb=await openLargeBundle(mo),mrn=reb.nodes.find(n=>n.name==='resources.assets'),mraw=Buffer.from(await reb.fetch(mrn.off,mrn.len));
 assert.ok(mraw.includes(Buffer.from('Xin chào bạn!')));assert.ok(mraw.includes(Buffer.from('Tiếp tục')));assert.ok(mraw.includes(Buffer.from('こんにちは')));assert.ok(mraw.includes(Buffer.from('Do not read this')));assert.ok(mraw.includes(Buffer.from('안녕하세요')));
 await assert.rejects(()=>rebuildNaninovelBlob(me.bundleBlob,{...mp,edits:[{...mp.edits[1],pid:'9'}]}));
 console.log('PASS multilingual large TextAsset and actual Unity UI.Text class / safe direct bundle export');
 // Verified locale-tagged ScriptableObject rows, including a UI catalog.
 {
 const storyClass='XSStoryTranslationTable',catalogClass='XSLocalizationCatalog';
 const script=cls=>Buffer.concat([str(cls),Buffer.alloc(20),str(cls),str('XSerum.Prototype'),str('Assembly-CSharp')]);
 const header=id=>{const b=Buffer.alloc(28);b.writeBigInt64LE(BigInt(id),20);return b};
 const storyKey='chapter|'+('a'.repeat(32))+'|DIALOGUE:abcd';
 const h='9'.repeat(64);
 const sr=Buffer.concat([header(10),str('Story'),u32(2),str(storyKey),str('en-US'),str('Hello friend!'),str(h),str(storyKey),str('vi-VN'),str('Xin chào!'),str(h)]);
 const cr=Buffer.concat([header(11),str('Catalog'),str('en-US'),u32(2),str('en-US'),str('English'),Buffer.alloc(36),str('ja-JP'),str('Japanese'),Buffer.alloc(36),u32(1),str('menu.continue'),u32(2),str('en-US'),str('Continue'),str(h),str('ja-JP'),str('こんにちは'),str(h)]);
 const records=serialized([49,114,115],[{id:10,kind:115,data:script(storyClass)},{id:11,kind:115,data:script(catalogClass)},{id:12,kind:114,data:sr},{id:13,kind:114,data:cr}]);
 const recBundle=buildUnityFS({format:7,packer:'5.x.x',revision:'2021.1.9f1',nodes:[{off:0,len:gmEmpty.length,flags:4,name:'globalgamemanagers'},{off:gmEmpty.length,len:records.length,flags:4,name:'resources.assets'}],data:new Uint8Array(Buffer.concat([gmEmpty,records]))},new Map());
 const recBlob=new Blob([recBundle]),recSource=await readLargeTextProject(recBlob),recDialogs=get('unity',recSource,'data.unity3d');assert.deepEqual(recDialogs.map(d=>d.quote),['Hello friend!','Continue']);
 recDialogs[0].translated='Chào bạn!';recDialogs[1].translated='Tiếp tục';const recPatch=JSON.parse(put('unity',recSource,recDialogs)),recOut=await rebuildNaninovelBlob(recBlob,recPatch);
 const rr=await openLargeBundle(recOut),rnode=rr.nodes.find(n=>n.name==='resources.assets'),rbytes=Buffer.from(await rr.fetch(rnode.off,rnode.len));assert.ok(rbytes.includes(Buffer.from('Chào bạn!'))&&rbytes.includes(Buffer.from('Xin chào!'))&&rbytes.includes(Buffer.from('こんにちは'))&&rbytes.includes(Buffer.from(h)));
 await assert.rejects(()=>rebuildNaninovelBlob(recBlob,{...recPatch,edits:[{...recPatch.edits[0],fieldOffset:0}]}));
 console.log('PASS typed locale-tagged dialogue and catalog, English only and exact field validation');
 }
 // A debugger subtree may have natural-language labels identical to actual
 // game UI. Use its MonoScript + GameObject/RectTransform lineage, not text.
 const debuggerScript=Buffer.concat([str('DebugPanelRoot'),Buffer.alloc(20),str('DebugPanelRoot'),str('SRDebugger.UI'),str('StompyRobot.SRDebugger.dll')]);
 const ptr=id=>Buffer.concat([u32(0),i64(id)]);
 const go=(name,components)=>Buffer.concat([u32(components.length),...components.map(ptr),u32(5),str(name),Buffer.alloc(3)]);
 const rect=(owner,children,father)=>{const h=Buffer.alloc(52);h.writeBigInt64LE(BigInt(owner),4);return Buffer.concat([h,u32(children.length),...children.map(ptr),ptr(father),Buffer.alloc(40)])};
 const mbOwner=(owner,script,text)=>{const b=ui(script,text);b.writeBigInt64LE(BigInt(owner),4);return b};
 const debugMb=Buffer.alloc(32);debugMb.writeBigInt64LE(100n,4);debugMb.writeBigInt64LE(2n,20);
 const debugObjects=[{id:1,kind:115,data:ms},{id:2,kind:115,data:debuggerScript},{id:100,kind:1,data:go('Debug panel',[101,102])},{id:101,kind:224,data:rect(100,[111],0)},{id:102,kind:114,data:debugMb},{id:110,kind:1,data:go('Text',[111,112])},{id:111,kind:224,data:rect(110,[],101)},{id:112,kind:114,data:mbOwner(110,1,'Warning')}];
 const gameObjects=[{id:120,kind:1,data:go('Game UI',[121,122])},{id:121,kind:224,data:rect(120,[],0)},{id:122,kind:114,data:mbOwner(120,1,'Warning')}];
 const makePlayer=objects=>{const r=serialized([115,1,224,114],objects);return buildUnityFS({format:7,packer:'5.x.x',revision:'2022.3f2',nodes:[{off:0,len:r.length,flags:4,name:'resources.assets'}],data:r},new Map())};
 const debugOnly=makePlayer(debugObjects),mixedUI=makePlayer([...debugObjects,...gameObjects]);
 const debugResult=parseNaninovelSource(await readLargeTextProject(new Blob([debugOnly])));assert.equal(debugResult.excludedDebug,1);assert.equal(debugResult.rows.length,0);
 const mixedResult=parseNaninovelSource(await readLargeTextProject(new Blob([mixedUI])));assert.deepEqual(mixedResult.rows.map(r=>[r.pid,r.s]),[['122','Warning']]);
 const [filtered]=await unityFilesFromArchive(new Blob([buildZip([{name:'assets/bin/Data/data.unity3d',data:debugOnly}])]));assert.equal(filtered.kind,'filtered');assert.equal(get('unity',filtered.virtualSource,filtered.path).length,0);
 const oldGeneric=parseNaninovelSource(me.virtualSource);delete oldGeneric.excludedDebug;assert.throws(()=>put('unity','VN_NANINOVEL_PATCH_SOURCE\n'+JSON.stringify(oldGeneric),md),/Mở lại/);
 console.log('PASS debugger component hierarchy filtering, ordinary game labels preserved, old unsafe patches blocked');


 console.log('PASS Japanese-only player patch and generic TextAsset fallback');


}
if(process.env.UNITY_NANINOVEL_APK_TEST){
 const {unityFilesFromArchive}=await import('./site/unity/unity-zip.js');
 const {parseNaninovelSource,readNaninovelProject,rebuildNaninovelBlob}=await import('./site/unity/parsers/naninovel-large.js');
 const [entry]=await unityFilesFromArchive(await fs.openAsBlob(process.env.UNITY_NANINOVEL_APK_TEST));assert.equal(entry.kind,'naninovel');
 const source=parseNaninovelSource(entry.virtualSource),rows=get('unity',entry.virtualSource,entry.path);
 assert.ok(source.rows.length>14000);assert.equal(source.targetLocale,'en');assert.ok(rows.every(r=>!r.translated&&r.quote===r.location.old));assert.ok(rows.every(r=>!ENGINES.unity.core.invalid(r,r.quote)));
 assert.equal(JSON.parse(put('unity',entry.virtualSource,rows)).edits.length,0);
 const row=rows.find(d=>d.location.path==='text/defaultui'&&/^(?:Continue|Back|Exit|Settings|Start)$/i.test(d.quote));
 assert.ok(row);row.translated='Kiểm tra';const patch=JSON.parse(put('unity',entry.virtualSource,rows));assert.equal(patch.edits.length,1);
 const output=await rebuildNaninovelBlob(entry.bundleBlob,patch);
 const reread=parseNaninovelSource(await readNaninovelProject(output));
 if(process.env.UNITY_NANINOVEL_PATCH_OUT)fs.writeFileSync(process.env.UNITY_NANINOVEL_PATCH_OUT,JSON.stringify(patch));
 const key=patch.edits[0];assert.equal(reread.rows.find(r=>r.pid===key.pid&&r.key===key.key)?.old,'Kiểm tra');
 assert.equal(reread.rows.length,source.rows.length);
 console.log('PASS actual Naninovel APK,',rows.length,'rows,',rows.filter(r=>r.translated).length,'newly edited target rows, large bundle exact re-read');
}

if(process.env.UNITY_VLOVER_APK_TEST){
 const {unityFilesFromArchive}=await import('./site/unity/unity-zip.js');
 const {parseNaninovelSource,readNaninovelProject,rebuildNaninovelBlob}=await import('./site/unity/parsers/naninovel-large.js');
 const [entry]=await unityFilesFromArchive(await fs.openAsBlob(process.env.UNITY_VLOVER_APK_TEST));const src=parseNaninovelSource(entry.virtualSource),rows=get('unity',entry.virtualSource,entry.path);
 assert.equal(src.schema,'i2-utage');assert.equal(rows.length,7980);assert.equal(rows.filter(x=>x.location.table==='I2Localization').length,3073);assert.equal(rows.filter(x=>x.location.table==='UtageLocalization').length,4907);
 assert.ok(rows.every(x=>!x.translated&&x.quote===x.location.old));
 for(const type of ['I2Localization','UtageLocalization']){const r=rows.find(x=>x.location.table===type&&x.quote.length<30&&!ENGINES.unity.core.invalid(x,'Kiểm tra'));assert.ok(r);r.translated='Kiểm tra';}
 const patch=JSON.parse(put('unity',entry.virtualSource,rows));const out=await rebuildNaninovelBlob(entry.bundleBlob,patch);const reread=parseNaninovelSource(await readNaninovelProject(out));
 for(const edit of patch.edits)assert.equal(reread.rows.find(r=>r.pid===edit.pid&&r.key===edit.key)?.s,edit.value);
 console.log('PASS actual V-Lover: 7980 English rows and export across both tables');
}

for(const [name,raw,expected] of [
 ['strings.xlf','<?xml version="1.0"?><xliff version="1.2"><file source-language="en" target-language="vi"><body><trans-unit id="1"><source>Hello, {0}!</source><target>Old Vietnamese</target></trans-unit><trans-unit id="2"><source>Skip <ph id="p"/></source><target/></trans-unit></body></file></xliff>','<target>Xin chào, {0} &amp; bạn!</target>'],
 ['strings.xliff','<xliff version="2.0" srcLang="en" trgLang="vi"><file id="f"><unit id="1"><segment><source>Hello, {0}!</source><target/></segment></unit></file></xliff>','<target>Xin chào, {0} &amp; bạn!</target>'],
 ['strings.xlf','<xliff version="1.2"><file source-language="en" target-language="vi"><body><trans-unit id="1"><source>Hello, {0}!</source></trans-unit></body></file></xliff>','<source>Hello, {0}!</source><target>Xin chào, {0} &amp; bạn!</target>']
]){
 const rows=get('unity',raw,name);assert.deepEqual(rows.map(x=>[x.quote,x.translated]),[['Hello, {0}!',null]]);
 assert.equal(put('unity',raw,rows),raw);rows[0].translated='Xin chào, {0} & bạn!';const out=put('unity',raw,rows);assert.ok(out.includes(expected));assert.ok(out.includes('<source>Hello, {0}!</source>'));rows[0].translated='Thiếu mã';assert.throws(()=>put('unity',raw,rows));
}
assert.throws(()=>get('unity','<xliff version="1.2"><file source-language="en" target-language="fr"><trans-unit id="1"><source>Hello</source><target>Bonjour</target></trans-unit></file></xliff>','strings.xlf'));
console.log('PASS XLIFF 1.2/2.0 plain segments, Vietnamese targets, XML escaping and placeholder protection');

// Independent formats studied from UnityLocalizer, Yarn Spinner, Ink and
// Decrypt-Translate docs. All examples are synthetic, with code that must survive.
{
 const y='title: Start\n---\nAlice: Hello, {0}! #line:abc\n<<set $flag = true>>\n-> Continue <<if $flag>>\n===\n';
 const rows=get('unity',y,'story.yarn');assert.deepEqual(rows.map(r=>r.quote),['Hello, {0}!','Continue']);
 rows[0].translated='Xin chào, {0}!';rows[1].translated='Tiếp tục';
 assert.equal(put('unity',y,rows),'title: Start\n---\nAlice: Xin chào, {0}! #line:abc\n<<set $flag = true>>\n-> Tiếp tục <<if $flag>>\n===\n');
 const ja='title: Start\n---\nAlice: こんにちは {0}！ #line:ja\n===\n';
 const jr=get('unity',ja,'story.yarn');assert.equal(jr[0].location.lang,'ja');jr[0].translated='Xin chào {0}!';assert.ok(put('unity',ja,jr).includes('Xin chào {0}!'));
 const ink=JSON.stringify({inkVersion:21,root:['ev','str','^Internal variable','/str','/ev','#','^metadata','/#','^Hello, {0}!','\n','done',null],listDefs:{}});
 const ir=get('unity',ink,'story.json');assert.deepEqual(ir.map(r=>r.quote),['Hello, {0}!']);ir[0].translated='Xin chào, {0}!';
 const iout=JSON.parse(put('unity',ink,ir));assert.ok(iout.root.includes('^Xin chào, {0}!'));assert.ok(iout.root.includes('^Internal variable'));
 const lean='MENU_START,Hello, friend!\nMENU_QUIT,Quit\n';const lr=get('unity',lean,'LeanEnglish.csv');assert.deepEqual(lr.map(r=>r.quote),['Hello, friend!','Quit']);lr[0].translated='Xin chào, bạn!';assert.equal(put('unity',lean,lr),'MENU_START,Xin chào, bạn!\nMENU_QUIT,Quit\n');
 const x='// comment\nHello \\= world=Old\nr:"regex"=Keep\n';const xr=get('unity',x,'UnityLocalizer.txt');assert.deepEqual(xr.map(r=>[r.quote,r.translated]),[['Hello = world',null]]);xr[0].translated='Xin chào=thế giới';assert.equal(put('unity',x,xr),'// comment\nHello \\= world=Xin chào\\=thế giới\nr:"regex"=Keep\n');
 const tool=JSON.stringify({file:'level50',obj_index:76,path_id:77,entries:[{kind:'monobehaviour',offset:44,text:'Hello {0}!'},{kind:'monobehaviour',offset:88,text:'internal_code',ui_audit:true}]});
 const tr=get('unity',tool,'level50.json');assert.deepEqual(tr.map(r=>r.quote),['Hello {0}!']);tr[0].translated='Xin chào {0}!';
 const tout=JSON.parse(put('unity',tool,tr));assert.equal(tout.entries[0].text,'Xin chào {0}!');assert.equal(tout.entries[0].offset,44);assert.equal(tout.entries[1].text,'internal_code');assert.equal(tout.path_id,77);
 const xml='<resources lang="ja"><string name="welcome">こんにちは {0}！</string><string name="code">game_id</string></resources>';
 const xr2=get('unity',xml,'ja.xml');assert.equal(xr2[0].location.lang,'ja');xr2[0].translated='Xin chào {0}!';assert.ok(put('unity',xml,xr2).includes('Xin chào {0}!'));
 const {exportXUnity}=await import('./site/unity/parsers/extra-text.js');const e=exportXUnity([{quote:'Gold = {0}',translated:'Vàng = {0}'},{quote:'Gold = {0}',translated:'Vàng = {0}'}],()=>false);assert.equal(e.count,1);assert.match(e.text,/Gold \\= \{0\}=Vàng \\= \{0\}/);
 const {unityFilesFromArchive}=await import('./site/unity/unity-zip.js');const {buildZip}=await import('./site/aio/zip.js');
 const entries=await unityFilesFromArchive(new Blob([buildZip([{name:'assets/bin/Data/StreamingAssets/en/story.yarn',data:y},{name:'assets/bin/Data/StreamingAssets/ja/story.yarn',data:ja},{name:'assets/bin/Data/StreamingAssets/config.json',data:'{"text":"Do not import settings"}'}])]));
 assert.deepEqual(entries.map(e=>e.path),['assets/bin/Data/StreamingAssets/en/story.yarn']);
 const onlyJa=await unityFilesFromArchive(new Blob([buildZip([{name:'assets/bin/Data/StreamingAssets/ja/story.yarn',data:ja}])]));
 assert.equal(onlyJa[0].lang,'ja');
 console.log('PASS auto EN-first/JA-fallback StreamingAssets, Yarn, Ink, Lean CSV, XML, XUnity and Decrypt-Translate JSON');
}

// Multiple locale stores: strict English-only even when other languages use
// Latin characters. Japanese is the fallback only when English is absent.
{
 const raw=JSON.stringify({translations:{en:{hello:'Hello friend',welcome:'Welcome!'},fr:{hello:'Bonjour mon ami',welcome:'Bienvenue!'},de:{hello:'Hallo mein Freund'},ja:{hello:'こんにちは'},vi:{hello:'Xin chào'},zh_CN:{hello:'你好'}}});
 const d=get('unity',raw,'localization.json');assert.deepEqual(d.map(x=>x.quote),['Hello friend','Welcome!']);d[0].translated='Chào bạn';const out=JSON.parse(put('unity',raw,d));assert.equal(out.translations.en.hello,'Chào bạn');assert.equal(out.translations.fr.hello,'Bonjour mon ami');assert.equal(out.translations.vi.hello,'Xin chào');
 const records=JSON.stringify({localizations:[{locale:'fr-FR',text:'Bonjour tout le monde'},{locale:'English (en-US)',text:'Hello world'},{locale:'ja-JP',text:'こんにちは'}]});
 assert.deepEqual(get('unity',records,'dialogue.json').map(x=>x.quote),['Hello world']);
 const suff=JSON.stringify({text_en:'Hello there',text_es:'Hola amigo',text_ja:'こんにちは',text_vi:'Xin chào',text_zh:'你好'});
 assert.deepEqual(get('unity',suff,'dialogue.json').map(x=>x.quote),['Hello there']);
 const parallel=JSON.stringify({languages:['French','English','Japanese'],values:['Bonjour','Hello','こんにちは']});
 assert.deepEqual(get('unity',parallel,'strings.json').map(x=>x.quote),['Hello']);
 const japanese=JSON.stringify({locales:{ja:{welcome:'こんにちは'},fr:{welcome:'Bonjour'},zh:{welcome:'你好'}}});
 assert.deepEqual(get('unity',japanese,'strings.json').map(x=>[x.quote,x.location.lang]),[['こんにちは','ja']]);
 const foreign=JSON.stringify({locale:'fr',text:'Bonjour'});assert.deepEqual(get('unity',foreign,'strings.json').map(x=>[x.quote,x.location.lang]),[['Bonjour','fr']]);
 const plain=JSON.stringify({dialogue:['Hello my friend.','Bonjour mon ami.','Hola mi amigo.','Hallo mein Freund.','こんにちは','Xin chào bạn.','谢谢']});
 assert.deepEqual(get('unity',plain,'dialogue.json').map(x=>x.quote),['Hello my friend.']);
 const csv='Key,EnglishText,FrenchText,JapaneseText,VietnameseText\nhello,Hello,Bonjour,こんにちは,Xin chào\n';
 assert.deepEqual(get('unity',csv,'localization.csv').map(x=>x.quote),['Hello']);
 const xml='<resources><string name="hello" lang="ja">こんにちは</string><string name="hello" lang="fr">Bonjour</string><string name="hello" lang="English">Hello</string></resources>';
 assert.deepEqual(get('unity',xml,'strings.xml').map(x=>x.quote),['Hello']);
 const {localeFromPath}=await import('./site/unity/parsers/locale-policy.js');
 for(const p of ['assets/aa/localization-string-tables-english(en)_assets_all.bundle','StreamingAssets/Locale/en-US/strings.json','assets/localization/strings_en_US.json'])assert.equal(localeFromPath(p),'en',p);
 for(const p of ['assets/aa/localization-string-tables-french(fr)_assets_all.bundle','StreamingAssets/Locale/fr-FR/strings.json','assets/localization/strings_es_ES.json','assets/localization/strings_zh-Hans.json','assets/localization/한국어/strings.json'])assert.equal(localeFromPath(p),'other',p);
 console.log('PASS multilingual JSON maps, records, suffixes, arrays, CSV/XML and file locale policy');
}

{
 const s='MonoBehaviour:\n  m_LocaleId:\n    m_Code: en\n  m_TableData:\n  - m_Id: 9007199254740993\n    m_Localized: Hello friend\n';
 const d=get('unity',s,'StringTable.asset');assert.deepEqual(d.map(x=>x.quote),['Hello friend']);d[0].translated='Chào bạn';assert.ok(put('unity',s,d).includes('m_Id: 9007199254740993'));
 assert.deepEqual(get('unity',s.replace('m_Code: en','m_Code: zh-CN').replace('Hello friend','你好'),'StringTable.asset'),[]);
}
// Safety screen across Unity formats: never translate pure engine tokens,
// input bindings, technical fields, file paths or C# statements. Retain text.
{
 const {isTechnicalDisplayText}=await import('./site/unity/parsers/technical-text.js');
 for(const t of ['Assets/Resources/Foo','UnityEngine.UI.Text','<Gamepad>/buttonSouth','<Value>k__BackingField','AudioManager.PlayClip();','quest_internal_id','Scene_42 left','FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF','icon.png','#FF00FF','Resources/Items','<Module>'])assert.ok(isTechnicalDisplayText(t),t);
 for(const t of ['Continue','Auto-advance','I-I feel fine.','<b>OK</b>','Open the door!','Use {0} to continue.','Turn left','Welcome!'])assert.ok(!isTechnicalDisplayText(t),t);
 const raw=JSON.stringify({actors:[{fields:[{title:'Name',value:'Alice'},{title:'ID',value:'actor_id'},{title:'Sequence',value:'Wait(10)'}]}],conversations:[{fields:[{title:'Dialogue Text',value:'Open the door.'},{title:'Menu Text',value:'Go home'},{title:'Condition',value:'Variable[1] == true'},{title:'Description',value:'UnityEngine.UI.Text'},{title:'Description',value:'<Gamepad>/buttonSouth'}]}]});
 const rows=get('unity',raw,'dialogue.json');assert.deepEqual(rows.map(x=>x.quote),['Alice','Open the door.','Go home']);rows[1].translated='Mở cửa.';const out=JSON.parse(put('unity',raw,rows));assert.equal(out.conversations[0].fields[0].value,'Mở cửa.');assert.equal(out.conversations[0].fields[2].value,'Variable[1] == true');assert.equal(out.actors[0].fields[2].value,'Wait(10)');
 console.log('PASS Unity tech token guard and field-aware DialogueDatabase JSON');
}

// Update-safe progress. Match a source row by identity, recover a filtered
// draft when the row returns, never bind an ambiguous duplicate.
{
 const {carryLocaleDrafts,draftIdentity}=await import('./site/unity/parsers/locale-policy.js');
 const {createDraftJournal}=await import('./site/aio/draft-journal.js');
 const row=(quote,key,translated=null,opts={})=>({quote,translated,flagged:false,location:{lang:'en',node:'CAB',path:'table',pid:'10',key,start:key.length,...opts}});
 const a=row('Continue','keyA','Tiếp tục'),b=row('Welcome','keyB','Chào mừng'),c=row('Continue','keyC','Đi tiếp'),foreign=row('Bye','keyD','Tạm biệt',{lang:'ja'});
 const fresh=[row('New line','new'),row('Continue','keyC',null,{start:30}),row('Continue','keyA',null,{start:40}),row('Bye','keyD')];
 const m=carryLocaleDrafts([a,b,c,foreign],fresh);
 assert.deepEqual(m.dialogs.map(d=>d.translated),[null,'Đi tiếp','Tiếp tục',null]);
 assert.deepEqual(m.excluded.map(d=>d.translated),['Chào mừng','Tạm biệt']);
 const r=carryLocaleDrafts(m.dialogs,[...fresh,row('Welcome','keyB')],m.excluded);
 assert.equal(r.dialogs.at(-1).translated,'Chào mừng');
 assert.equal(carryLocaleDrafts([a],[row('Continue','different'),row('Continue','another')]).dialogs.every(x=>!x.translated),true);
 assert.equal(carryLocaleDrafts([a],[row('Continue','keyA',null,{pid:'20',start:99})]).dialogs[0].translated,'Tiếp tục');
 const map=new Map(),storage={getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const j=createDraftJournal('vn-unity',storage);
 const first=[{...a,translated:'Nháp 1'}];assert.equal(j.record('file',first,[0]),true);
 const inFlight=j.read();j.record('file',[{...a,translated:'Nháp mới nhất'}],[0]);j.acknowledge(inFlight);
 const reload=createDraftJournal('vn-unity',storage);assert.equal(reload.restore('file',[a]).dialogs[0].translated,'Nháp mới nhất');
 reload.record('file',[{...a,translated:''}],[0]);assert.equal(reload.restore('file',[a]).dialogs[0].translated,'');
 const unmatched=reload.restore('file',[b]);assert.equal(unmatched.dialogs[0].translated,'Chào mừng');
 reload.acknowledge(reload.read());assert.equal(reload.read().length,0);
 assert.equal(draftIdentity(a),draftIdentity({...a,translated:'Khác'}));
 console.log('PASS update-safe draft identity, backup recovery and reload journal');
}

{
 const {isDeveloperPlaceholderText,duplicateTutorialTemplates}=await import('./site/unity/parsers/technical-text.js');
 for(const s of ['(Placeholder: Add sound effect.)','(Scene assets not completed yet, placeholder)','(An unfinished scene. This is a placeholder.)'])assert.equal(isDeveloperPlaceholderText(s),true);
 for(const s of ['Please place {0} here.','We have sample photos here','Creates a temporary clone.','(I wonder if the test is complete.)'])assert.equal(isDeveloperPlaceholderText(s),false);
 const table=(quote,id)=>({quote,location:{q:'unityStringTable',node:1,pid:'table',ch:'UI_en',key:id}});
 const a=table('Tutorial Content for Combat System. Page 1','1'),b=table(a.quote,'2'),c=table('Tutorial Content for Combat System. Page 2','3');
 assert.deepEqual([...duplicateTutorialTemplates([a,b,c])],[a,b]);
 console.log('PASS developer notes and duplicate tutorial scaffolding filtered without touching normal text');
}

// Field-aware JSON safety: a natural English value in an executable event,
// state, or settings tree is not proof that the player sees that text.
{
 const raw=JSON.stringify({
  ui:{menu:{start:'Start',title:'Options',body:'Welcome, {0}!'}},
  dialogue:[{text:'Open the door.',customUnknown:'Internal instructions',onClick:{m_PersistentCalls:{m_Calls:[{m_Arguments:{m_StringArgument:'Delete saved progress'}}]}}}],
  debug:{message:'Reload settings'},gameState:{description:'Developer state'},runtimeConfig:{text:'Reset runtime'},
  callback:'Do not call',methodName:'Rebuild scene',scriptId:'Internal script',m_TargetAssemblyTypeName:'My class',
  strings:{en:{exit:'Exit'},ja:{exit:'終了'}},
  text_en:'Hello friend',text_vi:'Xin chào bạn'
 });
 const rows=get('unity',raw,'strings.json');
 // Explicit English locale declarations take precedence over mixed loose fields.
 assert.deepEqual(rows.map(r=>r.quote),['Exit','Hello friend']);
 const loose=JSON.stringify({ui:{menu:{start:'Start',title:'Options'}},dialogue:[{text:'Open the door.',customUnknown:'Internal instructions',onClick:{message:'Reset progress'}}],gameState:{message:'Loading internal state'},debug:{text:'Clear log'},m_PersistentCalls:{m_Calls:[{m_Arguments:{m_StringArgument:'Execute game command'}}]},label:'control_flag'});
 const ls=get('unity',loose,'dialogue.json');assert.deepEqual(ls.map(x=>x.quote),['Start','Options','Open the door.']);
 ls[2].translated='Mở cửa.';const out=JSON.parse(put('unity',loose,ls,'\n',undefined,'dialogue.json'));
 assert.equal(out.dialogue[0].onClick.message,'Reset progress');assert.equal(out.dialogue[0].customUnknown,'Internal instructions');assert.equal(out.gameState.message,'Loading internal state');assert.equal(out.m_PersistentCalls.m_Calls[0].m_Arguments.m_StringArgument,'Execute game command');
 const fake={...ls[2],quote:'Reset progress',translated:'Không được xuất',location:{...ls[2].location,start:loose.indexOf('Reset progress'),end:loose.indexOf('Reset progress')+'Reset progress'.length,s:'Reset progress'}};
 assert.throws(()=>put('unity',loose,[fake],'\n',undefined,'dialogue.json'),/không còn xác minh/);
 assert.deepEqual(get('unity','{"random":"Not a display field","state":{"type":"Internal state"}}','unknown.json'),[]);
 assert.deepEqual(get('unity','{"text":"Not a localization table"}','config.json'),[]);
 assert.deepEqual(get('unity','{"text":"Welcome, {0}!","locale":"en"}','text_en.json').map(x=>x.quote),['Welcome, {0}!']);
 const {isTechnicalDisplayText}=await import('./site/unity/parsers/technical-text.js');
 for(const t of ['@jump scene_start','ExecuteAction(42)','SaveState.dat','config.ini','Assets/Config/game.json','player.hp += 5;','return state;'])assert.equal(isTechnicalDisplayText(t),true,t);
 for(const t of ['Open the door.','Preparations (2)','Read this file to continue.','Do you want to save?','N-nothing','If I can, I will.'])assert.equal(isTechnicalDisplayText(t),false,t);
 console.log('PASS Unity JSON field provenance, runtime metadata and command guard');
}

// Per-engine parser source layout: the old top-level shared directory
// must not be required by either translator; the browser project is unchanged.
{
 assert.equal(fs.existsSync('site/shared'),false);
 for(const engine of ['unity','godot']){
  assert.ok(fs.existsSync('site/'+engine+'/parsers/localization.js'));
  assert.ok(fs.existsSync('site/'+engine+'/parsers/locale-policy.js'));
  assert.match(fs.readFileSync('site/'+engine+'/engine.js','utf8'),/from '\.\/parsers\/localization\.js'/);
 }
 assert.ok(fs.existsSync('site/unity/parsers/unity-json-safety.js'));
 assert.equal(fs.existsSync('site/godot/parsers/unity-json-safety.js'),false);
 assert.match(fs.readFileSync('site/aio/storage.js','utf8'),/DB_NAME = 'vntranslator_aio'/);
 assert.match(fs.readFileSync('site/aio/app.js','utf8'),/\['unity','godot'\].includes\(requestedEngine\)\?'vn-'\+requestedEngine:'default'/);
 console.log('PASS separate Unity and Godot parsers with existing project storage keys');
}

// AnyLang-inspired class/field checks plus offline supplemental language
// classification: never let it override obvious short English UI labels.
{
 const {textLanguage,localeTag}=await import('./site/unity/parsers/locale-policy.js');
 const {isTechnicalDisplayText}=await import('./site/unity/parsers/technical-text.js');
 assert.equal(localeTag('English (US)'),'en');assert.equal(localeTag('British English'),'en');assert.ok(['en','latin'].includes(textLanguage('Taren Saikyuu',{declaredLocale:'en'})));
 for(const text of ['Bienvenido al bosque encantado','Spieleinstellungen öffnen','Bersiaplah untuk petualangan baru','Tôi đã sẵn sàng để bắt đầu.','Välkommen tillbaka','Stwórz nową postać','C’est incroyable!'])assert.equal(textLanguage(text),'other',text);
 for(const text of ['Welcome, friend!','Commercial Van','Requirements Met','Open the door.','PawCam'])assert.ok(['en','latin'].includes(textLanguage(text)),text);
 for(const code of ['rotate:90','size:4096,4096','pma:true','bounds:3075,710,253,143','filter:Linear,Linear'])assert.equal(isTechnicalDisplayText(code),true,code);
 for(const text of ['Size: 30','Warning','T-shirt','N-nothing','**Thud**'])assert.equal(isTechnicalDisplayText(text),false,text);
 const {decodeUnityText,encodeUnityText}=await import('./site/unity/parsers/text-encoding.js');
 const {unityFilesFromArchive}=await import('./site/unity/unity-zip.js');const {buildZip}=await import('./site/aio/zip.js');
 const bilingual='\ufeff{"translations":{"en":{"start":"Welcome!","door":"Open the door."},"ja":{"start":"こんにちは"},"vi":{"start":"Xin chào"}}}';
 const bytes=encodeUnityText(bilingual,'utf-16le');
 assert.deepEqual(decodeUnityText(bytes),{text:bilingual,encoding:'utf-16le'});
 const archive=new Blob([buildZip([{name:'assets/StreamingAssets/strings_en.bytes',data:bytes},{name:'assets/StreamingAssets/strings_ja.bytes',data:encodeUnityText('\ufeff{"locale":"ja","text":"こんにちは"}','utf-16be')},{name:'assets/StreamingAssets/config.dat',data:new Uint8Array([1,0,2,0,3,0])}])]);
 const files=await unityFilesFromArchive(archive);assert.deepEqual(files.map(x=>x.path),['assets/StreamingAssets/strings_en.bytes']);
 const dec=decodeUnityText(files[0].bytes),rows=get('unity',dec.text,files[0].path);assert.deepEqual(rows.map(r=>r.quote),['Welcome!','Open the door.']);
 const noChange=put('unity',dec.text,rows,'\n',undefined,files[0].path);assert.deepEqual(encodeUnityText(noChange,dec.encoding),bytes);
 rows[0].translated='Chào mừng!';const changed=put('unity',dec.text,rows,'\n',undefined,files[0].path);const result=JSON.parse(decodeUnityText(encodeUnityText(changed,dec.encoding)).text.slice(1));
 assert.equal(result.translations.en.start,'Chào mừng!');assert.equal(result.translations.ja.start,'こんにちは');assert.equal(result.translations.vi.start,'Xin chào');
 const unnamed=get('unity','{"en":{"start":"New Game"},"fr":{"start":"Nouvelle partie"}}','data.bytes');assert.deepEqual(unnamed.map(r=>r.quote),['New Game']);
 assert.deepEqual(get('unity','{"arbitrary":"Developer internal state"}','unknown.dat'),[]);
 assert.throws(()=>decodeUnityText(new Uint8Array([1,0,2,0])));
 console.log('PASS offline language filter, atlas commands and BOM-preserving .bytes localization import/export');
}
{
 const raw='1\r\n00:00:00,000 --> 00:00:02,000\r\nHello again!\r\n\r\n2\r\n00:00:02,000 --> 00:00:04,000\r\nGood morning!\r\n\r\n3\r\n00:00:04,000 --> 00:00:06,000\r\nこんにちは\r\n';
 const subs=get('unity',raw,'cutscene_en.srt');assert.deepEqual(subs.map(x=>x.quote),['Hello again!','Good morning!']);subs[0].translated='Xin chào!';assert.equal(put('unity',raw,subs),raw.replace('Hello again!','Xin chào!'));
 const res='<root><data name="dialogue"><value>Hello &amp; welcome!</value></data><data name="blob" type="System.Byte[]"><value>ABC DEF</value></data></root>';
 const rd=get('unity',res,'strings_en.resx');assert.deepEqual(rd.map(x=>x.quote),['Hello & welcome!']);rd[0].translated='Xin chào & mừng bạn!';assert.equal(put('unity',res,rd),res.replace('Hello &amp; welcome!','Xin chào &amp; mừng bạn!'));
 const {unityFilesFromArchive}=await import("./site/unity/unity-zip.js");const {buildZip}=await import("./site/aio/zip.js");
 const arc=await unityFilesFromArchive(new Blob([buildZip([{name:'StreamingAssets/English/subtitles.srt',data:Buffer.from(raw)},{name:'StreamingAssets/English/strings.resx',data:Buffer.from(res)}])]));assert.equal(arc.length,2);
 console.log('PASS SubRip and RESX source-only import, timing, XML and binary entries preserved');
}

{
 const {readRar5Directory}=await import('./site/unity/parsers/rar5.js');
 const {unityFilesFromArchive}=await import('./site/unity/unity-zip.js');
 const {crc32}=await import('./site/aio/zip.js');
 const vint=n=>{const a=[];do{const k=n%128;n=Math.floor(n/128);a.push(k|(n?128:0))}while(n);return Buffer.from(a)};
 const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b};
 const block=(h,p=Buffer.alloc(0))=>{const data=Buffer.concat([vint(h.length),h]);return Buffer.concat([u32(crc32(data)),data,p])};
 const sig=Buffer.from([82,97,114,33,26,7,1,0]),main=block(Buffer.from([1,0,0])),end=block(Buffer.from([5,0,0]));
 const text=Buffer.from('key,English,Japanese\nmenu.button,Continue,こんにちは\n'),path=Buffer.from('Game_Data/StreamingAssets/English/dialogue.csv');
 const header=Buffer.concat([vint(2),vint(2),vint(text.length),vint(4),vint(text.length),vint(0),u32(crc32(text)),vint(0),vint(0),vint(path.length),path]);
 const encryptedOrSolid=block(Buffer.from([1,0,4]));
 const archive=new Blob([sig,main,block(header,text),end]);
 const d=await readRar5Directory(archive);assert.equal(d.entries.length,1);assert.deepEqual(Buffer.from(await d.inflate(d.entries[0],1024)),text);
 const progress=[];const streamArchive={size:archive.size,slice:(...a)=>archive.slice(...a),stream:()=>archive.stream().pipeThrough(new TransformStream({transform(chunk,controller){for(let i=0;i<chunk.length;i+=5)controller.enqueue(chunk.slice(i,i+5));}}))};
 const ds=await readRar5Directory(streamArchive,m=>progress.push(m),{sequential:true});assert.deepEqual(ds.entries,d.entries);assert.ok(progress.at(-1).includes('100%'));

 const result=await unityFilesFromArchive(archive);assert.deepEqual(result.map(x=>x.path),[path.toString()]);assert.deepEqual(get('unity',new TextDecoder().decode(result[0].bytes),result[0].path).map(x=>x.quote),['Continue']);
 await assert.rejects(()=>readRar5Directory(new Blob([sig,encryptedOrSolid,end])));
 const broken=Buffer.from(await archive.arrayBuffer());broken[9]^=1;await assert.rejects(()=>readRar5Directory(new Blob([broken])));
 console.log('PASS bounded RAR5 directory + loose English extraction / solid and CRC rejection');
}

{
 const {compressUnityLZ4,decompressUnityBlock,readUnityFS,buildUnityFS}=await import('./site/unity/parsers/unityfs.js');
 let seed=123456789;const random=n=>Uint8Array.from({length:n},()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed>>>24});
 for(const n of [0,1,4,12,15,20,100,65536,131072])for(const data of [random(n),new Uint8Array(n).fill(65)])assert.deepEqual(decompressUnityBlock(compressUnityLZ4(data),n,3),data);
 const data=new Uint8Array(310000);data.fill(66);data.set(random(2500),6000);
 for(const flags of [0x43,0x243,0x2c3]){
  const b=buildUnityFS({format:8,packer:'5.x.x',revision:'6000.2.7f2',nodes:[{off:0,len:data.length,name:'CAB-test',flags:4}],data,flags,blockFlags:[3,3,3]},new Map()),r=readUnityFS(b);
  assert.equal(r.flags,flags);assert.ok(r.blockFlags.every(x=>(x&63)===3));assert.deepEqual(r.data,data);assert.ok(b.length<data.length);
 }
 console.log('PASS original UnityFS LZ4 family and metadata placement preserved');
}

{
 const {buildUnityFS,readUnityFS}=await import('./site/unity/parsers/unityfs.js');
 const {scanBundleTextRows,makeRangeSource,writeRangeSource}=await import('./site/unity/parsers/bundle-textassets.js');
 const {crc32}=await import('./site/aio/zip.js');
 const u32=n=>{const a=Buffer.alloc(4);a.writeUInt32LE(n);return a},str=s=>{const a=Buffer.from(s);return Buffer.concat([u32(a.length),a,Buffer.alloc((4-a.length%4)%4)])};
 const nodes=[
  ['MonoBehaviour','Base',0,-1,0],['PPtr<GameObject>','m_GameObject',1,12,0],['UInt8','m_Enabled',1,1,0x4000],['PPtr<MonoScript>','m_Script',1,12,0],
  ['string','m_Name',1,-1,0],['string','m_text',1,-1,0],['PPtr<$TMP_FontAsset>','m_fontAsset',1,12,0],
  ['PPtr<$Material>','m_sharedMaterial',1,12,0],['float','m_fontSize',1,4,0],['UInt8','m_isRichText',1,1,0x4000],['string','m_InternalKey',1,-1,0]
 ];
 const offsets=new Map(),parts=[];let sp=0;
 const at=t=>{if(!offsets.has(t)){offsets.set(t,sp);const b=Buffer.from(t+'\0');parts.push(b);sp+=b.length;}return offsets.get(t)};
 const tree=Buffer.alloc(nodes.length*32);
 nodes.forEach(([type,name,level,size,flags],i)=>{const p=i*32;tree[p+2]=level;tree.writeUInt32LE(at(type),p+4);tree.writeUInt32LE(at(name),p+8);tree.writeInt32LE(size,p+12);tree.writeUInt32LE(flags,p+20)});
 const strings=Buffer.concat(parts),base=2048,h=Buffer.alloc(base);let p=48;const v=Buffer.from('6000.2.7f2\0');v.copy(h,p);p+=v.length+4;h[p++]=1;h.writeUInt32LE(1,p);p+=4;h.writeInt32LE(114,p);p+=39;h.writeUInt32LE(nodes.length,p);h.writeUInt32LE(strings.length,p+4);p+=8;tree.copy(h,p);p+=tree.length;strings.copy(h,p);p+=strings.length;h.writeUInt32LE(0,p);p+=4;
 const mk=t=>Buffer.concat([Buffer.alloc(28),str('internal_name'),str(t),Buffer.alloc(32),str('secret_key')]);
 const objs=[mk('Welcome, {0}!'),mk('こんにちは'),mk('v1.2.3'),mk('Option A')];h.writeUInt32LE(objs.length,p);p=Math.ceil((p+4)/4)*4;let off=0;objs.forEach((b,i)=>{h.writeBigInt64LE(BigInt(i+1),p);h.writeBigUInt64LE(BigInt(off),p+8);h.writeUInt32LE(b.length,p+16);p+=24;off+=b.length});
 h.writeUInt32BE(22,8);h.writeUInt32BE(base-48,20);h.writeBigUInt64BE(BigInt(base+off),24);h.writeBigUInt64BE(BigInt(base),32);
 const bin=new Uint8Array(Buffer.concat([h,...objs])),media=new Uint8Array(400000).fill(77),data=new Uint8Array(bin.length+media.length);data.set(bin);data.set(media,bin.length);
 const bundle=buildUnityFS({format:8,packer:'5.x.x',revision:'6000.2.7f2',nodes:[{off:0,len:bin.length,name:'CAB-display',flags:4},{off:bin.length,len:media.length,name:'CAB-display.resS',flags:0}],data,flags:0x243,blockFlags:[3]},new Map());
 const d=get('unity',bundle,'scene.bundle');assert.deepEqual(d.map(x=>x.quote),['Welcome, {0}!']);d[0].translated='Xin chào, {0}!';
 const out=put('unity',bundle,d);const r=readUnityFS(out);assert.ok(Buffer.from(r.data).includes(Buffer.from('Xin chào, {0}!'))&&Buffer.from(r.data).includes(Buffer.from('こんにちは'))&&Buffer.from(r.data).includes(Buffer.from('secret_key')));
 const scene=r.nodes[1];assert.deepEqual(r.data.subarray(scene.off,scene.off+scene.len),media);
 const blob=new Blob([bundle]),report=await scanBundleTextRows(blob);assert.deepEqual(report.rows.map(r=>r.s),['Welcome, {0}!']);
 const source=await makeRangeSource(blob,report,'scene.bundle'),rd=get('unity',source,'scene.bundle');rd[0].translated='Xin chào, {0}!';
 const patched=await writeRangeSource(blob,source,rd,(d,v)=>ENGINES.unity.core.invalid(d,v)),outBytes=new Uint8Array(await patched.blob.arrayBuffer());assert.equal(patched.outputCRC,crc32(readUnityFS(outBytes).data));assert.equal(patched.originalCRC,crc32(data));const rebuilt=readUnityFS(outBytes);assert.deepEqual(rebuilt.data.subarray(rebuilt.nodes[1].off),media);
 console.log('PASS typed TMP display text, placeholders, foreign rows and range media preservation');
}
{
 const {typedDisplayRows}=await import('./site/unity/parsers/typed-display.js');
 const u=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b},s=t=>{const b=Buffer.from(t);return Buffer.concat([u(b.length),b,Buffer.alloc((4-b.length%4)%4)])};
 const N=(name,type,children=[],size=-1,flags=0)=>({name,type,children,size,flags});
 const field=N('data','Field',[N('title','string'),N('value','string')]);
 const root=N('Base','MonoBehaviour',[N('fields','vector',[N('Array','Array',[N('size','int',[],4),field])])]);
 const raw=Buffer.concat([u(3),s('Dialogue Text'),s('This is the visible dialogue.'),s('Sequence'),s('Wait(1)'),s('Conditions'),s('HasItem("key")')]);
 const tree={kind:'dialoguedb',root},cls={className:'PixelCrushers.DialogueSystem.DialogueDatabase',assembly:'DialogueSystem'};
 assert.deepEqual(typedDisplayRows(raw,tree,114,cls,'').rows.map(x=>x.s),['This is the visible dialogue.']);
 assert.equal(typedDisplayRows(raw,tree,114,null,''),null);
 assert.equal(typedDisplayRows(raw,tree,114,{className:'FakeDatabase',assembly:'Assembly-CSharp'},''),null);
 console.log('PASS typed DialogueDatabase fields only; sequence, condition and unverified script excluded');
}
{
 const {typedDisplayRows}=await import('./site/unity/parsers/typed-display.js');
 const u=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b},s=t=>{const b=Buffer.from(t);return Buffer.concat([u(b.length),b,Buffer.alloc((4-b.length%4)%4)])};
 const N=(name,type,children=[],size=-1,flags=0)=>({name,type,children,size,flags});
 const root=N('Base','TextMesh',[N('m_Text','string'),N('m_Font','PPtr<Font>',[],12),N('m_CharacterSize','float',[],4),N('m_Name','string')]);
 const raw=Buffer.concat([s('Game over!'),Buffer.alloc(16),s('internal_name')]);
 assert.deepEqual(typedDisplayRows(raw,{kind:'textmesh',root},102,null,'').rows.map(x=>x.s),['Game over!']);
 assert.equal(typedDisplayRows(raw,{kind:'textmesh',root},114,null,''),null);
 console.log('PASS legacy Unity TextMesh class field only');
}

{
 const {typedDisplayRows,decodeDisplayTree}=await import('./site/unity/parsers/typed-display.js');
 const u=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b},s=t=>{const b=Buffer.from(t);return Buffer.concat([u(b.length),b,Buffer.alloc((4-b.length%4)%4)])};
 const N=(name,type,children=[],size=-1,flags=0)=>({name,type,children,size,flags});
 const record=N('data','DialogueRecord',[N('language','string'),N('dialogueText','string'),N('command','string'),N('textKey','string'),N('condition','string'),N('debugText','string')]);
 const root=N('Base','MonoBehaviour',[N('dialogues','vector',[N('Array','Array',[N('size','int',[],4),record])]),N('englishCaption','string'),N('japaneseCaption','string'),N('description','string'),N('internalText','string'),N('m_Name','string'),N('metadata','Record',[N('text','string')]),N('translations','LocaleMap',[N('en','string'),N('fr','string'),N('zh','string')])]);
 const raw=Buffer.concat([u(3),...[
 ['en','Welcome to the village!','StartScene()','intro_section','HasItem("key")','This is a debugging message.'],
 ['ja','こんにちは、村へようこそ！','Jump(2)','intro_section','HasItem("key")','This is a debugging message.'],
 ['vi','Chào mừng bạn đến làng!','Jump(2)','intro_section','HasItem("key")','This is a debugging message.']
 ].flatMap(r=>r.map(s)),s('Continue'),s('こんにちは'),s('Talk to the shopkeeper.'),s('Do not show this internal text.'),s('Quest database'),s('This is metadata, not a player line.'),s('Save your progress'),s('Enregistrez votre progression'),s('保存进度')]);
 const cls={className:'Game.StoryDialogueData',assembly:'Assembly-CSharp'};
 const tree={kind:'custom',root};
 assert.deepEqual(typedDisplayRows(raw,tree,114,cls,'').rows.map(r=>r.s),['Welcome to the village!','Continue','Talk to the shopkeeper.','Save your progress']);
 assert.equal(typedDisplayRows(raw,tree,114,null,''),null);
 assert.equal(typedDisplayRows(raw,tree,114,{className:'Game.DialogueController',assembly:'Assembly-CSharp'},''),null);
 assert.equal(typedDisplayRows(raw,tree,114,cls,'debug/story.asset'),null);
 assert.equal(typedDisplayRows(raw.subarray(0,-1),tree,114,cls,''),null);
 console.log('PASS custom typed dialogue class: explicit en column, foreign values and unsafe fields blocked');
}
{
 const {buildUnityFS,readUnityFS}=await import('./site/unity/parsers/unityfs.js');
 const {scanBundleTextRows,makeRangeSource,writeRangeSource}=await import('./site/unity/parsers/bundle-textassets.js');
 const u=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b},s=t=>{const b=Buffer.from(t);return Buffer.concat([u(b.length),b,Buffer.alloc((4-b.length%4)%4)])};
 const nodes=[
 ['MonoBehaviour','Base',0,-1,0],['PPtr<GameObject>','m_GameObject',1,12,0],['UInt8','m_Enabled',1,1,0x4000],['PPtr<MonoScript>','m_Script',1,12,0],['string','m_Name',1,-1,0],
 ['string','englishText',1,-1,0],['string','japaneseText',1,-1,0],['string','vietnameseText',1,-1,0],['string','condition',1,-1,0],['string','command',1,-1,0],['string','questId',1,-1,0]
 ];
 const offsets=new Map(),parts=[];let sp=0;const at=t=>{if(!offsets.has(t)){offsets.set(t,sp);const b=Buffer.from(t+'\0');parts.push(b);sp+=b.length;}return offsets.get(t)};
 const tree=Buffer.alloc(nodes.length*32);nodes.forEach(([type,name,level,size,flags],i)=>{const p=i*32;tree[p+2]=level;tree.writeUInt32LE(at(type),p+4);tree.writeUInt32LE(at(name),p+8);tree.writeInt32LE(size,p+12);tree.writeUInt32LE(flags,p+20)});
 for(const sfVersion of [22,23]){
 const strings=Buffer.concat(parts),h=Buffer.alloc(2048);let p=48;const ver=Buffer.from('2022.3.1f1\0');ver.copy(h,p);p+=ver.length+4;h[p++]=1;h.writeUInt32LE(2,p);p+=4;
 h.writeInt32LE(115,p);p+=23;
 if(sfVersion===23)p+=24;else p+=12; // omitted schema for MonoScript
 h.writeInt32LE(114,p);p+=39;
 if(sfVersion===23){
  p+=16;h.writeUInt32LE(20+tree.length+strings.length,p);p+=4;Buffer.from('mhtt').copy(h,p);p+=4;h.writeUInt32LE(23,p);p+=4;
 }
 h.writeUInt32LE(nodes.length,p);h.writeUInt32LE(strings.length,p+4);p+=8;tree.copy(h,p);p+=tree.length;strings.copy(h,p);p+=strings.length;
 if(sfVersion===23)p+=4; // empty referenced hash list
 h.writeUInt32LE(0,p);p+=4;
 const script=Buffer.concat([s('QuestData'),Buffer.alloc(20),s('QuestData'),s('Game'),s('Assembly-CSharp')]);
 const head=Buffer.alloc(28);head.writeBigInt64LE(10n,20);
 const body=Buffer.concat([head,s('Quest asset'),s('Find the lost sword.'),s('剣を探す'),s('Tìm thanh kiếm.'),s('HasItem("sword")'),s('StartQuest(2)'),s('quest_002')]);
 const objs=[script,body];h.writeUInt32LE(objs.length,p);p=Math.ceil((p+4)/4)*4;let off=0;objs.forEach((b,i)=>{h.writeBigInt64LE(BigInt(10+i),p);h.writeBigUInt64LE(BigInt(off),p+8);h.writeUInt32LE(b.length,p+16);h.writeUInt32LE(i,p+20);p+=24;off+=b.length});
 h.writeUInt32BE(sfVersion,8);h.writeUInt32BE(h.length-48,20);h.writeBigUInt64BE(BigInt(h.length+off),24);h.writeBigUInt64BE(BigInt(h.length),32);
 const data=new Uint8Array(Buffer.concat([h,...objs])),bundle=buildUnityFS({format:6,packer:'5.x.x',revision:'2022.3.1f1',nodes:[{off:0,len:data.length,flags:4,name:'CAB-custom'}],data},new Map());
 const extracted=get('unity',bundle,'Quest.bundle');assert.deepEqual(extracted.map(x=>x.quote),['Find the lost sword.']);
 extracted[0].translated='Tìm thanh kiếm bị mất.';const patched=put('unity',bundle,extracted);
 const expected=Buffer.concat([head,s('Quest asset'),s('Tìm thanh kiếm bị mất.'),s('剣を探す'),s('Tìm thanh kiếm.'),s('HasItem("sword")'),s('StartQuest(2)'),s('quest_002')]);
 const result=Buffer.from(readUnityFS(patched).data);assert.ok(result.includes(expected));assert.ok(result.includes(script));
 if(sfVersion===23){
  const corrupt=Buffer.from(data),magic=corrupt.indexOf(Buffer.from('mhtt'));assert.ok(magic>0);corrupt[magic]=0;
  assert.throws(()=>get('unity',new Uint8Array(corrupt),'story.assets'));
 }
 const {unityFilesFromArchive,isRawUnityAssetPath}=await import('./site/unity/unity-zip.js');
 const {buildZip}=await import('./site/aio/zip.js');
 assert.ok(isRawUnityAssetPath('Game_Data/mainData'));assert.ok(isRawUnityAssetPath('Game_Data/story_custom.assets'));assert.ok(isRawUnityAssetPath('Game_Data/Localization/Chinese/story.assets'));
 const zip=new Blob([buildZip([{name:'Game_Data/story_custom.assets',data},{name:'Game_Data/mainData',data}])]);
 const scanned=await unityFilesFromArchive(zip);
 assert.deepEqual(scanned.map(x=>x.path).sort(),['Game_Data/mainData','Game_Data/story_custom.assets']);
 assert.match(scanned.scanReport,/Assets: 2\/2/);
 for(const f of scanned)assert.deepEqual(get('unity',f.bytes,f.path).map(r=>r.quote),['Find the lost sword.']);
 const blob=new Blob([bundle]),report=await scanBundleTextRows(blob);assert.deepEqual(report.rows.map(r=>r.s),['Find the lost sword.']);
 const mark=await makeRangeSource(blob,report,'Quest.bundle'),rows=get('unity',mark,'Quest.bundle');rows[0].translated=extracted[0].translated;
 const range=await writeRangeSource(blob,mark,rows,(d,v)=>ENGINES.unity.core.invalid(d,v));assert.ok(Buffer.from(readUnityFS(new Uint8Array(await range.blob.arrayBuffer())).data).includes(expected));
 console.log('PASS verified custom MonoScript binary import, direct export and range export; untouched fields byte-identical, format '+sfVersion);
 }
}

{
 const {unityFilesFromArchive}=await import('./site/unity/unity-zip.js');const {buildZip}=await import('./site/aio/zip.js');
 const data=new TextEncoder().encode('key,English,Japanese\nmenu_button,Open the door,こんにちは\n');
 const files=Array.from({length:300},(_,i)=>({name:'Game_Data/StreamingAssets/Localization/English/dialogue_'+i+'.csv',data}));
 const r=await unityFilesFromArchive(new Blob([buildZip(files)]));assert.equal(r.length,300);assert.match(r.scanReport,/Văn bản: 300\/300/);
 console.log('PASS archive discovers all 300 loose localization files beyond old 256 limit');
}
{
 const {scanScenarioLines,scenarioCorpusLanguage,selectScenarioLines,writeScenarioLines}=await import('./site/unity/parsers/scenario-lines.js');
 const raw='#speaker=hero\r\n你好！\r\n#voice=voice_01\r\n  去商店吧。  \r\n#motion=idle\r\nflag=quest_01\r\nPlaySound(1)\r\n';
 const d=scanScenarioLines(raw,'ScenarioData/dialogue/example');
 assert.equal(scenarioCorpusLanguage([d]),'zh');
 const chosen=selectScenarioLines(d,'zh');assert.deepEqual(chosen.rows.map(r=>r.s),['你好！','去商店吧。']);
 const changes=chosen.rows.map((r,i)=>({...r,v:['Xin chào!','Đến cửa hàng nhé.'][i]}));
 assert.equal(writeScenarioLines(raw,chosen,changes),'#speaker=hero\r\nXin chào!\r\n#voice=voice_01\r\n  Đến cửa hàng nhé.  \r\n#motion=idle\r\nflag=quest_01\r\nPlaySound(1)\r\n');
 assert.throws(()=>writeScenarioLines(raw,chosen,[{...changes[0],v:'#motion=unsafe'}]));
 assert.throws(()=>writeScenarioLines(raw,chosen,[{...changes[0],start:0}]));
 assert.equal(scanScenarioLines(raw,'Unknown/debug_asset'),null);
 const en=scanScenarioLines('#speaker=hero\nHello there!\nWhere are you going?\nOpen the door.','ScenarioData/story/english');
 const ja=scanScenarioLines('#speaker=hero\nこんにちは、元気ですか？','ScenarioData/story/japanese');
 assert.equal(scenarioCorpusLanguage([d,en,ja]),'en');assert.equal(scenarioCorpusLanguage([ja]),'ja');
 assert.ok(!selectScenarioLines(d,'en'));
 console.log('PASS verified ScenarioData single-language fallback, English priority and exact command preservation');
}

{
 const {unityFilesFromArchive}=await import('./site/unity/unity-zip.js');
 const {buildZip}=await import('./site/aio/zip.js');
 const specimens=[
  ['strings.csv','Key,ID,Russian\r\nmenu,100,"Начать игру {0}"\r\n','ru','Начать игру {0}','Bắt đầu {0}'],
  ['localization.json','{"translations":{"ko":{"menu":"게임 시작","exit":"종료"}},"command":"DoNotChange()"}','ko','게임 시작','Bắt đầu'],
  ['Localization/French/strings.json','{"hello":"Bienvenue dans le jeu!","key":"internal_id"}','fr','Bienvenue dans le jeu!','Chào mừng'],
  ['Localization/Thai/menu.csv','Key,Thai\nmenu,เริ่มเกม\n','th','เริ่มเกม','Bắt đầu'],
 ];
 for(const [path,raw,lang,original,vi] of specimens){
  const d=get('unity',raw,path);assert.equal(d[0].quote,original,path);assert.ok(d.every(x=>x.location.lang===lang));
  d[0].translated=vi;assert.ok(put('unity',raw,d,'\n',undefined,path).includes(vi));assert.equal(put('unity',raw,d.map(x=>({...x,translated:null})),'\n',undefined,path),raw);
  const files=await unityFilesFromArchive(new Blob([buildZip([{name:'Game_Data/StreamingAssets/'+path,data:raw}])]));assert.equal(files.length,1);assert.equal(files[0].lang,lang);
 }
 const both=await unityFilesFromArchive(new Blob([buildZip([{name:'Game_Data/StreamingAssets/Localization/Russian/strings.csv',data:specimens[0][1]},{name:'Game_Data/StreamingAssets/Localization/English/strings.csv',data:'Key,English\nmenu,Start game\n'}])]));assert.ok(both.every(x=>x.lang==='en'));
 await assert.rejects(()=>unityFilesFromArchive(new Blob([buildZip([{name:'Game_Data/StreamingAssets/Localization/Russian/strings.csv',data:specimens[0][1]},{name:'Game_Data/StreamingAssets/Localization/Thai/strings.csv',data:specimens[3][1]}])])));
 assert.deepEqual(get('unity','{"localizations":{"fr":{"text":"Bonjour"},"de":{"text":"Willkommen"}}}','strings.json'),[]);
 const {scanScenarioLines,scenarioCorpusLanguage}=await import('./site/unity/parsers/scenario-lines.js');
 assert.equal(scenarioCorpusLanguage([scanScenarioLines('#speaker=npc\n게임을 시작합니다.\n다음 장소로 가세요.','ScenarioData/story')]),'ko');
 assert.deepEqual(get('unity','Key,Text\nmenu,게임 시작\nexit,게임을 종료합니다\n','strings.csv').map(r=>r.location.lang),['ko','ko']);
 assert.deepEqual(get('unity','{"dialogue":["Привет мой друг.","Добро пожаловать в игру."]}','dialogue.json').map(r=>r.location.lang),['ru','ru']);
 assert.deepEqual(get('unity','{"dialogue":["Bienvenue dans le jeu.","Willkommen im Spiel."]}','dialogue.json'),[]);
 console.log('PASS Auto single foreign language CSV/JSON/archive round trips and English precedence; mixed foreign rejected');
}
