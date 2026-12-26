import * as THREE from 'three';
import { STOPS, FINALE, CAKES } from './config.js';
import { ss, mix, TAU } from './geo.js';

// The shape of the journey: a spring. The pillars stand in a circle, each lower than the last,
// and the camera rides a coil around them. Between the first and the last cake the path is an exact helix.
// N stands with cakes make one full turn; the stand about her comes after them, right under the first.
export const N = CAKES.length, STEP = TAU / N, RING = 9, DROP = 5.5, PITCH = 0.5, AIM = 0.6, JOIN = 20, EARLY = 0.06, LAST = STOPS[N + 1];
const UP = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), m = new THREE.Matrix4();
export const angle = (p) => (p - STOPS[1]) / 30 * STEP;
// everything that depends on the size of the screen
export const L = { dist: 11, R: 19, H: 6, far: 28, ring: 6.6, drop: 1.7, low: 0.3 };
export function fit(half, wide, tall) {
  L.half = half;
  L.dist = Math.max(10.8, 3.05 / wide); L.R = RING * Math.cos(EARLY) + Math.sqrt(L.dist ** 2 - (RING * Math.sin(EARLY)) ** 2); L.H = AIM + L.dist * Math.tan(PITCH);
  L.ring = tall ? 5.6 : 8.2; L.drop = tall ? 2.2 : 1.2; L.far = tall ? Math.max(35, 9 / wide) : Math.max(32.5, 19.5 / wide); L.low = tall ? 0.33 : 0.34;
}
export const sink = (p) => -22 * ss(LAST, FINALE - 2, p);   // the last coil keeps going down, and the pillars go down with you
export const spin = (th, r, y, out) => out.set(Math.sin(th) * r, y, Math.cos(th) * r);
// where pillar i stands; k = 0 spring at rest, 1 pressed together
export const stand = (i, k, turn, out) => spin(i * STEP + turn, mix(RING, L.ring, k), -(N - 1) * DROP + (N - 1 - i) * mix(DROP, L.drop, k), out);
// you stop a little before each pillar, so the next one is already waiting on the right
const helix = (p, out) => spin(angle(p) - EARLY, L.R, L.H - DROP * (p - STOPS[1]) / 30, out);
const slope = (p, out) => { const th = angle(p) - EARLY; return out.set(Math.cos(th) * L.R * STEP, -DROP, -Math.sin(th) * L.R * STEP).divideScalar(30); };
export const pace = () => Math.hypot(L.R * STEP, DROP) / 30;   // metres of path per unit of travel

// Position and gaze. The gaze runs a little ahead round the bend, so the next pillar comes to you.
export function ride(p, pos, dir) {
  const q = Math.min(p, LAST);
  if (q < JOIN) helix(JOIN, pos).addScaledVector(slope(JOIN, a), q - JOIN); else helix(q, pos);   // a spring has a straight end: that is the way in
  const f = ((q - STOPS[1]) / 30 % 1 + 1) % 1, s = q > STOPS[1] ? Math.sin(Math.PI * f) ** 2 : 0;
  spin(angle(q) + 0.42 * s, RING, AIM - DROP * (q - STOPS[1]) / 30 - 1.1 * s, dir).sub(pos).normalize();
  if (q < STOPS[1]) { slope(Math.max(JOIN, q), a).normalize(); turnTo(a, dir, ss(7, 30, q), dir); }
  if (p > LAST) {   // one more turn, stepping back until the whole spring is in view, lowest pillars in front
    const k = ss(LAST, FINALE - 2, p), th = mix(angle(LAST) - EARLY, (N - 1.5) * STEP + TAU, k), y = -(N - 1) * DROP + (N - 1) / 2 * L.drop + 0.8, dy = sink(p);
    spin(th, mix(L.R, L.far * Math.cos(0.44), k), mix(pos.y, y + L.far * Math.sin(0.44), k), pos);   // level with the pillars first, the sinking is added at the end
    c.set(0, y, 0).sub(pos).normalize(); b.crossVectors(c, UP).cross(c).normalize(); c.addScaledVector(b, -L.low * L.half).normalize(); turnTo(dir.copy(spin(th + EARLY, RING, AIM - N * DROP, a)).sub(pos).normalize(), c, k, dir); pos.y += dy;
  }
}
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, -1), O = new THREE.Vector3();
function turnTo(from, to, k, out) { q1.setFromRotationMatrix(m.lookAt(O, from, UP)); q2.setFromRotationMatrix(m.lookAt(O, to, UP)); return out.copy(Z).applyQuaternion(q1.slerp(q2, k)); }
export const face = (dir, out) => out.setFromRotationMatrix(m.lookAt(O, dir, UP));
