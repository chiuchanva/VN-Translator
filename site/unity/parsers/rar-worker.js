import {decodeRarMember} from './rar-decode.js';
self.onmessage=async({data:{blob,expected}})=>{
 try{const bytes=await decodeRarMember(blob,expected);self.postMessage({bytes},[bytes.buffer]);}
 catch(e){self.postMessage({error:String(e.message||e)});}
};
