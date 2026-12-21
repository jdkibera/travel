'use strict';
(()=>{
const packingReserved = ["extra", "extras", "shared accessories"];
// Constructors only accept application-owned tags, roles and event handlers.
// Dynamic strings always enter as text nodes, never as markup.
function el(tag, cls = '', ...children) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  for (const child of children.flat()) {
    if (child !== null && child !== undefined) node.append(child);
  }
  return node;
}

function attr(node, values) {
  for (const [name, value] of Object.entries(values)) node.setAttribute(name, value);
  return node;
}

const destinations = new WeakMap();
function syncLinks(node) {
  for (const a of node.querySelectorAll('a')) {
    if (!destinations.has(a)) continue;
    if (a.closest('[hidden],[inert]')) a.removeAttribute('href');
    else a.setAttribute('href',destinations.get(a));
  }
}
function show(node, yes) {
  node.hidden = !yes;
  node.inert = !yes;
  syncLinks(node);
  return node;
}

function field(tag, cls, value) {
  return show(el(tag, cls, value), Boolean(value?.length));
}

function button(cls, content, handler) {
  const node = el('button', cls, content);
  node.type = 'button';
  node.addEventListener('click', event => {
    if (!node.closest('[inert],[hidden]')) handler(event);
  });
  return node;
}

function link(label, url, cls = '') {
  const node = el('a', cls, label);
  if (url) {
    destinations.set(node,url);
    node.setAttribute('href', url);
    if (url.startsWith('https://')) {
      node.target = '_blank';
      node.rel = 'noopener noreferrer';
    }
  }
  return show(node, Boolean(url));
}

// Only outbound controls get this mark. Downloads and navigation keep their own symbols.
function outbound(label, url) {
  const mark=attr(el('span','offsite'),{'aria-hidden':'true'});
  return link([label,mark],url);
}

function rich(parts) {
  return parts.map(p => typeof p === 'string' ? p : link(p.text, p.url));
}

function stack(lines, cls = 'lines') {
  return show(el('div', cls, lines.map(line => el('p', '', rich(line)))), lines.length);
}

function sources(entries, cls = 'references') {
  return show(el('div', cls, entries.map(ref => link(ref.text, ref.url))), entries.length);
}

function collection(tag, cls, data, render) {
  return show(el(tag, cls, data.map(render)), data.length);
}

function picture(url, alt, cls, eager = false) {
  const image = attr(el('img'), {alt, loading: eager ? 'eager' : 'lazy', decoding:'async'});
  const box = el('div', cls + ' image-frame', image);
  image.addEventListener('error', () => { show(image,false); });
  if (url) image.src = url;
  else show(image,false);
  return box;
}

function icon(kind) {
  const paths = {
    refresh:'M21 4v6h-6M3 20v-6h6M21 10A9.2 9.2 0 0 0 4.1 7M3 14a9.2 9.2 0 0 0 16.9 3',
    copy:'M8 8h12v13H8z M5 16H3V3h12v2',
    share:'M12 16V2m-5 5 5-5 5 5M7 11H4v10h16V11h-3',
    pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    key:'M12 8a5 5 0 1 1-10 0 5 5 0 1 1 10 0m-1 4 10 10m-5-5 3-3m-6 0 2-2',
    home:'M2 11 12 2l10 9M5 9v12h14V9M10 21v-7h4v7',
    ski:'M1 20 9 5l5 8 3-5 6 12zM6 11l4 1 2-2',
    car:'M3 10 6 5h12l3 5v7H3zM3 10h18M6 13v1m12-1v1M5 17v3m14-3v3',
    plane:'M2 12 10 9V4q2-5 4 0v5l8 3v2l-8-1-1 5 3 2v1l-4-1-4 1v-1l3-2-1-5-8 1z',
    train:'M5 3h14v14H5zM5 10h14M7 20l3-3m4 0 3 3M8 14h1m6 0h1',
    ferry:'M2 12l10-3 10 3-4 7-6-2-6 2zM6 11V5h12v6M12 5V2',
    travel:'M2 8h19l-5-5M22 16H3l5 5'
  };
  const ns = 'http://www.w3.org/2000/svg';
  const node = attr(document.createElementNS(ns,'svg'),{viewBox:'0 0 24 24',class:'glyph','aria-hidden':'true'});
  node.append(attr(document.createElementNS(ns,'path'), {d:paths[kind]}));
  return node;
}

function article(item) {
  return el('article','fact', show(picture(item.photo,'','thumb'),item.photo),
    field('h4','',item.name), stack(item.lines),sources(item.links));
}

function section(title, content, cls = '') {
  return show(el('section', cls, el('h3','', title),content), !content.hidden);
}

function dataTable(table) {
  const thead = el('thead','',el('tr','',table.head.map(x => attr(el('th','',x),{scope:'col'}))));
  const tbody = el('tbody','',table.rows.map(row=>el('tr','',row.map(cell=>el('td','',rich(cell))))));
  return attr(el('div','table-wrap',el('table','',field('caption','',table.name),thead,tbody)),{tabindex:0});
}

function formatDay(iso) {
  return new Intl.DateTimeFormat('en-US',{weekday:'short', month:'short', day:'numeric', timeZone:'UTC'}).format(new Date(iso));
}

function keyOf(iso) {
  const [,month,day] = iso.split('-').map(Number);
  return 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')[month-1]+day;
}

function triggerExternal(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = attr(el('a'),{download:filename,href:url});
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
}

const drawChart = (()=>{
// Only fixed element names, attributes and classes. All projected geometry is numeric.
const areaTypes = ["land", "water", "woods", "rocks"];
const lineTypes = ["grid", "boundaries", "ridges", "rivers", "streams", "beaches",
  "streets", "highways", "bridges", "leaders", "trails", "ferries",
  "roads", "shuttles", "walks", "flights"];
const pointTypes = ["islands", "peaks", "places", "airports", "destinations", "north"];
const labelTypes = ["region", "water", "place", "street", "note", "distance"];

function number(n) {
  if (!Number.isFinite(n) || Math.abs(n) > 15000) throw new TypeError("Invalid coordinate");
  return n;
}

function vertex([x, y]) {
  return number(x) + "," + number(y);
}

function add(parent, tag, role, attributes = {}, text) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  if (role) el.setAttribute("class", "geo-" + role);
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
  if (text !== undefined) el.textContent = text;
  if (parent) parent.append(el);
  return el;
}

function path(line) {
  return "M" + line.map(vertex).join("L");
}

function dot(parent, role, [x, y], radius) {
  add(parent, "circle", role, {cx: number(x), cy: number(y), r: radius});
}

// Offset each arrowhead along its final tangent so the airport stays visible.
function arrival(parent, line) {
  const [x, y] = line[line.length - 1];
  const [a, b] = line[line.length - 2];
  const [startX, startY] = line[0];
  const scale = Math.min(1, Math.max(0, (Math.hypot(x - startX, y - startY) - 16) / 20));
  const angle = Math.atan2(y - b, x - a) * 180 / Math.PI;
  add(parent, "path", "arrival", {
    d: "M0 0L-11 -5L-8 0L-11 5Z",
    transform: "translate(" + vertex([x, y]) + ") rotate(" + angle + ") translate(-10 0) scale(" + scale + ")"
  });
}

function drawChart(chart) {
  const [w, h] = chart.extent;
  const svg = add(null, "svg", "chart", {
    viewBox: "0 0 " + number(w) + " " + number(h),
    role: "img", focusable: "false", "aria-label": chart.title
  });
  add(svg, "title", null, {}, chart.title);
  const names = chart.stops.map((stop, i) => (i + 1) + ". " + stop.name);
  const stopNames = new Set(chart.stops.map(stop => stop.name));
  const description = [chart.description, ...names, ...chart.labels.map(l => l.text).filter(t => !stopNames.has(t))]
    .filter(Boolean).join(" · ");
  add(svg, "desc", null, {}, description);
  const art = add(svg, "g", "art", {"aria-hidden": "true"});
  add(art, "rect", "sea", {width: w, height: h});
  for (const kind of areaTypes) {
    const rings = chart.areas[kind];
    if (rings.length) add(art, "path", kind, {d: rings.map(r => path(r) + "Z").join("")});
  }
  for (const kind of lineTypes) {
    for (const line of chart.lines[kind]) {
      if (kind === "walks" || kind === "streets") {
        add(art, "path", kind + "-edge", {d: path(line)});
      }
      add(art, "path", kind, {d: path(line)});
      if (kind === "flights") arrival(art, line);
    }
  }
  for (const turn of chart.turns) {
    add(art, "path", "arrival", {
      d: "M0 0L-12 -8L-12 8Z",
      transform: "translate(" + vertex(turn.at) + ") rotate(" + number(turn.bearing) + ")"
    });
  }
  for (const plane of chart.planes) {
    add(art, "path", "plane", {
      d: "M18 0Q16 -2.5 11 -2.5H4L-5 -15H-9L-5 -2.5H-12L-16 -7H-18L-16 0L-18 7H-16L-12 2.5H-5L-9 15H-5L4 2.5H11Q16 2.5 18 0Z",
      transform: "translate(" + vertex(plane.at) + ") rotate(" + number(plane.bearing) + ")"
    });
  }
  for (const kind of pointTypes) {
    for (const point of chart.points[kind]) {
      const transform = "translate(" + vertex(point) + ")";
      if (kind === "peaks") {
        add(art, "path", kind, {d: "M0 -10L10 7H-10Z", transform});
      } else if (kind === "north") {
        add(art, "path", kind, {d: "M0 -12L-6 10L0 6L6 10Z", transform});
      } else {
        if (kind === "destinations") dot(art, "ring", point, 11);
        dot(art, kind, point, kind === "islands" ? 3 : 7);
      }
    }
  }
  for (const label of chart.labels) {
    if (!labelTypes.includes(label.kind)) throw new TypeError("Unknown label");
    add(art, "text", "label-" + label.kind, {
      transform: "translate(" + vertex(label.at) + ") rotate(" + number(label.bearing) + ")"
    }, label.text);
  }
  chart.stops.forEach(({at: [x, y]}, i) => {
    dot(art, "stop", [x, y], 12);
    add(art, "text", "number", {x, y: y + 4.5}, String(i + 1));
  });
  return svg;
}

return drawChart;
})();
function quickList(group) {
  if (group.quick.length) return group.quick;
  if (!group.items.length) return [['None planned']];
  return group.items.map(item=>item.body);
}

function figure(chart) {
  const stops = chart.stops.map((s,i)=>el('li','',s.name));
  return el('figure','journey-frame',drawChart(chart),
    el('figcaption','chart-legend',el('strong','',chart.title),
      field('span','',chart.description),field('ol','',stops)));
}

function noticeList(lines, cls) {
  return collection('section',cls,lines,r=>el('p','',rich(r)));
}

function hero(data) {
  const split = Math.max(0,data.title.lastIndexOf(' ')+1);
  const home=link([attr(el('span','','← '),{'aria-hidden':'true'}),'Home'],'/travel/','travel-home');
  return attr(el('header','hero',home,picture(data.photo,data.alt,'cover',true),
    field('div','eyebrow',data.eyebrow),
    el('h1','',data.title.slice(0,split),el('i','',data.title.slice(split))),
    el('span','rule'),field('p','dates',data.dates),field('p','party',data.party),
    field('div','stage',data.status)),{id:'top',tabindex:-1});
}

function journey(data) {
  const charts=data.charts;
  const hint=el('span','journey-hint');
  const toggle=attr(button('journey-switch',[
    el('span','',data.routeName || 'The journey'),hint,el('span','chevron')
  ],()=>expand(panel.hidden)),{id:'journey-switch','aria-controls':'journey-content'});
  const end=button('text-link', 'Close route ↑',()=>{
    expand(false);
    toggle.focus({preventScroll:true});
    toggle.scrollIntoView({block:'start'});
  });
  const panel=attr(el('div','route-body',field('p','journey-copy',data.intro),
    collection('div','charts',charts,figure),
    el('div','journey-foot',collection('div','',data.routeCaption,t=>el('p','',t)),end)
  ),{id:'journey-content','aria-labelledby':'journey-switch'});
  function expand(open) {
    show(panel,open);
    toggle.setAttribute('aria-expanded',String(open));
    hint.textContent=open?'Hide route':'Show route';
  }
  const root=el('section','journey',el('h2','',toggle,
    el('span','print-heading',data.routeName || 'The journey')),panel);
  expand(true);
  return {root,available:Boolean(data.intro || charts.length || data.routeCaption.length)};
}

function compareOptions(data) {
  const list = collection('div','options',data.options,(o,i)=>{
    const figures=o.charts;
    return attr(el('article','destination',el('h3','',o.name),picture(o.photo,'','scene'),
      stack(o.lines),stack(o.weather,'weather'),collection('div','charts',figures,figure),
      collection('div','facts',o.hotels,article),collection('div','facts',o.places,article),
      sources(o.links)),{id:'option-'+i});
  });
  return show(el('section','comparisons',el('h2','','Compare destinations'),
    collection('div','references',data.options,(o,i)=>link(o.name,'#option-'+i)),list),data.options.length);
}

function resources(data) {
  return attr(show(el('section','resources',el('h2','','Trip resources'),
    collection('div','tables',data.tables,dataTable),
    collection('div','facts',data.resources,article)
  ),data.resources.length || data.tables.length),{id:'resources'});
}

function dayHeader(day, open, send, select, actions) {
  const label = formatDay(day.date);
  const markers = collection('span','day-markers',day.markers,m=>
    el('span','day-marker',icon(m.kind),m.text));
  const fold=attr(button('disclose',[
    attr(el('time','',label),{datetime:day.date}),
    el('span','headline',day.title),markers,el('span','chevron')
  ],open),{id:'open-'+day.date,'aria-controls':'detail-'+day.date,'aria-expanded':'false'});
  const tools=el('span','day-tools', ['Copy','Share'].map(name=>{
    const desc=name+' '+label;
    return attr(button('icon-button',icon(name.toLowerCase()),()=>send(name.toLowerCase())),
      {title:desc,'aria-label':desc});
  }));
  const quick=el('dl','quick',day.groups.map(group=>{
    const dd=el('dd');
    quickList(group).forEach((parts,i)=>{
      if (i) dd.append(attr(el('span','sep',' · '),{'aria-hidden':'true'}));
      dd.append(...rich(parts));
    });
    return el('div','quick-line',el('dt','',group.label),dd);
  }));
  const close=attr(button('fold text-link','Close '+label+' ↑',()=>select(null)),{'data-fold':''});
  const stay=day.stay;
  const stayCard=show(el('section','night',
    el('div','tag',['Overnight',stay.dates].filter(Boolean).join(' · ')),
    field('h4','',rich(stay.name)),stack(stay.lines),sources(stay.links)),
    stay.name.length || stay.dates || stay.lines.length || stay.links.length);
  const panel=attr(el('div','panel',
    el('figure','wide',picture(day.photo,day.alt,'scene'),
      el('figcaption','',el('div','eyebrow',day.caption || label),el('h2','',day.title),
        field('p','',rich(day.summary)))),
    section('Travel',stack(day.events),'notes'),noticeList(day.notices,'warnings'),
    el('div','columns',day.groups.map(group=>el('section','listcol',
      el('h3','',group.label),
      collection('ul','',group.items,item=>el('li','',rich(item.body))),
      show(el('p','empty','None planned'),!group.items.length)))),
    stayCard,actions,close
  ),{id:'detail-'+day.date,role:'region','aria-labelledby':fold.id});
  const printed=el('span','print-heading',[label,...day.markers.map(m=>m.text)].join(' · '));
  const root=attr(el('article','entry',el('h2','',fold,printed),tools,quick,panel),
    {id:'day-'+day.date,'data-date':day.date});
  function expanded(yes) {
    root.classList.toggle('expanded',yes);
    fold.setAttribute('aria-expanded',String(yes));
    show(panel,yes);
    show(quick,!yes);
  }
  expanded(false);
  return {root,fold,expanded,day};
}

function dayActions(day, pins, openMap) {
  const map=show(button('text-link','Map this day',openMap),pins.length);
  const sheet=attr(outbound('Sheet row',day.sheet),{'data-row':''});
  return show(el('div','day-actions',sheet,map,sources(day.resources)),
    pins.length || day.sheet || day.resources.length);
}

function indexPage(cards) {
  const cover=el('header','hero index-hero',el('div','eyebrow','Kibera Family'),
    el('h1','',el('i','','Travel')),el('span','rule'),el('p','','Trip guides and itineraries'));
  const main=el('main','catalog');
  for (const [status,title] of [['booked','Booked'],['researching','Researching']]) {
    const group=cards.filter(c=>c.status===status);
    const list=collection('div','cards',group,c=>{
      const url = '/travel/'+c.id+'/';
      const image=c.photo && !c.photo.startsWith('data:') ? url+c.photo : c.photo;
      return link([picture(image,c.alt,'card-photo'),el('div','trip-info',
        el('h3','',c.name),el('div','trip-meta',c.when),el('p','trip-desc',c.description)),
        attr(el('span','trip-arrow','→'),{'aria-hidden':'true'})],url,'trip-card');
    });
    main.append(show(el('section','trip-group',el('h2','',title),list),group.length));
  }
  document.body.replaceChildren(cover,main,el('footer','','Kibera Family Travel'));
}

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

function dialogs(data, onPackingClose, latestPacking) {
  const title=attr(el('h2'),{id:'dialog-heading'});
  const close=button('text-link','Close',()=>host.close());
  const search=attr(el('input'),{type:'search',placeholder:'Find a place','aria-label':'Find a place'});
  const region=attr(el('select'),{'aria-label':'Region'});
  const category=attr(el('select'),{'aria-label':'Category'});
  const results=el('ol','places');
  const empty=el('p','','No matching places');
  const count=attr(el('p','result-count'),{'aria-live':'polite'});
  const diagram=el('div','diagram');
  const map=el('section','map-pane',el('div','search',search,region,category),
    diagram,count,results,empty);
  const stay=el('section','stay-pane',
    section('Stays',collection('div','facts',data.lodging,article)),
    section('Meals',collection('div','facts',data.meals,article)));
  const {pane:pack,resetPacking}=packingList(data,()=>host.close(),latestPacking);
  const host=attr(el('dialog','',el('div','dialog-head',title,close),map,stay,pack),
    {'aria-labelledby':title.id});
  let subset=[], opener;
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
    show(map,false);
    show(stay,false);
    if (opener?.isConnected && !opener.closest('[hidden]')) opener.focus({preventScroll:true});
    opener=null;
  });
  show(map,false);
  show(stay,false);
  show(pack,false);
  function open(kind,source,pins=data.places) {
    host.dataset.pane=kind;
    host.classList.toggle('pack-open',kind==='packing');
    host.setAttribute('aria-labelledby',kind==='packing'?'packing-heading':title.id);
    show(pack,kind==='packing');
    opener=source;
    title.textContent=kind==='packing'?'Packing list':kind==='map'?'Map & places':'Stays & meals';
    show(map,kind==='map');
    show(stay,kind==='stays');
    if(kind==='map') {
      subset=pins;
      search.value='';
      menu(region,'region','All regions');
      menu(category,'category','All categories');
      refresh();
    }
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

// One email presentation for every type. The payload is the same view model
// used by the page. Never scrape or clone the browser's interactive tree.
function emailCard(day, dayURL) {
  const full = url => new URL(url,location.href).href;
  const read = parts => parts.map(p => typeof p === 'string' ? p : p.text+' ('+full(p.url)+')').join('');
  function runs(parts) {
    return parts.map(p => typeof p === 'string' ? p : link(p.text,full(p.url)));
  }
  const table = () => attr(el('table'),{width:'100%',cellpadding:0,cellspacing:0,role:'presentation'});
  const grid = table();
  const frame = grid.insertRow().insertCell();
  frame.bgColor = '#f8f6f0';
  frame.style.cssText='padding:18px;border-left:3px solid #ad906c;background:#f8f6f0;color:#25394b;font:16px/1.5 Georgia,serif';
  const overview = table();
  const top = overview.insertRow();
  const date = formatDay(day.date), markers = day.markers.map(m=>m.text).join(' · ');
  top.insertCell().append(date);
  top.insertCell().append(el('h3','',link(day.title,dayURL)));
  top.insertCell().append(markers);
  const plain = [date+' · '+day.title,markers,dayURL];
  for (const group of day.groups) {
    const row = overview.insertRow();
    row.insertCell().append(group.label);
    const cell = row.insertCell();
    cell.colSpan = 2;
    const values = quickList(group);
    values.forEach((parts,i)=>{
      if (i) cell.append(el('span','',' · '));
      cell.append(...runs(parts));
    });
    plain.push(group.label+'  '+values.map(read).join(' · '));
  }
  frame.append(overview);
  if (day.photo) {
    const img = attr(el('img'),{src:full(day.photo),alt:day.alt,width:650});
    img.style.cssText='display:block;width:100%;height:auto';
    frame.append(link(img,dayURL));
  }
  frame.append(el('h2','',day.title));
  function paragraph(parent,parts,kind='') {
    if (!parts.length) return;
    const p=el('p','',runs(parts));
    if (kind) p.style.cssText='padding:10px;background:'+(kind==='warn'?'#fff4e9':'#e5eff0');
    parent.append(p);
    plain.push(read(parts));
  }
  paragraph(frame,day.summary);
  for (const event of day.events) paragraph(frame,event,'note');
  for (const notice of day.notices) paragraph(frame,notice,'warn');
  const details=table(), row=details.insertRow();
  for (const group of day.groups) {
    const cell=row.insertCell();
    cell.style.cssText='width:33.33%;vertical-align:top;padding-right:10px';
    cell.append(el('h3','',group.label));
    plain.push('',group.label);
    if (!group.items.length) paragraph(cell,['None planned']);
    for (const item of group.items) paragraph(cell,item.body);
  }
  frame.append(details);
  paragraph(frame,day.stay.name);
  if (day.stay.dates) paragraph(frame,[day.stay.dates]);
  for (const parts of day.stay.lines) paragraph(frame,parts);
  for (const ref of [...day.stay.links,...day.resources]) paragraph(frame,[ref]);
  if (day.sheet) paragraph(frame,[{url:day.sheet,text:'Sheet row'}]);
  return {html:grid.outerHTML,plain:plain.join('\n')};
}

async function deliver(kind,day,url,notify) {
  try {
    if (kind==='share' && navigator.share) {
      await navigator.share({title:day.title, url});
      return;
    }
    const {html,plain} = kind==='copy' ? emailCard(day,url) : {plain:url};
    if (navigator.clipboard?.write && window.ClipboardItem) {
      const types = {'text/plain':new Blob([plain],{type:'text/plain'})};
      if (html) types['text/html']=new Blob([html],{type:'text/html'});
      await navigator.clipboard.write([new ClipboardItem(types)]);
    } else await navigator.clipboard.writeText(plain);
    notify(kind==='copy'?'Day copied':'Link copied');
  } catch (err) {
    if (err.name!=='AbortError') notify('Please allow sharing or clipboard access and try again.');
  }
}

function downloadPlaces(places, format) {
  const escapeXML = value => new XMLSerializer().serializeToString(document.createTextNode(value));
  const lines = p => p.lines.map(line=>line.map(x=>typeof x==='string'?x:x.text).join('')).join(' ');
  const csv = v => {
    const value=String(v??'');
    return '"' + (/^[=+@-]/.test(value) && typeof v!=='number' ? "'" : '') + value.replaceAll('"','""')+'"';
  };
  const columns=['Name','Region','Category','Latitude','Longitude','Dates','Notes','Website'];
  const data = format==='csv' ?
    [columns,...places.map(p=>[p.name,p.region,p.category,p.lat,p.lon,p.dates.join(', '),lines(p),p.links[0]?.url])].map(row=>row.map(csv).join(',')).join('\r\n') :
    '<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>'+
      places.filter(p=>p.lat!==null).map(p=>'<Placemark><name>'+escapeXML(p.name)+'</name><description>'+
        escapeXML([p.region,p.category,lines(p),...p.links.map(l=>l.url)].join(' · '))+
        '</description><Point><coordinates>'+p.lon+','+p.lat+',0</coordinates></Point></Placemark>').join('')+'</Document></kml>';
  triggerExternal(new Blob([data],{type:format==='csv'?'text/csv':'application/vnd.google-earth.kml+xml'}),'places.'+format);
}

// One set of packing rules. The protected itinerary supplies activities, dated
// locations and sourced facts. Nothing in this file mutates workbook data.
function packingDates(dates) {
  const label=(iso,month=true)=>new Date(iso+'T12:00Z').toLocaleDateString('en-US',
    {month:month?'short':undefined,day:'numeric',timeZone:'UTC'});
  const spans=[];
  for(const date of dates) {
    const last=spans.at(-1);
    if(last && Date.parse(date)-Date.parse(last[1])===86400000) last[1]=date;
    else spans.push([date,date]);
  }
  return spans.map(([a,b])=>label(a)+(a===b?'':'–'+label(b,a.slice(0,7)!==b.slice(0,7)))).join(', ');
}

function packingStops(data,now) {
  return (data.packingFacts?.weather||[]).flatMap(place=>{
    const days=data.days.filter(day=>place.dates.includes(day.date)||day.locations.some(name=>place.locations.includes(name)));
    if(!days.length) return [];
    const parts=new Intl.DateTimeFormat('en-US',{timeZone:days[0].zone,year:'numeric',
      month:'2-digit',day:'2-digit'}).formatToParts(now);
    const today=['year','month','day'].map(key=>parts.find(p=>p.type===key).value).join('-');
    const dates=days.map(day=>day.date);
    const upcoming=dates.filter(d=>d>=today && Date.parse(d)-Date.parse(today)<16*86400000);
    return [{place,dates,upcoming,today}];
  }).sort((a,b)=>a.dates[0].localeCompare(b.dates[0]));
}

// Surface omissions even if one stop on the same day does have weather.
function packingGaps(days,stops) {
  const covered=new Set(stops.flatMap(s=>s.place.locations));
  const dates=new Set(stops.flatMap(s=>s.dates));
  const gaps=new Map();
  for(const day of days) {
    const missing=day.locations.filter(name=>!covered.has(name));
    if(!day.locations.length&&!dates.has(day.date)) missing.push(day.transport?'Transit':'No location');
    for(const name of missing) {
      if(!gaps.has(name)) gaps.set(name,[]);
      gaps.get(name).push(day.date);
    }
  }
  return [...gaps].map(([name,ds])=>name+' · '+packingDates(ds));
}

// A checked forecast uses public reference coordinates, never the trip dates,
// booking addresses, private URLs or traveler details. Match days locally.
async function packingForecast(stop,signal) {
  const params=new URLSearchParams({latitude:stop.place.lat,longitude:stop.place.lon,
    daily:'temperature_2m_min,temperature_2m_max,precipitation_probability_max,wind_speed_10m_max',
    temperature_unit:'fahrenheit',wind_speed_unit:'mph',timezone:'auto',forecast_days:16});
  const response=await fetch('https://api.open-meteo.com/v1/forecast?'+params,
    {signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store'});
  if(!response.ok) throw Error('No weather response');
  const {daily,daily_units:u}=await response.json();
  if(u.temperature_2m_min!=='°F'||u.temperature_2m_max!=='°F'||
    u.precipitation_probability_max!=='%'||!['mp/h','mph'].includes(u.wind_speed_10m_max)||
    !Array.isArray(daily.time)||daily.time[0]!==stop.today) throw Error('Unexpected forecast');
  const rows=new Map();
  for(const date of stop.upcoming) {
    const i=daily.time.indexOf(date);
    if(i<0) continue;
    const row=[daily.temperature_2m_min[i],daily.temperature_2m_max[i],
      daily.precipitation_probability_max[i],daily.wind_speed_10m_max[i]];
    const [lo,hi,chance,wind]=row;
    if(row.every(Number.isFinite)&&lo>=-150&&hi<=160&&lo<=hi&&chance>=0&&chance<=100&&wind>=0&&wind<=300)
      rows.set(date,row.map(Math.round));
  }
  return rows;
}

function packingWeather(stops,forecasts) {
  const rows=[];
  for(const stop of stops) {
    const {place,dates}=stop;
    const daily=forecasts.get(place);
    for(const live of [true,false]) {
      const covered=dates.filter(date=>Boolean(daily?.has(date))===live);
      if(!covered.length) continue;
      const values=covered.map(date=>live?daily.get(date):place.monthly[Number(date.slice(5,7))-1]);
      const column=i=>values.map(v=>v[i]);
      const mean=i=>Math.round(column(i).reduce((a,b)=>a+b,0)/values.length);
      rows.push({place,dates:covered,live,low:live?Math.min(...column(0)):mean(0),
        high:live?Math.max(...column(1)):mean(1),wet:live?Math.max(...column(2)):mean(2),
        wind:live?Math.max(...column(3)):0});
    }
  }
  return rows;
}

function packingSignals(data) {
  const words=parts=>parts.map(p=>typeof p==='string'?p:p.text).join(' ');
  const tests={
    ski:/\b(ski(?:s|ing)?|skiers?|snowboard(?:ing)?|groomed blues)\b/i,
    hike:/\b(hik(?:e|es|ing)|trailhead|trekking|switchbacks)\b/i,
    water:/\b(swim(?:s|ming)?|snorkel(?:l?ing)?|pool(?:side)?)\b/i,
    beach:/\b(beach(?:es)?|seaside|sandcastle[s]?)\b/i,
    boat:/\b(boats?|ferr(?:ies|y)|sailing|kayak(?:ing)?|catamaran|cruise)\b/i,
    park:/\b(theme parks?|park rides?|roller coaster|amusement park|lightning lane|park hopper|character encounters)\b/i,
    walks:/\b(walk(?:s|ing)?|strolls?|old town|cobbles|city tour)\b/i,
    dinner:/\b(?:fine dining|tasting menu|brasserie|dress code|(?:nice|smart|formal|special|gala|booked|festive|celebration|sit[- ]down) dinners?|dinner (?:at|reservation)|booked.{0,16}[6789](?::\d\d)? ?pm)\b/i,
    night:/\b(fireworks|outdoor concert|night market|outdoor show)\b/i
  };
  const signals={};
  // Resolve every day's evidence first. A title or short summary can survive a
  // cancellation in the details. A conflicting plan should not create a tip.
  for(const day of data.days) {
    const suggested=new Set(),excluded=new Set();
    const plans=[day.title,words(day.summary),...day.events.map(words),
      ...day.groups.flatMap(g=>g.items.map(it=>words(it.body)))];
    function consider(text,notice=false) {
      const plan=text.replace(/\binstead of\b/gi,', skip ').replace(/\b(?:gate walk|fishing boats?|swimming procedures|hike packing|dinner at (?:the house|home)|boat rules)\b/gi,'')
        .replace(/\bclosed[- ]toed?\b/gi,'');
      // Keep "pool closed, hike instead" local to its respective activities.
      const clauses=plan.split(/[.!?;\n,]|\b(?:but|however|then)\b|\band\b(?=\s+(?:(?:we|they) (?:can |will )?)?(?:hike|swim|ski|walk|take|visit|go|enjoy)\b)/i);
      for(const clause of clauses) {
        const closed=/\b(?:cancell?ed|cancell?ation|closed|closure|unavailable|postponed|called off|sold out|off the plan|shut down|won't open|won’t open)\b/i.test(clause);
        for(const [key,test] of Object.entries(tests)) {
          const hit=test.exec(clause);
          if(!hit) continue;
          const before=clause.slice(0,hit.index),after=clause.slice(hit.index+hit[0].length);
          if(closed||/\b(?:no|skip|avoid|without|do not|don’t|don't|not doing|instead of)\b.{0,27}$/i.test(before)) {
            excluded.add(key);
            continue;
          }
          if(notice||/\b(?:watch(?:ing)?|view of|overlook(?:s|ing)?|past|near|next to|beside)\s+(?:the |a |an )?(?:hotel |old )?$/i.test(before)||
            /^\s+(?:shop|museum|parking|packing|storage|briefing|procedures|equipment|rental desk)\b/i.test(after)) continue;
          suggested.add(key);
        }
      }
    }
    for(const plan of plans) consider(plan);
    for(const note of day.notices||[]) consider(words(note),true);
    for(const key of suggested) if(!excluded.has(key)&&!signals[key]) signals[key]=day.date;
  }
  return signals;
}

// Undecided comparisons already have seasonal figures in their option records.
// Keep those separate from forecasts and from activities on confirmed days.
function comparisonWeather(data) {
  if(data.days.length||!data.options.length) return null;
  const values=data.options.map(o=>o.weather.flat().map(part=>typeof part==='string'?part:part.text)
    .map(s=>s.match(/^Weather — (.+?) · (High|Low) · (-?\d+)°F$/)).filter(Boolean));
  if(!values.every(pair=>pair.length===2&&pair[0][1]===pair[1][1]&&pair[0][1]===values[0][0][1]&&
      pair.some(v=>v[2]==='High')&&pair.some(v=>v[2]==='Low'))) return null;
  const temperatures=values.map(pair=>Object.fromEntries(pair.map(v=>[v[2],Number(v[3])])));
  if(!temperatures.every(t=>t.Low>=-120&&t.High<=135&&t.Low<=t.High)) return null;
  return {period:values[0][0][1],low:Math.min(...temperatures.map(t=>t.Low)),high:Math.max(...temperatures.map(t=>t.High))};
}

function packingTips(data,weather,comparison) {
  const a=packingSignals(data);
  const profiles=comparison?[comparison]:weather;
  const cold=profiles.some(w=>w.low<=35);
  const cool=profiles.some(w=>w.low<57);
  const hot=profiles.some(w=>w.high>=78);
  const wet=weather.some(w=>w.wet>=(w.live?40:18));
  const wind=weather.some(w=>w.wind>=18);
  const dated=(date,phrase)=>date?phrase+' ('+packingDates([date]).replace(' ','\u00a0')+').':'';
  const advice=Object.assign(Object.create(null),{
    clothing:[
      a.ski||cold?'Start with thermal tops and leggings.':hot?'Pack breathable tops and quick-drying bottoms.':
        cool?'Pair long sleeves with a lighter tee for warmer afternoons.':'Choose separates you can layer and rewear.',
      dated(a.water,'Pack a swimsuit and a quick-dry towel'),
      dated(a.dinner,'Set aside one outfit for dinner')],
    outerwear:[
      a.ski?'Take a waterproof ski jacket, snow pants and insulated gloves.':
      cold?'Take an insulated coat, warm hat and gloves.':
      wet||wind?'Pack a hooded rain shell'+(cool?' over a fleece.':'.'):
      cool?'Bring a warm midlayer for cool mornings.':'Take a light jacket for breezy evenings.',
      dated(a.night,'Keep an extra layer handy for the evening show')||
      dated(a.hike,'Carry a spare dry layer on the trail')||
      dated(a.boat,'Keep a windproof layer handy on deck')],
    'shoes & socks':[
      a.ski?'Pack ski socks and grippy snow boots. Confirm boot rentals.':
      dated(a.hike,'Use broken-in trail shoes and carry spare hiking socks')||
      dated(a.park,'Wear cushioned shoes for long days on your feet')||
      dated(a.walks,'Choose walking shoes with grip for sightseeing')||
      'Pack comfortable walking shoes and spare socks.',
      a.water||a.beach?'Add sandals that can get wet.':''],
    accessories:[
      a.ski?'Bring goggles and a neck warmer. Check whether a helmet is included with rentals.':
      a.hike?'Take a daypack, water bottle and sun hat.':
      a.park?'Keep a portable charger and park tickets in your day bag.':
      a.beach?'Take a sun hat and a light beach bag.':'Keep a charger and travel documents in your day bag.',
      dated(a.boat,'Use a dry pouch if you go by boat')||
      dated(a.beach,'Take a small towel to the beach')],
    'personal care':[
      a.ski||cold?'Pack lip balm and sunscreen for exposed skin.':
      a.water||hot?'Bring water-resistant sunscreen and a bag for wet things.':
      'Pack toiletries and sunscreen in a small wash bag.',
      a.hike||a.park||a.walks?'Keep blister patches in your day bag.':'Keep daily essentials in your carry-on.']
  });
  const headings=new Map();
  for(const group of data.packing.groups) for(const item of group.items) {
    if(!headings.has(item.heading)) headings.set(item.heading,item.display);
  }
  return [...headings].map(([heading,example])=>({heading,
    tip:advice[heading.toLowerCase()]?.filter(Boolean).join(' ')||
      'Check quantities for '+example+' and confirm who is packing any shared items.'}));
}

function packingDrawer(data) {
  const content=el('div','pack-guide');
  const panel=attr(el('section','pack-advice',el('div','pack-slide',content)),
    {id:'packing-advice','aria-labelledby':'packing-trigger'});
  const toggle=attr(button('text-link pack-toggle','What to pack',()=>setOpen(panel.inert)),
    {id:'packing-trigger','aria-controls':panel.id,'aria-expanded':'false'});
  const historyURL='https://open-meteo.com/en/docs/historical-weather-api';
  const weatherURL='https://open-meteo.com/en/docs';
  const comparison=comparisonWeather(data);
  const policies=data.packingFacts?.policies||[];
  const weather=el('div','pack-conditions');
  const tips=el('dl','pack-tips');
  const status=attr(el('p','pack-update'),{'aria-live':'polite'});
  const refresh=button('text-link pack-refresh','Check forecast',updateForecast);
  const forecast=el('div','pack-forecast',refresh,status);
  const notes=policies.map(rule=>el('p','pack-policy',
    el('strong','',rule.kind==='required'?'Required':'Check your booking'),
    ' · '+packingDates(rule.dates)+' · '+rule.fact+' ',outbound(rule.source.text,rule.source.url)));
  const collapse=button('text-link pack-collapse','Hide suggestions ↑',()=>{
    setOpen(false);
    toggle.focus({preventScroll:true});
    toggle.scrollIntoView({block:'nearest'});
  });
  const summary=el('div','pack-guidance',el('div','pack-outlook',weather,forecast),tips,
    el('div','pack-foot',el('div','',notes.length?notes:
      el('p','pack-optional','Suggestions only. No specific gear requirements recorded.')),collapse));
  content.append(summary);
  let stops=[],active;
  const forecasts=new Map();

  function render() {
    const rows=packingWeather(stops,forecasts);
    const lines=rows.map(w=>{
      const place=w.place;
      const detail=w.live?'Peak precipitation chance '+w.wet+'% · Wind up to '+w.wind+' mph':
        w.wet+'% wet days';
      return el('div','pack-place',
        attr(outbound(place.name,place.source.url),{title:place.source.text+' local forecast',
          'aria-label':place.name+' weather from '+place.source.text}),
        el('span','pack-period',packingDates(w.dates)),
        el('span','pack-weather-kind',w.live?'Forecast':'Typical'),
        el('strong','',w.low+'–'+w.high+'°F'),el('span','pack-conditions-detail',detail));
    });
    if(lines.length) {
      const source=el('p','pack-source');
      if(rows.some(w=>!w.live)) source.append('Average lows and highs · Wet days have ≥1 mm of precipitation · ',
        outbound('Open-Meteo ERA5, 1991–2020',historyURL));
      if(rows.some(w=>w.live)) source.append(source.childNodes.length?' · ':'',outbound('Open-Meteo forecast',weatherURL));
      weather.replaceChildren(...lines,source);
    } else {
      const note=comparison?comparison.period+' · The destination comparison suggests '+
        (comparison.low>=70?'warm days and evenings. ':comparison.low<=35?'cold nights. ':'layering for changing temperatures. ')+
        'Choose a destination for a local forecast.':
        data.days.length?'No local weather reference yet. Check conditions before departure.':
        'Choose dates and a destination for a local forecast. These are general suggestions.';
      weather.replaceChildren(el('p','',note+' ',outbound('World weather','https://worldweather.wmo.int/en/home.html')));
    }
    const gaps=packingGaps(data.days,stops);
    if(gaps.length) weather.append(el('p','pack-source','No weather estimate for '+gaps.join(' / ')+'.'));
    tips.replaceChildren(...packingTips(data,rows,comparison).map(({heading,tip})=>
      el('div','',el('dt','',heading),el('dd','',tip))));
    syncLinks(panel);
  }

  async function updateForecast() {
    if(active) return;
    const request=active=new AbortController();
    const timeout=setTimeout(()=>request.abort(),10000);
    refresh.disabled=true;
    status.textContent='Checking local forecasts…';
    const wanted=stops.filter(s=>s.upcoming.length);
    const replies=await Promise.allSettled(wanted.map(s=>packingForecast(s,request.signal)));
    clearTimeout(timeout);
    if(active!==request) return;
    active=null;
    forecasts.clear();
    let matched=0;
    replies.forEach((reply,i)=>{
      if(reply.status==='fulfilled'&&reply.value.size) {
        forecasts.set(wanted[i].place,reply.value);
        matched+=reply.value.size;
      }
    });
    const total=stops.reduce((n,s)=>n+s.dates.length,0);
    const stamp=new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
    status.textContent=matched?'Checked at '+stamp+'.'+(matched<total?' Other listed weather uses seasonal averages.':''):
      'Forecast unavailable. Seasonal averages are still shown.';
    refresh.disabled=false;
    refresh.textContent=matched?'Refresh forecast':'Try again';
    render();
  }

  function setOpen(open) {
    active?.abort();
    active=null;
    toggle.setAttribute('aria-expanded',String(open));
    panel.inert=!open;
    panel.setAttribute('aria-hidden',String(!open));
    if(open) {
      stops=packingStops(data,new Date());
      forecasts.clear();
      show(forecast,stops.some(s=>s.upcoming.length));
      status.textContent='Only town coordinates go to Open-Meteo. Dates stay on your device.';
      refresh.disabled=false;
      refresh.textContent='Check forecast';
      render();
    } else syncLinks(panel);
  }
  panel.inert=true;
  panel.setAttribute('aria-hidden','true');
  return {panel,toggle,reset:()=>setOpen(false),update:()=>{if(!panel.inert) render()}};
}

// The public Web client belongs to the site. Never accept OAuth configuration,
// scopes, destinations or scripts from a trip, workbook, URL or local storage.
const packingGoogleClient='106714652113-7v70nu5ns70b2vpfr0jp4tufsmv47nal.apps.googleusercontent.com';
const packingScope='https://www.googleapis.com/auth/spreadsheets.readonly';

class PackingAccessError extends Error {}

// Google Identity Services runs with page privileges. Trust only the official
// fixed SDK URL, after explicit opt-in. Never send it the sheet ID or rows.
// Load only in response to a request for Google access. Reuse the official
// library, but give every interactive attempt its own callbacks and lifetime.
function googleLibrary(signal) {
  if(window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    const timer=setTimeout(fail,12000);
    function done() {
      clearTimeout(timer);
      signal.removeEventListener('abort',fail);
      script.onload=script.onerror=null;
    }
    function fail() {
      done();
      script.remove();
      reject(new PackingAccessError('Couldn’t load Google sign-in. Check your connection and try again.'));
    }
    signal.addEventListener('abort',fail,{once:true});
    script.referrerPolicy='origin';
    script.src='https://accounts.google.com/gsi/client';
    script.onload=()=>{ if(window.google?.accounts?.oauth2) { done(); resolve() } else fail() };
    script.onerror=fail;
    document.head.append(script);
  });
}

async function packingAuthorization(signal,select) {
  await googleLibrary(signal);
  signal.throwIfAborted();
  return new Promise((resolve,reject)=>{
    function fail(message) { reject(new PackingAccessError(message)) }
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
    const client=window.google.accounts.oauth2.initTokenClient({
      client_id:packingGoogleClient, scope:packingScope, include_granted_scopes:false,
      prompt:select?'select_account':'',
      callback:reply=>{
        if(reply?.error || typeof reply?.access_token!=='string' || !reply.access_token ||
           typeof reply.token_type!=='string' || reply.token_type.toLowerCase()!=='bearer' ||
           typeof reply.scope!=='string' || !reply.scope.split(/\s+/).includes(packingScope)) {
          fail('Google Sheets access wasn’t granted.');
          return;
        }
        const duration=Math.min(3600,Number(reply.expires_in));
        resolve({token:reply.access_token,until:Date.now()+Math.max(0,duration-60)*1000});
      },
      error_callback:error=>fail(error?.type==='popup_closed'?'Google sign-in closed.':
        'Allow pop-ups for this site and try connecting again.')
    });
    client.requestAccessToken();
  });
}

function googleRecord(value,...fields) {
  if(!value || typeof value!=='object' || Array.isArray(value) ||
     Object.keys(value).some(key=>!fields.includes(key))) throw Error();
  return value;
}

function googleTab(body,id,sheetId,title) {
  googleRecord(body,'spreadsheetId','sheets');
  const grid=title!==undefined;
  if(body.spreadsheetId!==id || !Array.isArray(body.sheets) ||
     (grid && body.sheets.length!==1)) throw Error();
  const ids=new Set(), titles=new Set();
  let match;
  for(const sheet of body.sheets) {
    googleRecord(sheet,'properties',...(grid?['data']:[]));
    const p=googleRecord(sheet.properties,'sheetId','title');
    if(!Number.isSafeInteger(p.sheetId) || p.sheetId<0 || ids.has(p.sheetId) ||
       typeof p.title!=='string' || !p.title.trim() || titles.has(p.title)) throw Error();
    ids.add(p.sheetId);
    titles.add(p.title);
    if(p.sheetId===sheetId) match=sheet;
  }
  if(!match || (grid && match.properties.title!==title)) throw Error();
  return match;
}

function googleRows(sheet) {
  if(!Array.isArray(sheet.data) || sheet.data.length!==1) throw Error();
  const grid=googleRecord(sheet.data[0],'startRow','startColumn','rowData');
  const {startRow=0,startColumn=0,rowData}=grid;
  if(startRow!==0 || startColumn!==0 || !Array.isArray(rowData) ||
     rowData.length<3 || rowData.length>2000) throw Error();
  return rowData.map(row=>{
    const {values=[]}=googleRecord(row,'values');
    if(!Array.isArray(values) || values.length>121) throw Error();
    return values.map((cell,col)=>{
      googleRecord(cell,'effectiveValue');
      if(!('effectiveValue' in cell)) return '';
      const v=googleRecord(cell.effectiveValue,'stringValue','numberValue','boolValue');
      if(Object.keys(v).length!==1) throw Error();
      if(typeof v.boolValue==='boolean') {
        const header=rowData[1]?.values?.[col]?.effectiveValue?.stringValue;
        if(!['✓','☑','✅'].includes(header?.trim())) throw Error();
        return v.boolValue?'TRUE':'FALSE';
      }
      if(Number.isFinite(v.numberValue)) return String(v.numberValue);
      if(typeof v.stringValue!=='string' || v.stringValue.length>30000) throw Error();
      return v.stringValue.trim();
    });
  });
}

function packingGoogle(pack,changed) {
  // Only the preference survives navigation. The short-lived token never
  // goes into a URL, storage, the list model, a log, or this site's server.
  const key='travel.packing.useGoogle';
  let grant, enabled=false, shared=true;
  function preference() {
    if(shared) {
      try { return localStorage.getItem(key)==='yes' } catch { shared=false }
    }
    return enabled;
  }
  enabled=preference();
  function remember(on) {
    enabled=on;
    if(shared) {
      try {
        if(on) localStorage.setItem(key,'yes');
        else localStorage.removeItem(key);
      } catch { shared=false }
    }
  }
  function forget() {
    grant=null;
    remember(false);
  }
  function reconcile() {
    const on=preference();
    if(on===enabled) return;
    enabled=on;
    grant=null;
    changed(); // Also abort an open popup or in-flight read in this guide.
  }
  window.addEventListener('storage',e=>{ if(!e.key || e.key===key) reconcile() });
  window.addEventListener('pageshow',reconcile);
  window.addEventListener('pagehide',()=>{grant=null});
  async function read(signal,select,reading) {
    const ref=/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]+)\/edit#gid=(\d+)$/.exec(pack.sheet);
    if(!ref || !Number.isSafeInteger(Number(ref[2]))) throw Error();
    const id=ref[1], sheetId=Number(ref[2]);
    // Recheck before sending or applying anything, even while a background
    // tab's storage event is queued. A routine read never restores opt-in.
    function current() {
      signal.throwIfAborted();
      reconcile();
      signal.throwIfAborted();
    }
    current();
    if(select || !grant || !(Date.now()<grant.until)) {
      grant=null;
      const next=await packingAuthorization(signal,select||!enabled);
      current();
      grant=next;
    }
    reading();
    const endpoint='https://sheets.googleapis.com/v4/spreadsheets/'+id;
    async function get(params) {
      current();
      let response;
      try {
        response=await fetch(endpoint+'?'+new URLSearchParams(params),{
          signal,method:'GET',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
          headers:{Authorization:'Bearer '+grant.token}
        });
      } catch {
        current();
        throw new PackingAccessError('Couldn’t reach Google Sheets. Try connecting again.');
      }
      current();
      if([401,403,404].includes(response.status)) {
        grant=null;
        if(response.status===401) throw new PackingAccessError('Google access expired. Please reconnect.');
        if(response.status===404) throw new PackingAccessError('Google couldn’t find or open this Sheet.');
        // Only use known reason codes. Google messages can include private details.
        let reasons=[];
        try {
          const raw=await response.text();
          if(raw.length<=1024*1024) {
            const details=JSON.parse(raw)?.error?.details;
            if(Array.isArray(details)) reasons=details.map(detail=>detail?.reason);
          }
        } catch {}
        current();
        if(reasons.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT'))
          throw new PackingAccessError('Google rejected the Sheets permission. Please reconnect.');
        if(reasons.includes('SERVICE_DISABLED'))
          throw new PackingAccessError('The Google Sheets API is disabled for this app.');
        throw new PackingAccessError('Google denied this read. Sheet permissions or an organization policy may restrict access.');
      }
      if(response.status!==200) throw new PackingAccessError('Google Sheets is unavailable. Please try again later.');
      const raw=await response.text();
      current();
      if(raw.length>1024*1024) throw Error();
      return JSON.parse(raw);
    }
    try {
      const metadata=await get({fields:'spreadsheetId,sheets(properties(sheetId,title))'});
      current();
      const title=googleTab(metadata,id,sheetId).properties.title;
      const body=await get({
        ranges:"'"+title.replace(/'/g,"''")+"'",
        fields:'spreadsheetId,sheets(properties(sheetId,title),data(startRow,startColumn,rowData(values(effectiveValue))))'
      });
      current();
      const rows=googleRows(googleTab(body,id,sheetId,title));
      // A live response pins both IDs, so a renamed list is safe. CSV must
      // still match the published title because it carries no authenticated ID.
      if(!rows[0]?.[1]) throw Error();
      const result={...pack,title:rows[0][1]};
      result.groups=await sheetGroups(result,rows);
      current();
      if(!enabled && select) remember(true);
      return result;
    } catch(error) {
      current();
      if(error instanceof PackingAccessError) throw error;
      throw new PackingAccessError('Couldn’t verify this packing tab. Check its headings and checkboxes.');
    }
  }
  return {read,forget,reconcile,get enabled(){return enabled}};
}

// A Google export stays on the user's device. Parse values only, never formulas,
// styles or URLs. Keep the import transient, separate from the verified publisher.
function sheetRows(csv) {
  const rows=[];
  let row=[], cell='', quoted=false, ended=false;
  function field() {
    if(row.length>=121 || cell.length>30000) throw Error();
    row.push(cell.trim());
    cell=''; ended=false;
  }
  for(let i=0;i<csv.length;i++) {
    const c=csv[i];
    if(quoted) {
      if(c!=='"') cell+=c;
      else if(csv[i+1]==='"') { cell+='"'; i++ }
      else { quoted=false; ended=true }
    } else if(c===',') field();
    else if(c==='\r'||c==='\n') {
      field();
      rows.push(row);
      if(rows.length>2000) throw Error();
      row=[];
      if(c==='\r' && csv[i+1]==='\n') i++;
    } else if(ended) throw Error();
    else if(c==='"'&&!cell) quoted=true;
    else if(c==='"') throw Error();
    else cell+=c;
  }
  if(quoted) throw Error();
  if(cell||row.length||ended) { field(); rows.push(row) }
  if(rows.length>2000) throw Error();
  return rows;
}

// Match packing.quantity, including unit and size exceptions. Keep raw labels for identity.
function sheetLabel(label) {
  const prefix=label.match(/^([1-9][0-9]*)\s+(.+)$/);
  const suffix=label.match(/^(.+?)(?:\s*[:·–—]\s*|\s+-\s*|\s+)([1-9][0-9]*)$/);
  let display=label, quantity='';
  if(prefix) {
    if(!/^(?:ml|liters?|oz|kg|g|lb|cm|mm|gb|mah|w)\b/i.test(prefix[2]))
      [,quantity,display]=prefix;
  } else if(suffix&&!/\b(?:spf|size|model|type|factor|version)$/i.test(suffix[1]))
    [,display,quantity]=suffix;
  if(quantity) {
    display=display.trim().replace(/^pairs?\s+of\s+(?=\S)/i,'');
    display=display.charAt(0).toUpperCase()+display.slice(1);
  }
  return {display,quantity};
}

async function sheetGroups(pack,rows) {
  // The export link pins the file and tab. CSV itself has no ID, so also bind
  // the import to the exact published title and reject incomplete headers.
  const first=rows[0]?.[0];
  if(first!==pack.href && !/^open list(?:\s*\u2197\ufe0f?)?$/i.test(first)) throw Error();
  if(rows[0]?.[1]!==pack.title || rows[1]?.[0]?.toLowerCase()!=='category') throw Error();
  if(rows.some(row=>row.some(v=>/[<>\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v) ||
      /^(?:#REF!|#N\/A|#DIV\/0!|#ERROR!|#VALUE!|#NAME\?|#NUM!|#NULL!)$/i.test(v)))) throw Error();
  const names=new Set(packingReserved);
  const fields=new Map(), groups=[];
  for(const [i,name] of rows[1].entries()) {
    if(!i || !name) continue;
    if(['✓','☑','✅'].includes(name)) {
      const group=fields.get(i-1);
      if(!group || group.check!==undefined) throw Error();
      group.check=i;
    } else {
      const id=name.toLowerCase();
      if(names.has(id)||groups.length===60) throw Error();
      names.add(id);
      const group={name,items:[]};
      fields.set(i,group);
      groups.push(group);
    }
  }
  // Match existing opaque identities (including past ownership migrations)
  // by traveler, section, exact item and occurrence, never by position.
  const seen=new Map(), known=new Map();
  const slug=new URL(pack.href).pathname.split('/')[2];
  function identity(name,heading,label) {
    const tuple=JSON.stringify([name,heading,label]);
    const ordinal=(seen.get(tuple)||0)+1;
    seen.set(tuple,ordinal);
    return JSON.stringify([slug,pack.sheet,name,heading,label,ordinal]);
  }
  for(const {name,items} of pack.groups) for(const item of items)
    known.set(identity(name,item.heading,item.label),item.key);
  seen.clear();
  let heading='', total=0;
  for(const row of rows.slice(2)) {
    if(row.some((v,i)=>v && !rows[1][i])) throw Error();
    heading=row[0]||heading;
    for(const [col,g] of fields) {
      const label=row[col], check=row[g.check]||'';
      const checked=['TRUE','☑','✅'].includes(check);
      if(checked ? !label : !['','FALSE','☐'].includes(check)) throw Error();
      if(!label) continue;
      if(!heading || g.items.length>=500 || ++total>3000) throw Error();
      g.items.push({label,heading,category:heading,checked,...sheetLabel(label)});
    }
  }
  if(!total) throw Error();
  const encoder=new TextEncoder();
  const used=new Set();
  for(const group of groups) {
    const {name,items}=group;
    delete group.check;
    for(const item of items) {
      const {heading,label}=item;
      const id=identity(name,heading,label);
      item.key=known.get(id);
      if(!item.key) {
        const bytes=encoder.encode(id);
        const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
        item.key=Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('');
      }
      if(used.has(item.key)) throw Error();
      used.add(item.key);
    }
  }
  return groups;
}

// Three sources share one cancelable operation. Only an authenticated, tab-
// specific Google read may apply immediately. CSV and rollback require a click.
function packingSync(pack,latest,replace) {
  const label='Refresh packing list';
  const trigger=attr(button('icon-button pack-sync',icon('refresh'),open),
    {title:label,'aria-label':label,'aria-expanded':'false','aria-controls':'packing-sync'});
  const status=attr(el('span','pack-result'),{role:'status','aria-live':'polite'});
  const google=packingGoogle(pack,()=>{
    stop();
    controls();
    if(!panel.hidden) status.textContent=google.enabled?
      'Google refresh enabled in another tab. Refresh to read this Sheet.':
      'Google refresh stopped in another tab. List unchanged.';
  });
  const [book,tab]=pack.sheet.split('/edit#');
  const download=link('Download current CSV ↓',book+'/export?format=csv&'+tab);
  const picker=attr(el('input'),{type:'file',accept:'.csv,text/csv','aria-label':'Current workbook CSV',hidden:''});
  const choose=button('text-link','Choose CSV',()=>picker.click());
  const close=button('text-link','Done',()=>reset(true));
  const connect=button('text-link pack-connect','Connect Google Sheets',()=>direct(true));
  const disconnect=button('text-link pack-forget','Stop using Google',()=>{
    stop();
    google.forget();
    controls();
    trigger.focus({preventScroll:true});
    status.textContent='Refresh will check the published list. Your Google account permissions are unchanged.';
  });
  const notice=el('span','','Google asks to read all your spreadsheets. This guide reads only this trip’s packing tab.');
  const published=button('text-link pack-published','Check published list',check);
  const panel=show(attr(el('section','pack-import',status,
    el('div','pack-google',connect,notice,disconnect,published),
    el('div','pack-instructions',download,' · ',choose,' or drop it here. This file stays on your device.'),close,picker),
    {id:'packing-sync','aria-label':label}),false);
  let active, imported='';
  function controls() {
    connect.textContent=google.enabled?'Choose Google account':'Connect Google Sheets';
    show(notice,!google.enabled);
    show(disconnect,google.enabled);
    show(published,google.enabled);
  }
  function stop() {
    active?.abort();
    active=null;
    trigger.removeAttribute('aria-busy');
  }
  function reset(focus=false) {
    stop();
    status.replaceChildren();
    show(panel,false);
    trigger.setAttribute('aria-expanded','false');
    if(focus) trigger.focus({preventScroll:true});
  }
  async function run(source,read) {
    stop();
    const job=active=new AbortController();
    const local=source==='CSV', live=source==='Google Sheets';
    const expire=()=>job.abort();
    let timer=setTimeout(expire,live?120000:12000);
    trigger.setAttribute('aria-busy','true');
    if(status.contains(document.activeElement)) trigger.focus({preventScroll:true});
    status.textContent=live?'Connecting to Google…':local?'Reading CSV…':'Checking the published list…';
    try {
      const result=await read(job.signal,()=>{
        job.signal.throwIfAborted();
        clearTimeout(timer);
        timer=setTimeout(expire,12000);
        status.textContent='Reading this trip’s packing tab…';
      });
      if(job!==active) return;
      job.signal.throwIfAborted();
      const count=result.groups.reduce((n,g)=>n+g.items.length,0);
      if(live) {
        replace(result,source);
        imported=source;
        controls();
        const time=new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
        status.textContent='Updated from Google Sheets at '+time+' · '+count+' items in this tab.';
        return;
      }
      // A valid encrypted response proves identity, not chronological order.
      // A CSV carries the visible title but no verifiable workbook ID.
      if(!local && !imported && result.title===pack.title &&
         JSON.stringify(result.groups)===JSON.stringify(pack.groups)) {
        status.textContent='No changes to the published list.';
        return;
      }
      status.textContent=local?
        'The title matches, but the CSV can’t confirm which Sheet it came from. ':
        'Published copy differs. It may be older. ';
      const apply=button('text-link',(local?'Use CSV':'Use published copy')+' ('+count+' items)',()=>{
        trigger.focus({preventScroll:true});
        replace(result,source);
        imported=source;
        controls();
        status.textContent=local?'CSV loaded for this tab.':'Published copy loaded.';
      });
      status.append(apply);
    } catch(error) {
      if(job!==active) return;
      if(live) {
        const why=job.signal.aborted?'Google timed out.':error instanceof PackingAccessError?
          error.message:'Couldn’t reach Google Sheets. Try connecting again.';
        status.textContent=why+' List unchanged.';
      } else status.textContent=local?
        'List unchanged. Choose the complete CSV for this trip and check its title and columns.':
        'Couldn’t reach the published list. Your list is unchanged.';
    } finally {
      clearTimeout(timer);
      if(job===active) stop();
    }
  }
  function open() {
    google.reconcile();
    if(google.enabled && active) return;
    if(!panel.hidden && !google.enabled) return reset(true);
    trigger.setAttribute('aria-expanded','true');
    show(panel,true);
    controls();
    if(google.enabled) direct(false);
    else if(imported) {
      status.textContent='Showing '+imported+' in this tab. ';
      status.append(button('text-link','Return to published list',check));
    } else check();
  }
  function direct(select) {
    run('Google Sheets',(signal,reading)=>google.read(signal,select,reading));
  }
  function check() {
    run('',async signal=>{
      const next=await latest(signal);
      if(next?.sheet!==pack.sheet || next.href!==pack.href || !next.groups?.length ||
         !next.groups.every(g=>g.items.every(i=>i.heading&&i.key))) throw Error();
      return next;
    });
  }
  function load(files) {
    run('CSV',async ()=>{
      const [file]=files;
      if(files.length!==1 || file.size>1024*1024 || !/\.csv$/i.test(file.name)) throw Error();
      const csv=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
      return {...pack,groups:await sheetGroups(pack,sheetRows(csv))};
    });
  }
  picker.addEventListener('change',()=>{
    if(picker.files.length) load([...picker.files]);
    picker.value='';
  });
  panel.addEventListener('dragover',e=>e.preventDefault());
  panel.addEventListener('drop',e=>{e.preventDefault();load([...e.dataTransfer.files])});
  window.addEventListener('pagehide',()=>reset());
  return {trigger,panel,reset};
}

// The sealed workbook snapshot supplies labels and initial checks. Browser changes
// are private to an opaque per-item key. No name, item or sheet URL is stored.
function packingList(data,dismiss,latestPacking) {
  const pack = {...data.packing}; // Last authenticated release, separate from temporary imports.
  const progress = attr(el('span','pack-total'),{'aria-live':'polite'});
  const note = el('p','pack-note');
  const checksNote='Checks stay in this browser.';
  let storage=true;
  note.textContent=checksNote;
  function unavailable() {
    storage=false;
    note.textContent = 'Storage unavailable. Checks last until you leave this page. Use the workbook to save them.';
  }
  const filter = attr(el('select','pack-filter'),
    {'aria-label':'Show packing list for'});
  const grid=el('div','pack-grid');
  let savedItems=new Map(), groups=[];
  function renderGroup(group,next) {
    const count=el('span','pack-count');
    const checks=[];
    const sections=[];
    for (const item of group.items) {
      const category=item.heading;
      if (sections.at(-1)?.[0]!==category) sections.push([category,el('ul')]);
      const input=attr(el('input'),{type:'checkbox',
        'aria-label':[group.name,category,item.label].join(' · ')});
      const key = 'travel.pack.v1.'+item.key;
      input.checked=item.checked;
      const existing=savedItems.get(key);
      if(existing && existing.input.checked!==existing.item.checked) input.checked=existing.input.checked;
      next.set(key,{input,item});
      try {
        const saved=localStorage.getItem(key);
        if (saved!==null) {
          const baseline=item.checked?'1':'0';
          if (saved===baseline+'1' || saved===baseline+'0') input.checked=saved[1]==='1';
          // Reading an older baseline must not erase another tab’s override.
        }
      } catch { unavailable() }
      checks.push(input);
      input.addEventListener('change',()=>{
        try {
          if (input.checked===item.checked) localStorage.removeItem(key);
          else localStorage.setItem(key,item.checked?'10':'01');
        } catch { unavailable() }
        update();
      });
      const amount=item.quantity ? el('em','pack-quantity',' · '+item.quantity) : null;
      sections.at(-1)[1].append(el('li','',el('label','',input,el('span','pack-mark'),
        el('span','pack-name',item.display,amount))));
    }
    const content=Array.from(sections,([category,list])=>
      el('section','pack-category',el('h5','',category),list));
    const box=el('section','pack-group',
      el('h4','',group.name,count),
      content,show(el('p','pack-empty','No items yet'),!checks.length));
    return {box,count,checks};
  }
  function replace(next,source) {
    const current=data.packing;
    const selected=current.groups[filter.value]?.name;
    const {title,groups:people}=next;
    const items=new Map();
    const boxes=people.map(g=>renderGroup(g,items));
    const index=people.findIndex(g=>g.name===selected);
    filter.replaceChildren(new Option('Everyone','all'),...people.map((g,i)=>new Option(g.name,String(i))));
    filter.value=index<0?'all':String(index);
    grid.replaceChildren(...boxes.map(g=>g.box));
    groups=boxes;
    savedItems=items;
    data.packing=next;
    if(!source) Object.assign(pack,next);
    heading.querySelector('h3').textContent=title;
    if(storage) note.textContent=(source?source+' in this tab. ':'')+checksNote;
    advice.update();
    update();
  }
  function update() {
    let n=0, total=0;
    groups.forEach(({box,count,checks},i)=>{
      const active=filter.value==='all' || String(i)===filter.value;
      box.classList.toggle('pack-other',!active);
      const packed=checks.filter(c=>c.checked).length;
      count.textContent=packed+' / '+checks.length;
      if (active) { n+=packed; total+=checks.length }
    });
    progress.textContent=n+' of '+total+' packed';
  }
  function reloadChecks(only) {
    try {
      for (const [key,{input,item}] of savedItems) {
        if (only && key!==only) continue;
        const override=localStorage.getItem(key);
        input.checked=override===(item.checked?'10':'01') ? !item.checked : item.checked;
      }
      update();
    } catch { unavailable() }
  }
  window.addEventListener('storage',e=>{if(!e.key||savedItems.has(e.key)) reloadChecks(e.key)});
  window.addEventListener('pageshow',()=>reloadChecks());
  filter.addEventListener('change',update);
  // Render only first-party, locally generated QR modules. The quiet zone is four modules.
  const ns='http://www.w3.org/2000/svg';
  const size=pack.qr.length+8;
  const qr=attr(document.createElementNS(ns,'svg'),{viewBox:'4 4 '+(size-8)+' '+(size-8),
    role:'img','aria-label':'Scan to open this packing list','shape-rendering':'crispEdges'});
  const squares=[];
  pack.qr.forEach((row,y)=>[...row].forEach((bit,x)=>{
    if(bit==='1') squares.push('M'+(x+4)+' '+(y+4)+'h1v1h-1z');
  }));
  qr.append(attr(document.createElementNS(ns,'rect'),{width:size,height:size,fill:'white'}),
    attr(document.createElementNS(ns,'path'),{d:squares.join(''),fill:'currentColor'}));
  const heading=el('div','pack-head',
    el('div','pack-title',attr(el('h3','',pack.title),{id:'packing-heading'}),
      el('p','pack-dates',data.dates)),
    link(qr,pack.href,'pack-qr'),
    button('pack-print','Print all',()=>window.print()),
    button('pack-dismiss text-link','Close',dismiss));
  const excel=pack.sheet.split('/edit#')[0]+'/export?format=xlsx';
  const advice=packingDrawer(data);
  const sync=packingSync(pack,latestPacking,replace);
  const actions=el('div','pack-actions',filter,progress,note,sync.trigger,
    el('div','pack-links',advice.toggle,outbound('Workbook',pack.sheet),link('Excel ↓',excel)));
  replace(pack,'');
  const pane=el('section','pack-pane',heading,actions,sync.panel,advice.panel,grid,
    button('pack-close text-link','Close packing list ↑',dismiss));
  return {pane,resetPacking:()=>{sync.reset();advice.reset()}};
}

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

function guidePage(data,latestPacking) {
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
  const packing=link('Packing list',urlRoot.pathname+'packing');
  let packingStatus='closed', packingEntry=null;
  const overlay=dialogs(data,onPackingClose,latestPacking);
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
    ['packing',packing],
    ['print',button('','Print',()=>window.print())],
    ['maps',outbound('Google Maps',data.links.maps)],
    ['tripit',outbound('TripIt',data.links.tripit)],
    ['sheet',outbound('Google Sheet',data.links.sheet)],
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

})();
