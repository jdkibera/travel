function localDayIndex(days, now) {
  return days.findIndex(d=> {
    const parts = new Intl.DateTimeFormat('en-US',{timeZone:d.zone,
      year:'numeric', month:'2-digit', day:'2-digit'}).formatToParts(now);
    return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-')===d.date;
  });
}

function filtersFor(days) {
  const groups=[{key:'all',label:'All days',match:()=>true}];
  for (const field of ['locations','facets']) {
    const labels=[...new Set(days.flatMap(d=>d[field]))];
    labels.forEach((label,i)=>groups.push({key:field+'-'+i,label,match:d=>d[field].includes(label)}));
  }
  groups.push({key:'travel',label:'Travel',match:d=>d.transport});
  return groups;
}

function guidePage(source,latestPacking) {
  const data=source.agenda?{...source,...agendaView(source,source.agenda)}:source;
  document.title=data.browserTitle;
  const days=data.days;
  const urlRoot=new URL('/travel/'+location.pathname.split('/')[2]+'/',location.origin);
  const keys=days.map(d=>keyOf(d.date));
  const routes=keys.map((key,i)=>keys.indexOf(key)===keys.lastIndexOf(key)?key:days[i].date);
  const address=i=>new URL(i===null?'':routes[i],urlRoot).href;
  const legacy = new Map();
  days.forEach((d,i)=>{
    for(const id of [...d.legacy,'day-'+d.date,routes[i]]) legacy.set(id.toLowerCase(),i);
  });
  const groups=filtersFor(days);
  const status=attr(el('div','toast'),{role:'status'});
  let timer;
  function notify(text) {
    clearTimeout(timer);
    status.textContent=text;
    timer=setTimeout(()=>{status.textContent='';},2800);
  }
  const packing=link('Packing List',urlRoot.pathname+'packing');
  let packingStatus='closed', packingEntry=null;
  const overlay=dialogs(data,onPackingClose,latestPacking);
  const openDay=date=>{
    const index=legacy.get('day-'+date);
    if(index!==undefined) select(index);
  };
  let route=journey(data,openDay);
  function makeRow(d,i) {
    const pins=data.places.filter(p=>p.dates.includes(d.date) || (data.agenda && !p.date));
    const actions=dayActions(d,pins,e=>overlay.open('map',e.currentTarget,pins),
      e=>overlay.open('stays',e.currentTarget,pins));
    const row=dayHeader(d,()=>select(i===selected?null:i),
      kind=>deliver(kind,d,address(i),notify),select,actions);
    const previous=days[i-1]?.locations ?? [];
    row.root.classList.toggle('transition',d.locations.some(area=>!previous.includes(area)));
    return row;
  }
  const rows=days.map(makeRow);
  let selected=null, filter=0;
  let current=localDayIndex(days,new Date());
  const tabs=groups.map((group,i)=>show(attr(button('',group.label,()=>{
    applyFilter(i);
    if(selected!==null && rows[selected].root.hidden) select(null,false);
    tabs[i].focus({preventScroll:true});
  }),{'data-filter':group.key}),days.some(group.match)));
  const count=show(attr(el('span','count'),{'aria-live':'polite','data-action':'count'}),days.length);
  const today=attr(button('','Today',()=>{applyFilter(0);select(current);}),{'data-action':'today'});
  function setToday() {
    current=localDayIndex(days,new Date());
    show(today,current!==-1);
    rows.forEach((row,i)=>row.root.classList.toggle('current',current===i));
  }
  setToday();
  window.addEventListener('pageshow',setToday);
  setInterval(()=>{ if (!document.hidden) setToday(); },60000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)setToday();});
  const refresh=data.agenda?itineraryRefresh(source,updateAgenda):null;
  function tool(node,label) {
    return attr(node,{title:label,'aria-label':label});
  }
  function actions(items) {
    return items.map(([key,node])=>attr(node,{'data-action':key}));
  }
  const tripTools=attr(el('div','trip-tools',actions([
    ['tripit',outbound('TripIt',data.links.tripit)],
    ['maps',tool(link(icon('foldedMap'),data.links.maps),'Google Maps')],
    ['sheet',tool(link(icon('workbook'),data.links.sheet),'Google Sheet')],
    ['print',tool(button('',icon('print'),()=>window.print()),'Print')],
    ...(refresh?[['refresh',refresh.trigger]]:[])
  ])),{role:'group','aria-label':'Trip tools'});
  const strip=show(el('div','tab-strip',tabs[0],today,tabs.slice(1)),days.length);
  const toolbar=attr(el('div','toolbar',actions([
    ['map',show(button('','Map & Places',e=>overlay.open('map',e.currentTarget)),data.places.length)],
    ['stays',show(button('','Stays & Meals',e=>overlay.open('stays',e.currentTarget)),data.lodging.length||data.meals.length)],
    ['packing',packing]
  ])),{role:'group','aria-label':'Guide sections'});
  const nav=attr(el('nav','filters',toolbar,strip,el('div','trip-actions',count,tripTools)),
    {'aria-label':'Guide sections, itinerary filters and trip tools'});
  const itinerary=show(attr(el('section','itinerary',rows.map(row=>row.root)),
    {'aria-label':'Daily itinerary'}),days.length);
  const main=attr(el('main','',nav,refresh?.panel,route.root,noticeList(data.notices,'notices'),itinerary,
    compareOptions(data),resources(data)),{id:'main',tabindex:-1});
  const downloads=show(el('div','references',
    button('text-link','Places CSV',()=>downloadPlaces(data.places,'csv')),
    show(button('text-link','Places KML',()=>downloadPlaces(data.places,'kml')),data.places.some(p=>p.lat!==null))
  ),data.places.length);
  function updateAgenda(next) {
    if(overlay.host.open) throw new PackingAccessError('Close the open dialog before refreshing.');
    const old={...data};
    let rebuilt;
    try {
      Object.assign(data,next);
      rebuilt=next.days.map(makeRow);
    } catch(error) {
      Object.assign(data,old);
      throw error;
    }
    days.splice(0,days.length,...next.days);
    data.days=days;
    rows.splice(0,rows.length,...rebuilt);
    itinerary.replaceChildren(...rows.map(row=>row.root));
    if(data.archiveRoot && !data.charts.length) {
      const updated=journey(data,openDay,route.open);
      route.root.replaceWith(updated.root);
      route=updated;
    }
    show(tabs.at(-1),days.some(groups.at(-1).match));
    show(toolbar.querySelector('[data-action=stays]'),data.lodging.length||data.meals.length);
    show(downloads.lastElementChild,data.places.some(p=>p.lat!==null));
    applyFilter(tabs[filter].hidden || selected!==null && !groups[filter].match(days[selected])?0:filter);
    if(selected!==null) rows[selected].expanded(true);
    setToday();
  }
  const credits=show(el('details','',el('summary','','Sources & credits'),stack(data.credits)),data.credits.length);
  const iconCredit=link('Link icon by th studio · Flaticon','https://www.flaticon.com/free-icon/link_2990159','icon-credit');
  const footer=el('footer','',downloads,credits,link('Back to top ↑','#top'),iconCredit);
  document.body.replaceChildren(link('Skip to content','#main','skip'),hero(data),main,footer,overlay.host,status);
  history.scrollRestoration='manual';
  function applyFilter(index) {
    filter=index;
    tabs.forEach((node,i)=>node.setAttribute('aria-pressed',String(i===filter)));
    let n=0;
    for(const row of rows) {
      const match=groups[filter].match(row.day);
      show(row.root,match);
      if(match)n++;
    }
    count.textContent=n+(n===1?' day':' days');
    show(route.root,!filter && route.available);
  }
  function position(i) {
    if (i===null || rows[i].root.hidden) return;
    const row=rows[i];
    row.fold.focus({preventScroll:true});
    row.root.scrollIntoView({block:'start',behavior:'instant'});
  }
  function select(index,focus=true,mode='push') {
    const old=selected;
    if(index!==null && rows[index].root.hidden) applyFilter(0);
    if(old!==null) rows[old].expanded(false);
    selected=index;
    if(selected!==null) rows[selected].expanded(true);
    const url=address(selected);
    if(mode!=='preserve' && location.href!==url) {
      if(mode==='push') history.pushState(null,'',url);
      else history.replaceState(null,'',url);
    }
    if(focus) position(selected??old);
  }
  const packingDay=state=>state?.packingDate ? legacy.get('day-'+state.packingDate)??null : null;
  // A directory redirect can discard history.state and turn Back/Forward
  // into full page loads. Carry only this entry's return context across it.
  const packingKey='travel:packing:'+urlRoot.pathname;
  window.addEventListener('pagehide',()=>{
    if(packingStatus==='closed') return;
    try {
      sessionStorage.setItem(packingKey,JSON.stringify(packingEntry));
    } catch {}
  });
  try {
    const saved=JSON.parse(sessionStorage.getItem(packingKey));
    const navType=performance.getEntriesByType('navigation')[0]?.type;
    if(location.href===packing.href) {
      sessionStorage.removeItem(packingKey);
      if(saved && !history.state && (navType==='reload' || navType==='back_forward')) {
        history.replaceState(saved,'',packing.href);
      }
    } else if(navType==='back_forward' && saved?.packingBack && location.href===address(packingDay(saved))) {
      packingStatus='closing';
    }
  } catch {}
  function onPackingClose() {
    if(packingStatus!=='open' || overlay.host.open || location.href!==packing.href) return;
    if(packingEntry?.packingBack) {
      // Rapid Back, Forward, Escape can queue two close events before popstate.
      packingStatus='closing';
      history.back();
    } else {
      // Direct links have no known previous guide entry.
      packingStatus='closed';
      select(selected,false,'replace');
      packing.focus();
    }
  }
  function restore() {
    const clean=s=>s.replace(/\/?index\.html$/,'').replace(/\/$/,'').toLowerCase();
    const path=clean(location.pathname.slice(urlRoot.pathname.length));
    const key=clean(location.hash.slice(1))||path;
    const isDialog=['map','stays','packing'].includes(key);
    const leavingPacking=packingStatus!=='closed' && key!=='packing';
    packingStatus=key==='packing'?'open':'closed';
    if (overlay.host.open && (!isDialog || overlay.host.dataset.pane!==key)) overlay.dismiss();
    if(legacy.has(key)) select(legacy.get(key),!leavingPacking,'replace');
    else if(isDialog) {
      if(key==='packing') {
        // Keep the full date across reloads, even for repeated month/day routes.
        const index=path==='packing' ? packingDay(history.state) : legacy.get(path)??null;
        packingEntry={packingDate:days[index]?.date,packingBack:path==='packing' && !!history.state?.packingBack};
        if(selected!==index) select(index,false,'preserve');
        if(location.href!==packing.href) history.replaceState(packingEntry,'',packing.href);
      } else if (legacy.has(path) && selected!==legacy.get(path)) select(legacy.get(path),false,'preserve');
      if (!overlay.host.open) overlay.open(key,toolbar.querySelector('[data-action='+key+']'));
    } else if(!key || /^[a-z]{3}\d{1,2}$/.test(key)) {
      select(null,!leavingPacking,'replace');
    }
    if(leavingPacking && !isDialog) packing.focus();
  }
  applyFilter(0);
  window.addEventListener('popstate',restore);
  window.addEventListener('hashchange',restore);
  document.addEventListener('click',event=>{
    const anchor=event.target.closest('a[href^="#"],a[data-action="packing"]');
    if(!anchor)return;
    const key=anchor.hash.slice(1);
    if(anchor===packing || key==='packing'){
      if (event.defaultPrevented || event.button!==0 || event.altKey||event.metaKey||event.ctrlKey||event.shiftKey) return;
      event.preventDefault();
      if(location.href!==packing.href) {
        history.pushState({packingDate:days[selected]?.date,packingBack:true},'',packing.href);
      }
      restore();
      return;
    }
    if (legacy.has(key)) {
      event.preventDefault();
      overlay.dismiss();
      select(legacy.get(key));
    } else if(key==='stays'||key==='map') {
      event.preventDefault();
      overlay.open(key,anchor);
    } else {
      const target=document.getElementById(key);
      if(target) {
        event.preventDefault();
        target.tabIndex=-1;
        target.focus({preventScroll:true});
        target.scrollIntoView({block:'start'});
      }
    }
  });
  restore();
  const first=document.activeElement===packing ? null : selected;
  document.fonts.ready.then(()=>{if(first!==null && first===selected && !overlay.host.open) position(first);});
}
