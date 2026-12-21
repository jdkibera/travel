"""Private, closed record model. A submission may contain facts only."""
import base64
import calendar
import datetime
import hashlib
import json
import re
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
from zoneinfo import ZoneInfo
import geography


def require(ok, message):
    if not ok:
        raise ValueError(message)


def unique(items):
    out = {}
    for key, value in items:
        require(key not in out, 'Duplicate key')
        out[key] = value
    return out


def loads(raw):
    return json.loads(raw, object_pairs_hook=unique,
                      parse_constant=lambda _: require(False, 'Invalid number'))


def encoded(obj):
    return json.dumps(obj, ensure_ascii=False, allow_nan=False, sort_keys=True,
                      separators=(',', ':')).encode()


def digest(obj):
    return hashlib.sha256(encoded(obj)).hexdigest()


def fields(value, names):
    allowed=set(names.split())
    require(type(value) is dict, 'Expected record')
    require(set(value)==allowed, 'Missing or unexpected fields '+str(sorted(set(value)^allowed)))


def key(value):
    require(isinstance(value, str) and re.fullmatch('[a-z][a-z0-9-]{0,63}', value), 'Invalid identifier')


def text(value, needed=False):
    require(isinstance(value, str) and len(value) <= 30000 and
            not re.search(r'[<>\x00-\x08\x0b\x0c\x0e-\x1f]', value), 'Invalid plain text')
    require(not needed or value.strip(), 'Empty required field')


def many(values, check):
    require(type(values) is list, 'Expected list')
    for v in values:
        check(v)


def names(values):
    many(values, lambda v: text(v, True))
    require(len(values) == len(set(values)), 'Duplicate membership')


def url(value, optional=True):
    text(value)
    if optional and not value:
        return
    require(value and not re.search(r'[\s"<>\\]',value), 'Invalid link')
    if re.fullmatch(r'#(?:day-\d{4}-\d\d-\d\d|map|stays|resources|top)|tel:[+0-9().-]+', value):
        return
    u = urlsplit(value)
    require(u.scheme == 'https' and u.hostname and u.username is None and
            u.hostname != 'mail.google.com' and u.port in (None,443), 'Unapproved link target')


def link(item):
    fields(item,'text url')
    text(item['text'], True)
    url(item['url'], False)


def rich(value):
    many(value,lambda part: text(part) if isinstance(part,str) else link(part))


def photo(value):
    require(isinstance(value,str),'Expected picture reference')
    if not value:
        return
    if value.startswith('data:'):
        kind, _, blob = value.partition(',')
        require(kind in ('data:image/jpeg;base64','data:image/png;base64','data:image/webp;base64')
                and len(blob) < 8_000_000,'Invalid image')
        validate_bytes(base64.b64decode(blob, validate=True))
    else:
        require(re.fullmatch(r'images/(?:[\w-]+/)*[\w .()-]+\.(?:jpe?g|png|webp)',value,re.I)
                and '..' not in value, 'Invalid local media path')


def validate_bytes(data):
    require(data.startswith((b'\xff\xd8\xff',b'\x89PNG\r\n\x1a\n')) or
            (data[:4]==b'RIFF' and data[8:12]==b'WEBP'),'Unsupported media bytes')


def item(value):
    fields(value,'name lines links photo')
    text(value['name'])
    photo(value['photo'])
    many(value['lines'],rich)
    many(value['links'],link)


def option(value):
    fields(value,'id name photo lines links weather hotels places')
    key(value['id'])
    item({k:value[k] for k in ('name','photo','lines','links')})
    text(value['name'],True)
    many(value['weather'],rich)
    for k in ('hotels','places'):
        many(value[k],item)


def table(value):
    fields(value,'name head rows')
    text(value['name'])
    many(value['head'],text)
    require(value['head'] and type(value['rows']) is list,'Invalid table')
    for row in value['rows']:
        many(row,rich)
        require(len(row)==len(value['head']),'Table width')


def date(s):
    require(type(s) is str and datetime.date.fromisoformat(s).isoformat() == s, 'Invalid calendar date')
    return datetime.date.fromisoformat(s)


def is_map(target):
    u=urlsplit(target)
    return ((u.hostname in {'google.com','www.google.com','maps.google.com'} and
             (u.path.startswith('/maps') or u.hostname=='maps.google.com'))
            or u.hostname=='maps.app.goo.gl')


def sheet_ref(link, row=False):
    u=urlsplit(link)
    require(u.hostname=='docs.google.com' and re.fullmatch(r'/spreadsheets/d/[\w-]+/edit',u.path),
            'Unexpected spreadsheet target')
    params=parse_qs(u.fragment+'&'+u.query)
    tabs=set(params.get('gid',[]))
    require(len(tabs)==1 and next(iter(tabs)).isdigit(), 'Expected a single Sheet tab')
    if row:
        ref=params.get('range',[])
        require(len(ref)==1 and re.fullmatch(r'[A-Z]+([1-9]\d*)(?::[A-Z]+\1)?',ref[0]),'Expected one row')
    return u.path,tabs.pop()


def place(p):
    fields(p,'name region category dates lat lon lines links')
    text(p['name'],True)
    text(p['region'])
    text(p['category'])
    names(p['dates'])
    many(p['lines'],rich)
    many(p['links'],link)
    require(p['lat'] is not None or any(is_map(x['url']) for x in p['links']),
            'Map place needs a destination')
    if p['lat'] is not None or p['lon'] is not None:
        for k,bound in [('lat',90),('lon',180)]:
            require(type(p[k]) in (int,float) and -bound<=p[k]<=bound,'Invalid coordinates')


def registry(policy, approved):
    fields(policy,'version types assignments categoryLabels')
    require(type(policy['version']) is int and policy['version']==1,'Registry version')
    groups,labels,bind = (policy[k] for k in ('types','categoryLabels','assignments'))
    require(all(type(x) is dict and x for x in (groups,labels,bind)),'Invalid type registry')
    many(approved,key)
    require(len(set(approved))==len(approved) and set(approved)==set(bind),'Catalog and assignment mismatch')
    for k,v in labels.items():
        key(k)
        text(v,True)
        require(v==v.strip() and len(v)<=32,'Invalid category name')
    require(len({v.casefold() for v in labels.values()})==len(labels),'Duplicate category name')
    for name,order in groups.items():
        key(name)
        many(order,key)
        require(len(set(order))==len(order)==3 and set(order)<=labels.keys(),'Require three defined categories')
    for t in bind.values():
        key(t)
        require(t in groups, 'Missing trip type')
    return {k:[(c,labels[c]) for c in groups[bind[k]]] for k in approved}


def day(d,categories):
    fields(d,'date zone title locations facets markers transport photo alt caption summary events notices activities quick stay sheet resources legacy')
    date(d['date'])
    text(d['zone'],True)
    ZoneInfo(d['zone'])
    text(d['title'],True)
    for k in ['locations','facets','legacy']:
        names(d[k])
    require(type(d['markers']) is list and type(d['transport']) is bool, 'Invalid markers')
    for m in d['markers']:
        fields(m,'kind text')
        text(m['text'],True)
        require(m['kind'] in ('pin','plane','key','train','ferry','car','home','travel','ski'),'Unknown marker')
    photo(d['photo'])
    text(d['alt'])
    text(d['caption'])
    rich(d['summary'])
    many(d['events'],rich)
    many(d['notices'],rich)
    seen=set()
    require(type(d['activities']) is list,'Activity list required')
    for a in d['activities']:
        fields(a,'id category body shorts')
        key(a['id'])
        require(a['id'] not in seen and a['category'] in categories,'Duplicate or incompatible occurrence')
        seen.add(a['id'])
        rich(a['body'])
        many(a['shorts'],rich)
        require(all(a['shorts']), 'Empty shortlist item')
        require(a['body'],'Empty activity')
    fields(d['quick'],' '.join(categories))
    for k in categories:
        ids=d['quick'][k]
        names(ids)
        require(set(ids)=={a['id'] for a in d['activities'] if a['category']==k and a['shorts']},
                'Missing or mismatched shortlist reference')
    stay=d['stay']
    fields(stay,'name dates lines links')
    rich(stay['name'])
    text(stay['dates'])
    many(stay['lines'],rich)
    many(stay['links'],link)
    url(d['sheet'])
    if d['sheet']:
        sheet_ref(d['sheet'],True)
    many(d['resources'],link)


def packing_facts(facts, days):
    """Only reference weather and sourced venue policies belong in the private records."""
    fields(facts, 'weather policies')
    locations={name for d in days for name in d['locations']}
    dates={d['date'] for d in days}
    import climate
    assigned=set()
    undated={d['date'] for d in days if not d['locations']}
    def reference(place):
        fields(place, 'name locations dates lat lon monthly archive source')
        text(place['name'], True)
        names(place['locations'])
        owners=set(place['locations'])
        names(place['dates'])
        extra=set(place['dates'])
        require(extra<=undated and (owners or extra),'Only add dates without a named location')
        undated.difference_update(extra)
        require(owners<=locations and not owners.intersection(assigned), 'Unknown or repeated weather location')
        assigned.update(owners)
        for key,limit in [('lat',90),('lon',180)]:
            value=place[key]
            require(type(value) in (float,int) and -limit<=value<=limit and value==round(value,2),
                    'Use a public reference town to two decimals at most')
        require(place['archive']==climate.archive_url(place['lat'],place['lon']),
                'Expected matching Open-Meteo ERA5 reference and period')
        months=place['monthly']
        require(type(months) is list and len(months)==12 and all(
            type(row) is list and len(row)==3 and all(type(n) is int for n in row)
            and -150<=row[0]<=row[1]<=160 and 0<=row[2]<=100 for row in months),
            'Expected 12 monthly mean lows, highs (F) and wet-day percentages')
        link(place['source'])
        require(place['source']['url'].startswith('https://'), 'Use a public weather source')
    def policy(rule):
        fields(rule,'dates kind fact source')
        names(rule['dates'])
        require(rule['dates'] and set(rule['dates'])<=dates and sorted(rule['dates'])==rule['dates'],
                'Policy must match itinerary dates')
        require(rule['kind'] in ('required','conditional'),'Unknown packing policy')
        text(rule['fact'],True)
        link(rule['source'])
        require(rule['source']['url'].startswith('https://'),'Link the venue policy')
    many(facts['weather'],reference)
    many(facts['policies'],policy)


def trip(t,groups):
    fields(t,'version title browserTitle eyebrow dates party status photo alt intro routeName routeCaption card '
             'places lodging meals options resources tables credits notices links days charts packing'+(' packingKeys' if 'packingKeys' in t else '')
             +(' packingPrevious' if 'packingPrevious' in t else '')+(' packingFacts' if 'packingFacts' in t else '')+(' agenda eventLinks' if 'agenda' in t else ''))
    if 'agenda' in t:
        import events
        events.validate(t['agenda'],t['days'],t['eventLinks'])
        book,tab=sheet_ref(t['links']['sheet'])
        other,packing_tab=sheet_ref(t['packing']['sheet'])
        require(book==other and tab!=packing_tab,'Use distinct itinerary and packing tabs in one trip workbook')
    if 'packingPrevious' in t:
        prior=t['packingPrevious']
        active=t.get('packingKeys',{})
        require(type(prior) is dict and type(active) is dict and set(prior)<=set(active.values())
                and all(type(v) is str and re.fullmatch('[0-9a-f]{64}',v) for v in prior.values())
                and len(set(prior.values()))==len(prior)
                and not set(prior.values()).intersection(set(active)|set(active.values())),
                'Invalid previous packing identity')
    if 'packingKeys' in t:
        aliases=t['packingKeys']
        require(type(aliases) is dict and len(aliases)<=30000 and all(
            type(v) is str and re.fullmatch('[0-9a-f]{64}',v)
            for pair in aliases.items() for v in pair) and len(set(aliases.values()))==len(aliases)
            and not set(aliases).intersection(aliases.values()),'Invalid packing identity migration')
    require(type(t['version']) is int and t['version']==1,'Record version')
    for name in ('title','browserTitle','eyebrow','dates','party','status','alt','intro','routeName'):
        text(t[name],name in ('title','browserTitle'))
    photo(t['photo'])
    many(t['routeCaption'],text)
    fields(t['card'],'name when description photo alt status')
    require(t['card']['status'] in ('booked','researching'),'Unknown catalog status')
    photo(t['card']['photo'])
    for k in ['name','when','description','alt']:
        text(t['card'][k], k=='name')
    import packing
    packing.validate(t['packing'])
    fields(t['links'],'sheet tripit maps')
    for u in t['links'].values():
        url(u)
    targets=t['links']
    if targets['sheet']:
        sheet_ref(targets['sheet'])
    if targets['tripit']:
        require(urlsplit(targets['tripit']).hostname in ('tripit.com','www.tripit.com'),'Unexpected TripIt link')
    if targets['maps']:
        require(is_map(targets['maps']),'Unexpected maps link')
    for field in ['meals','lodging','resources']:
        many(t[field],item)
    for field in ['notices','credits']:
        many(t[field],rich)
    many(t['options'],option)
    many(t['tables'],table)
    many(t['places'],place)
    geography.validate(t['charts'])
    options=[o['id'] for o in t['options']]
    names(options)
    require(all(not c['option'] or c['option'] in options for c in t['charts']), 'Unknown chart relationship')
    cats=[k for k,_ in groups]
    many(t['days'],lambda d:day(d,cats))
    require(t['days'] or t['options'],'Empty guide')
    if 'packingFacts' in t:
        packing_facts(t['packingFacts'], t['days'])
    rows=[d['sheet'] for d in t['days'] if d['sheet']]
    require(len(rows)==len(set(rows)), 'Repeated day target')
    if targets['sheet']:
        require(all(sheet_ref(v)==sheet_ref(targets['sheet']) for v in rows),'Day linked to different Sheet')
    dates=[d['date'] for d in t['days']]
    require(all((date(b)-date(a)).days==1 for a,b in zip(dates,dates[1:])),'Dates not consecutive')
    aliases={}
    reserved={'map','stays','packing','top','main','resources','journey-switch','journey-content','dialog-heading','packing-heading','packing-advice','packing-trigger'}
    for d in t['days']:
        iso=d['date']
        when=date(iso)
        short='jan feb mar apr may jun jul aug sep oct nov dec'.split()[when.month-1]+str(when.day)
        routes=[iso,'day-'+iso,'open-'+iso,'detail-'+iso]
        if sum(s[5:]==iso[5:] for s in dates)==1:
            routes.append(short)
        for alias in routes+d['legacy']:
            name=alias.lower()
            require(re.fullmatch('[a-z0-9-]{1,64}',name) and name not in reserved
                    and not name.startswith('option-'),'Reserved or malformed date alias')
            require(aliases.setdefault(name,iso)==iso,'Ambiguous date alias')
    require(all(set(p['dates'])<=set(dates) for p in t['places']),'Unknown day in map')
    for target in re.findall(r'"url":"#day-([0-9-]+)"',encoded(t).decode()):
        require(target in dates,'Unknown date link')


def read_sources(folder):
    require({p.name for p in folder.iterdir()}-{'.git'}=={'catalog.json','trip-types.json','records'},
            'Unexpected library entry')
    require(all(not p.is_symlink() for p in folder.iterdir()),'Unexpected source symlink')
    records=folder/'records'
    approved=loads((folder/'catalog.json').read_bytes())
    policy=loads((folder/'trip-types.json').read_bytes())
    g=registry(policy,approved)
    require({p.name for p in records.iterdir()}=={s+'.json' for s in approved}, 'Unexpected record set')
    result={}
    for slug in approved:
        f=records/(slug+'.json')
        require(not f.is_symlink(),'No symbolic links')
        result[slug]=loads(f.read_bytes())
        try:
            trip(result[slug],g[slug])
        except Exception as exc:
            raise ValueError('Record failed validation for '+slug+' — '+str(exc)) from exc
    books=[sheet_ref(t['packing']['sheet'])[0] for t in result.values()]
    require(len(set(books))==len(books),'Each trip needs its own packing workbook')
    main_books={sheet_ref(url)[0] for t in result.values() if 'agenda' not in t
                for url in [t['links']['sheet'], *[day['sheet'] for day in t['days']]] if url}
    require(not main_books.intersection(books),'Packing workbook must be separate from itinerary')
    return result,policy
