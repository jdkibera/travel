"""The only matrix format used by the shared checklist, importer and future workbooks."""
import re
from pathlib import Path
import schema
from schema import require, fields, text
from qrcodegen import QrCode


def template():
    t = schema.loads(Path(__file__).with_name('packing-template.json').read_bytes())
    fields(t,'version categories accessories reservedHeaders defaultCategory')
    require(t['version']==3 and t['categories'] and t['reservedHeaders'], 'Bad packing defaults')
    schema.names(t['accessories'])
    return t


def accessory_rows(travelers,items,owners=None):
    """Assign every (label, checked) pair once. Only used for seeding or explicit migrations."""
    schema.names(travelers)
    config=template()
    names=[name.casefold() for name in travelers]
    require(names and len(set(names))==len(names)
            and not {h.casefold() for h in config['reservedHeaders']}.intersection(names),'Invalid traveler')
    preferences={key.casefold():value.casefold() for key,value in (owners or {}).items()}
    by_person=[[] for _ in travelers]
    # Honor known owners first. Balance unassigned items across the actual party.
    for matched in (True,False):
        for index,(label,checked) in enumerate(items):
            text(label,True)
            require(type(checked) is bool,'Invalid accessory check')
            preferred=preferences.get(label.casefold())
            if (preferred in names)!=matched:
                continue
            owner=names.index(preferred) if matched else min(range(len(names)),key=lambda i:len(by_person[i]))
            by_person[owner].append((index,label,checked))
    for group in by_person:
        group.sort()
    return [[config['defaultCategory'],*[cell for group in by_person
             for cell in (group[i][1:] if i<len(group) else ('',''))]]
            for i in range(max(map(len,by_person)))]


def starter(travelers,owners=None):
    """One item and checkbox column per traveler. Never regenerate an edited workbook."""
    t=template()
    extras=accessory_rows(travelers,[(item,False) for item in t['accessories']],owners)
    rows=[['Category',*[x for name in travelers for x in (name,'✓')]]]
    for category,items in t['categories'].items():
        require(type(items) is list and items,'Missing category items')
        for pos,item in enumerate(items):
            rows.append([category if not pos else '',*([item,False]*len(travelers))])
        if category==t['defaultCategory']:
            rows.extend([['',*entry[1:]] for entry in extras])
    require(t['defaultCategory'] in t['categories'],'Missing personal accessories category')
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
    reserved={x.casefold() for x in template()['reservedHeaders']}
    names=set()
    for group in groups:
        fields(group,'name items')
        name=group['name']
        text(name,True)
        require(name==name.strip() and name.casefold() not in names,'Duplicate packing header')
        require(name.casefold() not in reserved,'Assign accessories to individual travelers')
        names.add(name.casefold())
        require(type(group['items']) is list and len(group['items'])<=500,'Invalid packing rows')
        for item in group['items']:
            fields(item,'category label checked')
            text(item['category'],True)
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
    # A heading is global to the row, including for people with an empty item on that row.
    category=''
    for row in rows[2:]:
        category=string(at(row,0)) or category
        for i,group in cols.items():
            label=string(at(row,i))
            done=at(row,i+1) if i+1 in markers else ''
            require(type(done) is bool or done in ('','☐','☑','✅','TRUE','FALSE'),'Invalid checkbox value')
            checked=done in (True,'☑','✅','TRUE')
            require(label or not checked,'Checked item has no description')
            if label:
                require(category,'Add a heading in column A above the first packing item')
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


def project(pack,slug,prior_keys=None):
    """Generate a first-party deep link and QR from the verified route, never a supplied image."""
    schema.key(slug)
    used=set()
    href='https://kibera.com/travel/'+slug+'/packing'
    q=QrCode.encode_text(href,QrCode.Ecc.MEDIUM)
    n=q.get_size()
    modules=[''.join('1' if q.get_module(x,y) else '0' for x in range(n)) for y in range(n)]
    groups=[]
    for group in pack['groups']:
        items=[]
        seen={}
        for item in group['items']:
            key=(item['category'],item['label'])
            seen[key]=seen.get(key,0)+1
            opaque=schema.digest([slug,pack['sheet'],group['name'],*key,seen[key]])
            # A confirmed ownership move can preserve an existing browser check.
            opaque=(prior_keys or {}).get(opaque,opaque)
            require(opaque not in used,'Packing item identity collision')
            used.add(opaque)
            display,amount=quantity(item['label'])
            heading=item['category']
            items.append(dict(item,key=opaque,display=display,quantity=amount,heading=heading))
        groups.append(dict(group,items=items))
    return dict(pack,groups=groups,qr=modules,href=href)
