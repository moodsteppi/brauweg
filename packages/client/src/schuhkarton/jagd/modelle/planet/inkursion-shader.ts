/**
 * Das zweite Programm für die Scheiben, nur während der Inkursion (u > 0): So kostet die heile Erde kein bisschen mehr. Es hängt an das erste an (shader.ts) und nutzt
 * dessen Weltall und Oberfläche. Wo Raketen, Treffer und Brocken sind, rechnet inkursion.ts; hier wird nur gezeichnet.
 *
 * Gezeichnet wird im Rahmen des Betrachters (x rechts, y oben, z zum Auge): Die beiden Erden stehen so von überall, auch von oben, ganz im Bild. Beim Herumgehen drehen
 * sie sich mit, die Sterne dahinter nicht.
 */
import { ACHSE, GEWITTER, KERN, QUER, RAKETEN, WECHSEL } from './inkursion';
import { HALBMESSER } from './shader';

/** So weit weg steht das gedachte Auge während der Inkursion, aus dem echten Abstand `echt`. Die Trümmer (truemmer.ts) rechnen ebenso. */
export const FERNE = 'max(20.7, 6.1 * echt)';

export const INKURSION_PUNKTE = /* glsl */ `
#ifdef INKURSION
  uniform float uU; uniform float uFunk; uniform float uRuhe; uniform float uZweite; uniform float uRiss; uniform float uNaht;
  uniform vec3 uErde[2];
  uniform float uKern; uniform float uSpalt;
  uniform vec3 uBahnA[${RAKETEN}]; uniform vec3 uBahnM[${RAKETEN}]; uniform vec3 uBahnB[${RAKETEN}];
  /** x: Flug (über 1: gelandet), y: Alter des Treffers, z: wie grell er blitzt. */
  uniform vec3 uFlug[${RAKETEN}]; uniform vec4 uTreffer[${RAKETEN}];
  /** Richtung und Stärke; positiv: erste Erde, negativ: zweite. */
  uniform vec4 uGewitter[${GEWITTER}];

  const vec3 ACHSE = vec3(${ACHSE.map((x) => x.toFixed(4)).join(', ')});
  const vec3 QUER = vec3(${QUER.map((x) => x.toFixed(4)).join(', ')});

  // Sparsam (niedrige Güte): eine Stufe Rauschen weniger, und was man am kleinen Handy kaum sieht, bleibt weg.
#ifdef SPARSAM
  float wolkig(vec3 p) { return rausch(p) * 0.65 + rausch(p * 2.3 + 4.0) * 0.35; }
  const int RAUCHSTUECKE = 4; const int SCHICHTEN = 1;
  const float RISSBREIT = 2.0; // Im kleinen Bild zerfielen hauchdünne Sprünge in Punkte.
#else
  float wolkig(vec3 p) { return rausch(p) * 0.55 + rausch(p * 2.3 + 4.0) * 0.3 + rausch(p * 5.1 + 9.0) * 0.15; }
  const int RAUCHSTUECKE = 7; const int SCHICHTEN = 2;
  const float RISSBREIT = 1.0;
#endif

  /** Runde Ballen ohne feines Korn, für die Feuerwolken: Sonst rieseln sie. */
  float weichwolke(vec3 p) { return rausch(p) * 0.68 + rausch(p * 2.2 + 4.0) * 0.32; }

  /** Jede der beiden hat ihre feste Lage; die zweite zeigt andere Meere und Länder. */
  mat3 lage(int k) {
    float a = k == 0 ? 1.1 : 4.0, n = k == 0 ? 0.38 : -0.55, ca = cos(a), sa = sin(a), cn = cos(n), sn = sin(n);
    return mat3(ca, 0.0, -sa, 0.0, 1.0, 0.0, sa, 0.0, ca) * mat3(cn, -sn, 0.0, sn, cn, 0.0, 0.0, 0.0, 1.0);
  }

  /** Wie weit ein Punkt von der gezackten Naht weg ist, in Breiten des Bands: unter 1 liegt er darin. */
  float imBand(vec3 p) {
    float wachs = clamp((uU - 0.7) / 0.3, 0.0, 1.0);
    float ab = dot(p, ACHSE) + (wolkig(p * 0.9) - 0.5) * 2.2 + (rausch(p * 3.7) - 0.5) * 0.7;
    return abs(ab) / (uNaht * (0.55 + 1.55 * wachs) + 1e-3);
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

  /** Die Farbe der Glut, von der Mitte (0) weißgelb bis zum Rand (1) tiefrot. */
  vec3 glutfarbe(float d) {
    vec3 c = mix(vec3(3.0, 2.5, 1.4), vec3(2.0, 0.62, 0.06), smoothstep(0.05, 0.42, d));
    return mix(c, vec3(0.62, 0.05, 0.012), smoothstep(0.45, 1.0, d));
  }

  /**
   * Wo ein Strahl eine Erde trifft, die an der Naht abgeschnitten ist (vor: -1 die untere, 1 die obere). flach: Er trifft die glühende Schnittfläche. Negativ: gar nicht.
   */
  float beschnitten(vec3 o, vec3 d, vec3 m, float r, float vor, out bool flach) {
    flach = false;
    vec3 q = o - m;
    float b = dot(q, d), h = b * b - dot(q, q) + r * r;
    if (h < 0.0) return -1.0;
    float von = -b - sqrt(h), bis = -b + sqrt(h);
    if (uSpalt <= 0.0) return von;
    // Behalten wird, was vor · (p · ACHSE) ≥ uSpalt erfüllt.
    float a = vor * dot(d, ACHSE), c = vor * dot(o, ACHSE) - uSpalt;
    if (abs(a) < 1e-5) return c >= 0.0 ? von : -1.0;
    float t = -c / a;
    if (a > 0.0) { if (t > von) { von = t; flach = true; } } else bis = min(bis, t);
    return von <= bis ? von : -1.0;
  }

  /** Was die Treffer und die Naht an der Oberfläche der Erde k anrichten, an der Stelle n (Richtung von ihrer Mitte) und p (im Raum). */
  vec3 verwundet(vec3 c, int k, vec3 n, vec3 p) {
    float glimmt = 0.85 + 0.15 * sin(uFunk * 9.0 + rausch(n * 9.0) * 20.0);
    // Die Sprünge um die Krater: kantig, und nur einmal gerechnet.
    float sprung = -1.0;
    for (int i = 0; i < ${RAKETEN}; i++) {
      if (i % 2 == k) continue;
      float alter = uTreffer[i].w;
      if (alter < 0.0) continue;
      float nah = dot(n, uTreffer[i].xyz);
      if (nah < 0.7) continue;
      float weit = sqrt(max(0.0, 2.0 - 2.0 * nah));
      float zackig = weit * (0.72 + 0.56 * rausch(n * 21.0 + float(i)));
      float frisch = 1.0 - smoothstep(0.0, 0.25, alter);
      // Der Krater: Asche, darin die Glut, außen ein heller Rand.
      float loch = 1.0 - smoothstep(0.085, 0.14, zackig);
      c = mix(c, vec3(0.045, 0.03, 0.028), max(loch, (1.0 - smoothstep(0.1, 0.26, zackig)) * 0.6));
      c += vec3(1.5, 0.42, 0.07) * exp(-pow(zackig / 0.07, 2.0)) * glimmt * (0.75 + 0.6 * frisch);
      c += vec3(1.2, 0.35, 0.05) * exp(-pow((zackig - 0.11) / 0.016, 2.0)) * (0.35 + 0.65 * frisch);
      // Risse laufen nach außen, je länger der Treffer her ist.
      float reicht = 0.12 + min(alter * 0.9, 0.3);
      if (weit < reicht) {
        if (sprung < 0.0) sprung = schollen(n * 17.0 + (rausch(n * 31.0) - 0.5) * 0.6).x;
        c += vec3(1.3, 0.36, 0.06) * (1.0 - smoothstep(0.015 * RISSBREIT, 0.07 * RISSBREIT, sprung)) * (1.0 - weit / reicht) * glimmt;
      }
      // Blitz und Stoßwelle.
      float grell = uFlug[i].z * (1.0 - 0.7 * uRuhe);
      c += vec3(3.0, 2.3, 1.4) * exp(-alter / 0.012) * exp(-weit * weit / 0.018) * grell;
      // Der Feuerball leuchtet die Wolkendecke von unten aus, weit über ihn hinaus.
      c += vec3(1.35, 0.5, 0.42) * exp(-weit * weit / 0.075) * exp(-alter / 0.035) * (0.4 + 0.6 * textureLod(tWolken, karte(lage(k) * n), 2.0).r) * (0.4 + 0.6 * grell);
      float ring = alter * 4.5;
      if (ring < 0.7) {
        float welle = (weit - ring) / (0.025 + ring * 0.09);
        c += vec3(1.0, 0.62, 0.34) * exp(-welle * welle) * pow(1.0 - ring / 0.7, 2.0) * (0.35 + 0.5 * rausch(n * 30.0));
      }
    }
    // Blitze in den Wolken.
    for (int j = 0; j < ${GEWITTER}; j++) {
      if (uGewitter[j].w == 0.0 || (uGewitter[j].w > 0.0) != (k == 0)) continue;
      vec3 ab = n - uGewitter[j].xyz;
      float zuckt = uRuhe > 0.5 ? 0.6 : step(0.35, rausch(vec3(uFunk * 23.0, float(j), 1.0)));
      c += vec3(0.5, 0.42, 1.25) * abs(uGewitter[j].w) * zuckt * exp(-dot(ab, ab) / 0.02) * (0.35 + rausch(n * 17.0));
    }
    // Die Naht, wo beide ineinanderstecken: ein breites, gezacktes Band zerbrochener Kruste, dazwischen Glut, und Risse weit hinaus.
    if (uNaht > 0.0) {
      float d = imBand(p);
      float ab = abs(dot(p, ACHSE));
      // Weiter außen reißt die Kruste erst: kantige Sprünge, je weiter von der Naht, desto seltener.
      if (d >= 1.0 && d < 3.4) {
        vec2 r = schollen(p * 1.9 + (rausch(p * 5.0) - 0.5) * 0.5);
        float reisst = (1.0 - smoothstep(1.0, 3.4, d)) * uNaht;
        c += vec3(1.25, 0.28, 0.03) * (1.0 - smoothstep(0.012 * RISSBREIT, 0.05 * RISSBREIT, r.x)) * step(1.0 - reisst, rausch(p * 1.7 + 3.0)) * (0.4 + reisst);
      }
      if (d < 1.3) {
        vec2 s = schollen(p * 3.3 + (rausch(p * 6.0) - 0.5) * 0.35);
        float nah = max(0.0, 1.0 - d);
        float breit = 0.035 + 0.34 * nah * nah;
        float fuge = 1.0 - smoothstep(breit * 0.55, breit, s.x);
        vec3 platte = vec3(0.055, 0.032, 0.028) * (0.4 + 1.4 * s.y) + vec3(0.5, 0.07, 0.01) * (1.0 - smoothstep(breit, breit + 0.22, s.x)) * nah;
        vec3 glut = glutfarbe(d + 0.16) * (glimmt + 0.2 * sin(uFunk * 3.0 + s.y * 40.0));
        vec3 band = mix(platte, glut, fuge);
        c = mix(c, band, (1.0 - smoothstep(0.85, 1.3, d)) * smoothstep(0.0, 0.4, uNaht));
      }
      c += vec3(0.45, 0.1, 0.025) * exp(-ab / 1.7) * uNaht;
    }
    return c;
  }

  /** Wie dunkel die Städte an dieser Stelle schon sind. */
  float ausgefallen(int k, vec3 n, vec3 p) {
    float dunkel = uNaht * (1.0 - smoothstep(1.0, 3.5, abs(dot(p, ACHSE))));
    // Wo Rauch und Ruß stehen, sieht man ohnehin nichts mehr.
    for (int i = 0; i < ${RAKETEN}; i++) {
      if (i % 2 == k || uTreffer[i].w < 0.0) continue;
      dunkel = max(dunkel, smoothstep(0.83, 0.93, dot(n, uTreffer[i].xyz)) * min(1.0, uTreffer[i].w * 25.0));
    }
    return dunkel;
  }

  /** Abstand zwischen Blickstrahl und Strecke a–b; t: wie weit auf dem Strahl, s: wo auf der Strecke. */
  float strecke(vec3 o, vec3 d, vec3 a, vec3 b, out float t, out float s) {
    vec3 u = b - a, w = o - a;
    float uu = dot(u, u) + 1e-5, ud = dot(u, d);
    s = clamp((dot(u, w) - ud * dot(d, w)) / max(uu - ud * ud, 1e-5), 0.0, 1.0);
    vec3 p = a + u * s;
    t = dot(p - o, d);
    return length(o + d * t - p);
  }

  void main() {
    vec3 d = normalize(vWelt - cameraPosition);
    vec3 inScheibe = (vWelt - vMitte) - vNormale * dot(vWelt - vMitte, vNormale);
    vec2 feld = vNormale.y > 0.5 ? inScheibe.xz / uHalb.x : vec2(abs(vNormale.x) > 0.5 ? inScheibe.z / uHalb.x : inScheibe.x / uHalb.x, inScheibe.y / uHalb.y);
    float rand = max(abs(feld.x), abs(feld.y));

    vec3 weg = cameraPosition - uMitte;
    float echt = length(weg);
    vec3 hinten = weg / echt, oben = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 rechts = normalize(cross(oben, hinten)), hoch = cross(hinten, rechts);
    // Der Raum weitet sich: Das gedachte Auge rückt so weit weg, dass beide Welten ins Fenster passen.
    float ferne = mix(9.0 + 1.9 * echt, ${FERNE}, smoothstep(0.0, 0.09, uU));
    vec3 o = vec3(0.0, 0.0, ferne), s = vec3(dot(d, rechts), dot(d, hoch), dot(d, hinten));
    float pixel = length(fwidth(d));

    float licht = smoothstep(0.15, 0.22, uU) * 0.5 + 0.5 * uNaht;
    float wachs = clamp((uU - 0.7) / 0.3, 0.0, 1.0);
    vec3 c = weltall(d, pixel);
    c += vec3(0.07, 0.008, 0.004) * max(licht, uRiss) * (0.4 + wolkig(d * 3.0));

    // Die nähere der beiden Kugeln.
    int k = -1; float tp = 1e5;
    float r1 = ${HALBMESSER.toFixed(1)} * uZweite;
    bool f0, f1, schnitt = false;
    float t0 = beschnitten(o, s, uErde[0], ${HALBMESSER.toFixed(1)}, -1.0, f0), t1 = uZweite > 0.01 ? beschnitten(o, s, uErde[1], r1, 1.0, f1) : -1.0;
    if (t0 > 0.0) { tp = t0; k = 0; schnitt = f0; }
    if (t1 > 0.0 && t1 < tp) { tp = t1; k = 1; schnitt = f1; }

    // Der Saum der Luft um beide, an der Naht glutrot.
    // Das Licht kommt von rechts hinten und wandert beim Beschuss immer weiter nach hinten: Beim Stoß ist nur noch eine schmale Sichel hell, und die Glut trägt.
    float spaet = smoothstep(0.17, 0.72, uU);
    vec3 sonne = normalize(mix(vec3(0.82, 0.22, -0.52), vec3(0.47, 0.2, -0.86), spaet));
    gStimmung = smoothstep(0.0, 0.03, uU);
    gNacht = mix(1.0, 0.3, spaet);
    for (int j = 0; j < 2; j++) {
      float r = j == 0 ? ${HALBMESSER.toFixed(1)} : r1;
      if (r < 0.05) continue;
      vec3 q = o - uErde[j];
      float b = dot(q, s);
      if (b >= 0.0) continue;
      vec3 naechst = q - s * b;
      float hoeh = max(length(naechst) - r, 0.0), zur = dot(normalize(naechst), sonne);
      if (k >= 0 && j != k && -b > tp + 0.5) continue;
      vec3 saum = mix(vec3(1.0, 0.4, 0.15), vec3(0.28, 0.56, 1.0), smoothstep(-0.05, 0.38, zur));
      saum = mix(saum, vec3(1.0, 0.3, 0.05), uNaht * exp(-abs(dot(naechst + uErde[j], ACHSE)) / 2.0));
      c += saum * (0.25 + 0.75 * smoothstep(-0.28, 0.12, zur)) * (exp(-hoeh / 0.13) * 0.85 + exp(-hoeh / 0.55) * 0.22);
    }

    if (k >= 0) {
      float r = k == 0 ? ${HALBMESSER.toFixed(1)} : r1;
      vec3 p = o + s * tp, n = (p - uErde[k]) / r;
      float flach = max(dot(n, -s), 0.12);
      vec3 hier = vec3(0.02, 0.06, 0.16);
      if (uDa > 0.5) {
        // Ganz am Anfang liegt die erste noch so, wie man sie eben gesehen hat; der Wechsel steckt im Blitz.
        mat3 m = uU < ${WECHSEL.toFixed(3)} ? dreh() * mat3(rechts, hoch, hinten) : lage(k);
        vec3 welt = uU < ${WECHSEL.toFixed(3)} ? dreh() * uSonne : lage(k) * sonne;
        gDunkel = ausgefallen(k, n, p);
        hier = erde(m * n, m * -s, welt, pixel * tp / (r * flach));
      }
      if (schnitt) {
        // Die abgeflachte Seite: das Innere, weißgelb in der Mitte, mit dunklen treibenden Brocken.
        float weit = length(p - ACHSE * dot(p, ACHSE)) / max(0.5, sqrt(max(0.0, ${(HALBMESSER * HALBMESSER).toFixed(1)} - dot(uErde[0], uErde[0]))));
        vec2 z = schollen(p * 2.4 + vec3(uFunk * 0.05));
        c = mix(glutfarbe(clamp(weit * 0.85, 0.0, 1.0)), vec3(0.08, 0.025, 0.015), smoothstep(0.16, 0.3, z.x) * step(0.55, z.y) * smoothstep(0.25, 0.8, weit));
      } else {
        hier = verwundet(hier, k, n, p);
        // Das Feuer der Naht liegt orange auf beiden Kugeln, mit dem Abstand weicher.
        if (uNaht > 0.0) {
          vec3 grund = textureLod(tFarbe, karte(lage(k) * n), 3.0).rgb;
          float zugewandt = 0.3 + 0.7 * max(dot(n, -normalize(p)), 0.0);
          hier += (grund * 1.1 + 0.05) * vec3(1.5, 0.46, 0.09) * uNaht * exp(-abs(dot(p, ACHSE)) / 3.0) * zugewandt;
        }
        c = mix(c, hier, smoothstep(0.0, pixel * tp * 1.5, r - length(cross(o - uErde[k], s))));
      }
    }
    // Im Spalt dazwischen glüht es: die Scheibe, in der sich beide treffen.
    if (uSpalt > 0.0 && abs(dot(s, ACHSE)) > 1e-4) {
      float ts = -dot(o, ACHSE) / dot(s, ACHSE);
      float weit = length(o + s * ts);
      float ring = sqrt(max(0.0, ${(HALBMESSER * HALBMESSER).toFixed(1)} - dot(uErde[0], uErde[0])));
      if (ts > 0.0 && ts < tp + uSpalt * 2.0) c += glutfarbe(clamp(weit / (ring * 1.25), 0.0, 1.0)) * exp(-pow((weit - ring) / 0.7, 2.0)) * 0.55 * uNaht;
    }

    // Nahe der Naht heben sich Schollen ab und treiben weg: eine zweite, etwas größere Haut, durch deren Lücken man die Glut sieht.
    if (uNaht > 0.3) {
      for (int j = 0; j < 2; j++) {
        for (int e = 0; e < SCHICHTEN; e++) {
          float hebt = (e == 0 ? 0.035 : 0.1) * wachs + 0.012;
          float r = (j == 0 ? ${HALBMESSER.toFixed(1)} : r1) * (1.0 + hebt);
          float t = kugel(o, s, uErde[j], r);
          if (t < 0.0 || t > tp) continue;
          vec3 p = o + s * t;
          float d = imBand(p);
          if (abs(dot(p, ACHSE)) < uSpalt) continue;
          if (d > (e == 0 ? 0.9 : 0.6)) continue;
          // Die Schollen treiben vom Mittelpunkt weg, jede Schicht anders.
          vec2 st = schollen((p - uErde[j]) * (e == 0 ? 2.9 : 3.6) / (1.0 + hebt) + float(e) * 17.0 + vec3(uFunk * 0.02));
          if (st.y < (e == 0 ? 0.62 : 0.82) || st.x < (e == 0 ? 0.24 : 0.42)) continue;
          vec3 platte = vec3(0.045, 0.027, 0.025) + vec3(1.5, 0.36, 0.03) * (1.0 - smoothstep(0.24, 0.42, st.x)) * (1.0 - d)
            + vec3(0.22, 0.24, 0.42) * max(dot((p - uErde[j]) / r, sonne), 0.0);
          c = platte; tp = t;
        }
      }
    }

    // Die Raketen: kleine orangerote Glutpunkte, dahinter eine dicke, verwehte Rauchspur im Zickzack, die eine Weile stehen bleibt.
    for (int i = 0; i < ${RAKETEN}; i++) {
      float flug = uFlug[i].x, alter = uFlug[i].y;
      if (flug <= 0.0 || alter > 0.16) continue;
      vec3 a = uBahnA[i], m = uBahnM[i], b = uBahnB[i];
      vec3 huelle = (a + 2.0 * m + b) * 0.25;
      if (length(cross(huelle - o, s)) > max(distance(huelle, a), distance(huelle, b)) + 1.6) continue;
      float bis = min(flug, 1.0), min1 = 9.0, wann = 0.0, wo = 0.0, tiefe = 0.0;
      vec3 zuvor = a;
      for (int j = 1; j <= RAUCHSTUECKE; j++) {
        float f = bis * float(j) / float(RAUCHSTUECKE);
        vec3 p = mix(mix(a, m, f), mix(m, b, f), f);
        // Das Zickzack sitzt fest an der Strecke und weitet sich, je älter der Rauch ist.
        float alt = flug - f;
        vec3 zack = vec3(wuerfel(vec3(float(i), float(j), 1.0)), wuerfel(vec3(float(i), float(j), 2.0)), wuerfel(vec3(float(i), float(j), 3.0))) - 0.5;
        if (j < RAUCHSTUECKE || flug >= 1.0) p += zack * (0.25 + min(alt, 1.6) * 0.75);
        float t, wo2;
        float ab = strecke(o, s, zuvor, p, t, wo2);
        // Was hinter der Kugel liegt, zählt nicht mit: Sonst bekäme der Rauch davor eine harte Kante.
        if (ab < min1 && t < tp + 0.15) { min1 = ab; wann = bis * (float(j) - 1.0 + wo2) / float(RAUCHSTUECKE); tiefe = t; }
        zuvor = p;
      }
      if (tiefe > 0.0) {
        float alt = flug - wann;
        float dick = 0.12 + min(alt, 1.8) * 0.3;
        vec3 q = o + s * tiefe;
        float wolle = 0.45 + 1.1 * rausch(q * 3.1 + float(i) - vec3(uFunk * 0.25));
        float deckt = exp(-pow(min1 / (dick * wolle), 2.0)) * (1.0 - 0.3 * min(alt, 1.5)) * (1.0 - smoothstep(0.03, 0.16, alter));
        vec3 rauch = vec3(0.4, 0.31, 0.33) * (0.55 + 0.9 * rausch(q * 7.0)) + vec3(1.3, 0.4, 0.06) * exp(-alt * 8.0);
        c = mix(c, rauch, clamp(deckt, 0.0, 1.0));
      }
      if (flug < 1.0) {
        vec3 kopf = mix(mix(a, m, flug), mix(m, b, flug), flug);
        float th = dot(kopf - o, s);
        vec3 q = o + s * th - kopf;
        if (th > 0.0 && th < tp + 0.15) c += vec3(2.4, 1.1, 0.35) * exp(-dot(q, q) / 0.016) + vec3(1.0, 0.22, 0.04) * exp(-dot(q, q) / 0.16) * 0.7;
      }
    }

    // Feuerbälle über den Einschlägen, und darüber dunkle Rauchpilze, die langsam verwehen.
    for (int i = 0; i < ${RAKETEN}; i++) {
      float alter = uTreffer[i].w;
      if (alter < 0.0 || alter > 0.18) continue;
      float wie = alter / 0.09, rauch = alter / 0.18;
      vec3 raus = uTreffer[i].xyz;
      vec3 boden = uErde[1 - i % 2] + raus * ${HALBMESSER.toFixed(1)};
      // Erst der Hut, er steigt; darunter der dünnere Stiel.
      vec3 hut = boden + raus * (0.25 + 1.5 * sqrt(rauch));
      float th = dot(hut - o, s);
      float gross = 0.25 + 0.85 * sqrt(rauch);
      if (th < tp + 0.8 && alter > 0.012) {
        vec3 q = o + s * th - hut;
        float ts, ws;
        float stiel = strecke(o, s, boden, hut, ts, ws);
        float wolle = wolkig(q * 2.6 + float(i) * 3.0 - raus * uFunk * 0.25);
        float dicht = clamp((1.0 - length(q) / gross + (wolle - 0.52) * 2.4) * 1.6, 0.0, 1.0);
        if (ts < tp + 0.3) dicht = max(dicht, exp(-pow(stiel / (0.16 * gross + 0.05), 2.0)) * 0.7);
        vec3 farbe = vec3(0.115, 0.08, 0.085) * (0.6 + wolle) + vec3(0.9, 0.22, 0.03) * exp(-alter / 0.04) * clamp(-dot(q, raus) / gross + 0.4, 0.0, 1.0);
        c = mix(c, farbe, dicht * 0.88 * (1.0 - smoothstep(0.45, 1.0, rauch)));
      }
      if (alter > 0.09) continue;
      vec3 mitte = boden + raus * (0.15 + 0.9 * wie);
      float t = dot(mitte - o, s);
      if (t > tp + 0.6) continue;
      vec3 q = o + s * t - mitte;
      float ball = 0.35 + 1.15 * sqrt(wie);
      float dicht = clamp(1.0 - length(q) / ball + (wolkig(q * 3.2 + float(i) - raus * uFunk * 0.8) - 0.55) * 1.5, 0.0, 1.0);
      vec3 farbe = mix(vec3(0.55, 0.07, 0.02), mix(vec3(1.4, 0.45, 0.05), vec3(2.2, 1.9, 1.2), smoothstep(0.55, 0.9, dicht)), smoothstep(0.1, 0.5, dicht));
      c = mix(c, farbe, smoothstep(0.02, 0.4, dicht) * (1.0 - wie * wie));
      c += vec3(1.25, 0.45, 0.3) * exp(-dot(q, q) / (ball * ball * 1.8)) * (1.0 - wie) * 0.4;
    }

    // Die Feuerwolken rund um die Naht, Schritt für Schritt durch den Raum.
#if STUFEN > 0
    if (uNaht > 0.0) {
      float hh = length(uErde[0]);
      float ring = sqrt(max(0.0, ${(HALBMESSER * HALBMESSER).toFixed(1)} - hh * hh));
      float aussen = ring + 1.5 + 4.0 * uNaht;
      float b = dot(o, s), h = b * b - dot(o, o) + aussen * aussen;
      if (h > 0.0) {
        float von = -b - sqrt(h), bis = min(-b + sqrt(h), tp);
        float schritt = 2.0 * aussen / float(STUFEN);
        // Auf niedriger Güte beginnt jeder Bildpunkt ein wenig anders, sonst sähe man die wenigen Schritte als Ringe. Auf hoher sind sie dicht genug, und das Raster fiele auf.
        float t = von + schritt * RIESELN * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        vec3 feuer = vec3(0.0); float durch = 1.0;
        for (int i = 0; i < STUFEN; i++) {
          if (t > bis || durch < 0.04) break;
          vec3 p = o + s * t;
          float laengs = dot(p, ACHSE);
          vec3 quer = p - ACHSE * laengs;
          float rho = length(quer);
          vec3 raus = quer / max(rho, 0.01);
          // Das Rauschen wandert mit der Zeit und mit u durch die Wolken, und mit dem Stoß werden seine Ballen größer: So quellen sie.
          vec3 zieh = p / (0.75 + 0.45 * uNaht) + vec3(0.21, -0.13, 0.34) * (uFunk + uU * 11.0);
          float ball = weichwolke(zieh * 0.9);
          float breit = 0.2 + 0.75 * uNaht + 0.25 * wachs;
          // Nach außen reichen sie weiter als zur Seite: ein Kranz aus Auswürfen.
          float fern = rho - ring - 0.2;
          float nah = length(vec2(fern * (fern > 0.0 ? 0.58 : 1.1), laengs * (1.15 - 0.3 * uNaht)));
          // Vorn bleibt sie dünn: Dort soll man das Schollenband sehen.
          float dicht = clamp((1.0 - nah / breit + (ball - 0.53) * 3.2) * 1.25, 0.0, 1.0) * uNaht
            * smoothstep(-0.1, 0.55, fern) * (1.0 - 0.92 * smoothstep(0.0, 0.6, raus.z));
          if (dicht > 0.01) {
            // Innen heiß, außen Ruß; die Ballen haben helle Bäuche zur Naht hin und dunkle Rücken.
            float bauch = weichwolke((zieh - raus * 0.35 + ACHSE * sign(laengs) * 0.35) * 0.9) - ball;
            float heiss = clamp(1.17 - nah / breit * 0.95 + bauch * 3.4, 0.0, 1.0);
            vec3 farbe = mix(vec3(0.15, 0.03, 0.022), vec3(0.85, 0.11, 0.012), smoothstep(0.05, 0.4, heiss));
            farbe = mix(farbe, vec3(1.5, 0.4, 0.035), smoothstep(0.4, 0.72, heiss));
            farbe = mix(farbe, vec3(2.5, 2.1, 1.35), smoothstep(0.82, 1.0, heiss));
            float deckt = 1.0 - exp(-dicht * schritt * (0.9 + 1.6 * heiss));
            feuer += farbe * deckt * durch;
            durch *= 1.0 - deckt;
          }
          // Der weiße Kern zwischen beiden.
          feuer += vec3(2.4, 1.7, 0.9) * exp(-laengs * laengs / 0.07) * (1.0 - smoothstep(ring - 0.3, ring + 0.5, rho)) * schritt * 0.18 * uNaht * durch;
          t += schritt;
        }
        c = c * durch + feuer;
      }
    }
#endif
    // Der weite Schein um die Naht.
    if (uNaht > 0.0) {
      float tz = -o.z / min(s.z, -0.1);
      vec3 x = o + s * tz;
      c += vec3(0.5, 0.1, 0.02) * uNaht * exp(-pow(dot(x, ACHSE) / 2.2, 2.0) - pow(dot(x, QUER) / 7.0, 2.0)) * 0.55;
    }

    // Am Ende bricht aus der Mitte kurz ein Weiß und läuft nach außen, dahinter eine Druckwelle als dünner Ring über beide Kugeln. Danach pulst die Mitte nur noch.
    float seit = uU - ${KERN.toFixed(3)};
    if (seit > -0.012) {
      float tz = -o.z / min(s.z, -0.1);
      vec3 x = o + s * tz;
      float weit = length(x.xy), bebt = uRuhe > 0.5 ? 1.0 : 0.88 + 0.12 * sin(uFunk * 5.0);
      float blitz2 = smoothstep(-0.012, 0.004, seit) * exp(-max(seit, 0.0) / 0.009) * (1.0 - 0.45 * uRuhe);
      float reicht = 1.0 + max(seit, 0.0) * 300.0;
      // Ein weicher Ball mit hellerem Saum, der nach außen läuft.
      c += vec3(2.8, 2.6, 2.3) * blitz2 * (exp(-pow(weit / (reicht * 0.65), 2.0)) + 0.5 * exp(-pow((weit - reicht) / (0.25 + reicht * 0.12), 2.0)));
      vec2 dreht = x.xy / max(weit, 0.01);
      float strahl = pow(rausch(vec3(dreht * 7.0, uFunk * 0.35)), 4.0);
      c += (vec3(2.4, 1.9, 1.2) * exp(-weit * weit / 0.9) + vec3(2.2, 0.7, 0.08) * strahl * exp(-weit / 2.2)) * uKern * 0.55 * bebt;
      float welle = max(seit - 0.008, 0.0) * 130.0;
      if (welle > 0.0 && welle < 12.5) {
        float wo = k >= 0 ? length(o + s * tp) : weit;
        float dick = 0.09 + welle * 0.012;
        c += vec3(1.5, 1.15, 0.9) * exp(-pow((wo - welle) / dick, 2.0)) * (1.0 - welle / 12.5) * (k >= 0 ? 1.0 : 0.3);
      }
    }

    // Der Riss im Raum, aus dem die zweite kommt: eine gezackte glutrote Spalte.
    if (uRiss > 0.0) {
      vec3 x = o + s * (-o.z / min(s.z, -0.1)) - ACHSE * 6.4;
      float laengs = dot(x, QUER);
      float quer = dot(x, ACHSE) + (rausch(vec3(laengs * 0.75, 2.0, uFunk * 0.4)) - 0.5) * 3.0 + (rausch(vec3(laengs * 2.6, 7.0, 0.0)) - 0.5) * 0.9;
      float ende = max(0.0, 1.0 - pow(laengs / (7.5 * uRiss + 0.01), 2.0));
      // Die Spalte klafft in der Mitte am weitesten; ringsum quillt rote Glut wie Nebel.
      float weite = 0.28 * ende * ende * uRiss;
      float rand2 = abs(quer) - weite;
      float schwaden = wolkig(vec3(x.xy * 0.55 - uFunk * 0.15, 5.0));
      c += (vec3(2.2, 1.1, 0.55) * exp(-pow(rand2 / 0.16, 2.0)) * (0.5 + schwaden) + vec3(1.35, 0.13, 0.025) * exp(-abs(quer) / (0.3 + 1.3 * schwaden * schwaden))
        + vec3(0.65, 0.05, 0.02) * smoothstep(0.35, 0.8, schwaden) * exp(-abs(quer) / 3.0)) * ende * uRiss;
      c += vec3(1.3, 0.95, 0.65) * (1.0 - smoothstep(-0.12, 0.04, rand2)) * step(0.02, weite) * uRiss * (0.4 + 0.6 * ende);
    }
    // Der Blitz, mit dem er aufreißt.
    float blitz = exp(-pow((uU - ${(WECHSEL + 0.002).toFixed(3)}) / 0.013, 2.0));
    c = mix(c, vec3(1.0, 0.3, 0.14), blitz * (0.9 - 0.45 * uRuhe));
    // Helles läuft weich in Weiß aus, statt hart abzuschneiden.
    c = mix(c, 1.0 - exp(-c * 1.6), smoothstep(0.7, 1.3, max(c.r, max(c.g, c.b))));

    float flachGlas = 1.0 - abs(dot(normalize(cameraPosition - vWelt), vNormale));
    c += vec3(0.35, 0.55, 0.75) * (pow(flachGlas, 3.0) * 0.16 + smoothstep(0.9, 1.0, rand) * 0.09);
    c += vec3(1.0, 0.25, 0.08) * smoothstep(0.88, 1.0, rand) * licht * 0.22;
    gl_FragColor = vec4(c, 1.0);
  }
#endif`;
