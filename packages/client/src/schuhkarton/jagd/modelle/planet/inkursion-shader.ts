/**
 * Das zweite Programm für die Scheiben, nur während der Inkursion (u > 0): So kostet die heile Erde nichts zusätzlich. Es hängt an das erste an (shader.ts) und nutzt
 * dessen Weltall, Oberfläche und Lufthülle. Wann und wo etwas geschieht, sagt verlauf.ts; hier wird nur gezeichnet. Die Raketen und die Trümmer sind echte Körper und stehen
 * in eigenen Dateien.
 *
 * Gezeichnet wird im Rahmen des Betrachters (x rechts, y oben, z zum Auge): Die beiden Erden stehen so von überall, auch von oben, ganz im Bild.
 */
import { JE_PUNKT, REICHT } from './treffer';
import { ACHSE, PHASE, PORTAL, QUER } from './verlauf';
import { FERNE } from './rahmen';
import { HALBMESSER } from './shader';

const v3 = (a: readonly number[]): string => `vec3(${a.map((x) => x.toFixed(5)).join(', ')})`;

export const INKURSION_PUNKTE = /* glsl */ `
#ifdef INKURSION
  uniform float uU; uniform float uFunk; uniform float uRuhe; uniform float uWeite; uniform float uGross; uniform float uSog;
  uniform vec3 uErde[2]; uniform float uRingweite;
  uniform sampler2D tKarte0; uniform sampler2D tKarte1; uniform sampler2D tTreffer;

  const vec3 ACHSE = ${v3(ACHSE)};
  const vec3 QUER = ${v3(QUER)};
  const vec3 PORT = ${v3(PORTAL.ort)};
  const vec3 HIN = ${v3(PORTAL.hin)};
  const float PHALB = ${PORTAL.halb.toFixed(4)};
  const float RR = ${HALBMESSER.toFixed(1)};
  const float STOSS = ${PHASE.stoss.toFixed(4)};
  const float KERN = ${PHASE.kern.toFixed(4)};
  const float IMPLOSION = ${PHASE.implosion.toFixed(4)};
  const float RING = ${PHASE.ring.toFixed(4)};

  /** Wie stark die Gezeiten sie langziehen, und wie weit sie schon zu einem Körper verschmolzen sind. */
  float gezeit; float eins;

  float wolkig(vec3 p) { return rausch(p) * 0.6 + rausch(p * 2.3 + 4.0) * 0.4; }

  /** Jede der beiden hat ihre feste Lage; die zweite zeigt andere Meere und Länder. */
  mat3 lage(int k) {
    float a = k == 0 ? 1.1 : 4.0, n = k == 0 ? 0.38 : -0.55, ca = cos(a), sa = sin(a), cn = cos(n), sn = sin(n);
    return mat3(ca, 0.0, -sa, 0.0, 1.0, 0.0, sa, 0.0, ca) * mat3(cn, -sn, 0.0, sn, cn, 0.0, 0.0, 0.0, 1.0);
  }

  /** Die Kruste in Schollen: x = Abstand zur nächsten Fuge, y = eine Zahl je Scholle. */
  vec2 schollen(vec3 x) {
    vec3 i = floor(x - 0.5);
    float erst = 9.0, zweit = 9.0, wer = 0.0;
    for (int a = 0; a < 2; a++) for (int b = 0; b < 2; b++) for (int e = 0; e < 2; e++) {
      vec3 z = i + vec3(float(a), float(b), float(e));
      vec3 q = z + vec3(wuerfel(z), wuerfel(z + 3.1), wuerfel(z + 7.7)) - x;
      float w = dot(q, q);
      if (w < erst) { zweit = erst; erst = w; wer = wuerfel(z + 11.3); } else if (w < zweit) zweit = w;
    }
    return vec2(sqrt(zweit) - sqrt(erst), wer);
  }

  /** Glühendes Gestein nach seiner Hitze: dunkelrot, orange, gelb, weiß. */
  vec3 glut(float h) {
    vec3 c = mix(vec3(0.0), vec3(0.42, 0.028, 0.006), smoothstep(0.0, 0.25, h));
    c = mix(c, vec3(1.25, 0.26, 0.015), smoothstep(0.25, 0.55, h));
    c = mix(c, vec3(2.0, 0.85, 0.12), smoothstep(0.55, 0.8, h));
    return mix(c, vec3(3.0, 2.6, 1.9), smoothstep(0.8, 1.05, h));
  }

  // ---------------------------------------------------------------- Die Gestalt

  /** Aus dem Raum in den Raum, in dem die langgezogene Erde wieder eine Kugel ist. Auch für Richtungen. */
  vec3 stauche(vec3 v) { float quer = 1.0 - 0.045 * gezeit; return v / quer + ACHSE * dot(v, ACHSE) * (1.0 / (1.0 + 0.16 * gezeit) - 1.0 / quer); }

  /** Wo ein Strahl die Erde k trifft (negativ: gar nicht); q: der Ort auf der Kugel. */
  float triffErde(vec3 o, vec3 d, int k, float r, float saum, out vec3 q) {
    vec3 os = stauche(o - uErde[k]), ds = stauche(d);
    float lang = length(ds); ds /= lang;
    float b = dot(os, ds), h = b * b - dot(os, os) + r * r;
    // saum: so weit daneben zählt noch, mit der nächsten Stelle der Kugel: Sonst stünden am Rand Treppen.
    if (r < 0.02 || r * r - h > (r + saum) * (r + saum)) return -1.0;
    float t = -b - sqrt(max(h, 0.0));
    q = normalize(os + ds * t);
    return t / lang;
  }

  /** Nach dem Stoß: beide als ein weicher, kochender Körper. Der Abstand zu seiner Haut, und in d2 die zu jeder einzelnen. */
  float gestalt(vec3 p, float r, out vec2 d2) {
    // Im Sog dreht sich alles um die Blickachse, innen schneller.
    float w = uSog * 3.5 * exp(-length(p) / 4.0), cw = cos(w), sw = sin(w);
    p.xy = mat2(cw, sw, -sw, cw) * p.xy;
    float welle = rausch(p * 1.25 + vec3(0.0, uFunk * 0.35, uU * 25.0)) - 0.5;
#ifndef SPARSAM
    welle += 0.45 * (rausch(p * 3.1 - vec3(uFunk * 0.5, uU * 40.0, 0.0)) - 0.5);
#endif
    for (int k = 0; k < 2; k++) d2[k] = (length(stauche(p - uErde[k])) - r) * 0.94;
    float weich2 = 0.05 + 2.4 * eins, h = clamp(0.5 + 0.5 * (d2.y - d2.x) / weich2, 0.0, 1.0);
    float d = mix(d2.y, d2.x, h) - weich2 * h * (1.0 - h);
    // Am meisten kocht es an der Naht.
    float naht = exp(-abs(dot(p, ACHSE)) / 2.2);
    return d - welle * (0.12 + 1.35 * naht) * eins * min(1.0, r / 2.5);
  }

  // ---------------------------------------------------------------- Die Oberfläche

  vec4 wer(int k, ivec2 ecke) { return k == 0 ? texelFetch(tKarte0, ecke, 0) : texelFetch(tKarte1, ecke, 0); }

  /** Was die Treffer an der Stelle q der Erde k anrichten. dunkel: wie weit dort die Lichter aus sind. */
  vec3 einschlaege(vec3 c, int k, vec3 q, float wolke, out float dunkel) {
    dunkel = 0.0;
    ivec2 ecke = ivec2(karte(q) * vec2(256.0, 128.0));
    // So breit ist die Karte gebacken, auch wenn die sparsame Fassung nur den Anfang der Liste liest.
    ecke.x *= ${JE_PUNKT / 4};
    // Der Rand wird mit Rauschen verbogen: Kein Krater ist ein Kreis.
    vec3 krumm = q + (vec3(rausch(q * 38.0), rausch(q * 38.0 + 5.0), rausch(q * 38.0 + 9.0)) - 0.5) * 0.032
      + (vec3(rausch(q * 110.0), rausch(q * 110.0 + 2.0), rausch(q * 110.0 + 7.0)) - 0.5) * 0.012;
    // So weit reicht die Liste: Bis dahin muss jeder Treffer verblasst sein.
    float reicht = ${REICHT.toFixed(2)};
    int letzter = int(wer(k, ecke + ivec2(TREFFER_JE / 4 - 1, 0)).a * 255.0 + 0.5) - 1;
    if (letzter >= 0) reicht = min(reicht, length(q - texelFetch(tTreffer, ivec2(letzter, 0), 0).xyz));
    for (int j = 0; j < TREFFER_JE; j++) {
      int nr = int(wer(k, ecke + ivec2(j / 4, 0))[j % 4] * 255.0 + 0.5) - 1;
      if (nr < 0) break;
      vec4 a = texelFetch(tTreffer, ivec2(nr, 0), 0), b = texelFetch(tTreffer, ivec2(nr, 1), 0);
      float alter = uU - a.w;
      if (alter < 0.0) continue;
      float fern = length(q - a.xyz), da = 1.0 - smoothstep(reicht * 0.7, reicht, fern);
      if (da <= 0.0) continue;
      float gross = (0.022 + 0.07 * b.x * b.x) * (0.8 + 0.4 * wuerfel(vec3(float(nr), 2.0, 7.0))), weit = length(krumm - a.xyz);
      float jung = exp(-alter / 0.022), warm = exp(-alter / 0.25);
      float korn = rausch(q * 130.0 + float(nr)) * 0.6 + rausch(q * 310.0) * 0.4;
      // Dunkler Ruß, nach außen ausgefranst.
      float russ = (1.0 - smoothstep(gross * 0.8, gross * (1.7 + 1.8 * rausch(q * 47.0 + float(nr))), weit)) * (0.3 + 0.4 * korn);
      c = mix(c, vec3(0.035, 0.024, 0.02), russ * da);
      // Ausgeworfene Strahlen: erst glühend, dann bleiben sie als dunkle Streifen.
      vec3 radial = normalize(q - a.xyz * dot(q, a.xyz) + vec3(1e-4));
      float strahl = smoothstep(0.58, 0.85, rausch(radial * 4.0 + float(nr)) * 0.75 + rausch(q * 60.0) * 0.25) * (1.0 - smoothstep(gross, gross * (1.8 + 2.2 * rausch(radial * 2.3)), weit)) * smoothstep(gross * 0.8, gross * 1.2, weit);
      // Helle und dunkle Auswurfdecke gemischt, sonst sähe jeder alte Treffer wie ein Seeigel aus.
      c = mix(c, mix(vec3(0.05, 0.032, 0.026), vec3(0.24, 0.17, 0.13), korn), strahl * 0.35 * da);
      c += glut(0.35 + 0.25 * korn) * strahl * jung * da * 0.45 * step(0.5, b.y);
      // Das Loch: ein heller Kern, der schnell zu dunklem, rissigem Gestein abkühlt, in dem nur noch Nester glimmen.
      if (weit < gross * 1.6) {
        float loch = (1.0 - smoothstep(gross * 0.75, gross * 1.05, weit)) * da;
        float mitte = 1.0 - smoothstep(0.0, gross * 0.8, weit);
        vec3 stein = vec3(0.085, 0.055, 0.044) * (0.3 + 1.4 * korn);
        float ader = 1.0 - abs(2.0 * rausch(krumm * 90.0 + float(nr) * 7.0) - 1.0);
        // Die Glut in den Rissen hält lange: So sieht man die Treffer auch auf der Nachtseite noch.
        stein += glut(0.5 + 0.35 * korn) * smoothstep(0.82 - 0.3 * warm, 0.97, ader) * min(1.0, warm * 1.4) * (0.55 + 0.75 * mitte);
        stein += glut(0.6) * smoothstep(0.65, 0.88, korn) * mitte * warm;
        stein += glut(0.36) * mitte * mitte * warm * 0.8;
        c = mix(c, stein, loch);
        c += glut(min(1.05, 0.45 + 0.55 * mitte + 0.25 * korn)) * loch * jung * (0.35 + 0.65 * max(mitte, korn));
        // Der Wall: sein Grat fängt Licht und glimmt, solange er frisch ist.
        float wall = (weit - gross * 1.1) / (gross * 0.12);
        c = mix(c, vec3(0.16, 0.11, 0.085) * (0.4 + korn), exp(-wall * wall) * 0.6 * da);
        c += glut(0.46 + 0.35 * korn) * exp(-wall * wall * 2.0) * max(jung, warm * (0.35 + 0.55 * korn)) * da;
      }
      // Sein Feuerschein liegt warm auf Wolken und Boden ringsum.
      c += vec3(1.1, 0.42, 0.1) * exp(-fern * fern / (gross * gross * 9.0)) * jung * (0.25 + 0.6 * wolke) * b.x * da;
      // Blitz, und der Druck läuft als weiche Welle durch die Wolken.
      c += vec3(2.6, 2.0, 1.3) * exp(-alter / 0.0035) * exp(-weit * weit / (gross * gross * 2.5)) * (0.35 + 0.65 * b.y) * (1.0 - 0.6 * uRuhe) * da;
      float ring = alter * 5.0;
      if (ring < 0.3) {
        float saum = (fern - ring) / (0.01 + ring * 0.09);
        c += vec3(0.62, 0.6, 0.6) * exp(-saum * saum) * (1.0 - ring / 0.3) * (0.15 + 0.85 * wolke) * b.x * (0.6 + 0.8 * rausch(q * 60.0)) * da;
      }
      dunkel = max(dunkel, (1.0 - smoothstep(gross * 2.2, gross * 3.8, fern)) * min(1.0, alter * 60.0) * da);
    }
    return c;
  }

#ifdef SPARSAM
  // Im kleinen Bild zerfielen hauchdünne Sprünge in Punkte, und einzelne weiße Bildpunkte würden beim Vergrößern zu Klötzchen.
  const float RISSBREIT = 1.9; const float RISSHEISS = 0.74;
#else
  const float RISSBREIT = 1.0; const float RISSHEISS = 1.08;
#endif
  /**
   * Gerissene Kruste über dem, was schon da ist (c). p: Ort, mass: Schollen je Einheit, hitze: wie heiß darunter. Die Fugen sind verschieden breit und hell, ihr Kern gelbweiß, sie
   * strahlen in die Ränder, und jede Scholle liegt ein wenig anders gekippt zum Licht.
   */
  vec3 gerissen(vec3 c, vec3 p, float mass, float hitze, float deckt) {
    vec3 x = p * mass + (vec3(rausch(p * mass * 1.7), rausch(p * mass * 1.7 + 4.0), rausch(p * mass * 1.7 + 8.0)) - 0.5) * 1.3;
    vec2 s = schollen(x);
    float streu = rausch(x * 0.6 + 2.0), stark = rausch(x * 1.4 + 11.0);
    float breit = (0.012 + 0.3 * streu * streu * streu) * (0.35 + hitze) * RISSBREIT;
    float kern = 1.0 - smoothstep(breit * 0.35, breit, s.x);
    // Gekippte Schollen: manche fangen Licht, manche liegen im Schatten, und an einer Seite steht eine helle Bruchkante.
    float kipp = s.y - 0.5;
    vec3 platte = c * (1.0 + kipp * 0.9) * mix(1.0, 0.55, smoothstep(0.35, 1.0, hitze) * deckt);
    platte += glut(0.2 + 0.25 * hitze) * smoothstep(0.05, 0.4, kipp) * (1.0 - smoothstep(breit, breit + 0.28, s.x)) * hitze;
    // Der Schein aus der Fuge auf die Ränder daneben.
    platte += vec3(0.75, 0.17, 0.02) * exp(-max(s.x - breit, 0.0) / (0.06 + 0.16 * streu)) * hitze * (0.35 + stark) * 0.65;
    float heiss = clamp(hitze * (0.45 + 1.1 * stark) * (0.75 + 0.5 * (1.0 - s.x / max(breit, 1e-3))), 0.0, RISSHEISS);
    return mix(platte, glut(heiss), kern * smoothstep(0.08, 0.3, hitze * (0.4 + stark)));
  }

  /** Die ganze Oberfläche der Erde k am Ort q. hin: Richtung zur anderen, in denselben Maßen. N: die Neigung im Raum. */
  vec3 boden(int k, vec3 q, vec3 d, vec3 sonne, float fein) {
    vec3 hin = k == 0 ? ACHSE : -ACHSE;
    float zu = dot(q, hin);
    // Die Gezeiten ziehen Wolken und Luft zur anderen hinüber.
    gZug = hin; gGezeit = gezeit;
    float dunkel = 0.0;
    mat3 m = lage(k);
    // Am Anfang liegt die erste noch so, wie man sie eben gesehen hat, und geht weich in ihre neue Lage über.
    float neu = k == 0 ? smoothstep(0.004, 0.09, uU) : 1.0;
    float stoss = clamp((uU - STOSS - (k == 0 ? 0.015 : 0.028)) / 0.075, 0.0, 1.0);
    gDunkel = max(stoss, gezeit * smoothstep(0.3, 0.9, zu));
    vec3 c = erde(m * q, m * -d, m * sonne, fein);
    if (neu < 1.0) c = mix(erde(dreh() * gWelt * q, dreh() * gWelt * -d, dreh() * uSonne, fein), c, neu);
    float wolke = gWolke;
    c = einschlaege(c, k, q, wolke, dunkel);
    // Wo getroffen wurde, sind die Städte dunkel: ihr Licht wird wieder abgezogen.
    c = max(c - gStadt * dunkel, 0.0);
    // Auf der zugewandten Seite reißt die Kruste, darunter liegt Glut.
    if (gezeit > 0.0 && zu > 0.25) {
      float reisst = smoothstep(0.25, 0.95, zu) * gezeit;
      vec2 s = schollen(q * 9.0 + (rausch(q * 21.0) - 0.5) * 0.8);
      float fuge = 1.0 - smoothstep(0.02, 0.02 + 0.2 * reisst * reisst, s.x);
      c = mix(c, vec3(0.03, 0.018, 0.015), reisst * 0.3);
      c += glut(0.25 + 0.6 * reisst) * fuge * step(1.15 - reisst * 1.5, s.y + rausch(q * 4.0) * 0.4);
    }
    // Die Stoßwelle läuft um die Kugel, hinter ihr bricht die Kruste in feine glühende Risse auf.
    if (stoss > 0.0) {
      float winkel = acos(clamp(zu, -1.0, 1.0)), front = stoss * 3.35;
      winkel += (rausch(q * 6.0) - 0.5) * 0.22;
      if (winkel < front) {
        float hitze = exp(-winkel * 1.0) * (1.0 - 0.3 * smoothstep(0.0, 0.25, uU - STOSS - 0.08));
        // Grobe Platten zuerst, darin feine Sprünge.
        c = gerissen(c, q, 5.5, clamp(hitze * 1.15 + 0.12, 0.0, 1.0), 0.8);
#ifndef SPARSAM
        c = gerissen(c, q + 7.0, 15.0, hitze * 0.75, 0.35);
#endif
        c += glut(hitze) * smoothstep(0.55, 1.0, hitze) * 0.45 * rausch(q * 24.0);
      }
      if (stoss < 1.0) {
        float saum = (winkel - front) / 0.06;
        c += vec3(2.4, 1.5, 0.8) * exp(-saum * saum * 3.0) * (0.25 + 1.5 * rausch(q * 55.0)) * (1.0 - 0.6 * stoss);
        c = mix(c, vec3(0.5, 0.38, 0.3), exp(-pow((winkel - front + 0.17) / 0.13, 2.0)) * 0.55 * (1.0 - stoss));
      }
    }
    return c;
  }

  /** Das Innere, das nach außen kocht: dunkle Schollen auf flüssigem Gestein. */
  vec3 brodeln(vec3 p, float hitze) {
    vec3 fluss = p * 1.5 + vec3(rausch(p * 0.8 + uFunk * 0.2), rausch(p * 0.8 + 5.0), rausch(p * 0.8 - uFunk * 0.15)) * 2.2 + vec3(0.0, uU * 14.0, uFunk * 0.12);
    // Große Flecken, in denen es heißer oder schon erkaltet ist, sonst sähe alles gleich aus.
    float fleck = wolkig(fluss * 0.55);
    float h = clamp(hitze * (0.25 + 1.5 * fleck), 0.0, 1.05);
    float grund = rausch(fluss * 3.7) * 0.6 + rausch(fluss * 9.0) * 0.4;
    vec3 kruste = vec3(0.07, 0.033, 0.027) * (0.35 + 1.4 * grund) + glut(h * 0.5 * smoothstep(0.45, 0.9, grund));
#ifdef SPARSAM
    return gerissen(kruste, fluss * 0.5, 4.2, h, 0.9);
#else
    vec3 c = gerissen(kruste, fluss * 0.5, 3.2, h, 0.9);
    return gerissen(c, fluss * 0.5 + 9.0, 8.0, h * 0.7, 0.3);
#endif
  }

  // ---------------------------------------------------------------- Das Portal und der Raum dahinter

  /** Der andere Weltraum: dieselbe Art Sterne, aber andere, und ein blaugrüner Nebel mit dunklen Bändern. */
  vec3 jenseits(vec3 d, float pixel) {
    mat3 m = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6);
    vec3 e = m * d;
    float n = wolkig(e * 2.4 + 11.0), band = wolkig(e * 6.0 + 2.0);
    float fein = wolkig(e * 17.0 + n * 3.0);
    vec3 c = weltall(e, pixel) * 1.5 + vec3(0.004, 0.012, 0.02);
    // Schwaden mit hellen Kämmen und dunklen Lücken.
    c += vec3(0.02, 0.3, 0.3) * pow(smoothstep(0.35, 0.9, n * 0.75 + fein * 0.35), 2.0) + vec3(0.42, 0.1, 0.5) * pow(smoothstep(0.45, 0.95, band * 0.7 + fein * 0.4), 2.0)
      + vec3(0.75, 0.8, 0.6) * pow(smoothstep(0.55, 0.9, n * band * 1.7 + fein * 0.2), 4.0);
    c *= 1.0 - 0.6 * smoothstep(0.55, 0.75, rausch(e * 11.0)) * smoothstep(0.4, 0.7, n);
    return c;
  }

  /** Der Rand: haarfein und weißglühend, mit Funken, die tangential wegfliegen. x: Ort auf der Ebene, von der Mitte aus. */
  vec3 rand(vec3 x, float pixel) {
    float halb = PHALB * uWeite;
    vec3 u = normalize(cross(HIN, vec3(0.0, 1.0, 0.0))), v = cross(u, HIN);
    vec2 p = vec2(dot(x, u), dot(x, v));
    float r = length(p), ab = r - halb, w = atan(p.y, p.x);
    float flirr = uRuhe > 0.5 ? 1.0 : 0.85 + 0.3 * rausch(vec3(w * 24.0, uFunk * 9.0, uU * 300.0));
    float dick = max(0.028, pixel * 0.9);
    // Der Rand ist ein Schlauch aus Plasma: Er wallt, ist stellenweise dicker, und Schlieren laufen an ihm entlang. Gerechnet auf einem Kreis, damit keine Naht entsteht.
    vec2 kreis = vec2(cos(w), sin(w));
    float lauf = uRuhe > 0.5 ? 0.0 : uFunk * 1.3 + uU * 60.0;
    float wall = rausch(vec3(kreis * 7.0, lauf)) - 0.5, fein2 = rausch(vec3(kreis * 23.0, lauf * 2.3)) - 0.5;
    float ab2 = ab + wall * 0.16 + fein2 * 0.07;
    vec2 zieh = vec2(cos(w - lauf * 0.25 - ab * 1.8), sin(w - lauf * 0.25 - ab * 1.8));
    float plasma = rausch(vec3(zieh * 12.0, ab * 4.0 - lauf * 0.6)) * 0.65 + rausch(vec3(zieh * 31.0, ab * 11.0)) * 0.35;
    vec3 c = vec3(3.6, 3.5, 3.4) * exp(-pow(ab2 / (dick * 1.6 + 0.02), 2.0)) * flirr;
    c += mix(vec3(1.7, 0.55, 0.18), vec3(1.6, 1.25, 1.5), plasma) * exp(-abs(ab2) / (0.09 + 0.22 * plasma * plasma)) * smoothstep(0.3, 0.85, plasma) * 1.5;
    c += vec3(0.35, 0.2, 0.45) * exp(-abs(ab) / 0.75) * 0.5;
    // Feine Blitze, die vom Rand ausschlagen und gleich wieder weg sind.
    float takt = floor(lauf * 5.0);
    float ader = 1.0 - abs(2.0 * rausch(vec3(kreis * 16.0 + (rausch(vec3(kreis * 30.0, ab * 9.0)) - 0.5) * 1.6, ab * 3.5 + takt * 7.3)) - 1.0);
    float wo = step(0.6, rausch(vec3(kreis * 3.0, takt * 1.7)));
    c += vec3(2.2, 2.0, 2.8) * smoothstep(0.955, 0.995, ader) * exp(-abs(ab) / 0.32) * wo * (1.0 - 0.7 * uRuhe);
    // Funken: jeder löst sich an einer Stelle des Rands und fliegt geradeaus weiter, in der Richtung, in der der Rand dort läuft.
    const int FUNKEN = 46;
    float zeit = uFunk * 1.6 + uU * 90.0;
    float dreht = w / (2.0 * PI) * float(FUNKEN);
    for (int j = -5; j <= 1; j++) {
      float i = mod(floor(dreht) + float(j), float(FUNKEN));
      float alt = fract(zeit * (0.7 + wuerfel(vec3(i, 2.0, 5.0))) + wuerfel(vec3(i, 7.0, 1.0)));
      float a = (i + wuerfel(vec3(i, 3.0, 9.0))) / float(FUNKEN) * 2.0 * PI;
      vec2 ab0 = vec2(cos(a), sin(a)), tang = vec2(-ab0.y, ab0.x);
      float weit = alt * (1.1 + 1.6 * wuerfel(vec3(i, 4.0, 2.0)));
      vec2 kopf = ab0 * (halb + 0.25 * weit * weit) + tang * weit;
      vec2 strich = normalize(tang + ab0 * 0.5 * weit) * (0.16 + 0.24 * (1.0 - alt));
      vec2 q = p - kopf;
      float s = clamp(dot(q, -strich) / dot(strich, strich), 0.0, 1.0);
      float fern = length(q + strich * s);
      c += mix(vec3(3.0, 2.4, 1.6), vec3(1.6, 0.4, 0.05), alt) * exp(-pow(fern / max(0.022, pixel * 0.8), 2.0)) * (1.0 - s * 0.7) * (1.0 - alt);
    }
    return c * smoothstep(0.0, 0.06, uWeite);
  }

  // ---------------------------------------------------------------- Alles zusammen

  void main() {
    vec3 d = normalize(vWelt - cameraPosition);
    vec3 inScheibe = (vWelt - vMitte) - vNormale * dot(vWelt - vMitte, vNormale);
    vec2 feld = vNormale.y > 0.5 ? inScheibe.xz / uHalb.x : vec2(abs(vNormale.x) > 0.5 ? inScheibe.z / uHalb.x : inScheibe.x / uHalb.x, inScheibe.y / uHalb.y);
    float kante = max(abs(feld.x), abs(feld.y));

    vec3 weg = cameraPosition - uMitte;
    float echt = length(weg);
    vec3 hinten = weg / echt, oben = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 rechts = normalize(cross(oben, hinten)), hoch = cross(hinten, rechts);
    gWelt = mat3(rechts, hoch, hinten);
    // Der Raum weitet sich: Das gedachte Auge rückt so weit weg, dass beide Welten ins Fenster passen.
    float ferne = mix(9.0 + 1.9 * echt, ${FERNE}, smoothstep(0.0, 0.07, uU));
    vec3 o = vec3(0.0, 0.0, ferne), s = vec3(dot(d, rechts), dot(d, hoch), dot(d, hinten));
    float pixel = length(fwidth(d)), px = pixel * ferne;

    gezeit = smoothstep(${PHASE.gezeiten.von.toFixed(3)}, ${PHASE.gezeiten.bis.toFixed(3)}, uU);
    eins = smoothstep(STOSS, STOSS + 0.11, uU);
    float r = RR * uGross;

    // Das Licht kommt schräg von links oben und etwas von vorn: Auf beiden Erden ist gut die Hälfte der sichtbaren Seite Tag, mit der Grenze schräg im Bild. So sieht man
    // Luft, Wolken und Meere und daneben Städte und Feuer. Dieselbe Richtung wie bei den Raketen (raketen.ts).
    vec3 sonne = normalize(vec3(-0.7, 0.43, 0.46));
    gStimmung = smoothstep(0.0, 0.1, uU);
    gNacht = 0.5;
    vec3 sonneJetzt = normalize(mix(transpose(gWelt) * uSonne, sonne, gStimmung));

    // Im Sog krümmt sich der Blick: Die Sterne hinter dem Punkt werden um ihn herumgezogen.
    vec3 naechst = o - s * dot(o, s);
    float daneben = length(naechst);
    vec3 krumm = d;
    if (uSog > 0.0) {
      vec3 aussen = gWelt * (naechst / max(daneben, 0.01));
      float linse = uSog * 0.16 / (0.22 + daneben * daneben * 0.035);
      krumm = normalize(d - aussen * linse);
    }

    // Das Portal: Wo der Strahl seine Ebene kreuzt.
    float tor = -1.0, torWeit = 99.0; vec3 torOrt = vec3(0.0);
    float nenner = dot(s, HIN);
    if (uWeite > 0.0 && nenner < -1e-3) {
      tor = dot(PORT - o, HIN) / nenner;
      torOrt = o + s * tor - PORT;
      torWeit = length(torOrt) - PHALB * uWeite;
      // Neben dem Rand bricht das Licht ein wenig.
      float nah = exp(-pow(torWeit / 0.55, 2.0));
      vec3 hinaus = gWelt * normalize(torOrt + vec3(1e-4)), herum = cross(hinaus, gWelt * HIN);
      float beben = uRuhe > 0.5 ? 0.0 : rausch(torOrt * 2.6 + uFunk * 2.0) - 0.5;
      krumm = normalize(krumm + (hinaus * (0.05 * sign(torWeit) + 0.03 * beben) + herum * 0.035) * nah);
    }
    float imTor = tor > 0.0 ? 1.0 - smoothstep(-px, px, torWeit) : 0.0;

    // Die Front vom Kern: ein Hauch glühendes Gas, der gleich außerhalb der Körper beginnt, schnell hinausläuft und dabei dünner wird. Man sieht sie vor allem an den Sternen dahinter, die zur Seite zucken.
    float seit = uU - KERN, front = 6.0 + seit * 330.0, frontDa = seit > 0.0 && front < 26.0 && uU < IMPLOSION ? 1.0 - smoothstep(12.0, 26.0, front) : 0.0;
    float frontDick = max(0.2 - front * 0.007, px * 0.8);
    if (frontDa > 0.0) {
      vec3 aussen = gWelt * (naechst / max(daneben, 0.01));
      float ab = (daneben - front) / (frontDick * 4.0);
      krumm = normalize(krumm - aussen * ab * exp(-ab * ab) * 0.065 * frontDa);
    }

    vec3 c = weltall(krumm, pixel);
    c += vec3(0.05, 0.007, 0.004) * smoothstep(STOSS, STOSS + 0.06, uU) * (1.0 - uSog) * (0.4 + wolkig(d * 3.0));
    if (imTor > 0.0) c = mix(c, jenseits(krumm, pixel), imTor);

    // ---- die Körper ----
    float tp = 1e5; int k = -1; float decke = 0.0; vec3 q = vec3(0.0), farbe = vec3(0.0);
    bool verschmolzen = uU > STOSS && uU < IMPLOSION;
    if (!verschmolzen && uU < STOSS + 0.001) {
      vec3 q0, q1;
      float t0 = triffErde(o, s, 0, r, px, q0), t1 = -1.0;
      if (uU > ${PHASE.portal.auf.toFixed(3)}) {
        t1 = triffErde(o, s, 1, r, px, q1);
        // Solange sie hindurchkommt: Was hinter der Scheibe liegt, sieht man nur durch den Kreis.
        if (uU < ${PHASE.zu.von.toFixed(3)} && t1 > 0.0 && imTor < 0.5 && dot(o + s * t1 - PORT, HIN) < 0.0) t1 = -1.0;
      }
      if (t0 > 0.0) { tp = t0; k = 0; q = q0; }
      if (t1 > 0.0 && t1 < tp) { tp = t1; k = 1; q = q1; }
      // Am Rand weich: wie viel vom Bildpunkt die Kugel deckt.
      if (k >= 0) {
        vec3 os = stauche(o - uErde[k]), ds = normalize(stauche(s));
        decke = clamp((r - length(os - ds * dot(os, ds))) / px + 0.5, 0.0, 1.0);
        farbe = boden(k, q, s, sonneJetzt, pixel * tp / (r * max(-dot(q, s), 0.1)));
        // Wo die zweite Erde die Ebene schneidet, läuft ein leuchtender Kreis über sie.
        if (k == 1 && uU < ${PHASE.zu.von.toFixed(3)}) {
          float von = dot(o + s * tp - PORT, HIN);
          // Beim ersten Aufsetzen ist der Kreis noch ein Punkt und darf nicht blenden.
          farbe += (vec3(2.4, 2.0, 1.6) * exp(-pow(von / max(0.04, px), 2.0)) + vec3(0.9, 0.28, 0.08) * exp(-abs(von) / 0.18)) * smoothstep(0.0, 0.3, uWeite) * smoothstep(${PHASE.durch.von.toFixed(3)}, ${(PHASE.durch.von + 0.02).toFixed(3)}, uU);
        }
      }
    } else if (verschmolzen && r > 0.05) {
      float aussen = length(uErde[0]) + r * 1.35 + 0.8;
      float b = dot(o, s), h = b * b - dot(o, o) + aussen * aussen;
      if (h > 0.0) {
        float t = -b - sqrt(h), bis = -b + sqrt(h), knapp = 99.0, wo = t;
        vec2 d2; bool da = false;
        for (int i = 0; i < SCHRITTE; i++) {
          float ab = gestalt(o + s * t, r, d2);
          if (ab < knapp) { knapp = ab; wo = t; }
          if (ab < max(0.012, px * 0.35)) { da = true; break; }
          // Vorsichtig: Die kochende Haut ist steiler, als ihr Abstand sagt.
          t += ab * 0.62;
          if (t > bis) break;
        }
        if (da || knapp < px * 2.5) {
          tp = da ? t : wo; k = 0;
          // Wer knapp vorbeistreift, deckt noch zum Teil.
          decke = da ? 1.0 : 1.0 - smoothstep(0.0, px * 2.5, knapp);
          vec3 p = o + s * tp;
          gestalt(p, r, d2);
          k = d2.x < d2.y ? 0 : 1;
          q = normalize(stauche(p - uErde[k]));
          // Die Neigung aus den vier Ecken eines Tetraeders: vier Proben statt sechs.
          const float E = 0.05; const vec2 e = vec2(1.0, -1.0); vec2 x;
          vec3 n = normalize(e.xyy * gestalt(p + e.xyy * E, r, x) + e.yyx * gestalt(p + e.yyx * E, r, x) + e.yxy * gestalt(p + e.yxy * E, r, x) + e.xxx * gestalt(p + e.xxx * E, r, x));
          farbe = boden(k, q, s, sonneJetzt, pixel * tp / (r * max(-dot(n, s), 0.1)));
          // An der Naht ist keine Oberfläche mehr, nur noch kochendes Gestein; das greift mit der Zeit um sich.
          float naht = exp(-abs(dot(p, ACHSE)) / (0.5 + 2.4 * eins)) + 0.35 * exp(-abs(d2.x - d2.y) / 0.8) + 0.7 * uSog + 0.35 * smoothstep(KERN, KERN + 0.05, uU);
          float weg2 = smoothstep(0.24, 0.62, naht + (wolkig(p * 1.4) - 0.5) * 0.55);
          if (weg2 > 0.0) {
            float hitze = clamp(naht * 0.72 + 0.3 * smoothstep(KERN, IMPLOSION, uU), 0.0, 1.0);
            vec3 heiss = brodeln(p, hitze);
            // Die Wölbung bleibt lesbar: nach hinten dunkler, zur Kante hin glimmt der Dampf.
            heiss *= 0.55 + 0.45 * max(dot(n, -s), 0.0);
            farbe = mix(farbe, heiss, weg2);
          }
          farbe += glut(0.4) * pow(1.0 - max(dot(n, -s), 0.0), 2.5) * naht * 0.7;
        }
      }
    }

    // ---- die Lufthülle um beide ----
    vec3 luftschein = vec3(0.0), durch = vec3(1.0);
    if (r > 0.3 && uU < KERN + 0.05) {
      float reisst = 1.0 - smoothstep(STOSS, KERN, uU);
      for (int j = 0; j < 2; j++) {
        if (j == 1 && uU <= ${PHASE.portal.auf.toFixed(3)}) continue;
        vec3 os = stauche(o - uErde[j]), ds = normalize(stauche(s));
        if (length(os - ds * dot(os, ds)) > r * 1.2) continue;
        if (j == 1 && uU < ${PHASE.zu.von.toFixed(3)} && imTor < 0.5 && dot(o + s * dot(uErde[1] - o, s) - PORT, HIN) < 0.0) continue;
        // Über den Rand hinweg geht die Länge weich vom halben auf den ganzen Weg durch die Luft über.
        float bis = k == j ? mix(-dot(os, ds) + r * 1.5, tp * length(stauche(s)), decke) : 1e5;
        if (k >= 0 && k != j && decke > 0.5 && dot(uErde[j] - o, s) > tp + r * 0.6) continue;
        vec3 streu, weiter;
        lufthuelle(os, ds, r, normalize(stauche(sonneJetzt)), bis, j == 0 ? ACHSE : -ACHSE, gezeit, streu, weiter);
        luftschein += streu * reisst; durch *= mix(vec3(1.0), weiter, reisst);
      }
    }
    if (k >= 0 && !(verschmolzen && eins > 0.7)) {
      // Die Nachtseite bleibt lesbar: bläuliches Licht, das die Nachbarin zurückwirft.
      vec3 p = o + s * tp, n = normalize(p - uErde[k]);
      float nachts = 1.0 - smoothstep(-0.15, 0.35, dot(n, sonneJetzt));
      vec3 grund = textureLod(tFarbe, karte(lage(k) * q), 2.0).rgb;
      farbe += (grund * 0.55 + 0.012) * vec3(0.3, 0.46, 0.85) * nachts * (0.3 + 0.7 * max(dot(n, normalize(uErde[1 - k] - uErde[k] + vec3(1e-3))) * 0.7 + 0.3, 0.0)) * 0.5 * gStimmung;
    }
    if (k >= 0) {
      // Der Rand des Portals wirft sein Licht auf beide.
      if (uWeite > 0.0) {
        vec3 p = o + s * tp, x = p - PORT;
        x -= HIN * dot(x, HIN);
        vec3 zum = PORT + normalize(x + vec3(1e-4)) * PHALB * uWeite - p;
        vec3 n = normalize(p - uErde[k]);
        farbe += vec3(1.1, 0.55, 0.3) * max(dot(n, normalize(zum)) * 0.85 + 0.15, 0.0) / (1.0 + dot(zum, zum) / 7.0) * uWeite * 0.55 * (dot(x, x) > 0.0 ? 1.0 : 0.0);
      }
      // Das Feuer der einen scheint auf die andere.
      if (uU > STOSS - 0.03) {
        vec3 p = o + s * tp;
        vec3 grund = textureLod(tFarbe, karte(lage(k) * q), 3.0).rgb;
        farbe += (grund * 1.4 + 0.08) * vec3(1.3, 0.5, 0.14) * exp(-abs(dot(p, ACHSE)) / 3.4) * smoothstep(STOSS - 0.03, STOSS + 0.02, uU) * max(dot(normalize(p - uErde[k]), -normalize(p)) * 0.55 + 0.45, 0.0) * (1.0 - uSog);
      }
      c = mix(c, farbe, decke);
    }
    c = c * durch + luftschein;

    // Der Rand des Portals, vor allem, was hinter seiner Ebene liegt.
    if (tor > 0.0 && abs(torWeit) < 3.5 && (k < 0 || decke < 0.5 || tp > tor - 0.05)) c += rand(torOrt, px);
    // Der Funke, aus dem es entsteht.
    float funke = exp(-pow((uU - ${PHASE.portal.auf.toFixed(3)}) / 0.007, 2.0));
    if (funke > 0.01) {
      vec3 x = o + s * dot(PORT - o, s) - PORT;
      float weit = length(x);
      c += vec3(3.0, 2.4, 2.0) * funke * (exp(-weit * weit / 0.04) + 0.25 * exp(-weit / 0.7) + 0.5 * exp(-abs(x.y) / 0.03) * exp(-abs(x.x) / 2.2)) * (1.0 - 0.5 * uRuhe);
    }

    // ---- Gesteinsdampf und Glut an der Naht ----
    if (uU > STOSS - 0.004 && uU < IMPLOSION) {
      float t = dot(-o, s);
      vec3 x = o + s * t;
      float laengs = dot(x, ACHSE), quer = length(x - ACHSE * laengs);
      float ring = sqrt(max(0.0, r * r - dot(uErde[0], uErde[0])));
      float wachs = smoothstep(STOSS, STOSS + 0.08, uU);
      float dampf = wolkig(x * 0.9 - normalize(x + vec3(1e-4)) * (uU * 22.0 + uFunk * 0.25));
      float saum = exp(-pow((quer - ring - 0.4 - 1.6 * wachs) / (0.5 + 1.3 * wachs), 2.0) - pow(laengs / (0.35 + 1.0 * wachs), 2.0));
      float dicht = clamp(saum * (dampf - 0.35) * 3.4, 0.0, 1.0) * wachs * (1.0 - uSog) * min(1.0, r / 3.0);
      c = mix(c, mix(vec3(0.16, 0.085, 0.065), glut(0.55), clamp(1.0 - (quer - ring) / 2.4, 0.0, 1.0)) , dicht * 0.8);
      c += glut(0.62) * exp(-pow(laengs / 0.45, 2.0) - pow((quer - ring) / 1.6, 2.0)) * wachs * 0.35 * (1.0 - uSog);
      // Der erste Blitz der Berührung.
      c += vec3(3.0, 2.5, 1.9) * exp(-max(uU - STOSS, 0.0) / 0.012) * smoothstep(STOSS - 0.004, STOSS, uU) * exp(-dot(x, x) / 5.0) * (1.0 - 0.5 * uRuhe);
    }

    // ---- der Kern ----
    if (uU > KERN - 0.012 && uU < IMPLOSION) {
      vec3 x = o + s * dot(-o, s);
      float weit = length(x);
      float blitz = smoothstep(-0.012, 0.004, seit) * exp(-max(seit, 0.0) / 0.012) * (1.0 - 0.45 * uRuhe);
      // Nur die Mitte blitzt; was hinausläuft, ist allein die dünne Front.
      c += vec3(3.0, 2.8, 2.5) * blitz * exp(-weit * weit / 2.2);
      float nach = smoothstep(-0.006, 0.01, seit);
      vec3 dreht = x / max(weit, 0.01);
      float strahl = pow(rausch(dreht * 7.0 + vec3(0.0, 0.0, uFunk * 0.3)), 4.0) + 0.6 * pow(rausch(dreht * 19.0 + vec3(uFunk * 0.5)), 5.0);
      c += (vec3(2.0, 1.5, 0.9) * exp(-weit * weit / (0.5 + 1.6 * uSog)) + vec3(2.2, 0.75, 0.1) * strahl * exp(-weit / (2.4 - 1.6 * uSog))) * nach * (0.4 + 0.6 * uSog);
      if (frontDa > 0.0) {
        // Glühendes Gas und kein Lichtreif: in jede Richtung anders dicht, nach innen läuft es aus.
        float dicht = pow(rausch(dreht * 3.2 + 7.0), 1.6) * (0.5 + rausch(dreht * 17.0 + front * 0.22)), hinter = front - weit;
        c += (vec3(1.35, 0.8, 0.45) * exp(-pow(hinter / frontDick, 2.0)) + vec3(0.62, 0.2, 0.06) * step(0.0, hinter) * exp(-hinter / 1.1)) * dicht * frontDa;
      }
    }

    // ---- Sog: heißer, und in den Punkt gezogene Fäden ----
    if (uSog > 0.0) {
      vec3 x = o + s * dot(-o, s);
      float weit = length(x);
      float w = atan(x.y, x.x) + uSog * 5.0 / (weit * 0.5 + 0.6);
      float faden = pow(rausch(vec3(cos(w) * 9.0, sin(w) * 9.0, weit * 0.9 + uU * 130.0)), 4.0);
      c += mix(vec3(1.6, 0.45, 0.06), vec3(1.6, 1.8, 2.4), uSog) * faden * exp(-pow((weit - 6.0 * (1.0 - uSog)) / 2.6, 2.0)) * uSog * 1.8;
      c = mix(c, c * vec3(1.15, 1.25, 1.5) + vec3(0.02, 0.03, 0.08) * exp(-weit / 5.0), uSog);
      c += vec3(2.6, 2.5, 2.4) * exp(-weit * weit / (0.02 + 0.5 * uSog * (1.0 - uSog))) * smoothstep(IMPLOSION - 0.03, IMPLOSION - 0.004, uU);
    }

    // ---- Ein Augenblick schwarz, ein einzelner Ring, dann treibende Glut ----
    if (uU >= IMPLOSION) {
      float seit = uU - RING;
      vec3 x = o + s * dot(-o, s);
      float weit = length(x);
      c = weltall(d, pixel) * smoothstep(0.0, 0.035, seit);
      if (seit > 0.0) {
        // Er liegt in der Ebene der Naht, dort, wo auch der Funkenkranz der Trümmer hinausläuft: lange breit und weißglühend, dann orange auslaufend, innen leuchtet es nach.
        // Am Ende ist er ganz fort, denn so bleibt der Kasten, bis das Alien die Zeit zurückdreht.
        float quer = dot(s, ACHSE), front = uRingweite, lauf = clamp(seit / (1.0 - RING), 0.0, 1.0);
        if (abs(quer) > 0.02) {
          float t = -dot(o, ACHSE) / quer, r0 = length(o + s * t);
          // Schräg gesehen wird die Ebene schmal; die Breite des Rings zählt am Bildschirm.
          float dick = max(mix(0.68, 0.38, lauf * lauf), px * 1.6 / max(abs(quer), 0.15));
          float ab = (r0 - front) / dick, hell = 1.0 - smoothstep(0.5, 0.97, lauf);
          vec3 heiss = mix(vec3(3.4, 3.2, 3.0), vec3(2.2, 0.85, 0.16), smoothstep(0.35, 0.85, lauf));
          vec3 hof = mix(vec3(1.5, 0.9, 0.55), vec3(1.0, 0.28, 0.04), smoothstep(0.2, 0.7, lauf));
          if (t > 0.0) c += (heiss * exp(-ab * ab) + hof * exp(-abs(r0 - front) / (dick * 3.2)) * 0.65
            + hof * step(r0, front) * exp(-(front - r0) / 5.5) * 0.5 * (1.0 - smoothstep(0.25, 0.85, lauf))) * hell;
        }
        // Wo alles verschwand, glimmt noch kurz ein Rest nach.
        c += (vec3(2.6, 1.5, 0.8) * exp(-weit * weit / 0.25) + vec3(0.7, 0.22, 0.07) * exp(-weit * weit / 3.2)) * exp(-seit * 75.0) * smoothstep(0.0, 0.004, seit);
        for (int i = 0; i < FUNKENGLUT; i++) {
          float fi = float(i);
          vec3 raus = normalize(vec3(wuerfel(vec3(fi, 1.0, 2.0)), wuerfel(vec3(fi, 3.0, 5.0)), wuerfel(vec3(fi, 8.0, 13.0))) - 0.5);
          vec3 ort = raus * (0.4 + (1.0 - exp(-seit * 30.0)) * (1.5 + 6.5 * wuerfel(vec3(fi, 21.0, 34.0)))) + vec3(0.0, -uFunk * 0.01, 0.0);
          vec3 ab = o + s * dot(ort - o, s) - ort;
          c += mix(vec3(1.9, 0.6, 0.08), vec3(0.7, 0.12, 0.02), wuerfel(vec3(fi, 55.0, 89.0))) * exp(-dot(ab, ab) / max(0.0016, px * px)) * smoothstep(0.0, 0.01, seit) * (0.7 + 0.3 * sin(uFunk * 3.0 + fi));
        }
      }
    }

    c = tonwert(c);
    // Das Glas selbst, kaum da.
    float flachGlas = 1.0 - abs(dot(normalize(cameraPosition - vWelt), vNormale));
    c += vec3(0.35, 0.55, 0.75) * (pow(flachGlas, 3.0) * 0.13 + smoothstep(0.93, 1.0, kante) * 0.07);
    gl_FragColor = vec4(c + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0, 1.0);
  }
#endif`;
