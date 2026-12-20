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

function guidePage(data) {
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
  const overlay=dialogs(data);
  const route=journey(data);
  const rows=days.map((d,i)=>{
    const pins=data.places.filter(p=>p.dates.includes(d.date));
    const actions=dayActions(d,pins,e=>overlay.open('map',e.currentTarget,pins));
    const row=dayHeader(d,()=>select(i===selected?null:i),
      kind=>deliver(kind,d,address(i),notify),select,actions);
    const previous=days[i-1]?.locations ?? [];
    row.root.classList.toggle('transition',d.locations.some(area=>!previous.includes(area)));
    return row;
  });
  let selected=null, filter=0;
  let current=localDayIndex(days,new Date());
  const tabs=groups.map((group,i)=>show(attr(button('',group.label,()=>{
    applyFilter(i);
    if(selected!==null && rows[selected].root.hidden) select(null,false);
    tabs[i].focus({preventScroll:true});
  }),{'data-filter':group.key}),days.some(group.match)));
  const nav=show(attr(el('nav','filters',el('div','tab-strip',tabs)),
    {'aria-label':'Filter itinerary'}),days.length);
  const count=show(attr(el('span','count'),{'aria-live':'polite'}),days.length);
  const today=button('','Today',()=>{applyFilter(0);select(current);});
  function setToday() {
    current=localDayIndex(days,new Date());
    show(today,current!==-1);
    rows.forEach((row,i)=>row.root.classList.toggle('current',current===i));
  }
  setToday();
  window.addEventListener('pageshow',setToday);
  setInterval(()=>{ if (!document.hidden) setToday(); },60000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)setToday();});
  const controls=[
    ['today',today],
    ['map',show(button('','Map & places',e=>overlay.open('map',e.currentTarget)),data.places.length)],
    ['stays',show(button('','Stays & meals',e=>overlay.open('stays',e.currentTarget)),data.lodging.length||data.meals.length)],
    ['packing',link('Packing list','#packing')],
    ['print',button('','Print',()=>window.print())],
    ['maps',link('Google Maps ↗',data.links.maps)],
    ['tripit',link('TripIt ↗',data.links.tripit)],
    ['sheet',link('Google Sheet ↗',data.links.sheet)],
    ['count',count]
  ];
  const toolbar=attr(el('div','toolbar',controls.map(([key,node])=>attr(node,{'data-action':key}))),
    {role:'group','aria-label':'Trip tools'});
  const itinerary=show(attr(el('section','itinerary',rows.map(row=>row.root)),
    {'aria-label':'Daily itinerary'}),days.length);
  const main=attr(el('main','',nav,toolbar,route.root,noticeList(data.notices,'notices'),itinerary,
    compareOptions(data),resources(data)),{id:'main',tabindex:-1});
  const downloads=show(el('div','references',
    button('text-link','Places CSV',()=>downloadPlaces(data.places,'csv')),
    show(button('text-link','Places KML',()=>downloadPlaces(data.places,'kml')),data.places.some(p=>p.lat!==null))
  ),data.places.length);
  const credits=show(el('details','',el('summary','','Sources & credits'),stack(data.credits)),data.credits.length);
  const footer=el('footer','',downloads,credits,link('Back to top ↑','#top'));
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
  function restore() {
    const key=(location.hash.slice(1)||location.pathname.slice(urlRoot.pathname.length))
      .replace(/\/?index\.html$/,'').replace(/\/$/,'').toLowerCase();
    const isDialog=['map','stays','packing'].includes(key);
    if (overlay.host.open && (!isDialog || overlay.host.dataset.pane!==key)) overlay.dismiss();
    if(legacy.has(key)) select(legacy.get(key),true,'replace');
    else if(isDialog) {
      const path=location.pathname.slice(urlRoot.pathname.length).replace(/\/$/,'').toLowerCase();
      if (legacy.has(path) && selected!==legacy.get(path)) select(legacy.get(path),false,'preserve');
      if (!overlay.host.open) overlay.open(key,toolbar.querySelector('[data-action='+key+']'));
    } else if(!key || /^[a-z]{3}\d{1,2}$/.test(key)) {
      select(null,true,'replace');
    }
  }
  applyFilter(0);
  window.addEventListener('popstate',restore);
  window.addEventListener('hashchange',restore);
  document.addEventListener('click',event=>{
    const anchor=event.target.closest('a[href^="#"]');
    if(!anchor)return;
    const key=anchor.hash.slice(1);
    if(key==='packing'){
      if (event.altKey||event.metaKey||event.ctrlKey||event.shiftKey) return;
      event.preventDefault();
      history.replaceState(null,'',location.pathname+location.search+'#packing');
      overlay.open('packing',anchor);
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
  const first=selected;
  document.fonts.ready.then(()=>{if(first!==null && first===selected) position(first);});
}
