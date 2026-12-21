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
        // The old live import could already have the same item under a revised label.
        // Prefer that explicit choice once, then use the stable key across refreshes.
        const prior=data.packingPrevious?.[item.key];
        if(prior) {
          const earlier='travel.pack.v1.'+prior;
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
