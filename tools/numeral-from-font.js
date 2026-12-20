'use strict';
// Bumper-number numeral from a TrueType font: reads the digit outlines (glyf table, quadratic curves) and writes them as the game's numeral
// path (y down, digit height 1, digits set side by side with the font's own spacing) into a robot's overrides file as "bumperNumeral".
//   node tools/numeral-from-font.js mods/fonts/Heebo-Bold.ttf 8033 mods/robot-overrides-8033.json "Heebo Bold"
const fs = require('fs');
const [, , FONT, DIGITS, OUT, FACE] = process.argv; if (!FONT || !DIGITS || !OUT) { console.error('usage: node tools/numeral-from-font.js <font.ttf> <digits> <overrides.json> [face name]'); process.exit(1); }
const b = fs.readFileSync(FONT), u16 = o => b.readUInt16BE(o), i16 = o => b.readInt16BE(o), u32 = o => b.readUInt32BE(o);
const tables = {}; for (let i = 0, n = u16(4); i < n; i++) { const o = 12 + i * 16; tables[b.toString('latin1', o, o + 4)] = { off: u32(o + 8), len: u32(o + 12) }; }
for (const t of ['cmap', 'glyf', 'loca', 'head', 'hmtx', 'hhea']) if (!tables[t]) throw new Error('the font has no ' + t + ' table (a TrueType-outline font is needed)');
const longLoca = i16(tables.head.off + 50) === 1, nH = u16(tables.hhea.off + 34);
const loca = g => longLoca ? u32(tables.loca.off + g * 4) : u16(tables.loca.off + g * 2) * 2;
const advance = g => u16(tables.hmtx.off + Math.min(g, nH - 1) * 4);
// cmap: a format 4 subtable
let c4 = -1; { const o = tables.cmap.off; for (let i = 0, n = u16(o + 2); i < n; i++) { const s = o + u32(o + 4 + i * 8 + 4); if (u16(s) === 4) { c4 = s; break; } } } if (c4 < 0) throw new Error('no format 4 cmap');
const glyphOf = ch => { const code = ch.charCodeAt(0), segX2 = u16(c4 + 6), end = c4 + 14, start = end + segX2 + 2, delta = start + segX2, range = delta + segX2;
  for (let i = 0; i < segX2; i += 2) if (u16(end + i) >= code) { if (u16(start + i) > code) return 0; const ro = u16(range + i); if (!ro) return (code + i16(delta + i)) & 0xffff; const g = u16(range + i + ro + (code - u16(start + i)) * 2); return g ? (g + i16(delta + i)) & 0xffff : 0; } return 0; };
const outline = g => { const o = tables.glyf.off + loca(g), nc = i16(o); if (nc < 0) throw new Error('composite glyphs are not handled'); if (loca(g + 1) === loca(g)) return { contours: [], yMin: 0, yMax: 0, xMin: 0, xMax: 0 };
  const ends = []; for (let i = 0; i < nc; i++) ends.push(u16(o + 10 + i * 2)); const np = ends[nc - 1] + 1; let p = o + 10 + nc * 2; p += 2 + u16(p);
  const flags = []; while (flags.length < np) { const f = b[p++]; flags.push(f); if (f & 8) { let r = b[p++]; while (r--) flags.push(f); } }
  const xs = [], ys = []; let v = 0; for (const f of flags) { if (f & 2) { const d = b[p++]; v += (f & 16) ? d : -d; } else if (!(f & 16)) { v += i16(p); p += 2; } xs.push(v); }
  v = 0; for (const f of flags) { if (f & 4) { const d = b[p++]; v += (f & 32) ? d : -d; } else if (!(f & 32)) { v += i16(p); p += 2; } ys.push(v); }
  const contours = []; let s = 0; for (const e of ends) { const pts = []; for (let i = s; i <= e; i++) pts.push({ x: xs[i], y: ys[i], on: !!(flags[i] & 1) }); contours.push(pts); s = e + 1; }
  return { contours, xMin: i16(o + 2), yMin: i16(o + 4), xMax: i16(o + 6), yMax: i16(o + 8) }; };
const glyphs = DIGITS.split('').map(ch => { const g = glyphOf(ch); if (!g) throw new Error('the font has no glyph for ' + ch); return { g, adv: advance(g), ...outline(g) }; });
const top = Math.max(...glyphs.map(g => g.yMax)), bot = Math.min(...glyphs.map(g => g.yMin)), H = top - bot, x0 = glyphs[0].xMin, r = v => Math.round(v * 1e4) / 1e4;
let path = '', pen = -x0;
for (const G of glyphs) { const X = x => r((pen + x) / H), Y = y => r((top - y) / H);
  for (const c of G.contours) { const n = c.length; if (!n) continue; let k0 = c.findIndex(q => q.on), first; if (k0 < 0) { first = { x: (c[0].x + c[1 % n].x) / 2, y: (c[0].y + c[1 % n].y) / 2 }; k0 = 0; } else { first = c[k0]; k0++; }
    path += 'M' + X(first.x) + ' ' + Y(first.y); let ctrl = null;
    for (let i = 0; i < (first === c[k0 - 1] ? n - 1 : n); i++) { const q = c[(k0 + i) % n]; if (q.on) { path += ctrl ? 'Q' + X(ctrl.x) + ' ' + Y(ctrl.y) + ' ' + X(q.x) + ' ' + Y(q.y) : 'L' + X(q.x) + ' ' + Y(q.y); ctrl = null; } else { if (ctrl) { const mx = (ctrl.x + q.x) / 2, my = (ctrl.y + q.y) / 2; path += 'Q' + X(ctrl.x) + ' ' + Y(ctrl.y) + ' ' + X(mx) + ' ' + Y(my); } ctrl = q; } }
    if (ctrl) path += 'Q' + X(ctrl.x) + ' ' + Y(ctrl.y) + ' ' + X(first.x) + ' ' + Y(first.y); path += 'Z'; }
  pen += G.adv; }
const last = glyphs[glyphs.length - 1], width = r((pen - last.adv + last.xMax) / H);
const o = JSON.parse(fs.readFileSync(OUT, 'utf8')); o.bumperNumeral = { face: FACE || FONT, width, embolden: 0, path }; fs.writeFileSync(OUT, JSON.stringify(o, null, 1) + '\n');
console.log('numeral for', DIGITS, 'from', FACE || FONT, '| width', width, '| path', path.length, 'chars | digit height', H, 'font units');
