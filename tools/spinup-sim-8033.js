// the game's flywheel model (class id / io / ir in the physics chunk), for 7558's shooter
const W = 12, EFF = 0.9, f = 2 * Math.PI / 60;
const motor = { freeSpeed: 5800 * f, stallTorque: 9.37, stallCurrent: 483, freeCurrent: 2, rotorInertia: 5e-5 };
const g = { motor, count: 4, ratio: 1, statorLimit: 60, supplyLimit: 35, neutral: 'coast', forwardOnly: true };
const ir = (t, e = W) => { const i = e / t.stallCurrent, s = t.freeSpeed / (e - i * t.freeCurrent); return { R: i, kV: s, kT: t.stallTorque / t.stallCurrent }; };
function io(t, e, i, s = W) { let h = Math.max(-1, Math.min(1, e)); if (t.forwardOnly) h = Math.max(0, h); if (h === 0 && t.neutral === 'coast') return { duty: 0, current: 0 };
  const { R: l, kV: r } = ir(t.motor), a = i / r, o = t.statorLimit, n = t.supplyLimit; let u = (a - o * l) / s, d = (a + o * l) / s;
  { const q = Math.sqrt(a * a + 4 * s * n * l); u = Math.max(u, (a - q) / (2 * s)); d = Math.min(d, (a + q) / (2 * s)); }
  u = Math.max(u, -1); d = Math.min(d, 1); if (t.forwardOnly) u = Math.max(u, 0); const F = u <= d ? Math.max(u, Math.min(d, h)) : a / s; return { duty: F, current: (F * s - a) / l }; }
function timeTo(J0, fromRpm, targetRpm, tol, dt = 1 / 2000) {
  const J = J0 + g.count * motor.rotorInertia, kP = 0.35, kV = 12 / (5800 / 60), drag = 2e-4; let om = fromRpm * f, t = 0; const tgt = targetRpm * f, rps = x => x * g.ratio / (2 * Math.PI);
  while (t < 5) { if (om * 60 / (2 * Math.PI) >= targetRpm - tol) return t; const v = kV * rps(tgt) + kP * (rps(tgt) - rps(om)), cur = io(g, v / W, om * g.ratio, W).current, { kT } = ir(motor), a = Math.abs(om) > 1e-6 ? motor.freeCurrent : 0;
    const tq = cur === 0 ? 0 : g.count * kT * (cur - a) * g.ratio * EFF; om += (tq - drag * om) * dt / J; if (om < 0) om = 0; t += dt; } return NaN; }
const J = 0.00104 * 9 + 8e-4 + 3e-4;
module.exports = { timeTo, J };
if (require.main === module) {
  console.log('J', J);
  for (const rpm of [2010, 2350, 2800]) console.log(rpm, 'rest->ready', timeTo(J, 0, rpm, 150).toFixed(3), 'idle(0.6)->ready', timeTo(J, 0.6 * rpm, rpm, 150).toFixed(3), 'idle->exact(tol 0)', timeTo(J, 0.6 * rpm, rpm, 1).toFixed(3));
  const rpm = 2350, base = timeTo(J, 0.6 * rpm, rpm, 150), base0 = timeTo(J, 0, rpm, 150);
  for (let k = 1; k <= 2.2; k += 0.05) console.log('J x', k.toFixed(2), 'idle->ready +', (timeTo(J * k, 0.6 * rpm, rpm, 150) - base).toFixed(3), ' rest->ready +', (timeTo(J * k, 0, rpm, 150) - base0).toFixed(3));
  for (let s = 0.6; s >= 0.2; s -= 0.05) console.log('idleShare', s.toFixed(2), 'idle->ready +', (timeTo(J, s * rpm, rpm, 150) - base).toFixed(3));
}
