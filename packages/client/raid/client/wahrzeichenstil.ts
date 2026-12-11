// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/wahrzeichenstil.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Shader-Bausteine für Wahrzeichen (Kodierung: werkzeug/wahrzeichen.ts).
// art 16 Bruchstein, 17 Sandsteinquader, 18 Achteck-Sandstein, 19 Ziegeldach, 20 Schiefer, 21 glatter Sandstein,
// 22 dunkles Metall, 23 Gold. stil.r = Fensterbits, stil.g/b = Sohle/Oberkante in 25 cm.

export const WAHRZEICHEN_GLSL = /* glsl */ `
// Spitzbogen-Abstand (negativ innen): p.x mittig, p.y ab Sohle, b Breite, h Scheitelhöhe
float spitz(vec2 p, float b, float h) {
  float r = b * 0.82, c = r - b * 0.5, ah = sqrt(max(r * r - c * c, 0.0)), k = h - ah;
  float d = max(abs(p.x) - b * 0.5, -p.y);
  if (p.y > k) d = max(-p.y, length(vec2(abs(p.x) + c, p.y - k)) - r);
  return d;
}
float kaempfer(float b, float h) { float r = b * 0.82, c = r - b * 0.5; return h - sqrt(max(r * r - c * c, 0.0)); }
vec3 zellen(vec2 p) {
  vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 o = vec2(h21(i + g), h21(i + g + 19.7)) * 0.8 + 0.1;
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; id = h21(i + g + 7.3); } else if (d < d2) d2 = d;
  }
  return vec3(d1, d2, id);
}
// roter Sandstein in Quadern
vec3 sandstein(vec2 w, float s, float hell) {
  float zh = 0.42, zeile = floor(w.y / zh), fy = fract(w.y / zh);
  float lang = 0.75 + 0.7 * h21(vec2(zeile, s * 7.0 + 1.0));
  float xu = w.x / lang + h21(vec2(zeile, 3.0 + s)), sx = floor(xu), fx = fract(xu);
  float fuge = max(1.0 - smoothstep(0.0, 0.035, min(fy, 1.0 - fy) * zh), 1.0 - smoothstep(0.0, 0.016, min(fx, 1.0 - fx) * lang));
  vec2 id = vec2(sx, zeile);
  vec3 c = mix(vec3(0.31, 0.2, 0.17), vec3(0.42, 0.28, 0.24), h21(id + s * 3.0));
  c = mix(c, vec3(0.42, 0.36, 0.33), step(0.8, h21(id + 11.0)) * 0.6);
  c *= 0.8 + 0.3 * rauschen(w * 0.3 + s * 7.0);
  c *= (0.86 + 0.24 * rauschen(w * 5.0)) * (0.93 + 0.07 * rauschen(w * 23.0));
  c *= 1.0 - 0.12 * smoothstep(0.55, 0.1, min(fy, 1.0 - fy)) * 0.5;
  return mix(c, vec3(0.42, 0.35, 0.31), fuge * 0.45) * hell;
}
// Bruchstein-Schichtmauerwerk (Westbau): liegende Lagen unterschiedlicher Höhe, kurze und lange Steine
vec3 bruchstein(vec2 w, float s) {
  // Lagenhöhe schwankt je Lage zwischen 18 und 36 cm
  float y = w.y, lage = 0.0, y0 = 0.0, lh = 0.27;
  float grob = floor(y / 2.16);           // 8 Lagen je Block → ungefähr gleiche Gesamthöhe
  float yy = y - grob * 2.16; y0 = grob * 2.16;
  for (int i = 0; i < 8; i++) {
    float hh = 0.18 + 0.18 * h21(vec2(grob * 8.0 + float(i), s * 17.0));
    if (yy < hh || i == 7) { lh = hh; lage = grob * 8.0 + float(i); break; }
    yy -= hh;
  }
  float fy = yy / lh;
  // Foto Johannis: Steinlänge schwankt je Stein stark (15–90 cm); sechs Steine je Abschnitt, Abschnitte versetzt je Lage
  float summe = 0.0;
  for (int i = 0; i < 6; i++) summe += 0.15 + 0.75 * h21(vec2(lage * 6.0 + float(i), 4.0 + s));
  float xs = w.x + h21(vec2(lage, 9.0)) * summe, gx = floor(xs / summe), xx = xs - gx * summe, lang = 0.4, fx = 0.5, si = 0.0;
  for (int i = 0; i < 6; i++) {
    float l = 0.15 + 0.75 * h21(vec2(lage * 6.0 + float(i), 4.0 + s));
    if (xx < l || i == 5) { lang = l; fx = clamp(xx / l, 0.0, 1.0); si = float(i); break; }
    xx -= l;
  }
  vec2 id = vec2(gx * 6.0 + si, lage);
  // Steine leicht unregelmäßig: Fugenlinie wackelt
  float wack = 0.06 * (rauschen(vec2(w.x * 3.0, lage)) - 0.5);
  float fugeY = 1.0 - smoothstep(0.0, 0.03, min(fy + wack, 1.0 - fy - wack) * lh);
  float fugeX = 1.0 - smoothstep(0.0, 0.035, min(fx, 1.0 - fx) * lang + 0.02 * (rauschen(vec2(lage * 3.1, w.y * 9.0)) - 0.5));
  float fuge = max(fugeY, fugeX);
  // Foto Johannis-Westbau: hell grau-beiger Kalkbruchstein, einzelne bräunliche und graue Steine, helle Mörtelfugen
  vec3 c = mix(vec3(0.52, 0.48, 0.39), vec3(0.7, 0.65, 0.53), h21(id + s)); // etwas gelblicher (Foto)
  c = mix(c, vec3(0.42, 0.41, 0.39), step(0.72, h21(id + 3.7)) * 0.7);
  c = mix(c, vec3(0.6, 0.5, 0.4), step(0.87, h21(id + 8.1)) * 0.6);
  c *= (0.84 + 0.24 * rauschen(w * 7.0)) * (1.0 - 0.1 * smoothstep(0.25, 0.5, abs(fy - 0.5)));
  c *= 0.8 + 0.32 * rauschen(w * 0.35 + s * 3.0); // große Flecken (Verwitterung)
  return mix(c, vec3(0.6, 0.58, 0.53), fuge * 0.55);
}
vec3 ziegel(vec2 w, float s) {
  float zh = 0.165, zeile = floor(w.y / zh), fy = fract(w.y / zh);
  float xu = w.x / 0.18 + 0.5 * mod(zeile, 2.0), fx = fract(xu);
  // Biberschwanz: runde Unterkante, darunter liegt der Ziegel der Reihe davor
  float bogen = 0.32 * (1.0 - sqrt(max(0.0, 1.0 - pow(2.0 * fx - 1.0, 2.0))));
  if (fy < bogen) { zeile -= 1.0; fy += 1.0; xu = w.x / 0.18 + 0.5 * mod(zeile, 2.0); fx = fract(xu); }
  vec2 id = vec2(floor(xu), zeile);
  vec3 c = mix(vec3(0.47, 0.18, 0.11), vec3(0.66, 0.31, 0.19), h21(id + s)) * (0.85 + 0.2 * h21(id + 5.0));
  c *= 1.0 - 0.38 * smoothstep(0.85, 1.25, fy) - 0.5 * smoothstep(0.44, 0.5, abs(fx - 0.5));
  c *= 0.82 + 0.3 * rauschen(w * 0.18 + s);
  return mix(c, vec3(0.24, 0.23, 0.17), 0.4 * smoothstep(0.6, 0.9, rauschen(w * 0.7 + s * 3.0)));
}
vec3 schiefer(vec2 w, float s) {
  float zh = 0.19, zeile = floor(w.y / zh), fy = fract(w.y / zh);
  float xu = w.x / 0.22 + 0.5 * mod(zeile, 2.0), fx = fract(xu);
  vec2 id = vec2(floor(xu), zeile);
  vec3 c = vec3(0.19, 0.21, 0.24) * (0.72 + 0.5 * h21(id + s));
  c *= 1.0 - 0.4 * smoothstep(0.82, 1.0, fy) - 0.35 * smoothstep(0.45, 0.5, abs(fx - 0.5));
  return c * (0.85 + 0.25 * rauschen(w * 0.4));
}
vec3 bleiglas(vec2 p, float hgt, float s) {
  vec2 q = vec2(p.x + p.y, p.y - p.x) / 0.26, qf = fract(q), qi = floor(q);
  float blei = 1.0 - smoothstep(0.0, 0.09, min(min(qf.x, 1.0 - qf.x), min(qf.y, 1.0 - qf.y)));
  vec3 g = mix(vec3(0.03, 0.04, 0.05), vec3(0.08, 0.1, 0.12), h21(qi + s));
  g += vec3(0.05, 0.03, 0.01) * step(0.86, h21(qi + 3.0));
  g += vec3(0.07, 0.08, 0.1) * smoothstep(0.0, hgt, p.y) * 0.5;
  g = mix(g, vec3(0.025), blei * 0.85);
  if (abs(fract(p.y / 0.85) - 0.5) > 0.475) g = vec3(0.02);
  return g;
}
// klassizistisches Sprossenfenster mit hellem Steingewände (p.x mittig, p.y ab Unterkante Glas).
// w: 0 außerhalb, 1 Gewände/Rahmen, 2 Glas
vec4 klassFenster(vec2 p, float b, float h, float zeilen, vec2 id) {
  // Foto aula_v4: schmale helle Faschen ohne eigene Sohlbank, nur eine feine Schattenfuge innen und außen
  float g = 0.11;
  if (abs(p.x) > b * 0.5 + g || p.y < -g || p.y > h + g) return vec4(0.0);
  vec3 stein = vec3(0.92, 0.9, 0.84);
  if (abs(p.x) > b * 0.5 || p.y < 0.0 || p.y > h) {
    float sh = (p.x > b * 0.5 || p.y > h) ? 0.95 : 1.03;
    if (abs(abs(p.x) - b * 0.5 - g) < 0.02 || abs(p.y - h - g) < 0.02 || abs(p.y + g) < 0.02) sh *= 0.82;
    if ((abs(abs(p.x) - b * 0.5) < 0.025 && p.y > 0.0 && p.y < h) || (abs(p.x) < b * 0.5 && abs(p.y - h) < 0.025)) sh *= 0.7; // Laibung
    return vec4(stein * sh, 1.0);
  }
  vec2 q = vec2(p.x + b * 0.5, p.y);
  float rw = 0.075, kampf = h * 0.76, ph = kampf / zeilen;
  bool rahmen = q.x < rw || q.x > b - rw || q.y < rw || q.y > h - rw || abs(p.x) < 0.045 || abs(q.y - kampf) < 0.05;
  bool sprosse = q.y < kampf && abs(fract(q.y / ph) - 0.5) > 0.475;
  bool oberlicht = q.y > kampf && abs(fract((q.x) / (b / 3.0)) - 0.5) > 0.47;
  if (rahmen || sprosse || oberlicht) return vec4(vec3(0.96, 0.96, 0.94) * (q.x < rw ? 0.88 : 1.0), 1.0); // Foto: weiße Flügelrahmen
  vec3 glas = mix(vec3(0.1, 0.12, 0.13), vec3(0.38, 0.44, 0.5), smoothstep(0.0, h, p.y)); // Foto: Scheiben spiegeln Himmel
  glas = mix(glas, vec3(0.16, 0.2, 0.14), 0.5 * smoothstep(0.45, 0.75, rauschen(p * 3.0 + id * 7.0))); // und Bäume
  glas += 0.06 * h21(id) * vec3(1.0, 0.95, 0.85);
  // Vorhang in manchen Fenstern
  if (h21(id + 4.0) > 0.6 && abs(p.x) > b * 0.28) glas = mix(glas, vec3(0.5, 0.48, 0.42), 0.35);
  return vec4(glas, 2.0);
}
// Inschrift der Aula als 5×7-Antiqua (Foto: GUILIELMUS.IV.REX.ACADEMIAE.SUAE.GEORGIAE.AUGUSTAE.ET.BONIS.ARTIBUS.MDCCCXXXVII)
const ivec2 GLYPHE[18] = ivec2[18](ivec2(476735, 17969), ivec2(1001022, 17982), ivec2(476688, 16942), ivec2(936497, 18012), ivec2(1032734, 16927), ivec2(476695, 17967), ivec2(462980, 4238), ivec2(541200, 16927), ivec2(585397, 17969), ivec2(583347, 17969), ivec2(476721, 17966), ivec2(1001022, 21073), ivec2(508430, 1086), ivec2(1020036, 4228), ivec2(575025, 17966), ivec2(575025, 17732), ivec2(574788, 10801), ivec2(0, 4));
const int AULA_TEXT[79] = int[79](5, 14, 6, 7, 6, 4, 7, 8, 14, 12, 17, 6, 15, 17, 11, 4, 16, 17, 0, 2, 0, 3, 4, 8, 6, 0, 4, 17, 12, 14, 0, 4, 17, 5, 4, 10, 11, 5, 6, 0, 4, 17, 0, 14, 5, 14, 12, 13, 0, 4, 17, 4, 13, 17, 1, 10, 9, 6, 12, 17, 0, 11, 13, 6, 1, 14, 12, 17, 8, 3, 2, 2, 2, 16, 16, 16, 15, 6, 6);
const float AULA_N = 79.0;
/** Pixel der Inschrift: x über die Breite b (zentriert), y von unten in Höhe h */
bool glyphBit(int gi, int px, int py) {
  if (px < 0 || px > 4 || py < 0 || py > 6) return false;
  ivec2 g = GLYPHE[gi];
  int zeile = py < 4 ? (g.x >> ((3 - py) * 5)) & 31 : (g.y >> ((6 - py) * 5)) & 31;
  return ((zeile >> (4 - px)) & 1) == 1;
}
// Foto: feine, eingemeißelte Antiqua – statt voller Pixel dünne verbundene Striche (auch schräg), Kerbengrund dunkel
float inschrift(float x, float y, float b, float h) {
  float cw = min(h * 0.86, b / AULA_N);
  float x0 = (b - cw * AULA_N) * 0.5;
  float ci = floor((x - x0) / cw);
  if (ci < 0.0 || ci >= AULA_N || y < 0.0 || y >= h) return 0.0;
  vec2 q = vec2(fract((x - x0) / cw) * 6.0, (1.0 - y / h) * 7.0);
  int px = int(floor(q.x)), py = int(floor(q.y));
  vec2 f = fract(q) - 0.5;
  int gi = AULA_TEXT[int(ci)];
  float t = 0.24; // halbe Strichstärke in Pixeln
  float d = 9.0;
  for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
    if (!glyphBit(gi, px + dx, py + dy)) continue;
    vec2 c = vec2(float(dx), float(dy)) - f; // Mitte des gesetzten Pixels relativ
    // Strich vom aktuellen Pixel zum Nachbarn, wenn beide gesetzt
    if (glyphBit(gi, px, py) && (dx != 0 || dy != 0)) {
      if (dx != 0 && dy != 0 && (glyphBit(gi, px + dx, py) || glyphBit(gi, px, py + dy))) continue; // Ecke über die Geraden
      vec2 a = -f, e = c; vec2 ab = e - a; float k = clamp(dot(-a, ab) / dot(ab, ab), 0.0, 0.5);
      d = min(d, length(a + ab * k));
    }
  }
  if (glyphBit(gi, px, py)) d = min(d, length(f) - 0.05);
  if (d > t) return 0.0;
  return 1.0 - 0.35 * smoothstep(0.1, t, d); // Kerbengrund dunkel, Rand weicher
}
// Relieffigur im Giebelfeld: fu mittig, y ab Sockel, hc verfügbare Höhe, fw Feldbreite
bool reliefFigur(float fu, float y, float hc, float fw, float r) {
  if (hc < 1.0) {
    // liegende Figur
    vec2 c = vec2(fu / (fw * 0.55), (y - 0.1) / max(hc * 0.55, 0.15));
    return length(c - vec2(0.0, 0.5)) < 0.7 || length(vec2(fu - fw * 0.38 * (r > 0.5 ? 1.0 : -1.0), y - hc * 0.62)) < hc * 0.2;
  }
  float kopf = fw * 0.15, th = hc * 0.74 - kopf;
  float t = clamp((y - 0.1) / th, 0.0, 1.0);
  float breite = fw * mix(0.36, 0.22, t) * (0.85 + 0.3 * r);      // Gewand nach unten weiter
  bool koerper = y > 0.1 && y < 0.1 + th && abs(fu + sin(t * 3.0 + r * 6.0) * 0.05) < breite;
  bool k = length(vec2(fu, y - 0.1 - th - kopf * 0.85)) < kopf;
  bool arm = r > 0.55 && abs(y - 0.1 - th * (0.62 + 0.3 * (fu / fw))) < 0.07 && fu > 0.0 && fu < fw * 0.48;
  return koerper || k || arm;
}
`;

export const WAHRZEICHEN_STIL = /* glsl */ `
    float bits = floor(vStil.r * 255.0 + 0.5), sohle = vStil.g * 63.75, oben = vStil.b * 63.75;
    bool fKlein = mod(bits, 2.0) > 0.5, fPortal = mod(floor(bits / 2.0), 2.0) > 0.5, fLanz = mod(floor(bits / 4.0), 2.0) > 0.5;
    bool fSchall = mod(floor(bits / 8.0), 2.0) > 0.5, fRecht = mod(floor(bits / 16.0), 2.0) > 0.5, fLat = mod(floor(bits / 32.0), 2.0) > 0.5;
    bool fKreuz = mod(floor(bits / 64.0), 2.0) > 0.5, fArkade = bits > 127.5;
    vec2 w = vec2(u, v);
    vec3 stein = sandstein(w, s, 1.0);
    bool russ = art == 63.0; if (russ) art = 28.0; // verrußter Rotsandstein (Jacobi-Turm, Foto jacobi.jpg: fast schwarzbraun, fleckig)
    bool frisch = art == 62.0; if (frisch) art = 53.0; // rosa Sandstein ohne Spritzwasserstreifen (Rathaustreppe)
    bool wand = art < 18.5 || art == 21.0 || art == 24.0 || art == 28.0 || art == 29.0 || art == 53.0 || art == 54.0 || art == 59.0;
    if (art == 16.0) {
      // Eckquader im Wechsel lang/kurz
      float zeile = floor(v / 0.55), q = mod(zeile, 2.0) < 0.5 ? 0.95 : 0.55;
      farbe = (u < q || u > L - q) ? sandstein(w + vec2(0.0, 0.07), s, 0.95) : bruchstein(w, s);
      farbe *= mix(0.55, 1.0, smoothstep(1.0, 7.0, v + 2.0 * rauschen(vec2(u * 0.3, 1.0)))); // unten verrußt
      if (v > 10.6 && v < 11.0) farbe = sandstein(w, s, 1.1) * (v < 10.68 ? 0.55 : 1.0); // Gurtgesims
      // Foto (johannis_weit): Sockelzone bis ~3,4 m (Höhe Portal-Bogenansatz) dunkelgrau verwittert (gemessen 0,67 der Wandhelligkeit), scharf abgesetzt durch ein schmales Sockelgesims
      if (v < 3.3) farbe = mix(farbe, vec3(dot(farbe, vec3(0.33))), 0.5) * (0.6 + 0.12 * rauschen(w * 1.3));
      else if (v < 3.55) farbe = sandstein(w, s, 0.95) * (v < 3.37 ? 0.5 : 0.92);
      rau = 0.95;
    } else if (art == 17.0 || art == 18.0) {
      farbe = stein; rau = 0.9;
      if (v < 0.85 && art == 17.0) farbe *= 0.82; // Sockel
      if (art == 18.0) farbe = mix(farbe, vec3(0.6, 0.33, 0.29), 0.22) * 1.12; // Foto: Achtecke heller, rötlicher als das Schiff
      if (art == 18.0 && (u < 0.2 || u > L - 0.2)) farbe = sandstein(w, s, 1.12); // Kantendienste
    } else if (art == 53.0) {
      // heller rosa Sandstein (Jacobi-Westfront, Foto)
      farbe = mix(stein, vec3(0.74, 0.43, 0.41), 0.8) * (1.08 + 0.08 * h21(vec2(floor(u / 0.9 + 0.5 * floor(v / 0.48)), floor(v / 0.48)) + s)); rau = 0.9; // Foto: kräftig rötlich (R:G ≈ 1:0,62), Quader leicht verschieden
      { float lz = fract(v / 0.48); if (min(lz, 1.0 - lz) < 0.03) farbe *= 0.86; } // Quaderlagen
      // Foto: unten an Pfeilern und Wand dunkel verwittert (Spritzwasser), nach oben unregelmäßig auslaufend, dazu senkrechte Laufspuren
      if (!frisch) farbe = mix(farbe * vec3(0.42, 0.36, 0.36), farbe, smoothstep(0.2, 2.6, v + 1.4 * (rauschen(vec2(u * 0.9, 3.0)) - 0.5)));
      else farbe *= mix(0.8, 1.0, smoothstep(0.0, 0.5, v)); // nur ein schmaler Sockelschmutz
      farbe *= 1.0 - 0.18 * smoothstep(0.6, 0.9, rauschen(vec2(u * 5.0, v * 0.25 + s)));
    } else if (art == 55.0) { farbe = ziegel(w, s) * vec3(2.0, 1.22, 0.78); rau = 0.65; // frisch gedeckt, hell orange (Junkernschänke, Foto)
    } else if (art == 19.0) { farbe = ziegel(w, s); rau = 0.75;
    } else if (art == 20.0) { farbe = schiefer(w, s); rau = 0.5;
    } else if (art == 21.0) { farbe = sandstein(w * vec2(0.8, 1.2), s, 1.08); rau = 0.85;
    } else if (art == 22.0) { farbe = vec3(0.16, 0.17, 0.18) * (0.85 + 0.2 * rauschen(w * 3.0)); rau = 0.45;
    } else if (art == 23.0) { farbe = vec3(0.78, 0.6, 0.26); rau = 0.3;
    } else if (art == 57.0) {
      // Glas der Wartehallen: spiegelt Himmel, unten dunkler, feine Schlieren und ein Streifen Sichtschutzpunkte in Augenhöhe
      fKlein = false; fPortal = false; fLanz = false; fSchall = false; fRecht = false; fLat = false; fKreuz = false; fArkade = false;
      farbe = mix(vec3(0.2, 0.25, 0.28), vec3(0.56, 0.64, 0.7), smoothstep(0.0, 2.6, v)) * (0.92 + 0.12 * rauschen(vec2(u * 0.7 + v * 0.4, 2.0))); rau = 0.04;
      if (abs(v - 1.45) < 0.1 && fract(u * 8.0) < 0.5) farbe = vec3(0.82, 0.84, 0.85);
    } else if (art == 58.0) {
      // Fahrplan: weißes Blatt mit Tabellenzeilen, oben gelber Kopf
      fKlein = false; fPortal = false; fLanz = false; fSchall = false; fRecht = false; fLat = false; fKreuz = false; fArkade = false;
      farbe = vec3(0.93, 0.93, 0.9); rau = 0.3;
      float zr = fract(v * 14.0), sp2 = fract(u * 3.2);
      if (zr < 0.35 && sp2 > 0.08 && sp2 < 0.9 && h21(vec2(floor(u * 3.2), floor(v * 14.0))) > 0.15) farbe = vec3(0.25, 0.26, 0.28);
      if (fract(v * 0.999) > 0.0 && v > 1.82 && v < 2.3) farbe = vec3(0.95, 0.75, 0.1);
    } else if (art == 60.0) {
      // Schaukasten der Gemeinde (Foto johannis_weit.jpg): Plakate und Zettel nebeneinander auf hellem Grund, hinter Glas
      fKlein = false; fPortal = false; fLanz = false; fSchall = false; fRecht = false; fLat = false; fKreuz = false; fArkade = false;
      farbe = vec3(0.78, 0.76, 0.7); rau = 0.15;
      float feld = floor(u / 0.42), fu = fract(u / 0.42);
      float hz = h21(vec2(feld, 3.0 + s * 9.0)), oben2 = 1.05 + 0.25 * hz + 0.45, unten2 = 1.05 + 0.08 * h21(vec2(feld, 7.0));
      if (fu > 0.08 && fu < 0.92 && v > unten2 && v < oben2) {
        vec3 pl = hz < 0.3 ? vec3(0.92, 0.9, 0.86) : hz < 0.55 ? vec3(0.35, 0.45, 0.62) : hz < 0.8 ? vec3(0.85, 0.82, 0.55) : vec3(0.62, 0.32, 0.3);
        farbe = pl;
        if (fract(v * 18.0) < 0.3 && fu > 0.2 && fu < 0.8 && v < oben2 - 0.12) farbe = mix(pl, vec3(0.15), 0.7); // Zeilen
        if (v > oben2 - 0.1) farbe = mix(pl, vec3(0.1), 0.5); // Titel
      }
    } else if (art == 59.0) {
      // heller grau-beiger Sandstein (Johannis-Nordvorhalle, Foto johannis_v7: 159/152/139), Quaderlagen
      farbe = vec3(0.6, 0.56, 0.5) * (0.9 + 0.12 * h21(vec2(floor(u / 0.7 + 0.5 * floor(v / 0.4)), floor(v / 0.4)) + s) + 0.06 * rauschen(w * 9.0)); rau = 0.9;
      { float lz = fract(v / 0.4); if (min(lz, 1.0 - lz) < 0.025) farbe *= 0.84; }
      if (v < 0.6) farbe *= 0.8; // Spritzwasser am Sockel
    } else if (art == 56.0) {
      // Brunnenstein (Gänseliesel, Foto): hellgrauer, poröser Kalktuff mit feinen Lagerfugen
      farbe = vec3(0.5, 0.48, 0.44) * (0.78 + 0.22 * rauschen(w * 2.3 + s) + 0.12 * rauschen(w * 23.0) - 0.1 * step(0.8, rauschen(w * 41.0))); rau = 0.95; // Poren
      { float lz = fract(v / 0.42); if (min(lz, 1.0 - lz) < 0.02) farbe *= 0.85; }
    } else if (art == 24.0) {
      // Kalkbruchstein (Rathaus, Brunnen): hell grau-gelblich, Ecken und Sockel in rotem Sandstein
      float zeile = floor(v / 0.55), q = mod(zeile, 2.0) < 0.5 ? 0.8 : 0.45;
      farbe = mix(bruchstein(w * 1.25, s) * vec3(1.3, 1.08, 0.92), vec3(0.64, 0.52, 0.42), 0.5) * vec3(1.4, 1.3, 1.12); // Farbmessung Foto rathaus_gaenseliesel: Wand (157,142,118) statt (113,111,106)
      if (L > 3.0 && (u < q || u > L - q)) farbe = sandstein(w, s, 1.0);
      if (v < 1.1 && L > 3.0) farbe = sandstein(w, s, 0.9) * (v > 1.0 ? 1.25 : 1.0);
      rau = 0.92;
    } else if (art == 25.0) {
      float welle = rauschen(w * 3.0 + vec2(0.0, s * 9.0)) * 0.6 + rauschen(w * 9.0) * 0.4;
      farbe = mix(vec3(0.07, 0.17, 0.19), vec3(0.2, 0.36, 0.38), welle); rau = 0.05;
    } else if (art == 26.0) {
      farbe = mix(vec3(0.12, 0.16, 0.14), vec3(0.27, 0.34, 0.29), rauschen(w * 14.0)) * (0.85 + 0.3 * rauschen(w * 40.0)); rau = 0.45;
    } else if (art == 28.0) {
      // dunkler, verwitterter Rotsandstein (Jacobiturm): Quader, schwarze Krusten in Flecken
      // Foto: gleichmäßig dunkel rotbraun, Krusten nur fein und in senkrechten Laufspuren, keine großen Flecken
      float kruste = smoothstep(0.55, 0.85, rauschen(vec2(w.x * 3.0, w.y * 0.35) + s * 3.0) * 0.6 + rauschen(w * 2.3) * 0.4);
      farbe = sandstein(w, s, 0.7) * mix(1.0, 0.68, kruste) * vec3(1.02, 0.9, 0.9);
      if (L > 3.0 && (u < 0.3 || u > L - 0.3)) farbe *= 1.12;
      rau = 0.95;
    } else if (art == 29.0) {
      // weißer Kalkputz mit Sandstein-Kanten und Sockel (Kirchenschiff)
      farbe = vec3(0.86, 0.83, 0.78) * (0.93 + 0.09 * rauschen(w * 1.7) + 0.03 * rauschen(w * 13.0));
      farbe *= 1.0 - 0.12 * smoothstep(2.5, 0.0, v); // Spritzwasser unten
      if (L > 2.5 && (u < 0.42 || u > L - 0.42)) farbe = sandstein(w, s, 0.95);
      if (v < 0.95) farbe = sandstein(w, s, 0.85) * (v > 0.82 ? 1.2 : 1.0);
      rau = 0.9;
    } else if (art == 30.0) {
      // Kupfer mit Patina, Stehfalze
      float falz = step(fract(u / 0.55), 0.06);
      farbe = mix(vec3(0.27, 0.48, 0.42), vec3(0.4, 0.62, 0.55), rauschen(w * 2.0)) * (1.0 - 0.25 * falz);
      farbe = mix(farbe, vec3(0.2, 0.22, 0.2), 0.3 * smoothstep(0.5, 0.9, rauschen(w * 0.8 + 5.0)));
      rau = 0.55;
    } else if (art == 31.0) {
      // Fachwerk (Junkernschänke): ochsenblutrote Balken, weiße Gefache, Sprossenfenster, Zierbänder
      vec3 holz = vec3(0.4, 0.1, 0.08) * (0.82 + 0.3 * rauschen(vec2(u * 0.5, v * 8.0)));
      vec3 gefach = vec3(0.91, 0.89, 0.84) * (0.94 + 0.06 * rauschen(w * 3.0));
      float eg = sohle, sh = 3.2;
      // Foto Barfüßerstraße: bunt gefasster Schmuck nur am Eckbau (dem Portal gegenüberliegendes Ende), sonst schlichtes Fachwerk
      bool deko = fPortal ? (oben > L * 0.5 ? u < 7.5 : u > L - 7.5) : fArkade ? abs(u - oben) < 3.4 : false;
      float st = v < eg ? 0.0 : 1.0 + floor((v - eg) / sh);
      float sv = v < eg ? v : mod(v - eg, sh), hS = v < eg ? eg : sh;
      float nF = max(1.0, floor(L / 1.2 + 0.5));
      float na = max(1.0, floor(L / (L > 12.0 ? 6.8 : 3.8) + 0.5));
      if (fArkade) nF = na * 3.0;
      float fw = L / nF, fi = floor(u / fw), fu = u - fi * fw;
      float pf = 0.12;
      bool staender = fu < pf || fu > fw - pf;
      bool schwelle = sv < 0.28 || sv > hS - 0.2;
      float hz = h21(vec2(fi, st + s * 11.0));
      // Foto: Fenster paarweise (zwei Felder), dazwischen zwei geschlossene Felder; ruhige Fußstreben statt Zickzack
      float m4 = mod(fi, 4.0);
      bool fenster = (abs(m4 - 1.0) < 0.5 || abs(m4 - 2.0) < 0.5) && !(st < 0.5 && hz < 0.25);
      float f0 = st < 0.5 ? 0.75 : 0.95, f1 = hS - 0.42;
      farbe = gefach; rau = 0.85;
      bool riegel = abs(sv - (f0 - 0.05)) < 0.07 || abs(sv - (f1 + 0.05)) < 0.07;
      if (!fenster) {
        // Fußstrebe vom Ständerfuß schräg hoch zum Brüstungsriegel, von der Fenstergruppe weg geneigt
        float t = clamp((sv - 0.28) / max(f0 - 0.33, 0.2), 0.0, 1.0);
        float dx = (m4 < 0.5 ? (1.0 - t) : t) * (fw - 2.0 * pf) + pf;
        if (sv > 0.28 && sv < f0 - 0.1 && abs(fu - dx) < 0.075 * (1.0 + fw / max(f0, 0.5))) farbe = holz;
        if (riegel) farbe = holz;
        // schlichte Felder: eine Schräge vom Fuß zum Kopf (Foto: lange Streben zwischen den Fenstergruppen)
        if (!deko && st > 0.5 && sv > f0 && sv < f1) {
          float t = (sv - f0) / (f1 - f0), dx = pf + (m4 < 0.5 ? t : 1.0 - t) * (fw - 2.0 * pf);
          if (abs(fu - dx) < 0.08 * (1.0 + fw / max(f1 - f0, 0.5))) farbe = holz;
        }
        // 1. OG: geschnitzte, bunt gefasste Heiligenfigur in einer Nische zwischen den Fenstergruppen (Foto)
        if (deko && st > 0.5 && st < 1.5 && sv > f0 && sv < f1 + 0.1) {
          float nb = fw - 2.0 * pf - 0.08, nx = fu - fw * 0.5, ny = sv - f0 - 0.08, nh = f1 - f0 - 0.1;
          if (abs(nx) < nb * 0.5 && ny > 0.0 && ny < nh) {
            farbe = holz * 0.75;
            float fr = h21(vec2(fi, st + 7.0));
            vec3 gewand = fr < 0.33 ? vec3(0.12, 0.42, 0.44) : fr < 0.66 ? vec3(0.72, 0.16, 0.12) : vec3(0.2, 0.28, 0.55);
            if (ny < 0.16) farbe = vec3(0.8, 0.62, 0.2);                    // Sockel vergoldet
            else if (reliefFigur(nx, ny - 0.16, nh - 0.3, nb, fr)) farbe = ny > nh * 0.78 ? vec3(0.86, 0.68, 0.55) : gewand;
            if (ny > nh - 0.18) farbe = vec3(0.8, 0.62, 0.2) * (abs(nx) < nb * 0.35 ? 1.0 : 0.7); // Baldachin
          }
        }
      } else {
        float qx = fu - pf - 0.06, qw = fw - 2.0 * (pf + 0.06), qy = sv - f0, qh = f1 - f0;
        if (qy > 0.0 && qy < qh && qx > 0.0 && qx < qw) {
          bool rahmen = qx < 0.07 || qx > qw - 0.07 || qy < 0.07 || qy > qh - 0.07 || abs(qx - qw * 0.5) < 0.035 || abs(qy - qh * 0.64) < 0.035;
          bool sprosse = abs(fract(qx / (qw * 0.25)) - 0.5) > 0.465 || abs(fract(qy / (qh * 0.18)) - 0.5) > 0.465;
          if (rahmen) farbe = vec3(0.5, 0.13, 0.1);
          else if (sprosse) farbe = vec3(0.86, 0.85, 0.82);
          else { farbe = mix(vec3(0.05, 0.06, 0.07), vec3(0.2, 0.24, 0.28), qy / qh); rau = 0.1; leuchten = vec3(1.0, 0.72, 0.42) * uNacht * 0.45 * step(0.5, hz); }
        } else if (riegel) farbe = holz;
      }
      // Brüstung im ersten Obergeschoss: geschnitzte Fächerrosetten (Halbkreis mit Strahlen), bunt gefasst
      // sonst Brüstung mit weißen, auf der Spitze stehenden Dreiecken zwischen roten Streben (Foto)
      if (!deko && st > 0.5 && sv > 0.28 && sv < f0 - 0.08) {
        float t = (sv - 0.28) / max(f0 - 0.36, 0.2);
        if (abs(abs(fu - fw * 0.5) - t * (fw * 0.5 - pf)) < 0.07) farbe = holz;
      }
      if (deko && st > 0.5 && st < 1.5 && sv > 0.28 && sv < f0 - 0.12) {
        vec2 c = vec2(fu - fw * 0.5, sv - 0.3);
        float rr = length(c), R = min(fw * 0.5 - pf - 0.04, f0 - 0.45);
        float a = atan(c.x, c.y), strahl = fract((a + 1.5708) / 0.2618);
        float farbW = h21(vec2(fi, 3.0));
        vec3 bunt = farbW < 0.33 ? vec3(0.1, 0.4, 0.42) : farbW < 0.66 ? vec3(0.78, 0.6, 0.2) : vec3(0.2, 0.3, 0.55);
        if (rr < R && c.y > 0.0) farbe = (strahl < 0.5 ? holz * 1.2 : bunt) * (rr < R * 0.25 ? 1.25 : 1.0);
        if (abs(rr - R) < 0.04 && c.y > 0.0) farbe = vec3(0.8, 0.62, 0.2);
      }
      if (staender || schwelle) farbe = holz;
      // Zierband unter der zweiten Auskragung: türkis mit goldenem Zickzack; bunte Medaillons am ersten Stockwerksbalken
      if (deko && st > 0.5 && st < 1.5 && sv > hS - 0.55 && sv < hS - 0.2) {
        farbe = vec3(0.1, 0.42, 0.42) * (0.9 + 0.2 * rauschen(w * 8.0));
        float zz = abs(fract(u / 0.4) - 0.5) * 0.3 + hS - 0.46;
        if (abs(sv - zz) < 0.035) farbe = vec3(0.8, 0.62, 0.2);
      }
      if (deko && st > 0.5 && st < 1.5 && sv < 0.28) {
        vec2 c = vec2(fu - (staender ? (fu < pf ? 0.0 : fw) : fw * 0.5), sv - 0.14);
        float r = length(c);
        float farbW = h21(vec2(fi, 3.0));
        if (r < 0.12) farbe = farbW < 0.33 ? vec3(0.1, 0.4, 0.42) : farbW < 0.66 ? vec3(0.78, 0.6, 0.2) : vec3(0.2, 0.3, 0.55);
        if (r < 0.05) farbe = vec3(0.85, 0.75, 0.6);
      }
      // Erdgeschoss mit Bögen: rundbogige Tür-/Fensteröffnungen an den Bogenmitten
      // Steinportal mit Oberlicht (Foto Barfüßerstraße): Rundbogen aus Sandstein, Fächer-Oberlicht, graugrüne Flügeltür; Mitte bei u = oben
      if (fPortal && st < 0.5) {
        vec2 p = vec2(u - oben, v);
        float bw = 0.85, kz = 2.25;
        float d = p.y < kz ? max(abs(p.x) - bw, -p.y) : length(p - vec2(0.0, kz)) - bw;
        if (d < 0.0) {
          if (p.y > kz - 0.05) {
            // Oberlicht: Fächer mit Speichen
            float a = atan(p.x, p.y - kz), sp = fract((a + 1.5708) / 0.3927);
            float rr = length(p - vec2(0.0, kz));
            farbe = (min(sp, 1.0 - sp) < 0.07 || abs(rr - bw * 0.45) < 0.04 || p.y < kz + 0.04) ? vec3(0.32, 0.4, 0.38) : mix(vec3(0.05, 0.06, 0.07), vec3(0.18, 0.21, 0.24), rr / bw);
            rau = 0.15;
          } else {
            float lf = fract((p.x + bw) / bw), kk = fract(p.y / (kz * 0.33));
            bool kass = min(lf, 1.0 - lf) < 0.1 || min(kk, 1.0 - kk) < 0.08;
            farbe = vec3(0.34, 0.42, 0.39) * (kass ? 0.75 : 1.0) * (0.92 + 0.1 * rauschen(p * 6.0)); rau = 0.5;
            if (abs(p.x) < 0.025) farbe = vec3(0.08);
          }
        } else if (d < 0.32) {
          // Gewände und Bogensteine mit Schlussstein
          float a = atan(p.x, p.y - kz), keil = fract(a / 0.3);
          farbe = sandstein(w * 1.3, s, 1.18) * (d < 0.06 ? 0.7 : 1.0);
          if (p.y > kz && min(keil, 1.0 - keil) < 0.05) farbe *= 0.75;
          if (p.y > kz + bw && abs(p.x) < 0.16) farbe = sandstein(w, s, 1.3);
          rau = 0.9;
        }
      }
      fPortal = false;
      if (fArkade && st < 0.5) {
        float sp = L / na, iu = floor(u / sp);
        vec2 p = vec2(u - (iu + 0.5) * sp, v);
        float bw = 0.92, kz = 2.6 - bw;
        float d = p.y < kz ? max(abs(p.x) - bw, -p.y) : length(p - vec2(0.0, kz)) - bw;
        if (d < 0.0) { farbe = mix(vec3(0.05, 0.05, 0.06), vec3(0.16, 0.15, 0.14), p.y / 2.6); if (abs(p.x) < 0.04 || abs(p.y - 1.9) < 0.04) farbe = vec3(0.32, 0.2, 0.12); rau = 0.2; }
        else if (d < 0.22) farbe = sandstein(w, s, 1.15) * (d < 0.03 ? 0.6 : 1.0);
      }
    } else if (art == 32.0) {
      farbe = vec3(0.4, 0.1, 0.08) * (0.8 + 0.3 * rauschen(vec2(u * 0.5, v * 8.0))); rau = 0.8;
    } else if (art == 33.0) {
      // Klassizismus (Aula): heller Sandsteinputz, Rustika im Erdgeschoss, roter Sockel und Gurt,
      // Sprossenfenster in Achsen von etwa 3,4 m. Bits: 1 Attikafenster, 2 Portal, 8 Pilaster+Gebälk, 16 Fenster
      vec3 creme = vec3(0.95, 0.86, 0.66) * (0.95 + 0.06 * rauschen(w * 2.1 + s * 5.0) + 0.03 * rauschen(w * 17.0));
      vec3 rotS = sandstein(w, s, 1.08) * vec3(1.08, 0.94, 0.94);
      vec3 hell = vec3(0.92, 0.86, 0.73);
      bool att = fKlein, tuer = fPortal, pil = fSchall, fen = fRecht;
      fKlein = false; fPortal = false; fSchall = false; fRecht = false; fLanz = false; fKreuz = false; fArkade = false; fLat = false;
      float gurt = sohle, traufe = oben;
      float n = max(1.0, floor(L / 3.4 + 0.5)), sp = L / n, iu = floor(u / sp), cu = u - (iu + 0.5) * sp;
      farbe = creme; rau = 0.85;
      if (v < gurt) {
        // Rustika: Lagen 0,52 m, Stoßfugen versetzt, Fugen vertieft
        float zl = floor(v / 0.52), fy = fract(v / 0.52);
        float xu = u / 1.3 + 0.5 * mod(zl, 2.0), fx = fract(xu);
        float fuge = max(1.0 - smoothstep(0.0, 0.045, min(fy, 1.0 - fy) * 0.52), 1.0 - smoothstep(0.0, 0.02, min(fx, 1.0 - fx) * 1.3));
        farbe = creme * (0.96 + 0.07 * h21(vec2(floor(xu), zl) + s)) * (1.0 - 0.07 * smoothstep(0.75, 1.0, 1.0 - fy));
        farbe = mix(farbe, creme * 0.62, fuge * 0.7);
      } else {
        float zl = floor((v - gurt) / 0.62), fy = fract((v - gurt) / 0.62), fx = fract(u / 1.55 + 0.5 * mod(zl, 2.0));
        if (min(fy, 1.0 - fy) * 0.62 < 0.012 || min(fx, 1.0 - fx) * 1.55 < 0.01) farbe *= 0.9;
      }
      farbe *= mix(0.84, 1.0, smoothstep(0.0, 2.5, v)); // Spritzwasser
      if (v < 0.93) { float fx = fract(u / 1.1 + 0.3); farbe = rotS * ((v > 0.82 || min(fx, 1.0 - fx) < 0.02) ? 0.78 : 1.0); }
      if (v > gurt && v < gurt + 0.68) farbe = rotS * (v > gurt + 0.56 ? 1.18 : v < gurt + 0.09 ? 0.66 : 1.0);
      // Traufgesims mit Zahnschnitt
      if (v > traufe - 0.62 && traufe > gurt + 1.0) {
        farbe = hell * (v > traufe - 0.16 ? 1.08 : v > traufe - 0.34 ? 0.9 : 0.98);
        if (v > traufe - 0.34 && v < traufe - 0.18 && fract(u / 0.22) < 0.5) farbe = hell * 0.68;
        if (v < traufe - 0.56) farbe = hell * 0.7;
      }
      float g0 = traufe - 2.1; // Unterkante Gebälk (nur mit Pilastern)
      if (pil && v > g0 && v < traufe - 0.62) {
        farbe = hell * 0.98;
        if (v < g0 + 0.1 || abs(v - (g0 + 0.58)) < 0.035) farbe = hell * 0.78;
        // Inschrift im Fries
        float iy = v - (g0 + 0.82);
        if (iy > 0.0 && iy < 0.3 && L > 8.0) { float ins = inschrift(u - 0.6, iy, L - 1.2, 0.3); if (ins > 0.0) farbe = mix(hell, vec3(0.3, 0.28, 0.24), ins); }
      }
      // Fenster: Erdgeschoss, Hauptgeschoss, Attika
      bool tuerAchse = tuer && abs(iu - floor(n * 0.5)) < 0.5;
      if (fen && L > 2.4) {
        vec4 f1 = vec4(0.0);
        if (v < gurt && !tuerAchse) f1 = klassFenster(vec2(cu, v - 2.05), 1.28, gurt - 3.55, 3.0, vec2(iu, 1.0 + s * 9.0));
        else if (v > gurt + 0.68 && v < gurt + 4.4) f1 = klassFenster(vec2(cu, v - gurt - 1.25), 1.36, 2.8, 3.0, vec2(iu, 2.0 + s * 9.0));
        else if (att && v > gurt + 5.6 && v < traufe - 2.1) { float ah = clamp(traufe - 2.3 - (gurt + 5.95), 1.0, 1.75); f1 = klassFenster(vec2(cu, v - (traufe - 2.3 - ah)), 1.5, ah, 2.0, vec2(iu, 3.0 + s * 9.0)); } // Foto: Attikafenster breiter, bündig unter dem Gebälk
        if (f1.w > 0.5) { farbe = f1.rgb; rau = f1.w > 1.5 ? 0.08 : 0.6; if (f1.w > 1.5) leuchten = vec3(1.0, 0.75, 0.45) * uNacht * 0.4 * step(0.8, h21(vec2(iu, v * 0.2 + s * 31.0))); }
        // Verdachung über den Hauptgeschossfenstern, durchgehendes Band im Mittelbau
        // Foto Mittelbau: Fensterverdachung je Achse (Geometrie), darüber ein vertieftes Brüstungsfeld und das Sohlbankgesims der Attika
        if (pil && v > gurt + 4.3 && v < gurt + 4.65) farbe = hell * (v < gurt + 4.38 ? 0.7 : 1.04);
        if (pil && v > gurt + 4.82 && v < gurt + 5.56 && abs(cu) < sp * 0.5 - 0.62) {
          float ru = sp * 0.5 - 0.62 - abs(cu), rv = min(v - gurt - 4.82, gurt + 5.56 - v);
          bool schatten = (rv < 0.05 && v > gurt + 5.2) || (ru < 0.05 && cu < 0.0); // Licht von rechts oben
          farbe = hell * (min(ru, rv) < 0.05 ? (schatten ? 0.72 : 1.06) : 0.9);
        }
        if (pil && v > gurt + 5.58 && v < gurt + 5.74) farbe = hell * (v < gurt + 5.62 ? 0.7 : 1.03);
        else if (!pil && abs(cu) < 0.95 && v > gurt + 4.3 && v < gurt + 4.58) farbe = hell * (v < gurt + 4.37 ? 0.7 : 1.04);
        if (pil && v > gurt + 0.68 && v < gurt + 1.0) farbe = hell * (v > gurt + 0.92 ? 1.06 : 0.86); // Brüstungsgesims
      }
      // Pilaster mit Kanneluren, Basis und Kapitell
      if (pil && v > gurt + 0.68 && v < g0) {
        float pb = 0.8, bi = floor(u / sp + 0.5), pu = u - bi * sp;
        bool am = bi < 0.5 ? u < pb : bi > n - 0.5 ? u > L - pb : abs(pu) < pb * 0.5;
        if (am) {
          float lu = bi < 0.5 ? u : bi > n - 0.5 ? u - (L - pb) : pu + pb * 0.5;
          float fl = fract(lu / (pb / 7.0));
          farbe = hell * (1.0 - 0.18 * smoothstep(0.25, 0.0, min(fl, 1.0 - fl))) * (lu < 0.06 ? 0.75 : 1.02);
          if (v > g0 - 0.5) farbe = hell * (abs(v - (g0 - 0.28)) < 0.06 ? 0.68 : v > g0 - 0.12 ? 1.1 : 1.0);
          if (v < gurt + 1.15) farbe = hell * (abs(v - gurt - 0.95) < 0.05 ? 0.72 : 1.04);
        }
      }
      // Portal: grüne Flügeltür mit Kassetten, Steinrahmen und Verdachung
      if (tuerAchse && v < gurt) {
        vec2 p = vec2(cu, v - 1.25);
        float tb = 1.85, th = 3.3;
        if (abs(p.x) < tb * 0.5 + 0.36 && p.y > -0.2 && p.y < th + 0.36) {
          farbe = hell * ((p.x > tb * 0.5 || p.y > th) ? 0.86 : 1.0); rau = 0.6;
          if (abs(abs(p.x) - tb * 0.5 - 0.36) < 0.04) farbe *= 0.75;
        }
        if (abs(p.x) < tb * 0.5 + 0.62 && p.y > th + 0.36 && p.y < th + 0.78) farbe = hell * (p.y < th + 0.46 ? 0.66 : p.y > th + 0.68 ? 1.1 : 0.96);
        if (abs(p.x) < tb * 0.5 && p.y > 0.0 && p.y < th) {
          float fx = abs(p.x), lf = fract((p.x + tb * 0.5) / (tb * 0.5));
          vec2 kk = vec2(lf, fract(p.y / (th * 0.25)));
          bool kass = min(kk.x, 1.0 - kk.x) < 0.1 || min(kk.y, 1.0 - kk.y) < 0.09;
          farbe = vec3(0.14, 0.24, 0.24) * (kass ? 0.72 : 1.0) * (0.92 + 0.12 * rauschen(p * 6.0)); rau = 0.45;
          vec2 ro = vec2((lf - 0.5) * tb * 0.5, fract(p.y / (th * 0.25)) * th * 0.25 - th * 0.125);
          if (length(ro) < 0.1) farbe = vec3(0.28, 0.36, 0.34);
          if (fx < 0.02) farbe = vec3(0.04);
        }
      }
    } else if (art == 54.0) {
      // Empfangsgebäude Bahnhof (Rundbogenstil, Foto): ockerfarbene Sandsteinquader, Lisenen, Rundbogenfenster,
      // Gurtgesims über dem Erdgeschoss, Rundbogenfries unter der Traufe. sohle = Sohlbank Obergeschoss, oben = Traufe.
      // Bits: 2 Türen im Erdgeschoss, 8 Halle (Gurt bei sohle-0,9, große Fenster mit Pfosten), 16 Fenster
      bool tuer = fPortal, halle = fSchall, fen = fRecht;
      fKlein = false; fPortal = false; fSchall = false; fRecht = false; fLanz = false; fKreuz = false; fArkade = false; fLat = false;
      float traufe = oben, gurt = 4.2;
      vec3 ocker = vec3(0.71, 0.6, 0.43);
      float zl = floor(v / 0.44), fy = fract(v / 0.44);
      float xu = u / (0.95 + 0.35 * h21(vec2(zl, 3.0))) + 0.5 * mod(zl, 2.0), fx = fract(xu);
      vec2 sid = vec2(floor(xu), zl);
      farbe = ocker * (0.9 + 0.14 * h21(sid + s)) * (0.9 + 0.14 * rauschen(w * 0.6 + s * 4.0)) * (0.95 + 0.08 * rauschen(w * 9.0));
      if (min(fy, 1.0 - fy) * 0.44 < 0.012 || min(fx, 1.0 - fx) < 0.012) farbe = mix(farbe, vec3(0.78, 0.74, 0.64), 0.55);
      rau = 0.88;
      float n = max(1.0, floor(L / 3.7 + 0.5)), sp = L / n, iu = floor(u / sp), cu = u - (iu + 0.5) * sp;
      // Sockel
      if (v < 0.85) farbe = ocker * 0.72 * (v > 0.75 ? 1.15 : 1.0);
      // Lisenen an den Ecken und jeder zweiten Achsgrenze
      float bi = floor(u / sp + 0.5), pu = u - bi * sp;
      bool lis = (u < 0.55 || u > L - 0.55 || (mod(bi, 2.0) < 0.5 && abs(pu) < 0.3 && bi > 0.5 && bi < n - 0.5)) && L > 1.4;
      if (lis && v > 0.85) farbe = ocker * (1.06 + 0.05 * h21(vec2(zl, bi))) * ((pu > 0.24 || u > L - 0.06) ? 0.72 : 1.0);
      // Gurtgesims(e)
      float gz = halle ? sohle - 0.9 : gurt;
      if (abs(v - gz - 0.15) < 0.15) farbe = ocker * (v > gz + 0.24 ? 1.12 : v < gz + 0.05 ? 0.62 : 1.0);
      if (halle && abs(v - gurt - 0.12) < 0.12 && traufe > 9.0) farbe = ocker * (v < gurt + 0.04 ? 0.66 : 1.05);
      // Rundbogenfries und Traufgesims
      float fr0 = traufe - 1.05;
      if (v > fr0 && v < traufe - 0.5 && traufe > 3.0) {
        float bw = 0.56, bf = fract(u / bw) * bw - bw * 0.5, yy = v - fr0 - 0.12;
        float rr = length(vec2(bf, max(yy, 0.0)));
        farbe = ocker * 1.03;
        if (yy > 0.0 && rr < 0.2) farbe = ocker * 0.6;            // Schatten im Bögelchen
        else if (yy > -0.02 && abs(rr - 0.225) < 0.03) farbe = ocker * 1.15;
        if (yy < 0.0 && abs(bf) > 0.2) farbe = ocker * 0.85;      // Konsölchen
      }
      if (v > traufe - 0.5 && v < traufe + 0.02) farbe = ocker * (v > traufe - 0.14 ? 1.12 : v < traufe - 0.42 ? 0.58 : v < traufe - 0.3 ? 0.85 : 1.0);
      // Fenster: Erdgeschoss, Obergeschoss (Halle: große Bogenfenster mit Pfosten und Kämpfer)
      if (fen && L > 2.2 && !(lis && v > 0.85)) {
        float b = 0.0, f0 = 0.0, f1 = 0.0; float reihe = 0.0;
        if (v < gurt - 0.2) { b = tuer ? 1.9 : 1.3; f0 = tuer ? 0.05 : 1.05; f1 = gurt - 0.55; reihe = 1.0; }
        else if (halle && v > sohle - 0.6) { b = min(sp - 1.1, 2.3); f0 = sohle; f1 = traufe - 1.45; reihe = 3.0; }
        else if (!halle && v > gurt + 0.3 && v < traufe - 1.05) { b = 1.2; f0 = sohle; f1 = traufe - 1.35; reihe = 2.0; }
        if (b > 0.0 && f1 - f0 > b * 0.6) {
          vec2 p = vec2(cu, v - f0);
          float r = b * 0.5, kz = (f1 - f0) - r;
          float d = p.y < kz ? max(abs(p.x) - r, -p.y) : length(p - vec2(0.0, kz)) - r;
          vec2 fid = vec2(iu, reihe + s * 7.0);
          if (d < 0.0) {
            vec3 glas = mix(vec3(0.05, 0.06, 0.07), vec3(0.2, 0.24, 0.28), smoothstep(0.0, f1 - f0, p.y)) + 0.05 * h21(fid);
            bool rahmen = abs(abs(p.x) - r) < 0.07 || p.y < 0.07 || abs(p.x) < 0.04 || abs(p.y - kz) < 0.045;
            if (reihe > 2.5) rahmen = rahmen || abs(abs(p.x) - r / 3.0) < 0.05 || abs(fract(p.y / 0.9) - 0.5) > 0.47;
            else rahmen = rahmen || (p.y < kz && abs(fract(p.y / (kz / 3.0)) - 0.5) > 0.475);
            if (tuer && reihe < 1.5) {
              farbe = vec3(0.24, 0.15, 0.09) * (0.9 + 0.15 * rauschen(p * 5.0));
              if (p.y > kz - 0.1 || (abs(p.x) > 0.12 && abs(p.x) < r - 0.14 && p.y > 1.3 && p.y < kz - 0.25)) farbe = glas;
              if (abs(p.x) < 0.03) farbe = vec3(0.1, 0.07, 0.05);
              rau = 0.5;
            } else if (rahmen) { farbe = vec3(0.86, 0.85, 0.8); rau = 0.5; }
            else { farbe = glas; rau = 0.08; leuchten = vec3(1.0, 0.76, 0.45) * uNacht * 0.4 * step(0.55, h21(fid + 3.0)); }
          } else if (d < 0.24 && p.y > kz) {
            // Bogensteine mit Fugen, Schlussstein
            float a = atan(p.x, p.y - kz), keil = fract(a / 0.26);
            farbe = ocker * 1.1 * (min(keil, 1.0 - keil) < 0.06 ? 0.75 : 1.0);
            if (abs(p.x) < 0.14) farbe = ocker * 1.2;
          } else if (d < 0.2 && p.y > 0.0) {
            farbe = ocker * 1.06 * (p.x > 0.0 ? 0.8 : 1.0);
          } else if (p.y < 0.0 && p.y > -0.2 && abs(p.x) < r + 0.24 && !tuer) {
            farbe = ocker * (p.y < -0.15 ? 0.6 : 1.12); // Sohlbank
          }
        }
      }
    } else if (art == 34.0) {
      // Giebelfeld mit Relieffiguren (angedeutet): Mitte stehend, zu den Ecken liegend
      float hgt = oben - sohle, y = v - sohle;
      farbe = vec3(0.84, 0.8, 0.7) * (0.94 + 0.06 * rauschen(w * 3.0)); rau = 0.85;
      // Foto: dicht gedrängte Gruppen, in der Mitte eine große thronende Figur, zu den Ecken liegende Gestalten.
      // Zwei Lagen: hintere Reihe versetzt und dunkler, vordere hell mit Schlagschatten
      float hm = 0.0; // 0 Grund, 1 hinten, 2 vorn
      for (int lage = 0; lage < 2; lage++) {
        float nf = lage == 0 ? 13.0 : 15.0, fw = L / nf, ver = lage == 0 ? 0.5 : 0.0;
        float fi = floor(u / fw - ver), fu = u - (fi + 0.5 + ver) * fw;
        float mitteF = (fi + 0.5 + ver) * fw;
        float hc = hgt * (1.0 - abs(mitteF - L * 0.5) / (L * 0.5)) - 0.25;
        float r = h21(vec2(fi + float(lage) * 31.0, 4.0 + s));
        float fwe = fw * 1.25; // Figuren breiter als ihr Feld: berühren sich
        if (lage == 1 && abs(mitteF - L * 0.5) < fw * 0.6) continue; // Mitte frei für die Hauptfigur
        if (reliefFigur(fu, y, hc * (lage == 0 ? 0.92 : 0.8), fwe, r)) hm = max(hm, float(lage) + 1.0);
        else if (lage == 1 && hm < 2.0 && reliefFigur(fu - 0.08, y + 0.08, hc * 0.8, fwe, r)) hm = max(hm, 0.5);
      }
      // Hauptfigur: thronend, mit Flügeln/Mantel, größer
      vec2 q = vec2(u - L * 0.5, y);
      float hh = hgt - 0.35;
      bool thron = abs(q.x) < 0.5 && q.y > 0.1 && q.y < hh * 0.36 && !(abs(q.x) < 0.3 && q.y < hh * 0.3 && q.y > hh * 0.1);
      bool leib = abs(q.x) < mix(0.55, 0.3, clamp(q.y / hh, 0.0, 1.0)) && q.y > hh * 0.3 && q.y < hh * 0.84;
      bool kopfH = length(vec2(q.x, q.y - hh * 0.9)) < 0.21;
      float fy = (q.y / hh - 0.5) / 0.48;
      bool fluegel = fy > 0.0 && fy < 1.0 && abs(q.x) > 0.28 && abs(q.x) < 0.28 + 0.7 * sqrt(fy) * (1.0 - fy * 0.6) && fract(fy * 5.0 + abs(q.x)) > 0.12;
      if (thron || leib || kopfH) hm = 3.0; else if (fluegel && hm < 2.0) hm = 2.0;
      if (hm >= 2.0) farbe = vec3(0.97, 0.93, 0.85) * (0.96 + 0.05 * rauschen(w * 9.0)) * (hm > 2.5 ? 1.03 : 1.0);
      else if (hm >= 1.0) farbe = vec3(0.88, 0.83, 0.73) * (0.9 + 0.1 * rauschen(w * 7.0));
      else if (hm > 0.0) farbe *= 0.6; // Schlagschatten
      else farbe *= 0.9; // Grund etwas tiefer
      if (y < 0.12) farbe = vec3(0.9, 0.85, 0.74);
    } else if (art == 35.0) {
      // heller Werkstein (Gesimse, Stufen, Akroterien)
      farbe = vec3(0.97, 0.89, 0.74) * (0.93 + 0.08 * rauschen(w * 2.0) + 0.03 * rauschen(w * 15.0)); rau = 0.8;
    } else if (art == 37.0) {
      // kannelierter Pilasterschaft
      float fl = fract(u / (max(L, 0.3) / 7.0));
      farbe = vec3(0.92, 0.86, 0.73) * (1.0 - 0.22 * smoothstep(0.3, 0.0, min(fl, 1.0 - fl))) * (0.95 + 0.05 * rauschen(w * 4.0)); rau = 0.8;
    } else if (art == 38.0) {
      // weißer Putz (Rundturm am Busbahnhof, Pergola). Bits: 16 Glasband über die Facette bis oben, 1 kleines Fenster bei sohle
      bool glasB = fRecht, klein = fKlein;
      fRecht = false; fKlein = false; fPortal = false; fLanz = false; fSchall = false; fKreuz = false; fArkade = false; fLat = false;
      farbe = vec3(0.9, 0.9, 0.88) * (0.95 + 0.05 * rauschen(w * 1.5) + 0.02 * rauschen(w * 13.0)); rau = 0.8;
      farbe *= 1.0 - 0.1 * smoothstep(1.2, 0.0, v);
      if (glasB && v > 0.3 && v < oben + 0.12) {
        float tr = fract((v - 0.3) / 1.78);
        // ein Band = zwei Facetten: der Stoß in der Mitte ist der Mittelpfosten
        bool rahmen = u < 0.06 || u > L - 0.06 || tr < 0.04 || v > oben;
        farbe = rahmen ? vec3(0.22, 0.24, 0.25) : mix(vec3(0.05, 0.07, 0.09), vec3(0.26, 0.31, 0.35), smoothstep(0.0, oben, v));
        rau = rahmen ? 0.5 : 0.08;
        if (!rahmen) leuchten = vec3(1.0, 0.8, 0.55) * uNacht * 0.25;
      }
      if (klein && abs(u - L * 0.5) < 0.21 && abs(v - sohle) < 0.21) { farbe = abs(u - L * 0.5) < 0.17 && abs(v - sohle) < 0.17 ? vec3(0.07, 0.08, 0.1) : vec3(0.3); rau = 0.1; }
    } else if (art == 39.0) {
      // Kegeldach: helle Blechbahnen mit Stoßfugen, vereinzelt dunkle Punkte
      farbe = vec3(0.93, 0.92, 0.88) * (0.95 + 0.05 * rauschen(w * 0.8)); rau = 0.4;
      if (u < 0.025 || u > L - 0.025) farbe *= 0.86;
      // Foto: lockeres Sternbild aus dunklen Punkten (Ø ~0,35 m) im mittleren Band des Kegels, aus der Entfernung noch zu sehen
      // Raster um die Kegelachse (ZOB_TURM -710.6/749 in wahrzeichen.ts), da jedes Dreieck nur einen schmalen u-Streifen hat
      vec2 wk = vec2(atan(vHausW.z + 749.0, vHausW.x + 710.6) * 2.2, v);
      vec2 c = floor(wk / 0.9), o = vec2(h21(c + 3.1), h21(c + 5.7)) * 0.4 - 0.2;
      if (v > 14.5 && v < 18.5 && h21(c + s * 7.0) > 0.72 && length(fract(wk / 0.9) - 0.5 - o) < 0.2) farbe = vec3(0.13);
    } else if (art == 41.0) {
      // Holzlatten (Bänke)
      farbe = vec3(0.42, 0.28, 0.16) * (0.85 + 0.25 * rauschen(vec2(u * 2.0, v * 30.0))); rau = 0.75;
    } else if (art == 42.0) {
      // Laternenglas: milchig hell, Sprossen an den Kanten
      farbe = vec3(0.86, 0.82, 0.68); rau = 0.25;
      if (u < 0.03 || u > L - 0.03) farbe = vec3(0.12);
    } else if (art == 43.0) {
      // Fahrbahnmarkierung: abgefahrenes Weiß
      farbe = vec3(0.82, 0.82, 0.78) * (0.8 + 0.25 * rauschen(vec2(u * 6.0, v * 9.0))); rau = 0.7;
    } else if (art == 44.0) {
      // Bordstein: Granit, Fugen alle 1 m
      farbe = vec3(0.5, 0.5, 0.49) * (0.85 + 0.2 * rauschen(vec2(u * 9.0, v * 9.0)));
      if (fract(u) < 0.02) farbe *= 0.6; rau = 0.8;
    } else if (art == 45.0) {
      // Schirmstoff: gebrochenes Weiß mit Nähten
      farbe = vec3(0.93, 0.92, 0.87) * (0.94 + 0.08 * rauschen(vec2(u * 3.0, v * 3.0)));
      if (abs(fract(u / 1.1) - 0.5) > 0.48) farbe *= 0.85; rau = 0.9;
    } else if (art == 46.0) {
      // Granitband der Fußgängerzone: große dunkle Platten, helle Rinne in der Mitte
      vec2 pg = vec2(u / 0.8, v / 0.6); vec2 fg = fract(pg);
      farbe = vec3(0.29, 0.285, 0.28) * (0.8 + 0.35 * h21(floor(pg))) * (0.9 + 0.15 * rauschen(vec2(u, v) * 7.0));
      if (min(fg.x, fg.y) < 0.03) farbe *= 0.6;
      rau = 0.75;
    } else if (art == 47.0) {
      // Blumen: bunte Töpfe auf Grün
      vec2 pb = vec2(u / 0.22, v / 0.18); float hb = h21(floor(pb));
      vec3 bl = hb < 0.25 ? vec3(0.8, 0.12, 0.2) : hb < 0.45 ? vec3(0.95, 0.75, 0.15) : hb < 0.6 ? vec3(0.85, 0.4, 0.6) : hb < 0.7 ? vec3(0.95, 0.95, 0.9) : vec3(0.2, 0.4, 0.12);
      farbe = bl * (0.75 + 0.3 * rauschen(vec2(u, v) * 20.0)); rau = 0.9;
    } else if (art == 48.0) {
      // Markise: rot-weiß gestreift
      farbe = fract(u / 0.5) < 0.5 ? vec3(0.72, 0.12, 0.1) : vec3(0.93, 0.9, 0.85); rau = 0.85;
    } else if (art == 52.0) {
      // Kugelglas der Fußgängerzone: warm milchig, oben heller
      fKlein = false; fPortal = false; fLanz = false; fSchall = false; fRecht = false; fLat = false; fKreuz = false; fArkade = false;
      farbe = mix(vec3(0.78, 0.6, 0.36), vec3(0.95, 0.86, 0.66), clamp(v / 0.6, 0.0, 1.0)); rau = 0.2;
    } else if (art == 61.0) {
      // Fassadenfahne mit Aufdruck: rundes Zeichen oben, darunter Schriftzeilen in Blöcken, Saumband unten.
      // v = Höhe über dem Erdgeschossboden (Fahne 3,9..6,6 m), u quer über 0,9 m
      fKlein = false; fPortal = false; fLanz = false; fSchall = false; fRecht = false; fLat = false; fKreuz = false; fArkade = false;
      float uf = vStil.a > 0.5 ? L - u : u; // Rückseite: u läuft zur Wand, für das Muster spiegeln
      farbe = vStil.rgb; rau = 0.8;
      vec3 kon = dot(vStil.rgb, vec3(0.3, 0.59, 0.11)) > 0.6 ? vec3(0.12, 0.12, 0.14) : vec3(0.95, 0.94, 0.9);
      float sa = fract(vStil.a * 2.0), vari = floor(sa * 3.0);
      vec2 em = vec2(uf - 0.45, v - 5.95);
      if (vari < 0.5) { if (abs(length(em) - 0.21) < 0.05 || length(em) < 0.09) farbe = kon; }        // Ring mit Punkt
      else if (vari < 1.5) { if (length(em) < 0.24) farbe = kon; if (length(em - vec2(0.06, 0.05)) < 0.1) farbe = vStil.rgb; } // Kreis mit Aussparung
      else { if (abs(em.x) + abs(em.y) < 0.26) farbe = kon; }                                          // Raute
      for (int z = 0; z < 3; z++) {
        float vz = 5.25 - float(z) * 0.32, hz = z == 0 ? 0.11 : 0.07;
        if (abs(v - vz) < hz && uf > 0.12 && uf < 0.78) {
          float blk = floor(uf / (z == 0 ? 0.11 : 0.07));
          if (h21(vec2(blk, float(z) + sa * 17.0)) > 0.18) farbe = kon;
        }
      }
      if (v < 4.08 && v > 3.96) farbe = kon;
      farbe *= 0.9 + 0.1 * rauschen(vec2(uf, v) * 4.0);
    } else if (art == 51.0) {
      // Ladenmarkise: Farbe aus dem Stil, je nach Laden einfarbig oder mit cremefarbenen Streifen, ausgeblichen
      fKlein = false; fPortal = false; fLanz = false; fSchall = false; fRecht = false; fLat = false; fKreuz = false; fArkade = false;
      float breite = vStil.a < 0.7 ? 0.5 : 0.32;
      farbe = (vStil.a < 0.35 || fract(u / breite) < 0.5) ? vStil.rgb : vec3(0.9, 0.87, 0.8);
      farbe *= 0.88 + 0.12 * rauschen(vec2(u, v) * 3.0);
      rau = 0.85;
    } else if (art == 49.0) {
      // Autolack: Farbe aus dem Stil, staubig, unten Dreck, Zierleiste
      fKlein = false; fPortal = false; fLanz = false; fSchall = false; fRecht = false; fLat = false; fKreuz = false; fArkade = false;
      farbe = vStil.rgb * (0.82 + 0.18 * rauschen(vec2(u, v) * 2.0));
      farbe = mix(farbe, vec3(0.32, 0.29, 0.25), 0.22 * smoothstep(0.55, 0.15, v) + 0.1 * rauschen(vec2(u, v) * 9.0));
      if (abs(v - 0.62) < 0.025) farbe *= 0.55;
      rau = 0.45;
    } else if (art == 50.0) {
      // Autoscheiben: dunkles Glas mit Rahmen in Lackfarbe, ab und zu gesplittert
      fKlein = false; fPortal = false; fLanz = false; fSchall = false; fRecht = false; fLat = false; fKreuz = false; fArkade = false;
      farbe = vec3(0.07, 0.09, 0.11) + vec3(0.12, 0.14, 0.16) * smoothstep(0.1, 0.5, v);
      float sp = rauschen(vec2(u * 5.0, v * 5.0) + vStil.a * 40.0);
      if (vStil.a > 0.8 && sp > 0.55) farbe = mix(farbe, vec3(0.6, 0.62, 0.64), 0.6);
      if (u < 0.09 || u > L - 0.09 || (L > 2.0 && abs(u - L * 0.47) < 0.07)) farbe = vStil.rgb * 0.85;
      rau = 0.08;
    } else if (art == 40.0) {
      farbe = vec3(0.95, 0.74, 0.08) * (0.92 + 0.08 * rauschen(w * 3.0)); rau = 0.5;
    } else if (art == 36.0) {
      // geschnittener Buchs (Hecken, Kegel)
      float bl = rauschen(w * 9.0) * 0.6 + rauschen(w * 23.0) * 0.4;
      farbe = mix(vec3(0.05, 0.12, 0.04), vec3(0.16, 0.3, 0.09), bl) * (0.85 + 0.25 * rauschen(w * 2.0)); rau = 0.95;
    } else {
      // Uhrturm: Schiefer mit Zifferblatt (Mitte bei Höhe sohle)
      farbe = schiefer(w, s); rau = 0.5;
      vec2 p = vec2(u - L * 0.5, v - sohle); float r = length(p), R = min(L * 0.36, 0.62);
      if (r < R) {
        farbe = vec3(0.86, 0.84, 0.78); rau = 0.4;
        if (r > R - 0.05) farbe = vec3(0.7, 0.55, 0.22);
        float a = atan(p.x, p.y), stunde = fract(a / 0.5236 + 0.5);
        if (r > R * 0.72 && r < R * 0.9 && abs(stunde - 0.5) < 0.09) farbe = vec3(0.08);
        // Zeiger: zehn nach zehn
        vec2 m = vec2(sin(0.35), cos(0.35)), h = vec2(sin(-1.05), cos(-1.05));
        float dm = abs(p.x * m.y - p.y * m.x), dh = abs(p.x * h.y - p.y * h.x);
        if ((dm < 0.022 && dot(p, m) > 0.0 && r < R * 0.82) || (dh < 0.035 && dot(p, h) > 0.0 && r < R * 0.55)) farbe = vec3(0.06);
      }
    }
    // Verwitterung: unten dunkler, Regenstreifen
    if (wand) {
      farbe *= mix(0.68, 1.0, smoothstep(0.0, 2.8, v));
      farbe *= 1.0 - 0.16 * smoothstep(0.55, 0.92, rauschen(vec2(u * 0.6, v * 0.07 + s * 5.0)));
    }
    // Lanzettfenster mit Maßwerk (Schiff, Chor, Westgiebel)
    if (fLanz && L > 2.4) {
      float b = min(L * 0.38, 2.5), hgt = oben - sohle;
      vec2 p = vec2(u - L * 0.5, v - sohle);
      // Kaffgesims unter den Fenstern
      if (p.y > -0.62 && p.y < -0.34) farbe = sandstein(w, s, 1.15) * (p.y < -0.56 ? 0.6 : 1.0);
      if (abs(p.x) < b * 0.5 + 0.22 && p.y > -0.3 && p.y < 0.0) farbe = sandstein(w, s, 1.12) * (p.y < -0.25 ? 0.65 : 1.0);
      float d = spitz(p, b, hgt);
      if (d < 0.0) {
        float n = b > 1.9 ? 3.0 : 2.0, lw = b / n;
        float lx = (p.x + b * 0.5) / lw, li = floor(lx), lf = fract(lx) * lw;
        float k = kaempfer(b, hgt);
        float lichtD = spitz(vec2(lf - lw * 0.5, p.y), lw - 0.12, k + lw * 0.45);
        bool pfosten = (lf < 0.06 && li > 0.5) || (lw - lf < 0.06 && li < n - 0.5);
        vec3 glas = bleiglas(p, hgt, s);
        if (p.y < k + lw * 0.45 - 0.05 && lichtD < 0.0 && !pfosten) { farbe = glas; rau = 0.12; }
        else if (p.y < k - 0.2 && pfosten) { farbe = sandstein(w, s, 1.1) * (lf < 0.03 || lw - lf < 0.03 ? 0.75 : 1.0); }
        else {
          // Maßwerkzone: Kreis mit Dreipass
          vec2 m = vec2(0.0, k + (hgt - k) * 0.42);
          float rr = min(b * 0.27, (hgt - k) * 0.36), dm = length(p - m);
          float pass = 1e3;
          for (int i = 0; i < 3; i++) { float a = 1.5708 + float(i) * 2.0944; pass = min(pass, length(p - m - vec2(cos(a), sin(a)) * rr * 0.42) - rr * 0.44); }
          bool offen = (dm < rr - 0.07 && pass < 0.0);
          if (offen) { farbe = glas; rau = 0.12; }
          else farbe = sandstein(w, s, 1.08) * (abs(dm - rr) < 0.05 ? 0.7 : 1.0);
        }
      } else if (d < 0.22) {
        farbe = sandstein(w * 1.3, s, 1.12) * (p.x < 0.0 ? 0.62 : 0.95) * (d < 0.07 ? 0.7 : 1.0);
      }
    }
    // kleine Spitzbogenfenster im Bruchstein, unregelmäßig
    if (fKlein) {
      float sp = 3.4, zh = 5.6;
      float col = floor(u / sp), row = floor((v - sohle) / zh);
      vec2 cid = vec2(col, row);
      float cx = (col + 0.5) * sp + (h21(cid + s) - 0.5) * 1.0, cy = sohle + row * zh + (h21(cid + 2.0) - 0.5) * 1.2;
      // Foto Johannis-Westbau: Fensterreihen steigen treppenartig an (Treppenläufe dahinter), gleichmäßig gereiht
      if (art == 16.0) { cx = (col + 0.5) * sp; float stufe = (cx - L * 0.5) * 0.42; row = floor((v - sohle - stufe) / zh); cid = vec2(col, row); cy = sohle + row * zh + stufe; }
      bool da = row >= 0.0 && cy > sohle - 0.5 && cy + 1.7 < oben && h21(cid + 9.0 + s) > (art == 16.0 ? 0.2 : 0.42) && cx > 1.3 && cx < L - 1.3;
      if (fPortal && abs(u - L * 0.5) < 3.2 && v < 8.5) da = false;
      if (da) {
        vec2 p = vec2(u - cx, v - cy);
        float d = spitz(p, 0.62, 1.7);
        if (d < 0.0) { farbe = mix(vec3(0.03, 0.035, 0.04), vec3(0.12, 0.14, 0.16), smoothstep(0.0, 1.7, p.y)); rau = 0.15; }
        else if (d < 0.17) farbe = sandstein(w * 1.4, s, 1.05) * (p.x < 0.0 ? 0.65 : 1.0);
      }
    }
    // Westportal: gestuftes Gewände, Tympanon, Holztür mit Bändern
    if (fPortal) {
      vec2 p = vec2(u - L * 0.5, v);
      float d = spitz(p, 2.3, 4.9);
      if (d < 0.0) {
        if (p.y < 3.05) {
          float bx = floor(p.x / 0.16);
          vec3 holz = mix(vec3(0.22, 0.13, 0.07), vec3(0.32, 0.19, 0.1), h21(vec2(bx, 1.0)));
          holz *= (0.85 + 0.2 * rauschen(vec2(p.x * 20.0, p.y * 1.5))) * (1.0 - 0.35 * step(fract(p.x / 0.16), 0.07));
          if (abs(p.x) < 0.025) holz *= 0.35;
          if (abs(p.y - 0.7) < 0.05 || abs(p.y - 2.3) < 0.05) holz = vec3(0.07);
          if (abs(abs(p.x) - 0.22) < 0.04 && abs(p.y - 1.25) < 0.08) holz = vec3(0.1);
          farbe = holz; rau = 0.7;
        } else {
          farbe = sandstein(w * 0.7, s, 0.72) * (0.8 + 0.3 * rauschen(p * 4.0)); // Tympanon
          if (p.y < 3.25) farbe = sandstein(w, s, 1.1);
        }
      } else if (d < 0.78) {
        float st = floor(d / 0.26), sf = fract(d / 0.26);
        farbe = sandstein(w * 1.2, s, mod(st, 2.0) < 0.5 ? 1.1 : 0.8) * (sf < 0.25 ? 0.6 : 1.0) * (p.x < 0.0 ? 0.8 : 1.0);
      }
    }
    // Schallarkaden der Achtecke: Lamellen hinter gestuftem Gewände
    if (fSchall) {
      float b = L * 0.46;
      vec2 p = vec2(u - L * 0.5, v - sohle);
      float d = spitz(p, b, oben - sohle);
      if (d < 0.0) {
        float hgt = oben - sohle, k = kaempfer(b, hgt);
        float lam = fract(p.y / 0.24);
        farbe = mix(vec3(0.04, 0.035, 0.03), vec3(0.24, 0.21, 0.18), smoothstep(0.55, 0.95, lam)); rau = 0.8;
        if (abs(p.x) < 0.07 && p.y < k) farbe = sandstein(w, s, 1.1);
        // Maßwerk im Bogenfeld (Foto Jacobi/Johannis): zwei Spitzbögen über dem Mittelpfosten, darüber ein Vierpass
        if (p.y > k - 0.3) {
          float lw = b * 0.5;
          float li = spitz(vec2(abs(p.x) - lw * 0.5, p.y - (k - 0.3)), lw - 0.14, lw * 0.95);
          vec2 m = vec2(0.0, k + (hgt - k) * 0.55);
          float rr = min(b * 0.22, (hgt - k) * 0.3), dm = length(p - m);
          float pass = 1e3;
          for (int i = 0; i < 4; i++) { float a = 0.7854 + float(i) * 1.5708; pass = min(pass, length(p - m - vec2(cos(a), sin(a)) * rr * 0.42) - rr * 0.42); }
          bool offen = (li < 0.0 && p.y < k - 0.3 + lw * 0.95 - 0.05) || (dm < rr - 0.06 && pass < 0.0);
          if (!offen) farbe = sandstein(w, s, 1.08) * (abs(dm - rr) < 0.05 || abs(li) < 0.05 ? 0.72 : 1.0);
        }
      } else if (d < 0.32) {
        farbe = sandstein(w * 1.3, s, d < 0.16 ? 1.12 : 0.82) * (p.x < 0.0 ? 0.7 : 1.0);
      }
      if (v > sohle - 0.45 && v < sohle - 0.2) farbe = sandstein(w, s, 1.15);
    }
    // Kreuzstockfenster mit Sandsteingewände, gleichmäßig über die Wand, ein oder zwei Reihen
    if (fKreuz && L > 2.2) {
      float n = max(1.0, floor(L / 3.6 + 0.5)), sp = L / n;
      float band = oben - sohle, reihen = band > 6.2 ? 2.0 : 1.0, rh = band / reihen;
      float wb = min(1.5, sp * 0.46), wh = min(rh * 0.74, 2.6);
      float iu = floor(u / sp), cxx = (iu + 0.5) * sp;
      float ir = floor((v - sohle) / rh), cy0 = sohle + ir * rh + (rh - wh) * 0.35;
      vec2 p = vec2(u - cxx, v - cy0);
      if (ir >= 0.0 && ir < reihen) {
        bool rahmen = abs(p.x) < wb * 0.5 + 0.2 && p.y > -0.2 && p.y < wh + 0.2;
        bool glasF = abs(p.x) < wb * 0.5 && p.y > 0.0 && p.y < wh;
        if (rahmen && !glasF) farbe = sandstein(w * 1.4, s, 1.05) * ((p.y < -0.12 || p.x < -wb * 0.5) ? 0.7 : 1.0);
        if (glasF) {
          bool kreuz = abs(p.x) < 0.07 || abs(p.y - wh * 0.64) < 0.07;
          if (kreuz) farbe = sandstein(w * 1.4, s, 1.1);
          else {
            vec2 q = fract(vec2(p.x / 0.2, p.y / 0.28));
            float blei = step(min(min(q.x, 1.0 - q.x), min(q.y, 1.0 - q.y)), 0.06);
            farbe = mix(vec3(0.05, 0.06, 0.07), vec3(0.17, 0.2, 0.23), smoothstep(0.0, wh, p.y)) + 0.03 * h21(floor(vec2(p.x / 0.2, p.y / 0.28)) + s);
            farbe = mix(farbe, vec3(0.03), blei * 0.6); rau = 0.1;
            leuchten = vec3(1.0, 0.75, 0.45) * uNacht * 0.35 * step(0.85, h21(vec2(iu + ir * 7.0, s * 33.0)));
          }
        }
      }
    }
    // Laubenarkaden: Rundbögen mit Keilsteinen
    if (fArkade && L > 2.5 && art != 31.0) {
      float n = max(1.0, floor(L / (L > 12.0 ? 6.8 : 3.8) + 0.5)), sp = L / n;
      float basis = fKreuz ? 1.5 : 0.0;
      float hgt = (fKreuz ? sohle - 1.0 : oben) - basis, b = min(fKreuz ? 2.8 : 2.2, sp * 0.62);
      float iu = floor(u / sp);
      vec2 p = vec2(u - (iu + 0.5) * sp, v - basis);
      float kz = hgt - b * 0.5;
      float d = p.y < kz ? max(abs(p.x) - b * 0.5, -p.y) : length(p - vec2(0.0, kz)) - b * 0.5;
      if (d < 0.0) {
        farbe = mix(vec3(0.04, 0.04, 0.045), vec3(0.12, 0.12, 0.13), smoothstep(0.0, hgt, p.y)); rau = 0.3;
        if (p.y < 2.4 && abs(p.x) < b * 0.42) { farbe = vec3(0.07, 0.08, 0.09) + 0.05 * smoothstep(0.0, 2.4, p.y); if (abs(p.x) < 0.03 || abs(abs(p.x) - b * 0.42) < 0.05) farbe = vec3(0.12); }
      } else if (d < 0.42) {
        float keil = p.y > kz ? floor(atan(p.y - kz, p.x) / 0.2) : floor(p.y / 0.45);
        farbe = sandstein(w * 1.2, s, 1.05 + 0.12 * (mod(keil, 2.0) - 0.5)) * (d < 0.05 ? 0.6 : 1.0);
      }
    }
    // Fenster der Türmerstube
    if (fRecht) {
      float b = min(L * 0.4, 0.9);
      vec2 p = vec2(u - L * 0.5, v - sohle);
      if (abs(p.x) < b * 0.5 + 0.08 && p.y > -0.08 && p.y < oben - sohle + 0.08) {
        farbe = vec3(0.78, 0.76, 0.7); rau = 0.5;
        if (abs(p.x) < b * 0.5 && p.y > 0.0 && p.y < oben - sohle) {
          farbe = mix(vec3(0.05, 0.06, 0.08), vec3(0.2, 0.24, 0.28), p.y / (oben - sohle)); rau = 0.1;
          if (abs(p.x) < 0.025 || abs(p.y - (oben - sohle) * 0.6) < 0.025) farbe = vec3(0.78, 0.76, 0.7);
          leuchten = vec3(1.0, 0.7, 0.4) * uNacht * 0.5 * step(0.6, h21(vec2(floor(u), s * 40.0)));
        }
      }
    }
    if (russ) farbe *= vec3(0.58, 0.52, 0.52) * (0.8 + 0.4 * rauschen(vec2(u * 0.5, v * 0.25) + s * 9.0));
    // Laternen und Galeriebrüstung: offen (dunkel) mit Pfosten bzw. Stäben
    if (fLat && v > sohle && v < oben) {
      if (oben - sohle < 1.2) {
        if (fract(u / 0.16) > 0.28 && v < oben - 0.12 && v > sohle + 0.1) { farbe = vec3(0.025); rau = 1.0; }
      } else if (abs(u - L * 0.5) < L * 0.33) {
        vec2 p = vec2(u - L * 0.5, v - sohle);
        if (spitz(p, L * 0.66, oben - sohle) < 0.0) { farbe = vec3(0.02); rau = 1.0; }
      }
    }
`;
