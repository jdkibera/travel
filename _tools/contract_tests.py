"""Counterexamples that must fail even when all real guides have the same bug.

These tests use invented places, local fonts, an ephemeral key and two different
identities for the same facts. They never unlock or contact a real guide.
"""
from base64 import b64encode
from copy import deepcopy
from hashlib import pbkdf2_hmac
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import shutil
import mimetypes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from playwright.sync_api import sync_playwright
import schema
from schema import require, encoded
import conformance
import climate
import travel
import packing


def fixture():
    definitions = dict(standard=['do','see','eat'], ski=['ski','apres','eat'],
                       fieldwork=['observe','record','walk'])
    policy = dict(version=1, types=definitions, assignments={},
                  categoryLabels=dict(do='Do',see='See',eat='Eat',ski='Ski',apres='Après',
                                      observe='Observe',record='Record',walk='Walk'))
    trips={}
    for kind,keys in definitions.items():
        days=[]
        for mask in range(8):
            items=[dict(id='item-'+key, category=key, body=['Activity '+key],
                        shorts=[['Short '+key]]) for i,key in enumerate(keys) if mask & (1<<i)]
            summary={k:[a['id'] for a in items if a['category']==k] for k in keys}
            day=dict(date=f'2040-01-0{mask+1}',zone='UTC',title='A day by the river',
                     locations=(['River','Bay'] if mask%2==0 else ['Bay','River']),facets=['Birds'] if mask%2 else [],legacy=[],
                     markers=[],transport=mask==0,photo='',alt='',caption='',summary=[],
                     events=[],notices=[],activities=list(reversed(items)),quick=summary,
                     stay=dict(name=[],dates='',lines=[],links=[]),
                     sheet=f'https://docs.google.com/spreadsheets/d/example/edit#gid=1&range=A{mask+4}' if mask&1 else '',
                     resources=[dict(text='Extra',url='https://example.org/')] if mask&4 else [])
            days.append(day)
        place=dict(name='Pier',region='River',category='Walks',lines=[],
                   dates=[d['date'] for i,d in enumerate(days) if i&2],lat=0,lon=0,links=[])
        fact=dict(name='Riverside',lines=[],links=[],photo='')
        card=dict(name='River',when='',description='',photo='',alt='',status='booked')
        for suffix in ['alpha','beta']:
            key=kind+'-'+suffix
            policy['assignments'][key]=kind
            trips[key]=dict(version=1,title='The River',browserTitle='River',eyebrow='Field notes',
                dates='January',party='',status='',photo='',alt='',intro='A walk beside the river.',
                packing=packing.matrix('https://docs.google.com/spreadsheets/d/'+key+'/edit#gid=0',
                  [['','River packing list'], *packing.starter(['Traveler']),['New group'],['','T-shirt: 2',False]]),
                routeName='',routeCaption=[],card=card,places=[place],lodging=[fact] if kind=='ski' else [],
                meals=[fact] if kind=='standard' else [],options=[],resources=[],tables=[],credits=[],
                notices=[],links=dict(sheet='',tripit='',maps=''),days=days,charts=[])
    for suffix in ('alpha','beta'):
        slug='undated-'+suffix
        trip=deepcopy(trips['standard-'+suffix])
        trip.update(days=[],places=[],meals=[],intro='',options=[dict(
            id='island',name='Island',photo='',lines=[],links=[],weather=[],hotels=[],places=[])])
        trip['packing']['sheet']='https://docs.google.com/spreadsheets/d/'+slug+'/edit#gid=0'
        policy['assignments'][slug]='standard'
        trips[slug]=trip
    for t in trips.values():
        if t['days']:
            t['packingFacts']=dict(weather=[dict(name='Town',locations=['River','Bay'],dates=[],lat=1.2,lon=0,archive=climate.archive_url(1.2,0),
                  monthly=[[41,63,25] for _ in range(12)],source=dict(text='Weather',url='https://example.org/weather'))],
                  policies=[dict(dates=[t['days'][0]['date']],kind='required',fact='Shoes on deck.',
                                 source=dict(text='Boat',url='https://example.org/boat'))])
    return trips,policy


def reject(fn):
    try:
        fn()
    except (ValueError,conformance.ConformanceError):
        return
    raise AssertionError('A deliberate regression was accepted')


def admission():
    records,policy=fixture()
    groups=schema.registry(policy,list(records))
    first=next(iter(records))
    trip=records[first]
    for identity,d in records.items():
        schema.trip(d,groups[identity])
    bad=[
        lambda t:t['days'][1].update(legacy=['top']),
        lambda t:t['days'][1].update(legacy=['day-2040-01-01']),
        lambda t:t['days'][1].update(legacy=['jan1']),
        lambda t:t['days'][1].update(legacy=['map']),
        lambda t:t.update(template='one-off'),
        lambda t:t['packingFacts'].update(layout='one-off'),
        lambda t:t['packingFacts']['weather'][0].update(monthly=[[55,11,20]]*12),
        lambda t:t['packingFacts']['weather'][0].update(lat=1.2345),
        lambda t:t['packingFacts']['weather'][0].update(locations=['Away']),
        lambda t:t['packingFacts']['weather'][0].update(archive='https://example.org/'),
        lambda t:t['packingFacts']['weather'][0].update(dates=['2040-01-01']),
        lambda t:t['packingFacts']['policies'][0].update(dates=['2041-03-01']),
        lambda t:t['packingFacts']['policies'][0].update(kind='custom'),
        lambda t:t['packingFacts']['policies'][0]['source'].update(url='javascript:noop'),
        lambda t:t['packing'].update(css='wrong'),
        lambda t:t['packing']['groups'][0]['items'][0].update(checked='false'),
        lambda t:t['packing']['groups'][0].update(name='Extra'),
        lambda t:t['packing'].update(sheet='https://example.org/'),
        lambda t:t['days'][0].update(legacy=['packing']),
        lambda t:t.update(type='ski'),
        lambda t:t.update(links={**t['links'],'maps':'javascript:void(0)'}),
        lambda t:t.update(title='<style>body{display:none}</style>'),
        lambda t:t['days'][0].update(hideClose=True),
        lambda t:t['days'][1]['activities'][0].update(category='ski'),
        lambda t:t['days'][1]['activities'][0].update(css='red'),
        lambda t:t['days'][1]['activities'].append(t['days'][1]['activities'][0]),
        lambda t:t['days'][1]['quick'].update(do=['unknown']),
        lambda t:t['days'][1]['quick'].update(do=['item-do','item-do']),
        lambda t:t['days'][2].update(date=t['days'][1]['date']),
        lambda t:t['places'][0].update(dates=['2041-07-04']),
        lambda t:t['days'][1].update(photo='images/../secret.jpg')
    ]
    for mutate in bad:
        t=deepcopy(trip)
        mutate(t)
        reject(lambda: schema.trip(t,groups[first]))
    reject(lambda: schema.trip(trip,groups['ski-alpha']))
    reject(lambda: schema.loads('{"type":0,"type":1}'))
    reject(lambda: schema.registry(policy,list(records)[1:]))
    reject(lambda: schema.registry(policy,[]))
    for other in [{'assignments':{**policy['assignments'],first:'missing'}},
                  {'types':{**policy['types'],'standard':['do','do','see']}},
                  {'css':'color'}, {'version':0}]:
        reject(lambda: schema.registry({**policy,**other},list(records)))
    sheet=trip['packing']['sheet']
    rows=[['','List'],['Category','New name','✓','New header'],['Tops','Sweater',True,'Raincoat'],
          ['New category','Fleece',False,'']]
    test=packing.matrix(sheet,rows)
    require(test['groups'][1]['name']=='New header' and test['groups'][0]['items']==[
        dict(category='Tops',label='Sweater',checked=True),dict(category='New category',label='Fleece',checked=False)],
        'Lost workbook refinements')
    reject(lambda:packing.matrix(sheet,[rows[0],['Category','Name','✓',''],rows[2]]))
    for label in ('6 socks','6 pairs of socks','Socks: 6','Socks - 6','Socks · 6','Socks 6'):
        require(packing.quantity(label)==('Socks','6'),'Packing count')
    for label in ('SPF 50','100 ml sunscreen','3-in-1 jacket','USB-C','Size 6'):
        require(packing.quantity(label)==(label,''),'Unexpected packing count')
    sample=packing.project(packing.matrix(sheet,[rows[0],['Category','Person','✓'],
        ['Outerwear','1 jacket',True],['','Coat',False],['Bath'],['','Soap',False]]),first)
    require([i['heading'] for i in sample['groups'][0]['items']]==['Outerwear','Outerwear','Bath'],'Packing categories')
    seed=packing.starter(['A','B'],{'Travel documents':'B','Medication kit':'A','Snack bag':'Absent'})
    require(seed[0]==['Category','A','✓','B','✓'],'Unexpected packing columns')
    defaults=packing.template()['categories']
    require([r[0] for r in seed[1:] if r[0]]==list(defaults),'Repeated or missing heading')
    people=packing.matrix(sheet,[rows[0],*seed])['groups']
    for category,group in defaults.items():
        for label in group['assignOnce']:
            hits=[i['category'] for g in people for i in g['items'] if i['label']==label]
            require(hits==[category],'Lost or repeated assignment')
    for g in people:
        found={i['label']:i['category'] for i in g['items']}
        require(found.get('Toothbrush')=='Personal Care' and found.get('Day bag')=='Accessories'
                and found.get('Medication kit')==('Personal Care' if g['name']=='A' else None)
                and found.get('Travel documents')==('Accessories' if g['name']=='B' else None),
                'Care, accessories or owner lost')
    reject(lambda:packing.starter(['Extras']))
    reject(lambda:schema.trip(dict(trip,packingKeys={'css':'forbidden'}),groups[first]))
    reject(lambda:packing.matrix(sheet,[rows[0],['Category','Name','✓',''],rows[2]]))
    reject(lambda:packing.matrix(sheet,[rows[0],rows[1],['Tops','<b>shirt</b>']]))
    reject(lambda:packing.from_readback(dict(spreadsheetId='wrong',sheetId=0,values=rows),sheet))
    return len(bad)+13


def offline(root,library,records,policy):
    secret=os.urandom(32).hex()
    salt,iv=os.urandom(16),os.urandom(12)
    cipher=AESGCM(pbkdf2_hmac('sha256',secret.encode(),salt,600000,32))
    enc=lambda v:b64encode(v).decode()
    seed=dict(salt=enc(salt),iv=enc(iv),iterations=600000,data=enc(cipher.encrypt(iv,b'{}',None)))
    (root/'index.html').write_text(travel.MARKER+encoded(seed).decode()+'</script>')
    (library/'records').mkdir(parents=True)
    (library/'catalog.json').write_bytes(encoded(list(records)))
    (library/'trip-types.json').write_bytes(encoded(policy))
    for k,v in records.items():
        (library/'records'/f'{k}.json').write_bytes(encoded(v))
    travel.build(root,library,secret)
    travel.verify(root,library,secret)
    # A fresh gate must never depend on the cache bridge for an older page.
    require(not any(Path(name).name in (root/'index.html').read_text() for name in travel.CACHED_ASSETS),
            'Retired assets referenced')
    # Neither an extra page nor a modified gate may survive promotion.
    stray=root/'injected.html'
    stray.write_text('<p>alternate page</p>')
    reject(lambda:travel.verify(root,library,secret))
    stray.unlink()
    path=root/'index.html'
    saved=path.read_bytes()
    path.write_bytes(saved+b'<style></style>')
    reject(lambda:travel.verify(root,library,secret))
    path.write_bytes(saved)
    return secret


def compare(page,origin,secret,records,registry):
    def capture():
        page.mouse.move(0,0)
        page.evaluate('''async()=>{window.scrollTo(0,0); await document.fonts.ready;
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))) }''')
        return page.screenshot(full_page=True,animations='disabled')
    pairs=0
    packing_pairs=0
    for width in (320,390,767,768,769,1280):
        page.set_viewport_size(dict(width=width,height=850))
        for kind in registry['types']:
            baseline=packing_baseline=None
            for suffix in ('alpha','beta'):
                key=kind+'-'+suffix
                trip=records[key]
                conformance._load(page,origin+key+'/',secret,'.toolbar')
                probe=conformance._probe(page, dict(conformance._expected(key,trip,registry),local=True))
                probe('initial')
                require(page.locator('.entry.transition').count()==1, 'Location order changed styling')
                screen=capture()
                if baseline is not None:
                    require(screen==baseline,f'Identity changed pixels at {width} for {kind}')
                    pairs+=1
                baseline=screen
                page.locator('[data-action="packing"]').click()
                page.locator('dialog[open] .pack-pane').wait_for()
                if width==390 and suffix=='alpha':
                    # Verify blank continuation rows and heading-only rows independently.
                    page.evaluate("document.fonts.ready")
                    require(page.locator('.pack-group h5').first.text_content()=='Clothing','First packing category')
                    require(page.locator('.pack-group .pack-category').first.locator('.pack-name').all_text_contents()[:2]
                            ==['Tops · 4','Bottoms · 3'] and
                            page.locator('.pack-group .pack-category').last.locator('.pack-name').all_text_contents()
                            ==['T-shirt · 2'],'Packing category or item order')
                page.locator('.pack-toggle').click()
                page.mouse.move(0,0)
                require(page.locator('.pack-advice').is_visible() and
                        page.locator('.pack-tips dt').last.text_content()=='New group' and
                        page.locator('.pack-policy strong').text_content()=='Required',
                        'Advice omitted a new category or sourced policy')
                shot=page.screenshot(mask=[page.locator('.pack-qr')],animations='disabled')
                if packing_baseline is not None:
                    require(shot==packing_baseline,f'Packing pixels changed with identity at {width} for {kind}')
                    packing_pairs+=1
                packing_baseline=shot
                page.locator('.pack-dismiss').click()
                page.wait_for_function("p=>location.pathname===p && !document.querySelector('dialog').open",
                                       arg='/travel/'+key+'/')
                page.mouse.move(0,0)  # Compare default styles with the pointer off all controls.
                if width==390 and suffix=='alpha':
                    for i in range(8):
                        probe('collapsed',i)
                        probe('open',i)
                        probe('close',i)
                    page.evaluate('scrollTo(0,0)')
        shots=[]
        for suffix in ('alpha','beta'):
            slug='undated-'+suffix
            conformance._load(page,origin+slug+'/',secret,'.toolbar')
            conformance._probe(page,dict(conformance._expected(slug,records[slug],registry),local=True))('initial')
            shots.append(capture())
        require(shots[0]==shots[1], f'Undated comparison changed with identity at {width}')
        pairs+=1
    # Reuse the last page. All mutations must trip the independent checker.
    changes=[
      ("document.querySelector('main').append(document.querySelector('.toolbar'))",'initial',-1),
      ("document.querySelector('.journey-copy').style.fontWeight='700'",'initial',-1),
      ("document.querySelectorAll('[data-fold]')[1].remove()",'collapsed',1),
      ("document.querySelectorAll('.quick dt')[4].textContent='Other'",'collapsed',1),
      ("document.querySelectorAll('.day-actions')[1].querySelector('button').remove()",'open',1),
      ("document.querySelectorAll('.entry')[1].classList.add('expanded')",'collapsed',1)
    ]
    for edit,phase,i in changes:
        conformance._load(page,origin+key+'/',secret,'.toolbar')
        probe=conformance._probe(page,dict(conformance._expected(key,trip,registry),local=True))
        page.evaluate(edit)
        reject(lambda:probe(phase,i))
    return dict(pixel_pairs=pairs,packing_pairs=packing_pairs,ui_mutations=len(changes),day_combinations=24)


def check_regions(tab):
    # The origin can be a named day location. It must never displace the
    # first destination, even when the second destination appears first in rows.
    tests="""() => {
  const city={town:'Home',region:'Bay',country:'Origin',kind:'Air',type:'Transportation'};
  const homeMeal={...city,kind:'Eat',type:'Activity'};
  const a={town:'Town',region:'West',country:'Coast',kind:'Hotel',type:'Lodging'};
  const b={...a,town:'Other',region:'East'};
  const c={...a,town:'Village',region:'Hills',country:'Inland'};
  const data={days:[{locations:['Home','Coast','Hills']}],places:[city,homeMeal,c,a,b],
    charts:[{labels:[{text:'HME',kind:'place',at:[0,1]},{text:'Home',kind:'note',at:[0,2]}],
             points:{airports:[[0,0]]}}]};
  const names=list=>eventRegions(data,list).map(r=>[r.label,r.places.length]);
  const whole=names(data.places),dining=names([homeMeal,c,a,b]);
  data.days=[{locations:['Home','Town','Other']}];
  const towns=names([city,a,b]);
  // Two stays, one off-site meal, one conflicting town, one distant pin
  // and an unlocated event. A shared country must not collapse the route.
  Object.assign(a,{lat:45,lon:2});
  Object.assign(b,{lat:45,lon:3});
  const meal={...b,date:'2026-06-02',kind:'Eat',type:'Activity',lon:2.001};
  const village={...meal,town:'Village',lon:1.96};
  const far={...meal,lon:3.01};
  const unlocated={...meal,lat:null,lon:null};
  data.days.push({date:meal.date,locations:['Town']});
  data.places.push(meal,village,far,unlocated);
  const group=list=>eventRegions(data,list).map(r=>[r.label,r.places.map(p=>list.indexOf(p))]);
  const places=group([meal,village,far,unlocated]);
  data.days[1].locations.push('Other');
  const transfer=group([meal,far]);
  return [whole,dining,towns,places,transfer];
}"""
    js=(travel.SRC/'dialogs.js').read_text()
    actual=tab.evaluate(tests.replace('() => {','() => {\n'+js+'\n',1))
    require(actual==[
        [['Coast',2],['Hills',1],['HME',2],['All regions',5]],
        [['Coast',2],['Hills',1],['HME',1],['All regions',4]],
        [['Town',1],['Other',1],['HME',1],['All regions',3]],
        [['Town',[0,1]],['Other',[2,3]],['All regions',[0,1,2,3]]],
        [['Other',[0,1]],['All regions',[0,1]]]],
        'Destination order, origin or neighborhood grouping')


def check_advice(tab):
    # Exercise the actual pure rules without making a third-party request.
    tests="""async () => {
      const place={locations:['Bay'],dates:[],lat:12.34,lon:56.78,monthly:Array(12).fill([47,69,27])};
      const data={packingFacts:{weather:[place]},days:['2038-12-31','2039-01-01','2039-01-20'].map(date=>({
        zone:'UTC',date,locations:['Bay'],title:'No swimming. Watch the fishing boats. Hike packing.',
        summary:[],events:[],groups:[]}))};
      const stops=packingStops(data,new Date('2038-12-30T18:00Z'));
      if(Object.keys(packingSignals(data)).length||stops[0].upcoming.length!==2) return false;
      data.days[0].title='Ski lesson was canceled. The hotel pool will be closed all day. Walk past the ferry.';
      data.days[0].locations.push('Ridge');
      const gaps=packingGaps(data.days,stops);
      const c=comparisonWeather({days:[],options:[{weather:[['Weather — May · Low · 64°F'],['Weather — May · High · 999°F']]}]});
      const {ski,water,boat}=packingSignals(data);
      if(ski||water||boat||c||gaps.length!==1||!gaps[0].includes('Ridge')||!gaps[0].includes('Dec 31')) return false;
      data.days[0].title='Ski lesson and hotel pool';
      data.days[0].groups=[{items:[{body:['Ski lesson was canceled. Pool closed, hike in closed-toe shoes instead.']}]}];
      const mixed=packingSignals(data);
      if(mixed.ski||mixed.water||mixed.hike!==data.days[0].date) return false;
      data.days[0].notices=[['Hike postponed']];
      data.days[1].title='Outdoors';
      data.days[1].groups=[{items:[{body:[{text:'Hike'},' and swim. Nice dinner.']}]}];
      const tags=packingSignals(data);
      if(!['hike','water','dinner'].every(key=>tags[key]==='2039-01-01')) return false;
      const d={time:['2038-12-30','2038-12-31','2039-01-01'],temperature_2m_min:[-30,43,null],
        temperature_2m_max:[-12,65,60],precipitation_probability_max:[0,60,20],wind_speed_10m_max:[5,21,14]};
      const fetch=async (url,opts)=>{
        if(opts.credentials!=='omit'||opts.referrerPolicy!=='no-referrer'||url.includes('2038')||
          !url.startsWith('https://api.open-meteo.com/v1/forecast?')) throw Error('Weather request scope');
        return {ok:true,json:async()=>({daily:d,daily_units:{temperature_2m_min:'°F',temperature_2m_max:'°F',
          precipitation_probability_max:'%',wind_speed_10m_max:'mp/h'}})};
      };
      const rows=packingWeather(stops,new Map([[place,await packingForecast(stops[0])]]));
      return rows.length===2&&rows[0].live&&rows[0].low===43&&rows[0].wet===60&&
        !rows[1].live&&rows[1].dates.length===2&&rows[1].low===47;
    }"""
    js=(travel.SRC/'packing-advice.js').read_text()
    require(tab.evaluate(tests.replace('async () => {','async () => {\n'+js+'\n',1)),
            'Packing forecast boundary, negation, or activity change')


def check_refresh(tab,origin,secret,records):
    import csv
    import io
    slug='standard-alpha'
    conformance._load(tab,origin+slug+'/packing',secret,'.pack-pane')
    tab.locator('.pack-filter').select_option('0')
    tab.locator('.pack-toggle').click()
    tab.locator('.pack-group input').first.check()
    tab.locator('.pack-sync').click()
    tab.wait_for_function("()=>!document.querySelector('.pack-sync').hasAttribute('aria-busy')")
    require(tab.locator('.pack-group input').first.is_checked(),'Lost local progress after refresh')
    rows=[['Open list','River packing list'],['Category','Added','✓','Traveler','✓'],
          ['Clothing','Shirt, "blue"', 'TRUE','4 tops','FALSE'],['','','','Socks · 6','TRUE'],
          ['Test group','','','Size 6','FALSE'],['','','','Size 6','FALSE']]
    def upload(matrix):
        data=io.StringIO()
        csv.writer(data).writerows(matrix)
        tab.locator('.pack-import input').set_input_files(dict(
            name='list.csv',mimeType='text/csv',buffer=data.getvalue().encode('utf-8-sig')))
        tab.wait_for_function("()=>!document.querySelector('.pack-sync').hasAttribute('aria-busy')")
        return tab.locator('.pack-result').text_content()
    require('which Sheet' in upload(rows) and tab.locator('.pack-filter').input_value()=='0',
            'CSV replaced a list before confirmation')
    tab.locator('.pack-result button').click()
    require(tab.locator('.pack-filter').input_value()=='1'
            and tab.locator('.pack-tips dt').all_text_contents()==['Clothing','Test group']
            and tab.locator('.pack-name:visible').all_text_contents()==['Tops · 4','Socks · 6','Size 6','Size 6']
            and tab.locator('.pack-total').text_content()=='2 of 4 packed','Transient workbook update')
    tab.locator('.pack-group:visible input').last.check()
    sheet=records[slug]['packing']['sheet']
    items=packing.project(packing.matrix(sheet,rows),slug)['groups'][-1]['items']
    require(tab.evaluate("k=>localStorage.getItem('travel.pack.v1.'+k)",items[-1]['key'])=='01'
            and tab.evaluate("k=>!localStorage.getItem('travel.pack.v1.'+k)",items[-2]['key']),
            'Workbook item identity mismatch')
    for bad in [[['Open list','Other list'],*rows[1:]],rows[:2],rows+[['','', 'TRUE']],
                [[origin+'other/packing','River packing list'],*rows[1:]],
                rows+[['','<style>']],rows+[['','Badge','no']],rows+[['','', '', '', '', 'Orphan']]]:
        require('unchanged' in upload(bad) and tab.locator('.pack-total').text_content()=='3 of 4 packed',
                'Unrelated, malformed or empty export accepted')
    tab.locator('.pack-import>button').click()
    tab.locator('.pack-sync').click()
    tab.locator('.pack-result button').click()
    tab.wait_for_function("()=>!document.querySelector('.pack-sync').hasAttribute('aria-busy')")
    require('may be older' in tab.locator('.pack-result').text_content() and
            tab.locator('.pack-filter').input_value()=='1','Unconfirmed older copy')
    tab.locator('.pack-result button').click()
    require(tab.locator('.pack-filter').input_value()=='0' and tab.locator('.pack-group input').first.is_checked(),
            'Restore from protected list')
    first=packing.project(records[slug]['packing'],slug)['groups'][0]['items'][0]
    key='travel.pack.v1.'+first['key']
    tab.evaluate("k=>localStorage.setItem(k,'10')",key)
    conformance._load(tab,origin+slug+'/packing',secret,'.pack-pane')
    require(tab.evaluate('k=>localStorage.getItem(k)',key)=='10','Older tab erased newer progress')
    tab.evaluate('localStorage.clear()')



def check_google(tab,origin,secret):
    """Exercise the real controller without any external access or Google account."""
    slug='standard-alpha'
    sdk='https://accounts.google.com/gsi/client'
    from urllib.parse import parse_qs
    api='https://sheets.googleapis.com/v4/spreadsheets/'+slug
    # spreadsheets.get accepts spreadsheets.readonly. The two filtered POST
    # methods require a different grant even when fetching only values.
    props=dict(sheetId=0,title="Traveller's list & gear #2")
    lookup='spreadsheetId,sheets(properties(sheetId,title))'
    cells='spreadsheetId,sheets(properties(sheetId,title),data(startRow,startColumn,rowData(values(effectiveValue))))'
    requests={'lookup':{'fields':[lookup]},
              'read':{'fields':[cells],'ranges':["'Traveller''s list & gear #2'"]}}
    scope='https://www.googleapis.com/auth/spreadsheets.readonly'
    scope_test="""window.google={accounts:{oauth2:{initTokenClient(options){
      (window.calls??=[]).push([options.scope,options.include_granted_scopes,options.prompt]);
      return {requestAccessToken(){
        const ok=()=>options.callback({access_token:'fixture-only-token',token_type:'Bearer',
          scope:window.mode==='ungranted'?'':options.scope,expires_in:3600});
        if(window.mode==='close') options.error_callback({type:'popup_closed'});
        else if(window.mode==='wait') window.late=ok;
        else ok();
      }};
    }}}}"""
    rows=[['Open list ↗','Revised list'],['Category','Added','✓','Traveler','✓'],
          ['Clothing','Hat',True,'4 tops',False],['','','','Socks: 7',True]]
    def as_cell(v):
        if v=='':return {}
        return dict(effectiveValue={'boolValue' if type(v) is bool else 'stringValue':v})
    def as_row(row):
        return dict(values=[as_cell(v) for v in row])
    data=dict(rowData=[as_row(row) for row in rows])
    sheet=dict(properties=props,data=[data])
    body=dict(spreadsheetId=slug,sheets=[sheet])
    metadata=dict(spreadsheetId=slug,sheets=[dict(properties=dict(sheetId=14,title='Other')),
                                             dict(properties=props)])
    seen=[]
    response=body
    code=200
    def script(route):
        seen.append('sdk')
        route.fulfill(content_type='application/javascript',body=scope_test)
    def answer(route):
        req=route.request
        headers={'Access-Control-Allow-Origin':origin.split('/travel/')[0],
                 'Access-Control-Allow-Headers':'authorization,content-type',
                 'Access-Control-Allow-Methods':'GET'}
        if req.method=='OPTIONS':
            return route.fulfill(status=204,headers=headers)
        path,_,params=req.url.partition('?')
        kind=next((k for k,q in requests.items() if q==parse_qs(params,keep_blank_values=True)),'invalid')
        if (req.method!='GET' or path!=api or kind=='invalid' or req.post_data is not None
                or req.headers.get('authorization')!='Bearer fixture-only-token'
                or req.headers.get('referer') or req.headers.get('cookie')):
            seen.append('invalid')
            return route.fulfill(status=403,headers=headers,
                    json=dict(error=dict(details=[dict(reason='ACCESS_TOKEN_SCOPE_INSUFFICIENT')])))
        seen.append(kind)
        if code!=200:
            return route.fulfill(status=code,headers=headers,json=dict(error=dict(
                message='UNSAFE_PROVIDER_DETAIL',details=[dict(reason=reason)])))
        route.fulfill(json=metadata if kind=='lookup' else response,headers=headers)
    tab.route(sdk,script)
    tab.route('https://sheets.googleapis.com/**',answer)
    def click(control='.pack-sync'):
        tab.locator(control).click()
        tab.wait_for_function("()=>!document.querySelector('.pack-sync').hasAttribute('aria-busy')")
        return tab.locator('.pack-result').text_content()
    connect='.pack-connect'
    conformance._load(tab,origin+slug+'/packing',secret,'.pack-pane')
    tab.locator('.pack-filter').select_option('0')
    tab.locator('.pack-group input').first.check()
    tab.locator('.pack-toggle').click()
    click()
    require(not seen and tab.locator(connect).is_visible(),'Google loaded without a request')
    for mode in ('close','ungranted'):
        tab.evaluate('v=>window.mode=v',mode)
        require('unchanged' in click(connect) and seen==['sdk'],'Read after canceled Google request')
    tab.evaluate("window.mode='ok'")
    require('Updated from Google' in click(connect) and seen==['sdk','lookup','read']
            and tab.evaluate('window.calls')==[[scope,False,'select_account']]*3
            and tab.locator('.pack-filter').input_value()=='1'
            and tab.locator('.pack-name:visible').all_text_contents()==['Tops · 4','Socks · 7']
            and tab.locator('.pack-total').text_content()=='2 of 2 packed'
            and tab.locator('.pack-advice').is_visible(),'Direct packing refresh or local override')
    data['rowData'].append(as_row(['Gear','','','Flask',False]))
    require('Updated from Google' in click() and tab.evaluate('window.calls.length')==3 and
            tab.locator('.pack-total').text_content()=='2 of 3 packed','One-click live re-read')
    before=tab.locator('.pack-grid').inner_text()
    valid=metadata
    for metadata in [dict(valid,spreadsheetId='other'),dict(valid,sheets=valid['sheets'][:1]),
                     dict(valid,sheets=valid['sheets']*2)]:
        n=len(seen)
        require('unchanged' in click() and seen[n:]==['lookup'] and
                tab.locator('.pack-grid').inner_text()==before,'Bad sheet metadata passed')
    metadata=valid
    error=dict(values=[{},dict(effectiveValue=dict(errorValue=dict(type='REF')))])
    for response in [dict(body,spreadsheetId='other'),dict(body,sheets=[]),
                     dict(body,sheets=[sheet,sheet]),
                     *[dict(body,sheets=[dict(sheet,properties=bad)]) for bad in
                        (dict(props,sheetId=9),dict(props,title='Renamed'),dict(title=props['title']))],
                     *[dict(body,sheets=[dict(sheet,data=blocks)]) for blocks in
                        ([data,data],[dict(data,startColumn=1)],[dict(data,startRow=2)],
                         [dict(rowData=data['rowData']+[error])],
                         [dict(rowData=data['rowData']+[as_row(['','','','<style>'])])])]]:
        require('unchanged' in click() and tab.locator('.pack-grid').inner_text()==before,
                'Accepted wrong or malformed response')
    response=body
    for code,reason in [(401,''),(403,'ACCESS_TOKEN_SCOPE_INSUFFICIENT'),(403,'SERVICE_DISABLED'),
                        (403,'PERMISSION_DENIED'),(404,''),(429,'')]:
        n=len(seen)
        info=click()
        require('unchanged' in info and 'UNSAFE_PROVIDER_DETAIL' not in info and
                tab.locator('.pack-grid').inner_text()==before and seen[n:]==['lookup'],
                'Access failure changed list or leaked provider details')
        if reason in ('ACCESS_TOKEN_SCOPE_INSUFFICIENT','SERVICE_DISABLED'):
            require('choose a google account' not in info.lower(),'Setup failure blamed the user')
    code=200
    tab.evaluate("window.mode='wait'")
    tab.locator(connect).click()
    tab.wait_for_function('()=>!!window.late')
    tab.locator('.pack-import>button').click()
    n=len(seen)
    tab.evaluate('window.late()')
    require(len(seen)==n and 'invalid' not in seen and
            tab.locator('.pack-grid').inner_text()==before and
            tab.evaluate("""()=>!JSON.stringify([localStorage,sessionStorage,location.href])
                        .includes('fixture-only-token')"""),'Late or persisted credential')
    conformance._load(tab,origin+slug+'/packing',secret,'.pack-pane')
    require(len(seen)==n and 'Updated from Google' in click() and
            seen[n:]==['sdk','lookup','read'] and tab.evaluate('window.calls')==[[scope,False,'']],
            'Remember the choice, never the token')
    # Stop in a second guide with a Google read still in flight here.
    pending=[]
    tab.route('https://sheets.googleapis.com/**',lambda route:pending.append(route))
    tab.locator('.pack-sync').click()
    for _ in range(50):
        if pending:
            break
        tab.wait_for_timeout(20)
    require(bool(pending),'Pending Google refresh')
    other=tab.context.new_page()
    try:
        conformance._load(other,origin+'standard-beta/packing',secret,'.pack-pane')
        other.route(sdk,lambda route:route.abort())
        other.locator('.pack-sync').click()
        other.locator('.pack-forget').click()
        tab.wait_for_function("()=>document.querySelector('.pack-result').textContent.includes('stopped')")
        require(tab.locator('.pack-forget').is_hidden() and
                tab.evaluate("!localStorage.getItem('travel.packing.useGoogle')") and
                not tab.locator('.pack-sync').get_attribute('aria-busy'),'Cross-tab disconnect')
        try:
            pending[0].fulfill(json=body,headers={'Access-Control-Allow-Origin':origin.split('/travel/')[0]})
        except Exception as error:
            require('abort' in str(error).lower() or 'closed' in str(error).lower(),
                    'Unexpected pending Google response')
    finally:
        other.close()
    tab.locator('.pack-import>button').click()
    n=len(seen)
    require('Return to published list' in click() and len(seen)==n and len(pending)==1 and
            tab.evaluate("!localStorage.getItem('travel.packing.useGoogle')"),'Stop using Google')
    tab.unroute(sdk,script)
    tab.unroute('https://sheets.googleapis.com/**')
    tab.evaluate('localStorage.clear()')



def run(site):
    result=dict(refused_inputs=admission(),rejected_artifacts=2)
    records,policy=fixture()
    with TemporaryDirectory() as tmp, sync_playwright() as pw:
        folder=Path(tmp).resolve()
        root=folder/'site'
        shutil.copytree(site/'assets',root/'assets')
        for name in ('AGENTS.md','CLAUDE-CODE-WORKFLOW.md'):
            shutil.copyfile(site/name,root/name)
        secret=offline(root,folder/'facts',records,policy)
        origin='http://127.0.0.1/travel/'
        # Use one software rasterizer for the byte-exact screenshots. Parallel GPU tiles
        # can round the same gradient differently even on consecutive identical pages.
        browser=pw.chromium.launch(channel='chrome',args=['--host-resolver-rules=MAP * ~NOTFOUND',
            '--disable-gpu','--num-raster-threads=1','--force-color-profile=srgb'])
        try:
            context=browser.new_context(service_workers='block',locale='en-US',reduced_motion='reduce')
            def respond(route):
                url=route.request.url
                file=conformance._local_file(root,url,origin) if url.startswith(origin) else None
                if not file:
                    return route.abort()
                route.fulfill(path=file,content_type=mimetypes.guess_type(file)[0])
            context.route('**/*',respond)
            context.add_init_script(script=conformance._STUBS)
            tab=context.new_page()
            check_regions(tab)
            check_advice(tab)
            result.update(compare(tab,origin,secret,records,policy))
            check_refresh(tab,origin,secret,records)
            result["refresh_failures_rejected"]=7
            check_google(tab,origin,secret)
            result["google_refresh"]=True
        finally:
            browser.close()
    return result


if __name__=='__main__':
    print(run(Path(__file__).resolve().parents[1]))
