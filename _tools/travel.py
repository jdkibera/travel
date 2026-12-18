"""Run from repository root with Python 3 and cryptography installed.
export DIR decrypts into a new private directory outside the repo for editing.
seal DIR encrypts reviewed index.html files from that directory. Reuse the
existing salt for incremental updates. Never commit exported pages or secrets.
"""
import argparse, getpass, json, os, re
from pathlib import Path
from hashlib import pbkdf2_hmac
from base64 import b64decode, b64encode
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

def encode(b):
    return b64encode(b).decode()

def payload(path):
    m = re.search(r'<script id="sealed" type="application/json">(.*?)</script>', path.read_text())
    return json.loads(m[1]) if m else None

def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=['export', 'seal'])
    parser.add_argument('directory', type=Path)
    args = parser.parse_args()
    folder = args.directory.resolve()
    if Path.cwd() in [folder, *folder.parents]:
        parser.error('Use a private directory outside this checkout')
    root = Path('index.html')
    current = payload(root)
    salt = b64decode(current['salt']) if current else os.urandom(16)
    iterations = current['iterations'] if current else 600000
    password = getpass.getpass('Travel password: ')
    if not password:
        parser.error('Empty password')
    cipher = AESGCM(pbkdf2_hmac('sha256', password.encode(), salt, iterations, 32))

    def decrypt(item):
        return cipher.decrypt(b64decode(item['iv']), b64decode(item['data']), None)
    if current:
        decrypt(current)
    pages = [root, *Path('.').glob('*/index.html')]
    if args.mode == 'export':
        folder.mkdir(mode=0o700)
        for path in pages:
            target = folder / path
            target.parent.mkdir(exist_ok=True)
            target.write_bytes(decrypt(payload(path)))
        return
    template = Path(__file__).with_name('gate.html').read_text()
    for path in [root, *folder.glob('*/index.html')]:
        path = path.relative_to(folder) if path.is_absolute() else path
        plain = (folder / path).read_bytes()
        if payload(folder / path):
            parser.error('Already sealed input')
        old = payload(path) if path.exists() else None
        if old and decrypt(old) == plain:
            item = old
        else:
            iv = os.urandom(12)
            item = dict(salt=encode(salt), iterations=iterations, iv=encode(iv),
                        data=encode(cipher.encrypt(iv, plain, None)))
        assert decrypt(item) == plain
        path.parent.mkdir(exist_ok=True)
        path.write_text(template.replace('__DATA__', json.dumps(item)))

if __name__ == '__main__':
    run()
