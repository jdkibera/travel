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
// One forwarded email becomes one card for each trip in it. Nothing is booked before someone approves.
let focusTrip='',fixing='';
// The window names itself: one trip, or the emails that belong to none.
const desk=window.parent!==window?(window.name.match(/^desk:(trip|loose|fix|review):([a-z0-9-]*)(?::((?:booking|review)\/\d+))?$/)||[]):[],framed=desk.length>0,loose=desk[1]==='loose';
const tell=(what,more={})=>{if(framed)window.parent.postMessage({desk:what,...more},location.origin)};
if(framed)document.documentElement.classList.add('framed',loose?'loose':'one-trip');
// Beside a booking this is only the list. The booking itself is drawn by the trip. Anything else takes the whole window.
let whole=desk[1]==='fix',told='',asked=desk[1]==='review';
if(desk[3])history.replaceState(null,'','/travel/reservations/'+desk[3]+'/');
function share(first){
  if(!framed||loose)return;
  const i=cur(),e=i&&!i.letter&&!i.archived&&['auto','confirmed'].includes(i.state)?data.events.find(x=>x.id===i.target):null,plain=Boolean(e)&&!whole;
  document.documentElement.classList.toggle('only-list',plain);
  const now=plain?'pick '+e.id:'whole';
  if(now!==told||plain)tell(plain?'pick':'whole',plain?{id:e.id,first}:{});
  told=now;
}
if(framed)addEventListener('message',e=>{
  if(e.source!==parent||e.origin!==location.origin||!data)return;
  if(e.data?.desk==='fix'){whole=true;draw();share()}
  if(e.data?.desk==='review'){whole=false;tab='Review';selected='';draw();share()}
});
const noTrip=i=>!data.trips[(i.letter?i.data.trip:(ev(i)||i).data.trip)];
const settled=new Set();
// What an email cancelled has no line of its own. For a week its card stays, with Undo.
const justCancelled=c=>c.auto&&c.card?.bookings.every(b=>b.change==='cancel')&&Date.now()-Date.parse(c.received)<7*864e5;
const letterRow=c=>{
  // On a trip that exists, the email is named and dated by what is in it.
  const t=c.card,known=t&&data.trips[t.trip],inside=known?t.bookings.filter(b=>b.name):[],first=inside.map(b=>b.date).filter(Boolean).sort()[0];
  const name=t?inside.length?inside[0].name+(inside.length>1?' + '+(inside.length-1)+' more':''):known?.name||t.name:c.subject;
  return {id:c.id,letter:c,state:c.state==='review'?'letter':'letter-'+c.state,archived:['approved','closed'].includes(c.state)&&!settled.has(c.id)&&!justCancelled(c)||Boolean(known&&c.plans?.length&&!c.dayless),reasons:[],files:c.files||[],
    data:{type:'inbox',name,trip:t?t.trip||c.made:'',provider:t?t.bookings.length+(t.bookings.length===1?' booking':' bookings')+' from '+(c.sender||'an email'):'From '+(c.sender||'an email'),date:first||t?.start||''}};
};
// A plan the family still has to book, or one that came by email. It is the trip's own plan, shown here as well.
const planRow=p=>({id:'plan-'+p.id,plan:p,state:'plan-pending',reasons:[],files:[],data:{...p,provider:''}});
// A plan or a booking, and one tap to change it. Only a booking can be pending.
const plannable=['Lodging','Restaurant','Activity','Tour','Concert','Theater'];
const stands=now=>`<div class="stands" role="group" aria-label="Plan or booking">${['Plan','Booking'].map(s=>`<button type="button" class="is-${s.toLowerCase()}" data-do="stand/${s}" aria-pressed="${(s==='Plan')===(now==='Plan')}">${s}</button>`).join('')}</div>${now==='Plan'?'':`<div class="stands" role="group" aria-label="Status">${['Pending','Booked'].map(s=>`<button type="button" class="is-${s.toLowerCase()}" data-do="stand/${s}" aria-pressed="${s===now}">${s}</button>`).join('')}</div>`}`;
async function stand(to){
  const i=cur(),now=i.plan?i.plan.book?'Pending':'Plan':'Booked';
  if(to===now||to==='Booking'&&now!=='Plan')return;
  if(i.plan)return actPlan(to==='Plan'||to==='Pending'?{set:{book:to==='Pending'}}:{booked:true},{Booking:'A booking now.',Booked:'Booked.',Pending:'Pending, still to book.',Plan:'A plan now, nothing to book.'}[to],to==='Booking');
  const box=node('detail'),buttons=[...box.querySelectorAll('.stands button')];
  buttons.forEach(b=>b.disabled=true);
  try{
    const {plan}=await api('unbook/'+encodeURIComponent(i.target),{book:to==='Pending'});tell('changed');tab='All';
    await reload('plan-'+plan);bookingAddress(null,true);toast(to==='Pending'?'Pending. Tap Booked to bring the booking back.':'A plan now. Tap Booking to bring the booking back.');
  }finally{buttons.forEach(b=>b.disabled=false)}
}
function planDetail(i){
  const p=i.plan;
  return `<div class="line"><div class="tags">${status(i)}<small>${p.book?'On your plan, not booked yet':'On your plan, nothing to book'}</small></div>${i.email?btn('letter-reopen',i.email.letter.card.bookings.length>1?'Undo this email':'Undo','undo'):''}</div>
    <h2>${esc(p.name)}</h2><p>${esc(data.trips[p.trip]?.name||'')}</p>${stands(p.book?'Pending':'Plan')}
    ${facts({date:p.date,start:p.start,endDate:p.endDate,end:p.end,reference:p.reference,phone:p.phone,email:p.email,address:p.address,note:p.note})}
    <p class="error" role="alert"></p>${framed?'<div class="actions letter-actions">'+btn('plan-edit','Edit')+'</div>':''}`;
}
async function actPlan(change,said,gently=false){
  const i=cur(),box=node('detail'),buttons=[...box.querySelectorAll('.actions button,.stands button')],error=box.querySelector('.error');
  buttons.forEach(b=>b.disabled=true);error.textContent='';
  try{
    try{await api('plan',{scope:i.plan.trip,id:i.plan.id,...change})}
    catch(err){
      // Something a booking needs is missing, such as its time. It is a booking all the same, still pending.
      if(!gently||err.status!==400)throw err;
      await api('plan',{scope:i.plan.trip,id:i.plan.id,set:{book:true}});said='Pending. '+err.message+', then tap Booked.';
    }
    tell('changed');tab='All';
    await reload();const made=data.events.find(e=>e.data.plan===i.plan.id);selected=data.items.find(x=>made&&x.target===made.id)?.id||selected;draw();share();toast(said);
  }catch(err){error.textContent=err.message;buttons.forEach(b=>b.disabled=false)}
}
const span=(a,b)=>!a?'Dates needed':!b||a===b?day(a):a.slice(0,7)===b.slice(0,7)?day(a).replace(/,/,'–'+Number(b.slice(8))+','):a.slice(0,4)===b.slice(0,4)?day(a).replace(/, \d{4}$/,'')+' – '+day(b):day(a)+' – '+day(b);
const dues=b=>[...(b.payments||[]).map(p=>[p.paid?'Paid':'Pay',[p.amount,p.date?(p.paid?'on ':'by ')+day(p.date):p.paid?'':'no date given'].filter(Boolean).join(' ')]),
  ...(b.deadlines||[]).map(d=>[d.what||'Deadline',[day(d.date),d.time].filter(Boolean).join(', ')])];
// A change shows what it was before, next to what it becomes.
const changedTo=b=>Object.entries(b.was||{}).map(([k,v])=>[{date:b.type==='Lodging'?'Check-in':'Date',start:'Time',endDate:b.type==='Lodging'?'Check-out':'Until',end:'End time',flightNumber:'Flight',origin:'From',destination:'To',reference:'Code',total:'Total'}[k],...[v,b[k]].map(x=>/date$/i.test(k)?day(x):x)]).filter(x=>x[0]);
const wasList=b=>{const rows=changedTo(b);return rows.length?'<dl class="dues was">'+rows.map(([k,old,now])=>`<div><dt>${k}</dt><dd><s>${esc(old)}</s> → <b>${esc(now)}</b></dd></div>`).join('')+'</dl>':''};
// A new booking without a code, or without a way to reach the place, says so before it is approved.
const lacking=b=>[!b.reference&&'code',b.type!=='Flight'&&!b.phone&&!b.email&&'phone or email'].filter(Boolean);
const pairs=list=>list.length?'<dl class="dues">'+list.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')+'</dl>':'';
function letterBooking(b,extra='',booked=false){
  const none=booked&&b.change==='new'?lacking(b):[];
  const change={update:'Changes a booking',cancel:'Cancels a booking'}[b.change];
  const when=!b.date&&b.change==='new'?'No day yet':b.type==='Lodging'?span(b.date,b.endDate):[span(b.date,b.endDate),[b.start,b.end].filter(Boolean).join(' – ')||(b.part==='None'?'':b.part)].filter(Boolean).join(' · ');
  const title=b.type==='Flight'?[b.flightNumber,b.origin&&b.origin+' → '+b.destination].filter(Boolean).join(' · ')||b.name:b.name;
  return `<div class="card letter-booking"><span class="glyph">${icon(b.type)}</span><div><h3>${esc(title)}</h3>
    <p>${esc([change,when,b.type==='Lodging'&&b.start?'Check in '+b.start:'',b.type==='Lodging'&&b.end?'Check out '+b.end:''].filter(Boolean).join(' · '))}</p>
    ${b.room?`<p>${esc(b.room)}</p>`:''}${wasList(b)}
    <dl class="dues">${[['Code',b.reference],['Total',b.total]].filter(x=>x[1]).map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${pairs(dues(b))}
    ${b.problems?.length?`<p class="warning">${esc(b.problems.join(' · '))}</p>`:''}${none.length?`<p class="lacks">No ${none.join(', ')} in this email. Add with Fix, or later in Booking.</p>`:''}${extra}
    <details><summary>More</summary><p>${[b.address,b.phone,b.email,b.includes&&'Includes: '+b.includes,b.note,b.travelers].filter(Boolean).map(esc).join('<br>')||'Nothing else in the email.'}</p></details></div></div>`;
}
// Each event of an email is looked up on Google Maps, so a person can say "yes, that one" or add it as it is.
const spots={};
const isPlan=i=>{const t=i.letter?.card;return Boolean(t&&i.letter.state==='review'&&data.trips[t.trip]&&t.status==='research'&&canPlan(t))};
const wordsOf=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>3);
function spotChoice(i,n){
  const s=spots[i.id];
  if(!s)return '<div class="spots" aria-live="polite"><p class="small">Looking on Google Maps…</p></div>';
  const rows=s.places[n]||[],picked=s.pick[n]||'';
  if(!rows.length)return '<p class="small">No match on Google Maps. It will be added as it is.</p>';
  // Said now, a day that is closed can still be changed. Holiday hours count only for the coming week.
  const day=i.letter.card.bookings[n]?.date||'',said=p=>day?p.hours?.[['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][new Date(day+'T12:00').getDay()]]||'':'';
  const shut=p=>/^closed\b/i.test(said(p))&&(!/\(/.test(said(p))||Math.abs(new Date(day)-Date.now())<6*864e5);
  const one=p=>`<label class="spot"><input type="radio" name="spot-${n}" value="${esc(p.place)}" ${picked===p.place?'checked':''}>${p.pic?`<img src="${esc(p.pic)}" alt="">`:'<span class="glyph">'+icon('Activity')+'</span>'}<span><b>${esc(p.name)}</b><small>${esc([p.rating?'★ '+p.rating+(p.reviews?' ('+p.reviews.toLocaleString('en-US')+')':''):'',p.kind].filter(Boolean).join(' · '))}</small><small>${esc(p.address)}</small>${shut(p)?'<small class="shut">Google lists it as closed that day</small>':''}</span></label>`;
  const more=rows.slice(1);
  return `<fieldset class="spots"><legend>Is it this one?</legend>${one(rows[0])}${more.length?`<details ${more.some(p=>p.place===picked)?'open':''}><summary>${more.length} other ${more.length===1?'match':'matches'}</summary>${more.map(one).join('')}</details>`:''}
    <label class="spot plain"><input type="radio" name="spot-${n}" value="" ${picked?'':'checked'}><span>No, add it as it is</span></label></fieldset>`;
}
async function findSpots(i){
  if(!isPlan(i)||spots[i.id]?.places||findSpots.busy===i.id)return;
  findSpots.busy=i.id;
  let places={};
  try{places=(await api('letter/'+i.letter.letter,{index:i.letter.index,command:'look'})).places}catch{}
  findSpots.busy='';
  // The first match is ticked only when the names agree.
  const pick={};
  i.letter.card.bookings.forEach((b,n)=>{const top=places[n]?.[0],own=wordsOf(b.name);if(top&&wordsOf(top.name).some(w=>own.includes(w)))pick[n]=top.place});
  spots[i.id]={places,pick};
  if(selected===i.id&&fixing!==i.id)detail();
}
addEventListener('change',e=>{
  const n=e.target.name?.match?.(/^spot-(\d+)$/)?.[1];
  if(n!==undefined&&spots[selected])spots[selected].pick[n]=e.target.value;
});
function letterDetail(i){
  const c=i.letter,t=c.card;
  const source=`<details><summary>The email</summary><p class="small">${esc(c.subject)} · ${esc(c.sender)} · ${time(c.received)}</p>
    ${c.files?.length?'<p>'+c.files.map(f=>btn('download/'+f.id,f.name,'link')).join('<br>')+'</p>':''}<pre>${esc(c.text)}</pre></details>`;
  if(!t)return `<div class="line">${status(i)}</div><h2>${esc(c.subject)}</h2><p>${c.state==='waiting'?'This email has arrived and waits to be read. Its trips will appear here.':'This email couldn’t be read. Add it with Import booking.'}</p>${source}`;
  const known=data.trips[t.trip],head=[t.place,span(known?.start||t.start,known?.end||t.end)].filter(Boolean).join(' · ');
  if(c.state!=='review'){
    const label=data.trips[c.made]?tripLabel({trip:c.made,date:t.start}):'';
    return `<div class="line">${status(i)}${btn('letter-reopen',c.state==='closed'?'Reopen':'Undo','undo')}</div><h2>${esc(known?.name||t.name)}</h2><p>${esc(head)}</p>
      ${c.state==='planned'?`<div class="actions letter-actions">${btn('letter-book','Booked','primary')}</div><p class="error" role="alert"></p>`:''}
      ${c.state==='closed'?'<p class="note">Closed. Nothing was booked.</p>':label?'<p>'+label.replace('</a>',' →</a>')+'</p>':''}${c.state==='closed'?'':t.bookings.map(b=>letterBooking(b)).join('')}${source}`;
  }
  const what=t.status==='cancelled'?'Cancels plans':known?(c.becomes?'Research trip, becomes booked':'Already on your list'):t.status==='research'?'New research trip':'New booked trip';
  if(fixing===i.id)return letterFix(i);
  return `<div class="line"><div class="tags">${status(i)}<small>${esc(what)}</small></div></div>
    <h2>${esc(known?.name||t.name)}</h2><p>${esc(head)}</p>
    ${c.held||c.doubts.length||t.sure<70?`<div class="note warning">${[c.held||(t.sure<70?'I’m not sure about this trip. Check it before you approve.':''),...c.held.startsWith('I want to be sure')?[]:c.doubts].filter(Boolean).map(x=>`<p>${esc(x)}</p>`).join('')}</div>`:''}
    <div class="actions letter-actions">${known&&t.status==='research'&&canPlan(t)?btn('letter-plan','Plan','primary').replace('<button',spots[i.id]?'<button':'<button disabled')+btn('letter-approve','Booking'):t.status==='cancelled'?btn('letter-approve','Cancel these','primary'):btn('letter-approve',t.bookings.length&&t.bookings.every(b=>b.change==='update')?'Update booking':'Booking','primary')+(canPlan(t)?btn('letter-plan',known?'Plan':'Pending'):'')}${btn('letter-fix','Fix')}${btn('letter-close','Dismiss','link')}</div><p class="error" role="alert"></p>
    ${t.bookings.map((b,n)=>letterBooking(b,isPlan(i)?spotChoice(i,n):'',t.status==='booked')).join('')||'<p>No bookings in this email.</p>'}
    ${t.open.length?`<div class="group"><h3>Good to know</h3><ul>${t.open.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}${source}`;
}
// A plan can hold a stay, a meal or an activity. A new trip can plan anything.
const canPlan=t=>t.status!=='cancelled'&&(!data.trips[t.trip]||t.bookings.length>0&&t.bookings.every(b=>b.change==='new'&&plannable.includes(b.type)));
const letterKinds=()=>Object.fromEntries(Object.keys(data.types).filter(k=>data.types[k].guide!=='Reference').map(k=>[k,k]));
function letterFix(i){
  const t=i.letter.card,today=new Date().toISOString().slice(0,10);
  const trips=Object.fromEntries(Object.entries(data.trips).filter(([k,v])=>!v.history&&(v.end>=today||k===t.trip)).sort((a,b)=>a[1].start.localeCompare(b[1].start)).map(([k,v])=>[k,v.name+' · '+span(v.start,v.end)]));
  const upcoming=data.events.filter(e=>!data.trips[e.data.trip]?.history&&(e.data.endDate||e.data.date)>=today);
  return `<div class="line"><h2>Fix</h2>${btn('letter-cancel','Cancel','link')}</div>
  <form id="letterFix"><div class="grid"><div class="full">${select('trip',t.trip,{'':'New trip',...trips},'Trip')}</div></div>
    <div class="grid" id="newTrip" ${t.trip?'hidden':''}>${input('name',t.name,'text','Trip name')}${input('place',t.place,'text','Main town')}${input('start',t.start,'date','First day')}${input('end',t.end,'date','Last day')}
      ${input('zone',t.zone,'text','Time zone')}</div>
    ${t.bookings.map((b,n)=>`<fieldset data-from="${n}"><div class="line"><h3>${esc(b.name||b.type)}</h3>${btn('letter-drop/'+n,'Remove','link')}</div><div class="grid">
      ${select('type',b.type,letterKinds(),'Type')}${input('name',b.name)}
      ${input('date',b.date,'date',b.type==='Lodging'?'Check-in':'Date')}${input('start',b.start,'time','Time')}
      ${input('endDate',b.endDate,'date',b.type==='Lodging'?'Check-out':'End date')}${input('end',b.end,'time','End time')}
      ${b.type==='Flight'?input('flightNumber',b.flightNumber)+input('origin',b.origin,'text','From (code)')+input('destination',b.destination,'text','To (code)'):input('address',b.address)}
      ${input('reference',b.reference,'text','Code')}${input('room',b.room,'text',b.type==='Lodging'?'Room':'Seats or cabin')}${input('total',b.total)}
      ${input('phone',b.phone||'','tel','Phone')}${input('email',b.email||'','text','Email')}
      ${select('change',b.change,{new:'New booking',update:'Changes a booking',cancel:'Cancels a booking'},'What is this?')}
      ${select('existing',b.existing,{'':'None',...Object.fromEntries(upcoming.map(e=>[e.id,e.data.name+' · '+day(e.data.date)]))},'Which booking?')}
      ${b.payments.map((p,k)=>`<div class="full grid" data-payment="${k}">${input('amount',p.amount,'text',p.paid?'Paid':'To pay')}${input('date',p.date,'date',p.paid?'Paid on':'Due')}</div>`).join('')}
      ${b.deadlines.map((d,k)=>`<div class="full grid" data-deadline="${k}">${input('what',d.what,'text','Deadline')}${input('date',d.date,'date','Until')}</div>`).join('')}
    </div></fieldset>`).join('')}
    <p class="error" role="alert"></p><div class="actions"><button class="primary" type="submit" value="booked">${t.status==='cancelled'?'Cancel these':'Booking'}</button>${canPlan(t)?'<button type="submit" value="research">Plan</button>':''}</div></form>`;
}
function bindLetterFix(i){
  const form=node('letterFix');if(!form)return;
  const t=i.letter.card,trip=form.querySelector('[name=trip]');
  (trip.onchange=()=>{node('newTrip').hidden=Boolean(trip.value);const plan=form.querySelector('[value=research]');if(plan)plan.textContent=trip.value?'Plan':'Pending';})(); // A new trip is booked or pending as a whole.
  for(const box of form.querySelectorAll('fieldset')){
    const change=box.querySelector('[name=change]'),which=box.querySelector('[name=existing]').closest('label');
    (change.onchange=()=>{which.hidden=change.value==='new';})();
  }
  form.onsubmit=e=>{
    e.preventDefault();
    const read=(box,names)=>Object.fromEntries(names.map(k=>[k,box.querySelector(`:scope [name="${k}"]`)?.value.trim()]).filter(([,v])=>v!==undefined));
    const fields={trip:trip.value,status:t.status==='cancelled'?'cancelled':e.submitter?.value||'booked',...(trip.value?{}:read(node('newTrip'),['name','place','start','end','zone']))};
    fields.bookings=[...form.querySelectorAll('fieldset:not([hidden])')].map(box=>{
      const from=Number(box.dataset.from),b=t.bookings[from];
      return {from,...read(box,['type','name','date','start','endDate','end','flightNumber','origin','destination','address','reference','room','total','phone','email','change','existing']),
        payments:b.payments.map((p,k)=>({...p,...read(box.querySelector(`[data-payment="${k}"]`),['amount','date'])})),
        deadlines:b.deadlines.map((d,k)=>({...d,...read(box.querySelector(`[data-deadline="${k}"]`),['what','date'])}))};
    });
    actLetter('approve',fields);
  };
}
async function actLetter(command,fields){
  const i=cur()?.email||cur(),c=i?.letter,box=node('detail');
  // What was picked on the map goes along, unless Fix gave the event another name or trip.
  const t=c?.card,rows=fields?.bookings,places={};
  if(command==='approve'&&fields?.status==='research'&&(fields.trip===undefined||fields.trip===t.trip))for(const [n,p] of Object.entries(spots[i.id]?.pick||{})){
    const row=rows?.find(r=>r.from===Number(n));
    if(p&&(!rows||row&&row.name===t.bookings[n].name))places[n]=p;
  }
  if(!c||box.hasAttribute('aria-busy'))return;
  const buttons=[...box.querySelectorAll('.actions button,.undo')],error=box.querySelector('.error');
  box.setAttribute('aria-busy','true');buttons.forEach(b=>b.disabled=true);if(error)error.textContent='';
  try{
    await api('letter/'+c.letter,{index:c.index,command,...(fields?{fields}:{}),...(Object.keys(places).length?{places}:{})});
    fixing='';
    if(command==='reopen'){settled.delete(i.id);if(['Archive','Pending'].includes(tab))tab='All';}else{settled.add(i.id);tab='All';}
    tell('changed');
    await reload(i.id);box.scrollTop=0;
    toast({approve:fields?.status==='research'?(data.trips[fields.trip??t.trip]?'Added to your plan. Undo is here.':'Pending, not booked yet. Undo is on this card.'):'Booked. Undo is here.',book:'Booked. Undo is here.',close:'Closed. You can reopen it here.',reopen:'Back to review. Nothing from this card is booked.'}[command]);
  }catch(err){if(error)error.textContent=err.message;else toast(err.message);}
  finally{box.removeAttribute('aria-busy');buttons.forEach(b=>b.disabled=false);}
}
// The window that opened this names the trip.
function readFocus(){focusTrip=Object.hasOwn(data.trips,desk[2])?desk[2]:Object.keys(data.trips).find(k=>desk[2]&&data.trips[k].slug===desk[2])||'';}
const tripDesk=key=>'/travel/reservations/'+(key?(data.trips[key].slug||key)+'/':'');
const inFocus=i=>loose?noTrip(i)||settled.has(i.id):!!focusTrip&&(i.letter?i.data.trip:(ev(i)||i).data.trip)===focusTrip;
const ev=i=>data.events.find(e=>e.id===i.target);
const pending=i=>!i.archived&&['letter','letter-waiting','letter-stuck','reminder','review','unknown','undone'].includes(i.state);
function toast(msg){clearTimeout(timer);node('toast').hidden=false;node('toast').textContent=msg;timer=setTimeout(()=>node('toast').hidden=true,5200);}
let account;
const endpoint=document.querySelector('meta[name="travel-api"]').content+'/travel/api/';
function lock(msg) {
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
  if(reply.status===401)lock('Sign in to Travel to open your bookings.');
  if(reply.status===403&&path==='ri/list')lock('Only Travel managers can open bookings.');
  throw Object.assign(Error(err.error||({401:'Sign in to Travel again.',403:'Check the Google account and permissions.',413:'Use a file smaller than 20 MB.',422:'Allow Gmail access and try again.',429:'Another import is running. Try again shortly.'})[reply.status]||'Could not complete this step. Please try again.'),{status:reply.status});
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
  if(!account.email)return lock('Sign in to Travel to open your bookings.');
  if(!account.manager)return lock('Only Travel managers can open bookings.');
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
    const script=code.replace('__OWNER__',JSON.stringify(account.email)).replace('__QUERY__',JSON.stringify(filter)).replace('__PEOPLE__',JSON.stringify(roster.managers.map(s=>s.toLowerCase()))).replace('__API__',new URL(endpoint).origin);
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
  if(i.plan)return i.plan.book?'<span class="pill wait">Pending</span>':'<span class="pill plan">Plan</span>';
  if(i.letter){const [label,style]={letter:['Review','wait'],'letter-waiting':['Waiting to be read',''],'letter-stuck':['Not read','wait'],'letter-approved':['Booked','good'],'letter-planned':i.letter.plans?.length?['Plan','plan']:['Pending','wait'],'letter-closed':['Dismissed','']}[i.state];return `<span class="pill ${style}">${label}</span>`;}
  if(i.resolution)return '<span class="pill">'+(i.resolution.outcome==='wontfix'?'Kept':'Resolved')+'</span>';
  if(i.state==='reminder')return '<span class="pill wait">Review</span>';
  if(i.state==='auto'&&i.data.familyEntry)return '<span class="pill good">Booked · Family email</span>';
  if(i.state==='auto'&&i.channel==='calendar')return '<span class="pill good">Booked · Imported</span>';
  if(i.state==='auto'&&i.data.action==='amend')return '<span class="pill good">Booked · Updated</span>';
  const [label,style]=({history:['Earlier version',''],auto:['Booked · Auto','good'],confirmed:['Booked','good'],review:['Review','wait'],unknown:['Tag manually',''],undone:['Undone','wait'],cancelled:['Cancelled',''],observed:['Flight update','good'],duplicate:['Duplicate',''],reference:['Reference',''],dismissed:['Dismissed','']})[i.state]||['Check',''];
  return `<span class="pill ${style}">${label}</span>`;
}
const pastRank=b=>data.trips[b.trip]?.history?1:0;
function visible(name){
  if(name==='Pending')return visible('All').filter(i=>i.plan?.book||i.state==='letter-planned'&&!i.letter.plans?.length);
  if(name==='Review')return data.items.filter(i=>pending(i)&&inFocus(i)).sort((a,b)=>Number(!a.letter)-Number(!b.letter)||Number(a.state==='reminder')-Number(b.state==='reminder')||(a.data.date||'').localeCompare(b.data.date||''));
  if(name==='Booked')return data.events.filter(e=>loose?!data.trips[e.data.trip]:!!focusTrip&&e.data.trip===focusTrip).sort((a,b)=>pastRank(a.data)-pastRank(b.data)||(a.data.date+a.data.start).localeCompare(b.data.date+b.data.start)).map(e=>data.items.find(i=>i.target===e.id&&['auto','confirmed'].includes(i.state))).filter(Boolean);
  return data.items.filter(i=>inFocus(i)&&!i.inHistory&&!['history','earlier','unchanged'].includes(i.state)&&Boolean(i.archived)===(name==='Archive')).sort((a,b)=>Number(!a.letter)-Number(!b.letter)||Number(a.state==='reminder')-Number(b.state==='reminder')||pastRank(a.data)-pastRank(b.data));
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
let openedAt='';
// What a booking is, and the one time worth knowing before it is opened.
function inShort(b){
  const kind={Lodging:'Stay',Restaurant:'Eat','Car Rental':'Car',Transportation:'Travel',Rail:'Train'}[b.type]||(['Tour','Activity','Event','Concert','Theatre'].includes(b.type)?'Do':b.type||'');
  const later=b.endDate&&b.endDate!==b.date?new Date(b.endDate+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'}):'',end=[later,b.end].filter(Boolean).join(', ');
  return [kind,b.type==='Lodging'?later&&'to '+later:b.type==='Car Rental'?end&&'return '+end:b.type==='Flight'?end&&'lands '+end:b.type==='Parking'?end&&'to '+end:''].filter(Boolean).join(' · ');
}
function rows(){
  if(tab==='Pending'&&!visible('Pending').length)tab='All';
  const set=visible(tab);
  if(!set.some(i=>i.id===selected))selected=(set[0])?.id||'';
  node('tabs').innerHTML=['All','Review',...(visible('Pending').length?['Pending']:[]),'Booked','Archive'].map(t=>btn('tab/'+t,t+' '+visible(t).length,tab===t?'active':'')).join('');
  const today=new Intl.DateTimeFormat('sv-SE').format(new Date()),byDay=Boolean(focusTrip);
  const over=byDay&&(data.trips[focusTrip]?.end||'')<today;
  const first=i=>byDay&&Boolean(i.letter)&&pending(i);
  if(byDay)set.sort((a,b)=>Number(first(b))-Number(first(a))||(a.data.date||'').localeCompare(b.data.date||'')||(a.data.start||'').localeCompare(b.data.start||''));
  let last=null;
  node('rows').innerHTML=set.map(i=>{
    const b=i.data;
    if(!byDay)return `<button data-do="select/${i.id}" aria-current="${i.id===selected}" class="row ${i.id===selected?'selected':''}"><span class="glyph">${icon(b.type)}</span><span><strong>${esc(b.name)}</strong><small>${esc([b.provider||b.type, b.date?day(b.date):b.minutes?b.minutes+' min':b.trip?'Dates needed':'Unassigned'].filter(Boolean).join(' · '))}</small>${status(i)}</span></button>`;
    const on=first(i)?'new':b.date||'',gone=on&&on<today&&!over?' gone-by':'',head=on===last?'':on==='new'?'<h3 class="day-line">From your email</h3>':`<h3 class="day-line${gone}" data-date="${esc(on)}">${on?esc(new Date(on+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'}))+(on===today?' · Today':''):'No date yet'}</h3>`;
    last=on;
    const plain=!i.letter&&['auto','confirmed'].includes(i.state)&&!i.resolution;
    return head+`<button data-do="select/${i.id}" aria-current="${i.id===selected}" class="row${gone}${i.id===selected?' selected':''}"><span class="when">${esc(b.start||'')}</span><span><strong>${esc(b.name)}</strong>${on==='new'&&b.date?`<small class="in-short">${esc(day(b.date))}</small>`:''}${plain&&inShort(b)?`<small class="in-short">${esc(inShort(b))}</small>`:''}</span>${plain?tab==='Booked'?'':'<span class="pill good">Booked</span>':status(i)}</button>`;
  }).join('')||`<div class="empty"><p>${tab==='Review'?'Nothing to review.':'No bookings here yet.'}</p></div>`;
  if(byDay&&openedAt!==tab){
    openedAt=tab;
    requestAnimationFrame(()=>{
      const list=node(stacked.matches&&!document.documentElement.classList.contains('only-list')?'inbox':'rows'),at=over||set.some(first)?null:[...document.querySelectorAll('.day-line')].find(x=>x.dataset.date>=today);
      if(at)list.scrollTop+=at.getBoundingClientRect().top-list.getBoundingClientRect().top;
      revealSelection();
    });
    return;
  }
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
  let anchor='';
  if(b.date>=trip.start&&b.date<=trip.end&&/^\d{4}-\d\d-\d\d$/.test(b.date)){
    const [year,month,day]=b.date.split('-').map(Number);
    const repeated=[year-1,year+1].some(y=>y+b.date.slice(4)>=trip.start&&y+b.date.slice(4)<=trip.end);
    anchor=repeated?b.date:'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')[month-1]+day;
  }
  return `<a class="go-trip" href="/travel/${encodeURIComponent(trip.slug||b.trip)}/${anchor}">${esc(trip.name)}</a>`;
}
function resultNote(i) {
  if(!i.resolution)return '';
  const {outcome,note,at}=i.resolution;
  return `<div class="review-result"><strong>${outcome==='wontfix'?'Kept':'Resolved'}</strong> · ${esc(time(at))}
    ${note?'<p>'+esc(note)+'</p>':''}<small>No reservation was changed by this decision.</small></div>`;
}
function reminderDetail(i) {
  const b=i.data;
  const targets=data.events.filter(e=>e.data.trip===b.trip&&b.rows.some(id=>(e.rowIds||[e.rowId]).includes(id)));
  const links=targets.map(e=>`<a href="${esc(e.path)}">${esc(e.data.name)} →</a>`);
  if(b.sheet&&(!targets.length||b.rows.some(id=>!targets.some(e=>(e.rowIds||[e.rowId]).includes(id)))))links.push(link(b.sheet,'Travel Sheet'));
  return `<div class="line">${status(i)}${i.archived?btn('restore','Reopen'):''}</div>
   <h2>${esc(b.name)}</h2><p>${tripLabel(b)} · ${esc(day(b.date))}</p>
   <p class="note">${esc(b.instruction)}</p><div class="actions">${links.join('')}</div>
   ${i.archived?resultNote(i):`<div class="group">
     <label>Note<textarea id="resolution" rows="2" maxlength="300" placeholder="Optional"></textarea></label>
     <p class="small">Keep leaves your trip as it is. Change lets you edit that day first.</p>
     <div class="actions">${btn('wontfix','Keep')}${btn('change','Change','primary')}</div></div>`}`;
}
// A confirmed booking, corrected in place. Google Maps fills in where it is.
let editing='',spotted=null,chosenSpot='';
const canEdit=i=>!i.letter&&!i.archived&&!i.resolution&&['auto','confirmed'].includes(i.state)&&Boolean(ev(i));
const editFields=b=>({name:b.name||'',date:b.date||'',start:b.start||'',endDate:b.endDate||'',end:b.end||'',reference:b.reference||'',phone:b.phone||'',email:b.email||'',manualAddress:addressText(b.manualAddress)||b.place?.address||''});
function editForm(b){
  const f=b.type==='Flight',v=editFields(b),box=(k,type,name,full)=>input(k,v[k],type,name).replace('<label>',full?'<label class="full">':'<label>');
  return `<form id="edit" autocomplete="off">
   ${f?'':`<div class="edit-find">${box('name','text','Name')}${btn('look','Look up')}</div><div id="spots" aria-live="polite"></div>`}
   <div class="grid">${box('date','date','Date')}${box('start','time','Start')}${box('endDate','date','End date')}${box('end','time','End')}
   ${f?'':box('manualAddress','text','Address',true)}${box('reference','text','Reference')}${box('phone','tel','Phone')}${box('email','email','Email',true)}</div>
   <p class="error" role="alert"></p><div class="actions"><button class="primary" type="submit">Save</button>${btn('edit-cancel','Cancel','link')}</div></form>`;
}
function drawSpots(){
  node('spots').innerHTML=spotted.length?`<fieldset class="spots"><legend>Is it one of these?</legend>${spotted.map(p=>`<label class="spot"><input type="radio" name="spot" value="${esc(p.place)}">${p.pic?`<img src="${esc(p.pic)}" alt="">`:'<span class="glyph">'+icon('Activity')+'</span>'}<span><b>${esc(p.name)}</b><small>${esc([p.rating?'★ '+p.rating.toFixed(1)+(p.reviews?' ('+p.reviews.toLocaleString('en-US')+')':''):'',p.kind].filter(Boolean).join(' · '))}</small><small>${esc(p.address)}</small></span></label>`).join('')}<label class="spot plain"><input type="radio" name="spot" value="" checked><span>None of these</span></label></fieldset>`:'<p class="small">No match on Google Maps. Try the name with its town.</p>';
}
async function lookSpot(){
  const form=node('edit'),q=form.elements.name.value.trim(),at=node('spots');
  if(!q){form.elements.name.focus();return}
  at.innerHTML='<p class="small">Looking…</p>';chosenSpot='';
  try{const {places}=await api('look/'+encodeURIComponent(cur().target),{look:{q}});if(at!==node('spots'))return;spotted=places;form.dataset.q=q;drawSpots()}
  catch(err){if(at===node('spots'))at.innerHTML='<p class="small">'+(err.status===429?'No lookups left this month.':'Couldn’t look it up. Try again.')+'</p>'}
}
function pickSpot(id){
  const form=node('edit'),{manualAddress:address}=form.elements,p=spotted.find(x=>x.place===id),was=editFields(ev(cur()).data);
  chosenSpot=p?id:'';address.value=p?p.address:was.manualAddress;address.readOnly=Boolean(p); // The booking keeps its own name: a restaurant can be inside a hotel.
}
async function saveEdit(){
  const form=node('edit'),i=cur(),was=editFields(ev(i).data),fields={},error=form.querySelector('.error'),go=form.querySelector('[type=submit]');
  if(go.disabled)return;
  for(const [k,v] of Object.entries(was))if(form.elements[k]&&form.elements[k].value.trim()!==v&&!(k==='manualAddress'&&chosenSpot))fields[k]=form.elements[k].value.trim();
  if(!Object.keys(fields).length&&!chosenSpot){editing='';detail();return}
  go.disabled=true;error.textContent='';
  try{
    await api('edit/'+encodeURIComponent(i.target),{fields,...(chosenSpot?{look:{q:form.dataset.q,place:chosenSpot}}:{})});
    editing='';tell('changed');await reload();toast('Saved. The trip shows it too.');
  }catch(err){error.textContent=err.message;go.disabled=false}
}
function controls(i,canUndo){
  if(i.resolution)return btn('restore','Reopen');
  if(i.archived)return btn('restore','Restore');
  const undo=i.email?btn('letter-reopen',i.email.letter.card.bookings.length>1?'Undo this email':'Undo','undo'):canUndo&&!(i.data.plan&&plannable.includes(i.data.type))?btn('undo','Undo','undo'):i.state==='undone'?btn('redo','Redo','primary'):'';
  return '<div class="actions">'+(pending(i)?btn('wontfix','Keep','link'):(canEdit(i)&&editing!==i.id?btn('edit','Edit','link'):'')+btn('archive','Archive','link'))+undo+'</div>';
}
function detail(){
  const i=cur(),el=node('detail');
  if(displayed!==selected){el.scrollTop=0;displayed=selected;if(editing!==selected)editing='';}
  if(!i){
    el.innerHTML=`<div class="empty">${icon('inbox')}<h2>${tab==='Review'?'All caught up':'Your booking inbox'}</h2>
     <p>${tab==='Review'?'There are no decisions waiting.':'Drop in a confirmation email, a PDF or a note. Clear bookings become private events. You can review the rest here.'}</p>
     ${btn('add','Import booking','primary')}</div>`;return;
  }
  if(i.plan){el.innerHTML=planDetail(i);return;}
  if(i.letter){el.innerHTML=letterDetail(i);bindLetterFix(i);if(fixing!==i.id)findSpots(i);return;}
  if(i.state==='reminder'){el.innerHTML=reminderDetail(i);return;}
  const b=i.data,e=pending(i)||i.archived?null:ev(i),canUndo=['auto','confirmed','observed','cancelled','reference'].includes(i.state);
  const active=e&&['auto','confirmed'].includes(i.state);
  const address=b.type==='Flight'?'':addressText(active?e.data.manualAddress??b.manualAddress:b.manualAddress);
  el.innerHTML=`<div class="line"><div class="tags">${status(i)}<small>${esc(({auto:'High confidence',review:'Needs review',unknown:'Unclassified',confirmed:i.reasons[0]==='Added from your email'?'Added from your email':'Confirmed by you'})[i.state]||'')}</small></div>${controls(i,canUndo)}</div>
   <h2>${esc(b.name)}</h2><p>${[esc(b.provider),tripLabel(b),b.minutes?esc([Math.floor(b.minutes/60)?Math.floor(b.minutes/60)+'h':'',b.minutes%60?b.minutes%60+'m':''].filter(Boolean).join(' ')):''].filter(Boolean).join(' · ')}</p>
   ${active&&editing!==i.id&&plannable.includes(b.type)&&data.trips[e.data.trip]&&!data.trips[e.data.trip].history?stands('Booked'):''}
   ${i.resolution?resultNote(i):i.archived?'<p class="note">Archived · Hidden from the inbox. Restore to manage this item.</p>':i.state==='undone'?'<p class="note">'+(i.previous?'The earlier booking is back in place.':'This item is back in Review.')+' Redo to reapply this decision, or edit the details below.</p>':e?.managed?'<p class="small">This booking sets the times shown on the trip.</p>':e?.guideMatch===true?'<p class="small">Times match the guide · Private copy</p>':e?.guideMatch===false?'<p class="note">Times differ from the guide. Check the latest notice.</p>':b.overlap?'<p class="note">A similar event is already in the guide. This copy stays in BookBot.</p>':''}
   ${pending(i)?review(i):editing===i.id&&canEdit(i)?editForm(e.data):active&&b.type==='Flight'?flight(e):facts({date:b.date,start:b.start,endDate:b.endDate,end:b.end,reference:b.reference,total:b.total,phone:b.phone,...b.details,address:address||b.details?.address,note:b.note})+pairs(dues(b))+(address?'':place(active?e.data.place:b.place,active?e.venue:null))}
   ${i.notices?historyPanel(i):i.files.length?`<div class="group"><h3>Documents</h3>${i.files.map(f=>btn('download/'+f.id, f.name+' · '+f.mode,'file')).join('')}</div>`:''}
   <details ${i.state==='unknown'?'open':''}><summary>Source &amp; decision</summary><p class="small">${esc(({manual:'Imported',calendar:'Calendar import',forward:'Family forward',discovery:'Review only'})[i.channel])} · ${esc(b.source)} · ${time(i.received)}</p>
   <p>${esc(i.subject)}</p><p class="small">${esc(i.reasons.join(' · '))}</p>
   <pre>${esc(b.evidence||'No readable text. Check the document.')}</pre></details>`;
  if(pending(i))bindReview(b);
}
function draw(){
  node('sync').hidden=node('automatic').hidden=!data.gmail;
  node('automatic').textContent=data.checked?'Gmail settings':'Connect Gmail';
  node('description').textContent=visible('Booked').length+' booked · '+(visible('Pending').length?visible('Pending').length+' pending · ':'')+visible('Review').length+' to review'+
    (data.checked?' · Checked '+time(data.checked*1000):data.gmail?' · Manual checks':'');
  node('foot').textContent=data.places+' saved places · '+data.decisions+' learning decisions';
  rows();detail();
  tell('waiting',{n:visible('Review').length});
}
function bookingAddress(i,replace=false){
  const booking=i?.target&&['auto','confirmed'].includes(i.state)?data.events.find(e=>e.id===i.target):null;
  const path=i&&(pending(i)||i.resolution)?i.path:booking?.path;
  const url=new URL(path||tripDesk(focusTrip),location.origin);
  if(url.href!==location.href)history.replaceState(null,'',url);
}
function followBooking(){
  if(!data)return;
  readFocus();
  const sent=location.hash.match(/^#at=((?:booking|review)\/[1-9]\d*)$/);
  if(sent)history.replaceState(null,'','/travel/reservations/'+sent[1]+'/');
  const path=location.pathname.replace(/\/?$/,'/');
  const route=path.match(/^\/travel\/reservations\/(booking|review)\/[1-9]\d*\/$/);
  const legacy=location.hash.match(/^#(booking|review)=([\w-]+)$/);
  const params=legacy?new URLSearchParams(location.hash.slice(1)):new URLSearchParams(location.search);
  const review=route?route[1]==='review':params.has('review');
  const uid=route?(review?data.items:data.events).find(x=>x.path===path)?.id:params.get(review?'review':'booking');
  if(!uid&&!route){bookingAddress(null,true);tab='All';selected='';return;}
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
  data=await api('list',framed&&desk[1]!=='loose'&&desk[2]?{trip:desk[2]}:{});
  // A booking's times can be corrected after it was read. The list shows what the booking says now.
  const booked=new Map(data.events.map(e=>[e.id,e.data]));
  for(const i of data.items){const b=['auto','confirmed'].includes(i.state)&&booked.get(i.target);if(b)i.data={...i.data,...b}}
  data.items=[...(data.letters||[]).map(letterRow),...(data.plans||[]).map(planRow),...data.items];
  // An email that was just booked gives way to its booking, so one booking is one line. Undo moves along.
  // So does an email that became plans: each plan is one line, and Undo is on it.
  for(const i of data.items.filter(i=>i.plan?.letter)){i.email=data.items.find(c=>c.id===i.plan.letter);if(id===i.plan.letter){id=i.id;whole=true}}
  if(!loose)for(const card of data.items.filter(i=>i.letter?.state==='approved'&&(settled.has(i.id)||i.letter.auto))){
    const made=data.items.filter(i=>!i.letter&&i.data.letter===card.letter.letter&&i.data.trip===card.data.trip&&['auto','confirmed'].includes(i.state)&&ev(i));
    // Its booking stands as a plan now: that plan is its line.
    const plan=data.items.find(i=>i.plan?.was===card.letter.letter);
    if(!made.length&&plan){card.archived=true;if(id===card.id){id=plan.id;whole=true}}
    if(!made.length)continue;
    card.archived=true;
    for(const i of made)i.email=card;
    if(id===card.id){id=made[0].id;whole=true}
  }
  if(id)selected=id;
  if(initial)followBooking();
  if(asked){asked=false;tab='Review';selected=''}
  draw();
  if(initial&&framed)tell('ready');
  share(initial);
}
async function decide(command,fields={}){
  const before=cur();
  await api('item/'+selected,{command,fields});tell('changed');
  bookingAddress(null,true);
  tab=['undo','wontfix'].includes(command)?'Review':command==='restore'&&['reminder','undone','review','unknown','dismissed'].includes(before.state)?'Review':
      command==='archive'?tab:'All';
  if(command==='undo'&&before.data.plan)tab='All';
  await reload(command==='undo'&&before.data.plan?'plan-'+before.data.plan:undefined);
  if(selected===before.id)bookingAddress(cur(),true);
  toast(command==='undo'&&before.data.plan?'Back to Pending on your plan.':({wontfix:'Kept as it is. You can reopen it in Archive.',undo:before.previous?'Change undone. Redo is in Review.':'Moved to Review. You can redo this decision.',redo:'Decision restored.',confirm:'Saved in BookBot.',archive:'Moved to Archive. You can restore it there.',restore:'Restored from Archive.'})[command]);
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
  if(op==='letter-approve')await actLetter('approve',cur().letter.card.status==='research'?{status:'booked'}:undefined);
  if(op==='stand')await stand(k);
  if(op==='plan-edit')tell('plan',{id:cur().plan.id});
  if(op==='letter-plan')await actLetter('approve',{status:'research'});
  if(op==='letter-book')await actLetter('book');
  if(op==='letter-close')await actLetter('close');
  if(op==='letter-reopen')await actLetter('reopen');
  if(op==='letter-fix'){fixing=selected;detail();node('detail').scrollTop=0;node('letterFix').elements.trip.focus();}
  if(op==='letter-cancel'){fixing='';detail();}
  if(op==='letter-drop')node('letterFix').querySelector(`[data-from="${k}"]`).hidden=true;
  if(op==='edit'){editing=selected;spotted=null;chosenSpot='';detail();(node('edit').elements.name||node('edit').elements.date).focus({preventScroll:true});}
  if(op==='edit-cancel'){editing='';detail();}
  if(op==='look')await lookSpot();
  if(op==='resetPlace')await savePlace(true);
  if(op==='cancelPlace'){detail();$('#detail .refine summary')?.focus();}
  if(op==='tab'){tab=k;draw();node(stacked.matches?'inbox':'rows').scrollTop=0;revealSelection();bookingAddress(null);whole=false;share(true);}
  if(['undo','redo','archive','restore'].includes(op))await decide(op);
  // The trip owns its plans, so the change is made there.
  if(op==='change'){
    const i=cur();
    if(framed)tell('change',{id:i.id});
    else location.assign($('#detail .go-trip')?.href||'/travel/');
  }
  if(op==='wontfix'){
    const note=node('resolution')?.value.trim()||'',actions=[...node('detail').querySelectorAll('[data-do="change"],[data-do="wontfix"]')];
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
  if(op==='download'){
    const f=cur().files.find(f=>f.id===k),file=await api('file/'+k,null,true);
    const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  }
}
// A click followed by any key, Copy for example, makes the browser outline the last thing clicked.
// Keep that outline for people who move with the keyboard.
document.addEventListener('pointerdown',()=>{document.documentElement.dataset.pointer=''},true);
document.addEventListener('keydown',e=>{if(/^(Tab|Arrow)/.test(e.key))delete document.documentElement.dataset.pointer},true);
document.addEventListener('click',e=>{
  // A link to a trip leaves the window and opens there.
  const a=framed&&e.target.closest('a[href^="/travel/"]');
  if(a&&!a.getAttribute('href').startsWith('/travel/reservations/')&&!e.metaKey&&!e.ctrlKey){e.preventDefault();tell('open',{href:a.getAttribute('href')});}
});
document.addEventListener('keydown',e=>{if(framed&&e.key==='Escape'&&!e.defaultPrevented&&!document.querySelector('dialog[open],.transfer.open'))tell('close')});
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-do]');if(!b)return;
  if(b.dataset.do.startsWith('select/')){
    selected=b.dataset.do.split('/')[1];
    for(const row of node('rows').querySelectorAll('.row')){
      row.classList.toggle('selected',row===b);
      row.setAttribute('aria-current',String(row===b));
    }
    whole=false;share();
    detail();bookingAddress(cur());revealSelection();
    if(stacked.matches)node('detail').scrollIntoView({block:'start'});
    return;
  }
  if(b.dataset.do==='connection'){await onAction('connection');return;}
  b.disabled=true;
  try{await onAction(b.dataset.do);}catch(err){toast(err.message);}finally{b.disabled=false;}
});
node('detail').addEventListener('change',e=>{
  if(!e.target.closest('#edit'))return;
  if(e.target.name==='spot')pickSpot(e.target.value);
  // A one-day booking that moves takes its end date along.
  if(e.target.name==='date'){const b=ev(cur()).data,end=node('edit').elements.endDate;if(end.value&&b.endDate===b.date)end.value=e.target.value}
});
node('detail').addEventListener('submit',e=>{
  if(e.target.id==='refine'){e.preventDefault();savePlace();}
  if(e.target.id==='edit'){e.preventDefault();saveEdit();}
});
node('input').onsubmit=async e=>{
  e.preventDefault();const f=new FormData(e.target),submit=$('#input .primary');submit.disabled=true;
  try{
    if(f.get('file').size&&f.get('note').trim())throw Error('Choose a file or a note for each import.');
    if(!f.get('file').size&&!f.get('note').trim())throw Error('Choose a file or enter a note.');
    const r=await api('ingest',f);tell('changed');tab='All';await reload(r.id);bookingAddress(cur());node('import').close();toast('Import processed.');
  }catch(err){$('#input .error').textContent=err.message;}finally{submit.disabled=false;}
};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('.transfer')){$('.transfer').classList.remove('open');document.activeElement.blur();}});
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&data){
    if(!node('import').open&&!node('review')&&!node('letterFix')&&!node('edit')&&!node('resolution')&&!$('.refine[open]'))reload().catch(err=>toast(err.message));
    else request('session',{check:true}).then(r=>r.json()).then(s=>{if(!s.manager||s.email!==account.email)location.reload();}).catch(()=>lock('Sign in again to continue.'));
  }
});
// This page only ever shows inside a window on Travel. Opened by itself, it leads to the trip or to Settings.
if(framed)openInbox().catch(err=>lock(err.message));
else{
  const at=location.hash.match(/^#at=((?:booking|review)\/[1-9]\d*)$/)?.[1],old=new URLSearchParams(location.hash.slice(1)+'&'+location.search.slice(1)),id=at||old.get('booking')||old.get('review'),trip=old.get('trip');
  location.replace('/travel/'+(id?'#booking='+encodeURIComponent(id):/^[a-z0-9-]+$/.test(trip||'')?trip+'/#booking':'#settings'));
}
