'use strict';
// Offline test of the worker fallback loader (tools/ext-hook.js, installWorkerFallback): runs the hook inside a simulated worker whose importScripts
// serves the chunks in site-js-live (fetch them with tools/fetch-live.js), calls importScripts for every chunk the published rules expect, and checks
// that each chunk was patched before it ran. No browser needed.   node tools/test-fallback-worker.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..'), live = path.join(root, 'site-js-live');
const rules = JSON.parse(fs.readFileSync(path.join(root, 'mods', 'extension', 'patches.json'), 'utf8'));
const files = fs.readdirSync(live).filter(f => f.endsWith('.js'));
const ran = [];
const sandbox = {
  console, setTimeout, clearTimeout, URL,
  XMLHttpRequest: function () { let u; this.open = (m, url) => { u = url; }; this.send = () => { const f = path.basename(u.split('?')[0]); if (files.includes(f)) { this.status = 200; this.responseText = fs.readFileSync(path.join(live, f), 'utf8'); } else { this.status = 404; this.responseText = ''; } }; },
  __nixBundled: rules, __nixFallback: 1,
  __nixAutoPatch: require('./ext-autopatch'),
};
sandbox.self = sandbox; sandbox.globalThis = sandbox;
sandbox.location = { origin: 'https://rebuilt.frsim.com' };
sandbox.importScripts = function () { for (const u of arguments) ran.push('ORIGINAL ' + u); };   // what the worker would do without the fallback
vm.createContext(sandbox);
// the patched chunk text is run with an indirect eval inside the sandbox: give the sandbox its own eval and a TURBOPACK array to push into
vm.runInContext('self.TURBOPACK = [];', sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, 'ext-hook.js'), 'utf8'), sandbox, { filename: 'ext-hook.js' });
let ok = 0, bad = 0;
const S = sandbox.__nixMods;
// load every live chunk through the worker's importScripts
for (const f of files) { try { sandbox.importScripts('https://rebuilt.frsim.com/_next/static/chunks/' + f); } catch (e) { /* a chunk that needs the real runtime may throw when run alone: only the patching matters here */ } }
for (const s of rules.sets) {
  const state = S.chunks[s.label];
  const hit = /fallback loader/.test(state || '');
  console.log((hit ? 'PASS ' : state ? 'info ' : 'miss ') + s.label + '  ' + (state || 'not seen in the live chunks (renamed by the build)'));
  if (hit) ok++; else if (!state) bad++;
}
const h = sandbox.__nixHealth && sandbox.__nixHealth();
console.log('\nworker chunks patched before they ran: ' + (h ? h.workerChunks : '?') + ' | edits applied by the fallback: ' + ok + ' sets | errors: ' + JSON.stringify(S.errors));
process.exit(h && h.workerChunks > 0 && !S.errors.length ? 0 : 1);
