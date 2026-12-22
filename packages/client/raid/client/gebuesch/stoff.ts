// Ein Programm für alle Büsche: baut aus Bauteil (Zweig, Ast, Kern) und Pflanze (Lage, Größe, Farbe) echte Blattflächen.
// Alles liegt in zwei Texturen; je Zweig geht nur eine Zahl an die Grafikkarte (oben 12 Bit Pflanze, unten 20 Bit Bauteil).
// Die Entfernungsstufen rechnet der Shader mit: Anteil k der Zweige, die übrigen dafür größer, Zweige an der Grenze wachsen von null –
// dieselbe Formel steht in index.ts (anteil), dort entscheidet sie, wie viele Zweige überhaupt gezeichnet werden.
import * as THREE from 'three';
import { FORMZAHL, ZEILE, formWerte } from './formen.ts';

export const PFLANZEN = 4096;
/** Anteil der Zweige, die im Schatten zählen (Schattenkarte: 4 cm je Texel, mehr sieht man dort nicht) */
export const SCHATTEN_ANTEIL = 0.4;

/** Maße für den Shader, die index.ts jedes Bild setzt */
export interface Umfeld {
  uZeit: { value: THREE.Vector2 }; uAuge: { value: THREE.Vector3 };
  /** nahe Entfernung mit vollem Laub: Strauch, Hecke; kleinster Anteil; Sichtweite */ uStufen: { value: THREE.Vector4 };
  /** Kopf der eigenen Figur, w = 1 wenn die Kamera ihr folgt (Laub dazwischen wird dünn) */ uIch: { value: THREE.Vector4 };
  /** was gerade durchs Gebüsch läuft oder fährt: x, z, Radius, Höhe des Bodens */ uStoer: { value: THREE.Vector4[] };
  uHell: { value: number };
}

/** vier Lagen 256²: Blatt mit Seitennerven, glattes Blatt, Rinde, dichtes Laub (Kern der Hecken). Grau um 0,5 = Farbe unverändert */
function bilder(): THREE.DataArrayTexture {
  const G = 256, daten = new Uint8Array(G * G * 4 * 4), c = document.createElement('canvas'); c.width = c.height = G;
  const g = c.getContext('2d', { willReadFrequently: true })!; let s = 5; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const strich = (x0: number, y0: number, mx: number, my: number, x1: number, y1: number) => { g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1, y1); g.stroke(); };
  const flecken = (n: number, a: number) => { for (let i = 0; i < n; i++) { const h = z() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${h},${h},${h},${z() * a})`; g.beginPath(); g.ellipse(z() * G, z() * G, 4 + z() * 26, 4 + z() * 18, z() * 3, 0, 6.3); g.fill(); } };
  for (let lage = 0; lage < 4; lage++) {
    g.fillStyle = lage === 3 ? '#1c1c1c' : '#7c7c7c'; g.fillRect(0, 0, G, G);
    if (lage < 2) { // x = Länge des Blatts, y = quer
      flecken(90, 0.07);
      const n = lage ? 7 : 9;
      for (let i = 0; i < n; i++) for (const seite of [-1, 1]) {
        const x = 14 + (i / n) * 210, y = 128 + seite * 118;
        g.strokeStyle = lage ? 'rgba(255,255,255,0.10)' : 'rgba(20,20,20,0.35)'; g.lineWidth = lage ? 3 : 9; strich(x + 6, 128, x + 26, 128 + seite * 60, x + 62, y);
        g.strokeStyle = lage ? 'rgba(255,255,255,0.10)' : 'rgba(235,235,235,0.55)'; g.lineWidth = 2.5; strich(x, 128, x + 20, 128 + seite * 60, x + 56, y);
      }
      g.fillStyle = 'rgba(20,20,20,0.35)'; g.fillRect(0, 119, G, 18); g.fillStyle = lage ? '#d8d8d8' : '#e2e2e2'; g.fillRect(0, 123, G, 9);
    } else if (lage === 2) {
      for (let i = 0; i < 260; i++) { const h = Math.round(60 + z() * 130); g.fillStyle = `rgba(${h},${h},${h},0.45)`; g.fillRect(z() * G, z() * G, 1.5 + z() * 3, 12 + z() * 60); }
    } else { // Laub hinter Laub: hinten dunkel, vorn heller; über den Rand hinaus wiederholt, damit es kachelt
      for (let i = 0; i < 620; i++) {
        const x = z() * G, y = z() * G, l = 9 + z() * 9, w = z() * 6.28, h = Math.round(26 + (i / 620) * 120 * (0.6 + z() * 0.6));
        for (const dx of [-G, 0, G]) for (const dy of [-G, 0, G]) { const px = x + dx, py = y + dy; if (px < -20 || py < -20 || px > G + 20 || py > G + 20) continue;
          g.save(); g.translate(px, py); g.rotate(w); g.fillStyle = `rgb(${h},${h},${h})`; g.beginPath(); g.ellipse(0, 0, l, l * 0.5, 0, 0, 6.3); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore(); }
      }
    }
    daten.set(g.getImageData(0, 0, G, G).data, lage * G * G * 4);
  }
  const t = new THREE.DataArrayTexture(daten, G, G, 4);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

const BAUEN = /* glsl */ `
attribute uint teil;
uniform highp sampler2D uTeile, uPflanzen;
uniform vec4 uForm[${FORMZAHL * 6}];
uniform vec2 uZeit; uniform vec3 uAuge; uniform vec4 uStufen, uIch, uStoer[3];
vec3 gOrt, gNorm, gVol;
#ifndef SCHATTEN
varying vec3 vNorm, vVol, vFarbe, vBlatt; // vBlatt: Lage auf dem Blatt, Lage im Texturstapel
varying vec4 vLicht; // Verdeckung, Durchlicht, Glanz, Anteil der Blattnormale
varying float vUnten;
#endif

vec4 P0, P1, P2, P3; bool hecke; float pWeg, pC, pS;
vec3 fussPunkt(float s) { return hecke ? mix(P0.xyz, P1.xyz, s) : P0.xyz; }
vec2 querRichtung(float s) { return normalize(mix(vec2(cos(P0.w), sin(P0.w)), vec2(cos(P1.w), sin(P1.w)), clamp(s, 0.0, 1.0))); }
/** Pflanzenkoordinaten → Welt */
vec3 ort(vec3 p) {
  vec3 f = fussPunkt(p.x), q;
  if (hecke) {
    vec2 n = querRichtung(p.x); float h = mix(P3.x, P3.y, clamp(p.x, 0.0, 1.0));
    q = f + vec3(n.x, 0.0, n.y) * (p.z * P3.z * 2.5); q.y += p.y <= 1.0 ? p.y * h : h + p.y - 1.0;
    // geschnitten, aber lebendig: die Fläche läuft in weiten Wellen (aus der Weltlage, also ohne Naht)
    float w = sin(q.x * 2.1 + q.z * 1.3) + sin(q.z * 2.9 - q.x * 1.2 + p.y * 3.0);
    q.xz += n * (sign(p.z) * w * 0.022); q.y += (sin(q.x * 1.7 - q.z * 2.3) + sin(q.x * 3.1 + q.z * 1.1)) * 0.02 * p.y;
  } else { vec3 v = p * P1.xyz; q = f + vec3(pC * v.x + pS * v.z, v.y, -pS * v.x + pC * v.z); }
  return mix(f, q, pWeg);
}
vec3 richtung(vec3 v, float s) {
  if (hecke) { vec2 n = querRichtung(s); return vec3(n.y, 0.0, -n.x) * v.x + vec3(0.0, v.y, 0.0) + vec3(n.x, 0.0, n.y) * v.z; }
  return vec3(pC * v.x + pS * v.z, v.y, -pS * v.x + pC * v.z);
}
/** Wind und alles, was sich durchs Gebüsch drückt: oben mehr als unten */
vec3 bewegt(vec3 q, float boden) {
  float h = max(0.0, q.y - boden), weich = hecke ? 0.25 : P3.x, t = uZeit.x;
  float boe = 0.35 + 0.65 * (0.5 + 0.5 * sin(t * 0.7 + q.x * 0.09 + q.z * 0.06)) * uZeit.y;
  float a = weich * h * (0.35 + h * 0.3) * boe * 0.06;
  q.x += a * (sin(t * 1.5 + q.x * 0.45 + q.z * 0.2) + 0.45 * sin(t * 3.3 + q.z * 1.7)); q.z += a * 0.8 * sin(t * 1.25 + q.z * 0.5 + 1.7);
  for (int i = 0; i < 3; i++) {
    vec2 d = q.xz - uStoer[i].xy; float l = length(d), r = uStoer[i].z;
    if (l < r && h < 2.6) { float k = 1.0 - l / r; q.xz += d / max(l, 0.05) * k * k * min(h, 1.2) * 0.55; q.y -= k * k * h * 0.12; }
  }
  return q;
}
void buschBauen() {
  int pf = int(teil >> 20u), bt = int(teil & 1048575u);
  ivec2 p = ivec2((pf & 63) * 4, pf >> 6), b = ivec2((bt & ${ZEILE - 1}) * 4, bt / ${ZEILE});
  P0 = texelFetch(uPflanzen, p, 0); P1 = texelFetch(uPflanzen, p + ivec2(1, 0), 0); P2 = texelFetch(uPflanzen, p + ivec2(2, 0), 0); P3 = texelFetch(uPflanzen, p + ivec2(3, 0), 0);
  vec4 B0 = texelFetch(uTeile, b, 0), B1 = texelFetch(uTeile, b + ivec2(1, 0), 0), B2 = texelFetch(uTeile, b + ivec2(2, 0), 0), B3 = texelFetch(uTeile, b + ivec2(3, 0), 0);
  hecke = P3.w >= 0.0; pC = cos(P0.w); pS = sin(P0.w);
  bool zweig = position.z > -1.5;
  float weit = distance(uAuge, fussPunkt(0.5));
  pWeg = 1.0 - smoothstep(uStufen.w * 0.86, uStufen.w, weit);
  // Entfernungsstufe (gleiche Formel: index.ts, anteil)
  float k = min(1.25, max((hecke ? 0.6 : 1.0) * uStufen.z * clamp(28.0 / max(weit, 0.1), 0.35, 1.0), pow((hecke ? uStufen.y : uStufen.x) / max(weit, 0.1), 1.25)));
  #ifdef SCHATTEN
  k *= float(${SCHATTEN_ANTEIL});
  #endif
  float rang = zweig ? B2.z : B2.w, grenze, groesser = min(1.0 / sqrt(clamp(k * 0.9, 0.02, 1.0)), hecke ? 2.6 : 3.2);
  if (rang < 1.5) grenze = zweig ? k : min(1.25, k * 2.5 + 0.15);
  else if (rang < 3.5) { rang -= 2.0; grenze = P2.w * min(1.25, k * 1.8); groesser = min(groesser, 1.7); }
  else { rang -= 4.0; grenze = P3.y * min(1.25, k * 3.0); groesser = min(groesser, 1.5); }
  float da = clamp((grenze - rang) / (0.2 * grenze + 1e-4), 0.0, 1.0);

  if (!zweig) { // Schlauch: Ast oder Kern
    float t = position.x, w = position.y * 6.28319, art = B3.x, r = mix(B0.w, B1.w, t);
    int f = int(B3.z + 0.5) * 6;
    vec3 farbe; float glanz = 0.0, fernK = 0.0;
    if (art < 0.5) {
      vec3 a = ort(B0.xyz), m = ort(B1.xyz), c = ort(B2.xyz); float bo = fussPunkt(B0.x).y;
      a = bewegt(a, bo); m = bewegt(m, bo); c = bewegt(c, bo);
      vec3 q = mix(mix(a, m, t), mix(m, c, t), t), tg = normalize(mix(m - a, c - m, t) + 1e-5);
      vec3 s1 = normalize(cross(tg, abs(tg.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))), s2 = cross(s1, tg);
      gNorm = s1 * cos(w) + s2 * sin(w);
      gOrt = q + gNorm * r * da * min(2.2, 1.0 + weit * 0.05) * pWeg; gVol = gNorm;
      farbe = mix(vec3(0.085, 0.062, 0.042), uForm[f + 4].rgb * 0.8, t * t * 0.6);
      #ifndef SCHATTEN
      vBlatt = vec3(position.y * 2.0, t * 3.0, 2.0);
      #endif
    } else {
      // dunkler Laubkern: je dünner das Laub davor (Ferne, volle Bilder, Handy), desto mehr trägt er die Fläche mit und wird heller und größer
      float fern = max(smoothstep(5.0, 28.0, weit), smoothstep(2.0, 6.0, weit) * (1.0 - smoothstep(0.08, 0.7, k))), mass = mix(mix(0.5, 0.7, smoothstep(1.5, 5.0, weit)), 0.9, fern), ca = cos(w + 0.3927), sa = sin(w + 0.3927);
      #ifdef SCHATTEN
      mass = 1.0; // im Schatten zählt der ganze Umriss, sonst leuchten Blätter neben einem kastenförmigen Kernschatten
      #endif
      if (art > 1.5) {
        float x = mix(B0.x, B2.x, t), eng = mix(B0.w, B1.w, t);
        vec3 lp = vec3(x, 0.5 + 0.04 + sign(sa) * pow(abs(sa), 0.45) * 0.5 * mass * mix(1.0, eng, 0.35), sign(ca) * pow(abs(ca), 0.45) * 0.4 * mass * eng);
        // dicht vor der Kamera läuft der Kern auf nichts zu, sonst steht dort ein glatter dunkler Quader zwischen den Blättern. Gemessen an der
        // Mitte des Querschnitts: der schrumpft als Ganzes, und das Nachbarstück rechnet an der Naht dasselbe
        float dx = distance(ort(vec3(x, 0.5, 0.0)), uAuge), voll = smoothstep(0.75, 1.15, pow(uStufen.y / max(dx, 0.1), 1.25)); // nur wo das Laub im Innern steht (formen.ts, innen)
        lp.yz = mix(vec2(0.45, 0.0), lp.yz, max(smoothstep(1.5, 3.3, dx), (1.0 - voll) * smoothstep(0.7, 2.0, dx))); gOrt = ort(lp); gVol = richtung(normalize(vec3(0.0, sa * 0.9 + 0.1, ca)), x); 
        #ifndef SCHATTEN
        vBlatt = vec3((P3.w + x * distance(P0.xyz, P1.xyz)) * 1.6, position.y * 5.0, 3.0);
        #endif
      } else {
        float ring = sqrt(max(0.0, 1.0 - pow(abs(t * 1.9 - 0.82), 2.6))) * mix(0.9, 1.0, fern) * mix(0.75, 1.0, smoothstep(1.5, 5.0, weit)) * smoothstep(1.0, 2.6, weit);
        gOrt = ort(vec3(ca * r * ring, mix(B0.y, B2.y, t) * 1.0, sa * r * ring)); gVol = richtung(normalize(vec3(ca, t * 1.6 - 0.4, sa)), 0.0);
        #ifndef SCHATTEN
        vBlatt = vec3(position.y * 4.0, t * 2.0, 3.0);
        #endif
      }
      fernK = fern; gNorm = gVol; farbe = uForm[f + 4].rgb * mix(0.6, 1.7, fern) * P2.rgb;
    }
    #ifndef SCHATTEN
    float hh = clamp((gOrt.y - fussPunkt(0.0).y) * 1.4, 0.0, 1.0);
    vFarbe = farbe; vLicht = vec4(B3.y * (art > 0.5 ? mix(0.75, 1.3, fernK) : 1.0) * mix(0.45, 1.0, hh), 0.0, glanz, 0.0); vUnten = 0.0;
    #endif
    return;
  }

  int f = int(B2.x + 0.5) * 6; vec4 F0 = uForm[f], F1 = uForm[f + 1], F2 = uForm[f + 2], F3 = uForm[f + 3], F4 = uForm[f + 4], F5 = uForm[f + 5];
  float boden = fussPunkt(B0.x).y, art = floor(F2.z), keim = B2.w;
  vec3 A = bewegt(ort(B0.xyz), boden), D = normalize(richtung(B1.xyz, B0.x)), V = normalize(richtung(B3.xyz, B0.x));
  // direkt vor der Kamera und zwischen Kamera und eigener Figur wird das Laub klein, sonst steht man blind im Busch
  float frei = smoothstep(0.18, 0.55, distance(A, uAuge));
  if (uIch.w > 0.5) { vec3 zu = uIch.xyz - uAuge; float l2 = dot(zu, zu), q = clamp(dot(A - uAuge, zu) / l2, 0.0, 0.92); frei *= mix(0.3, 1.0, smoothstep(0.25, 0.75, distance(A, uAuge + zu * q))); }
  float g = B0.w * (hecke ? 1.0 : P1.w) * groesser * da * pWeg * frei;
  vec3 Q1 = normalize(cross(D, abs(D.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))), Q2 = cross(Q1, D);
  float zeit = uZeit.x, wippen = 0.05 * uZeit.y;
  D = normalize(D + Q1 * (sin(zeit * 2.3 + keim * 40.0) * wippen) + Q2 * (sin(zeit * 2.9 + keim * 70.0) * wippen));
  float L = F1.x * g, haeng = F2.w * L;
  #define STIEL(t) (A + D * (L * (t)) - vec3(0.0, haeng * (t) * (t), 0.0))
  float cr = cos(B1.w), sr = sin(B1.w); vec3 R1 = Q1 * cr + Q2 * sr, R2 = Q2 * cr - Q1 * sr;
  vec3 farbe = F4.rgb; float ao = B2.y;

  if (position.z < -0.5) { // der Zweig selbst
    float t = position.x, w = position.y * 6.28319; gNorm = R1 * cos(w) + R2 * sin(w);
    gOrt = STIEL(t) + gNorm * (fract(F2.z) / 40.0 * g * (1.0 - t * 0.7)); gVol = V;
    #ifndef SCHATTEN
    vFarbe = mix(vec3(0.11, 0.085, 0.045), F4.rgb, 0.45); vLicht = vec4(ao * 0.9, 0.0, 0.0, 0.8); vBlatt = vec3(t, 0.5, 2.0); vUnten = 0.0;
    #endif
    return;
  }

  float n = position.z, z1 = fract(sin(n * 12.9898 + keim * 78.233) * 43758.5453), z2 = fract(z1 * 57.31 + n * 0.37), mitte = 0.0, jung = 0.0, gr = 1.0;
  float len = F0.x * g, bogen = F3.x, falz = F3.y, stiel = fract(F2.y) * 0.1 * g; vec3 S, X, Z;
  if (art < 0.5) { // Blätter einzeln, wechselständig oder gegenüber
    bool paar = F2.y >= 1.0; float i = paar ? floor(n * 0.5) : n, t = mix(F1.y, 1.0, paar ? i / 5.0 : n / 11.0);
    float phi = i * F2.x + (paar ? mod(n, 2.0) * 3.14159 : 0.0) + (z1 - 0.5) * 0.5, th = mix(F1.z, F1.w, t) + (z2 - 0.5) * 0.5;
    vec3 T = normalize(D - vec3(0.0, 2.0 * haeng / max(L, 1e-4) * t, 0.0)), R = R1 * cos(phi) + R2 * sin(phi);
    S = STIEL(t); X = T * cos(th) + R * sin(th); Z = T * sin(th) - R * cos(th);
    gr = (0.78 + 0.34 * z1) * mix(1.0, 0.62, t * t * t); jung = t * t * t;
  } else if (art < 1.5) { // gefiedert: ein großes Blatt aus sieben, darunter ein kleines aus fünf Fiedern
    bool haupt = n < 6.5; float j = haupt ? n : n - 7.0, letzte = haupt ? 6.0 : 4.0, paar = floor(j * 0.5), seite = mod(j, 2.0) * 2.0 - 1.0;
    float t = haupt ? 0.3 + paar * 0.27 : 0.12 + paar * 0.16, kl = haupt ? 1.0 : 0.66;
    vec3 T = normalize(D - vec3(0.0, 2.0 * haeng / max(L, 1e-4) * t, 0.0));
    vec3 W = normalize(cross(T, V + vec3(0.0, 0.5, 0.0) + R1 * 0.25)), O = cross(W, T);
    if (!haupt) { T = normalize(T * 0.4 + W * (keim > 0.5 ? 0.8 : -0.8) + O * 0.25); W = normalize(cross(T, O)); O = cross(W, T); S = A + T * (L * (0.15 + t)); } else S = STIEL(t);
    if (j > letzte - 0.5) { X = T; S = haupt ? STIEL(0.93) : A + T * (L * 0.55); gr = 1.12 * kl; }
    else { float th = mix(F1.z, F1.w, t); X = normalize(T * cos(th) + W * seite * sin(th)); gr = (0.84 + 0.2 * z1) * kl; }
    Z = normalize(O + W * (z1 - 0.5) * 0.35); jung = haupt ? 0.1 : 0.5 * z1;
  } else {
    vec3 T = D; float phi = n * 2.39996 + keim * 6.0, q = (n + 0.5) / 12.0;
    if (art < 2.5) { // Dolde: flacher Schirm aus kleinen Blüten
      vec3 R = R1 * cos(phi) + R2 * sin(phi); float r = sqrt(q); S = STIEL(0.55) + T * (L * 0.45 * (1.0 - r * r * 0.35)) + R * (r * L * 0.62);
      Z = normalize(T + R * r * 0.45); X = normalize(cross(Z, R2)); mitte = 1.0; gr = 0.85 + 0.4 * z1; jung = z2;
    } else if (art < 3.5) { // Rispe
      float t = mix(0.22, 1.0, n / 11.0); vec3 R = R1 * cos(phi) + R2 * sin(phi); S = STIEL(t) + R * (0.022 * g * (1.15 - t)); Z = normalize(R + T * 0.25); X = T; mitte = 1.0; gr = 1.25 - t * 0.7; jung = z2 * 0.7;
    } else if (art < 4.5) { // offene Blüten, fünf Blütenblätter und eine Mitte
      bool zweite = n > 5.5; float j = mod(n, 6.0), w5 = j * 1.25664 + keim * 3.0; vec3 R = R1 * cos(w5) + R2 * sin(w5); S = zweite ? A + (D * 0.55 + R1 * 0.45) * L : STIEL(1.0); gr = zweite ? 0.8 : 1.0;
      if (j < 4.5) { X = normalize(R + T * 0.28); Z = normalize(T - R * 0.28); jung = 0.0; } else { X = R1; Z = T; S += T * 0.006 * g; gr *= 0.45; mitte = 1.0; jung = 1.0; }
    } else { // Beeren: jede Blattfläche wird zur halben Kugel
      vec3 R = R1 * cos(phi) + R2 * sin(phi); float r = sqrt(q); S = STIEL(0.8) + T * (L * 0.2 * (1.0 - r)) + R * (r * L * 0.32); Z = normalize(R + T * 0.4); X = normalize(cross(Z, R2));
      float la = (position.x - 0.5) * 3.0, lo = clamp(position.y, -1.0, 1.0) * 1.5, ra = F0.x * 0.55 * g; vec3 Y = cross(Z, X), N = X * sin(la) + cos(la) * (Z * cos(lo) + Y * sin(lo));
      gOrt = S + N * ra; gNorm = N; gVol = N;
      #ifndef SCHATTEN
      vFarbe = mix(F4.rgb, F5.rgb, z1 * z1); vLicht = vec4(ao, 0.0, F3.z, 1.0); vBlatt = vec3(0.3, 0.2, 1.0); vUnten = 0.0;
      #endif
      return;
    }
  }
  // Blätter drehen die Oberseite zum Licht; der Wind lässt sie am Stiel zittern
  Z = normalize(Z + (V * 0.55 + vec3(0.0, 0.6, 0.0)) * (art < 1.5 ? 1.0 : 0.0));
  vec3 Y = normalize(cross(Z, X)); Z = cross(X, Y);
  float zittern = sin(zeit * (6.0 + z1 * 5.0) + keim * 30.0 + n * 2.1) * 0.16 * uZeit.y * clamp(1.4 - weit * 0.03, 0.0, 1.0); Y = normalize(Y + Z * zittern); Z = cross(X, Y);
  len *= gr; float u = position.x, seitlich = position.y, umriss = u <= 0.0 || u >= 1.0 ? 0.0 : pow(u, F0.z) * pow(1.0 - u, F0.w) * F0.y * g * gr, du = u - mitte * 0.5;
  gOrt = S + X * (len * du + (u > 0.0 ? stiel : 0.0)) + Y * (seitlich * umriss) + Z * (abs(seitlich) * umriss * falz * 2.0 - bogen * len * du * du);
  gNorm = normalize(Z + X * (2.0 * bogen * du) - Y * (clamp(seitlich, -1.0, 1.0) * falz * 1.4)); gVol = V;
  #ifndef SCHATTEN
  farbe = mix(farbe, F5.rgb, clamp(jung * (art < 1.5 ? 0.75 * smoothstep(0.45, 0.95, ao) : 1.0), 0.0, 1.0));
  farbe *= (0.78 + 0.44 * z1) * (art < 1.5 ? P2.rgb : vec3(1.0)); farbe.r *= 0.88 + 0.3 * z2;
  // einzelne vergilbte und braune Blätter, in verwilderten Ecken mehr
  if (art < 1.5 && z2 < 0.012 + 0.05 * P2.w) farbe = mix(vec3(0.2, 0.15, 0.03), vec3(0.13, 0.07, 0.03), z1);
  vFarbe = farbe; vLicht = vec4(ao * mix(0.78, 1.0, u), F3.w * (0.35 + 0.65 * ao), F3.z, mix(0.75, 0.35, clamp(weit / 30.0, 0.0, 1.0))); vBlatt = vec3(u, clamp(seitlich, -1.0, 1.0) * 0.5 + 0.5, F4.w); vUnten = F5.w;
  #endif
}`;

const LICHT = /* glsl */ `
#undef RE_Direct
#define RE_Direct RE_Direct_Blatt
vec3 blattN; // Blattfläche, dem Auge zugewandt
void RE_Direct_Blatt(const in IncidentLight l, const in vec3 geometryPosition, const in vec3 n, const in vec3 v, const in vec3 cn, const in LambertMaterial m, inout ReflectedLight r) {
  float vorn = dot(n, l.direction), tief = mix(0.42, 1.0, vLicht.x);
  r.directDiffuse += l.color * (saturate(vorn * 0.85 + 0.15) * tief) * BRDF_Lambert(m.diffuseColor);
  // Sonne hinter dem Blatt: das Licht kommt gelbgrün durch, am stärksten im Blick gegen die Sonne
  float hinten = saturate(-dot(blattN, l.direction) * 0.8 + 0.2), gegen = saturate(dot(-v, l.direction));
  r.directDiffuse += l.color * (hinten * vLicht.y * (0.18 + 1.7 * gegen * gegen * gegen) * tief * RECIPROCAL_PI) * (m.diffuseColor * vec3(1.9, 1.75, 0.7) + vec3(0.012, 0.018, 0.0));
  if (vLicht.z > 0.0) { // Glanz der Wachsschicht
    vec3 h = normalize(l.direction + v); float s = pow(saturate(dot(blattN, h)), mix(10.0, 46.0, vLicht.z)), f = 0.04 + 0.5 * pow(1.0 - saturate(dot(v, h)), 5.0);
    r.directDiffuse += l.color * (s * f * vLicht.z * 1.6 * saturate(dot(blattN, l.direction) * 3.0) * tief);
  }
}`;

function einbauen(m: THREE.Material, uniforms: Record<string, THREE.IUniform>, schatten: boolean) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + BAUEN);
    if (schatten) {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'buschBauen(); vec3 transformed = gOrt;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', '');
      return;
    }
    // Schattensuche: um 0,2 m entlang der Pflanzenform nach außen statt 0,6 m entlang des einzelnen Blatts (sonst flimmert jedes für sich)
    sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', 'buschBauen(); vec3 objectNormal = gNorm;').replace('#include <begin_vertex>', 'vec3 transformed = gOrt; vNorm = normalMatrix * gNorm; vVol = normalize(normalMatrix * gVol);')
      .replace('#include <shadowmap_vertex>', THREE.ShaderChunk.shadowmap_vertex.replace('vec3 shadowWorldNormal = vec3( 0.0 );', 'vec3 shadowWorldNormal = gVol * 0.35;'));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uBilder; uniform float uHell;\nvarying vec3 vNorm, vVol, vFarbe, vBlatt; varying vec4 vLicht; varying float vUnten;')
      .replace('#include <lights_lambert_pars_fragment>', '#include <lights_lambert_pars_fragment>\n' + LICHT)
      .replace('#include <map_fragment>', 'float seiteV = gl_FrontFacing ? 1.0 : -1.0;\n diffuseColor.rgb = vFarbe * (texture(uBilder, vBlatt).r * 2.0);\n if (seiteV < 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.35, 0.5, 0.15))) * vec3(1.15, 1.25, 1.0) + 0.015, vUnten);')
      // kein discard: Umrisse sind Geometrie. alphaTest steht nur am Material, damit die Umgebungsverdeckung (grafik/nachbild.ts) uns auslässt
      .replace('#include <alphatest_fragment>', '')
      .replace('#include <normal_fragment_begin>', 'blattN = normalize(vNorm) * seiteV; vec3 normal = normalize(blattN * vLicht.w + vVol); vec3 nonPerturbedNormal = normal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * uHell * (0.15 + vLicht.x);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= 0.12 + vLicht.x * 1.1;');
  };
  m.customProgramCacheKey = () => 'gebuesch' + (schatten ? 'schatten' : '');
}

export function stoff(teile: Float32Array, zeilen: number, pflanzen: Float32Array) {
  const tTeile = new THREE.DataTexture(teile, ZEILE * 4, zeilen, THREE.RGBAFormat, THREE.FloatType); tTeile.needsUpdate = true;
  const tPflanzen = new THREE.DataTexture(pflanzen, 256, PFLANZEN / 64, THREE.RGBAFormat, THREE.FloatType); tPflanzen.needsUpdate = true;
  const umfeld: Umfeld = {
    uZeit: { value: new THREE.Vector2(0, 1) }, uAuge: { value: new THREE.Vector3() }, uStufen: { value: new THREE.Vector4(6, 5, 0.1, 90) },
    uIch: { value: new THREE.Vector4() }, uStoer: { value: [0, 1, 2].map(() => new THREE.Vector4(1e6, 1e6, 1, 0)) }, uHell: { value: 0.2 },
  };
  const formen: THREE.Vector4[] = [], w = formWerte(); for (let i = 0; i < w.length; i += 4) formen.push(new THREE.Vector4(w[i], w[i + 1], w[i + 2], w[i + 3]));
  const uniforms = { uTeile: { value: tTeile }, uPflanzen: { value: tPflanzen }, uForm: { value: formen }, uBilder: { value: bilder() }, ...umfeld } as unknown as Record<string, THREE.IUniform>;
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: 0.01 }); einbauen(material, uniforms, false);
  const tiefe = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, alphaTest: 0.01 }); tiefe.defines = { SCHATTEN: 1 }; einbauen(tiefe, uniforms, true);
  return { material, tiefe, umfeld, tPflanzen };
}

/** Blattflächen: position = (Länge 0…1, quer −1…1, Blattnummer); Nummer −1 = Zweig, −2 = Schlauch */
export function zweigForm(fein: 0 | 1 | 2, wenige = false): THREE.InstancedBufferGeometry {
  const p: number[] = [], ix: number[] = [];
  // fern reichen sechs breitere Blätter je Zweig; die Nummern treffen beide Seiten und beide Fiederblätter
  for (const n of wenige ? [0, 3, 4, 7, 8, 11] : Array.from({ length: 12 }, (_, i) => i)) {
    const o = p.length / 3;
    if (fein === 2) { // gefaltet, elf Punkte
      p.push(0, 0, n); for (const u of [0.17, 0.42, 0.72]) p.push(u, -1, n, u, 0, n, u, 1, n); p.push(1, 0, n);
      ix.push(o, o + 1, o + 2, o, o + 2, o + 3);
      for (const r of [1, 4]) ix.push(o + r, o + r + 3, o + r + 4, o + r, o + r + 4, o + r + 1, o + r + 1, o + r + 4, o + r + 5, o + r + 1, o + r + 5, o + r + 2);
      ix.push(o + 7, o + 10, o + 8, o + 8, o + 10, o + 9);
    } else if (fein === 1) { p.push(0, 0, n, 0.26, -1.05, n, 0.26, 1.05, n, 0.66, -1.05, n, 0.66, 1.05, n, 1, 0, n); ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 4, o + 1, o + 4, o + 2, o + 3, o + 5, o + 4); }
    else { const b = wenige ? 1.85 : 1.3; p.push(0, 0, n, 0.42, -b, n, 0.42, b, n, 1, 0, n); ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  }
  if (fein) { const o = p.length / 3, stufen = fein; for (let i = 0; i <= stufen; i++) for (let j = 0; j < 3; j++) p.push(i / stufen, j / 3, -1); for (let i = 0; i < stufen; i++) for (let j = 0; j < 3; j++) { const a = o + i * 3 + j, b = o + i * 3 + ((j + 1) % 3); ix.push(a, a + 3, b + 3, a, b + 3, b); } }
  return instanzen(p, ix);
}
export function schlauchForm(seiten: number, stufen: number): THREE.InstancedBufferGeometry {
  const p: number[] = [], ix: number[] = [];
  for (let i = 0; i <= stufen; i++) for (let j = 0; j <= seiten; j++) p.push(i / stufen, j / seiten, -2);
  for (let i = 0; i < stufen; i++) for (let j = 0; j < seiten; j++) { const a = i * (seiten + 1) + j, b = a + seiten + 1; ix.push(a, b, b + 1, a, b + 1, a + 1); }
  return instanzen(p, ix);
}
function instanzen(p: number[], ix: number[]) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.instanceCount = 0; return g; }

/** weicher dunkler Fleck unter jeder Pflanze: Erde und Kontaktschatten. Die Sonnenschatten setzen erst rund einen halben Meter
 *  über dem Boden ein (Versatz in haupt.ts), ohne den Fleck schwebten niedrige Büsche */
export function bodenStoff(): THREE.MeshBasicMaterial {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, v = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  v.addColorStop(0, 'rgba(255,255,255,1)'); v.addColorStop(0.45, 'rgba(255,255,255,0.8)'); v.addColorStop(0.75, 'rgba(255,255,255,0.3)'); v.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = v; g.fillRect(0, 0, 64, 64);
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0x0d0a06, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
}
