"""Rebuild MyRadio.html = the current Euro Radio + the gesture layer in ./gesture.

Run after Euro Radio changes, so My Radio picks up every fix:

    python build.py

It reads ../EuroRadio/EuroRadio.html and writes MyRadio.html next to this file.
"""
import os, re, subprocess, sys, tempfile

here = os.path.dirname(os.path.abspath(__file__))
base_path = os.path.join(here, "..", "EuroRadio", "EuroRadio.html")
frag = lambda name: open(os.path.join(here, "gesture", name), encoding="utf-8").read()

s = open(base_path, encoding="utf-8").read().replace("\r\n", "\n")


def swap(old, new, count=1):
    global s
    if old not in s:
        sys.exit("build.py: Euro Radio no longer contains: " + old[:70])
    s = s.replace(old, new, count)


# identity
swap("<title>Euro Radio</title>", "<title>My Radio</title>")
h1 = re.search(r"<h1>.*?</h1>\s*<p>.*?</p>", s, re.S)
if not h1:
    sys.exit("build.py: header block not found")
s = s.replace(h1.group(0), '<h1>My <span>Radio</span> <small style="font-size:13px;color:var(--muted);font-weight:400">· gesture edition</small></h1>\n'
              '  <p>Space play/pause · ← → previous/next · R random · F favourite · swipe, shake, tilt or wave at the camera (see ?)</p>')
swap('document.title = s.name+" · Euro Radio";', 'document.title = s.name+" · My Radio";')
swap('artist:"Euro Radio"', 'artist:"My Radio"')

# gesture layer
swap("</style>", frag("gesture.css") + "</style>")
swap('  <div class="vol">', frag("gesture-footer.html") + '  <div class="vol">')
swap('<audio id="a"', frag("gesture-body.html") + '<audio id="a"')
a, b = s.index("/* NAV-START */"), s.index("/* NAV-END */")
s = s[:a] + frag("gesture-nav.js") + s[b:]
swap("/* EXTRA-JS */", frag("gesture.js"))

out = os.path.join(here, "MyRadio.html")
open(out, "w", encoding="utf-8", newline="\n").write(s)

js = re.search(r"<script>(.*)</script>", s, re.S).group(1)
tmp = os.path.join(tempfile.gettempdir(), "myradio_check.js")
open(tmp, "w", encoding="utf-8").write(js)
try:
    r = subprocess.run(["node", "--check", tmp], capture_output=True, text=True)
    print("syntax check:", "ok" if r.returncode == 0 else r.stderr[:500])
except FileNotFoundError:
    print("syntax check skipped (node not installed)")
print("wrote", out, len(s), "bytes")
