'use strict';
// Bumper-number numeral traced from a picture of the team's own digits (dark digits on a light background, 32-bit BMP: `sips -s format bmp in.png --out ref.bmp`).
// Each digit's outline is found with marching squares on the brightness (sub-pixel, so anti-aliased edges trace smoothly), simplified, and written
// as the game's numeral path (y down, digit height 1) into a robot's overrides file as "bumperNumeral".
//   node tools/numeral-from-image.js mods/fonts/8033-bumper-reference.bmp mods/robot-overrides-8033.json "23-182:8 206-365:0 388-531:3 +162:3"
// The last argument lists the digits left to right as "x0-x1:digit" (pixel columns in the picture); "+dx:digit" repeats the previous digit dx pixels to the right.
const fs = require('fs'); const [, , IMG, OUT, SPEC] = process.argv; if (!IMG || !OUT || !SPEC) { console.error('usage: node tools/numeral-from-image.js <ref.bmp> <overrides.json> "<x0-x1:d ...>"'); process.exit(1); }
const b = fs.readFileSync(IMG), off = b.readUInt32LE(10), w = b.readInt32LE(18), h0 = b.readInt32LE(22), bpp = b.readUInt16LE(28) / 8, h = Math.abs(h0), row = Math.floor((bpp * 8 * w + 31) / 32) * 4;
if (bpp < 3) throw new Error('a 24- or 32-bit BMP is needed');
const lum = (x, y) => { if (x < 0 || y < 0 || x >= w || y >= h) return 255; const o = off + (h0 > 0 ? h - 1 - y : y) * row + x * bpp; return 0.114 * b[o] + 0.587 * b[o + 1] + 0.299 * b[o + 2]; };
const ISO = 140, EPS = 0.3;
function trace(x0, x1) {
  // field sampled at pixel centres; cells between them. v > 0 = ink
  const F = (x, y) => (x < x0 || x > x1) ? -1 : ISO - lum(x, y), segs = new Map();
  const P = (xa, ya, va, xb, yb, vb) => { const t = va / (va - vb); return [xa + (xb - xa) * t, ya + (yb - ya) * t]; };
  for (let y = -1; y < h; y++) for (let x = x0 - 1; x <= x1; x++) {
    const a = F(x, y), bq = F(x + 1, y), c = F(x + 1, y + 1), d = F(x, y + 1), code = (a > 0 ? 8 : 0) | (bq > 0 ? 4 : 0) | (c > 0 ? 2 : 0) | (d > 0 ? 1 : 0); if (code === 0 || code === 15) continue;
    const T = () => P(x, y, a, x + 1, y, bq), Rr = () => P(x + 1, y, bq, x + 1, y + 1, c), Bm = () => P(x, y + 1, d, x + 1, y + 1, c), L = () => P(x, y, a, x, y + 1, d);
    const key = (e) => e + ':' + (e === 'T' ? x + ',' + y : e === 'B' ? x + ',' + (y + 1) : e === 'L' ? x + ',' + y : (x + 1) + ',' + y), kk = { T: () => 'h' + x + ',' + y, B: () => 'h' + x + ',' + (y + 1), L: () => 'v' + x + ',' + y, R: () => 'v' + (x + 1) + ',' + y };
    const pt = { T, R: Rr, B: Bm, L }, add = (e1, e2) => segs.set(kk[e1](), { to: kk[e2](), p: pt[e1](), q: pt[e2]() });
    // segments run with the ink on their left (screen coordinates, y down)
    switch (code) { case 1: add('B', 'L'); break; case 2: add('R', 'B'); break; case 3: add('R', 'L'); break; case 4: add('T', 'R'); break; case 5: add('T', 'L'); add('B', 'R'); break; case 6: add('T', 'B'); break; case 7: add('T', 'L'); break;
      case 8: add('L', 'T'); break; case 9: add('B', 'T'); break; case 10: add('L', 'B'); add('R', 'T'); break; case 11: add('R', 'T'); break; case 12: add('L', 'R'); break; case 13: add('B', 'R'); break; case 14: add('L', 'B'); break; }
  }
  const loops = []; while (segs.size) { let [k, s] = segs.entries().next().value; const start = k, pts = []; for (;;) { pts.push(s.p); segs.delete(k); k = s.to; s = segs.get(k); if (!s) break; } if (k === start && pts.length > 8) loops.push(pts); }
  return loops.map(simplify);
}
function simplify(pts) {   // Douglas-Peucker on a closed loop: split at the two points farthest apart
  const n = pts.length; let ia = 0, ib = 0, best = -1; for (let i = 0; i < n; i += 1) { const dx = pts[i][0] - pts[0][0], dy = pts[i][1] - pts[0][1], dd = dx * dx + dy * dy; if (dd > best) { best = dd; ib = i; } }
  const dp = (a) => { const keep = new Uint8Array(a.length); keep[0] = keep[a.length - 1] = 1; const st = [[0, a.length - 1]]; while (st.length) { const [i, j] = st.pop(); let m = -1, md = EPS; const ax = a[i][0], ay = a[i][1], bx = a[j][0] - ax, by = a[j][1] - ay, L = Math.hypot(bx, by) || 1e-9; for (let k = i + 1; k < j; k++) { const dist = Math.abs((a[k][0] - ax) * by - (a[k][1] - ay) * bx) / L; if (dist > md) { md = dist; m = k; } } if (m > 0) { keep[m] = 1; st.push([i, m], [m, j]); } } return a.filter((_, k) => keep[k]); };
  const A = dp(pts.slice(ia, ib + 1)), B = dp(pts.slice(ib).concat([pts[0]])); return A.concat(B.slice(1, -1));
}
const items = []; let prev = null, prevX = 0;
for (const tok of SPEC.trim().split(/\s+/)) { let m; if (m = /^(\d+)-(\d+):(\d)$/.exec(tok)) { prev = trace(+m[1], +m[2]); prevX = 0; items.push({ loops: prev, dx: 0 }); } else if (m = /^\+(\d+):(\d)$/.exec(tok)) { prevX += +m[1]; items.push({ loops: prev, dx: prevX }); } else throw new Error('bad digit spec: ' + tok); }
let top = 1e9, bot = -1e9, left = 1e9, right = -1e9; for (const it of items) for (const l of it.loops) for (const p of l) { top = Math.min(top, p[1]); bot = Math.max(bot, p[1]); left = Math.min(left, p[0] + it.dx); right = Math.max(right, p[0] + it.dx); }
const H = bot - top, r = v => Math.round(v * 1e4) / 1e4; let path = '', np = 0;
for (const it of items) for (const l of it.loops) { path += l.map((p, i) => (i ? 'L' : 'M') + r((p[0] + it.dx - left) / H) + ' ' + r((p[1] - top) / H)).join('') + 'Z'; np += l.length; }
const o = JSON.parse(fs.readFileSync(OUT, 'utf8')); o.bumperNumeral = { face: "traced from the team's own bumper digits (mods/fonts/8033-bumper-reference.bmp)", width: r((right - left) / H), embolden: 0, path }; fs.writeFileSync(OUT, JSON.stringify(o, null, 1) + '\n');
console.log('digits', items.length, '| loops', items.map(i => i.loops.length).join(','), '| points', np, '| height', H.toFixed(1), 'px | width', r((right - left) / H), '| path', path.length, 'chars');
// a quick picture of the result for checking
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-0.1 -0.1 ' + ((right - left) / H + 0.2) + ' 1.2" width="900"><rect x="-1" y="-1" width="9" height="9" fill="#1d4ed8"/><path fill="#fff" fill-rule="nonzero" d="' + path + '"/></svg>'; fs.writeFileSync(OUT.replace(/\.json$/, '-numeral.svg'), svg);
