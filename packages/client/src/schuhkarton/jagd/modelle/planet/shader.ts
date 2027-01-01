/**
 * Das Programm für die fünf Scheiben. Jede ist ein Fenster in denselben großen Raum: Für jeden Bildpunkt läuft ein Strahl hinein und trifft dort den Planeten, den Mond
 * oder nichts. Es gibt also keine Rückwand und kein zweites Zeichnen der Szene, und es kostet nur, was von den Scheiben im Bild ist.
 *
 * Wie aus einem kleinen Kasten ein weiter Raum wird: Der Strahl behält seine Richtung, startet aber von einem gedachten Auge, das in derselben Richtung viel weiter vom
 * Planeten weg steht als das wirkliche (`WEIT` + `JE_METER` × Abstand). So füllt er aus der Ferne mehr als die Scheibe, wandert beim Herumgehen kaum, und wer nahe
 * herangeht, sieht wie durch ein Bullauge immer mehr ringsum. Weil alle Scheiben dasselbe gedachte Auge haben, passen sie an den Kanten zusammen.
 */
/** Halbmesser des Planeten im gedachten Raum. */
export const HALBMESSER = 5;
/** Abstand des gedachten Auges: dieser Grundwert und so viel je Meter echtem Abstand. */
export const WEIT = 9, JE_METER = 1.9;
/** Dorther scheint die Sonne: zur Tür hin und etwas von der Seite, damit man beim Eintreten die Dämmerungsgrenze sieht. */
export const SONNE = [-0.62, 0.34, -0.7] as const;

export const ECKEN = /* glsl */ `
  attribute vec3 aMitte;
  varying vec3 vWelt; varying vec3 vMitte; varying vec3 vNormale;
  void main() {
    vWelt = (modelMatrix * vec4(position, 1.0)).xyz;
    vMitte = aMitte; vNormale = normal;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWelt, 1.0);
  }`;

export const PUNKTE = /* glsl */ `
  uniform vec3 uMitte; uniform vec3 uSonne; uniform float uZeit; uniform float uDa; uniform vec2 uHalb;
  uniform sampler2D tFarbe; uniform sampler2D tHoehe; uniform sampler2D tWolken; uniform sampler2D tLichter;
  uniform vec3 uSchiffe[5];
  varying vec3 vWelt; varying vec3 vMitte; varying vec3 vNormale;

  const float R = ${HALBMESSER.toFixed(1)};
#ifdef INKURSION
  /** Wie dunkel die Städte gerade an dieser Stelle sind (inkursion-shader.ts). */
  float gDunkel = 0.0;
  /** 0: Licht wie bei der heilen Erde, 1: wie im dunklen All der Inkursion. Und wie viel Mondschein auf der Nachtseite noch liegt. */
  float gStimmung = 1.0; float gNacht = 1.0;
#endif
  const float PI = 3.14159265;

  float wuerfel(vec3 p) { p = fract(p * 0.3183099 + vec3(0.1, 0.23, 0.37)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float rausch(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(wuerfel(i), wuerfel(i + vec3(1, 0, 0)), f.x), mix(wuerfel(i + vec3(0, 1, 0)), wuerfel(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(wuerfel(i + vec3(0, 0, 1)), wuerfel(i + vec3(1, 0, 1)), f.x), mix(wuerfel(i + vec3(0, 1, 1)), wuerfel(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }

#ifdef SPARSAM
  const int STERNLAGEN = 1;
#else
  const int STERNLAGEN = 2;
#endif
  /** Sterne in drei Größen und ein dünner Nebelschleier. Beides hängt nur an der Richtung: unendlich weit weg. */
  vec3 weltall(vec3 d, float pixel) {
    vec3 c = vec3(0.006, 0.008, 0.022);
    float n = rausch(d * 2.3) * 0.65 + rausch(d * 5.7) * 0.35;
    c += vec3(0.09, 0.05, 0.16) * smoothstep(0.5, 0.85, n) + vec3(0.02, 0.07, 0.1) * smoothstep(0.55, 0.9, rausch(d * 3.1 + 7.0));
    for (int i = 0; i < STERNLAGEN; i++) {
      float s = i == 0 ? 46.0 : 110.0;
      vec3 p = d * s, z = floor(p);
      float w = wuerfel(z);
      if (w > 0.93) {
        vec3 m = z + 0.3 + 0.4 * vec3(wuerfel(z + 3.1), wuerfel(z + 5.7), wuerfel(z + 9.2));
        float weit = length(cross(d, m / s)) * s, dick = max(0.07, pixel * s * 0.8);
        float hell = (1.0 - smoothstep(0.0, dick, weit)) * (0.07 / dick) * (1.4 + 9.0 * (w - 0.93)) * (0.8 + 0.2 * sin(uZeit * (1.0 + 3.0 * w) + w * 90.0));
        c += mix(vec3(1.0, 0.82, 0.62), vec3(0.72, 0.84, 1.0), wuerfel(z + 1.7)) * hell;
      }
    }
    return c;
  }

  /** Wo ein Strahl eine Kugel zuerst trifft; negativ: gar nicht. */
  float kugel(vec3 o, vec3 d, vec3 m, float r) { vec3 q = o - m; float b = dot(q, d), h = b * b - dot(q, q) + r * r; return h < 0.0 ? -1.0 : -b - sqrt(h); }

  mat3 dreh() {
    // Die Achse ist geneigt; um sie dreht er sich in gut drei Minuten einmal.
    float a = uZeit * 0.032, n = 0.38, ca = cos(a), sa = sin(a), cn = cos(n), sn = sin(n);
    return mat3(ca, 0.0, -sa, 0.0, 1.0, 0.0, sa, 0.0, ca) * mat3(cn, -sn, 0.0, sn, cn, 0.0, 0.0, 0.0, 1.0);
  }
  vec2 karte(vec3 q) { return vec2(atan(q.z, q.x) / (2.0 * PI) + 0.5, 0.5 + asin(clamp(q.y, -1.0, 1.0)) / PI); }

  /** Die Oberfläche samt Wolken und Luft. q: der Ort auf der Kugel, sicht: zum Auge hin, sonne: alles in den Maßen des sich drehenden Planeten. */
  vec3 erde(vec3 q, vec3 sicht, vec3 sonne, float fein) {
    vec2 uv = karte(q);
    float lod = max(0.0, log2(fein * 2048.0 / (2.0 * PI)));
    // Über die Naht bei ±180° hinweg darf die Grafikkarte die Stufe nicht selbst raten, deshalb überall von Hand.
    vec3 grund = textureLod(tFarbe, uv, lod).rgb;
    float h = textureLod(tHoehe, uv, lod).r;
    float wasser = 1.0 - smoothstep(0.49, 0.515, h);
    float breite = max(0.15, sqrt(1.0 - q.y * q.y));
    vec3 ost = normalize(vec3(-q.z, 0.0, q.x) + vec3(1e-5, 0.0, 0.0)), nord = cross(ost, q);
    float e = exp2(lod) / 2048.0;
    float hx = textureLod(tHoehe, uv + vec2(e, 0.0), lod).r - textureLod(tHoehe, uv - vec2(e, 0.0), lod).r;
    float hy = textureLod(tHoehe, uv + vec2(0.0, 2.0 * e), lod).r - textureLod(tHoehe, uv - vec2(0.0, 2.0 * e), lod).r;
    vec3 nl = normalize(q - (ost * hx / breite + nord * hy) * (1.0 - wasser) * 2.6 * min(1.0, 0.003 / (2.0 * e)));
    float sonnig = dot(q, sonne);
    float tag = smoothstep(-0.14, 0.22, sonnig), daemmert = exp(-pow((sonnig - 0.03) / 0.17, 2.0));

    vec2 zug = uv + vec2(uZeit * 0.0011, 0.0);
    float wolke = textureLod(tWolken, zug, max(0.0, lod - 1.0)).r;
    vec2 zurSonne = vec2(dot(sonne, ost) / (2.0 * PI * breite), dot(sonne, nord) / PI) * 0.016;
    float schatten = textureLod(tWolken, zug + zurSonne, max(0.0, lod - 1.0) + 0.5).r;

    vec3 lichtfarbe = mix(vec3(1.06, 1.02, 0.97), vec3(1.15, 0.62, 0.34), daemmert);
#ifdef INKURSION
    lichtfarbe = mix(lichtfarbe, mix(vec3(1.05, 1.0, 1.28), vec3(1.0, 0.62, 0.7), daemmert) * 1.25, gStimmung);
#endif
    // Aus der Nähe ein feines Korn aus Feldern, Wäldern und Dünung, sonst wäre die Karte dort nur weich.
#ifndef SPARSAM
    grund *= 1.0 + (rausch(q * 190.0) + 0.5 * rausch(q * 430.0) - 0.75) * mix(0.13, 0.07, wasser) * (1.0 - smoothstep(0.001, 0.004, fein));
#endif
    grund = max(mix(vec3(dot(grund, vec3(0.3, 0.59, 0.11))), grund, 1.12), 0.0);
    // Dazu aus der Nähe Rippen und Täler, die die Karte nicht mehr hergibt: heller zur Sonne hin, dunkler dahinter.
#ifdef SPARSAM
    float nahe = 0.0;
#else
    float nahe = (1.0 - wasser) * (1.0 - smoothstep(0.0012, 0.005, fein));
#endif
    float relief = nahe > 0.01 ? (rausch(q * 62.0 - sonne * 0.3) - rausch(q * 62.0 + sonne * 0.3)) * nahe : 0.0;
    grund *= 1.0 + relief * 0.26;
    vec3 c = grund * lichtfarbe * (max(dot(nl, sonne), 0.0) * tag * 1.12 * (1.0 - 0.55 * schatten) + 0.02);
    // Auf der Nachtseite liegt fahles Mondlicht: Küsten und Wolken bleiben zu ahnen.
    #ifdef INKURSION
    c += (grund * 0.6 + vec3(0.012, 0.02, 0.045)) * vec3(0.32, 0.4, 0.85) * (1.0 - tag) * mix(0.34, 0.27 * gNacht, gStimmung);
#else
    c += (grund * 0.6 + vec3(0.012, 0.02, 0.045)) * vec3(0.32, 0.46, 0.85) * (1.0 - tag) * 0.34;
#endif
    // Glanz der Sonne auf dem Meer: ein heller Fleck mit einem weiten Hof.
    float spiegel = max(dot(reflect(-sonne, q), sicht), 0.0);
    float kraeusel = 0.75 + 0.5 * rausch(q * 90.0 + vec3(uZeit * 0.4));
    c += lichtfarbe * wasser * tag * (pow(spiegel, 90.0) * 0.95 * kraeusel + pow(spiegel, 12.0) * 0.16) * (1.0 - wolke);

    // Nacht: die Städte, und unter den Wolken ab und zu ein Gewitter.
    float nacht = 1.0 - smoothstep(-0.2, 0.06, sonnig);
    float stadt = textureLod(tLichter, uv, max(0.0, lod - 1.0)).r;
#ifdef INKURSION
    stadt *= 1.0 - gDunkel;
#endif
    #ifdef INKURSION
    // Im dunklen All der Inkursion leuchten die Städte wärmer und kräftiger.
    c += vec3(1.0, 0.56, 0.18) * pow(stadt, 0.6) * nacht * (1.0 - 0.7 * wolke) * 2.6;
#else
    c += vec3(1.0, 0.72, 0.36) * pow(stadt, 0.8) * nacht * (1.0 - 0.85 * wolke) * 1.9;
#endif

    vec3 weiss = vec3(0.97, 0.98, 1.0) * mix(vec3(1.0), vec3(1.15, 0.68, 0.45), daemmert) * (0.03 + tag * (0.3 + 0.66 * max(sonnig, 0.0))) + vec3(0.03, 0.045, 0.08) * (1.0 - tag);
    weiss *= 1.0 - 0.18 * max(schatten - wolke, 0.0);
    c = mix(c, weiss, wolke * 0.94);

    vec2 zelle = floor(zug * vec2(46.0, 23.0));
    float wann = floor(uZeit * 2.5 + wuerfel(vec3(zelle, 1.0)) * 7.0);
    if (wolke > 0.5 && wuerfel(vec3(zelle, wann)) > 0.993) {
      float d = length((fract(zug * vec2(46.0, 23.0)) - 0.5) * vec2(1.0, 1.0));
      c += vec3(0.62, 0.72, 1.0) * nacht * exp(-d * d * 22.0) * wolke * (0.5 + 0.5 * sin(uZeit * 40.0));
    }

    // Polarlicht: ein wehender grüner Kranz um beide Pole.
    float lat = asin(clamp(q.y, -1.0, 1.0)), lon = atan(q.z, q.x);
    float kranz = exp(-pow((abs(lat) - 1.16 - 0.05 * sin(lon * 3.0 + uZeit * 0.2)) / 0.05, 2.0));
#ifdef SPARSAM
    kranz = 0.0;
#endif
    if (kranz > 0.01) {
      float falten = 0.35 + 0.65 * rausch(vec3(lon * 14.0, uZeit * 0.5, lat * 6.0));
      c += mix(vec3(0.12, 0.95, 0.52), vec3(0.5, 0.3, 0.9), smoothstep(0.0, 0.1, abs(lat) - 1.18)) * kranz * falten * nacht * 0.75;
    }

    // Fünf Schiffe mit Kielwasser, so klein, dass man sie erst aus der Nähe findet.
    for (int i = 0; i < 5; i++) {
      vec3 s = uSchiffe[i];
      if (dot(q, s) < 0.995) continue;
      vec3 fahrt = normalize(cross(s, vec3(0.2, 1.0, 0.1))) * (mod(float(i), 2.0) < 0.5 ? 1.0 : -1.0);
      vec3 p = normalize(s + fahrt * 0.03 * sin(uZeit * 0.035 + float(i) * 2.0));
      vec3 w = fahrt * (cos(uZeit * 0.035 + float(i) * 2.0) >= 0.0 ? 1.0 : -1.0);
      vec3 ab = q - p;
      float laengs = dot(ab, w), quer = length(ab - w * laengs - p * dot(ab, p));
      float dick = max(0.0022, fein * 0.7);
      float rumpf = (1.0 - smoothstep(dick * 0.6, dick, length(vec2(laengs * 0.5, quer))));
      float kiel = step(laengs, 0.0) * exp(laengs * 70.0) * (1.0 - smoothstep(0.0008, dick * 0.9 - laengs * 0.12, quer));
      c = mix(c, vec3(0.95) * (0.15 + tag), max(rumpf, kiel * 0.7) * (1.0 - wolke));
      c += vec3(1.0, 0.85, 0.5) * rumpf * nacht * 0.8;
    }

    // Die Luft: am Rand blau, an der Dämmerungsgrenze rot.
    float schraeg = 1.0 - max(dot(q, sicht), 0.0);
    vec3 luft = mix(vec3(0.24, 0.52, 1.0), vec3(1.0, 0.42, 0.18), daemmert * 0.75);
    c = mix(c, luft * (0.05 + 0.95 * tag + 0.25 * daemmert), pow(schraeg, 2.6) * 0.88);
    c += vec3(0.02, 0.05, 0.12) * tag;
    return c;
  }

#ifndef INKURSION
  void main() {
    vec3 d = normalize(vWelt - cameraPosition);
    // Am Rahmen bricht das Glas den Blick ein wenig: Dort zieht sich das Bild zur Mitte der Scheibe hin.
    vec3 inScheibe = (vWelt - vMitte) - vNormale * dot(vWelt - vMitte, vNormale);
    vec2 feld = vNormale.y > 0.5 ? inScheibe.xz / uHalb.x : vec2(abs(vNormale.x) > 0.5 ? inScheibe.z / uHalb.x : inScheibe.x / uHalb.x, inScheibe.y / uHalb.y);
    float rand = max(abs(feld.x), abs(feld.y));
    float biegt = smoothstep(0.86, 1.0, rand);
    d = normalize(d - normalize(inScheibe + vec3(1e-5)) * biegt * biegt * 0.025);

    vec3 weg = cameraPosition - uMitte;
    float echt = length(weg);
    vec3 o = weg / echt * (${WEIT.toFixed(1)} + ${JE_METER.toFixed(2)} * echt);
    float pixel = length(fwidth(d));

    vec3 c = weltall(d, pixel);
    // Der Mond auf seiner Bahn.
    float bahn = uZeit * 0.05 + 2.2;
    vec3 mond = vec3(cos(bahn), 0.22 * sin(bahn), sin(bahn)) * 10.5;
    float tm = kugel(o, d, mond, 0.85);
    float b = dot(o, d);
    float tp = kugel(o, d, vec3(0.0), R);
    if (tm > 0.0 && (tp < 0.0 || tm < tp)) {
      vec3 n = (o + d * tm - mond) / 0.85;
      float stein = 0.34 + 0.24 * rausch(n * 3.5) + 0.12 * rausch(n * 11.0) - 0.14 * smoothstep(0.62, 0.7, rausch(n * 6.0 + 4.0));
      c = vec3(1.0, 0.98, 0.95) * stein * (0.03 + 1.1 * max(dot(n, uSonne), 0.0));
    }
    // Der Saum der Luft neben dem Planeten. Er liegt auch unter seinem Rand: Sonst bliebe zwischen beiden eine dunkle Linie.
    if (b < 0.0) {
      vec3 naechst = o - d * b;
      float hoch = max(length(naechst) - R, 0.0), s = dot(normalize(naechst), uSonne);
      vec3 saum = mix(vec3(1.0, 0.4, 0.15), vec3(0.28, 0.56, 1.0), smoothstep(-0.05, 0.38, s));
      c += saum * smoothstep(-0.28, 0.12, s) * (exp(-hoch / 0.13) * 0.85 + exp(-hoch / 0.55) * 0.22);
    }
    mat3 m = dreh();
    if (tp > 0.0) {
      vec3 n = (o + d * tp) / R;
      float flach = max(dot(n, -d), 0.12);
      if (uDa > 0.5) {
        vec3 hier = erde(m * n, m * -d, m * uSonne, pixel * tp / (R * flach));
        c = mix(c, hier, smoothstep(0.0, pixel * tp * 1.5, R - length(o - d * b)));
      } else c = vec3(0.02, 0.06, 0.16);
    }

    // Ein Satellit auf niedriger Bahn: zwei blaue Flügel, ein goldener Leib, ein rotes Blinklicht.
    float su = uZeit * 0.21;
    vec3 sat = vec3(cos(su), 0.46 * sin(su), sin(su) * 0.9) * (R * 1.17);
    float ts = dot(sat - o, d);
    if (ts > 0.0 && (tp < 0.0 || ts < tp)) {
      vec3 ab = o + d * ts - sat;
      vec3 quer = normalize(cross(d, vec3(0.0, 1.0, 0.0))), auf = cross(quer, d);
      float u = dot(ab, quer), v = dot(ab, auf), glatt = max(0.004, pixel * ts * 0.5);
      float fluegel = (1.0 - smoothstep(0.22 - glatt, 0.22 + glatt, abs(u))) * (1.0 - smoothstep(0.045 - glatt, 0.045 + glatt, abs(v))) * smoothstep(0.055 - glatt, 0.055 + glatt, abs(u));
      float leib = 1.0 - smoothstep(0.055 - glatt, 0.055 + glatt, max(abs(u), abs(v)));
      c = mix(c, vec3(0.16, 0.3, 0.75) * (0.8 + 0.5 * step(0.5, fract(u * 22.0))), fluegel);
      c = mix(c, vec3(1.0, 0.82, 0.42), leib);
      c += vec3(1.0, 0.15, 0.1) * step(0.88, fract(uZeit * 0.9)) * exp(-dot(ab - auf * 0.1, ab - auf * 0.1) / (0.0016 + glatt * glatt));
    }

    // Ab und zu startet ein Raumschiff und zieht eine helle Spur hinter sich her.
    float runde = floor(uZeit / 26.0), flug = fract(uZeit / 26.0) * 26.0 / 9.0;
    if (flug < 1.0 && uDa > 0.5) {
      mat3 zurueck = transpose(m);
      float lon = wuerfel(vec3(runde, 3.0, 1.0)) * 6.283, lat = (wuerfel(vec3(runde, 5.0, 2.0)) - 0.5) * 1.6;
      vec3 start = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
      vec3 seit = normalize(cross(start, vec3(0.0, 1.0, 0.0)));
      float hoch = flug * flug * 3.2;
      vec3 schiff = zurueck * (start * (R + hoch) + seit * flug * flug * flug * 1.6);
      vec3 ab0 = zurueck * (start * R);
      // Der Abstand zwischen Blickstrahl und Spur.
      vec3 u = schiff - ab0, w = o - ab0;
      float uu = dot(u, u) + 1e-5, ud = dot(u, d), den = uu - ud * ud;
      float s = clamp((dot(u, w) - ud * dot(d, w)) / max(den, 1e-5), 0.0, 1.0);
      vec3 p = ab0 + u * s;
      float t = dot(p - o, d), weit = length(o + d * t - p);
      if (t > 0.0 && (tp < 0.0 || t < tp + 0.05)) c += vec3(1.0, 0.7, 0.4) * exp(-pow(weit / (0.012 + 0.03 * (1.0 - s)), 2.0)) * s * s * (1.0 - smoothstep(0.75, 1.0, flug)) * 0.9;
      float tk = dot(schiff - o, d);
      float nah = length(o + d * tk - schiff);
      if (tk > 0.0 && (tp < 0.0 || tk < tp + 0.05)) c += vec3(1.0, 0.95, 0.85) * exp(-nah * nah / 0.0022) * (1.0 - smoothstep(0.85, 1.0, flug));
    }

    // Das Glas selbst: kaum da, nur ein blasser Schein am Rand und zwei schräge Streifen.
    vec3 blick = normalize(cameraPosition - vWelt);
    float flachGlas = 1.0 - abs(dot(blick, vNormale));
    c += vec3(0.35, 0.55, 0.75) * (pow(flachGlas, 3.0) * 0.16 + smoothstep(0.9, 1.0, rand) * 0.09);
    float schraeg = feld.x * 0.8 + feld.y * 0.6;
    c += vec3(0.75, 0.85, 1.0) * (smoothstep(0.62, 0.66, schraeg) * (1.0 - smoothstep(0.7, 0.74, schraeg)) + 0.6 * smoothstep(0.8, 0.815, schraeg) * (1.0 - smoothstep(0.83, 0.845, schraeg))) * 0.05;
    gl_FragColor = vec4(c, 1.0);
  }
#endif`;
