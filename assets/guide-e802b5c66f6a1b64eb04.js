'use strict';
(()=>{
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
  const sheet=attr(link('Sheet row ↗',day.sheet),{'data-row':''});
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

function dialogs(data, onPackingClose) {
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
  const pack=packingList(data,()=>host.close());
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
    if (host.dataset.pane==='packing') onPackingClose();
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

// The sealed workbook snapshot supplies labels and initial checks. Browser changes
// are private to an opaque per-item key. No name, item or sheet URL is stored.
function packingList(data,dismiss) {
  const pack = data.packing;
  const progress = attr(el('span','pack-total'),{'aria-live':'polite'});
  const note = el('p','pack-note');
  note.textContent='Checks stay in this browser. Workbook changes sync hourly.';
  function unavailable() {
    note.textContent = 'Storage unavailable. Checks last until you leave this page. Use the workbook to save them.';
  }
  const filter = attr(el('select','pack-filter',new Option('Everyone','all')),
    {'aria-label':'Show packing list for'});
  const savedItems=new Map();
  const groups = pack.groups.map((group,index)=>{
    const shared=group.shared;
    if(!shared) filter.add(new Option(group.name,String(index)));
    const count=el('span','pack-count');
    const checks=[];
    const sections=new Map();
    for (const item of group.items) {
      const category=item.heading;
      if (!sections.has(category)) sections.set(category,el('ul'));
      const input=attr(el('input'),{type:'checkbox',
        'aria-label':[shared?'Everyone':group.name,category,item.label].join(' · ')});
      const key = 'travel.pack.v1.'+item.key;
      input.checked=item.checked;
      savedItems.set(key,{input,item});
      try {
        const saved=localStorage.getItem(key);
        if (saved!==null) {
          const baseline=item.checked?'1':'0';
          if (saved===baseline+'1' || saved===baseline+'0') input.checked=saved[1]==='1';
          else localStorage.removeItem(key);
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
      sections.get(category).append(el('li','',el('label','',input,el('span','pack-mark'),
        el('span','pack-name',item.display,amount))));
    }
    const content=Array.from(sections,([category,list])=>shared ? list :
      el('section','pack-category',el('h5','',category),list));
    const box=el('section',shared?'pack-shared':'pack-group',
      el('h4','',shared?pack.sharedHeading:group.name,shared?el('small','','Shared'):null,count),
      content,show(el('p','pack-empty','No items yet'),!checks.length));
    return {box,count,checks,shared};
  });
  function update() {
    let n=0, total=0;
    groups.forEach(({box,count,checks,shared},i)=>{
      const active=shared || filter.value==='all' || String(i)===filter.value;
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
  update();
  // Render only first-party, locally generated QR modules. The quiet zone is four modules.
  const ns='http://www.w3.org/2000/svg';
  const size=pack.qr.length+8;
  const qr=attr(document.createElementNS(ns,'svg'),{viewBox:'0 0 '+size+' '+size,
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
  const actions=el('div','pack-actions',filter,progress,note,
    el('div','pack-links',link('Workbook ↗',pack.sheet),link('Excel ↓',excel)));
  return el('section','pack-pane',heading,actions,
    el('div','pack-grid',groups.filter(g=>!g.shared).map(g=>g.box)),
    groups.filter(g=>g.shared).map(g=>g.box),
    button('pack-close text-link','Close packing list ↑',dismiss));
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
  const packing=link('Packing list',urlRoot.pathname+'packing');
  let packingStatus='closed', packingEntry=null;
  const overlay=dialogs(data,onPackingClose);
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
 async function readOverview(cache) {
   const response = await fetch(overview,{mode:'same-origin',redirect:'error',cache});
   if (!response.ok) throw Error();
   return JSON.parse((await response.text()).match(/<script id="sealed" type="application\/json">(.*?)<\/script>/)[1]);
 }
 const record=routeEntry ? await readOverview('no-cache') : JSON.parse(sealed);
 const {salt,iterations}=record;
 const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
 const stale=model=>model.kind==='guide' && !model.data.packing?.href?.endsWith('/packing');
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

})();
