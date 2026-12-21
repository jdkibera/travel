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
