"""Only facts from a private source tree can be published. Never accepts supplied pages."""
import argparse
import calendar
import getpass
import hashlib
import json
import os
from pathlib import Path
import re
from base64 import b64decode, b64encode
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
import schema
import packing
import events
from schema import require, encoded

TOOLS = Path(__file__).resolve().parent
SRC = TOOLS/'src'
SCRIPT = ('elements', 'geography', 'atlas', 'events', 'components', 'dialogs', 'export', 'packing-advice', 'packing-google', 'packing-sync', 'packing', 'guide', 'unlock')
STYLES = ('fonts', 'guide', 'geography', 'packing', 'atlas', 'events', 'lock')
MARKER = '<script id="sealed" type="application/json">'
MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split()


# Pinned, inert assets for browsers still holding the previous HTML. Rotate
# at each bundle release. Only bundles() can supply assets to a new gate.
CACHED_ASSETS = {
    "assets/guide-191a76582fd8929dacd0.css": "191a76582fd8929dacd0bd6831acb4adb753f35a97a0aff1fe646b9c02c04557",
    "assets/guide-02ae3cf72a9d7f7d85ea.js": "02ae3cf72a9d7f7d85eadbc902cb5434f71e919f5776e4acb7c96f5cdc11a666"
}


def bundles():
    reserved = [x.casefold() for x in packing.template()['reservedHeaders']]
    js = ['const packingReserved = '+json.dumps(reserved)+';']
    js.append('const eventColumns = '+json.dumps(events.COLUMNS)+';')
    for name in SCRIPT:
        code = (SRC/(name+'.js')).read_text()
        if name == 'geography':
            code = 'const drawChart = (()=>{\n'+code.replace('export function','function')+'\nreturn drawChart;\n})();'
        js.append(code)
    app = "'use strict';\n(()=>{\n"+'\n'.join(js)+'\n})();\n'
    css = '\n'.join((SRC/(name+'.css')).read_text() for name in STYLES)
    return {'guide-'+hashlib.sha256(data.encode()).hexdigest()[:20]+'.'+ext: data.encode()
            for ext, data in [('css',css),('js',app)]}


def layout(assets):
    css, js = assets.keys()
    return (TOOLS/'gate.html').read_text().replace('__STYLE__',css).replace('__APP__',js)


def payload(path):
    if not path.exists():
        return None
    html = path.read_text()
    require(html.count(MARKER)==1, 'Expected a single sealed data block')
    return schema.loads(html.split(MARKER)[1].split('</script>')[0])


def resolve(row, order):
    data = dict(row)
    items = data.pop('activities')
    quick = data.pop('quick')
    groups = []
    for key, label in order:
        members = [a for a in items if a['category']==key]
        shorts = {a['id']:a['shorts'] for a in members}
        summary = [parts for ref in quick[key] for parts in shorts[ref]]
        groups.append(dict(label=label, quick=summary,
                           items=[dict(id=a['id'],body=a['body']) for a in members]))
    require(sorted(a['id'] for g in groups for a in g['items']) ==
            sorted(a['id'] for a in items), 'Incomplete activity projection')
    return dict(data,groups=groups)


def models(records,policy):
    order = schema.registry(policy,list(records))
    revision = schema.digest(policy)
    cards = [dict(id=slug,**trip['card']) for slug,trip in records.items()]
    yield 'index.html', dict(kind='catalog',version=2,revision=revision,cards=cards)
    for slug,t in records.items():
        page = dict(t)
        page.pop('card')
        page['packing']=packing.project(t['packing'],slug,page.pop('packingKeys',None))
        charts=page.pop('charts')
        page['charts']=[c for c in charts if not c['option']]
        page['options']=[dict(o,charts=[c for c in charts if c['option']==o['id']]) for o in t['options']]
        page['days'] = [resolve(d,order[slug]) for d in t['days']]
        yield slug+'/index.html', dict(kind='guide',version=2,revision=revision,data=page)


def paths(slug,t):
    yield f'{slug}/packing/index.html'
    if not t['days']:
        return
    for m,name in enumerate(MONTHS,1):
        for day in range(1,calendar.monthrange(2000,m)[1]+1):
            yield f'{slug}/{name}{day}/index.html'
    dates = [d['date'] for d in t['days']]
    for iso in dates:
        if sum(d[5:]==iso[5:] for d in dates)>1:
            yield f'{slug}/{iso}/index.html'


def check_media(root, slug, record):
    if isinstance(record,list):
        for entry in record:
            check_media(root,slug,entry)
    if isinstance(record,dict):
        name = record.get('photo')
        if name and not name.startswith('data:'):
            file = root/slug/name
            require(file.resolve().is_relative_to(root/slug/'images') and file.is_file(),
                    'Missing image in '+slug)
            schema.validate_bytes(file.read_bytes())
        for entry in record.values():
            check_media(root,slug,entry)


def write_or_check(path, content, build):
    if path.is_file() and path.read_bytes()==content:
        return
    require(build,'Artifact mismatch '+str(path.relative_to(path.parents[2])))
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_bytes(content)


def compile_site(root, library, password, update):
    root,library = root.resolve(),library.resolve()
    require(password and not library.is_relative_to(root),'Private source and password required')
    records,policy = schema.read_sources(library)
    assets = bundles()
    shell = layout(assets)
    current = payload(root/'index.html')
    require(current and current['iterations']>=600000,'Missing protected baseline')
    salt = b64decode(current['salt'])
    rounds = current['iterations']
    cipher = AESGCM(hashlib.pbkdf2_hmac('sha256',password.encode(),salt,rounds,32))
    def plain(blob):
        schema.fields(blob,'iv salt iterations data')
        require(blob['salt']==current['salt'] and blob['iterations']==rounds,'Unexpected gate settings')
        return cipher.decrypt(b64decode(blob['iv']),b64decode(blob['data']),None)
    plain(current)
    generated = {f'assets/{file}':content for file,content in assets.items()}
    for slug,t in records.items():
        check_media(root,slug,t)
        for file in paths(slug,t):
            generated[file] = shell.replace('__DATA__','').encode()
    nonces=set()
    for name,model in models(records,policy):
        raw = encoded(model)
        blob = payload(root/name)
        if not blob or plain(blob)!=raw:
            require(update,'Stale or different protected content in '+name)
            iv=os.urandom(12)
            blob=dict(salt=current['salt'],iterations=rounds,iv=b64encode(iv).decode(),
                      data=b64encode(cipher.encrypt(iv,raw,None)).decode())
        require(blob['iv'] not in nonces and plain(blob)==raw,'Invalid protected record')
        nonces.add(blob['iv'])
        generated[name]=shell.replace('__DATA__',json.dumps(blob)).encode()
    for name,blob in generated.items():
        write_or_check(root/name,blob,update)
    if update:
        # Scope cleanup to self-authenticating obsolete bundles in this build clone.
        for file in (root/'assets').glob('guide-*'):
            if file.name in assets or 'assets/'+file.name in CACHED_ASSETS:
                continue
            sha=hashlib.sha256(file.read_bytes()).hexdigest()[:20]
            require(file.name in {f'guide-{sha}.css',f'guide-{sha}.js'},'Unknown generated asset')
            file.unlink()
    check_files(root,records,generated)
    return records,policy


def check_files(root,records,generated):
    approved=set(generated)|{'AGENTS.md','CLAUDE-CODE-WORKFLOW.md','assets/coast.jpg'}
    for name,digest in CACHED_ASSETS.items():
        file=root/name
        if file.exists():
            require(not file.is_symlink() and hashlib.sha256(file.read_bytes()).hexdigest()==digest,
                    'Unexpected cached asset')
            approved.add(name)
    for font in ('sourceserif4','cormorantgaramond'):
        approved.add('assets/fonts/'+font+'-license.txt')
        for face in ('italic','normal'):
            for subset in ('latin','latin-ext'):
                approved.add(f'assets/fonts/{font}-{face}-{subset}.woff2')
    for file in root.rglob('*'):
        path=file.relative_to(root)
        if path.parts[0]=='.git':
            continue
        require(not file.is_symlink(),'Invalid symlink')
        if not file.is_file() or str(path) in approved:
            continue
        if path.parts[0]=='_tools':
            src=TOOLS/Path(*path.parts[1:])
            require(src.is_file() and src.read_bytes()==file.read_bytes(),'Unexpected build tools')
            continue
        if (len(path.parts)>2 and path.parts[0] in records and path.parts[1]=='images'
                and file.suffix.lower() in ('.png','.jpeg','.jpg','.webp')):
            schema.validate_bytes(file.read_bytes())
            continue
        require(False,'Unexpected release path '+str(path))
    require(all((root/p).is_file() for p in approved),'Incomplete site inventory')


def build(root,library,password):
    os.umask(0o077)
    return compile_site(root,library,password,True)


def verify(root,library,password):
    return compile_site(root,library,password,False)


def qualify(root,library,password,base=None):
    import conformance
    records,policy=verify(root,library,password)
    outcomes={}
    if base is None:
        import contract_tests
        outcomes=contract_tests.run(root)
    outcomes.update(conformance.run(root,records,policy,password,base=base,widths=(1280,768,390,320)))
    verify(root,library,password)
    return outcomes


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('action',choices=['build','verify','qualify'])
    ap.add_argument('library',type=Path)
    args=ap.parse_args()
    func={'build':build,'verify':verify,'qualify':qualify}[args.action]
    result=func(Path.cwd(),args.library,getpass.getpass('Travel password: '))
    print(result if args.action=='qualify' else f'Validated {len(result[0])} guides')
