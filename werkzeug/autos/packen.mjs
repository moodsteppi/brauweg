// Rohe Netze aus modell.js (roh.json, roh.bin) → packages/client/public/raid/modelle/autos.glb (Meshopt, Quantisierung wie die anderen Modelle).
// Schneidet die Hälfte bei x = 0, wirft unsichtbare Innenflächen weg, rechnet Normalen aus der Formfunktion und die Verdeckung.
// node packen.mjs <root> <ziel.glb>   (braucht das Paket meshoptimizer; Pfad notfalls über MESHOPT=…/meshopt_encoder.js)
import fs from 'node:fs'; import path from 'node:path';
import { form, gefaelle, treffen } from './huelle.mjs';
const { MeshoptEncoder } = await import(process.env.MESHOPT ?? 'meshoptimizer'); await MeshoptEncoder.ready;
const { MeshoptSimplifier } = await import((process.env.MESHOPT ?? 'meshoptimizer').replace('_encoder', '_simplifier')); await MeshoptSimplifier.ready; MeshoptSimplifier.useExperimentalFeatures = true;
/** Dreiecke je Hälfte, auf die vereinfacht wird (nah, mittel, fern): ebene Flächen geben zuerst nach, die Normalen bleiben die der Form */
const ZIEL = [13500, 2300, 235], ZIEL_GLAS = [900, 260, 0];
const [, , root, ziel] = process.argv, liste = JSON.parse(fs.readFileSync(path.join(root, 'roh.json'))), roh = fs.readFileSync(path.join(root, 'roh.bin'));
const puffer = roh.buffer.slice(roh.byteOffset, roh.byteOffset + roh.length);
const GLAS = new Set([22, 24, 25]), formen = [0, 1, 2, 3, 4, 5].map(form);

/** ein Stück → Dreiecke mit Normalen je Ecke */
function stueck(t, F) {
  const P = new Float32Array(puffer, t.p[0], t.p[1]), I = new Uint32Array(puffer, t.i[0], t.i[1]), nP = P.length / 3, blech = !t.frei;
  const h = t.schub ?? [0, 0, 0], p = (i) => [P[i * 3] + h[0], P[i * 3 + 1] + h[1], P[i * 3 + 2] + h[2]];
  const fw = new Float32Array(nP), g = new Array(nP);
  if (blech) for (let i = 0; i < nP; i++) { const q = p(i); fw[i] = F(...q) - t.d; }
  const wand = (q, n) => { const g = gefaelle(F, ...q[0]); return Math.abs(g[0] * n[0] + g[1] * n[1] + g[2] * n[2]) < 0.45; }; // steht quer zur Außenhaut
  const dreiecke = [];
  for (let k = 0; k < I.length; k += 3) {
    const a = [I[k], I[k + 1], I[k + 2]], q = a.map(p), u = q[1].map((v, i) => v - q[0][i]), w = q[2].map((v, i) => v - q[0][i]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n); if (l < 1e-9) continue;
    const nn = n.map((v) => v / l); let mat = t.mat;
    if (q.every((v) => v[0] < 1e-5) && !t.nurLinks && t.teil !== 1 && t.teil !== 5 && t.teil !== 12 && t.teil !== 14) continue;
    if (blech) {
      const innen = a.every((i) => fw[i] < -t.dicke * 0.8);
      if (innen) { if (GLAS.has(t.mat) || t.innen === null || t.innen === undefined) { if (!GLAS.has(t.mat) && a.every((i) => fw[i] < -t.dicke * 0.8)) continue; continue; } mat = t.innen; }
      if (GLAS.has(t.mat) && !a.every((i) => fw[i] > -0.0008)) continue;
    }
    dreiecke.push({ a, n: nn, f: l, mat, q, fuge: blech && mat === 0 && a.some((i) => fw[i] < -0.0034) && wand(q, nn) ? a.map((i) => fw[i] < -0.0034) : null });
  }
  // Drehkörper und offene Netze: Laufrichtung nach außen (von der Achse weg bzw. nach „blick“ oder „zur“)
  if (t.frei) {
    let s = 0; const m = [0, 0, 0]; let z = 0; for (const d of dreiecke) for (const v of d.q) { for (let i = 0; i < 3; i++) m[i] += v[i]; z++; } for (let i = 0; i < 3; i++) m[i] /= z;
    for (const d of dreiecke) { const c = [0, 1, 2].map((i) => (d.q[0][i] + d.q[1][i] + d.q[2][i]) / 3); let r = t.blick ?? (t.zur ? t.zur.map((v, i) => v - c[i]) : [c[0] - m[0], c[1] - m[1], c[2] - m[2]]);
      if (t.ring) { const l = Math.hypot(c[0], c[1]) || 1; r = [c[0] - c[0] / l * t.ring, c[1] - c[1] / l * t.ring, c[2]]; }
      if (t.zur) r = [0, t.zur[1] - c[1], t.zur[2] - c[2]].map((v, i) => i === 0 && Math.abs(d.n[0]) > 0.9 ? 1 : v);
      s += (d.n[0] * r[0] + d.n[1] * r[1] + d.n[2] * r[2]) * d.f; if (t.blick || t.zur) { if (d.n[0] * r[0] + d.n[1] * r[1] + d.n[2] * r[2] < 0 && !t.speiche) { d.a.reverse(); d.q.reverse(); d.n = d.n.map((v) => -v); } } }
    if (s < 0 && !(t.blick || t.zur) || (t.speiche && s < 0)) for (const d of dreiecke) { d.a.reverse(); d.q.reverse(); d.n = d.n.map((v) => -v); }
  }
  const bei = Array.from({ length: nP }, () => []); for (const d of dreiecke) for (const i of d.a) bei[i].push(d);
  const weichAb = t.frei ? 0.5 : 0.75;
  for (const d of dreiecke) d.nn = d.a.map((i, e) => {
    if (blech && Math.abs(fw[i]) < 6e-4) { const v = (g[i] ??= gefaelle(F, ...d.q[e])); if (v[0] * d.n[0] + v[1] * d.n[1] + v[2] * d.n[2] > 0.55) return v; }
    const s = [0, 0, 0]; for (const o of bei[i]) if (o.n[0] * d.n[0] + o.n[1] * d.n[1] + o.n[2] * d.n[2] > weichAb) { s[0] += o.n[0] * o.f; s[1] += o.n[1] * o.f; s[2] += o.n[2] * o.f; }
    const l = Math.hypot(...s) || 1; return s.map((v) => v / l);
  });
  return dreiecke;
}
/** bei x = 0 schneiden (Spiegelhälfte) */
function schneiden(d) {
  const innen = d.q.map((q) => q[0] >= -1e-6); if (innen.every(Boolean)) return [d]; if (!innen.some(Boolean)) return [];
  const e = []; for (let i = 0; i < 3; i++) { const j = (i + 1) % 3, a = d.q[i], b = d.q[j]; if (innen[i]) e.push([a, d.nn[i]]); if (innen[i] !== innen[j]) { const t = a[0] / (a[0] - b[0]), m = (u, v) => u.map((x, k) => x + (v[k] - x) * t), n = m(d.nn[i], d.nn[j]), l = Math.hypot(...n) || 1, q = m(a, b); q[0] = 0; e.push([q, n.map((x) => x / l)]); } }
  const aus = []; for (let i = 1; i + 1 < e.length; i++) aus.push({ ...d, fuge: d.fuge && [false, false, false], q: [e[0][0], e[i][0], e[i + 1][0]], nn: [e[0][1], e[i][1], e[i + 1][1]] }); return aus;
}
/** Verdeckung: Strahlen gegen ein Gitter aus den undurchsichtigen Dreiecken (gespiegelt mitgerechnet) */
function verdeckung(ecken, dreiecke, boden) {
  const Z = 0.14, zellen = new Map(), k = (x, y, z) => (x + 64) * 65536 + (y + 64) * 256 + z + 64, alle = [];
  for (const d of dreiecke) for (const s of [1, -1]) alle.push(d.q.map((q) => [q[0] * s, q[1], q[2]]));
  alle.forEach((q, i) => { const lo = [0, 1, 2].map((a) => Math.floor(Math.min(q[0][a], q[1][a], q[2][a]) / Z)), hi = [0, 1, 2].map((a) => Math.floor(Math.max(q[0][a], q[1][a], q[2][a]) / Z)); for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const c = k(x, y, z); let l = zellen.get(c); if (!l) zellen.set(c, l = []); l.push(i); } });
  const trifft = (o, d, max) => { // 3D-DDA
    let x = Math.floor(o[0] / Z), y = Math.floor(o[1] / Z), z = Math.floor(o[2] / Z); const st = d.map(Math.sign), td = d.map((v) => Math.abs(Z / (v || 1e-9))), tm = [0, 1, 2].map((a) => { const c = [x, y, z][a]; return d[a] > 0 ? ((c + 1) * Z - o[a]) / d[a] : d[a] < 0 ? (c * Z - o[a]) / d[a] : 1e9; }); let t = 0;
    while (t < max) { const l = zellen.get(k(x, y, z)); if (l) for (const i of l) { const [a, b, c] = alle[i], e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2]; if (Math.abs(det) < 1e-12) continue; const s = [o[0] - a[0], o[1] - a[1], o[2] - a[2]], u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det; if (u < 0 || u > 1) continue; const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (v < 0 || u + v > 1) continue; const h = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det; if (h > 1e-4 && h < max) return h; }
      if (tm[0] < tm[1] && tm[0] < tm[2]) { x += st[0]; t = tm[0]; tm[0] += td[0]; } else if (tm[1] < tm[2]) { y += st[1]; t = tm[1]; tm[1] += td[1]; } else { z += st[2]; t = tm[2]; tm[2] += td[2]; } }
    return 0; };
  const N = 14, richtungen = Array.from({ length: N }, (_, i) => { const u = (i + 0.5) / N, r = Math.sqrt(u), a = i * 2.39996; return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)]; });
  for (const e of ecken) {
    const n = e.n, h = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; let t = [h[1] * n[2] - h[2] * n[1], h[2] * n[0] - h[0] * n[2], h[0] * n[1] - h[1] * n[0]]; const l = Math.hypot(...t); t = t.map((v) => v / l); const b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
    let frei = 0; const o = [0, 1, 2].map((i) => e.p[i] + n[i] * 0.004);
    for (const r of richtungen) { const d = [0, 1, 2].map((i) => t[i] * r[0] + b[i] * r[1] + n[i] * r[2]); const w = trifft(o, d, 0.9); if (!w) { const zb = d[1] < -0.05 && boden ? -o[1] / d[1] : 9; frei += zb < 0.6 ? 0.35 + zb : 1; } else frei += Math.min(0.75, w * 0.8); }
    e.ao = Math.pow(frei / N, 1.15);
  }
}
const js = { asset: { version: '2.0', generator: 'werkzeug/autos (Baku 0.7.5)' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [{ byteLength: 0 }, { byteLength: 0, extensions: { EXT_meshopt_compression: { fallback: true } } }],
  materials: [{ name: 'Blech', pbrMetallicRoughness: { baseColorFactor: [0.5, 0.05, 0.05, 1], metallicFactor: 0, roughnessFactor: 0.4 } }, { name: 'Scheibe', alphaMode: 'BLEND', pbrMetallicRoughness: { baseColorFactor: [0.05, 0.06, 0.07, 0.6], roughnessFactor: 0.05 } }],
  extensionsUsed: ['EXT_meshopt_compression', 'KHR_mesh_quantization'], extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization'] };
const teile = []; let vor = 0, roh1 = 0;
const auf4 = (n) => (n + 3) & ~3;
function ansicht(d, anzahl, schritt, mode, filter, target) {
  const q = mode === 'TRIANGLES' ? MeshoptEncoder.encodeGltfBuffer(d, anzahl, schritt, mode) : MeshoptEncoder.encodeGltfBuffer(d, anzahl, schritt, mode);
  js.bufferViews.push({ buffer: 1, byteOffset: roh1, byteLength: anzahl * schritt, ...(mode === 'TRIANGLES' ? {} : { byteStride: schritt }), target, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: vor, byteLength: q.length, byteStride: schritt, count: anzahl, mode, ...(filter ? { filter } : {}) } } });
  const b = Buffer.alloc(auf4(q.length)); Buffer.from(q.buffer, q.byteOffset, q.length).copy(b); teile.push(b); vor += b.length; roh1 += auf4(anzahl * schritt); return js.bufferViews.length - 1;
}
const M = 3, bericht = [];
for (const m of liste.filter((l) => l.masse)) {
  const F = formen[m.nr].F, stuecke = liste.filter((l) => l.nr === m.nr && l.stufe === m.stufe && l.p), alle = [];
  for (const t of stuecke) { const ganz = t.teil === 1 || t.teil === 5 || t.teil === 12 || t.teil === 14; for (const d of stueck(t, F)) for (const e of ganz || t.nurLinks ? [d] : schneiden(d)) alle.push({ ...e, teil: t.teil, extra: t.nurLinks ? 1 : 0, grob: t.name }); }
  const prim = [];
  for (const glas of [false, true]) {
    const D = alle.filter((d) => GLAS.has(d.mat) === glas); if (!D.length) continue;
    const ecken = [], schl = new Map(), idx = [];
    for (const d of D) for (let i = 0; i < 3; i++) { const q = d.q[i].map((v) => Math.round(v / M * 32767)), n = d.nn[i].map((v) => Math.round(Math.max(-1, Math.min(1, v)) * 2047)), tief = !!d.fuge?.[i], s = `${q},${n},${d.mat},${d.teil},${d.extra},${tief}`; let k = schl.get(s); if (k === undefined) { schl.set(s, k = ecken.length); ecken.push({ p: d.q[i], n: d.nn[i], q, mat: d.mat, teil: d.teil, extra: d.extra, tief, ao: 1 }); } idx.push(k); }
    { // vereinfachen
      const n = ecken.length, po = new Float32Array(n * 3), at = new Float32Array(n * 3); ecken.forEach((e, i) => { po.set(e.p, i * 3); at.set(e.n, i * 3); });
      const soll = Math.min(idx.length, (glas ? ZIEL_GLAS : ZIEL)[m.stufe] * 3); if (soll && idx.length > soll) { const [neu] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(idx), po, 3, at, 3, [0.35, 0.35, 0.35], null, soll, m.stufe === 2 ? 0.06 : m.stufe ? 0.02 : 0.004, []); idx.length = 0; for (const v of neu) idx.push(v); }
    }
    if (!glas) {
      const gebraucht = new Set(idx), weg = (e) => e.teil === 1 || e.teil === 5 || e.teil === 12 || e.teil === 14, tri = []; for (let i = 0; i < idx.length; i += 3) tri.push({ q: [ecken[idx[i]].p, ecken[idx[i + 1]].p, ecken[idx[i + 2]].p], teil: ecken[idx[i]].teil, mat: ecken[idx[i]].mat });
      if (m.stufe < 2) { const da = ecken.filter((e, i) => gebraucht.has(i)); verdeckung(da.filter((e) => !weg(e)), tri.filter((d) => !weg(d)), true); const rad = da.filter((e) => e.teil === 1 || e.teil === 5); for (const e of rad) e.p = [e.p[0] + 1, e.p[1], e.p[2]]; verdeckung(rad, tri.filter((d) => d.teil === 1).map((d) => ({ q: d.q.map((q) => [q[0] + 1, q[1], q[2]]) })), false); }
      else for (const e of ecken) e.ao = 0.35 + 0.65 * Math.min(1, Math.max(0, (e.p[1] - 0.05) / 0.5));
    }
    for (const e of ecken) if (e.tief) e.ao = Math.min(e.ao, 0.04); // Fugenwände schwarz: dort kommt kein Licht hin
    // Kennzeichen: statt der Verdeckung die Höhe im Schild (der Shader sucht damit die Schrift)
    { let lo = {}, hi = {}; const s = (e) => (e.p[2] > 0 ? 'v' : 'h'); for (const e of ecken) if (e.mat === 10) { lo[s(e)] = Math.min(lo[s(e)] ?? 9, e.p[1]); hi[s(e)] = Math.max(hi[s(e)] ?? -9, e.p[1]); } for (const e of ecken) if (e.mat === 10) e.ao = (e.p[1] - lo[s(e)]) / (hi[s(e)] - lo[s(e)]); }
    const ind = new Uint32Array(idx), [um, zahl] = MeshoptEncoder.reorderMesh(ind, true, true);
    const pos = new Int16Array(zahl * 4), nor = new Float32Array(zahl * 4), dat = new Uint8Array(zahl * 4);
    ecken.forEach((e, i) => { const j = um[i]; if (j === 0xffffffff) return; pos.set([...e.q, 0], j * 4); nor.set([...e.n, 0], j * 4); dat.set([e.mat, e.teil + 32 * e.extra, Math.round(Math.min(1, e.ao) * 255), 0], j * 4); });
    const okt = MeshoptEncoder.encodeFilterOct(nor, zahl, 8, 12), n16 = new Uint8Array(okt.buffer, okt.byteOffset, okt.byteLength), g32 = zahl > 65535, i8 = g32 ? new Uint8Array(ind.buffer) : new Uint8Array(new Uint16Array(ind).buffer);
    const lo = [0, 1, 2].map((a) => Math.min(...ecken.map((e) => e.q[a]))), hi = [0, 1, 2].map((a) => Math.max(...ecken.map((e) => e.q[a])));
    const A = js.accessors.length;
    js.accessors.push({ bufferView: ansicht(new Uint8Array(pos.buffer), zahl, 8, 'ATTRIBUTES', null, 34962), componentType: 5122, normalized: true, count: zahl, type: 'VEC3', min: lo, max: hi }, { bufferView: ansicht(n16, zahl, 8, 'ATTRIBUTES', 'OCTAHEDRAL', 34962), componentType: 5122, normalized: true, count: zahl, type: 'VEC3' },
      { bufferView: ansicht(dat, zahl, 4, 'ATTRIBUTES', null, 34962), componentType: 5121, count: zahl, type: 'VEC4' }, { bufferView: ansicht(i8, ind.length, g32 ? 4 : 2, 'TRIANGLES', null, 34963), componentType: g32 ? 5125 : 5123, count: ind.length, type: 'SCALAR' });
    prim.push({ attributes: { POSITION: A, NORMAL: A + 1, _DATEN: A + 2 }, indices: A + 3, material: glas ? 1 : 0 }); bericht.push(`${m.masse}/${m.stufe}${glas ? ' Glas' : ''}: ${ind.length / 3} Dreiecke, ${zahl} Ecken (Hälfte)`);
  }
  const { masse, nr, stufe, dreiecke, ...extras } = m;
  js.meshes.push({ name: `${m.masse}_${m.stufe}`, primitives: prim }); js.nodes.push({ name: `${m.masse}_${m.stufe}`, mesh: js.meshes.length - 1, scale: [M, M, M], extras: { ...extras, nr, stufe } }); js.scenes[0].nodes.push(js.nodes.length - 1);
}
/** Efeu je Form: Ranken laufen vom Boden über die Hülle, Blätter wechselständig. Die Wuchsfolge (0–255) steht im dritten Byte, der Client
 *  blendet danach mehr oder weniger ein. Auf Haube, Vordertür und Klappe tragen die Blätter deren Teilnummer und schwingen mit. */
function efeu(nr) {
  const f = formen[nr], F = f.F, m = liste.find((l) => l.masse && l.nr === nr), ecken = [], idx = []; let z = 7919 * (nr + 3); const r = () => ((z = Math.imul(z ^ (z >>> 15), 0x2c1b3c6d), z ^= z + Math.imul(z ^ (z >>> 7), 0x297a2d39), (z ^ (z >>> 14)) >>> 0) / 4294967296);
  const auf = (p, d) => { for (let i = 0; i < 4; i++) { const g = gefaelle(F, ...p), h = F(...p) - d; p = p.map((v, k) => v - g[k] * h); } return [p, gefaelle(F, ...p)]; }, norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); }, kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const teilBei = ([x, y, q]) => q > f.front.z + 0.1 && y > 0.72 && y > f.deck_(q) - 0.1 && Math.abs(x) < f.B - 0.17 ? 9 : Math.abs(x) > 0.55 && q < f.tuerV && q > f.saeuleB && y > f.sockel + 0.1 && y < f.dach_(q) - 0.08 ? 10 : f.heckArt === 'klappe' && q < -f.lang / 2 + 0.45 && y > 0.62 && Math.abs(x) < 0.62 * f.B ? 13 : 0;
  const ecke = (p, n, mat, teil, folge) => { ecken.push({ p, n, mat, teil, extra: 1, ao: folge, nr: p[0] < 0 ? 1 : 0 }); return ecken.length - 1; }, S = 16;
  for (let s = 0; s < S; s++) {
    // Start am Schweller, an Bug oder Heck; Richtung nach oben und zur Mitte
    const w = s / S * 2 * Math.PI + r() * 0.35, st = treffen(F, [0, f.sockel + 0.16, 0], norm([Math.sin(w) * f.B, 0, Math.cos(w) * f.lang / 2]), 0.004); let p = st, lauf = norm([-st[0] * 0.3 + (r() - 0.5) * 0.4, 1, -st[2] * 0.15 + (r() - 0.5) * 0.5]), alt = null; const rang = (s * 7 % S) / S, N = 22 + Math.floor(r() * 16);
    for (let i = 0; i < N; i++) {
      let n; [p, n] = auf(p, 0.007); const t = teilBei(p), q = norm(kreuz(n, lauf)), folge = Math.min(1, 0.05 + rang * 0.6 + i / N * 0.35), b = 0.0035;
      const e = [ecke(p.map((v, k) => v - q[k] * b), n, 28, t, folge), ecke(p.map((v, k) => v + q[k] * b), n, 28, t, folge)]; if (alt && alt[2] === t) idx.push(alt[0], alt[1], e[1], alt[0], e[1], e[0]); alt = [...e, t];
      for (const seite of r() < 0.45 ? [-1, 1] : i % 2 ? [1] : [-1]) {
        const g = 0.075 + 0.07 * r() * (1 - 0.4 * i / N), a = seite * (0.7 + r() * 0.8), d = norm(lauf.map((v, k) => v * Math.cos(a) + q[k] * Math.sin(a) - (k === 1 ? 0.35 : 0))), hoch = norm(n.map((v, k) => v + (r() - 0.5) * 0.7 + (k === 1 ? 0.25 : 0))), quer = norm(kreuz(hoch, d)), vor = norm(kreuz(quer, hoch));
        const o = p.map((v, k) => v + n[k] * (0.012 + 0.02 * r()) + d[k] * 0.02), pt = (x, y, h) => o.map((v, k) => v + quer[k] * x * g + vor[k] * y * g + hoch[k] * h * g), kippe = (x) => norm(hoch.map((v, k) => v + quer[k] * x));
        const mitte = ecke(pt(0, 0.42, 0.12), hoch, 27, t, folge), rand = [[0, 0, 0], [0.42, 0.1, -0.04], [0.5, 0.5, -0.1], [0.26, 0.62, 0], [0, 1.1, -0.12], [-0.26, 0.62, 0], [-0.5, 0.5, -0.1], [-0.42, 0.1, -0.04]].map(([x, y, h]) => ecke(pt(x, y, h), kippe(x * 0.7), 27, t, folge)); for (let k = 0; k < 8; k++) idx.push(mitte, rand[k], rand[(k + 1) % 8]);
      }
      const dreh = (r() - 0.5) * 0.9; lauf = norm(lauf.map((v, k) => v * Math.cos(dreh) + q[k] * Math.sin(dreh))); lauf = norm(lauf.map((v, k) => v - n[k] * (lauf[0] * n[0] + lauf[1] * n[1] + lauf[2] * n[2]) + (k === 1 ? 0.10 : 0))); p = p.map((v, k) => v + lauf[k] * 0.062);
    }
  }
  return { m: { ...m, stufe: 3 }, ecken, idx };
}
for (const { nr } of liste.filter((l) => l.masse && l.stufe === 0)) {
  const { m, ecken, idx } = efeu(nr), zahl = ecken.length, pos = new Int16Array(zahl * 4), nor = new Float32Array(zahl * 4), dat = new Uint8Array(zahl * 4); // Laufrichtung prüfen: Blätter zeigen vom Blech weg
  for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [ecken[idx[i]], ecken[idx[i + 1]], ecken[idx[i + 2]]], u = b.p.map((v, k) => v - a.p[k]), w = c.p.map((v, k) => v - a.p[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; if (n[0] * a.n[0] + n[1] * a.n[1] + n[2] * a.n[2] < 0) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; }
  ecken.forEach((e, i) => { pos.set([...e.p.map((v) => Math.round(v / M * 32767)), 0], i * 4); nor.set([...e.n, 0], i * 4); dat.set([e.mat, e.teil + 32, Math.round(e.ao * 255), e.nr], i * 4); });
  const okt = MeshoptEncoder.encodeFilterOct(nor, zahl, 8, 8), A = js.accessors.length, q = (a, fn) => Math[fn](...ecken.map((e) => Math.round(e.p[a] / M * 32767)));
  js.accessors.push({ bufferView: ansicht(new Uint8Array(pos.buffer), zahl, 8, 'ATTRIBUTES', null, 34962), componentType: 5122, normalized: true, count: zahl, type: 'VEC3', min: [0, 1, 2].map((a) => q(a, 'min')), max: [0, 1, 2].map((a) => q(a, 'max')) }, { bufferView: ansicht(new Uint8Array(okt.buffer, okt.byteOffset, okt.byteLength), zahl, 8, 'ATTRIBUTES', 'OCTAHEDRAL', 34962), componentType: 5122, normalized: true, count: zahl, type: 'VEC3' },
    { bufferView: ansicht(dat, zahl, 4, 'ATTRIBUTES', null, 34962), componentType: 5121, count: zahl, type: 'VEC4' }, { bufferView: ansicht(new Uint8Array(new Uint16Array(idx).buffer), idx.length, 2, 'TRIANGLES', null, 34963), componentType: 5123, count: idx.length, type: 'SCALAR' });
  const { masse, stufe, dreiecke, leer, ...extras } = m; js.meshes.push({ name: `${masse}_efeu`, primitives: [{ attributes: { POSITION: A, NORMAL: A + 1, _DATEN: A + 2 }, indices: A + 3, material: 0 }] }); js.nodes.push({ name: `${masse}_efeu`, mesh: js.meshes.length - 1, scale: [M, M, M], extras: { ...extras, nr, stufe: 3 } }); js.scenes[0].nodes.push(js.nodes.length - 1); bericht.push(`${masse}/Efeu: ${idx.length / 3} Dreiecke`);
}
const bin = Buffer.concat(teile); js.buffers[0].byteLength = bin.length; js.buffers[1].byteLength = roh1;
let j = Buffer.from(JSON.stringify(js)); j = Buffer.concat([j, Buffer.alloc(auf4(j.length) - j.length, 32)]);
const kopf = Buffer.alloc(20); kopf.writeUInt32LE(0x46546c67, 0); kopf.writeUInt32LE(2, 4); kopf.writeUInt32LE(28 + j.length + bin.length, 8); kopf.writeUInt32LE(j.length, 12); kopf.writeUInt32LE(0x4e4f534a, 16);
const kb = Buffer.alloc(8); kb.writeUInt32LE(bin.length, 0); kb.writeUInt32LE(0x004e4942, 4);
fs.writeFileSync(ziel, Buffer.concat([kopf, j, kb, bin])); console.log(bericht.join('\n')); console.log(ziel, 28 + j.length + bin.length, 'Bytes');
