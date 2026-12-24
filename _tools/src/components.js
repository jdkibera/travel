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
  const home=link([attr(el('span','','← '),{'aria-hidden':'true'}),'Home'],'/travel/','travel-home');
  return attr(el('header','hero',home,picture(data.photo,data.alt,'cover',true),
    field('div','eyebrow',data.eyebrow),
    el('h1','',data.title.slice(0,split),el('i','',data.title.slice(split))),
    el('span','rule'),field('p','dates',data.dates),field('p','party',data.party),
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
  const end=button('text-link', 'Close route ↑',()=>{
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
    el('span','headline',day.title),markers,el('span','chevron')
  ],open),{id:'open-'+day.date,'aria-controls':'detail-'+day.date,'aria-expanded':'false'});
  const tools=el('span','day-tools', ['Copy','Share'].map(name=>{
    const desc=name+' '+label;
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
    for(const [label,events] of [['Stay',day.nights],['Travel',day.travel]]) if(events.length) {
      quick.prepend(el('div','quick-line commitments',el('dt','',label),
        el('dd','',events.map(e=>eventBrief(e,day.date)))));
    }
  }
  const close=attr(button('fold text-link','Close '+label+' ↑',()=>select(null)),{'data-fold':''});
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
      day.travel.map(e=>eventDetail(e,day.date,'div'))),day.travel.length):section('Travel',stack(day.events),'notes'),noticeList(day.notices,'warnings'),
    el('div','columns',day.groups.map(group=>el('section','listcol',
      el('h3','',group.label),
      collection('ul','',group.items,item=>item.event?eventDetail(item.event,day.date):el('li','',rich(item.body))),
      show(el('p','empty','None planned'),!group.items.length)))),
    stayCard,actions,close
  ),{id:'detail-'+day.date,role:'region','aria-labelledby':fold.id});
  const printed=el('span','print-heading',[...new Set([label,day.title,...day.markers.map(m=>m.text)])].filter(Boolean).join(' · '));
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

function dayActions(day, pins, openMap, openStays) {
  if(day.agenda) {
    return el('div','day-actions',attr(outbound('Sheet row',day.sheet),{'data-row':''}),
      el('span','explore-label','What else?'),
      button('text-link day-map','Map & places',openMap),
      button('text-link day-stays','Stays & meals',openStays),sources(day.resources));
  }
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
