// The published inventory and a live read share one projection. Only the
// verified workbook and numeric tab ID from the sealed guide can supply rows.
function eventBadge(status) {
  return attr(el('span','event-status',status),{'data-status':status});
}
function itineraryRows(rows,source) {
  const fields=Object.keys(eventColumns);
  const dates=new Set(source.days.map(d=>d.date));
  if(JSON.stringify(rows[0])!==JSON.stringify(Object.values(eventColumns))) {
    throw new PackingAccessError('Check the column headings on Itinerary.');
  }
  const external=new Map(source.agenda.filter(e=>e.source==='TripIt').map(e=>[e.id,e]));
  const seen=new Set(), owners=new Set(), events=[];
  for(const [index,row] of rows.entries()) {
    if(!index || !row.some(v=>v!=='')) continue;
    const fail=()=>{ throw new PackingAccessError('Check Itinerary row '+(index+1)+' for invalid or missing values.') };
    if(row.length>fields.length || row.some(s=>/[<>\x00-\x08\x0b\x0c\x0e-\x1f]/u.test(s))) fail();
    const e=Object.fromEntries(fields.map((f,i)=>[f,row[i]||'']));
    e.id ||= 'draft-'+(index+1);
    e.source ||= 'Sheet';
    if(!e.name || !e.kind || !/^[a-z][a-z0-9-]{0,63}$/.test(e.id) || seen.has(e.id) ||
       !['Booked','Planned','Maybe'].includes(e.status) ||
       !['Activity','Lodging','Transportation'].includes(e.type) ||
       !['Sheet','Email','Guide','TripIt'].includes(e.source)) fail();
    seen.add(e.id);
    if(e.sourceId) {
      const token=e.source+'|'+e.sourceId;
      if(owners.has(token)) fail();
      owners.add(token);
    }
    for (const k of ['url','image','sourceUrl']) if(e[k]) {
      if(!/^https:\/\/[^"\\\s]+$/.test(e[k])) fail();
      const u=new URL(e[k]);
      if(u.username||u.password||u.port||u.hostname==='mail.google.com') fail();
    }
    for(const k of ['date','endDate']) if(e[k]) {
      if(/^\d{1,6}$/.test(e[k])) e[k]=new Date(Date.UTC(1899,11,30)+Number(e[k])*86400000).toISOString().slice(0,10);
      if(!dates.has(e[k])) fail();
    }
    for(const k of ['start','end']) if(e[k]) {
      if(/^(?:0|0?\.\d+)$/.test(e[k])) {
        const v=Number(e[k])*1440, n=Math.round(v);
        if(Math.abs(v-n)>.00001 || n>=1440) fail();
        e[k]=String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
      }
      if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(e[k])) fail();
    }
    if((!e.date && (e.status!=='Maybe'||e.endDate||e.start||e.end)) ||
       (e.endDate && e.endDate<e.date) ||
       ((e.endDate||e.date)===e.date && (!e.endZone||e.endZone===e.zone) && e.end && e.end<e.start)) fail();
    if(Boolean(e.lat)!==Boolean(e.lon)) fail();
    for(const f of ['lat','lon']) {
      if(e[f]==='') e[f]=null;
      else {
        if(!/^-?(?:\d+\.?\d*|\.\d+)$/.test(e[f]) || Math.abs(Number(e[f]))>(f==='lat'?90:180)) fail();
        e[f]=Number(e[f]);
      }
    }
    const original=external.get(e.id);
    if(original || e.source==='TripIt') {
      if(!original || ((original.status==='Booked')!==(e.status==='Booked')) || ['source','sourceId','sourceUrl','type','name','date','start','endDate','end','zone','endZone']
            .some(k=>e[k]!==original[k]))
        throw new PackingAccessError('The TripIt details on row '+(index+1)+' need reconciliation.');
      external.delete(e.id);
    }
    events.push({...e,row:index+1});
  }
  if(external.size) throw new PackingAccessError('A TripIt reservation is missing from the tab.');
  if(!events.length) throw new PackingAccessError('No event rows found.');
  return events;
}

function eventLabel(e,iso) {
  const time=iso===e.date?e.start:e.endDate===iso && e.end?'Arrive '+e.end:'';
  return [time,e.name].filter(Boolean).join(' · ');
}
function eventBrief(e,iso) {
  const label=eventLabel(e,iso);
  const range=iso===e.date && e.start && e.end && e.endDate===iso && e.end!==e.start;
  const name=e.name.endsWith('…') && e.description && e.description.length<=160?e.description:e.name;
  const paper=eventLabel({...e,name,start:range?e.start+'–'+e.end:e.start},iso);
  return attr(el('span','event-brief',eventBadge(e.status),' ',el('span','brief-label',label),
    paper!==label?el('span','print-label',paper):null),
    {'data-event':e.id});
}
function eventDetail(e,iso,tag='li') {
  const ending=e.end && (e.date===iso || e.endDate===iso);
  const time=ending?[e.endDate && e.endDate!==iso?formatDay(e.endDate):'',e.end,e.endZone!==e.zone?e.endZone:''].filter(Boolean).join(' · '):'';
  const notes=[e.description===e.name?'':e.description,e.notes].filter(Boolean);
  return attr(el(tag,'event-detail',
    el('div','event-when',eventBadge(e.status),field('span','',[iso===e.date?e.start:'',iso!==e.date && time?'Arrive '+time:time].filter(Boolean).join(' – '))),
    el('strong','',e.name),notes.map(line=>el('p','',line)),sources(e.links)),
    {'data-event':e.id});
}

function agendaView(source,rows) {
  const calendar=source.days.map(d=>d.date);
  const published=new Map(source.agenda.map(e=>[e.id,e]));
  const places=rows.map((e,i)=>{
    const dates=calendar.filter(d=>e.date && d>=e.date && d<=(e.endDate||e.date));
    const urls=new Map();
    function add(text,url) { if(url && !urls.has(url)) urls.set(url,{text,url}) }
    const refs=source.eventLinks[e.id]||[];
    add(refs.find(r=>r.url===e.url)?.text||'Details',e.url);
    for(const ref of refs) if(ref.url!==published.get(e.id)?.url) add(ref.text,ref.url);
    add('Image',e.image);
    if(e.lat!==null || e.address) {
      const where=e.lat!==null?e.lat+','+e.lon:[e.address,e.town,e.country].filter(Boolean).join(', ');
      if(![...urls.keys()].some(s=>/^https:\/\/(?:www\.)?google\.com\/maps/.test(s)))
        add('Google Maps','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(where));
    }
    add(e.source,e.sourceUrl);
    const lines=[e.address||[e.town,e.country].filter(Boolean).join(', '),
      e.description===e.name?'':e.description,e.notes].filter(Boolean).map(v=>[v]);
    return {...e,row:e.row||i+2,category:e.kind,dates,lines,links:[...urls.values()]};
  });
  const order=e=>(e.status==='Maybe'?'1':'0')+(e.date||'9999')+(e.start||'24')+e.status;
  places.sort((a,b)=>order(a)<order(b)?-1:order(a)>order(b)?1:0);
  const lodging=places.filter(e=>e.type==='Lodging');
  const meals=places.filter(e=>e.type==='Activity' && /^(eat|meal)$/i.test(e.kind));
  const days=source.days.map(day=>{
    const date=day.date;
    const planned=places.filter(e=>e.status!=='Maybe'&&e.dates.includes(date));
    const transport=planned.filter(e=>e.type==='Transportation');
    const nights=planned.filter(e=>e.type==='Lodging');
    const groups=day.groups.map(g=>({label:g.label,items:[],quick:[]}));
    const name=e=>e.status+' · '+eventLabel(e,date);
    const detail=e=>[name(e),...[e.description,e.notes].filter(x=>x && x!==e.name).map(x=>' — '+x)];
    for(const e of planned.filter(p=>p.type==='Activity')) {
      const kind=e.kind==='Meal'?'Eat':e.kind;
      const group=groups.find(g=>g.label.toLowerCase()===kind.toLowerCase())||groups[0];
      group.items.push({id:e.id,body:detail(e),event:e});
      group.quick.push([name(e)]);
    }
    const focus=places.find(e=>e.date===date);
    const sheet=source.links.sheet+(focus?'&range=A'+focus.row:'');
    const stay={name:[],dates:'',lines:nights.map(detail),links:nights.flatMap(e=>e.links)};
    return {...day,summary:[],groups,events:transport.map(detail),travel:transport,nights,stay,sheet,
      transport:!!transport.length,agenda:planned};
  });
  return {agenda:rows,places,lodging,meals,days};
}

function itineraryRefresh(source,apply) {
  let job;
  const cancel=()=>{ job?.abort(); job=null; trigger.disabled=false };
  const google=packingGoogle({sheet:source.links.sheet},()=>{ cancel(); message.textContent='Google preference updated.' });
  const message=attr(el('span'),{role:'status'});
  const trigger=attr(button('icon-button refresh-events',icon('refresh'),()=>{
    google.reconcile();
    if(google.enabled) read(false);
    else {
      message.textContent='Google asks for read access to your spreadsheets. Refresh reads this trip’s Itinerary tab.';
      show(panel,true); show(connect,true); show(forget,false);
      connect.focus();
    }
  }),{'aria-label':'Refresh itinerary from Google Sheets',title:'Refresh itinerary from Google Sheets','aria-controls':'event-refresh'});
  const connect=button('text-link','Connect Google Sheets',()=>read(true));
  const forget=button('text-link','Stop using Google',()=>{
    cancel(); google.forget(); show(forget,false); show(connect,true);
    connect.textContent='Connect Google Sheets';
    message.textContent='Google refresh stopped. This view stays until you reload.';
  });
  const close=button('text-link','Done',()=>{cancel(); show(panel,false); trigger.focus()});
  const panel=show(attr(el('div','event-refresh',message,connect,forget,close),{id:'event-refresh'}),false);
  async function read(select) {
    if(job) return;
    const current=job=new AbortController();
    show(panel,true); show(connect,false); show(forget,false);
    trigger.disabled=true;
    message.textContent='Connecting to Google…';
    const timer=setTimeout(()=>current.abort(),90000);
    try {
      const next=await google.read(current.signal,select,()=>{message.textContent='Reading itinerary…'},
        rows=>agendaView(source,itineraryRows(rows,source)));
      current.signal.throwIfAborted();
      apply(next);
      const count=s=>next.agenda.filter(e=>e.status===s).length;
      message.textContent='Updated from Google Sheets in this tab · '+['Booked','Planned','Maybe'].map(s=>count(s)+' '+s).join(' · ');
    } catch(error) {
      if(job===current) message.textContent=(error instanceof PackingAccessError?error.message:
        'Couldn’t refresh this itinerary.')+' Guide unchanged.';
    } finally {
      clearTimeout(timer);
      if(job===current) {
        cancel();
        connect.textContent=google.enabled?'Choose Google account':'Connect Google Sheets';
        show(connect,true); show(forget,google.enabled);
      }
    }
  }
  window.addEventListener('pagehide',()=>{cancel();show(panel,false)});
  return {trigger,panel};
}
