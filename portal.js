'use strict';
const frame=document.querySelector('#form-frame'),statusText=document.querySelector('#status'),retry=document.querySelector('#retry'),spinner=document.querySelector('#spinner');
const GOOGLE_ORIGIN=/^https:\/\/(?:script\.google\.com|script\.googleusercontent\.com|[a-z0-9-]+-script\.googleusercontent\.com)$/;
let sender=null,senderOrigin='',nonce='',timer=null,slowTimer=null,ready=false;
function belongsToFrame(source){try{for(let i=0;source&&source!==window&&i<8;i++){if(source===frame.contentWindow)return true;const p=source.parent;if(p===source)break;source=p;}}catch(e){}return false;}
function showError(text){spinner.hidden=true;retry.hidden=false;statusText.className='notice';statusText.textContent=text;}
function start(){
 clearTimeout(timer);clearTimeout(slowTimer);sender=null;senderOrigin='';nonce='';ready=false;document.body.classList.remove('portal-ready');spinner.hidden=false;retry.hidden=true;
 statusText.className='';statusText.textContent='กำลังเตรียมแบบฟอร์ม… / Preparing the form…';
 try{
  const u=new URL(PARENT_WEB_APP_URL.trim());
  if(u.protocol!=='https:'||u.hostname!=='script.google.com'||!/^\/(?:a\/macros\/[^/]+|macros)\/s\/[\w-]+\/exec$/.test(u.pathname)||u.username||u.password)throw Error('Invalid deployment URL');
  // The same deployment ID via the standard public route; access policy is still enforced by Google.
  u.pathname=u.pathname.replace(/^\/a\/macros\/[^/]+\//,'/macros/');
  u.search='';u.hash='';u.searchParams.set('mode','parent');u.searchParams.set('embed','1');frame.src=u.href;
  slowTimer=setTimeout(()=>{if(!ready)statusText.textContent='กำลังรอ Google Apps Script เปิดหน้าแบบฟอร์ม (ยังไม่เกี่ยวกับฐานข้อมูลนักเรียน) / Waiting for Google Apps Script to open the form.';},8000);
  timer=setTimeout(()=>{if(!ready)showError('ยังเปิดแบบฟอร์มไม่ได้ กรุณาลองใหม่ หากยังไม่ได้ให้แจ้งโรงเรียนตรวจสอบสิทธิ์ Deployment (Anyone) และ Version 1.5 / Form unavailable. Retry or contact the school.');},20000);
 }catch(e){showError('ผู้ดูแลยังไม่ได้ตั้งค่า URL ระบบอย่างถูกต้อง / Deployment URL is not configured.');}
}
window.addEventListener('message',e=>{
 const d=e.data;if(!d||typeof d!=='object'||!GOOGLE_ORIGIN.test(e.origin)||!belongsToFrame(e.source))return;
 if(d.type==='sts:hello'&&d.version!=='1.5'){clearTimeout(timer);clearTimeout(slowTimer);showError('Version ไม่ตรงกัน: GitHub 1.5 / Apps Script '+String(d.version||'ไม่ทราบ')+' กรุณาแจ้งโรงเรียนอัปเดต Deployment');return;}
 if(d.type==='sts:hello'&&typeof d.nonce==='string'&&d.nonce.length<=100&&d.version==='1.5'){
  if(ready||sender&&sender!==e.source)return;
  sender=e.source;senderOrigin=e.origin;nonce=d.nonce;
  sender.postMessage({type:'sts:allow',nonce},senderOrigin);return;
 }
 if(d.type==='sts:ready'&&e.source===sender&&e.origin===senderOrigin&&d.nonce===nonce&&d.version==='1.5'){
  ready=true;clearTimeout(timer);clearTimeout(slowTimer);document.body.classList.add('portal-ready');spinner.hidden=true;retry.hidden=true;
 }
});
retry.addEventListener('click',start);start();
