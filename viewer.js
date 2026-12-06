(async()=>{
 const status=document.querySelector('#status'), frame=document.querySelector('iframe');
 const cache=new Map(), origin='https://preview.invalid';
 const types={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',svg:'image/svg+xml',woff:'font/woff',woff2:'font/woff2',ttf:'font/ttf',css:'text/css',js:'text/javascript',mp4:'video/mp4',pdf:'application/pdf'};
 let map,key;
 async function decrypt(name){
   const response=await fetch(name);
   if(!response.ok)throw Error('fetch');
   const encrypted=new Uint8Array(await response.arrayBuffer());
   const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:encrypted.subarray(0,12)},key,encrypted.subarray(12));
   return new Response(new Blob([clear]).stream().pipeThrough(new DecompressionStream('gzip')));
 }
 function local(v,base){
   if(!v||v.startsWith('#'))return null;
   try{const u=new URL(v,origin+base);return u.origin===origin?decodeURIComponent(u.pathname):null}catch{return null}
 }
 async function objectURL(p){
   if(!cache.has(p))cache.set(p,(async()=>{
     const ext=p.split('.').pop(),res=await decrypt(map[p]);
     let data;
     if(ext==='css'){
       let s=await res.text();
       const matches=[...s.matchAll(/url\(\s*['"]?([^)'"]+)['"]?\s*\)/g)];
       const replacements=await Promise.all(matches.map(async m=>{
         const file=local(m[1],p);
         return file&&map[file]?'url("'+await objectURL(file)+'")':m[0];
       }));
       for(let i=matches.length-1;i>=0;i--){const m=matches[i];s=s.slice(0,m.index)+replacements[i]+s.slice(m.index+m[0].length)}
       data=s;
     }else data=await res.arrayBuffer();
     return URL.createObjectURL(new Blob([data],{type:types[ext]||'application/octet-stream'}));
   })());
   return cache.get(p);
 }
 async function show(p){
   const dom=new DOMParser().parseFromString(await (await decrypt(map[p])).text(),'text/html');
   await Promise.all([...dom.querySelectorAll('[src],[poster],link[href]')].map(async el=>{
     if(el.tagName==='SCRIPT' && el.src && (!local(el.getAttribute('src'),p)||el.getAttribute('src').endsWith('/ga.js'))){el.remove();return}
     for(const attr of ['src','href','poster']){
       if(!el.hasAttribute(attr))continue;
       const name=local(el.getAttribute(attr),p);
       if(name&&map[name])el.setAttribute(attr,await objectURL(name));
     }
   }));
   for(const a of dom.querySelectorAll('a[href]')){
     const href=a.getAttribute('href'), name=local(href,p);
     if(name && map[name] && name.endsWith('.html')){a.setAttribute('href','#');a.dataset.previewPage=name}
     else if(name){a.removeAttribute('href');a.title='此附件未包含在预览中'}
     else if(/^https?:/i.test(href)){a.target='_blank';a.rel='noopener noreferrer'}
   }
   frame.onload=()=>{
     frame.contentDocument.addEventListener('click',e=>{
       const link=e.target.closest('a[data-preview-page]');
       if(link){e.preventDefault();show(link.dataset.previewPage).catch(fail)}
     },true);
   };
   frame.srcdoc='<!doctype html>'+dom.documentElement.outerHTML;frame.hidden=false;status.hidden=true;
 }
 function fail(){frame.hidden=true;status.hidden=false;status.textContent='请用浏览器打开完整预览链接，包括 # 后的内容。'}
 try{
   const raw=location.hash.slice(1).replace(/-/g,'+').replace(/_/g,'/');
   key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(raw),s=>s.charCodeAt(0)),'AES-GCM',false,['decrypt']);
   map=await (await decrypt('bundle.bin')).json();await show('/index.html');
 }catch{fail()}
})();
