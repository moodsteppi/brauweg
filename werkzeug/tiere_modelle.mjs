// Tiermodelle fürs Spiel backen: node werkzeug/tiere_modelle.mjs [art …]   (braucht Baku: ~/.local/bin/ba, Sitzung „tiere“)
//
// Die Formen kommen aus packages/client/raid/client/tiere/formen.ts (dort ändern, nicht hier). Baku macht daraus, was Code schlecht kann:
//  1. Leib, Hals und Keulen zu einer Haut verschmelzen (Voxelnetz, geglättet), damit nichts angesteckt aussieht
//  2. auf Zielgröße ausdünnen, nahe und ferne Fassung
//  3. Verdeckung je Ecke mit Strahlen rechnen (unter dem Bauch, zwischen den Beinen, unter dem Flügel)
// Fellbild, Teilnummer, Biegeanteil und Gelenk werden danach vom Ausgangsnetz auf die neue Haut übertragen.
// Ergebnis: packages/client/public/raid/modelle/tiere.glb; je Netz ein Knoten „art.nah“/„art.fern“ mit der Teiletafel in extras.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..'), ZIEL = join(WURZEL, 'packages/client/public/raid/modelle/tiere.glb');
/** Voxel in cm, Glättung, Dreiecke der Haut nah und fern */
const PLAN = {
  taube: { voxel: 0.22, glatt: 9, nah: 1900, fern: 330 },
  maus: { voxel: 0.1, glatt: 4, nah: 1900, fern: 420 },
  kraehe: { voxel: 0.4, glatt: 6, nah: 1300, fern: 330 },
  spatz: { voxel: 0.13, glatt: 5, nah: 620, fern: 0 },
};
const VERDECKT_NICHT = new Set([4, 10]); // offener Flügel und heraushängendes Auge sind in der Ruhehaltung nicht zu sehen
const nurArten = process.argv.slice(2), zeit = {}, mal = (name, f) => { const t = performance.now(), r = f(); zeit[name] = (zeit[name] ?? 0) + performance.now() - t; return r; };

const tmp = mkdtempSync(join(tmpdir(), 'tiere-'));
execFileSync(join(WURZEL, 'node_modules/.bin/esbuild'), [join(WURZEL, 'packages/client/raid/client/tiere/formen.ts'), '--bundle', '--format=esm', '--platform=node', `--outfile=${join(tmp, 'formen.mjs')}`, '--log-level=error']);
const { formen } = await import(pathToFileURL(join(tmp, 'formen.mjs')).href);

/** Netz in Haut (verschmelzen) und Rest zerlegen; cm */
function zerlegen(g) {
  const a = (n) => g.attributes[n].array, w = g.userData.weich, idx = g.index.array, haut = [], rest = [];
  for (let i = 0; i < idx.length; i += 3) (w[idx[i]] && w[idx[i + 1]] && w[idx[i + 2]] ? haut : rest).push([idx[i], idx[i + 1], idx[i + 2]]);
  return { pos: a('position'), nor: a('normal'), uv: a('uv'), teil: a('teil'), gel: a('gelenk'), haut, rest };
}
/** Ecken am selben Ort zusammenlegen, offene Ränder mit einem Fächer schließen: Baku braucht geschlossene Körper */
function geschlossen(q) {
  const nr = new Map(), p = [], t = [], neu = (i) => { const k = [0, 1, 2].map((c) => Math.round(q.pos[i * 3 + c] * 2e5)).join(); if (!nr.has(k)) { nr.set(k, p.length / 3); p.push(q.pos[i * 3] * 100, q.pos[i * 3 + 1] * 100, q.pos[i * 3 + 2] * 100); } return nr.get(k); };
  for (const d of q.haut) { const e = d.map(neu); if (e[0] !== e[1] && e[1] !== e[2] && e[2] !== e[0]) t.push(...e); }
  const kante = new Set(), rand = new Map(); for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) kante.add(t[i + k] + ',' + t[i + (k + 1) % 3]);
  for (const k of kante) { const [a, b] = k.split(',').map(Number); if (!kante.has(b + ',' + a)) rand.set(b, a); }
  while (rand.size) { const start = rand.keys().next().value, ring = [start]; let e = rand.get(start); rand.delete(start); while (e !== start && rand.has(e)) { ring.push(e); const n = rand.get(e); rand.delete(e); e = n; } if (ring.length < 3) continue;
    const m = p.length / 3, c = [0, 1, 2].map((k) => ring.reduce((s, r) => s + p[r * 3 + k], 0) / ring.length); p.push(...c); ring.forEach((r, i) => t.push(r, ring[(i + 1) % ring.length], m)); }
  return { p, t };
}

/** läuft in Baku: verschmelzen, glätten, ausdünnen, Verdeckung; Übergabe über Dateien im Zwischenordner */
const BAKU = `
const ein = JSON.parse(await fs.read(params.ein)), aus = {}, zeit = {};
const mal = async (n, f) => { const t = Date.now(), r = await f(); zeit[n] = (zeit[n] ?? 0) + Date.now() - t; return r; };
const neu = (name, p, t) => { bulk.mesh_upload({ object: name, positions: new Float32Array(p), face_vertices: new Int32Array(t), face_sizes: new Int32Array(t.length / 3).fill(3), smooth: true }); return D.objects.get(name); };
const lesen = (name) => { const e = bulk.mesh_read({ object: name }), t = []; let o = 0; for (const n of e.face_sizes) { for (let k = 2; k < n; k++) t.push(e.face_vertices[o], e.face_vertices[o + k - 1], e.face_vertices[o + k]); o += n; } return { p: Array.from(e.positions), t }; };
const weg = (name) => { const o = D.objects.get(name); if (!o) return; const m = o.data; D.objects.remove(o, { do_unlink: true }); if (m && !m.users) D.meshes.remove(m); };
for (const [art, q] of Object.entries(ein)) {
  const r = aus[art] = {};
  for (const st of ['nah', 'fern']) { const ziel = q.plan[st]; if (!ziel) continue; const n = art + '_' + st; weg(n);
    const o = neu(n, q.haut.p, q.haut.t);
    await mal('verschmelzen', () => ba.mesh.remesh({ object: n, voxel_size_mm: q.plan.voxel * 1000, mode: 'surface_nets', preserve_sharp: false, transfer_attributes: false }));
    const g = D.objects.get(n), m = g.modifiers.new('g', 'SMOOTH'); m.factor = 0.5; m.iterations = q.plan.glatt; C.view_layer.update();
    const s = lesen(n); weg(n); neu(n, s.p, s.t);
    await mal('ausdünnen', () => ba.mesh.decimate({ object: n, target_tris: ziel, preserve_sharp: false }));
    r[st] = lesen(n); weg(n);
  }
  // Verdeckung: Strahlen in die obere Halbkugel jeder Ecke, Hindernisse = Haut und Rest in Ruhehaltung und der Boden
  const h = neu(art + '_ao', [...r.nah.p, ...q.rest.p], [...r.nah.t, ...q.rest.t.map((i) => i + r.nah.p.length / 3)]); C.view_layer.update();
  const richt = []; for (let i = 0; i < 48; i++) { const z = 1 - (2 * i + 1) / 48, a = i * 2.39996, s = Math.sqrt(1 - z * z); richt.push([Math.cos(a) * s, Math.sin(a) * s, z]); }
  await mal('verdecken', () => { for (const e of q.ecken) { const st = r[e.st] , P = e.p ?? st.p, N = e.n ?? normalen(st), hell = []; for (let i = 0; i < P.length; i += 3) { let frei = 0, summe = 0; const n = [N[i], N[i + 1], N[i + 2]], o = [P[i] + n[0] * q.weite * 0.012, P[i + 1] + n[1] * q.weite * 0.012, P[i + 2] + n[2] * q.weite * 0.012];
      for (const d of richt) { const c = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (c <= 0.05) continue; summe += c; if (d[1] < 0 && (q.boden - o[1]) / d[1] < q.weite * 1.2) { const w = (q.boden - o[1]) / d[1] / (q.weite * 1.2); frei += c * (0.25 + 0.5 * w); continue; } const t = h.ray_cast(o, d, { distance: q.weite }); if (!t[0]) frei += c; else { const l = Math.hypot(t[1][0] - o[0], t[1][1] - o[1], t[1][2] - o[2]) / q.weite; frei += c * l * 0.6; } }
      hell.push(frei / summe); } (r.hell ??= {})[e.name] = hell; } });
  weg(art + '_ao');
}
function normalen(s) { if (s.n) return s.n; const n = new Array(s.p.length).fill(0), p = s.p; for (let i = 0; i < s.t.length; i += 3) { const [a, b, c] = [s.t[i] * 3, s.t[i + 1] * 3, s.t[i + 2] * 3], u = [0, 1, 2].map((k) => p[b + k] - p[a + k]), v = [0, 1, 2].map((k) => p[c + k] - p[a + k]), x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const e of [a, b, c]) for (let k = 0; k < 3; k++) n[e + k] += x[k]; } for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } return (s.n = n); }
await fs.write(params.aus, JSON.stringify(aus)); return zeit;`;

const F = formen(), arten = Object.keys(PLAN).filter((a) => F[a] && (!nurArten.length || nurArten.includes(a))), ein = {}, stuecke = {};
for (const art of arten) {
  const f = F[art], q = { nah: zerlegen(f.nah), fern: zerlegen(f.fern) }, plan = PLAN[art], cm = (l, n) => l.flatMap((d) => d).map((i) => [n[i * 3], n[i * 3 + 1], n[i * 3 + 2]]).flat();
  stuecke[art] = q; const block = q.nah.rest.filter((d) => !VERDECKT_NICHT.has(q.nah.teil[d[0] * 4]) && q.nah.teil[d[0] * 4 + 3] !== 4), bp = cm(block, q.nah.pos).map((x) => x * 100);
  let hoch = 0; for (const x of q.nah.pos) hoch = Math.max(hoch, Math.abs(x) * 100);
  const alle = (s) => Array.from(s.pos, (x) => x * 100);
  ein[art] = { plan, haut: geschlossen(q.nah), rest: { p: bp, t: block.flatMap((_, i) => [i * 3, i * 3 + 1, i * 3 + 2]) }, boden: -f.huefte * 100, weite: hoch * 0.35,
    ecken: ['nah', 'fern'].filter((s) => plan[s]).flatMap((st) => [{ name: st + 'Haut', st }, { name: st + 'Rest', st, p: alle(q[st]), n: Array.from(q[st].nor) }]) };
}
writeFileSync(join(tmp, 'ein.json'), JSON.stringify(ein)); writeFileSync(join(tmp, 'lauf.js'), BAKU);
const baku = mal('baku', () => execFileSync(join(process.env.HOME, '.local/bin/ba'), ['--session', 'tiere', 'script.run', '--root', tmp, '--path', join(tmp, 'lauf.js'), '--params', JSON.stringify({ ein: join(tmp, 'ein.json'), aus: join(tmp, 'aus.json') })], { encoding: 'utf8', maxBuffer: 1e8 }));
const aus = JSON.parse(readFileSync(join(tmp, 'aus.json'), 'utf8'));

/** nächstes Ausgangsdreieck zu p und Lage darin */
function naechstes(q, p) {
  let b = null, bd = 1e9; const P = q.pos;
  for (const d of q.haut) {
    const A = d[0] * 3, B = d[1] * 3, C = d[2] * 3, ab = [P[B] - P[A], P[B + 1] - P[A + 1], P[B + 2] - P[A + 2]], ac = [P[C] - P[A], P[C + 1] - P[A + 1], P[C + 2] - P[A + 2]], ap = [p[0] - P[A], p[1] - P[A + 1], p[2] - P[A + 2]];
    const dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2], a = dot(ab, ab), bb = dot(ab, ac), c = dot(ac, ac), e = dot(ab, ap), f = dot(ac, ap), n = a * c - bb * bb || 1e-20;
    let v = (c * e - bb * f) / n, w = (a * f - bb * e) / n; if (v < 0) { v = 0; w = Math.min(1, Math.max(0, f / (c || 1e-20))); } else if (w < 0) { w = 0; v = Math.min(1, Math.max(0, e / (a || 1e-20))); } else if (v + w > 1) { const s = v + w; v /= s; w /= s; }
    const r = [ap[0] - ab[0] * v - ac[0] * w, ap[1] - ab[1] * v - ac[1] * w, ap[2] - ab[2] * v - ac[2] * w], l = dot(r, r); if (l < bd) { bd = l; b = { d, g: [1 - v - w, v, w] }; }
  }
  return b;
}
const knoten = [], puffer = []; let laenge = 0; const sichten = [], zugriffe = [];
const anhaengen = (arr, target) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), rand = (4 - (b.length % 4)) % 4; sichten.push({ buffer: 0, byteOffset: laenge, byteLength: b.length, target }); puffer.push(b, Buffer.alloc(rand)); laenge += b.length + rand; return sichten.length - 1; };
const netze = [];
mal('übertragen', () => { for (const art of arten) for (const st of ['nah', 'fern']) {
  if (!PLAN[art][st]) continue; const q = stuecke[art][st], quelle = stuecke[art].nah, r = aus[art], pos = [], nor = [], uv = [], teil = [], tafel = [], schluessel = new Map(), idx = [];
  const eintrag = (t, s, stoff, g, arm) => { const z = [t, +s.toFixed(3), stoff, ...g.map((x) => +x.toFixed(5)), +arm.toFixed(5)], k = z.join(); if (!schluessel.has(k)) { schluessel.set(k, tafel.length); tafel.push(z); } return schluessel.get(k); };
  const ecke = (p, n, u, T, G, hell) => { const flug = T[0] === 4, schiller = T[3] > 0 && T[3] < 1; pos.push(...p); nor.push(...n); uv.push(...u); teil.push(eintrag(T[0], T[2], schiller ? 0 : T[3], G, flug ? T[1] : 0), flug ? 0 : Math.min(1, Math.max(0, T[1])) * 255, Math.min(1, hell) * 255, schiller ? T[3] * 255 : 0); return pos.length / 3 - 1; };
  const h = r[st], N = h.n ?? []; // Haut
  { const n = new Float64Array(h.p.length); for (let i = 0; i < h.t.length; i += 3) { const [a, b, c] = [h.t[i] * 3, h.t[i + 1] * 3, h.t[i + 2] * 3], u = [0, 1, 2].map((k) => h.p[b + k] - h.p[a + k]), v = [0, 1, 2].map((k) => h.p[c + k] - h.p[a + k]), x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const e of [a, b, c]) for (let k = 0; k < 3; k++) n[e + k] += x[k]; } for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; for (let k = 0; k < 3; k++) N[i + k] = n[i + k] / l; } }
  for (let i = 0; i < h.p.length / 3; i++) {
    const p = [h.p[i * 3] / 100, h.p[i * 3 + 1] / 100, h.p[i * 3 + 2] / 100], { d, g } = naechstes(quelle, p), m = (feld, br, k) => d.reduce((s, e, j) => s + feld[e * br + k] * g[j], 0), haupt = d[g.indexOf(Math.max(...g))];
    const T = [quelle.teil[haupt * 4], m(quelle.teil, 4, 1), quelle.teil[haupt * 4 + 2], Math.min(0.999, m(quelle.teil, 4, 3))], G = [0, 1, 2].map((k) => quelle.gel[haupt * 4 + k]);
    ecke(p, [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], [m(quelle.uv, 2, 0), m(quelle.uv, 2, 1)], T, G, r.hell[st + 'Haut'][i]);
  }
  for (const i of h.t) idx.push(i);
  const nr = new Map(), hr = r.hell[st + 'Rest']; // Schnabel, Augen, Flügel, Krallen, Ohren: unverändert aus dem Code, nur mit gerechneter Verdeckung
  for (const d of q.rest) for (const e of d) { if (!nr.has(e)) { const T = [...q.teil.slice(e * 4, e * 4 + 4)], frei = VERDECKT_NICHT.has(T[0]) || T[3] >= 2; nr.set(e, ecke([...q.pos.slice(e * 3, e * 3 + 3)], [...q.nor.slice(e * 3, e * 3 + 3)], [...q.uv.slice(e * 2, e * 2 + 2)], T, [...q.gel.slice(e * 4, e * 4 + 3)], frei ? q.gel[e * 4 + 3] : Math.min(q.gel[e * 4 + 3] + 0.25, 0.25 + 0.75 * hr[e]))); } idx.push(nr.get(e)); }
  const mass = pos.reduce((s, x) => Math.max(s, Math.abs(x)), 0), n = pos.length / 3, P = new Int16Array(n * 4), Q = new Int8Array(n * 4), U = new Uint16Array(n * 2);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { P[i * 4 + k] = Math.round((pos[i * 3 + k] / mass) * 32767); Q[i * 4 + k] = Math.round(nor[i * 3 + k] * 127); } for (let k = 0; k < 2; k++) U[i * 2 + k] = Math.round(uv[i * 2 + k] * 65535); }
  const sicht = (arr, stride) => { const s = anhaengen(arr, 34962); if (stride) sichten[s].byteStride = stride; return s; }, zugriff = (z) => zugriffe.push(z) - 1;
  const min = [1, 1, 1], max = [-1, -1, -1]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], P[i * 4 + k]); max[k] = Math.max(max[k], P[i * 4 + k]); }
  const attributes = { POSITION: zugriff({ bufferView: sicht(P, 8), componentType: 5122, normalized: true, count: n, type: 'VEC3', min, max }), NORMAL: zugriff({ bufferView: sicht(Q, 4), componentType: 5120, normalized: true, count: n, type: 'VEC3' }), TEXCOORD_0: zugriff({ bufferView: sicht(U), componentType: 5123, normalized: true, count: n, type: 'VEC2' }), _TEIL: zugriff({ bufferView: sicht(Uint8Array.from(teil, Math.round)), componentType: 5121, count: n, type: 'VEC4' }) };
  netze.push({ name: `${art}.${st}`, primitives: [{ attributes, indices: zugriff({ bufferView: anhaengen(Uint16Array.from(idx), 34963), componentType: 5123, count: idx.length, type: 'SCALAR' }) }] });
  knoten.push({ name: `${art}.${st}`, mesh: netze.length - 1, scale: [mass, mass, mass], extras: { mass, teile: tafel } });
  console.log(`${art}.${st}: ${idx.length / 3} Dreiecke, ${n} Ecken, ${tafel.length} Teile`);
} });
const json = Buffer.from(JSON.stringify({ asset: { version: '2.0', generator: 'werkzeug/tiere_modelle.mjs' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: knoten.map((_, i) => i) }], nodes: knoten, meshes: netze, accessors: zugriffe, bufferViews: sichten, buffers: [{ byteLength: laenge }] })), jr = Buffer.alloc((4 - (json.length % 4)) % 4, 32), kopf = Buffer.alloc(20), bk = Buffer.alloc(8);
kopf.writeUInt32LE(0x46546c67, 0); kopf.writeUInt32LE(2, 4); kopf.writeUInt32LE(28 + json.length + jr.length + laenge, 8); kopf.writeUInt32LE(json.length + jr.length, 12); kopf.writeUInt32LE(0x4e4f534a, 16); bk.writeUInt32LE(laenge, 0); bk.writeUInt32LE(0x004e4942, 4);
const glb = Buffer.concat([kopf, json, jr, bk, ...puffer]); if (nurArten.length) console.log('nur Probe, nichts geschrieben'); else writeFileSync(ZIEL, glb); rmSync(tmp, { recursive: true });
let ms = {}; try { ms = JSON.parse(baku).result ?? {}; } catch { /* nur Anzeige */ }
console.log(`tiere.glb ${(glb.length / 1024).toFixed(0)} KB`, zeit, ms);
