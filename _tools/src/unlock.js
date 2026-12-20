async function start(){
 let sealed=document.getElementById('sealed').textContent;
 const dayEntry=!sealed;
 if (dayEntry) {
   const url = new URL(location.href);
   url.pathname = url.pathname.replace(/\/(index\.html)?$/,'');
   history.replaceState(null,'',url);
   const overview = new URL('./',url);
   const response = await fetch(overview,{mode:'same-origin',redirect:'error',cache:'no-cache'});
   if (!response.ok) throw Error();
   sealed = (await response.text()).match(/<script id="sealed" type="application\/json">(.*?)<\/script>/)[1];
 }
 const {salt,iv,data,iterations}=JSON.parse(sealed);
 const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 const slot='travel:'+salt, form=document.querySelector('form'), field=form.querySelector('input'), status=document.querySelector('p');
 async function unlock(saved){
   if(form.inert)return;
   form.inert=true;
   let page;
   try{
     const subtle=crypto.subtle;
     let bytes;
     if(saved)bytes=decode(saved);
     else{
       const pass=await subtle.importKey('raw',new TextEncoder().encode(field.value),'PBKDF2',false,['deriveBits']);
       bytes=new Uint8Array(await subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations,salt:decode(salt)},pass,256));
     }
     const key=await subtle.importKey('raw',bytes,'AES-GCM',false,['decrypt']);
     page=new TextDecoder().decode(await subtle.decrypt({name:'AES-GCM',iv:decode(iv)},key,decode(data)));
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
   const model=JSON.parse(page);
   if(model.version!==2) throw Error('Guide update needed');
   // A cached v2 overview without packing may briefly accompany a new date gate.
   // Open that overview with its own matching bundle and its existing date alias.
   if(dayEntry && model.kind==='guide' && !model.data.packing) {
     const overview=new URL('./',location.href);
     overview.hash=location.pathname.split('/').pop();
     location.replace(overview.href);
     return;
   }
   document.body.className='';
   if(model.kind==='catalog') indexPage(model.cards);
   else if(model.kind==='guide') guidePage(model.data);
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
