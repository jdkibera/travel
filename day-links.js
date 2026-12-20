(() => {
  const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
  const entries = new Map();
  for (const button of document.querySelectorAll('.entry .disclose')) {
    const iso = button.querySelector('time[datetime]')?.dateTime;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue;
    const [,month,day] = iso.split('-').map(Number);
    entries.set(months[month-1]+day, button);
  }
  if (!entries.size) return;
  const row = b => b.closest('.entry');
  const expanded = b => b.getAttribute('aria-expanded') === 'true';
  const visible = () => [...entries].filter(([,b]) => expanded(b) && !row(b).hidden).map(([key]) => key);
  const hosted = /^https?:$/.test(location.protocol);
  const base = new URL('./',location.href).pathname;
  const current = () => location.hash.slice(1).toLowerCase() ||
    (hosted ? location.pathname.slice(base.length).replace(/^index[.]html$/, '') : '');
  function address(key) {
    const url = new URL(location.href);
    url.hash = hosted ? '' : key || '';
    if (hosted) url.pathname = base + (key || '');
    return url;
  }
  const toast = document.createElement('div');
  toast.className = 'day-toast';
  toast.setAttribute('role','status');
  document.body.append(toast);
  let timer;
  function notify(text) {
    clearTimeout(timer);
    toast.textContent = text;
    timer = setTimeout(() => toast.textContent = '', 2600);
  }
  function dayURL(key) {
    const url = address(key);
    url.search = '';
    return url.href;
  }
  function formattedDay(button,key) {
    // Some guides build their details on demand. Render into a detached element.
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    const source = panel.cloneNode(true);
    if (button.hasAttribute('data-day') && typeof dayPage === 'function')
      source.innerHTML = dayPage(Number(button.dataset.day));
    const photo=source.querySelector('figure img');
    const winter=source.querySelector('.banner .scene')?.className.match(/\bs([0-3])\b/);
    const imageURL=photo?.src || (winter && hosted ? new URL('images/winter-'+winter[1]+'.jpg',dayURL(key)).href : '');
    source.querySelectorAll('button,script,style,svg,img,.scene,.day-summary,[aria-hidden=true]').forEach(el=>el.remove());
    // Email clients discard the guide stylesheet. Keep the frame on one cell.
    function table() {
      const t=document.createElement('table');
      t.setAttribute('role','presentation');
      t.cellPadding=t.cellSpacing=t.border='0';
      t.width='100%';
      t.style.cssText='width:100%;border-collapse:collapse;table-layout:fixed';
      return t;
    }
    function cell(tr,css='') {
      const c=tr.insertCell();
      c.style.cssText='vertical-align:top;font:15px/1.5 Georgia,serif;color:#28394b;overflow-wrap:anywhere;'+css;
      return c;
    }
    const card=table();
    card.style.maxWidth='800px';
    const frame=cell(card.insertRow(),'background-color:#f8f6f0;border:1px solid #ded8cd;border-left:3px solid #b09672;padding:12px');
    frame.bgColor='#f8f6f0';
    function convert(node) {
      if (node.nodeType===3) return document.createTextNode(node.data);
      if (node.nodeType!==1) return document.createTextNode('');
      const tag = node.localName;
      const out = document.createElement(['a','b','i','em','strong','p','br','div','h2','h3','h4','ul','ol','li','small','span','dt','dd'].includes(tag)?tag:'div');
      if (node.matches('.sep')) {
        out.style.color='#ae805e';
        out.textContent=' · ';
        return out;
      }
      if (tag==='a' && /^(https?:|mailto:|tel:)$/.test(node.protocol)) {
        out.href=node.href;
        out.style.cssText='color:#286079;text-decoration:underline';
      }
      if (/^h[234]$/.test(tag)) out.style.cssText='font:normal '+(tag==='h2'?26:21)+'px Georgia,serif;margin:12px 0 6px';
      if (node.matches('.badge,.tag')) {
        out.style.cssText='font-weight:bold;color:#286079';
        out.append(node.textContent+' · ');
        return out;
      }
      if (tag==='p') out.style.margin='6px 0';
      if (node.matches('.eyebrow,dt')) out.style.cssText='display:block;color:#955730;font:bold 13px Georgia,serif;margin-top:10px';
      if (node.matches('.notes,.travel')) out.style.cssText='background-color:#e4eeef;padding:12px 16px;margin:0 0 12px';
      if (node.matches('aside,.warn')) out.style.cssText='background-color:#fff4e9;color:#873e1f;padding:12px;margin:12px 0';
      if (node.matches('.night,.trio + .overnight')) out.style.cssText='background-color:#fcfaf7;border-left:3px solid #b88063;padding:12px;margin-top:12px';
      if (node.matches('.foot,.actions')) out.style.marginTop='10px';
      if (node.matches('.trio,.columns')) {
        const cols=table(), tr=cols.insertRow();
        for (const section of node.children) {
          const col=cell(tr,'padding:0 8px 0 0;font-size:14px');
          col.append(convert(section));
          const title=col.querySelector('h3');
          if (title) title.style.borderBottom='1px solid #dcd6cc';
        }
        return cols;
      }
      if (node.matches('.banner,figure.wide')) {
        const band=table();
        if (/^https?:/.test(imageURL)) {
          const img=document.createElement('img');
          img.src=imageURL;
          img.alt=photo?.alt || 'Winter illustration';
          img.style.cssText='display:block;width:100%;height:auto;border:0';
          const target=hosted ? document.createElement('a') : document.createElement('div');
          if (hosted) target.href=dayURL(key);
          target.append(img);
          cell(band.insertRow(),'line-height:0').append(target);
        }
        const caption=cell(band.insertRow(),'background-color:#213b52;color:white;padding:16px 22px');
        caption.bgColor='#213b52';
        for (const child of node.children) caption.append(convert(child));
        const label=caption.querySelector('small,b,div[style*="font"]');
        if (label) label.style.cssText='font:bold 11px Georgia,serif;color:white;text-transform:uppercase;letter-spacing:2px';
        return band;
      }
      for (const child of node.childNodes) out.append(convert(child));
      if (tag==='a' && node.nextSibling?.nodeType===1 && node.nextSibling.matches('a')) out.append(' ');
      return out;
    }
    const summary=table();
    const header=summary.insertRow();
    const date=cell(header,'color:#955730;font-weight:bold;width:21%;padding:5px 4px 9px 0');
    date.textContent=button.querySelector('time').textContent;
    cell(header,'font-size:22px;line-height:1.2;padding-bottom:10px').textContent=button.querySelector('.headline').textContent;
    // Copy visual gaps as text so they survive email and plain-text paste.
    const markers=[...button.querySelectorAll('.day-markers > .day-marker')]
      .map(marker=>marker.textContent.trim()).filter(Boolean);
    cell(header,'color:#955730;font-size:11px;text-transform:uppercase;text-align:right;width:22%;padding-top:6px').textContent=
      markers.join(' · ') || button.querySelector('.day-markers,small')?.textContent.trim() || '';
    for (const line of row(button).querySelectorAll('.quick-line')) {
      const tr=summary.insertRow();
      cell(tr,'font:bold 11px Georgia,serif;color:#596672;text-transform:uppercase;letter-spacing:1px;padding:6px 3px 5px 0').textContent=line.querySelector('dt').textContent;
      const content=cell(tr,'padding:2px 0');
      content.colSpan=2;
      for (const child of line.querySelector('dd').childNodes) content.append(convert(child));
    }
    summary.style.marginBottom='12px';
    frame.append(summary,convert(source));
    if (hosted) {
      const link=document.createElement('a');
      link.href=dayURL(key);
      link.textContent='Open this day in the guide';
      link.style.cssText='color:#286079;display:block;margin-top:16px';
      frame.append(link);
    }
    const text=card.cloneNode(true);
    text.querySelectorAll('a[href]').forEach(a=>a.textContent && a.append(' ('+a.href+')'));
    text.querySelectorAll('div,p,td,tr,h2,h3,h4,br,li').forEach(el=>el.after('\n'));
    return {'text/html':card.outerHTML,'text/plain':text.textContent.replace(/\n{3,}/g,'\n\n').trim()};
  }
  async function copy(data) {
    try {
      if (!data['text/html'] && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(data['text/plain']);
        return;
      }
      const parts=Object.fromEntries(Object.entries(data).map(([type,value])=>[type,new Blob([value],{type})]));
      await navigator.clipboard.write([new ClipboardItem(parts)]);
    } catch {
      let written=false;
      function transfer(e) {
        if (!e.clipboardData) return;
        e.preventDefault();
        for (const [type,value] of Object.entries(data)) e.clipboardData.setData(type,value);
        written=true;
      }
      document.addEventListener('copy',transfer);
      try {document.execCommand('copy')} finally {document.removeEventListener('copy',transfer)}
      if (!written) throw Error('Clipboard unavailable');
    }
  }
  for (const [key,b] of entries) {
    const tools=document.createElement('span');
    tools.className='day-tools';
    const label=b.querySelector('time').textContent;
    function action(name,icon,fn) {
      const btn=document.createElement('button');
      btn.type='button';
      btn.title=name;
      btn.setAttribute('aria-label',name+' for '+label);
      btn.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+icon+'</svg>';
      btn.onclick=async ()=>{
        try {await fn()} catch(e) {
          if (e.name!=='AbortError') notify('Could not '+name.toLowerCase()+'. Check browser permissions.');
        }
      };
      tools.append(btn);
    }
    action('Copy formatted day','<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v9a1 1 0 0 0 1 1h1"/>',async ()=>{
      await copy(formattedDay(b,key));
      notify('Day copied with links');
    });
    action('Share day link','<path d="M12 15V2m-4 4 4-4 4 4M7 10H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-2"/>',async ()=>{
      if (!hosted) return notify('Open the online guide to share a link');
      const url=dayURL(key);
      if (navigator.share) {
        try {await navigator.share({url,title:label});return}
        catch(e) {if(e.name==='AbortError')return}
      }
      await copy({'text/plain':url});
      notify('Day link copied');
    });
    row(b).querySelector('.quick').before(tools);
  }

  let restoring = false;
  function selectOnly(button) {
    restoring=true;
    try {
      for (const b of entries.values()) {
        if (b!==button && expanded(b)) b.click();
      }
      if (button && !expanded(button)) button.click();
    } finally { restoring=false; }
  }
  // Also cover the guide's own Today, map and legacy navigation.
  const observer=new MutationObserver(changes=>{
    const opened=changes.map(c=>c.target).filter(expanded).at(-1);
    if (opened && [...entries.values()].some(b=>b!==opened && expanded(b))) {
      selectOnly(opened);
      row(opened).scrollIntoView({block:'start',behavior:'instant'});
    }
  });
  for (const b of entries.values()) observer.observe(b,{attributeFilter:['aria-expanded']});

  function restore() {
    const key = current();
    const button = entries.get(key);
    if (key && !button) return; // Existing map, filter and legacy day links.
    if (button && hosted && location.hash)
      history.replaceState(history.state,'',address(key));
    if (button && row(button).hidden) {
      restoring=true;
      try {document.querySelector('[data-filter="all"], #filters button')?.click()}
      finally {restoring=false}
    }
    selectOnly(button);
    if (button) row(button).scrollIntoView({block:'start',behavior:'instant'});
  }
  if (hosted && !location.hash && current() && !entries.has(current()))
    history.replaceState(null,'',address(''));
  // Some guides collapse the previous row in their own click handler.
  // Remember the switch before that happens, then scroll after layout changes.
  const switches = new WeakSet();
  window.addEventListener('click', event => {
    if (restoring) return;
    const target = event.target.closest('.entry .disclose');
    if (target && !expanded(target) && visible().length) switches.add(event);
  }, true);
  window.addEventListener('click', event => {
    if (restoring) return;
    const control = event.target.closest('.disclose,[data-fold],[data-collapse],#collapse,#today,[data-filter],#filters button');
    if (!control) return;
    const ids = visible();
    const previous = current();
    const key = ids.find(id=>entries.get(id)===control) ||
      ids.find(id=>id!==previous) || ids[0];
    if (!key && !entries.has(previous) && !control.closest('.entry')) return;
    const button=entries.get(key);
    const switched=button && ((control===button && switches.has(event)) ||
      [...entries.values()].some(b=>b!==button && expanded(b)));
    selectOnly(button);
    if (switched) {
      const active=row(button);
      active.scrollIntoView({block:'start',behavior:'instant'});
    }
    const url = address(key);
    if (url.href!==location.href) history.pushState(null,'',url);
  });
  window.addEventListener('popstate',restore);
  window.addEventListener('hashchange',restore);
  restore();
})();
