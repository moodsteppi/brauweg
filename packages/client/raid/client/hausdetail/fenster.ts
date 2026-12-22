// Fenster der aufgewerteten Häuser (Shader). Läuft am Ende des Fensterblocks in stadt.ts und zeichnet die ganze Maueröffnung neu, aus
// mehreren Ebenen hintereinander: Laibung → Rollladen/Bretter → Rahmen (0,11 m) → Scheibe (0,145 m) → Vorhang → gerechnetes Zimmer.
// Alles, was man im oder durch das Glas sieht, geht nach `leuchten` statt nach `farbe`: Sonst lägen Baumschatten wie Folie auf der Scheibe.
// Muss zur Geometrie in fensterteile.ts passen (Bank, Läden, Verdachung).
export const FENSTER_KOPF = `
// weiche Kante über einen Bildpunkt und Linie der Breite w, über den Bildpunkt gemittelt (feine Linien verblassen statt zu flimmern)
float feEin(float x, float px) { return clamp(x / px + 0.5, 0.0, 1.0); }
float feLinie(float x, float w, float px) { return feEin(x + w * 0.5, px) - feEin(x - w * 0.5, px); }
vec2 feRahmenAbstand(vec2 p, vec2 g0, vec2 g1) { return max(g0 - p, p - g1); }
// Was die Scheibe spiegelt: gedachte Häuserzeile gegenüber (verschiebt sich mit dem Blick), darüber Himmel. o = Ort auf der Wand, r = Richtung im
// Wandsystem, sonneZ = Sonne von vorn (+) oder hinten (−): Steht unsere Wand im Schatten, liegt die Zeile gegenüber in der Sonne
vec3 feSpiegel(vec2 o, vec3 r, float samen, float sonneZ, float px) {
  float tiefe = 15.0 + 9.0 * h21(vec2(samen * 61.0, 4.0)), t = tiefe / max(r.z, 0.06);
  vec2 q = o + r.xy * t;
  float weich = max(px * 2.0, 0.02 + 0.004 * t), nr = floor(q.x / 11.0), im = fract(q.x / 11.0), h1 = h21(vec2(nr, samen * 90.0)), h2 = h21(vec2(nr + 9.0, samen * 50.0));
  float dach = 8.0 + 4.5 * h1 + (h2 < 0.55 ? 3.4 * (1.0 - abs(im * 2.0 - 1.0)) : 0.0);
  float baum = 3.5 + 6.5 * rauschen(vec2(q.x * 0.11, samen * 77.0)) + 1.2 * rauschen(vec2(q.x * 0.9, 3.0));
  float hoch = clamp(r.y, 0.0, 1.0);
  vec3 himmel = mix(vec3(0.66, 0.72, 0.76), vec3(0.13, 0.3, 0.62), smoothstep(0.0, 0.62, hoch));
  float hell = 0.3 + 0.75 * max(-sonneZ, 0.0);
  vec3 haus = mix(vec3(0.42, 0.36, 0.3), vec3(0.5, 0.47, 0.42), h2) * (0.7 + 0.5 * h1) * hell * mix(0.55, 1.0, smoothstep(0.0, 5.0, q.y));
  vec2 f = abs(vec2(fract(q.x / 2.75) - 0.5, fract(q.y / 3.1) - 0.52));
  haus *= 1.0 - 0.7 * smoothstep(0.24 + weich * 0.3, 0.2 - weich * 0.1, f.x) * smoothstep(0.3 + weich * 0.3, 0.24 - weich * 0.1, f.y) * step(q.y, 8.0 + 4.5 * h1);
  haus = mix(vec3(0.17, 0.09, 0.06) * hell * 1.6, haus, smoothstep(weich, -weich, q.y - 8.0 - 4.5 * h1));
  vec3 c = mix(himmel, haus, smoothstep(weich, -weich, q.y - dach));
  c = mix(c, vec3(0.05, 0.075, 0.028) * (0.6 + hell), smoothstep(weich * 2.0, -weich * 2.0, q.y - baum));
  c = mix(c, vec3(0.2, 0.195, 0.185), smoothstep(weich, -weich, q.y + 0.1)); // Straße
  return mix(c, vec3(0.5, 0.55, 0.58), smoothstep(60.0, 260.0, t)); // streifender Blick: nur noch Dunst
}
// Strahl gegen einen Kasten: Abstand oder 1e3; n = Seite
float feKasten(vec3 o, vec3 d, vec3 a, vec3 b, out vec3 n) {
  vec3 i = 1.0 / (abs(d) + 1e-4) * vec3(d.x < 0.0 ? -1.0 : 1.0, d.y < 0.0 ? -1.0 : 1.0, 1.0);
  vec3 t0 = (a - o) * i, t1 = (b - o) * i, lo = min(t0, t1), hi = max(t0, t1);
  float t = max(max(lo.x, lo.y), lo.z);
  n = t == lo.x ? vec3(-sign(d.x), 0.0, 0.0) : t == lo.y ? vec3(0.0, -sign(d.y), 0.0) : vec3(0.0, 0.0, -1.0);
  return t > 0.0 && t < min(min(hi.x, hi.y), hi.z) ? t : 1e3;
}
// Zimmer hinter dem Fenster (Interior Mapping). o = Punkt auf der Scheibe (x Mitte Fenster, y ab Fensterunterkante), d = Blick je Meter Tiefe,
// mass = Raum links, rechts, Boden, Decke; h = vier Zufallszahlen, fen = Breite und Höhe des Fensters, kerze = Kerzenlicht 0/1
vec3 feRaum(vec2 o, vec2 d, vec4 mass, float T, vec4 h, vec2 fen, float tag, float kerze) {
  vec3 O = vec3(o, 0.0), D = vec3(d, 1.0), n = vec3(0.0, 0.0, -1.0);
  float t = T;
  float tx = ((d.x > 0.0 ? mass.y : mass.x) - o.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x), ty = ((d.y > 0.0 ? mass.w : mass.z) - o.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y);
  if (tx > 0.0 && tx < t) { t = tx; n = vec3(-sign(d.x), 0.0, 0.0); }
  if (ty > 0.0 && ty < t) { t = ty; n = vec3(0.0, -sign(d.y), 0.0); }
  vec3 q = O + D * t;
  vec3 wandF = h.x < 0.3 ? vec3(0.72, 0.7, 0.64) : h.x < 0.5 ? vec3(0.66, 0.57, 0.4) : h.x < 0.66 ? vec3(0.45, 0.53, 0.44) : h.x < 0.8 ? vec3(0.46, 0.52, 0.57) : h.x < 0.92 ? vec3(0.62, 0.43, 0.33) : vec3(0.5, 0.36, 0.2);
  vec3 a = wandF, holz = h.y < 0.5 ? vec3(0.21, 0.12, 0.065) : h.y < 0.8 ? vec3(0.42, 0.28, 0.16) : vec3(0.62, 0.6, 0.55);
  float cx = mix(mass.x + 0.7, mass.y - 0.7, h.z), hs = 1.15 + 1.0 * fract(h.z * 7.7), bs = 0.45 + 0.35 * fract(h.z * 3.3);
  if (n.y > 0.5) a = holz * 0.8 * (0.85 + 0.3 * h21(vec2(floor(q.x / 0.13), h.x * 40.0))) * (abs(q.z - T * 0.5) < 0.8 && abs(q.x - 0.2) < 1.0 ? 0.6 : 1.0);
  else if (n.y < -0.5) a = vec3(0.76, 0.75, 0.71);
  else if (n.z < -0.5) {
    float tuer = mix(mass.y - 0.65, mass.x + 0.65, step(0.5, h.z)); // Zimmertür an der Rückwand, gegenüber vom Schrank
    vec2 b = vec2(q.x - cx, q.y - mass.z - 1.62);
    if (abs(q.x - tuer) < 0.5 && q.y < mass.z + 2.06) a = abs(q.x - tuer) > 0.43 || q.y > mass.z + 2.0 ? vec3(0.6, 0.58, 0.53) : h.w < 0.35 ? vec3(0.015) : vec3(0.5, 0.47, 0.41);
    else if (hs < 1.35 && abs(b.x) < 0.34 && abs(b.y) < 0.24) a = abs(b.x) > 0.3 || abs(b.y) > 0.2 ? vec3(0.1, 0.07, 0.045) : vec3(0.3, 0.31, 0.27); // Bild
  }
  vec3 kn, F = vec3(0.0, fen.y * 0.5, 0.0);
  float kt = feKasten(O, D, vec3(cx - bs, mass.z, T - 0.55), vec3(cx + bs, mass.z + hs, T + 0.1), kn); // Schrank oder Kommode
  if (kt < t) { t = kt; n = kn; q = O + D * t; a = holz * (abs(q.x - cx) < 0.008 && n.z < -0.5 ? 0.3 : 1.0); }
  float mx = mix(-0.7, 0.7, h.w), mh = h.y < 0.5 ? 0.74 : 0.5; // Tisch (Platte auf Kasten) oder Sofa
  kt = feKasten(O, D, vec3(mx - 0.62, mass.z, T * 0.36), vec3(mx + 0.62, mass.z + mh, T * 0.36 + 0.75), kn);
  if (kt < t) { t = kt; n = kn; q = O + D * t; a = mh > 0.6 ? holz * (n.y < 0.5 && q.y < mass.z + mh - 0.05 ? 0.25 : 1.15) : mix(vec3(0.3, 0.2, 0.15), vec3(0.23, 0.27, 0.24), step(0.7, h.y)); }
  // Licht nur durch das eigene Fenster (Raumwinkel), dazu ein Rest vom Zurückgeworfenen
  vec3 l = F - q; float r2 = dot(l, l) + 0.05, r = sqrt(r2), A = fen.x * fen.y;
  float E = A * max(q.z, 0.0) / r * max(dot(n, l), 0.0) / r / (3.14 * r2 + A);
  vec3 c = a * (E * 0.85 + 0.022) * vec3(0.94, 1.0, 1.05) * tag;
  if (kerze > 0.0) { vec3 k = vec3(mx, mass.z + mh + 0.2, T * 0.36 + 0.35) - q; float k2 = dot(k, k) + 0.02; c += kerze * a * vec3(1.0, 0.5, 0.17) * (0.03 + 0.55 * max(dot(n, k), 0.0) / sqrt(k2)) / (k2 + 0.3); }
  // Hängelampe: Schirm und Kabel als Scheibe in Raummitte, vor allem von unten zu sehen
  vec2 p = O.xy + d * T * 0.5 - vec2(0.15 - 0.3 * h.w, mass.w - 0.55);
  if (T * 0.5 < t && h.x + h.z > 0.6) { if (abs(p.x) < 0.07 + 0.55 * max(-p.y, 0.0) && p.y < 0.0 && p.y > -0.2) c = vec3(0.6, 0.53, 0.42) * (0.045 + 0.1 * smoothstep(0.0, -0.2, p.y)) * tag; else if (abs(p.x) < 0.008 && p.y >= 0.0) c *= 0.3; }
  return c;
}
`;
export const FENSTER_STUECK = `
// --- Rund um die Öffnung: Wo echte Läden und Bogengesimse davorstehen (fensterteile.ts, ab 95 m Abstand), das Gemalte wegnehmen, dazu
// der Schlagschatten der Läden. Faschen, Brüstungsfelder, Bank und Verdachung schattiert wand.ts
if (spalte && !tuerHier && !(rahmen || drin) && !fw && !block && !(unten && laden)) {
  vec2 q = vec2(ru, rv - sohle); float bh = b * 0.5, da = length(cameraPosition - vHausW);
  float lb = min(bh, abstand * 0.5 - bh - 0.115);
  if (da < 88.0) {
    if (laeden && q.y > -0.05 && q.y < hh + 0.05 && abs(ru) > bh + 0.1) { farbe = putz * 0.92; rau = 0.92; dMat = 1; }
    if (bank && !ziegel && q.y > -0.12) { // gemalte „Ohren“ der Bank, die neben der echten herausschauen
      farbe = amt || fract(s * 29.3) >= 0.65 ? putz : dot(putz, vec3(0.33)) > 0.72 ? putz * vec3(0.9, 0.87, 0.8) : mix(putz, vec3(0.94, 0.91, 0.85), 0.7); rau = 0.9; dMat = 1; }
    if (barockF && gzF && !unten && !ziegel && !sandstein && abs(ru) < bh + 0.23 && q.y > hh + 0.11 && q.y < hh + 0.76) { farbe = putz; rau = 0.92; dMat = 1; }
  }
#if NUM_DIR_LIGHTS > 0
  if (laeden && da < 88.0) { // Schlagschatten der Läden (4,5 cm dick) auf die Wand
    vec3 sw = directionalLights[0].direction * mat3(viewMatrix), S = vec3(dot(sw, dT), dot(sw, dB), dot(sw, dA));
    if (S.z > 0.02) { vec2 e = q + S.xy / max(S.z, 0.15) * 0.045; float m = min(min(abs(e.x) - bh - 0.1, bh + 0.1 + lb - abs(e.x)), min(e.y + 0.05, hh + 0.05 - e.y)); dN -= S * max(dot(dN, S), 0.0) * feEin(m, 0.012 + fwidth(vFass.x)); }
  }
#endif
}
if (block && bank && !tuerHier && !(rahmen || drin) && length(cameraPosition - vHausW) < 88.0) { farbe = modern ? putz * 0.9 : putz * 0.72; rau = 0.92; dMat = platten ? 5 : 1; } // unter dem Blech Wand statt gemalter Steinbank
if ((rahmen || drin) && spalte && !tuerHier) {
  bool schau = laden && unten;
  vec3 V = vec3(dot(Vw, dT), dot(Vw, dB), dot(Vw, dA)), S = vec3(0.0); // Blick zur Kamera und Sonne im Wandsystem
#if NUM_DIR_LIGHTS > 0
  vec3 sw = directionalLights[0].direction * mat3(viewMatrix); S = vec3(dot(sw, dT), dot(sw, dB), dot(sw, dA));
#endif
  vec2 par = -V.xy / max(V.z, 0.2), pb = clamp(vec2(fwidth(vFass.x), fwidth(vFass.y)), 0.0004, 0.4); // Größe eines Bildpunkts auf der Wand (m)
  float px = max(pb.x, pb.y), nah = 1.0 - smoothstep(0.004, 0.02, px), tag = 1.0 - 0.985 * uNacht;
  vec2 fid = vec2(iu * 3.0 + stock * 41.0, s * 255.0); // Samen je Fenster
  float h1 = h21(fid + 1.7), h2 = h21(fid + 5.3), h3 = h21(fid + 9.1), h4 = h21(fid + 13.9), h5 = h21(fid + 21.3);
  float licht = h21(vec2(iu + stock * 17.0, s * 91.0)), wz = h21(vec2(iu * 3.7 + stock * 11.0, s * 53.0)), runter = h21(vec2(iu + stock * 5.0, s * 17.0));
  float bh = b * 0.5, bw = bh + 0.09; vec2 q0 = vec2(ru, rv - sohle);
  float tR = fw ? 0.025 : schau ? 0.05 : 0.11, tG = tR + (schau ? 0.06 : 0.035); // Rahmen- und Glasebene
  vec2 pR = q0 + par * tR;
  // Höhe der Öffnung: gerade, Segmentbogen oder Rundbogen
  float H = hh;
  if (barockF) H = hh + 0.16 * (1.0 - pow(clamp(pR.x / (bh + 0.1), -1.0, 1.0), 2.0)) - 0.02;
  if (bogenL) H = hh - bh + sqrt(max(0.0, bh * bh - pR.x * pR.x));
  vec3 leucht = vec3(0.0); float schatten = 0.0, tiefe = tR; vec2 pS = pR; // pS, tiefe: Punkt für den Schlagschatten der Öffnung
  bool rolle = !schau && !fw && wz < 0.22, bretter = !schau && wz > 0.965 && !fwFoto, fertig = false;
  float yRo = rolle ? hh * (1.0 - runter * 0.9) : 1e3; // Unterkante des Rollladens
  dN = vec3(0.0, 0.0, 1.0);

  // --- Bretter: außen aufgenagelt, dazwischen bleibt das Fenster zu sehen
  if (bretter) {
    float neig = 0.15 * sign(fract(wz * 40.0) - 0.5) * h1, y = q0.y / 0.3 + q0.x * neig, nr = floor(y), im = fract(y) * 0.3, br = 0.19 + 0.07 * h21(vec2(nr, wz * 90.0));
    float rand = min(min(im, br - im), bw - 0.01 - 0.05 * h21(vec2(nr, wz * 50.0)) - abs(q0.x));
    if (rand > 0.0) {
      float faser = rauschen(vec2(q0.x * 2.2 + nr * 9.0, im * 85.0)), grob = rauschen(vec2(q0.x * 1.3, im * 20.0 + nr * 7.0));
      farbe = mix(vec3(0.33, 0.25, 0.165), vec3(0.4, 0.37, 0.325), 0.35 + 0.6 * h21(vec2(nr, 3.0 + wz))) * (0.62 + 0.4 * faser * nah + 0.35 * grob);
      vec2 nagel = vec2(abs(q0.x) - bw + 0.09, abs(im - br * 0.5) - br * 0.25);
      farbe *= 1.0 - 0.75 * smoothstep(0.007, 0.003, length(nagel)) * nah; farbe = mix(farbe, vec3(0.2, 0.1, 0.05), 0.4 * smoothstep(0.012, 0.0, abs(nagel.x)) * smoothstep(0.0, -0.06, nagel.y) * nah);
      dN = vec3(0.0, (im < 0.012 ? -0.6 : im > br - 0.012 ? 0.6 : 0.0) * nah, 1.0) + vec3(0.0, (faser - 0.5) * 0.5 * nah, 0.0);
      rau = 0.85; fertig = true; tiefe = 0.0;
    } else schatten = im < br ? 0.6 : 0.0;
  }
  // --- Rollladen halb unten: gewölbte Stäbe in Führungsschienen, ein paar hängen schief
  vec2 pL = q0 + par * 0.05; float schief = pL.x * (h2 < 0.22 ? (h3 - 0.5) * 0.16 : 0.0);
  if (rolle && !fertig && abs(pL.x) < bh + 0.05 && pL.y > -0.02 && pL.y < H + 0.05) {
    float yy = pL.y + schief - yRo;
    vec3 rf = (h21(vec2(s * 77.0, 1.0)) < 0.6 ? vec3(0.56, 0.54, 0.49) : h21(vec2(s * 77.0, 1.0)) < 0.85 ? vec3(0.4, 0.41, 0.4) : vec3(0.3, 0.21, 0.14)) * (0.88 + 0.12 * runter);
    if (abs(pL.x) > bh + 0.012) { farbe = vec3(0.45, 0.455, 0.46); rau = 0.45; dN = vec3(0.5 * sign(-pL.x), 0.0, 1.0); fertig = true; }
    else if (yy > 0.0) {
      float st = yy / 0.05, im = fract(st), nr = floor(st);
      bool leiste = yy < 0.05; // Endleiste
      float fuge = feLinie((im - 0.04) * 0.05, 0.005, pb.y);
      farbe = leiste ? rf * 0.8 : rf * (1.0 - 0.75 * fuge) * (0.93 + 0.1 * h21(vec2(nr, s * 40.0)));
      farbe *= 0.8 + 0.3 * rauschen(vec2(q0.x * 9.0, q0.y * 0.9 + iu * 5.0)); // Schmutzläufe
      farbe *= mix(0.5, 1.0, smoothstep(0.0, 0.2, H + 0.05 - pL.y)); // oben im Schatten des Sturzes
      dN = leiste ? vec3(0.0, 0.0, 1.0) : normalize(vec3(0.0, (im - 0.45) * 1.7 * (1.0 - smoothstep(0.006, 0.016, pb.y)), 1.0));
      rau = 0.55; fertig = true;
    }
    if (fertig) { tiefe = 0.05; pS = pL; yRo = 1e3; }
  }
  if (!fertig) {
    float aus = max(abs(pR.x) - bh, max(-pR.y, pR.y - H)); // außerhalb der Rahmenebene = Laibung
    float altb = (block || rasterF) ? 0.0 : 1.0;
    if (aus > 0.0 && !fw && !schau) {
      // --- Laibung: Seitenflächen mit eigener Normale, zum Rahmen hin dunkler; unten die Bank
      float mx = (abs(pR.x) - bh) / 0.09, mo = (pR.y - H) / 0.09, mu = -pR.y / 0.12, m = clamp(max(mx, max(mo, mu)), 0.0, 1.0);
      vec3 lf = ziegel ? vec3(0.62, 0.55, 0.48) : putz; dMat = 1; rau = 0.9;
      if (mu > mx && mu > mo) { dMat = 0; lf = altb > 0.5 ? vec3(0.6, 0.57, 0.51) : modern ? vec3(0.2, 0.205, 0.21) : vec3(0.5, 0.51, 0.52); rau = altb > 0.5 ? 0.9 : 0.8; dN = vec3(0.0, 0.78, 0.62);
        lf *= 0.8 + 0.12 * rauschen(vec2(q0.x * 23.0, q0.y * 60.0 + iu)) + 0.14 * rauschen(vec2(q0.x * 90.0, q0.y * 170.0)) * nah; }
      else if (mo > mx) dN = vec3(0.0, -0.88, 0.48); else dN = vec3(-0.88 * sign(pR.x), 0.0, 0.48);
      farbe = lf * mix(0.55, 1.0, smoothstep(0.0, 0.7, m));
      tiefe = tR * (1.0 - m) + 0.004; pS = q0 + par * tiefe;
      rolle = false; yRo = 1e3;
    } else {
      // --- Teilung: Pfosten, Kämpfer, Sprossen begrenzen das Feld, in dem der Bildpunkt liegt
      vec3 rf = schau ? (holzL ? holzF * 1.15 : bogenL ? vec3(0.2, 0.19, 0.18) : vec3(0.12, 0.12, 0.13)) : fw ? (fwFoto ? vec3(0.05, vStil.g, vStil.b) : rt < 0.7 ? vec3(0.9, 0.89, 0.86) : vec3(0.3, 0.2, 0.13)) : rahmenF;
      float wA = fw ? 0.075 : schau ? 0.055 : modern ? 0.075 : block ? 0.105 : 0.095, wM = schau ? 0.03 : modern ? 0.05 : block ? 0.08 : 0.062, wK = 0.0, yK = 0.0, xM = 0.0, y1s = 0.0, y2s = 0.0;
      bool hatM = schau ? b > 2.3 && fract(s * 19.7) < 0.6 : !modern || b > 1.7;
      if (schau) { if (!bogenL && fract(s * 33.1) < 0.5) { yK = hh - 0.52; wK = 0.03; } }
      else if (bodentief) { if (fract(s * 27.7) < 0.5) { yK = 0.92; wK = 0.055; } }
      else if (block) xM = fract(s * 19.7) < 0.55 ? b * 0.17 * (fract(s * 7.9) < 0.5 ? -1.0 : 1.0) : 0.0;
      else if (!modern) {
        if (fw || ft < 0.35) { yK = hh * 0.62; wK = 0.05; }
        else if (ft >= 0.8) { y1s = hh * 0.36; y2s = hh * 0.68; }
        else if (ft >= 0.55) { yK = hh * 0.74; wK = 0.055; }
      }
      vec2 a0 = vec2(-bh, 0.0), a1 = vec2(bh, H), w0 = vec2(wA), w1 = vec2(wA), nr = vec2(0.0);
      if (hatM) { if (pR.x < xM) { a1.x = xM; w1.x = wM; } else { a0.x = xM; w0.x = wM; nr.x = 1.0; } }
      if (yK > 0.0) { if (pR.y < yK) { a1.y = yK; w1.y = wK; } else { a0.y = yK; w0.y = wK; nr.y = 1.0; } }
      if (y1s > 0.0) { if (pR.y < y1s) { a1.y = y1s; w1.y = 0.013; } else if (pR.y < y2s) { a0.y = y1s; a1.y = y2s; w0.y = w1.y = 0.013; nr.y = 1.0; } else { a0.y = y2s; w0.y = 0.013; nr.y = 2.0; } }
      vec2 g0 = a0 + w0, g1 = a1 - w1, da = feRahmenAbstand(pR, g0, g1); float dr = max(da.x, da.y);
      vec2 zum = da.x > da.y ? vec2(pR.x < g0.x ? 1.0 : -1.0, 0.0) : vec2(0.0, pR.y < g0.y ? 1.0 : -1.0); // Richtung zum Glas
      float wk = da.x > da.y ? (pR.x < g0.x ? w0.x : w1.x) : (pR.y < g0.y ? w0.y : w1.y);
      vec2 pg = pR + par * (tG - tR), dg = feRahmenAbstand(pg, g0, g1); float d2 = max(dg.x, dg.y);
      if (bogenL) { d2 = max(d2, pg.y - (hh - bh) > 0.0 ? length(vec2(pg.x, pg.y - hh + bh)) - bh + wA : -1.0); if (pR.y > hh - bh) { float db = length(vec2(pR.x, pR.y - hh + bh)) - bh + wA; if (db > dr) { dr = db; zum = -normalize(vec2(pR.x, pR.y - hh + bh)); wk = wA; } } }
      float amRahmen = feEin(dr, px), flanke = feEin(d2, px);
      if (aus > 0.0) { // Fachwerk/Laden: aufgesetzte Bekleidung rund um die Öffnung
        float aw = max(abs(q0.x) - bh, max(-q0.y, q0.y - H));
        farbe = rf * (1.0 - 0.5 * feLinie(aw - 0.006, 0.008, px)) * (0.86 + 0.18 * rauschen(vec2(u * 3.0, v * 14.0))); rau = 0.55; dMat = 11;
        dN = vec3(sign(q0.x) * (aw > 0.078 && abs(q0.x) > bh ? 0.5 : 0.0) * nah, 0.0, 1.0); tiefe = 0.0; pS = q0;
      } else if (dr > 0.0 && amRahmen > 0.5) {
        // --- Rahmenprofil von innen nach außen: Glasleiste (schräg), Flügel, Fuge mit Dichtung, Blendrahmen bzw. Schlagleiste
        bool duenn = wk < 0.02, pfosten = !duenn && wk < wA - 0.004;
        float leiste = duenn ? 0.008 : 0.013, fugeBei = pfosten ? wk - 0.02 : wA * 0.6;
        dN.xy += zum * (0.75 * feEin(leiste - dr, px) + (duenn ? 0.0 : 0.55 * feLinie(dr - fugeBei + 0.007, 0.007, px) * -1.0 + 0.55 * feLinie(dr - fugeBei - 0.007, 0.006, px))) * (0.25 + 0.75 * nah);
        float fuge = duenn || schau ? 0.0 : feLinie(dr - fugeBei, 0.005, px);
        farbe = rf * (1.0 - 0.8 * fuge) * (1.0 - 0.25 * feLinie(dr - leiste, 0.003, px));
        if (altb > 0.5 && !schau) { // alter Anstrich: Pinselstriche längs, unten und in den Ecken abgeplatzt bis aufs graue Holz
          float laengs = da.x > da.y ? rauschen(vec2(pR.x * 260.0, pR.y * 7.0)) : rauschen(vec2(pR.x * 7.0, pR.y * 260.0));
          float ab2 = 0.62 * laengs + 0.38 * rauschen(vec2(u, v) * 23.0) + 0.2 * smoothstep(0.16, 0.0, pR.y) + 0.1 * h4;
          farbe *= 0.92 + 0.11 * mix(0.5, laengs, nah);
          farbe = mix(farbe, vec3(0.36, 0.32, 0.265) * (0.75 + 0.4 * laengs), 0.85 * smoothstep(0.93, 1.0, ab2) * nah);
          rau = 0.5 + 0.15 * laengs;
        } else rau = modern ? 0.38 : 0.42;
        farbe *= mix(0.62, 1.0, smoothstep(0.0, 0.05, min(min(pR.x + bh, bh - pR.x), H - pR.y) + (schau ? 0.05 : 0.0))); // Kante zur Laibung: Eigenverschattung
        farbe *= 0.86 + 0.14 * smoothstep(0.0, 0.12, pR.y);
        dMat = 11; tiefe = tR; pS = pR;
      } else if (d2 > 0.0 && flanke > 0.5 && !schau) {
        vec2 zu2 = dg.x > dg.y ? vec2(pg.x < g0.x ? 1.0 : -1.0, 0.0) : vec2(0.0, pg.y < g0.y ? 1.0 : -1.0); // Innenseite des Flügels
        farbe = rf * 0.6; dN = vec3(zu2 * 0.95, 0.3); rau = 0.5; dMat = 11; tiefe = tG; pS = pg;
      } else {
        // --- Scheibe: jede sitzt ein wenig anders im Kitt, altes Glas ist wellig
        vec2 gm = g1 - g0, rel = clamp((pg - g0) / gm, 0.0, 1.0), sid = fid + nr * vec2(7.3, 3.1) + 0.37; float hb = h21(sid), hc = h21(sid + 4.4), rand = -d2;
        vec3 N = vec3((vec2(hb, hc) - 0.5) * (altb > 0.5 && !schau ? 0.035 : 0.01), 1.0);
        if (altb > 0.5 && !schau) { vec2 wl = vec2(sin(pg.y * 13.0 + pg.x * 5.0 + hb * 40.0) + 0.6 * sin(pg.y * 29.0 - pg.x * 11.0 + hc * 30.0), sin(pg.x * 17.0 + pg.y * 4.0 + hc * 50.0) + 0.5 * sin(pg.x * 9.0 - pg.y * 23.0)); N.xy += wl * 0.0055 * (1.0 - smoothstep(0.03, 0.1, px)); }
        else N.xy += (rel - 0.5) * vec2(0.012, 0.012); // Isolierglas wölbt sich leicht
        N = normalize(N);
        float c = max(dot(N, V), 0.02), F = min(1.0, (0.075 + 0.925 * pow(1.0 - c, 5.0)) * 1.2); vec3 R = 2.0 * c * N - V; R.z = max(R.z, 0.02);
        // gesprungen oder eingeschlagen
        float loch = 0.0, sprung = 0.0, kaputt = h21(sid + 8.8);
        if (kaputt < (schau ? 0.09 : modern ? 0.02 : 0.055) && px < 0.05) {
          vec2 zp = pg - g0 - gm * (0.3 + 0.4 * vec2(hb, hc)); float gr = min(min(gm.x, gm.y), 0.95), dd = length(zp), n = 11.0 + floor(hb * 5.0), se = atan(zp.y, zp.x) / 6.28318 * n + 0.22 * sin(dd * 6.0 / gr + hb * 30.0) + 40.0, sn = mod(floor(se), n), sf = fract(se);
          float dist = min(sf, 1.0 - sf) * dd * 6.28 / n;
          if (kaputt < (schau ? 0.03 : modern ? 0.006 : 0.028)) { // Loch mit Zacken
            float ra = gr * mix(0.2 + 0.5 * h21(vec2(sn, hb * 60.0)), 0.75, pow(abs(sf * 2.0 - 1.0), 2.0) * h21(vec2(floor(se + 0.5), hc * 60.0) ));
            loch = feEin(ra - dd, px); sprung = feLinie(dd - ra - 0.002, 0.005, px) + 0.6 * feLinie(dist, 0.0016, px) * step(ra, dd) * step(dd, ra + gr * 0.35);
          } else sprung = feLinie(dist, 0.0018, px) * smoothstep(gr * (0.5 + 0.9 * h21(vec2(sn, hc * 60.0))), 0.0, dd) + feLinie(dd - gr * (0.07 + 0.07 * h21(vec2(sn, hb * 20.0))), 0.0016, px);
          N.xy += (1.0 - loch) * 0.03 * (vec2(h21(vec2(sn, hb)), h21(vec2(sn, hc))) - 0.5); R = reflect(-V, normalize(N));
        }
        // Schmutz: Rand und Ecken, Läufe, Staub
        float dreck = 0.42 * smoothstep(0.05, 0.0, rand) + 0.32 * smoothstep(0.22, 0.0, length(min(rel, 1.0 - rel) * gm)) + 0.25 * smoothstep(0.3, 0.0, pg.y);
        dreck = clamp((dreck * (0.4 + 0.9 * rauschen(vec2(pg.x * 11.0 + iu * 7.0, pg.y * 5.0 + stock * 3.0))) + 0.18 * smoothstep(0.55, 0.95, rauschen(vec2(u * 15.0, v * 0.8)))) * (0.35 + 0.65 * h3) + 0.035, 0.0, 0.6) * (1.0 - loch);
        F *= (1.0 - loch) * (1.0 - 0.7 * dreck);

        // Spiegelbild; der Strahl trifft oben und seitlich zuerst die eigene Laibung: Das ist der Schatten des Sturzes auf dem Glas
        vec2 ex = pg + R.xy / max(R.z, 0.1) * tG; float frei = feEin(min(min(bw - abs(ex.x), H + 0.09 - ex.y), ex.y + 0.12), px + 0.02);
        if (rolle) frei *= feEin(yRo - ex.y, px + 0.02);
        vec3 spiegel = mix(putz * 0.2, feSpiegel(vec2(u, v), R, s, S.z, px), frei) * mix(vec3(1.0), vec3(0.018, 0.026, 0.045), uNacht);

        // Blick hinein
        vec2 di = -V.xy / max(V.z, 0.14); vec3 raum = vec3(0.016, 0.018, 0.019) * tag, stoff = vec3(0.0); float deck = 0.0; vec3 stoffN = vec3(0.0, 0.0, 1.0);
        float kerze = step(0.93, licht) * uNacht;
        if (!schau) {
          if (px < 0.09) {
            vec4 mass = vec4(-bh - 0.25 - 1.3 * h3, bh + 0.25 + 1.3 * h4, 0.03 - sohle, max(geschoss - sohle - 0.32, hh + 0.12));
            raum = mix(feRaum(pg, di, mass, 3.1 + 1.9 * h5, vec4(h1, h2, h3, h5), vec2(b, hh), tag, kerze), raum + vec3(0.5, 0.25, 0.09) * kerze, smoothstep(0.05, 0.09, px));
          } else raum += vec3(0.5, 0.25, 0.09) * kerze;
          // --- Vorhang 7 cm hinter der Scheibe
          vec2 pv = pg + di * 0.07; float art3 = h2, ph, f = 0.0, fein = 1.0 - smoothstep(0.008, 0.03, pb.x);
          vec3 sf3 = h4 < 0.34 ? vec3(0.62, 0.58, 0.49) : h4 < 0.5 ? vec3(0.42, 0.33, 0.2) : h4 < 0.64 ? vec3(0.27, 0.31, 0.27) : h4 < 0.76 ? vec3(0.34, 0.2, 0.17) : h4 < 0.88 ? vec3(0.32, 0.35, 0.38) : vec3(0.5, 0.5, 0.48);
          float jal = block ? 0.28 : 0.0, ohneV = modern ? 0.45 : 0.24;
          ph = pv.x * (46.0 + 18.0 * h1) + 2.2 * sin(pv.x * 7.0 + h1 * 30.0) + 0.5 * sin(pv.y * 2.3 + pv.x * 9.0 + h3 * 9.0); f = sin(ph);
          if (art3 < ohneV) { }
          else if (art3 < ohneV + jal) { // Jalousie: halb gezogen, einzelne Lamellen verbogen
            float t2 = hh * (h3 < 0.4 ? 0.0 : 0.25 + 0.6 * h4), y = pv.y + (h5 < 0.4 ? 0.02 * sin(pv.x * 3.0 + h5 * 20.0) : 0.0), im = fract(y / 0.028);
            float lam = mix(0.72, feEin((0.72 - im) * 0.028, pb.y), 1.0 - smoothstep(0.01, 0.03, pb.y));
            deck = lam * feEin(y - t2, px); stoff = vec3(0.6, 0.59, 0.55) * (0.7 + 0.3 * smoothstep(0.0, 0.7, im)) * (abs(abs(pv.x) - bh * 0.55) < 0.004 ? 0.6 : 1.0); stoffN = vec3(0.0, 0.35, 1.0);
          } else if (art3 < ohneV + jal + 0.3) { // Gardine: dünn, je Haus ganze Höhe oder nur unten (Scheibengardine)
            float oben = h3 < 0.35 ? hh * (0.5 + 0.1 * h1) : 1e3, saum = 0.02 * f;
            deck = feEin(oben - pv.y, px) * (pv.y > oben - 0.05 ? 0.9 : 0.5 + 0.22 * f * fein) * feEin(pv.y - 0.07 - saum, px);
            deck *= 1.0 - feEin(abs(pv.x - (h1 - 0.5) * bh) < 0.0 ? 1.0 : (h5 < 0.3 ? 0.10 * (1.0 + 0.6 * f) - abs(pv.x - (h1 - 0.5) * bh) : -1.0), px); // Spalt, wo jemand hinaussah
            stoff = vec3(0.66, 0.65, 0.6) * (0.85 + 0.15 * f * fein); stoffN = vec3(cos(ph) * 0.45 * fein, 0.0, 1.0);
          } else { // Übergardinen: links und rechts gerafft, manchmal nur eine oder ganz zu
            float zu = h5 > 0.86 ? 1.02 : 0.2 + 0.26 * h1, taille = h3 < 0.45 ? 1.0 - 0.5 * exp(-pow((pv.y - hh * 0.42) / (hh * 0.3), 2.0)) : 1.0;
            float seite = pv.x < 0.0 ? 1.0 : (h5 < 0.2 ? 0.0 : 1.0), kante = bh - 2.0 * bh * 0.5 * zu * taille;
            deck = feEin(abs(pv.x) - kante - 0.012 * f, px) * seite;
            stoff = sf3 * (0.62 + 0.38 * f * fein); stoffN = vec3(cos(ph) * 0.75 * fein, 0.0, 1.0);
          }
          // Topf mit vertrockneter Pflanze auf der Innenbank
          if (h21(fid + 33.0) < 0.16 && px < 0.03) {
            vec2 t3 = pg + di * 0.05 - vec2((h1 - 0.5) * b * 0.55, 0.04); float hoch3 = t3.y - 0.12, halm = min(min(abs(t3.x - hoch3 * 0.35 - 0.3 * hoch3 * hoch3), abs(t3.x + hoch3 * 0.5)), abs(t3.x - 0.1 * sin(hoch3 * 9.0)));
            if (abs(t3.x) < 0.045 + 0.15 * t3.y && t3.y > 0.0 && t3.y < 0.12) { deck = 1.0; stoff = vec3(0.36, 0.17, 0.1) * (0.75 + 0.5 * smoothstep(-0.06, 0.06, t3.x)); }
            else if (hoch3 > 0.0 && hoch3 < 0.17 + 0.15 * h4) { float g = feEin(0.0035 + 0.009 * step(0.72, fract(hoch3 * 17.0 + h1)) - halm, px); if (g > 0.4) { deck = 1.0; stoff = vec3(0.2, 0.15, 0.075); } }
          }
        } else {
          // --- Schaufenster: Podest mit Ware in zwei Tiefen, dahinter geplünderte Regale
          vec4 mass = vec4(-abstand * 0.5 - 0.9 * h3, abstand * 0.5 + 0.9 * h4, 0.05 - sohle, hh + 0.3); vec2 fen = vec2(b, hh);
          if (px < 0.09) {
            float T = 4.2 + 1.6 * h5, mode = step(fract(s * 71.0), 0.3); raum = feRaum(pg, di, mass, T, vec4(h1 * 0.3, h2, h3, h5), fen, tag * 1.15, 0.0);
            vec3 kn; float pt = feKasten(vec3(pg, 0.0), vec3(di, 1.0), vec3(mass.x, mass.z, -0.1), vec3(mass.y, 0.16, 0.95), kn); // Podest
            vec3 pz = vec3(pg + di * pt, pt); if (pt < 90.0) raum = vec3(0.4, 0.35, 0.28) * (0.8 + 0.3 * rauschen(pz.xz * 9.0)) * (kn.y > 0.5 ? 0.30 : 0.08) * mix(1.0, 0.45, smoothstep(0.0, 0.95, pz.z)) * tag;
            // Regalwand hinten
            vec2 rw = pg + di * (T - 0.5); if (rw.y > mass.z && rw.y < mass.z + 2.1 && pt > 90.0 && abs(rw.x - h3 + 0.5) < abstand * 0.42 && mode < 0.5) {
              float bo = (rw.y - mass.z) / 0.42, im = fract(bo); vec2 zl = vec2(floor(rw.x / 0.17 + iu * 9.0), floor(bo)); float w1h = h21(zl + s * 9.0), w2h = h21(zl + 3.3);
              vec3 ware = mix(vec3(0.42, 0.36, 0.27), vec3(w2h, h21(zl + 7.7), h21(zl + 1.1)), 0.35) * 0.5; float ho = 0.25 + 0.5 * w2h, fx = fract(rw.x / 0.17);
              raum = (im > 0.93 ? vec3(0.35, 0.33, 0.3) : w1h > 0.62 && im < ho && fx > 0.12 && fx < 0.9 ? ware : vec3(0.1, 0.095, 0.085)) * 0.075 * tag * (0.5 + 0.5 * im);
            }
            for (int k = 1; k >= 0; k--) { // hintere, dann vordere Reihe
              float z = k == 1 ? 0.7 : 0.3; vec2 w = pg + di * z - vec2(0.0, 0.16); float br = mode > 0.5 ? 1.05 : k == 1 ? 0.46 : 0.33, zl = floor(w.x / br + 0.5), ix2 = (w.x / br + 0.5 - zl - 0.5) * br, r1 = h21(vec2(zl + iu * 5.0, s * 60.0 + float(k) * 9.0)), r2 = h21(vec2(zl + 8.0, s * 30.0 + iu + float(k)));
              if (w.y < 0.0 || abs(w.x) > mass.y || r1 < (mode > 0.5 ? 0.35 : 0.5)) continue;
              float hell3 = (k == 1 ? 0.13 : 0.24) * tag;
              if (mode > 0.5) { // Schaufensterpuppe, teils ohne Kopf
                if (k == 0) continue;
                float y = w.y, br3 = y < 0.86 ? 0.06 + 0.045 * smoothstep(0.1, 0.8, y) : y < 1.02 ? 0.155 - 0.25 * (y - 0.86) : y < 1.42 ? 0.115 + 0.17 * (y - 1.02) : 0.18 - 1.1 * (y - 1.42);
                bool bein = y < 0.8 && abs(ix2) < 0.02, koerper = y < 1.52 && y > 0.02 && abs(ix2) < max(br3, 0.035) && !bein, kopf = r2 > 0.4 && length(vec2(ix2, (y - 1.66) * 0.78)) < 0.085;
                if (koerper || kopf) raum = (y > 0.75 && y < 1.44 ? mix(vec3(0.3, 0.26, 0.22), vec3(0.2, 0.22, 0.27), step(0.6, r2)) : vec3(0.6, 0.54, 0.47)) * hell3 * (0.55 + 0.6 * smoothstep(-0.16, 0.16, ix2 * sign(S.x + 0.01)));
              } else { // Karton, Dose, Flasche
                float hoe = 0.1 + 0.24 * r2, bre = br * (0.2 + 0.2 * fract(r1 * 9.0)); bool flasche = r2 < 0.3; if (flasche) { hoe = 0.27; bre = w.y > 0.17 ? 0.014 : 0.037; }
                if (w.y < hoe && abs(ix2) < bre) raum = (flasche ? vec3(0.07, 0.12, 0.07) : mix(vec3(0.42, 0.32, 0.2), mix(vec3(0.45, 0.42, 0.36), vec3(0.3, 0.13, 0.1), step(0.75, fract(r1 * 23.0))), step(0.5, fract(r1 * 31.0)))) * (w.y < hoe * 0.72 && w.y > hoe * 0.35 && !flasche && fract(r1 * 17.0) < 0.6 ? 0.55 : 1.0) * hell3 * (0.6 + 0.5 * smoothstep(-bre, bre, ix2));
              }
            }
            // Zettel an der Scheibe
            vec2 ze = pg - vec2((h4 - 0.5) * b * 0.6, 1.12); ze = vec2(ze.x + ze.y * 0.05, ze.y - ze.x * 0.05);
            if (h1 < 0.45 && abs(ze.x) < 0.105 && abs(ze.y) < 0.148) { deck = 1.0; stoff = vec3(0.66, 0.63, 0.55) * (abs(ze.x) < 0.08 && ze.y < 0.05 && ze.y > -0.11 && fract(ze.y / 0.021) < 0.4 && h21(vec2(floor(ze.x / 0.012), floor(ze.y / 0.021))) > 0.3 ? mix(1.0, 0.35, nah) : abs(ze.y - 0.09) < 0.02 && abs(ze.x) < 0.07 ? 0.3 : 1.0); }
          }
        }
        // --- zusammensetzen: Stoff und Schmutz bekommen echtes Licht (farbe), Spiegelung und Zimmer leuchten selbst
        vec3 klar = schau ? vec3(0.9, 0.94, 0.92) : vec3(0.88, 0.93, 0.9);
        leucht = raum * klar * (1.0 - F) * (1.0 - deck) * (1.0 - dreck) + spiegel * F;
        float durch = (1.0 - F) * (1.0 - dreck);
        farbe = stoff * deck * durch * (schau ? 0.6 : 0.5) + vec3(0.36, 0.33, 0.28) * dreck * 0.55;
        farbe += vec3(0.5, 0.55, 0.53) * min(sprung, 1.0) * 0.55; leucht *= 1.0 - 0.5 * min(sprung, 1.0);
        if (!modern && altb < 0.5 || schau) farbe *= 1.0 - feLinie(rand - 0.002, 0.005, px); // Dichtung
        // Eigenlicht des Stoffs nachts durch die Kerze
        leucht += stoff * deck * vec3(1.0, 0.5, 0.18) * kerze * 0.5;
        dN = normalize(mix(N, stoffN, step(0.2, deck * (1.0 - F)) * step(dreck, 0.5))); rau = loch > 0.5 ? 1.0 : mix(0.07, 0.6, clamp(deck * 0.6 + dreck * 1.4, 0.0, 1.0)); dMat = 10; tiefe = tG; pS = pg;
      }
    }
  }
  if (dMat != 1) dMat = dMat == 10 ? 10 : dMat == 11 ? 11 : 0;
  if (fertig) dMat = 0;
  leuchten = leucht;
  // Schlagschatten der Maueröffnung (und des Rollladens): Strahl zur Sonne bis zur Wandfläche. Er dreht die Normale aus dem Sonnenlicht, statt
  // die Farbe abzudunkeln – so bleibt der Himmelsanteil, und unter Bäumen wird nichts doppelt dunkel
  dN = normalize(dN);
  if (S.z < 0.02) schatten = 1.0;
  else if (tiefe > 0.0) {
    vec2 e = pS + S.xy / S.z * tiefe; float w = 0.006 + tiefe * 0.05 + px;
    schatten = max(schatten, 1.0 - feEin(min(min(bw - abs(e.x), H + 0.09 - e.y), e.y + 0.14), w));
    if (yRo < 90.0) schatten = max(schatten, feEin(pS.y + S.y / S.z * max(tiefe - 0.05, 0.0) - yRo, w));
  }
  dN -= S * max(dot(dN, S), 0.0) * schatten;
  // Glasbrüstung vor bodentiefen Fenstern: Scheibe bündig mit der Wand, der Edelstahlrahmen ist Geometrie (fensterteile.ts, gleiche Auswahl)
  if (bodentief && !unten && fract(s * 27.7) >= 0.75 && q0.y < 0.93 && !fertig) {
    float c = max(V.z, 0.03), F = min(1.0, (0.06 + 0.94 * pow(1.0 - c, 5.0)) * 1.3);
    leuchten = leuchten * 0.86 * (1.0 - F) + feSpiegel(vec2(u, v), vec3(-V.xy, V.z), s, S.z, px) * F * mix(vec3(1.0), vec3(0.018, 0.026, 0.045), uNacht);
    farbe = farbe * 0.86 * (1.0 - F) + vec3(0.02, 0.03, 0.028); rau = min(rau, 0.3);
  }
}
`;
export const FENSTER_UNIFORMS: Record<string, { value: unknown }> = {};
