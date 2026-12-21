"""Trip-independent contract for the editable Itinerary table."""
from datetime import date, timedelta
import re, math
from schema import require, text, url, key, many, link

COLUMNS = dict(zip(
    'name status date start type kind endDate end zone endZone country region town address lat lon description notes url image source sourceId id sourceUrl'.split(),
    'Event|Status|Date|Start|Type|Category|End date|End|Time zone|End zone|Country|Region|City|Address|Latitude|Longitude|Description|Notes|Link|Image|Source|Source ID|Event ID|Source link'.split('|'),strict=True))
STATUS=['Booked','Planned','Maybe']
TYPES=['Activity','Transportation','Lodging']
SOURCES=['Sheet','TripIt','Email','Guide']
EPOCH=date(1899,12,30)
EXTERNAL=('date','start','endDate','end','zone','endZone')
def span(row):
    if not row['date']:return []
    first=date.fromisoformat(row['date'])
    last=date.fromisoformat(row['endDate'] or row['date'])
    require(0<=(last-first).days<=366,'Invalid event interval')
    return [(first+timedelta(days=i)).isoformat() for i in range((last-first).days+1)]

def validate(rows,days,refs):
    require(type(rows)==list and 1<=len(rows)<2000,'Itinerary size')
    dates={day['date'] for day in days}
    ids=set()
    sources=set()
    for i,e in enumerate(rows,2):
        err='Check itinerary row '+str(i)
        require(type(e)==dict and e.keys()==COLUMNS.keys(),err)
        for name in COLUMNS:
            v=e[name]
            if name in ('lat','lon'):
                bound=90 if name=='lat' else 180
                require(v is None or type(v) in (float,int) and -bound<=v<=bound,err)
            else:text(v,name in ('id','name','status','type','kind','source'))
        require((e['lat'] is None)==(e['lon'] is None),err)
        require(e['status'] in STATUS and e['type'] in TYPES and e['source'] in SOURCES,err)
        for f in ('url','image','sourceUrl'):
            url(e[f])
            require(not e[f] or e[f].startswith('https://'),err)
        key(e['id'])
        require(e['id'] not in ids,err+' duplicate ID')
        ids.add(e['id'])
        require(e['date'] or (e['status']=='Maybe' and not any(e[f] for f in ['start','end','endDate'])),err)
        require(all(not e[k] or re.fullmatch(r'\d{4}-\d\d-\d\d',e[k]) for k in ('date','endDate')),err)
        require(all(not e[k] or re.fullmatch(r'(?:[01]\d|2[0-3]):[0-5]\d',e[k]) for k in ('start','end')),err)
        require(set(span(e))<=dates,err+' outside trip')
        require(not (e['start'] and e['end'] and (e['endDate'] or e['date'])==e['date']
                     and (e['endZone'] or e['zone'])==e['zone'] and e['end']<e['start']),err)
        if e['source']=='TripIt':
            require(re.fullmatch(r'ti-[0-9a-f]{24}',e['sourceId']),err+' missing source ID')
        if e['sourceId']:
            pair=e['source'],e['sourceId']
            require(pair not in sources,err+' duplicate source')
            sources.add(pair)
    require(type(refs)==dict and refs.keys()<=ids,'Orphaned event references')
    for links in refs.values():many(links,link)

def to_cell(k,v):
    if v in (None,''):return ''
    if k in ('date','endDate'):return (date.fromisoformat(v)-EPOCH).days
    if k in ('start','end'):return (int(v[:2])*60+int(v[-2:]))/1440
    return v

def matrix(events):
    return [list(COLUMNS.values())]+[[to_cell(k,e[k]) for k in COLUMNS] for e in events]

def from_cell(k,v):
    if k in ('lat','lon'):return None if v=='' else float(v)
    if type(v) in (int,float):
        if k in ('date','endDate'):
            require(v==int(v),'Use a separate start time')
            return (EPOCH+timedelta(days=v)).isoformat()
        if k in ('start','end'):
            n=round(v*1440)
            require(0<=n<1440 and math.isclose(n,v*1440,abs_tol=.00001),'Invalid clock time')
            return f'{n//60:02}:{n%60:02}'
    require(type(v)==str,'Use plain text')
    return v.strip()

def parse(rows):
    require(rows and len(rows)<=2000 and rows[0]==list(COLUMNS.values()),'Unexpected Itinerary columns')
    out=[]
    for i,r in enumerate(rows[1:],2):
        if not any(x!='' for x in r):continue
        require(len(r)<=len(COLUMNS),'Extra cell in row '+str(i))
        e={k:from_cell(k,v) for k,v in zip(COLUMNS,r+['']*(len(COLUMNS)-len(r)))}
        e['source']=e['source'] or 'Sheet'
        e['id']=e['id'] or 'draft-'+str(i)
        out.append(e)
    return out

def check_ownership(before,after):
    existing={e['id']:e for e in before if e['source']=='TripIt'}
    incoming={e['id']:e for e in after if e['source']=='TripIt'}
    require(existing.keys()==incoming.keys(),'Reconcile external events before changing membership')
    for id,e in existing.items():
        require((e['status']=='Booked')==(incoming[id]['status']=='Booked'),'Review TripIt booking status')
        require(all(incoming[id][k]==e[k] for k in (*EXTERNAL,'sourceId','sourceUrl','type','name')),
                'Review a changed TripIt reservation before updating')
