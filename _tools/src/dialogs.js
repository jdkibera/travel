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

// Both agenda panes start from the same ordered event inventory. Location
// availability affects the pins only, never the order or membership of the list.
function eventDirectory(data,isMap) {
  let all;
  const days=new Set(data.days.map(d=>d.date));
  const noun=isMap?'place':'stay or meal';
  const search=attr(el('input'),{type:'search',placeholder:'Find a '+noun,'aria-label':'Find a '+noun});
  const filters=['Region','Category','Status'].map(label=>({
    field:label.toLowerCase(),node:attr(el('select'),{'aria-label':label})
  }));
  const scope=button('text-link event-scope','Show all dates',()=>{
    const expanded=scope.getAttribute('aria-pressed')==='true';
    scope.setAttribute('aria-pressed',String(!expanded));
    scope.textContent=expanded?'Show all dates':'Back to this day';
    reset(expanded?dayEvents:all);
  });
  const count=attr(el('p','result-count'),{'aria-live':'polite'});
  const diagram=el('div','diagram');
  const groups=el('div','event-groups');
  const pane=el('section',(isMap?'map-pane':'stay-pane')+' event-directory',
    el('div','event-summary',count,scope),
    el('div','search',search,filters.map(f=>f.node)),isMap?diagram:null,groups);
  let dayEvents,subset=[],mapped=[],rows=[];
  const normalize=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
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
    const query=normalize(search.value.trim());
    const hits=subset.filter(p=>filters.every(({field,node})=>!node.value || node.value===p[field]) &&
      (!query || normalize([p.name,p.region,p.category,p.status,p.type,p.date,
        ...p.dates.map(formatDay),...p.lines.flat().map(x=>x.text||x)].join(' ')).includes(query)));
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
    if(!total) groups.append(el('p','event-empty','No matches. Try another search or filter.'));
    if(isMap) {
      const points=[];
      hits.forEach((p,i)=>{
        if(Number.isFinite(p.lat) && Number.isFinite(p.lon))
          points.push({name:p.name,lat:p.lat,lon:p.lon,index:i+1,status:p.status});
      });
      if(points.length!==total) count.textContent+=' · '+points.length+' mapped';
      show(diagram,points.length);
      if(points.length!==mapped.length || points.some((p,i)=>p.index!==mapped[i].index ||
          hits[p.index-1].id!==mapped[i].id)) {
        diagram.replaceChildren();
        if(points.length) diagram.append(eventAtlas(points,select,data.charts));
        mapped=points.map(p=>({index:p.index,id:hits[p.index-1].id}));
      }
    }
    syncLinks(pane);
  }
  function reset(list) {
    subset=list;
    search.value='';
    for(const {field,node} of filters) {
      const values=[...new Set(list.map(p=>p[field]).filter(Boolean))];
      node.replaceChildren(new Option('All '+({region:'regions',category:'categories',status:'statuses'})[field],''),
        ...values.map(v=>new Option(v,v)));
      show(node,values.length>1);
    }
    refresh();
  }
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
    mapped=[];
    rows=[];
  }
  search.addEventListener('input',refresh);
  for(const {node} of filters) node.addEventListener('change',refresh);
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
