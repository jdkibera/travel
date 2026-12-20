// The sealed workbook snapshot supplies labels and initial checks. Browser changes
// are private to an opaque per-item key. No name, item or sheet URL is stored.
function packingList(data) {
  const pack = data.packing;
  const progress = attr(el('span','pack-total'),{'aria-live':'polite'});
  const note = el('p','pack-note');
  const normal = 'Checks stay in this browser. For shared changes, edit the workbook. It refreshes daily.';
  note.textContent = normal;
  function unavailable() {
    note.textContent = 'Storage unavailable. Checks last until you leave this page. Use the workbook to save them.';
  }
  const filter = attr(el('select','pack-filter',new Option('Everyone','all')),
    {'aria-label':'Show packing list for'});
  const savedItems=new Map();
  const groups = pack.groups.map((group,index)=>{
    filter.add(new Option(group.name,String(index)));
    const count = el('span','pack-count');
    const checks = [];
    const counts=new Map();
    for (const item of group.items) counts.set(item.label,(counts.get(item.label)||0)+1);
    const list = el('ul','',group.items.map(item=>{
      const input = attr(el('input'),{type:'checkbox',
        'aria-label':[group.name,item.category,item.label].filter(Boolean).join(' · ')});
      const context=counts.get(item.label)>1 && item.category ? item.category+' · ' : '';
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
      return el('li','',el('label','',input,el('span','pack-mark'),el('span','pack-name',context,item.label)));
    }));
    const box=el('section','pack-group',el('h4','',group.name,count),list,
      show(el('p','pack-empty','No items yet'),!checks.length));
    return {box,count,checks};
  });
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
    attr(document.createElementNS(ns,'path'),{d:squares.join(''),fill:'black'}));
  const heading=el('div','pack-head',
    el('div','',el('h3','',pack.title),el('p','pack-dates',data.dates)),
    link(qr,pack.href,'pack-qr'));
  const excel=pack.sheet.split('/edit#')[0]+'/export?format=xlsx';
  const actions=el('div','pack-actions',filter,progress,
    button('pack-print','Print all',()=>window.print()),
    link('Workbook ↗',pack.sheet),link('Excel ↓',excel));
  const pane=el('section','pack-pane',heading,actions,note,
    el('div','pack-grid',groups.map(g=>g.box)),
    button('pack-close text-link','Close packing list ↑',()=>pane.closest('dialog').close()));
  return pane;
}
