'use strict';
/*
 * Team 8033 "John Dumper": Onshape glTF export ("Full Bot Assm.gltf", metres, one embedded buffer) -> model groups for the sim renderer.
 *   node tools/robot-build-8033.js "<Full Bot Assm.gltf>" [outDir=mods/preview-8033]
 * CAD frame (m): +x is the shooter side, -x the intake side, +y left, +z up, floor at z = 0.
 * Output positions are already in the GAME robot frame (m): game = (x - cx, z - floor, -(y - cy)), with (cx, cy) the centre of the four swerve wheels.
 * That is the game's own layout for 7558 (the base robot): intake toward -x, shooter toward +x, y up, left = -z.
 * Groups: body, glass_dark, glass_clear, intake (the sliding part of the 8033-400 intake assembly, exported deployed), intake_glass_dark / _clear,
 *         swerveK_steer (the MK5n turret that turns) and swerveK_wheel, K = 1..4. The CAD bumpers are left out: the game draws its own
 *         (alliance colour and the number).
 * Hardware is dropped by name; every other part is simplified by vertex clustering (one cluster map per part and colour, so faces stay joined).
 * Output: robot-8033.json (groups, swerve centres and axles, boxes) + robot-8033.bin (positions f32, colours u8, material codes u8, indices u32).
 */
const fs = require('fs'), path = require('path');
const IN = process.argv[2], OUT = process.argv[3] || path.join(__dirname, '..', 'mods', 'preview-8033');
if (!IN) { console.error('usage: node tools/robot-build-8033.js "<Full Bot Assm.gltf>" [outDir]'); process.exit(1); }
const TEAM_PURPLE = [0x37 / 255, 0x1b / 255, 0x7a / 255], TEAM_BLACK = [0x27 / 255, 0x27 / 255, 0x27 / 255];
const BLACK_PARTS = /^(Drum|Hood Roller)$/;   // parts the CAD shows as bare aluminium that are black on the robot: the 3 in shooter drum and the two 2 in hood rollers facing it
const DETAIL = +(process.env.DETAIL || 1), SHADE = +(process.env.SHADE || 0.88);   // SHADE: how much of their brightness the grey parts keep   // > 1 = coarser (fewer triangles)
fs.mkdirSync(OUT, { recursive: true });
const t0 = Date.now();

// ---- read the glTF ----
const g = JSON.parse(fs.readFileSync(IN, 'utf8'));
const uri = g.buffers[0].uri, buf = Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64'); g.buffers[0].uri = null;
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const acc = i => { const a = g.accessors[i], bv = g.bufferViews[a.bufferView], off = (bv.byteOffset || 0) + (a.byteOffset || 0), n = a.count * NC[a.type];
  if (a.componentType === 5126) return new Float32Array(ab.slice(off, off + n * 4)); if (a.componentType === 5125) return new Uint32Array(ab.slice(off, off + n * 4));
  if (a.componentType === 5123) return new Uint16Array(ab.slice(off, off + n * 2)); if (a.componentType === 5121) return new Uint8Array(ab.slice(off, off + n)); throw new Error('component type ' + a.componentType); };
const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const occ = [];
(function walk(i, M, p) { const n = g.nodes[i]; if (n.translation || n.rotation || n.scale) throw new Error('TRS nodes are not handled (Onshape writes matrices)'); const W = n.matrix ? mul(M, n.matrix) : M, q = p.concat([n.name || '']); if (n.mesh !== undefined) occ.push({ path: q, mesh: n.mesh, M: W }); for (const c of n.children || []) walk(c, W, q); })(g.scenes[g.scene || 0].nodes[0], I, []);
const clean = s => String(s).replace(/^occurrence of /, '').replace(/\s*<\d+>$/, '').trim();

// ---- what each part is ----
const HARDWARE = /^Origin Cube$|BHCS|SHCS|FHCS|screw|Locknut|Washer|Rivet|HeatSet|Shaft End|Bearing|Retention Plate|Spacer|Shaft Collar|Encoder|Tube Plug|Tube Connecting Nut|Nut Strip|Zinc-V|With Insert|^Insert/i;
const BUMPER = /^(Board [12]|Foam [A-D]|Citrus Mount|Outer Bracket|Inner Bracket|Connector Spacer)$/;
const RUBBER = /Flex Wheel|Molded Wheel|Belt|Foam|Tread|Grip/i;
const matCodeOf = (name, c) => { if (RUBBER.test(name)) return 7; const mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]), sat = mx - mn; if (sat > 0.12) return 0; if (mx >= 0.6) return 1; if (mx >= 0.4) return 2; return 3; };

// ---- gather: world-space triangles of each occurrence, split by material ----
const box6 = () => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], grow = (b, x, y, z) => { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (z < b[2]) b[2] = z; if (x > b[3]) b[3] = x; if (y > b[4]) b[4] = y; if (z > b[5]) b[5] = z; };
const meshCache = new Map();
const meshPrims = mi => { let m = meshCache.get(mi); if (m) return m; m = g.meshes[mi].primitives.map(p => ({ pos: acc(p.attributes.POSITION), idx: acc(p.indices), material: p.material })); meshCache.set(mi, m); return m; };
const stats = { hw: 0, bumper: 0, parts: 0, src: 0, out: 0 }, dropped = {}, bumperBox = box6(), frameBox = box6(), intakeBox = box6();
const parts = [];
for (const o of occ) {
  const name = clean(o.path[o.path.length - 2] || ''), top = clean(o.path[1] || ''), sub = o.path.length > 4 ? o.path[2] : '';
  const prims = meshPrims(o.mesh), M = o.M, b = box6(), byMat = new Map(); let tris = 0;
  for (const pr of prims) { const p = pr.pos, w = new Float32Array(p.length); for (let i = 0; i < p.length; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2], X = M[0] * x + M[4] * y + M[8] * z + M[12], Y = M[1] * x + M[5] * y + M[9] * z + M[13], Z = M[2] * x + M[6] * y + M[10] * z + M[14]; w[i] = X; w[i + 1] = Y; w[i + 2] = Z; grow(b, X, Y, Z); }
    tris += pr.idx.length / 3; let e = byMat.get(pr.material); if (!e) byMat.set(pr.material, e = []); e.push({ w, idx: pr.idx }); }
  stats.src += tris;
  if (HARDWARE.test(name) || HARDWARE.test(clean(sub))) { stats.hw++; dropped[name] = (dropped[name] || 0) + 1; continue; }
  if (top === '8033-100-2026O' && BUMPER.test(name)) { stats.bumper++; grow(bumperBox, b[0], b[1], b[2]); grow(bumperBox, b[3], b[4], b[5]); continue; }
  if (/^Tube 2"x1"/.test(name)) { grow(frameBox, b[0], b[1], b[2]); grow(frameBox, b[3], b[4], b[5]); }
  const sw = /^SDS MK5n <(\d)>$/.exec(sub);
  // the intake assembly holds both the sliding intake (it reaches past the frame, x < -0.35 m, in the exported deployed pose) and parts fixed to the chassis (the side walls, the drive motor and gears)
  let group = top === '8033-400-2026O Intake' && b[0] < -0.35 ? 'intake' : 'body';
  if (sw) group = name === 'SDS MK5 Molded Wheel' ? 'swerve' + sw[1] + '_wheel' : name === 'SDS MK5 Turret Assembly' ? 'swerve' + sw[1] + '_steer' : 'body';
  if (group === 'intake') { grow(intakeBox, b[0], b[1], b[2]); grow(intakeBox, b[3], b[4], b[5]); }
  parts.push({ name, top, group, box: b, byMat, tris });
}

// ---- the game frame ----
const wheels = parts.filter(p => /_wheel$/.test(p.group)); if (wheels.length !== 4) throw new Error('expected 4 swerve wheels, found ' + wheels.length);
const wc = wheels.map(p => [(p.box[0] + p.box[3]) / 2, (p.box[1] + p.box[4]) / 2, (p.box[2] + p.box[5]) / 2]);
const cx = wc.reduce((s, c) => s + c[0], 0) / 4, cy = wc.reduce((s, c) => s + c[1], 0) / 4, floor = Math.min(...wheels.map(p => p.box[2]));
const toGame = (x, y, z) => [x - cx, z - floor, -(y - cy)];
const r4 = v => Math.round(v * 1e4) / 1e4, gbox = b => { const a = toGame(b[0], b[1], b[2]), c = toGame(b[3], b[4], b[5]); return [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.min(a[2], c[2]), Math.max(a[0], c[0]), Math.max(a[1], c[1]), Math.max(a[2], c[2])].map(r4); };

// LIST=1: print every kept part (name, assembly, group, box in the game frame, size, colours) and stop; used to pick parts for RECOLOUR
if (process.env.LIST) { for (const p of parts) { const b = gbox(p.box), cols = [...p.byMat.keys()].map(mi => { const mt = mi != null ? g.materials[mi] : null, c = (mt && mt.pbrMetallicRoughness && mt.pbrMetallicRoughness.baseColorFactor) || [0.6, 0.6, 0.6, 1]; return '#' + c.slice(0, 3).map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('') + (c[3] < 0.95 ? 'a' : ''); }).join(',');
  console.log([p.name, p.top, p.group, b.join(' '), [b[3] - b[0], b[4] - b[1], b[5] - b[2]].map(v => (v / 0.0254).toFixed(2)).join('x') + 'in', cols, p.tris].join(' | ')); } process.exit(0); }

// ---- simplify and pack ----
const groups = new Map();
const grp = name => { let G = groups.get(name); if (!G) groups.set(name, G = { name, pos: [], col: [], mat: [], idx: [], nv: 0, box: box6(), parts: 0 }); return G; };
for (const p of parts) {
  const d = [p.box[3] - p.box[0], p.box[4] - p.box[1], p.box[5] - p.box[2]], size = Math.max(...d), thin = Math.max(1e-4, Math.min(...d));
  // cell: a fraction of the part's size, never so coarse that a thin plate collapses; small simple parts are kept as they are
  let cell = Math.min(0.004, Math.max(0.0007, size / 80)) * DETAIL; cell = Math.min(cell, Math.max(0.0005, thin * 0.6)); if (p.tris <= 400) cell = 2e-5;
  for (const [mi, list] of p.byMat) {
    const mt = mi != null ? g.materials[mi] : null, c = (mt && mt.pbrMetallicRoughness && mt.pbrMetallicRoughness.baseColorFactor) || [0.6, 0.6, 0.6, 1], blend = mt && mt.alphaMode === 'BLEND' && c[3] < 0.95;
    const dark = Math.max(c[0], c[1], c[2]) < 0.45, base = /^swerve/.test(p.group) ? p.group : p.group === 'intake' ? (blend ? 'intake_glass_' + (dark ? 'dark' : 'clear') : 'intake') : (blend ? 'glass_' + (dark ? 'dark' : 'clear') : 'body');
    // team colours (given by the team): every purple part is #371b7a, every black part is #272727 (and is not shaded further)
    const cmx = Math.max(c[0], c[1], c[2]), cmn = Math.min(c[0], c[1], c[2]), isPurple = c[2] > c[1] * 1.4 && c[0] > c[1] * 1.2, isBlack = BLACK_PARTS.test(p.name) || (cmx - cmn < 0.06 && cmx <= 0x42 / 255);
    const cc = isPurple ? TEAM_PURPLE : isBlack ? TEAM_BLACK : c, shade = !isPurple && !isBlack && cmx - cmn < 0.12 ? SHADE : 1;
    const G = grp(base), col = cc.slice(0, 3).map(v => { v = Math.max(0, Math.min(1, v)); return Math.round((v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)) * shade * 255); })   /* Onshape colours are sRGB; the renderer's vertex colours are linear */, code = matCodeOf(p.name, cc);
    const map = new Map(), sums = []; let nv = 0; const tri = [];
    for (const pr of list) { const w = pr.w, id = new Int32Array(w.length / 3);
      for (let i = 0; i < w.length; i += 3) { const key = Math.floor(w[i] / cell) + ',' + Math.floor(w[i + 1] / cell) + ',' + Math.floor(w[i + 2] / cell); let v = map.get(key); if (v === undefined) { v = nv++; map.set(key, v); sums.push(0, 0, 0, 0); } sums[v * 4] += w[i]; sums[v * 4 + 1] += w[i + 1]; sums[v * 4 + 2] += w[i + 2]; sums[v * 4 + 3]++; id[i / 3] = v; }
      for (let i = 0; i < pr.idx.length; i += 3) { const a = id[pr.idx[i]], b = id[pr.idx[i + 1]], d2 = id[pr.idx[i + 2]]; if (a !== b && b !== d2 && a !== d2) tri.push(a, b, d2); } }
    // drop vertices no triangle uses, and repeated triangles
    const used = new Int32Array(nv).fill(-1), seen = new Set(); let kept = 0; const base0 = G.nv;
    for (let i = 0; i < tri.length; i += 3) { const s = [tri[i], tri[i + 1], tri[i + 2]].sort((x, y) => x - y).join(','); if (seen.has(s)) continue; seen.add(s);
      for (let k = 0; k < 3; k++) { const v = tri[i + k]; if (used[v] < 0) { used[v] = kept++; const n = sums[v * 4 + 3], q = toGame(sums[v * 4] / n, sums[v * 4 + 1] / n, sums[v * 4 + 2] / n); G.pos.push(q[0], q[1], q[2]); G.col.push(col[0], col[1], col[2]); G.mat.push(code); grow(G.box, q[0], q[1], q[2]); } G.idx.push(base0 + used[v]); } stats.out++; }
    G.nv += kept;
  }
  grp(p.group).parts++; stats.parts++;
}

// ---- swerve modules: wheel centre and axle direction (the horizontal direction in which the wheel is thinnest) ----
const swerve = {};
for (let k = 1; k <= 4; k++) { const G = groups.get('swerve' + k + '_wheel'); if (!G) continue; const P = G.pos, c = [(G.box[0] + G.box[3]) / 2, (G.box[1] + G.box[4]) / 2, (G.box[2] + G.box[5]) / 2]; let best = null;
  for (let a = 0; a < 180; a += 0.5) { const ux = Math.cos(a * Math.PI / 180), uz = Math.sin(a * Math.PI / 180); let lo = 1e9, hi = -1e9; for (let i = 0; i < P.length; i += 3) { const s = P[i] * ux + P[i + 2] * uz; if (s < lo) lo = s; if (s > hi) hi = s; } if (!best || hi - lo < best.w) best = { w: hi - lo, a, ux, uz }; }
  swerve[k] = { c: c.map(r4), axle: [r4(best.ux), 0, r4(best.uz)], radius: r4((G.box[4] - G.box[1]) / 2), width: r4(best.w) }; }

// ---- write ----
const order = ['body', 'glass_dark', 'glass_clear', 'intake', 'intake_glass_dark', 'intake_glass_clear'].concat([1, 2, 3, 4].flatMap(k => ['swerve' + k + '_steer', 'swerve' + k + '_wheel']));
const list = order.map(n => groups.get(n)).filter(Boolean); let size = 0; for (const G of list) size += G.nv * 12 + G.nv * 3 + G.nv; size += (4 - size % 4) % 4; const idxAt = size; for (const G of list) size += G.idx.length * 4;
const bin = Buffer.alloc(size); let o1 = 0; const meta = [];
for (const G of list) { const e = { name: G.name, vertices: G.nv, triangles: G.idx.length / 3, parts: G.parts, box: G.box.map(r4) }; e.pos = o1; for (const v of G.pos) { bin.writeFloatLE(v, o1); o1 += 4; } meta.push(e); }
for (let k = 0; k < list.length; k++) { meta[k].col = o1; for (const v of list[k].col) bin[o1++] = v; }
for (let k = 0; k < list.length; k++) { meta[k].mat = o1; for (const v of list[k].mat) bin[o1++] = v; }
o1 = idxAt; for (let k = 0; k < list.length; k++) { meta[k].idx = o1; for (const v of list[k].idx) { bin.writeUInt32LE(v, o1); o1 += 4; } }
const out = { team: 8033, units: 'm', frame: 'game robot frame: intake toward -x, shooter toward +x, y up (floor y = 0), left = -z; game = (x - cx, z - floor, -(y - cy)) from the CAD',
  cad: { cx: r4(cx), cy: r4(cy), floor: r4(floor) }, swerve, boxes: { bumper: gbox(bumperBox), frame: gbox(frameBox), intake: gbox(intakeBox) }, groups: meta };
fs.writeFileSync(path.join(OUT, 'robot-8033.bin'), bin); fs.writeFileSync(path.join(OUT, 'robot-8033.json'), JSON.stringify(out));
console.log(`built in ${((Date.now() - t0) / 1000).toFixed(0)} s: ${stats.parts} parts kept, ${stats.hw} hardware and ${stats.bumper} bumper parts dropped, ${(stats.src / 1e6).toFixed(2)} M source triangles -> ${(stats.out / 1e3).toFixed(0)} k, ${(bin.length / 1e6).toFixed(1)} MB`);
for (const e of meta) console.log('  ' + e.name.padEnd(20), String(e.triangles).padStart(8), 'tris', String(e.parts).padStart(4), 'parts  box', e.box.join(', '));
console.log('centre (CAD m):', r4(cx), r4(cy), 'floor', r4(floor), '\nswerve:', JSON.stringify(swerve), '\nboxes (game m):', JSON.stringify(out.boxes));
console.log('dropped hardware:', Object.entries(dropped).sort((a, b) => b[1] - a[1]).map(([k, n]) => k.slice(0, 34) + ' x' + n).join(' | '));
