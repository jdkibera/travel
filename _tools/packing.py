"""The only matrix format used by the shared checklist, importer and future workbooks."""
import re
from pathlib import Path
import schema
from schema import require, fields, text
from qrcodegen import QrCode


def template():
    t = schema.loads(Path(__file__).with_name('packing-template.json').read_bytes())
    fields(t,'version categories shared categoryNames sharedNames defaultCategory')
    require(t['version']==2 and t['categories'] and t['sharedNames'], 'Bad packing defaults')
    return t


def starter(travelers):
    """Only seed new workbooks. Existing traveler order comes from the Sheet."""
    t = template()
    reserved={x.casefold() for x in t['sharedNames']}
    require(travelers and not reserved.intersection(x.casefold() for x in travelers),'Invalid traveler')
    schema.names(travelers)
    rows = [['Category', *[x for name in [*travelers, t['sharedNames'][0]] for x in (name,'✓')]]]
    for i in range(max(len(t['categories']),len(t['shared']))):
        category, item = (list(t['categories'].items())+[('Shared','')]*len(t['shared']))[i]
        extra = t['shared'][i] if i < len(t['shared']) else ''
        rows.append([category,*([item,False]*len(travelers)),extra,False])
    return rows


def validate(pack):
    fields(pack,'sheet title groups')
    schema.url(pack['sheet'],False)
    schema.sheet_ref(pack['sheet'])
    require(re.fullmatch(r'https://docs\.google\.com/spreadsheets/d/[\w-]+/edit#gid=\d+',pack['sheet']),
            'Packing workbook needs one canonical Google Sheet tab')
    text(pack['title'],True)
    groups = pack['groups']
    require(type(groups) is list and 1<=len(groups)<=60,'Missing or excessive packing headers')
    names=set()
    for group in groups:
        fields(group,'name items')
        name=group['name']
        text(name,True)
        require(name==name.strip() and name.casefold() not in names,'Duplicate packing header')
        names.add(name.casefold())
        require(type(group['items']) is list and len(group['items'])<=500,'Invalid packing rows')
        for item in group['items']:
            fields(item,'category label checked')
            text(item['category'])
            text(item['label'],True)
            require(type(item['checked']) is bool,'Invalid packing check')
    require(any(g['items'] for g in groups),'Empty packing workbook')


def matrix(sheet, rows):
    """Rows 1/2 are title and headers. Any named column may have a check column to its right."""
    require(isinstance(rows,list) and len(rows)>=3 and all(type(r) is list for r in rows),
            'Expected full packing workbook')
    def at(row,i):
        return row[i] if i<len(row) else ''
    def string(v):
        require(type(v) in (str,int,float),'Expected text in packing cell')
        value = str(v).strip()
        require(value not in ('#REF!','#N/A','#DIV/0!','#ERROR!','#VALUE!','#NAME?','#NUM!','#NULL!'),
                'Fix packing workbook error')
        return value
    require(string(at(rows[1],0)).casefold()=='category','Keep Category in A2')
    cols={}
    markers=set()
    for i in range(1,max(map(len,rows[1:]))):
        name=string(at(rows[1],i))
        if not name:
            require(all(at(row,i)=='' for row in rows[2:]),'Packing column missing header')
        elif name in ('✓','☑','✅'):
            require(i-1 in cols, 'Unpaired check column')
            markers.add(i)
        else:
            cols[i]=dict(name=name,items=[])
    for row in rows[2:]:
        category=string(at(row,0))
        for i,group in cols.items():
            label=string(at(row,i))
            done=at(row,i+1) if i+1 in markers else ''
            require(type(done) is bool or done in ('','☐','☑','✅','TRUE','FALSE'),'Invalid checkbox value')
            checked=done in (True,'☑','✅','TRUE')
            require(label or not checked,'Checked item has no description')
            if label:
                group['items'].append(dict(category=category,label=label,checked=checked))
    pack=dict(title=string(at(rows[0],1)),sheet=sheet,groups=list(cols.values()))
    validate(pack)
    return pack


def from_readback(snapshot,sheet=None):
    fields(snapshot,'spreadsheetId sheetId values')
    ref = f"https://docs.google.com/spreadsheets/d/{snapshot['spreadsheetId']}/edit#gid={snapshot['sheetId']}"
    require(sheet is None or sheet==ref,'Wrong packing workbook or tab')
    return matrix(ref,snapshot['values'])


def quantity(label):
    """Recognize whole counts at either edge. Leave other wording and the original key intact."""
    before=re.fullmatch(r'([1-9][0-9]*)\s+(.+)',label)
    after=re.fullmatch(r'(.+?)(?:\s*[:·–—]\s*|\s+-\s*|\s+)([1-9][0-9]*)',label)
    if before:
        number,name=before.groups()
        if re.match(r'(?:ml|liters?|oz|kg|g|lb|cm|mm|gb|mah|w)\b',name,re.I):
            return label,''
    elif after:
        name,number=after.groups()
        if re.search(r'\b(?:spf|size|model|type|factor|version)$',name,re.I):
            return label,''
    else:
        return label,''
    name=re.sub(r'^pairs?\s+of\s+(?=\S)', '', name.strip(), flags=re.I)
    return name[:1].upper()+name[1:],number


def project(pack,slug):
    """Generate a first-party deep link and QR from the verified route, never a supplied image."""
    schema.key(slug)
    config=template()
    shared_names={x.casefold() for x in config['sharedNames']}
    href='https://kibera.com/travel/'+slug+'/packing'
    q=QrCode.encode_text(href,QrCode.Ecc.MEDIUM)
    n=q.get_size()
    modules=[''.join('1' if q.get_module(x,y) else '0' for x in range(n)) for y in range(n)]
    groups=[]
    for group in pack['groups']:
        shared=group['name'].casefold() in shared_names
        items=[]
        seen={}
        for item in group['items']:
            key=(item['category'],item['label'])
            seen[key]=seen.get(key,0)+1
            opaque=schema.digest([slug,pack['sheet'],group['name'],*key,seen[key]])
            display,amount=quantity(item['label'])
            raw=item['category']
            heading=config['defaultCategory'] if shared or not raw else config['categoryNames'].get(raw.casefold(),raw)
            items.append(dict(item,key=opaque,display=display,quantity=amount,heading=heading))
        groups.append(dict(group,items=items,shared=shared))
    return dict(pack,groups=groups,qr=modules,href=href,sharedHeading=config['defaultCategory'])
