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
