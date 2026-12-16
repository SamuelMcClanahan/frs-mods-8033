// React observer (page only, bundled into guard.js, runs before the game's scripts).
// React announces itself and every commit to window.__REACT_DEVTOOLS_GLOBAL_HOOK__ when it exists. Installing (or wrapping) that hook gives the
// mod's UI features a loader-independent way to know that the game's interface is alive and to reach its fiber roots, without patching any game code.
// It only observes: every method returns what React expects and the game's behaviour is unchanged.
//   __nixReact.state()  -> 'waiting' | 'react <version> ok, <n> commits' | 'react found but no commits yet'
//   __nixReact.roots()  -> the fiber roots React has committed (for read-only lookups)
(function () {
  'use strict';
  var G = typeof globalThis !== 'undefined' ? globalThis : self;
  if (typeof document === 'undefined' || G.__nixReact) return;
  var off = false; try { off = localStorage.getItem('nixModsOff') === '1' || localStorage.getItem('nixReact') === 'off'; } catch (e) { }
  if (off) return;
  var st = { renderers: 0, commits: 0, versions: [], rootSet: new Set() };
  var note = function (fn) { return function () { try { fn.apply(null, arguments); } catch (e) { } }; };
  var existing = G.__REACT_DEVTOOLS_GLOBAL_HOOK__, hook = existing || {
    supportsFiber: true, isDisabled: false, renderers: new Map(), _nextId: 1,
    inject: function (r) { var id = this._nextId++; this.renderers.set(id, r); return id; },
    onCommitFiberRoot: function () { }, onPostCommitFiberRoot: function () { }, onCommitFiberUnmount: function () { },
    setStrictMode: function () { }, checkDCE: function () { }, onScheduleFiberRoot: function () { }, sub: function () { return function () { }; },
    on: function () { }, off: function () { }, emit: function () { }
  };
  var wrapM = function (name, extra) {
    var o = hook[name], n = function () { extra.apply(this, arguments); return typeof o === 'function' ? o.apply(this, arguments) : undefined; };
    try { hook[name] = n; } catch (e) { }
  };
  wrapM('inject', note(function (r) { st.renderers++; if (r && r.version) st.versions.push(String(r.version)); }));
  wrapM('onCommitFiberRoot', note(function (id, root) { st.commits++; if (root && st.rootSet.size < 8) st.rootSet.add(root); }));
  if (!existing) { try { Object.defineProperty(G, '__REACT_DEVTOOLS_GLOBAL_HOOK__', { configurable: true, enumerable: false, writable: true, value: hook }); } catch (e) { return; } }
  G.__nixReact = {
    state: function () { return st.renderers ? (st.commits ? 'react ' + (st.versions[0] || '?') + ' ok, ' + st.commits + ' commits' : 'react found but no commits yet') : 'waiting'; },
    roots: function () { return Array.from(st.rootSet); },
    stats: function () { return { renderers: st.renderers, commits: st.commits, versions: st.versions.slice() }; }
  };
})();
