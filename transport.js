/* Public parent only; no staff RPC or PII in URLs. */
(() => {
'use strict';
const VERSION='1.9.1', allowed=new Set(['ping','parentBoot','parentVerify','parentCreate']);
const originPattern=/^https:\/\/(?:script\.google\.com|script\.googleusercontent\.com|[a-z0-9-]+-script\.googleusercontent\.com)$/;
let url,channel=null,preparing=null,frame=null,sender=null,senderOrigin='',nonce='',bridgePromise=null,bridgeResolve=null,bridgeReject=null,bridgeTimer=null,serial=0;
const requests=new Map();
function endpoint(){
 if(url)return url;
 const u=new URL(PARENT_WEB_APP_URL.trim());
 if(u.protocol!=='https:'||u.hostname!=='script.google.com'||!/^\/(?:a\/macros\/[^/]+|macros)\/s\/[\w-]+\/exec$/.test(u.pathname)||u.username||u.password)throw Error('Deployment URL is not configured.');
 u.pathname=u.pathname.replace(/^\/a\/macros\/[^/]+\//,'/macros/');u.search='';u.hash='';return url=u.href;
}
class TransportError extends Error{}
class ApplicationError extends Error{}
async function direct(action,payload,ms){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),ms);
 try{
  const res=await fetch(endpoint(),{method:'POST',mode:'cors',credentials:'omit',redirect:'follow',cache:'no-store',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({version:VERSION,action,payload}),signal:ctrl.signal});
  if(!res.ok)throw new TransportError('HTTP '+res.status);
  const val=await res.json();
  if(!val||val.version!==VERSION||typeof val.ok!=='boolean')throw new TransportError('Deployment version mismatch');
  if(!val.ok)throw new ApplicationError(String(val.error||'Request failed'));
  return val.data;
 }catch(e){if(e instanceof ApplicationError)throw e;throw new TransportError('Direct connection unavailable');}
 finally{clearTimeout(timer);}
}
function belongs(source){try{for(let i=0;source&&source!==window&&i<8;i++){if(source===frame?.contentWindow)return true;const p=source.parent;if(p===source)break;source=p;}}catch(e){}return false;}
window.addEventListener('message',e=>{
 const d=e.data;if(!d||!originPattern.test(e.origin)||!belongs(e.source)||d.version!==VERSION)return;
 if(d.type==='sts:bridge-hello'&&typeof d.nonce==='string'&&d.nonce.length<=100){
  if(sender&&sender!==e.source)return;
  sender=e.source;senderOrigin=e.origin;nonce=d.nonce;
  sender.postMessage({type:'sts:bridge-allow',nonce,version:VERSION},senderOrigin);return;
 }
 if(e.source!==sender||e.origin!==senderOrigin||d.nonce!==nonce)return;
 if(d.type==='sts:bridge-ready'){clearTimeout(bridgeTimer);bridgeResolve?.();return;}
 if(d.type==='sts:bridge-result'&&typeof d.ok==='boolean'){
  const req=requests.get(d.id);if(!req)return;requests.delete(d.id);clearTimeout(req.timer);
  d.ok?req.resolve(d.value):req.reject(new ApplicationError(String(d.value||'Request failed')));
 }
});
function resetBridge(){
 clearTimeout(bridgeTimer);frame?.remove();frame=null;sender=null;senderOrigin='';nonce='';bridgePromise=null;bridgeResolve=null;bridgeReject=null;
}
function connectBridge(){
 if(bridgePromise)return bridgePromise;
 bridgePromise=new Promise((resolve,reject)=>{
  bridgeResolve=resolve;bridgeReject=reject;
  frame=document.createElement('iframe');frame.title='Secure parent connection';frame.setAttribute('aria-hidden','true');frame.tabIndex=-1;frame.style.cssText='position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;border:0';
  const u=new URL(endpoint());u.searchParams.set('mode','parent');u.searchParams.set('embed','1');u.searchParams.set('bridge','1');frame.src=u.href;
  bridgeTimer=setTimeout(()=>{resetBridge();reject(new TransportError('Google connection unavailable'));},20000);
  document.body.appendChild(frame);
 });
 return bridgePromise;
}
async function bridged(action,payload,ms){
 await connectBridge();
 return new Promise((resolve,reject)=>{
  const id=String(++serial),timer=setTimeout(()=>{requests.delete(id);reject(new TransportError('Google connection timed out'));},ms);
  requests.set(id,{resolve,reject,timer});
  try{sender.postMessage({type:'sts:bridge-rpc',nonce,version:VERSION,id,action,payload},senderOrigin);}
  catch(e){clearTimeout(timer);requests.delete(id);reject(new TransportError('Google connection unavailable'));}
 });
}
async function prepare(){
 if(channel)return channel;
 if(preparing)return preparing;
 preparing=(async()=>{
  // Probe only a non-sensitive ping. No ID/DOB or form fields are transmitted until a channel is selected.
  try{const p=await direct('ping',{},5000);if(p?.ok&&p.version===VERSION){console.info('STS parent connection: direct');return channel='direct';}}
  catch(e){}
  await connectBridge();console.info('STS parent connection: Google bridge');return channel='bridge';
 })();
 try{return await preparing;}finally{preparing=null;}
}
function warm(){void prepare().catch(()=>{});}
async function call(action,payload={}){
 if(!allowed.has(action))throw Error('Access denied');
 const started=Date.now(),write=action==='parentCreate',ms=write?90000:45000;
 try{
  const selected=await prepare();
  const result=selected==='direct'?await direct(action,payload,ms):await bridged(action,payload,ms);
  console.info('STS parent '+action+' '+(Date.now()-started)+' ms '+selected);return result;
 }catch(e){
  if(e instanceof ApplicationError)throw e;
  // Never replay a verification or save automatically; a request may already have executed.
  if(channel==='direct'){channel='bridge';void connectBridge().catch(()=>{channel=null;});}
  else{channel=null;if(bridgePromise)resetBridge();}
  throw Error(write?'ยังไม่สามารถยืนยันผลการบันทึก กรุณาตรวจสอบอีเมลหรือรายการเดิมก่อนกดซ้ำ / Save status unknown; check the record before retrying.':'ไม่สามารถเชื่อมต่อระบบได้ กรุณากดตรวจสอบอีกครั้ง / Connection failed. Please try again.');
 }
}
window.STS_PARENT_TRANSPORT={warm,call};
})();
