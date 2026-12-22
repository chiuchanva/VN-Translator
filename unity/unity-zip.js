import {chooseSourceLocale,exactPathLocale} from './parsers/single-locale.js';
import {crc32} from '../aio/zip.js';
import {readRar5Directory,isRar5} from './parsers/rar5.js';
import {chooseUnityLocalizationPaths} from './localization-paths.js';
import {isUnityFS} from './parsers/unityfs.js';
import {decodeUnityText} from './parsers/text-encoding.js';
import {bundleRows,structuredAssetRows,scanBundleTextRows,makeRangeSource,parseRangeSource} from './parsers/bundle-textassets.js';
import {assetRows} from './parsers/unity-assets.js';
import {readNaninovelProject,readLargeTextProject,readLargeTextCapture} from './parsers/naninovel-large.js';
import {plausibleLoosePath,detectStructuredText,pathLanguage} from './parsers/structured-text.js';
export {plausibleLoosePath};
const scriptBundle=/(?:^|\/)(?:t\d+[a-z]?|[^/]*(?:text|locali[sz]ation|scenario|dialogue|dialog|script|stringtable)[^/]*)\.(?:bin|bundle|unity3d|ab|assetbundle)$/i;
const addressables=/(?:^|\/)(?:StreamingAssets\/aa|aa|Addressables)(?:\/|$)/i;
export function isScenarioBundlePath(path){
 const p=String(path).replaceAll('\\','/');
 if(/(?:^|\/)(?:data\.unity3d|catalog\.bin)$/i.test(p))return false;
 if(/(?:monoscripts|unitybuiltinassets|shaders|textures|sprites|audio|video)[^/]*\.(?:bundle|ab|assetbundle|bin)$/i.test(p))return false;
 return scriptBundle.test(p)||/\.(?:bundle|ab|assetbundle|unity3d)$/i.test(p)||addressables.test(p)&&/(?:\.(?:bin|bytes)$|(?:^|\/)[0-9a-f]{16,64}$)/i.test(p);
}
// PC-style data discovery: these files can contain serialized objects even
// when their base name is not "resources" or "sharedassets".
export function isRawUnityAssetPath(path){
 const p=String(path).replaceAll('\\','/');
 return (pathLanguage(p)!=='other'||!!exactPathLocale(p))&&(/\.assets$/i.test(p)||/(?:^|\/)(?:mainData|globalgamemanagers|level\d+)$/i.test(p));
}
function scanRank(path){const lang=pathLanguage(path);return (lang==='en'?0:lang==='ja'?4:2)+(scriptBundle.test(path)?0:1)}
// ZIP/APK is a container only. We never execute game code or modify APK signatures.
export const assetLimit=96*1024*1024;
const csvLimit=16*1024*1024, csvTotalLimit=32*1024*1024;
function safePath(path){
 return path&&!path.startsWith('/')&&!path.includes('\\')&&!/[\x00-\x1f:]/.test(path)&&path.split('/').every(p=>p&&p!=='.'&&p!=='..')&&!/(?:^|\/)__MACOSX(?:\/|$)/i.test(path);
}
async function readDirectory(file){
 const read=async(at,size)=>{
  if(!Number.isSafeInteger(at)||!Number.isSafeInteger(size)||at<0||size<0||at+size>file.size)throw Error('ZIP có vị trí dữ liệu không hợp lệ.');
  const b=await file.slice(at,at+size).arrayBuffer();
  if(b.byteLength!==size)throw Error('Tệp ZIP bị cắt.');
  return new DataView(b);
 };
 const tailSize=Math.min(file.size,65557),tail=await read(file.size-tailSize,tailSize);
 let p=tail.byteLength-22;
 while(p>=0&&(tail.getUint32(p,true)!==0x06054b50||p+22+tail.getUint16(p+20,true)!==tail.byteLength))p--;
 if(p<0||tail.getUint32(p+4,true)||tail.getUint16(p+8,true)!==tail.getUint16(p+10,true))throw Error('ZIP thiếu dữ liệu hoặc được chia thành nhiều phần.');
 const size=tail.getUint32(p+12,true),offset=tail.getUint32(p+16,true),count=tail.getUint16(p+10,true);
 if(count===65535||size>16*1024*1024||offset+size>file.size-tailSize+p)throw Error('Thư mục ZIP quá lớn hoặc dùng ZIP64. Hãy giải nén và mở tệp dữ liệu riêng.');
 const cd=await read(offset,size),dec=new TextDecoder('utf-8',{fatal:true}),entries=[];let seen=0;
 for(let i=0;i<size;){
  if(i+46>size||cd.getUint32(i,true)!==0x02014b50)throw Error('Cấu trúc ZIP lỗi.');
  const n=cd.getUint16(i+28,true),next=i+46+n+cd.getUint16(i+30,true)+cd.getUint16(i+32,true);
  if(next>size)throw Error('Tên tệp ZIP bị cắt.');
  const bytes=new Uint8Array(cd.buffer,i+46,n);
  let path;
  try{path=dec.decode(bytes).replaceAll('\\','/')}catch{path=''}
  if(safePath(path)){
   entries.push({path,flags:cd.getUint16(i+8,true),method:cd.getUint16(i+10,true),crc:cd.getUint32(i+16,true),packed:cd.getUint32(i+20,true),length:cd.getUint32(i+24,true),pos:cd.getUint32(i+42,true)});
  }
  i=next;seen++;
 }
 if(seen!==count)throw Error('Số mục ZIP không khớp.');
 async function inflate(e,limit){
  const {flags,method,crc,packed,length,pos}=e;
  if(flags&1||![0,8].includes(method)||length>limit||!length||packed===0xffffffff||pos===0xffffffff)throw Error('Định dạng ZIP hoặc kích thước tệp không hỗ trợ: '+e.path);
  const local=await read(pos,30);
  const nameSize=local.getUint16(26,true),from=pos+30+nameSize+local.getUint16(28,true);
  if(local.getUint32(0,true)!==0x04034b50||local.getUint16(8,true)!==method||from+packed>offset)throw Error('ZIP có vị trí tệp không hợp lệ.');
  const localName=dec.decode(new Uint8Array((await read(pos+30,nameSize)).buffer)).replaceAll('\\','/');
  if(localName!==e.path)throw Error('Tên tệp ZIP không khớp.');
  let stream=file.slice(from,from+packed).stream();
  if(method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));
  const bytes=new Uint8Array(length),reader=stream.getReader();
  let at=0;
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   if(at+value.length>length){await reader.cancel();throw Error('Sai kích thước tệp trong ZIP.')}
   bytes.set(value,at);at+=value.length;
  }
  if(at!==length||crc32(bytes)!==crc)throw Error('ZIP lỗi hoặc không đầy đủ: '+e.path);
  return bytes;
 }
 async function storedBlob(e){
  if(e.method!==0||e.flags&1||e.packed!==e.length)throw Error('Gói dữ liệu lớn này cần được giải nén trước.');
  const local=await read(e.pos,30);const n=local.getUint16(26,true),at=e.pos+30+n+local.getUint16(28,true);
  if(local.getUint32(0,true)!==0x04034b50||local.getUint16(8,true)!==0||at+e.length>offset)throw Error('Vị trí gói Unity không hợp lệ.');
  const localName=dec.decode(new Uint8Array((await read(e.pos+30,n)).buffer)).replaceAll('\\','/');
  if(localName!==e.path)throw Error('Tên tệp ZIP không khớp.');
  return file.slice(at,at+e.length);
 }
 return {entries,inflate,storedBlob};
}
export async function unityFilesFromArchive(file,onProgress=async()=>{}){
 const rar=await isRar5(file)||/\.rar$/i.test(file.name||'');
 await onProgress(rar?"Đang đọc danh sách RAR…":"Đang đọc danh sách tệp APK/ZIP…");
 const {entries,inflate,storedBlob}=rar?await readRar5Directory(file,onProgress):await readDirectory(file);
 let oldPaths=[];try{oldPaths=chooseUnityLocalizationPaths(entries.map(e=>e.path))}catch{}
 const oldSet=new Set(oldPaths),loose=[],bundles=[],errors=[];let total=0,bytesTotal=0,scanned=0,attempted=0,partial=0,notEditable=0,notEditableRows=0;
 const candidates=entries.filter(e=>oldSet.has(e.path)||plausibleLoosePath(e.path)).sort((a,b)=>Number(oldSet.has(b.path))-Number(oldSet.has(a.path))||Number(pathLanguage(b.path)==='en')-Number(pathLanguage(a.path)==='en'));
 let textScanned=0,textRead=0,assetsRead=0,assetCandidates=0;
 for(const e of candidates){
  if(++textScanned===1||textScanned%8===0)await onProgress("Đang kiểm tra tệp văn bản "+textScanned+"/"+candidates.length+"…");
  if(e.length>csvLimit||total+e.length>csvTotalLimit)continue;
  try{const bytes=await inflate(e,csvLimit);textRead++;const decoded=decodeUnityText(bytes),raw=decoded.text;const desc=detectStructuredText(raw,e.path);
   if(desc){loose.push({path:e.path,bytes,kind:'text',lang:desc.lang,encoding:decoded.encoding});total+=e.length}
  }catch{}
 }
 // Prefer the original explicit English localization roots, but keep other
 // recognized text sources in the same language (not game settings/assets).
 
 const bundleCandidates=entries.filter(e=>isScenarioBundlePath(e.path)&&(pathLanguage(e.path)!=='other'||!!exactPathLocale(e.path)));
 const scan=bundleCandidates.sort((a,b)=>scanRank(a.path)-scanRank(b.path)||a.length-b.length);
 for(const e of scan){
  attempted++;
  if(attempted===1||attempted%4===0||attempted===scan.length)await onProgress("Đang quét gói Unity "+attempted+"/"+scan.length+"…");
  try{
   // APK normally stores UnityFS entries uncompressed: range reads can
   // inspect even a huge scene bundle without allocating its media.
   let bytes=null,blob;
   if(e.method===0)blob=await storedBlob(e);
   else if(e.length<=assetLimit){bytes=await inflate(e,assetLimit);blob=new Blob([bytes])}
   else continue; // large ZIP-deflated files require unpacking separately
   const report=await scanBundleTextRows(blob);
   if(!report.nodesRead)continue;
   scanned++;
   if(report.nodesUnread||report.objectsUnread)partial++;
   let rows=report.rows;const declared=exactPathLocale(e.path)||pathLanguage(e.path);
   if(declared&&declared!=='other')rows=rows.filter(r=>r.lang===declared);
   if(!rows.length)continue;
   // Keep an explicit distinction between scanning and safe direct rewrite:
   // the existing writer operates on complete bounded bundles.
   if(e.length>64*1024*1024||report.rawSize>64*1024*1024||bytesTotal+e.length>96*1024*1024){
    const virtualSource=e.length<=assetLimit&&bytesTotal+e.length<=128*1024*1024?await makeRangeSource(blob,report,e.path):null;
    if(virtualSource){const source=parseRangeSource(virtualSource),remaining=rows.length-source.rows.length;bundles.push({path:e.path,virtualSource,bundleBlob:blob,kind:'range',lang:chooseSourceLocale(source.rows.map(r=>r.lang))});bytesTotal+=e.length;if(remaining>0){notEditable++;notEditableRows+=remaining}}
    else{notEditable++;notEditableRows+=rows.length}
    continue;
   }
   if(!bytes)bytes=await inflate(e,64*1024*1024);
   let verified=bundleRows(bytes);if(declared&&declared!=='other')verified=verified.filter(r=>r.lang===declared);
   if(!verified.length){notEditable++;notEditableRows+=rows.length;continue}
   const lang=chooseSourceLocale(verified.map(r=>r.lang));bytesTotal+=bytes.length;bundles.push({path:e.path,bytes,kind:'bundle',lang});
  }catch{}
 }
 const combined=[...loose,...bundles];
 const large=entries.find(e=>/(?:^|\/)data\.unity3d$/i.test(e.path));
 // If an English loose/bundle source exists, the normal localized data takes
 // priority. If not, also try the structured player bundle and its text assets.
 if(large){
  await onProgress(large.method===0?"Đang đọc data.unity3d…":"Đang giải nén data.unity3d ("+Math.ceil(large.length/1048576)+" MB)…");
  try{
   const bundleBlob=large.method===0?await storedBlob(large):new Blob([await inflate(large,64*1024*1024)]);
   await onProgress("Đang nhận diện bảng ngôn ngữ trong data.unity3d…");
   try{const virtualSource=await readNaninovelProject(bundleBlob);const schema=JSON.parse(virtualSource.slice(virtualSource.indexOf('\n')+1));combined.push({path:large.path,virtualSource,bundleBlob,kind:'naninovel',lang:schema.targetLocale||'en'})}
   catch(err){errors.push(err.message);
    try{const virtualSource=await readLargeTextProject(bundleBlob),schema=JSON.parse(virtualSource.slice(virtualSource.indexOf('\n')+1));combined.push({path:large.path,virtualSource,bundleBlob,kind:schema.rows.length?'naninovel':'filtered',lang:schema.rows.length?schema.targetLocale:null,uiOnly:schema.objects.length>0&&schema.objects.every(o=>o.kind==='ui')})}catch(e){errors.push(e.message)}
    if(!combined.some(x=>x.path===large.path&&x.lang)){
     try{const report=await scanBundleTextRows(bundleBlob),virtualSource=await makeRangeSource(bundleBlob,report,large.path);if(virtualSource){const schema=parseRangeSource(virtualSource);combined.push({path:large.path,virtualSource,bundleBlob,kind:'range',lang:chooseSourceLocale(schema.rows.map(r=>r.lang))});}}catch(e){errors.push(e.message)}
    }
    if(!combined.some(x=>x.lang&&!x.uiOnly))try{const virtualSource=await readLargeTextCapture(bundleBlob),schema=JSON.parse(virtualSource.slice(virtualSource.indexOf('\n')+1));combined.push({path:'BepInEx/Translation/vi/Text/UnityLocalizer.txt',virtualSource,kind:'capture',lang:schema.lang})}catch(e){errors.push(e.message)}
   }
  }catch(e){errors.push(e.message)}
 }
 // Some Unity PC/APK layouts contain standalone level and sharedassets files.
 // Probe exact known text schemas; never extract every arbitrary code string.
 {
  const rawAssets=entries.filter(e=>isRawUnityAssetPath(e.path));assetCandidates=rawAssets.length;
  rawAssets.sort((a,b)=>scanRank(a.path)-scanRank(b.path)||a.length-b.length);
  let read=0;let assetsScanned=0;for(const e of rawAssets){
   if(++assetsScanned===1||assetsScanned%4===0)await onProgress("Đang kiểm tra assets "+assetsScanned+"/"+rawAssets.length+"…");
   if(e.length>assetLimit||read+e.length>128*1024*1024)continue;read+=e.length;
   try{const bytes=await inflate(e,assetLimit);let rows=[];try{rows=assetRows(bytes)}catch{}if(!rows.length)rows=structuredAssetRows(bytes);assetsRead++;const declared=exactPathLocale(e.path)||pathLanguage(e.path);if(declared&&declared!=='other')rows=rows.filter(r=>r.lang===declared);
    if(rows.length)combined.push({path:e.path,bytes,kind:'assets',lang:chooseSourceLocale(rows.map(r=>r.lang))})
   }catch{}
  }
 }
 if(combined.length){
  const lang=chooseSourceLocale(combined.map(x=>x.lang));if(!lang&&combined.some(x=>x.lang))throw Error('Nhiều ngôn ngữ nguồn không có English/Japanese; hãy chọn thư mục ngôn ngữ cần dịch.');const result=combined.filter(x=>x.lang===lang||x.kind==='filtered');
  const manifests=entries.filter(e=>/(?:^|\/)content-manifest\.json$/i.test(e.path));
  if(result.some(x=>['bundle','range'].includes(x.kind))&&manifests.length===1){const e=manifests[0];result.push({path:e.path,bytes:await inflate(e,4*1024*1024),kind:'manifest'})}
  const catalogs=entries.filter(e=>/(?:^|\/)aa\/catalog\.bin$/i.test(e.path));
  if(result.some(x=>['bundle','range'].includes(x.kind)&&/(?:^|\/)aa\//i.test(x.path))&&catalogs.length===1&&catalogs[0].length<=4*1024*1024){const e=catalogs[0];result.push({path:e.path,bytes:await inflate(e,4*1024*1024),kind:'addressablesCatalog'})}
  const remaining=bundleCandidates.length-scanned;
  const report='Quét '+scanned+'/'+bundleCandidates.length+' gói Unity (đọc cấu trúc từng phần).'+(remaining?' '+remaining+' gói chưa đọc được (định dạng hoặc nén archive).':'')+(partial?' '+partial+' gói có một phần cấu trúc chưa hỗ trợ.':'')+(notEditable?' '+notEditable+' gói có '+notEditableRows+' mục văn bản nhưng chưa thể xuất sửa an toàn.':'');
  const coverage=(candidates.length?' Văn bản: '+textRead+'/'+candidates.length+' tệp đã đọc.':'')+(assetCandidates?' Assets: '+assetsRead+'/'+assetCandidates+' tệp đã kiểm tra.':'');
  Object.defineProperty(result,'scanReport',{value:report+coverage+' Tìm thấy '+result.filter(x=>['text','bundle','range','assets','naninovel','capture'].includes(x.kind)).length+' nguồn ngôn ngữ; không coi số này là toàn bộ text game.'});
  return result;
 }
 
 throw Error('Đã đọc '+textRead+'/'+candidates.length+' tệp văn bản, '+assetsRead+'/'+assetCandidates+' tệp assets, '+scanned+' / '+scan.length+' gói Unity và '+(large?'data.unity3d':'không có data.unity3d')+'. '+(errors.at(-1)||'Chưa thấy bảng English/Japanese an toàn. Có thể cần từ điển XUnity thu khi chạy game.'));

}
// Compatibility entry used by older integrations: explicit assets-only extraction.
export async function unityFromZip(file){
 const {entries,inflate}=await readDirectory(file);
 const assets=entries.filter(e=>/(?:^|\/)resources\.assets$/i.test(e.path));
 if(assets.length!==1)throw Error('Cần đúng một resources.assets trong ZIP.');
 return {path:assets[0].path,bytes:await inflate(assets[0],assetLimit)};
}
