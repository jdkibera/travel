async function start(){
 const sealed=document.getElementById('sealed').textContent;
 const routeEntry=!sealed;
 if (routeEntry) {
   const url = new URL(location.href);
   url.pathname = url.pathname.replace(/\/(index\.html)?$/,'');
   if (url.href!==location.href) history.replaceState(history.state,'',url);
 }
 const overview = new URL('./',location.href);
 async function readOverview(cache,signal) {
   const url=new URL(overview);
   if(signal) url.searchParams.set('packing',String(Date.now()));
   const response = await fetch(url,{mode:'same-origin',redirect:'error',cache,signal});
   if (!response.ok) throw Error();
   return JSON.parse((await response.text()).match(/<script id="sealed" type="application\/json">(.*?)<\/script>/)[1]);
 }
 const record=routeEntry ? await readOverview('no-cache') : JSON.parse(sealed);
 const {salt,iterations}=record;
 const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 const stale=model=>model.kind==='guide' && (!model.data.packing?.href?.endsWith('/packing') || model.data.packing.groups.some(g=>g.shared));
 const slot='travel:'+salt, form=document.querySelector('form'), field=form.querySelector('input'), status=document.querySelector('p');
 async function unlock(saved){
   if(form.inert)return;
   form.inert=true;
   let page,key;
   async function decrypt({iv,data}) {
     return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv)},key,decode(data)));
   }
   try{
     const subtle=crypto.subtle;
     let bytes;
     if(saved)bytes=decode(saved);
     else{
       const pass=await subtle.importKey('raw',new TextEncoder().encode(field.value),'PBKDF2',false,['deriveBits']);
       bytes=new Uint8Array(await subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations,salt:decode(salt)},pass,256));
     }
     key=await subtle.importKey('raw',bytes,'AES-GCM',false,['decrypt']);
     page=await decrypt(record);
     try{sessionStorage.setItem(slot,btoa(String.fromCharCode(...bytes)))}catch{}
   }catch(e){
     form.inert=false;
     if(!saved){
       status.textContent=e.name==='OperationError'?'Incorrect password. Try again.':'Unable to unlock. Use a modern browser over HTTPS.';
       field.focus();field.select();
     }
     return;
   }
   field.value='';
   let model=JSON.parse(page);
   // Retry an outdated overview once before handing off to its matching bundle.
   if(routeEntry && stale(model)) {
     try {
       const fresh=await readOverview('reload');
       if(fresh.salt===salt && fresh.iterations===iterations) model=JSON.parse(await decrypt(fresh));
     } catch {} // The original overview still provides a legacy entry point.
   }
   if(model.version!==2) throw Error('Guide update needed');
   if(routeEntry && stale(model)) {
     overview.hash=location.pathname.split('/').pop();
     location.replace(overview.href);
     return;
   }
   document.body.className='';
   if(model.kind==='catalog') indexPage(model.cards);
   else if(model.kind==='guide') guidePage(model.data,async signal=>{
     const fresh=await readOverview('no-store',signal);
     if(fresh.salt!==salt||fresh.iterations!==iterations) throw Error();
     const page=JSON.parse(await decrypt(fresh));
     if(page.kind!=='guide'||page.version!==model.version||stale(page)) throw Error();
     return page.data.packing;
   });
   else throw Error('Invalid guide');
 }
 form.onsubmit=e=>{e.preventDefault();status.textContent='';unlock().catch(failed)};
 let saved;
 try{saved=sessionStorage.getItem(slot)}catch{}
 form.inert=false;
 if(saved) await unlock(saved);
 if (form.isConnected) form.inert=false;
}

function failed() {
 document.body.className='locked';
 document.body.replaceChildren(el('main','',el('p','','Could not load this guide.'),
   button('', 'Retry',()=>location.reload())));
}
start().catch(failed);
