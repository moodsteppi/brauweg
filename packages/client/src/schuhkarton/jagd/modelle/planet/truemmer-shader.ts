/**
 * Wie ein Trümmerstück fliegt, glüht und verschwindet: die Programme zu truemmer.ts. Alles ist eine reine Funktion von `uU`, rückwärts sammelt es sich also genau so wieder ein.
 *
 * Gerechnet wird im Rahmen des Betrachters (verlauf.ts), eine Länge ist ein Fünftel Erdhalbmesser, und die Zeit ist `u` selbst. Die Anziehung ist so gewählt, dass langsame Stücke noch vor dem Sog im Bogen
 * zurückfallen und schnelle entkommen: Die Fluchtgeschwindigkeit an der Oberfläche liegt bei rund 158 Längen je `u`.
 */
import { RAHMEN, RAHMEN_PUNKTE } from './rahmen';
import { HALBMESSER } from './shader';
import { ACHSE, PHASE, QUER, type Ort } from './verlauf';

/** Die dritte Richtung der Naht: senkrecht zur Achse und auf das Auge zu. */
export const VORN: Ort = ((): Ort => { const [a, b] = [ACHSE, QUER], k = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] as const, s = Math.sign(k[2]) / Math.hypot(...k); return [k[0] * s, k[1] * s, k[2] * s]; })();
const z = (x: number): string => x.toFixed(5), v3 = (o: Ort): string => `vec3(${o.map(z).join(', ')})`;

/** Anziehung jeder der beiden Erden. */
const SCHWERE = 31000;

const FLUG = /* glsl */ `
  uniform float uU; uniform float uFunk;
  const float R = ${HALBMESSER.toFixed(1)};
  const float STOSS = ${z(PHASE.stoss)}; const float SOG = ${z(PHASE.sog)}; const float IMPLOSION = ${z(PHASE.implosion)}; const float RING = ${z(PHASE.ring)};
  const vec3 ACHSE = ${v3(ACHSE)}; const vec3 QUER = ${v3(QUER)}; const vec3 VORN = ${v3(VORN)};

  /** Die Stücke einer Platte fliegen denselben Weg; im Sog stürzt trotzdem jedes für sich. */
  float gEigen = 0.0;
  /** Wann die Platte bricht, und was jede Scholle dabei mitbekommt, als Anteil ihres Tempos: x quer, y längs der Achse, z in Flugrichtung. Ohne das flöge der Bruch als Häufchen weiter. */
  float gBruch = 9.0; vec3 gStoss = vec3(0.0);
  float zahl(float a) { return fract(sin(a * 91.345) * 47453.5453); }
  /** Derselbe Abstand wie \`halberAbstand\` in verlauf.ts, zwischen Stoß und Sog. */
  float halb(float u) { return 5.0 - 3.4 * (1.0 - pow(1.0 - clamp((u - STOSS) / (SOG - STOSS), 0.0, 1.0), 1.7)); }
  /** Der Kreis, in dem sich beide schneiden. */
  float naht(float u) { float h = halb(u); return sqrt(max(R * R - h * h, 0.02)); }
  vec3 um(vec3 p, vec3 a, float w) { float c = cos(w), s = sin(w); return p * c + cross(a, p) * s + a * dot(a, p) * (1.0 - c); }

  /** Wann ein Stück ausgeworfen wird: in Stößen, die ersten am dichtesten. */
  float beginn(vec4 los, vec4 mehr) { float stoss = floor(pow(mehr.x, 1.5) * 12.0); return STOSS + 0.0006 + stoss * 0.0148 + (0.45 + 0.05 * stoss) * 0.0125 * los.w * los.w; }
  /** An welcher Stelle der Naht. Die meisten sitzen in Strahlen, und jeder Strahl ist verschieden stark. */
  float stelle(vec4 los, out float strahl) {
    strahl = floor(pow(los.x, 1.35) * 27.0);
    if (fract(los.x * 977.0) < 0.3) { strahl = 40.0; return fract(los.x * 331.7) * 6.28319; }
    float streu = fract(los.x * 331.7) + fract(los.x * 1723.3) - 1.0;
    return (strahl + 0.8 * zahl(strahl + 2.0)) / 27.0 * 6.28319 + streu * (0.045 + 0.06 * zahl(strahl + 7.0));
  }

  /**
   * Frei geworfen. Der Auswurf verlässt die Naht als dünner kegeliger Vorhang zwischen beiden Oberflächen; danach ziehen beide Erden an ihm, in kleinen Schritten gerechnet. \`aufprall\`: wie viel \`u\` es
   * her ist, dass er zurückgefallen ist, sonst negativ.
   */
  void wurf(vec4 los, vec4 mehr, float schwung, float t0, float t, out vec3 p, out vec3 v, out float aufprall) {
    float strahl, w = stelle(los, strahl), r0 = naht(t0), oeffnung = atan(r0 / halb(t0));
    vec3 raus = QUER * cos(w) + VORN * sin(w);
    float seite = los.y > 0.5 ? 1.0 : -1.0, eng = mehr.z < 0.72 ? 0.52 + 0.16 * mehr.w : mehr.w * 0.9, kipp = seite * eng * oeffnung;
    float schnell = (88.0 + 175.0 * pow(los.z, 1.9)) * (strahl > 30.0 ? 0.9 : 0.78 + 0.5 * zahl(strahl + 11.0)) * schwung;
    // Der allererste Strahl aus der Berührung ist der schnellste.
    schnell *= 1.0 + 1.1 * exp(-(t0 - STOSS) / 0.004);
    p = raus * (r0 + 0.14) + ACHSE * sin(kipp) * 0.14;
    v = (raus * cos(kipp) + ACHSE * sin(kipp) + cross(ACHSE, raus) * (0.16 + 0.1 * mehr.y)) * schnell;
    aufprall = -1.0;
    float dt = (t - t0) / float(SCHRITTE), wann = t0;
    for (int i = 0; i < SCHRITTE; i++) {
      wann += dt;
      vec3 c = ACHSE * halb(wann), a = p + c, b = p - c; float la = length(a), lb = length(b);
      v -= (a / pow(max(la, 3.6), 3.0) + b / pow(max(lb, 3.6), 3.0)) * ${SCHWERE.toFixed(1)} * dt;
      p += v * dt;
      // Der Rest des Schritts zählt schon mit, sonst ruckte es beim Bruch.
      if (wann > gBruch) { float s = length(v); vec3 d = (v * gStoss.z + cross(ACHSE, raus) * s * gStoss.x + ACHSE * s * gStoss.y); p += d * min(wann - gBruch, dt); v += d; gBruch = 9.0; }
      if (min(length(p + c), length(p - c)) < R * 0.995 && i > 0) { aufprall = t - wann; vec3 m = length(p + c) < length(p - c) ? -c : c; p = m + normalize(p - m) * R; v = normalize(p - m) * 20.0; break; }
    }
  }
  /** In der Scheibe: Was Drehung genug mitbekam, sammelt sich um beide herum, innen schneller als außen. */
  vec3 scheibe(vec4 los, vec4 mehr, float t0, float t) {
    float strahl, alter = max(t - t0, 0.0), r0 = naht(t0), ziel = 5.9 + 4.6 * pow(los.z, 1.5), kommt = 1.0 - exp(-alter / 0.03), r = mix(r0, ziel, kommt);
    float w = stelle(los, strahl) + sqrt(${(2 * SCHWERE).toFixed(1)} / (r * r * r)) * alter * 1.15;
    return (QUER * cos(w) + VORN * sin(w)) * r + ACHSE * (los.y - 0.5) * (0.24 + 2.6 * kommt * exp(-alter / 0.045)) * (0.4 + 0.1 * r);
  }
  /** Dicht über dem Boden: eine Walze aus Geröll, die von der Naht weg um beide Kugeln läuft und dabei hüpft. */
  vec3 walze(vec4 los, vec4 mehr, float t0, float t) {
    float strahl, alter = max(t - t0, 0.0), w = stelle(los, strahl), h = halb(t), seite = los.y > 0.5 ? 1.0 : -1.0;
    float weg = acos(clamp(h / R, 0.0, 1.0)) + (0.25 + 2.1 * los.z) * (1.0 - exp(-alter / 0.075)) * (0.75 + 0.5 * zahl(strahl + 3.0));
    float huepft = abs(sin(alter * (60.0 + 90.0 * mehr.z) + mehr.w * 6.0)) * exp(-alter / 0.07) * (0.08 + 0.5 * mehr.y * mehr.y) + 0.02 + 0.05 * mehr.w;
    // Zur anderen Erde hin ist der Winkel 0; die Naht steht bei acos(h / R).
    return ACHSE * seite * h + (-ACHSE * seite * cos(weg) + (QUER * cos(w) + VORN * sin(w)) * sin(weg)) * (R + huepft);
  }

  /** Dampf: quillt aus der Naht, wird rasch langsamer und treibt dann in die Scheibe. */
  vec3 quillt(vec4 los, vec4 mehr, float t0, float t) {
    float strahl, alter = max(t - t0, 0.0), w = stelle(los, strahl) + alter * 3.0;
    return (QUER * cos(w) + VORN * sin(w)) * (naht(t) + 0.15 + (0.5 + 3.4 * los.z) * (1.0 - exp(-alter / 0.05))) + ACHSE * (los.y - 0.5) * 2.4 * (1.0 - exp(-alter / 0.06));
  }
  /** art: 0 geworfen, 1 Scheibe, 2 Walze, 3 Dampf. */
  void lageZu(float art, vec4 los, vec4 mehr, float schwung, float t0, float t, out vec3 p, out vec3 v, out float aufprall) {
    aufprall = -1.0;
    if (art < 0.5) { wurf(los, mehr, schwung, t0, t, p, v, aufprall); return; }
    float e = 0.0012;
    if (art > 2.5) { p = quillt(los, mehr, t0, t); v = (p - quillt(los, mehr, t0, t - e)) / e; } else if (art < 1.5) { p = scheibe(los, mehr, t0, t); v = (p - scheibe(los, mehr, t0, t - e)) / e; } else { p = walze(los, mehr, t0, t); v = (p - walze(los, mehr, t0, t - e)) / e; }
  }

  /** Wie im freien Fall: erst kaum, zuletzt unendlich schnell, und je enger, desto schneller herum. Was es an Schwung noch hat, trägt es am Anfang weiter hinaus. */
  vec3 sturz(vec3 p, vec3 v, vec3 a, float kreist, float s, float dauer) {
    float x = clamp(s / dauer, 0.0, 0.9999), rest = 1.0 - x * x;
    return um(p + v * max(s, 0.0) * (1.0 - x) * (1.0 - x) + min(s, 0.0) * v, a, -log(rest) * kreist) * pow(rest, 0.667);
  }
  /**
   * Der ganze Weg bis zum Augenblick \`uU\`. Im Sog wird jedes erst langsamer, kehrt um und stürzt auf einer Spirale in den Punkt; was nah ist, zuerst. \`faellt\`: wie weit es darin ist, ab 1 ist es weg.
   * \`da\` ist falsch, solange es noch nicht ausgeworfen wurde.
   */
  bool weg(float art, vec4 los, vec4 mehr, float schwung, float t0, out vec3 p, out vec3 v, out float aufprall, out float faellt) {
    faellt = 0.0; aufprall = -1.0; p = v = vec3(0.0);
    if (uU < t0 || uU >= IMPLOSION) return false;
    lageZu(art, los, mehr, schwung, t0, min(uU, SOG), p, v, aufprall);
    if (aufprall >= 0.0 && uU > SOG) return false;
    float s = uU - SOG;
    if (s <= 0.0) return true;
    float r = length(p), dauer = min(0.016 + 0.07 * pow(clamp((r - 1.0) / 15.0, 0.0, 1.0), 0.75) + 0.004 * mehr.y + 0.022 * gEigen, IMPLOSION - SOG - 0.0015);
    faellt = s / dauer;
    if (faellt >= 1.0) return false;
    vec3 a = normalize(ACHSE + (mehr.xyz - 0.5) * 0.2); float kreist = 0.45 + 0.4 * mehr.w + 0.5 * gEigen, e = 0.0006;
    vec3 jetzt = sturz(p, v, a, kreist, s, dauer), eben = sturz(p, v, a, kreist, s - e, dauer);
    v = (jetzt - eben) / e; p = jetzt;
    return true;
  }

  /** Wie heiß: 1 weiß, 0,5 orange, 0,25 dunkelrot, darunter Gestein. Kleines kühlt schneller; nahe der Naht und im Sog wird alles wieder heiß. */
  float hitze(vec3 p, float alter, float gross, float faellt) {
    float kuehlt = 0.026 + 0.1 * smoothstep(0.0, 0.5, gross), t = min(uU, SOG), ab = length(vec2(length(p - ACHSE * dot(p, ACHSE)) - naht(t), dot(p, ACHSE)));
    float h = 1.08 * exp(-alter / kuehlt) + 0.8 * exp(-ab * ab / 0.5) * (1.0 - smoothstep(0.0, 0.5, faellt));
    return max(min(h, 1.1), 1.02 * smoothstep(0.18, 1.0, faellt) * (0.62 + 0.38 * exp(-length(p) / 3.5)));
  }
`;
/** Die Farbe glühenden Gesteins nach seiner Hitze, und das Licht, das die Naht auf alles ringsum wirft. */
const FARBE = /* glsl */ `
  vec3 gluehfarbe(float h) {
    vec3 c = vec3(0.34, 0.016, 0.003) * smoothstep(0.1, 0.34, h);
    c = mix(c, vec3(1.35, 0.2, 0.014), smoothstep(0.3, 0.54, h)); c = mix(c, vec3(2.4, 0.74, 0.1), smoothstep(0.52, 0.78, h));
    return mix(c, vec3(3.4, 2.9, 2.1), smoothstep(0.74, 1.0, h));
  }
  /** Helles läuft weich in Weiß aus, wie im Bild der Scheiben. */
  vec3 auslaufen(vec3 c) { return mix(c, 1.0 - exp(-c * 1.6), smoothstep(0.7, 1.3, max(c.r, max(c.g, c.b)))); }
`;
/** Die Sonne steht links oben und ein wenig vorn, wie in den Scheiben: Den Körpern bleibt eine helle und eine Schattenseite. */
const SONNE = 'normalize(vec3(-0.75, 0.45, 0.3))';

// ---------------------------------------------------------------- Die Körper

export const KOERPER_ECKEN = /* glsl */ `
  attribute vec4 aLos; attribute vec4 aMehr;
  /** Wo die Mitte dieses Stücks in der Platte sitzt, aus der es bricht; sonst 0. */
  attribute vec3 aPlatz;
  /** x: Art des Flugs, y: Größe, z: wann die Platte bricht (0: kein Teil einer Platte), w: eine Zahl je Stück. */
  attribute vec4 aArt;
  /** Bei Platten 2 in der Mitte der alten Oberfläche, 1 an ihrem Rand, 0,6 oben am Bruch, 0 unten; bei Splittern eine Zahl je Ecke. */
  attribute float aKruste;
  varying vec3 vOrt; varying vec3 vWelt; varying vec3 vInnen; varying vec3 vWerte; varying vec3 vRest;
  ${RAHMEN}
  ${FLUG}
  void main() {
    vec3 p, v; float aufprall, faellt, mass, t0 = beginn(aLos, aMehr);
    bool platte = aArt.z > 0.0; if (platte) {
      gEigen = zahl(aArt.w + 13.0) - 0.5; gBruch = t0 + aArt.z * (1.15 - 0.3 * length(aPlatz));
      gStoss = vec3(0.7, 0.45, 1.25) * (vec3(zahl(aArt.w + 17.0), zahl(aArt.w + 19.0), zahl(aArt.w + 23.0)) - vec3(0.5, 0.5, 0.45));
    }
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vOrt = vWelt = vInnen = vWerte = vec3(0.0); vRest = vec3(0.0, 0.0, aKruste);
    if (!weg(aArt.x, aLos, aMehr, platte ? 1.05 : 1.0, t0, p, v, aufprall, faellt) || aufprall > 0.004) return;
    float alter = uU - t0, gross = aArt.y, waechst = smoothstep(0.0, 0.006, alter) * (1.0 - smoothstep(0.0, 0.004, aufprall));
    // Das Taumeln, für alle Stücke einer Platte dasselbe.
    vec3 a = normalize(aMehr.xyz - 0.5 + 1e-3); float w = alter * (platte ? 9.0 : 14.0 + 50.0 * aMehr.w * (1.0 - smoothstep(0.1, 0.6, gross))) + aLos.w * 6.28;
    vec3 q = position;
    if (platte) {
      // Erst reißt sie, dann treiben die Stücke auseinander, jedes mit eigenem Drall, die äußeren zuerst.
      float los = max(alter - aArt.z * (1.15 - 0.3 * length(aPlatz)), 0.0), los2 = los / (los + 0.05);
      vec3 b = normalize(vec3(zahl(aArt.w), zahl(aArt.w + 1.0), zahl(aArt.w + 2.0)) - 0.5);
      q = um(q * (1.0 - 0.1 * smoothstep(0.0, 0.01, los)), b, los * (12.0 + 30.0 * zahl(aArt.w + 5.0)));
      q += aPlatz * (1.0 + 0.05 * smoothstep(0.3, 1.0, alter / aArt.z) + 3.2 * los2 * (0.5 + zahl(aArt.w + 9.0))) + b * los2 * 1.5;
      q *= gross;
      vRest.xy = vec2(smoothstep(0.3, 1.0, alter / aArt.z) * (1.0 - 0.7 * los2), 1.0);
    } else q *= gross;
    q = um(q, a, w) * waechst;
    // Im Sog zieht es jedes in die Länge, auf den Punkt zu, und quer wird es dünn.
    if (faellt > 0.0) { vec3 hin = normalize(p + 1e-4); float zieht = smoothstep(0.25, 1.0, faellt), l = dot(q, hin); q = (q - hin * l) * (1.0 - 0.72 * zieht) + hin * l * (1.0 + 2.6 * zieht); q *= 1.0 - 0.8 * zieht * zieht; }
    vOrt = p + q; vInnen = position * gross + aPlatz * gross + aArt.w * 3.0;
    float h = platte ? max(0.78 * hitze(p, alter * 1.5, 0.2, 0.0), 0.95 * smoothstep(0.3, 1.0, faellt)) : hitze(p, alter * 1.25, gross, faellt);
    vWerte = vec3(h, verdeckt(vOrt), aArt.w);
    vWelt = inDieWelt(vOrt, mass); gl_Position = projectionMatrix * viewMatrix * vec4(vWelt, 1.0);
  }`;
export const KOERPER_PUNKTE = /* glsl */ `
  varying vec3 vOrt; varying vec3 vWelt; varying vec3 vInnen; varying vec3 vWerte; varying vec3 vRest; uniform float uU; uniform float uNahtweite;
  const vec3 ACHSE = ${v3(ACHSE)};
  ${RAHMEN_PUNKTE}
  ${FARBE}
  float wuerfel(vec3 p) { p = fract(p * 0.3183099 + vec3(0.1, 0.23, 0.37)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float rausch(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(wuerfel(i), wuerfel(i + vec3(1, 0, 0)), f.x), mix(wuerfel(i + vec3(0, 1, 0)), wuerfel(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(wuerfel(i + vec3(0, 0, 1)), wuerfel(i + vec3(1, 0, 1)), f.x), mix(wuerfel(i + vec3(0, 1, 1)), wuerfel(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  void main() {
    gl_FragDepth = tiefeVorDemGlas(vWelt);
    if (vWerte.y > 0.5) discard;
    vec3 n = normalize(cross(dFdx(vOrt), dFdy(vOrt)));
    float grob = rausch(vInnen * 7.0), fein = rausch(vInnen * 23.0), korn = grob * 0.6 + fein * 0.4;
    // Die Bruchfläche ist rau: Das Korn kippt das Licht.
    bool scholle = vRest.y > 0.5, erdboden = scholle && vRest.z > 0.9;
    n = normalize(n + (vec3(grob, fein, rausch(vInnen * 11.0 + 5.0)) - 0.5) * (scholle && !erdboden ? 1.25 : 0.6));
    // Dunkler Basalt, hellerer Granit, manches rostig; quer hindurch laufen Schichten.
    vec3 stein = mix(vec3(0.055, 0.05, 0.052), vec3(0.17, 0.14, 0.12), fract(vWerte.z * 7.3)); stein = mix(stein, vec3(0.15, 0.075, 0.045), 0.6 * step(0.72, fract(vWerte.z * 3.7)));
    stein *= 0.45 + 1.1 * korn; stein *= 0.82 + 0.3 * sin(vInnen.y * 26.0 + grob * 7.0);
    // Die Naht leuchtet vom nächsten Punkt ihres Rings her.
    vec3 quer = vOrt - ACHSE * dot(vOrt, ACHSE), zurNaht = normalize(quer + 1e-4) * uNahtweite - vOrt; float weit = dot(zurNaht, zurNaht);
    vec3 licht = vec3(1.0, 0.93, 0.82) * 4.2 * max(dot(n, ${SONNE}), 0.0) + vec3(5.2, 1.75, 0.4) * max(dot(n, normalize(zurNaht)), 0.0) / (1.0 + 0.16 * weit) + vec3(0.13, 0.14, 0.18);
    // Was vor den Kugeln treibt, hat ihre Glut im Rücken: Sie greift um den Rand herum, und je mehr sie aufglühen, desto weiter. Sonst stünden abgewandte Splitter als schwarze Löcher davor.
    float glut = smoothstep(0.66, 0.8, uU); licht += vec3(1.5, 0.5, 0.15) * glut * (0.35 + 0.65 * (1.0 - abs(n.z))) + vec3(0.5, 0.42, 0.36) * (0.5 + 0.5 * dot(n, ${SONNE}));
    // Streiflicht an der Kante zur Sonne hin.
    licht += vec3(1.0, 0.9, 0.78) * 1.6 * pow(1.0 - abs(n.z), 3.0) * smoothstep(-0.2, 0.6, dot(n.xy, vec2(-0.857, 0.514)));
    // Außen kühlt es zuerst: eine dunkle Haut, in deren Rissen es noch glüht.
    // Was Kruste war, ist schon kalt; heiß sind die frischen Bruchflächen und die Unterseite.
    float kalt = scholle ? smoothstep(0.0, 0.62, vRest.z + (korn - 0.5) * 0.5) * 0.8 + (erdboden ? 0.2 : 0.0) : 0.55 * smoothstep(0.35, 0.65, vRest.z * 0.6 + grob * 0.4);
    // Nur hier und da ein kurzer Riss: Zusammenhängend sähe es nach einem aufgemalten Netz aus.
    float riss = (1.0 - smoothstep(0.0, 0.03, abs(rausch(vInnen * 4.3 + 9.0) - 0.5 + (fein - 0.5) * 0.12))) * smoothstep(0.52, 0.72, rausch(vInnen * 2.1 + 31.0)), h = vWerte.x * (0.74 + 0.3 * fein) * (1.0 - 0.8 * kalt) + riss * 0.3 * smoothstep(0.08, 0.4, vWerte.x);
    float kante = 0.0;
    if (erdboden) {
      // Oben liegt noch, was einmal Land und Meer war: Wald, Steppe, Meeresgrund, Eis, und vom Rand her ist es verkohlt.
      float was = rausch(vInnen * 1.7 + 3.0) * 0.7 + grob * 0.3, innen = vRest.z - 1.0 + (korn - 0.5) * 0.5;
      vec3 land = mix(vec3(0.05, 0.13, 0.25), vec3(0.11, 0.19, 0.06), smoothstep(0.4, 0.46, was)); land = mix(land, vec3(0.34, 0.25, 0.13), smoothstep(0.52, 0.6, was)); land = mix(land, vec3(0.62, 0.64, 0.66), smoothstep(0.68, 0.74, was));
      stein = mix(stein * 0.55, land * (0.6 + 0.8 * fein), smoothstep(0.05, 0.32, innen));
      kante = (1.0 - smoothstep(0.0, 0.13, innen)) * step(vRest.z, 1.35);
    } else if (scholle) { stein *= 1.5; kante = smoothstep(0.42, 0.6, vRest.z) * 0.5; }
    // Ein Splitter glüht an seinen schärfsten Ecken am längsten nach.
    else kante = smoothstep(0.5, 0.95, vRest.z + (korn - 0.5) * 0.45) * 0.8;
    float nach = max(vWerte.x, 0.24 * smoothstep(0.66, 0.78, uU));
    vec3 c = stein * licht + gluehfarbe(h) * (0.75 + 0.5 * korn);
    // Kurz bevor eine Platte bricht, leuchtet es aus ihren Fugen.
    // Die Bruchkante glüht am längsten, und kurz bevor ein Brocken bricht, leuchten seine Fugen.
    c += gluehfarbe(0.3 + 0.55 * nach + 0.3 * vRest.x) * kante * smoothstep(0.04, 0.3, nach + 0.5 * vRest.x) * (0.35 + 0.9 * fein);
    c += vec3(1.1, 0.2, 0.025) * vRest.x * riss;
    gl_FragColor = vec4(auslaufen(c), 1.0);
  }`;

// ---------------------------------------------------------------- Staub, Tropfen, Funken und Dampf

/** Die Farbe kommt schon mit der Deckung malgenommen heraus: So liegen leuchtende Funken (Deckung 0) und dunkler Staub in EINEM Aufruf. */
export const STAUB_ECKEN = /* glsl */ `
  attribute vec4 aLos; attribute vec4 aMehr;
  /** x: Art: 0 geworfen, 1 Scheibe, 2 Walze, 3 Dampf; y: Größe; z: 1 Schmelztropfen; w: 1, wer nach der Implosion im Kranz fliegt, 2, wer allein zurückbleibt. */
  attribute vec4 aArt;
  uniform float uHoch;
  /** Wie weit der Ring nach der Implosion ist (\`ringweite\` in verlauf.ts) und wie schnell. */
  uniform vec2 uRing;
  varying vec4 vFarbe; varying vec4 vForm; varying vec2 vDampf;
  /** Wo der Punkt in der Welt ist, und wie breit sein Quadrat dort. */
  varying vec4 vWelt;
  ${RAHMEN}
  ${FLUG}
  ${FARBE}
  void main() {
    vec3 p, v; float aufprall = -1.0, faellt = 0.0, mass, gross = aArt.y, t0 = beginn(aLos, aMehr); bool dampf = aArt.x > 2.5;
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; vFarbe = vForm = vWelt = vec4(0.0); vDampf = vec2(0.0);
    vec3 licht = vec3(0.0); float deckt = 0.0;
    if (uU >= IMPLOSION) {
      if (uU < RING || aArt.w < 0.5) return;
      float x = clamp((uU - RING) / (1.0 - RING), 0.0, 1.0), w = aLos.x * 6.28319, laeuft = uRing.x;
      vec3 raus = QUER * cos(w) + VORN * sin(w);
      if (aArt.w > 1.5) {
        // Ein paar Körner bleiben allein in der Leere und verglimmen sehr langsam.
        float weit = 1.5 + 9.0 * aLos.z; p = (normalize(vec3(aLos.x, aLos.y, aLos.w) - 0.5) * weit) * (0.25 + 0.75 * (1.0 - pow(1.0 - x, 3.0))); v = vec3(0.0);
        licht = gluehfarbe(0.3 + 0.32 * aMehr.y) * smoothstep(0.02, 0.25, x) * (0.75 + 0.25 * sin(uFunk * (1.0 + 2.0 * aMehr.z) + aMehr.w * 20.0)); gross = 0.035 + 0.03 * aMehr.x;
      } else {
        // Der Kranz: dicht am Ring, mancher Funke bleibt zurück.
        float bleibt = pow(aMehr.x, 3.0); p = raus * laeuft * (1.0 - 0.3 * bleibt * bleibt) * (1.0 + 0.012 * (aMehr.y - 0.5)) + ACHSE * (aLos.y - 0.5) * 0.015 * laeuft; v = raus * uRing.y * 0.22 * (1.0 - 0.3 * bleibt * bleibt);
        float h = (0.84 - 0.34 * aMehr.z) * (1.0 - 0.75 * smoothstep(0.0, 0.85, x)); licht = gluehfarbe(h) * (1.0 - smoothstep(15.0, 23.5, laeuft + 3.0 * aMehr.w)); gross = (0.012 + 0.022 * aMehr.w * aMehr.w) * min(1.0, 0.35 + laeuft * 0.07);
      }
    } else {
      if (!weg(dampf ? 3.0 : aArt.x, aLos, aMehr, 1.0, t0, p, v, aufprall, faellt)) return;
      float alter = uU - t0;
      if (dampf) {
        // Gesteinsdampf und Staub: quillt auf, leuchtet erst von innen und steht dann als grauer Dunst.
        float h = 0.92 * exp(-alter / 0.022); gross *= 0.35 + 1.5 * (1.0 - exp(-alter / 0.05)); gross *= 1.0 - 0.8 * smoothstep(0.0, 1.0, faellt);
        vec3 zurNaht = p - ACHSE * dot(p, ACHSE); float ab = length(p - normalize(zurNaht + 1e-4) * naht(min(uU, SOG)));
        deckt = 0.26 * smoothstep(0.0, 0.01, alter) * (0.3 + 0.7 * exp(-alter / 0.07)) * (1.0 - 0.6 * smoothstep(0.5, 1.0, faellt));
        licht = (vec3(0.085, 0.062, 0.052) + vec3(2.0, 0.66, 0.24) * exp(-ab * ab * 3.0) + vec3(1.1, 0.3, 0.06) / (1.0 + 0.9 * ab * ab) + gluehfarbe(h) * 0.5 + gluehfarbe(0.85 * smoothstep(0.3, 1.0, faellt)) * 0.4) * deckt;
        vDampf = vec2(1.0, aMehr.w * 40.0); v = vec3(0.0);
      } else if (aufprall > 0.0) {
        // Zurückgefallen: ein kurzer Blitz am Boden, dann eine Weile ein Glutpunkt.
        float blitz = exp(-aufprall / 0.0018), glimmt = exp(-aufprall / 0.009);
        if (glimmt < 0.03) return;
        licht = gluehfarbe(0.34 + 0.5 * blitz) * (0.55 * glimmt + 0.6 * blitz); gross = min(gross, 0.03) * (0.8 + 1.1 * blitz) + 0.008; v = vec3(0.0);
      } else {
        float h = hitze(p, alter * (aArt.z > 0.5 ? 0.33 : 1.0 - 0.45 * aMehr.y), gross, faellt);
        gross *= 1.0 - 0.45 * faellt; licht = gluehfarbe(h) * (aArt.z > 0.5 ? 1.25 : 0.95);
        // Kalter Staub: von der Sonne und von der Naht beschienen, und er deckt zu, was hinter ihm ist.
        float kalt = 1.0 - smoothstep(0.12, 0.4, h); vec3 zurNaht = p - ACHSE * dot(p, ACHSE); float ab = length(p - normalize(zurNaht + 1e-4) * naht(min(uU, SOG)));
        deckt = 0.85 * kalt; licht += (mix(vec3(0.24, 0.2, 0.175), vec3(0.72, 0.62, 0.53), aMehr.y * aMehr.y) + vec3(1.7, 0.56, 0.13) / (1.0 + 0.3 * ab * ab)) * deckt * (0.55 + 0.45 * aMehr.z);
      }
      licht *= smoothstep(0.0, 0.002, alter); deckt *= smoothstep(0.0, 0.002, alter);
    }
    float weg2 = 1.0 - verdeckt(p);
    if (weg2 < 0.02) return;
    vec3 welt = inDieWelt(p, mass); gl_Position = projectionMatrix * viewMatrix * vec4(welt, 1.0);
    float px = projectionMatrix[1][1] * uHoch * 0.5 / max(0.1, gl_Position.w), dick = 2.0 * gross * mass * px;
    // So weit kommt es in einem Sechzigstel des Films: daraus wird ein Strich in Flugrichtung.
    vec2 zieht = v.xy * 0.0011 * mass * px; float lang = min(length(zieht), uHoch * 0.011 + 5.0 * dick);
    // Was dünner wäre als ein Bildpunkt, wird stattdessen schwächer, sonst flimmerte es.
    float soll = max(dick, 1.3), schwach = dampf && uU < IMPLOSION ? 1.0 : min(1.0, dick / soll); schwach *= mix(1.0, soll / (soll + lang), 0.45);
    gl_PointSize = min(soll + lang + 1.0, dampf ? 300.0 : 120.0);
    vWelt = vec4(welt, gl_PointSize / px);
    vForm = vec4(lang > 0.5 ? normalize(zieht) : vec2(1.0, 0.0), soll * 0.5 / gl_PointSize, lang * 0.5 / gl_PointSize);
    vFarbe = vec4(auslaufen(licht), deckt) * weg2 * schwach;
  }`;
export const STAUB_PUNKTE = /* glsl */ `
  varying vec4 vFarbe; varying vec4 vForm; varying vec2 vDampf; varying vec4 vWelt;
  ${RAHMEN_PUNKTE}
  float wuerfel(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float rausch(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wuerfel(i), wuerfel(i + vec2(1, 0)), f.x), mix(wuerfel(i + vec2(0, 1)), wuerfel(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    vec2 q = vec2(gl_PointCoord.x - 0.5, 0.5 - gl_PointCoord.y); float a;
    // Das Quadrat steht quer zum Blick: Jeder Bildpunkt darin hat seine eigene Stelle vor der Scheibe.
    gl_FragDepth = tiefeVorDemGlas(vWelt.xyz + (vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * q.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * q.y) * vWelt.w);
    if (vDampf.x > 0.5) {
      float d = length(q) * 2.0, w = rausch(q * 7.0 + vDampf.y) * 0.6 + rausch(q * 17.0 + vDampf.y) * 0.4;
      a = (1.0 - smoothstep(0.1, 0.95, d + (w - 0.5) * 0.8)) * (1.0 - smoothstep(0.55, 0.98, d));
    } else {
      // Ein Strich: vorn hell, nach hinten schwächer.
      float l = dot(q, vForm.xy), k = dot(q, vec2(-vForm.y, vForm.x)); float d = length(vec2(max(abs(l) - vForm.w, 0.0), k)) / max(vForm.z, 1e-3);
      a = (1.0 - smoothstep(0.55, 1.0, d)) * (vForm.w > 0.02 ? 0.35 + 0.65 * smoothstep(-vForm.w, vForm.w, l) : 1.0);
    }
    if (a < 0.01) discard;
    gl_FragColor = vFarbe * a;
  }`;
