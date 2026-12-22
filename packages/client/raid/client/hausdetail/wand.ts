// Wandoberflächen der aufgewerteten Häuser: Korn (Putz, Backstein, Naturstein, Holz, Beton, Metall), plastische Fugen und Vorsprünge,
// Schlagschatten darunter und Verwitterung. Läuft am Ende des Fassaden-Shaders (stadt.ts, Suchwort DETAIL_WAND) und ändert dort nur
// farbe, rau und dN. Die Texturen baut werkzeug/hausdetail_texturen.py: ein Graustufen-Streifen aus Höhen und Masken, aus dem hier
// beim Laden Normalen und Verdeckung entstehen.
import * as THREE from 'three';

/** Kantenlänge einer Schicht und Schichten im Streifen, gleich wie SCHICHTEN im Python-Skript */
const N = 512, HOEHEN = 9, ABPLATZ = 9, RISSE = 10, MASKEN = 11;
/** Schichten im Spiel: 0 Rauputz, 1 Feinputz, 2 Ziegelkorn, 3 Naturstein, 4 Holz, 5 Beton, 6 Blech, 7 Waschbeton, 8 Unebenheit der Wand,
 *  9 Abplatzungen mit Rissen, 10 Masken (Schmutzfahnen, Flecken, Spritzer, Moos) */
const SCHICHTEN = 11;
/** Weichzeichner vor dem Ableiten: flache Formen hätten sonst Treppen aus den 256 Stufen des Bildes */
const WEICH = [0, 0, 0, 0, 0, 0, 2, 0, 4, 1];

/** Mittelwert über (2r+1)² Pixel, kachelbar */
function weich(h: Float32Array, r: number): Float32Array {
  if (!r) return h;
  const t = new Float32Array(N * N), z = new Float32Array(N * N), f = 1 / (2 * r + 1), m = N - 1;
  for (let y = 0; y < N; y++) {
    let s = 0; for (let k = -r; k <= r; k++) s += h[y * N + (k & m)];
    for (let x = 0; x < N; x++) { t[y * N + x] = s * f; s += h[y * N + ((x + r + 1) & m)] - h[y * N + ((x - r) & m)]; }
  }
  for (let x = 0; x < N; x++) {
    let s = 0; for (let k = -r; k <= r; k++) s += t[(k & m) * N + x];
    for (let y = 0; y < N; y++) { z[y * N + x] = s * f; s += t[((y + r + 1) & m) * N + x] - t[((y - r) & m) * N + x]; }
  }
  return z;
}

/** Eine Schicht füllen: R, G = Gefälle (0,5 = eben, je Schicht auf gleiche Streuung gebracht), B = Höhe, A = Verdeckung oder vierte Maske */
function schichtFuellen(ziel: Uint8Array, nr: number, grau: (i: number) => Uint8ClampedArray) {
  const o = nr * N * N * 4, n = N * N, m = N - 1;
  if (nr === SCHICHTEN - 1) { for (let k = 0; k < 4; k++) { const g = grau(MASKEN + k); for (let i = 0; i < n; i++) ziel[o + i * 4 + k] = g[i * 4]; } return; }
  const g = grau(nr), roh = new Float32Array(n); for (let i = 0; i < n; i++) roh[i] = g[i * 4] / 255;
  const h = weich(weich(roh, WEICH[nr]), WEICH[nr]), tief = nr < HOEHEN ? weich(h, 7) : null, riss = nr === ABPLATZ ? grau(RISSE) : null;
  const dx = new Float32Array(n), dy = new Float32Array(n); let q = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, a = h[y * N + ((x + 1) & m)] - h[y * N + ((x - 1) & m)], b = h[((y + 1) & m) * N + x] - h[((y - 1) & m) * N + x];
    dx[i] = a; dy[i] = b; q += a * a + b * b;
  }
  const f = 127 / (3.2 * Math.sqrt(q / (2 * n)));
  for (let i = 0; i < n; i++) {
    const j = o + i * 4;
    ziel[j] = Math.max(0, Math.min(255, 127.5 + dx[i] * f)); ziel[j + 1] = Math.max(0, Math.min(255, 127.5 + dy[i] * f)); ziel[j + 2] = h[i] * 255;
    ziel[j + 3] = riss ? riss[i * 4] : Math.max(0, Math.min(255, 127.5 + (h[i] - tief![i]) * 255));
  }
}

const da = { value: 0 }, tex = { value: new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 128]), 1, 1, 1) };
tex.value.needsUpdate = true;
let geladen = false;
async function laden() {
  geladen = true;
  try {
    const b = new Image(); b.src = 'hausdetail/wand.webp'; await b.decode();
    const c = document.createElement('canvas'); c.width = N; c.height = N;
    const g = c.getContext('2d', { willReadFrequently: true })!, daten = new Uint8Array(N * N * 4 * SCHICHTEN);
    const grau = (i: number) => { g.drawImage(b, 0, i * N, N, N, 0, 0, N, N); return g.getImageData(0, 0, N, N).data; };
    // je Schicht einige ms Rechnen: dazwischen das Spiel zeichnen lassen
    for (let i = 0; i < SCHICHTEN; i++) { schichtFuellen(daten, i, grau); await new Promise((r) => setTimeout(r, 0)); }
    const t = new THREE.DataArrayTexture(daten, N, N, SCHICHTEN);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
    tex.value.dispose(); tex.value = t; da.value = 1;
  } catch (e) { console.warn('hausdetail: Wandtextur fehlt, Wände bleiben glatt', e); }
}
/** Der Zugriff auf tWdTex beim Übersetzen des Fassaden-Programms stößt das Laden an: Am Handy läuft dieses Programm nie, dort fällt auch
 *  der Download weg */
export const WAND_UNIFORMS: Record<string, { value: unknown }> = { uWdDa: da, get tWdTex() { if (!geladen && typeof document !== 'undefined') void laden(); return tex; } };

export const WAND_KOPF = `
uniform highp sampler2DArray tWdTex; uniform float uWdDa;
// Maße für wdRelief: A = Fensterzahl, erster Rand, Achsabstand, Geschosshöhe; B = halbe Fensterbreite, Höhe, Brüstung, Platz bis zur Traufe;
// C = Höhe (m) von Fasche, Brüstungsfeld, Verdachung, Lisene; D = Gesims, Brüstungsband, Sockel, 1 = Laden im Erdgeschoss;
// E = Mitte erste Tür, zweite Tür, halbe Sperrbreite, Fensterachse der gemalten Tür; V = Verdachung: Unterkante über dem Fenster, halbe Breite;
// Vorsprung der Fensterbank, größte Höhe einer Fensteroberkante (Block)
vec4 wdA, wdB, wdC, wdD, wdE, wdV; float wdK;
float wdKante(float d) { return clamp(d / wdK + 0.5, 0.0, 1.0); }
/** Vorsprung der Wand in m an der Stelle p – dieselben Kanten, die der Fassaden-Shader als Farbe malt */
float wdRelief(vec2 p) {
  float st = floor(p.y / wdA.w), rv = p.y - st * wdA.w, x = p.x - wdA.y, iu = floor(x / wdA.z), ru = abs(x - (iu + 0.5) * wdA.z), oben = step(0.5, st);
  float gv = abs(mod(p.y - 0.12 + wdA.w * 0.5, wdA.w) - wdA.w * 0.5), bv = mod(p.y + 0.3, wdA.w) - 0.3;
  float h = max(wdD.z * wdKante(0.55 - p.y), step(wdA.w * 0.9, p.y) * max(wdD.x * wdKante(0.12 - gv), wdD.y * wdKante(min(bv, wdB.z - 0.04 - bv))));
  float mitte = wdA.y + (iu + 0.5) * wdA.z, hh = min(wdB.y, wdB.w - st * wdA.w - wdB.z), so = rv - wdB.z;
  bool frei = x > 0.0 && iu < wdA.x && hh > 0.6 && st * wdA.w + wdB.z + hh < wdV.w && !(oben < 0.5 && (wdD.w > 0.5 || min(abs(mitte - wdE.x), abs(mitte - wdE.y)) < wdE.z || abs(iu - wdE.w) < 0.5));
  h = max(h, wdC.w * oben * wdKante(0.2 - abs(ru - wdA.z * 0.5)));
  if (frei) {
    h = max(h, wdC.x * wdKante(min(wdB.x + 0.24 - ru, min(so + 0.15, hh + 0.24 - so))));
    h += wdC.y * oben * (0.6 * wdKante(min(wdB.x - ru, min(so + 0.78, -0.26 - so))) - 1.6 * wdKante(min(wdB.x - 0.04 - ru, min(so + 0.74, -0.3 - so))));
    h = max(h, wdC.z * oben * wdKante(min(wdV.y - ru, min(so - hh - wdV.x - 0.05, hh + wdV.x + 0.2 - so))));
    h = max(h, wdV.z * wdKante(min(wdB.x + 0.14 - ru, min(so + 0.2, -0.12 - so))));
  }
  return h;
}
/** Fuge der Breite breit ab jedem Vielfachen von per: x = Tiefe 0..1, y = Neigung der Flanke (nach außen positiv in x). fp = Pixelgröße in m */
vec2 wdFuge(float x, float per, float breit, float fp) {
  float d = mod(x - breit * 0.5 + per * 0.5, per) - per * 0.5, r = breit * 0.5 + max(0.003, fp), w = r * 0.75, t = clamp((r - abs(d)) / w, 0.0, 1.0);
  return vec2(t * t * (3.0 - 2.0 * t), -sign(d) * 6.0 * t * (1.0 - t) / w) * (breit / (breit + 1.5 * fp));
}`;

export const WAND_STUECK = `
if (dMat > 0 && dMat < 7 && uWdDa > 0.5) {
  // Pixelgröße auf der Wand aus der Weltlage: gilt auch dort, wo u an Abschnittsgrenzen springt
  vec2 wdX = vec2(dot(dpx, dT), dot(dpx, dB)), wdY = vec2(dot(dpy, dT), dot(dpy, dB)), wdF = abs(wdX) + abs(wdY);
  float wdFp = max(wdF.x, wdF.y), wdAb = distance(cameraPosition, vHausW), wdNah = 1.0 - smoothstep(35.0, 62.0, wdAb);
  // Texturlage längs der Wand aus der Weltlage statt aus u: u beginnt an jedem Wandstück neu, gleiche Flecken stünden sonst nebeneinander.
  // Geht nur, weil dT aus der Eckennormale kommt (stadt.ts): Aus Bildschirmableitungen wäre der Fehler bei 1000 m Weltkoordinate ein Meter
  vec2 wdP = vec2(u, v), wdW = vec2(dot(vHausW, dT), v), wdN = vec2(0.0); // wdN = Neigung der Normale (längs, hoch)
  bool wdFen = !neben && !fw && L > 2.2, altbau = !block && !neben && !rasterF;
  float wdZ = fract(s * 77.7), wdAlt = modern ? 0.06 + 0.14 * wdZ : block ? 0.25 + 0.35 * wdZ : foto ? 0.3 + 0.35 * wdZ : neben ? 0.55 + 0.4 * wdZ : 0.4 + 0.6 * wdZ;

  // Fensterraster wie oben im Fensterblock (dessen Variablen sind hier schon weg), Maße für wdRelief
  float ft = foto ? (fotoArt > 1.5 ? 0.6 : fract(s * 13.7) * 0.55) : fract(s * 13.7), b = fb, hh = fh, sohle = 0.95;
  if (!fw && ft >= 0.35 && ft < 0.55) b *= 1.18;
  if (!fw && ft >= 0.55 && ft < 0.8) { hh *= 1.14; b *= 0.92; }
  if (block) { b = 1.45 + fract(s * 3.1) * 0.5; hh = 1.38; sohle = 0.9; }
  if (modern) { b = min(abstand - 0.5, abstand * (0.6 + 0.22 * fract(s * 3.1))); sohle = bodentief ? 0.08 : 0.6; hh = geschoss - sohle - 0.42; }
  float zahl = wdFen ? max(1.0, floor((L - 1.4) / abstand)) : 0.0, stock = floor(v / geschoss), rv = v - stock * geschoss;
  bool gz = altbau && !fw && ft >= 0.55 && ft < 0.8, fasch = altbau && !fw && !ziegel && fract(s * 29.3) < 0.65, faschV = fasch && !foto && fract(s * 17.1) < 0.55;
  bool wdTuer = vLoch.w > 0.0;
  wdA = vec4(zahl, (L - zahl * abstand) * 0.5, abstand, geschoss);
  wdB = vec4(b * 0.5, hh, sohle, !block && !giebelW && traufH > 2.5 ? traufH - 0.42 : 1000.0);
  wdC = vec4(fasch ? 0.018 : 0.0, fasch && (gz || fract(s * 31.7) < 0.4) ? 0.016 : 0.0, gz || faschV ? 0.09 : 0.0, wdFen && !ziegel && !rasterF && zahl > 1.5 && fract(s * 83.1) < 0.2 ? 0.022 : 0.0);
  wdD = vec4(!modern && !fw && !neben && (fract(s * 5.3) > 0.35 || ziegel) ? 0.045 : 0.0, block && !modern && fract(s * 41.3) < 0.7 ? 0.03 : 0.0, fw || neben ? 0.0 : modern ? -0.012 : 0.02, laden ? 1.0 : 0.0);
  wdE = vec4(vLoch.xy - (vFass.x - u), vLoch.z + 0.9, !wdTuer && !laden && s > 0.25 ? floor(zahl * 0.5) : -9.0);
  if (!wdTuer) wdE.xy = vec2(-1e3);
  wdV = vec4(faschV && !gz ? 0.24 : 0.12, b * 0.5 + (faschV && !gz ? 0.3 : 0.22), modern ? 0.03 : 0.08, block && traufH > 2.5 ? traufH + 0.4 : 1000.0);
  float iu = floor((u - wdA.y) / abstand), ru = u - wdA.y - (iu + 0.5) * abstand;
  if (stock > 0.5) hh = min(hh, wdB.w - stock * geschoss - sohle);
  bool spalte = iu >= 0.0 && iu < zahl && hh > 0.6 && stock * geschoss + sohle + hh < wdV.w && !(stock < 0.5 && (laden || min(abs(u - ru - wdE.x), abs(u - ru - wdE.y)) < wdE.z || abs(iu - wdE.w) < 0.5));
  // in der Maueröffnung (Laibung, Laden): nur Korn, keine Verwitterung und keine Vorsprünge
  bool offen = spalte && abs(ru) < b * 0.5 + 0.1 && rv > sohle - 0.13 && rv < sohle + hh + 0.27 && (rv < sohle + hh + 0.1 || dMat != 1 || fract(s * 97.3) < 0.25 && !block);

  // Werkstoff: Schicht, Kachelgröße (m), Stärke der Neigung und der Vertiefungen, Unebenheit der ganzen Wand
  float schicht = 1.0, kachel = 1.3, stark = 0.3, hohl = 0.22, uneben = 0.05; vec2 wdT = wdW;
  float glatt = 0.0, h0 = 0.0, schlag = 0.0; vec3 so = vec3(0.0, 0.7, 0.7);
#if NUM_DIR_LIGHTS > 0
  so = directionalLights[0].direction * mat3(viewMatrix); so = vec3(dot(so, dT), dot(so, dB), dot(so, dA)); // Sonne im Wandsystem
#endif
  if (wdNah > 0.0 && wdFen && !rasterF && !offen) {
    // Vorsprünge: Neigung aus drei Höhen (Kantenbreite wächst mit der Pixelgröße, also kein Flimmern), Schlagschatten der Sonne aus zwei
    float e = max(0.006, wdFp * 0.9); wdK = max(0.008, wdFp * 1.4);
    h0 = wdRelief(wdP);
    vec2 g = vec2(wdRelief(wdP + vec2(e, 0.0)), wdRelief(wdP + vec2(0.0, e))) - h0;
    wdN -= clamp(g / e, -2.2, 2.2) * wdNah;
    float dunkel = 0.22 * clamp((wdRelief(wdP + vec2(0.0, 0.05)) - h0) / 0.05, 0.0, 1.0); // Himmelslicht fehlt unter jedem Vorsprung
    if (so.z > 0.08) {
      vec2 je = clamp(so.xy / so.z, -3.0, 3.0); // Versatz auf der Wand je Meter Vorsprung
      schlag = max(clamp((wdRelief(wdP + je * 0.012) - h0 - 0.006) / 0.008, 0.0, 1.0), clamp((wdRelief(wdP + je * 0.045) - h0 - 0.03) / 0.02, 0.0, 1.0));
      schlag *= wdNah;
    }
    farbe *= 1.0 - dunkel * wdNah;
    glatt = smoothstep(0.004, 0.01, abs(h0)); // Faschen, Gesimse, Felder sind glatt gezogen, nicht gekratzt
  }

  if (dMat == 1) {
    bool rauh = !modern && !offen && glatt < 0.5 && (block ? fract(s * 51.7) < 0.35 : fract(s * 51.7) < 0.7);
    if (rauh) { schicht = 0.0; kachel = 0.92; stark = 0.62; hohl = 0.5; uneben = 0.1; }
    else if (modern) { stark = 0.2; hohl = 0.12; uneben = 0.025; }
    else uneben = 0.09;
    rau = 0.95;
  } else if (dMat == 2) {
    schicht = 2.0; kachel = 0.62; stark = 0.45; hohl = 0.4; uneben = 0.0; rau = 0.9;
    if (!offen) {
      float zr = floor(v / 0.075), zu = u + mod(zr, 2.0) * 0.125, st = floor(zu / 0.25), z = h21(vec2(st, zr) + s * 31.0);
      vec2 fv = wdFuge(v, 0.075, 0.0105, wdF.y), fu = wdFuge(zu, 0.25, 0.0125, wdF.x);
      wdN += vec2(fu.y, fv.y) * 0.004 * wdNah + (vec2(z, fract(z * 13.0)) - 0.5) * 0.09 * wdNah; // jeder Stein sitzt etwas anders
      farbe *= 1.0 - 0.3 * max(fv.x, fu.x) * wdNah; wdT += vec2(z, fract(z * 7.0)) * 5.0;
    }
  } else if (dMat == 3) {
    schicht = 3.0; kachel = 1.25; stark = 0.5; hohl = 0.34; uneben = 0.05; rau = 0.9;
    if (sandstein && v > 0.55 && !offen && glatt < 0.5) {
      float zr = floor(v / 0.38), zu = u + mod(zr, 2.0) * 0.45, st = floor(zu / 0.9), z = h21(vec2(st, zr) + s * 17.0);
      vec2 fv = wdFuge(v, 0.38, 0.0152, wdF.y), fu = wdFuge(zu, 0.9, 0.0135, wdF.x);
      wdN += vec2(fu.y, fv.y) * 0.007 * wdNah + (vec2(z, fract(z * 13.0)) - 0.5) * 0.06 * wdNah;
      farbe *= 1.0 - 0.35 * max(fv.x, fu.x) * wdNah; wdT += vec2(z, fract(z * 7.0)) * 5.0;
    } else if (v < 0.55 && !fw && !neben && fract(s * 21.7) < 0.65) { // Sockel aus einzelnen Steinen
      float st = floor(u / 0.94), z = h21(vec2(st, s * 90.0)); vec2 fu = wdFuge(u, 0.94, 0.012, wdF.x);
      wdN += vec2(fu.y * 0.006, 0.0) * wdNah + (vec2(z, fract(z * 13.0)) - 0.5) * 0.05 * wdNah;
      farbe *= (0.92 + 0.16 * fract(z * 5.0)) * (1.0 - 0.4 * fu.x * wdNah); wdT += vec2(z, fract(z * 7.0)) * 5.0;
    }
  } else if (dMat == 4) { schicht = 4.0; kachel = 0.7; stark = 0.4; hohl = 0.35; uneben = 0.0; }
  else if (dMat == 5) {
    schicht = 5.0; kachel = 1.6; stark = platten ? 0.12 : 0.3; hohl = platten ? 0.1 : 0.3; uneben = platten ? 0.0 : 0.03;
    if (block && !modern && fract(s * 41.3) >= 0.42) { schicht = 7.0; kachel = 0.62; stark = 0.7; hohl = 0.6; uneben = 0.0; rau = 0.92; } // Waschbeton
    vec2 fu = platten || neben || block ? wdFuge(u, 1.25, 0.015, wdF.x) : vec2(0.0), fv = platten ? wdFuge(rv, geschoss, 0.025, wdF.y) : vec2(0.0);
    wdN += vec2(fu.y, fv.y) * 0.008 * wdNah;
  } else { schicht = 6.0; kachel = 1.1; stark = 0.12; hohl = 0.12; uneben = 0.0; }
  if (dMat == 1 && altbau && !foto && !fw && !laden && !offen && fract(s * 19.3) < 0.3 && v > 0.55 && v < geschoss - 0.3) wdN.y += wdFuge(v - 0.55, 0.36, 0.0288, wdF.y).y * 0.013 * wdNah; // genutetes Erdgeschoss

  if (wdNah > 0.0) {
    vec4 k = textureGrad(tWdTex, vec3(wdT / kachel, schicht), wdX / kachel, wdY / kachel);
    wdN -= (k.rg * 2.0 - 1.0) * stark * wdNah; farbe *= 1.0 + (k.a - 0.5) * 2.0 * hohl * wdNah;
    if (uneben > 0.0) { vec2 kg = vec2(3.7, 2.9); wdN -= (textureGrad(tWdTex, vec3(wdW / kg, 8.0), wdX / kg, wdY / kg).rg * 2.0 - 1.0) * uneben * wdNah; }
  }

  if (!offen && dMat != 4 && dMat != 6) {
    vec2 km = vec2(4.1, 7.3);
    vec4 ma = textureGrad(tWdTex, vec3((wdW + s * 3.0) / km, 10.0), wdX / km, wdY / km);
    // Schmutzfahnen: unter Fensterbänken (an den Enden der Bank am stärksten), unter der Traufe, schwach unter Gesimsen
    float fahne = 0.0, tief = sohle - 0.2 - rv;
    if (spalte && tief > 0.0) fahne = smoothstep(b * 0.5 + 0.2, b * 0.5 + 0.1, abs(ru)) * mix(0.45, 1.0, smoothstep(b * 0.5 - 0.12, b * 0.5 + 0.08, abs(ru))) * exp(-tief * 1.7);
    if (traufH > 2.5 && !giebelW) fahne = max(fahne, 0.8 * exp(-abs(traufH + 0.5 - v) * 0.9));
    if (wdD.x > 0.0) fahne = max(fahne, 0.5 * exp(-(geschoss - rv) * 3.0));
    farbe *= mix(vec3(1.0), vec3(0.6, 0.57, 0.51), clamp(fahne * ma.r * (0.25 + wdAlt), 0.0, 1.0));
    farbe *= vec3(1.0) - vec3(0.95, 1.0, 1.12) * (0.04 + 0.12 * wdAlt) * ma.g * ma.g;
    // aufsteigende Feuchte mit hellem Salzrand, darunter Spritzschmutz vom Gehweg
    float linie = 0.25 + wdAlt * (0.55 + 0.35 * sin(u * 0.83 + s * 41.0) * sin(u * 0.31 + s * 17.0)) + (ma.g - 0.5) * 0.35, nass = smoothstep(linie + 0.1, linie - 0.16, v);
    farbe *= mix(vec3(1.0), vec3(0.69, 0.66, 0.6), nass * (0.3 + 0.6 * wdAlt));
    farbe *= 1.0 + 0.14 * wdAlt * smoothstep(0.16, 0.0, abs(v - linie - 0.1)) * ma.a;
    farbe = mix(farbe, vec3(0.17, 0.14, 0.1), 0.55 * ma.b * smoothstep(0.6, 0.05, v) * (0.35 + wdAlt));
    farbe *= mix(0.72, 1.0, smoothstep(0.0, 0.14, v + ma.a * 0.05));
    // Moos nur, wo die Sonne nie hinkommt: Nordwände, dicht über dem Boden
    float moos = smoothstep(0.1, 0.6, -dA.z) * wdAlt * smoothstep(0.55, 0.8, ma.a + 0.35 - v * 0.75);
    if (moos > 0.0) { farbe = mix(farbe, vec3(0.095, 0.12, 0.04) * (0.5 + ma.a), 0.85 * moos); wdN *= 1.0 - 0.5 * moos; rau = mix(rau, 1.0, moos); }

    if (dMat == 1 && !modern && wdNah > 0.0) {
      // Kachel schräg auf die Wand gedreht: dieselbe Stelle kehrt dadurch nie auf gleicher Höhe wieder
      const mat2 kd = mat2(0.8, 0.6, -0.6, 0.8) / 3.1;
      vec4 ab = textureGrad(tWdTex, vec3(kd * (wdW + s * 11.0), 9.0), kd * wdX, kd * wdY);
      vec2 ag = (ab.rg * 2.0 - 1.0) * mat2(0.8, 0.6, -0.6, 0.8);
      // Haarrisse, nur an einzelnen Stellen der Wand
      float stelle = sin(u * 0.61 + s * 71.0) * sin(v * 0.47 + s * 29.0), riss = smoothstep(0.895, 0.975, ab.a - wdFp * 1.5) * smoothstep(0.05, 0.4, abs(stelle) + wdAlt - 0.75) * wdNah;
      farbe *= 1.0 - 0.55 * riss;
      // abgeplatzter Putz: unten, unter Fensterbänken und an Hausecken; darunter Backstein, an Nachkriegsbauten grauer Unterputz
      // wenige Stellen je Wand, dort dafür richtige Stücke statt vieler Sprenkel
      float ort = stelle + 0.35 * smoothstep(2.0, 0.7, v) + 0.25 * fahne + 0.3 * smoothstep(1.0, 0.2, min(vFass.x, mod(vFass.z, 5000.0) - vFass.x));
      float grenze = 1.05 - 0.33 * smoothstep(0.5, 1.05, ort) * smoothstep(0.35, 0.8, wdAlt) * mix(0.35, 1.0, step(fract(s * 63.1), 0.4)), w = 0.012 + wdFp * 1.5, c = smoothstep(grenze - w, grenze + w, ab.b) * wdNah * (1.0 - glatt);
      if (c > 0.0) {
        float zr = floor(v / 0.075), zu = u + mod(zr, 2.0) * 0.125, z = h21(vec2(floor(zu / 0.25), zr) + s * 31.0);
        vec2 fv = wdFuge(v, 0.075, 0.0105, wdF.y), fu = wdFuge(zu, 0.25, 0.0125, wdF.x); float fg = max(fv.x, fu.x);
        vec3 grund = block ? vec3(0.4, 0.38, 0.34) * (0.85 + 0.3 * ma.g) : mix(vec3(0.42, 0.2, 0.13) * (0.7 + 0.6 * z), vec3(0.45, 0.41, 0.35), max(fg, 0.55 * smoothstep(0.35, 0.8, ma.g)));
        farbe = mix(farbe, grund * mix(0.8, 1.0, smoothstep(0.0, 0.1, ab.b - grenze)), c);
        if (!block) wdN = mix(wdN, wdN * 0.8 + vec2(fu.y, fv.y) * 0.003, c);
        // Bruchkante: Der Putz steht 1–2 cm vor, zur Sonne hin wirft er Schatten in die Stelle
        wdN += ag * 4.0 * c * (1.0 - c) * 1.1;
        if (so.z > 0.08) schlag = max(schlag, c * smoothstep(0.1, 0.6, -dot(ag, so.xy) / (length(ag) * length(so.xy) + 1e-4)) * smoothstep(0.12, 0.05, ab.b - grenze));
      }
    }
  }
  wdN = clamp(wdN, -2.0, 2.0);
  // dN nur stören: In der Laibung steht dort schon die Seitenfläche (fenster), Korn dann in deren Ebene
  dN = normalize(dN.z > 0.6 ? vec3(dN.xy + wdN, dN.z) : abs(dN.x) > abs(dN.y) ? dN + vec3(0.0, wdN.y, wdN.x) : dN + vec3(wdN.x, 0.0, wdN.y));
  // Schlagschatten: den Anteil zur Sonne hin aus der Normale nehmen. So fehlt genau das direkte Licht, im Baumschatten bleibt es gleich
  dN -= so * max(dot(dN, so), 0.0) * schlag;
}`;
