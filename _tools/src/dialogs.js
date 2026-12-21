// Geographic positions are used only for drawing and for scoping the list.
function atlas(points) {
  const ns='http://www.w3.org/2000/svg';
  const svg=attr(document.createElementNS(ns,'svg'),{
    viewBox:'0 0 500 320',role:'img','aria-label':'Relative locations, north up. Numbers match the list.'
  });
  if (!points.length) return svg;
  const lats=points.map(p=>p.lat), lons=points.map(p=>p.lon);
  const midLat=(Math.max(...lats)+Math.min(...lats))/2;
  const midLon=(Math.max(...lons)+Math.min(...lons))/2;
  const factor=Math.cos(midLat*Math.PI/180);
  const scale=Math.min(440/(Math.max(...lons)-Math.min(...lons))/factor,
    260/(Math.max(...lats)-Math.min(...lats)),500000);
  function mark(tag,attrs,txt='') {
    const node=attr(document.createElementNS(ns,tag),attrs);
    node.textContent=txt;
    svg.append(node);
  }
  const taken=[];
  for(const [i,p] of points.entries()) {
    const x0=250+(p.lon-midLon)*factor*scale, y0=160-(p.lat-midLat)*scale;
    let x=x0,y=y0;
    for(let k=1;k<1200 && (x<14||y<14||x>486||y>306||
        taken.some(([a,b])=>Math.hypot(a-x,b-y)<24));k++){
      x=x0+9*Math.sqrt(k)*Math.cos(k*2.4);
      y=y0+9*Math.sqrt(k)*Math.sin(k*2.4);
    }
    taken.push([x,y]);
    mark('line',{x1:x0,y1:y0,x2:x,y2:y});
    mark('circle',{cx:x0,cy:y0,r:2});
    mark('circle',{cx:x,cy:y,r:11});
    mark('text',{x,y:y+4},String(i+1));
  }
  return svg;
}

function hasPoint(p) {
  return Number.isFinite(p.lat) && Number.isFinite(p.lon);
}

// Match the destinations in itinerary order. The same trip-wide groups drive
// both dialogs even when a category or a particular day has very few results.
function eventRegions(data,list) {
  const origin=data.places.find(p=>p.kind==='Air')?.town;
  const route=[...new Set(data.days.flatMap(d=>d.locations))].filter(name=>name!==origin);
  const matches=(p,name)=>p.country===name || p.region===name || p.town===name;
  const stops=data.places.filter(p=>route.some(name=>matches(p,name)));
  let names=route.filter(name=>stops.some(p=>matches(p,name)));
  if(!names.length) {
    const places=data.places.filter(p=>p.type!=='Transportation');
    names=[...new Set(places.map(p=>p.town||p.region||p.country).filter(n=>n && n!==origin))];
    if(!names.length && origin) names=[origin];
  }
  // Keep itinerary towns separate. A dated activity can be in a nearby
  // village or have a conflicting town. Use its day's base only when a
  // pin is within 10 km of a stay in exactly that one destination.
  const days=new Map(data.days.map(d=>[d.date,d.locations]));
  const stays=stops.filter(p=>p.type==='Lodging' && names.includes(p.town) && hasPoint(p));
  const local=new Map();
  if(new Set(stays.map(s=>s.town)).size>1) {
    for(const p of list) {
      const day=days.get(p.date);
      if(p.type!=='Activity' || !hasPoint(p) || p.town===origin || day?.length!==1 ||
          day[0]===p.town || names.includes(p.region) || names.includes(p.country)) continue;
      const near=new Set(stays.filter(s=>s.country===p.country &&
        Math.hypot(s.lat-p.lat,(s.lon-p.lon)*Math.cos(p.lat*Math.PI/180))*111<=10).map(s=>s.town));
      if(near.size===1 && near.has(day[0])) local.set(p,day[0]);
    }
  }
  const regions=[];
  for(const label of names) {
    const places=list.filter(p=>local.has(p)?local.get(p)===label:
      matches(p,label) || (p.town && !names.some(n=>matches(p,n)) &&
      stops.find(s=>s.town===p.town && s.country===p.country && names.includes(s.region))?.region===label));
    if(places.length) regions.push({label,places});
  }
  // Show the departure city after the destinations. Use its airport label
  // when the overview identifies the city and code as a pair.
  if(origin && !stops.some(p=>p.town===origin) && !names.includes(origin)) {
    const places=list.filter(p=>p.town===origin);
    const chart=data.charts[0];
    const labels=chart?.labels || [];
    const city=labels.find(l=>l.text===origin);
    const airport=({at:[x,y]})=>chart.points.airports.reduce((best,pt)=>
      Math.hypot(x-pt[0],y-pt[1])<Math.hypot(x-best[0],y-best[1])?pt:best);
    const code=city && chart.points.airports.length && labels.find(l=>
      (l.kind==='place' || l.kind==='note') && /^[A-Z]{3}$/.test(l.text) && airport(l)===airport(city));
    if(places.length) regions.push({label:code?.text||origin,places});
  }
  // Keep connections and events without location metadata reachable.
  regions.push({label:'All regions',places:list});
  return regions;
}

// Both directories share navigation, map pins and list numbering. A day
// shortcut keeps every option on that day visible, including undated ideas.
function eventDirectory(data,isMap) {
  const days=new Set(data.days.map(d=>d.date));
  const noun=isMap?'place':'stay or meal';
  const id=isMap?'places':'stays';
  const tabs=attr(el('div','event-regions'),{role:'tablist','aria-label':'Region'});
  const categories=attr(el('div','event-categories'),{role:'group','aria-label':'Category'});
  const status=attr(el('select'),{'aria-label':'Status'});
  status.append(new Option('All statuses',''),...['Booked','Planned','Maybe'].map(s=>new Option(s,s)));
  const scope=button('text-link event-scope','Show all dates',()=>{
    const expanded=scope.getAttribute('aria-pressed')==='true';
    scope.setAttribute('aria-pressed',String(!expanded));
    scope.textContent=expanded?'Show all dates':'Back to this day';
    reset(expanded?dayEvents:all);
  });
  const count=attr(el('p','result-count'),{'aria-live':'polite'});
  const diagram=el('div','diagram');
  const groups=el('div','event-groups');
  const panel=attr(el('div','event-panel',categories,diagram,
    el('div','event-summary',count,status),groups),{id:id+'-panel',role:'tabpanel'});
  const pane=el('section',(isMap?'map-pane':'stay-pane')+' event-directory',scope,tabs,panel);
  let all,dayEvents,subset=[],category='',rows=[],area;
  function schedule(p) {
    const dates=p.dates?.length?p.dates:p.date?[p.date]:[];
    const stamp=iso=>{
      const time=[iso===p.date?p.start:'',iso===(p.endDate||p.date)?p.end:''].filter(Boolean).join('–');
      const label=[formatDay(iso),time].filter(Boolean).join(' · ');
      return days.has(iso)?link(label,'#day-'+iso):el('span','',label);
    };
    return el('div','event-dates',dates.length?dates.map(stamp):'Date open');
  }
  function row(p,index) {
    const meta=[p.region,p.category].filter(Boolean).join(' · ');
    const entry=attr(el('li','event-entry',
      el('span','event-number',String(index)),
      el('article','fact',el('div','event-meta',eventBadge(p.status),el('span','',meta)),
        el('h4','',p.name),schedule(p),stack(p.lines),sources(p.links))),
      {tabindex:-1,'data-event':p.id});
    return entry;
  }
  function select(index) {
    const target=rows[index-1];
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'center'});
  }
  function refresh() {
    const hits=subset.filter(p=>(!category || p.category===category) &&
      (!status.value || p.status===status.value));
    rows=hits.map((p,i)=>row(p,i+1));
    const split=hits.findIndex(p=>p.status==='Maybe');
    const cut=split<0?hits.length:split;
    groups.replaceChildren();
    for(const [label,start,end] of [['Booked & Planned',0,cut],['Maybe',cut,hits.length]]) {
      if(start===end) continue;
      groups.append(el('section','event-group',el('h3','',label),
        attr(el('ol','places',rows.slice(start,end)),{start:start+1})));
    }
    const total=hits.length;
    count.textContent=total+' '+(total===1?noun:isMap?'places':'stays & meals');
    if(!total) groups.append(el('p','event-empty','No matches. Choose another category or status.'));
    const points=[];
    hits.forEach((p,i)=>{
      if(hasPoint(p))
        points.push({name:p.name,lat:p.lat,lon:p.lon,index:i+1,status:p.status});
    });
    if(points.length!==total) count.textContent+=' · '+points.length+' mapped';
    count.title=points.length===total?'':'Pins use Latitude and Longitude from the Itinerary tab. Nearby events share a marker.';
    diagram.replaceChildren();
    const overview=total && !points.length && area?.points.length ? area : null;
    if(points.length || overview) diagram.append(eventAtlas(points,select,overview));
    show(diagram,points.length || !!overview);
    syncLinks(pane);
  }
  function chooseRegion(region,tab) {
    for(const node of tabs.children) {
      node.tabIndex=node===tab?0:-1;
      node.setAttribute('aria-selected',String(node===tab));
    }
    panel.setAttribute('aria-labelledby',tab.id);
    subset=region.places;
    area=region.area;
    category='';
    const options=[...new Set(subset.map(p=>p.category).filter(Boolean))].sort();
    categories.replaceChildren(...['',...options].map(value=>{
      const item=button('text-link',value||'All',()=>{
        if(category===value) return;
        category=value;
        for(const node of categories.children) node.setAttribute('aria-pressed',String(node===item));
        refresh();
      });
      return attr(item,{'aria-pressed':!value});
    }));
    refresh();
  }
  function reset(list) {
    status.value='';
    // A region can still provide map bounds when this selection has no
    // coordinates. Never draw or count another event as one of the hits.
    const eligible=new Set(list);
    const regions=eventRegions(data,data.places).flatMap((region,i,groups)=>{
      const isAll=i===groups.length-1;
      const places=region.places.filter(p=>eligible.has(p));
      const area=isAll || list===dayEvents ? null :
        {label:region.label,points:region.places.filter(hasPoint)};
      return isAll || places.length ? [{label:region.label,places,area}] : [];
    });
    const buttons=regions.map((r,i)=>{
      const tab=button('',r.label,()=>{
        if(tab.getAttribute('aria-selected')!=='true') chooseRegion(r,tab);
      });
      return attr(tab,{role:'tab',id:id+'-region-'+i,'aria-controls':panel.id});
    });
    tabs.replaceChildren(...buttons);
    const first=dayEvents?regions.length-1:0;
    chooseRegion(regions[first],buttons[first]);
  }
  tabs.addEventListener('keydown',e=>{
    const buttons=[...tabs.children], i=buttons.indexOf(e.target);
    const next={Home:0,End:buttons.length-1,ArrowRight:(i+1)%buttons.length,
      ArrowLeft:(i+buttons.length-1)%buttons.length}[e.key];
    if(!Number.isInteger(next)) return;
    e.preventDefault();
    buttons[next].focus();
    buttons[next].click();
  });
  function open(pins) {
    const stayIds=new Set([...data.lodging,...data.meals].map(p=>p.id));
    const relevant=p=>isMap || stayIds.has(p.id);
    all=data.places.filter(relevant);
    dayEvents=pins?.filter(relevant);
    show(scope,!!dayEvents);
    scope.setAttribute('aria-pressed','false');
    scope.textContent='Show all dates';
    reset(dayEvents||all);
  }
  function clear() {
    diagram.replaceChildren();
    groups.replaceChildren();
    tabs.replaceChildren();
    categories.replaceChildren();
    rows=[];
    subset=[];
    area=null;
  }
  status.addEventListener('change',refresh);
  return {pane,open,clear};
}

function legacyDirectory(data) {
  const search=attr(el('input'),{type:'search',placeholder:'Find a place','aria-label':'Find a place'});
  const region=attr(el('select'),{'aria-label':'Region'});
  const category=attr(el('select'),{'aria-label':'Category'});
  const results=el('ol','places');
  const empty=el('p','','No matching places');
  const count=attr(el('p','result-count'),{'aria-live':'polite'});
  const diagram=el('div','diagram');
  const map=el('section','map-pane',el('div','search',search,region,category),
    diagram,count,results,empty);
  let subset=[];
  const normalize=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  function menu(node,field,label) {
    const options=[...new Set(subset.map(p=>p[field]).filter(Boolean))];
    node.replaceChildren(new Option(label,''),...options.map(value=>new Option(value,value)));
    show(node,options.length>1);
  }
  function refresh() {
    const query=normalize(search.value.trim());
    const hits=subset.filter(p=>(!region.value||region.value===p.region) &&
      (!category.value||category.value===p.category) &&
      normalize([p.name,p.region,p.category,...p.lines.flat().map(x=>x.text||x)].join(' ')).includes(query));
    const points=hits.filter(p=>p.lat!==null);
    const ordered=points.concat(hits.filter(p=>p.lat===null));
    show(diagram,points.length);
    diagram.replaceChildren(atlas(points),el('p','', 'Relative positions · North up'));
    show(results,ordered.length);
    show(empty,!ordered.length);
    count.textContent=ordered.length+(ordered.length===1?' place':' places');
    results.replaceChildren(...ordered.map(p=>el('li','',
      field('div','tag',[p.region,p.category].filter(Boolean).join(' · ')),
      el('h3','',p.name),stack(p.lines),sources(p.links),
      collection('div','references',p.dates,iso=>link(formatDay(iso),'#day-'+iso)))));
    syncLinks(map);
  }
  search.addEventListener('input',refresh);
  for(const ctrl of [region,category]) ctrl.addEventListener('change',refresh);
  function open(pins=data.places) {
    subset=pins;
    search.value='';
    menu(region,'region','All regions');
    menu(category,'category','All categories');
    refresh();
  }
  return {pane:map,open};
}

function dialogs(data, onPackingClose, latestPacking) {
  const title=attr(el('h2'),{id:'dialog-heading'});
  const close=button('text-link','Close',()=>host.close());
  let opener;
  const directory=data.agenda?eventDirectory(data,true):legacyDirectory(data);
  const dining=data.agenda?eventDirectory(data,false):null;
  const map=directory.pane;
  const stay=dining?.pane || el('section','stay-pane',
    section('Stays',collection('div','facts',data.lodging,article)),
    section('Meals',collection('div','facts',data.meals,article)));
  const {pane:pack,resetPacking}=packingList(data,()=>host.close(),latestPacking);
  const host=attr(el('dialog','',el('div','dialog-head',title,close),map,stay,pack),
    {'aria-labelledby':title.id});
  host.addEventListener('close',()=>{
    if (host.open) return;
    if (host.dataset.pane==='packing') {
      resetPacking();
      onPackingClose();
    }
    else if (location.hash==='#'+host.dataset.pane) {
      history.replaceState(null,'',location.pathname+location.search);
    }
    host.classList.remove('pack-open');
    host.setAttribute('aria-labelledby',title.id);
    show(pack,false);
    directory.clear?.();
    dining?.clear();
    show(map,false);
    show(stay,false);
    if (opener?.isConnected && !opener.closest('[hidden]')) opener.focus({preventScroll:true});
    opener=null;
  });
  show(map,false);
  show(stay,false);
  show(pack,false);
  function open(kind,source,pins) {
    host.dataset.pane=kind;
    host.classList.toggle('pack-open',kind==='packing');
    host.setAttribute('aria-labelledby',kind==='packing'?'packing-heading':title.id);
    show(pack,kind==='packing');
    opener=source;
    title.textContent=kind==='packing'?'Packing list':kind==='map'?'Map & places':'Stays & meals';
    show(map,kind==='map');
    show(stay,kind==='stays');
    if(kind==='map') directory.open(pins);
    if(kind==='stays') dining?.open(pins);
    host.showModal();
    host.scrollTop=0;
    (kind==='packing' ? pack.querySelector('.pack-dismiss') : close).focus({preventScroll:true});
  }
  function dismiss() {
    opener=null;
    if (host.open) host.close();
  }
  return {host,open,dismiss};
}
