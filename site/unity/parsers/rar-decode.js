import createModule from './vendor/libarchive/libarchive.js';
import {crc32} from '../../aio/zip.js';
// Extract only a single bounded non-solid RAR member, supplied as a tiny
// standalone archive by rar5.js. Verify decoded payload against original CRC.
export async function decodeRarMember(blob,expected){
 const m=await createModule({print:()=>{},printErr:()=>{},locateFile:f=>new URL('./vendor/libarchive/'+f,import.meta.url).href});
 const src=new Uint8Array(await blob.arrayBuffer());let ptr=0,a=0,out=0;
 try{
  ptr=m._malloc(src.length);if(!ptr)throw Error('Không đủ bộ nhớ để giải nén RAR.');
  m.HEAPU8.set(src,ptr);
  a=m.cwrap('archive_open','number',['number','number','string','string'])(ptr,src.length,null,'en_US.UTF-8');
  const e=a&&m._get_next_entry(a);
  if(!e||m._archive_entry_filetype(e)!==32768||m._archive_entry_is_encrypted(e)||m._archive_entry_size(e)!==expected.length)throw Error('Không đọc được mục RAR an toàn.');
  if(m.cwrap('archive_entry_pathname','string',['number'])(e).replaceAll('\\','/')!==expected.path)throw Error('Tên mục RAR không khớp.');
  out=m._get_filedata(a,expected.length);if(out<=0)throw Error('Không giải nén được mục RAR.');
  const bytes=m.HEAPU8.slice(out,out+expected.length);if(bytes.length!==expected.length||crc32(bytes)!==expected.crc)throw Error('CRC RAR không khớp.');
  return bytes;
 }finally{if(out>0)m._free(out);if(a)m._archive_close(a);if(ptr)m._free(ptr)}
}
