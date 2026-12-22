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
  if (url) image.src = url;
  else show(image,false);
  return box;
}

function icon(kind) {
  const paths = {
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
