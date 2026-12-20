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

# The private pages reference the same public, data-free day component.
dated = 0
for page in pages:
    html = page.read_text()
    if 'class="disclose' not in html and 'id="day-links"' not in html:
        continue
    dated += 1
    # Accept both normal and deferred loading of the shared date script.
    html = html.replace('<script id="day-links" src="../day-links.js" defer></script>',
                        '<script id="day-links" src="../day-links.js"></script>')
    for tag in ('<link rel="stylesheet" id="day-links-style" href="../day-links.css">',
                '<script id="day-links" src="../day-links.js"></script>'):
        assert html.count(tag) == 1, f"{page.parent.name} needs {tag}"
    assert 'function formattedDay(' not in html, f"Stale inline day template in {page.parent.name}"
if dated:
    for asset in ('day-links.css', 'day-links.js'):
        assert (Path(__file__).resolve().parents[1] / asset).stat().st_size > 0
print(f"Shared day template verified for {dated} guides")
