# Plain HTTP crawl of the game's public script chunks (no browser): start at the landing page, follow chunk names found inside the scripts.
#   python3 -I crawl.py <out dir for chunks> <dir for build.json>
import re, sys, os, urllib.request, json
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
O = "https://rebuilt.frsim.com"
def get(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers={"user-agent": "Mozilla/5.0"}), timeout=60).read()
seen, todo = set(), []
def scan(text):
    for m in re.finditer(r"static/(?:chunks|media)/[\w./~-]+?\.js", text):
        p = "/_next/" + m.group(0)
        if p not in seen: seen.add(p); todo.append(p)
for route in ["/", "/play", "/singleplayer", "/multiplayer"]:
    try: scan(get(O + route).decode("utf8", "replace"))
    except Exception as e: print("route", route, e)
n = bad = 0
while todo:
    p = todo.pop()
    f = os.path.join(out, os.path.basename(p))
    try:
        b = open(f, "rb").read() if os.path.exists(f) else get(O + p)
    except Exception as e: bad += 1; continue
    open(f, "wb").write(b); n += 1; scan(b.decode("utf8", "replace"))
print("chunks saved:", n, "failed:", bad)
v = json.loads(get(O + "/version")); print("build", v.get("build"))
os.makedirs(sys.argv[2], exist_ok=True); json.dump(v, open(os.path.join(sys.argv[2], "build.json"), "w"))
