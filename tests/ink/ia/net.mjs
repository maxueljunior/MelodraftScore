// The model in plain JavaScript: no library
const N = 24;
export function load(buf) {
  const v = new DataView(buf); const n = v.getUint32(0, true); const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let at = 4 + n; const w = {};
  for (const [k, sh, t] of head.t) {
    const size = sh.reduce((a, b) => a * b, 1);
    if (t === 'f32') { w[k] = new Float32Array(buf.slice(at, at + 4 * size)); at += 4 * size; } else { const q = new Float32Array(buf.slice(at, at + 4 * sh[0])); at += 4 * sh[0]; const i = new Int8Array(buf, at, size); at += size; const o = new Float32Array(size); const c = size / sh[0]; for (let a = 0; a < size; a += 1) o[a] = i[a] * q[(a / c) | 0]; w[k] = o; }
  }
  return { w, d: head.d, n: head.n };
}
function resample(p) {
  const out = new Float32Array(2 * N); const d = [0]; for (let i = 1; i < p.length; i += 1) d.push(d[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const L = d[d.length - 1]; let j = 0;
  for (let i = 0; i < N; i += 1) { if (p.length === 1 || L <= 1e-6) { out[2 * i] = p[0][0]; out[2 * i + 1] = p[0][1]; continue; } const t = (L * i) / (N - 1); while (j < d.length - 2 && d[j + 1] < t) j += 1; const k = d[j + 1] > d[j] ? Math.min(1, (t - d[j]) / (d[j + 1] - d[j])) : 0; out[2 * i] = p[j][0] + (p[j + 1][0] - p[j][0]) * k; out[2 * i + 1] = p[j][1] + (p[j + 1][1] - p[j][1]) * k; }
  return out;
}
// (gelu from a table: its curve, 512 steps to the unit)
const GEL = (() => { const o = new Float32Array(12 * 512 + 2); for (let i = 0; i < o.length; i += 1) { const x = i / 512 - 6; const z = Math.abs(x) / Math.SQRT2; const t = 1 / (1 + 0.3275911 * z); const e = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z); o[i] = 0.5 * x * (1 + (x < 0 ? -e : e)); } return o; })();
const gelu = (a) => { for (let i = 0; i < a.length; i += 1) { const x = a[i]; if (x <= -6) a[i] = 0; else if (x < 6) { const q = (x + 6) * 512; const k = q | 0; a[i] = GEL[k] + (GEL[k + 1] - GEL[k]) * (q - k); } } return a; };
/** x (n rows) times the weights; four rows of weights at a time. `from`: the first column of the weights to use; `add`: onto what is there */
function lin(m, name, x, n, c = x.length / n, from = 0, add = null) {
  const W = m.w[`${name}.weight`]; const b = m.w[`${name}.bias`]; const o = b.length; const w = W.length / o; const out = add ?? new Float32Array(n * o);
  for (let r = 0; r < n; r += 1) {
    const xi = r * c; const oi = r * o; let i = 0;
    for (; i + 3 < o; i += 4) { const [p, q, u, v] = [i * w + from, (i + 1) * w + from, (i + 2) * w + from, (i + 3) * w + from]; let s0 = 0; let s1 = 0; let s2 = 0; let s3 = 0; for (let j = 0; j < c; j += 1) { const y = x[xi + j]; s0 += W[p + j] * y; s1 += W[q + j] * y; s2 += W[u + j] * y; s3 += W[v + j] * y; } if (add) { out[oi + i] += s0; out[oi + i + 1] += s1; out[oi + i + 2] += s2; out[oi + i + 3] += s3; } else { out[oi + i] = b[i] + s0; out[oi + i + 1] = b[i + 1] + s1; out[oi + i + 2] = b[i + 2] + s2; out[oi + i + 3] = b[i + 3] + s3; } }
    for (; i < o; i += 1) { let s = 0; for (let j = 0; j < c; j += 1) s += W[i * w + from + j] * x[xi + j]; if (add) out[oi + i] += s; else out[oi + i] = b[i] + s; }
  }
  return out;
}
function norm(m, name, x, n) { const W = m.w[`${name}.weight`]; const b = m.w[`${name}.bias`]; const c = W.length; const out = new Float32Array(x.length); for (let r = 0; r < n; r += 1) { let u = 0; for (let j = 0; j < c; j += 1) u += x[r * c + j]; u /= c; let s = 0; for (let j = 0; j < c; j += 1) s += (x[r * c + j] - u) ** 2; s = Math.sqrt(s / c + 1e-5); for (let j = 0; j < c; j += 1) out[r * c + j] = ((x[r * c + j] - u) / s) * W[j] + b[j]; } return out; }
const sgn = (v) => Math.sign(v) * Math.log1p(Math.abs(v)); const cl = (v, a, b) => Math.max(a, Math.min(b, v));
export function run(m, strokes) {
  const K = strokes.length; const st = strokes.map(resample); const NF = N * 4 + 10; const NP = 14; const f = new Float32Array(K * NF); const box = [];
  st.forEach((s, k) => {
    let [x0, y0, x1, y1, L] = [1e9, 1e9, -1e9, -1e9, 0]; for (let i = 0; i < N; i += 1) { x0 = Math.min(x0, s[2 * i]); x1 = Math.max(x1, s[2 * i]); y0 = Math.min(y0, s[2 * i + 1]); y1 = Math.max(y1, s[2 * i + 1]); if (i) L += Math.hypot(s[2 * i] - s[2 * i - 2], s[2 * i + 1] - s[2 * i - 1]); }
    box.push([x0, y0, x1, y1]); const turn = s[0] + 0.2 * s[1] > s[2 * N - 2] + 0.2 * s[2 * N - 1]; const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2]; const big = Math.max(x1 - x0, y1 - y0, 0.15); const o = k * NF;
    for (let i = 0; i < N; i += 1) { const j = turn ? N - 1 - i : i; const [x, y] = [s[2 * j] - cx, s[2 * j + 1] - cy]; f[o + 2 * i] = x / big; f[o + 2 * i + 1] = y / big; f[o + 2 * N + 2 * i] = cl(x, -3, 3); f[o + 2 * N + 2 * i + 1] = cl(y, -3, 3); }
    f.set([Math.log(x1 - x0 + 0.05), Math.log(y1 - y0 + 0.05), Math.log(L + 0.05), (cy - 2) / 3, Math.sin(2 * Math.PI * cy), Math.cos(2 * Math.PI * cy), Math.sin(Math.PI * cy), Math.cos(Math.PI * cy), (y0 - 2) / 4, (y1 - 2) / 4], o + 4 * N);
  });
  const P = new Float32Array(K * K * NP);
  // from b's points to a's nearest; the python takes every second point, and the ends of the whole stroke
  const near = new Float32Array(K * K).fill(1e9); const ends = new Float32Array(K * K).fill(1e9);
  for (let a = 0; a < K; a += 1) for (let b = 0; b < K; b += 1) { let [n, e] = [1e9, 1e9]; for (let i = 0; i < N; i += 1) { const isEnd = i === 0 || i === N - 1; if (i % 2 && !isEnd) continue; const [x, y] = [st[a][2 * i], st[a][2 * i + 1]]; for (let j = 0; j < N; j += 2) { const d = (st[b][2 * j] - x) ** 2 + (st[b][2 * j + 1] - y) ** 2; if (!(i % 2) && d < n) n = d; if (isEnd && d < e) e = d; } } near[a * K + b] = Math.sqrt(n); ends[a * K + b] = Math.sqrt(e); }
  for (let a = 0; a < K; a += 1) for (let b = 0; b < K; b += 1) { const [A, B] = [box[a], box[b]]; const dx = (B[0] + B[2] - A[0] - A[2]) / 2; const dy = (B[1] + B[3] - A[1] - A[3]) / 2; const gx = Math.max(B[0] - A[2], A[0] - B[2]); const gy = Math.max(B[1] - A[3], A[1] - B[3]); const ex = [near[a * K + b], ends[a * K + b], ends[b * K + a]]; P.set([sgn(dx), sgn(dy), sgn(gx), sgn(gy), ...ex.map((v) => Math.exp(-2 * v)), ...ex.map((v) => Math.exp(-v / 1.5)), cl(dx / 3, -1, 1), cl(dy / 3, -1, 1), cl(gx / 1.5, -1, 1), cl(gy / 1.5, -1, 1)], (a * K + b) * NP); }
  const D = m.d; const H = 8; const h = D / H; let x = lin(m, 'i.3', gelu(lin(m, 'i.0', f, K)), K);
  for (let l = 0; l < m.n; l += 1) {
    const q = lin(m, `l.${l}.q`, norm(m, `l.${l}.n1`, x, K), K); const bias = lin(m, `l.${l}.b.2`, gelu(lin(m, `l.${l}.b.0`, P, K * K)), K * K); const y = new Float32Array(K * D); const row = new Float32Array(K);
    for (let c = 0; c < H; c += 1) for (let a = 0; a < K; a += 1) { let top = -1e9; for (let b = 0; b < K; b += 1) { let s = 0; const [qa, kb] = [a * 3 * D + c * h, b * 3 * D + D + c * h]; for (let j = 0; j < h; j += 1) s += q[qa + j] * q[kb + j]; row[b] = s / Math.sqrt(h) + bias[(a * K + b) * H + c]; if (row[b] > top) top = row[b]; } let t = 0; for (let b = 0; b < K; b += 1) { row[b] = Math.exp(row[b] - top); t += row[b]; } for (let b = 0; b < K; b += 1) { const p = row[b] / t; const vb = b * 3 * D + 2 * D + c * h; for (let j = 0; j < h; j += 1) y[a * D + c * h + j] += p * q[vb + j]; } }
    const o = lin(m, `l.${l}.o`, y, K); for (let i = 0; i < x.length; i += 1) x[i] += o[i];
    const g = lin(m, `l.${l}.f.2`, gelu(lin(m, `l.${l}.f.0`, norm(m, `l.${l}.n2`, x, K), K)), K); for (let i = 0; i < x.length; i += 1) x[i] += g[i];
  }
  x = norm(m, 'n', x, K); const role = lin(m, 'role', x, K); const high = lin(m, 'h', x, K); const e = lin(m, 'a', x, K); const E = e.length / K;
  // Each pair once, but for the part that tells who is on which side of whom. The sum of two strokes times the weights is the sum of each one's
  const n = (K * (K + 1)) / 2; const O = m.w['p.0.bias'].length; const own = lin(m, 'p.0', e, K, E, 0, new Float32Array(K * O)); const off = new Float32Array(n * E); const p1 = new Float32Array(n * NP); const p2 = new Float32Array(n * NP);
  let i = 0; for (let a = 0; a < K; a += 1) for (let b = a; b < K; b += 1, i += 1) { for (let j = 0; j < E; j += 1) off[i * E + j] = Math.abs(e[a * E + j] - e[b * E + j]); p1.set(P.subarray((a * K + b) * NP, (a * K + b + 1) * NP), i * NP); p2.set(P.subarray((b * K + a) * NP, (b * K + a + 1) * NP), i * NP); }
  const one = lin(m, 'p.0', off, n, E, E); i = 0; for (let a = 0; a < K; a += 1) for (let b = a; b < K; b += 1, i += 1) for (let j = 0; j < O; j += 1) one[i * O + j] += own[a * O + j] + own[b * O + j];
  const two = one.slice(); lin(m, 'p.0', p1, n, NP, 2 * E, one); lin(m, 'p.0', p2, n, NP, 2 * E, two);
  const end = (z) => lin(m, 'p.4', gelu(lin(m, 'p.2', gelu(z), n)), n); const [t1, t2] = [end(one), end(two)];
  const pair = new Float32Array(K * K * 2); i = 0; for (let a = 0; a < K; a += 1) for (let b = a; b < K; b += 1, i += 1) for (let c = 0; c < 2; c += 1) pair[(a * K + b) * 2 + c] = pair[(b * K + a) * 2 + c] = (t1[2 * i + c] + t2[2 * i + c]) / 2;
  return { role, pair, high };
}
