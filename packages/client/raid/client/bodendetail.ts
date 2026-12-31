// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/bodendetail.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Fahrbahn und Gehweg mit Tiefe (22.12.2026, Wunsch Tom: „Texturen und Tiefe in den Boden, Risse, Asphalt besser“).
// Der Bodenshader in stadt.ts malt nur Farben. Hier bekommen Asphalt und Platten Höhen: Splittkorn, Risse, Krokodilhaut, Schlaglöcher und
// Kanaldeckel aus public/raid/bodendetail/boden.webp (werkzeug/bodendetail_texturen.py), Plattenfugen gerechnet. Nah am PC läuft der
// Sehstrahl in die Tiefe hinein und die Sonne wirft Schatten in die Löcher; weiter weg und am Handy bleibt nur die Neigung der Fläche.
// Nur Bild: Kollision und Fahrverhalten kennen die Löcher nicht.
// stadt.ts hat genau einen Haken: bodenDetail(sh) am Ende von bodenMaterial.
import * as THREE from 'three';
import type { Strasse } from '../../../raid-kern/src/wegnetz.ts';
import { h2 } from './umwelt/typen.ts';

const N = 1024;
/** ein Pixel, solange das Bild lädt: Mitte der Höhe, keine Neigung, keine Risse */
const platz = (r: number, g: number, b: number) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
const korn = { value: platz(128, 128, 118) as THREE.Texture }, riss = { value: platz(255, 255, 0) as THREE.Texture }, loch = { value: platz(255, 128, 0) as THREE.Texture };
/** Lageplan der Einsätze (Proben lesen ihn aus) */
export const plan = { value: platz(0, 0, 0) as THREE.Texture };
const da = { value: 0 }; // 0 bis die Texturen da sind
let stufe = 2, angefragt = false; // 0 aus, 1 Handy, 2 PC

/** vor dem Bau der Stadt aufrufen */
export function bodenDetailEinrichten(handy: boolean, aus = false) { stufe = aus ? 0 : handy ? 1 : 2; }

// ---------- Lageplan: was auf welcher Straße liegt ----------
/** Felder von 10 m (teilen die Kacheln von 250 m glatt, ein Einsatz liegt also nie auf zwei Bodennetzen); je Feld höchstens ein Einsatz und ein Flicken */
const FELD = 10, FELDER = 300, X0 = -1000, Y0 = -1000;
/** geschätzte Fahrbahnbreite in m; Kanten entscheidet ohnehin die Bodenkarte */
const BREITE: Record<string, number> = { residential: 5.5, living_street: 4.5, unclassified: 5.5, service: 3.4, tertiary: 6.8, secondary: 7.5, primary: 8.5, tertiary_link: 4, secondary_link: 4, primary_link: 4 };
/** Kanaldeckel, Schlaglöcher und Flickstellen an den Straßen ausrichten: Aufgrabungen laufen längs oder quer zur Fahrbahn, Deckel liegen in der Mitte */
export function bodenPlanen(strassen: readonly Strasse[]) {
  const d = new Uint8Array(FELDER * FELDER * 2 * 4), beste = new Float32Array(FELDER * FELDER).fill(1e9), lage = new Float32Array(FELDER * FELDER * 4);
  for (const s of strassen) {
    const b = BREITE[s.k]; if (!b) continue;
    for (let i = 1; i < s.p.length; i++) {
      const [ax, ay] = s.p[i - 1], [bx, by] = s.p[i], l = Math.hypot(bx - ax, by - ay); if (l < 1) continue;
      const ux = (bx - ax) / l, uy = (by - ay) / l;
      for (let m = 0; m <= l; m += 2.5) { // welche Felder die Strecke berührt
        const f = Math.floor((ax + ux * m - X0) / FELD), g = Math.floor((ay + uy * m - Y0) / FELD); if (f < 0 || g < 0 || f >= FELDER || g >= FELDER) continue;
        const k = g * FELDER + f, cx = X0 + (f + 0.5) * FELD, cy = Y0 + (g + 0.5) * FELD, t = Math.max(0, Math.min(l, (cx - ax) * ux + (cy - ay) * uy)), px = ax + ux * t - cx, py = ay + uy * t - cy, q = Math.hypot(px, py) + (b < 4 ? 3 : 0);
        if (q < beste[k]) { beste[k] = q; lage.set([px, py, Math.atan2(uy, ux), b], k * 4); }
      }
    }
  }
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let k = 0; k < beste.length; k++) {
    if (beste[k] > 1e8) continue;
    const f = k % FELDER, g = Math.floor(k / FELDER), px = lage[k * 4], py = lage[k * 4 + 1], w = lage[k * 4 + 2], b = lage[k * 4 + 3], ux = Math.cos(w), uy = Math.sin(w), z = (n: number) => h2(f * 7 + n * 131, g * 13 + n * 57);
    // eine Stelle längs/quer zur Achse suchen, an der alles (Halbmaße ex, ey im Feld) ins Feld passt
    const stelle = (n: number, quer: number, ex: number, ey: number) => { for (let v = 0; v < 8; v++) { const t = (z(n + v) - 0.5) * 8, x = px + ux * t - uy * quer, y = py + uy * t + ux * quer; if (Math.abs(x) + ex < 4.95 && Math.abs(y) + ey < 4.95) return [x, y] as const; } return null; };
    const o = k * 4, o2 = (FELDER * FELDER + k) * 4; d[o + 2] = byte(((w / Math.PI) % 1 + 1) % 1);
    let geflickt = false;
    if (z(1) < 0.34) {
      const quer = z(2) < 0.38, hl = quer ? 0.28 + z(3) * 0.4 : 0.9 + z(3) * 2.6, hb = quer ? b / 2 + 0.6 : 0.3 + z(4) * 0.65;
      const c = stelle(10, quer ? 0 : (z(5) - 0.5) * (b - 2 * hb), Math.abs(ux) * hl + Math.abs(uy) * hb, Math.abs(uy) * hl + Math.abs(ux) * hb);
      if (c) { d[o2] = byte(c[0] / 10 + 0.5); d[o2 + 1] = byte(c[1] / 10 + 0.5); d[o2 + 2] = byte(hl / 5); d[o2 + 3] = byte(hb / 5); geflickt = true; }
    }
    const art = z(6) < 0.17 ? 4 : !geflickt && z(6) < 0.40 ? 1 + Math.floor(z(7) * 2.999) : 0;
    if (art) { const c = stelle(30, art === 4 ? (z(8) < 0.5 ? 0 : b * 0.22) : (z(8) - 0.5) * (b - 1.2), 1, 1); if (c) { d[o] = byte(c[0] / 10 + 0.5); d[o + 1] = byte(c[1] / 10 + 0.5); d[o + 3] = art * 50; } }
  }
  const t = new THREE.DataTexture(d, FELDER, FELDER * 2); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; plan.value.dispose(); plan.value = t;
}

async function laden() {
  angefragt = true;
  try {
    const b = new Image(); b.src = 'bodendetail/boden.webp'; await b.decode();
    const n = stufe > 1 ? N : N / 2, c = document.createElement('canvas'); c.width = c.height = n; // Handy: ein Viertel des Speichers
    const g = c.getContext('2d', { willReadFrequently: true })!;
    const grau = (i: number) => { g.drawImage(b, 0, i * N, N, N, 0, 0, n, n); const d = g.getImageData(0, 0, n, n).data, a = new Uint8Array(n * n); for (let k = 0; k < a.length; k++) a[k] = d[k * 4]; return a; };
    const textur = (fuell: (aus: Uint8Array) => void) => {
      const d = new Uint8Array(n * n * 4); fuell(d);
      const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true; t.anisotropy = stufe > 1 ? 8 : 2; t.needsUpdate = true; return t;
    };
    const pause = () => new Promise((r) => setTimeout(r, 0)); // zwischen den Schichten das Spiel zeichnen lassen
    const h = grau(0), ton = grau(1); await pause();
    // Splitt: Neigung aus den Nachbarhöhen, dazu Ton und Höhe
    const tk = textur((d) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, l = h[y * n + (x + n - 1) % n], r = h[y * n + (x + 1) % n], u = h[((y + n - 1) % n) * n + x], o = h[((y + 1) % n) * n + x];
      d[i * 4] = Math.max(0, Math.min(255, 128 + (l - r) * 0.5)); d[i * 4 + 1] = Math.max(0, Math.min(255, 128 + (u - o) * 0.5)); d[i * 4 + 2] = ton[i]; d[i * 4 + 3] = h[i]; } }); await pause();
    const lang = grau(2), netz = grau(3); const tr = textur((d) => { for (let i = 0; i < lang.length; i++) { d[i * 4] = lang[i]; d[i * 4 + 1] = netz[i]; d[i * 4 + 3] = 255; } }); await pause();
    const eh = grau(4), et = grau(5); const tl = textur((d) => { for (let i = 0; i < eh.length; i++) { d[i * 4] = eh[i]; d[i * 4 + 1] = et[i]; d[i * 4 + 3] = 255; } });
    for (const [u, t] of [[korn, tk], [riss, tr], [loch, tl]] as const) { u.value.dispose(); u.value = t; }
    da.value = 1;
  } catch (e) { console.warn('bodendetail: Textur fehlt, der Boden bleibt glatt', e); }
}

const KOPF = /* glsl */`
uniform sampler2D uKorn, uRiss, uLoch, uPlan; uniform float uBodenDa;
vec2 bodenNeig = vec2(0.0);
// Tiefe unter der Oberfläche in m. ein: Mitte des Einsatzes, Feld im Atlas, w = 0 kein Einsatz
float bodenTiefe(vec2 p, vec2 gx, vec2 gy, float lang, float netz, vec4 ein, vec2 dreh) {
  vec2 r = textureGrad(uRiss, p / 6.0, gx / 6.0, gy / 6.0).rg;
  float t = max((1.0 - r.r) * lang, (1.0 - r.g) * netz) * 0.025;
  if (ein.w > 0.0) {
    vec2 q = p - ein.xy; q = vec2(q.x * dreh.x + q.y * dreh.y, q.y * dreh.x - q.x * dreh.y) * 0.5;
    if (max(abs(q.x), abs(q.y)) < 0.49) t = max(t, (1.0 - textureGrad(uLoch, (q + 0.5) * 0.5 + vec2(mod(ein.z, 2.0), floor(ein.z * 0.5)) * 0.5, gx * 0.25, gy * 0.25).r) * 0.09);
  }
  return t;
}
// Platten: g Größe, versatz = halber Versatz jeder zweiten Reihe. Gibt Fugenanteil zurück, id = Platte, rand = Neigung der gerundeten Kante
float bodenPlatte(vec2 w, vec2 g, float versatz, float px, out vec2 id, out vec2 rand, out vec2 innen) {
  vec2 p = w / g; p.x += versatz * step(1.0, mod(floor(p.y), 2.0)); id = floor(p); innen = (fract(p) - 0.5) * g;
  vec2 e = 0.5 * g - abs(innen); float weich = max(0.004, px);
  vec2 fu = (1.0 - smoothstep(vec2(0.004), vec2(0.004 + weich), e)) * min(1.0, 0.012 / px);
  vec2 fase = (1.0 - smoothstep(vec2(0.004), vec2(0.02), e)) * (1.0 - smoothstep(0.012, 0.03, px));
  rand = sign(innen) * fase;
  return max(fu.x, fu.y);
}
`;

const ASPHALT = /* glsl */`
/** Gehwegplatten 40 × 40 (Klasse 2), sonst Betonplatten 100 × 50. Gibt den Fugenanteil zurück (Gras wächst dort zuerst) */
float bodenPlatten(float klasse, vec2 w, vec2 gx, vec2 gy, float dist, inout vec3 d) {
  float px = max(length(gx), length(gy)), nah = 1.0 - smoothstep(16.0, 30.0, dist);
  vec2 id, rand, innen; float fu = klasse == 2.0 ? bodenPlatte(w, vec2(0.4), 0.0, px, id, rand, innen) : bodenPlatte(w, vec2(1.0, 0.5), 0.5, px, id, rand, innen);
  float a = h21(id), b = h21(id + 17.3), c = h21(id + 41.9), gross = rauschen(w * 0.09 + 12.0), mittel = rauschen(w * 0.7 + 5.0);
  vec4 k = textureGrad(uKorn, w / 1.3, gx / 1.3, gy / 1.3);
  float breit = klasse == 2.0 ? 0.4 : 0.7;
  // jede Platte liegt etwas anders: leicht gekippt, einzelne abgesackt, manche gesprungen
  bodenNeig += ((vec2(a, b) - 0.5) * 0.07 + rand * 0.55 + (k.rg - 0.502) * 0.45) * (1.0 - smoothstep(25.0, 60.0, dist));
  float bruch = 0.0;
  if (c < 0.05 && dist < 30.0) {
    float r = b * 6.283; vec2 n = vec2(cos(r), sin(r)); float q = dot(innen, n) + (a - 0.5) * 0.12 + (rauschen(w * 14.0) - 0.5) * 0.05;
    bruch = (1.0 - smoothstep(0.0015, 0.003 + px, abs(q))) * min(1.0, 0.007 / px); bodenNeig += n * sign(q) * 0.05 * nah;
  }
  vec3 ton = klasse == 2.0 ? vec3(0.52, 0.51, 0.485) : vec3(0.47, 0.455, 0.43);
  d = ton * (0.87 + 0.2 * a) * mix(vec3(0.98, 1.0, 1.02), vec3(1.02, 1.0, 0.96), b) * (0.84 + 0.3 * mix(0.5, k.b, nah)) * (0.9 + 0.2 * gross);
  d *= 1.0 - 0.2 * smoothstep(0.6, 0.85, mittel) - 0.12 * smoothstep(0.35, 0.5, max(abs(innen.x), abs(innen.y)) / breit) * mittel; // Flecken, dunkler Rand
  if (h21(floor(w * 5.0) + 2.0) > 0.985) d *= 1.0 - 0.4 * (1.0 - smoothstep(0.012, 0.018, length(fract(w * 5.0) - 0.5) * 0.2)) * nah; // Kaugummi
  // Fuge: Sand, stellenweise Moos
  vec3 fuge = mix(vec3(0.2, 0.185, 0.16), vec3(0.13, 0.19, 0.06), smoothstep(0.5, 0.75, gross * 0.6 + mittel * 0.4)) * (0.7 + 0.6 * k.b);
  d = mix(d, fuge, fu * 0.88); d = mix(d, vec3(0.1), bruch * 0.8);
  return fu;
}
bool bodenNeu(float klasse, vec2 w, vec2 gx, vec2 gy, float dist, vec3 luft, inout vec3 d, inout float anteil, inout float rau) {
  if (uBodenDa < 0.5 || dist > 140.0) return false;
  float px = max(length(gx), length(gy)), nah = 1.0 - smoothstep(16.0, 30.0, dist);
  float hl = dot(luft, vec3(0.3, 0.59, 0.11));
  if (klasse == 1.0 || klasse == 7.0) {
    float gross = rauschen(w * 0.055 + 3.1), mittel = rauschen(w * 0.31 + 8.7), fein = rauschen(w * 1.7);
    // Lageplan des 10-m-Felds: Kanaldeckel oder Schlagloch, dazu Flickstelle längs oder quer zur Straße
    vec4 ein = vec4(0.0); vec2 dreh = vec2(1.0, 0.0); float neu = 0.0, naht = 0.0;
    ivec2 feld = ivec2(floor((w + 1000.0) / 10.0));
    if (dist < 90.0 && feld.x >= 0 && feld.y >= 0 && feld.x < 300 && feld.y < 300) {
      vec4 e = texelFetch(uPlan, feld, 0), fl = texelFetch(uPlan, feld + ivec2(0, 300), 0); vec2 mf = (vec2(feld) + 0.5) * 10.0 - 1000.0;
      float a = e.b * 3.14159; dreh = vec2(cos(a), sin(a));
      if (fl.b > 0.0) {
        vec2 q = w - mf - (fl.rg - 0.5) * 10.0; q = vec2(q.x * dreh.x + q.y * dreh.y, q.y * dreh.x - q.x * dreh.y);
        vec2 u = abs(q) - fl.ba * 5.0; float sd = max(u.x, u.y) + (fein - 0.5) * 0.03 + (rauschen(w * 11.0) - 0.5) * 0.02;
        neu = (1.0 - smoothstep(0.0, 0.004 + px, sd)) * (0.45 + 0.55 * h21(vec2(feld) + 5.0));
        naht = 1.0 - smoothstep(0.012, 0.02 + px, abs(sd));
        vec2 zu = u.x > u.y ? vec2(sign(q.x), 0.0) : vec2(0.0, sign(q.y)); // Flicken liegt etwas tiefer: Kante fällt nach innen
        bodenNeig -= vec2(zu.x * dreh.x - zu.y * dreh.y, zu.x * dreh.y + zu.y * dreh.x) * 0.35 * naht * nah;
      }
      if (e.a > 0.1) {
        vec2 mitte = mf + (e.rg - 0.5) * 10.0; float rk = floor(textureLod(uKarte, vMapUv + (mitte - w) / 250.0, 0.0).r * 255.0 + 0.5);
        float ck = mod(rk, 16.0); if (ck == 7.0 || (ck == 1.0 && rk > 230.0)) ein = vec4(mitte, floor(e.a * 5.1 + 0.5) - 1.0, 1.0);
      }
    }
    float lang = smoothstep(0.34, 0.6, gross * 0.6 + mittel * 0.4) * (1.0 - neu * 0.92);
    float netz = smoothstep(0.66, 0.8, rauschen(w * 0.16 + 77.0) * 0.75 + mittel * 0.25) * (1.0 - neu);
    vec2 p = w; float tief = 0.0, licht = 1.0;
#if BODEN_STUFE > 1
    vec3 blick = vWelt - cameraPosition; vec2 zug = vec2(blick.x, -blick.z) / max(0.06, -blick.y);
    float parallax = 1.0 - smoothstep(12.0, 20.0, dist);
    bool amLoch = ein.w > 0.0 && length(w - ein.xy) < 1.7;
    if (parallax > 0.0 && (lang + netz > 0.01 || amLoch)) {
      // Sehstrahl in Schritten nach unten, bis er unter der Fläche ist; dann zwischen den letzten beiden Schritten
      float grund = amLoch ? 0.09 : 0.025, schritt = grund / float(BODEN_SCHRITTE), s = 0.0, vor = 0.0, t = bodenTiefe(w, gx, gy, lang, netz, ein, dreh);
      zug = zug * min(1.0, 6.0 / max(length(zug), 0.001)) * parallax;
      for (int i = 0; i < BODEN_SCHRITTE; i++) {
        if (s >= t) break;
        vor = t - s; s += schritt; t = bodenTiefe(w + zug * s, gx, gy, lang, netz, ein, dreh);
      }
      if (s > 0.0) { float u = s - t; s -= schritt * clamp(u / max(u + vor, 1e-5), 0.0, 1.0); p = w + zug * s; }
      tief = min(s, bodenTiefe(p, gx, gy, lang, netz, ein, dreh) + 0.004);
  #if NUM_DIR_LIGHTS > 0
      if (tief > 0.008) { // Schatten der Lochkante: vom Grund aus zur Sonne hoch
        vec3 so = (vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz; vec2 sz = vec2(so.x, -so.z) / max(so.y, 0.12); float frei = 1.0;
        for (int i = 1; i <= 5; i++) { float h = tief * float(i) / 5.5; frei = min(frei, 1.0 + (bodenTiefe(p + sz * h, gx, gy, lang, netz, ein, dreh) - (tief - h)) * 90.0); }
        licht = mix(1.0, clamp(frei, 0.0, 1.0), 0.62);
      }
  #endif
    } else
#endif
    tief = bodenTiefe(w, gx, gy, lang, netz, ein, dreh);
    // Neigung aus der Tiefe der Nachbarpunkte
    float nz = 1.0 - smoothstep(20.0, 45.0, dist);
    if (nz > 0.0 && (tief > 0.0005 || ein.w > 0.0 || lang + netz > 0.01)) {
      float e = max(0.006, px * 0.8), t0 = bodenTiefe(p, gx, gy, lang, netz, ein, dreh);
      bodenNeig += clamp(vec2(bodenTiefe(p + vec2(e, 0.0), gx, gy, lang, netz, ein, dreh) - t0, bodenTiefe(p + vec2(0.0, e), gx, gy, lang, netz, ein, dreh) - t0) / e, -1.6, 1.6) * nz;
    }
    vec4 k = textureGrad(uKorn, p / 2.0, gx / 2.0, gy / 2.0);
    bodenNeig += (k.rg - 0.502) * 1.5 * nah;
    // Farbe: gealterter Asphalt ist hell und grau, frischer fast schwarz; Splitt schaut hervor, wo das Bitumen abgefahren ist
    vec3 alt = mix(vec3(0.158, 0.163, 0.17), vec3(0.222, 0.224, 0.224), gross);
    d = mix(alt, vec3(0.088, 0.092, 0.1), neu * 0.85) * (0.86 + 0.28 * mittel);
    d *= mix(1.0, 0.5 + 1.12 * k.b, mix(0.45, 1.0, nah));
    d *= 0.9 + 0.2 * fein;
    rau = 0.88 - 0.1 * neu;
    // Ölflecken und Staub in den Rissen
    d *= 1.0 - 0.32 * smoothstep(0.76, 0.9, rauschen(w * 0.62 + 19.0)) * (1.0 - neu * 0.6);
    d = mix(d, vec3(0.045, 0.045, 0.05), naht * 0.75); rau = mix(rau, 0.5, naht);
    d *= 1.0 - 0.72 * smoothstep(0.001, 0.016, tief) * (ein.w > 0.0 ? 0.55 : 1.0);
    if (ein.w > 0.0) {
      vec2 q = p - ein.xy; q = vec2(q.x * dreh.x + q.y * dreh.y, q.y * dreh.x - q.x * dreh.y) * 0.5;
      if (max(abs(q.x), abs(q.y)) < 0.49) {
        vec2 la = textureGrad(uLoch, (q + 0.5) * 0.5 + vec2(mod(ein.z, 2.0), floor(ein.z * 0.5)) * 0.5, gx * 0.25, gy * 0.25).rg;
        if (ein.z > 2.5) { float eis = 1.0 - smoothstep(0.195, 0.198 + px, length(q)); d = mix(d, vec3(0.2, 0.185, 0.17) * (0.35 + 1.2 * la.g) * (0.4 + 0.6 * la.r), eis); rau = mix(rau, 0.55, eis); }
        else d = mix(d, vec3(0.42, 0.37, 0.31) * (0.35 + 0.95 * la.g), smoothstep(0.035, 0.06, tief));
      }
    }
    if (klasse == 7.0) { // Stellplatzlinien: abgerieben, in Rissen unterbrochen
      float li = (1.0 - smoothstep(0.045, 0.05 + px, abs(fract(w.x / 2.6) - 0.5) * 2.6)) * step(fract(w.y / 5.0), 0.9);
      d = mix(d, vec3(0.72, 0.71, 0.67) * (0.8 + 0.3 * k.b), li * smoothstep(0.2, 0.5, fein * 0.55 + mittel * 0.3 + k.b * 0.4) * (1.0 - smoothstep(0.002, 0.01, tief)));
    }
    d *= licht; anteil = 0.93;
    if (uNass > 0.0) {
      float pf = max(smoothstep(0.52, 0.68, fbm(w * 0.21 + 3.7)), smoothstep(0.03, 0.05, tief)); // im Schlagloch steht das Wasser
      d *= 1.0 - uNass * (0.18 + 0.3 * pf); rau = mix(rau, mix(0.42, 0.06, pf), uNass); bodenNeig *= 1.0 - (0.55 + 0.35 * pf) * uNass; // nass füllt das Korn, sonst glitzert jeder Stein einzeln
    }
    return true;
  }
  if (klasse == 2.0 || klasse == 11.0) { bodenPlatten(klasse, w, gx, gy, dist, d); anteil = 0.93; rau = 0.9; return true; }
  return false;
}
`;

const ersetzt = (s: string, a: string, b: string) => { if (!s.includes(a)) console.warn('bodendetail: Anschluss fehlt im Bodenshader:', a.slice(0, 60)); return s.replace(a, () => b); };

/** Hängt die Tiefe in den fertigen Bodenshader ein */
export function bodenDetail(sh: { uniforms: Record<string, THREE.IUniform>; fragmentShader: string }) {
  if (!stufe) return;
  if (!angefragt) void laden();
  Object.assign(sh.uniforms, { uKorn: korn, uRiss: riss, uLoch: loch, uPlan: plan, uBodenDa: da });
  let f = sh.fragmentShader;
  f = ersetzt(f, 'void main() {', `#define BODEN_STUFE ${stufe}\n#define BODEN_SCHRITTE 10\n${KOPF}${ASPHALT}\nvoid main() {`);
  // Ableitungen vor allen Verzweigungen, sonst sind sie an den Kanten der Bodenklassen Zufall
  f = ersetzt(f, 'float dist = length(vWelt - cameraPosition);', 'float dist = length(vWelt - cameraPosition); vec2 bgx = dFdx(w), bgy = dFdy(w);');
  f = ersetzt(f, 'if (klasse == 1.0 || klasse == 7.0) { // Asphalt', 'if (bodenNeu(klasse, w, bgx, bgy, dist, luft, d, anteil, rau)) {\n  } else if (klasse == 1.0 || klasse == 7.0) { // Asphalt');
  // Höfe, Plätze, Einfahrten: dieselben Platten; Farbe und Fuge aus stadt.ts werden danach überschrieben, das Gras in den Fugen bleibt
  // Das Steinrelief aus grafik/relief.ts gilt dort nur, wo unsere Platten nicht liegen (sonst doppelte Fugen); Pflaster bekommt es ganz von dort
  f = ersetzt(f, 'anteil = 0.55; kornMass = 0.8; neig = steinNeigung(fract(p - 0.015) - 0.5, 0.03, floor(p), 0.03) * nahN;', 'anteil = 0.55;\n    if (uBodenDa > 0.5 && dist < 140.0) { fuge = bodenPlatten(klasse, w, bgx, bgy, dist, d); anteil = 0.8; } else { kornMass = 0.8; neig = steinNeigung(fract(p - 0.015) - 0.5, 0.03, floor(p), 0.03) * nahN; }');
  f = ersetzt(f, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(bodenNeig.x, 0.0, -bodenNeig.y, 0.0)).xyz);');
  sh.fragmentShader = f;
}
