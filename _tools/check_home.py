"""Check all trip pages in a private export before sealing."""
from pathlib import Path
import re, sys
root = Path(sys.argv[1])
pages = list(root.glob('*/index.html'))
assert pages, "No exported trip pages"
missing = []
for page in pages:
    html = page.read_text()
    header = re.search(r'<header\b[^>]*>(.*?)</header>', html, re.S)
    anchor = '<a class="travel-home" href="/travel/"><span aria-hidden="true">←</span> Home</a>'
    if not header or header[1].count(anchor) != 1 or not re.search(r'href="\.\./(?:guide|travel-home)\.css[?"]', html):
        missing.append(page.parent.name)
assert not missing, f"Missing shared Home navigation: {missing}"
print(f"Home navigation verified for {len(pages)} guides")
