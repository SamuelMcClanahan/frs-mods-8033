# Runs Firefox headless with a throwaway profile, installs an unpacked extension over WebDriver BiDi, opens a page, runs steps, prints status + console.
#   python3 -I bidi.py <firefox binary> <unpacked extension dir> <url> <seconds to wait after load> <steps.json>
# steps.json: [[label, js, pause seconds, expect?], ...]; js may use the macros CLICK('regex'), BTNS, GAME, or be "SHOT <png path>".
# A step with a fourth item fails unless that regex is found in its result. The run also fails when the mods status is not "ok",
# when the page is a bot check instead of the game, or when the browser goes away early. Exit status: 0 = all passed, 1 = something failed.
STEPS = __import__('json').load(open(__import__('sys').argv[5]))
import socket, os, sys, json, base64, struct, subprocess, time, tempfile, shutil, re
FF, EXT, URL, WAIT = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
PORT = 9377
prof = tempfile.mkdtemp(prefix="ffprof-")
open(os.path.join(prof, "user.js"), "w").write("\n".join('user_pref("%s", %s);' % kv for kv in [
    ("browser.shell.checkDefaultBrowser", "false"), ("browser.aboutwelcome.enabled", "false"), ("datareporting.policy.dataSubmissionEnabled", "false"),
    ("toolkit.telemetry.reportingpolicy.firstRun", "false"), ("app.update.enabled", "false"), ("browser.startup.homepage_override.mstone", '"ignore"')]))
p = subprocess.Popen([FF, "--headless", "--no-remote", "--profile", prof, "--remote-debugging-port", str(PORT)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
class WS:
    def __init__(s, host, port, path):
        for _ in range(80):
            try: s.k = socket.create_connection((host, port), timeout=5); break
            except OSError: time.sleep(0.5)
        else: raise SystemExit("could not connect to Firefox")
        key = base64.b64encode(os.urandom(16)).decode()
        s.k.sendall(("GET %s HTTP/1.1\r\nHost: 127.0.0.1:%d\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: %s\r\nSec-WebSocket-Version: 13\r\n\r\n" % (path, port, key)).encode())
        b = b""
        while b"\r\n\r\n" not in b: b += s.k.recv(4096)
        assert b" 101 " in b.split(b"\r\n")[0], b[:200]
        s.buf = b.split(b"\r\n\r\n", 1)[1]; s.id = 0; s.events = []
    def _rd(s, n):
        while len(s.buf) < n:
            c = s.k.recv(65536)
            if not c: raise EOFError
            s.buf += c
        r, s.buf = s.buf[:n], s.buf[n:]; return r
    def recv(s, timeout):
        s.k.settimeout(timeout); msg = b""
        while True:
            h = s._rd(2); fin, op, ln = h[0] & 0x80, h[0] & 15, h[1] & 127
            if ln == 126: ln = struct.unpack(">H", s._rd(2))[0]
            elif ln == 127: ln = struct.unpack(">Q", s._rd(8))[0]
            d = s._rd(ln)
            if op == 8: raise EOFError
            if op in (9, 10): continue
            msg += d
            if fin: return json.loads(msg)
    def send(s, o):
        d = json.dumps(o).encode(); m = os.urandom(4); h = bytes([0x81])
        h += bytes([0x80 | len(d)]) if len(d) < 126 else bytes([0x80 | 126]) + struct.pack(">H", len(d)) if len(d) < 65536 else bytes([0x80 | 127]) + struct.pack(">Q", len(d))
        s.k.sendall(h + m + bytes(c ^ m[i % 4] for i, c in enumerate(d)))
    def cmd(s, method, params, timeout=60):
        s.id += 1; i = s.id; s.send({"id": i, "method": method, "params": params}); end = time.time() + timeout
        while True:
            r = s.recv(max(0.1, end - time.time()))
            if r.get("id") == i:
                if r.get("type") == "error": print("!! %s failed: %s: %s" % (method, r.get("error"), r.get("message")))
                return r.get("result")
            s.events.append(r)
    def drain(s, secs):
        end = time.time() + secs
        while time.time() < end:
            try: s.events.append(s.recv(max(0.05, end - time.time())))
            except (socket.timeout, TimeoutError): pass
fails = []
def fail(msg): fails.append(msg); print("FAIL: " + msg)
def val(r):
    try: return r["result"].get("value", r["result"])
    except Exception: return r
try:
    w = WS("127.0.0.1", PORT, "/session")
    caps = w.cmd("session.new", {"capabilities": {}}); print("browser:", caps["capabilities"]["browserName"], caps["capabilities"]["browserVersion"])
    r = w.cmd("webExtension.install", {"extensionData": {"type": "path", "path": EXT}}); print("install:", r)
    w.cmd("session.subscribe", {"events": ["log.entryAdded"]})
    ctx = w.cmd("browsingContext.getTree", {})["contexts"][0]["context"]
    r = w.cmd("browsingContext.navigate", {"context": ctx, "url": URL, "wait": "complete"}, timeout=90); print("navigated:", r and r.get("url"))
    w.drain(WAIT)
    ev = lambda e: val(w.cmd("script.evaluate", {"expression": e, "target": {"context": ctx}, "awaitPromise": True}))
    for name, e in [("status attr", "document.documentElement.getAttribute('data-nix-status')"), ("ext id attr", "document.documentElement.getAttribute('data-nix-ext-id')"),
                    ("mods state", "JSON.stringify(window.__nixMods || null)"), ("pill text", "(document.getElementById('nix-mods-badge')||{}).textContent || null"),
                    ("roster 8033", "JSON.stringify((window.__nixRoster||[]).filter(r=>r&&[8033,7558].includes(r.number)).map(r=>({number:r.number,name:r.name,robotName:r.robotName,region:r.region,feel:r.drive&&r.drive.feel,maxSpeed:r.drive&&r.drive.maxSpeed,intake:r.intake&&r.intake.rate,fire:r.shooter&&r.shooter.fireRate,cap:r.hopper&&r.hopper.capacity,sotm:r.brain&&[r.brain.maxShotSpeed,r.brain.aimTranslationScale,r.brain.idleShare],shownAs:r.shownAs,bn:typeof r.bumperNumber,colors:r.colors,skins:r.skins})))"),
                    ("roster size", "JSON.stringify({n:(window.__nixRoster||[]).length, mods:(window.__nixRoster||[]).filter(r=>[10989,484,293,8033].includes(r.number)).map(r=>r.number)})"),
                    ("location", "location.href"), ("title", "document.title")]:
        print("%-13s %s" % (name + ":", ev(e)))
    if not r or not r.get("url"): fail("the game page did not load")
    title = str(ev("document.title"))
    if "just a moment" in title.lower(): fail("the site answered with a bot check (\"%s\") instead of the game; this test cannot get past it" % title)
    try: st = json.loads(ev("document.documentElement.getAttribute('data-nix-status')") or "null") or {}
    except Exception: st = {}
    if st.get("k") != "ok": fail("mods status is %r (%s), expected ok" % (st.get("k"), st.get("t")))
    CLICK = "(function(re){var els=[].slice.call(document.querySelectorAll('button,[role=button],a')).filter(function(e){var r=e.getBoundingClientRect();return r.width>0&&r.height>0&&new RegExp(re,'i').test((e.innerText||'').trim());});if(!els.length)return 'no match for '+re;els[els.length-1].click();return 'clicked '+(els[els.length-1].innerText||'').trim().slice(0,60).replace(/\\n/g,' / ');})"
    BTNS = "JSON.stringify([].slice.call(document.querySelectorAll('button,[role=button]')).filter(function(e){var r=e.getBoundingClientRect();return r.width>0&&r.height>0;}).map(function(e){return (e.innerText||'').trim().slice(0,40).replace(/\\n/g,' / ');}).filter(Boolean).slice(0,60))"
    GAME = "JSON.stringify({phase:window.__nixGame&&window.__nixGame.view&&window.__nixGame.view.phase,robots:window.__nixGame&&window.__nixGame.view&&(window.__nixGame.view.robots||[]).map(function(r){return {id:r.id,team:r.team&&(r.team.number||r.team),pos:r.pos&&[].slice.call(r.pos).map(function(v){return +v.toFixed(2)})}}),active:!!window.__nixActive,errors:(window.__nixMods||{}).errors,chunks:Object.keys((window.__nixMods||{}).chunks||{}).length,setup:(document.body.innerText.match(/Robot\\s+\\d+[^\\n]*/)||[null])[0]})"
    for step in STEPS:
        label, js, pause = step[:3]; expect = step[3] if len(step) > 3 else None
        if js.startswith('SHOT '):
            r = w.cmd('browsingContext.captureScreenshot', {'context': ctx}); open(js[5:], 'wb').write(base64.b64decode(r['data'])); print(label, 'saved'); w.drain(pause); continue
        res = str(ev(js.replace("CLICK", CLICK).replace("BTNS", BTNS).replace("GAME", GAME)))
        print("%-16s %s" % (label + ":", res[:1400]))
        if expect is not None and not re.search(expect, res): fail("step \"%s\": expected /%s/, got %s" % (label, expect, res[:300]))
        w.drain(pause)
    seen = 0
    for e in w.events:
        if e.get("method") == "log.entryAdded":
            q = e["params"]
            if q.get("level") in ("error", "warn") or "nix" in str(q.get("text", "")).lower():
                seen += 1
                if seen <= 25: print("console[%s]: %s" % (q.get("level"), str(q.get("text"))[:400]))
    print("console entries shown:", min(seen, 25), "of", seen)
    w.cmd("browser.close", {}, timeout=10)
except EOFError: fail("the browser connection closed before the test finished")
finally:
    time.sleep(1); p.terminate()
    try: p.wait(10)
    except Exception: p.kill()
    shutil.rmtree(prof, ignore_errors=True)
print("RESULT: " + ("FAILED (%d): " % len(fails) + "; ".join(fails) if fails else "passed"))
sys.exit(1 if fails else 0)
