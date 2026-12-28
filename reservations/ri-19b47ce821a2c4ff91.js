'use strict';
const $=s=>document.querySelector(s), node=id=>document.getElementById(id);
const stacked=matchMedia('(max-width:720px)');
let data, selected='', displayed='', tab='All', picked, choices=[], timer;
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const pretty=s=>s.replace(/([A-Z])/g,' $1').replace(/^./,c=>c.toUpperCase());
const day=x=>x?new Date(x+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'Date needed';
const time=x=>x?new Date(x).toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'}):'Unknown';
const link=(url,name)=>/^https:\/\//i.test(url||'')?`<a href="${esc(url)}" target="_blank" rel="noreferrer">${esc(name)}<span class="offsite" aria-hidden="true"></span></a>`:'';
const btn=(doit,name,cls='')=>`<button type="button" class="${cls}" data-do="${doit}">${esc(name)}</button>`;
const icon=kind=>`<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.55"><path d="${({Reminder:'M12 3a9 9 0 1 0 .001 18A9 9 0 1 0 12 3M12 8v5m0 3h.01',Flight:'M21 3c-1-1-3 0-4 1l-4 4-9-2-2 2 8 4-4 5H2l-1 1 5 1 1 4 2-2v-3l4-4 4 8 2-2-2-9 4-4c1-1 1-3 0-4Z',Lodging:'M3 18V6m0 9h18v3M4 11h14q3 0 3 4M7 8h3v3H7z',Activity:'M12 20C7 20 3 17 2 10q7 0 10 10Zm0 0q1-10 10-10-1 10-10 10ZM8 11q0-4 4-8 4 4 4 8',Restaurant:'M6 3v7m-3-7v5q0 4 6 2V3M6 11v10m12 0V3q-5 4-4 11h4',inbox:'M3 5h18v14H3zm1 1 8 7 8-7'})[kind]||'M5 3h10l4 4v14H5zM9 11h6m-6 4h5'}"/></svg>`;
const cur=()=>data.items.find(i=>i.id===selected);
const ev=i=>data.events.find(e=>e.id===i.target);
const pending=i=>!i.archived&&['reminder','review','unknown','undone'].includes(i.state);
function toast(msg){clearTimeout(timer);node('toast').hidden=false;node('toast').textContent=msg;timer=setTimeout(()=>node('toast').hidden=true,5200);}
let account;
const endpoint=document.querySelector('meta[name="travel-api"]').content+'/travel/api/';
function lock(msg) {
  node('managerNav').hidden=true;node('managerEmail').textContent='';
  data=null;selected=displayed='';picked=null;choices=[];
  document.querySelectorAll('dialog[open]').forEach(e=>e.close());
  for(const id of ['tabs','rows','detail','foot','description','instructions'])node(id).replaceChildren();
  node('input').reset();
  node('gate').hidden=false;node('tools').hidden=node('workspace').hidden=node('automatic').hidden=true;
  node('message').textContent=msg;
}
async function request(path,payload={}) {
  const reply=await fetch(endpoint+path,{credentials:'include',cache:'no-store',redirect:'error',method:'POST',
    headers:{'Content-Type':'application/json','X-Travel':'1'},body:JSON.stringify(payload)});
  if(reply.ok)return reply;
  const err=await reply.json().catch(()=>({}));
  if(reply.status===401){lock('Sign in to Travel to open your inbox.');node('signIn').hidden=false;}
  if(reply.status===403&&path==='ri/list')lock('Only Travel managers can open BookBot.');
  throw Error(err.error||({401:'Sign in to Travel again.',403:'Check the Google account and permissions.',413:'Use a file smaller than 20 MB.',422:'Allow Gmail access and try again.',429:'Another import is running. Try again shortly.'})[reply.status]||'Could not complete this step. Please try again.');
}
async function api(path,body,file=false){
  let payload=body||{};
  if(body instanceof FormData){
    const f=body.get('file');
    payload={note:body.get('note'),review:!!body.get('review')};
    if(f.size){
      if(f.size>20*1024*1024)throw Error('Choose a file smaller than 20 MB.');
      const bytes=new Uint8Array(await f.arrayBuffer());
      let binary='';
      for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
      payload.file=btoa(binary);payload.name=f.name;
    }
  }
  const r=await request('ri/'+path,payload);
  return file?r.blob():r.json();
}
async function openInbox(){
  account=await (await request('session')).json();
  if(!account.email){
    lock('Use your Travel manager account.');
    const gis=window.google?.accounts?.id;
    if(!gis){node('signIn').hidden=false;return;}
    gis.initialize({client_id:account.client,nonce:account.nonce,auto_select:false,
      callback:async r=>{
        try{await request('login',{credential:r.credential});location.reload();}
        catch{lock('Sign-in expired. Reload and try again.');node('signIn').hidden=false;}
      }});
    gis.renderButton(node('signIn'),{size:'large',theme:'outline',shape:'pill'});
    node('signIn').hidden=false;
    return;
  }
  node('logout').hidden=false;
  if(!account.manager){lock('Only Travel managers can open BookBot.');return;}
  node('managerNav').hidden=false;
  node('managerEmail').textContent=account.email;
  await reload();
  node('gate').hidden=true;
  node('tools').hidden=node('workspace').hidden=false;
}
async function checkMail(){
  const token=await new Promise((resolve,reject)=>{
    const fail=()=>reject(Error('Allow read-only Gmail access to check forwards.'));
    window.google.accounts.oauth2.initTokenClient({client_id:data.client,scope:'https://www.googleapis.com/auth/gmail.readonly',
      include_granted_scopes:false,login_hint:account.email,prompt:'',
      callback:r=>r.access_token?resolve(r.access_token):fail(),error_callback:fail}).requestAccessToken();
  });
  const r=await api('sync',{token});await reload();
  toast(r.count+' new forwards'+(r.remaining?' · Check again for '+r.remaining+' more.':''));
}
node('logout').onclick=async()=>{await request('logout');lock('Signed out.');location.replace('/travel/');};
node('automatic').onclick=()=>{node('setup').showModal();node('stop').hidden=!data.checked;};
node('stop').onclick=async()=>{
  await api('disconnect');node('setup').close();await reload();toast('Disconnected. You can remove the trigger from Google Apps Script.');
};
node('pair').onclick=async()=>{
  try{
    const roster=await (await request('people',{scope:'*'})).json();
    const [code,baseManifest]=await Promise.all(['Forward.gs','manifest.json'].map(async name=>{
      const r=await fetch('/travel/reservations/'+name,{cache:'no-store'});
      if(!r.ok)throw Error('Could not load setup files.');return r.text();
    }));
    const config=JSON.parse(baseManifest);
    config.dependencies={enabledAdvancedServices:[{userSymbol:'Gmail',serviceId:'gmail',version:'v1'}]};
    const manifest=JSON.stringify(config,null,2);
    const alias='travel@'+account.email.split('@')[1];
    const filter='{to:'+alias+' deliveredto:'+alias+'} {'+roster.managers.map(s=>'from:'+s).join(' ')+'} -in:spam -in:trash -in:drafts';
    const script=code.replace('__OWNER__',JSON.stringify(account.email)).replace('__QUERY__',JSON.stringify(filter)).replace('__API__',new URL(endpoint).origin);
    const pin=await api('pair');
    const sheet=node('instructions');sheet.replaceChildren();
    for(const [label,content] of [['appsscript.json',manifest],['Code.gs',script],['RI_KEY',pin.key]]){
      const b=document.createElement('button');b.type='button';b.textContent='Copy '+label;
      b.onclick=async()=>{await navigator.clipboard.writeText(content);b.textContent='Copied '+label;};
      sheet.append(b);
    }
    node('pair').hidden=true;setTimeout(()=>{sheet.replaceChildren();node('pair').hidden=false;},1800000);
  }catch(e){node('setupMessage').textContent=e.message;}
};
node('setup').onclose=()=>{node('instructions').replaceChildren();node('pair').hidden=false;};
window.addEventListener('pagehide',()=>lock('Sign in to Travel.'));
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
function status(i){
  if(i.resolution)return '<span class="pill">'+(i.resolution.outcome==='wontfix'?'WONTFIX':'Resolved')+'</span>';
  if(i.state==='reminder')return '<span class="pill wait">Review</span>';
  if(i.state==='auto'&&i.data.familyEntry)return '<span class="pill good">Booked · Family email</span>';
  if(i.state==='auto'&&i.channel==='calendar')return '<span class="pill good">Booked · Imported</span>';
  if(i.state==='auto'&&i.data.action==='amend')return '<span class="pill good">Booked · Updated</span>';
  const [label,style]=({history:['Earlier version',''],auto:['Booked · Auto','good'],confirmed:['Booked','good'],review:['Review','wait'],unknown:['Tag manually',''],undone:['Undone','wait'],cancelled:['Cancelled',''],observed:['Flight update','good'],duplicate:['Duplicate',''],reference:['Reference',''],dismissed:['Dismissed','']})[i.state]||['Check',''];
  return `<span class="pill ${style}">${label}</span>`;
}
const pastRank=b=>data.trips[b.trip]?.history?1:0;
function visible(name){
  if(name==='Review')return data.items.filter(pending).sort((a,b)=>Number(a.state==='reminder')-Number(b.state==='reminder')||(a.data.date||'').localeCompare(b.data.date||''));
  if(name==='Booked')return [...data.events].sort((a,b)=>pastRank(a.data)-pastRank(b.data)||(a.data.date+a.data.start).localeCompare(b.data.date+b.data.start)).map(e=>data.items.find(i=>i.target===e.id&&['auto','confirmed'].includes(i.state))).filter(Boolean);
  return data.items.filter(i=>!i.inHistory&&!['history','earlier','unchanged'].includes(i.state)&&Boolean(i.archived)===(name==='Archive')).sort((a,b)=>Number(a.state==='reminder')-Number(b.state==='reminder')||pastRank(a.data)-pastRank(b.data));
}
// Keep navigation inside the rail. scrollIntoView on a row can also move the page.
function revealSelection(center=false){
  const row=$('#rows .selected');
  if(!row)return;
  const list=node(stacked.matches?'inbox':'rows');
  const top=node('tabs').getBoundingClientRect().bottom;
  const bottom=list.getBoundingClientRect().bottom;
  const r=row.getBoundingClientRect();
  if(center&&r.height<=bottom-top)list.scrollTop+=(r.top+r.bottom-top-bottom)/2;
  else if(r.top<top||r.height>bottom-top)list.scrollTop+=r.top-top;
  else if(r.bottom>bottom)list.scrollTop+=r.bottom-bottom;
}
new ResizeObserver(()=>revealSelection()).observe(node('rows'));
function rows(){
  const set=visible(tab);
  if(!set.some(i=>i.id===selected))selected=(set[0])?.id||'';
  node('tabs').innerHTML=['All','Review','Booked','Archive'].map(t=>btn('tab/'+t,t+' '+visible(t).length,tab===t?'active':'')).join('');
  node('rows').innerHTML=set.map(i=>{
    const b=i.data;
    return `<button data-do="select/${i.id}" aria-current="${i.id===selected}" class="row ${i.id===selected?'selected':''}"><span class="glyph">${icon(b.type)}</span><span><strong>${esc(b.name)}</strong><small>${esc([b.provider||b.type, b.date?day(b.date):b.minutes?b.minutes+' min':b.trip?'Dates needed':'Unassigned'].filter(Boolean).join(' · '))}</small>${status(i)}</span></button>`;
  }).join('')||`<div class="empty"><p>${tab==='Review'?'Nothing to review.':'No bookings here yet.'}</p></div>`;
  requestAnimationFrame(()=>revealSelection());
}
function facts(obj){
  return '<dl>'+Object.entries(obj).filter(([k,v])=>v!==null&&v!==undefined&&v!=='').map(([k,v])=>`<div><dt>${esc(pretty(k))}</dt><dd>${esc(v)}</dd></div>`).join('')+'</dl>';
}
function place(p,venue){
  if(!p)return '';
  const search='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([p.name,p.address||[p.lat,p.lon].filter(Number.isFinite).join(',')].filter(Boolean).join(', '));
  const site=/^https:\/\/(?:(?:www\.|maps\.)?google\.com\/maps|maps\.google\.com\/|maps\.app\.goo\.gl\/|(?:www\.)?openstreetmap\.org\/|goo\.gl\/maps)/i.test(p.url)?'':p.url;
  const refine=venue?`<details class="refine">
    <summary>Refine place</summary>
    <form id="refine">
      <p>${link(search,'Find the venue')} in Google Maps. Open its listing and paste the full link from the browser address bar.</p>
      <label>Google Maps place link<input name="listing" type="url" autocomplete="off" maxlength="4096" required placeholder="https://www.google.com/maps/place/…" value="${esc(venue.previous||p.mapUrl)}"></label>
      <p>Updates the map in BookBot and the trip${venue.count===2?' for both bookings here':venue.count>2?' for all '+venue.count+' bookings here':''}. Your reservation stays the same.</p>
      <div class="actions"><button class="primary" type="submit">Save place</button>${venue.previous?btn('resetPlace','Restore original map','link'):''}${btn('cancelPlace','Cancel','link')}</div>
      <div class="error" role="alert"></div>
    </form>
  </details>`:'';
  return `<div class="card"><strong>${esc(p.name)}</strong><p>${esc(p.address)}</p>
   <p>${esc([p.category,p.phone,p.hours].filter(Boolean).join(' · '))}</p>
   <div class="tags small">${link(p.mapUrl||search,'Google Maps')}${link(site,'Website')}<small>${esc(venue?.previous?'Saved listing':p.source)}</small></div>${refine}</div>`;
}
async function savePlace(reset=false){
  const form=node('refine'),e=ev(cur());
  if(!form||!e?.venue||form.hasAttribute('aria-busy'))return;
  const button=form.querySelector('[type=submit]'),error=form.querySelector('.error');
  form.setAttribute('aria-busy','true');button.disabled=true;error.textContent='';
  try{
    await api('place/'+encodeURIComponent(e.id),{key:e.venue.key,previous:e.venue.previous,reset,url:form.elements.listing.value.trim()});
    await reload();
    toast(reset?'Original map restored.':'Place saved. Reopen the trip to see the new map.');
  }catch(err){error.textContent=err.message;}
  finally{button.disabled=false;form.removeAttribute('aria-busy');}
}
const attribution=()=>link('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors');
function gateLabel(terminal,gate){
  return esc([terminal && 'Terminal '+terminal,gate?'Gate '+gate:'Gate pending'].filter(Boolean).join(' · '));
}
function flight(e){
  const b=e.data,d=b.details,live=e.live,c=e.connection;
  const minutes=c.estimate??c.minutes;
  const duration=mins=>mins<0?'Overlap of '+(-mins)+' min':(mins>=60?Math.floor(mins/60)+'h ':'')+String(mins%60).padStart(2,'0')+'m';
  const transfer=c.onward?`<div class="transfer">${btn('connection',b.destination+' connection · '+duration(minutes)+' ⓘ','link')}
  <div class="popup" role="group" aria-label="Connection details"><h3>${esc(c.onward)}</h3>
  <p>${duration(c.minutes)} scheduled${c.estimate!=null?' · '+duration(c.estimate)+' estimated':''}. ${c.possible?'Check this is your onward flight.':''}</p>
  <p>Arrive · ${gateLabel(c.arrivalTerminal,c.arrivalGate)}<br>Depart · ${gateLabel(c.terminal,c.gate)}</p>
  <p>${esc(c.border||'Check the airport’s transfer and passport requirements.')}</p>
  <p>${minutes<=0?'Flights overlap. Contact the airline.':minutes<90?'Tight connection. Check with the airline.':''} Allow for walking, security, bags and boarding cutoffs. This gap does not guarantee a connection.</p>
  <div class="tags">${link(c.airports[1].map,'Airport map')} ${link(c.airports[1].guide,'Transfer guide')}</div></div></div>`:'';
  return `<div class="route"><div><small>DEPART · ${esc(b.origin)}</small><b>${esc(b.start)}</b><span>${day(b.date)}</span><span>${esc(b.place.name)}</span></div>${icon('Flight')}<div><small>ARRIVE · ${esc(b.destination)}</small><b>${esc(b.end)}</b><span>${day(b.endDate)}</span><span>${esc(b.arrivalPlace.name)}</span></div></div>
  <div class="card">${transfer||'<h3>Airport guides</h3>'}<p>${c.airports.map(a=>link(a.map,a.code+(a.official?' terminal map':' airport map'))).join('　')} </p></div>
  <h3>Booking details</h3>${facts({...d,reference:b.reference})}
  <div class="group"><div class="line"><h3>Flight updates</h3>${data.flightFeed?btn('refresh','Check FlightAware'):''}</div>
  ${live?`<p>${esc(live.source)} · ${time(live.asOf)} ${live.stale?'· Older report, verify at airport':''}</p>${facts(Object.fromEntries(['status','aircraft','gate','arrivalGate','departureTerminal','arrivalTerminal','estimatedDeparture','estimatedArrival'].map(k=>[k,live[k]])))}`:'<p>No current gate report. Verify at the airport.</p>'}
  ${!data.flightFeed?'<small>FlightAware is off. Import a flight update to review it here.</small>':''}</div>
  ${!b.agency&&(e.original.start!==b.start||e.original.end!==b.end)?`<details><summary>Original confirmation</summary>${facts({date:e.original.date,start:e.original.start,end:e.original.end,...e.original.details})}</details>`:''}`;
}
const input=(k,v='',type='text',name='')=>`<label>${esc(name||pretty(k))}<input name="${esc(k)}" type="${type}" value="${esc(v)}"></label>`;
const select=(k,v,options,title)=>`<label>${esc(title)}<select name="${k}">${Object.entries(options).map(([key,val])=>`<option value="${esc(key)}" ${key===v?'selected':''}>${esc(val)}</option>`).join('')}</select></label>`;
function extra(kind,b){
  if(!data.types[kind])return '';
  const check=kind==='Lodging'?'For a private stay, an address makes Name and Provider optional. Leave both dates blank to use the selected trip dates.':data.types[kind].check;
  return `<p class="small">${esc(check)}</p>
  ${kind==='Flight'?`<div class="grid">${['flightNumber','origin','destination'].map(k=>input(k,b[k])).join('')}</div>`:''}
  <details><summary>${esc(kind)} details</summary><div class="grid">${data.types[kind].attributes.filter(k=>k!=='flightNumber').map(k=>input('attr_'+k,b.details?.[k],'text',pretty(k))).join('')}</div></details>`;
}
const addressText=value=>typeof value==='string'?value.trim():'';
function review(i){
  const b=i.data,flight=b.type==='Flight',address=flight?'':addressText(b.manualAddress);
  picked=flight||address?null:b.place;
  const opts=Object.fromEntries(data.events.map(e=>[e.id,e.data.name+' · '+day(e.data.date)]));
  const changes=select('action',b.action,{create:'Booking',amend:'Change',cancel:'Cancellation',observe:'Flight update'},'What is this?');
  return `<p class="note">${esc(i.reasons.join(' · '))}</p>
  <form id="review"><div class="grid">
  ${select('type',b.type,{'':'Choose a type',...Object.fromEntries(Object.keys(data.types).map(k=>[k,k]))},'Type')}
  ${select('trip',b.trip,{'':'Choose a trip',...Object.fromEntries(Object.entries(data.trips).map(([k,v])=>[k,Object.values(data.trips).some(t=>t!==v&&t.name===v.name)?v.name+' · '+v.start:v.name]))},'Trip')}
  ${input('name',b.name)}${input('provider',b.provider)}
  <div class="full" id="address" ${flight?'hidden':''}>
    <label>Street address<input name="manualAddress" type="text" maxlength="400" autocomplete="off" placeholder="Street, city, region, postal code" value="${esc(address)}" ${flight?'disabled':''}></label>
    <small>You can save this address without a search. Choosing a place below replaces it.</small>
  </div>
  ${input('date',b.date,'date')}${input('start',b.start,'time','Local time')}
  ${input('endDate',b.endDate,'date')}${input('end',b.end,'time','End time')}
  ${input('minutes',b.minutes,'number','Duration (min)')}${input('reference',b.reference)}
  ${changes}${select('target',i.target||'',{'':'Choose if updating',...opts,new:'Separate new booking'},'Match an event')}
  </div><div id="extra">${extra(b.type,b)}</div>
  <div class="group" id="venue" ${flight?'hidden':''}><h3>Place search (optional)</h3>
  <div id="chosen">${place(picked)}</div>
  <label>Search by business and town<input id="q" maxlength="130" placeholder="Business name, town" autocomplete="off" value="${esc(flight||address?'':b.provider)}"></label>
  <p class="actions">${btn('find','Saved places')}${btn('web','Search OpenStreetMap','link')}</p>
  <small>OpenStreetMap receives the search terms only when you choose Search OpenStreetMap. Use public names only. ${attribution()}</small><div id="hits"></div></div>
  <p class="error" role="alert"></p><div class="actions"><button class="primary" type="submit" id="confirm">Confirm booking</button></div></form>`;
}
function confirmLabel(){
  const form=node('review');if(!form)return;
  const kind=form.elements.type.value;
  node('confirm').textContent=data.types[kind]?.guide==='Reference'?'Save reference':
   ({cancel:'Confirm cancellation',observe:'Save flight update',amend:'Confirm change'})[form.elements.action.value]||'Confirm booking';
  node('address').hidden=node('venue').hidden=kind==='Flight';
  form.elements.manualAddress.disabled=kind==='Flight';
}
const selectedTrip=key=>key&&Object.hasOwn(data.trips,key)?data.trips[key]:null;
const validDate=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
function reviewError(fields){
  const {type,manualAddress,date,endDate}=fields;
  if(!type)return ['type','Choose a booking type.'];
  if(type==='Flight')return;
  if(typeof manualAddress!=='string'||manualAddress.length>400||/[\x00-\x1f\x7f]/.test(manualAddress))
    return ['manualAddress','Enter a single line of address text, up to 400 characters.'];
  const stay=type==='Lodging',address=manualAddress.trim();
  if(!(stay&&address)&&!fields.name.trim())return ['name','Enter a booking name.'];
  if(data.types[type]?.guide==='Reference')return;
  const trip=selectedTrip(fields.trip);
  if(!trip)return ['trip','Choose a trip for this booking.'];
  if(!validDate(date))return ['date',stay?'Enter the check-in date.':'Enter the booking date.'];
  if(stay&&!endDate)return ['endDate','Enter the check-out date.'];
  if(endDate&&(!validDate(endDate)||endDate<date||(stay&&endDate===date)))
    return ['endDate',stay?'Check-out must be after check-in.':'Check the end date.'];
  for(const key of ['date','endDate']){
    const value=fields[key];
    if(value&&(value<trip.start||value>trip.end))return [key,'Choose a date within the trip, from '+day(trip.start)+' to '+day(trip.end)+'.'];
  }
  if(!fields.provider.trim()&&!address)return ['manualAddress','Enter a street address, choose a place or enter a provider.'];
}
function clearHits(){
  choices=[];
  node('hits').textContent='';
}
function bindReview(b){
  const form=node('review'),error=form.querySelector('.error'),query=node('q');
  const {type,trip,manualAddress,provider,date,endDate}=form.elements;
  // Only replace dates we filled ourselves. A partial range needs review.
  let defaultTrip=null;
  function stayDates(){
    if(defaultTrip&&(date.value!==defaultTrip.start||endDate.value!==defaultTrip.end))defaultTrip=null;
    if(date.validity.badInput||endDate.validity.badInput)return;
    if(!defaultTrip&&(date.value||endDate.value))return;
    const t=type.value==='Lodging'&&manualAddress.value.trim()&&selectedTrip(trip.value);
    defaultTrip=t&&validDate(t.start)&&validDate(t.end)&&t.start<t.end?t:null;
    date.value=defaultTrip?.start||'';
    endDate.value=defaultTrip?.end||'';
  }
  function clearPlace(){
    picked=null;
    node('chosen').textContent='';
    clearHits();
  }
  confirmLabel();
  stayDates();
  form.oninput=()=>{error.textContent='';};
  type.onchange=()=>{
    node('extra').innerHTML=extra(type.value,b);
    if(type.value==='Flight')clearPlace();
    confirmLabel();stayDates();
  };
  trip.onchange=()=>{clearPlace();stayDates();};
  form.elements.action.onchange=confirmLabel;
  provider.oninput=()=>{if(!manualAddress.value.trim())query.value=provider.value;clearPlace();};
  manualAddress.oninput=()=>{clearPlace();stayDates();};
  query.oninput=clearHits;
  query.onkeydown=x=>{if(x.key==='Enter'){x.preventDefault();find(false).catch(err=>toast(err.message));}};
  form.onsubmit=async x=>{
    x.preventDefault();
    stayDates();
    const fields=Object.fromEntries(new FormData(form)),issue=reviewError(fields);
    if(issue){
      const [key,message]=issue,control=form.elements[key];
      error.textContent=message;
      control.setCustomValidity(message);control.reportValidity();control.setCustomValidity('');
      return;
    }
    fields.details={};
    for(const k in fields)if(k.startsWith('attr_'))fields.details[k.slice(5)]=fields[k];
    if(fields.type!=='Flight'){
      fields.manualAddress=fields.manualAddress.trim();
      if(!fields.manualAddress&&picked)fields.place=picked;
      if(fields.manualAddress&&fields.type==='Lodging'&&!fields.name.trim())fields.name='Private stay';
    }
    const confirm=node('confirm');
    confirm.disabled=true;
    try{await decide('confirm',fields);}catch(err){error.textContent=err.message;confirm.disabled=false;}
  };
}
function historyPanel(i){
  if(!i.notices)return '';
  const summary=i.notices.map((r,j)=>{
    const prev=i.notices[j+1];
    const changes=[];
    if(prev&&prev.start!==r.start)changes.push('Departure '+prev.start+' → '+r.start);
    if(prev&&prev.end!==r.end)changes.push('Arrival '+prev.end+' → '+r.end);
    const note=r.state==='earlier'?'Earlier notice':r.action==='create'?'Original confirmation':changes.join(' · ')||'Times unchanged';
    return `<div class="notice"><div><b>${day(r.day)}</b><p>${esc(note)}</p></div>
    <div class="tags">${r.files.map(f=>btn('download/'+f.id,f.label,'link')).join('')}</div></div>`;
  }).join('');
  return `<div class="group"><h3>Booking history</h3><small>${esc(i.data.agency)} · ${esc(i.data.passengers)} confirmed · Local times</small>${summary}</div>`;
}
function tripLabel(b){
  const trip=data.trips[b.trip];
  if(!trip)return '';
  const named=Number.isInteger(trip.number)&&/^[a-z][a-z0-9-]*-[0-9]{4}$/.test(trip.slug||'');
  if(trip.history&&!named)return '<a class="go-trip" href="/travel/past/">'+esc(trip.name)+'</a>';
  if(trip.standalone&&!named)return '<a class="go-trip" href="/travel/">'+esc(trip.name)+'</a>';
  let anchor='';
  if(b.date>=trip.start&&b.date<=trip.end&&/^\d{4}-\d\d-\d\d$/.test(b.date)){
    const [year,month,day]=b.date.split('-').map(Number);
    const repeated=[year-1,year+1].some(y=>y+b.date.slice(4)>=trip.start&&y+b.date.slice(4)<=trip.end);
    anchor=repeated?b.date:'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')[month-1]+day;
  }
  return `<a class="go-trip" href="/travel/${encodeURIComponent(named?trip.slug:b.trip)}/${anchor}">${esc(trip.name)}</a>`;
}
function resultNote(i) {
  if(!i.resolution)return '';
  const {outcome,note,at}=i.resolution;
  return `<div class="review-result"><strong>${outcome==='wontfix'?'WONTFIX':'Resolved'}</strong> · ${esc(time(at))}
    ${note?'<p>'+esc(note)+'</p>':''}<small>No reservation was changed by this decision.</small></div>`;
}
function reminderDetail(i) {
  const b=i.data;
  const targets=data.events.filter(e=>e.data.trip===b.trip&&b.rows.some(id=>(e.rowIds||[e.rowId]).includes(id)));
  const links=targets.map(e=>`<a href="${esc(e.path)}">${esc(e.data.name)} →</a>`);
  if(b.sheet&&(!targets.length||b.rows.some(id=>!targets.some(e=>(e.rowIds||[e.rowId]).includes(id)))))links.push(link(b.sheet,'Travel Sheet'));
  return `<div class="line">${status(i)}${i.retired?'<small>Earlier reminder</small>':i.archived?btn('restore','Reopen'):''}</div>
   <h2>${esc(b.name)}</h2><p>${tripLabel(b)} · ${esc(day(b.date))}</p>
   <p class="note">${esc(b.instruction)}</p><div class="actions">${links.join('')}</div>
   ${i.archived?resultNote(i):`<div class="group">
     <label>Resolution<textarea id="resolution" rows="3" maxlength="500" placeholder="What did you find out?"></textarea></label>
     <p class="small">Save the outcome or close this without action. The booking stays as it is.</p>
     <div class="actions">${btn('resolve','Save resolution','primary')}${btn('wontfix','Resolve WONTFIX','link')}</div></div>`}`;
}
function controls(i,canUndo){
  if(i.resolution)return btn('restore','Reopen');
  if(i.archived)return btn('restore','Restore');
  const undo=canUndo?btn('undo','Undo','undo'):i.state==='undone'?btn('redo','Redo','primary'):'';
  return '<div class="actions">'+(pending(i)?btn('wontfix','Resolve WONTFIX','link'):btn('archive','Archive','link'))+undo+'</div>';
}
function detail(){
  const i=cur(),el=node('detail');
  if(displayed!==selected){el.scrollTop=0;displayed=selected;}
  if(!i){
    el.innerHTML=`<div class="empty">${icon('inbox')}<h2>${tab==='Review'?'All caught up':'Your booking inbox'}</h2>
     <p>${tab==='Review'?'There are no decisions waiting.':'Drop in a confirmation email, a PDF or a note. Clear bookings become private events. You can review the rest here.'}</p>
     ${btn('add','Import booking','primary')}</div>`;return;
  }
  if(i.state==='reminder'){el.innerHTML=reminderDetail(i);return;}
  const b=i.data,e=pending(i)||i.archived?null:ev(i),canUndo=['auto','confirmed','observed','cancelled','reference'].includes(i.state);
  const active=e&&['auto','confirmed'].includes(i.state);
  const address=b.type==='Flight'?'':addressText(active?e.data.manualAddress??b.manualAddress:b.manualAddress);
  el.innerHTML=`<div class="line"><div class="tags">${status(i)}<small>${esc(({auto:'High confidence',review:'Needs review',unknown:'Unclassified',confirmed:'Confirmed by you'})[i.state]||'')}</small></div>${controls(i,canUndo)}</div>
   <h2>${esc(b.name)}</h2><p>${[esc(b.provider),tripLabel(b),b.minutes?esc([Math.floor(b.minutes/60)?Math.floor(b.minutes/60)+'h':'',b.minutes%60?b.minutes%60+'m':''].filter(Boolean).join(' ')):''].filter(Boolean).join(' · ')}</p>
   ${i.resolution?resultNote(i):i.archived?'<p class="note">Archived · Hidden from the inbox. Restore to manage this item.</p>':i.state==='undone'?'<p class="note">'+(i.previous?'The earlier booking is back in place.':'This item is back in Review.')+' Redo to reapply this decision, or edit the details below.</p>':e?.managed?'<p class="small">BookBot sets the booking status and times in this trip.</p>':e?.guideMatch===true?'<p class="small">Times match the guide · Private copy</p>':e?.guideMatch===false?'<p class="note">Times differ from the guide. Check the latest notice.</p>':b.overlap?'<p class="note">A similar event is already in the guide. This copy stays in BookBot.</p>':''}
   ${pending(i)?review(i):active&&b.type==='Flight'?flight(e):facts({date:b.date,start:b.start,endDate:b.endDate,end:b.end,reference:b.reference,...b.details,address:address||b.details?.address})+(address?'':place(active?e.data.place:b.place,active?e.venue:null))}
   ${active&&e.event&&b.trip&&!data.trips[b.trip]?.standalone&&!b.overlap&&e.guideMatch==null?'<div class="group">'+btn('copyRow','Copy itinerary row','link')+'<small> · Check for a matching event before pasting into the Itinerary tab.</small></div>':''}
   ${i.notices?historyPanel(i):i.files.length?`<div class="group"><h3>Documents</h3>${i.files.map(f=>btn('download/'+f.id, f.name+' · '+f.mode,'file')).join('')}</div>`:''}
   <details ${i.state==='unknown'?'open':''}><summary>Source &amp; decision</summary><p class="small">${esc(({manual:'Imported',calendar:'Calendar import',forward:'Family forward',discovery:'Review only'})[i.channel])} · ${esc(b.source)} · ${time(i.received)}</p>
   <p>${esc(i.subject)}</p><p class="small">${esc(i.reasons.join(' · '))}</p>
   <pre>${esc(b.evidence||'No readable text. Check the document.')}</pre></details>`;
  if(pending(i))bindReview(b);
}
function draw(){
  node('sync').hidden=node('automatic').hidden=!data.gmail;
  node('automatic').textContent=data.checked?'Gmail settings':'Connect Gmail';
  node('description').textContent=data.events.length+' booked · '+visible('Review').length+' to review'+
    (data.checked?' · Checked '+time(data.checked*1000):data.gmail?' · Manual checks':'');
  node('foot').textContent=data.places+' saved places · '+data.decisions+' learning decisions';
  rows();detail();
}
function bookingAddress(i,replace=false){
  const booking=i?.target&&['auto','confirmed'].includes(i.state)?data.events.find(e=>e.id===i.target):null;
  const path=i&&(pending(i)||i.resolution)?i.path:booking?.path;
  const url=new URL(path||'/travel/reservations/',location.origin);
  if(url.href!==location.href)history[replace?'replaceState':'pushState'](null,'',url);
}
function followBooking(){
  if(!data)return;
  const path=location.pathname.replace(/\/?$/,'/');
  const route=path.match(/^\/travel\/reservations\/(booking|review)\/[1-9]\d*\/$/);
  const legacy=location.hash.match(/^#(booking|review)=([\w-]+)$/);
  const params=legacy?new URLSearchParams(location.hash.slice(1)):new URLSearchParams(location.search);
  const review=route?route[1]==='review':params.has('review');
  const uid=route?(review?data.items:data.events).find(x=>x.path===path)?.id:params.get(review?'review':'booking');
  if(!uid&&!route){tab='All';selected='';return;}
  const hit=uid&&data.items.find(i=>review?i.id===uid&&(pending(i)||i.resolution):i.target===uid&&['confirmed','auto'].includes(i.state));
  if(hit){
    if(!route||location.search||location.hash)bookingAddress(hit,true);
    tab=hit.archived?'Archive':review?'Review':'Booked';selected=hit.id;
    requestAnimationFrame(()=>{
      if(stacked.matches)node('detail').scrollIntoView({block:'start'});
      else revealSelection(true);
    });
  } else {
    bookingAddress(null,true);tab='Review';toast('This booking is no longer active. Check Review or Archive.');
  }
}
function revisit(){if(data){followBooking();draw();}}
window.addEventListener('popstate',revisit);
window.addEventListener('hashchange',()=>{if(location.hash)revisit();});
async function reload(id){
  const initial=!data;
  data=await api('list');
  if(id)selected=id;
  if(initial)followBooking();
  draw();
}
async function decide(command,fields={}){
  const before=cur();
  await api('item/'+selected,{command,fields});
  bookingAddress(null,true);
  tab=['undo','resolve','wontfix'].includes(command)?'Review':command==='restore'&&['reminder','undone','review','unknown','dismissed'].includes(before.state)?'Review':
      command==='archive'?tab:'All';
  await reload();
  if(selected===before.id)bookingAddress(cur(),true);
  toast(({resolve:'Resolved. You can reopen it in Archive.',wontfix:'Closed as WONTFIX. You can reopen it in Archive.',undo:before.previous?'Change undone. Redo is in Review.':'Moved to Review. You can redo this decision.',redo:'Decision restored.',confirm:'Saved in BookBot.',archive:'Moved to Archive. You can restore it there.',restore:'Restored from Archive.'})[command]);
}
async function find(web){
  const q=node('q').value.trim(),hits=node('hits');
  if(!q)throw Error('Type a business name first.');
  if(q.length>130)throw Error('Shorten the search to 130 characters or fewer.');
  clearHits();
  const search=choices;
  hits.textContent='Searching…';
  const res=await api('find',{q,web,trip:node('review').elements.trip.value});
  if(choices!==search||hits!==node('hits'))return;
  choices=res.results;
  hits.innerHTML=choices.map((p,i)=>`<button class="suggestion" type="button" data-do="pick/${i}">${esc(p.name)}<small>${esc(p.address)}</small></button>`).join('')||'<p>No matches. Enter a street address above or try another search.</p>';
}
async function onAction(command){
  const [op,k]=command.split('/');
  if(op==='resetPlace')await savePlace(true);
  if(op==='cancelPlace'){detail();$('#detail .refine summary')?.focus();}
  if(op==='tab'){tab=k;draw();node(stacked.matches?'inbox':'rows').scrollTop=0;revealSelection();bookingAddress(null);}
  if(['undo','redo','archive','restore'].includes(op))await decide(op);
  if(op==='resolve'||op==='wontfix'){
    const note=node('resolution')?.value.trim()||'';
    if(op==='resolve'&&!note){node('resolution').focus();throw Error('Enter a resolution or choose WONTFIX.');}
    const actions=[...node('detail').querySelectorAll('[data-do="resolve"],[data-do="wontfix"]')];
    actions.forEach(b=>b.disabled=true);
    try{await decide(op,{note});}finally{actions.forEach(b=>b.disabled=false);}
  }
  if(op==='find'||op==='web')await find(op==='web');
  if(op==='pick'){
    const choice=choices[Number(k)],fields=node('review').elements;
    if(!choice||fields.type.value==='Flight')return;
    fields.manualAddress.value='';
    fields.manualAddress.dispatchEvent(new Event('input',{bubbles:true}));
    picked=choice;
    fields.provider.value=choice.name;
    node('chosen').innerHTML=place(choice);
  }
  if(op==='connection'){
    const card=$('.transfer');
    if(card.classList.contains('open')){card.classList.remove('open');document.activeElement.blur();}
    else card.classList.add('open');
  }
  if(op==='add'){node('input').reset();$('#input .error').textContent='';node('importMode').textContent='Visible to Travel managers only. PDF, EML or TXT up to 20 MB.';node('import').showModal();}
  if(op==='close')node('import').close();
  if(op==='sync')await checkMail();
  if(op==='refresh'){await api('refresh/'+cur().target,{});await reload();toast('Updated flight report.');}
  if(op==='copyRow'){
    const row=ev(cur()).event;
    const keys='name status date start type kind endDate end zone endZone country region town address lat lon description notes url image source sourceId id sourceUrl'.split(' ');
    const cells=keys.map(k=>{
      const value=row[k];
      if(value==null)return '';
      if(typeof value==='number')return String(value);
      const clean=String(value).replace(/[\r\n\t]/g,' ').trim();
      return /^[=+@-]/.test(clean)?"'"+clean:clean;
    });
    await navigator.clipboard.writeText(cells.join('\t'));
    toast('Copied one row. Paste it into column A of the matching itinerary.');
  }
  if(op==='download'){
    const f=cur().files.find(f=>f.id===k),file=await api('file/'+k,null,true);
    const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  }
}
// A click followed by any key, Copy for example, makes the browser outline the last thing clicked.
// Keep that outline for people who move with the keyboard.
document.addEventListener('pointerdown',()=>{document.documentElement.dataset.pointer=''},true);
document.addEventListener('keydown',e=>{if(/^(Tab|Arrow)/.test(e.key))delete document.documentElement.dataset.pointer},true);
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-do]');if(!b)return;
  if(b.dataset.do.startsWith('select/')){
    selected=b.dataset.do.split('/')[1];
    for(const row of node('rows').querySelectorAll('.row')){
      row.classList.toggle('selected',row===b);
      row.setAttribute('aria-current',String(row===b));
    }
    detail();bookingAddress(cur());revealSelection();
    if(stacked.matches)node('detail').scrollIntoView({block:'start'});
    return;
  }
  if(b.dataset.do==='connection'){await onAction('connection');return;}
  b.disabled=true;
  try{await onAction(b.dataset.do);}catch(err){toast(err.message);}finally{b.disabled=false;}
});
node('detail').addEventListener('submit',e=>{
  if(e.target.id==='refine'){e.preventDefault();savePlace();}
});
node('input').onsubmit=async e=>{
  e.preventDefault();const f=new FormData(e.target),submit=$('#input .primary');submit.disabled=true;
  try{
    if(f.get('file').size&&f.get('note').trim())throw Error('Choose a file or a note for each import.');
    if(!f.get('file').size&&!f.get('note').trim())throw Error('Choose a file or enter a note.');
    const r=await api('ingest',f);tab='All';await reload(r.id);bookingAddress(cur());node('import').close();toast('Import processed.');
  }catch(err){$('#input .error').textContent=err.message;}finally{submit.disabled=false;}
};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('.transfer')){$('.transfer').classList.remove('open');document.activeElement.blur();}});
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&data){
    if(!node('import').open&&!node('review')&&!node('resolution')&&!$('.refine[open]'))reload().catch(err=>toast(err.message));
    else request('session',{check:true}).then(r=>r.json()).then(s=>{if(!s.manager||s.email!==account.email)location.reload();}).catch(()=>lock('Sign in again to continue.'));
  }
});
if(location.origin==='https://kibera.com')openInbox().catch(err=>lock(err.message));else location.replace('https://kibera.com'+location.pathname+location.search+location.hash);
