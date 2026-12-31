// Baut die sechs Raid-Autos in Headless Blender (Baku 0.7.5). Start über werkzeug/autos/bauen.sh; gleiches Skript ergibt gleiche Modelle.
// Arbeitsweise wie im Blechwerk: Die Hülle (huelle.mjs) wird als Netz aufgelegt und verdickt (Solidify), jedes Teil daraus mit einer
// Schablone gestanzt (Boolean) und an den Schnittkanten gefast (Bevel). So sind Fugen, Radhäuser, Fenster und Leuchten echte Geometrie.
// Gebaut wird die linke Hälfte (Rest spiegelt der Client beim Laden). Ergebnis: rohe Netze nach <root>/roh.bin und roh.json, die
// packen.mjs zum GLB macht. Nur einzelne Formen: wahl.json im root, z. B. {"formen":[0],"stufen":[0]}.
import { form, gefaelle, treffen, rundeck, weiten } from './huelle.mjs';

const S = { LACK: 0, KUNST: 1, GLANZ: 2, GUMMI: 3, REIFEN: 4, CHROM: 5, FELGE: 6, DUNKEL: 7, SITZ: 8, ARMATUR: 9, SCHILD: 10, ROTGLAS: 11, GELBGLAS: 12, SPIEGEL: 13,
  LINSE: 14, GITTER: 15, BREMSE: 16, ROST: 17, MOTOR: 18, ZIEGEL: 19, TAGLICHT: 20, INNEN: 21, RUECKLICHT: 22, TACHO: 23, SCHEIBE: 24, KLARGLAS: 25, LEUCHTE: 26 };
const T = { FEST: 0, RAD: 1, NABE: 5, HAUBE: 9, TUER: 10, LENKRAD: 12, KLAPPE: 13, STEIN: 14 };
const MITTE = -0.12; // die Hälfte reicht über die Mitte hinaus; packen.mjs schneidet bei x = 0

let wahl = { formen: [0, 1, 2, 3, 4, 5], stufen: [0, 1, 2] };
try { wahl = { ...wahl, ...JSON.parse(fs.read('wahl.json')) }; } catch { /* alle */ }
const liste = [], block = []; let versatz = 0;
const ablegen = (a) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); block.push(b); const o = versatz; versatz += b.length; return [o, a.length]; };

function netz(name, v, f) { const m = D.meshes.new(name); m.from_pydata(v, [], f); m.update(); const o = D.objects.new(name, m); C.scene.collection.objects.link(o); return o; }
/** Schablone: Umriss (Gegenuhrzeigersinn) längs einer Achse ausgezogen. x: Umriss in (z, y); y: (x, z); z: (x, y) */
function stempel(umriss, achse, a, b) {
  const n = umriss.length, v = [], ort = achse === 'x' ? (u, w, t) => [t, w, u] : achse === 'y' ? (u, w, t) => [u, t, w] : (u, w, t) => [u, w, t];
  for (const t of [a, b]) for (const p of umriss) v.push(ort(p[0], p[1], t));
  // (z, y, x) und (x, z, y) sind linkshändig, (x, y, z) rechtshändig
  const um = achse === 'z', f = [], unten = [...Array(n).keys()], oben = unten.map((i) => i + n);
  f.push(um ? [...unten].reverse() : unten, um ? oben : [...oben].reverse());
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; f.push(um ? [i, j, j + n, i + n] : [i + n, j + n, j, i]); }
  const o = netz('schablone', v, f); o.hide_render = true; return o;
}
const boole = (o, w, art) => { const m = o.modifiers.new('b', 'BOOLEAN'); m.object = w; m.operation = art; m.solver = 'MANIFOLD'; };

for (const nr of wahl.formen) for (const stufe of wahl.stufen) {
  const f = form(nr), fein = stufe === 0, fern = stufe === 2, B = f.B, Zv = f.lang / 2, Zh = -Zv, bus = f.hoch > 2, hy = f.wild ? 0.2 : bus ? 0.16 : 0;
  await ba.session.reset({ width: 64, height: 64, fps: 30 });
  const teile = [];
  const merke = (o, mat, teil = 0, w = {}) => { teile.push({ o, mat, teil, ...w }); return o; };

  // ---- Hülle als Netz: Strahlen aus einem Kern nach außen (Wandreihen, Bogen nach oben, Deckel)
  const cx = 0.42 * B / 0.9, cy = 0.45 + hy * 0.8, z0 = Zh + (bus ? 0.35 : 0.5), z1 = Zv - (bus ? 0.55 : 0.62);
  const nS = fein ? Math.round((z1 - z0) / 0.085) : fern ? 9 : Math.round((z1 - z0) / 0.17), nE = fein ? 11 : fern ? 2 : 5, nF = fein ? 6 : fern ? 1 : 3;
  // Stützwinkel dort dichter, wo sich das Blech krümmt (sonst werden Heckkanten und Dachrundung eckig)
  const verteilen = (ort, n) => {
    const p = [], w = [0], N = 160; for (let i = 0; i <= N; i++) p.push(ort(Math.PI / 2 * i / N));
    for (let i = 1; i <= N; i++) { const a = p[i - 1], b = p[i], g = gefaelle(f.F, ...a), h = gefaelle(f.F, ...b); w.push(w[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.09 + Math.acos(Math.min(1, g[0] * h[0] + g[1] * h[1] + g[2] * h[2])) / 0.19); }
    const aus = []; let j = 0; for (let k = 0; k <= n; k++) { const z = w[N] * k / n; while (j < N && w[j + 1] < z) j++; aus.push(Math.PI / 2 * Math.min(1, (j + (z - w[j]) / Math.max(1e-9, w[Math.min(N, j + 1)] - w[j])) / N)); } aus[n] = Math.PI / 2; return aus;
  };
  const wV = verteilen((a) => treffen(f.F, [cx, 0.6 + hy, z1], [Math.sin(a), 0, Math.cos(a)]), nE), wH = verteilen((a) => treffen(f.F, [cx, 0.6 + hy, z0], [Math.cos(a), 0, -Math.sin(a)]), nE);
  const huellen = new Map();
  function huelle(d) {
    if (huellen.has(d)) return huellen.get(d);
    const st = [];
    for (let i = 0; i < nF; i++) st.push([MITTE + (cx - MITTE) * i / nF, z1, 0, 1]);
    for (const a of wV) st.push([cx, z1, Math.sin(a), Math.cos(a)]);
    for (let i = 1; i < nS; i++) st.push([cx, z1 + (z0 - z1) * i / nS, 1, 0]);
    for (const a of wH) st.push([cx, z0, Math.cos(a), -Math.sin(a)]);
    for (let i = nF - 1; i >= 0; i--) st.push([MITTE + (cx - MITTE) * i / nF, z0, 0, -1]);
    const kn = (fein ? [0, 0.05, 0.1, 0.16, 0.22, 0.29, 0.37, 0.45] : fern ? [0, 0.45] : [0, 0.12, 0.45]).map((t) => f.sockel + (cy - f.sockel) * t / 0.45);
    const phi = verteilen((a) => treffen(f.F, [cx, cy, bus ? 0.2 : -0.3], [Math.cos(a), Math.sin(a), 0]), fein ? (bus ? 38 : 30) : fern ? 5 : 13).slice(1, -1);
    const reihen = [...kn.map((y) => [y, 0]), ...phi.map((p) => [cy, p])], v = [], fl = [], nR = reihen.length;
    for (const s of st) for (const [y, p] of reihen) v.push(treffen(f.F, [s[0], y, s[1]], [s[2] * Math.cos(p), Math.sin(p), s[3] * Math.cos(p)], d));
    // Deckel: senkrechte Strahlen über dem Kern; sein Rand schließt an die Säulen an
    const xs = [], zs = []; for (let i = 0; i <= nF; i++) xs.push(MITTE + (cx - MITTE) * i / nF); for (let i = 0; i <= nS; i++) zs.push(z1 + (z0 - z1) * i / nS);
    const deckel = zs.map((z) => xs.map((x) => { v.push(treffen(f.F, [x, cy, z], [0, 1, 0], d)); return v.length - 1; }));
    for (let i = 0; i + 1 < st.length; i++) for (let j = 0; j + 1 < nR; j++) fl.push([i * nR + j, (i + 1) * nR + j, (i + 1) * nR + j + 1, i * nR + j + 1]);
    const ueber = (i) => deckel[zs.findIndex((z) => Math.abs(z - st[i][1]) < 1e-6)][xs.findIndex((x) => Math.abs(x - st[i][0]) < 1e-6)];
    for (let i = 0; i + 1 < st.length; i++) { const a = i * nR + nR - 1, b = a + nR, c = ueber(i + 1), e = ueber(i); fl.push(c === e ? [a, b, c] : [a, b, c, e]); }
    for (let i = 0; i < nS; i++) for (let j = 0; j < nF; j++) fl.push([deckel[i][j], deckel[i][j + 1], deckel[i + 1][j + 1], deckel[i + 1][j]]);
    const m = D.meshes.new('huelle'); m.from_pydata(v, [], fl); m.update(); huellen.set(d, m); return m;
  }
  /** Teil aus der Hülle stanzen: nur = Schablone, die übrig bleibt (Schnitt), weg = Ausschnitte; d = Abstand zur Außenhaut */
  function blech(name, mat, { teil = 0, d = 0, dicke = 0.022, nur = null, weg = [], fase = 0.0028, innen = null, ...w } = {}) {
    const o = D.objects.new(name, huelle(d)); C.scene.collection.objects.link(o);
    const s = o.modifiers.new('dick', 'SOLIDIFY'); s.thickness = dicke; s.offset = -1; s.use_rim = true;
    if (nur) boole(o, nur, 'INTERSECT');
    for (const x of weg) boole(o, x, 'DIFFERENCE');
    if (fase && fein) { const b = o.modifiers.new('fase', 'BEVEL'); b.width = fase; b.segments = 2; b.limit_method = 'ANGLE'; b.angle_limit = 0.8; b.use_clamp_overlap = true; }
    return merke(o, mat, teil, { d, dicke, innen, name, ...w });
  }
  const E = (p, r = 0.03) => rundeck(p, r, fein ? 4 : fern ? 0 : 1);

  // ---- Maße und Umrisse
  const zVorn = (x, y) => treffen(f.F, [x, y, 0.5], [0, 0, 1])[2], zHinten = (x, y) => treffen(f.F, [x, y, -0.5], [0, 0, -1])[2], xBei = (z, y) => treffen(f.F, [0, y, z], [1, 0, 0])[0];
  const FS = f.front, HS = f.hinten, zW = (y) => FS.z - FS.bog * 0.95 - (y - FS.y) * FS.s, yo = (z) => f.dach_(z) - (bus ? 0.17 : 0.108), gurt = (z) => f.gurt_(z) + 0.012;
  const reihe = (a, b, n, g) => Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n; return [t, g(t)]; });
  const nK = fein ? 6 : fern ? 1 : 3;
  let zA = 0.2; for (let i = 0; i < 12; i++) zA = zW(yo(zA)) - (bus ? 0.17 : 0.12);
  let zAu = 0.8; for (let i = 0; i < 8; i++) zAu = zW(gurt(zAu)) - (bus ? 0.2 : 0.15);
  const zb = f.saeuleB, ze = f.fensterEnde, halb = bus ? 0.06 : 0.045;
  const fensterV = [...reihe(zb + halb, zAu, nK, gurt), ...reihe(zA, zb + halb, nK, yo)];
  const fensterH = bus ? null : [...reihe(ze, zb - halb, nK, gurt), ...reihe(zb - halb, ze + f.neigC, nK, yo)];
  const dreieck = f.dreieck ? [...reihe(f.dreieck[1], f.dreieck[0], nK, gurt), ...reihe(f.dreieck[0], f.dreieck[1] + 0.13, nK, yo)] : null;
  const ys = f.sockel + (f.wild ? 0.13 : 0.1), rT = f.R + 0.06;
  // beim Transporter sitzt die Vordertür über dem Radlauf und folgt ihm
  const bogenV = []; if (bus) { const am = Math.acos((f.tuerV - 0.02 - f.zv) / rT); for (let i = 0; i <= nK; i++) { const a = Math.PI - 0.12 + (am - Math.PI + 0.12) * i / nK; bogenV.push([f.zv + rT * Math.cos(a), f.yr + rT * Math.sin(a)]); } }
  const tuerV = E([[zb, ys], ...(bus ? [[f.zv - rT - 0.005, ys], ...bogenV] : [[f.tuerV - 0.035, ys], [f.tuerV - 0.01, ys + 0.2]]), [f.tuerV, gurt(f.tuerV) - 0.12], [f.tuerV - 0.02, gurt(f.tuerV) - 0.045], [zAu + 0.06, gurt(zAu) - 0.012], [zA + 0.035, yo(zA) + 0.036], ...reihe(zA - 0.12, zb, nK, (z) => yo(z) + 0.036)], 0.05);
  const bogen = []; if (f.tueren === 4) { const am = Math.min(1.25, Math.acos(Math.min(1, Math.max(-1, (ze - 0.02 - f.zh) / rT)))); for (let i = nK; i >= 0; i--) { const a = 0.12 + (am - 0.12) * i / nK; bogen.push([f.zh + rT * Math.cos(a), f.yr + rT * Math.sin(a)]); } }
  const tuerH = f.tueren === 4 ? E([[zb - 0.0001, ys], [zb, yo(zb) + 0.036], ...reihe(zb - 0.12, ze + f.neigC - 0.03, nK, (z) => yo(z) + 0.036), [ze - 0.05, gurt(ze) + 0.03], [ze - 0.05, gurt(ze) - 0.05], ...bogen, [f.zh + rT + 0.005, ys]], 0.035)
    : bus ? E([[f.tuerH, ys], [zb - 0.1, ys], [zb - 0.1, 1.98], [f.tuerH, 1.98]], 0.06) : null;
  const xh = B - 0.175, xc = Math.min(xh, f.gb - 0.075), haubeV = Zv - (bus ? 0.17 : 0.185), zc = FS.z + (bus ? 0.045 : 0.075), cw = (x) => zc - FS.bog * (Math.abs(x) / 0.7) ** 2.1;
  const haube = E([[MITTE - 0.05, cw(0)], ...reihe(0.2, xc, nK, cw), [xh, zc - 0.13], [xh - 0.005, (zc + haubeV) / 2], [xh - 0.045, haubeV - 0.21], [xh - 0.14, haubeV - 0.085], [0.32, haubeV - 0.02], [MITTE - 0.05, haubeV]], 0.035);
  const LH = { y: 0.6 + hy, h: f.wild ? 0.105 : bus ? 0.17 : 0.095 };
  const leuchteV = E([[0.4 * B, LH.y + 0.012], [0.62 * B, LH.y], [B - 0.055, LH.y + 0.065], [B - 0.045, LH.y + LH.h + 0.06], [B - 0.1, LH.y + LH.h + 0.05], [0.42 * B, LH.y + LH.h - 0.012]], 0.02);
  const grill = E([[MITTE - 0.05, LH.y - 0.02], [0.33 * B, LH.y - 0.015], [0.375 * B, LH.y + 0.015], [0.39 * B, LH.y + LH.h - 0.02], [0.36 * B, LH.y + LH.h - 0.005], [MITTE - 0.05, LH.y + LH.h - 0.002]], 0.02);
  const uy = f.sockel + 0.075, einlass = E([[MITTE - 0.05, uy], [0.5 * B, uy], [0.56 * B, uy + 0.03], [0.5 * B, uy + 0.15], [MITTE - 0.05, uy + 0.155]], 0.025);
  const nebel = E([[0.66 * B, uy + 0.03], [0.82 * B, uy + 0.055], [0.86 * B, uy + 0.17], [0.7 * B, uy + 0.12]], 0.02);
  const hyh = f.wild ? 0.14 : bus ? 0.12 : 0, RL = f.heckArt === 'stufe' ? [[0.44 * B, 0.8], [B - 0.03, 0.775], [B - 0.02, 0.925], [0.75 * B, 0.945], [0.46 * B, 0.9]]
    : bus ? [[B - 0.15, 0.95], [B - 0.02, 0.95], [B - 0.02, 1.36], [B - 0.135, 1.36]] : f.reling && !f.wild ? [[0.56 * B, 0.77], [B - 0.03, 0.75], [B - 0.04, 1.0], [B - 0.17, 1.06], [B - 0.21, 0.9], [0.57 * B, 0.87]] : [[0.55 * B, 0.77 + hyh], [B - 0.03, 0.735 + hyh], [B - 0.035, 0.93 + hyh], [B - 0.14, 0.955 + hyh], [0.58 * B, 0.9 + hyh]];
  const leuchteH = E(RL, 0.022);
  const st = f.heckArt === 'stufe', yk = 0.605 + hyh * 0.8, dH = f.dach_(Zh + 0.42);
  const klappe = bus ? E([[0.0025, 0.5], [B - 0.17, 0.5], [B - 0.175, 1.98], [0.0025, 2.0]], 0.04) : st ? E([[MITTE - 0.05, yk + 0.02], [0.4 * B, yk + 0.03], [0.425 * B, 0.78], [0.425 * B, 0.93], [0.73 * B, 0.965], [0.73 * B, 1.4], [MITTE - 0.05, 1.4]], 0.03)
    : E([[MITTE - 0.05, yk], [0.62 * B, yk + 0.005], [0.69 * B, yk + 0.07], [0.7 * B, RL[RL.length - 1][1] + 0.06], [B - 0.165, gurt(Zh) + 0.03], [0.62, dH - 0.09], [0.55, dH - 0.02], [MITTE - 0.05, dH - 0.005]], 0.04);
  const klappeTiefe = bus ? [Zh - 0.1, Zh + 0.2] : st ? [Zh - 0.1, HS.z - 0.015] : [Zh - 0.1, Zh + 0.75];
  const kreis = (z, r, n = fein ? 40 : fern ? 10 : 20) => Array.from({ length: n }, (_, i) => [z + r * Math.cos(2 * Math.PI * i / n), f.yr + r * Math.sin(2 * Math.PI * i / n)]);
  // Scheiben: Umriss von oben (flach liegende) oder von hinten (steile)
  const hw = f.dach_(zA + 0.12) - (bus ? 0.14 : 0.075), glasX = (y, z) => f.gb - 0.035 - f.neig * (y - f.gurt_(z)) - f.bauch * (y - f.gurt_(z)) ** 2;
  const wZ = (x, y) => FS.z - (y - FS.y) * FS.s - FS.bog * (Math.abs(x) / 0.7) ** 2.1;
  const wx0 = glasX(FS.y, FS.z - 0.3) - 0.085, wx1 = glasX(hw, zA) - 0.05;
  const scheibeV = E([...reihe(MITTE - 0.05, wx0, nK, (x) => wZ(x, FS.y + 0.045)), ...reihe(wx1, MITTE - 0.05, nK, (x) => wZ(x, hw))], 0.035);
  const hyu = HS.y + (bus ? 0.12 : 0.045), hyo = st ? 1.335 : bus ? 1.75 : dH - 0.085, hx0 = glasX(hyu, HS.z + 0.3) - (bus ? 0.2 : 0.13), hx1 = glasX(hyo, Zh + 0.6) - (bus ? 0.2 : 0.11);
  const hZ = (x, y) => HS.z + (y - HS.y) * HS.s + HS.bog * (Math.abs(x) / 0.7) ** 2.2;
  const scheibeH = st ? E([...reihe(hx0, MITTE - 0.05, nK, (x) => hZ(x, hyu)), ...reihe(MITTE - 0.05, hx1, nK, (x) => hZ(x, hyo))], 0.035)
    : bus ? E([[0.07, hyu], [hx0, hyu], [hx1, hyo], [0.07, hyo]], 0.05) : E([[MITTE - 0.05, hyu], [hx0, hyu + 0.015], [hx1, hyo - 0.01], [MITTE - 0.05, hyo + 0.01]], 0.045);

  const X = [0.3, B + 0.4], ZV = [0.6, Zv + 0.3], ZH = [Zh - 0.3, Zh + (bus ? 0.22 : st ? 0.3 : 0.38)], fu = 0.0036;
  const radV = stempel(kreis(f.zv, f.R), 'x', ...X), radH = stempel(kreis(f.zh, f.R), 'x', ...X);
  const loch = (u, w, art, r) => stempel(w ? weiten(u, w) : u, art, ...r);
  const oV = E(fensterV, 0.03), oH = fensterH && E(fensterH, 0.035), oD = dreieck && E(dreieck, 0.035);
  const sV = ['y', [bus ? 1.0 : 0.75, f.hoch + 0.3]], sH = st ? sV : ['z', [Zh - 0.3, bus ? Zh + 0.3 : Zh + 0.8]];
  const lochV = loch(scheibeV, 0, ...sV), lochH = loch(scheibeH, 0, ...sH), lFV = loch(oV, 0, 'x', X), lFH = oH && loch(oH, 0, 'x', X), lFD = oD && loch(oD, 0, 'x', X);

  if (!fern) {
    // ---- Blech
    const grenze = [f.zv + f.R * 0.86, f.yr + f.R * 0.55], zl = zVorn(B - 0.055, LH.y + 0.06);
    const stossV = E([[Zv + 0.4, -0.1], [Zv + 0.4, LH.y - 0.032], [zl + 0.1, LH.y - 0.02], [zl, LH.y + 0.035], [grenze[0] - 0.05, grenze[1] + 0.05], [f.zv, grenze[1] - 0.05], [f.zv, -0.1]], 0.02);
    const hg = [f.zh - f.R * 0.86, f.yr + f.R * 0.55], stossH = E([[Zh - 0.4, -0.1], [f.zh, -0.1], [f.zh, hg[1] - 0.05], [hg[0] + 0.05, hg[1] + 0.06], [Zh + 0.3, yk - 0.012], [Zh - 0.4, yk - 0.012]], 0.02);
    const XX = [-0.5, B + 0.4], kSt = stempel(weiten(tuerV, fu), 'x', ...X), ausV = [loch(leuchteV, 0.003, 'z', ZV), loch(grill, 0, 'z', ZV), loch(einlass, 0, 'z', ZV), loch(nebel, 0, 'z', ZV)], ausH = [loch(leuchteH, 0.003, 'z', ZH)];
    const tH = tuerH && stempel(weiten(tuerH, fu), 'x', ...X), hb = stempel(weiten(haube, fu), 'y', 0.3, 1.7), kl = stempel(weiten(klappe, fu), 'z', klappeTiefe[0] - 0.1, klappeTiefe[1] + fu);
    const windlauf = E([...reihe(MITTE - 0.05, xc - 0.01, nK, (x) => cw(x) + 0.002), ...reihe(wx0 + 0.02, MITTE - 0.05, nK, (x) => wZ(x, FS.y + 0.05) - 0.012)], 0.01);
    const weg = [radV, radH, kSt, hb, kl, lochV, ...ausV, ...ausH, loch(windlauf, 0.001, 'y', [0.6, 1.9]), stempel(weiten(stossV, fu), 'x', ...XX), stempel(weiten(stossH, fu), 'x', ...XX)];
    if (tH) weg.push(tH); else weg.push(lFH);
    if (lFD) weg.push(lFD); if (st) weg.push(lochH);
    blech('rumpf', S.LACK, { weg });
    blech('stossV', S.LACK, { nur: stempel(stossV, 'x', ...XX), weg: [radV, ...ausV] });
    blech('stossH', S.LACK, { nur: stempel(stossH, 'x', ...XX), weg: [radH, ...ausH] });
    blech('tuerV', S.LACK, { teil: T.TUER, nur: stempel(tuerV, 'x', ...X), weg: [lFV], innen: S.ARMATUR });
    if (tuerH) blech('tuerH', S.LACK, { nur: stempel(tuerH, 'x', ...X), weg: bus ? [] : [lFH], innen: S.ARMATUR });
    blech('haube', S.LACK, { teil: T.HAUBE, nur: stempel(haube, 'y', 0.3, 1.7), innen: S.INNEN });
    blech('klappe', S.LACK, { teil: T.KLAPPE, nur: stempel(klappe, 'z', ...klappeTiefe), weg: st ? ausH : [lochH, ...ausH], innen: S.INNEN });
    blech('windlauf', S.KUNST, { d: -0.012, dicke: 0.012, nur: loch(windlauf, 0.012, 'y', [0.6, 1.9]), fase: 0 });
    // ---- Scheiben: Gummi- oder Keramikrand und Glas
    const rand = (name, u, art, r, mat, breit, w = {}) => blech(name, mat, { d: -0.002, dicke: 0.012, nur: loch(u, 0.0005, art, r), weg: [loch(u, -breit, art, r)], fase: 0.0015, ...w });
    const glas = (name, u, art, r, breit, mat = S.SCHEIBE, w = {}) => blech(name, mat, { d: -0.006, dicke: 0.004, nur: loch(u, -breit + 0.004, art, r), fase: 0, ...w });
    rand('randV', scheibeV, ...sV, S.GLANZ, 0.028); glas('glasV', scheibeV, ...sV, 0.028);
    rand('randH', scheibeH, ...sH, S.GLANZ, 0.026, { teil: st ? 0 : T.KLAPPE }); glas('glasH', scheibeH, ...sH, 0.026, S.SCHEIBE, { teil: st ? 0 : T.KLAPPE });
    rand('randFV', oV, 'x', X, S.GUMMI, 0.014, { teil: T.TUER }); glas('glasFV', oV, 'x', X, 0.014, S.SCHEIBE, { teil: T.TUER });
    if (oH) { rand('randFH', oH, 'x', X, S.GUMMI, 0.014); glas('glasFH', oH, 'x', X, 0.014); }
    if (oD) { rand('randD', oD, 'x', X, S.GUMMI, 0.014); glas('glasD', oD, 'x', X, 0.014); }
    // B-Säule glänzend schwarz, Zierleiste am Gurt
    blech('saeuleB', S.GLANZ, { d: 0.0015, dicke: 0.006, nur: stempel([[zb - halb + 0.004, gurt(zb) + 0.004], [zb + halb - 0.004, gurt(zb) + 0.004], [zb + halb - 0.004, yo(zb) - 0.002], [zb - halb + 0.004, yo(zb) - 0.002]], 'x', ...X), weg: f.tueren === 4 ? [stempel([[zb - 0.003, 0.5], [zb + 0.003, 0.5], [zb + 0.003, 2.3], [zb - 0.003, 2.3]], 'x', ...X)] : [], fase: 0.001 });
    const leiste = (a, b) => rundeck([...reihe(a, b, nK, (z) => f.gurt_(z) - 0.008), ...reihe(b, a, nK, (z) => f.gurt_(z) + 0.011)], 0, 0), zier = f.wild || nr === 2 ? S.CHROM : S.GLANZ;
    blech('leisteV', zier, { teil: T.TUER, d: 0.005, dicke: 0.012, nur: stempel(leiste(zb + 0.004, zAu + 0.03), 'x', ...X), fase: 0.002 });
    if (oH) blech('leisteH', zier, { d: 0.005, dicke: 0.012, nur: stempel(leiste((oD ? f.dreieck[1] : ze) - 0.02, zb - 0.004), 'x', ...X), fase: 0.002 });
    // ---- Kunststoff unten: Schweller, Schürzen, beim Geländewagen auch die Radläufe
    const tief = f.sockel + (f.wild ? 0.075 : 0.045);
    blech('schweller', S.KUNST, { d: 0.004, dicke: 0.02, nur: stempel([[f.zh + f.R, -0.1], [f.zv - f.R, -0.1], [f.zv - f.R, tief + 0.02], [f.zh + f.R, tief + 0.02]], 'x', ...X), weg: [radV, radH] });
    blech('schuerzeV', S.KUNST, { d: 0.005, dicke: 0.02, nur: stempel(E([[MITTE - 0.05, -0.1], [B + 0.1, -0.1], [B + 0.1, tief + 0.01], [0.66 * B, tief + 0.012], [0.55 * B, uy - 0.012], [MITTE - 0.05, uy - 0.012]], 0.012), 'z', f.zv + 0.1, Zv + 0.3), weg: [radV, ausV[2]] });
    const yhs = f.sockel + (f.wild ? 0.2 : 0.14);
    blech('schuerzeH', S.KUNST, { d: 0.005, dicke: 0.02, nur: stempel(E([[MITTE - 0.05, -0.1], [B + 0.1, -0.1], [B + 0.1, tief + 0.01], [0.72 * B, tief + 0.02], [0.6 * B, yhs], [MITTE - 0.05, yhs + 0.01]], 0.02), 'z', Zh - 0.3, f.zh - 0.1), weg: [radH] });
    if (f.wild) for (const [n, z, r] of [['laufV', f.zv, radV], ['laufH', f.zh, radH]]) blech(n, S.KUNST, { d: 0.008, dicke: 0.022, nur: stempel(kreis(z, f.R + 0.055), 'x', ...X), weg: [r, stempel([[z - 1, -1], [z + 1, -1], [z + 1, 0.2], [z - 1, 0.2]], 'x', ...X)] });
    // ---- Leuchten: Topf, Rückwand, Lichtband, Deckglas
    const topf = (name, u, r, tiefe, matW, matR) => { blech(name + 'W', matW, { d: -0.004, dicke: tiefe, nur: loch(u, 0.003, 'z', r), weg: [loch(u, -0.004, 'z', r)], fase: 0 }); blech(name + 'R', matR, { d: -tiefe, dicke: 0.004, nur: loch(u, 0.002, 'z', r), fase: 0 }); };
    topf('leuchteV', leuchteV, ZV, 0.075, S.GLANZ, S.LEUCHTE); glas('klarV', leuchteV, 'z', ZV, 0.0, S.KLARGLAS);
    blech('tagV', S.TAGLICHT, { d: -0.02, dicke: 0.02, nur: stempel(weiten(leuchteV, -0.012), 'z', ...ZV), weg: [stempel(weiten(leuchteV, -0.012).map((p) => [p[0], p[1] + 0.02]), 'z', ...ZV)], fase: 0 });
    topf('leuchteH', leuchteH, ZH, 0.045, S.GLANZ, S.ROTGLAS); glas('klarH', leuchteH, 'z', ZH, 0.0, S.RUECKLICHT);
    blech('bandH', S.ROTGLAS, { d: -0.018, dicke: 0.012, nur: stempel(weiten(leuchteH, -0.012), 'z', ...ZH), weg: [stempel(weiten(leuchteH, -0.028), 'z', ...ZH)], fase: 0, rot: 1 });
    // ---- Grill und Einlässe
    topf('grill', grill, ZV, 0.05, S.GLANZ, S.GITTER); topf('einlass', einlass, ZV, 0.06, S.KUNST, S.GITTER); topf('nebel', nebel, ZV, 0.04, S.KUNST, S.KUNST);
    const balken = (n, mat, x, y, h, d, tiefe) => blech(n, mat, { d, dicke: tiefe, nur: stempel([[MITTE - 0.05, y - h], [x, y - h], [x, y + h], [MITTE - 0.05, y + h]], 'z', ...ZV), fase: 0.002 });
    const n = f.wild ? 3 : bus ? 5 : 2; for (let i = 0; i < n; i++) balken('steg' + i, zier, B * 0.385, LH.y - 0.012 + LH.h * (i + 0.6) / n, 0.006, -0.008, 0.018);
    balken('stegU', S.KUNST, B * 0.54, uy + 0.078, 0.008, -0.006, 0.02);
    if (fein) blech('grillrahmen', zier, { d: 0.0035, dicke: 0.015, nur: loch(grill, 0.007, 'z', ZV), weg: [loch(grill, -0.002, 'z', ZV)], fase: 0.0015 });
    // ---- einfache Körper: gefaster Quader, Drehkörper
    const quader = (name, mat, m, g, r, w = {}) => {
      const [a, b, c] = g.map((q) => q / 2), v = []; for (const z of [-c, c]) for (const y of [-b, b]) for (const x of [-a, a]) v.push([m[0] + x * (1 + (w.keil ?? 0) * y / b), m[1] + y, m[2] + z + y * (w.lehne ?? 0)]);
      const o = netz(name, v, [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]);
      const q = o.modifiers.new('rund', 'BEVEL'); q.width = r; q.segments = fein ? (w.seg ?? 3) : 1; q.limit_method = 'NONE'; q.use_clamp_overlap = true; return merke(o, mat, w.teil ?? 0, { name, frei: 1, nurLinks: w.nurLinks });
    };
    const dreh = (name, mat, m, profil, achse, seg, w = {}) => {
      const v = [], fl = [], k = profil.length; for (let i = 0; i < seg; i++) { const a = 2 * Math.PI * i / seg, c = Math.cos(a), s = Math.sin(a); for (const [r, h] of profil) v.push(achse === 'x' ? [m[0] + h, m[1] + r * s, m[2] + r * c] : [m[0] + r * c, m[1] + r * s, m[2] + h]); }
      for (let i = 0; i < seg; i++) for (let j = 0; j + 1 < k; j++) { const i2 = (i + 1) % seg; fl.push([i * k + j, i2 * k + j, i2 * k + j + 1, i * k + j + 1]); }
      return merke(netz(name, v, fl), mat, w.teil ?? 0, { name, frei: 1, achse, um: m });
    };
    for (const [i, x] of [0.53 * B, 0.69 * B].entries()) { const y = LH.y + LH.h * 0.5 + 0.02 + i * 0.012, z = zVorn(x, y) - 0.045, r = Math.min(0.034, LH.h * 0.32); dreh('linse' + i, S.LINSE, [x, y, z], [[0.0004, 0.014], [r * 0.5, 0.011], [r * 0.85, 0.003], [r * 0.95, -0.004]], 'z', fein ? 16 : 8); dreh('fassung' + i, S.CHROM, [x, y, z], [[r * 0.95, -0.002], [r * 1.02, 0.008], [r * 1.18, 0.007], [r * 1.25, -0.03]], 'z', fein ? 16 : 8); }
    // Außenspiegel
    const zS = zAu + 0.03, yS = gurt(zS) + 0.075 + (bus ? 0.1 : 0), xS = xBei(zS, gurt(zS) - 0.02), gS = bus ? [0.19, 0.3, 0.1] : f.wild ? [0.22, 0.155, 0.12] : [0.2, 0.125, 0.11];
    quader('spiegel', S.LACK, [xS + 0.115, yS + 0.01, zS - 0.01], gS, 0.045, { teil: T.TUER, keil: -0.1, seg: 4 });
    quader('spiegelfuss', S.KUNST, [xS + 0.02, yS - 0.055, zS], [0.12, 0.035, 0.075], 0.014, { teil: T.TUER });
    quader('spiegelglas', S.SPIEGEL, [xS + 0.115, yS + 0.01, zS - 0.01 - gS[2] / 2 + 0.004], [gS[0] - 0.04, gS[1] - 0.035, 0.012], 0.004, { teil: T.TUER, seg: 1 });
    // Türgriffe in einer Mulde
    const griff = (g, z, teil) => { const y = gurt(z) - (bus ? 0.16 : 0.125), x = xBei(z, y); quader(g, bus ? S.KUNST : S.LACK, [x + 0.016, y, z], [0.02, 0.024, 0.19], 0.009, { teil }); quader(g + 'm', S.DUNKEL, [x - 0.004, y - 0.006, z + 0.005], [0.012, 0.04, 0.13], 0.005, { teil, seg: 1 }); };
    griff('griffV', zb + 0.16, T.TUER); if (f.tueren === 4) griff('griffH', ze + 0.17, 0); if (bus) griff('griffH', zb - 0.28, 0);
    // Scheibenwischer (liegen auf der Scheibe)
    if (fein) for (const [i, xa, xe, ya, ye] of [[0, 0.62, 0.1, 0.055, 0.075], [1, 0.02, -0.11, 0.05, 0.06]]) {
      const v = [], fl = [], k = 10; for (let q = 0; q <= k; q++) { const x = xa + (xe - xa) * q / k, y = FS.y + ya + (ye - ya) * q / k, p = treffen(f.F, [x, y - 0.2, wZ(x, y)], [0, 1, 0], 0.006); v.push([p[0], p[1] - 0.004, p[2] - 0.007], [p[0], p[1] + 0.014, p[2]], [p[0], p[1] - 0.004, p[2] + 0.007]); }
      for (let q = 0; q < k; q++) for (let j = 0; j < 3; j++) { const a = q * 3 + j, b = q * 3 + (j + 1) % 3; fl.push([a, b, b + 3, a + 3]); }
      merke(netz('wischer' + i, v, fl), S.KUNST, 0, { name: 'wischer' + i, frei: 1 });
    }
    // Dachreling, Kennzeichen, Auspuff, Antenne, Spoiler
    if (f.reling) {
      const v = [], fl = [], k = fein ? 16 : 6, za = zA - 0.06, ze2 = f.dreieck[1] + 0.02;
      for (let q = 0; q <= k; q++) { const t = q / k, z = za + (ze2 - za) * t, x = f.gb - f.neig * (f.dach_(z) - f.gurt_(z)) - 0.09, y = treffen(f.F, [x, 0.9, z], [0, 1, 0])[1] + 0.036 * Math.min(1, Math.min(t, 1 - t) * 12) - 0.004; for (const [a, b] of [[-0.014, 0], [-0.008, 0.013], [0.008, 0.013], [0.014, 0], [0.006, -0.012], [-0.006, -0.012]]) v.push([x + a, y + b, z]); }
      for (let q = 0; q < k; q++) for (let j = 0; j < 6; j++) { const a = q * 6 + j, b = q * 6 + (j + 1) % 6; fl.push([a, b, b + 6, a + 6]); }
      merke(netz('reling', v, fl), f.wild ? S.CHROM : S.KUNST, 0, { name: 'reling', frei: 1 });
    }
    quader('schildV', S.SCHILD, [0, uy + 0.225 + (f.wild ? 0.02 : 0), zVorn(0, uy + 0.225) + 0.008], [0.52, 0.11, 0.008], 0.002, { seg: 1 });
    { const y = bus ? 0.42 : st ? 0.7 : yk + 0.13; quader('schildH', S.SCHILD, [0, y, zHinten(0, y) - 0.006], [0.52, 0.11, 0.008], 0.002, { teil: bus ? 0 : T.KLAPPE, seg: 1 }); if (!bus) quader('griffleiste', zier, [0, y + 0.085, zHinten(0, y + 0.085) - 0.004], [0.64, 0.028, 0.03], 0.008, { teil: T.KLAPPE }); }
    dreh('auspuff', S.CHROM, [0.5 * B, f.sockel + 0.045, zHinten(0.5 * B, f.sockel + 0.05) - 0.012], [[0.03, 0.12], [0.034, 0], [0.028, 0.002], [0.026, 0.1], [0.001, 0.1]], 'z', fein ? 14 : 8);
    if (fein) { const zf = Zh + (bus ? 1.6 : st ? 1.25 : 0.62); quader('antenne', S.LACK, [0, f.dach_(zf) + 0.018, zf], [0.03, 0.05, 0.13], 0.012, { lehne: -0.9 }); }
    if (!st && !bus) { const zz = zHinten(0, dH - 0.03); blech('spoiler', S.LACK, { teil: T.KLAPPE, d: 0.022, dicke: 0.03, nur: stempel(E([[MITTE - 0.05, dH - 0.055], [0.56, dH - 0.065], [0.565, dH - 0.03], [MITTE - 0.05, dH - 0.012]], 0.01), 'z', Zh - 0.3, zz + 0.16), fase: 0.006 }); quader('bremsleuchte', S.ROTGLAS, [0, dH - 0.045, zz - 0.024], [0.3, 0.014, 0.01], 0.003, { teil: T.KLAPPE, seg: 1 }); }
    // ---- Unterseite, Radhäuser, Motorraum
    { const v = [], fl = [], k = 10; for (let q = 0; q <= k; q++) { const z = Zh + 0.12 + (f.lang - 0.24) * q / k; let w = xBei(z, f.sockel + 0.03) - 0.02; for (const zr of [f.zv, f.zh]) if (Math.abs(z - zr) < f.R + 0.02) w = Math.min(w, f.spur / 2 - 0.14); v.push([MITTE, f.sockel + 0.02, z], [w, f.sockel + 0.02, z]); } for (let q = 0; q < k; q++) fl.push([q * 2 + 1, q * 2 + 3, q * 2 + 2, q * 2]); merke(netz('boden', v, fl), S.DUNKEL, 0, { name: 'boden', frei: 1, blick: [0, -1, 0] }); }
    for (const [h, z] of [['hausV', f.zv], ['hausH', f.zh]]) {
      const v = [], fl = [], m = fein ? 18 : 8, xi = f.spur / 2 - 0.16; for (let q = 0; q <= m; q++) { const a = -0.25 + (Math.PI + 0.5) * q / m, y = Math.max(f.sockel, f.yr + (f.R + 0.004) * Math.sin(a)), zz = z + (f.R + 0.004) * Math.cos(a); v.push([xi, y, zz], [xBei(zz, Math.max(y, f.sockel + 0.02)) - 0.012, y, zz], [xi, f.yr, z]); }
      for (let q = 0; q < m; q++) fl.push([q * 3, q * 3 + 1, q * 3 + 4, q * 3 + 3], [q * 3, q * 3 + 3, q * 3 + 2]); merke(netz(h, v, fl), S.DUNKEL, 0, { name: h, frei: 1, zur: [0.72, f.yr, z] });
    }
    const zm = (zc + haubeV) / 2, yM = f.deck_(zm) - 0.13; quader('motor', S.MOTOR, [0.02, yM - 0.12, zm + 0.03], [0.62, 0.22, bus ? 0.25 : 0.42], 0.03); quader('batterie', S.KUNST, [0.46, yM - 0.05, zm - 0.1], [0.2, 0.18, 0.17], 0.01, { seg: 1 });
    quader('motorwanne', S.DUNKEL, [0.21, yM - 0.3, zm], [0.64, 0.03, haubeV - zc + 0.05], 0.004, { seg: 1 });
    // ---- Innenraum (Sitze dort, wo sitzPunkt() die Figuren hinsetzt)
    const sl = bus ? 1.0 : 0, sy = bus ? 0.42 : f.wild ? 0.2 : 0, sitz = (g, x, z, b) => { quader(g + 'p', S.SITZ, [x, 0.42 + sy, z + 0.16], [b, 0.15, 0.5], 0.05); quader(g + 'l', S.SITZ, [x, 0.72 + sy, z - 0.14], [b - 0.03, 0.56, 0.13], 0.05, { lehne: -0.24 }); quader(g + 'k', S.SITZ, [x, 1.06 + sy, z - 0.235], [Math.min(0.26, b * 0.55), 0.15, 0.09], 0.035); };
    sitz('sitzV', 0.37 * B / 0.9, 0.02 + sl, 0.48 * B / 0.9); if (!bus) sitz('bank', 0.34, nr === 5 ? -0.78 : -0.86, 0.6);
    const za2 = FS.z - (bus ? 0.42 : 0.36), yA = gurt(0.6) - 0.05, wi = f.gb - 0.09;
    quader('armatur', S.ARMATUR, [(wi - 0.1) / 2, yA - 0.1, za2], [wi + 0.1, 0.26, 0.42], 0.07); quader('hutze', S.ARMATUR, [0.36, yA + 0.035, za2 - 0.1], [0.36, 0.07, 0.2], 0.03, { nurLinks: 1 });
    quader('tacho', S.TACHO, [0.36, yA + 0.012, za2 - 0.208], [0.28, 0.075, 0.01], 0.004, { seg: 1, nurLinks: 1 }); quader('schirm', S.TACHO, [0, yA + 0.01, za2 - 0.2], [0.24, 0.13, 0.014], 0.005, { seg: 1 });
    quader('konsole', S.ARMATUR, [0, 0.36 + sy, 0.1 + sl], [0.2, 0.24, 1.0], 0.04, { seg: 2 });
    quader('innenboden', S.DUNKEL, [(B - 0.24) / 2, f.sockel + 0.1 + sy * 0.6, bus ? -0.3 : -0.1], [B - 0.04, 0.03, bus ? 4.2 : 2.0], 0.004, { seg: 1 });
    if (!bus) quader('ablage', S.ARMATUR, [(wi - 0.16) / 2, gurt(-1.4) - 0.06, st ? -1.42 : Zh + 0.62], [wi + 0.04, 0.03, st ? 0.5 : 0.55], 0.01, { seg: 1 });
    { // Lenkrad flach um den Ursprung; Neigung, Ort und Einschlag macht der Shader
      const r = 0.178, v = [], fl = [], k = fein ? 28 : 14, m = fein ? 6 : 4; for (let i = 0; i < k; i++) for (let j = 0; j < m; j++) { const a = 2 * Math.PI * i / k, b = 2 * Math.PI * j / m; v.push([(r + 0.015 * Math.cos(b)) * Math.cos(a), (r + 0.015 * Math.cos(b)) * Math.sin(a), 0.015 * Math.sin(b)]); }
      for (let i = 0; i < k; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m, c = ((i + 1) % k) * m + j, e = ((i + 1) % k) * m + (j + 1) % m; fl.push([a, c, e, b]); }
      merke(netz('lenkrad', v, fl), S.KUNST, T.LENKRAD, { name: 'lenkrad', frei: 1, nurLinks: 1, ring: 0.178 });
      for (const [i, w] of [0, Math.PI, -Math.PI / 2].entries()) { const o = quader('lenkspeiche' + i, S.KUNST, [0, 0, 0], i === 2 ? [0.03, 0.16, 0.014] : [0.16, 0.03, 0.014], 0.004, { teil: T.LENKRAD, seg: 1, nurLinks: 1 }); o.data.transform?.call; const g = teile[teile.length - 1]; g.schub = [Math.cos(w) * 0.1, Math.sin(w) * 0.1, -0.004]; }
      quader('lenknabe', S.KUNST, [0, 0, -0.01], [0.13, 0.11, 0.035], 0.016, { teil: T.LENKRAD, nurLinks: 1 });
    }
    { // ---- Rad (eines, der Client setzt vier): Reifen mit Rillen, Felge mit Speichen, Bremse
      const r = f.rad, b = f.wild || bus ? 0.115 : 0.105, ri = r * (bus ? 0.61 : 0.69), seg = fein ? 44 : 20, rille = (x) => fein ? [[r - 0.001, x - 0.0065], [r - 0.009, x - 0.004], [r - 0.009, x + 0.004], [r - 0.001, x + 0.0065]] : [];
      dreh('reifen', S.REIFEN, [0, 0, 0], [[ri, -b * 0.82], [ri + 0.012, -b * 0.95], [(ri + r) / 2, -b * 1.03], [r - 0.022, -b * 0.96], [r - 0.006, -b * 0.8], ...rille(-0.042), ...rille(0), ...rille(0.042), [r - 0.006, b * 0.8], [r - 0.022, b * 0.96], [(ri + r) / 2, b * 1.045], [ri + 0.012, b * 0.95], [ri, b * 0.82]], 'x', seg, { teil: T.RAD });
      dreh('horn', S.FELGE, [0, 0, 0], [[ri + 0.002, b * 0.8], [ri + 0.006, b * 0.9], [ri - 0.004, b * 0.91], [ri - 0.012, b * 0.82], [ri - 0.02, b * 0.55], [ri - 0.022, -b * 0.8]], 'x', seg, { teil: T.RAD });
      const zahl = [5, 10, 7, 5, 6, 8][nr], v = [], fl = [], aussen = ri - 0.012, tiefe = b * 0.72, nab = 0.062, zweig = nr === 0 || nr === 3 ? 2 : 1, stat = fein ? [0, 0.12, 0.35, 0.65, 0.92, 1] : [0, 0.5, 1], w0 = zweig === 2 ? 0.026 : zahl > 7 ? 0.02 : 0.034;
      for (let i = 0; i < zahl; i++) for (let q = 0; q < zweig; q++) {
        const a0 = 2 * Math.PI * i / zahl, sp = zweig === 2 ? (q ? 1 : -1) * Math.PI / zahl * 0.42 : 0, basis = v.length;
        for (const t of stat) {
          const rad = nab * 0.72 + (aussen - nab * 0.72) * t, a = a0 + sp * Math.min(1, t * 1.6), w = w0 * (1 - 0.3 * Math.sin(Math.PI * Math.min(1, t * 1.05))) * (t > 0.95 ? 1.35 : 1), x = tiefe - 0.026 * Math.sin(Math.PI * 0.5 * (1 - t)) ** 2 - (t > 0.9 ? 0.004 : 0), c = Math.cos(a), s = Math.sin(a);
          for (const [l, h] of [[-w / 2, -0.03], [-w / 2, -0.004], [-w * 0.32, 0], [w * 0.32, 0], [w / 2, -0.004], [w / 2, -0.03]]) v.push([x + h, rad * s + l * c, rad * c - l * s]);
        }
        for (let k = 0; k + 1 < stat.length; k++) for (let j = 0; j < 5; j++) { const a = basis + k * 6 + j; fl.push([a, a + 6, a + 7, a + 1]); }
      }
      merke(netz('speichen', v, fl), S.FELGE, T.RAD, { name: 'speichen', frei: 1, blick: [1, 0, 0], speiche: 1 });
      dreh('nabe', S.FELGE, [0, 0, 0], [[0.001, tiefe - 0.012], [0.024, tiefe - 0.012], [0.028, tiefe - 0.02], [nab, tiefe - 0.022], [nab + 0.006, tiefe - 0.032], [nab, 0]], 'x', fein ? 20 : 10, { teil: T.RAD });
      if (fein) for (let i = 0; i < 5; i++) { const a = 2 * Math.PI * (i + 0.5) / 5; dreh('mutter' + i, S.CHROM, [tiefe - 0.018, 0.044 * Math.sin(a), 0.044 * Math.cos(a)], [[0.0005, 0.008], [0.007, 0.007], [0.0085, 0]], 'x', 6, { teil: T.RAD }); }
      dreh('scheibe', S.BREMSE, [0, 0, 0], [[0.05, 0.012], [ri * 0.77, 0.012], [ri * 0.77, -0.01], [0.05, -0.01]], 'x', fein ? 28 : 12, { teil: T.NABE }); // bleibt am Wagen, wenn das Rad fehlt
      if (fein) quader('sattel', S.KUNST, [0.004, ri * 0.35, -ri * 0.55], [0.07, 0.15, 0.075], 0.012, { teil: T.NABE });
    }
    // ---- Ziegelstapel für ein fehlendes Rad (nur an Wracks sichtbar), um den Ursprung am Boden
    if (fein) for (let i = 0; i < 2; i++) quader('stein' + i, S.ZIEGEL, [(i - 1) * 0.008, 0.036 + i * 0.073, i % 2 ? 0.02 : -0.01], i % 2 ? [0.24, 0.07, 0.115] : [0.115, 0.07, 0.24], 0.004, { teil: T.STEIN, seg: 1 });
  } else {
    // ---- Fernstufe: eine Hülle, Fenster als dunkle Flächen, Räder als Scheiben
    blech('rumpf', S.LACK, { weg: [radV, radH, lochV, lochH, lFV, ...(lFH ? [lFH] : []), ...(lFD ? [lFD] : [])] });
    for (const [n, u, art, r] of [['v', scheibeV, ...sV], ['h', scheibeH, ...sH], ['fv', oV, 'x', X], ...(oH ? [['fh', oH, 'x', X]] : []), ...(oD ? [['fd', oD, 'x', X]] : [])]) blech('glas' + n, S.GLANZ, { d: -0.004, dicke: 0.01, nur: loch(u, 0, art, r) });
    for (const [n, z] of [['radV', f.zv], ['radH', f.zh]]) {
      const r = f.rad, v = [], fl = [], m = 10, xa = f.spur / 2 + 0.1; for (let i = 0; i < m; i++) { const a = 2 * Math.PI * i / m; v.push([xa - 0.2, r + r * Math.sin(a), z + r * Math.cos(a)], [xa, r + r * Math.sin(a), z + r * Math.cos(a)], [xa + 0.001, r + r * 0.68 * Math.sin(a), z + r * 0.68 * Math.cos(a)]); }
      for (let i = 0; i < m; i++) { const j = (i + 1) % m; fl.push([i * 3, j * 3, j * 3 + 1, i * 3 + 1], [i * 3 + 1, j * 3 + 1, j * 3 + 2, i * 3 + 2]); }
      merke(netz(n, v, fl), S.REIFEN, 0, { name: n, frei: 1, achse: 'x', um: [0, r, z] });
      merke(netz(n + 'f', Array.from({ length: m }, (_, i) => { const a = 2 * Math.PI * i / m; return [xa + 0.002, r + r * 0.68 * Math.sin(a), z + r * 0.68 * Math.cos(a)]; }), [Array.from({ length: m }, (_, i) => i)]), S.FELGE, 0, { name: n + 'f', frei: 1, blick: [1, 0, 0] });
    }
    for (const [n, u, r, mat] of [['lv', leuchteV, ZV, S.LEUCHTE], ['lh', leuchteH, ZH, S.ROTGLAS], ['gr', grill, ZV, S.KUNST], ['ei', einlass, ZV, S.KUNST]]) blech(n, mat, { d: 0.006, dicke: 0.01, nur: stempel(u, 'z', ...r) });
  }

  // ---- auswerten und ablegen
  for (const t of teile) { const m = t.o.modifiers.new('tri', 'TRIANGULATE'); m.quad_method = 'BEAUTY'; }
  C.view_layer.update();
  let dreiecke = 0;
  for (const t of teile) {
    const r = await ba.bulk.mesh_read({ object: t.o.name, normals: false });
    if (!r.positions.length) { liste.push({ leer: t.name, form: f.name, stufe }); continue; }
    dreiecke += r.face_sizes.length;
    const { o, ...rest } = t; liste.push({ form: f.name, nr, stufe, ...rest, p: ablegen(new Float32Array(r.positions)), i: ablegen(new Uint32Array(r.face_vertices)) });
  }
  const za3 = FS.z - (bus ? 0.42 : 0.36);
  liste.push({ masse: f.name, nr, stufe, dreiecke, zv: f.zv, zh: f.zh, spur: f.spur, rad: f.rad, haube: [f.deck_(zc) - 0.01, zc - 0.02], tuer: [xBei(f.tuerV, 0.6) - 0.03, f.tuerV - 0.01], klappe: bus ? [1.2, Zh] : st ? [1.03, HS.z] : [dH, Zh + 0.55], lenkrad: [0.36, gurt(0.6) - 0.05, za3 - 0.36], licht: [0.62 * B, LH.y + LH.h * 0.6, zVorn(0.62 * B, LH.y + 0.06)], heck: [0.75 * B, RL[0][1] + 0.06, zHinten(0.75 * B, RL[0][1] + 0.06)], auspuff: [0.5 * B, f.sockel + 0.045, zHinten(0.5 * B, f.sockel + 0.05)] });
}
const alles = new Uint8Array(versatz); { let o = 0; for (const b of block) { alles.set(b, o); o += b.length; } }
fs.write_bytes('roh.bin', alles); fs.write('roh.json', JSON.stringify(liste));
({ teile: liste.length, bytes: versatz, leer: liste.filter((l) => l.leer).map((l) => l.form + ':' + l.stufe + ':' + l.leer).join(' '), dreiecke: liste.filter((l) => l.masse).map((l) => `${l.masse}/${l.stufe} ${l.dreiecke}`).join(', ') })
