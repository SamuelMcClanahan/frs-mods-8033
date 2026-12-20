'use strict';
// Leaderboard upkeep (run daily by .github/workflows/leaderboard-upkeep.yml; also a keep-alive, so the free Supabase project is never idle).
//   node tools/prune-replays.js            dry run: says what it would remove
//   node tools/prune-replays.js --apply    does it
// Keeps the best KEEP replays (highest margin; on a tie the older run stays). Every other replay file is deleted from the "replays" bucket and its
// score row keeps its score but loses the replay link. Files in the bucket that no row points to (an upload whose score never saved, or junk) are
// deleted once they are a day old. Needs SUPABASE_URL and SUPABASE_SERVICE_KEY in the environment (a GitHub secret; never in the repo or the mod).
const KEEP = Number(process.env.KEEP_REPLAYS || 500);
const APPLY = process.argv.includes('--apply');
const URL_ = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const KEY = process.env.SUPABASE_SERVICE_KEY || '';
if (!URL_ || !KEY) { console.error('Set SUPABASE_URL and SUPABASE_SERVICE_KEY.'); process.exit(2); }
const H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };
const call = async (path, opt = {}) => {
  const r = await fetch(URL_ + path, { ...opt, headers: { ...H, ...(opt.headers || {}) } });
  const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { }
  if (!r.ok) throw new Error(path.split('?')[0] + ' answered ' + r.status + ': ' + (t || '').slice(0, 200));
  return j;
};
const chunks = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };

(async () => {
  // every score row that points at a replay, best first
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const page = await call('/rest/v1/scores?select=id,margin,created_at,replay&replay=not.is.null&order=margin.desc,created_at.asc,id.asc',
      { headers: { Range: from + '-' + (from + 999), 'Range-Unit': 'items' } });
    rows.push(...page); if (page.length < 1000) break;
  }
  const worst = rows.slice(KEEP);
  console.log('replays linked: ' + rows.length + ' (keeping ' + KEEP + ', removing ' + worst.length + ')');

  // files in the bucket
  const files = [];
  for (let off = 0; ; off += 1000) {
    const page = await call('/storage/v1/object/list/replays', { method: 'POST', body: JSON.stringify({ prefix: '', limit: 1000, offset: off, sortBy: { column: 'created_at', order: 'asc' } }) });
    files.push(...page.filter(f => f.id)); if (page.length < 1000) break;
  }
  const linked = new Set(rows.map(r => r.replay));
  const dayAgo = Date.now() - 864e5;
  const orphans = files.filter(f => !linked.has(f.name) && new Date(f.created_at).getTime() < dayAgo).map(f => f.name);
  console.log('files in the bucket: ' + files.length + ', unlinked and over a day old: ' + orphans.length);

  const doomed = [...new Set([...worst.map(r => r.replay), ...orphans])];
  if (!APPLY) { console.log('dry run, nothing changed (add --apply). Would delete ' + doomed.length + ' file(s).'); return; }

  for (const part of chunks(doomed, 100)) await call('/storage/v1/object/replays', { method: 'DELETE', body: JSON.stringify({ prefixes: part }) });
  // only after the files are gone, drop the links, so a failed delete is retried on the next run
  for (const part of chunks(worst.map(r => r.id), 100)) await call('/rest/v1/scores?id=in.(' + part.join(',') + ')', { method: 'PATCH', body: JSON.stringify({ replay: null }), headers: { Prefer: 'return=minimal' } });
  console.log('deleted ' + doomed.length + ' file(s), unlinked ' + worst.length + ' score row(s).');
})().catch(e => { console.error(e.message); process.exit(1); });
