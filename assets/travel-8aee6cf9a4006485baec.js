'use strict';
(()=>{
const packingReserved = ["extra", "extras", "shared accessories"];
const eventColumns = {"name": "Event", "status": "Status", "date": "Date", "start": "Start", "type": "Type", "kind": "Category", "endDate": "End date", "end": "End", "zone": "Time zone", "endZone": "End zone", "country": "Country", "region": "Region", "town": "City", "address": "Address", "lat": "Latitude", "lon": "Longitude", "description": "Description", "notes": "Notes", "url": "Link", "image": "Image", "source": "Source", "sourceId": "Source ID", "id": "Event ID", "sourceUrl": "Source link"};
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

// Local matrices keep printed links independent of network and sign-in state.
// Each print header leaves at least four blank modules around the symbol.
function qrLink(modules,href,cls,label) {
  const ns='http://www.w3.org/2000/svg';
  const size=modules.length+8;
  const qr=attr(document.createElementNS(ns,'svg'),{viewBox:'4 4 '+(size-8)+' '+(size-8),
    role:'img','aria-label':label,'shape-rendering':'crispEdges'});
  const squares=[];
  modules.forEach((row,y)=>[...row].forEach((bit,x)=>{
    if(bit==='1') squares.push('M'+(x+4)+' '+(y+4)+'h1v1h-1z');
  }));
  qr.append(attr(document.createElementNS(ns,'rect'),{width:size,height:size,fill:'white'}),
    attr(document.createElementNS(ns,'path'),{d:squares.join(''),fill:'currentColor'}));
  return link(qr,href,cls);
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
  if (url) {
    const media=new URL(url,location.href);
    if (media.origin===location.origin && /^[/]travel[/][a-z0-9-]+[/]images[/]/.test(media.pathname)) {
      image.crossOrigin='use-credentials';
      image.src=apiOrigin+media.pathname;
    } else image.src=url;
  }
  else show(image,false);
  return box;
}

function icon(kind) {
  const paths = {
    review:'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18ZM12 7v6m0 3v.3',
    bookbot:'M12 8.5C9.5 6.8 6 6.400 2.500 7v12.500c3.500-.6 7-.2 9.500 1.500 2.500-1.700 6-2.100 9.500-1.500V7C18 6.400 14.500 6.800 12 8.500zM12 8.500V4.500M12 3.200h.01M7.200 11.800v1.600M16.800 11.800v1.600M9.500 16c1.600 1 3.400 1 5 0',
    plan:'M4 5h16v16H4zM4 9.500h16M8 2.500v4M16 2.500v4M12 11.600l1.200 2.400 2.600.4-1.900 1.800.5 2.600-2.400-1.200-2.400 1.200.5-2.600-1.900-1.800 2.600-.4z',
    packing:'M9.500 6V2.500h5V6M7.500 6h9A1.500 1.500 0 0 1 18 7.500v11a1.500 1.500 0 0 1-1.500 1.500h-9A1.500 1.500 0 0 1 6 18.500v-11A1.500 1.500 0 0 1 7.500 6zM8.500 20v1.800M15.500 20v1.800M9 13l2.200 2.200L15.200 11',
    foldedMap:'M2 6 9 3l6 3 7-3v15l-7 3-6-3-7 3zM9 3v15M15 6v15',
    workbook:'M7 3h14v18H7v-4M7 3v4M2 7h11v10H2zM5.5 10l4 4m0-4-4 4M13 8h8M13 12h8M13 16h8M17 8v8',
    print:'M6 8V3h12v5M6 17H2V8h20v9h-4M6 14h12v7H6zM18 11h1',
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
// A single Web Mercator view for both street tiles and the offline schematic.
// Charts have their own projections. Never align them to a guessed extent.
function eventAtlas(points, onSelect, area, route=false, day=null) {
  const root=attr(el('div','event-atlas'),{role:'region','aria-label':'Map of places'});
  if(!points.length && !area) {
    root.append(el('p','atlas-empty','No mapped locations in this selection.'));
    return root;
  }
  const colors={Booked:'booked',Planned:'planned',Maybe:'maybe'};
  const legend=area ? el('span','atlas-area',area.label+' area · No event pins') :
    el('div','atlas-legend',Object.keys(colors).map(s=>
      el('span',colors[s],s)));
  const tiles=attr(el('div','atlas-tiles'),{'aria-hidden':'true'});
  const pins=el('div','atlas-pins');
  const ns='http://www.w3.org/2000/svg';
  const trace=(day ? day.lines.length : route && points.length>1) ? attr(document.createElementNS(ns,'svg'),
    {class:'atlas-trace','aria-hidden':'true'}) : null;
  const layer=el('div','atlas-layer',tiles,pins);
  const scale=el('span','atlas-scale');
  const view=attr(el('div','atlas-view',layer),{tabindex:0,role:'group',
    'aria-label':'Map, north up. Drag or use arrow keys to pan. Use plus and minus to zoom, Home to fit.'});
  const menu=attr(el('div','atlas-menu'),{role:'group',hidden:''});
  const mode=attr(el('span','atlas-mode'),{role:'status'});
  const retry=button('atlas-retry','Retry',()=>{
    failed=false;
    root.classList.remove('atlas-unavailable');
    view.focus({preventScroll:true});
    render();
  });
  const credit=link('© OpenStreetMap contributors','https://www.openstreetmap.org/copyright');
  credit.referrerPolicy='no-referrer';
  function control(label,text,action) {
    return attr(button('',text,action),{'aria-label':label,title:label});
  }
  const minus=control('Zoom out','−',()=>zoomBy(-1));
  const plus=control('Zoom in','+',()=>zoomBy(1));
  const fit=control(area?'Fit region':'Fit all places',area?'Fit region':'Fit all',()=>frame(locations));
  root.append(el('div','atlas-bar',legend,el('div','atlas-controls',minus,plus,fit)),
    el('div','atlas-frame',view,menu),
    el('div','atlas-foot',el('div','atlas-info',mode,retry,scale),credit));

  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  // Cut the world in the longest empty longitude interval, including across 180°.
  const project=phi=>clamp((1-Math.asinh(Math.tan(phi))/Math.PI)/2,0,1);
  const locations=(area?area.points:points).map(p=>{
    const phi=p.lat*Math.PI/180;
    return {p,phi,x:(p.lon+180)/360,y:project(phi)};
  });
  const xs=locations.map(v=>v.x).sort((a,b)=>a-b);
  let gap=1+xs[0]-xs.at(-1), start=xs[0];
  for(let i=1;i<xs.length;i++) {
    if(xs[i]-xs[i-1]>gap) { gap=xs[i]-xs[i-1]; start=xs[i] }
  }
  for(const v of locations) if(v.x<start) v.x++;
  // Follow the shorter spherical arc, then project it. A straight line in
  // Mercator follows a constant compass bearing instead. Cache the samples
  // across pan and zoom, keeping the original points for selection.
  const paths=[];
  if(day) {
    for(const line of day.lines) paths.push(line.map(([lat,lon])=>{
      const x=(lon+180)/360;
      return {x:x+Math.round(start-x),y:project(lat*Math.PI/180)};
    }));
  } else if(trace) {
    const seen=new Set();
    const cut=start-gap/2;
    for(let i=1;i<locations.length;i++) {
      const a=locations[i-1], b=locations[i];
      const key=[a,b].map(v=>v.x+','+v.y).sort().join('/');
      if(seen.has(key) || (a.x===b.x && a.y===b.y)) continue;
      seen.add(key); // Return flights retrace the same dashes.
      const end={...b,x:b.x+Math.round(a.x-b.x)};
      const arc=[a];
      // Spherical midpoint relative to the first longitude. Longitudes
      // stay unwrapped even when a flight crosses the international date line.
      function sample(u,v,depth) {
        const dx=v.x-u.x, dy=v.y-u.y;
        if(depth<11 && Math.max(Math.abs(dx),Math.abs(dy))>1/512) {
          const phi=u.phi, psi=v.phi, angle=dx*2*Math.PI;
          const x=Math.cos(phi)+Math.cos(psi)*Math.cos(angle);
          const y=Math.cos(psi)*Math.sin(angle), z=Math.sin(phi)+Math.sin(psi);
          const horizontal=Math.hypot(x,y);
          // Exactly antipodal endpoints admit many shortest paths.
          const latitude=Math.hypot(horizontal,z)<1e-12 ? 0 : Math.atan2(z,horizontal);
          const mid={phi:latitude,y:project(latitude),
            x:horizontal<1e-12 ? (u.x+v.x)/2 : u.x+Math.atan2(y,x)/(2*Math.PI)};
          sample(u,mid,depth+1);
          sample(mid,v,depth+1);
        } else arc.push(v);
      }
      sample(a,end,0);
      // A round-the-world itinerary may cross the map's empty seam.
      // Split there rather than connecting opposite edges of the map.
      if(end.x===b.x) paths.push(arc);
      else {
        const shift=b.x-end.x, edge=shift>0?cut:cut+1;
        const k=arc.findIndex(p=>shift>0?p.x<=edge:p.x>=edge);
        const u=arc[k-1],v=arc[k];
        const y=u.y+(v.y-u.y)*(edge-u.x)/(v.x-u.x);
        paths.push([...arc.slice(0,k),{x:edge,y}],
          [{x:edge+shift,y},...arc.slice(k).map(p=>({x:p.x+shift,y:p.y}))]);
      }
    }
  }
  const lines=paths.map(()=>document.createElementNS(ns,'polyline'));
  if(trace) trace.append(...lines);
  let width,height,cx,cy,zoom,trigger,failed=false,delay,expiry;
  const world=()=>256*2**zoom;
  function frame(list) {
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    function include(v) {
      left=Math.min(left,v.x); right=Math.max(right,v.x);
      top=Math.min(top,v.y); bottom=Math.max(bottom,v.y);
    }
    list.forEach(include);
    // Include arc crests in both initial framing and Fit all.
    if(list===locations) for(const path of paths) path.forEach(include);
    const dx=right-left,dy=bottom-top;
    cx=left+dx/2;
    cy=top+dy/2;
    // Leave a 22px radius plus 2px clearance at each edge. Labels can
    // move to the other side of the marker on smaller screens.
    const size=Math.min(Math.max(1,width-48)/(dx||1e-12),Math.max(1,height-48)/(dy||1e-12));
    const maxZoom=area?13:list===locations?16:19;
    zoom=clamp(Math.floor(Math.log2(size/256)),0,maxZoom);
    render();
  }
  function zoomBy(delta,x=width/2,y=height/2) {
    const size=world();
    zoom=clamp(zoom+delta,0,19);
    cx+=(x-width/2)*(1/size-1/world());
    cy+=(y-height/2)*(1/size-1/world());
    render();
  }
  function dismiss(restore=false) {
    if(!trigger) return;
    trigger.setAttribute('aria-expanded','false');
    menu.hidden=true;
    menu.replaceChildren();
    if(restore) trigger.focus({preventScroll:true});
    trigger=null;
  }
  function choose(items,pin) {
    if(trigger===pin) return dismiss(true);
    dismiss();
    trigger=pin;
    pin.setAttribute('aria-expanded','true');
    menu.setAttribute('aria-label',items.length+' nearby places');
    const close=control('Close nearby places','×',()=>dismiss(true));
    const closer=button('','Zoom here',()=>{
      view.focus({preventScroll:true});
      frame(items);
    });
    const choices=items.map(({p})=>button('atlas-choice '+colors[p.status],[
      el('b','',String(p.index)),el('span','',p.name),el('small','',p.status)
    ],()=>{ dismiss(true); onSelect(p.index) }));
    menu.replaceChildren(el('div','atlas-menu-head',el('strong','',items.length+' places'),closer,close),
      el('div','atlas-options',choices));
    menu.hidden=false;
    choices[0].focus({preventScroll:true});
  }
  // WebKit can move focus outside the menu on mouse-down, removing the
  // button before click. Keep focus inside and let click handle activation.
  menu.addEventListener('mousedown',e=>{
    if(e.button!==0) return;
    const control=e.target.closest('button');
    if(!control) return;
    e.preventDefault();
    control.focus({preventScroll:true});
  });
  menu.addEventListener('keydown',e=>{
    if(e.key==='Escape') { e.preventDefault(); e.stopPropagation(); dismiss(true); return }
    const choices=Array.from(menu.querySelectorAll('.atlas-choice'));
    const i=choices.indexOf(e.target);
    if(i<0 || !['ArrowUp','ArrowDown','Home','End'].includes(e.key)) return;
    e.preventDefault();
    const next=e.key==='Home'?0:e.key==='End'?choices.length-1:
      (i+(e.key==='ArrowUp'?-1:1)+choices.length)%choices.length;
    choices[next].focus();
  });
  menu.addEventListener('focusout',e=>{
    if(e.relatedTarget && !menu.contains(e.relatedTarget)) dismiss();
  });

  function drawPins(left,top) {
    // Merge again after each centroid shift so even a chain of overlaps has
    // one reachable button per group. Keep the original order in the picker.
    const groups=[];
    for(const loc of locations) {
      const x=loc.x*world()-left,y=loc.y*world()-top;
      if(x<0 || x>width || y<0 || y>height) continue;
      const g={x:clamp(x,22,width-22),y:clamp(y,22,height-22),items:[loc]};
      let i;
      while((i=groups.findIndex(b=>Math.abs(b.x-g.x)<46 && Math.abs(b.y-g.y)<46))>=0) {
        const [other]=groups.splice(i,1);
        const weight=other.items.length/(other.items.length+g.items.length);
        g.x+=(other.x-g.x)*weight;
        g.y+=(other.y-g.y)*weight;
        g.items.push(...other.items);
      }
      groups.push(g);
    }
    for(const g of groups) g.items.sort((a,b)=>a.p.index-b.p.index);
    groups.sort((a,b)=>a.items[0].p.index-b.items[0].p.index);
    const occupied=groups.map(({x,y})=>[x-22,y-22,x+22,y+22]);
    pins.replaceChildren(...groups.map(g=>{
      const {items,x,y}=g,p=items[0].p,n=items.length;
      const title=p.face?(n>1?'Open '+n+' photos taken here':'Open photo: '+p.name):n>1?n+' nearby places including '+p.name+'. Choose a place':p.index+'. '+p.name+' · '+p.status;
      const pin=control(title,p.face?el('span','atlas-face',p.face(),n>1?el('i','',String(n)):null):el('b','',n>1?'×'+n:String(p.index)),
        ()=>n>1&&!p.face?choose(items,pin):onSelect(p.index,items.map(i=>i.p.index)));
      pin.className='atlas-pin '+(n>1?'cluster':colors[p.status]);
      pin.dataset.indices=items.map(item=>item.p.index).join(',');
      if(n>1&&!p.face) pin.setAttribute('aria-expanded','false');
      pin.style.left=x+'px';
      pin.style.top=y+'px';
      g.label=el('span','atlas-name',p.name+(n>1?' +'+(n-1):''));
      pin.append(g.label);
      return pin;
    }));
    const widths=groups.map(g=>g.label.offsetWidth);
    groups.forEach(({label,x,y},i)=>{
      const w=widths[i],center=clamp(x-w/2,5,width-w-5);
      for(const [a,b] of [[center,y+22],[center,y-44],[x+23,y-11],[x-23-w,y-11]]) {
        if(a<4 || b<4 || a+w>width-4 || b+22>height-4 ||
          occupied.some(([l,t,r,d])=>a<r && a+w>l && b<d && b+22>t)) continue;
        label.style.left=(a-x+22)+'px';
        label.style.top=(b-y+22)+'px';
        label.style.visibility='visible';
        occupied.push([a-3,b-3,a+w+3,b+25]);
        break;
      }
    });
  }

  const visible=()=>root.isConnected && (route || day || !!root.closest('dialog[open]')) &&
    !root.closest('[hidden],[inert]') && view.clientWidth && view.clientHeight;
  function clearTiles() {
    clearTimeout(delay);
    clearTimeout(expiry);
    for(const img of Array.from(tiles.children)) {
      img.onload=img.onerror=null;
      img.removeAttribute('src');
      img.remove();
    }
  }
  function schematic() {
    clearTiles();
    failed=true;
    mode.textContent=area?'Street map unavailable':'Schematic · North up';
    if(area) requestAnimationFrame(()=>{
      if(failed && root.isConnected) root.classList.add('atlas-unavailable');
    });
    retry.hidden=false;
  }
  function streets(left,top) {
    if(!visible()) return;
    if(failed || !navigator.onLine) return schematic();
    const count=2**zoom;
    const needed=new Map();
    for(let j=Math.max(0,Math.floor(top/256));j<Math.min(count,Math.ceil((top+height)/256));j++) {
      for(let i=Math.floor(left/256);i<Math.ceil((left+width)/256);i++) {
        needed.set(zoom+'/'+i+'/'+j,{i,j});
      }
    }
    const existing=new Map();
    for(const img of Array.from(tiles.children)) {
      const key=img.dataset.tile;
      if(needed.has(key)) existing.set(key,img);
      else {
        img.onload=img.onerror=null;
        img.removeAttribute('src');
        img.remove();
      }
    }
    function loaded() {
      if(!visible() || !Array.from(tiles.children).every(img=>img.complete && img.naturalWidth)) return;
      clearTimeout(expiry);
      mode.textContent='North up';
    }
    expiry=setTimeout(schematic,10000);
    for(const [key,{i,j}] of needed) {
      let img=existing.get(key);
      if(!img) {
        img=el('img');
        img.alt='';
        img.referrerPolicy='origin';
        img.dataset.tile=key;
        img.src='https://tile.openstreetmap.org/'+zoom+'/'+((i%count+count)%count)+'/'+j+'.png';
        tiles.append(img);
      }
      img.onload=loaded;
      img.onerror=schematic;
      img.style.left=(256*i-left)+'px';
      img.style.top=(256*j-top)+'px';
    }
    if(Array.from(tiles.children).some(img=>img.complete && !img.naturalWidth)) return schematic();
    loaded();
  }
  function render() {
    if(!visible()) return;
    dismiss();
    clearTimeout(delay);
    clearTimeout(expiry);
    cy=clamp(cy,0,1);
    const left=Math.round(cx*world()-width/2),top=Math.round(cy*world()-height/2);
    layer.style.transform='';
    layer.style.transformOrigin='';
    minus.disabled=zoom===0;
    plus.disabled=zoom===19;
    const meters=40075016.69/world()/Math.cosh(Math.PI*(1-2*cy));
    const unit=10**Math.floor(Math.log10(72*meters));
    const distance=[5,2,1].find(n=>unit*n<=72*meters)*unit;
    scale.style.width=distance/meters+'px';
    scale.textContent=distance>=1000?distance/1000+' km':Number(distance.toPrecision(2))+' m';
    pins.style.backgroundPosition=(-left%64)+'px '+(-top%64)+'px';
    if(!area) drawPins(left,top);
    if(trace) {
      const size=world();
      paths.forEach((path,i)=>lines[i].setAttribute('points',
        path.map(v=>[v.x*size-left,v.y*size-top].join(',')).join(' ')));
      pins.prepend(trace);
    }
    if(failed || !navigator.onLine) return schematic();
    mode.textContent='Loading streets…';
    retry.hidden=true;
    // Drop stale geography immediately. Wait for rapid zoom/resize to settle.
    for(const img of tiles.children) img.onload=img.onerror=null;
    tiles.style.visibility='hidden';
    delay=setTimeout(()=>{
      streets(left,top);
      tiles.style.visibility='';
    },100);
  }
  view.addEventListener('keydown',e=>{
    const arrows={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(Object.hasOwn(arrows,e.key)) {
      e.preventDefault();
      view.focus({preventScroll:true});
      const [dx,dy]=arrows[e.key];
      cx+=dx*width*.25/world();
      cy+=dy*height*.25/world();
      render();
    } else if(['+','=','-','Home'].includes(e.key)) {
      e.preventDefault();
      view.focus({preventScroll:true});
      if(e.key==='Home') frame(locations);
      else zoomBy(e.key==='-'?-1:1);
    }
  });
  view.addEventListener('wheel',e=>{
    if(!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const box=view.getBoundingClientRect();
    zoomBy(e.deltaY<0?1:-1,e.clientX-box.left,e.clientY-box.top);
  },{passive:false});
  view.addEventListener('dblclick',e=>{
    if(e.target.closest('button')) return;
    const box=view.getBoundingClientRect();
    zoomBy(1,e.clientX-box.left,e.clientY-box.top);
  });

  // During a gesture, move the existing image. Fetch only the final viewport.
  const pointers=new Map();
  let gesture;
  function position() {
    const [a,b=a]=pointers.values();
    const box=view.getBoundingClientRect();
    return {x:(a.x+b.x)/2-box.left,y:(a.y+b.y)/2-box.top,
      span:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  }
  view.addEventListener('pointerdown',e=>{
    if(e.button!==0 || pointers.size===2) return;
    if(!trigger?.contains(e.target)) dismiss();
    pointers.set(e.pointerId,e);
    e.target.setPointerCapture(e.pointerId);
    gesture=position();
    layer.style.transformOrigin=gesture.x+'px '+gesture.y+'px';
  });
  view.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId,e);
    const {x,y,span}=position(),dx=x-gesture.x,dy=y-gesture.y;
    if(!gesture.moved && pointers.size===1 && Math.hypot(dx,dy)<5) return;
    gesture.moved=true;
    const ratio=clamp(span/gesture.span,.25,4);
    layer.style.transform='translate('+dx+'px,'+dy+'px) scale('+ratio+')';
  });
  view.addEventListener('pointerup',e=>{
    if(!pointers.has(e.pointerId)) return;
    const {x,y,span}=position();
    pointers.clear();
    if(!gesture.moved) return;
    const before=world();
    zoom=clamp(zoom+Math.round(Math.log2(span/gesture.span)),0,19);
    cx+=(gesture.x-width/2)/before-(x-width/2)/world();
    cy+=(gesture.y-height/2)/before-(y-height/2)/world();
    render();
  });
  view.addEventListener('pointercancel',()=>{ pointers.clear(); layer.style.transform='' });
  const resize=new ResizeObserver(()=>{
    if(!visible()) {
      pointers.clear();
      clearTiles();
      if(!root.isConnected) resize.disconnect();
      return;
    }
    width=view.clientWidth;
    height=view.clientHeight;
    frame(locations);
  });
  resize.observe(view);
  return root;
}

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
    const stored=external.get(e.id);
    const original=stored&&{...stored,...source.bookingBaseline?.[e.id]};
    if(original || e.source==='TripIt') {
      if(original && Object.hasOwn(source.bookingBaseline||{},e.id))Object.assign(e,source.bookingBaseline[e.id]);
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
  return withBooking(attr(el('span','event-brief',eventBadge(e.status),' ',el('span','brief-label',label),
    paper!==label?el('span','print-label',paper):null),
    {'data-event':e.id}));
}
function eventDetail(e,iso,tag='li') {
  const ending=e.end && (e.date===iso || e.endDate===iso);
  const time=ending?[e.endDate && e.endDate!==iso?formatDay(e.endDate):'',e.end,e.endZone!==e.zone?e.endZone:''].filter(Boolean).join(' · '):'';
  const notes=[saidOnce(e.name,e.description||''),e.notes].filter(Boolean);
  return withBooking(attr(el(tag,'event-detail',
    el('div','event-when',eventBadge(e.status),field('span','',[iso===e.date?e.start:'',iso!==e.date && time?'Arrive '+time:time].filter(Boolean).join(' – '))),
    el('strong','',e.name),notes.map(line=>el('p','',line)),bookingSources(e.links?.map(l=>l.text==='Google Maps'?{...l,text:'Map'}:l))),
    {'data-event':e.id,'data-on':iso}));
}

function agendaView(source,rows) {
  const calendar=source.days.map(d=>d.date);
  const published=new Map(source.agenda.map(e=>[e.id,e]));
  const places=rows.map((e,i)=>{
    const pin=source.bookingPlaces?.[e.id];
    if(pin)e={...e,lat:pin.lat,lon:pin.lon};
    const dates=calendar.filter(d=>e.roundTripAirport?(d===e.date||d===e.endDate):e.date && d>=e.date && d<=(e.endDate||e.date));
    const urls=new Map();
    function add(text,url) { if(url && !urls.has(url)) urls.set(url,{text,url}) }
    const refs=source.eventLinks[e.id]||[];
    add(refs.find(r=>r.url===e.url)?.text||'Details',e.url);
    for(const ref of refs) if(ref.url!==published.get(e.id)?.url) add(ref.text,ref.url);
    add('Image',e.image);
    add(e.source,e.sourceUrl);
    agendaPlace(e,urls,pin);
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
    const planned=places.filter(e=>e.status!=='Maybe'&&e.dates.includes(date)).map(e=>
      e.roundTripAirport?{...e,name:e.operator+' · '+(date===e.date?'from ':'to ')+e.roundTripAirport}:e);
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
    const focus=places.find(e=>e.date===date&&!e.bookbotOnly);
    const sheet=source.links.sheet && source.links.sheet+(focus?'&range=A'+focus.row:'');
    const stay={name:[],dates:'',lines:nights.map(detail),links:nights.flatMap(e=>e.links)};
    return {...day,summary:[],groups:source.archiveRoot?groups.filter(g=>g.items.length):groups,events:transport.map(detail),travel:transport,nights,stay,sheet,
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
        rows=>agendaView(source,bookingSchedule(source,itineraryRows(rows,source))));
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
  listenInGuide(window,'pagehide',()=>{cancel();show(panel,false)});
  return {trigger,panel};
}

function quickList(group) {
  if (group.quick.length) return group.quick;
  if (!group.items.length) return [['None planned']];
  return group.items.map(item=>item.body);
}

function figure(chart) {
  const stops = chart.stops.map((s,i)=>el('li','',s.name));
  const frame=el('figure','journey-frame',drawChart(chart),
    el('figcaption','chart-legend',el('strong','',chart.title),
      field('span','',chart.description),field('ol','',stops)));
  return attr(frame,{'data-chart-ratio':chart.extent[0]/chart.extent[1]});
}

function noticeList(lines, cls) {
  return collection('section',cls,lines,r=>el('p','',rich(r)));
}

function hero(data) {
  const pack=data.packing;
  const tripQr=pack?.tripQr ? qrLink(pack.tripQr,new URL('.',pack.href).href,
    'trip-qr','Scan to open this trip') : null;
  const split = Math.max(0,data.title.lastIndexOf(' ')+1);
  const home=link([attr(el('span','','← '),{'aria-hidden':'true'}),data.archiveRoot?(data.previous?'Past trips':'Upcoming trips'):'Home'],data.archiveRoot&&data.previous?'/travel/past/':'/travel/','travel-home');
  return attr(el('header','hero',tripsButton(home),picture(data.photo,data.alt,'cover',true),
    el('h1','',data.title.slice(0,split),el('i','',data.title.slice(split))),
    el('span','rule'),el('div','hero-facts',field('p','dates',data.dates),field('p','party',tripPlaces(data))),
    field('div','stage',data.status),tripQr),{id:'top',tabindex:-1});
}

// Explicit pairs keep a map and its key together at a print page break.
// On screen the rows are transparent to the responsive grid.
function routeCharts(charts) {
  const rows=[];
  for (let i=0;i<charts.length;) {
    const count=i===0 && charts.length%2 ? 1 : 2;
    rows.push(collection('div','chart-row',charts.slice(i,i+count),figure));
    i+=count;
  }
  return show(el('div','charts',rows),rows.length);
}

function journey(data,openDay,wasOpen) {
  const charts=data.charts;
  // Local wall times can run backwards across the date line. Follow the
  // verified agenda order, retaining the same date and status filters.
  const byId=data.archiveRoot && !charts.length && data.agenda ?
    new Map(data.places.map(p=>[p.id,p])) : null;
  const mapped=byId ? data.agenda.map(e=>byId.get(e.id)).filter(p=>
    p && p.status!=='Maybe' && p.dates.length && hasPoint(p)).map((p,i)=>({
      index:i+1,name:p.name,lat:p.lat,lon:p.lon,status:p.status,date:p.dates[0]
    })) : null;
  const available=Boolean(data.intro || charts.length || data.routeCaption.length || mapped?.length);
  if(mapped && !mapped.length) {
    const root=el('section','journey',el('h2','',data.routeName || 'The journey'),
      field('p','journey-copy',data.intro),collection('div','journey-foot',data.routeCaption,t=>el('p','',t)));
    return {root,available};
  }
  const diagram=mapped?el('div','journey-map'):routeCharts(charts);
  const hint=el('span','journey-hint');
  const toggle=attr(button('journey-switch',[
    el('span','',data.routeName || 'The journey'),hint,el('span','chevron')
  ],()=>expand(panel.hidden)),{id:'journey-switch','aria-controls':'journey-content'});
  const end=crossButton('', 'Close route',()=>{
    expand(false);
    toggle.focus({preventScroll:true});
    toggle.scrollIntoView({block:'start'});
  });
  const panel=attr(el('div','route-body',field('p','journey-copy',data.intro),
    diagram,
    el('div','journey-foot',collection('div','',data.routeCaption,t=>el('p','',t)),end)
  ),{id:'journey-content','aria-labelledby':'journey-switch'});
  function expand(open) {
    if(mapped) {
      diagram.replaceChildren();
      if(open) diagram.append(eventAtlas(mapped,i=>openDay(mapped[i-1].date),null,true),
        el('p','journey-key','Mapped stops in itinerary order · Select a pin to open its day.'));
    }
    show(panel,open);
    toggle.setAttribute('aria-expanded',String(open));
    hint.textContent=open?'Hide route':'Show route';
  }
  const root=el('section','journey',el('h2','',toggle,
    el('span','print-heading',data.routeName || 'The journey')),panel);
  expand(wasOpen ?? (!charts.length && !mapped));
  return {root,available,get open(){return !panel.hidden}};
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
    attr(el('span','day-mark',...[['week',{weekday:'short'}],['number',{day:'numeric'}],['month',{month:'long'}]].map(([part,form])=>
      el('span','day-'+part,new Date(day.date+'T12:00:00').toLocaleDateString('en-US',form)))),{'aria-hidden':'true'}),
    el('span','headline',day.title),el('span','chevron')
  ],open),{id:'open-'+day.date,'aria-controls':'detail-'+day.date,'aria-expanded':'false'});
  const tools=el('span','day-tools', (account.manager&&!privateTripPage(location)?['Copy','Share']:['Copy']).map(name=>{
    const desc=(name==='Share'?'Share trip by email from':'Copy')+' '+label;
    return attr(button('icon-button',icon(name.toLowerCase()),()=>send(name.toLowerCase())),
      {title:desc,'aria-label':desc});
  }));
  const quick=el('dl','quick',day.groups.map(group=>{
    const dd=el('dd');
    if(day.agenda && group.items.length) {
      dd.append(...group.items.map(it=>eventBrief(it.event,day.date)));
    } else quickList(group).forEach((parts,i)=>{
      if (i) dd.append(attr(el('span','sep',' · '),{'aria-hidden':'true'}));
      dd.append(...rich(parts));
    });
    return el('div','quick-line',el('dt','',group.label),dd);
  }));
  if(day.agenda) {
    if(!day.agenda.length && day.stayLabel)
      quick.append(el('div','quick-line',el('dt','','Stay'),el('dd','',day.stayLabel)));
    for(const [label,events] of [['Stay',day.nights],['Travel',day.travel]]) if(events.length) {
      quick.prepend(el('div','quick-line commitments',el('dt','',label),
        el('dd','',events.map(e=>eventBrief(e,day.date)))));
    }
  }
  const close=attr(crossButton('fold','Close '+label,()=>select(null)),{'data-fold':''});
  const stay=day.stay;
  const stayCard=day.agenda?show(el('section','night',el('h3','','Stay'),
    day.nights.map(e=>eventDetail(e,day.date,'div'))),day.nights.length):show(el('section','night',
    el('div','tag',['Overnight',stay.dates].filter(Boolean).join(' · ')),
    field('h4','',rich(stay.name)),stack(stay.lines),sources(stay.links)),
    stay.name.length || stay.dates || stay.lines.length || stay.links.length);
  const panel=attr(el('div','panel',
    el('figure','wide',picture(day.photo,day.alt,'scene'),
      el('figcaption','',el('div','eyebrow',day.caption || label),el('h2','',day.title),
        field('p','',rich(day.summary)))),
    day.agenda?show(el('section','notes',el('h3','','Travel'),
      day.travel.map(e=>eventDetail(e,day.date,'div'))),day.travel.length):section('Travel',stack(day.events),'notes'),dayWarnings(day),
    el('div','columns',day.groups.map(group=>el('section','listcol',
      el('h3','',group.label),
      collection('ul','',group.items,item=>item.event?eventDetail(item.event,day.date):el('li','',rich(item.body))),
      show(el('p','empty','None planned'),!group.items.length)))),
    stayCard,actions,close
  ),{id:'detail-'+day.date,role:'region','aria-labelledby':fold.id});
  const printed=el('span','print-heading',[...new Set([label,day.title,...day.markers.map(m=>m.text)])].filter(Boolean).join(' · '));
  const root=attr(el('article','entry',el('h2','',fold,printed,markers),tools,quick,panel),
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

function dayActions(day, pins, openMap, openStays) {
  if(day.agenda) {
    return el('div','day-actions',attr(outbound('Sheet row',day.sheet),{'data-row':''}),
      tripWindow()?null:el('span','explore-label','What else?'),
      tripWindow()?null:button('text-link day-map','Map & places',openMap),
      button('text-link day-stays','Stays & meals',openStays),sources(day.resources));
  }
  const map=show(button('text-link','Map this day',openMap),pins.length);
  const sheet=attr(outbound('Sheet row',day.sheet),{'data-row':''});
  return show(el('div','day-actions',sheet,map,sources(day.resources)),
    pins.length || day.sheet || day.resources.length);
}

function tripCard(c) {
      const url = c.href || '/travel/'+c.id+'/';
      const image=c.photo && !c.photo.startsWith('data:') ? url+c.photo : c.photo;
      return link([picture(image,c.alt,'card-photo'),el('div','trip-info',
        el('h3','',c.name),el('div','trip-meta',c.when),el('p','trip-desc',c.description)),
        attr(el('span','trip-arrow','→'),{'aria-hidden':'true'})],url,'trip-card');
}

function indexPage(cards) {
  const cover=el('header','hero index-hero',el('div','eyebrow','Kibera Family'),
    el('h1','',el('i','','Travel')),el('span','rule'),el('p','','Trip guides and itineraries'));
  const main=el('main','catalog');
  for (const [status,title] of [['booked','Booked'],['researching','Researching']]) {
    const group=cards.filter(c=>c.status===status);
    const list=collection('div','cards',group,tripCard);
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
    return withBooking(entry);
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
  const close=crossButton('','Close',()=>host.close());
  let opener;
  const directory=data.agenda?eventDirectory(data,true):legacyDirectory(data);
  const dining=data.agenda?eventDirectory(data,false):null;
  const map=directory.pane;
  const stay=dining?.pane || el('section','stay-pane',
    section('Stays',collection('div','facts',data.lodging,article)),
    section('Meals',collection('div','facts',data.meals,article)));
  const {pane:pack,resetPacking}=data.packing?packingList(data,()=>host.close(),latestPacking):{pane:el('section'),resetPacking(){}};
  const host=attr(el('dialog','',el('div','dialog-head',title,close),map,stay,pack),
    {'aria-labelledby':title.id});
  onGuideDispose(()=>{
    dismiss();
    host.remove();
    resetPacking();
    directory.clear?.();
    dining?.clear();
  });
  host.addEventListener('close',()=>{
    if (host.open || !host.isConnected) return;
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
    if(kind!=='packing'&&tripWindow())return openPlan(kind,source);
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

function googleRows(sheet,minRows=3) {
  if(!Array.isArray(sheet.data) || sheet.data.length!==1) throw Error();
  const grid=googleRecord(sheet.data[0],'startRow','startColumn','rowData');
  const {startRow=0,startColumn=0,rowData}=grid;
  if(startRow!==0 || startColumn!==0 || !Array.isArray(rowData) ||
     rowData.length<minRows || rowData.length>2000) throw Error();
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
  const key='travel.packing.useGoogle.'+account.storage;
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
  listenInGuide(window,'storage',e=>{ if(!e.key || e.key===key) reconcile() });
  listenInGuide(window,'pageshow',reconcile);
  listenInGuide(window,'pagehide',()=>{grant=null});
  async function read(signal,select,reading,parseEvents=null) {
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
      if(raw.length>(parseEvents?8:1)*1024*1024) throw Error();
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
      const rows=googleRows(googleTab(body,id,sheetId,title),parseEvents?2:3);
      if(parseEvents) {
        const result=parseEvents(rows);
        current();
        if(!enabled && select) remember(true);
        return result;
      }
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
      if(parseEvents) throw new PackingAccessError('Couldn’t verify this itinerary tab. Check its headings and values.');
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
  const notice=el('span','','Google asks to read all your spreadsheets. This refresh reads only this trip’s packing tab.');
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
  listenInGuide(window,'pagehide',()=>reset());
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
      const key = 'travel.pack.v2.'+account.storage+'.'+item.key;
      input.checked=item.checked;
      const existing=savedItems.get(key);
      if(existing && existing.input.checked!==existing.item.checked) input.checked=existing.input.checked;
      next.set(key,{input,item});
      try {
        // The old live import could already have the same item under a revised label.
        // Prefer that explicit choice once, then use the stable key across refreshes.
        const prior=data.packingPrevious?.[item.key];
        if(prior) {
          const earlier='travel.pack.v2.'+account.storage+'.'+prior;
          const choice=localStorage.getItem(earlier);
          if(choice===(item.checked?'10':'01')) {
            localStorage.setItem(key,choice);
            localStorage.removeItem(earlier);
          }
        }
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
  listenInGuide(window,'storage',e=>{if(!e.key||savedItems.has(e.key)) reloadChecks(e.key)});
  listenInGuide(window,'pageshow',()=>reloadChecks());
  filter.addEventListener('change',update);
  const heading=el('div','pack-head',
    el('div','pack-title',attr(el('h3','',pack.title),{id:'packing-heading'}),
      el('p','pack-dates',data.dates)),
    qrLink(pack.qr,pack.href,'pack-qr','Scan to open this packing list'),
    button('pack-print','Print all',()=>window.print()),
    crossButton('pack-dismiss','Close packing list',dismiss));
  const excel=pack.sheet.split('/edit#')[0]+'/export?format=xlsx';
  const advice=packingDrawer(data);
  const sync=pack.sheet?packingSync(pack,latestPacking,replace):{trigger:null,panel:null,reset(){}};
  const actions=el('div','pack-actions',filter,progress,note,sync.trigger,
    el('div','pack-links',advice.toggle,outbound('Workbook',pack.sheet),pack.sheet?link('Excel ↓',excel):null));
  replace(pack,'');
  const pane=el('section','pack-pane',heading,actions,sync.panel,advice.panel,grid,
    crossButton('pack-close','Close packing list',dismiss));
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

function guidePage(source,latestPacking) {
  const data=source.agenda?{...source,...agendaView(source,source.agenda)}:source;
  document.title=data.browserTitle;
  const days=data.days;
  activeReview={source,data,review:[]};
  const urlRoot=new URL(data.archiveRoot || '/travel/'+location.pathname.split('/')[2]+'/',location.origin);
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
  const packing=link([icon('packing'),'Packing'],urlRoot.pathname+'packing');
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
      kind=>kind==='share'?inviteForDay(address(i)):copyDay(d,address(i),notify),select,actions);
    if(d.agenda&&tripWindow())show(row.root.querySelector('.day-markers'),true).append(button('day-marker day-map',[icon('plan'),planOn()?'Plan this day':'Map & places'],e=>overlay.open('map',e.currentTarget,pins)));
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
    rows.forEach((row,i)=>{row.root.classList.toggle('current',current===i);row.root.classList.toggle('gone-by',i<current)});
  }
  setToday();
  listenInGuide(window,'pageshow',setToday);
  everyInGuide(()=>{ if (!document.hidden) setToday(); },60000);
  listenInGuide(document,'visibilitychange',()=>{if(!document.hidden)setToday();});
  const refresh=data.agenda && !data.bookingUnavailable && data.links.sheet?itineraryRefresh(source,updateAgenda):null;
  function tool(node,label) {
    return attr(node,{title:label,'aria-label':label});
  }
  function actions(items) {
    return items.map(([key,node])=>attr(node,{'data-action':key}));
  }
  const tripTools=attr(el('div','trip-tools',actions([
    ['tripit',outbound('TripIt',data.links.tripit)],
    ...(data.links.maps?[['maps',tool(link(icon('foldedMap'),data.links.maps),'Google Maps')]]:[]),
    ['sheet',tool(link(icon('workbook'),data.links.sheet),'Google Sheet')],
    ['print',tool(button('',icon('print'),()=>window.print()),'Print')],
    ...(refresh?[['refresh',refresh.trigger]]:[])
  ])),{role:'group','aria-label':'Trip tools'});
  const strip=show(el('div','tab-strip',tabs[0],today,tabs.slice(1)),days.length);
  const toolbar=attr(el('div','toolbar',actions([
    ['map',show(button('',[icon('plan'),'Plan'],e=>overlay.open('map',e.currentTarget)),data.places.length)],
    ['stays',show(button('','Stays & Meals',e=>overlay.open('stays',e.currentTarget)),data.lodging.length||data.meals.length)],
    ...(data.packing?[['packing',packing]]:[])
  ])),{role:'group','aria-label':'Guide sections'});
  const nav=attr(el('nav','filters',toolbar,strip,el('div','trip-actions',show(data.dates?peek('count-when',button('count-open',count,()=>{}),el('span','',data.dates)):count,days.length),tripTools)),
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
    updateTripReviews(source,data);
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
  const packingKey='travel:packing:'+account.storage+':'+urlRoot.pathname;
  listenInGuide(window,'pagehide',()=>{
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
    const isDialog=['map','stays'].includes(key)||(key==='packing'&&data.packing);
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
  listenInGuide(window,'popstate',restore);
  listenInGuide(window,'hashchange',restore);
  listenInGuide(document,'click',event=>{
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

// The access service decides who can view each model. A URL carries no grant.
const apiOrigin=document.querySelector('meta[name="travel-api"]')?.content||location.origin;
const homeTitle=document.title;
// Public guide slugs never contain the trip number or visitor name.
const namedArchives=new Set(["mill-valley-2026", "mill-valley-2027", "matterhorn-2026", "france-norway-2026", "mill-valley-april-2026", "tomales-bay-2026", "andorra-2026", "mill-valley-january-2026", "maasai-mara-okavango-2025", "tanque-verde-2025", "amsterdam-2025", "mill-valley-2025", "coronallacs-2025", "birmingham-2025", "scotland-england-2025", "paris-provence-2025", "moustiers-sainte-marie-2025", "lobhornhutte-2025", "paris-2025", "corsica-2025", "pyrenees-2025", "toronto-2025", "tozeur-2025", "alpe-dhuez-2025", "columbia-2025", "saint-tropez-2024", "toronto-october-2024", "provence-2024", "toronto-september-2024", "olema-house-2024", "lola-super-visit-2024", "half-moon-bay-2024", "detroit-2024", "provence-april-2024", "niseko-2024", "whistler-2024", "jotunheimen-2024", "adriatic-2024", "golden-gate-seaplane-2023", "los-olivos-2023", "toronto-september-2023", "paris-november-2023", "lola-super-visit-october-2023", "lola-super-visit-may-2023", "lola-super-visit-january-2023", "kansas-city-may-2023", "big-sur-february-2023", "julian-alps-2023", "hope-valley-june-2023", "omaha-april-2023", "mill-valley-2021", "mill-valley-july-2015", "los-angeles-december-2002", "paris-february-2003", "cambridge-june-2003", "toronto-july-2003", "hong-kong-september-2003", "boston-october-2003", "london-november-2003", "cornwall-november-2003", "toronto-december-2003", "new-york-march-2004", "rochester-may-2004", "sydney-june-2004", "toronto-june-2004", "albany-september-2004", "kilimanjaro-december-2004", "bengaluru-february-2005", "new-york-may-2005", "toronto-may-2005", "toronto-june-2005", "petoskey-august-2005", "london-august-2005", "nairobi-december-2005", "bengaluru-march-2006", "bengaluru-april-2006", "bengaluru-june-2006", "montreal-june-2006", "bengaluru-july-2006", "london-september-2006", "singapore-bangalore-october-2006", "buenos-aires-november-2006", "bengaluru-november-2006", "seattle-december-2006", "singapore-bangalore-january-2007", "kauai-march-2007", "toronto-march-2007", "singapore-bangalore-april-2007", "new-york-april-2007", "morocco-may-2007", "paris-july-2007", "singapore-bangalore-july-2007", "belize-city-august-2007", "singapore-bangalore-september-2007", "hong-kong-bangalore-october-2007", "toronto-november-2007", "toronto-december-2007", "rome-december-2007", "bengaluru-january-2008", "boulder-february-2008", "singapore-bangalore-march-2008", "santa-barbara-march-2008", "stowe-march-2008", "maui-april-2008", "new-york-april-2008", "lisbon-porto-may-2008", "cambridge-june-2008", "new-york-july-2008", "bengaluru-august-2008", "munich-september-2008", "santa-barbara-october-2008", "french-polynesia-october-2008", "cambridge-november-2008", "asheville-november-2008", "toronto-november-2008", "nairobi-december-2008", "andros-february-2009", "asheville-march-2009", "san-miguel-de-allende-march-2009", "new-york-april-2009", "sydney-may-2009", "toronto-june-2009", "paris-prague-july-2009", "asheville-august-2009", "zurich-september-2009", "fiji-november-2009", "greenville-november-2009", "auckland-december-2009", "sayulita-february-2010", "jaipur-february-2010", "turneffe-atoll-may-2010", "amsterdam-may-2010", "new-york-june-2010", "edinburgh-london-june-2010", "new-orleans-july-2010", "vancouver-august-2010", "minneapolis-september-2010", "oslo-september-2010", "beijing-september-2010", "zurich-september-2010", "barcelona-october-2010", "pittsburgh-october-2010", "asheville-november-2010", "asheville-late-november-2010", "toronto-december-2010", "vietnam-december-2010", "beijing-january-2011", "zurich-january-2011", "new-york-january-2011", "panama-city-february-2011", "pittsburgh-february-2011", "durham-march-2011", "baton-rouge-may-2011", "pittsburgh-may-2011", "dalmatian-coast-may-2011", "dublin-june-2011", "new-york-august-2011", "beijing-august-2011", "santorini-september-2011", "atlanta-september-2011", "pittsburgh-october-2011", "new-york-october-2011", "paris-november-2011", "pittsburgh-november-2011", "asheville-november-2011", "patagonia-december-2011", "santa-barbara-january-2012", "pittsburgh-february-2012", "tokyo-march-2012", "providenciales-april-2012", "new-orleans-may-2012", "machu-picchu-may-2012", "new-york-june-2012", "istanbul-june-2012", "pittsburgh-july-2012", "santorini-amalfi-coast-september-2012", "washington-november-2012", "asheville-november-2012", "cape-town-december-2012", "santa-barbara-january-2013", "tokyo-april-2013", "new-orleans-may-2013", "cambridge-may-2013", "stockholm-june-2013", "lake-como-june-2013", "austrian-alps-august-2013", "healdsburg-august-2013", "minneapolis-september-2013", "kauai-october-2013", "pittsburgh-october-2013", "asheville-november-2013", "toronto-december-2013", "kauai-december-2013", "santa-barbara-january-2014", "bali-february-2014", "toronto-april-2014", "aix-en-provence-may-2014", "breckenridge-july-2014", "nairobi-costa-del-sol-september-2014", "phuket-november-2014", "asheville-november-2014", "montevideo-december-2014", "santa-barbara-january-2015", "half-moon-bay-february-2015", "tokyo-march-2015", "reykjavik-june-2015", "northern-california-july-2015", "kailua-kona-november-2015", "santa-barbara-january-2016", "new-zealand-january-2016", "dallas-april-2016", "dalmatian-coast-may-2016", "ile-darz-september-2016", "asheville-november-2016", "moorea-january-2017", "yosemite-valley-april-2017", "wilder-kaiser-august-2017", "chicago-september-2017", "charlotte-october-2017", "tulum-december-2017", "santa-barbara-january-2018", "costa-rica-january-2018", "dillon-beach-april-2018", "toronto-cambridge-may-2018", "aegean-june-2018", "aiguilles-rouges-august-2018", "nice-october-2026", "mill-valley-december-2015", "mill-valley-june-2021", "san-francisco-june-2011", "kenya-zanzibar-december-2023", "provence-morcote-tuscany-june-2023", "cambridge-june-2023", "lugano-april-2023", "whistler-february-2023", "truckee-january-2023", "bora-bora-december-2022", "asheville-november-2022", "columbia-october-2022", "copenhagen-october-2022", "berliner-hohenweg-august-2022", "portofino-june-2022", "menthon-saint-bernard-june-2022", "st-louis-april-2022", "tulum-april-2022", "pittsburgh-march-2022", "whistler-february-2022", "ojai-december-2021", "cincinnati-december-2021", "dolomites-august-2021", "kauai-july-2021", "olema-june-2021", "santa-barbara-june-2021", "russian-river-october-2020", "carmel-september-2020", "coast-ride-january-2020", "atlanta-december-2019", "yosemite-october-2019", "columbia-augusta-october-2019", "mill-valley-october-2019", "toronto-september-2019", "mill-valley-august-2019", "picos-de-europa-august-2019", "montreux-august-2019", "midhurst-august-2019", "provence-july-2019", "veyrier-du-lac-june-2019", "french-riviera-may-2019", "asheville-april-2019", "new-orleans-april-2019", "palm-springs-march-2019", "columbia-new-york-march-2019", "columbia-february-2019", "santa-barbara-january-2019", "santa-barbara-coast-january-2019", "columbia-december-2018", "asheville-november-2018", "columbia-september-2018", "columbia-july-2018", "columbia-june-2018", "san-francisco-june-2018", "calistoga-june-2018", "boise-may-2018", "columbia-may-2018", "puerto-vallarta-march-2018", "cancun-december-2017", "mill-valley-june-2017", "tahiti-january-2017", "mill-valley-september-2016", "dakar-september-2016", "mill-valley-july-2016", "mill-valley-september-2015", "mill-valley-august-2015", "san-francisco-july-2015", "anniston-may-2015", "tokyo-kyoto-okinawa-march-2015", "tokyo-japan-march-2015", "key-west-february-2015", "nairobi-september-2014", "san-francisco-may-2014", "san-francisco-september-2013", "kahului-september-2013", "stockholm-sweden-june-2013", "santorini-london-nairobi-september-2012", "santorini-september-2012", "san-francisco-late-july-2012", "san-francisco-july-2012", "sausalito-february-2012", "san-francisco-late-september-2011", "san-francisco-bay-september-2011", "san-francisco-september-2011", "asheville-august-2011", "santa-barbara-june-2011", "atlanta-june-2011", "saint-helena-april-2011", "new-orleans-april-2011", "tulum-april-2011", "healdsburg-february-2011", "beijing-china-january-2011", "muir-beach-november-2010", "asheville-port-au-prince-october-2010", "vancouver-july-2010", "san-francisco-may-2010", "san-francisco-new-york-march-2010", "greensboro-april-2009", "san-jose-april-2009", "paris-april-2009", "nassau-february-2009", "panama-city-january-2009", "san-jose-del-cabo-december-2008", "redlands-november-2008"]);
// A trip approved in BookBot has an address before the next release lists it.
const freshTrip=location.pathname.match(/^\/travel\/([a-z][a-z0-9-]*-(?:january|february|march|april|may|june|july|august|september|october|november|december)-20\d\d)(?:\/|$)/);
if(freshTrip)namedArchives.add(freshTrip[1]);
const bookbotTrip=location.pathname.match(/^\/travel\/reservations\/([a-z0-9-]+)\/?$/);
if(bookbotTrip)location.replace('/travel/reservations/#trip='+bookbotTrip[1]);
function scopeOf(url) {
  if(privateTripPage(url))return '*';
  const slug=url.pathname.split('/')[2];
  return !slug || slug==='index.html'?'*':slug;
}
let requested=scopeOf(location);
let guideLife, navigation;
const ticket=location.hash.match(/^#invitation=([\w-]{40,80})$/)?.[1]||'';
if(ticket) history.replaceState(null,'',location.pathname+location.search);
let account;
let pendingTicket=ticket;
const siteTitle='Kibera Family Travel';
async function accessRequest(action,data={},signal) {
  const deadline=AbortSignal.timeout(action==='ri/covers'||data.look||data.place||'fresh' in data?55000:22000);
  const response=await fetch(apiOrigin+'/travel/api/'+action,{
    method:'POST',headers:{'Content-Type':'application/json','X-Travel':'1'},
    body:JSON.stringify(data),credentials:'include',cache:'no-store',redirect:'error',
    signal:signal?AbortSignal.any([signal,deadline]):deadline
  });
  if(!response.ok) {
    const error=new Error();
    error.status=response.status;
    if(response.status===400 || response.status===409) error.reason=(await response.json().catch(()=>({})))?.reason;
    throw error;
  }
  return response.json();
}

function invalidate() {
  cancelNavigation();
  guideLife?.abort();
  document.body.className='locked';
  document.body.replaceChildren();
  if(pendingTicket)history.replaceState(null,'',location.pathname+location.search+'#invitation='+pendingTicket);
  location.reload();
}

async function logout() {
  cancelNavigation();
  try {
    await accessRequest('logout');
    window.google?.accounts?.id?.disableAutoSelect();
    invalidate();
  } catch {
    window.alert('Could not sign out. Reconnect and try again.');
  }
}

function peopleIcon() {
  const ns='http://www.w3.org/2000/svg';
  const svg=attr(document.createElementNS(ns,'svg'),{width:20,height:20,
    viewBox:'0 0 24 24','aria-hidden':'true',fill:'none',stroke:'currentColor',
    'stroke-width':1.8,'stroke-linecap':'round'});
  svg.append(attr(document.createElementNS(ns,'path'),{d:
    'M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-4M16 3a4 4 0 0 1 0 8M12.5 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z'}));
  return svg;
}

function inviteForDay(url) {
  if(!account?.manager) return;
  const day=new URL(url).pathname.split('/').filter(Boolean)[2];
  sharing(requested,day);
}

function gmailPermission() {
  // Ask the manager only after an explicit invite or resend. No mail token is persisted.
  return new Promise((resolve,reject)=>{
    const scope='https://www.googleapis.com/auth/gmail.send';
    const failure=()=>reject(Object.assign(new Error(),{status:422}));
    try {
      const sender=window.google.accounts.oauth2.initTokenClient({
        client_id:packingGoogleClient,scope:'openid email '+scope,
        include_granted_scopes:false,login_hint:account.email,prompt:'',
        callback:result=>{
          if(result?.error || typeof result?.access_token!=='string' || !result.access_token ||
              result.token_type?.toLowerCase()!=='bearer' || !result.scope?.split(/\s+/).includes(scope))return failure();
          resolve(result.access_token);
        },error_callback:failure
      });
      sender.requestAccessToken();
    } catch { failure() }
  });
}

// One person can have both a direct invitation and an all-trips invitation.
// Preserve each status and count the person only once if either is accepted.
let viewerRevision=0;
async function sharingRoster(scope,signal) {
  const badge=scope===requested && document.querySelector('.access-count');
  const revision=badge && ++viewerRevision;
  const {managers,people,today,defaultThrough}=await accessRequest('people',{scope},signal);
  const guests=new Map();
  for(const grant of people) {
    if(managers.includes(grant.email))continue;
    if(!guests.has(grant.email))guests.set(grant.email,{});
    guests.get(grant.email)[grant.scope===scope?'direct':'inherited']=grant;
  }
  const accepted=grant=>grant && !grant.pending && !grant.expired;
  const viewers=[...guests.values()].filter(g=>accepted(g.direct) || accepted(g.inherited)).length;
  const total=viewers+(viewers===1?' viewer':' viewers');
  if(badge?.isConnected && revision===viewerRevision) {
    badge.textContent=String(viewers);
    badge.hidden=false;
    badge.parentElement.setAttribute('aria-label','Share trip, '+total);
    badge.parentElement.title=total+' with accepted access';
  }
  return {managers,guests,total,today,defaultThrough};
}

function refreshViewerCount() {
  if(account?.manager && requested!=='*') {
    // Leave sharing available if the optional count cannot be fetched.
    sharingRoster(requested,guideLife.signal).catch(()=>{});
  }
}

function grantLabel(label,grant) {
  const status=grant.accessExpired?'Access expired':grant.expired?'Invite expired':grant.pending?'Invited':'Accepted';
  const until=grant.through && new Date(grant.through+'T12:00:00Z').toLocaleDateString('en-US',
    {timeZone:'UTC',month:'short',day:'numeric',year:'numeric'});
  return el('small','',label+' · ',el('span',status==='Accepted'?'access-accepted':'',status),
    until?(grant.accessExpired?' · Ended ':' · Through ')+until:'');
}

function sharing(scope,day='') {
  if(!account?.manager || document.querySelector('.access-share'))return;
  const all=scope==='*';
  const destination=all?siteTitle:document.querySelector('header.hero h1')?.textContent||'This trip';
  const header=attr(el('h2','',all?'Share all trips':'Share this trip'),{id:'access-title'});
  const dialog=attr(el('dialog','access-share'),{'aria-labelledby':'access-title'});
  const close=crossButton('','Close',()=>dialog.close());
  const choice=el('p','access-destination',destination);
  const date=day && document.querySelector('time[datetime="'+day+'"]')?.textContent;
  const label=date || (day && day.replace(/^([a-z])([a-z]+)([0-9]+)$/,(_,a,b,d)=>a.toUpperCase()+b+' '+d));
  const description=all?'Includes every current and future trip. The source Sheets stay private.':
    day?'The link opens '+label+' and gives access to the entire trip. The source Sheets stay private.':
    'Includes this guide and its packing list. The source Sheets stay private.';
  const email=attr(el('input'),{type:'email',autocomplete:'off',required:'',maxlength:254,
    placeholder:'Google account email','aria-label':'Google account email'});
  const send=attr(el('button','access-send','Send invite'),{type:'submit'});
  const form=el('form','invite-form',email,send);
  const through=all?null:attr(el('input','access-date'),{type:'date',required:'','aria-label':'Access through'});
  const duration=all?el('p','access-ongoing','Access continues until you remove it.'):
    el('label','access-duration','Access through',through,el('span','','Pacific time'));
  let datesReady=all;
  if(through)through.disabled=send.disabled=true;
  const senderNote=el('p','access-sender','Sent from '+account.email+' with your Gmail permission.');
  const status=attr(el('p','access-status'),{role:'status'});
  const list=el('div','access-list');
  const summary=el('span','access-total');
  const openSite=button('text-link access-all','Manage all trips',()=>{
    dialog.addEventListener('close',()=>sharing('*'),{once:true});
    dialog.close();
  });
  dialog.append(el('div','dialog-head',header,close),choice,el('p','access-description',description),
    duration,form,senderNote,status,el('h3','','People with access',summary),list);
  if(!all)dialog.append(openSite);
  let busy=false;
  let mailReady=Boolean(window.google?.accounts?.oauth2?.initTokenClient);
  if(!mailReady) {
    send.disabled=true;
    googleLibrary(new AbortController().signal).then(()=>{
      mailReady=true;
      if(!busy && datesReady)send.disabled=false;
    }).catch(()=>{senderNote.textContent='Gmail is unavailable. Reopen sharing to try again.'});
  }
  function person(mail,label,action) {
    return el('div','access-person',el('span','access-avatar',mail[0].toUpperCase()),
      el('div','',el('span','',mail),label),action||null);
  }
  function addEditor(row,mail,grant) {
    const container=row.querySelector('div');
    const edit=attr(button('text-link access-edit','Edit date',()=>{
      if(busy)return;
      const field=attr(el('input','access-date'),{type:'date',min:through.min,required:'',
        value:grant.through,'aria-label':'Access through for '+mail});
      const editor=el('div','access-editor',field,
        button('text-link','Save',()=>{
          if(field.reportValidity())run('expiry',mail,{previous:grant.through,through:field.value});
        }),
        button('text-link','Cancel',()=>{editor.remove();edit.hidden=false;edit.focus()}));
      edit.hidden=true;
      container.append(editor);
      field.focus();
    }),{'aria-label':'Edit access end date for '+mail});
    container.append(edit);
  }
  let revision=0;
  async function sync() {
    const current=++revision;
    const {managers,guests,total,today,defaultThrough}=await sharingRoster(scope,guideLife.signal);
    if(current!==revision || !dialog.open)return;
    if(through) {
      if(!today)throw Error('Missing access dates');
      through.min=today;
      through.defaultValue=defaultThrough||'';
      if(!datesReady || !through.value || through.value<today)through.value=through.defaultValue;
      datesReady=true;
      through.disabled=busy;
      send.disabled=busy || !mailReady;
    }
    summary.textContent=total;
    list.replaceChildren(...managers.map(mail=>person(mail,el('small','','Manager · All trips'))));
    for(const [mail,{direct,inherited}] of guests) {
      const remove=attr(button('access-x','×',async()=>{
        if(busy)return;
        const detail=inherited && !inherited.pending && !inherited.expired?' They will still have access through all trips.':
          all?' Any separate trip invitations will still apply.':'';
        if(!window.confirm('Remove '+mail+' from '+(all?'all trips':'this trip')+'?'+detail)) return;
        await run('revoke',mail);
      }),{'aria-label':'Remove '+mail+' from '+(all?'all trips':'this trip')});
      const labels=[];
      if(direct)labels.push(grantLabel(all?'All trips':'This trip',direct));
      if(inherited)labels.push(grantLabel('Via all trips',inherited));
      const row=person(mail,labels,direct?remove:null);
      if(direct?.expired) {
        row.querySelector('div').append(button('text-link access-resend',direct.accessExpired?'Invite again':'Resend',()=>{
          if(all)return run('invite',mail);
          email.value=mail;
          through.value=direct.through>=today?direct.through:through.defaultValue;
          status.textContent='Check the date, then send the invitation.';
          through.focus();
        }));
      } else if(through && direct?.through) addEditor(row,mail,direct);
      list.append(row);
    }
  }
  async function run(action,mail,dates={}) {
    if(busy || (action==='invite' && (!mailReady || !datesReady || (through && !through.reportValidity()))))return;
    if(through)through.disabled=true;
    busy=true;
    send.disabled=email.disabled=true;
    status.textContent=action==='invite'?'Waiting for Gmail permission…':'Updating access…';
    try {
      const data={scope,email:mail,day,...dates};
      if(action==='invite'){
        if(through)data.through=through.value;
        data.gmailToken=await gmailPermission();
        if(!dialog.isConnected || !dialog.open)return;
        status.textContent='Sending invitation…';
      }
      await accessRequest(action,data);
      if(all && requested!=='*')refreshViewerCount();
      if(action==='invite') {
        email.value='';
        if(through)through.value=through.defaultValue;
      }
      status.textContent=action==='invite'?'Invitation sent to '+mail+'.':'Access updated for '+mail+'.';
      try { await sync() }
      catch { status.textContent+=' Reopen sharing to refresh the list.' }
    } catch(e) {
      if(e.status===401 || e.status===403) return invalidate();
      if(e.reason==='invalid_date') {
        status.textContent='Choose today or a later date in Pacific time.';
        return;
      }
      if(e.status===409 && e.reason==='sharing_changed') {
        status.textContent='Sharing changed. Check the current list below.';
        try { await sync() }
        catch { status.textContent='Sharing changed. Reopen sharing to refresh the list.' }
        return;
      }
      status.textContent=({400:'Check the email address and try again.',409:'This account already has access.',
        422:'Use '+account.email+' and allow Gmail to send the invitation. Access is unchanged.',
        429:'Please wait before sending another invitation.',503:'Email delivery failed. Access was left unchanged.'})[e.status]||
        'Could not confirm the change. Reopen sharing to check access.';
    } finally {
      busy=false;
      send.disabled=!mailReady || !datesReady;
      if(through)through.disabled=!datesReady;
      email.disabled=false;
      if(dialog.open)email.focus();
    }
  }
  form.addEventListener('submit',e=>{e.preventDefault();run('invite',email.value.trim())});
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  list.textContent='Loading…';
  document.body.append(dialog);
  dialog.showModal();
  sync().catch(()=>{list.textContent='Could not load sharing. Close and try again.'});
}

const matchedBookings=new Map();
function venueSearch(name,address,location=''){
  const q=[name,address||location].filter(Boolean).join(', ');
  return q?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(q):'';
}
const airlineCheckIn={
  TP:'https://www.flytap.com/en-us/check-in-information',
  SK:'https://www.flysas.com/us-en/checkin',
  AS:'https://www.alaskaair.com/checkin',
  UA:'https://www.united.com/en/us/checkin/',
  OU:'https://www.croatiaairlines.com/check-in'
};
function onlineCheckIn(flight) {
  const code=flight?.trim().toUpperCase().match(/^([A-Z]{2})\s*\d{1,4}\b/)?.[1];
  return airlineCheckIn[code];
}
function agendaPlace(e,urls,pin){
  // Legacy check-in tasks can still point at the airport's airline directory.
  const carrier=/^(TAP|SAS)\s+(?:online\s+)?check[ -]?in$/i.exec(e.name.trim());
  if(carrier && e.type==='Activity'){
    const url=airlineCheckIn[carrier[1].toUpperCase()==='TAP'?'TP':'SK'];
    urls.delete(e.url);
    urls.set(url,{url,text:'Online check-in'});
    return;
  }
  const checkIn=e.kind==='Air'&&onlineCheckIn(e.name);
  if(checkIn)urls.set(checkIn,{url:checkIn,text:'Online check-in'});
  for(const url of urls.keys())if(/^https?:\/\/(?:[\w-]+\.)*tripit\.com(?:[/?#]|$)/i.test(url))urls.delete(url);
  // Preserve the venue's own site, source links and existing listing when available.
  const maps=[...urls.keys()].filter(u=>!u.includes('/maps/dir/')&&/^https?:\/\/(?:(?:www\.)?google\.com\/maps(?:\/|\?|$)|maps\.google\.com\/|maps\.app\.goo\.gl\/|goo\.gl\/maps|(?:www\.)?openstreetmap\.org\/)/i.test(u));
  if(e.kind==='Air' && maps.length===2 && maps.every(url=>
    /^[A-Z]{3} airport$/.test(urls.get(url).text) &&
    /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=-?\d+(?:\.\d+)?%2C-?\d+(?:\.\d+)?$/i.test(url))){
    if(pin?.url && !urls.has(pin.url))urls.set(pin.url,{url:pin.url,text:'Google Maps'});
    return;
  }
  const exact=maps.find(u=>/^https:\/\/(?:(?:www\.)?google\.com\/maps\/place\/|maps\.app\.goo\.gl\/|goo\.gl\/maps)/i.test(u)||/[?&]query_place_id=/.test(u));
  const title=e.name.split(' · ');
  const name=/^(check in|check out|pick up|return)$/i.test(title[0])?title[1]:title[0];
  const where=[e.town,e.country].filter(Boolean).join(', ');
  const coords=Number.isFinite(e.lat)&&Number.isFinite(e.lon)?e.lat+','+e.lon:'';
  const search=e.type==='Transportation'&&coords&&!e.address?venueSearch('',coords):
    venueSearch(name,e.address,where||coords);
  const map=pin?.url||exact||((e.address||coords||maps.length)?search:'');
  if(!map)return;
  for(const url of maps)urls.delete(url);
  urls.set(map,{url:map,text:'Google Maps'});
}
function bookingSources(entries){
  return show(el('div','references',entries.map(r=>r.url?.startsWith('https://')?
    outbound(r.text,r.url):link(r.text,r.url))),entries.length);
}
function bookingSchedule(source,rows) {
  if(!source.bookingBaseline)return rows;
  // Use the sheet for plans and notes. Only the service can confirm a booking.
  const live=new Map(source.agenda.map(e=>[e.id,e]));
  return rows.map(row=>{
    const current=live.get(row.id);
    if(!current||!Object.hasOwn(source.bookingBaseline,row.id))
      return row.status==='Booked'?{...row,status:'Planned'}:row;
    const next={...row,status:current.status};
    for(const k of ['date','start','endDate','end','zone','endZone'])next[k]=current[k];
    return next;
  }).concat(source.agenda.filter(e=>e.bookbotOnly && !rows.some(row=>row.id===e.id)));
}
function bookDate(d){
  return d?new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'}):'';
}
function bookTime(mins){
  return [mins>=60?Math.floor(mins/60)+'h':'',mins%60?mins%60+'m':''].filter(Boolean).join(' ');
}
function bookLine(record) {
  const {data:b,connection:c}=record;
  const live=record.live&&!record.live.stale?record.live:{};
  const info=b.details||{};
  if(c){
    const gate=live.gate||info.gate;
    return [b.origin+' '+b.start+' → '+b.destination+' '+b.end+(b.endDate&&b.endDate!==b.date?' '+bookDate(b.endDate):''),
      gate?'Gate '+gate:'',b.minutes?bookTime(b.minutes):'',
      c.onward&&c.minutes>0?bookTime(c.minutes)+' in '+b.destination+' · '+(c.possible?'Possible connection to ':'Then ')+c.onward:''].filter(Boolean).join(' · ');
  }
  if(b.roundTripAirport)return [bookDate(b.date)+' from '+b.roundTripAirport,bookDate(b.endDate)+' to '+b.roundTripAirport].join(' · ');
  const stay=b.type==='Lodging',car=b.type==='Car Rental';
  if(stay||car)return [stay?'Check in':'Pick up',bookDate(b.date),b.start,' · ',stay?'Check out':'Return',bookDate(b.endDate),b.end,
    info.nights?' · '+info.nights+(info.nights===1?' night':' nights'):''].filter(Boolean).join(' ').replace(/ +/g,' ');
  return [bookDate(b.date),[b.start,b.end].filter(Boolean).join(' – '),b.place?.address].filter(Boolean).join(' · ');
}
function bookPanel(panel){
  const signal=guideLife.signal;
  const dispose=()=>panel.remove();
  signal.addEventListener('abort',dispose,{once:true});
  panel.addEventListener('close',()=>{dispose();signal.removeEventListener('abort',dispose);},{once:true});
  document.body.append(panel);
  panel.showModal();
}
let activeReview;
function reviewBadge() {
  return el('strong','review-badge',icon('review'),'REVIEW');
}
function reviewNotice(parts) {
  return typeof parts[0]==='string' && /^\s*(?:RECONFIRM|ACTION|REVIEW)\b/i.test(parts[0]);
}
function dayWarnings(day) {
  const notes=day.notices.filter(line=>!reviewNotice(line));
  return attr(el('div','day-advice',el('div','review-day'),noticeList(notes,'warnings')),{'data-review-date':day.date});
}
function updateTripReviews(source,data) {
  activeReview={...activeReview,source,data};
  drawReviews();
}
function reviewTitle(parts) {
  return parts.map(x=>typeof x==='string'?x:x.text).join('').trim();
}
function resolveDialog(r,reopen=false) {
  const {source}=activeReview, signal=guideLife.signal;
  const task=!!r.instruction, text=r.instruction||r.name||'Review booking';
  const panel=attr(el('dialog','book-dialog review-editor'),{'aria-labelledby':'resolution-title'});
  const title=attr(el('h2','',reopen?'Reopen review':task?'Resolve reminder':'Review booking'),{id:'resolution-title'});
  const note=attr(el('textarea'),{maxlength:500,rows:3,placeholder:'What did you find out?',id:'resolution-note'});
  const error=attr(el('p','resolution-error'),{role:'alert'});
  const cancel=button('book-close','Cancel',()=>panel.close());
  const buttons=el('div','resolve-actions');
  const where=link([icon('bookbot'),reopen?'View in Archive →':'Review in BookBot →'],r.path,'review-dest');
  let saving=false;
  panel.addEventListener('cancel',e=>{if(saving)e.preventDefault()});
  async function save(command) {
    if(saving)return;
    if(command==='resolve'&&!note.value.trim()){
      error.textContent='Enter a resolution or choose WONTFIX.';note.focus();return;
    }
    saving=true;
    panel.querySelectorAll('textarea,button').forEach(n=>n.disabled=true);
    where.hidden=true;
    error.textContent='Saving…';
    try{
      const result=await accessRequest('ri/item/'+r.id,{command,fields:{note:note.value.trim()}},signal);
      if(signal.aborted||activeReview?.source!==source)return;
      const state=activeReview;
      state.version=(state.version||0)+1;
      state.review=state.review.filter(i=>i.id!==r.id);
      state.resolved=state.resolved.filter(i=>i.id!==r.id);
      (reopen?state.review:state.resolved).push({...r,resolution:result.resolution});
      panel.close();
      drawReviews();
      document.querySelector('#main .review-heading,#main .review-history summary')?.focus({preventScroll:true});
    }catch(e){
      if(signal.aborted)return;
      if(e.status===401||e.status===403)return invalidate();
      error.textContent=e.status===409?'This review changed. Reload to see the latest decision.':'Couldn’t verify the save. Reload to check before trying again.';
      saving=false;
      cancel.disabled=false;
      where.hidden=false;
    }
  }
  if(reopen)buttons.append(button('book-link','Reopen',()=>save('restore')));
  else{
    buttons.append(button('resolve-skip','Resolve WONTFIX',()=>save('wontfix')));
    if(task)buttons.append(button('book-link','Save resolution',()=>save('resolve')));
  }
  panel.append(el('div','book-top',reviewBadge(),cancel),title,
    el('p','resolution-subject',[bookDate(r.date),text].filter(Boolean).join(' · ')),where);
  if(task&&!reopen)panel.append(el('label','resolution-note','Resolution',note));
  panel.append(el('p','',reopen?'This returns the item to Review. The booking stays as it is.':
      (task?'Save what you did, or choose WONTFIX to close without action. ':'Confirm or update this booking in BookBot. WONTFIX dismisses this request. ')+
      'Closing a review here does not change a reservation.'),
    error,buttons);
  bookPanel(panel);
}
function refreshOpenReviews(){
  const state=activeReview;
  if(!state?.scope||document.hidden||!account?.manager||document.querySelector('.review-editor'))return;
  const signal=guideLife.signal, version=state.version;
  accessRequest('ri/guide',{scope:state.scope},signal).then(({review=[],resolved=[]})=>{
    if(!signal.aborted && activeReview===state && state.version===version &&
        JSON.stringify([state.review,state.resolved])!==JSON.stringify([review,resolved])){
      Object.assign(state,{review,resolved});
      drawReviews();
    }
  }).catch(e=>{if(!signal.aborted&&(e.status===401||e.status===403))invalidate()});
}
function drawReviews() {
  if(!activeReview)return;
  const {source,data,review,resolved=[]}=activeReview;
  const manager=account.manager;
  const sheet=source.links.sheet;
  const rows=new Map((data.places||[]).map(e=>[e.id,e]));
  const entries=[];
  const dated=new Map(data.days.map(day=>[day.date,day]));
  function actions(parts,day) {
    const target=parts.find(x=>x?.text==='Sheet row');
    const match=sheet&&target?.url?.startsWith(sheet+'&range=')&&target.url.slice(sheet.length).match(/^&range=A(\d+):X(\d+)$/);
    const links=[];
    if(manager && match) {
      const keys=source.agenda.slice(+match[1]-2,+match[2]-1).map(e=>e.id);
      const locations=keys.map(k=>rows.get(k)).filter(Boolean);
      const seen=new Set();
      for(const e of locations) {
        const b=matchedBookings.get(e.id);
        const dest=b?.path || (Number.isInteger(e.row)?sheet+'&range=A'+e.row+':X'+e.row:'');
        if(!dest||seen.has(dest))continue;
        seen.add(dest);
        links.push({label:b?'BookBot':'Sheet',dest,name:e.name});
      }
    }
    if(links.length>1 && links.every(l=>l.label==='Sheet') && match) {
      const positions=links.map(l=>Number(l.dest.match(/&range=A(\d+)/)[1]));
      if(Math.max(...positions)-Math.min(...positions)+1===positions.length)
        return [{label:'Sheet',dest:sheet+'&range=A'+Math.min(...positions)+':X'+Math.max(...positions),name:day.title}];
    }
    if(manager && !links.length && day.sheet)links.push({label:'Sheet',dest:day.sheet,name:day.title});
    return links;
  }
  const open=new Map(review.filter(r=>r.instruction).map(r=>[r.date+'\n'+r.instruction,r]));
  for(const day of data.days) {
    for(const line of day.notices.filter(reviewNotice)) {
      const body=line.filter(x=>x?.text!=='Sheet row');
      body[0]=body[0].replace(/^\s*(?:REVIEW|ACTION|RECONFIRM)\s*(?:[·:\u2014-]\s*)?/i,'');
      const key=day.date+'\n'+reviewTitle(body);
      const record=open.get(key);
      if(manager && !record)continue;
      open.delete(key);
      const links=actions(line,day);
      // The review owns the decision. Its BookBot page links to the affected bookings.
      const destinations=links.filter(l=>l.label!=='BookBot');
      if(record && (links.length!==destinations.length||!links.length))
        destinations.push({label:'BookBot',dest:record.path,name:record.name||'Reminder'});
      entries.push({date:day.date,body,links:destinations,record});
    }
  }
  for(const r of review) {
    if(r.instruction&&!open.has(r.date+'\n'+r.instruction))continue;
    entries.push({date:r.date||'',body:[r.instruction||r.name||'Review booking'],pending:!r.instruction,record:r,
       links:[{label:'BookBot',dest:r.path,name:r.name||'Pending booking'}]});
  }
  entries.sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'));
  function item(entry,top) {
    const {date,body,links,pending}=entry;
    const label=top?el('span','review-date',date?bookDate(date):'Undated'):reviewBadge();
    const destinations=el('div','review-where');
    for(const {label,dest,name} of links) {
      const a=link([icon(label==='BookBot'?'bookbot':'workbook'),label,attr(el('span','','↗'),{'aria-hidden':'true'})],
        dest,'review-dest'+(top&&pending?' book-review':''));
      attr(a,{title:name,'aria-label':'Review '+name+' in '+label});
      if(dest.startsWith('/'))a.lastElementChild.textContent='→';
      destinations.append(a);
    }
    if(manager&&entry.record)destinations.append(attr(button('review-resolve','Resolve',()=>resolveDialog(entry.record)),
      {'aria-haspopup':'dialog',title:'Resolve '+(entry.record.name||bookDate(date)||entry.record.instruction||'booking')}));
    return el('div','review-entry',label,el('div','review-text',rich(body)),destinations.childElementCount?destinations:null);
  }
  for(const holder of document.querySelectorAll('#main [data-review-date]')) {
    const day=holder.dataset.reviewDate;
    const slot=holder.querySelector('.review-day');
    slot.replaceChildren(...entries.filter(e=>e.date===day && dated.has(day)).map(e=>item(e,false)));
    syncLinks(slot);
  }
  document.querySelector('#main .review-summary')?.remove();
  if(!manager||(!entries.length&&!resolved.length))return;
  const summary=document.querySelector('#main .book-summary');
  const heading=attr(el('div','review-heading',reviewBadge(),el('span','',entries.length+' to review')),{tabindex:-1});
  const history=resolved.length?el('details','review-history',el('summary','',resolved.length+' resolved'),
    resolved.map(r=>{
      const result=r.resolution;
      return el('div','review-entry',el('span','review-date',bookDate(r.date)||'Undated'),
        el('div','review-text',r.instruction||r.name,
          el('div','resolution-saved',el('strong','',result.outcome==='wontfix'?'WONTFIX':'Resolved'),
            result.note?' · '+result.note:'')),
        button('review-resolve','Reopen',()=>resolveDialog(r,true)));
    })):null;
  const panel=attr(el('section','review-summary',
    entries.length?heading:null,entries.map(e=>item(e,true)),history),{'aria-label':'Trip reviews'});
  if(summary)summary.prepend(panel);
  else document.querySelector('#main .filters')?.after(panel);
}

function bookSummary(bookings){
  const labels={'Flight':['flight','flights'],'Lodging':['stay','stays'],'Car Rental':['rental','rentals'],
    'Transportation':['transfer','transfers'],'Restaurant':['meal','meals'],
    'Parking':['parking reservation','parking reservations'],'Activity':['activity','activities']};
  const types=[...new Set(bookings.map(r=>r.data.type))];
  const groups=[...Object.keys(labels).filter(k=>types.includes(k)),...types.filter(k=>!Object.hasOwn(labels,k))].map(k=>{
    const count=bookings.filter(r=>r.data.type===k).length;
    return {type:k,label:count+' '+(labels[k]?.[count===1?0:1]||k)};
  });
  const total=bookings.length+(bookings.length===1?' booking':' bookings');
  const reviewLink=r=>r.path;
  function directory(filter){
    const review=activeReview.review;
    const panel=attr(el('dialog','book-dialog book-index'),{'aria-labelledby':'book-heading'});
    const tabs=attr(el('div','book-tabs'),{role:'group','aria-label':'Booking type'});
    const list=attr(el('div','book-list'),{'aria-live':'polite'});
    function select(type){
      [...tabs.children].forEach(node=>node.setAttribute('aria-pressed',String(node.dataset.type===type)));
      list.replaceChildren();
      if(type==='review'){
        for(const r of review)list.append(link([el('small','',bookDate(r.date)||'Undated'),el('strong','',r.name||'Review details'),
          el('span','','Review in BookBot →')],reviewLink(r),'book-item'));
      } else {
        for(const record of bookings){
          const b=record.data;
          if(type&&b.type!==type)continue;
          const label=[bookDate(b.date),b.type,record.rows?.length?'':'Not on itinerary'].filter(Boolean).join(' · ');
          list.append(attr(button('book-item',[el('small','',label),el('strong','',b.name),
            el('span','',bookLine(record))],()=>bookingDialog(record)),{'aria-haspopup':'dialog'}));
        }
        if(!list.children.length)list.append(el('p','','No confirmed bookings yet.'));
      }
      panel.scrollTop=0;
    }
    for(const group of [{type:'',label:'All '+bookings.length},...groups,...(review.length?[{type:'review',label:'Review '+review.length}]:[])])
      tabs.append(attr(button('',group.label,()=>select(group.type)),{'data-type':group.type}));
    panel.append(el('div','book-top',el('span','book-brand',icon('bookbot'),'BookBot · Managers only'),crossButton('book-close','Close',()=>panel.close())),
      attr(el('h2','','Trip bookings'),{id:'book-heading'}),el('p','','All times are local.'),tabs,list);
    select(filter);
    bookPanel(panel);
  }
  const box=attr(el('section','book-summary',
    el('div','book-total',el('strong','book-brand',icon('bookbot'),'BookBot · '+total),el('span','',groups.map(g=>g.label).join(' · '))),
    attr(button('book-link','View bookings',()=>directory('')),{'aria-haspopup':'dialog'})),{'aria-label':'Trip bookings'});
  document.querySelector('#main .filters')?.after(box);
}
async function loadBookings(scope,signal,source) {
  try {
    const {bookings,review=[],resolved=[],travelers,destination}=await accessRequest('ri/guide',{scope},signal);
    if(signal.aborted || activeReview?.source!==source || !account.manager)return;
    const people=travelerLine(travelers,'tool');
    if(people)document.querySelector('#main .toolbar')?.append(people);
    displayDestination(destination,source,signal);
    signal.addEventListener('abort',()=>matchedBookings.clear(),{once:true});
    for(const booking of bookings){
      matchedBookings.set(booking.id,booking);
      for(const key of booking.rows||[booking.row])if(key)matchedBookings.set(key,booking);
    }
    Object.assign(activeReview,{scope,review,resolved});
    // A guide written while nothing was booked must not go on saying so.
    const stage=document.querySelector('header.hero .stage');
    if(bookings.length&&/nothing booked/i.test(stage?.textContent||''))show(stage,false);
    if(source.bookingBaseline)bookSummary(bookings.sort((a,b)=>
      [a.data.date,a.data.start,a.data.name].join(' ').localeCompare([b.data.date,b.data.start,b.data.name].join(' '))));
    drawReviews();
    document.querySelectorAll('.event-detail[data-event],.event-brief[data-event],.event-entry[data-event]').forEach(withBooking);
  } catch(error) {
    if(signal.aborted)return;
    if(error.status===401 || error.status===403)return invalidate();
    if(source.bookingBaseline)document.querySelector('#main .filters')?.after(
      el('p','book-summary','Booking details unavailable. ',bookbotLink('Open BookBot')));
  }
}
function withBooking(row) {
  const b=matchedBookings.get(row.dataset.event);
  if(!b || row.querySelector('.book-open'))return row;
  const brief=row.matches('.event-brief');
  const title=row.querySelector(brief?'.brief-label':'strong,h4');
  if(!title)return row;
  const open=button('book-open',title.textContent,()=>bookingDialog(b));
  attr(open,{'aria-haspopup':'dialog','aria-label':'Booking details for '+title.textContent});
  title.replaceChildren(open);
  if(brief)return row;
  const refs=row.querySelector('.references');
  if(refs){
    if(b.managed&&['Flight','Lodging','Car Rental'].includes(b.data.type))
      {const line=bookRest(b,row.dataset.on);if(line)refs.before(el('p','book-inline',line))}
    const more=button('book-more',[icon('bookbot'),el('span','',row.dataset.on?'Booking':'Booking details')],()=>bookingDialog(b));
    refs.prepend(attr(more,{'aria-haspopup':'dialog',title:'Booking details from BookBot',
      'aria-label':'Booking details from BookBot for '+b.data.name}));
    show(refs,true);
  }
  return row;
}
function bookingDialog(record) {
  if(!account.manager || matchedBookings.get(record.id)!==record)return;
  const {data:b,connection:c}=record, live=record.live&&!record.live.stale?record.live:{};
  const join=(...a)=>a.filter(Boolean).join(' · ');
  const shortDate=d=>d?new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'';
  const fieldName=k=>k.replace(/([A-Z])/g,' $1').replace(/^./,c=>c.toUpperCase());
  const airport=(terminal,gate)=>join(terminal&&'Terminal '+terminal,gate?'Gate '+gate:'Gate pending');
  const segment=(kind,code,date,time,terminal,gate)=>el('div','book-leg',
    el('small','',join(kind,code)),el('b','',time),el('span','',shortDate(date)),el('span','',airport(terminal,gate)));
  const info=b.details||{};
  const panel=attr(el('dialog','book-dialog'),{'aria-labelledby':'booking-title'});
  const done=crossButton('book-close','Close',()=>panel.close());
  panel.append(el('div','book-top',el('span','book-brand',icon('bookbot'),join('BookBot','Managers only')),done),
    attr(el('h2','',b.name),{id:'booking-title'}),el('p','',join(b.provider!==b.name?b.provider:b.type,b.minutes&&c?bookTime(b.minutes):'', 'Local times')));
  if(record.managed && !record.rows?.length)panel.append(el('p','book-warning','This booking has no matching itinerary entry.'));
  else if(record.match===false&&!record.managed)panel.append(el('p','book-warning','Times differ from the guide. Check the latest notice in BookBot.'));
  if(c){
    panel.append(el('div','book-route',
      segment('Depart',b.origin,b.date,b.start,live.departureTerminal||info.departureTerminal,live.gate||info.gate),
      segment('Arrive',b.destination,b.endDate,b.end,live.arrivalTerminal||info.arrivalTerminal,live.arrivalGate||info.arrivalGate)));
    const checkIn=onlineCheckIn(info.flightNumber)||onlineCheckIn(b.name);
    if(live.source)panel.append(el('p','',join(live.source,live.status,live.estimatedDeparture,live.estimatedArrival,
      live.asOf?new Date(live.asOf).toLocaleString():'')));
    if(c.onward){
      const n=c.minutes;
      panel.append(el('h3','',join(c.possible?'Possible connection':'Connection',c.onward)),
        el('p','',join(n>0?Math.floor(n/60)+'h '+n%60+'m scheduled':'Flights overlap',c.estimate!=null?c.estimate+' min estimated':'',
          'Next flight at '+c.time,airport(c.terminal,c.gate))),
        el('p','',join(c.border,'Check the airport displays for your route and boarding cutoff.')));
    }
    panel.append(el('div','references',checkIn?outbound('Online check-in',checkIn):null,c.airports.flatMap(a=>[outbound(a.code+(a.official?' terminal map':' airport map'),a.map),
      a.guide&&a.code===b.destination?outbound(a.code+' transfer guide',a.guide):null])));
  } else {
    const stay=b.type==='Lodging',car=b.type==='Car Rental';
    if(stay||car){
      const point=(label,d,t)=>el('div','book-leg',el('small','',label),el('b','',t||'—'),el('span','',shortDate(d)));
      panel.append(el('div','book-route',point(stay?'Check in':'Pick up',b.date,b.start),point(stay?'Check out':'Return',b.endDate,b.end)));
      if(b.place?.address)panel.append(el('p','',b.place.address));
    } else panel.append(el('p','book-route book-when',bookLine(record)));
    const p=b.place;
    const map=p?.mapUrl||(p&&venueSearch(p.name,p.address,[p.lat,p.lon].filter(Number.isFinite).join(',')));
    if(map)panel.append(el('div','references',outbound('Google Maps',map)));
  }
  const facts=el('dl','book-facts');
  const address=typeof b.manualAddress==='string'?b.manualAddress.trim():'';
  if(address)facts.append(el('div','',el('dt','','Address'),el('dd','',address)));
  for(const [k,v] of [...Object.entries({reference:b.reference,total:b.total,phone:b.phone}),...bookDues(b),...Object.entries({passengers:b.passengers,...info,note:b.note})]){
    if(v==null||v===''||k==='flightNumber')continue;
    facts.append(el('div','',el('dt','',fieldName(k)),el('dd','',Array.isArray(v)?v.join(', '):String(v))));
  }
  panel.append(facts,link('Open in BookBot',record.path,'book-link'));
  bookPanel(panel);
}

// BookBot opens on the trip you are looking at.
function bookbotLink(label) {
  const slug=location.pathname.split('/')[2]||'';
  return link(label,'/travel/reservations/'+(slug&&!/^(?:index\.html|past|about|privacy|reservations)$/.test(slug)?encodeURIComponent(slug)+'/':''));
}
// What is still to pay or decide on a booking.
function bookDues(b) {
  const when=d=>new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
  return [...(b.payments||[]).map(p=>[p.paid?'Paid':'Pay',[p.amount,p.date?(p.paid?'on ':'by ')+when(p.date):''].filter(Boolean).join(' '),p.paid?'':p.date]),
    ...(b.deadlines||[]).filter(d=>d.date).map(d=>[d.what||'Deadline',when(d.date)+(d.time?', '+d.time:''),d.date])];
}

// The header names places. Who goes, and what is booked, is shown elsewhere. Without places it falls back on the region.
function tripPlaces(data) {
  const places=(data.party||'').split(/\s*[|/]\s*|\s+·\s+(?=booked$)/i).filter(x=>x&&!/^(?:family of \w+|\w+ travell?ers?|booked|\d+ adults?\b.*)$/i.test(x)).join(' / ');
  return places||(data.eyebrow||'').split(' · ').filter(x=>!/family travel/i.test(x)).join(' · ');
}
// A small panel under its button: on hover with a mouse, on a tap everywhere. A tap elsewhere or Escape closes it.
function peek(cls,trigger,panel) {
  panel.classList.add('peek-panel');
  const wrap=el('span','peek '+cls,trigger,panel),set=open=>{wrap.classList.toggle('open',open);trigger.setAttribute('aria-expanded',String(open))};
  set(false);
  trigger.addEventListener('click',()=>set(!wrap.classList.contains('open')));
  wrap.addEventListener('keydown',e=>{if(e.key==='Escape')set(false)});
  listenInGuide(document,'pointerdown',e=>{if(!wrap.contains(e.target))set(false)});
  return wrap;
}
function accessBar() {
  const manage=account.manager&&!privateTripPage(location)?attr(button('access-people',icon('share'),()=>sharing(requested)),{'aria-label':requested==='*'?'Share all trips':'Share trip',title:requested==='*'?'Share all trips':'Share trip'}):null;
  if(manage && requested!=='*')manage.append(attr(el('span','access-count'),{hidden:'','aria-hidden':'true'}));
  const bar=el('div','access-bar',manage,peek('access-me',button('access-account',account.email,()=>{}),button('access-out','Sign out',logout)));
  const hero=document.querySelector('header.hero');
  if(hero) {
    hero.append(bar);
    // On a trip the menu leads to the other trips and to BookBot.
    if(account.manager&&hero.classList.contains('index-hero')) {
      const nav=attr(el('nav','travel-switch',attr(link('Trips','/travel/','trip-tab'),{'aria-current':requested==='*'?'page':'true'}),
        bookbotLink('BookBot')),{ 'aria-label':'Travel' });
      hero.querySelector('p')?.remove();
      hero.append(nav);
    }
  }
  else document.body.prepend(bar);
  refreshViewerCount();
}

// The original guide owns day, packing and dialog history within a trip.
// Its document listeners and background work live only as long as that trip.
function onGuideDispose(cleanup) {
  guideLife.signal.addEventListener('abort',cleanup,{once:true});
}
function listenInGuide(target,type,fn) {
  const {signal}=guideLife;
  if(type==='pagehide') onGuideDispose(fn);
  if(type==='popstate' || type==='hashchange') {
    const scope=requested;
    const root=activeReview?.source.archiveRoot;
    target.addEventListener(type,e=>{if(scopeOf(location)===scope && (!root||location.pathname.startsWith(root)))fn(e)},{signal});
  } else target.addEventListener(type,fn,{signal});
}
function everyInGuide(fn,ms) {
  const id=setInterval(fn,ms);
  onGuideDispose(()=>clearInterval(id));
}

// Only the signed-in Travel managers have an archive. Its addresses reveal no personal data.
function privateTripPage(url) {
  return namedArchives.has(url.pathname.split('/')[2])||/^\/travel\/past\/(?:index\.html)?$/.test(url.pathname);
}
function tripDate(iso,year=true) {
  return new Date(iso+'T12:00:00').toLocaleDateString('en-US',
    {month:'short',day:'numeric',year:year?'numeric':undefined});
}
function tripSpan(t,year=true) {
  const crossYear=t.start.slice(0,4)!==t.end.slice(0,4);
  if(t.start===t.end)return tripDate(t.start,year);
  return tripDate(t.start,crossYear)+' – '+tripDate(t.end,crossYear||year);
}
function tripEnded(t) {
  if(t.history)return true;
  const local=zone=>new Intl.DateTimeFormat('sv-SE',{timeZone:zone}).format(new Date());
  try{return t.end<local(t.zone)}catch{return t.end<local('America/Los_Angeles')}
}
function tripCaption(t) {
  // Some export titles end with a second copy of the date.
  const title=t.name.replace(/,\s*(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}$/i,'');
  return title.trim()||t.name;
}
// A signed-in directory may be newer than this tab's static route list.
function learnArchiveRoutes(trips) {
  for(const t of trips) {
    if(typeof t.slug==='string' && /^[a-z][a-z0-9-]*-[0-9]{4}$/.test(t.slug)) namedArchives.add(t.slug);
  }
}
// Every address is a readable name. A trip without one has no page of its own.
function tripHref(t) {
  if(namedArchives.has(t.slug))return '/travel/'+t.slug+'/';
  return t.guide?'/travel/'+encodeURIComponent(t.guide)+'/':'/travel/past/';
}
function destinationDialog(record) {
  const signal=guideLife.signal;
  const panel=attr(el('dialog','book-dialog destination-dialog'),{'aria-labelledby':'destination-heading'});
  const field=attr(el('textarea'),{rows:4,maxlength:972,'aria-describedby':'destination-hint',placeholder:'One destination per line'});
  field.value=record.names.join('\n');
  const cancel=button('text-link','Cancel',()=>panel.close());
  const reset=button('text-link','Use itinerary',()=>{field.value='';field.focus()});
  const save=attr(el('button','book-link','Save destinations'),{type:'submit'});
  const error=attr(el('p','resolution-error'),{role:'alert'});
  const form=el('form','',attr(el('h2','','Trip destinations'),{id:'destination-heading'}),
    attr(el('p','','Enter one place per line, in order. The first matching photo becomes the cover. Otherwise the original photo stays.'),{id:'destination-hint'}),
    el('label','resolution-note','Destinations',field),
    el('p','','Leave blank to use the itinerary. Flights, stays and bookings stay unchanged.'),
    error,el('div','traveler-actions',reset,cancel,save));
  panel.addEventListener('cancel',e=>{if(save.disabled)e.preventDefault()});
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(save.disabled)return;
    const names=field.value.split('\n').map(x=>x.trim()).filter(Boolean);
    error.textContent='';
    save.disabled=cancel.disabled=reset.disabled=true;
    try {
      await accessRequest('ri/destination',{key:record.key,before:record.names,names},signal);
      if(signal.aborted)return;
      panel.close();
      navigate(new URL(location.href),false);
    }catch(err){
      if(signal.aborted)return;
      if([401,403].includes(err.status))return invalidate();
      save.disabled=cancel.disabled=reset.disabled=false;
      error.textContent=err.status===409?'Destinations changed. Reload this trip before editing.':err.status===400?
        'Enter up to 12 places, each at most 80 characters.':'Couldn’t save destinations. Try again.';
    }
  });
  panel.append(form);
  bookPanel(panel);
}
function destinationButton(record) {
  return attr(button('destination-edit',icon('pin'),()=>destinationDialog(record)),
    {title:'Edit destinations','aria-label':'Edit destinations','aria-haspopup':'dialog'});
}
function destinationNames(record) {
  return record?.names?.join(' → ')||'';
}
function destinationNote(record) {
  const text=destinationNames(record);
  return text?el('span','destination-note',icon('pin'),text):null;
}
// Covers stay in the browser's own private cache for a month. A dropped request gets two more tries.
async function coverRequest(id,signal) {
  for(let turn=0;;turn++) {
    try {
      const response=await fetch(apiOrigin+'/travel/api/ri/cover/'+encodeURIComponent(id),
        {credentials:'include',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(22000)])});
      if(!response.ok)throw Object.assign(new Error(),{status:response.status});
      return await response.json();
    } catch(err) {
      if(signal.aborted||[401,403,404].includes(err.status)||turn===2)throw err;
      await new Promise(done=>setTimeout(done,1200*(turn+1)));
    }
  }
}
async function destinationPhoto(record,signal) {
  if(!record?.cover)return null;
  try {return await coverRequest(record.cover,signal)}
  catch(err){
    if(!signal.aborted&&[401,403].includes(err.status))invalidate();
    return null;
  }
}
function coverCredit(s) {
  return [{text:s.alt+' · '+s.credit,url:s.creditUrl},...(s.licenseUrl?[' · ',{text:s.license,url:s.licenseUrl}]:[])];
}
function frameCover(photo){
  const hero=document.querySelector('.hero');
  hero?.classList.toggle('low-horizon',photo.photoPosition==='78%');
  hero?.classList.toggle('high-horizon',photo.photoPosition==='25%');
}
function applyCover(node,photo) {
  if(!node||!photo)return;
  node.src='data:image/jpeg;base64,'+photo.photo;
  node.alt=photo.alt;
  show(node,true);
}
function displayDestination(record,source,signal) {
  if(!record)return;
  const party=document.querySelector('.hero .party');
  const names=destinationNames(record);
  if(names)party.textContent=names;
  if(!party.textContent)party.append('Set destination');
  show(party,true);
  party.append(destinationButton(record));
  coverPicker(record,signal);
  if(!source.archiveRoot && record.cover)destinationPhoto(record,signal).then(photo=>{
    if(!photo||signal.aborted)return;
    frameCover(photo);
    applyCover(document.querySelector('.hero .cover img'),photo);
    creditCover(photo);
  });
}
function displayCard(node,record,signal) {
  if(!node||!record?.names?.length)return;
  node.querySelector('.trip-meta')?.after(destinationNote(record));
  if(record.cover)destinationPhoto(record,signal).then(photo=>{
    if(!signal.aborted)applyCover(node.querySelector('img'),photo);
  });
}

// Guide and directory use the same private list. A missing list is unclassified.
function travelerLine(record,editable=false) {
  if(!record?.family?.length || (!editable && !record.names.length))return null;
  const line=el('span',editable==='tool'?'travelers-tool':'travelers');
  function draw(){
    const people=attr(document.createElementNS('http://www.w3.org/2000/svg','svg'),{viewBox:'0 0 24 24','aria-hidden':'true',class:'glyph'});
    people.append(attr(document.createElementNS(people.namespaceURI,'path'),{d:'M8 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7M2 20v-1a6 5 0 0 1 12 0v1M15 4a3.5 3.5 0 0 1 0 7M17 14q5 .8 5 6'}));
    const label=pastParty(record);
    if(editable==='tool'){
      const who=el('span','travelers-who',el('span','',record.names.join(', ')||'No one yet'),...(record.visit?[el('span','visit-badge','VISIT')]:[]),attr(button('travelers-edit',record.names.length?'Edit':'Add',edit),{'aria-label':'Edit travelers','aria-haspopup':'dialog'}));
      return line.replaceChildren(peek('travelers-peek',button('travelers-open',[people,'Travelers'],()=>{}),who));
    }
    line.replaceChildren(people);
    line.classList.toggle('many-travelers',label.length>23);
    if(record.names.length)line.append(el('span','travelers-label','Travelers'),attr(el('span','travelers-list',label),{title:record.names.join(', ')}));
    if(record.visit)line.append(el('span','visit-badge','VISIT'));
    if(editable)line.append(attr(button('travelers-edit',record.names.length?'Edit':'Add travelers',edit),{'aria-label':'Edit travelers','aria-haspopup':'dialog'}));
  }
  function edit(){
    const signal=guideLife.signal;
    const panel=attr(el('dialog','book-dialog travelers-dialog'),{'aria-labelledby':'travelers-heading'});
    const choices=el('div','traveler-options');
    for(const name of record.family){
      const check=attr(el('input'),{type:'checkbox',value:name});
      check.checked=record.names.includes(name);
      choices.append(el('label','',check,name));
    }
    const guests=attr(el('input'),{type:'text',autocomplete:'off','aria-describedby':'travelers-help'});
    guests.value=record.names.filter(n=>!record.family.includes(n)).join(', ');
    const feedback=attr(el('p','resolution-error'),{role:'alert'});
    const save=attr(el('button','book-link','Save travelers'),{type:'submit'});
    const cancel=button('text-link','Cancel',()=>panel.close());
    const form=el('form','',el('h2','',attr(el('span','','Travelers'),{id:'travelers-heading'})),choices,
      el('label','traveler-guests','Other travelers',guests),
      attr(el('p','','Separate names with commas. A trip with only visitors gets a VISIT badge.'),{id:'travelers-help'}),
      feedback,el('div','traveler-actions',cancel,save));
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      if(save.disabled)return;
      const names=[...Array.from(choices.querySelectorAll(':checked'),x=>x.value),...guests.value.split(',').map(n=>n.trim()).filter(Boolean)];
      save.disabled=cancel.disabled=true;
      feedback.textContent='';
      try {
        const result=await accessRequest('ri/travelers',{key:record.key,before:record.names,names},signal);
        if(signal.aborted)return;
        record=result.travelers;
        panel.close();
        draw();
        line.querySelector('button').focus({preventScroll:true});
      }catch(err){
        if(signal.aborted)return;
        if([401,403].includes(err.status))return invalidate();
        save.disabled=cancel.disabled=false;
        feedback.textContent=err.status===409?'The list changed. Reload the trip before editing.':err.status===400?
          'Enter up to 24 names using letters, spaces, hyphens, periods or apostrophes.':'Couldn’t save travelers. Try again.';
      }
    });
    panel.addEventListener('cancel',event=>{if(save.disabled)event.preventDefault()});
    panel.append(form);
    bookPanel(panel);
  }
  draw();
  return line;
}
function addTravelers(node,record,editable=false) {
  const line=travelerLine(record,editable);
  if(line && node)node.append(line);
}

function tripRow(t,year) {
  return link([el('span','trip-period',tripSpan(t,year)),
    el('span','trip-place',el('strong','',tripCaption(t)),t.country?el('small','',t.country):null,destinationNote(t.destination),travelerLine(t.travelers)),
    attr(el('span','trip-arrow','→'),{'aria-hidden':'true'})],tripHref(t),'trip-row');
}

function pastGuide(main,t,s,back) {
  const dates=tripSpan(t)+' · '+s.days.length+' days';
  document.title=s.title+' · '+dates+' · '+siteTitle;
  const cover=attr(el('img'),{src:'data:image/jpeg;base64,'+s.photo,alt:s.alt,decoding:'async'});
  const heading=el('header','past-intro',
    el('nav','past-links',back,el('div','references',outbound('Travel Sheet',s.links.daily),outbound('TripIt',s.links.tripit))),
    el('div','past-photo',cover,el('div','past-headline',el('p','',dates),el('h2','',s.title))),
    el('p','past-route',s.route),el('p','past-story',s.intro));
  if(t.destination)heading.append(el('div','destination-note',destinationNames(t.destination)||'Set destination',destinationButton(t.destination)));
  addTravelers(heading,t.travelers,true);
  const days=el('section','trip-days past-days',el('div','past-tools',
    el('h2','','Itinerary'),outbound('Itinerary sheet',s.links.sheet)),
    el('p','trip-local','All times are local. Flights show arrival time at the destination.'));
  const view=agendaView(s,s.agenda);
  const overnight=new Map(s.days.map(d=>[d.date,d.stay]));
  for(const day of view.days) {
    const date=new Date(day.date+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
    const summary=el('summary','past-when',attr(el('time','',date),{datetime:day.date}),
      el('div','',el('h3','',day.title),el('p','',day.base)),el('span','chevron'));
    const body=el('div','past-plan');
    const events=day.agenda.filter(e=>e.date===day.date);
    for(const e of day.agenda.filter(e=>e.date!==day.date&&e.endDate===day.date))
      body.append(el('p','past-landing',e.end+' · Arrival · '+e.name));
    if(!events.length)body.append(el('p','past-gap','No activities recorded in TripIt.'));
    const list=el('ol','past-events');
    for(const e of events){
      const label=e.type==='Transportation'?'Travel':e.type==='Lodging'?'Stay':e.kind;
      const entry=eventDetail({...e,links:s.eventLinks[e.id]||[]},day.date);
      entry.classList.add('trip-stop');
      entry.querySelector('.event-when').prepend(el('span','past-kind',label));
      list.append(entry);
    }
    body.append(list);
    const stay=overnight.get(day.date);
    if(stay||day.notice)body.append(el('div','past-foot',
      stay?el('p','',stay):null,day.notice?el('p','past-overlap',day.notice):null));
    const item=el('details','past-date',summary,body);
    item.open=true;
    days.append(item);
  }
  const footer=el('p','past-credit','Header photo · ',outbound(s.credit,s.creditUrl),' · ',
    outbound('CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/'),' · Resized and cropped');
  let closed=[];
  listenInGuide(window,'beforeprint',()=>{closed=Array.from(days.querySelectorAll('details:not([open])'));closed.forEach(d=>d.open=true)});
  listenInGuide(window,'afterprint',()=>{closed.forEach(d=>d.open=false);closed=[]});
  main.replaceChildren(heading,days,footer);
}

function tripOverview(main,t,sheet) {
  const previous=tripEnded(t);
  const back=link(previous?'← Past trips':'← Upcoming trips',previous?'/travel/past/':'/travel/','trip-return');
  if(previous && sheet)return pastGuide(main,t,sheet,back);
  const days=1+(Date.parse(t.end)-Date.parse(t.start))/86400000;
  document.title=tripCaption(t)+' · '+tripSpan(t)+' · '+siteTitle;
  const title=el('header','trip-intro',back,el('h2','',tripCaption(t)),
    el('p','trip-meta',[tripSpan(t),t.country,days===1?'1 day':days+' days'].filter(Boolean).join(' · ')));
  if(t.destination)title.append(el('div','destination-note',destinationNames(t.destination)||'Set destination',destinationButton(t.destination)));
  addTravelers(title,t.travelers,true);
  main.replaceChildren(title);
  if(!t.entries.length) {
    main.append(el('p','trip-missing',t.history?'Only the trip dates and destination are available in the export.':'No itinerary details yet.'));
    return;
  }
  const itinerary=el('section','trip-days',el('h2','','Itinerary'),el('p','trip-local','All times are local.'));
  let last='',list;
  for(const e of [...t.entries].sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start))) {
    if(last!==e.date) {
      last=e.date;
      const d=new Date(last+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
      list=el('ol','');
      itinerary.append(el('section','trip-date',el('h3','',attr(el('time','',d),{datetime:last})),list));
    }
    const when=[e.start,[e.endDate && e.endDate!==e.date?tripDate(e.endDate,false):'',e.end].filter(Boolean).join(' ')].filter(Boolean).join(' → ');
    const name=e.path?link(e.name,e.path):el('span','',e.name);
    list.append(el('li','trip-stop',el('span','trip-period',when),name));
  }
  main.append(itinerary);
}

// The query is kept in memory only, to restore the list on Back.
let pastFilter='';
// A private archive record is a Travel Sheet with its own named route.
function archiveModel(t,s) {
  const days=s.days.map((d,i)=>{
    const rows=s.agenda.filter(e=>e.date===d.date || (e.type==='Lodging'&&e.date<d.date&&d.date<=e.endDate));
    const base=destinationNames(t.destination);
    if(base && !rows.some(e=>e.kind==='Air') && d.base===t.destination.inferred && d.title===d.base){
      d={...d,title:base,base};
    }
    const plane=rows.some(e=>e.kind==='Air');
    const stay=d.stay==='No lodging recorded'?'':d.stay;
    return {...d,legacy:[d.date],stayLabel:stay,locations:d.base.split(/ → | · /).map(x=>x.trim()).filter(x=>x && !/^[A-Z]{3}$/.test(x)),
      facets:[],zone:rows[0]?.zone||t.zone,resources:[],markers:plane?[{kind:'plane',text:'Flight'}]:[],
      caption:[tripDate(d.date),d.base].join(' · '),photo:d.photo||'',alt:d.alt||'',
      notices:[stay,d.notice,!rows.length&&!stay&&!d.notice?'No activities recorded for this day.':''].filter(Boolean).map(line=>[line])};
  });
  const sheetLinks=[{text:'Daily guide',url:s.links.daily},{text:'Itinerary',url:s.links.sheet}]
    .filter(link=>link.url);
  return {...s,days,previous:tripEnded(t),archiveRoot:tripHref(t),planScope:tripEnded(t)?'':t.guideScope||'',browserTitle:s.title+' · '+tripSpan(t),
    eyebrow:'Kibera Family Travel',dates:tripSpan(t)+' · '+days.length+' days',
    party:destinationNames(t.destination)||s.route,status:'',photo:'data:image/jpeg;base64,'+s.photo,
    routeName:'The journey',routeCaption:s.route?[s.route]:[],charts:[],notices:[],options:[],tables:[],
    resources:sheetLinks.length?[{name:'Travel Sheet',lines:[],links:sheetLinks}]:[],
    credits:[coverCredit(s)]};
}
// Photos and recorded routes of a past trip. One private record per trip, one layout for all of them.
const sportNames={EBikeRide:'E-bike',AlpineSki:'Ski',Velomobile:'Ride',GravelRide:'Gravel ride',Handcycle:'Ride'};
function svgNode(tag,values,...children) {
  const node=attr(document.createElementNS('http://www.w3.org/2000/svg',tag),values);
  node.append(...children);
  return node;
}
function movingTime(text) {
  const parts=text.split(':').map(Number);
  const [h,m,s]=[...Array(3-parts.length).fill(0),...parts];
  return h?h+'h '+String(m).padStart(2,'0')+'m':m+'m '+String(s).padStart(2,'0')+'s';
}
function routeCard(r,plan) {
  const pts=r.samples,first=pts[0],last=pts[pts.length-1];
  const feet=n=>n.toLocaleString('en-US')+' ft';
  const line=(a,b)=>'M'+pts.map(p=>p[a]+','+p[b]).join(' ');
  const pin=svgNode('circle',{class:'trace-dot',r:5});
  const dot=svgNode('circle',{class:'trace-dot',r:4.5});
  const hair=svgNode('path',{class:'trace-hair'});
  const reading=el('output');
  const range=attr(el('input'),{type:'range',min:0,max:300,value:0,'aria-label':'Trace '+r.title+' by distance'});
  const draw=()=>{
    const at=Number(range.value);
    const [x,y,d,h,time,high]=at===300?last:pts.reduce((a,b)=>Math.abs(b[2]-at)<Math.abs(a[2]-at)?b:a);
    attr(pin,{cx:x,cy:y});attr(dot,{cx:d,cy:h});attr(hair,{d:'M'+d+' 0V96'});
    reading.textContent=time+' · '+feet(high);
    range.setAttribute('aria-valuetext',reading.textContent);
  };
  range.addEventListener('input',draw);
  draw();
  const stat=(value,name)=>el('div','',el('strong','',value),el('small','',name));
  const north=svgNode('text',{x:243,y:17,'text-anchor':'middle'},'N');
  return el('section','route-card',
    el('div','route-edge',el('h3','',r.start+'–'+r.end+' · '+r.title),el('span','route-sport',sportNames[r.sport]||r.sport)),
    el('div','route-stats',stat(r.miles.toFixed(2)+' mi','Distance'),stat(feet(r.climb),'Climbed'),stat(movingTime(r.moving),'Moving')),
    el('div','trace',
      el('div','trace-map',svgNode('svg',{viewBox:'0 0 260 140',role:'img','aria-label':'Recorded route, north up, '+r.title},
        svgNode('path',{class:'trace-line',d:line(0,1)}),
        svgNode('rect',{class:'trace-end',x:last[0]-4,y:last[1]-4,width:8,height:8}),pin,north),el('small','','GPS track · Strava')),
      el('div','trace-rise',el('div','route-edge',el('small','','Elevation'),reading),
        svgNode('svg',{viewBox:'0 0 300 96',role:'img','aria-label':'Elevation by distance'},
          svgNode('path',{class:'trace-fill',d:line(2,3)+' L300,96 H0 Z'}),svgNode('path',{class:'trace-line',d:line(2,3)}),hair,dot),
        range,el('div','route-edge',el('small','','0 mi'),el('small','','Trace the route'),el('small','',r.miles.toFixed(2)+' mi')))),
    r.splits.length>1?el('details','route-splits',el('summary','',r.splits.length+' splits'),
      el('table','',el('thead','',el('tr','',['Mile','Moving','Rise'].map(t=>el('th','',t)))),
        el('tbody','',r.splits.map(([miles,seconds,rise],i)=>el('tr','',el('td','',miles>.98&&miles<1.03?String(i+1):i+' + '+miles.toFixed(2)),
          el('td','',Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')),el('td','',(rise>0?'+':'')+feet(rise))))))):null,
    plan?el('details','route-splits',el('summary','','Original plan'),plan):null);
}
// A past day on one map: its photos where they were taken, and the way that was recorded. The line comes from the route's own drawing.
function routeLine(r) {
  const [lat,lon,scale,cos]=r.box;
  return r.samples.map(s=>[lat-(s[1]-70)/scale,lon+(s[0]-130)/(cos*scale)]);
}
function dayAtlas(number,photos,routes) {
  const seen=photos.filter(p=>p.ll);
  if(!seen.length)return null;
  const faces=new Map(),face=(p,i)=>{
    if(!faces.has(i))faces.set(i,attr(photoPicture(number,p,true),{alt:'',loading:'eager',draggable:'false'}));
    return faces.get(i);
  };
  const points=seen.map((p,i)=>({name:p.caption||p.place||'Photo',lat:p.ll[0],lon:p.ll[1],index:i+1,status:'Planned',face:()=>face(p,i)}));
  const root=eventAtlas(points,(first,all)=>photoViewer(number,all.map(i=>seen[i-1]),0),null,false,{lines:routes.filter(r=>r.box).map(routeLine)});
  root.classList.add('day-atlas');
  return attr(root,{'aria-label':'Map of the day’s photos'});
}
function photoAddress(number,id,small) {
  return apiOrigin+'/travel/api/ri/photo/'+number+'/'+id+(small?'-s':'')+'.jpg';
}
function photoPicture(number,p,small) {
  const picture=attr(el('img'),{crossorigin:'use-credentials',loading:small?'lazy':'eager',decoding:'async',
    src:photoAddress(number,p.file||p.id,small),alt:p.caption||p.place||'Trip photo'});
  // A dropped connection gets one more try.
  picture.addEventListener('error',()=>setTimeout(()=>{picture.src=photoAddress(number,p.file||p.id,small)},700),{once:true});
  return picture;
}
function tripFilm(number,p) {
  const film=attr(el('video'),{crossorigin:'use-credentials',controls:'',playsinline:'',preload:'metadata',
    poster:photoAddress(number,p.id,false),src:apiOrigin+'/travel/api/ri/video/'+number+'/'+p.id+'.mp4','aria-label':p.caption||p.place||'Trip video'});
  return film;
}
// One way to close anything: an x in the corner.
// In an open day the row already gives this end of a stay or rental. Only the other end is news.
function bookRest(record,iso) {
  const b=record.data,stay=b.type==='Lodging',nights=b.details?.nights;
  if(!iso||b.roundTripAirport||!stay&&b.type!=='Car Rental'||![b.date,b.endDate].includes(iso))return bookLine(record);
  return [iso===b.date&&b.endDate?[stay?'Check out':'Return',bookDate(b.endDate),b.end].filter(Boolean).join(' '):'',
    nights?nights+(nights===1?' night':' nights'):''].filter(Boolean).join(' · ');
}
// A description often begins with the name again. It is said once.
function saidOnce(name,text) {
  const plain=c=>c.normalize('NFD').replace(/[^\p{L}\p{N}]/gu,'').toLowerCase(),want=plain(name);
  if(!want)return text;
  let have='',i=0;
  while(i<text.length&&have.length<want.length)have+=plain(text[i++]);
  if(have!==want||!/^\s*(?:$|[—–·:;,.)])/.test(text.slice(i)))return text;
  const rest=text.slice(i).replace(/^[\s—–·:;,.)-]+/,'');
  return rest.charAt(0).toUpperCase()+rest.slice(1);
}
// Every trip, one click away: a wide window in place of the link back to the list.
let menuTrips=null;
function tripsButton(home) {
  if(!account?.manager)return home;
  const open=attr(button('trips-open',svgNode('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},svgNode('path',{d:'M3.500 6.500h17M3.500 12h17M3.500 17.500h17'})),()=>tripsMenu(open)),
    {'aria-label':'All trips',title:'All trips','aria-haspopup':'dialog'});
  open.addEventListener('pointerenter',()=>allTrips().catch(()=>{}));
  return open;
}
function allTrips() {
  if(menuTrips?.email===account.email&&Date.now()-menuTrips.at<300000)return menuTrips.list;
  const list=Promise.all([accessRequest('ri/trips',{}),accessRequest('model',{scope:'*'})]).then(([{trips},{cards}])=>{
    if(!Array.isArray(trips))throw Error();
    const rows=trips.map(t=>({href:tripHref(t),name:tripCaption(t),t})).filter(r=>r.href!=='/travel/past/'),known=new Set(rows.map(r=>r.href));
    // A trip in research has a page before it has dates.
    return [...rows,...cards.filter(c=>!known.has('/travel/'+c.id+'/')).map(c=>({href:'/travel/'+c.id+'/',name:c.name,when:c.when}))];
  });
  menuTrips={email:account.email,at:Date.now(),list};
  list.catch(()=>{menuTrips=null});
  return list;
}
function tripsMenu(opener) {
  const {signal}=guideLife,body=attr(el('div','trips-body',el('p','','Loading trips…')),{'aria-live':'polite'});
  const panel=attr(el('dialog','trips-menu',el('header','trips-head',attr(el('h2','','All Trips'),{id:'trips-heading'}),
    el('nav','',link('Upcoming','/travel/','trip-tab'),link('Past','/travel/past/','trip-tab'),attr(bookbotLink('BookBot'),{class:'trip-tab'})),crossButton('','Close all trips',()=>panel.close())),body),{'aria-labelledby':'trips-heading'});
  const leave=()=>{if(panel.open)panel.close();panel.remove()};
  signal.addEventListener('abort',leave,{once:true});
  panel.addEventListener('close',()=>{panel.remove();if(opener.isConnected)opener.focus({preventScroll:true})},{once:true});
  panel.addEventListener('click',e=>{if(e.target===panel||e.target.closest('a[aria-current]'))panel.close()});
  document.body.append(panel);
  panel.showModal();
  const fill=()=>allTrips().then(rows=>{
    if(!panel.open)return;
    const today=new Intl.DateTimeFormat('sv-SE').format(new Date()),here=location.pathname.split('/')[2],years=new Map();
    const order=r=>r.t?.start||today.slice(0,4)+'-99';
    for(const r of [...rows].sort((a,b)=>order(b).localeCompare(order(a)))) {
      const year=order(r).slice(0,4);
      years.set(year,[...years.get(year)||[],r]);
    }
    // The year stands above, so a name need not end with it.
    const short=(name,year)=>name.replace(new RegExp('(?:\\s*[·,:]\\s*|\\s+)(?:(?:January|February|March|April|May|June|July|August|September|October|November|December|Spring|Summer|Autumn|Fall|Winter)\\s+)?'+year+'$'),'')||name;
    body.replaceChildren(el('div','trips-years',[...years].map(([year,list])=>el('section','',el('h3','',year,el('small','',String(list.length))),el('ul','',list.map(({href,name,t})=>{
      const mark=!t?'Research':t.end<today?'':t.start<=today?'Now':'Upcoming',a=link([attr(el('span','trips-name',short(name,year)),{title:name}),t?el('span','trips-when',tripDate(t.start,false)):null,mark?el('span','trips-mark'+(mark==='Now'?' now':''),mark):null].filter(Boolean),href,'menu-trip'+(mark?' ahead':''));
      if(href.split('/')[2]===here)a.setAttribute('aria-current','page');
      return el('li','',a);
    }))))));
    body.querySelector('[aria-current]')?.scrollIntoView({block:'nearest'});
    // The trip under way is one tap from anywhere.
    const nav=panel.querySelector('.trips-head nav');
    nav.querySelectorAll('.trip-now').forEach(n=>n.remove());
    nav.prepend(...rows.filter(({t})=>t&&t.start<=today&&t.end>=today).slice(0,2).map(({href,name,t})=>{
      const a=link([el('span','',short(name,t.start.slice(0,4))),el('span','trips-mark now','Now')],href,'trip-tab trip-now');
      if(href.split('/')[2]===here)a.setAttribute('aria-current','page');
      return a;
    }));
  }).catch(error=>{
    if(signal.aborted||!panel.open)return;
    if([401,403].includes(error.status))return invalidate();
    body.replaceChildren(el('p','','Couldn’t load your trips. ',button('text-link','Try again',fill)));
  });
  fill();
}
function crossButton(cls,label,act) {
  return attr(button((cls+' cross').trim(),'×',act),{'aria-label':label,title:label});
}
function photoViewer(number,photos,start) {
  let at=start,shape=null;
  const stage=el('div','viewer-stage'),words=attr(el('p','viewer-words'),{'aria-live':'polite',tabindex:'0'}),count=el('span','viewer-count');
  const box=attr(el('dialog','photo-viewer'),{'aria-label':'Trip photos'}),spot=attr(el('span','viewer-at'),{'aria-hidden':'true'});
  const tell=yes=>{box.classList.toggle('told',yes);about.setAttribute('aria-expanded',String(yes))};
  const about=attr(button('viewer-about',svgNode('svg',{viewBox:'0 0 24 24','aria-hidden':'true',class:'glyph'},svgNode('path',{d:'M12 11v6M12 7h.01'})),()=>tell(!box.classList.contains('told'))),{'aria-label':'Caption','aria-expanded':'false'});
  const cover=useAsCover(number,()=>photos[at]);
  // The picture is as large as the window allows, with an even white border and one short line of words below.
  const fit=()=>{
    const node=stage.querySelector('img,video');
    if(!node||!shape)return;
    const room=innerWidth<768?[document.documentElement.clientWidth-36,innerHeight-36]:[document.documentElement.clientWidth-88,innerHeight-112];
    const scale=Math.min(room[0]/shape[0],room[1]/shape[1],2);
    node.style.width=Math.round(shape[0]*scale)+'px';node.style.height=Math.round(shape[1]*scale)+'px';
  };
  const show=n=>{
    at=(n+photos.length)%photos.length;
    const p=photos[at],node=p.play?tripFilm(number,p):photoPicture(number,p,false);
    stage.querySelector('video')?.pause();
    shape||=p.play?[1280,720]:[1200,900];
    const learn=()=>{const w=node.videoWidth||node.naturalWidth,h=node.videoHeight||node.naturalHeight;if(node.isConnected&&w&&h){shape=[w,h];fit()}};
    node.addEventListener(p.play?'loadedmetadata':'load',learn);
    if(!p.play)node.loading='eager';
    stage.replaceChildren(node);
    fit();learn();
    if(p.play)node.play().catch(()=>{});
    words.replaceChildren(...[p.caption,p.place?el('small','',(p.caption?' · ':'')+p.place):null].filter(Boolean));
    words.scrollTop=0;tell(false);about.hidden=!p.caption&&!p.place;cover.hidden=!mayCover(p);cover.calm();cover.querySelector('.cover-word').textContent='';spot.textContent=(at+1)+' of '+photos.length;
    count.textContent=(at+1)+' of '+photos.length+(p.play?' · Video':p.video?' · Still from a video':'');
  };
  const turn=(label,sign,step,side)=>attr(button('viewer-turn '+side,sign,()=>show(at+step)),{'aria-label':label});
  const turns=photos.length>1?[turn('Previous photo','‹',-1,'back'),turn('Next photo','›',1,'on')]:[];
  box.append(el('div','viewer-photo',stage,el('div','viewer-tools',about,cover),spot,...turns,crossButton('viewer-close','Close photos',()=>box.close())),el('div','viewer-foot',words,count));
  box.addEventListener('keydown',e=>{if(photos.length<2||e.target.matches('video'))return;if(e.key==='ArrowLeft')show(at-1);if(e.key==='ArrowRight')show(at+1)});
  box.addEventListener('click',e=>{if(e.target===box)box.close();else if(!e.target.closest('button'))tell(false)});
  // A sideways swipe turns the photo. A pinch or a scroll does not.
  let from=null;
  stage.addEventListener('touchstart',e=>{from=e.touches.length===1&&photos.length>1&&!e.target.matches('video')?[e.touches[0].clientX,e.touches[0].clientY]:null},{passive:true});
  stage.addEventListener('touchend',e=>{
    if(!from)return;
    const x=e.changedTouches[0].clientX-from[0],y=e.changedTouches[0].clientY-from[1];from=null;
    if(Math.abs(x)>45&&Math.abs(x)>2*Math.abs(y))show(at+(x<0?1:-1));
  },{passive:true});
  addEventListener('resize',fit);
  box.addEventListener('close',()=>{removeEventListener('resize',fit);stage.querySelector('video')?.pause();box.remove()},{once:true});
  document.body.append(box);
  box.showModal();
  show(start);
}
const highlightCount=3;
// Captioned photos spread through the set, in album order.
function highlights(photos) {
  const told=photos.flatMap((p,i)=>p.caption&&!p.video?[i]:[]);
  const pool=told.length>=highlightCount?told:photos.map((p,i)=>i);
  const n=Math.min(highlightCount,pool.length);
  return new Set(Array.from({length:n},(_,i)=>pool[Math.floor(i*pool.length/n)]));
}
function photoCell(number,photos,p,i) {
  return el('figure','',attr(button('photo-open',[photoPicture(number,p,true),p.play?el('span','photo-video','▶ Video'):p.video?el('span','photo-video','Video still'):null],
    ()=>photoViewer(number,photos,i)),{'aria-label':'Open photo'+(p.caption?': '+p.caption:'')}),mayCover(p)?useAsCover(number,()=>p):null,p.caption?el('figcaption','',p.caption):null);
}
const photoCount=photos=>[[photos.filter(p=>!p.video).length,'photo'],[photos.filter(p=>p.video).length,'video']]
  .flatMap(([n,name])=>n?[n+' '+name+(n===1?'':'s')]:[]).join(' · ');
function photoGroup(number,part) {
  const {photos,note}=part;
  const grid=el('div','photo-grid'),best=highlights(photos);
  let all=part.all;
  const more=button('photo-more','',()=>{all=!all;draw()});
  const draw=()=>{
    part.all=all;
    grid.classList.toggle('all',all);
    grid.replaceChildren(...photos.flatMap((p,i)=>all||best.has(i)?[photoCell(number,photos,p,i)]:[]));
    more.textContent=all?'Show highlights ↑':'See all '+photos.length+' ↓';
    more.setAttribute('aria-expanded',String(all));
  };
  draw();
  return el('section','trip-photos',el('div','photo-head',el('span','',photoCount(photos)),
    photos.length>highlightCount?more:null),note?el('p','photo-note',note):null,grid);
}
// A picture of the hotel, the table or the sight beside its own line, on the day it began. Kept privately with the trip's photos.
const placePictures=new Map();
function placePicture(node,date,starts) {
  const found=placePictures.get(node.dataset.event);
  if(!found||starts!==date||node.closest('.entry').querySelector('.place-picture[data-place="'+found.p.id+'"]'))return;
  // A day with photos may tell the stay by name only. The hotel's picture then goes there.
  const stay=found.arrives?node.closest('.entry').querySelector('.flow-stay'):null,spot=node.getClientRects().length?node:stay;
  if(!spot)return;
  const {number,p}=found,open=attr(button('photo-open',photoPicture(number,p,true),()=>photoViewer(number,[p],0)),{'aria-label':'Open picture of '+p.caption});
  spot.append(attr(el('figure','place-picture',open,el('figcaption','','Photo · ',link(p.credit,p.url))),{'data-place':p.id}));
}
function placePicturesReady(number,places,data) {
  const starts=new Map(data.agenda.map(e=>[e.id,e.date]));
  const hotels=new Set(data.agenda.filter(e=>e.type==='Lodging'&&!/check.?out/i.test(e.name)).map(e=>e.id));
  // A place in several lines gets its picture once, on its first day.
  for(const p of places) {
    const first=p.events.map(id=>starts.get(id)).filter(Boolean).sort()[0];
    for(const id of p.events)if(first&&starts.get(id)===first)placePictures.set(id,{number,arrives:hotels.has(id),p:{id:p.id,caption:p.name,credit:p.credit,url:p.url}});
  }
  // Pictures are requested when a day opens.
  const show=entry=>{
    if(!entry.classList.contains('expanded'))return;
    [...entry.querySelectorAll('.panel .event-detail[data-event]')].sort((a,b)=>!a.getClientRects().length-!b.getClientRects().length).forEach(node=>placePicture(node,entry.dataset.date,starts.get(node.dataset.event)));
  };
  const watch=new MutationObserver(list=>new Set(list.map(m=>m.target.closest('.entry')).filter(Boolean)).forEach(show));
  document.querySelectorAll('.entry[data-date]').forEach(entry=>{
    show(entry);
    watch.observe(entry,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
  });
  guideLife.signal.addEventListener('abort',()=>{watch.disconnect();placePictures.clear()},{once:true});
}
async function loadMemory(number,signal,data) {
  wovenDays.clear();
  signal.addEventListener('abort',()=>wovenDays.clear(),{once:true});
  let record;
  try {
    const {memory}=await accessRequest('ri/memory',{number},signal);
    record=memory&&JSON.parse(memory.json);
  }
  catch(err){if(!signal.aborted&&[401,403].includes(err.status))invalidate();return}
  if(!record||signal.aborted)return;
  if(record.places)placePicturesReady(number,record.places,data);
  const days=new Map(agendaView(data,data.agenda).days.map(d=>[d.date,d]));
  for(const entry of document.querySelectorAll('.entry[data-date]')) {
    const date=entry.dataset.date,routes=record.routes.filter(r=>r.date===date),photos=record.photos.filter(p=>p.date===date);
    if(!routes.length&&!photos.length)continue;
    weaveDay(entry,days.get(date),number,routes,photos,signal);
  }
}
// One copied day for every trip, made to be pasted into an email. It has the page's parts in the page's order.
// Its pictures travel inside it, because the reader of an email is not signed in.
const paper={
  sans:'font-family:system-ui,-apple-system,Helvetica,Arial,sans-serif;',
  serif:'font-family:"Source Serif 4",Georgia,serif;font-variant-numeric:lining-nums;',
  title:'font-family:"Cormorant Garamond",Georgia,serif;font-variant-numeric:lining-nums;',
  badge:{Booked:'background:#e0f1e9;color:#12573f;',Planned:'background:#e2edf8;color:#215388;'}
};
const privateLink=/^https:\/\/(?:(?:docs|drive|mail|sheets|spreadsheets)\.google\.com|(?:[\w-]+\.)*tripit\.com)(?:[/?#]|$)/i;
function inked(tag,css,...children) {
  const node=el(tag,'',...children);
  node.style.cssText=css;
  return node;
}
function paperTable(css,...rows) {
  return attr(inked('table','border-collapse:collapse;'+css,el('tbody','',rows)),{width:'100%',cellpadding:0,cellspacing:0,role:'presentation'});
}
function sketch(width,height,draw) {
  const canvas=attr(el('canvas'),{width,height}),pen=canvas.getContext('2d');
  pen.fillStyle='#fff';
  pen.fillRect(0,0,width,height);
  draw(pen);
  return canvas.toDataURL('image/jpeg',.84);
}
// The same crop as on the page. A dropped connection, or a picture the browser had not drawn yet, gets two more tries.
async function copyPicture(make,width,height,film,tries=3) {
  const image=make();
  let timer,blank=false;
  image.decoding='sync';
  try {
    await Promise.race([image.decode(),new Promise((_,fail)=>{timer=setTimeout(()=>fail(new Error('slow')),20000)})]);
    const copy=sketch(width,height,pen=>{
      const scale=Math.max(width/image.naturalWidth,height/image.naturalHeight);
      const w=image.naturalWidth*scale,h=image.naturalHeight*scale;
      pen.drawImage(image,(width-w)/2,(height-h)/2,w,h);
      blank=pen.getImageData(0,0,width,height).data.every(v=>v===255);
      if(!film)return;
      pen.font='500 '+height/13+'px system-ui,sans-serif';
      const room=pen.measureText(film).width;
      pen.fillStyle='#10202cc9';
      pen.fillRect(14,height-14-height/8,room+22,height/8);
      pen.fillStyle='#fff';
      pen.textBaseline='middle';
      pen.fillText(film,25,height-14-height/16);
    });
    if(blank)throw new Error('blank');
    return copy;
  } catch(err) {
    if(tries<2)throw err;
    if(blank)await new Promise(done=>setTimeout(done,150));
    return copyPicture(make,width,height,film,tries-1);
  } finally {clearTimeout(timer)}
}
function copyRoute(r) {
  const pts=r.samples,last=pts[pts.length-1];
  return sketch(1240,310,pen=>{
    pen.scale(2,2);
    const trace=(x,y,a,b)=>{
      pen.beginPath();
      pts.forEach((p,i)=>pen[i?'lineTo':'moveTo'](x+p[a],y+p[b]));
    };
    Object.assign(pen,{strokeStyle:'#2c5f53',fillStyle:'#2c5f53',lineWidth:2.1,lineCap:'round',lineJoin:'round'});
    trace(10,8,0,1);pen.stroke();
    pen.fillRect(10+last[0]-4,8+last[1]-4,8,8);
    trace(305,34,2,3);pen.stroke();
    pen.lineTo(605,130);pen.lineTo(305,130);pen.closePath();
    pen.globalAlpha=.13;pen.fill();pen.globalAlpha=1;
    pen.fillStyle='#b9663a';
    pen.beginPath();pen.arc(10+pts[0][0],8+pts[0][1],5,0,7);pen.fill();
    pen.fillStyle='#54645f';pen.font='11px Georgia,serif';
    pen.fillText('N',250,22);pen.fillText('Elevation',305,20);
    pen.fillText('0 mi',305,146);pen.textAlign='right';pen.fillText(r.miles.toFixed(2)+' mi',605,146);
  });
}
// The wording comes from the page's own event line. Links only the family can open stay behind.
function copyEvent(e,day) {
  const row=eventDetail(e,day.date,'div'),read=s=>row.querySelector(s)?.textContent||'';
  const time=read('.event-when>span:not(.event-status)'),line=read('.book-inline');
  const notes=[...row.querySelectorAll(':scope>p:not(.book-inline)')].map(p=>p.textContent);
  const links=[...row.querySelectorAll('.references a[href]')].map(a=>({text:a.textContent.trim(),url:a.href}))
    .filter(a=>a.url.startsWith('https://')&&!privateLink.test(a.url)&&!a.url.startsWith(location.origin+'/'));
  const node=inked('div','margin:0 0 14px;line-height:1.55;',
    inked('span',paper.sans+'font-size:10px;letter-spacing:.07em;text-transform:uppercase;border-radius:3px;padding:3px 6px;'+(paper.badge[e.status]||''),e.status),'\u00a0 ',
    time?inked('span',paper.serif+'font-size:14px;color:#5d676d;',time+'\u00a0 '):null,
    inked('strong',paper.serif+'font-size:17px;font-weight:600;color:#25303a;',e.name),
    notes.map(text=>inked('div',paper.serif+'font-size:15px;color:#33404a;white-space:pre-line;margin-top:3px;',text)),
    line||links.length?inked('div','margin-top:7px;',
      line?inked('span',paper.sans+'font-size:13px;font-weight:500;color:#19576e;background:#edf5f6;border-radius:5px;padding:5px 9px;',line):null,line?'\u00a0 ':null,
      links.map(a=>[inked('a',paper.serif+'font-size:14px;color:#19576e;',a.text),a]).flatMap(([node,a],i)=>[i?'\u00a0 ':null,attr(node,{href:a.url})])):null);
  return {node,plain:[[e.status,time,e.name].filter(Boolean).join(' · '),...notes,line,...links.map(a=>a.text+': '+a.url)].filter(Boolean).join('\n')};
}
async function dayCopy(day,url,{number,parts},missed) {
  const label=formatDay(day.date),markers=day.markers.map(m=>m.text).join(' · ');
  const anchor=(css,text)=>attr(inked('a',css,text),{href:url});
  const shot=async(make,width,height,film,alt)=>{
    try {
      const src=await copyPicture(make,width,height,film);
      return attr(inked('img','display:block;width:100%;height:auto;border-radius:8px;border:0;'),{src,alt,width});
    } catch {missed();return null}
  };
  const views=parts.map(async part=>{
    if(part.event)return copyEvent(part.event,day);
    if(part.nights) {
      const nights=part.nights.map(e=>copyEvent(e,day));
      return {node:inked('div','border-top:1px solid #dcdcd2;padding-top:12px;margin-top:6px;',
        inked('div',paper.title+'font-size:22px;color:#25374a;margin-bottom:6px;','Stay'),
        nights.length?nights.map(n=>n.node):inked('strong',paper.serif+'font-size:17px;',day.stayLabel)),
        plain:'Stay\n'+(nights.length?nights.map(n=>n.plain).join('\n'):day.stayLabel)};
    }
    if(part.route) {
      const r=part.route,name=r.start+'–'+r.end+' · '+r.title,sport=sportNames[r.sport]||r.sport;
      const stats=[[r.miles.toFixed(2)+' mi','Distance'],[r.climb.toLocaleString('en-US')+' ft','Climbed'],[movingTime(r.moving),'Moving']];
      return {node:paperTable('background:#edf3ef;border-left:5px solid #93b5a5;margin:4px 0 16px;',el('tr','',inked('td','padding:16px 18px;',
        inked('div',paper.sans+'font-size:16px;font-weight:650;color:#2c5f53;',name,inked('span','font-size:11px;font-weight:600;letter-spacing:.13em;text-transform:uppercase;','\u00a0 '+sport)),
        paperTable('margin:10px 0;',el('tr','',stats.map(([value,what])=>attr(inked('td','',
          inked('div',paper.title+'font-size:28px;font-weight:600;line-height:1.25;color:#25374a;',value),
          inked('div',paper.sans+'font-size:12px;color:#566761;',what)),{width:'33%'})))),
        attr(inked('img','display:block;width:100%;height:auto;border-radius:7px;border:0;'),{src:copyRoute(r),alt:'Recorded route and elevation, '+r.title,width:620})))),
        plain:[name+' · '+sport,stats.map(s=>s.join(' ')).join(' · ')].join('\n')};
    }
    const best=highlights(part.photos),list=part.photos.filter((p,i)=>part.all||best.has(i));
    const cells=await Promise.all(list.map(async p=>{
      const small=()=>attr(el('img'),{crossorigin:'use-credentials',src:photoAddress(number,p.file||p.id,true)});
      const image=await shot(small,496,320,p.play?'▶ Video':p.video?'Video still':'',p.caption||p.place||'Trip photo');
      return attr(inked('td','padding:0 10px 14px 0;',image&&(p.play?attr(el('a','',image),{href:url}):image),
        p.caption?inked('div',paper.sans+'font-size:12.5px;line-height:1.45;color:#6b757b;margin-top:6px;white-space:pre-line;',p.caption):null),{width:'33%',valign:'top'});
    }));
    const rows=[];
    for(let i=0;i<cells.length;i+=3)rows.push(el('tr','',cells.slice(i,i+3),...Array(Math.max(0,3-cells.slice(i,i+3).length)).fill(0).map(()=>attr(el('td'),{width:'33%'}))));
    const more=list.length<part.photos.length;
    return {node:inked('div','margin:0 0 8px;',
      inked('div',paper.sans+'font-size:13px;color:#566066;margin-bottom:7px;',photoCount(part.photos),more?[' · ',anchor('color:#2a5c4f;font-weight:600;text-decoration:none;','See all '+part.photos.length+' →')]:null,
        part.note?inked('div','font-size:12px;color:#6a7378;',part.note):null),
      paperTable('table-layout:fixed;',...rows)),
      plain:[photoCount(part.photos),...list.map(p=>p.caption).filter(Boolean)].join('\n')};
  });
  const cover=day.photo&&!parts.some(p=>p.photos)?await shot(()=>picture(day.photo,day.alt,'scene',true).querySelector('img'),1160,540,'',day.alt||day.title):null;
  const notes=day.notices.filter(n=>!reviewNotice(n)).map(reviewTitle).filter(n=>n&&n!==day.stayLabel);
  const made=await Promise.all(views);
  const side='padding:14px 14px 14px 0;vertical-align:baseline;';
  const page=paperTable('max-width:760px;background:#fff;color:#25303a;border-top:5px solid #deebed;',
    el('tr','',attr(inked('td',side+paper.serif+'font-size:15px;font-weight:600;color:#8a4b2a;white-space:nowrap;',label),{width:104}),
      inked('td',side,anchor(paper.title+'font-size:29px;line-height:1.15;color:#25374a;text-decoration:none;',day.title)),
      inked('td',side+'padding-right:0;text-align:right;'+paper.serif+'font-size:12px;letter-spacing:.075em;text-transform:uppercase;color:#776047;',markers)),
    el('tr','',el('td'),attr(inked('td','padding:0 0 14px;',cover&&inked('div','margin-bottom:16px;',cover),
      notes.map(text=>inked('div',paper.serif+'font-size:15px;background:#faf2e6;border-left:3px solid #b97744;padding:9px 13px;margin-bottom:14px;',text)),
      made.map(m=>m.node)),{colspan:2})));
  return {'text/html':page.outerHTML,'text/plain':[[label,day.title,markers].filter(Boolean).join(' · '),url,...notes,...made.map(m=>m.plain)].join('\n\n')};
}
async function copyDay(day,url,notify) {
  let lost=0;
  const woven=wovenDays.get(day.date)||{parts:dayParts(day)};
  notify('Copying day…');
  try {
    const made=dayCopy(day,url,woven,()=>{lost++});
    if(navigator.clipboard?.write&&window.ClipboardItem) {
      // Safari allows the copy only when it starts with the click. The pictures follow.
      const flavor=type=>made.then(copy=>new Blob([copy[type]],{type}));
      await navigator.clipboard.write([new ClipboardItem({'text/html':flavor('text/html'),'text/plain':flavor('text/plain')})]);
    } else await navigator.clipboard.writeText((await made)['text/plain']);
    notify(lost?'Day copied without '+lost+(lost===1?' picture':' pictures')+'. Copy again to retry.':'Day copied');
  } catch {
    notify('Could not copy. Allow clipboard access and try again.');
  }
}
// One flow through the day, in time order: each event or recorded outing, then the photos taken there. Stay closes the day.
// The page and the copied day are both made from these parts.
const wovenDays=new Map();
function dayParts(day,routes,photos=[]) {
  const plans=new Map(day.agenda.map(e=>[e.id,e])),done=new Set((routes||[]).map(r=>r.event));
  const steps=[...[...day.travel,...day.agenda.filter(e=>e.type==='Activity')].filter(e=>!done.has(e.id)).map(e=>({id:e.id,at:e.date===day.date?e.start||'99':'',event:e})),
    ...(routes||[]).map(r=>({id:r.id,at:r.start,route:r,plan:plans.get(r.event)}))].sort((a,b)=>a.at<b.at?-1:a.at>b.at?1:0);
  const known=new Set(['start',...steps.map(s=>s.id)]);
  const group=id=>{
    const mine=photos.filter(p=>(known.has(p.at)?p.at:'')===id);
    return mine.length?[{photos:mine,note:mine.every(p=>p.sure)?'':'Day estimated from captions and album order',all:false}]:[];
  };
  // A day with photos names tonight's stay only. Checking out this morning belongs to yesterday. Other days list what the page lists.
  const nights=routes?day.nights.filter(e=>e.endDate>day.date):day.nights;
  return [...group('start'),...steps.flatMap(s=>[s,...group(s.id)]),...group(''),...(nights.length||day.stayLabel?[{nights}]:[])];
}
function partView(part,day,number) {
  if(part.photos)return photoGroup(number,part);
  if(part.route)return routeCard(part.route,part.plan?eventDetail(part.plan,day.date,'div'):null);
  if(part.event)return eventDetail(part.event,day.date,'div');
  return el('section','flow-stay',el('h3','','Stay'),
    ...(part.nights.length?part.nights.map(e=>eventDetail(e,day.date,'div')):[el('strong','',day.stayLabel)]));
}
function weaveDay(entry,day,number,routes,photos,signal) {
  const panel=entry.querySelector('.panel'),flow=el('div','day-flow memory'),parts=dayParts(day,routes,photos);
  wovenDays.set(day.date,{number,parts});
  for(const line of panel.querySelectorAll('.warnings,.warnings>*'))
    if(line.textContent.trim()===day.stayLabel)line.classList.add('told-by-stay');
  // Pictures are requested when the day opens.
  const fill=()=>{
    if(flow.childElementCount||!entry.classList.contains('expanded'))return;
    flow.append(...[dayAtlas(number,photos,routes)].filter(Boolean),...parts.map(part=>partView(part,day,number)));
  };
  // A closed day shows a few of its photos. The link unfurls the day.
  const best=highlights(photos),fold=entry.querySelector('.disclose');
  entry.querySelector('.quick').after(el('section','day-glance',
    el('div','photo-head',el('span','',[photoCount(photos),...routes.map(r=>(sportNames[r.sport]||r.sport)+' '+r.miles.toFixed(1)+' mi')].filter(Boolean).join(' · ')),
      attr(button('photo-more',photos.length>highlightCount?'See all '+photos.length+' ↓':'See the day ↓',()=>{
        fold.click();fill();
        flow.querySelectorAll('.photo-more[aria-expanded=false]').forEach(b=>b.click());
      }),{'aria-controls':panel.id})),
    photos.length?el('div','photo-grid',photos.flatMap((p,i)=>best.has(i)?[photoCell(number,photos,p,i)]:[])):null));
  panel.classList.add('woven');
  entry.classList.add('woven-day');
  panel.insertBefore(flow,panel.querySelector(':scope>.night')||panel.querySelector(':scope>.day-actions'));
  const watch=new MutationObserver(fill);
  watch.observe(entry,{attributes:true,attributeFilter:['class']});
  signal.addEventListener('abort',()=>watch.disconnect(),{once:true});
  fill();
}
function showArchivedTrip(t,s,signal) {
  const data=archiveModel(t,s);
  guidePage(data);
  frameCover(s);
  dateStrip(data);
  guideFooter();
  accessBar();
  document.body.classList.toggle('plan-on',tripWindow());
  drawReviews();
  loadBookings(t.guideScope,signal,data);
  if(account.manager)loadMemory(t.number,signal,data);
}
// One window for every trip: See & Do, Eat, Stay, Travel. A trip that is over, or a guest's, is the same window to read only (look-back).
// While a trip can be planned: Every idea moves through the same steps:
// idea, starred, on a day, booked. Bookings come from BookBot and never change here. The sheet is never written.
const planTabs=[['do','See & Do'],['eat','Eat'],['stay','Stay'],['travel','Travel']];
const planGroups={
  do:['Activities','Tours','Excursions','Markets & Shops','Cultural','Entertainment','Sights'],
  eat:['Breakfast','Snack / Anytime','Lunch','Dinner'],
  stay:['Hotels','B&Bs & Inns','High-End Homes']
};
const planSeen=new Set(['Cultural','Entertainment','Sights']);
const planTiers=['High End','Local Favorites','Casual & Chains'];
const planParts=['Morning','Afternoon','Evening','Any Time'];
const planMeals={Breakfast:['Morning','08:30'],Lunch:['Afternoon','12:30'],Dinner:['Evening','19:00']};
const planHints={Activities:'Bookable and physical',Tours:'Bookable, with a guide',Excursions:'On your own: walks, beaches, islands',
  Cultural:'Museums, monuments, history',Entertainment:'Shows, concerts, festive events',Sights:'Views, squares, curiosities'};
const planIcons={Activities:'M3 8h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14 8v10',Tours:'M5 21V4h12l-3 4 3 4H5',
  Excursions:'M2 19l7-13 5 8 2-3 6 8zM17 6h.01','Markets & Shops':'M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0',
  Cultural:'M4 20h16M6 20v-9m4 9v-9m4 9v-9m4 9v-9M3 11l9-7 9 7z',
  Entertainment:'M9 18V5l10-2v13M9 18a3 2 0 1 1-6 0 3 2 0 0 1 6 0zM19 16a3 2 0 1 1-6 0 3 2 0 0 1 6 0z',
  Sights:'M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  eat:'M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-3 1-4 5-4 9h4',stay:'M3 19v-8h18v8M3 15h18M6 11V7h12v4',
  travel:'M10.500 21l1.500-6-7-2v-2l7-1 1.500-6.500a1.500 1.500 0 0 1 3 0L15 10l5 1v2l-5 1-2 7z',
  'Cars & Transfers':'M4 17v2h3v-2m10 0v2h3v-2M3 17v-5l2.500-6h13L21 12v5zM3 12h18M6.500 14.500h1M16.500 14.500h1',
  Trains:'M6 4h12v12H6zM6 11h12M9 13.500h.5M14.500 13.500h.5M8 16l-2 4M16 16l2 4',Boats:'M3 15h18l-3 5H6zM12 15V3l6 9h-6',
  star:'M12 3.2l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1-5.4-3-5.4 3 1.1-6.1L3.2 9.6l6.1-.8z'};
// A trip with a plan of its own: what the family starred, added or placed.
function planKept(){
  const source=activeReview?.source;
  return !!(account?.manager&&source?.agenda?.length&&source.days.length&&!(source.archiveRoot&&!source.planScope)&&!source.bookingUnavailable&&!source.planUnavailable);
}
function planOn(){
  return planKept()&&activeReview.source.days.at(-1).date>=new Intl.DateTimeFormat('sv-SE').format(new Date());
}
// Every trip with days has the window. Without planning it shows the itinerary by kind and by day.
function tripWindow(){
  const source=activeReview?.source;
  return !!(source?.agenda?.length&&source.days.length);
}
function planGlyph(name){return svgNode('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},svgNode('path',{d:planIcons[name]}))}
function planPart(x){
  if(x.time)return planParts[x.time<'12:00'?0:x.time<'17:00'?1:2];
  return x.part||planMeals[x.group]?.[0]||'Any Time';
}
function planClock(x){
  return x.time||(x.part?{Morning:'11:30',Afternoon:'16:30',Evening:'21:30'}[x.part]||'99':planMeals[x.group]?.[1]||'99');
}
const lookGroups={...planGroups,stay:[...planGroups.stay,'With Family & Friends'],travel:['Flights','Trains','Cars & Transfers','Boats']};
const lookWords=[['Tours',/\btours?\b|\bguided\b|safari/],['Markets & Shops',/\bmarket|\bshop|bazaar|\bsouk/],['Cultural',/museum|museo|musée|cathedral|basilica|church|temple|mosque|palace|palazzo|castle|château|gallery|monument|abbey|ruins|colosseum|pantheon/],
  ['Entertainment',/concert|theat|opera|\bshow\b|cinema|movie|festival|\bgame\b|\bmatch\b|party|wedding|disney/],['Sights',/\bview|lookout|tower|bridge|square|piazza|plaza|lighthouse/],['Excursions',/\bwalk|beach|\bisland|\bpark\b|garden|\bzoo\b|aquarium|playground|\blake\b/]];
function lookGuess(e){
  if(e.type==='Transportation')return ['travel',{Air:'Flights',Rail:'Trains',Boat:'Boats',Ferry:'Boats'}[e.kind]||'Cars & Transfers'];
  const [tab,group]=planGuess(e),name=e.name.toLowerCase();
  if(tab==='eat')return ['eat',/breakfast|brunch/.test(name)?'Breakfast':/lunch/.test(name)?'Lunch':/dinner|supper/.test(name)?'Dinner':group];
  if(tab==='stay')return [tab,/\bfamily\b|\bfriends?\b|\bhome\b/.test(name)?'With Family & Friends':group];
  return ['do',lookWords.find(([,words])=>words.test(name))?.[0]||{see:'Sights','après':'Entertainment'}[e.kind.toLowerCase()]||'Activities'];
}
// A row nobody has sorted yet still lands in a sensible place.
function planGuess(e){
  const kind=e.kind.toLowerCase();
  if(e.type==='Lodging')return ['stay','Hotels'];
  if(/^(eat|meal)$/.test(kind))return ['eat',!e.start?'Snack / Anytime':e.start<'10:30'?'Breakfast':e.start<'16:00'?'Lunch':'Dinner'];
  return ['do',{see:'Sights',ski:'Activities','après':'Entertainment'}[kind]||'Excursions'];
}
// What Google Maps says about a place, in one line. Hours belong to the planned day.
function placeFacts(p,day){
  if(!p)return '';
  const week=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'],said=day?p.hours?.[week[new Date(day+'T12:00').getDay()]]||'':'';
  // Holiday hours are only right for the week they were read in.
  const near=!p.at||!/\(/.test(said)||Math.abs(new Date(day)-new Date(p.at))<6*864e5;
  return [p.rating?'★ '+p.rating.toFixed(1)+(p.reviews?' ('+p.reviews.toLocaleString('en-US')+')':''):'',p.kind,near?said.replace(/\([^)]*might affect[^)]*\)/,'(holiday hours may differ)'):''].filter(Boolean).join(' · ');
}
function placeLinks(p){
  const map='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.name+', '+p.address)+'&query_place_id='+encodeURIComponent(p.place);
  return [...(/^https:\/\/www\.google\.com\/maps\//.test(p.url)?[]:[{text:'Website',url:p.url}]),{text:'Google Maps',url:map}];
}
function planItems(source,data,{plan,ideas,removed,pics,top},look){
  const offered=[...(ideas.more||[]),...(top?.more||[])];
  const chosen=plan.items||{},sorted=ideas.items||{},seen=new Set(source.agenda.map(e=>e.id));
  const blank={address:'',country:'',date:'',description:'',end:'',endDate:'',endZone:'',image:'',lat:null,lon:null,name:'',notes:'',
    region:'',source:'',sourceUrl:'',start:'',status:'Maybe',type:'Activity',url:'',zone:''};
  const found=new Map(offered.map(m=>[m.id,m]));
  const own=Object.entries(plan.added||{}).filter(([id])=>!seen.has(id)).map(([id,v])=>({...blank,id,name:v.name,town:v.town,
    description:v.about||v.place?.about||'',address:v.place?.address||'',lat:v.place?.lat??null,lon:v.place?.lon??null,
    kind:{do:'Do',eat:'Eat',stay:'Hotel'}[v.tab],type:v.tab==='stay'?'Lodging':'Activity'}));
  const {places}=agendaView(source,[...source.agenda,...removed.filter(e=>!seen.has(e.id)),...own]);
  const regions=eventRegions({...data,places},places),home=new Map();
  const origin=places.find(p=>p.kind==='Air')?.town,every=regions.pop();
  const towns=regions.filter(r=>!(origin&&r.places.every(p=>p.town===origin))).map(r=>{r.places.forEach(p=>home.has(p.id)||home.set(p.id,r.label));return r.label});
  const items=[],byId=new Map(),names=new Map();
  for(const e of every.places){
    const mark=sorted[e.id]||found.get(e.id)||{},to=chosen[e.id]||{},mine=plan.added?.[e.id];
    const ride=e.type==='Transportation';
    if(!look&&ride&&!['Booked','Planned'].includes(e.status)||e.status==='Booked'&&/^check out\b/i.test(e.name)||mark.skip||!look&&!ride&&towns.length&&!home.has(e.id))continue;
    const [tab,group]=mine?[mine.tab,mine.group]:mark.group?[Object.keys(planGroups).find(k=>planGroups[k].includes(mark.group)),mark.group]:lookGuess(e);
    const booked=e.status==='Booked',day=booked||e.status==='Planned'?e.date:'';
    let about=e.description.replace(/\s+/g,' ').replace(/^[^—]{2,60} — /,'');
    about=about.charAt(0).toUpperCase()+about.slice(1);
    const x={id:e.id,name:mark.name||e.name.replace(/^Check in · /,''),tab,group,tier:mark.tier||(mine?'Local Favorites':''),tag:mark.tag||(mark.place?'Top Rated':''),pic:mark.pic||pics?.[e.id]||'',place:mine?.place||mark.place,
      source:mark.source||'',url:mark.url||'',part:to.part??mark.part??'',time:e.start,town:ride?source.days.find(d=>d.date===e.date)?.locations.find(n=>towns.includes(n))||'':home.get(e.id)||'',day,booked,star:booked||!!day||!!to.star,gone:!booked&&!!to.gone,
      about,address:e.address,links:mine?.place?placeLinks(mine.place):e.links,lat:e.lat,lon:e.lon,tips:[],also:[],into:mark.into,mine:!!mine&&e.id.startsWith('own-')};
    if(x.about.toLowerCase()===x.name.toLowerCase())x.about='';
    items.push(x);byId.set(x.id,x);
  }
  const keep=[];
  for(const x of items){
    let to=byId.get(x.into);
    const key=[x.town,x.tab,x.name.toLowerCase()].join('|'),first=names.get(key);
    if(!to&&first&&!x.mine)to=first;
    else if(!to)names.set(key,x);
    if(!to||to===x||x.booked&&!to.booked&&to.day){keep.push(x);continue}
    // Two real days stay two entries in the plan, with one card in the list.
    if(x.about&&x.into)to.tips.push((to.name.includes(x.name)?'':x.name+': ')+x.about);
    if(x.day&&to.day&&x.day!==to.day){x.twin=to;keep.push(x);continue}
    if(x.booked&&!to.booked){Object.assign(to,{booked:true,bookedId:x.id,day:x.day,time:x.time,star:true,gone:false})}
    else if(x.day&&!to.day&&!to.booked)Object.assign(to,{day:x.day,time:to.time||x.time,star:true});
    if(x.day&&!x.booked)to.also.push(x.id);
    if(!hasPoint(to)&&hasPoint(x))Object.assign(to,{lat:x.lat,lon:x.lon});
    if(!to.about)to.about=x.about;
  }
  const more=offered.filter(m=>!plan.added?.[m.id]&&!keep.some(x=>x.town===m.town&&x.name.toLowerCase()===m.name.toLowerCase()));
  // Looking back, a town is offered when something happened there.
  return {items:keep,towns:look?towns.filter(t=>keep.some(x=>x.town===t&&x.tab!=='travel')):towns,more};
}
let planShown=null;
function openPlan(kind,opener){
  if(planShown?.host.isConnected)return;
  const look=!planOn(),{source,data}=activeReview,scope=source.planScope||requested,{signal}=guideLife,entry=opener?.closest?.('.entry');
  const closeButton=crossButton('plan-close','Close',()=>host.close()),body=el('div','plan-loading',el('p','','Loading your plan…')),title='Plan';
  const host=attr(el('dialog','plan-window'+(look?' look-back':''),el('header','plan-head',attr(el('h2','',title),{id:'plan-heading'}),closeButton),body),{'aria-labelledby':'plan-heading'});
  planShown={host};
  document.body.append(host);
  let changed=false,saving=Promise.resolve();
  const leave=()=>{if(host.open)host.close();host.remove()};
  signal.addEventListener('abort',leave,{once:true});
  for(const type of ['popstate','hashchange'])window.addEventListener(type,()=>{
    if(!['#map','#stays'].includes(location.hash)&&host.open&&host.dataset.hash)host.close();
  },{signal});
  if(['#map','#stays'].includes(location.hash))host.dataset.hash='yes';
  host.addEventListener('close',async()=>{
    planShown=null;host.remove();
    if(['#map','#stays'].includes(location.hash))history.replaceState(history.state,'',location.pathname+location.search);
    if(opener?.isConnected)opener.focus({preventScroll:true});
    await saving.catch(()=>{});
    if(!changed||signal.aborted)return;
    try{
      // A trip made from its bookings is drawn again as a whole.
      if(source.planScope){
        if(!planShown&&!document.querySelector('dialog[open]'))navigate(new URL(location.pathname,location.origin),false);
        return;
      }
      const model=await accessRequest('model',{scope},signal),top=scrollY;
      if(signal.aborted||planShown||document.querySelector('dialog[open]'))return;
      render(scope,model);
      scrollTo(0,top);
    }catch(error){if(!signal.aborted&&[401,403].includes(error.status))invalidate()}
  });
  host.showModal();
  const tab=kind==='stays'?'eat':'do',date=entry?.dataset.date||'';
  const bare={plan:{},ideas:{},removed:[]};
  if(look&&!planKept())return fillPlan({host,closeButton,body,scope,signal,source,data,saved:bare,tab,date,look});
  accessRequest('ri/plan',{scope},signal).then(saved=>{
    if(!host.open)return;
    if(look)return fillPlan({host,closeButton,body,scope,signal,source,data,saved,tab,date,look});
    fillPlan({host,closeButton,body,scope,signal,source,data,saved,tab,date,ask:message=>accessRequest('ri/plan',{scope,...message},signal),
      save(message){changed=true;
      // One at a time and in order. A failed change must not hold up the next one.
      return saving=saving.catch(()=>{}).then(()=>accessRequest('ri/plan',{scope,...message},signal));}});
  }).catch(error=>{
    if(signal.aborted)return;
    if([401,403].includes(error.status))return invalidate();
    body.replaceChildren(el('p','','Couldn’t load your plan. Close this window and try again.'));
  });
}
function fillPlan({host,closeButton,body,signal,source,data,saved,tab,date,save,ask,look}){
  const {items,towns,more}=planItems(source,data,saved,look),everywhere='Everywhere',groupsOf=lookGroups,tabs=planTabs;
  // Travel is booked elsewhere, so its rows are only read here, as every row is once the trip is over.
  const fixed=x=>look||x.tab==='travel';
  if(look&&!items.some(x=>x.tab===tab))tab=tabs.find(([k])=>items.some(x=>x.tab===k))?.[0]||'do';
  const short=iso=>formatDay(iso).split(',')[0]+' '+Number(iso.slice(8)),weekend=iso=>[0,6].includes(new Date(iso+'T12:00').getDay());
  const dayTown=iso=>source.days.find(d=>d.date===iso)?.locations.map(n=>towns.includes(n)&&n).find(Boolean);
  let town=look?everywhere:(date&&dayTown(date))||towns[0]||everywhere,stage='',view='list',find='',held=null,step='ideas',toastTimer;
  const allDays=source.days.map(d=>d.date);
  const days=()=>{
    // Looking back, only days with something on them.
    if(look){const own=new Set(here().map(x=>x.day));return allDays.filter(d=>own.has(d))}
    if(town===everywhere)return allDays;
    const own=new Set(source.days.filter(d=>d.locations.includes(town)).map(d=>d.date));
    items.forEach(x=>{if(x.town===town&&x.day&&!x.gone)own.add(x.day)});
    return own.size?allDays.filter(d=>own.has(d)):allDays;
  };
  const here=()=>items.filter(x=>(town===everywhere||x.town===town||x.tab==='travel'&&!x.town)&&!x.gone);
  const state=x=>x.booked?'booked':x.day?'planned':x.star?'starred':'idea';
  const pressed=(node,yes)=>attr(node,{'aria-pressed':String(!!yes)});
  const named=(node,label)=>attr(node,{'aria-label':label,title:label});
  const tabsRow=attr(el('div','plan-tabs'),{role:'group','aria-label':'What to plan'}),townsRow=attr(el('div','plan-towns'),{role:'group','aria-label':'Town'});
  const funnel=attr(el('div','plan-funnel'),{role:'group','aria-label':'Step'}),steps=attr(el('div','plan-steps'),{role:'group','aria-label':'Step'});
  const search=attr(el('input','plan-find'),{type:'search',placeholder:'Find a place','aria-label':'Find a place'});
  const views=attr(el('div','plan-view'),{role:'group','aria-label':'View'}),addOwn=button('plan-tool','+ Add your own',e=>ownForm(e.currentTarget));
  const wanted=()=>more.filter(m=>m.tab===tab&&(town===everywhere||m.town===town));
  // A few researched places at a time. They stay suggestions until someone stars, plans or removes them.
  const moreIdeas=button('plan-tool plan-fresh','',()=>{
    items.forEach(x=>{x.fresh=false});
    const next=wanted().slice(0,5);
    next.forEach(m=>{more.splice(more.indexOf(m),1);items.push({tier:'',tag:m.place?'Top Rated':'',...m,pic:m.pic||'',part:'',time:'',day:'',booked:false,star:false,gone:false,fresh:true,
      address:m.place?.address||'',links:m.place?placeLinks(m.place):[],lat:m.place?.lat??null,lon:m.place?.lon??null,tips:[],also:[],mine:false})});
    stage='';view='list';find=search.value='';step='ideas';draw();ideas.scrollTop=main.scrollTop=0;
    say(next.length+(next.length===1?' new idea':' new ideas')+(wanted().length?'':'. That’s all we have here for now'));
  });
  // Top-rated places are read again each week while a trip is near, or when asked. A finished trip never asks.
  const again=button('plan-tool plan-again','',()=>refreshTop(true));
  let topAt=saved.top?.at||0;
  function tellTop(busy){
    show(again,!look&&tab!=='travel'&&saved.top?.open);
    again.disabled=busy;
    again.replaceChildren(busy?'Finding top-rated…':topAt?'Updated '+new Date(topAt*1000).toLocaleDateString('en-US',{month:'short',day:'numeric'}):'Find top-rated',el('span','plan-turn','↻'));
    named(again,busy?'Finding top-rated places':'Refresh top-rated places');
  }
  async function refreshTop(asked){
    tellTop(true);
    try{
      const {top}=await ask({fresh:asked}),same=top.at===topAt;
      if(signal.aborted)return;
      const known=new Set(items.map(x=>x.id)),names=new Set([...items,...more.filter(m=>!m.place)].map(x=>x.name.toLowerCase()));
      if(!same){
        for(let i=more.length;i--;)if(more[i].place)more.splice(i,1);
        more.push(...top.more.filter(m=>!known.has(m.id)&&!saved.plan.added?.[m.id]&&!names.has(m.name.toLowerCase())));
        topAt=top.at;
      }
      tellTop(false);draw();
      if(asked)say(same?'Already up to date. Try again in an hour.':'Top-rated places are up to date');
    }catch(error){
      if(signal.aborted)return;
      if([401,403].includes(error.status))return invalidate();
      tellTop(false);if(asked)say(error.status===429?'No searches left this month.':'Couldn’t refresh. Try again later.');
    }
  }
  const ideas=el('div','plan-ideas'),column=attr(el('aside','plan-days'),{'aria-label':'Days'}),main=el('div','plan-main',ideas,column);
  const menu=show(el('div','plan-menu'),false),toast=show(attr(el('div','plan-toast'),{role:'status'}),false);
  host.querySelector('.plan-head').append(tabsRow,townsRow,closeButton);
  body.replaceWith(el('div','plan-bar',...(look?[funnel,search,views]:[funnel,moreIdeas,again,addOwn,search,views])),steps,main,menu,toast);
  search.addEventListener('input',()=>{find=search.value.trim().toLowerCase();draw()});
  tellTop(false);
  if(!look&&saved.top?.due)refreshTop(false);

  function say(message,undo){
    clearTimeout(toastTimer);
    toast.replaceChildren(el('span','',message),...(undo?[button('','Undo',()=>{show(toast,false);undo()})]:[]));
    show(toast,true);toastTimer=setTimeout(()=>show(toast,false),4800);
  }
  function change(x,to,message){
    const was=Object.fromEntries(Object.keys(to).map(k=>[k,x[k]]));
    if(Object.keys(to).every(k=>was[k]===to[k]))return;
    Object.assign(x,to);draw();
    const send=values=>Promise.all([x.id,...('day' in values?x.also:[])].map(id=>save({id,set:values})));
    const failed=error=>{
      if(signal.aborted)return;
      if([401,403].includes(error.status))return invalidate();
      Object.assign(x,was);draw();say('That didn’t save. Check your connection and try again.');
    };
    send(to).catch(failed);
    if(message)say(message,()=>{const now={...to};Object.assign(x,was);draw();send(was).catch(error=>{Object.assign(x,now);draw();if([401,403].includes(error.status))invalidate();else say('That didn’t save. Try again.')})});
  }
  const put=(x,day,part)=>{
    const to={day,star:true,gone:false};
    if(!x.time&&part)to.part=part;
    const at=planPart({...x,...to});
    change(x,to,x.name+' is on '+formatDay(day)+(at==='Any Time'?'':', '+at.toLowerCase()));
  };
  const wait=x=>change(x,{day:'',star:true},x.name+' is starred, no day yet');
  const drop=x=>change(x,{day:'',star:false},x.name+' is back in ideas');
  const nuke=x=>change(x,{gone:true},x.name+' is removed');

  let menuOpener;
  function closeMenu(restore){
    if(menu.hidden)return;
    show(menu,false);menu.replaceChildren();
    if(restore&&menuOpener?.isConnected)menuOpener.focus({preventScroll:true});
  }
  function openMenu(at,...children){
    closeMenu();show(toast,false);
    menuOpener=at;menu.replaceChildren(...children.filter(Boolean));show(menu,true);
    const box=at.getBoundingClientRect();
    menu.style.left=Math.max(8,Math.min(box.left,innerWidth-menu.offsetWidth-16))+'px';
    menu.style.top=Math.max(8,Math.min(box.bottom+4,innerHeight-menu.offsetHeight-12))+'px';
    (menu.querySelector('input,.plan-dates button')||menu.firstChild).focus({preventScroll:true});
  }
  host.addEventListener('pointerdown',e=>{if(!menu.hidden&&!menu.contains(e.target)&&!menuOpener?.contains(e.target))closeMenu()},true);
  host.addEventListener('cancel',e=>{if(!menu.hidden){e.preventDefault();closeMenu(true)}});
  host.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){e.preventDefault();e.stopPropagation();closeMenu(true)}});
  function pickDay(x,at){
    if(menuOpener===at&&!menu.hidden)return closeMenu(true);
    let part=planPart(x);
    const parts=x.time?null:attr(el('div','plan-parts',planParts.map(name=>pressed(button('',name,e=>{
      part=name;
      for(const node of e.currentTarget.parentNode.children)pressed(node,node===e.currentTarget);
      if(x.day){closeMenu();put(x,x.day,name)}
    }),name===part))),{role:'group','aria-label':'Time of day'});
    const planned=iso=>items.filter(i=>i.day===iso&&!i.gone).length;
    openMenu(at,parts,el('div','plan-dates',days().map(iso=>button(weekend(iso)?'weekend':'',
      [el('span','',formatDay(iso)),el('small','',iso===x.day?'Now':planned(iso)?planned(iso)+' planned':'Free')],()=>{closeMenu();put(x,iso,part)}))),
      x.day?button('','Take off this day',()=>{closeMenu();wait(x)}):null,x.star?button('','Remove from plan',()=>{closeMenu();drop(x)}):null);
  }
  // A few matches from Google Maps. Nothing is kept until one is picked.
  async function lookUp(at,q,near,pick,keep){
    const list=attr(el('div','plan-matches',el('p','plan-none','Looking up '+q+'…')),{'aria-live':'polite'}),typed=keep?button('plan-typed',keep,()=>pick(null)):null;
    openMenu(at,list,typed);
    let places=null;
    try{places=(await ask({look:{q,town:near}})).places}
    catch(error){
      if(signal.aborted)return;
      if([401,403].includes(error.status))return invalidate();
      if(list.isConnected)list.replaceChildren(el('p','plan-none',error.status===429?'No lookups left this month.':'Couldn’t look it up. Try again later.'));
      return;
    }
    if(!list.isConnected)return;
    list.replaceChildren(...(places.length?places.map((p,i)=>button('plan-match',[face({pic:p.pic,group:'Sights'}),el('span','',el('b','',p.name),el('small','',placeFacts(p)),el('small','',p.address))],()=>pick({q,town:near,pick:i}))):[el('p','plan-none','No match on Google Maps.')]));
    const box=at.getBoundingClientRect();
    if(innerWidth>860)menu.style.top=Math.max(8,Math.min(box.bottom+4,innerHeight-menu.offsetHeight-12))+'px';
    list.querySelector('button')?.focus({preventScroll:true});
  }
  const filled=(x,{place,pic})=>Object.assign(x,{name:place.name,place,pic,about:x.about||place.about,address:place.address,links:placeLinks(place),lat:place.lat,lon:place.lon});
  const fillIn=(x,at)=>lookUp(at,x.name,x.town||(town===everywhere?towns[0]||'':town),async place=>{
    closeMenu(true);say('Filling in '+x.name+'…');
    try{filled(x,await save({id:x.id,place}));draw();say(x.name+' is filled in')}
    catch(error){if(signal.aborted)return;if([401,403].includes(error.status))return invalidate();say('That didn’t save. Try again.')}
  });
  function ownForm(at){
    if(menuOpener===at&&!menu.hidden)return closeMenu(true);
    const name=attr(el('input'),{maxlength:80,required:'',autocomplete:'off'}),group=el('select'),where=el('select');
    group.append(...planGroups[tab].map(g=>new Option(g,g)));if(tab==='eat')group.value='Dinner';
    where.append(...towns.map(t=>new Option(t,t)));if(town!==everywhere)where.value=town;
    const go=attr(button('plan-save','Look up',()=>{}),{type:'submit'});
    const form=el('form','',el('label','','Name',name),el('label','','Type',group),towns.length>1?el('label','','Town',where):null,go);
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      if(go.disabled)return;
      const add={name:name.value.trim(),tab,group:group.value,town:where.value||towns[0]||'',about:''};
      if(!/\p{L}/u.test(add.name)){name.setCustomValidity('Type a name.');name.reportValidity();name.setCustomValidity('');return}
      lookUp(at,add.name,add.town,async place=>{
      closeMenu();say('Adding '+add.name+'…');
      try{
        const got=await save({add,...(place?{place}:{})}),made=got.saved;
        items.push({id:made.id,...add,tier:'Local Favorites',tag:'',pic:'',part:'',time:'',day:'',booked:false,star:true,gone:false,address:'',links:[],lat:null,lon:null,tips:[],also:[],mine:true});
        const x=items.at(-1);
        if(got.place)filled(x,got);
        stage='';draw();say(x.name+' is added and starred');
      }catch(error){
        if(signal.aborted)return;
        if([401,403].includes(error.status))return invalidate();
        say('That didn’t save. Try again.');
      }
      },'Add “'+add.name+'” as typed');
    });
    openMenu(at,form);
  }

  // Looking back, a date opens that day in the itinerary.
  function visit(iso){
    host.close();
    setTimeout(()=>{
      const entry=document.getElementById('day-'+iso),fold=entry?.querySelector('.disclose');
      if(entry?.hidden)document.querySelector('.tab-strip [data-filter]')?.click();
      if(fold?.getAttribute('aria-expanded')==='false')fold.click();
      const jump=document.querySelector('.date-day[data-date="'+iso+'"]');
      jump?jump.click():entry?.scrollIntoView({block:'start'});
      fold?.focus({preventScroll:true});
    });
  }
  function drag(node,x){
    if(x.booked||fixed(x))return node;
    node.draggable=true;
    node.addEventListener('dragstart',e=>{held=x;e.dataTransfer.setData('text/plain',x.name);e.dataTransfer.effectAllowed='move';setTimeout(()=>host.classList.add('dragging'))});
    node.addEventListener('dragend',()=>{held=null;host.classList.remove('dragging');host.querySelectorAll('.over').forEach(n=>n.classList.remove('over'))});
    return node;
  }
  function target(node,accept){
    let depth=0;
    node.addEventListener('dragenter',e=>{if(held){e.preventDefault();depth++;node.classList.add('over')}});
    node.addEventListener('dragover',e=>{if(held)e.preventDefault()});
    node.addEventListener('dragleave',()=>{if(--depth<=0){depth=0;node.classList.remove('over')}});
    node.addEventListener('drop',e=>{
      e.preventDefault();e.stopPropagation();host.classList.remove('dragging');node.classList.remove('over');depth=0;
      const x=held;held=null;if(x)accept(x);
    });
    return node;
  }
  function face(x){
    const node=el('span','plan-pic'),seen=look&&placePictures.get(x.id);
    if(seen){node.append(attr(photoPicture(seen.number,seen.p,true),{alt:'',draggable:'false'}));return node}
    if(/^data:image\/jpeg;base64,/.test(x.pic))node.append(attr(el('img'),{src:x.pic,alt:'',draggable:'false'}));
    else node.append(planGlyph(planIcons[x.group]?x.group:planIcons[x.tab]?x.tab:'travel'));
    return node;
  }
  const open=new Set();
  function card(x){
    const s=state(x),booking=matchedBookings.get(x.bookedId||x.id);
    const star=named(button('plan-star',planGlyph('star'),()=>s==='idea'?wait(x):drop(x)),x.booked?x.name+' is booked':s==='idea'?'Star '+x.name:'Remove star from '+x.name);
    star.disabled=x.booked;pressed(star,s!=='idea');
    const twins=items.filter(i=>i.twin===x&&!i.gone&&i.day).length,when=x.day?short(x.day)+(twins?' +'+twins:''):'';
    const act=fixed(x)&&!(x.booked&&booking)?x.day?attr(button('plan-day',when,()=>visit(x.day)),{'aria-label':'Open '+formatDay(x.day)}):null:x.booked?button('plan-day booked','Booked '+when,()=>booking&&bookingDialog(booking)):
      attr(button('plan-day',when||'Add to day',e=>pickDay(x,e.currentTarget)),{'aria-label':(x.day?'Change the day of ':'Add to day: ')+x.name});
    if(!fixed(x)&&x.booked&&!booking)act.disabled=true;
    const more=el('div','plan-more',field('p','',x.address),sources(x.links)),shown=open.has(x.id);
    const name=attr(button('plan-name',x.name,()=>{
      const now=!open.has(x.id);now?open.add(x.id):open.delete(x.id);
      show(more,now);name.setAttribute('aria-expanded',String(now));node.classList.toggle('open',now);
    }),{'aria-expanded':String(shown)});
    show(more,shown);
    const tips=x.tips.length?el('details','plan-tips',el('summary','',x.tips.length+(x.tips.length===1?' tip':' tips')+' for here'),x.tips.map(t=>el('p','',t))):null;
    const node=attr(el('div','plan-item '+s+(fixed(x)?' read':'')+(shown?' open':''),fixed(x)?null:star,face(x),
      el('div','plan-text',el('div','plan-title',name,x.tag?el('span','plan-tag',x.tag):null,x.mine?el('span','plan-tag yours','Yours'):null,
          x.mine&&!x.place&&!look&&saved.top?.open?attr(button('text-link plan-look','Look up',e=>fillIn(x,e.currentTarget)),{'aria-label':'Look up '+x.name}):null),
        x.place?field('div','plan-facts',placeFacts(x.place,x.day)):null,
        field('div','plan-about',[fixed(x)?x.time:'',x.about||(shown?'':x.address)].filter(Boolean).join(' · ')),x.source?el('div','plan-from','From ',link(x.source,x.url)):null,tips,more),
      el('div','plan-end',act,s==='idea'&&!fixed(x)?named(button('plan-off','×',()=>nuke(x)),'Remove '+x.name+' from ideas'):null)),{'data-event':x.id});
    return drag(node,x);
  }
  function chip(x){
    const booking=matchedBookings.get(x.bookedId||x.id);
    if(fixed(x))return attr(el('div','plan-chip '+state(x),face(x),attr(button('plan-label',[x.time?el('b','',x.time):null,x.name].filter(Boolean),()=>visit(x.day)),x.day?{}:{disabled:''}),
      x.booked?booking?named(button('plan-booked','BOOKED',()=>bookingDialog(booking)),'Booking details for '+x.name):el('span','plan-booked','BOOKED'):null),{'data-event':x.id});
    const label=el('span','plan-label',x.day&&x.time?el('b','',x.time):null,x.name);
    const off=x.booked?booking?named(button('plan-booked','BOOKED',()=>bookingDialog(booking)),'Booking details for '+x.name):el('span','plan-booked','BOOKED'):
      named(button('plan-off','×',()=>x.day?wait(x):drop(x)),x.day?'Take '+x.name+' off this day':'Remove '+x.name);
    return attr(drag(el('div','plan-chip '+state(x),face(x),x.booked?label:named(button('plan-label',[...label.childNodes],e=>pickDay(x,e.currentTarget)),'Move '+x.name),
      x.day?null:button('plan-day','Add to day',e=>pickDay(x,e.currentTarget)),off),x),{'data-event':x.id});
  }
  const count=(title,n,hint)=>el('h3','',title,el('small','',n+(hint?' · '+hint:'')));
  const cards=list=>el('div','plan-list',[...list].sort((a,b)=>look?(a.day+planClock(a)<b.day+planClock(b)?-1:1):(state(a)==='idea')-(state(b)==='idea')).map(card));
  function byType(list){
    let side='';
    return groupsOf[tab].flatMap(group=>{
      const some=list.filter(x=>x.group===group);
      if(!some.length)return [];
      const now=planSeen.has(group)?'See':'Do',top=tab==='do'&&now!==side?[el('p','plan-side',side=now)]:[];
      const tiers=tab==='eat'?['',...planTiers].map(t=>[t,some.filter(x=>x.tier===t)]).filter(t=>t[1].length):[['',some]];
      return [...top,el('section','',count(group,some.length,planHints[group]),tiers.flatMap(([t,xs])=>[t?el('p','plan-tier',t):null,cards(xs)]))];
    });
  }
  const inOrder=(a,b)=>planClock(a)<planClock(b)?-1:planClock(a)>planClock(b)?1:0;
  const split=list=>planParts.map(p=>[p,list.filter(x=>planPart(x)===p).sort(inOrder)]);
  const byDay=list=>days().map(iso=>[iso,list.filter(x=>x.day===iso)]).filter(g=>g[1].length).map(([iso,xs])=>
    el('section','',count(formatDay(iso),xs.length),split(xs).filter(g=>g[1].length).flatMap(([p,ys])=>[el('p','plan-tier',p),el('div','plan-list',ys.map(card))])));
  let atlas=null;
  function mapView(list){
    const mapped=list.filter(hasPoint),key=mapped.map(x=>x.id+state(x)).join();
    if(!mapped.length)return [el('p','plan-none','No mapped places here yet.')];
    if(atlas?.key!==key){
      const chosen=el('div','plan-chosen',el('p','plan-none','Pick a pin to see the place.'));
      const points=mapped.map((x,i)=>({name:x.name,lat:x.lat,lon:x.lon,index:i+1,status:{booked:'Booked',planned:'Planned'}[state(x)]||'Maybe'}));
      atlas={key,nodes:[eventAtlas(points,i=>{chosen.replaceChildren(card(mapped[i-1]));chosen.scrollIntoView({block:'nearest'})}),chosen,
        mapped.length<list.length?el('p','plan-none',list.length-mapped.length+' more without a pin. They are in the list.'):null].filter(Boolean)};
    }
    return atlas.nodes;
  }
  function draw(){
    const every=here(),all=every.filter(x=>x.tab===tab),listed=all.filter(x=>!x.twin),focused=document.activeElement;
    const focusKey=focused?.closest?.('[data-event]')&&[focused.closest('[data-event]').dataset.event,focused.className];
    const kept=[ideas.scrollTop,column.scrollTop,main.scrollTop],top=()=>{ideas.scrollTop=main.scrollTop=0};
    tabsRow.replaceChildren(...tabs.map(([k,label])=>pressed(button('',label,()=>{tab=k;step='ideas';draw();top()}),k===tab)));
    const choose=name=>{town=name;stage='';draw();top();column.scrollTop=0},options=towns.length>1?[...towns,everywhere]:[];
    if(options.length>(!look?5:innerWidth>1000?4:0)){
      const select=attr(el('select'),{'aria-label':'Town'});
      select.append(...options.map(t=>new Option(t,t)));select.value=town;
      select.addEventListener('change',()=>choose(select.value));
      if(!townsRow.contains(focused))townsRow.replaceChildren(select);
    }else townsRow.replaceChildren(...(look?[...options.slice(-1),...options.slice(0,-1)]:options.slice(0,-1)).map(t=>pressed(button('',t,()=>choose(t)),t===town)));
    const total={'':listed.length,starred:listed.filter(x=>state(x)==='starred').length,planned:all.filter(x=>x.day).length,booked:all.filter(x=>x.booked).length};
    funnel.replaceChildren(...[['','Everything'],['starred','Starred'],['planned','On a day'],['booked','Booked']].map(([k,label])=>
      pressed(button('',[el('b','',String(total[k])),label],()=>{stage=k;draw();top()}),k===stage)));
    const waiting=every.filter(x=>state(x)==='starred');
    host.dataset.step=step;
    steps.replaceChildren(...(look?[['ideas','Ideas',listed.length],['days','Days',every.filter(x=>x.day).length]]:[['ideas','Ideas',listed.length],['starred','Starred',waiting.length],['days','Days',every.filter(x=>x.day).length]]).map(([k,label,n])=>
      pressed(button('',[label,el('b','',String(n))],()=>{step=k;draw();top()}),k===step)));
    views.replaceChildren(...[['list','List'],['map','Map']].map(([k,label])=>pressed(button('',label,()=>{view=k;step='ideas';draw();top()}),k===view)));
    const pool=stage==='planned'||stage==='booked'?all:listed;
    const list=pool.filter(x=>(!stage||(stage==='planned'?!!x.day:state(x)===stage))&&(!find||(x.name+' '+x.about+' '+x.tag).toLowerCase().includes(find)));
    ideas.classList.toggle('flat',!!stage);
    show(addOwn,!look&&tab!=='travel');show(again,!look&&tab!=='travel'&&saved.top?.open);
    const left=look?0:wanted().length;show(moreIdeas,left);moreIdeas.replaceChildren(planGlyph('star'),'More ideas',el('small','',String(left)));
    const parts=view==='map'?mapView(list):stage==='planned'||stage==='booked'?byDay(list):byType(list.filter(x=>!x.fresh));
    const fresh=view==='list'&&!stage?list.filter(x=>x.fresh):[];
    if(fresh.length)parts.unshift(el('section','plan-new',count('New Ideas',fresh.length),cards(fresh)));
    if(!look&&view==='list'&&!stage&&!find){
      const none=(planGroups[tab]||[]).filter(g=>!listed.some(x=>x.group===g)),gone=items.filter(x=>x.gone&&x.tab===tab&&(town===everywhere||x.town===town));
      if(none.length)parts.push(el('p','plan-note','Nothing here yet: '+none.join(', ')+'.'));
      if(gone.length)parts.push(el('details','plan-note',el('summary','',gone.length+' removed'),
        gone.map(x=>el('div','',x.name+' ',button('plan-day','Put back',()=>change(x,{gone:false},x.name+' is back'))))));
    }
    ideas.replaceChildren(...(parts.length?parts:[el('p','plan-none',stage==='starred'?'Nothing starred here. Star the ideas you like, then give them a day.':find?'Nothing matches “'+search.value.trim()+'”.':'Nothing here yet.')]));
    column.replaceChildren(look?waiting.length?el('section','plan-tray',el('h3','','Starred, No Day Yet',el('small','',String(waiting.length))),waiting.map(chip)):'':target(el('section','plan-tray',el('h3','','Starred, No Day Yet',el('small','',String(waiting.length))),
      waiting.length?waiting.map(chip):el('p','plan-hint','Star an idea to keep it here until you pick a day.')),wait),
      ...days().map(iso=>{
        const xs=every.filter(x=>x.day===iso),away=[...new Set(items.filter(x=>x.day===iso&&!x.gone&&x.town&&x.town!==town).map(x=>x.town))];
        return attr(target(el('section','plan-date'+(weekend(iso)?' weekend':''),el('h3','',formatDay(iso),el('small','',xs.length?String(xs.length):look?'':town!==everywhere&&away.length?'In '+away.join(' & '):'Free')),
          split(xs).map(([p,ys])=>target(el('div','plan-part'+(ys.length?'':' empty'),el('p','plan-when',p),ys.map(chip)),x=>put(x,iso,p)))),x=>put(x,iso)),{'data-date':iso});
      }));
    [ideas.scrollTop,column.scrollTop,main.scrollTop]=kept;
    if(focusKey&&!host.contains(document.activeElement)||focusKey&&document.activeElement===document.body){
      const again=host.querySelector('[data-event="'+focusKey[0]+'"]');
      [...(again?.querySelectorAll('button')||[])].find(b=>b.className===focusKey[1]&&!b.disabled)?.focus({preventScroll:true});
    }
  }
  if(!look)target(ideas,x=>{if(state(x)!=='idea')drop(x)});
  draw();
  if(date){
    const spot=column.querySelector('[data-date="'+date+'"]');
    if(spot)column.scrollTop=spot.offsetTop-column.offsetTop-8;
  }
  closeButton.focus({preventScroll:true});
}
// The days of a trip in one row, under the guide's own bar. The day in view carries its name. A trip under way opens at today.
let stripWatch=null;
function dateStrip(data) {
  stripWatch?.abort();
  const nav=document.querySelector('main>.filters'),itinerary=document.querySelector('.itinerary');
  if(!nav||!itinerary||data.days.length<2)return;
  const {signal}=stripWatch=new AbortController();
  guideLife.signal.addEventListener('abort',()=>stripWatch?.abort(),{once:true,signal});
  const today=new Intl.DateTimeFormat('sv-SE').format(new Date()),entry=date=>document.getElementById('day-'+date);
  const row=el('div','date-row'),strip=attr(el('nav','date-strip',row),{'aria-label':'Days'}),buttons=new Map();
  let month='';
  for(const d of data.days) {
    const at=new Date(d.date+'T12:00:00'),name=at.toLocaleDateString('en-US',{month:'long'});
    if(name!==month)row.append(el('span','date-month',month=name));
    const node=attr(button('date-day',[el('span','',String(at.getDate())),el('span','date-name',' · '+d.title)],()=>{
      if(entry(d.date)?.hidden)document.querySelector('.tab-strip [data-filter]')?.click();
      hold(d.date);
    }),{'aria-label':formatDay(d.date)+', '+d.title,'data-date':d.date});
    node.classList.toggle('today',d.date===today);
    node.classList.toggle('gone-by',d.date<today&&data.days.at(-1).date>=today);
    buttons.set(d.date,node);
    row.append(node);
  }
  nav.after(strip);
  let shown='',held='',timer;
  const seen=()=>{
    const line=strip.getBoundingClientRect().bottom+24;
    let now='';
    for(const node of itinerary.querySelectorAll('.entry:not([hidden])')) {
      if(now&&node.getBoundingClientRect().top>line)break;
      now=node.dataset.date;
    }
    return held||now;
  };
  const mark=()=>{
    const now=seen();
    if(now===shown)return;
    buttons.get(shown)?.removeAttribute('aria-current');
    shown=now;
    const node=buttons.get(now);
    if(!node)return;
    node.setAttribute('aria-current','date');
    row.scrollLeft=node.offsetLeft-(row.clientWidth-node.offsetWidth)/2;
  };
  // Photos and bookings arrive after the page and push the days down. Stay on the chosen day until the reader moves.
  const settle=()=>{
    const node=held&&entry(held);
    if(node&&!node.hidden)node.scrollIntoView({block:'start',behavior:'instant'});
    mark();
  };
  function hold(date){
    held=date;clearTimeout(timer);timer=setTimeout(release,9000);
    settle();
  }
  function release(){if(held){held='';mark()}}
  for(const type of ['wheel','touchmove','keydown'])addEventListener(type,release,{passive:true,signal});
  addEventListener('pointerdown',e=>{if(!strip.contains(e.target))release()},{capture:true,signal});
  let queued=0;
  addEventListener('scroll',()=>{queued||=requestAnimationFrame(()=>{queued=0;if(!signal.aborted)mark()})},{passive:true,signal});
  const grow=new ResizeObserver(settle);
  grow.observe(itinerary);
  signal.addEventListener('abort',()=>{grow.disconnect();clearTimeout(timer)},{once:true});
  const open=itinerary.querySelector('.entry.expanded');
  if(document.querySelector('dialog[open]'))mark();
  else if(open)hold(open.dataset.date);
  else if(!location.hash&&today>data.days[0].date&&buttons.has(today))hold(today);
  else mark();
}
// A manager changes the header picture: a search of the web, or the same icon on any trip photo.
const pictureGlyph=()=>svgNode('svg',{viewBox:'0 0 24 24','aria-hidden':'true',class:'glyph'},svgNode('path',{d:'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.500 9h.01'}));
function creditCover(photo) {
  const credits=document.querySelector('footer details');
  if(!credits)return;
  credits.querySelector('.cover-credit')?.remove();
  show(credits,true);
  credits.append(el('p','cover-credit',rich(coverCredit(photo))));
}
// The first tap asks, in place, with an x to cancel. Only a second, separate tap acts. A tap anywhere else cancels.
function twoTaps(cls,node,ask,act) {
  let off=null,since=0;
  const wrap=el('span',cls,node,crossButton('ask-no','Cancel',()=>{wrap.calm();node.focus({preventScroll:true})}));
  wrap.calm=()=>{if(!off)return;off.abort();off=null;wrap.classList.remove('asking');ask(false)};
  node.addEventListener('click',()=>{
    if(off){if(Date.now()-since>350){wrap.calm();act()}return}
    if(wrap.closest('.busy'))return;
    off=new AbortController();since=Date.now();wrap.classList.add('asking');ask(true);
    document.addEventListener('pointerdown',e=>{if(!wrap.contains(e.target))wrap.calm()},{capture:true,signal:off.signal});
  });
  return wrap;
}
async function wearCover(id,signal) {
  if(!id) {
    // An upcoming guide brings its own picture.
    const image=document.querySelector('.hero .cover img'),{src,alt,low,high}=image.guideCover,hero=document.querySelector('.hero');
    image.src=src;image.alt=alt;hero.classList.toggle('low-horizon',low);hero.classList.toggle('high-horizon',high);
    document.querySelector('footer .cover-credit')?.remove();
    return;
  }
  const photo=await coverRequest(id,signal);
  if(signal.aborted)return;
  frameCover(photo);applyCover(document.querySelector('.hero .cover img'),photo);creditCover(photo);
}
function coverPicker(record,signal) {
  const hero=document.querySelector('.hero');
  const image=hero?.querySelector('.cover img');
  if(!image||!account?.manager||!record?.key)return;
  image.guideCover??={src:image.src,alt:image.alt,low:hero.classList.contains('low-horizon'),high:hero.classList.contains('high-horizon')};
  hero.querySelector('.cover-try')?.remove();
  const word=el('span','cover-word'),open=attr(button('cover-pick',[pictureGlyph(),word],()=>{}),{'aria-label':'Change the cover picture',title:'Change the cover picture','aria-haspopup':'dialog'});
  hero.append(twoTaps('cover-try',open,yes=>{word.textContent=yes?'Change cover?':'';open.setAttribute('aria-label',yes?'Change cover? Tap again to search':'Change the cover picture')},()=>coverPanel(record,open,signal)));
}
function coverPanel(record,opener,signal) {
  const key=record.key,words=attr(el('input'),{type:'search',maxlength:'80',enterkeyhint:'search','aria-label':'Search for a cover picture',autocomplete:'off'});
  const say=attr(el('p','cover-say'),{role:'status'}),grid=el('div','cover-results'),back=button('cover-first','Back to the original cover',()=>wear({set:first},back));
  const go=attr(el('button','cover-go','Search'),{type:'submit'}),form=el('form','cover-form',words,go);
  const panel=attr(el('dialog','cover-panel',el('header','',form,crossButton('','Close',()=>panel.close())),say,grid,back),{'aria-label':'Choose a cover picture'});
  let first='',turn=0,busy=false;
  back.hidden=true;
  const leave=()=>{if(panel.open)panel.close();panel.remove()};
  signal.addEventListener('abort',leave,{once:true});
  panel.addEventListener('close',()=>{turn++;panel.remove();if(opener.isConnected)opener.focus({preventScroll:true})},{once:true});
  panel.addEventListener('click',e=>{if(e.target===panel)panel.close()});
  const fail=(error,text)=>{if(signal.aborted||!panel.open)return;if([401,403].includes(error.status))invalidate();else say.textContent=text};
  form.addEventListener('submit',e=>{e.preventDefault();find()});
  async function find(){
    const q=words.value.trim(),mine=++turn;
    if(!q||busy){if(!q)words.focus();return}
    say.textContent='Searching…';grid.replaceChildren();
    const slow=setTimeout(()=>{if(mine===turn&&panel.open)say.textContent='Still searching… a new place can take half a minute.'},5000);
    try {
      const {pictures}=await accessRequest('ri/covers',{key,q},signal);
      if(mine!==turn||!panel.open)return;
      say.textContent=pictures.length?'':'No large, wide pictures found. Try other words.';
      grid.replaceChildren(...pictures.map((p,i)=>{
        const cell=attr(button('cover-choice',[attr(el('img'),{src:p.thumb,alt:''}),el('span','',p.source)],()=>choose(q,i,cell)),{'aria-label':'Use '+p.title+', '+p.source,title:p.title});
        return cell;
      }));
    }catch(error){if(mine===turn)fail(error,error.status===429?'No picture searches left for now. A trip photo still works.':'The search took too long. Try again.')}
    finally{clearTimeout(slow)}
  }
  async function choose(q,pick,cell){
    if(busy)return;
    hold(cell,true);say.textContent='Getting the picture…';
    let photo;
    try {photo=await headerSize(await accessRequest('ri/covers',{key,q,pick},signal))}
    catch(error){hold(cell,false);if(![401,403].includes(error.status))cell.remove();return fail(error,'That site won’t share its picture. Pick another one.')}
    hold(cell,false);
    await wear({q,pick,photo},cell);
  }
  function hold(node,yes){busy=yes;panel.classList.toggle('busy',yes);node.classList.toggle('chosen',yes)}
  async function wear(change,node){
    if(busy)return;
    hold(node,true);say.textContent='Saving…';
    try {
      const {destination}=await accessRequest('ri/covers',{key,...change},signal);
      record.cover=destination.cover||first;
      await wearCover(record.cover,signal);
      if(!signal.aborted&&panel.open)panel.close();
    }catch(error){fail(error,'That didn’t save. Try again.')}
    finally{hold(node,false)}
  }
  document.body.append(panel);
  panel.showModal();
  say.textContent='Loading…';
  accessRequest('ri/covers',{key},signal).then(found=>{
    if(!panel.open)return;
    first=found.first;back.hidden=found.now===first;
    if(words.value)return;
    // Without a saved destination: the first place under the title, or else the title.
    const line=(document.querySelector('.hero .party')?.firstChild?.textContent||'').split(/[→·,]/)[0].trim();
    words.value=(found.place||(/^set destination$/i.test(line)?'':line)||document.querySelector('.hero h1')?.textContent||'').trim().slice(0,80);
    if(words.value)find();else{say.textContent='Type a place to search.';words.focus()}
  }).catch(error=>fail(error,'Couldn’t load. Close this and try again.'));
}
// The header never shows more than this, and the private copy stays small.
async function headerSize({photo,type}) {
  const image=new Image();
  image.src='data:'+type+';base64,'+photo;
  await image.decode();
  const canvas=document.createElement('canvas');
  for(const width of [2000,1600,1280]) {
    const scale=Math.min(1,width/image.naturalWidth);
    canvas.width=Math.round(image.naturalWidth*scale);canvas.height=Math.round(image.naturalHeight*scale);
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    for(const quality of [.86,.78,.68,.55]) {
      const data=canvas.toDataURL('image/jpeg',quality).split(',')[1];
      if(data.length<900000)return data;
    }
  }
  throw Error();
}
const mayCover=p=>Boolean(account?.manager&&!p.video&&!p.play&&!p.credit&&document.querySelector('.hero .cover img'));
function useAsCover(number,pick) {
  const word=attr(el('span','cover-word'),{role:'status'});
  const pill=attr(button('cover-pick',[pictureGlyph(),word],()=>{}),{'aria-label':'Use as cover',title:'Use as cover'});
  const node=twoTaps('photo-cover',pill,yes=>{clearTimeout(node.quiet);word.textContent=yes?'Use as cover?':'';pill.setAttribute('aria-label',yes?'Use as cover? Tap again to confirm':'Use as cover')},async()=>{
    const id='photo-'+number+'-'+pick().id,{signal}=guideLife;
    node.classList.add('busy');word.textContent='Saving…';
    try {
      await accessRequest('ri/covers',{key:'trip-'+number,set:id},signal);
      await wearCover(id,signal);
      word.textContent='Now the cover';
    }catch(error){if(signal.aborted)return;if([401,403].includes(error.status))invalidate();word.textContent='Didn’t save'}
    node.classList.remove('busy');clearTimeout(node.quiet);node.quiet=setTimeout(()=>{word.textContent=''},2500);
  });
  return node;
}
function guideFooter(){
  document.querySelector('footer').append(el('div','travel-info',
    link('About Kibera Travel','/travel/about/'),link('Privacy policy','/travel/privacy/')));
}

function tripCards(trips,cards,signal,archive=false) {
  const nodes=new Map();
  // Fetch protected covers only for cards near the viewport, and reuse them on search.
  const covers=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      if(!isIntersecting)continue;
      covers.unobserve(target);
      const item=trips.find(t=>t.number===Number(target.dataset.trip));
      // A guide without a shared place photo shows its own.
      const own=item?.card?{cover:'sheet-'+item.number}:null;
      destinationPhoto(item?.destination,signal).then(async photo=>{
        const cover=photo||(signal.aborted?null:await destinationPhoto(own,signal));
        if(!signal.aborted)applyCover(target.querySelector('img'),cover);
      }).catch(e=>{if(!signal.aborted&&(e.status===401||e.status===403))invalidate()});
    }
  },{rootMargin:'400px'});
  signal.addEventListener('abort',()=>covers.disconnect(),{once:true});
  return function entry(t){
    if(nodes.has(t))return nodes.get(t);
    const href=tripHref(t);
    let node=cards.get(href);
    if(!node && (t.card||archive)){
      node=tripCard({alt:'',description:'',...t.card,name:t.name,when:tripSpan(t),href});
      if(destinationNames(t.destination))node.querySelector('.trip-meta').after(destinationNote(t.destination));
      addTravelers(node.querySelector('.trip-info'),t.travelers);
      node.dataset.trip=t.number;
      if(t.card||t.destination?.cover)covers.observe(node);
    }
    if(archive)pastTile(node,t);
    else if(!node)node=tripRow(t,!tripEnded(t));
    nodes.set(t,node);
    return node;
  };
}
// The directory owns family membership, guest order and visit status.
function pastParty(record) {
  const {names=[],family=[]}=record||{},home=record?.home??family;
  if(!home.length || !home.every(n=>names.includes(n)))return names.join(', ');
  const guests=names.filter(n=>!home.includes(n)),first=guests.map(n=>n.split(' ')[0]);
  return 'Kibera Family'+(guests.length?' + '+(new Set(first).size===first.length?first:guests).join(', '):'');
}
function pastDate(t) {
  if(t.start!==t.end && t.start.slice(0,7)===t.end.slice(0,7))
    return tripDate(t.start,false)+'–'+Number(t.end.slice(-2))+', '+t.end.slice(0,4);
  return tripSpan(t);
}
function pastSummary(t) {
  const nights=(Date.parse(t.end)-Date.parse(t.start))/86400000;
  return t.card?.description || [destinationNames(t.destination)||t.country,
    !nights?'Day trip':nights===1?'1 night':nights+' nights'].filter(Boolean).join(' · ');
}
function pastTile(node,t) {
  const frame=node.querySelector('.card-photo'), info=node.querySelector('.trip-info');
  const title=info.querySelector('h3'),date=info.querySelector('.trip-meta');
  const desc=info.querySelector('.trip-desc');
  node.classList.add('past-tile');
  node.classList.toggle('past-plain',!t.card&&!t.guide&&!t.destination?.cover);
  frame.append(title);
  title.textContent=tripCaption(t);
  date.textContent=pastDate(t);
  if(!desc.textContent)desc.textContent=pastSummary(t);
  node.querySelector('.trip-arrow')?.remove();
  const place=info.querySelector('.destination-note');
  if(place)place.classList.add('past-accessible');
  const line=info.querySelector('.travelers'),names=t.travelers?.names||[];
  if(line){
    line.querySelector('.travelers-label')?.classList.add('past-accessible');
    const badge=line.querySelector('.visit-badge');
    if(badge)frame.append(badge);
    const list=line.querySelector('.travelers-list');
    if(list){
      const label=pastParty(t.travelers);
      list.textContent=label;
      list.dataset.label=label;
      const full=names.join(', ');
      list.dataset.full=full;
      list.setAttribute('aria-hidden','true');
      line.append(el('span','past-accessible',full));
    }
  }
  return node;
}
function fitPastNames(list) {
  const label=list.dataset.label;
  const first=label.split(', ').map(n=>n.split(' ')[0]);
  const variants=[label];
  if(new Set(first).size===first.length && !label.startsWith('Kibera Family'))variants.push(first.join(', '));
  if(!label.startsWith('Kibera Family'))variants.push(label.split(', ').map(n=>n[0]+'.').join(' '));
  list.style.removeProperty('font-size');
  const initial=parseFloat(getComputedStyle(list).fontSize);
  for(const text of variants){
    list.textContent=text;
    for(let size=initial;size>=9.5;size-=.5){
      list.style.fontSize=size+'px';
      if(list.scrollWidth<=list.clientWidth)return;
    }
  }
}
function pastHover(results,signal) {
  const tip=attr(el('div','past-tip'),{'aria-hidden':'true'});
  tip.hidden=true;
  document.body.append(tip);
  let timer,current;
  function close(){clearTimeout(timer);tip.hidden=true;current=null}
  function reveal(card,delay) {
    close();
    if(!card)return;
    current=card;
    timer=setTimeout(()=>{
      if(!card.isConnected || signal.aborted || (delay && !card.matches(':hover'))){close();return}
      const names=card.querySelector('.travelers-list')?.dataset.full;
      tip.replaceChildren(el('strong','',card.querySelector('h3').textContent+': '),
        card.querySelector('.trip-meta').textContent+' - '+card.querySelector('.trip-desc').textContent);
      if(names)tip.append(el('small','',names));
      tip.hidden=false;
      const r=card.getBoundingClientRect(),h=tip.offsetHeight,w=tip.offsetWidth;
      const y=r.top>h+10?r.top-h-8:r.bottom+8;
      tip.style.left=Math.max(10,Math.min(innerWidth-w-10,r.left+(r.width-w)/2))+'px';
      tip.style.top=Math.max(10,Math.min(innerHeight-h-10,y))+'px';
    },delay);
  }
  results.addEventListener('pointerover',e=>{
    if(e.pointerType!=='mouse')return;
    const card=e.target.closest('.past-tile');
    if(card!==current)reveal(card,300);
  });
  results.addEventListener('pointerleave',close);
  results.addEventListener('focusin',e=>{if(e.target.matches('.past-tile:focus-visible'))reveal(e.target,0)});
  results.addEventListener('focusout',close);
  // A year jump can deliver a final scroll after pointerover. Recheck
  // the hovered tile after scrolling stops and recompute its position.
  window.addEventListener('scroll',()=>{
    if(current?.matches(':hover'))reveal(current,300);
    else close();
  },{signal,passive:true});
  window.addEventListener('resize',close,{signal});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')close()},{signal});
  signal.addEventListener('abort',()=>{close();tip.remove()},{once:true});
  return close;
}
function pastTrips(main,trips,cards,signal) {
  const entry=tripCards(trips,cards,signal,true);
  document.title='Past trips · '+siteTitle;
  const search=attr(el('input',''),{type:'search',placeholder:'Trip, traveler, place or year','aria-label':'Find a trip, traveler, place or year'});
  search.value=pastFilter;
  const total=attr(el('span','trip-total'),{'aria-live':'polite'});
  const results=el('div','trip-years');
  const years=attr(el('nav','past-years'),{'aria-label':'Jump to year'});
  main.append(el('div','trip-find',el('h2','','Past trips',total),search),years,results);
  const close=pastHover(results,signal);
  const fold=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const sorted=trips.sort((a,b)=>b.start.localeCompare(a.start)||b.end.localeCompare(a.end));
  const indexed=sorted.map(t=>[t,fold([t.name,t.start,t.end,t.country,pastSummary(t),destinationNames(t.destination),pastParty(t.travelers),...(t.travelers?.names||[]),t.travelers?.visit?'visit':'',tripSpan(t),...t.entries.map(e=>e.name)].join(' '))]);
  let sections=[],active,frame;
  function mark(){
    frame=0;
    const last=sections.filter(s=>s.group.getBoundingClientRect().top<=years.offsetHeight+12).pop();
    const next=(last||sections[0])?.jump;
    if(next===active)return;
    active?.removeAttribute('aria-current');
    active=next;
    if(active){
      active.setAttribute('aria-current','location');
      const r=active.getBoundingClientRect(),bounds=years.getBoundingClientRect();
      if(r.left<bounds.left||r.right>bounds.right)years.scrollLeft+=r.left-bounds.left-10;
    }
  }
  function update(){if(!frame)frame=requestAnimationFrame(mark)}
  function fit(){
    if(signal.aborted)return;
    results.querySelectorAll('.travelers-list[data-label]').forEach(fitPastNames);
    update();
  }
  function draw() {
    close();
    pastFilter=search.value;
    const words=fold(pastFilter).split(/\s+/).filter(Boolean);
    const rows=indexed.filter(([,text])=>words.every(w=>text.includes(w)));
    total.textContent=words.length?' '+rows.length+' of '+trips.length:' '+trips.length;
    results.replaceChildren();
    years.replaceChildren();
    sections=[];
    let current;
    for(const [t] of rows){
      const year=t.start.slice(0,4);
      if(year!==current?.year){
        const count=el('span','');
        const grid=el('div','past-grid');
        const group=el('section','trip-year',el('h3','',year,count),grid);
        const jump=button('',year,()=>{
          group.scrollIntoView({block:'start'});
          grid.firstElementChild?.focus({preventScroll:true});
        });
        years.append(jump);
        results.append(group);
        current={year,group,grid,count,jump};
        sections.push(current);
      }
      current.grid.append(entry(t));
    }
    for(const {count,grid} of sections){
      const n=grid.childElementCount;
      count.textContent=n+(n===1?' trip':' trips');
    }
    years.hidden=sections.length<2;
    if(!rows.length)results.append(el('p','trip-missing',words.length?'No trips match this search.':'No past trips yet.'));
    fit();
  }
  search.addEventListener('input',draw);
  window.addEventListener('scroll',update,{passive:true,signal});
  const resize=new ResizeObserver(fit);
  resize.observe(results);
  signal.addEventListener('abort',()=>{resize.disconnect();cancelAnimationFrame(frame)},{once:true});
  draw();
  document.fonts.ready.then(fit);
}

async function tripLibrary(signal) {
  const home=document.querySelector('.catalog');
  const route=location.pathname.split('/');
  const slug=namedArchives.has(route[2])?route[2]:'';
  const archive=route[2]==='past',detail=Boolean(slug);
  const tabs=attr(el('nav','trip-tabs'),{'aria-label':'Trips by date'});
  for(const [name,url,active] of [['Upcoming','/travel/',!archive],['Past','/travel/past/',archive]]) {
    const a=link(name,url,'trip-tab');
    if(active)a.setAttribute('aria-current','page');
    tabs.append(a);
  }
  const cards=new Map(Array.from(home.querySelectorAll('.trip-card'),a=>[a.getAttribute('href'),a]));
  if(archive||detail)home.replaceChildren();
  if(!detail)home.prepend(tabs);
  const progress=attr(el('p','trip-loading','Loading trips…'),{role:'status'});
  if(archive||detail)home.append(progress);
  let trips,sheet,people,destinations;
  try {
    ({trips,sheet,cards:people={},destinations={}}=await accessRequest('ri/trips',slug?{slug}:{},signal));
    if(!Array.isArray(trips))throw Error();
  } catch(e) {
    if(signal.aborted)return;
    if(e.status===401 || e.status===403)return invalidate();
    progress.remove();
    home.append(el('p','trip-missing','Some trips couldn’t load. ',button('text-link','Try again',()=>location.reload())));
    return;
  }
  if(signal.aborted || requested!=='*')return;
  learnArchiveRoutes(trips);
  progress.remove();
  for(const [slug,record] of Object.entries(people))addTravelers(cards.get('/travel/'+slug+'/')?.querySelector('.trip-info'),record);
  for(const [id,destination] of Object.entries(destinations))displayCard(cards.get('/travel/'+id+'/'),destination,signal);
  if(detail) {
    const t=trips.find(g=>g.slug===slug);
    if(t?.guideScope && sheet){
      const cover=await destinationPhoto(t.destination,signal);
      if(signal.aborted)return;
      showArchivedTrip(t,cover?{...sheet,license:null,licenseUrl:null,photoPosition:null,...cover}:sheet,signal);
    }
    else if(t)tripOverview(home,t,sheet);
    else home.append(el('p','trip-missing','This trip isn’t available. ',link('All trips','/travel/','trip-return')));
  } else if(archive) {
    pastTrips(home,trips.filter(tripEnded),cards,signal);
  } else {
    const group=home.querySelector('.trip-group'),list=group.querySelector('.cards');
    const entry=tripCards(trips,cards,signal);
    for(const t of trips.sort((a,b)=>a.start.localeCompare(b.start))) {
      if(tripEnded(t))cards.get(tripHref(t))?.remove();
      else if(t.research)home.querySelectorAll('.trip-group')[1]?.querySelector('.cards').append(entry(t));
      else if(t.number||cards.has(tripHref(t)))list.append(entry(t));
    }
    show(list,list.children.length);
    show(group,list.children.length);
    for(const other of home.querySelectorAll('.trip-group'))if(other!==group){const inside=other.querySelector('.cards');show(inside,inside.children.length);show(other,inside.children.length);}
  }
  if(history.state?.travelScroll)window.scrollTo({top:history.state.travelScroll,behavior:'instant'});
}

function render(scope,payload) {
  guideLife?.abort();
  guideLife=new AbortController();
  requested=scope;
  activeReview=null;
  matchedBookings.clear();
  document.body.className='';
  if(!payload || (privateTripPage(location)&&!account.manager)) {
    document.title=homeTitle;
    document.body.replaceChildren(el('main','access-denied',el('h1','','This trip isn’t shared with this account'),
      el('p','',account.email),el('p','','Use the Google account that received the invitation.'),
      link('My trips','/travel/','my-trips'),button('text-link','Switch account',logout)));
    return;
  }
  if(scope==='*') {
    document.title=homeTitle;
    indexPage(payload.cards);
    if(!payload.cards.length) document.querySelector('.catalog').append(
      el('p','access-empty','No trips are shared with this account. Open your invitation or sign in with a different Google account.'));
  } else {
    if(payload.kind!=='guide') throw Error();
    if(location.pathname.split('/').filter(Boolean).length>2) {
      const normalized=location.pathname.replace(/\/(index\.html)?$/,'');
      history.replaceState(history.state,'',normalized+location.search+location.hash);
    }
    guidePage(payload.data,async signal=>{
      const model=await accessRequest('model',{scope},signal);
      signal.throwIfAborted();
      return model.data.packing;
    });
  }
  if(scope!=='*')dateStrip(payload.data);
  guideFooter();
  accessBar();
  if(scope!=='*')drawReviews();
  document.body.classList.toggle('plan-on',tripWindow());
  if(account.manager && scope==='*')tripLibrary(guideLife.signal);
  if(scope!=='*' && payload.data.bookingUnavailable)
    document.querySelector('#main .filters')?.after(attr(el('p','book-warning','Booking status is temporarily unavailable. Reload to check the latest times.'),{role:'status'}));
  else if(account.manager && scope!=='*')loadBookings(scope,guideLife.signal,payload.data);
}

function sameAccount(state) {
  return state.storage===account.storage && state.email===account.email && state.manager===account.manager;
}
function cancelNavigation() {
  navigation?.abort();
  navigation=null;
  document.body.removeAttribute('aria-busy');
}

// Keep the current view painted until the server authorizes the destination.
// No models, grants or sign-in credentials are stored in history or browser storage.
async function navigate(url,push) {
  cancelNavigation();
  const current=navigation=new AbortController();
  const {signal}=current;
  const scope=scopeOf(url);
  const from=location.href;
  document.body.setAttribute('aria-busy','true');
  try {
    const [state,payload]=await Promise.all([
      accessRequest('session',{check:true},signal),
      accessRequest('model',{scope},signal)
    ]);
    if(signal.aborted || location.href!==from)return;
    if(!sameAccount(state) || (scope!=='*' && !state.trips.includes(scope)))return invalidate();
    account=state;
    if(push) {
      history.replaceState({...history.state,travelScroll:scrollY},'',location.href);
      history.pushState(null,'',url.href);
    }
    render(scope,payload);
    // A deep link lets the itinerary controller position the selected day or dialog.
    if(!location.hash && (scope==='*'||location.pathname.split('/').filter(Boolean).length<=2)) {
      window.scrollTo({top:history.state?.travelScroll||0,behavior:'instant'});
      const heading=document.querySelector('header.hero h1');
      if(heading) {
        heading.tabIndex=-1;
        heading.focus({preventScroll:true});
      }
    }
  } catch(e) {
    if(signal.aborted)return;
    if(e.status===401 || e.status===403)return invalidate();
    if(push && location.href===from) {
      window.alert('Couldn’t load that page. Check your connection and try again.');
    } else retry('Couldn’t open your travel guides. Check your connection.');
  } finally {
    if(current===navigation)cancelNavigation();
  }
}

function connectNavigation() {
  history.scrollRestoration='manual';
  document.addEventListener('click',event=>{
    if(event.defaultPrevented || event.button!==0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)return;
    const link=event.target.closest('a.trip-card,a.travel-home,a.my-trips,a.trip-row,a.trip-tab,a.trip-return,a.menu-trip');
    if(!link || !link.hasAttribute('href') || link.target || link.hasAttribute('download'))return;
    const url=new URL(link.href);
    if(url.origin!==location.origin || (!privateTripPage(url) && !/^\/travel\/(?:[a-z0-9-]+\/)?$/.test(url.pathname)) || url.search || url.hash)return;
    event.preventDefault();
    if(url.href!==location.href)navigate(url,true);
  });
  window.addEventListener('popstate',()=>{
    cancelNavigation();
    if(activeReview?.source.archiveRoot&&location.pathname.startsWith(activeReview.source.archiveRoot))return;
    if(requested==='*'||scopeOf(location)!==requested) navigate(new URL(location.href),false);
  });
}

async function view() {
  const allowed=requested==='*' || account.trips.includes(requested);
  const payload=allowed?await accessRequest('model',{scope:requested}):null;
  if(account.claimed)pendingTicket='';
  render(requested,payload);
  connectNavigation();
  // Recheck active sessions on focus and after restoring from the back-forward cache.
  let checkedAt=Date.now();
  const same=async()=>{
    if(document.hidden)return;
    try {
      const state=await accessRequest('session',{check:true});
      checkedAt=Date.now();
      if(!sameAccount(state) ||
        JSON.stringify(state.trips)!==JSON.stringify(account.trips)) invalidate();
    } catch(e) {
      if(e.status===401||e.status===403) invalidate();
      else if(Date.now()-checkedAt>60000) retry('Reconnect to confirm you still have access.');
    }
  };
  setInterval(same,20000);
  window.addEventListener('focus',()=>{
    same();
    if(!document.querySelector('.access-share'))refreshViewerCount();
  });
  document.addEventListener('visibilitychange',same);
  document.addEventListener('visibilitychange',refreshOpenReviews);
  window.addEventListener('pageshow',e=>{if(e.persisted)invalidate()});
}

async function startAccess() {
  const message=document.querySelector('main [role=status]');
  try {
    account=await accessRequest('session',{ticket});
    if(account.email) return await view();
    await googleLibrary(new AbortController().signal);
    const identity=window.google.accounts.id;
    identity.initialize({client_id:account.client,nonce:account.nonce,auto_select:false,
      callback:async response=>{
        try {
          message.textContent='Checking your Google account…';
          const signed=await accessRequest('login',{credential:response.credential,ticket});
          if(signed.claimed)pendingTicket='';
          account=await accessRequest('session',{ticket});
          if(!account.email)throw Error();
          await view();
        } catch { retry('Couldn’t verify your sign-in. Please try again.') }
      }});
    identity.renderButton(document.getElementById('google-button'),
      {theme:'outline',size:'large',shape:'pill',text:'signin_with',width:244});
    message.textContent='Use the Google account that received your invitation.';
  } catch { retry('Couldn’t open your travel guides. Check your connection.') }
}
function retry(text) {
  cancelNavigation();
  guideLife?.abort();
  document.body.className='locked';
  document.body.replaceChildren(el('main','access-gate',el('h1','','Travel Guides'),el('p','',text),
    button('access-retry','Try again',()=>{if(pendingTicket) location.hash='invitation='+pendingTicket;location.reload()})));
}
// A click followed by any key, Copy for example, makes the browser outline the last thing clicked.
// Keep that outline for people who move with the keyboard.
document.documentElement.dataset.pointer='';
document.addEventListener('pointerdown',()=>{document.documentElement.dataset.pointer=''},true);
document.addEventListener('keydown',e=>{if(/^(Tab|Arrow)/.test(e.key))delete document.documentElement.dataset.pointer},true);
// GitHub Pages serves legacy http and www links too. Only start the account flow on the approved origin.
if (['www.kibera.com','kibera.com'].includes(location.hostname) && location.origin!=='https://kibera.com') {
  location.replace('https://kibera.com'+location.pathname+location.search+(ticket?'#invitation='+ticket:location.hash));
} else {
  startAccess();
}

})();
