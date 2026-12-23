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
// Junkernschänke, Südfront (22.12.): Feld an der Stelle q (Meter ab der Ecke, Flügel ab 10,4) im Geschoss st.
// Ergebnis: Anfang, Ende, Art (0 weißes Gefach, 1 Fenster, 2 Holz, 3 rote Bretter), Nummer. Gleiche Zahlen in werkzeug/wahrzeichen.ts (SUED)
vec4 feldSued(float q, float st) {
  float e[12]; float t[11]; int n = 0;
  if (q < 10.4) {
    if (st < 0.5) { n = 9; e = float[12](0.0, 0.35, 1.85, 3.05, 4.6, 5.5, 6.75, 8.0, 9.2, 10.4, 99.0, 99.0); t = float[11](2.0, 0.0, 1.0, 0.0, 2.0, 1.0, 1.0, 1.0, 3.0, 0.0, 0.0); }
    else if (st < 1.5) { n = 10; e = float[12](0.0, 0.4, 1.25, 2.2, 3.85, 4.75, 5.3, 6.6, 7.95, 9.3, 10.4, 99.0); t = float[11](2.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 1.0, 0.0, 3.0, 0.0); }
    else { n = 8; e = float[12](0.0, 0.55, 1.95, 3.35, 4.75, 6.15, 7.55, 8.95, 10.4, 99.0, 99.0, 99.0); t = float[11](0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 0.0, 0.0, 0.0); }
  } else if (st < 0.5) { n = 1; e = float[12](10.4, 14.2, 99.0, 99.0, 99.0, 99.0, 99.0, 99.0, 99.0, 99.0, 99.0, 99.0); t = float[11](3.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0); }
  else { n = 5; e = float[12](10.4, 10.65, 11.6, 11.85, 12.8, 14.2, 99.0, 99.0, 99.0, 99.0, 99.0, 99.0); t = float[11](2.0, 1.0, 2.0, 1.0, st < 1.5 ? 3.0 : 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0); }
  vec4 r = vec4(e[0], e[1], t[0], 0.0);
  for (int i = 0; i < n; i++) if (q >= e[i]) r = vec4(e[i], e[i + 1], t[i], float(i));
  return r;
}
// Jüdenstraßenseite (22.12., aus junkernschaenke.jpg entzerrt): Vorderhaus bis 11,8 m, dahinter der Hinterflügel mit dichter Fensterreihe.
// Art 4 = Haustür. Gleiche Zahlen in werkzeug/wahrzeichen.ts (OST)
vec4 feldOst(float q, float st) {
  if (q >= 11.8) {
    float b = 1.344, i = min(floor((q - 11.8) / b), 8.0);
    float art = st > 0.5 ? 1.0 : (i < 0.5 || i > 7.5) ? 0.0 : abs(i - 5.0) < 0.5 ? 4.0 : 1.0;
    return vec4(11.8 + i * b, 11.8 + (i + 1.0) * b, art, 13.0 + i);
  }
  float e[14]; float t[13]; int n = 0;
  if (st < 0.5) { n = 12; e = float[14](0.0, 0.4, 1.4, 3.2, 4.3, 6.0, 7.0, 7.5, 8.6, 9.0, 10.0, 10.6, 11.8, 99.0); t = float[13](2.0, 1.0, 0.0, 1.0, 0.0, 4.0, 0.0, 1.0, 2.0, 1.0, 0.0, 0.0, 0.0); }
  else if (st < 1.5) { n = 13; e = float[14](0.0, 0.4, 1.4, 2.4, 4.2, 5.2, 7.0, 8.0, 8.6, 8.8, 9.8, 10.1, 11.1, 11.8); t = float[13](2.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 0.0, 2.0, 1.0, 2.0, 1.0, 0.0); }
  else { n = 10; e = float[14](0.0, 0.5, 2.3, 3.5, 5.1, 6.3, 7.9, 9.1, 10.5, 11.6, 11.8, 99.0, 99.0, 99.0); t = float[13](0.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 2.0, 0.0, 0.0, 0.0); }
  vec4 r = vec4(e[0], e[1], t[0], 0.0);
  for (int i = 0; i < n; i++) if (q >= e[i]) r = vec4(e[i], e[i + 1], t[i], float(i));
  return r;
}
// Drei-, Vier-, n-Pass im Kreis vom Radius r (Maßwerk): < 0 in der Öffnung. Ein Blatt reicht, der Winkel wird darauf gefaltet
float passform(vec2 q, float r, float n, float dreh) {
  float t = 6.28319 / n, a = mod(atan(q.y, q.x) - dreh + t * 0.5, t) - t * 0.5;
  return length(length(q) * vec2(cos(a), sin(a)) - vec2(r * 0.45, 0.0)) - r * (n < 3.5 ? 0.46 : 0.4);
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
// 22.12. Turm der Jacobikirche (Foto jacobi.jpg, Ausschnitt jac_turm_foto.jpg): Quader für Quader verschieden stark verrußt,
// von fast schwarz (sRGB 27/22/24) bis altrosa (155/138/140), helle Fugen; Ruß häuft sich in Feldern, Kanten und oben heller
vec3 turmstein(vec2 w, float s) {
  float zh = 0.4, zeile = floor(w.y / zh), fy = fract(w.y / zh);
  float lang = 0.55 + 0.55 * h21(vec2(zeile, s * 5.0 + 2.0));
  float xu = w.x / lang + h21(vec2(zeile, 8.0 + s)), fx = fract(xu);
  vec2 id = vec2(floor(xu), zeile);
  float fuge = max(1.0 - smoothstep(0.0, 0.04, min(fy, 1.0 - fy) * zh), 1.0 - smoothstep(0.0, 0.03, min(fx, 1.0 - fx) * lang));
  float feld = rauschen(w * vec2(0.45, 0.22) + s * 7.0);
  float t = clamp(h21(id + s * 3.0) * 0.75 + (0.5 - feld) * 0.7 + 0.08, 0.0, 1.0);
  vec3 c = mix(vec3(0.045, 0.036, 0.039), vec3(0.15, 0.105, 0.105), smoothstep(0.1, 0.5, t));
  c = mix(c, vec3(0.34, 0.235, 0.23), smoothstep(0.55, 0.95, t));
  c *= 0.82 + 0.36 * rauschen(w * 5.0);
  // 23.12. (Foto jacobi.jpg 70/60/63 = 1:0,86:0,90, Spiel 56/36/31 = 1:0,64:0,55): weniger braun, violettgrau, etwas heller
  return mix(c, vec3(0.27, 0.215, 0.21), fuge * 0.4) * vec3(1.1, 1.38, 1.62);
}
// 23.12. (Abhakliste: Albanikirchhof, Rathaus, Johannis): Bruchstein als wilde, rundliche Lesesteine statt gleichmäßiger Lagen mit
// rechteckigen Steinen. Voronoi-Zellen (im Mittel 48 × 28 cm, verzogen), jeder Stein nach außen gerundet (Mörtel füllt die Zwickel),
// oben Licht, unten Schattenkante (Mörtel liegt zurück), körnige Oberfläche. Wird ein Stein kleiner als rund drei Bildpunkte, gehen
// Fugen, Kanten und Körnung in den Mittelwert über – sonst flimmert die Wand aus der Ferne. Farben wie vorher (Fotos Johannis/Rathaus)
vec3 bruchstein(vec2 w, float s) {
  vec2 p = w / vec2(0.48, 0.28) + vec2(s * 3.1, s * 1.7);
  p += vec2(rauschen(p * 0.43 + s), rauschen(p * 0.43 + s + 7.3)) * 1.1 - 0.55; // verzogenes Netz: ungleich große, schiefe Steine
  vec2 ip = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0; vec2 r1 = vec2(0.0), c1 = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), o = vec2(h21(ip + g + 0.37), h21(ip + g + 19.7)) * 0.84 + 0.08, r = g + o - f;
    float d = length(r);
    if (d < d1) { d2 = d1; d1 = d; r1 = r; c1 = ip + g; } else if (d < d2) d2 = d;
  }
  vec2 id = c1;
  // Abstand zum Steinrand (Zelleneinheiten): Mitte zwischen zwei Steinen, an den Ecken ein Kreis je Stein → rundliche Umrisse
  float rad = 0.6 + 0.22 * h21(id + 2.9), e = min(0.5 * (d2 - d1), rad - d1);
  float fw = length(fwidth(p)), nah = 1.0 - smoothstep(0.22, 0.6, fw);
  float fuge = 1.0 - smoothstep(0.035, 0.035 + max(0.05, fw * 1.2), e);
  // Foto Johannis-Westbau: hell grau-beiger Kalkbruchstein, einzelne bräunliche und graue Steine, helle Mörtelfugen
  vec3 c = mix(vec3(0.52, 0.48, 0.39), vec3(0.7, 0.65, 0.53), h21(id + s));
  c = mix(c, vec3(0.42, 0.41, 0.39), step(0.72, h21(id + 3.7)) * 0.7);
  c = mix(c, vec3(0.6, 0.5, 0.4), step(0.87, h21(id + 8.1)) * 0.6);
  vec3 mittel = vec3(0.585, 0.545, 0.455);
  c = mix(mittel, c, 0.1 + 0.9 * nah);
  // gewölbte Steinköpfe: oben hell, unten zur Fuge hin dunkel; raue, körnige Oberfläche (aus der Nähe)
  float rand = 1.0 - smoothstep(0.0, 0.2, e), unten = clamp(r1.y / max(d1, 0.02), -1.0, 1.0);
  c *= 1.0 + nah * (0.13 * rand * max(-unten, 0.0) - 0.3 * rand * max(unten, 0.0) - 0.06 * (1.0 - smoothstep(0.0, 0.5, e)));
  c *= (0.84 + 0.24 * rauschen(w * 7.0)) * (1.0 - nah * 0.16 * (rauschen(w * 31.0 + id) - 0.5));
  c *= 0.8 + 0.32 * rauschen(w * 0.35 + s * 3.0); // große Flecken (Verwitterung)
  vec3 moertel = vec3(0.6, 0.58, 0.53) * (0.82 + 0.12 * rauschen(w * 13.0)) * (1.0 - 0.22 * nah * max(unten, 0.0) * fuge);
  return mix(c, moertel, fuge * 0.75 * nah + 0.12 * (1.0 - nah));
}
// Anteil einer periodischen Fuge (Breite d am Anfang jeder Periode 1) über ein Fenster der Breite w um x gemittelt (Kastenfilter):
// ersetzt step(fract(x), d) und flimmert nicht, wenn die Fuge schmaler als ein Bildpunkt wird; geht in der Ferne gegen d
float fugenanteil(float x, float d, float w) {
  vec2 a = vec2(x - 0.5 * w, x + 0.5 * w), i = floor(a) * d + min(fract(a), vec2(d));
  return (i.y - i.x) / w;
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
// Hohlpfannen (13.12., Foto Junkernschänke-Dach): S-förmig gewölbte Pfannen in geraden Spalten, Reihen ~33 cm; die Wölbung gibt
// quer helle Kuppen und dunkle Mulden, unter der welligen Kante der Reihe darüber liegt ein Schattenband
vec3 hohlpfanne(vec2 w, float s) {
  // 13.12. 07:35 (jk_hohlpfanne_v2 wirkte wie ein Raster): Reihen leicht versetzt, Unterkante je Pfanne etwas verschieden hoch,
  // einzelne dunklere oder hellere Pfannen und großflächige Farbdrift wie im Foto
  float zh = 0.33, zeile = floor(w.y / zh);
  float xu = w.x / 0.21 + 0.18 * (h21(vec2(zeile, s + 4.0)) - 0.5), fx = fract(xu);
  vec2 id = vec2(floor(xu), zeile);
  float fy = fract(w.y / zh) + 0.05 * (h21(id + 9.0) - 0.5);
  vec3 c = mix(vec3(0.47, 0.18, 0.11), vec3(0.66, 0.31, 0.19), h21(id + s)) * (0.88 + 0.16 * h21(id + 5.0));
  float ausr = h21(id + 13.0);
  c *= ausr < 0.06 ? 0.68 : ausr > 0.96 ? 1.18 : 1.0;
  c *= 0.9 + 0.2 * rauschen(w * 0.05 + s * 2.0);
  c *= 0.74 + 0.32 * sin(fx * 6.2832 + 0.6);
  float kante = 0.9 + 0.05 * sin(fx * 6.2832 + 0.6);
  c *= 1.0 - 0.5 * smoothstep(kante - 0.1, kante, fy) + 0.15 * (1.0 - smoothstep(0.0, 0.06, fy));
  c *= 0.82 + 0.3 * rauschen(w * 0.18 + s);
  return mix(c, vec3(0.24, 0.23, 0.17), 0.35 * smoothstep(0.6, 0.9, rauschen(w * 0.7 + s * 3.0)));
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
  // 11.12.: Foto johannis_weit.jpg – Kirchenfenster spiegeln grau (80/74/73 bei Wand 132/111/106), bei uns fast schwarz-blau
  // (12/17/22); Scheiben heller und neutraler grau, einzelne Rauten heller (Himmel), Blei dunkel
  vec3 g = mix(vec3(0.13, 0.13, 0.135), vec3(0.22, 0.22, 0.23), h21(qi + s));
  g += vec3(0.06, 0.04, 0.02) * step(0.86, h21(qi + 3.0));
  g += vec3(0.1, 0.1, 0.11) * step(0.93, h21(qi + 7.0));
  g += vec3(0.08, 0.08, 0.09) * smoothstep(0.0, hgt, p.y) * 0.5;
  // 23.12.: nachgemessen (vorher/johannis.png gegen johannis_weit.jpg) – Glas 39/40/41 bei Wand ~73 (Verhältnis 0,53), Foto 70/66/68
  // und 66/59/58 bei Wand ~117 (0,57–0,6) und leicht warm statt bläulich: Scheiben linear um ein Sechstel heller, etwas wärmer (Ergebnis 0,6)
  g *= vec3(1.24, 1.15, 1.1);
  g = mix(g, vec3(0.04), blei * 0.85);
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
  // 12.12. Nacht (runde12/aula_risalit_cmp.jpg): im Foto sitzen die Fenster tief in der Wand – Laibung links und oben im
  // Schatten, rechts schmal im Licht; vorher saß der Rahmen bündig und das Fenster wirkte aufgemalt
  vec2 q0 = vec2(p.x + b * 0.5, p.y);
  float lb = 0.1;
  if (q0.x < lb || q0.y > h - lb * 0.9) return vec4(stein * (q0.y > h - lb * 0.9 ? 0.5 : 0.6), 1.0);
  if (q0.x > b - lb * 0.5) return vec4(stein * 0.97, 1.0);
  vec2 q = vec2(q0.x - lb, q0.y); b -= lb * 1.5; h -= lb * 0.9;
  float rw = 0.07, kampf = h * 0.76, ph = kampf / zeilen;
  bool rahmen = q.x < rw || q.x > b - rw || q.y < rw || q.y > h - rw || abs(q.x - b * 0.5) < 0.045 || abs(q.y - kampf) < 0.05;
  bool sprosse = q.y < kampf && abs(fract(q.y / ph) - 0.5) > 0.475;
  bool oberlicht = q.y > kampf && abs(fract((q.x) / (b / 3.0)) - 0.5) > 0.47;
  if (rahmen || sprosse || oberlicht) return vec4(vec3(0.96, 0.96, 0.94) * (q.x < rw ? 0.88 : 1.0), 1.0); // Foto: weiße Flügelrahmen
  vec3 glas = mix(vec3(0.07, 0.085, 0.095), vec3(0.27, 0.32, 0.37), smoothstep(0.0, h, p.y)); // Foto: Scheiben spiegeln Himmel (12.12.: dunkler, vorher fast weißgrau)
  glas = mix(glas, vec3(0.16, 0.2, 0.14), 0.5 * smoothstep(0.45, 0.75, rauschen(p * 3.0 + id * 7.0))); // und Bäume
  glas += 0.06 * h21(id) * vec3(1.0, 0.95, 0.85);
  // Vorhang in manchen Fenstern
  if (h21(id + 4.0) > 0.6 && abs(q.x - b * 0.5) > b * 0.28) glas = mix(glas, vec3(0.5, 0.48, 0.42), 0.35);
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
  float t = 0.44; // halbe Strichstärke in Pixeln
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
`;

export const WAHRZEICHEN_STIL = /* glsl */ `
    float bits = floor(vStil.r * 255.0 + 0.5), sohle = vStil.g * 63.75, oben = vStil.b * 63.75;
    bool fKlein = mod(bits, 2.0) > 0.5, fPortal = mod(floor(bits / 2.0), 2.0) > 0.5, fLanz = mod(floor(bits / 4.0), 2.0) > 0.5;
    bool fSchall = mod(floor(bits / 8.0), 2.0) > 0.5, fRecht = mod(floor(bits / 16.0), 2.0) > 0.5, fLat = mod(floor(bits / 32.0), 2.0) > 0.5;
    bool fKreuz = mod(floor(bits / 64.0), 2.0) > 0.5, fArkade = bits > 127.5;
    vec2 w = vec2(u, v);
    vec3 stein = sandstein(w, s, 1.0);
    // 12.12.: vorab statt 32 eingesetzter Aufrufe (FXC rollt jede Funktion aus – Übersetzungszeit); sandstein ist linear in „hell“
    vec3 stein14 = sandstein(w * 1.4, s, 1.0), stein13 = sandstein(w * 1.3, s, 1.0), stein12 = sandstein(w * 1.2, s, 1.0);
    // 13.12.: auf der weißen Jacobi-Wand (29) sind Kanten, Sockel und Fenstergewände heller rosa Sandstein wie die Westfront (53),
    // vorher dunkler Rotsandstein – das Westfenster wirkte dunkel gerahmt (Foto jacobi.jpg: breiter rosa Rahmen)
    // 23.12.: Jacobi-Pfeiler im Schatten 121/79/69, Foto 160/114/116 (1:0,71:0,72) – mehr Grün und Blau, kühleres Altrosa
    vec3 rosa = mix(stein, vec3(0.79, 0.47, 0.505), 0.82) * 0.98;
    // (nicht als „if (art == …)“ am Zeilenanfang schreiben: wahrzeichenStil() hält solche Zeilen für Zweigköpfe und zerlegt danach)
    stein13 = art == 29.0 ? rosa * (0.97 + 0.06 * h21(floor(w / 0.45) + s)) : stein13;
    bool russ = art == 63.0; if (russ) { art = 28.0; vec3 ts = turmstein(w, s); stein = ts; stein12 = mix(ts, vec3(0.2, 0.135, 0.13), 0.55); stein13 = stein14 = stein12; } // verrußter Rotsandstein (Jacobi-Turm, Foto jacobi.jpg: fast schwarzbraun, fleckig)
    bool nordrot = art == 77.0; if (nordrot) art = 18.0; // Johannis-Nordturm oben: frisch roter Sandstein (Foto johannis_tuerme.jpg)
    bool kirchkalk = art == 80.0; if (kirchkalk) art = 24.0; // Altstadtkirchen: grauerer Kalkbruchstein, breite Fenster
    bool graub = art == 89.0; if (graub) art = 24.0; // Theaterstraße 15: dunkelgrauer Bruchstein
    bool rosaq = art == 88.0; if (rosaq) art = 59.0; // Reinhäuser Landstraße 23: rosa Sandsteinquader
    bool dtstein = art == 81.0; if (dtstein) art = 24.0; // Deutsches Theater: rötlich-brauner Bruchstein, helle Eckquader
    bool efeubeton = art == 85.0; if (efeubeton) art = 84.0;
    bool frisch = art == 62.0; if (frisch) art = 53.0; // rosa Sandstein ohne Spritzwasserstreifen (Rathaustreppe)
    bool wand = art < 18.5 || art == 21.0 || art == 24.0 || art == 28.0 || art == 29.0 || art == 53.0 || art == 54.0 || art == 59.0;
    // 23.12.: Himmelslicht für Flächen nach Norden – sie sehen die Sonne nie, im Spiel waren sie nur gut halb so hell wie im Foto
    float nordlicht = smoothstep(0.1, 0.8, -nF.z) * (1.0 - uNacht);
    bool johannis = distance(vHausW.xz, vec2(-232.0, -526.0)) < 48.0; // Art 17 tragen auch Rathausterrasse und andere Kirchen
    if (art == 16.0) {
      // Eckquader im Wechsel lang/kurz
      float zeile = floor(v / 0.55), q = mod(zeile, 2.0) < 0.5 ? 0.95 : 0.55;
      // 23.12. (Fotos johannis_weit 197/189/184 = 1:0,96:0,93, johannis_tuerme): Bruchstein grau-beige statt gelblich (Spiel 98/86/70 =
      // 1:0,88:0,71), Steine kontrastreicher; Eckquader bis gut 22 m aus demselben hellen Stein, erst darüber rot
      vec3 bs = bruchstein(w, s); bs *= vec3(1.1, 1.155, 1.3) * mix(0.8, 1.16, smoothstep(0.32, 0.64, dot(bs, vec3(0.333))));
      vec3 eq = sandstein(w + vec2(0.0, 0.07), s, 0.95);
      eq = zeile * 0.55 < 22.3 ? mix(vec3(dot(eq, vec3(0.333))), eq, 0.12) * vec3(2.06, 2.08, 2.08) : eq * vec3(1.15, 1.22, 1.3);
      farbe = (u < q || u > L - q) ? eq : bs;
      // 12.12.: Sockel im Spiel 0,54 der Wandhelligkeit, im Foto 0,77 (runde13) – Ruß und Sockelabdunklung zusammen schwächer
      farbe *= mix(0.85, 1.0, smoothstep(1.0, 7.0, v + 2.0 * rauschen(vec2(u * 0.3, 1.0)))); // unten verrußt
      // Foto (johannis_weit): Sockelzone bis ~3,4 m (Höhe Portal-Bogenansatz) dunkelgrau verwittert (gemessen 0,67 der Wandhelligkeit), scharf abgesetzt durch ein schmales Sockelgesims
      if (v < 3.3) farbe = mix(farbe, vec3(dot(farbe, vec3(0.33))), 0.5) * (0.62 + 0.12 * rauschen(w * 1.3));
      else if (v < 3.55) farbe = (stein * (0.95)) * (v < 3.37 ? 0.5 : 0.92);
      rau = 0.95; leuchten = farbe * 0.07 * nordlicht;
    } else if (art == 17.0 || art == 18.0) {
      // 11.12.: Johannis-Nordwand im Spiel 44/37/35 gegen Foto 132/111/106 (bewölkt) – Quader-Sandstein heller und etwas wärmer
      farbe = stein * (art == 17.0 ? vec3(1.85, 1.72, 1.66) : vec3(1.0)); rau = 0.9;
      // 23.12.: Schiff im Schatten 107/73/56 (1:0,68:0,52), Foto 118/96/91 (1:0,81:0,77) und Quader für Quader verschieden (Streuung 32
      // gegen 7): graurosa, einzelne Quader hell oder dunkel; dazu Himmelslicht auf der Nordseite
      if (johannis && art == 17.0) {
        float qr = floor(v / 0.42), ql = 0.75 + 0.7 * h21(vec2(qr, s * 7.0 + 1.0)); // dieselben Quader wie in sandstein()
        vec2 qz = vec2(floor(u / ql + h21(vec2(qr, 3.0 + s))), qr); float qh = h21(qz + s * 3.0 + 40.0);
        farbe *= vec3(1.0, 1.24, 1.42) * (qh < 0.18 ? 0.78 : qh > 0.82 ? 1.2 : 0.9 + 0.2 * h21(qz + 5.0));
        leuchten = farbe * 0.1 * nordlicht;
      }
      if (v < 0.85 && art == 17.0) farbe *= 0.82; // Sockel
      if (art == 18.0) farbe = mix(farbe, vec3(0.6, 0.33, 0.29), 0.22) * 1.12; // Foto: Achtecke heller, rötlicher als das Schiff
      if (art == 18.0 && (u < 0.2 || u > L - 0.2)) farbe = (stein * (1.12)); // Kantendienste
      if (nordrot) farbe = mix(farbe, vec3(0.42, 0.125, 0.095), 0.62) * (0.85 + 0.3 * h21(floor(vec2(u / 0.9, v / 0.42)) + s));
    } else if (art == 53.0) {
      // heller rosa Sandstein (Jacobi-Westfront, Foto)
      farbe = mix(stein, frisch ? vec3(0.78, 0.42, 0.42) : vec3(0.79, 0.47, 0.505), 0.82) * (1.08 + 0.08 * h21(vec2(floor(u / 0.9 + 0.5 * floor(v / 0.48)), floor(v / 0.48)) + s)); rau = 0.9; // Foto: kräftig rötlich (R:G ≈ 1:0,62), Quader leicht verschieden
      { float lz = fract(v / 0.48); if (min(lz, 1.0 - lz) < 0.03) farbe *= 0.86; } // Quaderlagen
      // Foto: unten an Pfeilern und Wand dunkel verwittert (Spritzwasser), nach oben unregelmäßig auslaufend, dazu senkrechte Laufspuren
      // (11.12. früh: Foto jacobi.jpg unten 160/115/118 gegen oben 182/134/136 – kaum dunkler und rosa, nicht braun → schwächer und rosa getönt)
      if (!frisch) farbe = mix(farbe * vec3(0.7, 0.6, 0.63), farbe, smoothstep(0.2, 1.8, v + 1.0 * (rauschen(vec2(u * 0.9, 3.0)) - 0.5)));
      else farbe *= mix(0.8, 1.0, smoothstep(0.0, 0.5, v)); // nur ein schmaler Sockelschmutz
      farbe *= 1.0 - 0.18 * smoothstep(0.6, 0.9, rauschen(vec2(u * 5.0, v * 0.25 + s)));
      if (!frisch) leuchten = farbe * 0.08 * nordlicht;
    } else if (art == 55.0) { farbe = ziegel(w, s) * vec3(1.39, 0.64, 0.89); rau = 0.65; // Jacobi: kühles Ziegelrot (Foto 166/91/93 und 198/119/115, vorher orange 193/124/87; Junkernschänke seit 11.12. eigener Ton 72)
    } else if (art == 19.0) { farbe = ziegel(w, s); rau = 0.75;
    } else if (art == 78.0) {
      // Spiegelndes Fensterglas (Foto aula.jpg): oben Himmel, unten dunkle Bäume mit unruhigem Rand; sohle/oben = Scheibe
      fKlein = false; fPortal = false; fLanz = false; fSchall = false; fRecht = false; fLat = false; fKreuz = false; fArkade = false;
      float gt = clamp((v - sohle) / max(0.3, oben - sohle), 0.0, 1.0), gu = vHausW.x * 0.9 + vHausW.z * 0.7;
      float laub = rauschen(vec2(gu * 1.1, v * 1.3)) * 0.65 + rauschen(vec2(gu * 5.0, v * 6.0)) * 0.35;
      vec3 himmel = mix(vec3(0.24, 0.31, 0.4), vec3(0.4, 0.5, 0.62), gt), baum = mix(vec3(0.045, 0.05, 0.045), vec3(0.13, 0.16, 0.08), rauschen(vec2(gu * 7.0, v * 8.0)));
      farbe = mix(baum, himmel, smoothstep(0.42, 0.56, laub + (gt - 0.5) * 0.55 + smoothstep(9.0, 20.0, v))); rau = 0.12; // über den Kronen nur noch Himmel
      leuchten = vec3(1.0, 0.75, 0.45) * uNacht * 0.3 * step(0.8, h21(floor(vec2(gu * 0.4, sohle)) + s * 31.0));
    } else if (art == 76.0) { farbe = vec3(0.72, 0.06, 0.42); rau = 0.4; // Magenta (Deckel der Göttinger Abfallbehälter, Foto weender.jpg)
    } else if (art == 75.0) {
      // Litfaßsäule: rundum hochkante Plakate (je Fläche eine Farbe, Bildblock und Schriftzeilen), schmale Stöße zwischen den Bahnen
      float bahn = floor(u / 0.94), lage = v < 1.55 ? 0.0 : 1.0; vec2 pid = vec2(bahn, lage) ; // je Bahn 0,94 m, zwei Lagen
      float hp = h21(pid + 1.7), hq = h21(pid);
      float bu = fract(u / 0.94); if (bu < 0.015 || bu > 0.985) { farbe = vec3(0.2); }
      vec3 grund = hq < 0.2 ? vec3(0.85, 0.12, 0.1) : hq < 0.38 ? vec3(0.95, 0.85, 0.2) : hq < 0.55 ? vec3(0.12, 0.25, 0.55) : hq < 0.7 ? vec3(0.92, 0.92, 0.88) : hq < 0.85 ? vec3(0.1, 0.1, 0.12) : vec3(0.3, 0.6, 0.35);
      float pv = fract((v - 0.35) / 1.2);
      if (!(bu < 0.015 || bu > 0.985)) farbe = grund * (0.92 + 0.08 * rauschen(w * 5.0 + v));
      vec3 kontrast = hq < 0.55 ? vec3(0.95, 0.93, 0.88) : hq < 0.7 ? vec3(0.8, 0.1, 0.12) : vec3(0.95, 0.8, 0.15);
      if (!(bu < 0.015 || bu > 0.985)) {
        // Bild: Kreis oder Rechteck in Kontrastfarbe mit Verlauf, je Plakat anders
        vec2 pc = vec2(bu - 0.5, pv - 0.55);
        if (hp > 0.5 && length(pc * vec2(1.0, 1.6)) < 0.3) farbe = mix(kontrast, grund * 0.5, smoothstep(0.0, 0.3, pc.y + 0.15));
        else if (hp > 0.2 && hp <= 0.5 && abs(pc.x) < 0.38 && abs(pc.y) < 0.2) farbe = mix(vec3(h21(pid + 2.0), h21(pid + 3.0), h21(pid + 4.0)), kontrast, 0.35 + 0.4 * bu);
        // Titel: zwei kräftige Balken oben, kurze Zeilen unten
        float lz = h21(pid + floor(pv * 12.0));
        if (pv > 0.8 && pv < 0.93 && bu > 0.1 && bu < 0.9 - 0.3 * lz && fract(pv * 15.0) < 0.62) farbe = kontrast;
        if (pv > 0.08 && pv < 0.22 && bu > 0.12 && bu < 0.88 - 0.35 * lz && fract(pv * 28.0) < 0.5) farbe = mix(farbe, kontrast * 0.9, 0.85);
      }
      if (pv < 0.02 || pv > 0.985) farbe *= 0.55;
      rau = 0.7;
    } else if (art == 74.0) { // Schirmstoff sandfarben (Bahnhofscafé, Foto bahnhof_front.jpg ~205/165/115)
      farbe = vec3(0.74, 0.55, 0.34) * (0.94 + 0.08 * rauschen(vec2(u * 3.0, v * 3.0)));
      if (abs(fract(u / 1.1) - 0.5) > 0.48) farbe *= 0.85; rau = 0.9;
    } else if (art == 73.0) { farbe = vec3(0.72, 0.03, 0.05); rau = 0.35; // Signalrot (DB-Schild Bahnhof, Foto)
    } else if (art == 79.0) { farbe = hohlpfanne(w, s) * vec3(0.56, 0.56, 0.68); rau = 0.8; // alte, nachgedunkelte Hohlpfannen (Rote Straße, Foto 118/82/75)
    } else if (art == 72.0) { farbe = hohlpfanne(w, s) * vec3(1.04, 0.6, 0.62); rau = 0.7; // rotbraun (Junkernschänke, Foto gemessen)
    } else if (art == 70.0) { farbe = ziegel(w, s) * vec3(0.72, 0.56, 0.54); rau = 0.8; // dunkel braunrot, verwittert (Brauweg 23, Foto)
    } else if (art == 87.0) { farbe = ziegel(w, s) * vec3(0.36, 0.56, 0.66); rau = 0.8; // dunkelbraune Biberschwänze (Institut für Ethnologie, Foto)
    } else if (art == 20.0) { farbe = schiefer(w, s); rau = 0.5;
    } else if (art == 21.0) { farbe = sandstein(w * vec2(0.8, 1.2), s, 1.08); rau = 0.85;
    } else if (art == 64.0) { farbe = vec3(0.9, 0.9, 0.87) * (0.95 + 0.06 * rauschen(w * 9.0)); rau = 0.35; // weiß lackiertes Eisen (Wirtshausschild)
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
    } else if (art == 59.0) {
      // heller grau-beiger Sandstein (Johannis-Nordvorhalle, Foto johannis_v7: 159/152/139), Quaderlagen
      // 11.12. vormittag: Wimperg im Foto johannis_v8 (Sonne) 176/161/152 – leicht rötlich, weniger gelb
      farbe = vec3(0.6, 0.548, 0.518) * (0.9 + 0.12 * h21(vec2(floor(u / 0.7 + 0.5 * floor(v / 0.4)), floor(v / 0.4)) + s) + 0.06 * rauschen(w * 9.0)); rau = 0.9;
      { float lz = fract(v / 0.4); if (min(lz, 1.0 - lz) < 0.025) farbe *= 0.84; }
      if (rosaq) farbe *= vec3(1.12, 0.86, 0.83);
      if (v < 0.6) farbe *= 0.8; // Spritzwasser am Sockel
    } else if (art == 56.0) {
      // Brunnenstein (Gänseliesel, Foto): hellgrauer, poröser Kalktuff mit feinen Lagerfugen
      // 11.12. abends: waagerechte Flächen (Stufe, Beckenrand) lasen sich mit den Lagerfugen als Holzbohlen – dort Rauschen aus der
      // Weltlage und Plattenfugen im Abstand 0,9 m statt Lagerfugen (runde11/becken_stufe_zoom.jpg)
      float flachB = abs(normalize(cross(dFdx(vHausW), dFdy(vHausW))).y);
      vec2 wb = flachB > 0.7 ? vHausW.xz : w;
      farbe = vec3(0.5, 0.48, 0.44) * (0.78 + 0.22 * rauschen(wb * 2.3 + s) + 0.12 * rauschen(wb * 23.0) - 0.1 * step(0.8, rauschen(wb * 41.0))); rau = 0.95; // Poren
      if (flachB > 0.7) { vec2 pf = fract(vHausW.xz / 0.9); if (min(min(pf.x, 1.0 - pf.x), min(pf.y, 1.0 - pf.y)) < 0.012) farbe *= 0.82; }
      else { float lz = fract(v / 0.42); if (min(lz, 1.0 - lz) < 0.02) farbe *= 0.85; }
    } else if (art == 24.0) {
      // Kalkbruchstein (Rathaus, Brunnen): hell grau-gelblich, Ecken und Sockel in rotem Sandstein
      float zeile = floor(v / 0.55), q = mod(zeile, 2.0) < 0.5 ? 0.8 : 0.45;
      // 12.12. Nacht (runde13/rathaus_wand_zoom.jpg): Foto-Wand (160,146,117), Spiel war (194,174,145) und die Steine zu groß –
      // kleinteiliger und einen Tick dunkler, Ton etwas grauer
      farbe = mix(bruchstein(w * 1.75, s) * vec3(1.3, 1.08, 0.92), vec3(0.62, 0.53, 0.42), 0.5) * vec3(1.4, 1.27, 1.08);
      // 12.12. früh (runde13/rathaus_wand_v4.jpg): Sandsteinteile im Foto hell orangebraun (153,113,84 bei Wand 162,147,118),
      // im Spiel dunkel-mauve (73,63,61 bei Wand 138,127,107) – deutlich heller und wärmer
      vec3 rt = vec3(1.75, 1.5, 1.15);
      if (L > 3.0 && (u < q || u > L - q)) farbe = (stein * (1.0)) * rt;
      if (kirchkalk) { farbe *= vec3(0.8, 0.89, 1.1); rt = vec3(1.55, 1.25, 1.12); }
      if (kirchkalk && L > 3.0 && (u < q || u > L - q)) farbe = stein * rt;
      if (graub) { farbe = mix(farbe, vec3(dot(farbe, vec3(0.34))), 0.6) * vec3(0.44, 0.42, 0.42); rt = vec3(1.2, 1.25, 1.25); if (u < q || u > L - q) farbe = mix(stein * rt, vec3(0.3, 0.28, 0.265), 0.75); }
      if (dtstein) { farbe = mix(farbe, vec3(dot(farbe, vec3(0.34))), 0.35) * vec3(0.7, 0.71, 0.76); rt = vec3(1.45, 1.5, 1.5); if (u < q || u > L - q) farbe = mix(stein * rt, vec3(0.46, 0.415, 0.375), 0.75); }
      if (v < 1.1 && L > 3.0) farbe = (stein * (0.9)) * rt * (v > 1.0 ? 1.25 : 1.0);
      rau = 0.92;
    } else if (art == 84.0) {
      // Neues Rathaus: Waschbeton-Tafeln mit senkrechten Rippen, dunkle Fugen je Geschoss, Wasserläufer
      float rippe = clamp(0.06 / max(fwidth(u), 0.0001), 0.0, 1.0), vf = fract(v / 3.2 + 0.03), uf = fract(u / 2.6);
      farbe = vec3(0.47, 0.445, 0.4) * (0.86 + 0.2 * rauschen(vec2(u * 0.5, v * 0.12) + s) + 0.08 * rauschen(w * 4.0));
      farbe *= 1.0 - 0.2 * rippe * smoothstep(0.55, 0.9, abs(fract(u / 0.16) * 2.0 - 1.0));
      if (vf < 0.012 || min(uf, 1.0 - uf) < 0.008) farbe *= 0.62;
      if (efeubeton) {
        // Hörsaalgebäude: bräunlicher Beton, wilder Wein hängt von der Dachkante herab
        farbe *= vec3(0.92, 0.86, 0.78); vec2 ep = vec2(vHausW.x + vHausW.z, vHausW.y);
        float wein = rauschen(ep * vec2(0.28, 0.13) + 3.0) * 0.75 + rauschen(ep * vec2(1.3, 0.8)) * 0.4 + clamp((v - 5.0) * 0.045, -0.2, 0.38), blatt = rauschen(ep * 9.0);
        if (wein + blatt * 0.16 > 0.84) farbe = mix(vec3(0.075, 0.115, 0.02), vec3(0.32, 0.37, 0.075), blatt * 0.75 + 0.25 * rauschen(ep * 2.0));
      }
      rau = 0.95;
    } else if (art == 86.0) {
      // Zentralbibliothek: waagerecht gewelltes, hellgraues Blech in 1,2 m hohen Bahnen
      float welle = clamp(0.05 / max(fwidth(v), 0.0001), 0.0, 1.0);
      farbe = vec3(0.4, 0.41, 0.415) * (0.95 + 0.08 * rauschen(w * 0.6 + s)) * (1.0 - 0.28 * welle * smoothstep(0.5, 1.0, abs(fract(v / 0.13) * 2.0 - 1.0)));
      if (fract(v / 1.2) < 0.015 || fract(u / 4.8) < 0.004) farbe *= 0.6;
      rau = 0.45;
    } else if (art == 83.0) {
      // Auditorium (Commons-Fotos): dunkelroter Quadersockel, Erdgeschoss aus geschichtetem Rotsandstein, darüber heller Kalkbruchstein
      if (v > 6.0) farbe = mix(bruchstein(w * 1.4, s) * vec3(1.3, 1.12, 1.0), vec3(0.62, 0.545, 0.45), 0.5) * vec3(1.14, 1.17, 1.24);
      else {
        float lage = floor(v / 0.34), stoss = floor(u / 0.8 + 0.5 * mod(lage, 2.0)); vec2 fu = vec2(fract(u / 0.8 + 0.5 * mod(lage, 2.0)), fract(v / 0.34));
        farbe = mix(vec3(0.4, 0.285, 0.25), vec3(0.53, 0.44, 0.375), clamp(rauschen(vec2(u * 0.3, v * 5.0) + s) * 0.7 + h21(vec2(stoss, lage) + s) * 0.45, 0.0, 1.0));
        if (v < 1.35) farbe = vec3(0.27, 0.15, 0.135) * (0.8 + 0.4 * h21(vec2(stoss, lage) + 3.0)) * (v > 1.22 ? 1.4 : 1.0);
        if (min(fu.y, 1.0 - fu.y) < 0.04 || min(fu.x, 1.0 - fu.x) < 0.015) farbe *= 0.72;
      }
      rau = 0.92;
    } else if (art == 82.0) {
      // Stadthalle: glasierte Keramikkacheln in Schwarz, Violett und Rotbraun (Commons, Stand 2024)
      vec2 kz = floor(vec2(u, v) / 0.62), kr = fract(vec2(u, v) / 0.62); float kn = h21(kz + s), km = h21(kz.yx + 7.3);
      farbe = kn < 0.28 ? vec3(0.06, 0.066, 0.1) : kn < 0.55 ? vec3(0.115, 0.1, 0.15) : kn < 0.82 ? vec3(0.15, 0.125, 0.165) : vec3(0.165, 0.1, 0.115);
      farbe *= 0.8 + 0.45 * km; if (min(min(kr.x, 1.0 - kr.x), min(kr.y, 1.0 - kr.y)) < 0.025) farbe *= 0.55;
      rau = 0.32;
    } else if (art == 25.0) {
      float welle = rauschen(w * 3.0 + vec2(0.0, s * 9.0)) * 0.6 + rauschen(w * 9.0) * 0.4;
      farbe = mix(vec3(0.07, 0.17, 0.19), vec3(0.2, 0.36, 0.38), welle); rau = 0.05;
    } else if (art == 26.0) {
      farbe = mix(vec3(0.12, 0.16, 0.14), vec3(0.27, 0.34, 0.29), rauschen(w * 14.0)) * (0.85 + 0.3 * rauschen(w * 40.0)); rau = 0.45;
    } else if (art == 28.0) {
      // dunkler, verwitterter Rotsandstein (Jacobiturm): Quader, schwarze Krusten in Flecken
      // Foto: gleichmäßig dunkel rotbraun, Krusten nur fein und in senkrechten Laufspuren, keine großen Flecken
      float kruste = smoothstep(0.55, 0.85, rauschen(vec2(w.x * 3.0, w.y * 0.35) + s * 3.0) * 0.6 + rauschen(w * 2.3) * 0.4);
      farbe = (stein * (0.7)) * mix(1.0, 0.68, kruste) * vec3(1.02, 0.9, 0.9);
      if (L > 3.0 && (u < 0.3 || u > L - 0.3)) farbe *= 1.12;
      if (russ) farbe = stein;
      rau = 0.95;
    } else if (art == 29.0) {
      // weißer Kalkputz mit Sandstein-Kanten und Sockel (Kirchenschiff)
      farbe = vec3(0.86, 0.83, 0.78) * (0.93 + 0.09 * rauschen(w * 1.7) + 0.03 * rauschen(w * 13.0));
      farbe *= 1.0 - 0.12 * smoothstep(2.5, 0.0, v); // Spritzwasser unten
      if (L > 2.5 && (u < 0.42 || u > L - 0.42)) farbe = (rosa * (0.95));
      if (v < 0.95) farbe = ((L > 2.5 ? rosa : stein) * (0.85)) * (v > 0.82 ? 1.2 : 1.0); // kleine Teile (Poller-Ring, Rathaus-Stäbe) wie vorher
      rau = 0.9;
    } else if (art == 30.0) {
      // Kupfer mit Patina, Stehfalze
      float falz = step(fract(u / 0.55), 0.06);
      farbe = mix(vec3(0.27, 0.48, 0.42), vec3(0.4, 0.62, 0.55), rauschen(w * 2.0)) * (1.0 - 0.25 * falz);
      farbe = mix(farbe, vec3(0.2, 0.22, 0.2), 0.3 * smoothstep(0.5, 0.9, rauschen(w * 0.8 + 5.0)));
      rau = 0.55;
    } else if (art == 31.0) {
      // Fachwerk (Junkernschänke): ochsenblutrote Balken, weiße Gefache, Sprossenfenster, Zierbänder
      // 11.12.: Balken im Spiel 165/79/65 gegen Foto 130/63/58 (runde10/js_nah.jpg) – dunkler und weniger orange
      vec3 holz = vec3(0.225, 0.056, 0.058) * (0.82 + 0.3 * rauschen(vec2(u * 0.5, v * 8.0)));
      vec3 gefach = vec3(0.91, 0.89, 0.84) * (0.94 + 0.06 * rauschen(w * 3.0));
      float eg = sohle, sh = 3.2;
      // Foto Barfüßerstraße: bunt gefasster Schmuck nur am Eckbau (dem Portal gegenüberliegendes Ende), sonst schlichtes Fachwerk
      // 22.12.: Südfront (Bits ARKADE+RECHTECK) und Portalflügel (ARKADE+KLEIN) nach Foto mit eigener Feldeinteilung
      bool fluegelP = fArkade && fKlein, ost = fPortal && !fArkade, sued = fArkade || ost;
      float qS = fluegelP ? 10.4 + L - u : ost ? max(0.0, oben > L * 0.5 ? u : L - u) : abs(u - oben);
      fRecht = false;
      bool deko = ost ? qS < 8.6 : sued ? qS < 5.3 : false;
      float st = v < eg ? 0.0 : 1.0 + floor((v - eg) / sh);
      float sv = v < eg ? v : mod(v - eg, sh), hS = v < eg ? eg : sh;
      float nF = max(1.0, floor(L / 1.2 + 0.5));
      float fw = L / nF, fi = floor(u / fw), fu = u - fi * fw;
      float pf = 0.12;
      vec4 fs = vec4(0.0);
      if (sued) { fs = ost ? feldOst(qS, st) : feldSued(qS, st); fw = fs.y - fs.x; fu = qS - fs.x; fi = fs.w; pf = 0.1; }
      bool staender = fu < pf || fu > fw - pf;
      bool schwelle = sv < 0.28 || sv > hS - 0.2;
      float hz = h21(vec2(fi, st + s * 11.0));
      // Foto: Fenster paarweise (zwei Felder), dazwischen zwei geschlossene Felder; ruhige Fußstreben statt Zickzack
      float m4 = mod(fi, 4.0);
      bool fenster = (abs(m4 - 1.0) < 0.5 || abs(m4 - 2.0) < 0.5) && !(st < 0.5 && hz < 0.25);
      // 19.12. Abend (runde26/junk_eg_foto.jpg gegen junk_eg_spiel.jpg): im schlichten Teil des Erdgeschosses sitzen die Gaststuben-
      // fenster in drei von vier Feldern dicht nebeneinander, ohne zufällige Lücken – vorher wirkte die Front als breite rote Bretterwand
      if (st < 0.5 && !deko) fenster = m4 > 0.5;
      if (st > 1.5) fenster = mod(fi, 2.0) > 0.5; // Foto: im 2. OG wechseln Fenster und weißes Feld
      if (sued) fenster = abs(fs.z - 1.0) < 0.5;
      // 12.12. (runde16/jk_fig_foto.jpg): am Eckbau sind die zwei geschlossenen Felder eine große weiße Tafel ohne Ständer dazwischen,
      // die Figuren stehen auf den Pilastern daneben (werkzeug: gaenseliesel.ts junkernfigur), nicht in den Feldern
      bool ecke1 = deko && st > 0.5 && st < 1.5 && !sued;
      bool mittelPfosten = (m4 < 0.5 && fu < fw * 0.5) || (m4 > 2.5 && fu >= fw * 0.5);
      // 12.12. Nacht: Erdgeschoss-Fenster im Foto erhöht (Brüstung ~1,2 m, wie innen in der Gaststube 1,32 m), vorher ab 0,75 m wie Ladenfenster
      // 13.12. (Foto junkernschaenke.jpg): im 2. OG kurze Fenster über hoher Brüstung mit Streben (Brüstung ~ halbe Geschosshöhe)
      float f0 = st < 0.5 ? 1.2 : st < 1.5 ? 0.95 : 1.62, f1 = hS - (st < 0.5 ? 0.5 : 0.42);
      if (ecke1 && sv > f0 - 0.08 && sv < f1 + 0.05 && mittelPfosten && (fu < pf || fu > fw - pf)) staender = false;
      farbe = gefach; rau = 0.85;
      bool riegel = abs(sv - (f0 - 0.05)) < 0.07 || abs(sv - (f1 + 0.05)) < 0.07;
      if (!fenster) {
        // Fußstrebe vom Ständerfuß schräg hoch zum Brüstungsriegel, von der Fenstergruppe weg geneigt
        float t = clamp((sv - 0.28) / max(f0 - 0.33, 0.2), 0.0, 1.0);
        float dx = (m4 < 0.5 ? (1.0 - t) : t) * (fw - 2.0 * pf) + pf;
        if (!sued && st < 1.5 && sv > 0.28 && sv < f0 - 0.1 && abs(fu - dx) < 0.075 * (1.0 + fw / max(f0, 0.5))) farbe = holz;
        if (riegel) farbe = holz;
        // 1. OG: eine große glatte weiße Tafel über beide geschlossenen Felder mit schmalem rotem Rahmen (Foto)
        if (ecke1 && sv > f0 && sv < f1 + 0.1) {
          float qx = m4 < 0.5 ? fu + fw : fu, rb = 0.16 + 0.03, ny = sv - f0 - 0.08, nh = f1 - f0 - 0.1;
          farbe = gefach;
          if ((abs(qx - rb - 0.025) < 0.025 || abs(qx - (2.0 * fw - rb - 0.025)) < 0.025 || abs(ny) < 0.025 || abs(ny - nh) < 0.025)
              && qx > rb && qx < 2.0 * fw - rb && ny > -0.03 && ny < nh + 0.03) farbe = holz * 0.85;
        }
      } else {
        float qx = fu - pf - 0.06, qw = fw - 2.0 * (pf + 0.06), qy = sv - f0, qh = f1 - f0;
        if (qy > 0.0 && qy < qh && qx > 0.0 && qx < qw) {
          // 22.12. (junkernschaenke.jpg): Rahmen und Sprossen aus hellem rotbraunem Holz, zwei Flügel mit je zwei Scheiben, kurze Fenster
          // zwei, hohe vier Reihen – vorher viele weiße Sprossen und bläulich spiegelndes Glas
          float nr = qh > 1.4 ? 4.0 : 2.0;
          bool rahmen = qx < 0.08 || qx > qw - 0.08 || qy < 0.08 || qy > qh - 0.08 || abs(qx - qw * 0.5) < 0.045 || (nr > 3.0 && abs(qy - qh * 0.5) < 0.045);
          bool sprosse = abs(abs(qx - qw * 0.5) - qw * 0.25) < 0.018 || (abs(fract(qy / qh * nr + 0.5) - 0.5) < 0.018 * nr / qh && qy > 0.1 && qy < qh - 0.1);
          if (rahmen) farbe = st < 0.5 ? vec3(0.4, 0.1, 0.085) : vec3(0.5, 0.23, 0.15);
          else if (sprosse) farbe = st < 0.5 ? vec3(0.36, 0.09, 0.08) : vec3(0.52, 0.26, 0.17);
          else { farbe = mix(vec3(0.045, 0.047, 0.045), vec3(0.15, 0.155, 0.15), qy / qh); rau = 0.24; leuchten = vec3(1.0, 0.72, 0.42) * uNacht * 0.45 * step(0.5, hz); }
        } else if (riegel) farbe = holz;
      }
      // Brüstung im ersten Obergeschoss: geschnitzte Fächerrosetten (Halbkreis mit Strahlen), bunt gefasst
      // sonst Brüstung mit weißen, auf der Spitze stehenden Dreiecken zwischen roten Streben (Foto)
      // 11.12.: Gesamtfoto zeigt unter den Fenstern glatte weiße Brüstungsfelder – V-Streben nur noch unter jedem vierten
      // geschlossenen Feld (vorher in jedem Feld: Fassade wirkte unruhig und zu rot)
      // 22.12.: im 2. OG unter jedem Feld eine Strebe, paarweise gegenläufig (Foto); im Flügel weiße Dreiecke zwischen roten Brettern
      if (st > 1.5 && sv > 0.28 && sv < f0 - 0.1) {
        float t = clamp((sv - 0.28) / (f0 - 0.38), 0.0, 1.0), sg = sued ? (mod(fi, 2.0) < 0.5 ? 1.0 : 0.0) : mod(fi, 2.0);
        if (sued && !ost && !fluegelP && fi > 4.5) sg = 1.0 - sg;
        if (fluegelP) { if (fi < 3.5) farbe = fenster && abs(fu - fw * 0.5) < t * fw * 0.5 - 0.04 ? gefach : holz * 1.1; }
        else if (fw > 0.9 && !(sued && !ost && abs(fi - 4.0) < 0.5)) { float dx = pf + mix(t, 1.0 - t, sg) * (fw - 2.0 * pf); if (abs(fu - dx) < 0.13) farbe = holz; }
        else if (fw > 0.9 && abs(fu - fw * 0.5) < 0.09) farbe = holz; // das Feld mit Doppelständer
      }
      if (!deko && !sued && st > 0.5 && st < 1.5 && sv > 0.28 && sv < f0 - 0.08 && !fenster && m4 < 0.5) {
        float t = (sv - 0.28) / max(f0 - 0.36, 0.2);
        if (abs(abs(fu - fw * 0.5) - t * (fw * 0.5 - pf)) < 0.07) farbe = holz;
      }
      // 11.12.: Foto junk_bruest_foto.jpg – Brüstung am Eckbau ist ein rotes Brett mit zwei Reihen kleiner weißer Dreiecke
      // (Kerbschnitt, nach unten und oben zeigend), darüber ein grüner Rankenfries mit bunten Blüten; vorher Fächerrosetten
      if (deko && st > 0.5 && st < 1.5 && sv > 0.28 && sv < f0 - 0.08) {
        float b0 = 0.28, b1 = f0 - 0.08, fr0 = b1 - 0.2;
        farbe = holz * 1.08;
        if (sv > fr0) {
          // Rankenfries: Grün, dunkle Wellenranke, bunte Blüten
          farbe = vec3(0.09, 0.2, 0.14) * (0.8 + 0.4 * rauschen(vec2(u * 6.0, sv * 6.0)));
          float wl = fr0 + 0.1 + 0.05 * sin(u * 12.0);
          if (abs(sv - wl) < 0.016) farbe = vec3(0.08, 0.16, 0.1);
          float bl = fract(u / 0.26);
          if (length(vec2((bl - 0.5) * 0.26, sv - wl)) < 0.035) farbe = h21(vec2(floor(u / 0.26), 5.0)) < 0.5 ? vec3(0.8, 0.62, 0.22) : vec3(0.75, 0.2, 0.14);
          if (sv > b1 - 0.02 || sv < fr0 + 0.02) farbe = holz * 0.8;
        } else {
          // zwei Reihen Dreiecke: obere zeigt nach unten, untere nach oben
          float zh = (fr0 - b0) * 0.5, zi = floor((sv - b0) / zh), zy = fract((sv - b0) / zh);
          float tx = fract(u / 0.14) - 0.5;
          float spitz = zi > 0.5 ? 1.0 - zy : zy;
          if (zy > 0.18 && zy < 0.82 && abs(tx) < 0.32 * (1.0 - (spitz - 0.18) / 0.64)) farbe = gefach * 0.97;
        }
      }
      if (sued && fs.z < 3.5 && (fs.z > 2.5 || (fs.z > 1.5 && !(deko && st < 1.5)))) farbe = holz * vec3(1.35, 1.6, 1.4) * (0.94 + 0.08 * step(0.9, fract(u / 0.19))); // rote Bretter
      if (staender || schwelle) farbe = holz;
      // Ständer im Eckbau (1. OG): bunt gefasste Schnitzstreifen – grün mit goldener Ranke, auf dem Streifen eine Figur
      if (deko && st > 0.5 && st < 1.5 && sv > f0 - 0.08 && sv < f1 + 0.05) {
        float pd = sued ? 0.13 : 0.16, px = fu < fw * 0.5 ? fu : fu - fw, pn = sued ? fi + step(fw * 0.5, fu) : floor((u + fw * 0.5) / fw);
        if (abs(px) < pd && !mittelPfosten) {
          farbe = vec3(0.075, 0.17, 0.13) * (0.75 + 0.5 * rauschen(vec2(u * 9.0, sv * 9.0))); // 22.12.: im Foto dunkles Grün, das Gold trägt
          if (abs(px - 0.08 * sin(sv * 13.0 + pn)) < 0.02) farbe = vec3(0.72, 0.56, 0.2);
          // gemalte Figuren auf dem Streifen lasen sich als flache Klötze (runde10/junk_st_nah.png) – stattdessen Blüten an der Ranke;
          // die plastischen Figuren (junkernfigur) stehen vor den Feldern
          float by = fract(sv / 0.32), bx = 0.08 * sin((floor(sv / 0.32) + 0.5) * 0.32 * 13.0 + pn);
          if (length(vec2(px - bx, (by - 0.5) * 0.32)) < 0.045) farbe = h21(vec2(pn, floor(sv / 0.32))) < 0.5 ? vec3(0.78, 0.22, 0.16) : vec3(0.88, 0.84, 0.76);
          if (abs(px) > pd - 0.025) farbe = holz;
        }
      }
      // Fotos junkernschaenke*.jpg: Erdgeschoss ochsenblutrot gestrichen (Bretter), nicht weiß ausgefacht; weiße Sockelfelder in geschlossenen Feldern
      bool egRot = st < 0.5 && farbe == gefach;
      if (egRot) {
        farbe = holz * vec3(1.75, 2.4, 1.96) * (0.95 + 0.08 * step(0.92, fract(u / 0.16))); // Anstrich verwittert, weniger satt als die Balken (Foto 146/88/80)
        if (!fenster && sv > 0.12 && sv < 0.52 && fu > pf + 0.12 && fu < fw - pf - 0.12) farbe = (sv < 0.16 || sv > 0.48 || fu < pf + 0.16 || fu > fw - pf - 0.16) ? holz * 0.8 : gefach;
        // Foto: im bunten Eckbereich sind die geschlossenen Felder große weiße Tafeln mit grauem Rankenornament oben
        if (deko && !fenster && sv > f0 && sv < f1 + 0.1 && fu > pf + 0.08 && fu < fw - pf - 0.08) {
          float tx = fu - fw * 0.5, ty = sv - f0;
          farbe = (sv < f0 + 0.04 || sv > f1 + 0.06 || fu < pf + 0.12 || fu > fw - pf - 0.12) ? holz * 0.8 : gefach;
          float ranke = abs(ty - (f1 - f0) * 0.85 + 0.12 * sin(tx * 9.0)) ;
          if (ranke < 0.018 && abs(tx) < fw * 0.36) farbe = vec3(0.42, 0.42, 0.44);
        }
      }
      // 19.12. Abend (Foto): unter jedem Erdgeschossfenster ein weißes Brüstungsfeld mit rotem Rahmen
      if (st < 0.5 && fenster && !deko && sv > f0 - 0.62 && sv < f0 - 0.14 && fu > pf + 0.08 && fu < fw - pf - 0.08)
        farbe = (sv < f0 - 0.57 || sv > f0 - 0.19 || fu < pf + 0.13 || fu > fw - pf - 0.13) ? holz * 0.8 : gefach;
      // Fenster im Erdgeschoss: Bleiverglasung (Rautenmuster) statt Sprossen
      if (st < 0.5 && fenster) {
        float qx = fu - pf - 0.06, qw = fw - 2.0 * (pf + 0.06), qy = sv - f0, qh = f1 - f0;
        if (qy > 0.07 && qy < qh - 0.07 && qx > 0.07 && qx < qw - 0.07 && abs(qx - qw * 0.5) > 0.035) {
          vec2 rr = vec2(qx / 0.11 + qy / 0.16, qx / 0.11 - qy / 0.16);
          if (min(abs(fract(rr.x) - 0.5), abs(fract(rr.y) - 0.5)) > 0.44) farbe = vec3(0.22, 0.2, 0.18);
        }
      }
      // Haustüren der Jüdenstraße: graublau gestrichen, Kassetten, kleines Oberlicht (Foto)
      if (ost && fs.z > 3.5 && st < 0.5 && v < 2.75 && fu > pf && fu < fw - pf) {
        float tu = (fu - pf) / (fw - 2.0 * pf), kk = fract(v / 0.72);
        farbe = v > 2.3 ? vec3(0.07, 0.08, 0.09) : vec3(0.2, 0.27, 0.31) * ((tu < 0.12 || tu > 0.88 || kk < 0.12) ? 0.72 : 1.0);
        if (abs(v - 2.3) < 0.05 || tu < 0.05 || tu > 0.95) farbe = vec3(0.24, 0.31, 0.35);
        rau = 0.6;
      }
      // Zierband unter der zweiten Auskragung: türkis mit goldenem Zickzack; bunte Medaillons am ersten Stockwerksbalken
      if (deko && st > 0.5 && st < 1.5 && sv > hS - 0.55 && sv < hS - 0.2) {
        // 11.12. abends, Foto (Ausschnitt jf): kein Zickzack, sondern eine Blattranke – blaugrüner Grund, grüner Wellenstiel,
        // abwechselnd nach oben/unten stehende Blätter, kleine helle Blüten, schmale Goldkanten oben und unten
        float zm = hS - 0.375, ph = u / 0.5 * 6.2832;
        farbe = vec3(0.1, 0.4, 0.5) * (0.9 + 0.2 * rauschen(w * 8.0));
        float st0 = zm + 0.05 * sin(ph);
        if (abs(sv - st0) < 0.014) farbe = vec3(0.12, 0.3, 0.16);
        float kb = floor(u / 0.25), lu = u - (kb + 0.5) * 0.25, lz = zm + 0.05 * sin((kb + 0.5) * 0.25 / 0.5 * 6.2832);
        float lv = sv - lz - (mod(kb, 2.0) < 0.5 ? 0.06 : -0.06);
        vec2 bl = vec2(lu * 0.8 + lv * 0.6, -lu * 0.6 + lv * 0.8);
        float el = length(bl / vec2(0.075, 0.03));
        if (el < 1.0) farbe = mix(vec3(0.2, 0.5, 0.26), vec3(0.36, 0.66, 0.34), smoothstep(0.0, 0.03, bl.y)) * (el > 0.8 ? 0.7 : 1.0);
        float bp = length(vec2(u - (kb + 1.0) * 0.25, sv - st0 + 0.0));
        if (bp < 0.028) farbe = bp < 0.011 ? vec3(0.85, 0.66, 0.22) : vec3(0.92, 0.9, 0.84);
        if (sv < hS - 0.52 || sv > hS - 0.23) farbe = vec3(0.78, 0.6, 0.22);
      }
      // 12.12. Nacht: Porträt-Medaillons nicht mehr hier gemalt – der vorkragende Stockwerksbalken verdeckte sie zur Hälfte; jetzt als
      // flache Scheiben auf der Balkenstirn über den Ständern (werkzeug/wahrzeichen.ts, junkern)
      // Erdgeschoss mit Bögen: rundbogige Tür-/Fensteröffnungen an den Bogenmitten
      // Steinportal mit Oberlicht (Foto Barfüßerstraße): Rundbogen aus Sandstein, Fächer-Oberlicht, graugrüne Flügeltür.
      // 13.12.: sitzt auf der kurzen Südseite (Barfüßerstraße, Bits ARKADE, oben = Ecke) im Bogen am fernen Ende von der Ecke –
      // dort ist auch die Tür (backen.ts); die Langseite (Jüdenstraße, Bit PORTAL) zeigt kein Portal mehr, oben steuert nur den Eckschmuck
      float portalU = fluegelP ? oben : -99.0; // 22.12.: im Westflügel, oben = Portalmitte
      if (portalU > -50.0 && st < 0.5) {
        vec2 p = vec2(u - portalU, v);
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
          farbe = (stein13 * (1.18)) * (d < 0.06 ? 0.7 : 1.0);
          if (p.y > kz && min(keil, 1.0 - keil) < 0.05) farbe *= 0.75;
          if (p.y > kz + bw && abs(p.x) < 0.16) farbe = (stein * (1.3));
          rau = 0.9;
        }
      }
      fPortal = false; fArkade = false; fKlein = false;
      // (13.12.: der einzelne Rundbogen der Südseite ist jetzt das Steinportal oben, kein zweiter Bogen mehr)
    } else if (art == 32.0) {
      farbe = vec3(0.225, 0.056, 0.058) * (0.8 + 0.3 * rauschen(vec2(u * 0.5, v * 8.0))); rau = 0.8; // wie Fachwerkbalken (11.12.)
    } else if (art == 33.0) {
      // Klassizismus (Aula): heller Sandsteinputz, Rustika im Erdgeschoss, roter Sockel und Gurt,
      // Sprossenfenster in Achsen von etwa 3,4 m. Bits: 1 Attikafenster, 8 Fries mit Inschrift, 16 Fenster (Mittelbau seit 22.12. als Geometrie)
      // 11.12.: Foto Erdgeschoss 225/205/184 (B:R 0,82), Spiel 215/209/195 (0,9) – Himmelslicht kühlt, Grundton wärmer
      vec3 creme = vec3(0.98, 0.84, 0.6) * (0.95 + 0.06 * rauschen(w * 2.1 + s * 5.0) + 0.03 * rauschen(w * 17.0));
      vec3 rotS = (stein * (1.08)) * vec3(1.08, 0.94, 0.94);
      vec3 hell = vec3(0.92, 0.86, 0.73);
      bool att = fKlein, pil = fSchall, fen = fRecht;
      fKlein = false; fPortal = false; fSchall = false; fRecht = false; fLanz = false; fKreuz = false; fArkade = false; fLat = false;
      float gurt = sohle, traufe = oben;
      float n = max(1.0, floor(L / 3.4 + 0.5)), sp = L / n, iu = floor(u / sp), cu = u - (iu + 0.5) * sp;
      farbe = creme; rau = 0.85;
      if (v < gurt) {
        // Rustika: Stoßfugen versetzt, Fugen vertieft
        float zl = floor(v / 0.43), fy = fract(v / 0.43); // Lagen 0,43 m, Steine 1,05 m (aula.jpg)
        float xu = u / 1.05 + 0.5 * mod(zl, 2.0), fx = fract(xu);
        float fuge = max(1.0 - smoothstep(0.012, 0.034, min(fy, 1.0 - fy) * 0.43), 1.0 - smoothstep(0.01, 0.028, min(fx, 1.0 - fx) * 1.05));
        farbe = creme * (0.96 + 0.07 * h21(vec2(floor(xu), zl) + s)) * (1.0 - 0.1 * smoothstep(0.7, 1.0, 1.0 - fy));
        farbe = mix(farbe, creme * 0.5, fuge * 0.8);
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
        float iy = v - (g0 + 0.98);
        if (iy > 0.0 && iy < 0.3 && L > 8.0) { float ins = inschrift(u - 0.6, iy, L - 1.2, 0.3); if (ins > 0.0) farbe = mix(hell, vec3(0.16, 0.14, 0.115), ins); }
      }
      // Fenster: Erdgeschoss, Hauptgeschoss, Attika
      if (fen && L > 2.4) {
        vec4 f1 = vec4(0.0);
        if (v < gurt) f1 = klassFenster(vec2(cu, v - 2.05), 1.28, gurt - 3.55, 3.0, vec2(iu, 1.0 + s * 9.0));
        else if (v > gurt + 0.68 && v < gurt + 4.4) f1 = klassFenster(vec2(cu, v - gurt - 1.25), 1.36, 2.8, 3.0, vec2(iu, 2.0 + s * 9.0));
        else if (att && v > gurt + 5.6 && v < traufe - 2.1) { float ah = clamp(traufe - 2.3 - (gurt + 5.95), 1.0, 1.75); f1 = klassFenster(vec2(cu, v - (traufe - 2.3 - ah)), 1.5, ah, 2.0, vec2(iu, 3.0 + s * 9.0)); } // Foto: Attikafenster breiter, bündig unter dem Gebälk
        if (f1.w > 0.5) { farbe = f1.rgb; rau = f1.w > 1.5 ? 0.08 : 0.6; if (f1.w > 1.5) leuchten = vec3(1.0, 0.75, 0.45) * uNacht * 0.4 * step(0.8, h21(vec2(iu, v * 0.2 + s * 31.0))); }
        // Verdachung über den Hauptgeschossfenstern der Flügel
        if (abs(cu) < 0.95 && v > gurt + 4.3 && v < gurt + 4.58) farbe = hell * (v < gurt + 4.37 ? 0.7 : 1.04);
      }
    } else if (art == 54.0) {
      // Empfangsgebäude Bahnhof (Rundbogenstil, Foto): ockerfarbene Sandsteinquader, Lisenen, Rundbogenfenster,
      // Gurtgesims über dem Erdgeschoss, Rundbogenfries unter der Traufe. sohle = Sohlbank Obergeschoss, oben = Traufe.
      // Bits: 2 Türen im Erdgeschoss, 8 Halle (Gurt bei sohle-0,9, große Fenster mit Pfosten), 16 Fenster
      bool tuer = fPortal, halle = fSchall, fen = fRecht, blende = fArkade, nische = fKreuz, hfront = fLat;
      fKlein = false; fPortal = false; fSchall = false; fRecht = false; fLanz = false; fKreuz = false; fArkade = false; fLat = false;
      float traufe = oben, gurt = 4.2;
      // 21.12. (bahnhof_front.jpg, 29,6 px je m): der Vorbau trägt über dem Fries eine glatte Attika von gut 0,7 m, dazwischen eine Zinklinie
      float tf = tuer && traufe > 6.0 ? traufe - 0.72 : traufe;
      vec3 ocker = vec3(0.71, 0.585, 0.44); // Foto bahnhof_front 191/174/156, Spiel vorher 196/184/158
      float zl = floor(v / 0.44), fy = fract(v / 0.44);
      float xu = u / (0.95 + 0.35 * h21(vec2(zl, 3.0))) + 0.5 * mod(zl, 2.0), fx = fract(xu);
      vec2 sid = vec2(floor(xu), zl);
      // 21.12.: im Foto wechseln die Steine deutlich (grau, ocker, einzelne rötlich) – vorher kaum zu unterscheiden
      float hs = h21(sid + s), ht = h21(sid + s + 11.0);
      vec3 stT = ht > 0.86 ? vec3(1.02, 0.9, 0.84) : ht < 0.3 ? vec3(0.94, 0.95, 0.97) : vec3(1.0);
      farbe = ocker * stT * (0.8 + 0.27 * hs) * (0.88 + 0.16 * rauschen(w * 0.6 + s * 4.0)) * (0.93 + 0.1 * rauschen(w * 9.0));
      // 12.12. Nacht: Foto zeigt die Quaderfugen als dunkle, schattige Linien (zurückliegender Mörtel), Lagerfuge kräftiger
      // als Stoßfuge – vorher helle Fuge mit 55 % Mischung, aus Fotoentfernung kaum zu sehen (runde11/bf_mitte_fuge.jpg)
      float fugeL = fy * 0.44 < 0.018 ? 1.0 : 0.0, fugeS = min(fx, 1.0 - fx) < 0.014 ? 1.0 : 0.0;
      farbe *= 1.0 - 0.3 * fugeL - 0.2 * fugeS * (1.0 - fugeL);
      if (fy * 0.44 > 0.018 && fy * 0.44 < 0.05) farbe *= 1.06; // Oberkante des Steins fängt Licht
      rau = 0.88;
      float n = max(1.0, floor(L / 3.7 + 0.5)), sp = L / n, iu = floor(u / sp), cu = u - (iu + 0.5) * sp;
      // Sockel
      if (v < 0.85) farbe = ocker * 0.72 * (v > 0.75 ? 1.15 : 1.0);
      // Lisenen an den Ecken und jeder zweiten Achsgrenze
      float bi = floor(u / sp + 0.5), pu = u - bi * sp;
      float wb = L * 0.27; // Hallenfront: Seitenfelder mit je zwei, Mitte mit drei Bogenfenstern, Lisenen an den Feldgrenzen
      bool lis = (hfront ? (u < 0.55 || u > L - 0.55 || abs(u - wb) < 0.58 || abs(u - L + wb) < 0.58)
        : (u < 0.55 || u > L - 0.55 || (mod(bi, 2.0) < 0.5 && abs(pu) < 0.3 && bi > 0.5 && bi < n - 0.5))) && L > 1.4;
      if (hfront) pu = u < L * 0.5 ? u - wb : u - L + wb;
      if (lis && v > 0.85) farbe = ocker * (1.06 + 0.05 * h21(vec2(zl, bi))) * ((pu > (hfront ? 0.5 : 0.24) || u > L - 0.06) ? 0.72 : 1.0);
      // Gurtgesims(e)
      float gz = halle ? sohle - 0.9 : gurt;
      if (!blende && abs(v - gz - 0.15) < 0.15) farbe = ocker * (v > gz + 0.24 ? 1.12 : v < gz + 0.05 ? 0.62 : 1.0);
      if (halle && abs(v - gurt - 0.12) < 0.12 && traufe > 9.0) farbe = ocker * (v < gurt + 0.04 ? 0.66 : 1.05);
      // Rundbogenfries und Traufgesims
      float fr0 = tf - 1.05;
      if (v > fr0 && v < tf - 0.5 && traufe > 3.0 && !hfront) {
        float bw = 0.56, bf = fract(u / bw) * bw - bw * 0.5, yy = v - fr0 - 0.12;
        float rr = length(vec2(bf, max(yy, 0.0)));
        farbe = ocker * 1.03;
        if (yy > 0.0 && rr < 0.2) farbe = ocker * 0.4;            // Schatten im Bögelchen (12.12.: 0,6 → 0,4)
        else if (yy > -0.02 && abs(rr - 0.225) < 0.03) farbe = ocker * 1.15;
        if (yy < 0.0 && abs(bf) > 0.2) farbe = ocker * 0.85;      // Konsölchen
      }
      // 11.12.: Foto – Attika der Hallenfront: Zickzackband, darüber Zwerggalerie aus kleinen Blendbögen auf Säulchen
      if (hfront && !lis && v > traufe - 2.05 && v < traufe - 0.5) {
        float ga = traufe - 1.75;
        if (v < ga) {
          float zz = abs(fract(u / 0.36) - 0.5) * 2.0, yz = (v - traufe + 2.05) / 0.3;
          farbe = ocker * (abs(yz - zz) < 0.22 ? 0.66 : 1.06);
        } else {
          float bw = 0.48, bf = fract(u / bw) * bw - bw * 0.5, yy = v - ga - 0.75;
          float rr = length(vec2(bf, max(yy, 0.0)));
          farbe = ocker * 1.04;
          if (v < ga + 0.12) farbe = ocker * (v < ga + 0.04 ? 0.7 : 1.12);                 // Sohlbank der Galerie
          else if (abs(bf) < 0.17 && (yy < 0.0 || rr < 0.17)) farbe = ocker * (0.3 + 0.1 * smoothstep(0.17, 0.05, abs(bf))); // Nische (12.12.: dunkler, im Spielbild kam 0,5 nur als 0,8 der Wand an)
          else if (yy > -0.02 && abs(rr - 0.2) < 0.03) farbe = ocker * 1.16;
          else if (abs(abs(bf) - 0.215) < 0.03 && yy < 0.0) farbe = ocker * 1.15;            // Säulchen
        }
      }
      if (v > tf - 0.5 && v < tf + 0.02) farbe = ocker * (v > tf - 0.14 ? 1.12 : v < tf - 0.42 ? 0.58 : v < tf - 0.3 ? 0.85 : 1.0);
      // 12.12. früh (runde13/bf_mitte_cmp.jpg): unter dem Kranzgesims sitzt im Foto eine Reihe kleiner Konsolen mit Schattenlücken
      if (v > tf - 0.42 && v < tf - 0.16 && traufe > 6.0) { float kf = fract(u / 0.38); farbe = kf > 0.58 ? ocker * 0.46 : ocker * (v < tf - 0.38 ? 0.8 : 1.08); }
      // Fenster: Erdgeschoss, Obergeschoss (Halle: große Bogenfenster mit Pfosten und Kämpfer)
      if (fen && L > 2.2 && !(lis && v > 0.85)) {
        float b = 0.0, f0 = 0.0, f1 = 0.0; float reihe = 0.0;
        // 11.12.: Frontfoto bahnhof_front.jpg – die eingeschossigen Verbindungsflügel (Portal-Bit, Traufe ~8 m) haben große
        // rechteckige Fenster mit weißem Sprossenraster (4 × 5, Kämpfer), darüber glatte Wand; Pavillons und Halle unten
        // ebenfalls Rechteckfenster, Rundbögen nur in der Fensterreihe oben an der Halle. Vorher überall Rundbogen und braune Türen.
        bool fluegel = tuer && traufe > 6.0;
        if (v < gurt - 0.2) { b = fluegel ? min(sp - 1.7, 1.6) : tuer ? 1.9 : 1.3; f0 = fluegel ? 0.95 : tuer ? 0.05 : 1.05; f1 = fluegel ? gurt - 0.1 : nische ? gurt - 1.45 : gurt - 0.55; reihe = 1.0; } // 13.12.: Flügelfenster schmaler, mehr Wand (bahnhof_front_nah.jpg: drei Scheiben breit)
        else if (halle && v > sohle - 0.6) { b = min(sp - 1.1, 2.3); f0 = sohle; f1 = traufe - 1.45; reihe = 3.0; }
        else if (!halle && !fluegel && v > gurt + 0.3 && v < traufe - 1.05) { b = 1.2; f0 = sohle; f1 = traufe - 1.6; reihe = 2.0; }
        if (hfront && reihe > 2.5) {
          // Foto: Seitenfelder zwei kleinere Bogenfenster etwas höher angesetzt, Mitte drei größere
          if (u < wb || u > L - wb) { float ub = u < wb ? u : u - L + wb, s2 = wb / 2.0; iu = floor(ub / s2) + (u < wb ? 0.0 : 10.0); cu = ub - (floor(ub / s2) + 0.5) * s2; b = min(s2 - 0.8, 0.98); f0 = sohle + 0.35; f1 = f0 + b * 1.5; } // 12.12.: Foto Sohlbänke auf einer Höhe, Seitenfenster ~0,72 so hoch wie die Mitte
          else { float uc = u - wb, s3 = (L - 2.0 * wb) / 3.0; iu = floor(uc / s3) + 5.0; cu = uc - (floor(uc / s3) + 0.5) * s3; b = min(s3 - 0.55, 1.3); f0 = sohle + 0.35; f1 = f0 + b * 1.75; }
        }
        if (b > 0.0 && f1 - f0 > b * 0.6) {
          vec2 p = vec2(cu, v - f0);
          float r = b * 0.5, kz = (f1 - f0) - r, H = f1 - f0;
          bool bogen = reihe > 2.5;
          float d = bogen ? (p.y < kz ? max(abs(p.x) - r, -p.y) : length(p - vec2(0.0, kz)) - r) : max(abs(p.x) - r, max(-p.y, p.y - H));
          vec2 fid = vec2(iu, reihe + s * 7.0);
          if (d < 0.0) {
            // 21.12. (runde33/bf0_cmp.jpg, Kamera genau am Fotostandort): Glas im Foto dunkel und neutral, Rahmen und Sprossen breit und
            // hell – vorher spiegelte es blau (rau 0,08) und die 4-cm-Sprossen verschwanden aus 25 m
            vec3 glas = mix(vec3(0.035, 0.037, 0.036), vec3(0.11, 0.115, 0.11), smoothstep(0.0, f1 - f0, p.y)) + 0.04 * h21(fid);
            bool rahmen = abs(abs(p.x) - r) < 0.09 || p.y < 0.09 || abs(p.x) < 0.05 || abs(p.y - kz) < 0.06;
            if (reihe > 2.5 && hfront && p.y > kz) {
              // 11.12. abends, Foto bf_foto_bogen.jpg: Bogenfeld über dem Kämpfer mit Strahlensprossen (Fächer), darunter tiefe Laibung
              float an = atan(p.x, p.y - kz), le = length(p - vec2(0.0, kz)), st = abs(fract(an / 0.785398 + 0.5) - 0.5) * 0.785398;
              rahmen = rahmen || le * sin(st) < 0.04 || abs(le - r * 0.3) < 0.04;
            } else if (reihe > 2.5) rahmen = rahmen || abs(abs(p.x) - r / 3.0) < 0.05 || abs(fract(p.y / 0.9) - 0.5) > 0.47;
            else if (bogen) rahmen = rahmen || (p.y < kz && abs(fract(p.y / (kz / 3.0)) - 0.5) > 0.475);
            else {
              float nc = fluegel ? 3.0 : 2.0, nr = fluegel ? 5.0 : 3.0, kae = H * 0.72;
              rahmen = abs(abs(p.x) - r) < 0.11 || p.y < 0.11 || p.y > H - 0.11 || abs(p.y - kae) < 0.09
                || abs(fract((p.x + r) / (b / nc)) - 0.5) > 0.5 - 0.034 * nc / b
                || (p.y < kae ? abs(fract(p.y / (kae / (nr - 1.0))) - 0.5) > 0.5 - 0.03 * (nr - 1.0) / kae : false);
            }
            if (tuer && reihe < 1.5 && !fluegel) {
              // Foto bahnhof_front.jpg: automatische Glasschiebetüren in dunklem Metallrahmen, darüber ein Oberlicht
              farbe = mix(glas, vec3(0.12, 0.11, 0.1), 0.35) * 0.9; rau = 0.12;
              if (abs(abs(p.x) - r) < 0.09 || abs(p.x) < 0.05 || p.y < 0.1 || abs(p.y - (H - 0.55)) < 0.06 || p.y > H - 0.08) { farbe = vec3(0.2, 0.21, 0.22); rau = 0.4; }
              leuchten = vec3(1.0, 0.85, 0.6) * uNacht * 0.6 * step(p.y, H - 0.6);
            } else if (rahmen) { farbe = vec3(0.95, 0.94, 0.9); rau = 0.5; }
            else { farbe = glas; rau = 0.24; leuchten = vec3(1.0, 0.76, 0.45) * uNacht * 0.4 * step(0.55, h21(fid + 3.0)); }
          } else if (bogen && hfront && d < 0.5 && p.y > -0.16) {
            // 11.12. abends, Frontfoto Mitte: jedes Bogenfenster der Hallenfront sitzt in einem profilierten Gewände –
            // Schattenkante an der Laibung, heller Bogenstein-Rahmen mit Fugen im Bogen, dunkle Profilkante außen, Sohlbank unten.
            // 20:20 nach Foto bf_foto_bogen.jpg: zwei gestufte Bogenringe (innen hell, Rille, außen) bis ~1,7 r, Laibung im Bogen tiefer
            // verschattet; die Ringe benachbarter Fenster stoßen in der Mitte aneinander wie im Foto
            float keil = fract(atan(p.x, p.y - kz) / 0.2 + 0.5); bool fuge = p.y > kz && min(keil, 1.0 - keil) < 0.06;
            if (p.y < 0.0) farbe = ocker * (p.y < -0.12 ? 0.6 : 1.16);
            else if (d < 0.1) farbe = ocker * (p.y > kz ? 0.36 : 0.5);
            else if (d < 0.25) farbe = ocker * (fuge ? 0.8 : 1.12);
            else if (d < 0.3) farbe = ocker * (p.y > kz - 0.2 ? 0.52 : 0.62);
            else if (d < 0.46) farbe = ocker * (fuge ? 0.82 : 1.05);
            else farbe = ocker * 0.64;
          } else if (!bogen && nische && reihe < 1.5 && p.y > -0.05 && abs(p.x) < r + 0.6 && length(vec2(p.x, max(p.y - H, 0.0))) < r + 0.6) {
            // Foto bahnhof_front.jpg: Pavillon-Erdgeschoss – das innere Fenster sitzt in einer Rundbogennische mit Rosette im Bogenfeld
            float R = r + 0.35, dn = length(vec2(p.x, max(p.y - H, 0.0)));
            if (dn > R) { float keil = fract(atan(p.x, p.y - H) / 0.24); farbe = ocker * 1.1 * (p.y > H && min(keil, 1.0 - keil) < 0.07 ? 0.74 : 1.0); }
            else if (p.y > H) {
              farbe = ocker * 0.86;
              float ro = length(p - vec2(0.0, H + R * 0.48));
              if (ro < 0.24) farbe = ocker * (ro < 0.09 ? 0.7 : abs(ro - 0.18) < 0.025 ? 0.66 : 1.15);
            } else farbe = ocker * 0.78; // Laibung der Nische
          } else if (!bogen && p.y > H && p.y < H + 0.34 && abs(p.x) < r + 0.2) {
            // gerader Sturz mit Schlussstein, im Obergeschoss der Pavillons mit vorkragender Verdachung (Foto)
            farbe = ocker * (abs(p.x) < 0.16 ? 1.2 : 1.08);
            if (reihe > 1.5 && p.y > H + 0.22) farbe = ocker * 1.18;
            if (reihe > 1.5 && p.y < H + 0.27 && p.y > H + 0.2) farbe = ocker * 0.62;
          } else if (bogen && d < 0.24 && p.y > kz) {
            // Bogensteine mit Fugen, Schlussstein
            float a = atan(p.x, p.y - kz), keil = fract(a / 0.26);
            farbe = ocker * 1.1 * (min(keil, 1.0 - keil) < 0.06 ? 0.75 : 1.0);
            if (abs(p.x) < 0.14) farbe = ocker * 1.2;
          } else if (d < 0.2 && p.y > 0.0) {
            farbe = ocker * 1.06 * (p.x > 0.0 ? 0.8 : 1.0);
          } else if (p.y < 0.0 && p.y > -0.2 && abs(p.x) < r + 0.24 && (!tuer || fluegel)) {
            farbe = ocker * (p.y < -0.15 ? 0.6 : 1.12); // Sohlbank
          }
        }
      }
      // 21.12.: unter dem Vordach liegt im Foto alles in tiefem Schatten, zur Decke hin am dunkelsten
      if (blende && v < 3.7) farbe *= mix(0.6, 0.3, smoothstep(0.3, 3.2, v));
      // 11.12.: Frontfoto bahnhof_front.jpg – über dem Vordach zwei Blendbögen: Bogensteine, darüber ein Fächer aus Strahlquadern,
      // im Bogenfeld eine Steinrosette (links rötlich gefasst); dazwischen die Wanduhr
      if (blende && v > gurt - 0.05 && v < tf - 1.07) {
        float vs = gurt, rb = min(L * 0.145, 1.12); // 21.12.: Bögen kleiner und tiefer, Uhr auf 4,75 m (vorher 5,3 m)
        for (int k = 0; k < 2; k++) {
          float cxb = L * (k == 0 ? 0.26 : 0.74);
          vec2 q = vec2(u - cxb, v - vs);
          float dq = length(q), an = atan(q.x, q.y);
          if (q.y > 0.0 && dq < rb + 0.95) {
            if (dq < rb) {
              farbe = (k == 0 ? mix(ocker, vec3(0.72, 0.45, 0.36), 0.55) : ocker * 0.95) * (0.95 + 0.05 * rauschen(q * 6.0));
              float ro = length(q - vec2(0.0, rb * 0.42));
              if (ro < 0.3) farbe = ocker * (ro < 0.12 ? 0.75 : abs(ro - 0.22) < 0.03 ? 0.7 : 1.18);
            } else if (dq < rb + 0.26) {
              float keil = fract(an / 0.2);
              farbe = ocker * 1.12 * (min(keil, 1.0 - keil) < 0.07 ? 0.66 : 1.0);
              if (dq < rb + 0.05) farbe = ocker * 0.45; else if (dq > rb + 0.2) farbe = ocker * 0.6; // Schattenkanten des Bogens
            } else {
              float st = fract(an / 0.13);
              farbe = ocker * (1.02 + 0.06 * h21(vec2(floor(an / 0.13), float(k))));
              if (min(st, 1.0 - st) < 0.06) farbe = ocker * 0.76;
            }
          }
        }
        // Wanduhr zwischen den Bögen: weißes Zifferblatt, dunkler Ring, Zeiger auf zwanzig vor fünf
        vec2 cq = vec2(u - L * 0.5, v - (vs + 0.55));
        float cr = length(cq);
        if (cr < 0.46) {
          farbe = cr > 0.4 ? vec3(0.15, 0.15, 0.16) : vec3(0.92, 0.92, 0.9);
          float ca = atan(cq.x, cq.y);
          if (cr > 0.3 && cr < 0.38 && min(fract(ca / 0.5236), 1.0 - fract(ca / 0.5236)) < 0.06) farbe = vec3(0.1);
          vec2 h1 = vec2(sin(4.6), cos(4.6)), h2 = vec2(sin(4.19), cos(4.19));
          if (abs(cq.x * h1.y - cq.y * h1.x) < 0.025 && dot(cq, h1) > 0.0 && cr < 0.34) farbe = vec3(0.08);
          if (abs(cq.x * h2.y - cq.y * h2.x) < 0.035 && dot(cq, h2) > 0.0 && cr < 0.22) farbe = vec3(0.08);
          rau = 0.3;
        }
      }
    } else if (art == 35.0) {
      // heller Werkstein (Gesimse, Stufen, Akroterien)
      farbe = vec3(0.97, 0.89, 0.74) * (0.93 + 0.08 * rauschen(w * 2.0) + 0.03 * rauschen(w * 15.0)); rau = 0.8;
    } else if (art == 38.0) {
      // weißer Putz (Rundturm am Busbahnhof, Pergola). Bits: 16 Glasband über die Facette bis oben, 1 kleines Fenster bei sohle
      bool glasB = fRecht, klein = fKlein;
      fRecht = false; fKlein = false; fPortal = false; fLanz = false; fSchall = false; fKreuz = false; fArkade = false; fLat = false;
      farbe = vec3(0.9, 0.9, 0.88) * (0.95 + 0.05 * rauschen(w * 1.5) + 0.02 * rauschen(w * 13.0)); rau = 0.8;
      farbe *= 1.0 - 0.1 * smoothstep(1.2, 0.0, v);
      if (glasB && v > 0.3 && v < oben + 0.12) {
        float tr = fract((v - 0.3) / 1.78);
        // ein Band = zwei Facetten: der Stoß in der Mitte ist der Mittelpfosten
        // seit 12.12. ein Band je Facette: Mittelpfosten in der Facette, Glas durchgehend dunkel (Foto), oben nur leicht heller
        bool rahmen = u < 0.06 || u > L - 0.06 || abs(u - L * 0.5) < 0.03 || tr < 0.04 || v > oben;
        farbe = rahmen ? vec3(0.22, 0.24, 0.25) : mix(vec3(0.05, 0.06, 0.075), vec3(0.13, 0.15, 0.17), smoothstep(0.0, oben, v));
        // 12.12. (runde15/zob_turm_v1.jpg): Rauheit 0,08 spiegelte den hellen Himmel, Bänder lasen sich hellgrau – im Foto dunkel
        rau = rahmen ? 0.5 : 0.32;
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
      // Pflasterlinie der Fußgängerzone (Foto marktplatz.jpg): zwei Reihen kleiner dunkler Granitsteine, helle Fugen
      vec2 pg = vec2(u / 0.2, v / 0.19); pg.x += 0.5 * mod(floor(pg.y), 2.0); vec2 fg = fract(pg);
      farbe = vec3(0.27, 0.265, 0.26) * (0.75 + 0.45 * h21(floor(pg))) * (0.9 + 0.15 * rauschen(vec2(u, v) * 9.0));
      if (min(fg.x, fg.y) < 0.07) farbe = vec3(0.5, 0.49, 0.47);
      rau = 0.75;
    } else if (art == 47.0) {
      // Blumen: bunte Töpfe auf Grün
      vec2 pb = vec2(u / 0.22, v / 0.18); float hb = h21(floor(pb));
      vec3 bl = hb < 0.25 ? vec3(0.8, 0.12, 0.2) : hb < 0.45 ? vec3(0.95, 0.75, 0.15) : hb < 0.6 ? vec3(0.85, 0.4, 0.6) : hb < 0.7 ? vec3(0.95, 0.95, 0.9) : vec3(0.2, 0.4, 0.12);
      farbe = bl * (0.75 + 0.3 * rauschen(vec2(u, v) * 20.0)); rau = 0.9;
    } else if (art == 65.0) {
      // Pflanzkasten (Junkernschänke): dunkel gebeizte waagrechte Latten mit dunklen Fugen, Eckpfosten an den Modulenden
      float lv = fract(v / 0.15);
      // Ton nach Foto (Median 59/46/42 im Sonnenlicht): dunkler und weniger gelb als die erste Fassung (0,24/0,15/0,09)
      // 12.12. (runde14/jk_detail.jpg): im Spiel 28/26/26 gegen Foto 47/36/34 – heller und wärmer
      farbe = vec3(0.16, 0.105, 0.085) * (0.8 + 0.3 * rauschen(vec2(u * 1.5, v * 40.0)) + 0.1 * h21(vec2(floor(v / 0.15), floor(u / 1.2))));
      if (lv < 0.12) farbe *= 0.35;
      if (u < 0.06 || u > L - 0.06) farbe *= 0.75;
      rau = 0.85;
    } else if (art == 66.0) {
      // Geranien: rote Blütendolden, dazwischen dunkleres Rot und etwas Grün
      float gb = rauschen(w * 30.0) * 0.6 + rauschen(w * 70.0) * 0.4;
      farbe = gb < 0.32 ? vec3(0.12, 0.25, 0.08) : mix(vec3(0.55, 0.04, 0.06), vec3(0.92, 0.12, 0.12), gb);
      rau = 0.9;
    } else if (art == 48.0) {
      // Markise: rot-weiß gestreift
      farbe = fract(u / 0.5) < 0.5 ? vec3(0.72, 0.12, 0.1) : vec3(0.93, 0.9, 0.85); rau = 0.85;
    } else if (art == 52.0) {
      // Kugelglas der Fußgängerzone: warm milchig, oben heller
      fKlein = false; fPortal = false; fLanz = false; fSchall = false; fRecht = false; fLat = false; fKreuz = false; fArkade = false;
      // Foto Weender (nahe Kugel 152/114/87, Verhältnis 1:0,75:0,57): bernsteinfarben, oben cremig; vorher fast weiß (219/210/192)
      farbe = mix(vec3(0.66, 0.36, 0.2), vec3(0.76, 0.52, 0.32), clamp(v / 0.7, 0.0, 1.0)); rau = 0.55;
      // 12.12. früh: Opalglas streut – ein Teil des Lichts kommt von innen, das glättet die Facetten der 16-Eck-Kugel (vorher hart
      // hell/dunkel je Fläche); nachts leuchtet die Kugel (vorher blieb sie dunkel)
      leuchten = farbe * 0.16 + vec3(1.0, 0.78, 0.5) * uNacht * 0.9;
    } else if (art == 51.0) {
      // Ladenmarkise: Farbe aus dem Stil, je nach Laden einfarbig oder mit cremefarbenen Streifen, ausgeblichen
      fKlein = false; fPortal = false; fLanz = false; fSchall = false; fRecht = false; fLat = false; fKreuz = false; fArkade = false;
      float breite = vStil.a < 0.7 ? 0.5 : 0.32;
      farbe = (vStil.a < 0.35 || fract(u / breite) < 0.5) ? vStil.rgb : vec3(0.9, 0.87, 0.8);
      farbe *= 0.88 + 0.12 * rauschen(vec2(u, v) * 3.0);
      rau = 0.85;
    } else if (art == 67.0) {
      // Putz in eigener Farbe (Brauweg 23/25: heller Putz, Faschen und Gesimse beige bzw. ocker; Farbe aus dem Stil)
      fKlein = false; fPortal = false; fLanz = false; fSchall = false; fRecht = false; fLat = false; fKreuz = false; fArkade = false;
      farbe = vStil.rgb * (0.93 + 0.07 * rauschen(vec2(u, v) * 1.3) + 0.03 * rauschen(vec2(u, v) * 11.0));
      farbe *= 1.0 - 0.07 * smoothstep(0.6, 0.0, v); // Spritzwasser unten
      rau = 0.88;
      // 23.12. (Abhakliste: Rathausfenster ohne Spiegelung): Scheiben der Kreuzstockfenster tragen genau die Farben DUNKELGLAS/HELLGLAS
      // aus wahrzeichen.ts. Statt mattem Putzgrau spiegeln sie: Blickrichtung an der Scheibe gespiegelt, unten die Häuserzeile
      // gegenüber, darüber Himmel; rau 0,06 holt dazu die Umgebungsspiegelung (relief.ts glasig). Pfosten und Riegel auch im Bild,
      // weil die gebauten Stäbe an den meisten Fenstern hinter der Scheibe verschwinden
      bool glasD = distance(vStil.rgb, vec3(0.16, 0.175, 0.19)) < 0.006, glasH = distance(vStil.rgb, vec3(0.29, 0.305, 0.315)) < 0.006;
      if ((glasD || glasH) && abs(nF.y) < 0.3) {
        float sp = L > 1.5 ? 3.0 : L > 0.9 ? 2.0 : 1.0, feld = u / L * sp, fi = floor(feld), fx = (fract(feld) - 0.5) * L / sp, y = vHausW.y;
        float rg = min(min(abs(y - 20.15), abs(y - 21.45)), min(abs(y - 15.3), abs(y - 17.65))); // Riegelhöhen über null wie in kreuzstock()
        float rand = min(fract(feld), 1.0 - fract(feld)) * L / sp; bool innen = feld > 0.5 && feld < sp - 0.5;
        vec2 scheibe = vec2(fi, floor(y / 0.43)); // Flügelscheiben sitzen nie ganz eben: jede spiegelt eine Spur anders
        vec3 blick = reflect(-Vw, normalize(nF + vec3(0.0, 0.05 * (h21(scheibe + s) - 0.5), 0.0) + 0.05 * (h21(scheibe + 7.0) - 0.5) * vec3(-nF.z, 0.0, nF.x)));
        float az = atan(blick.x, blick.z), first = 0.2 + 0.1 * rauschen(vec2(az * 9.0, 1.0)) + 0.05 * step(0.5, fract(az * 5.0)), hoch = blick.y;
        vec3 himmel = mix(vec3(0.5, 0.55, 0.6), vec3(0.24, 0.34, 0.48), smoothstep(0.15, 0.8, hoch)) * (0.8 + 0.4 * rauschen(vec2(az * 3.0, hoch * 6.0)));
        vec3 haus = mix(vec3(0.05, 0.048, 0.045), vec3(0.17, 0.15, 0.125), rauschen(vec2(az * 14.0, hoch * 25.0)));
        farbe = mix(haus, himmel, smoothstep(first - 0.015, first + 0.015, hoch)) * (glasH ? 0.8 : 0.55) + vec3(0.012);
        if (abs(fx) > L / sp * 0.3 && h21(vec2(fi, floor(y / 3.0)) + s) > 0.45) farbe = mix(farbe, vec3(0.4, 0.39, 0.36), glasH ? 0.35 : 0.12); // Gardinen, oben mehr
        farbe *= 1.0 - uNacht * 0.75; rau = 0.06;
        if ((rand < 0.065 && innen) || rg < 0.065) { farbe = vec3(0.6, 0.335, 0.225) * (rg > 0.045 && rand > 0.045 ? 0.7 : 1.0); rau = 0.88; }
      }
    } else if (art == 90.0) {
      // Bruchstein in eigener Farbe (Albanikirchhof 4–6, Theaterstraße 8): Steinbild wie Johannis, Ton aus dem Stil
      fKlein = false; fPortal = false; fLanz = false; fSchall = false; fRecht = false; fLat = false; fKreuz = false; fArkade = false;
      float hb = dot(bruchstein(vec2(u, v) * 0.9, s), vec3(0.34)) / 0.5; vec2 bq = floor(vec2(u / 0.52, v / 0.3));
      farbe = vStil.rgb * clamp(pow(hb, 1.9), 0.45, 1.75) * mix(vec3(1.0), vec3(1.12, 0.95, 0.88), h21(bq + s) * 0.8);
      farbe *= 1.0 - 0.12 * smoothstep(0.6, 0.0, v); rau = 0.95;
    } else if (art == 68.0) {
      // Backstein im Läuferverband (Garage, Mauer am Brauweg), Steinfarbe aus dem Stil, helle Fugen
      fKlein = false; fPortal = false; fLanz = false; fSchall = false; fRecht = false; fLat = false; fKreuz = false; fArkade = false;
      // 23.12. (Abhakliste: Backsteinfugen flimmern von weitem): Fugen nicht mehr hart per step() und ab 8–26 m pauschal abgeblendet,
      // sondern je Bildpunkt als Fugenanteil gemittelt (Kastenfilter über fwidth) – kein Treppen- und Moiréflimmern bei Bewegung, und
      // das Fugenbild bleibt so weit sichtbar, wie es der Bildschirm auflöst. Steinweise Helligkeit verschwindet, bevor ein Stein unter
      // zwei Bildpunkte fällt (sonst springt das Rauschen von Bild zu Bild)
      float vy = v / 0.075, zl = floor(vy), xs = u / 0.25 + 0.5 * mod(zl, 2.0);
      vec2 fw = vec2(fwidth(u / 0.25), fwidth(vy)) * 1.4 + 1e-4;
      float fuge = 1.0 - (1.0 - fugenanteil(vy, 0.15, fw.y)) * (1.0 - fugenanteil(xs, 0.05, fw.x));
      float nah = 1.0 - smoothstep(0.3, 0.75, max(fw.y, fw.x * 3.33));
      vec3 st = vStil.rgb * (0.97 + nah * (0.3 * h21(vec2(floor(xs), zl)) - 0.15)), fu = vStil.r > 0.7 ? vStil.rgb * 0.62 : vec3(0.72, 0.7, 0.66); // gelbe Klinker (Barfüßerstraße 11): dunkle schmale Fugen
      farbe = mix(st, fu, fuge) * (0.92 + 0.08 * rauschen(vec2(u, v) * 3.0));
      rau = 0.9;
    } else if (art == 69.0) {
      // Fensterglas: dunkel, oben etwas Himmel, leichte Spiegelung
      fKlein = false; fPortal = false; fLanz = false; fSchall = false; fRecht = false; fLat = false; fKreuz = false; fArkade = false;
      farbe = mix(vec3(0.05, 0.06, 0.08), vec3(0.3, 0.36, 0.42), smoothstep(0.2, 1.0, fract(v / 1.8)) * 0.6) + 0.04 * rauschen(vec2(u, v) * 4.0);
      rau = 0.15;
    } else if (art == 49.0) {
      // Autolack: Farbe aus dem Stil, staubig, unten Dreck, Zierleiste
      fKlein = false; fPortal = false; fLanz = false; fSchall = false; fRecht = false; fLat = false; fKreuz = false; fArkade = false;
      farbe = vStil.rgb * (0.82 + 0.18 * rauschen(vec2(u, v) * 2.0));
      // dunkler Lack (Leuchtenmasten, schwarze Autos) nimmt weniger grauen Staub an – Mast las sich sonst mittelgrau
      farbe = mix(farbe, vec3(0.32, 0.29, 0.25), (0.22 * smoothstep(0.55, 0.15, v) + 0.1 * rauschen(vec2(u, v) * 9.0)) * mix(0.25, 1.0, smoothstep(0.1, 0.25, max(vStil.r, max(vStil.g, vStil.b)))));
      if (abs(v - 0.62) < 0.025) farbe *= 0.55;
      rau = 0.45;
      if (vStil.r < 0.12 && vStil.g < 0.09 && vStil.b < 0.07 && vStil.g < vStil.r + 0.01) {
        // ausgebranntes Wrack: Ruß fast schwarz, darin Rostflecken und ausgeblichene graue Asche-Stellen
        // (erste Fassung mit großen hellen Rostflecken las sich wie Tarnmuster – runde9/wrack_v1.jpg)
        float r1 = rauschen(vec2(u, v) * 7.0), r2 = rauschen(vec2(u, v) * 19.0);
        farbe = vec3(0.04, 0.036, 0.034) * (0.8 + 0.5 * r2);
        farbe = mix(farbe, vec3(0.22, 0.1, 0.045), smoothstep(0.62, 0.82, r1) * (0.5 + 0.5 * r2) * 0.85);
        farbe = mix(farbe, vec3(0.3, 0.29, 0.27), smoothstep(0.8, 0.95, rauschen(vec2(u, v) * 9.0 + 3.0)) * 0.45);
        rau = 0.95;
      }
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
    } else if (art == 71.0) {
      // freier Laubstrauch (Brauweg-Vorgarten, Foto): hell gelbgrün, Blattflecken, dunkle Lücken dazwischen
      float bl = rauschen(w * 11.0) * 0.55 + rauschen(w * 27.0) * 0.45, gelb = rauschen(w * 1.7);
      farbe = mix(vec3(0.1, 0.17, 0.05), mix(vec3(0.33, 0.45, 0.14), vec3(0.5, 0.52, 0.18), gelb), smoothstep(0.25, 0.75, bl)); rau = 0.9;
    } else if (art == 36.0) {
      // geschnittener Buchs (Hecken, Kegel)
      float bl = rauschen(w * 9.0) * 0.6 + rauschen(w * 23.0) * 0.4;
      farbe = mix(vec3(0.05, 0.12, 0.04), vec3(0.16, 0.3, 0.09), bl) * (0.85 + 0.25 * rauschen(w * 2.0)); rau = 0.95;
    } else {
      // Uhrturm: Schiefer mit Zifferblatt (Mitte bei Höhe sohle); schmale Auslegeruhr (L < 1): glattes dunkles Metallgehäuse
      farbe = L < 1.0 ? vec3(0.13, 0.14, 0.15) * (0.9 + 0.15 * rauschen(w * 3.0)) : schiefer(w, s); rau = L < 1.0 ? 0.4 : 0.5;
      vec2 p = vec2(u - L * 0.5, v - sohle); float r = length(p), R = min(L * (L < 1.0 ? 0.45 : 0.36), 0.62);  /* schmale Auslegeruhr-Blätter fast randvoll */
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
      // 19.12. Abend: Johannis-Schiff (Sandsteinquader, Joch < 8 m) schmal wie im Foto, gut ein Viertel des Jochs; Westgiebel/Jacobi wie vorher
      float b = min(L * (kirchkalk ? 0.56 : art == 17.0 && L < 8.0 ? 0.26 : 0.38), 2.5), hgt = oben - sohle;
      b = hgt < 3.0 ? min(b, 0.95) : b; // 13.12.: kleine Fenster (Jacobi-Halbgiebel, Foto) schmal und einbahnig
      vec2 p = vec2(u - L * 0.5, v - sohle);
      // Kaffgesims unter den Fenstern
      if (p.y > -0.62 && p.y < -0.34) farbe = ((art == 29.0 ? rosa : stein) * (1.15)) * (p.y < -0.56 ? 0.6 : 1.0);
      if (abs(p.x) < b * 0.5 + 0.22 && p.y > -0.3 && p.y < 0.0) farbe = ((art == 29.0 ? rosa : stein) * (1.12)) * (p.y < -0.25 ? 0.65 : 1.0);
      float d = spitz(p, b, hgt);
      if (d < 0.0) {
        leuchten = vec3(0.0);
        float n = b > 1.9 ? 3.0 : b < 1.0 ? 1.0 : 2.0, lw = b / n;
        float lx = (p.x + b * 0.5) / lw, li = floor(lx), lf = fract(lx) * lw;
        float k = kaempfer(b, hgt);
        float lichtD = spitz(vec2(lf - lw * 0.5, p.y), lw - 0.12, k + lw * 0.45);
        // 12.12. (Foto jacobi.jpg: Westfenster mit kräftigen rosa Pfosten): große Fenster mit breiteren Pfosten
        float pb = b > 1.9 ? 0.1 : 0.075;
        bool pfosten = n > 1.5 && ((lf < pb && li > 0.5) || (lw - lf < pb && li < n - 0.5));
        vec3 glas = bleiglas(p, hgt, s), werk = art == 29.0 ? rosa : stein;
        if (p.y < k - 0.2) { if (pfosten) farbe = werk * 1.18 * (lf < 0.025 || lw - lf < 0.025 ? 0.8 : 1.0); else { farbe = glas; rau = 0.12; } }
        else {
          // 23.12. (Fotos jacobi.jpg, johannis_weit.jpg): zweistufiges Maßwerk aus Stäben statt einer Steinplatte mit einem Loch –
          // Spitzbögen über den Bahnen, darüber (bei drei Bahnen) zwei Kreise mit Dreipass, im Scheitel ein Kreis mit Vierpass;
          // die Zwickel dazwischen sind verglast. m = Abstand zur nächsten Steinkante, < 0 im Stein
          float hb = hgt - k, stab = b > 1.9 ? 0.055 : 0.045, m = -d - stab;
          if (n > 1.5) {
            m = min(m, abs(lichtD) - stab); m = pfosten && p.y < k + lw * 0.25 ? -0.03 : m;
            float r2 = n > 2.5 ? lw * 0.42 : 0.0, r1 = n > 2.5 ? min(b * 0.17, hb * 0.24) : min(b * 0.24, hb * 0.32);
            vec2 q1 = p - vec2(0.0, k + hb * (n > 2.5 ? 0.7 : 0.6)), q2 = vec2(abs(p.x) - lw * 0.5, p.y - k - lw * 0.45 - r2 * 0.72);
            float d1 = length(q1) - r1, d2 = n > 2.5 ? length(q2) - r2 : 9.0;
            m = d1 < 0.0 ? min(-d1 - stab, -passform(q1, r1 - stab, 4.0, 0.7854)) : d2 < 0.0 ? min(-d2 - stab, -passform(q2, r2 - stab, 3.0, 1.5708)) : min(m, min(d1, d2) - stab);
          }
          if (m > 0.0) { farbe = glas; rau = 0.12; }
          else farbe = werk * (m > -0.02 ? 0.78 : 1.2);
        }
      } else if (d < (b > 1.9 ? 0.46 : 0.22)) {
        // Gewände: bei großen Fenstern zweifach gestuft und breiter (Foto: breiter rosa Rahmen ums Westfenster statt dunkler Kante)
        float stufe = d < 0.07 ? 0.7 : d < 0.24 ? 1.0 : 0.86;
        // 23.12.: Schattenseite der Laibung an Jacobi (weiße Wand) bleibt rosa statt braun-dunkel
        if (art == 29.0) { stufe = mix(stufe, 1.0, 0.35); leuchten = stein13 * 0.07 * nordlicht; }
        farbe = (stein13 * (1.14)) * (p.x < 0.0 ? (art == 29.0 ? 0.88 : 0.7) : 0.97) * stufe * (abs(d - 0.24) < 0.025 && b > 1.9 ? 0.72 : 1.0);
      }
    }
    // kleine Spitzbogenfenster im Bruchstein, unregelmäßig
    if (fKlein) {
      float sp = 3.4, zh = 5.6;
      float col = floor(u / sp), row = floor((v - sohle) / zh);
      vec2 cid = vec2(col, row);
      float cx = (col + 0.5) * sp + (h21(cid + s) - 0.5) * 1.0, cy = sohle + row * zh + (h21(cid + 2.0) - 0.5) * 1.2;
      // Foto Johannis-Westbau: Fensterreihen steigen treppenartig an (Treppenläufe dahinter), gleichmäßig gereiht

      if (art == 16.0) {
        cx = (col + 0.5) * sp; float stufe = (cx - L * 0.5) * 0.42; row = floor((v - sohle - stufe) / zh); cid = vec2(col, row); cy = sohle + row * zh + stufe;
        // Westwand (läuft Nord–Süd): Spalten und Anstieg nach der Nordkoordinate statt je Fläche, damit die Treppe über
        // Turmsockel und Mittelteil durchläuft wie im Foto; Zeilen auf gemeinsamer Sohle 5 m
        float g = -vHausW.z, du2 = dFdx(u) * dFdx(u) + dFdy(u) * dFdy(u);
        float k = du2 > 0.0 ? (dFdx(u) * dFdx(g) + dFdy(u) * dFdy(g)) / du2 : 0.0;
        if (abs(k) > 0.8) {
          float gc = floor(g / sp), gx = (gc + 0.5) * sp, st = (528.0 - gx) * 0.42; // Foto johannis_tuerme.jpg (von Südwest): Reihen steigen nach Süden an
          row = floor((v - 5.0 - st) / zh); cid = vec2(gc, row); cy = 5.0 + row * zh + st;
          cx = u + (gx - g) / k; // Fenstermitte in u dieser Fläche
        }
      }
      bool da = (art == 16.0 || row >= 0.0) && cy > sohle - 0.5 && cy + 1.7 < oben && h21(cid + 9.0 + s) > (art == 16.0 ? 0.2 : 0.42) && cx > 1.3 && cx < L - 1.3;
      if (fPortal && abs(u - L * 0.5) < 3.2 && v < 8.5) da = false;
      if (da) {
        vec2 p = vec2(u - cx, v - cy);
        float d = spitz(p, 0.62, 1.7);
        if (d < 0.0) { leuchten = vec3(0.0); farbe = mix(vec3(0.03, 0.035, 0.04), vec3(0.12, 0.14, 0.16), smoothstep(0.0, 1.7, p.y)); rau = 0.15; }
        else if (d < 0.17) farbe = (stein14 * (1.05)) * (p.x < 0.0 ? 0.65 : 1.0);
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
          // 23.12.: Figurenrelief angedeutet – Reihe stehender Gestalten, zur Mitte höher, mit Schatten rechts
          float fi = floor(p.x / 0.36 + 0.5), fh = 1.12 - 0.24 * abs(fi); vec2 fq = vec2(p.x - fi * 0.36, p.y - 3.25), fs = fq - vec2(0.035, -0.02);
          if (abs(fi) < 2.5) {
            float koerper = max(abs(fq.x) - 0.115 + 0.05 * fq.y / fh, fq.y - fh + 0.17), schatten = max(abs(fs.x) - 0.125 + 0.05 * fs.y / fh, fs.y - fh + 0.17);
            koerper = min(koerper, length(fq - vec2(0.0, fh - 0.09)) - 0.075); schatten = min(schatten, length(fs - vec2(0.0, fh - 0.09)) - 0.085);
            farbe *= koerper < 0.0 ? 1.3 * (0.88 + 0.12 * sin(fq.x * 70.0)) : schatten < 0.0 ? 0.5 : 0.85;
          }
          if (p.y < 3.25) farbe = (stein * (1.1));
        }
      } else if (d < 0.78) {
        float st = floor(d / 0.26), sf = fract(d / 0.26);
        farbe = (stein12 * (mod(st, 2.0) < 0.5 ? 1.1 : 0.8)) * (sf < 0.25 ? 0.6 : 1.0) * (p.x < 0.0 ? 0.8 : 1.0);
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
        if (abs(p.x) < 0.07 && p.y < k) farbe = (stein * (1.1));
        // Maßwerk im Bogenfeld (Foto Jacobi/Johannis): zwei Spitzbögen über dem Mittelpfosten, darüber ein Vierpass
        if (p.y > k - 0.3) {
          float lw = b * 0.5;
          float li = spitz(vec2(abs(p.x) - lw * 0.5, p.y - (k - 0.3)), lw - 0.14, lw * 0.95);
          vec2 m = vec2(0.0, k + (hgt - k) * 0.55);
          float rr = min(b * 0.22, (hgt - k) * 0.3), dm = length(p - m);
          float pass = 1e3;
          for (int i = 0; i < 4; i++) { float a = 0.7854 + float(i) * 1.5708; pass = min(pass, length(p - m - vec2(cos(a), sin(a)) * rr * 0.42) - rr * 0.42); }
          bool offen = (li < 0.0 && p.y < k - 0.3 + lw * 0.95 - 0.05) || (dm < rr - 0.06 && pass < 0.0);
          if (!offen) farbe = (stein * (1.08)) * (abs(dm - rr) < 0.05 || abs(li) < 0.05 ? 0.72 : 1.0);
        }
      } else if (d < 0.32) {
        farbe = (stein13 * (d < 0.16 ? 1.12 : 0.82)) * (p.x < 0.0 ? 0.7 : 1.0);
      }
      if (v > sohle - 0.45 && v < sohle - 0.2) farbe = (stein * (1.15));
    }
    // Kreuzstockfenster mit Sandsteingewände, gleichmäßig über die Wand, ein oder zwei Reihen
    if (fKreuz && L > 2.2) {
      // 12.12. (runde15/rh_haupt_cmp.jpg): Rathaus-Hauptfassade im Foto mit vier großen Achsen je Geschoss statt fünf
      bool rhHaupt = art == 24.0 && L > 12.0;
      float n = max(1.0, floor(L / (rhHaupt ? 4.6 : 3.6) + 0.5)), sp = L / n;
      float band = oben - sohle, reihen = band > 6.2 ? 2.0 : 1.0, rh = band / reihen;
      float wb = min(rhHaupt ? 1.75 : 1.5, sp * 0.46), wh = min(rh * (rhHaupt ? 0.8 : 0.74), rhHaupt ? 2.9 : 2.6);
      float iu = floor(u / sp), cxx = (iu + 0.5) * sp;
      float ir = floor((v - sohle) / rh), cy0 = sohle + ir * rh + (rh - wh) * 0.35;
      vec2 p = vec2(u - cxx, v - cy0);
      // Rathaus (Foto rathaus_wand_zoom): Stockwerksgesims knapp unter den oberen Fenstern, unten mit Schattenkante
      if (art == 24.0 && reihen > 1.5) {
        float gz = sohle + rh + (rh - wh) * 0.35 - 0.5;
        if (v > gz && v < gz + 0.24) farbe = (stein14 * (1.0)) * vec3(1.66, 1.47, 1.1) * (v < gz + 0.07 ? 0.62 : v > gz + 0.18 ? 1.12 : 0.95);
      }
      if (ir >= 0.0 && ir < reihen) {
        bool rahmen = abs(p.x) < wb * 0.5 + 0.2 && p.y > -0.2 && p.y < wh + 0.2;
        bool glasF = abs(p.x) < wb * 0.5 && p.y > 0.0 && p.y < wh;
        if (rahmen && !glasF) farbe = (stein14 * (1.05)) * ((p.y < -0.12 || p.x < -wb * 0.5) ? 0.7 : 1.0) * (art == 24.0 ? vec3(1.75, 1.5, 1.15) : vec3(1.0));
        if (glasF) {
          bool kreuz = abs(p.x) < 0.07 || abs(p.y - wh * 0.64) < 0.07;
          if (kreuz) farbe = (stein14 * (1.1));
          else {
            // 12.12. Nacht: Foto zeigt braune Holzflügel mit Sprossen in jedem Feld vor hellgrauem Glas mit Gardinen statt dunkler Bleiruten (die flimmerten als Bruchmuster)
            float fx = abs(p.x) - 0.07, fb = wb * 0.5 - 0.07;
            float oy = p.y < wh * 0.64 ? p.y : p.y - wh * 0.64 - 0.07, fh = p.y < wh * 0.64 ? wh * 0.64 - 0.07 : wh * 0.36 - 0.07;
            bool fluegel = fx < 0.07 || fx > fb - 0.06 || oy < 0.06 || oy > fh - 0.06;
            float sz = p.y < wh * 0.64 ? 3.0 : 2.0;
            bool spr = min(fract(oy / (fh / sz)), 1.0 - fract(oy / (fh / sz))) * fh / sz < 0.03 || abs(fx - fb * 0.5) < 0.035;
            farbe = mix(vec3(0.2, 0.21, 0.22), vec3(0.42, 0.45, 0.48), smoothstep(0.0, wh, p.y)) + 0.05 * h21(vec2(iu, ir) + s);
            if (fx > fb * 0.62) farbe = mix(farbe, vec3(0.62, 0.6, 0.55), 0.5); // Gardine
            if (fluegel || spr) farbe = vec3(0.3, 0.22, 0.16) * (p.x < 0.0 && fx < 0.05 ? 0.8 : 1.0);
            rau = fluegel || spr ? 0.6 : 0.1;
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
        farbe = (stein12 * (1.05 + 0.12 * (mod(keil, 2.0) - 0.5))) * (d < 0.05 ? 0.6 : 1.0);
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

// 12.12.: Der ganze Wahrzeichen-Stil in einem Programm ließ FXC (Windows/D3D11) ~110 s übersetzen – bei Robin weißes Bild/Absturz.
// Deshalb vier Fassungen: die zwei großen Zweige (54, 31) je allein, 33+34 zusammen, der Rest zusammen. Vorlauf und gemeinsamer
// Schluss (Fenster, Maßwerk …) stecken in jeder Fassung; jede Fassung wird erst übersetzt, wenn ihre Wahrzeichen zu sehen sind.
const GRUPPEN_ARTEN: number[][] = [[54], [31], [33, 34]];
/** übrige Zweige reihum auf so viele Gruppen verteilt (Messung 12.12.: Rest in einem Programm 17 s, gedrittelt je 4–6 s) */
const REST_TEILE = 3;
const KOPF = /^ {4}(\} else )?if \(art == /;
const artGruppe = new Map<number, number>();
{
  let k = 0;
  for (const z of WAHRZEICHEN_STIL.split(String.fromCharCode(10))) {
    if (!KOPF.test(z)) continue;
    const arten = [...z.matchAll(/art == (\d+)\.0/g)].map((m) => +m[1]);
    const fest = GRUPPEN_ARTEN.findIndex((g) => arten.some((a) => g.includes(a)));
    const gruppe = fest >= 0 ? fest + 1 : GRUPPEN_ARTEN.length + 1 + (k++ % REST_TEILE);
    for (const a of arten) artGruppe.set(a, gruppe);
  }
}
// Umdeutungen im Vorlauf („bool russ = art == 63.0; if (russ) … art = 28.0;“): direkt aus dem Shadertext gelesen, damit eine neue nicht
// in der falschen Fassung landet (22.12.: Nordturm der Johanniskirche wurde grau, weil die Liste zusätzlich in stadt.ts stand)
for (const m of WAHRZEICHEN_STIL.matchAll(/bool \w+ = art == (\d+)\.0; if \(\w+\) \{? ?art = (\d+)\.0;/g)) artGruppe.set(+m[1], artGruppe.get(+m[2])!);
/** Material-Gruppe 1–N für eine Wahrzeichen-Art */
export function wahrzeichenGruppe(art: number): number {
  return artGruppe.get(Math.round(art)) ?? GRUPPEN_ARTEN.length + 1;
}
export const WAHRZEICHEN_GRUPPEN = GRUPPEN_ARTEN.length + REST_TEILE;
const stilCache = new Map<number, string>();
/** Wahrzeichen-Stil nur mit den Zweigen der Gruppe (1–4) */
export function wahrzeichenStil(gruppe: number): string {
  const fertig = stilCache.get(gruppe);
  if (fertig) return fertig;
  const zeilen = WAHRZEICHEN_STIL.split('\n');
  const kopf = KOPF;
  const erste = zeilen.findIndex((z) => kopf.test(z));
  const sonst = zeilen.findIndex((z, i) => i > erste && z.startsWith('    } else {'));
  const raus: string[] = zeilen.slice(0, erste);
  raus.push('    if (false) {');
  let behalten = false;
  for (let i = erste; i < sonst; i++) {
    const z = zeilen[i];
    if (kopf.test(z)) {
      const arten = [...z.matchAll(/art == (\d+)\.0/g)].map((m) => +m[1]);
      behalten = arten.some((a) => wahrzeichenGruppe(a) === gruppe);
      if (behalten) raus.push(z.replace(/^ {4}(\} else )?if/, '    } else if'));
    } else if (behalten) raus.push(z);
  }
  raus.push(...zeilen.slice(sonst));
  const text = raus.join('\n');
  stilCache.set(gruppe, text);
  return text;
}
