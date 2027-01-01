import { EINSCHLAEGE } from './bodenblick-takt';

/**
 * Die drei Programme des Bodenblicks. Sie rechnen ihr Licht selbst: Die Lampen des Spiels sollen beim Blitzen unberührt bleiben,
 * und ein Aufleuchten muss Himmel, Häuser, Straße und Rauch zugleich färben.
 */
/** Wo eingeschlagen wurde, geht ringsum blockweise das Licht aus. `uAus`: x, z, Sekunde, Reichweite. */
const STROM = /* glsl */ `
  uniform vec4 uAus[${EINSCHLAEGE.length}];
  float strom(vec2 o) {
    vec2 block = (floor(o / vec2(8.0, 9.0)) + 0.5) * vec2(8.0, 9.0);
    float an = 1.0;
    for (int i = 0; i < ${EINSCHLAEGE.length}; i++) if (uSek > uAus[i].z + 0.12 && distance(block, uAus[i].xy) < uAus[i].w) an = 0.04;
    return an;
  }`;
/** `uHerd`: Ort des Feuers in der Kulisse und seine Stärke. `uWelle`: Halbmesser und Stärke der Druckwelle am Boden. */
const HERDE = /* glsl */ `
  uniform vec4 uHerd[${EINSCHLAEGE.length}]; uniform vec2 uWelle[${EINSCHLAEGE.length}];
  const vec3 FEUER = vec3(1.0, 0.47, 0.16);`;

const RAUSCHEN = /* glsl */ `
  float wuerfel(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float rausch(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wuerfel(i), wuerfel(i + vec2(1, 0)), f.x), mix(wuerfel(i + vec2(0, 1)), wuerfel(i + vec2(1, 1)), f.x), f.y);
  }`;

export const HIMMEL_ECKEN = /* glsl */ `
  varying vec3 vWelt;
  void main() {
    vWelt = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWelt, 1.0);
  }`;

export const HIMMEL_PUNKTE = /* glsl */ `
  uniform float uSek; uniform float uT; uniform vec3 uBlitz; uniform vec3 uVon; uniform vec3 uOrt;
  uniform float uDa; uniform sampler2D tFarbe; uniform sampler2D tHoehe; uniform sampler2D tWolken; uniform sampler2D tLichter;
  varying vec3 vWelt;
  ${HERDE}
  ${RAUSCHEN}
  float wolken(vec2 p) { float s = 0.0, a = 0.55; for (int i = 0; i < STUFEN; i++) { s += a * rausch(p); p = p * 2.07 + 11.3; a *= 0.5; } return s; }

  vec2 karte(vec3 q) { return vec2(atan(q.x, q.z) / 6.2831853 + 0.5, 0.5 + asin(clamp(q.y, -1.0, 1.0)) / 3.14159265); }
  float fleck(vec2 p, vec2 um, float r) { vec2 a = p - um; return exp(-dot(a, a) / (r * r)); }

  /** Starts, Bahnen und Treffer auf ihrer Nachtseite. p: Ort auf der Scheibe. */
  vec3 gefecht(vec2 p) {
    vec3 c = vec3(0.0);
    for (int i = 0; i < 9; i++) {
      float n = float(i), ab = 0.02 + n * 0.1 + 0.05 * wuerfel(vec2(n, 1.0));
      vec2 a = vec2(-0.2 + 0.85 * wuerfel(vec2(n, 2.0)), -0.65 + 0.9 * wuerfel(vec2(n, 3.0)));
      vec2 b = a + vec2(wuerfel(vec2(n, 4.0)) - 0.5, wuerfel(vec2(n, 5.0)) - 0.6) * 0.7;
      float f = (uT - ab) / 0.16;
      if (f < 0.0) continue;
      // Der Blitz beim Start, der Punkt auf seinem Bogen und am Ziel das Aufglühen, das bleibt.
      c += vec3(1.0, 0.85, 0.6) * fleck(p, a, 0.022) * exp(-f * 5.0) * 1.4;
      if (f < 1.0) {
        for (int j = 0; j < 4; j++) { float g = max(f - float(j) * 0.06, 0.0); vec2 q = mix(a, b, g) + vec2(0.0, sin(g * 3.14159) * 0.14); c += vec3(1.0, 0.7, 0.4) * fleck(p, q, 0.011) * (1.0 - float(j) * 0.24); }
      } else {
        float alt = f - 1.0;
        c += vec3(1.0, 0.9, 0.7) * fleck(p, b, 0.028 + 0.02 * min(alt, 1.0)) * exp(-alt * 2.5) * 1.6 + vec3(1.0, 0.35, 0.08) * fleck(p, b, 0.05) * (0.25 + 0.5 * exp(-alt));
        c += vec3(1.0, 0.5, 0.2) * exp(-pow((length(p - b) - alt * 0.09) / 0.007, 2.0)) * exp(-alt * 2.0);
      }
    }
    return c;
  }

  /** Die zweite Erde: eine Sichel mit Meer, Küsten und Wirbeln, weich in die Nacht, unten das rote Band, das zum Schluss aufreißt. .a: wie sehr sie da ist. */
  vec4 erde(vec3 d) {
    vec3 m = normalize(vec3(0.11, 0.52, -0.85)), rechts = normalize(cross(m, vec3(0.0, 1.0, 0.0))), auf = cross(rechts, m);
    const float R = 0.33;
    vec2 p = vec2(dot(d, rechts), dot(d, auf)) / R;
    float r = length(p);
    if (dot(d, m) < 0.0 || r > 1.14) return vec4(0.0);
    vec3 n = vec3(p, sqrt(max(0.0, 1.0 - r * r)));
    // Gedreht, damit unter der Sichel Land und Meer liegen.
    float w = 2.2 + uT * 0.06;
    vec3 q = vec3(cos(w) * n.x + sin(w) * n.z, n.y * 0.94 + 0.2 * (cos(w) * n.z - sin(w) * n.x), cos(w) * n.z - sin(w) * n.x);
    vec2 uv = karte(normalize(q));
    vec3 sonne = normalize(vec3(-0.9, 0.24, -0.3));
    float sonnig = dot(n, sonne), tag = smoothstep(-0.1, 0.45, sonnig);
    vec3 grund = vec3(0.04, 0.13, 0.3);
    float wolke = smoothstep(0.5, 0.8, wolken(p * 3.4 + wolken(p * 2.0) * 2.0)), wasser = 1.0, stadt = 0.0;
    if (uDa > 0.5) {
      grund = textureLod(tFarbe, uv, 1.0).rgb;
      wasser = 1.0 - smoothstep(0.49, 0.515, textureLod(tHoehe, uv, 1.0).r);
      wolke = textureLod(tWolken, uv + vec2(uT * 0.004, 0.0), 0.5).r;
      stadt = textureLod(tLichter, uv, 1.0).r;
    }
    vec3 c = grund * (0.12 + 1.5 * max(sonnig, 0.0)) * tag;
    c += vec3(0.1, 0.25, 0.5) * wasser * tag * pow(max(sonnig, 0.0), 2.0) * 0.5;
    c = mix(c, vec3(0.95, 0.97, 1.0) * (0.05 + 0.95 * tag), wolke * 0.92 * smoothstep(-0.15, 0.25, sonnig));
    c += vec3(1.0, 0.42, 0.18) * exp(-pow((sonnig - 0.03) / 0.12, 2.0)) * 0.14;
    float nacht = 1.0 - tag;
    c += (vec3(0.012, 0.02, 0.042) + vec3(0.02, 0.03, 0.05) * (1.0 - wasser) + vec3(0.02) * wolke + vec3(1.0, 0.7, 0.35) * pow(stadt, 0.8) * 0.75 * (1.0 - wolke)) * nacht;
    c += gefecht(p) * smoothstep(0.35, -0.05, sonnig);
    // Luft: am beleuchteten Rand blau und dünn.
    c += vec3(0.2, 0.5, 1.0) * pow(1.0 - n.z, 3.0) * smoothstep(-0.25, 0.3, sonnig) * 0.9;
    float reisst = smoothstep(0.6, 1.0, uT), unten = smoothstep(0.1, 0.9, -p.y);
    float band = unten * smoothstep(0.72 - 0.18 * reisst, 1.0, r);
    c += vec3(1.0, 0.16, 0.06) * band * band * (0.75 + 0.25 * sin(uSek * 2.0 + p.x * 9.0)) * (1.0 + 1.6 * reisst);
    // Risse, aus denen es hell bricht.
    float riss = pow(max(0.0, 1.0 - abs(wolken(p * 7.0 + 3.0) - 0.5) * 14.0), 2.0);
    c += vec3(1.0, 0.72, 0.28) * riss * unten * smoothstep(0.9 - 0.45 * reisst, 1.0, r) * reisst * 2.2;
    float da = 1.0 - smoothstep(0.992, 1.006, r);
    float hof = (1.0 - da) * exp(-(r - 1.0) * (28.0 - 16.0 * reisst * unten));
    vec3 luft = mix(vec3(0.16, 0.4, 0.9) * smoothstep(0.5, -0.4, p.x), vec3(0.9, 0.14, 0.05) * (1.0 + 1.5 * reisst), unten);
    return vec4(mix(luft * hof, c, da), max(da, hof));
  }

  void main() {
    vec3 d = normalize(vWelt - cameraPosition);
    float hoch = clamp(d.y, 0.0, 1.0);
    vec3 c = mix(vec3(0.05, 0.045, 0.075), vec3(0.012, 0.016, 0.04), smoothstep(0.0, 0.5, hoch));
    vec4 e = erde(d);
    c = mix(c, e.rgb, e.a);
    // Schwere Wolken: eine flache Decke, von unten gesehen.
    vec2 p = d.xz / (abs(d.y) + 0.16) * 1.35 + vec2(uSek * 0.045, 0.0);
    float dichte = wolken(p + wolken(p * 1.7) * 0.8);
    float deckt = smoothstep(0.4, 0.68, dichte);
    float bauch = wolken(p * 2.4 - 5.0);
    vec3 wolke = vec3(0.028, 0.028, 0.045) * (0.6 + bauch);
    // Beleuchtet von unten: am stärksten dort, wo es gerade aufleuchtet.
    float nah = pow(max(dot(d, uVon), 0.0), 5.0);
    wolke += uBlitz * (0.14 + 0.85 * nah) * pow(bauch, 1.6) * 1.35;
    // Über der Erde reißt die Decke auf, damit man sie hinter den Wolken noch erkennt.
    // Der Übergang ist breit und ausgefranst, sonst steht quer durch die Sichel eine Kante.
    c = mix(c, wolke, deckt * (0.93 - 0.5 * e.a * smoothstep(-0.05, 0.75, hoch + (bauch - 0.5) * 0.3)));
    // Dunst und Widerschein der Stadt am Horizont.
    c += vec3(0.09, 0.065, 0.035) * exp(-hoch * 14.0) + uBlitz * (0.07 + 0.5 * nah) * exp(-hoch * 5.0);
    for (int i = 0; i < ${EINSCHLAEGE.length}; i++) {
      if (uHerd[i].w <= 0.0) continue;
      float hin = max(dot(d, normalize(uOrt + uHerd[i].xyz - cameraPosition)), 0.0);
      c += FEUER * uHerd[i].w * (pow(hin, 90.0) * 0.5 + pow(hin, 14.0) * 0.1 * (0.5 + deckt));
    }
    gl_FragColor = vec4(c, 1.0);
  }`;

export const STADT_ECKEN = /* glsl */ `
  attribute vec3 aFarbe; attribute vec2 aFeld; attribute vec2 aMass; attribute float aArt;
  varying vec3 vOrt; varying vec3 vNormale; varying vec3 vFarbe; varying vec2 vFeld; varying vec2 vMass; varying float vArt; varying float vWeit; varying vec3 vAuge;
  void main() {
    vAuge = cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz;
    vOrt = position; vNormale = normal; vFarbe = aFarbe; vFeld = aFeld; vMass = aMass; vArt = aArt;
    vec4 p = modelViewMatrix * vec4(position, 1.0);
    vWeit = length(p.xyz);
    gl_Position = projectionMatrix * p;
  }`;

/** `aArt`: 0 Hauswand mit Fenstern, 1 Pappe ohne Fenster (Dächer), 2 nasse Straße, 3 Baumkrone. */
export const STADT_PUNKTE = /* glsl */ `
  uniform float uSek; uniform vec3 uBlitz; uniform vec3 uVon; uniform vec3 uOrt;
  ${HERDE}
  ${STROM}
  varying vec3 vOrt; varying vec3 vNormale; varying vec3 vFarbe; varying vec2 vFeld; varying vec2 vMass; varying float vArt; varying float vWeit; varying vec3 vAuge;
  ${RAUSCHEN}
  const vec3 LATERNE = vec3(1.0, 0.76, 0.4);
  /** Abstand zur nächsten Laterne am Boden: Längsstraßen bei |x| = 3, 22 und 44 alle 6 m, Querstraßen bei z = −9 − 18k alle 7 m. */
  float laterne(vec2 o) {
    float ax = abs(o.x), laengs = min(min(abs(ax - 3.0), abs(ax - 22.0)), abs(ax - 44.0));
    vec2 haupt = vec2(laengs, mod(o.y, 6.0) - 3.0);
    vec2 quer = vec2(mod(o.x, 7.0) - 3.5, mod(o.y + 18.0, 18.0) - 9.0 - 2.2);
    return min(dot(haupt, haupt), dot(quer, quer));
  }
  void main() {
    vec3 n = normalize(vNormale);
    vec3 grund = vFarbe * (0.5 + 0.5 * max(n.y, 0.0) + 0.16 * n.x);
    // Fast dunkel; erst das Aufleuchten holt die Formen heraus.
    vec3 c = grund * (vec3(0.07, 0.085, 0.15) + uBlitz * (0.35 + 0.95 * max(dot(n, uVon), 0.0) + 0.3 * max(n.y, 0.0)));
    float kante = min(min(vFeld.x, vMass.x - vFeld.x), min(vFeld.y, vMass.y - vFeld.y));
    float an_ = strom(vOrt.xz);
    if (vArt < 1.5) {
      // Vom Gehweg her warmes Licht an den unteren Stockwerken.
      c += vFarbe * LATERNE * exp(-max(vOrt.y, 0.0) / 1.7) * 0.34 * step(vOrt.y, 8.0) * an_;
      if (vArt < 0.5) {
        vec2 zelle = floor(vFeld / vec2(1.25, 1.5)), in_ = fract(vFeld / vec2(1.25, 1.5));
        float fenster = step(0.24, in_.x) * step(in_.x, 0.76) * step(0.26, in_.y) * step(in_.y, 0.74) * step(1.0, vMass.y - vFeld.y);
        float wer = wuerfel(zelle + floor(vOrt.xz * 0.137) + n.xz * 7.0);
        vec3 hell = mix(vec3(1.0, 0.72, 0.34), vec3(1.0, 0.93, 0.72), fract(wer * 17.0));
        c = mix(c, wer > 0.78 && an_ > 0.5 ? hell : c * 0.5, fenster);
      }
      // Tuschekante wie bei der Pappe im Haus.
      float dick = max(0.07, vWeit * 0.0017);
      c *= mix(0.22, 1.0, smoothstep(dick * 0.5, dick, kante));
    } else if (vArt < 2.5) {
      float w = laterne(vOrt.xz);
      float pfuetze = smoothstep(0.35, 0.7, rausch(vOrt.xz * 0.45));
      c += LATERNE * exp(-w / 3.2) * (0.16 + 0.22 * pfuetze) * an_;
      // Nass: Die Straße spiegelt den Himmel, auch beim Aufleuchten.
      float flach = pow(1.0 - abs(normalize(vAuge).y), 4.0);
      float glatt = abs(vOrt.x) < 2.8 ? 2.4 : 1.0;
      c += (uBlitz * 0.4 + vec3(0.025, 0.03, 0.055)) * flach * (0.4 + pfuetze) * glatt;
      // Jedes Feuer zieht eine Glanzbahn über den nassen Asphalt zum Auge hin.
      vec3 zum = normalize(vAuge);
      for (int i = 0; i < ${EINSCHLAEGE.length}; i++) {
        vec3 l = uHerd[i].xyz - vOrt;
        float gleich = max(dot(normalize(-zum.xz), normalize(l.xz)), 0.0);
        c += FEUER * uHerd[i].w * pow(gleich, 700.0) * (0.25 + 0.6 * rausch(vOrt.xz * vec2(3.0, 0.5))) * glatt * 0.6;
      }
    } else {
      c += vec3(0.09, 0.2, 0.05) * (0.35 + 0.65 * rausch(vOrt.xz * 3.0 + vOrt.y * 2.0)) * (1.0 - 0.6 * max(n.y, 0.0));
    }
    for (int i = 0; i < ${EINSCHLAEGE.length}; i++) {
      vec3 l = uHerd[i].xyz - vOrt;
      float weit = length(l);
      c += (vFarbe * 0.95 + 0.02) * FEUER * uHerd[i].w * (0.3 + 0.7 * max(dot(n, l / weit), 0.0)) / (1.0 + weit * weit / 700.0);
      // Die Druckwelle: ein heller Ring, der über Straßen und Dächer läuft.
      if (uWelle[i].y > 0.0 && n.y > 0.5) {
        float ring = (distance(vOrt.xz, uHerd[i].xz) - uWelle[i].x) / (0.9 + uWelle[i].x * 0.04);
        c += vec3(1.0, 0.82, 0.6) * exp(-ring * ring) * uWelle[i].y;
      }
    }
    // Die Ferne verschwimmt im Dunst und nimmt dessen Farbe an.
    float dunst = smoothstep(45.0, 175.0, vWeit);
    c = mix(c, vec3(0.06, 0.048, 0.06) + uBlitz * 0.2, dunst * 0.85);
    gl_FragColor = vec4(c, 1.0);
  }`;

/**
 * Alles, was schwebt oder leuchtet, in einem Netz aus Rechtecken. Ausgegeben wird vormultipliziert: Deckung null heißt reines Leuchten,
 * Deckung eins Rauch, der verdeckt. Jede Bewegung hängt nur an `uSek`.
 * `aArt`: 0 Glutpunkt, 1 Rauchsäule, 2 Feuerball, 3 Rauchpilz, 4 Staubwolke, 5 Laterne, 6 Spiegelung, 7 Blitz.
 * `aZahl`: (Beginn, Flugdauer oder Nummer, Anteil am Weg oder Zufall, Größe).
 */
export const TEILCHEN_ECKEN = /* glsl */ `
  attribute vec3 aA; attribute vec3 aB; attribute vec4 aZahl; attribute float aArt;
  uniform float uSek;
  ${STROM}
  varying vec2 vEck; varying float vArt; varying float vStark; varying float vZufall; varying float vAlter; varying float vGlut;

  vec3 bahn(float s) {
    vec3 p = mix(aA, aB, s);
    p.y += sin(s * 3.14159) * 9.0;
    // Der Zickzack, den der Wind hineinweht.
    p.x += (sin(s * 31.0 + aZahl.x * 7.0) * 0.9 + sin(s * 13.0 + aZahl.x * 3.0) * 1.6) * s;
    return p;
  }

  void main() {
    vec2 eck = position.xy;
    vEck = eck; vArt = aArt; vStark = 0.0; vZufall = fract(aZahl.z * 13.7 + aZahl.x * 3.1); vAlter = 0.0;
    vec3 mitte = aA; vec2 mass = vec2(aZahl.w);
    float alter = uSek - aZahl.x;
    vGlut = 0.0;
    if (aArt < 0.5) {
      float f = alter / aZahl.y;
      mitte = bahn(clamp(f, 0.0, 1.0)); vStark = step(0.0, f) * step(f, 1.0);
      mass *= 1.0 + 0.15 * sin(uSek * 47.0 + aZahl.x);
    } else if (aArt < 1.5) {
      float seit = alter - aZahl.z * aZahl.y;
      mitte = bahn(aZahl.z);
      float verweht = max(seit, 0.0);
      mitte.x += verweht * 0.9 + sin(aZahl.z * 40.0 + verweht * 1.3) * min(verweht, 2.0) * 0.7;
      vStark = step(0.0, seit) * min(1.0, seit * 6.0) * 0.88;
      mass *= 0.7 + min(2.4, verweht * 0.8);
      // Unten, wo sie abgehoben ist, glüht es noch.
      vGlut = (1.0 - smoothstep(0.0, 0.16, aZahl.z)) * (aA.y < 10.0 ? 1.0 : 0.0);
    } else if (aArt < 2.5) {
      vAlter = alter;
      mass *= alter > 0.0 ? 0.25 + 0.75 * (1.0 - exp(-alter * 5.0)) : 0.0;
      mitte.y += max(alter, 0.0) * 1.8;
      vStark = step(0.0, alter) * exp(-max(alter - 0.25, 0.0) * 2.2);
    } else if (aArt < 3.5) {
      // Der Pilz: Stiel und Hut wachsen hoch und bleiben stehen.
      float auf = 1.0 - exp(-max(alter - 0.15, 0.0) * 1.1);
      mitte += (aB - aA) * auf; mass *= 0.3 + 0.7 * auf;
      vStark = smoothstep(0.1, 0.5, alter) * 0.92; vAlter = alter;
    } else if (aArt < 4.5) {
      // Die Staubwolke wälzt sich zwischen den Häusern heran.
      float roll = 1.0 - exp(-max(alter - 0.2, 0.0) * 0.55);
      mitte = mix(aA, aB, roll); mitte.y += sin(alter * 1.7 + vZufall * 6.0) * 0.4 * roll;
      mass *= 0.25 + 1.1 * roll;
      vStark = smoothstep(0.2, 0.8, alter) * 0.8;
    } else if (aArt < 5.5) {
      vStark = strom(aA.xz);
    } else if (aArt < 6.5) {
      vStark = (0.8 + 0.2 * sin(uSek * 3.0 + aZahl.z * 40.0)) * strom(aA.xz);
    } else if (aArt > 9.5) {
      vStark = step(0.0, alter) * (exp(-alter * 3.8) + 0.07 * exp(-alter * 0.7));
    } else if (aArt > 8.5) {
      mitte = mix(aA, aB, fract(aZahl.z + uSek * aZahl.y)); vStark = 1.0;
      mass = vec2(aZahl.w, aZahl.w * 0.3);
    } else if (aArt > 7.5) {
      // Brocken fliegen im Bogen davon.
      float w = aZahl.z * 6.2831853, schnell = 7.0 + 11.0 * fract(aZahl.z * 7.3);
      mitte += vec3(cos(w) * schnell * 0.75, schnell * 1.25 - 11.0 * alter, sin(w) * schnell * 0.5) * max(alter, 0.0);
      vStark = step(0.02, alter) * step(0.0, mitte.y);
      vAlter = alter;
    } else {
      // Ein Blitz zuckt kurz und einmal nach; sein Licht auf die Szene macht der Takt.
      vStark = alter <= 0.0 ? 0.0 : exp(-alter * 7.0) + (alter > 0.16 ? 0.6 * exp(-(alter - 0.16) * 11.0) : 0.0);
    }

    vec4 p;
    if (aArt > 6.5 && aArt < 7.5) {
      // Ein Stück Band von aA nach aB, zur Kamera gedreht.
      vec4 a = modelViewMatrix * vec4(aA, 1.0), b = modelViewMatrix * vec4(aB, 1.0);
      vec2 r = normalize(b.xy - a.xy + vec2(1e-5)), q = vec2(-r.y, r.x);
      p = mix(a, b, eck.y * 0.5 + 0.5);
      p.xy += q * eck.x * aZahl.w + r * eck.y * aZahl.w * 0.15;
    } else if (aArt > 5.5 && aArt < 6.5) {
      // Die Spiegelung liegt auf der Straße und zieht sich zum Auge hin in die Länge.
      vec3 welt = (modelMatrix * vec4(aA, 1.0)).xyz;
      vec2 hin = normalize(cameraPosition.xz - welt.xz);
      welt.xz += hin * (eck.y * 0.5 + 0.5) * aZahl.w * 7.0 + vec2(-hin.y, hin.x) * eck.x * aZahl.w * 0.35;
      p = viewMatrix * vec4(welt, 1.0);
    } else {
      p = modelViewMatrix * vec4(mitte, 1.0);
      p.xy += eck * mass;
    }
    if (vStark <= 0.001) p = vec4(0.0, 0.0, 1.0, 1.0);
    gl_Position = projectionMatrix * p;
  }`;

export const TEILCHEN_PUNKTE = /* glsl */ `
  uniform float uSek; uniform vec3 uBlitz;
  varying vec2 vEck; varying float vArt; varying float vStark; varying float vZufall; varying float vAlter; varying float vGlut;
  ${RAUSCHEN}
  void main() {
    float r = length(vEck);
    vec3 c = vec3(0.0); float deckt = 0.0;
    if (vArt < 0.5) {
      c = vec3(1.0, 0.42, 0.1) * exp(-r * r * 5.0) * 1.3 + vec3(1.0, 0.9, 0.7) * exp(-r * r * 40.0);
      c *= vStark;
    } else if (vArt < 1.5) {
      float w = rausch(vEck * 2.6 + vZufall * 30.0);
      deckt = (1.0 - smoothstep(0.35, 1.0, r + (w - 0.5) * 0.7)) * vStark;
      // Im Dunkeln fast schwarz, im Gegenlicht rosa.
      c = (vec3(0.022, 0.018, 0.026) + uBlitz * vec3(0.75, 0.5, 0.6) * (0.35 + 0.65 * w) + vec3(1.0, 0.42, 0.08) * vGlut * (0.4 + w)) * deckt;
    } else if (vArt < 2.5) {
      float w = rausch(vEck * 4.0 + vZufall * 9.0 + vAlter * 3.0);
      float kern = 1.0 - smoothstep(0.35, 0.72, r + (w - 0.5) * 0.35);
      vec3 glut = mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.94, 0.65), kern * exp(-vAlter * 2.0));
      glut = mix(glut, vec3(1.6), (1.0 - smoothstep(0.1, 0.45, r)) * exp(-vAlter * 3.5));
      c = (glut * kern * 1.4 + vec3(1.0, 0.5, 0.15) * exp(-r * r * 3.5) * 0.55) * vStark;
      deckt = kern * vStark * 0.7;
    } else if (vArt < 4.5) {
      float w = rausch(vEck * 2.2 + vZufall * 20.0 + uSek * 0.25) * 0.65 + rausch(vEck * 5.0 - vZufall * 7.0) * 0.35;
      deckt = (1.0 - smoothstep(0.45, 1.0, r + (w - 0.5) * 0.9)) * vStark;
      float unten = smoothstep(0.7, -0.9, vEck.y);
      if (vArt < 3.5) c = vec3(0.035, 0.028, 0.034) * (0.6 + w) + vec3(1.0, 0.4, 0.1) * unten * exp(-max(vAlter, 0.0) * 1.1) * w + uBlitz * 0.22 * w;
      // Von den Laternen unten gelb beleuchtet.
      else c = vec3(0.05, 0.042, 0.042) * (0.5 + w) + vec3(0.62, 0.42, 0.16) * unten * unten * (0.35 + 0.65 * w) + uBlitz * 0.25 * w;
      c *= deckt;
    } else if (vArt < 5.5) {
      c = vec3(1.0, 0.84, 0.52) * (exp(-r * r * 26.0) * 1.2 + exp(-r * r * 4.0) * 0.22) * vStark;
    } else if (vArt < 6.5) {
      float welle = 0.55 + 0.45 * rausch(vec2(vEck.x * 1.5, vEck.y * 11.0 + vZufall * 20.0));
      float x = vEck.x + (rausch(vec2(vEck.y * 7.0, vZufall * 9.0 + uSek * 0.7)) - 0.5) * 0.9;
      c = vec3(1.0, 0.78, 0.44) * exp(-x * x * 7.0) * (1.0 - smoothstep(-0.2, 1.0, vEck.y)) * smoothstep(-1.0, -0.8, vEck.y) * welle * 0.5 * vStark;
    } else if (vArt > 9.5) {
      c = (vec3(1.0, 0.5, 0.18) * exp(-r * r * 5.5) * 0.36 + vec3(1.0, 0.85, 0.6) * exp(-r * r * 30.0) * 0.6) * (1.0 - smoothstep(0.7, 1.0, r)) * vStark;
    } else if (vArt > 8.5) {
      // Zwei winzige Scheinwerfer oder Rücklichter.
      vec2 a = vec2(abs(vEck.x) - 0.5, vEck.y * 0.45);
      c = (vZufall > 0.5 ? vec3(1.0, 0.92, 0.7) : vec3(1.0, 0.12, 0.08)) * exp(-dot(a, a) * 22.0) * vStark;
    } else if (vArt > 7.5) {
      deckt = (1.0 - smoothstep(0.5, 0.9, abs(vEck.x) + abs(vEck.y) * 0.8)) * vStark;
      c = (vec3(0.03, 0.022, 0.02) + vec3(1.0, 0.5, 0.12) * exp(-vAlter * 1.4) * (0.35 + step(0.4, vZufall))) * deckt;
    } else {
      c = (vec3(1.0) * exp(-vEck.x * vEck.x * 22.0) + vec3(0.55, 0.5, 1.0) * exp(-vEck.x * vEck.x * 3.5) * 0.5) * vStark;
    }
    gl_FragColor = vec4(c, deckt);
  }`;

