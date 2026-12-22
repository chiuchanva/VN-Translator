// BOM-aware decoding only. Never interpret arbitrary null-containing binary
// files as UCS-2 or guess an encoding solely from byte frequency.
export function decodeUnityText(input){
 const b=input instanceof Uint8Array?input:new Uint8Array(input);
 const encoding=b[0]===0xff&&b[1]===0xfe?'utf-16le':b[0]===0xfe&&b[1]===0xff?'utf-16be':'utf-8';
 if(encoding!=='utf-8'&&b.length%2)throw Error('Tệp UTF-16 bị cắt.');
 const text=new TextDecoder(encoding,{fatal:true,ignoreBOM:true}).decode(b);
 if(text.includes('\0')||/[\u0001-\u0008\u000b\u000c\u000e-\u001f]/.test(text))throw Error('Tệp nhị phân hoặc có ký tự điều khiển không hỗ trợ.');
 return {text,encoding};
}
export function encodeUnityText(text,encoding='utf-8'){
 if(encoding==='utf-8')return new TextEncoder().encode(text);
 if(encoding!=='utf-16le'&&encoding!=='utf-16be')throw Error('Mã hóa text chưa hỗ trợ.');
 const b=new Uint8Array(text.length*2),d=new DataView(b.buffer);
 for(let i=0;i<text.length;i++)d.setUint16(i*2,text.charCodeAt(i),encoding==='utf-16le');
 return b;
}
