'use strict';
/*
 * Team 8033 Highlander Robotics, "John Dumper": 7558's spec (a short dumper of the same layout) with 8033's identity and numbers
 * (mods/robot-overrides-8033.json), drawn from its CAD by mods/dumper-render.js.
 * Used two ways:
 *   - tools/mod-build.js (a full rebuild from the game's files) takes the pieces below and patches them in with the other robots;
 *   - tools/build-diff-extension.js with RULES_FROM=<patches.json> calls addToRules(): it adds 8033 to rules that are already
 *     published for the other robots, so no copy of the game's files is needed.
 */
const fs = require('fs'), path = require('path');
const spec8033 = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'mods', 'robot-overrides-8033.json'), 'utf8'));
// bumper number: the team's own face (mods/robot-overrides-8033.json "bumperNumeral", written by tools/numeral-from-font.js from Heebo); without it, block digits built from rectangles
if (spec8033.bumperNumeral) { spec8033.numeral = spec8033.bumperNumeral; delete spec8033.bumperNumeral; } else { const SEG = { t: [0, 0, .62, .17], tl: [0, 0, .17, .585], tr: [.45, 0, .62, .585], m: [0, .415, .62, .585], bl: [0, .415, .17, 1], br: [.45, .415, .62, 1], b: [0, .83, .62, 1] };
  const DIG = { 0: 't tl tr bl br b', 1: 'tr br', 2: 't tr m bl b', 3: 't tr m br b', 4: 'tl tr m br', 5: 't tl m br b', 6: 't tl m bl br b', 7: 't tr br', 8: 't tl tr m bl br b', 9: 't tl tr m br b' };
  const r4 = v => Math.round(v * 1e4) / 1e4, str = String(spec8033.number); let p = '';
  str.split('').forEach((d, k) => { const X = k * .74; for (const s of DIG[d].split(' ')) { const [x0, y0, x1, y1] = SEG[s]; p += 'M' + r4(X + x0) + ' ' + y0 + 'H' + r4(X + x1) + 'V' + y1 + 'H' + r4(X + x0) + 'Z'; } });
  spec8033.numeral = { face: 'block digits', width: r4(str.length * .74 - .12), embolden: .04, path: p }; }
const custom8033 = `;en.push((()=>{let b=en.find(e=>e.number===7558),o=${JSON.stringify(spec8033)},F={...b.drive.feel,...o.drive.feel},pick=x=>Object.fromEntries(Object.entries(x||{}).filter(([k])=>k[0]!=='_'));` +
  `return {...b,look:{...b.look,team:8033,numberAs:{number:8033,numeral:o.numeral},...(o.bumperCloth?{cloth:{red:o.bumperCloth,blue:o.bumperCloth}}:{}),...(o.net?{net:{...b.look.net,...o.net}}:{})},bumperNumber:{...b.bumperNumber,numeral:o.numeral},number:8033,shownAs:{number:8033,version:''},name:o.name,robotName:o.robotName,region:o.region,colors:o.colors,skins:void 0,` +
  `drive:{...b.drive,maxSpeed:F.maxSpeed,feel:F,driveRatio:o.drive.driveRatio||b.drive.driveRatio},intake:{...b.intake,rate:o.intake.rate},hopper:{...b.hopper,capacity:o.hopperCapacity},shooter:{...b.shooter,fireRate:o.shooter.fireRate},brain:{...b.brain,...pick(o.brain),autos:[]}};})());`;
const wrapTry = x => 'try{' + x.replace(/^;/, '') + '}catch(e){(globalThis.__nixMods=globalThis.__nixMods||{chunks:{},models:{},errors:[]}).errors.push(String(e&&e.message||e));try{console.warn("[nix] a custom robot failed to build:",e)}catch(x){}}';
const CLOTH = spec8033.bumperCloth || '#371b7a';
const renderer = () => fs.readFileSync(path.join(__dirname, '..', 'mods', 'dumper-render.js'), 'utf8');
// the line in mods/nix-render.js (__nixPost) that hands 8033 to its renderer
const DISPATCH = '  if (c && c.number === 8033 && typeof __dumpPost === "function") return __dumpPost(R, c, H);\n', BEFORE = '  if (c && c.number === 484 && typeof __bruPost === "function")';

// Add 8033 to a published rule set (the `sets` of a patches.json; AP = require('./ext-autopatch')). Every step must find its
// place exactly once, and the inserted code must parse; otherwise this throws and nothing is built.
function addToRules(sets, AP) {
  const all = []; sets.forEach(s => s.edits.forEach((e, k) => all.push({ s, k, e })));
  const pick = (test, what) => { const hit = all.filter(x => test(x.e.r)); if (hit.length !== 1) throw new Error(`8033 rules: edit for "${what}": expected 1, found ${hit.length}`); return hit[0]; };
  const one = (s, a, b, what) => { const n = s.split(a).length - 1; if (n !== 1) throw new Error(`8033 rules: "${what}": expected 1 match, found ${n}`); return s.replace(a, () => b); };
  // rebuild an edit around a new replacement text: same anchor, and the by-shape template made again by the patch engine
  const put = (x, r, what) => {
    const e = x.e, was = AP.make(e.f, e.r);
    if (e.rx && (was.rx !== e.rx || was.rt !== e.rt)) throw new Error(`8033 rules: the patch engine here does not reproduce the published edit for "${what}"`);
    const m = AP.make(e.f, r); m.key = e.key; if (!e.rx) m.rx = '';
    x.s.edits[x.k] = m; x.e = m; console.log('8033 rules:', what, '(' + x.s.label + ')');
  };
  const parses = (args, code, what) => { try { new Function(...args, '"use strict";' + code); } catch (err) { throw new Error(`8033 rules: inserted code for "${what}" does not parse: ${err.message}`); } };
  if (all.some(x => /number:8033\b/.test(x.e.r))) throw new Error('8033 rules: these rules already contain 8033 (start from the published rules, not from a built copy)');

  // 1. the roster: allow 8033, and build it right after the roster is exposed (its base robot, 7558, is in the game's own list)
  { const x = pick(r => r.includes('globalThis.__nixRoster='), 'roster'), ARR = /globalThis\.__nixRoster=([\w$]+);/.exec(x.e.r)[1];
    const robot = wrapTry(custom8033).replace(/\ben\.(push|find)\(/g, ARR + '.$1(') + ';'; parses([ARR], robot, 'roster');
    let r = one(x.e.r, 'globalThis.__nixRoster=' + ARR + ';', 'globalThis.__nixRoster=' + ARR + ';' + robot, 'roster: build 8033');
    const AL = /=\[((?:\d+,)*10989,(?:\d+,)*)2910,7558,/g, hits = [...r.matchAll(AL)]; if (hits.length !== 1) throw new Error('8033 rules: allow-list: expected 1 match, found ' + hits.length);
    r = r.slice(0, hits[0].index + 2) + '8033,' + r.slice(hits[0].index + 2);
    put(x, r, 'roster: 8033 allowed and built'); }
  // 2. the shot hook marks a mod robot as active (the result guard then keeps its scores from being submitted)
  { const x = pick(r => r.includes('globalThis.__nixShot=function'), 'shot hook');
    put(x, one(x.e.r, 'if(e&&(e.team===', 'if(e&&(e.team===8033||e.team===', 'shot hook'), 'shot hook: 8033 counts as a mod robot'); }
  // 3. bumper cloth
  { const x = pick(r => r.includes('10989:{cloth:'), 'vanity bumpers'), a = /10989:\{cloth:"[^"]*"\},/.exec(x.e.r)[0];
    put(x, one(x.e.r, a, a + '8033:{cloth:"' + CLOTH + '"},', 'vanity bumpers'), 'bumper cloth ' + CLOTH); }
  // 4. the renderer: appended to the injected block, right before the game's own code resumes, and __nixPost hands 8033 to it
  { const x = pick(r => r.includes('function __nixPost'), 'renderer'), f = x.e.f; let r = x.e.r;
    let pre = 0; while (pre < f.length && pre < r.length && f[pre] === r[pre]) pre++;
    let suf = 0; while (suf < f.length - pre && suf < r.length - pre && f[f.length - 1 - suf] === r[r.length - 1 - suf]) suf++;
    if (r.includes('function __dumpPost')) throw new Error('8033 rules: the renderer is already in these rules');
    r = r.slice(0, r.length - suf) + renderer() + '\n' + r.slice(r.length - suf);
    if (!r.includes('typeof __dumpPost === "function"')) r = one(r, BEFORE, DISPATCH + BEFORE, 'renderer: hand 8033 to __dumpPost');
    parses(['t', 'e'], r.slice(pre, r.length - suf), 'renderer');
    put(x, r, 'renderer: mods/dumper-render.js added'); }
  return sets;
}
module.exports = { spec: spec8033, custom: custom8033, wrapTry, cloth: CLOTH, renderer, addToRules };
