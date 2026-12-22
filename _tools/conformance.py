"""Independent release checks for protected travel guides. Use run() on trusted builds.

Chrome and Python Playwright (with WebSocket routing) are required. The default
origin is virtual loopback. A supplied base opts into GETs under that URL only.
Never enable Playwright tracing, debug logging or recordings on private builds.
Failures identify a stage and one-based input positions, never payload values.
"""

from collections import Counter
from datetime import date, datetime, time
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
from zoneinfo import ZoneInfo
import mimetypes
import re


class ConformanceError(AssertionError):
    """Safe to report without printing the underlying Playwright exception."""


def _require(ok, check):
    if not ok:
        raise ConformanceError(check)


def _paths(days):
    dates = [date.fromisoformat(d["date"]) for d in days]
    _require(dates == sorted(set(dates)), "date order or uniqueness")
    short = ["jan feb mar apr may jun jul aug sep oct nov dec".split()[d.month - 1]
             + str(d.day) for d in dates]
    counts = Counter(short)
    return [key if counts[key] == 1 else d.isoformat() for key, d in zip(short, dates)]


def _rich(parts):
    return "".join(p if isinstance(p, str) else p["text"] for p in parts)


def _expected(slug, trip, registry):
    keys = registry["types"][registry["assignments"][slug]]
    labels = [registry["categoryLabels"][k].strip() for k in keys]
    _require(len(keys) == len(set(keys)) == len(set(labels)) == 3 and all(labels),
             "category vocabulary")
    days = trip["days"]
    paths = _paths(days)
    # Every validated place has a map target or coordinates. Only the diagram
    # needs coordinates. Keep indices so equal names never collapse records.
    places = [dict(name=p["name"], region=p["region"], category=p["category"],
                   point=p["lat"] is not None and p["lon"] is not None,
                   links=[link["url"] for link in p["links"]])
              for p in trip["places"]]
    rows = []
    previous=set()
    for day, path in zip(days, paths):
        activities = day["activities"]
        _require(set(day["quick"]) == set(keys)
                 and all(item["category"] in keys for item in activities)
                 and len({item["id"] for item in activities}) == len(activities),
                 "activity assignment")
        groups = [[_rich(item["body"]) for item in activities if item["category"] == key]
                  for key in keys]
        by_id={a['id']:a for a in activities}
        shortcuts=[]
        for key,items in zip(keys,groups):
            subset=[_rich(r) for ref in day['quick'][key] for r in by_id[ref]['shorts']]
            shortcuts.append(" · ".join(subset or items or ["None planned"]))
        transition=bool(set(day['locations'])-previous)
        previous=set(day['locations'])
        rows.append(dict(shortcuts=shortcuts,markers=[m['text'] for m in day['markers']],
                         photo=day['photo'],transition=transition,date=day["date"], zone=day["zone"], title=day["title"],
                         path=path, groups=groups, sheet=day["sheet"],
                         pins=[i for i,p in enumerate(trip["places"]) if day["date"] in p["dates"]],
                         resources=[r["url"] for r in day["resources"]]))
    filters = [dict(label="", dates=[d["date"] for d in days])]
    for kind in ("locations", "facets"):
        for name in dict.fromkeys(name for d in days for name in d[kind]):
            filters.append(dict(label=name, dates=[d["date"] for d in days if name in d[kind]]))
    filters.append(dict(label="", dates=[d["date"] for d in days if d["transport"]]))
    spec=dict(path="/travel/" + slug + "/", labels=labels, rows=rows, filters=filters,
                facts=trip.get('packingFacts',{}),packing=trip['packing'], title=trip["title"], intro=trip["intro"], links=trip["links"],
                routeName=trip['routeName'] or 'The journey',
                chartLabels=[c['title'] for c in trip['charts'] if not c['option']],
                options=[dict(name=o['name'],figures=[c['title'] for c in trip['charts'] if c['option']==o['id']],
                              hotels=[h['name'] for h in o['hotels']],places=[v['name'] for v in o['places']])
                         for o in trip['options']],
                tables=[len(t['rows']) for t in trip['tables']],
                creditLines=len(trip['credits']),noticesCount=len(trip['notices']),
                resourceTitles=[r['name'] for r in trip['resources']],
                journey=bool(trip["intro"] or trip["routeCaption"] or
                             any(not chart["option"] for chart in trip["charts"])),
                notices=bool(trip["notices"]), comparisons=bool(trip["options"]),
                resources=bool(trip["resources"] or trip["tables"]),
                places=places, pins=list(range(len(places))),
                stays=[r["name"] for k in ("lodging", "meals") for r in trip[k]])
    return agenda_spec(spec,trip) if 'agenda' in trip else spec


def _expected_regions(places, days):
    """Compute expected tab membership from the itinerary, independent of the UI."""
    from math import cos, radians
    origin=next((p['town'] for p in places if p['kind']=='Air'),None)
    locations={d['date']:d['locations'] for d in days}
    def labels(p):
        return {p['town'],p['region'],p['country']}
    route=dict.fromkeys(n for d in days for n in d['locations'] if n!=origin)
    route_stops=[p for p in places if labels(p).intersection(route)]
    names=[n for n in route if any(n in labels(p) for p in route_stops)]
    if not names:
        names=list(dict.fromkeys(p['town'] or p['region'] or p['country'] for p in places
                                 if p['type']!='Transportation'))
        names=[n for n in names if n and n!=origin] or ([origin] if origin else [])
    members={n:[] for n in names}
    stays=[p for p in places if p['type']=='Lodging' and p['town'] in names and p['lat'] is not None]
    towns={s['town'] for s in stays}
    districts={}
    for p in route_stops:
        if p['region'] in members:
            districts.setdefault((p['country'],p['town']),p['region'])
    for p in places:
        hits=labels(p).intersection(names)
        if not hits and p['town']:
            hits={districts.get((p['country'],p['town']))}
        day=locations.get(p['date'],[])
        if (len(towns)>1 and len(day)==1 and day[0] in towns and p['type']=='Activity' and
            p['lat'] is not None and p['town']!=origin and not {p['region'],p['country']}.intersection(names)):
            def nearby(stay):
                dy=stay['lat']-p['lat']
                dx=(stay['lon']-p['lon'])*cos(radians(p['lat']))
                return stay['country']==p['country'] and dx*dx+dy*dy<=(10/111)**2
            if {s['town'] for s in stays if nearby(s)}==set(day):
                hits=set(day)
        for n in hits:
            if n in members:members[n].append(p['id'])
    result=[dict(label=n,ids=ids) for n,ids in members.items() if ids]
    if origin and origin not in names and not any(p['town']==origin for p in route_stops):
        result.append(dict(label=None,ids=[p['id'] for p in places if p['town']==origin]))
    return result


def agenda_spec(spec,trip):
    from urllib.parse import quote
    from events import span
    def order(e):
        return (e['status']=='Maybe', e['date'] or '9999',e['start'] or '24',e['status'])
    places=[]
    for e in sorted(trip['agenda'],key=order):
        refs=trip['eventLinks'].get(e['id'],[])
        urls={}
        def add(title,url):
            if url and url not in urls:urls[url]=dict(text=title,url=url)
        add(next((r['text'] for r in refs if r['url']==e['url']),'Details'),e['url'])
        for r in refs:add(r['text'],r['url'])
        add('Image',e['image'])
        if e['lat']!=None or e['address']:
            where=', '.join(filter(None,[e['address'],e['town'],e['country']]))
            if e['lat']!=None:where=','.join(str(v if int(v)!=v else int(v)) for v in (e['lat'],e['lon']))
            if not any(u.startswith(('https://www.google.com/maps','https://google.com/maps')) for u in urls):
                add('Google Maps','https://www.google.com/maps/search/?api=1&query='+quote(where,safe="~()*!.'-"))
        add(e['source'],e['sourceUrl'])
        places.append(dict(id=e['id'],name=e['name'],category=e['kind'],kind=e['kind'],region=e['region'],
                           town=e['town'],country=e['country'],date=e['date'],dates=span(e),status=e['status'],type=e['type'],lat=e['lat'],lon=e['lon'],
                           links=list(urls.values())))
    spec.update(agenda=True,places=places,pins=list(range(len(places))),regions=_expected_regions(places,trip['days']),
                stays=[p['name'] for p in places if p['type']=='Lodging' or
                       (p['type']=='Activity' and p['kind'].lower() in ('eat','meal'))])
    travel=[]
    for d in spec['rows']:
        d['pins']=[i for i,p in enumerate(places) if not p['date'] or d['date'] in p['dates']]
        plan=[places[i] for i in d['pins'] if places[i]['status']!='Maybe']
        d['agenda']={e['id']:e['status'] for e in plan}
        d['groups']=[[] for _ in spec['labels']]
        for e in plan:
            if e['type']=='Transportation' and d['date'] not in travel:travel.append(d['date'])
            if e['type']!='Activity':continue
            label='Eat' if e['kind']=='Meal' else e['kind']
            idx=next((i for i,v in enumerate(spec['labels']) if label.lower()==v.lower()),0)
            d['groups'][idx].append(e['name'])
    spec['filters'][-1]['dates']=travel
    return spec



def _local_file(root, url, origin):
    relative = unquote(url[len(origin):].partition("?")[0])
    file = (root / relative).resolve()
    if not file.is_relative_to(root):
        return None
    if file.is_dir():
        file = (file / "index.html").resolve()
    elif not file.suffix and not file.exists():
        file = file.with_suffix(".html").resolve()
    if file.is_relative_to(root) and file.is_file():
        return file
    return None


# Installed before the page scripts in every frame. Only inspect in-memory
# values inside Chrome. No clipboard permissions, OS shares, dialogs or prints.
_STUBS = r"""(() => {
  const sink = window.__releaseSink = {copies: [], shares: [], prints: 0};
  const stub = (object, key, value) => Object.defineProperty(object, key, {value});
  stub(navigator, 'clipboard', {
    writeText: async text => { sink.copies.push([String(text)]) },
    write: async items => {
      const values = [];
      for (const item of items) for (const type of item.types) {
        if (!['text/plain','text/html'].includes(type)) continue;
        const body = await (await item.getType(type)).text();
        if (type === 'text/plain') values.push(body);
        else {
          const t = document.createElement('template');
          t.innerHTML = body;
          values.push(t.content.textContent);
        }
      }
      sink.copies.push(values);
    }
  });
  stub(navigator, 'share', async data => { sink.shares.push(data.url) });
  stub(navigator, 'canShare', () => true);
  stub(document, 'execCommand', () => false);
  stub(window, 'print', () => { sink.prints++ });
})()"""


# A handle keeps expected facts and element references private to the probe.
# All comparisons involving content, links and system actions stay in the page.
_PROBE = r"""spec => {
  const all = (s, parent=document) => [...parent.querySelectorAll(s)];
  const one = (s, parent=document) => {
    const nodes = all(s, parent);
    check(nodes.length === 1, 'unique ' + s);
    return nodes[0];
  };
  class Violation extends Error {}
  const check = (ok, message) => { if (!ok) throw new Violation(message) };
  const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
  const norm = s => String(s).replace(/\s+/g, ' ').trim();
  const text = e => norm(e.textContent);
  const shown = e => !!e.getClientRects().length && e.checkVisibility({opacityProperty:true,visibilityProperty:true});
  const present = (e, yes, name) => {
    check(shown(e) === !!yes, name + ' visibility');
    if (yes) check(!e.closest('[hidden],[inert],[aria-hidden=true]') && !e.disabled, name + ' inactive');
    else check(!!e.closest('[hidden]'), name + ' missing hidden');
  };
  const order = nodes => nodes.slice(1).every((e,i) => nodes[i].compareDocumentPosition(e) & 4);
  const label = e => norm(e.getAttribute('aria-label') || e.title || e.innerText || text(e));
  const controls = 'button,a[href],input,select,textarea,[tabindex]:not([tabindex="-1"])';
  const tick = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const overflow = () => check(document.documentElement.scrollWidth <= innerWidth, 'horizontal overflow');
  function within(e) {
    const box=e.getBoundingClientRect();
    check(box.left>=-1 && box.right<=innerWidth+1 && box.width>0 && box.height>0,
          'control clipped horizontally');
  }
  const at = path => check(location.pathname === path && !location.search && !location.hash, 'canonical URL');
  const sink = window.__releaseSink;
  const styles = {};
  function style(key, e) {
    const s = getComputedStyle(e);
    const values = [e.localName, e.getAttribute('role'),
      ...[...e.classList].filter(k=>!['current','selected','active','expanded','open'].includes(k)).sort(),
      ...'display position fontFamily fontSize fontWeight fontStyle lineHeight letterSpacing color backgroundColor textAlign textTransform minHeight padding gap borderRadius textDecorationLine'.split(' ').map(k=>s[k])];
    if (styles[key]) check(same(styles[key], values), 'inconsistent ' + key);
    styles[key] = values;
  }
  function noOverrides() {
    check(all('script[src]').length===1,'single application');
    check(!all('style,body [style],body[style]').length && !document.adoptedStyleSheets.length,
          'local styles');
    check(!all('*').some(e=>e.shadowRoot || e.getAttributeNames().some(k=>/^on/i.test(k))),
          'inline handler or shadow tree');
    const sheets = all('link[rel~="stylesheet"]');
    check(sheets.length === 1 && sheets[0].sheet && !sheets[0].disabled, 'shared stylesheet');
    const assets = [...sheets, ...all('script[src]')];
    check(assets.every(e => {
      const u = new URL(e.href || e.src);
      return u.origin === location.origin && u.pathname.startsWith('/travel/') &&
             !u.pathname.startsWith(spec.path);
    }), 'guide-local bundle');
    check(!all('script:not([src])').some(e=>e.type !== 'application/json' && text(e)),
          'inline executable');
    styles.bundles = assets.map(e => e.href || e.src);
  }
  function inactive() {
    for (const e of all('main [hidden],dialog [hidden]')) {
      check(!shown(e) && !!e.closest('[inert]') &&
            !e.matches('a[href]') && !e.querySelector('a[href]'), 'active hidden subtree');
    }
  }
  const nav = one('nav.filters'), bar = one('div.toolbar'), journey = one('section.journey');
  const intro = one('p.journey-copy',journey), toggle = one('button#journey-switch',journey);
  const entries = all('.entry'), filters = all('button[data-filter]',nav);
  const dialog = one('dialog'), count = one('[data-action=count]',nav);
  const tool = name => one('[data-action=' + name + ']',one('main'));
  const dated = spec.rows.length > 0;
  const active = e => check(document.activeElement === e, 'focus restoration');
  const day = i => {
    const row = entries[i], data = spec.rows[i];
    const heading = one('h2 button.disclose',row), panel = one('.panel',row);
    const quick = one('.quick',row), fold = one('button[data-fold]',panel);
    const actions = one('.day-actions',panel), sheet = one('a[data-row]',actions);
    const tools = one('.day-tools',row);
    const buttons = all('button', tools);
    return {row,data,heading,panel,quick,fold,actions,sheet,tools,buttons};
  };
  function headings(nodes) {
    check(same(nodes.map(text), spec.labels), 'category labels or order');
  }
  function collapsed(i) {
    const {row,data,heading,panel,quick,fold,actions,sheet,tools,buttons} = day(i);
    check(row.matches('.transition')===data.transition,'location change');
    check(same(all('.day-marker',row).map(text),data.markers.map(norm)), 'markers');
    check((one('.wide .scene img',row).getAttribute('src')||'')===data.photo,'day image');
    check(row.dataset.date === data.date && one('time[datetime]',heading).dateTime === data.date,
          'day identity');
    check(!row.matches('.expanded') && heading.getAttribute('aria-expanded') === 'false',
          'collapsed state');
    check(heading.getAttribute('aria-controls') === panel.id && !!panel.id &&
          panel.hidden && panel.inert, 'panel association or hidden state');
    check(buttons.length === 2 && /^copy\b/i.test(label(buttons[0])) &&
          /^share\b/i.test(label(buttons[1])), 'day tools');
    check(order([heading,tools,quick,panel]) && order([actions,fold]), 'day order');
    for (const e of [row,heading,quick,...buttons]) present(e,true,'collapsed day');
    for (const e of [heading,...buttons]) within(e);
    present(panel,false,'panel');
    check(same([...panel.children].map(e=>e.className),
        ['wide','notes','warnings','columns','night','day-actions','fold text-link']), 'panel order');
    const terms = all('.quick-line:not(.commitments) dt',quick);
    headings(terms);
    if(spec.agenda) {
      for(const node of [panel,quick]) {
        const displayed=all('[data-event]',node);
        check(displayed.length===Object.keys(data.agenda).length &&
          new Set(displayed.map(e=>e.dataset.event)).size===displayed.length &&
          displayed.every(e=>data.agenda[e.dataset.event]===one('.event-status',e).dataset.status &&
            text(one('.event-status',e))===data.agenda[e.dataset.event] && data.agenda[e.dataset.event]!=='Maybe'),
          'committed events and badges');
        for(const badge of all('.event-status',node)) {
          const style=getComputedStyle(badge);
          check(style.textTransform==='uppercase' && +style.fontWeight<=400 &&
                style.fontSize===(matchMedia('(max-width:768px)').matches?'9px':'10px'),'lightweight event status');
        }
      }
      for(const title of all('.event-detail strong',panel)) {
        const weight=+getComputedStyle(title).fontWeight;
        check(weight>400 && weight<600,'event title weight');
      }
    } else check(same(all('dd',quick).map(text),data.shortcuts.map(norm)),'shortlist content or order');
    for (const term of terms) { present(term,true,'quick label'); style('quick',term) }
    headings(all('.listcol h3',panel));
    check(all('button[data-fold]',row).length === 1 && all('[data-row]',row).length === 1,
          'permanent day actions');
    check(!sheet.hasAttribute('href'), 'collapsed Sheet target');
    style('heading',heading); style('copy',buttons[0]); style('share',buttons[1]);
  }
  function selection(index) {
    const selected = spec.filters[index];
    check(same(entries.filter(shown).map(r=>r.dataset.date),selected.dates), 'filter membership');
    if (dated) {
      check(filters.every((f,i)=>!shown(f) || f.getAttribute('aria-pressed') === String(i===index)),
            'filter pressed state');
      check(Number(text(count).match(/\d+/)?.[0]) === selected.dates.length, 'visible date count');
    }
    present(journey,index===0 && spec.journey,'journey');
    overflow();
  }
  function todayIndex() {
    const now = new Date();
    return spec.rows.findIndex(d => {
      const parts = new Intl.DateTimeFormat('en', {timeZone:d.zone,year:'numeric',month:'2-digit',
                     day:'2-digit'}).formatToParts(now);
      return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-') === d.date;
    });
  }
  function overview() {
    at(spec.path);
    const home = one('header .travel-home');
    check(home.href === location.origin + '/travel/' && shown(home),'home link');
    check(same(all('header.hero > *').map(e=>e.className),
        ['travel-home','cover image-frame','eyebrow','','rule','dates','party','stage','trip-qr']),'hero template');
    check(!shown(one('.trip-qr')),'trip QR is print only');
    check(same(all('body > *').map(e=>e.localName),['a','header','main','footer','dialog','div']),'page template');
    check(text(one('header h1')) === norm(spec.title), 'guide title');
    const main = one('main'), tree = ['nav.filters','section.journey',
      'section.notices','section.itinerary','section.comparisons','section.resources'];
    if(spec.agenda) tree.splice(1,0,'div.event-refresh');
    check(main.children.length===tree.length && tree.every((s,i)=>main.children[i].matches(s)),
          'main order');
    for (const [name,yes] of Object.entries({notices:spec.notices,itinerary:dated,
          resources:spec.resources,comparisons:spec.comparisons})) {
      present(one('section.'+name,main),yes,name);
    }
    function verifyCharts(node,expected) {
      check(same(all('.journey-frame .geo-chart',node).map(x=>x.getAttribute('aria-label')),
           expected),'route figure inventory');
    }
    verifyCharts(journey,spec.chartLabels);
    const destinations=all('.destination');
    check(destinations.length===spec.options.length,'comparison count');
    destinations.forEach((node,i)=>{
      const ref=spec.options[i];
      check(text(one('h3',node))===norm(ref.name), 'option name');
      verifyCharts(node,ref.figures);
      const parts=all('.facts',node);
      check(parts.length===2 && [ref.hotels,ref.places].every((list,k)=>
        same(all('.fact h4',parts[k]).map(text),list.map(norm))), 'comparison details');
    });
    check(same(all('.resources .fact h4').map(text),spec.resourceTitles.map(norm)) &&
        same(all('.resources table tbody').map(t=>t.rows.length),spec.tables) &&
        all('footer details .lines p').length===spec.creditLines &&
        all('.notices p').length===spec.noticesCount,'resource inventory');
    check(entries.every(r=>r.closest('section.itinerary')) && entries.length===spec.rows.length,
          'day inventory');
    check(new Set(all('[id]').map(e=>e.id)).size===all('[id]').length,'duplicate ID');
    check(!dialog.open && !shown(dialog),'initial dialog');
    check(!document.body.textContent.includes('\u2197') && all('footer .icon-credit').length===1,
          'external link mark or credit');
    check(all('.trip-tools a[data-action=tripit][target="_blank"], a[data-row][target="_blank"], .pack-links a:first-of-type').every(a=>
      a.querySelectorAll('.offsite[aria-hidden=true]').length===1),'missing external icon');
    present(nav,true,'navigation'); present(bar,true,'toolbar');
    const strip=one('.tab-strip',nav), tools=one('.trip-tools',nav);
    present(strip,dated,'filters'); present(tools,true,'trip tools');
    check(filters.length===spec.filters.length && filters.length===all('button[data-filter]',strip).length &&
          filters[0].dataset.filter==='all' && filters.at(-1).dataset.filter==='travel' &&
          new Set(filters.map(e=>e.dataset.filter)).size===filters.length,'filter inventory');
    filters.forEach((e,i)=>{
      const f=spec.filters[i];
      present(e,f.dates.length,'filter');
      if (f.label) check(text(e)===norm(f.label),'filter order');
    });
    const expected = {today:todayIndex()>=0,map:spec.pins.length,stays:spec.stays.length,
      packing:true,print:true,maps:spec.links.maps,tripit:spec.links.tripit,sheet:spec.links.sheet,...(spec.agenda?{refresh:true}:{}),count:dated};
    const actions = parent => [...parent.children].map(e=>e.dataset.action);
    check(bar.parentElement===nav && nav.firstElementChild===bar && nav.contains(tools) &&
          same(actions(bar),['map','stays','packing']) &&
          same([...bar.children].map(text),['Map & Places','Stays & Meals','Packing List']) &&
          Math.abs([...bar.children].find(shown).getBoundingClientRect().left-bar.getBoundingClientRect().left)<1, 'guide section labels or alignment');
    if (innerWidth>=1024) {
      const mid=e=>e.getBoundingClientRect().top+e.getBoundingClientRect().height/2;
      check(Math.abs(mid(bar)-mid(tools))<1 && (!dated || Math.abs(mid(strip)-mid(tools))<1),'single navigation row');
    }
    check([...bar.children,tool('tripit')].every(e=>getComputedStyle(e).fontWeight==='400'),'regular navigation links');
    const tabs=all('button',strip).filter(shown);
    if (dated && strip.scrollWidth<=strip.clientWidth) {
      const left=tabs[0].getBoundingClientRect().left, right=tabs.at(-1).getBoundingClientRect().right;
      check(Math.abs(left+right-2*nav.getBoundingClientRect().x-nav.getBoundingClientRect().width)<3,'tab alignment');
    }
    check(same(actions(tools),['tripit','maps','sheet','print',...(spec.agenda?['refresh']:[])]) &&
          text(tool('tripit'))==='TripIt' && strip.contains(tool('today')), 'trip tools order');
    for (const [key,name] of Object.entries({maps:'Google Maps',sheet:'Google Sheet',print:'Print',
        ...(spec.agenda?{refresh:'Refresh itinerary from Google Sheets'}:{})})) {
      const e=tool(key);
      check(!text(e) && e.getAttribute('aria-label')===name && e.title===name &&
            !!one('svg.glyph[aria-hidden=true] path',e).getAttribute('d'), 'trip icon or accessible name');
    }
    for (const [name,yes] of Object.entries(expected)) {
      const e=tool(name);
      present(e,yes,name);
      if (name==='packing') check(e.matches('a') && e.getAttribute('href')===spec.path+'packing' && text(e)==='Packing List','packing link');
      else if (name in spec.links) {
        check(e.matches('a') && (yes ? e.getAttribute('href')===yes : !e.hasAttribute('href')),
              'toolbar destination');
      } else if (name!=='count') check(e.matches('button'),'toolbar control');
      if (yes) { within(e); style('tool '+name,e) }
    }
    check(!dated || count.getAttribute('aria-live')==='polite' || count.matches('[role=status],output'),
          'count announcements');
    selection(0);
    if (spec.journey) {
      present(toggle,true,'journey switch');
      check(toggle.getAttribute('aria-expanded')==='true','journey open');
      style('journey switch',toggle);
      present(intro,spec.intro,'intro');
    }
    if (spec.intro) {
      check(text(intro)===norm(spec.intro),'intro content');
      const s = getComputedStyle(intro);
      check(s.fontFamily.split(',')[0].replace(/["']/g,'').trim()==='Cormorant Garamond' &&
        s.fontStyle==='italic' && s.fontWeight==='400' && s.color==='rgb(77, 82, 84)' &&
        Math.abs(parseFloat(s.lineHeight)/parseFloat(s.fontSize) - 1.58)<0.01 && s.fontSize===(innerWidth>=768?'24px':'19px') && ['left','start'].includes(s.textAlign) &&
        intro.getBoundingClientRect().width <= 851 &&
        [...document.fonts].some(f=>f.family.replace(/["']/g,'')==='Cormorant Garamond' &&
          f.style==='italic' && f.status==='loaded'), 'intro typography or font load');
      style('intro',intro);
    }
    for (const [role,e] of Object.entries({home,bar,title:one('header h1'),footer:one('footer')}))
      style(role,e);
    if (dated) style('all days',filters[0]);
    noOverrides(); inactive();
  }
  function aligned(i) {
    const {row,heading} = day(i);
    active(heading);
    const rect = row.getBoundingClientRect(), h = heading.getBoundingClientRect();
    const navBottom = Math.max(0,nav.getBoundingClientRect().bottom);
    const margin = parseFloat(getComputedStyle(row).scrollMarginTop) ||
                   parseFloat(getComputedStyle(heading).scrollMarginTop) || navBottom;
    const top = Math.min(margin, rect.top+scrollY);
    const end = scrollY+innerHeight >= document.documentElement.scrollHeight-2;
    check(h.top>=navBottom-2 && h.top<innerHeight &&
          (Math.abs(rect.top-top)<=2 || (end && rect.top>top)), 'heading alignment');
    overflow();
  }
  function opened(i) {
    const {row,data,heading,panel,quick} = day(i);
    check(one('.entry.expanded')===row && row.dataset.date===data.date &&
          heading.getAttribute('aria-expanded')==='true' && !panel.hidden, 'open state');
    present(panel,true,'open panel'); present(quick,false,'expanded quick');
    at(spec.path + data.path);
    aligned(i);
  }
  function closed(i) {
    check(!all('.entry.expanded').length, 'still expanded');
    at(spec.path); aligned(i); collapsed(i);
  }
  function expandedContent(i) {
    const {data,panel,fold,actions,sheet,buttons} = day(i);
    const cols = all('.listcol',panel);
    headings(cols.map(c=>one('h3',c)));
    cols.forEach((c,j)=>{
      const heading=one('h3',c);
      present(heading,true,'activity heading'); style('category',heading);
      const items = all('li',c).filter(shown);
      const bodies = data.groups[j];
      const plain = s=>norm(s.replace(/\s*\u2197\ufe0f?/g,''));
      check(items.length===bodies.length && bodies.every((v,k)=>plain(text(items[k])).includes(plain(v))),
            'activity count or order');
      if (!bodies.length) check(/none planned/i.test(c.innerText),'empty category');
    });
    present(actions, data.sheet || data.pins.length || data.resources.length,'day actions');
    present(sheet,data.sheet,'Sheet row');
    check(data.sheet ? sheet.getAttribute('href')===data.sheet : !sheet.hasAttribute('href'),
          'Sheet row target');
    const map = one(spec.agenda?'button.day-map':'button',actions);
    present(map,spec.agenda||data.pins.length,'day map');
    if(spec.agenda) present(one('button.day-stays',actions),true,'day stays');
    const links = all('a',actions).filter(e=>e!==sheet && shown(e));
    check(order([sheet,map,...links,fold]) && links.length===data.resources.length &&
      links.every((e,j)=>{
        const ref=data.resources[j];
        if (e.getAttribute('href')===ref) return true;
        const target=spec.rows.find(d=>ref==='#day-'+d.date);
        return target && e.href===location.origin+spec.path+target.path;
      }),'day resources');
    present(fold,true,'bottom Close');
    within(fold);
    const r=fold.getBoundingClientRect(), p=panel.getBoundingClientRect();
    check(all(controls,panel).filter(shown).at(-1)===fold &&
          Math.abs(r.left+r.right-p.left-p.right)<=4 && /^close\b/i.test(label(fold)),
          'final centered Close');
    for (const e of buttons) present(e,true,'expanded tool');
    style('fold',fold);
    return map;
  }
  async function copyShare(i) {
    const {data,buttons} = day(i);
    sink.copies.length = sink.shares.length = 0;
    buttons[0].click();
    for (let n=0; n<25 && !sink.copies.length; n++)
      await new Promise(r=>setTimeout(r,10));
    check(sink.copies.length===1 && sink.copies[0].length>0,'copy dispatch');
    for (const value of sink.copies[0]) {
      let rest = norm(value).toLowerCase();
      check(rest.includes(norm(data.title).toLowerCase()),'copy day');
      for (const label of spec.labels) {
        const pos = rest.indexOf(label.toLowerCase());
        check(pos>=0,'copy category order');
        rest=rest.slice(pos+label.length);
      }
    }
    buttons[1].click(); await Promise.resolve();
    check(sink.shares.length===1 && !!sink.shares[0],'share dispatch');
    const target = new URL(sink.shares[0]);
    check(target.pathname===spec.path+data.path && !target.hash && !target.search &&
          !target.username && !target.password &&
          (target.protocol==='https:' || target.origin===location.origin) &&
          (spec.local || target.origin===location.origin),'share destination');
  }
  function mapResults(pane, expected) {
    const count = one('.result-count',pane), list = one('ol.places',pane);
    const diagram = one('.diagram',pane);
    const items = all(':scope > li',list);
    present(count,true,'map count');
    check(Number(text(count).match(/\d+/)?.[0])===expected.length,'matched place count');
    present(list,expected.length,'place list');
    check(items.length===expected.length && items.every(shown),'map list length');
    const hasPoint=p=>p.point ?? (Number.isFinite(p.lat) && Number.isFinite(p.lon));
    const plotted = expected.filter(hasPoint);
    present(diagram,plotted.length,'relative diagram');
    const labels = all('svg text',diagram).filter(shown).map(e=>Number(text(e)));
    check(labels.length===plotted.length && new Set(labels).size===labels.length &&
          labels.every(n=>Number.isInteger(n) && n>0 && n<=items.length),'diagram point count');
    // Numbered points refer to positions in the rendered list. Validate the
    // multiset, including link identities, without dictating the list sort.
    const remaining = expected.slice();
    items.forEach((item,index)=>{
      const name = one('h3',item);
      const targets = all('a[href]',item).filter(shown).map(e=>e.getAttribute('href'));
      const found = remaining.findIndex(p=>norm(p.name)===text(name) &&
        hasPoint(p)===labels.includes(index+1) && p.links.every(ref=>targets.includes(ref.url||ref)));
      check(shown(name) && found>=0,'map place, link or coordinate membership');
      remaining.splice(found,1);
    });
  }
  async function mapFilters(pane, ids) {
    const places = ids.map(i=>spec.places[i]);
    mapResults(pane,places);
    const search = one('input[type=search]',pane);
    present(search,true,'map search');
    const change = (e,value,kind) => {
      e.value=value;
      e.dispatchEvent(new Event(kind,{bubbles:true}));
    };
    change(search,'zzzzzzzzzzzzzzzzzzzzzzzz','input'); await tick();
    mapResults(pane,[]);
    change(search,'','input'); await tick();
    mapResults(pane,places);
    for (const field of ['region','category']) {
      const e = one(field==='region'?'select[aria-label=Region]':'select[aria-label=Category]',pane);
      const values = [...new Set(places.map(p=>p[field]).filter(Boolean))];
      present(e,values.length>1,'map selector');
      if (values.length<2) continue;
      check(e.options.length===values.length+1 && !e.value &&
            values.every(v=>[...e.options].some(o=>o.value===v)), 'map selector options');
      change(e,values[0],'change'); await tick();
      mapResults(pane,places.filter(p=>p[field]===values[0]));
      change(e,'','change'); await tick();
      mapResults(pane,places);
    }
  }
  function eventResults(pane,expected) {
    const items=all('.event-entry',pane);
    check(items.length===expected.length && items.every(shown) &&
      Number(text(one('.result-count',pane)).match(/^\d+/)?.[0])===expected.length,'event inventory');
    const sections=all('.event-group',pane);
    const groups=[['Booked & Planned',expected.filter(p=>p.status!=='Maybe')],
                  ['Maybe',expected.filter(p=>p.status==='Maybe')]].filter(([,list])=>list.length);
    check(groups.length===sections.length && groups.every(([title,list],i)=>
      text(one('h3',sections[i]))===title && shown(one('h3',sections[i])) &&
      same(all('.event-entry',sections[i]).map(e=>e.dataset.event),list.map(p=>String(p.id)))),
      'event sections and order');
    items.forEach((item,i)=>{
      const p=expected[i],badge=one('.event-status',item),dates=one('.event-dates',item);
      check(item.dataset.event===String(p.id) && text(one('h4',item))===norm(p.name) &&
        text(one('.event-number',item))===String(i+1),'event name and position');
      check(shown(badge) && badge.dataset.status===p.status && text(badge)===p.status &&
        getComputedStyle(badge).textTransform==='uppercase' && +getComputedStyle(badge).fontWeight<=400 &&
        getComputedStyle(badge).fontSize==='10px',
        'event badge');
      check(shown(dates) && text(dates) && (!p.dates || same(all('a[href]',dates).map(a=>a.getAttribute('href')),
        p.dates.filter(d=>spec.rows.some(r=>r.date===d)).map(d=>'#day-'+d))),'event dates');
      const links=all('.references a[href]',item);
      check(links.length===p.links.length && links.every((a,j)=>shown(a) &&
        a.getAttribute('href')===(p.links[j].url||p.links[j]) &&
        (!p.links[j].text || text(a)===norm(p.links[j].text))),'event links');
    });
    const diagram=one('.diagram',pane);
    const indices=expected.flatMap((p,i)=>Number.isFinite(p.lat)&&Number.isFinite(p.lon)?[i+1]:[]);
    const overview=diagram.querySelector('.atlas-area');
    present(diagram,indices.length || overview,'event diagram');
    if(overview) {
      check(!indices.length && expected.length && shown(overview) &&
        !all('.atlas-pin',diagram).length && text(overview).includes('No event pins'),
        'region overview has no event pins');
    }
    if(!indices.length) return;
    const atlas=one('.event-atlas',diagram);
    check(shown(atlas) && same(all('.atlas-legend span',atlas).filter(shown).map(text),
      ['Booked','Planned','Maybe']),'map legend');
    const marks=all('.atlas-legend span',atlas).map(s=>getComputedStyle(s,'::before'));
    check(marks[0].borderRadius!==marks[1].borderRadius &&
      (matchMedia('(forced-colors: active)').matches || marks[0].backgroundColor!==marks[1].backgroundColor),
      'distinct booked and planned markers');
    check(shown(one('a[href="https://www.openstreetmap.org/copyright"]',atlas)),'map credit');
    const pins=all('.atlas-pin',atlas);
    const numbers=pins.flatMap(b=>b.dataset.indices.split(',').map(Number));
    check(same(numbers.sort((a,b)=>a-b),indices),'numbered map coverage');
    for(const pin of pins) {
      const ids=pin.dataset.indices.split(',').map(Number);
      check(shown(pin) && label(pin) && (ids.length===1?
        text(one('b',pin))===String(ids[0]) && pin.classList.contains(expected[ids[0]-1].status.toLowerCase()):
        pin.classList.contains('cluster') && text(one('b',pin))==='×'+ids.length),'map pin or cluster');
    }
  }
  async function eventFilters(pane,places,whole,limited) {
    const box=dialog.getBoundingClientRect();
    const verify=list=>{
      const now=dialog.getBoundingClientRect();
      check(['x','y','width','height'].every(k=>Math.abs(now[k]-box[k])<1),
        'stable dialog across filters');
      eventResults(pane,list);
    };
    const tabs=all('[role=tab]',pane), last=tabs.at(-1);
    const choices=one('.event-categories',pane);
    const status=one('select',pane);
    check(!all('input[type=search]',pane).length && status.getAttribute('aria-label')==='Status' &&
      status.value==='' && same([...status.options].map(o=>o.value),['','Booked','Planned','Maybe']),
      'status is the only dropdown');
    check(matchMedia('(forced-colors: active)').matches ||
      (getComputedStyle(status).appearance==='none' && parseFloat(getComputedStyle(status).paddingRight)>=28),
      'inset dropdown arrow');
    check(order([one('[role=tablist]',pane),choices,one('.diagram',pane),status,one('.event-groups',pane)]) &&
      shown(status) && shown(choices),'directory navigation order');
    check(last && text(last)==='All regions' && tabs.every(shown) &&
      one('[role=tab][aria-selected=true]',pane)===(limited?last:tabs[0]),'default region');
    const expectedTabs=spec.regions.map(r=>({
      label:r.label,items:places.filter(p=>r.ids.includes(p.id))
    })).filter(r=>r.items.length);
    check(tabs.length===expectedTabs.length+1,'regional tab count');
    for(const [i,region] of expectedTabs.entries()) {
      check(region.label===null || text(tabs[i])===norm(region.label),'itinerary destination order');
      if(limited) continue;
      if(i) { tabs[i].click(); await tick() }
      verify(region.items);
    }
    if(!limited && expectedTabs.length) { last.click(); await tick() }
    verify(places);
    const buttons=all('button',choices);
    const kinds=[...new Set(places.map(p=>p.category).filter(Boolean))].sort();
    check(same(buttons.map(text),['All',...kinds.map(norm)]) && buttons.every(shown) &&
      one('[aria-pressed=true]',choices)===buttons[0],'category links');
    if(kinds.length) {
      buttons[1].click(); await tick();
      check(one('[aria-pressed=true]',choices)===buttons[1],'active category');
      verify(places.filter(p=>p.category===kinds[0]));
      buttons[0].click(); await tick();
    }
    for(const value of ['Maybe','']) {
      status.value=value;
      status.dispatchEvent(new Event('change',{bubbles:true}));
      await tick();
      verify(places.filter(p=>!value || p.status===value));
    }
    const scope=one('.event-scope',pane);
    present(scope,limited,'day scope');
    if(limited) {
      scope.click(); await tick(); verify(whole);
      scope.click(); await tick(); verify(places);
    }
    const pins=all('.atlas-pin',pane);
    for(const pin of pins.filter(p=>p.matches('.cluster'))) {
      pin.click();
      const menu=one('.atlas-menu',pane),choices=all('.atlas-choice',menu);
      const ids=pin.dataset.indices.split(',').map(Number);
      check(shown(menu) && choices.length===ids.length && choices.every((choice,i)=>{
        const p=places[ids[i]-1];
        return shown(choice) && text(one('b',choice))===String(ids[i]) &&
          text(one('span',choice))===norm(p.name) && text(one('small',choice))===p.status;
      }),'overlapping map places');
      one('button[aria-label="Close nearby places"]',menu).click();
    }
    if(pins.length) {
      const pin=pins[0], first=Number(pin.dataset.indices.split(',')[0]);
      pin.click();
      if(pin.matches('.cluster')) all('.atlas-choice',pane)[0].click();
      check(document.activeElement===all('.event-entry',pane)[first-1],'map selection');
    }
  }
  async function openDialog(button, items, isMap) {
    button.focus(); button.click(); await tick();
    check(dialog.open && dialog.matches(':modal') && shown(dialog),'dialog open');
    const close=document.activeElement;
    check(dialog.contains(close) && close.matches('button') && /close/i.test(label(close)),
          'dialog focus');
    check(dialog.getAttribute('aria-label') ||
          document.getElementById(dialog.getAttribute('aria-labelledby')), 'dialog label');
    const map=one('.map-pane',dialog), stay=one('.stay-pane',dialog);
    present(map,isMap,'map pane'); present(stay,!isMap,'stays pane');
    if(spec.agenda) {
      const limited=!!button.closest('.day-actions');
      const whole=isMap?spec.places:spec.places.filter(p=>p.type==='Lodging' ||
        (p.type==='Activity' && ['meal','eat'].includes(p.kind.toLowerCase())));
      if(!isMap) check(same(whole.map(p=>p.name),spec.stays),'stays inventory');
      const places=limited?whole.filter(p=>items.includes(spec.places.indexOf(p))):whole;
      await eventFilters(isMap?map:stay,places,whole,limited);
      dialog.scrollTop=0;
      close.focus({preventScroll:true});
    } else if (isMap) await mapFilters(map,items);
    else {
      const facts=all('article.fact',stay).filter(shown);
      check(facts.length===items.length && facts.every((e,i)=>text(e).includes(norm(items[i]))),
            'stay or meal order');
    }
    overflow();
  }
  async function filtersTest() {
    if (!dated) return;
    for (let i=1;i<filters.length;i++) {
      if (!spec.filters[i].dates.length) continue;
      const excluded=spec.rows.findIndex(d=>!spec.filters[i].dates.includes(d.date));
      if (excluded>=0) {
        day(excluded).heading.click(); await tick(); opened(excluded);
      }
      const f=filters[i];
      f.focus(); f.click(); await tick();
      selection(i); active(f); at(spec.path);
      check(!all('.entry.expanded').length,'filter left open date');
      filters[0].click(); await tick(); selection(0);
    }
  }
  async function printTest() {
    overflow();
    if (dated) { day(0).heading.click(); await tick(); opened(0) }
    const another = filters.findIndex((f,i)=>i>0 && shown(f));
    if (another>0) { filters[another].click(); await tick(); selection(another) }
    if (spec.journey && another<0) {
      const close=all('button',journey).filter(shown).at(-1);
      check(close!==toggle && /close/i.test(label(close)),'route close');
      close.focus(); close.click(); await tick(); active(toggle);
    }
    const before=sink.prints;
    tool('print').click(); await tick();
    check(sink.prints===before+1, 'print dispatch');
    return another;
  }
  function printMedia() {
    check(matchMedia('print').matches,'print mode');
    check(!all('nav,.toolbar,.day-tools,.panel .wide,.panel .columns,.panel .event-detail,dialog,[role=status],button').some(shown),
          'print controls or expanded details');
    const maps=spec.journey && !journey.hidden && toggle.getAttribute('aria-expanded')==='true';
    check(shown(journey)===maps && all('.geo-chart').filter(shown).length===(maps?spec.chartLabels.length:0),
          'print route visibility');
    if (maps) {
      check(text(one('.print-heading',journey))===norm(spec.routeName),'route title');
      for (const pair of all('.chart-row',journey)) {
        const frames=all('figure',pair);
        let bottom;
        for (const frame of frames) {
          const f=frame.getBoundingClientRect(), m=one('.geo-chart',frame).getBoundingClientRect();
          const c=one('.chart-legend',frame).getBoundingClientRect();
          check([m.left-f.left,f.right-m.right,m.top-f.top].every(g=>g>=0 && g<=20) &&
                c.top>=m.bottom && (bottom===undefined || Math.abs(bottom-m.bottom)<1),'aligned route prints');
          bottom=m.bottom;
        }
      }
    }
    const qr=one('.hero .trip-qr'), bounds=qr.getBoundingClientRect();
    const top=one('.hero').getBoundingClientRect();
    check(shown(qr) && qr.href==='https://kibera.com'+spec.path && shown(one('svg path',qr)) &&
          Math.abs(bounds.top-top.top)<1 && Math.abs(bounds.right-top.right)<1,
          'top-right QR opens this guide');
    const points=(node,pt)=>Math.abs(parseFloat(getComputedStyle(node).fontSize)*.75-pt)<.01;
    for (const badge of all('.quick .event-status')) {
      const style=getComputedStyle(badge);
      check(style.borderTopWidth==='0px' && style.backgroundColor!=='rgba(0, 0, 0, 0)' &&
            points(badge,4),'pastel print badge');
    }
    for (const note of all('.warnings p,.notices p')) {
      const style=getComputedStyle(note);
      check(style.fontStyle==='italic' && points(note,6.5),'secondary print note');
    }
    const starts=all('.quick-line dd > .event-brief:first-child').filter(shown).map(brief=>{
      const label=brief.querySelector('.print-label')||one('.brief-label',brief);
      const badge=one('.event-status',brief);
      const [first,...rest]=label.getClientRects();
      check(first && first.left>=badge.getBoundingClientRect().right && badge.scrollWidth<=badge.clientWidth+1 &&
            rest.every(r=>Math.abs(r.left-first.left)<1),'printed event clears its badge and wraps under the text');
      return first.left;
    });
    check(starts.every(x=>Math.abs(x-starts[0])<.1),'printed event text shares a left edge');
    entries.forEach((row,i)=>{
      const head=one('.print-heading',row), info=spec.rows[i];
      check(points(head,11.5) && getComputedStyle(row).paddingBottom===(row.nextElementSibling?'10px':'0px') &&
            getComputedStyle(row,'::before').marginBottom==='10px','printed divider and title');
      check(all('.quick-line dt',row).every(e=>{
              const style=getComputedStyle(e);
              return points(e,5) && style.fontWeight==='400' && style.color==='rgb(95, 117, 133)' &&
                     (style.printColorAdjust||style.webkitPrintColorAdjust)==='exact';
            }) &&
            all('.quick-line dd',row).every(e=>{
              const style=getComputedStyle(e);
              return points(e,7) && Math.abs(parseFloat(style.lineHeight)*.75-9.6)<.02 &&
                     style.letterSpacing==='normal' && style.fontKerning==='auto';
            }),'printed categories and events');
      const parts=[...new Set([text(one('time',row)),info.title,...info.markers])].filter(Boolean);
      check(shown(row) && shown(head) && text(head)===norm(parts.join(' · ')),'printed day header');
      check(shown(one('.quick',row)) && all('.quick-line',row).every(shown),'print missing summary');
    });
  }
  let opener, printState;
  function state() {
    return [location.href,entries.filter(shown).map(e=>e.dataset.date),
            entries.map(e=>e.matches('.expanded')),toggle.getAttribute('aria-expanded'),
            filters.map(e=>e.getAttribute('aria-pressed'))];
  }
  return async ([op,i]) => {
    try {
      switch(op) {
      case 'initial':
        await document.fonts.ready; await tick();
        if (spec.journey && spec.chartLabels.length) {
          check(toggle.getAttribute('aria-expanded')==='false' && !shown(one('.route-body',journey)),
                'maps must start closed');
          toggle.click(); await tick(); await document.fonts.ready;
        }
        overview(); break;
      case 'collapsed': collapsed(i); break;
      case 'switch':
        day(i).heading.click(); await tick(); opened(i);
        check(entries.every((e,j)=>one('.panel',e).hidden===(j!==i)), 'stale panel');
        break;
      case 'open':
        if (!entries[i].matches('.expanded')) day(i).heading.click();
        await tick(); opened(i); expandedContent(i); await copyShare(i); break;
      case 'close': {
        const {fold}=day(i);
        fold.scrollIntoView({block:'center',behavior:'instant'});
        fold.focus({preventScroll:true}); fold.click(); await tick(); closed(i); break;
      }
      case 'route': {
        if (!spec.journey) break;
        const close=all('button',journey).filter(shown).at(-1);
        check(close!==toggle && /close/i.test(label(close)),'route close');
        close.focus(); close.click(); await tick(); active(toggle);
        check(toggle.getAttribute('aria-expanded')==='false' && !shown(close),'route collapse');
        toggle.click(); await tick();
        check(toggle.getAttribute('aria-expanded')==='true' && shown(close),'route reopen');
        break;
      }
      case 'filters': await filtersTest(); break;
      case 'map':
        opener=i<0 ? tool('map') : all('button',day(i).actions).find(b=>/map/i.test(label(b)));
        await openDialog(opener,i<0 ? spec.pins : spec.rows[i].pins,true); break;
      case 'stays':
        opener=i<0 ? tool('stays') : all('button',day(i).actions).find(b=>/stay|meal/i.test(label(b)));
        await openDialog(opener,i<0 ? spec.stays : spec.rows[i].pins,false); break;
      case 'trap':
        // From the last control Chrome can move to browser chrome. Body
        // represents that transition, never allow another page control.
        check(dialog.matches(':modal') && (dialog.contains(document.activeElement) ||
              document.activeElement===document.body), 'dialog tab escape'); break;
      case 'dialog close': {
        opener.click(); await tick();
        check(dialog.open && dialog.contains(document.activeElement),'dialog reopen');
        document.activeElement.click(); break;
      }
      case 'dismiss':
        await tick(); check(!dialog.open && !shown(dialog),'dialog dismissal'); active(opener); break;
      case 'today': {
        await document.fonts.ready; await tick();
        const index=todayIndex();
        check(index>=0 && shown(tool('today')),'Today unavailable');
        const conflict=spec.filters.findIndex(f=>f.dates.length && !f.dates.includes(spec.rows[index].date));
        if (conflict>=0) { filters[conflict].click(); await tick(); selection(conflict) }
        tool('today').click(); await tick(); selection(0); opened(index); break;
      }
      case 'opened': await document.fonts.ready; await tick(); opened(i); break;
      case 'closed': await tick(); closed(i); break;
      case 'prepare print':
        await printTest(); printState=state(); break;
      case 'print': await tick(); printMedia(); break;
      case 'restore':
        await tick(); check(same(state(),printState),'print changed screen state'); break;
      case 'styles': return {styles};
      default: check(false,'unknown phase');
      }
      return {};
    } catch(error) { return {failure:error instanceof Violation ? error.message : 'probe exception'} }
  };
}"""


def _load(page, url, password, selector):
    response = page.goto(url, wait_until="domcontentloaded")
    _require(response and response.ok, "page response")
    locked = page.locator('input[type=password]:visible')
    page.wait_for_function("""s => [...document.querySelectorAll(s + ',input[type=password]')]
        .some(e => e.getClientRects().length)""", arg=selector)
    if locked.count():
        _require(password and page.url.startswith(url.split('/travel/')[0] + '/travel/'),
                 "unlock origin")
        locked.fill(password)
        locked.press("Enter")
    page.locator(selector).first.wait_for(state="visible")
    page.wait_for_load_state("load")


def _home(page, paths):
    ok = page.evaluate("""async paths => {
        await document.fonts.ready;
        const cards = [...document.querySelectorAll('.trip-card')];
        return cards.length === paths.length && cards.every(e=>e.matches('a[href]') &&
          e.checkVisibility({visibilityProperty:true,opacityProperty:true}) &&
          e.href===location.origin+e.getAttribute('href')) &&
          JSON.stringify(cards.map(e=>e.getAttribute('href')).sort()) === JSON.stringify(paths.sort()) &&
          document.documentElement.scrollWidth<=innerWidth;
    }""", paths)
    _require(ok, "homepage card inventory, links or overflow")


def _probe(page, spec):
    handle = page.evaluate_handle(_PROBE, spec)

    def call(op, index=-1):
        result = handle.evaluate("(run,args)=>run(args)", [op, index])
        if "failure" in result:
            reason = result["failure"]
            # Never report a page exception, element text or a dynamic selector.
            base_label = re.sub(r" (visibility|inactive|missing hidden)$", "", reason)
            if not re.fullmatch(r"[A-Za-z ,.#-]{1,60}", reason) or base_label not in _PROBE:
                reason = "missing or duplicate element" if reason.startswith("unique ") else "DOM assertion"
            row = f" day {index+1}" if index >= 0 else ""
            raise ConformanceError(f"{op}{row} ({reason})")
        return result.get("styles")
    return call


def _dialog(page, test, kind, i=-1):
    test(kind, i)
    page.keyboard.press("Tab")
    test("trap")
    page.keyboard.press("Shift+Tab")
    test("trap")
    page.keyboard.press("Escape")
    test("dismiss")
    if i < 0:
        test("dialog close")
        test("dismiss")


def _packing(page, spec, stats):
    # Start through the toolbar. Validate the whole visible record, including trips without dates.
    button=page.locator('[data-action="packing"]')
    button.click()
    pane=page.locator('dialog[open] .pack-pane')
    pane.wait_for()
    pack=spec['packing']
    import packing
    model=packing.project(pack,spec['path'].strip('/').split('/')[-1])
    _require(page.url.endswith(spec['path']+'packing') and pane.locator('h3').inner_text()==pack['title'] and
             pane.locator('.pack-actions a').first.get_attribute('href')==pack['sheet'] and
             pane.locator('.pack-head .pack-print').is_visible() and
             pane.locator('.pack-head .pack-qr').get_attribute('href')=='https://kibera.com'+spec['path']+'packing',
             'packing title or links')
    people=model['groups']
    expected=[]
    for g in people:
        sections=[]
        for item in g['items']:
            heading=item['heading']
            row=[item['display'], ' · '+item['quantity'] if item['quantity'] else '', item['checked'],
                 ' · '.join([g['name'],heading,item['label']])]
            if not sections or sections[-1][0]!=heading:
                sections.append((heading,[]))
            sections[-1][1].append(row)
        expected.append([g['name'],[h for h,_ in sections],
                         [row for _,entries in sections for row in entries]])
    values=pane.evaluate('''node=>[...node.querySelectorAll('.pack-group')].map(g=>[
      g.querySelector('h4').firstChild.textContent,[...g.querySelectorAll('h5')].map(h=>h.textContent),
      [...g.querySelectorAll('label')].map(l=>[l.querySelector('.pack-name').firstChild.textContent,
        l.querySelector('.pack-quantity')?.textContent||'',
        l.querySelector('input').checked,l.querySelector('input').getAttribute('aria-label')])])''')
    _require(values==expected,'packing workbook projection')
    _require(pane.locator('select option').all_text_contents()==['Everyone']+[g['name'] for g in people],
             'packing traveler order')
    _require(pane.evaluate('''node=>[...node.querySelectorAll('h5')].every(h=>
        getComputedStyle(h).textTransform==='uppercase' &&
        h.getBoundingClientRect().bottom<=h.nextElementSibling.getBoundingClientRect().top+1) &&
        Math.abs(node.querySelector('.pack-qr svg').getBoundingClientRect().height-
                 node.querySelector('.pack-print').getBoundingClientRect().height)<1 && [...node.querySelectorAll('.pack-quantity')].every(q=>
        getComputedStyle(q).fontStyle==='italic')'''),'packing typography')
    def dismissed():
        page.wait_for_function('p=>location.pathname===p && !location.hash && !document.querySelector("dialog").open',
                               arg=spec['path'])
    _require(pane.evaluate('node=>node.scrollWidth<=node.clientWidth+1'),'packing overflow')
    toggle=pane.locator('.pack-toggle')
    advice=pane.locator('.pack-advice')
    start=pane.locator('.pack-grid').bounding_box()['y']
    _require(toggle.inner_text()=='What to pack' and toggle.get_attribute('aria-expanded')=='false' and
             toggle.evaluate("b=>b.nextElementSibling?.matches('a') && b.getAttribute('aria-controls')===document.querySelector('.pack-advice').id") and
             advice.evaluate("e=>e.inert && e.offsetHeight===0 && !e.querySelector('a[href]')"),'packing drawer initially closed')
    toggle.press('Enter')
    headings=list(dict.fromkeys(item['heading'] for group in people for item in group['items']))
    weather=spec['facts'].get('weather',[])
    rules=spec['facts'].get('policies',[])
    _require(toggle.get_attribute('aria-expanded')=='true' and
             advice.locator('.pack-tips dt').all_text_contents()==headings and
             all(v.strip() for v in advice.locator('.pack-tips dd').all_text_contents()) and
             sorted(advice.locator('.pack-place a').evaluate_all('nodes=>nodes.map(a=>a.getAttribute("href"))'))==
             sorted(w['source']['url'] for w in weather) and
             advice.locator('.pack-policy a').evaluate_all('nodes=>nodes.map(a=>a.getAttribute("href"))')==
             [rule['source']['url'] for rule in rules] and
             advice.evaluate("""e=>!e.inert && e.querySelector('a[href]')!==null &&
               [...e.querySelectorAll('a')].every(link=>link.href.startsWith('https://') && link.relList.contains('noreferrer')) &&
               e.scrollWidth<=e.clientWidth+1 && e.offsetHeight>80 &&
               Math.abs(e.getBoundingClientRect().bottom-e.nextElementSibling.getBoundingClientRect().top)<1""") and
             pane.locator('.pack-grid').bounding_box()['y']>start+30, 'packing advice layout or sources')
    toggle.press('Space')
    _require(advice.evaluate("e=>e.inert && e.offsetHeight===0 && !e.querySelector('a[href]')"),'packing drawer retained links')
    _require(abs(pane.locator('.pack-grid').bounding_box()['y']-start)<2,'drawer failed to restore layout')
    stats['advice_checks']=stats.get('advice_checks',0)+1
    _require(advice.evaluate("""p=>[...p.querySelectorAll('a')].every(a=>
             a.querySelectorAll('.offsite[aria-hidden=true]').length===1)"""),'packing source icon')
    sync=pane.locator('.pack-sync')
    info=pane.locator('.pack-import')
    _require(sync.is_visible() and sync.get_attribute('aria-label')=='Refresh packing list' and
             sync.locator('svg').is_visible() and not info.is_visible(),'packing refresh control')
    box=pane.locator('input[type=checkbox]').first
    state=box.is_checked()
    box.press('Space')
    _require(box.is_checked()!=state,'packing toggle')
    page.keyboard.press('Escape')
    dismissed()
    _require(button.evaluate('e=>document.activeElement===e'),'packing return focus')
    button.click()
    _require(box.is_checked()!=state,'lost packing state')
    box.press('Space')
    if people:
        pane.locator('select').select_option(index=1)
        _require(pane.locator('.pack-group:visible').count()==1 and
                 pane.locator('.pack-shared').count()==0 and
                 pane.locator('.pack-name:visible').count()==len(people[0]['items']),
                 'packing person filter')
    toggle.click()
    # A reload of the current protected release must not lose active state.
    sync.press('Enter')
    page.wait_for_function("()=>!document.querySelector('.pack-sync').hasAttribute('aria-busy')")
    download=pack['sheet'].replace('/edit#','/export?format=csv&')
    _require(info.is_visible() and info.locator('a').get_attribute('href')==download and
             info.locator('.pack-result').text_content()=='No changes to the published list.' and
             pane.locator('select').input_value()=='0' and advice.is_visible() and
             pane.evaluate('node=>node.scrollWidth<=node.clientWidth+1'),'published packing refresh')
    stats['refresh_checks']=stats.get('refresh_checks',0)+1
    before=page.evaluate('window.__releaseSink.prints')
    qr=pane.locator('.pack-qr svg')
    shade=qr.locator('path').evaluate('e=>getComputedStyle(e).fill')
    pane.locator('.pack-print').click()
    _require(page.evaluate('window.__releaseSink.prints')==before+1, 'packing print')
    page.emulate_media(media='print')
    _require(pane.locator('.pack-name:visible').count()==sum(len(g['items']) for g in pack['groups'])
             and not advice.is_visible() and not info.is_visible() and not page.locator('main').is_visible() and pane.locator('.pack-qr svg').is_visible(),
             'packing print inventory')
    size=qr.bounding_box()
    _require(all(abs(size[axis]-7*96/25.4)<.2 for axis in ('width','height')) and
             qr.locator('path').evaluate('e=>getComputedStyle(e).fill')==shade,
             'packing print QR size or color')
    if page.context.browser.browser_type.name=='chromium' and page.viewport_size['width']==1280:
        for paper in ('Letter','A4'):
            raw=page.pdf(format=paper,margin={k:'0.4in' for k in ('left','top','right','bottom')})
            _require(len(re.findall(rb'/Type\s*/Page(?!s)\b',raw))==1,'packing exceeds one page on '+paper)
            stats['packing_pages']=stats.get('packing_pages',0)+1
    page.emulate_media(media='screen')
    pane.locator('select').select_option('all')
    pane.locator('.pack-close').click()
    dismissed()
    page.mouse.move(0,0)
    stats['packing_checks']=stats.get('packing_checks',0)+1


def _screen(page, spec, styles, stats):
    test = _probe(page, spec)
    test("initial")
    _packing(page, spec, stats)
    rows = spec["rows"]
    for i in range(len(rows)):
        test("collapsed", i)
    test("route")
    if spec["pins"]:
        _dialog(page, test, "map")
    if spec["stays"]:
        _dialog(page, test, "stays")
    test("filters")
    stats["filters"] += sum(bool(f["dates"]) for f in spec["filters"])
    if rows:
        # Drive real keyboard events, then revisit both states without reloading.
        heading = page.locator(".entry h2 .disclose").first
        heading.press("Enter")
        test("opened", 0)
        page.locator(".entry button[data-fold]").first.press("Space")
        test("closed", 0)
        size = page.evaluate("history.length")
        for action, target, state in (("back", spec["path"] + rows[0]["path"], "opened"),
                                      ("forward", spec["path"], "closed")):
            page.evaluate(f"history.{action}()")
            page.wait_for_function("p=>location.pathname===p", arg=target)
            test(state, 0)
            _require(page.evaluate("history.length") == size, "history mutation")
        # Switch while another day is open. Then work backwards so even a
        # singleton and the final card get a bottom-close test from full scroll.
        for i in range(len(rows)):
            test("switch", i)
        for i in reversed(range(len(rows))):
            test("open", i)
            if rows[i]["pins"]:
                _dialog(page, test, "map", i)
                if spec.get("agenda") and any(
                        rows_place.get("type") == "Lodging" or
                        (rows_place.get("kind") or rows_place["category"]) in ("Meal", "Eat", "Hotel")
                        for rows_place in (spec["places"][j] for j in rows[i]["pins"])):
                    _dialog(page, test, "stays", i)
            test("close", i)
            stats["day_checks"] += 1
    for role, signature in test("styles").items():
        _require(styles.setdefault(role, signature) == signature, "cross-guide style or bundle")
    test("prepare print")
    page.emulate_media(media="print")
    test("print")
    page.emulate_media(media="screen")
    test("restore")
    stats["screens"] += 1


def _routes(page, url, password, spec, stats):
    rows = spec["rows"]
    if not rows:
        return
    for i, row in enumerate(rows):
        _load(page, url + row["path"], password, ".entry.expanded")
        _probe(page, spec)("opened", i)
        stats["direct_links"] += 1
    sample = rows[len(rows) // 2]
    instant = datetime.combine(date.fromisoformat(sample["date"]), time(12),
                               tzinfo=ZoneInfo(sample["zone"]))
    page.clock.set_fixed_time(instant)
    _load(page, url, password, "div.toolbar")
    _probe(page, spec)("today")
    stats["today"] += 1


def _session(browser, root, origin, local, specs, password, widths, stats, stage):
    context = browser.new_context(reduced_motion="reduce", service_workers="block",
                                  accept_downloads=False, locale="en-US")
    context.set_default_timeout(10000)
    errors = set()

    def serve(route):
        request = route.request
        url = request.url
        # Intercept the exact public raster format locally. Never send tile
        # coordinates, page paths or credentials to a third party during QA.
        tile = re.fullmatch(r"https://tile\.openstreetmap\.org/([0-9]{1,2})/([0-9]{1,6})/([0-9]{1,6})\.png", url)
        if tile and request.method == "GET" and request.resource_type == "image":
            z, x, y = map(int, tile.groups())
            base = urlsplit(origin)
            if (z <= 19 and x < 2**z and y < 2**z and
                    request.headers.get("referer") == f"{base.scheme}://{base.netloc}/"):
                from base64 import b64decode
                return route.fulfill(content_type="image/png", body=b64decode(
                    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="))
        if request.method != "GET" or not url.startswith(origin):
            errors.add("blocked request")
            return route.abort()
        if not local:
            # Browser redirects can bypass route interception. Resolve only
            # same-base redirects ourselves, including directory slash hops.
            for _ in range(5):
                response = route.fetch(url=url, max_redirects=0)
                try:
                    if not 300 <= response.status < 400:
                        return route.fulfill(response=response)
                    target = response.headers.get("location")
                    if not target or "\\" in target:
                        break
                    url = urljoin(url, target)
                    path = unquote(urlsplit(url).path)
                    if not url.startswith(origin) or "\\" in path or ".." in path.split("/"):
                        break
                finally:
                    response.dispose()
            errors.add("blocked redirect")
            return route.abort()
        path = _local_file(root, url, origin)
        if path is None:
            errors.add("missing local file")
            return route.fulfill(status=404, body="")
        mime = mimetypes.guess_type(path)[0] or "application/octet-stream"
        return route.fulfill(path=path, content_type=mime)

    def route_request(route):
        try:
            serve(route)
        except Exception:
            # Unhandled callback errors may print the private request URL.
            errors.add("request failure")
            try:
                route.abort()
            except Exception:
                pass  # The request may have been cancelled during navigation.

    def block_socket(socket):
        errors.add("blocked socket")
        socket.close()

    context.route("**/*", route_request)
    context.route_web_socket("**/*", block_socket)
    context.add_init_script(script=_STUBS)
    context.on("weberror", lambda _: errors.add("page exception"))
    context.on("response", lambda r: errors.add("failed response") if r.status >= 400 else None)
    page = context.new_page()
    page.on("popup", lambda _: errors.add("popup"))
    page.on("download", lambda _: errors.add("download"))
    for width in widths:
        stage[0] = f"viewport {width} home"
        page.set_viewport_size(dict(width=width, height=850))
        _load(page, origin, password, ".trip-card")
        _home(page, [s["path"] for s in specs])
        _require(not errors, ", ".join(sorted(errors)))
        styles = {}
        for number, spec in enumerate(specs, 1):
            stage[0] = f"viewport {width} guide {number}"
            url = origin + spec["path"][len("/travel/"):]
            _load(page, url, password, "div.toolbar")
            _screen(page, spec, styles, stats)
            _require(not errors, ", ".join(sorted(errors)))
    # URL resolution and the simulated local clock are independent of layout.
    # Use a fresh tab per guide so the synthetic clock cannot leak into another.
    for number, spec in enumerate(specs, 1):
        stage[0] = f"packing link guide {number}"
        url=origin+spec["path"][len("/travel/"):]
        for suffix in ("packing","#packing"):
            # Use a fresh tab. A same-document hash navigation has no HTTP response.
            tab=context.new_page()
            _load(tab,url+suffix,password,"dialog[open] .pack-pane")
            _require(tab.url==url+"packing" and tab.locator('.pack-pane h3').inner_text()==spec["packing"]["title"],
                     "wrong packing deep link")
            tab.locator('.pack-dismiss').click()
            tab.wait_for_function("u=>location.href===u && !document.querySelector('dialog').open",arg=url)
            tab.close()
        stats["packing_links"]=stats.get("packing_links",0)+1
        _require(not errors, ", ".join(sorted(errors)))
        if not spec["rows"]:
            continue
        stage[0] = f"direct navigation guide {number}"
        tab = context.new_page()
        tab.on("popup", lambda _: errors.add("popup"))
        tab.set_viewport_size(dict(width=widths[0], height=850))
        _routes(tab, origin + spec["path"][len("/travel/"):], password, spec, stats)
        tab.close()
        _require(not errors, ", ".join(sorted(errors)))
    context.close()


def run(root, records, registry, password, base=None, widths=(1280, 390, 320)):
    """Check every supplied guide. Return count-only stats or raise ConformanceError."""
    stage = ["inputs"]
    try:
        from playwright.sync_api import sync_playwright
        root = Path(root).resolve()
        widths = tuple(widths)
        _require(widths and all(type(w) is int and w > 0 for w in widths), "empty or invalid widths")
        _require(records and set(records) == set(registry["assignments"]), "catalog membership")
        _require(all(re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", key) for key in records),
                 "catalog identifiers")
        local = base is None
        origin = "http://127.0.0.1/travel/" if local else base
        parts = urlsplit(origin)
        _require(parts.path == "/travel/" and not parts.query and not parts.fragment
                 and parts.hostname and parts.username is None and parts.password is None
                 and (parts.scheme == "https" or (parts.scheme == "http" and
                      parts.hostname in ("localhost", "127.0.0.1", "::1"))), "base URL")
        if local:
            _require({p.parent.name for p in root.glob("*/index.html")} == set(records),
                     "built guide membership")
        specs = [dict(_expected(k, trip, registry), local=local) for k, trip in records.items()]
        stats = dict(guides=len(specs), dates=sum(len(s["rows"]) for s in specs),
                     widths=len(widths), screens=0, day_checks=0, filters=0, direct_links=0, today=0)
        stage[0] = "Chrome startup"
        with sync_playwright() as pw:
            args = ["--disable-background-networking", "--disable-sync", "--disable-extensions",
                    "--disable-component-update", "--disable-quic", "--no-first-run"]
            if local:
                args.append("--host-resolver-rules=MAP * ~NOTFOUND")
            browser = pw.chromium.launch(channel="chrome", headless=True, args=args)
            try:
                _session(browser, root, origin, local, specs, password, widths, stats, stage)
            finally:
                browser.close()
        _require(stats["screens"] == len(specs)*len(widths) and
                 stats["day_checks"] == stats["dates"]*len(widths) and
                 stats["direct_links"] == stats["dates"] and stats["advice_checks"]==stats["packing_checks"]==stats["refresh_checks"]==stats["screens"]
                 and stats["packing_links"]==len(specs), "incomplete coverage")
        return stats
    except ConformanceError as exc:
        failure = str(exc)
    except Exception as exc:
        failure = type(exc).__name__
    # Raise outside the handler: even chained exceptions may contain page data.
    raise ConformanceError(f"{stage[0]} - {failure}")
