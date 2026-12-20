/* Injected into the game's robot-builder module by tools/mod-build.js, after mods/nix-render.js (it uses __nixStdClass and __nixModsSet from there). `t` is the game's three.js namespace.
 * __dumpPost(result, spec, alliance) is called (from __nixPost) for team 8033 John Dumper. It hides the game's own (7558) meshes except the bumpers
 * and the hopper net (the bumper cloth and number come from the spec), adds 8033's CAD model, and animates it from the game's joints every frame:
 *   - intake + extending hopper walls <- the game's "slide" joint (prismatic): the CAD is exported deployed, so the group moves by (slide - full travel) along the joint axis
 *   - swerve modules                  <- "swerve_XX_steer" yaw and "swerve_XX_wheel" spin
 * The model (tools/robot-build-8033.js) is already in the game's robot frame, in metres.
 */
var __dumpP = null, __dumpGeo = {};
function __dumpLoad() { if (!__dumpP) __dumpP = Promise.all([fetch('/__nix/robot-8033.json').then(function (r) { if (!r.ok) throw new Error('robot-8033.json ' + r.status); return r.json(); }), fetch('/__nix/robot-8033.bin').then(function (r) { if (!r.ok) throw new Error('robot-8033.bin ' + r.status); return r.arrayBuffer(); })]).then(function (a) { return { m: a[0], b: a[1] }; }); __dumpP.catch(function () { __dumpP = null; }); return __dumpP; }
function __dumpPost(R, c, H) {
  try {
    var G = new t.C9(); G.name = 'nix-model'; R.parts[0].add(G);
    var idx = function (n) { for (var i = 0; i < c.parts.length; i++) if (c.parts[i].name === n) return i; return -1; };
    var under = function (o, a) { while (o) { if (o === a) return true; o = o.parent; } return false; };
    // keep the game's bumpers: the "bumpers" part, and any group on the chassis that is not one of the robot's parts (the cloth and the numbers)
    var keep = []; var bi = idx('bumpers'); if (bi >= 0) keep.push(R.parts[bi]); var ni = idx('net'); if (ni >= 0) keep.push(R.parts[ni]);
    R.parts[0].children.forEach(function (ch) { if (ch !== G && R.parts.indexOf(ch) < 0 && /bumper/i.test(ch.name || '')) keep.push(ch); });
    var hideBase = function () { R.root.traverse(function (o) { if (!o.isMesh && !o.isLine && !o.isPoints) return; if (under(o, G)) return; if (o.name === 'hopper netting') { o.visible = true; return; } for (var i = 0; i < keep.length; i++) if (under(o, keep[i])) return; o.visible = false; }); };
    var spinAngle = function (i) { var q = R.parts[i].quaternion, j = c.joints && c.joints[i] && c.joints[i].joint, ax = (j && j.axis) || [0, 0, 1], s = q.w < 0 ? -1 : 1; return 2 * Math.atan2(s * (q.x * ax[0] + q.y * ax[1] + q.z * ax[2]), s * q.w); };
    globalThis.__nixActive = true;
    __dumpLoad().then(function (d) {
      var M = d.m, B = d.b, byName = {}; M.groups.forEach(function (g) { byName[g.name] = g; });
      var Std = __nixStdClass(); if (!Std) { __nixModsSet('8033', 'failed: MeshStandardMaterial not found'); return; }
      hideBase(); __nixModsSet('8033', 'ok');
      var mainMat = new Std({ vertexColors: true, roughness: 0.55, metalness: 0.2, flatShading: true, side: 2 });
      mainMat.onBeforeCompile = function (sh) {
        sh.uniforms.uNoEnv = { value: 0 }; mainMat.userData.uni = sh.uniforms;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float matc;\nvarying float vMat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = matc;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMat;\nuniform float uNoEnv;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n float mc = floor(vMat+0.5);\n if(mc==1.){metalnessFactor=0.85;roughnessFactor=0.38;} else if(mc==2.){metalnessFactor=0.7;roughnessFactor=0.42;} else if(mc==3.){metalnessFactor=0.0;roughnessFactor=0.8;} else if(mc==7.){metalnessFactor=0.0;roughnessFactor=0.92;} else {metalnessFactor=0.2;roughnessFactor=0.55;}\n metalnessFactor = mix(metalnessFactor, min(metalnessFactor, 0.2), uNoEnv);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.22 * uNoEnv;');
      };
      var glassMat = function (dark) { return new Std({ color: dark ? 0x15181d : 0xd6ecf6, transparent: true, opacity: dark ? 0.42 : 0.16, roughness: 0.12, metalness: 0, depthWrite: false, side: 2, polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 }); };
      var mesh = function (g) {
        var geo = __dumpGeo[g.name];                                                   // built once, shared by every robot build
        if (!geo) { geo = new t.ld(); geo.setAttribute('position', new t.f5(new Float32Array(B, g.pos, g.vertices * 3), 3)); var glass0 = /glass/.test(g.name);
          if (!glass0) { geo.setAttribute('color', new t.f5(new Uint8Array(B, g.col, g.vertices * 3), 3, true)); geo.setAttribute('matc', new t.f5(new Uint8Array(B, g.mat, g.vertices), 1)); }
          geo.setIndex(new t.f5(new Uint32Array(B, g.idx, g.triangles * 3), 1)); if (glass0) geo.computeVertexNormals(); __dumpGeo[g.name] = geo; }
        var glass = /glass/.test(g.name), m = new t.kE(geo, glass ? glassMat(/dark/.test(g.name)) : mainMat); if (glass) m.renderOrder = 2; else { m.castShadow = true; m.receiveShadow = true; } m.frustumCulled = false; return m;
      };
      var body = mesh(byName.body); G.add(body); ['glass_dark', 'glass_clear'].forEach(function (n) { if (byName[n]) G.add(mesh(byName[n])); });
      var intake = new t.C9(); G.add(intake); ['intake', 'intake_glass_dark', 'intake_glass_clear'].forEach(function (n) { if (byName[n]) intake.add(mesh(byName[n])); });
      // hopper net for views where the game draws none (the robot picker): diamond netting as thin flat strands, over the fixed hopper and over the sliding intake.
      // In a match the game's own "hopper netting" mesh is used instead (it bulges with the fuel), and these are hidden.
      var netMat = new Std({ color: 0x2c2c33, roughness: 0.9, metalness: 0, side: 2 });
      var netMesh = function (x0, x1, z0, z1, y) {
        var d = 0.0381 * Math.SQRT2, w = 0.0022, P = [], h = w * Math.SQRT1_2;
        var strand = function (xa, za, xb, zb, px, pz) { P.push(xa - px, y, za - pz, xa + px, y, za + pz, xb + px, y, zb + pz, xa - px, y, za - pz, xb + px, y, zb + pz, xb - px, y, zb - pz); };
        for (var k = Math.ceil((x0 - z1) / d); k * d <= x1 - z0; k++) { var c1 = k * d, a = Math.max(x0, z0 + c1), b = Math.min(x1, z1 + c1); if (b - a > 1e-4) strand(a, a - c1, b, b - c1, h, -h); }
        for (var k2 = Math.ceil((x0 + z0) / d); k2 * d <= x1 + z1; k2++) { var c2 = k2 * d, a2 = Math.max(x0, c2 - z1), b2 = Math.min(x1, c2 - z0); if (b2 - a2 > 1e-4) strand(a2, c2 - a2, b2, c2 - b2, h, h); }
        [[x0, z0, x1, z0, 0, w], [x0, z1, x1, z1, 0, w], [x0, z0, x0, z1, w, 0], [x1, z0, x1, z1, w, 0]].forEach(function (e) { strand(e[0], e[1], e[2], e[3], e[4], e[5]); });
        var geo = new t.ld(); geo.setAttribute('position', new t.f5(new Float32Array(P), 3)); geo.computeVertexNormals();
        var m = new t.kE(geo, netMat); m.name = 'nix-net'; m.frustumCulled = false; return m;
      };
      var ownNets = [netMesh(-0.335, 0.0, -0.335, 0.335, 0.531), netMesh(-0.65, -0.335, -0.335, 0.335, 0.516)]; G.add(ownNets[0]); intake.add(ownNets[1]);
      // swerve modules: each CAD module is matched to the game's nearest swerve joint pair; the steer group turns about the vertical axis through the wheel centre, the wheel spins about its own axle
      var swerves = [], usedCorner = {}, corners = ['FL', 'FR', 'BL', 'BR'], swm = M.swerve || {};
      Object.keys(swm).forEach(function (k) {
        var m = swm[k], gs = byName['swerve' + k + '_steer'], gw = byName['swerve' + k + '_wheel']; if (!gs || !gw) return;
        var cen = new t.cE(m.c[0], m.c[1], m.c[2]), axG = new t.cE(m.axle[0], m.axle[1], m.axle[2]).normalize(), best = null;
        corners.forEach(function (co) { if (usedCorner[co]) return; var si = idx('swerve_' + co + '_steer'), wi = idx('swerve_' + co + '_wheel'); if (si < 0 || wi < 0) return; var pp = R.parts[si].position, dd = Math.hypot(pp.x - cen.x, pp.z - cen.z); if (!best || dd < best.d) best = { co: co, si: si, wi: wi, d: dd }; });
        if (!best) return; usedCorner[best.co] = 1;
        var S = new t.C9(); S.position.copy(cen); G.add(S);
        var sm = mesh(gs); sm.position.copy(cen).multiplyScalar(-1); S.add(sm);
        var Wg = new t.C9(); S.add(Wg); var wm = mesh(gw); wm.position.copy(cen).multiplyScalar(-1); Wg.add(wm);
        var align = Math.atan2(-axG.x, axG.z); if (align > Math.PI / 2) align -= Math.PI; else if (align < -Math.PI / 2) align += Math.PI;     // turn the CAD module so its axle lies along the robot's lateral axis at zero steer
        var jx = c.joints && c.joints[best.wi] && c.joints[best.wi].joint, ga = (jx && jx.axis) || [0, 0, 1];
        var ca = Math.cos(align), sa = Math.sin(align), rx = axG.x * ca + axG.z * sa, rz = -axG.x * sa + axG.z * ca, sgn = (rx * ga[0] + axG.y * ga[1] + rz * ga[2]) < 0 ? -1 : 1;
        swerves.push({ S: S, Wg: Wg, ax: axG.clone().multiplyScalar(sgn), align: align, si: best.si, wi: best.wi, last: null, acc: 0 });
      });
      var sl = idx('slide'), sj = sl >= 0 && c.joints[sl] && c.joints[sl].joint, tPrev = 0, tHide = 0;
      var wrap = function (v) { while (v > Math.PI) v -= 2 * Math.PI; while (v < -Math.PI) v += 2 * Math.PI; return v; };
      globalThis.__dumpStatus = { swerves: swerves.length, matched: swerves.map(function (w) { return c.parts[w.si].name; }), groups: M.groups.length, kept: keep.length };
      body.onBeforeRender = function (renderer, scene) {
        if (mainMat.userData.uni) mainMat.userData.uni.uNoEnv.value = (scene && scene.environment) ? 0 : 1;
        var now = performance.now(); if (now - tPrev < 4) return; tPrev = now;
        if (now - tHide > 1000) { tHide = now; hideBase(); try { var nm = R.root.getObjectByName('hopper netting'); ownNets[0].visible = ownNets[1].visible = !nm; if (nm) { nm.geometry.computeBoundingBox(); var nb = nm.geometry.boundingBox; globalThis.__dumpStatus.net = { vis: nm.visible, lo: [+nb.min.x.toFixed(3), +nb.min.y.toFixed(3), +nb.min.z.toFixed(3)], hi: [+nb.max.x.toFixed(3), +nb.max.y.toFixed(3), +nb.max.z.toFixed(3)], col: nm.material.color.getHexString(), order: nm.renderOrder }; } else globalThis.__dumpStatus.net = 'none'; } catch (x) { } }                                    // the game can add meshes after the build (skins, nets): keep them hidden
        if (sj) { var p = R.parts[sl].position, og = sj.origin, ax = sj.axis, q = (p.x - og[0]) * ax[0] + (p.y - og[1]) * ax[1] + (p.z - og[2]) * ax[2], dq = Math.max(sj.range[0], Math.min(sj.range[1], q)) - sj.range[1]; intake.position.set(ax[0] * dq, ax[1] * dq, ax[2] * dq); globalThis.__dumpStatus.slide = +q.toFixed(3); }
        swerves.forEach(function (w) {
          var qq = R.parts[w.si].quaternion, sg = qq.w < 0 ? -1 : 1; w.S.rotation.y = w.align + 2 * Math.atan2(sg * qq.y, sg * qq.w);
          var a3 = spinAngle(w.wi); if (w.last !== null) w.acc += wrap(a3 - w.last); w.last = a3; w.Wg.quaternion.setFromAxisAngle(w.ax, w.acc);
        });
      };
    }).catch(function (e) { __nixModsSet('8033', 'failed: ' + String(e && e.message || e)); try { console.warn('[nix] 8033 model failed', e); } catch (x) { } });
  } catch (e) { try { console.warn('[nix] 8033 model setup failed', e); } catch (x) { } }
  return R;
}
