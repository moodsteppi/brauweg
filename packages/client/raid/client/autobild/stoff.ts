// Stoffe der Autos: ein Programm für alles Undurchsichtige (Lack mit Klarlack, Gummi, Chrom, Felge, Innenraum, Leuchten …), eins für
// Glas. Der Stoff steckt als Nummer an jeder Ecke (_daten aus werkzeug/autos), Farbe und Schaden kommen je Wagen. Himmel, Häuserkante
// und Straße spiegeln sich gerechnet: die Umgebungskarte der Szene ist dafür viel zu dunkel (environmentIntensity 0,06).
import * as THREE from 'three';
import { LATERNEN_GLSL, laternenUniforms } from '../laternen.ts';

export const einheit = {
  uTag: { value: 1 }, uZeit: { value: 0 }, uNormalen: { value: 0 }, uSonne: { value: new THREE.Vector3(0.4, 0.7, 0.3) }, uSchilder: { value: null as THREE.Texture | null },
};

/** Werte je Wagen: Reihenfolge = Schritt im verschachtelten Puffer (flotte.ts) */
export const FELDER = ['iOrt', 'iDreh', 'iFarbe', 'iZustand', 'iLicht', 'iFahrt', 'iSchaden', 'iNeig', 'iDelle', 'iHuelle'] as const;

const ECKE = /* glsl */`
  attribute vec4 _daten; attribute vec3 punkt;
  attribute vec4 iOrt, iDreh, iFarbe, iZustand, iLicht, iFahrt, iSchaden, iNeig;
  /** iDelle: je Zahl zwei Zonen (vorn + 8·vorn rechts, rechts + 8·hinten rechts, hinten + 8·hinten links, links + 8·vorn links, je 0–7);
   *  iHuelle: halbe Breite, halbe Länge, Höhe */
  attribute vec4 iDelle, iHuelle; varying float vBeule;
  varying vec3 vL; varying vec3 vNL; varying vec3 vWelt; varying float vAo;
  flat varying float vMat; flat varying float vTeil; flat varying float vNr;
  flat varying vec4 vFarbe, vZustand, vLicht, vSchaden; flat varying vec4 vDreh;
  vec3 qDreh(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
  vec3 xDreh(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c); }
  vec3 yDreh(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s); }
  vec3 zDreh(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z); }
  float hE(vec3 p) { p = fract(p * vec3(0.1031, 0.1130, 0.1370)); p += dot(p, p.yzx + 33.3); return fract((p.x + p.y) * p.z); }
  float rE(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hE(i), hE(i + vec3(1,0,0)), f.x), mix(hE(i + vec3(0,1,0)), hE(i + vec3(1,1,0)), f.x), f.y), mix(mix(hE(i + vec3(0,0,1)), hE(i + vec3(1,0,1)), f.x), mix(hE(i + vec3(0,1,1)), hE(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float zoneE(int z) { float q = iDelle[z / 2]; return (z % 2 == 0 ? mod(q, 8.0) : floor(q / 8.0)) / 7.0; }
  /** Dellen vom Rammen (raid-kern/rammen.ts): Das Blech weicht nach innen aus und wirft Falten, der Bug staucht sich, die Haube bäumt sich auf.
   *  Gibt zurück, wie stark die Ecke verbeult ist */
  float eindruecken(inout vec3 p) {
    if (iDelle.x + iDelle.y + iDelle.z + iDelle.w < 0.5) return 0.0;
    float hb = iHuelle.x, hl = iHuelle.y, s = iLicht.w * 57.0, r1 = rE(p * 2.7 + s), r2 = rE(p * 6.5 + s), falte = sin(p.z * 19.0 + r1 * 7.0 + p.y * 5.0), stark = 0.0; vec3 q = p, weg = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float d = zoneE(i); if (d < 0.01) continue;
      float a = float(i) * 0.785398, sx = -sin(a), sz = cos(a); // +x ist links
      vec2 m = vec2(sign(sx) * step(0.1, abs(sx)) * hb, abs(sz) > 0.1 ? sign(sz) * hl : 0.0), e = q.xz - m; bool flanke = abs(sz) < 0.1, ecke = abs(sx) > 0.1 && !flanke;
      float w = flanke ? exp(-e.y * e.y * 1.5) * smoothstep(hb * 0.45, hb * 0.95, abs(q.x)) * step(0.0, q.x * m.x) : ecke ? exp(-dot(e, e) * vec2(1.7, 0.95).x) : exp(-e.x * e.x * 1.9) * smoothstep(hl - 1.45, hl - 0.15, abs(q.z)) * step(0.0, q.z * m.y);
      float hoch = flanke ? smoothstep(1.35, 0.75, q.y) * 0.85 + 0.15 : smoothstep(1.25, 0.8, q.y); w *= hoch * d;
      float t = w * (flanke ? 0.36 : ecke ? 0.52 : 0.70) * (0.62 + 0.62 * r1); vec2 innen = flanke ? vec2(-sign(m.x), 0.0) : ecke ? normalize(vec2(-sign(m.x) * 0.75, -sign(m.y))) : vec2(0.0, -sign(m.y));
      weg.xz += innen * t; weg.y += w * (flanke ? (r2 - 0.5) * 0.10 : (r2 - 0.42) * 0.20 + smoothstep(0.62, 0.85, q.y) * 0.13); weg += vec3(falte * 0.045, falte * 0.04, falte * 0.03) * w; stark = max(stark, w);
    }
    p += weg; return stark;
  }
  /** Ecke des Wagens an ihren Platz: Räder drehen und lenken, Türen/Hauben an ihren Scharnieren, Aufbau neigt sich auf den Federn */
  void wagen(inout vec3 p, inout vec3 n) {
    vBeule = 0.0; int teil = int(_daten.y + 0.5), nr = int(_daten.w + 0.5), bits = int(iSchaden.z + 0.5);
    float seite = nr == 1 ? -1.0 : 1.0; bool rad = teil == 1 || teil == 5 || teil == 14;
    if (rad) {
      bool weg = ((bits >> nr) & 1) == 1, platt = ((bits >> (nr + 4)) & 1) == 1;
      if (teil == 14) { p = weg ? p + vec3(punkt.x, 0.0, punkt.z) : vec3(0.0, 0.4, 0.0); return; }
      if (teil == 1) { p = xDreh(p, iFahrt.y); n = xDreh(n, iFahrt.y); }
      if (nr < 2) { p = yDreh(p, iFahrt.x); n = yDreh(n, iFahrt.x); }
      { // Rad hinter einer eingedrückten Ecke steht schief und ist nach innen gerückt
        float d = zoneE(nr == 0 ? 7 : nr == 1 ? 1 : nr == 2 ? 5 : 3); if (d > 0.3) { float k = (d - 0.3) * seite; p = zDreh(p, k * 0.34); n = zDreh(n, k * 0.34); p = yDreh(p, k * (nr < 2 ? 0.5 : -0.25)); p.x -= k * 0.10; p.z -= (nr < 2 ? 1.0 : -1.0) * abs(k) * 0.12; }
      }
      p += punkt;
      if (weg) { p = teil == 1 ? vec3(0.0, 0.4, 0.0) : p; }
      if (platt) { p.y -= 0.055; float d = max(0.0, 0.05 - p.y); p.x += sign(p.x) * d * 0.5; p.y = max(p.y, 0.004); }
      return;
    }
    if (teil == 9) { p = xDreh(p - punkt, -iSchaden.y) + punkt; n = xDreh(n, -iSchaden.y); }
    else if (teil == 10) { float a = -seite * iSchaden.x * (nr == 1 ? step(1.0, iSchaden.x) * 0.7 : 1.0); p = yDreh(p - punkt, a) + punkt; n = yDreh(n, a); }
    else if (teil == 12) { p = zDreh(p, -iFahrt.x * 3.0); n = zDreh(n, -iFahrt.x * 3.0); p = xDreh(p, 0.42) + punkt; n = xDreh(n, 0.42); }
    else if (teil == 13) { p = xDreh(p - punkt, iNeig.w) + punkt; n = xDreh(n, iNeig.w); }
    if (_daten.x > 26.5 && _daten.z / 255.0 > iZustand.z * 1.05) p = vec3(0.0, 0.4, 0.0); // Efeu erst so weit gewachsen
    // eingeschlagene Scheiben fallen ganz weg
    int bruch = int(iSchaden.z + 0.5) >> 8; if (int(_daten.x + 0.5) == 24) { bool fl = abs(normal.x) > 0.62; if ((fl && (bruch & 4) > 0) || (!fl && normal.z > 0.0 && (bruch & 2) > 0) || (!fl && normal.z < 0.0 && (bruch & 8) > 0)) p = vec3(0.0, 0.4, 0.0); }
    vBeule = eindruecken(p);
    // Unfall: Bug eingedrückt, dazu Beulen in der Flanke
    float k = iSchaden.w;
    if (k > 0.01) {
      float s = iLicht.w * 57.0, r1 = rE(p * 3.1 + s), r2 = rE(p * 7.3 + s), schraeg = 0.55 + 0.45 * sin(s) * sign(p.x) * min(1.0, abs(p.x));
      float vorn = smoothstep(0.95, 2.2, p.z); p.z -= vorn * k * schraeg * (0.16 + 0.34 * r1); p.y += vorn * k * (r2 - 0.45) * 0.16; p.x += vorn * k * (r1 - 0.5) * 0.12;
      float f = smoothstep(0.52, 0.8, rE(vec3(p.z * 1.3, p.y * 1.6, s))) * smoothstep(0.55, 0.85, abs(p.x)) * smoothstep(1.15, 0.8, p.y); p.x -= sign(p.x) * f * k * 0.075;
    }
    p.y -= 0.35; p = zDreh(xDreh(p, iNeig.x), iNeig.y); n = zDreh(xDreh(n, iNeig.x), iNeig.y); p.y += 0.35 + iNeig.z;
  }`;
const ECKE_START = /* glsl */`
  vec3 pL = position, nL = normal; vL = teilOrt(); vNL = normal; vAo = _daten.z / 255.0; vMat = _daten.x; vTeil = _daten.y; vNr = _daten.w;
  vFarbe = iFarbe; vZustand = iZustand; vLicht = iLicht; vSchaden = iSchaden; vDreh = iDreh;
  wagen(pL, nL); vec3 objectNormal = qDreh(iDreh, nL);`;
const ECKE_ORT = /* glsl */`vec3 transformed = qDreh(iDreh, pL) + iOrt.xyz; vWelt = transformed;`;
const TEIL_ORT = /* glsl */`
  // Muster (Schmutz, Rost, Profil) hängen am Wagen; Räder rechnen um ihre Nabe
  vec3 teilOrt() { return position; }`;

export const HIMMEL = /* glsl */`
  uniform float uTag; uniform vec3 uSonne; uniform float uZeit;
  float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.1130, 0.1370)); p += dot(p, p.yzx + 33.3); return fract((p.x + p.y) * p.z); }
  float r3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y), mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
  /** gespiegelte Umgebung: Himmel mit hellem Dunst, darunter eine unregelmäßige Kante aus Häusern und Bäumen, unten die Straße */
  vec3 umgebung(vec3 r, vec3 ort, float rauh) {
    float w = max(0.04, rauh * 0.9);
    vec3 him = mix(vec3(0.86, 0.90, 0.93), vec3(0.20, 0.38, 0.68), pow(clamp(r.y, 0.0, 1.0), 0.55));
    float wolke = r3(vec3(r.xz / max(0.18, r.y) * 1.1 + ort.xz * 0.004, 3.0)); him = mix(him, vec3(1.0), smoothstep(0.5, 0.8, wolke) * 0.55 * smoothstep(0.02, 0.3, r.y));
    him += vec3(1.0, 0.86, 0.66) * pow(max(0.0, dot(r, uSonne)), 24.0) * 0.8;
    float az = atan(r.x, r.z) * 6.0; vec2 hz = ort.xz * 0.045;
    float kante = 0.10 + 0.20 * r3(vec3(floor(az * 1.4 + hz.x), floor(hz.y), 1.0)) + 0.06 * r3(vec3(az * 5.0, hz));
    vec3 haus = mix(vec3(0.30, 0.27, 0.23), vec3(0.15, 0.18, 0.12), r3(vec3(az * 0.9, hz + 7.0))) * (0.7 + 0.5 * r3(vec3(az * 7.0, r.y * 40.0, 2.0)));
    vec3 boden = vec3(0.17, 0.165, 0.155) * (0.55 + 0.45 * smoothstep(0.0, -0.6, r.y));
    vec3 f = mix(haus, him, smoothstep(kante - w, kante + w, r.y)); f = mix(boden, f, smoothstep(-w, w * 0.6, r.y));
    return f * mix(vec3(0.012, 0.016, 0.026), vec3(1.0), uTag);
  }`;

const FLAECHE = /* glsl */`
  varying vec3 vL; varying vec3 vNL; varying vec3 vWelt; varying float vAo;
  flat varying float vMat; flat varying float vTeil; flat varying float vNr;
  flat varying vec4 vFarbe, vZustand, vLicht, vSchaden; flat varying vec4 vDreh;
  uniform float uNormalen; uniform sampler2D uSchilder; varying float vBeule; ${HIMMEL}
  // Farbe und Rauheit je Stoffnummer (werkzeug/autos/modell.js, S)
  const vec4 STOFF[29] = vec4[29](vec4(0.5), vec4(0.032,0.032,0.034,0.72), vec4(0.008,0.008,0.009,0.12), vec4(0.018,0.018,0.018,0.8), vec4(0.024,0.023,0.022,0.92), vec4(0.62,0.63,0.64,0.16),
    vec4(0.42,0.43,0.45,0.3), vec4(0.012,0.012,0.012,0.95), vec4(0.055,0.055,0.06,0.95), vec4(0.04,0.04,0.043,0.8), vec4(0.8,0.8,0.78,0.4), vec4(0.30,0.008,0.008,0.18), vec4(0.6,0.2,0.02,0.2),
    vec4(0.6,0.62,0.65,0.03), vec4(0.75,0.78,0.8,0.05), vec4(0.02,0.02,0.021,0.5), vec4(0.33,0.31,0.29,0.45), vec4(0.2,0.09,0.04,0.95), vec4(0.10,0.10,0.105,0.6), vec4(0.33,0.13,0.08,0.95),
    vec4(0.72,0.74,0.76,0.15), vec4(0.05,0.05,0.05,0.85), vec4(0.3,0.0,0.0,0.1), vec4(0.01,0.012,0.014,0.1), vec4(0.010,0.012,0.012,0.06), vec4(0.55,0.57,0.6,0.08), vec4(0.36,0.37,0.39,0.18), vec4(0.04,0.07,0.015,0.5), vec4(0.06,0.04,0.025,0.9));
  float gMetall, gKlar, gRauh, gSpiegel; vec3 gLeucht;`;
const FLAECHE_FARBE = /* glsl */`
  int mat = int(vMat + 0.5); vec4 st = STOFF[mat]; vec3 f = st.rgb; gRauh = st.a; gMetall = (mat == 5 || mat == 6 || mat == 13 || mat == 16 || mat == 26) ? 0.9 : 0.0; gKlar = 0.0; gLeucht = vec3(0.0); gSpiegel = 1.0;
  float abst = length(vViewPosition), samen = vLicht.w; vec3 nW = normalize(qD(vDreh, vNL)); bool radTeil = vTeil > 0.5 && vTeil < 5.5;
  if (mat == 0) { f = vFarbe.rgb; gMetall = 0.35 * min(1.0, vFarbe.w); gRauh = 0.42; gKlar = 1.0;
    if (abst < 7.0) { float fl = h31(floor(vL * 900.0)); f *= 1.0 + (fl - 0.5) * 0.36 * min(1.0, vFarbe.w) * smoothstep(4.5, 1.2, abst); } }
  else if (mat == 10) { vec2 uv = vec2(clamp(abs(vNL.z) > 0.5 ? (vNL.z > 0.0 ? vL.x : -vL.x) / 0.52 + 0.5 : 0.0, 0.002, 0.998), clamp(vAo, 0.02, 0.98)); float nr = floor(fract(samen * 7.13) * 32.0);
    f = texture2D(uSchilder, (vec2(mod(nr, 4.0), floor(nr / 4.0)) + uv) / vec2(4.0, 8.0)).rgb * 0.82; }
  else if (mat == 15) { vec2 g = vL.xy * vec2(46.0, 60.0); g.x += mod(floor(g.y), 2.0) * 0.5; vec2 c = abs(fract(g) - 0.5); float steg = smoothstep(0.30, 0.42, max(c.x, c.y)); f = mix(vec3(0.002), vec3(0.045), steg); }
  else if (mat == 4) { float a = atan(vL.y, vL.z), rr = length(vL.yz); float lauf = smoothstep(0.012, 0.004, abs(abs(vNL.x) - 0.0) - 0.45); float rille = step(0.8, fract(a * 11.5 + abs(vL.x) * 26.0)) * lauf; f *= 1.0 - 0.75 * rille; f = mix(f, vec3(0.075, 0.066, 0.052), 0.35 * vZustand.x * (0.4 + r3(vL * 30.0))); }
  else if (mat == 26) { f *= 0.55 + 0.6 * abs(fract(vL.x * 34.0) - 0.5) * 2.0; gSpiegel = 0.55; }
  else if (mat == 27) { float n = r3(floor(vL * 14.0) + samen), k = r3(vL * 45.0); f = mix(vec3(0.014, 0.036, 0.008), vec3(0.052, 0.088, 0.016), n * 0.8 + k * 0.3); f = mix(f, vec3(0.13, 0.055, 0.012), smoothstep(0.80, 0.9, n)); gSpiegel = 0.5; }
  float ao = mat == 10 || mat > 26 ? 1.0 : vAo;
  // Verbeultes Blech: Lack springt an den Falten ab, darunter Grundierung und blankes Metall; Kunststoff reißt weißlich
  if (vBeule > 0.04 && !radTeil && mat < 4) {
    float n = r3(vL * 11.0 + samen * 17.0) * 0.6 + r3(vL * 34.0) * 0.4, kratz = r3(vec3(vL.x * 5.0, vL.y * 70.0, vL.z * 5.0) + samen * 3.0), w = smoothstep(0.98 - vBeule * 0.50, 1.02 - vBeule * 0.36, max(n, kratz * 0.97) + 0.10 * vBeule);
    vec3 blank = mix(vec3(0.33, 0.32, 0.31), vec3(0.09, 0.085, 0.08), smoothstep(0.35, 0.7, r3(vL * 21.0 + 4.0))); f = mix(f * (1.0 - 0.3 * vBeule), mat == 0 ? blank : vec3(0.12), w * 0.9);
    gKlar *= 1.0 - max(w, vBeule * 0.55); gRauh = mix(gRauh, 0.55, max(w, vBeule * 0.6)); if (mat == 0) gMetall = mix(gMetall, 0.7, w);
  }
  // Staub und Spritzwasser: unten viel, auf flachen Flächen Staub, hinter den Rädern am meisten
  bool aussen = mat == 0 || mat == 1 || mat == 2 || mat == 3 || mat == 5 || mat == 10 || mat == 6 || mat == 13 || mat == 24;
  if (aussen && !radTeil) {
    float n1 = r3(vL * 3.2 + samen * 40.0), n2 = r3(vL * 15.0 + samen * 9.0), n3 = r3(vec3(vL.x * 40.0, vL.y * 3.0, vL.z * 40.0));
    float unten = smoothstep(0.85, 0.12, vL.y + (n1 - 0.5) * 0.35), oben = smoothstep(0.55, 0.95, vNL.y) * (0.35 + 0.65 * n1);
    float d = vZustand.x * clamp(unten * (0.55 + 0.6 * n2) + oben * 0.5 + 0.10 + 0.22 * smoothstep(0.55, 0.9, n3) * (1.0 - oben), 0.0, 1.0);
    f = mix(f, vec3(0.16, 0.135, 0.10) * (0.8 + 0.5 * n2), d * 0.72); gRauh = mix(gRauh, 0.95, d * 0.8); gKlar *= 1.0 - d * 0.85; gMetall *= 1.0 - d; gSpiegel *= 1.0 - d * 0.7;
    if (vZustand.y + vZustand.z > 0.01) {
      float grob = r3(vL * 2.3 + samen * 71.0) * 0.45 + r3(vL * 6.1 + samen * 31.0) * 0.28 + n2 * 0.17 + r3(vL * 47.0) * 0.10, winkel = 1.0 - ao;
      if (vZustand.y > 0.01 && (mat == 0 || mat == 5 || mat == 6)) { // Rost frisst sich von Kanten und Schweller her durch, darunter laufen Fahnen
        float w = grob + smoothstep(0.55, 0.12, vL.y) * 0.13 + winkel * 0.16, g = 0.84 - vZustand.y * 0.36, r = smoothstep(g, g + 0.035, w), hof = smoothstep(g - 0.035, g + 0.005, w);
        float fahne = smoothstep(0.5, 0.85, r3(vec3(vL.x * 36.0, vL.y * 1.7, vL.z * 36.0) + samen * 5.0)) * smoothstep(g - 0.13, g, w) * smoothstep(0.7, 0.2, abs(vNL.y));
        f = mix(f, f * 0.55 + vec3(0.030, 0.014, 0.006), max(hof, fahne * 0.7) * 0.75);
        f = mix(f, mix(vec3(0.150, 0.056, 0.020), vec3(0.048, 0.021, 0.013), clamp((w - g) * 7.0 + (r3(vL * 31.0) - 0.5) * 0.8, 0.0, 1.0)), r);
        gRauh = mix(gRauh, 0.97, max(r, hof * 0.6)); gKlar *= 1.0 - max(r, max(hof, fahne) * 0.7); gMetall *= 1.0 - r; gSpiegel *= 1.0 - r;
      }
      if (vZustand.z > 0.01) { // Moos: auf flachem Blech und in den Winkeln, nie als geschlossene Decke
        float w = grob * 0.8 + smoothstep(0.35, 0.95, nW.y) * 0.16 + winkel * 0.17, g = 0.90 - vZustand.z * 0.30, m = smoothstep(g, g + 0.05, w);
        f = mix(f, mix(vec3(0.026, 0.036, 0.011), vec3(0.075, 0.082, 0.026), r3(vL * 70.0) * 0.7 + r3(vL * 9.0) * 0.4), m); gRauh = mix(gRauh, 1.0, m); gKlar *= 1.0 - m; gMetall *= 1.0 - m; gSpiegel *= 1.0 - m;
      }
    }
  }
  if (vZustand.w > 0.01) { float n = r3(vL * 4.0 + samen * 3.0), n2 = r3(vL * 22.0); vec3 k = mix(vec3(0.020, 0.018, 0.017), vec3(0.15, 0.135, 0.125), smoothstep(0.55, 0.85, n) * n2); k = mix(k, vec3(0.13, 0.05, 0.022), smoothstep(0.5, 0.75, r3(vL * 2.4 + 9.0)) * 0.7);
    f = mix(f, k, vZustand.w); gRauh = mix(gRauh, 0.96, vZustand.w); gKlar *= 1.0 - vZustand.w; gMetall *= 1.0 - vZustand.w; gSpiegel *= 1.0 - vZustand.w; }
  // Lampen
  float an = (1.0 - vZustand.w) * (1.0 - smoothstep(0.22, 0.4, vBeule)); // eingedrückte Lampen sind aus
  if (mat == 14) gLeucht = vec3(1.0, 0.95, 0.86) * vLicht.x * 14.0 * an; else if (mat == 26) gLeucht = vec3(1.0, 0.95, 0.86) * vLicht.x * 0.5 * an;
  else if (mat == 20) gLeucht = vec3(0.9, 0.95, 1.0) * max(vLicht.x * 3.0, vLicht.y * 1.6) * an;
  else if (mat == 11 || mat == 22) gLeucht = vec3(1.0, 0.03, 0.015) * (vLicht.x * 0.8 + vLicht.z * 7.0) * an; else if (mat == 23) gLeucht = vec3(0.35, 0.6, 0.8) * 0.12 * vLicht.y * smoothstep(0.45, 0.5, fract(vL.x * 60.0)) * an;
  diffuseColor.rgb = f;`;
const FLAECHE_LICHT = /* glsl */`
  { // Spiegelung je Stoff; Klarlack als zweite, glatte Schicht darüber
    vec3 V = normalize(cameraPosition - vWelt), N = inverseTransformDirection(normal, viewMatrix), R = reflect(-V, N); float nv = clamp(dot(N, V), 0.0, 1.0), fr = pow(1.0 - nv, 5.0), dunkel = smoothstep(0.0, 0.75, ao);
    vec3 F0 = mix(vec3(0.04), diffuseColor.rgb, gMetall); float glatt = 1.0 - gRauh;
    totalEmissiveRadiance += umgebung(R, vWelt, gRauh) * (F0 + (max(vec3(glatt), F0) - F0) * fr) * mix(0.25, 1.0, glatt) * dunkel * gSpiegel * 0.95;
    if (gKlar > 0.01) totalEmissiveRadiance += umgebung(R, vWelt, 0.03) * (0.045 + 0.95 * fr) * gKlar * dunkel;
    totalEmissiveRadiance += gLeucht;
    totalEmissiveRadiance += diffuseColor.rgb * laternenlicht(vWelt) * (0.65 + 0.35 * N.y) * (1.0 - 0.6 * gMetall) * mix(0.35, 1.0, ao); // wie imLaternenlicht: sonst stünden Wagen unter der Laterne schwarz
  }`;

export function blechStoff(handy: boolean): THREE.Material {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0, clearcoat: handy ? 0 : 1, clearcoatRoughness: 0.06 });
  (m as unknown as { allowOverride: boolean }).allowOverride = false; // im Normalendurchgang (GTAO) selbst zeichnen: Räder und Türen bewegt nur dieser Shader
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, einheit); laternenUniforms(s.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${ECKE}\n${TEIL_ORT}`).replace('#include <beginnormal_vertex>', ECKE_START).replace('#include <begin_vertex>', ECKE_ORT);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${LATERNEN_GLSL}\n${FLAECHE}\nvec3 qD(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`)
      .replace('#include <color_fragment>', FLAECHE_FARBE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRauh;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetall;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (vBeule > 0.02 && vMat < 6.5) { vec3 g = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); if (dot(g, normal) < 0.0) g = -g; normal = normalize(mix(normal, g, min(0.9, vBeule * 2.2))); }
        if (vSchaden.w > 0.01 && vMat < 2.5) { vec3 g = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); if (dot(g, normal) < 0.0) g = -g; normal = normalize(mix(normal, g, 0.75 * vSchaden.w * smoothstep(0.8, 1.7, vL.z))); }`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\n  material.clearcoat *= gKlar;\n#endif`)
      .replace('#include <emissivemap_fragment>', FLAECHE_LICHT)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= ao; reflectedLight.directDiffuse *= mix(1.0, ao, 0.45); reflectedLight.directSpecular *= smoothstep(0.05, 0.5, ao);')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  if (uNormalen > 0.5) gl_FragColor = vec4(normal * 0.5 + 0.5, 1.0);');
  };
  m.customProgramCacheKey = () => 'autoblech';
  return m;
}
/** Tiefe für den Schattenwurf mit denselben Bewegungen */
export function schattenStoff(): THREE.Material {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${ECKE}`).replace('#include <begin_vertex>', 'vec3 pL = position, nL = normal; wagen(pL, nL); vec3 transformed = qDreh(iDreh, pL) + iOrt.xyz;'); };
  m.customProgramCacheKey = () => 'autoschatten';
  return m;
}

/** Glas: getönte Scheiben, Leuchtendeckel. Vormultiplizierte Farbe: Spiegelung kommt dazu, die Tönung deckt ab */
export function glasStoff(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, premultipliedAlpha: true, fog: true, side: THREE.DoubleSide,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...einheit },
    vertexShader: `#include <common>
      #include <fog_pars_vertex>
      ${ECKE}
      ${TEIL_ORT}
      varying vec3 vN;
      void main() { ${ECKE_START} vN = objectNormal; ${ECKE_ORT}
        vec4 mvPosition = viewMatrix * vec4(transformed, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <fog_pars_fragment>
      varying vec3 vL; varying vec3 vNL; varying vec3 vWelt; varying float vAo; varying vec3 vN;
      flat varying float vMat; flat varying float vTeil; flat varying float vNr;
      flat varying vec4 vFarbe, vZustand, vLicht, vSchaden; flat varying vec4 vDreh;
      ${HIMMEL}
      void main() {
        vec3 V = normalize(cameraPosition - vWelt), N = normalize(vN); if (dot(N, V) < 0.0) N = -N; float nv = clamp(dot(N, V), 0.0, 1.0), fr = 0.045 + 0.955 * pow(1.0 - nv, 5.0);
        int mat = int(vMat + 0.5), b = int(vSchaden.z + 0.5) >> 8; float samen = vLicht.w; vec3 R = reflect(-V, N);
        vec3 licht = umgebung(R, vWelt, 0.02) * fr * 1.1 + vec3(1.0, 0.9, 0.75) * pow(max(0.0, dot(R, uSonne)), 900.0) * 14.0 * uTag; vec3 ton = vec3(0.0); float a = mat == 24 ? (abs(vNL.x) > 0.62 && vL.z < 0.0 ? 0.62 : 0.34) : 0.06;
        if (mat == 22) { ton = vec3(0.20, 0.004, 0.004) * mix(0.02, 1.0, uTag) + vec3(1.0, 0.02, 0.01) * (vLicht.x * 0.22 + vLicht.z * 1.6) * (1.0 - vZustand.w); a = 0.62; }
        if (mat == 25) licht += vec3(1.0, 0.95, 0.85) * vLicht.x * 0.25 * (1.0 - vZustand.w);
        // Staub auf dem Glas, bei Wracks dicht, mit gewischtem Bogen auf der Frontscheibe
        float n = r3(vL * 9.0 + samen * 20.0), st = vZustand.x * (0.10 + 0.30 * n * n + 0.35 * smoothstep(0.35, 0.0, vAo)); if (vZustand.x > 0.78) st += 0.28 + 0.25 * r3(vL * 3.0);
        if (mat != 24) st *= 0.4; float hell = mix(0.012, 0.34, uTag) * (0.55 + 0.45 * max(0.0, dot(N, uSonne)));
        ton = mix(ton, vec3(0.62, 0.55, 0.45) * hell, st); a = max(a, a + (1.0 - a) * st); licht *= 1.0 - st * 0.8;
        // Sprünge: Netz um den Einschlag
        if (mat == 24 && (b & 1) > 0 && abs(vNL.x) < 0.62 && vNL.z > 0.0) {
          vec2 q = vec2(vL.x - (fract(samen * 5.7) - 0.5) * 0.7, (vL.y - 1.1) * 1.6); float r = length(q), w = atan(q.y, q.x); float s = fract(w * 2.9 + r3(vec3(q * 6.0, samen)) * 1.1), k = smoothstep(0.045 / (r * 5.0 + 0.4), 0.0, min(s, 1.0 - s)) * smoothstep(0.95, 0.2, r);
          float ring = fract(r * 9.0 + r3(vec3(floor(w * 2.9), 1.0, samen)) * 2.0); k = max(k, smoothstep(0.10, 0.0, min(ring, 1.0 - ring)) * smoothstep(0.42, 0.1, r)); k = max(k, smoothstep(0.07, 0.03, r));
          ton = mix(ton, vec3(0.8, 0.85, 0.85) * hell * 1.6, k * 0.85); a = mix(a, 1.0, k * 0.8); }
        gl_FragColor = vec4(ton * a + licht, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #ifdef USE_FOG
          #ifdef FOG_EXP2
            float nebel = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
          #else
            float nebel = smoothstep(fogNear, fogFar, vFogDepth);
          #endif
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * gl_FragColor.a, nebel);
        #endif
      }`,
  });
}

/** Zusätze ohne eigene Tiefe (Glas, Rauch, Schein) im Normalendurchgang für die Umgebungsverdeckung auslassen */
export const nurFarbe = (netz: THREE.Mesh, geo: THREE.InstancedBufferGeometry, zahl: () => number) => { netz.onBeforeRender = (_r, szene) => { geo.instanceCount = (szene as THREE.Scene).overrideMaterial ? 0 : zahl(); }; };

/** 32 erfundene Kennzeichen in einer Textur (4 × 8) */
export function schilderTextur(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d')!;
  const B = 'ABCDEFHKLMNPRSTVWXYZ';
  for (let i = 0; i < 32; i++) {
    const x = (i % 4) * 256, y = 512 - 64 - Math.floor(i / 4) * 64; g.save(); g.translate(x, y);
    g.fillStyle = '#e9e9e4'; g.fillRect(0, 0, 256, 64); g.strokeStyle = '#111'; g.lineWidth = 2.5; g.beginPath(); g.roundRect(3, 3, 250, 58, 7); g.stroke();
    g.fillStyle = '#1b3f94'; g.beginPath(); g.roundRect(4, 4, 24, 56, 6); g.fill(); g.fillStyle = '#e9e9e4'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center'; g.fillText('D', 16, 54);
    g.strokeStyle = '#d8b82c'; g.lineWidth = 1.6; g.setLineDash([2, 3.2]); g.beginPath(); g.arc(16, 24, 7.5, 0, 7); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#15151a'; g.font = 'bold 47px "DIN Condensed", "Arial Narrow", Arial, sans-serif'; const z = (n: number) => (i * 37 + n * 61 + i * i * 7) % 997;
    g.textAlign = 'left'; g.fillText('GÖ', 34, 49, 62); g.fillStyle = '#7d8a5a'; g.beginPath(); g.arc(106, 20, 6, 0, 7); g.fill(); g.fillStyle = '#9a9a96'; g.beginPath(); g.arc(106, 44, 7, 0, 7); g.fill();
    g.fillStyle = '#15151a'; g.fillText(B[z(1) % 20] + B[z(2) % 20], 118, 49, 52); g.fillText(String(100 + z(3) % 900), 178, 49, 70); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
