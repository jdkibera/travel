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
  window.addEventListener('pagehide',()=>reset());
  return {trigger,panel,reset};
}
