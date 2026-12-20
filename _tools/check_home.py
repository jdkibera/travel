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
    head = html.split("</head>",1)[0]
    shared = '<link rel="stylesheet" href="../guide.css">'
    assert head.count(shared) == html.count(shared) == 1, f"Missing shared CSS in {page.parent.name}"
    assert not re.search(r"<style\b",html,re.I), f"Local stylesheet in {page.parent.name}"
    for link in re.findall(r"<link\b[^>]*>",html,re.I):
        if 'stylesheet' in link.lower():
            assert re.search(r'href="(?:\.\./(?:guide|day-links)\.css"|https://fonts\.googleapis\.com/)',link), f"Unexpected stylesheet in {page.parent.name}"
    if 'class="comparison"' in head and 'class="disclose' not in html:
        continue
    dated += 1
    for tag in ('<link rel="stylesheet" id="day-links-style" href="../day-links.css">',
                '<script id="day-links" src="../day-links.js" defer></script>'):
        assert head.count(tag) == html.count(tag) == 1, f"{page.parent.name} needs {tag} in head"
    assert 'function formattedDay(' not in html, f"Stale inline day template in {page.parent.name}"
if dated:
    for asset in ('guide.css', 'day-links.css', 'day-links.js'):
        assert (Path(__file__).resolve().parents[1] / asset).stat().st_size > 0
print(f"Shared day template verified for {dated} guides")
