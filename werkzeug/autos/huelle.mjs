// Formen der Raid-Autos: reine Rechnung, benutzt von modell.js (Baku) und packen.mjs (Node).
// Die Hülle eines Wagens ist eine Funktion F(x, y, z): innen negativ, außen positiv, ungefähr Meter bis zum Blech. Alle Blechteile werden
// aus ihr gestanzt und nehmen ihre Normale aus dem Gefälle von F, deshalb laufen Spiegelungen glatt über Fugen hinweg.
// Wagenkoordinaten in m: x links, y hoch, z vorn; Mitte des Wagens bei x = z = 0, Fahrbahn y = 0. Nur die linke Hälfte (x ≥ 0).
export function kurve(p) {
  const q = [...p].sort((a, b) => a[0] - b[0]), n = q.length, x = q.map((a) => a[0]), y = q.map((a) => a[1]);
  if (n === 1) return () => y[0];
  const m = new Array(n).fill(0), u = new Array(n).fill(0), h = (i) => x[i + 1] - x[i];
  for (let i = 1; i < n - 1; i++) {
    const s = h(i - 1) / (h(i - 1) + h(i)), pp = s * m[i - 1] + 2;
    m[i] = (s - 1) / pp; u[i] = (6 * ((y[i + 1] - y[i]) / h(i) - (y[i] - y[i - 1]) / h(i - 1)) / (x[i + 1] - x[i - 1]) - s * u[i - 1]) / pp;
  }
  m[n - 1] = 0; for (let i = n - 2; i >= 0; i--) m[i] = m[i] * m[i + 1] + u[i];
  const s0 = (y[1] - y[0]) / h(0) - h(0) * (2 * m[0] + m[1]) / 6, s1 = (y[n - 1] - y[n - 2]) / h(n - 2) + h(n - 2) * (m[n - 2] + 2 * m[n - 1]) / 6;
  return (t) => {
    if (t <= x[0]) return y[0] + s0 * (t - x[0]);
    if (t >= x[n - 1]) return y[n - 1] + s1 * (t - x[n - 1]);
    let i = 0; while (t > x[i + 1]) i++;
    const d = x[i + 1] - x[i], a = (x[i + 1] - t) / d, b = 1 - a;
    return a * y[i] + b * y[i + 1] + ((a * a * a - a) * m[i] + (b * b * b - b) * m[i + 1]) * d * d / 6;
  };
}
export const smax = (a, b, k) => { const h = k - Math.abs(a - b); return (a > b ? a : b) + (h > 0 ? h * h * h / (6 * k * k) : 0); };
export const smin = (a, b, k) => -smax(-a, -b, k);
const rampe = (t, e) => 0.5 * (t + Math.sqrt(t * t + e * e)), auf = (a, b, t) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };

/** Baupläne. zv/zh Achsen vorn/hinten; haube: Höhe des Blechs in Wagenmitte über z; dach: Dachlinie; gurt: Fensterunterkante */
const flach = { bogV: 0.17, bogH: 0.10, kVorn: 0.26, kHeck: 0.2, kSchulter: 0.13 };
export const FORMEN = [
  { name: 'steilheck', lang: 4.25, breit: 1.8, hoch: 1.47, radstand: 2.62, spur: 1.54, rad: 0.32, zv: 1.265, ...flach,
    deck: [[2.12, 0.6], [2.0, 0.735], [1.8, 0.81], [1.45, 0.89], [1.1, 0.95], [0.8, 0.975], [0.2, 0.98], [-1, 1.0], [-1.7, 0.985], [-2.12, 0.93]],
    vorn: [[0.15, 0.1], [0.24, 0.045], [0.34, 0.01], [0.46, 0], [0.56, 0.01], [0.66, 0.035], [0.75, 0.085], [0.85, 0.17]],
    heck: [[0.15, 0.13], [0.26, 0.035], [0.38, 0.003], [0.5, 0.004], [0.6, 0.035], [0.7, 0.06], [0.85, 0.085], [1.0, 0.14]],
    gb: 0.795, neig: 0.27, bauch: 0.2, gurt: [[1.1, 0.925], [0.6, 0.935], [-0.4, 0.962], [-1.4, 1.0], [-2, 1.02]],
    dach: [[0.5, 1.33], [0.2, 1.41], [-0.15, 1.458], [-0.55, 1.47], [-1.0, 1.452], [-1.4, 1.405], [-1.75, 1.33]],
    front: { z: 1.0, y: 0.94, s: 1.72, bog: 0.17 }, hinten: { z: -1.955, y: 0.98, s: 0.78, bog: 0.09 }, kDach: 0.09,
    tuerV: 0.80, saeuleB: -0.17, tuerH: -1.0, fensterEnde: -1.27, neigC: 0.16, tueren: 4, heckArt: 'klappe' },
  { name: 'kombi', lang: 4.65, breit: 1.82, hoch: 1.49, radstand: 2.7, spur: 1.55, rad: 0.33, zv: 1.44, ...flach,
    deck: [[2.32, 0.6], [2.2, 0.735], [2.0, 0.81], [1.62, 0.89], [1.25, 0.95], [0.95, 0.975], [0.2, 0.98], [-1, 0.99], [-1.9, 0.98], [-2.32, 0.93]],
    vorn: [[0.15, 0.1], [0.24, 0.045], [0.34, 0.01], [0.46, 0], [0.56, 0.008], [0.66, 0.03], [0.75, 0.08], [0.85, 0.17]],
    heck: [[0.15, 0.13], [0.26, 0.035], [0.38, 0.003], [0.5, 0.004], [0.6, 0.035], [0.7, 0.055], [0.85, 0.075], [1.0, 0.12]],
    gb: 0.805, neig: 0.26, bauch: 0.18, gurt: [[1.2, 0.925], [0.7, 0.935], [-0.4, 0.955], [-1.4, 0.98], [-2.2, 1.0]],
    dach: [[0.6, 1.33], [0.3, 1.41], [-0.05, 1.46], [-0.5, 1.485], [-1.0, 1.482], [-1.6, 1.45], [-2.05, 1.395]],
    front: { z: 1.14, y: 0.94, s: 1.75, bog: 0.17 }, hinten: { z: -2.16, y: 0.98, s: 0.62, bog: 0.09 }, kDach: 0.09,
    tuerV: 0.95, saeuleB: -0.05, tuerH: -0.93, fensterEnde: -0.98, neigC: 0.05, tueren: 4, dreieck: [-1.06, -1.86], heckArt: 'klappe', reling: true },
  { name: 'limousine', lang: 4.7, breit: 1.82, hoch: 1.44, radstand: 2.75, spur: 1.56, rad: 0.33, zv: 1.46, ...flach,
    deck: [[2.35, 0.6], [2.22, 0.735], [2.0, 0.805], [1.62, 0.88], [1.25, 0.94], [0.95, 0.965], [0.2, 0.975], [-0.9, 1.0], [-1.5, 1.035], [-2.0, 1.035], [-2.3, 1.02]],
    vorn: [[0.15, 0.1], [0.24, 0.045], [0.34, 0.01], [0.46, 0], [0.56, 0.008], [0.66, 0.03], [0.75, 0.08], [0.85, 0.17]],
    heck: [[0.15, 0.13], [0.26, 0.035], [0.38, 0.003], [0.5, 0.002], [0.62, 0.02], [0.75, 0.035], [0.9, 0.03], [1.02, 0.035], [1.1, 0.06]],
    gb: 0.79, neig: 0.31, bauch: 0.2, gurt: [[1.2, 0.92], [0.7, 0.93], [-0.4, 0.955], [-1.4, 0.99], [-2.2, 1.0]],
    dach: [[0.6, 1.29], [0.3, 1.365], [0, 1.415], [-0.4, 1.44], [-0.8, 1.425], [-1.15, 1.37], [-1.5, 1.27]],
    front: { z: 1.14, y: 0.93, s: 1.85, bog: 0.17 }, hinten: { z: -1.72, y: 1.02, s: 1.75, bog: 0.14 }, kDach: 0.08,
    tuerV: 0.95, saeuleB: -0.05, tuerH: -0.95, fensterEnde: -1.2, neigC: 0.62, tueren: 4, heckArt: 'stufe' },
  { name: 'gelaendewagen', lang: 4.5, breit: 1.88, hoch: 1.68, radstand: 2.68, spur: 1.6, rad: 0.36, zv: 1.36, bogV: 0.14, bogH: 0.09, kVorn: 0.24, kHeck: 0.2, kSchulter: 0.12,
    deck: [[2.25, 0.76], [2.12, 0.92], [1.9, 0.99], [1.55, 1.05], [1.2, 1.09], [0.9, 1.105], [0.2, 1.11], [-1, 1.12], [-1.85, 1.1], [-2.25, 1.05]],
    vorn: [[0.2, 0.12], [0.3, 0.05], [0.42, 0.01], [0.55, 0], [0.7, 0.005], [0.82, 0.025], [0.92, 0.065], [1.02, 0.15]],
    heck: [[0.2, 0.15], [0.3, 0.045], [0.44, 0.003], [0.58, 0.003], [0.7, 0.035], [0.82, 0.055], [0.98, 0.075], [1.12, 0.12]],
    gb: 0.83, neig: 0.23, bauch: 0.2, gurt: [[1.2, 1.045], [0.7, 1.055], [-0.4, 1.08], [-1.4, 1.115], [-2.1, 1.14]],
    dach: [[0.55, 1.52], [0.25, 1.605], [-0.1, 1.66], [-0.5, 1.68], [-1.0, 1.668], [-1.5, 1.625], [-1.95, 1.55]],
    front: { z: 1.07, y: 1.07, s: 1.5, bog: 0.16 }, hinten: { z: -2.1, y: 1.1, s: 0.62, bog: 0.09 }, kDach: 0.1,
    tuerV: 0.88, saeuleB: -0.12, tuerH: -0.98, fensterEnde: -1.03, neigC: 0.06, tueren: 4, dreieck: [-1.11, -1.68], heckArt: 'klappe', reling: true, wild: true },
  { name: 'transporter', lang: 5.3, breit: 2.0, hoch: 2.2, radstand: 3.2, spur: 1.7, rad: 0.35, zv: 1.72, bogV: 0.15, bogH: 0.03, kVorn: 0.3, kHeck: 0.12, kSchulter: 0.12,
    deck: [[2.65, 0.8], [2.55, 0.97], [2.35, 1.07], [2.1, 1.14], [1.8, 1.19], [1, 1.2], [-2.65, 1.2]],
    vorn: [[0.2, 0.09], [0.3, 0.035], [0.42, 0.005], [0.6, 0], [0.78, 0.015], [0.92, 0.05], [1.05, 0.11], [1.2, 0.2]],
    heck: [[0.2, 0.08], [0.3, 0.02], [0.4, 0], [0.55, 0.005], [0.65, 0.03], [1.2, 0.045]],
    gb: 0.93, neig: 0.085, bauch: 0.05, gurt: [[2.3, 1.13], [1.6, 1.13], [0.6, 1.15], [-2.6, 1.2]],
    dach: [[2.0, 1.86], [1.6, 2.06], [1.2, 2.15], [0.6, 2.192], [-0.2, 2.2], [-1.5, 2.19], [-2.6, 2.17]],
    front: { z: 2.2, y: 1.14, s: 0.98, bog: 0.17 }, hinten: { z: -2.605, y: 1.2, s: 0.03, bog: 0.02 }, kDach: 0.13,
    tuerV: 1.86, saeuleB: 0.76, tuerH: -0.75, fensterEnde: 0.8, neigC: 0, tueren: 2, heckArt: 'kasten' },
  { name: 'kleinstwagen', lang: 3.6, breit: 1.65, hoch: 1.49, radstand: 2.42, spur: 1.43, rad: 0.3, zv: 1.2, bogV: 0.17, bogH: 0.1, kVorn: 0.26, kHeck: 0.2, kSchulter: 0.13,
    deck: [[1.8, 0.62], [1.69, 0.75], [1.52, 0.83], [1.25, 0.91], [1.0, 0.96], [0.7, 0.985], [0.2, 0.99], [-0.9, 1.0], [-1.45, 0.98], [-1.8, 0.93]],
    vorn: [[0.15, 0.09], [0.24, 0.04], [0.34, 0.01], [0.46, 0], [0.57, 0.01], [0.67, 0.035], [0.77, 0.085], [0.87, 0.17]],
    heck: [[0.15, 0.12], [0.26, 0.035], [0.38, 0.003], [0.5, 0.004], [0.6, 0.03], [0.7, 0.05], [0.85, 0.065], [1.0, 0.09]],
    gb: 0.73, neig: 0.23, bauch: 0.17, gurt: [[1.1, 0.925], [0.6, 0.935], [-0.4, 0.965], [-1.2, 1.01], [-1.7, 1.03]],
    dach: [[0.55, 1.34], [0.25, 1.43], [-0.1, 1.48], [-0.45, 1.49], [-0.9, 1.468], [-1.25, 1.425], [-1.55, 1.36]],
    front: { z: 0.98, y: 0.95, s: 1.5, bog: 0.17 }, hinten: { z: -1.68, y: 0.98, s: 0.45, bog: 0.09 }, kDach: 0.09,
    tuerV: 0.76, saeuleB: -0.42, tuerH: -0.75, fensterEnde: -1.05, neigC: 0.12, tueren: 2, heckArt: 'klappe' },
];

/** Bauplan mit gerechneten Kurven und Feldern */
export function form(nr) {
  const f = { ...FORMEN[nr], nr }, B = f.breit / 2, Zv = f.lang / 2, Zh = -Zv;
  f.zh = f.zv - f.radstand; f.B = B; f.R = f.rad + (f.wild ? 0.055 : 0.045); f.yr = f.rad + 0.012;
  const hoch = f.hoch > 1.6 ? (f.hoch > 2 ? 0.1 : 0.12) : 0; f.sockel = 0.19 + (f.wild ? 0.05 : f.hoch > 2 ? 0.03 : 0);
  const deck = f.deck_ = kurve(f.deck), dach = f.dach_ = kurve(f.dach), gurt = f.gurt_ = kurve(f.gurt), pv = kurve(f.vorn), ph = kurve(f.heck);
  const seite = kurve([[0.12 + hoch, 0.085], [0.2 + hoch, 0.05], [0.32 + hoch, 0.028], [0.46 + hoch, 0.012], [0.58 + hoch, 0.003], [0.7 + hoch, 0.004], [0.85 + hoch, 0.018], [0.97 + hoch, 0.04], [1.1 + hoch, 0.07]]);
  const pl = kurve([[Zh, 0.13], [Zh + 0.2, 0.075], [Zh + 0.5, 0.032], [Zh + 0.95, 0.008], [Zh + 1.5, 0], [Zv - 1.6, 0], [Zv - 1.0, 0.01], [Zv - 0.6, 0.045], [Zv - 0.25, 0.115], [Zv, 0.2]]);
  const kante = (z) => 0.715 + hoch - 0.028 * z, kasten = f.hoch > 2 ? 0.35 : 1;
  const breiteBei = (z, y) => {
    let w = B - pl(z) * (f.hoch > 2 && z < 0 ? 0.25 : 1) - seite(y) * (f.hoch > 2 ? 0.7 : 1);
    // Charakterlinie: ab hier zieht die Flanke nach innen (Lichtkante), darunter Hohlkehle über dem Schweller
    const m = auf(Zv - 0.5, Zv - 1.1, z) * auf(Zh + 0.15, Zh + 0.6, z);
    w -= 0.22 * kasten * m * (rampe(y - kante(z), 0.02) - 0.75 * rampe(y - kante(z) - 0.075, 0.05));
    w -= 0.013 * m * Math.exp(-(((y - 0.37 - hoch) / 0.075) ** 2)) * auf(f.zv - f.R - 0.05, f.zv - f.R - 0.4, z) * auf(f.zh + f.R + 0.05, f.zh + f.R + 0.4, z);
    // ausgestellte Kotflügel
    for (const zr of [f.zv, f.zh]) { const r = Math.hypot(z - zr, y - f.yr) - f.R; if (r < 0.3) w += (f.wild ? 0.016 : 0.02) * (1 - auf(0, 0.3, Math.max(0, r))) * auf(1.25, 0.8, y / (f.yr + f.R)); }
    return w;
  };
  const FS = f.front, HS = f.hinten, sl = Math.sqrt(1 + FS.s * FS.s), hl = Math.sqrt(1 + HS.s * HS.s);
  const gbx = kurve([[Zh, f.hoch > 2 ? 0.01 : 0.11], [Zh + 0.6, f.hoch > 2 ? 0 : 0.045], [Zh + 1.4, 0], [Zv - 1.9, 0], [Zv - 1.3, 0.02], [Zv - 0.9, 0.055]]);
  f.unten = (x, y, z) => {
    const a = Math.abs(x), q = Math.min(1.25, a / B);
    const s = a - breiteBei(z, y), o = y - (deck(z) - 0.055 * q ** 2.6 + 0.012 * Math.exp(-(((a - 0.42) / 0.09) ** 2)) * auf(f.front.z - 0.1, f.front.z + 0.4, z));
    const v = z - (Zv - f.bogV * q ** 2.6 - pv(y)), h = Zh + f.bogH * q ** 2.6 + ph(y) - z;
    return smax(smax(smax(s, o, f.kSchulter), v, f.kVorn), h, f.kHeck);
  };
  f.oben = (x, y, z) => {
    const a = Math.abs(x), h = y - gurt(z);
    const s = (a - (f.gb - gbx(z) - f.neig * h - f.bauch * h * Math.abs(h))) * 0.965, d = y - (dach(z) - 0.05 * (a / 0.6) ** 2.4);
    const w = (z - (FS.z - (y - FS.y) * FS.s - FS.bog * (a / 0.7) ** 2.1)) / sl, r = (HS.z + (y - HS.y) * HS.s + HS.bog * (a / 0.7) ** 2.2 - z) / hl;
    // nach unten endet die Kabine im Wagenkasten, sonst liefen ihre schrägen Scheibenebenen unter Bug und Heck wieder heraus
    return smax(smax(smax(smax(s, d, f.kDach), w, 0.07), r, f.hoch > 2 ? 0.09 : 0.12), Math.min(FS.y, HS.y) - 0.1 - y, 0.03);
  };
  f.F = (x, y, z) => { const u = f.unten(x, y, z), o = f.oben(x, y, z); return Math.abs(u - o) < 0.09 ? smin(u, o, 0.09) : Math.min(u, o); };
  return f;
}
export function gefaelle(F, x, y, z) {
  const e = 0.0015, a = F(x + e, y, z) - F(x - e, y, z), b = F(x, y + e, z) - F(x, y - e, z), c = F(x, y, z + e) - F(x, y, z - e), l = Math.hypot(a, b, c) || 1;
  return [a / l, b / l, c / l];
}
/** von p längs d auf F = soll (erst grob nach außen tasten, dann Sekante) */
export function treffen(F, p, d, soll = 0) {
  let t0 = 0, f0 = F(p[0], p[1], p[2]) - soll, t1 = 0, f1 = f0;
  for (let i = 0; i < 60 && f1 < 0; i++) { t0 = t1; f0 = f1; t1 += Math.max(0.01, -f1 * 0.8); f1 = F(p[0] + d[0] * t1, p[1] + d[1] * t1, p[2] + d[2] * t1) - soll; }
  for (let i = 0; i < 9 && Math.abs(f1 - f0) > 1e-9; i++) {
    const t = t1 - f1 * (t1 - t0) / (f1 - f0), g = F(p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t) - soll;
    if (Math.abs(g) < 1e-6) { t1 = t; break; }
    if ((g < 0) === (f0 < 0)) { t0 = t; f0 = g; } else { t1 = t; f1 = g; }
  }
  return [p[0] + d[0] * t1, p[1] + d[1] * t1, p[2] + d[2] * t1];
}
/** Vieleck mit runden Ecken (nicht geschlossen), im Gegenuhrzeigersinn */
export function rundeck(p, radius = 0.02, ecke = 4) {
  const n = p.length, aus = [];
  for (let i = 0; i < n; i++) {
    const v = p[(i + n - 1) % n], c = p[i], w = p[(i + 1) % n], lv = Math.hypot(v[0] - c[0], v[1] - c[1]), lw = Math.hypot(w[0] - c[0], w[1] - c[1]);
    const r = Math.min(Array.isArray(radius) ? radius[i] : radius, lv * 0.45, lw * 0.45);
    if (r < 1e-4 || ecke < 1) { aus.push([c[0], c[1]]); continue; }
    const a = [c[0] + (v[0] - c[0]) / lv * r, c[1] + (v[1] - c[1]) / lv * r], b = [c[0] + (w[0] - c[0]) / lw * r, c[1] + (w[1] - c[1]) / lw * r];
    for (let k = 0; k <= ecke; k++) { const t = k / ecke, u = 1 - t; aus.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); }
  }
  let fl = 0; for (let i = 0; i < aus.length; i++) { const a = aus[i], b = aus[(i + 1) % aus.length]; fl += a[0] * b[1] - b[0] * a[1]; }
  return fl < 0 ? aus.reverse() : aus;
}
/** Umriss um d weiten (negativ: verengen), mit begrenzter Gehrung */
export function weiten(p, d) {
  const n = p.length;
  return p.map((c, i) => {
    const v = p[(i + n - 1) % n], w = p[(i + 1) % n]; let ax = c[0] - v[0], ay = c[1] - v[1], bx = w[0] - c[0], by = w[1] - c[1];
    const la = Math.hypot(ax, ay) || 1, lb = Math.hypot(bx, by) || 1; ax /= la; ay /= la; bx /= lb; by /= lb;
    let nx = ay + by, ny = -ax - bx; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    const k = Math.min(1.8, 1 / Math.max(0.3, nx * ay - ny * ax));
    return [c[0] + nx * d * k, c[1] + ny * d * k];
  });
}
