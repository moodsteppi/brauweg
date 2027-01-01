/**
 * Das zweite Programm für die Scheiben, nur während der Inkursion (u > 0): So kostet die heile Erde kein bisschen mehr. Es hängt an das erste an (shader.ts) und nutzt
 * dessen Weltall und Oberfläche. Wo Raketen, Treffer und Brocken sind, rechnet inkursion.ts; hier wird nur gezeichnet.
 *
 * Gezeichnet wird im Rahmen des Betrachters (x rechts, y oben, z zum Auge): Die beiden Erden stehen so von überall, auch von oben, ganz im Bild. Beim Herumgehen drehen
 * sie sich mit, die Sterne dahinter nicht.
 */
import { ACHSE, BROCKEN, RAKETEN, WECHSEL } from './inkursion';
import { HALBMESSER } from './shader';

export const INKURSION_PUNKTE = /* glsl */ `
#ifdef INKURSION
  uniform float uU; uniform float uFunk; uniform float uRuhe; uniform float uZweite; uniform float uRiss; uniform float uNaht;
  uniform vec3 uErde[2];
  uniform vec3 uKopf[${RAKETEN}]; uniform vec4 uSchweif[${RAKETEN}]; uniform vec4 uTreffer[${RAKETEN}]; uniform vec4 uBrocken[${BROCKEN}];

  const vec3 ACHSE = vec3(${ACHSE.map((x) => x.toFixed(4)).join(', ')});
  const vec3 QUER = vec3(${(-ACHSE[1]).toFixed(4)}, ${ACHSE[0].toFixed(4)}, 0.0);

  float wolkig(vec3 p) { return rausch(p) * 0.55 + rausch(p * 2.3 + 4.0) * 0.3 + rausch(p * 5.1 + 9.0) * 0.15; }

  /** Runde Ballen ohne feines Korn, für die Feuerwolken: Sonst rieseln sie. */
  float weichwolke(vec3 p) { return rausch(p) * 0.68 + rausch(p * 2.2 + 4.0) * 0.32; }

  /** Jede der beiden hat ihre feste Lage; die zweite zeigt andere Meere und Länder. */
  mat3 lage(int k) {
    float a = k == 0 ? 1.1 : 4.0, n = k == 0 ? 0.38 : -0.55, ca = cos(a), sa = sin(a), cn = cos(n), sn = sin(n);
    return mat3(ca, 0.0, -sa, 0.0, 1.0, 0.0, sa, 0.0, ca) * mat3(cn, -sn, 0.0, sn, cn, 0.0, 0.0, 0.0, 1.0);
  }

  /** Was die Treffer und die Naht an der Oberfläche der Erde k anrichten, an der Stelle n (Richtung von ihrer Mitte) und p (im Raum). */
  vec3 verwundet(vec3 c, int k, vec3 n, vec3 p) {
    float glimmt = 0.85 + 0.15 * sin(uFunk * 9.0 + rausch(n * 9.0) * 20.0);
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
        float ader = 1.0 - abs(2.0 * rausch(n * 13.0 + float(i) * 3.0) - 1.0);
        c += vec3(1.3, 0.36, 0.06) * smoothstep(0.9, 0.99, ader) * (1.0 - weit / reicht) * glimmt;
      }
      // Blitz und Stoßwelle.
      c += vec3(3.0, 2.3, 1.4) * exp(-alter / 0.012) * exp(-weit * weit / 0.018) * (1.0 - 0.7 * uRuhe);
      float ring = alter * 4.5;
      if (ring < 0.7) {
        float welle = (weit - ring) / (0.025 + ring * 0.09);
        c += vec3(1.0, 0.62, 0.34) * exp(-welle * welle) * pow(1.0 - ring / 0.7, 2.0) * (0.35 + 0.5 * rausch(n * 30.0));
      }
    }
    // Die Naht, wo beide ineinanderstecken: weißer Kern, rote Ränder, Risse weit hinaus.
    if (uNaht > 0.0) {
      float ab = abs(dot(p, ACHSE) + (wolkig(p * 1.1) - 0.5) * 1.5);
      float breit = 0.16 + 0.42 * uNaht;
      c = mix(c, vec3(0.07, 0.02, 0.015), (1.0 - smoothstep(breit, breit * 3.5, ab)) * uNaht * 0.8);
      c += (vec3(3.0, 2.4, 1.6) * exp(-pow(ab / (breit * 0.55), 2.0)) + vec3(1.6, 0.32, 0.04) * exp(-pow(ab / (breit * 1.6), 2.0))) * uNaht * glimmt;
      float ader = 1.0 - abs(2.0 * wolkig(p * 2.1) - 1.0);
      c += vec3(1.4, 0.34, 0.04) * smoothstep(0.86, 0.98, ader) * (1.0 - smoothstep(0.4, 0.5 + 3.4 * uNaht, ab)) * uNaht * 1.2;
      c += vec3(0.5, 0.13, 0.03) * exp(-ab / 1.6) * uNaht;
    }
    return c;
  }

  /** Wie dunkel die Städte an dieser Stelle schon sind. */
  float ausgefallen(int k, vec3 n, vec3 p) {
    float dunkel = uNaht * (1.0 - smoothstep(1.0, 3.5, abs(dot(p, ACHSE))));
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
    float ferne = mix(${'9.0'} + 1.9 * echt, max(29.0, 8.5 * echt), smoothstep(0.0, 0.11, uU));
    vec3 o = vec3(0.0, 0.0, ferne), s = vec3(dot(d, rechts), dot(d, hoch), dot(d, hinten));
    float pixel = length(fwidth(d));

    float licht = smoothstep(0.15, 0.22, uU) * 0.5 + 0.5 * uNaht;
    vec3 c = weltall(d, pixel);
    c += vec3(0.07, 0.008, 0.004) * max(licht, uRiss) * (0.4 + wolkig(d * 3.0));

    // Die nähere der beiden Kugeln.
    int k = -1; float tp = 1e5;
    float r1 = ${HALBMESSER.toFixed(1)} * uZweite;
    float t0 = kugel(o, s, uErde[0], ${HALBMESSER.toFixed(1)}), t1 = uZweite > 0.01 ? kugel(o, s, uErde[1], r1) : -1.0;
    if (t0 > 0.0) { tp = t0; k = 0; }
    if (t1 > 0.0 && t1 < tp) { tp = t1; k = 1; }

    // Der Saum der Luft um beide, an der Naht glutrot.
    vec3 sonne = normalize(vec3(-0.9, 0.3, 0.06));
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
      hier = verwundet(hier, k, n, p);
      c = mix(c, hier, smoothstep(0.0, pixel * tp * 1.5, r - length(cross(o - uErde[k], s))));
    }

    // Feuerbälle über den Einschlägen.
    for (int i = 0; i < ${RAKETEN}; i++) {
      float alter = uTreffer[i].w;
      if (alter < 0.0 || alter > 0.09) continue;
      float wie = alter / 0.09;
      vec3 mitte = uErde[1 - i % 2] + uTreffer[i].xyz * (${HALBMESSER.toFixed(1)} + 0.15 + 0.9 * wie);
      float t = dot(mitte - o, s);
      if (t > tp + 0.6) continue;
      vec3 q = o + s * t - mitte;
      float gross = 0.35 + 1.25 * sqrt(wie);
      float dicht = clamp(1.0 - length(q) / gross + (wolkig(q * 3.2 + float(i) - uTreffer[i].xyz * uFunk * 0.8) - 0.55) * 1.5, 0.0, 1.0);
      vec3 farbe = mix(vec3(0.55, 0.07, 0.02), mix(vec3(1.4, 0.45, 0.05), vec3(2.2, 1.9, 1.2), smoothstep(0.55, 0.9, dicht)), smoothstep(0.1, 0.5, dicht));
      c = mix(c, farbe, smoothstep(0.02, 0.4, dicht) * (1.0 - wie * wie));
      c += vec3(1.0, 0.5, 0.2) * exp(-dot(q, q) / (gross * gross)) * (1.0 - wie) * 0.35;
    }

    // Die Raketen: ein heller Kopf und dahinter die Leuchtspur.
    for (int i = 0; i < ${RAKETEN}; i++) {
      if (uSchweif[i].w < 0.5) continue;
      float t, wo;
      float ab = strecke(o, s, uSchweif[i].xyz, uKopf[i], t, wo);
      if (t > 0.0 && t < tp + 0.1) c += mix(vec3(1.0, 0.25, 0.05), vec3(1.0, 0.85, 0.5), wo) * exp(-pow(ab / (0.05 + 0.09 * (1.0 - wo)), 2.0)) * wo * 2.0;
      float th = dot(uKopf[i] - o, s);
      vec3 q = o + s * th - uKopf[i];
      if (th > 0.0 && th < tp + 0.1) c += vec3(2.0, 1.8, 1.4) * exp(-dot(q, q) / 0.028) + vec3(1.0, 0.4, 0.1) * exp(-dot(q, q) / 0.3) * 0.55;
    }

    // Die Feuerwolken rund um die Naht, Schritt für Schritt durch den Raum.
    if (uNaht > 0.0) {
      float hh = length(uErde[0]);
      float ring = sqrt(max(0.0, ${(HALBMESSER * HALBMESSER).toFixed(1)} - hh * hh));
      float aussen = ring + 1.5 + 4.0 * uNaht;
      float b = dot(o, s), h = b * b - dot(o, o) + aussen * aussen;
      if (h > 0.0) {
        float von = -b - sqrt(h), bis = min(-b + sqrt(h), tp);
        float schritt = 2.0 * aussen / float(STUFEN);
        // Jeder Bildpunkt beginnt ein wenig anders, sonst sähe man die Schritte als Ringe; dieses Muster rieselt am wenigsten.
        float t = von + schritt * 0.7 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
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
          float breit = 0.4 + 1.65 * uNaht;
          // Nach außen reichen sie weiter als zur Seite: ein Kranz aus Auswürfen.
          float fern = rho - ring - 0.2;
          float nah = length(vec2(fern * (fern > 0.0 ? 0.58 : 1.1), laengs * (1.15 - 0.3 * uNaht)));
          float dicht = clamp((1.0 - nah / breit + (ball - 0.53) * 3.2) * 1.25, 0.0, 1.0) * uNaht;
          if (dicht > 0.01) {
            // Innen heiß, außen Ruß; die Ballen haben helle Bäuche zur Naht hin und dunkle Rücken.
            float bauch = weichwolke((zieh - raus * 0.35 + ACHSE * sign(laengs) * 0.35) * 0.9) - ball;
            float heiss = clamp(1.17 - nah / breit * 0.95 + bauch * 3.4, 0.0, 1.0);
            vec3 farbe = mix(vec3(0.15, 0.03, 0.022), vec3(0.85, 0.11, 0.012), smoothstep(0.05, 0.4, heiss));
            farbe = mix(farbe, vec3(1.5, 0.4, 0.035), smoothstep(0.4, 0.72, heiss));
            farbe = mix(farbe, vec3(2.5, 2.1, 1.35), smoothstep(0.82, 1.0, heiss));
            float deckt = 1.0 - exp(-dicht * schritt * (1.4 + 2.4 * heiss));
            feuer += farbe * deckt * durch;
            durch *= 1.0 - deckt;
          }
          // Der weiße Kern zwischen beiden.
          feuer += vec3(2.4, 1.7, 0.9) * exp(-laengs * laengs / 0.07) * (1.0 - smoothstep(ring - 0.3, ring + 0.5, rho)) * schritt * 0.5 * uNaht * durch;
          t += schritt;
        }
        c = c * durch + feuer;
      }
      // Der weite Schein um die Naht.
      float tz = -o.z / min(s.z, -0.1);
      vec3 x = o + s * tz;
      c += vec3(0.5, 0.1, 0.02) * uNaht * exp(-pow(dot(x, ACHSE) / 2.2, 2.0) - pow(dot(x, QUER) / 7.0, 2.0)) * 0.55;
    }

    // Brocken der Kruste, außen dunkel, auf der Seite zur Naht noch glühend, mit Funkenschweif.
    for (int i = 0; i < ${BROCKEN}; i++) {
      float gross = uBrocken[i].w;
      if (gross <= 0.0) continue;
      vec3 ort = uBrocken[i].xyz;
      float t = dot(ort - o, s);
      if (t > 0.0 && t < tp) {
        vec3 q = o + s * t - ort;
        float kante = gross * (0.6 + 0.8 * rausch(q * 11.0 + float(i) * 7.0));
        float da = 1.0 - smoothstep(kante - pixel * t, kante + pixel * t, length(q));
        // Glut nur auf der Seite, mit der er aus der Naht kam.
        float innen = smoothstep(0.1, 0.9, dot(q / max(length(q), 0.01), -normalize(ort)) + (rausch(q * 17.0 + float(i)) - 0.5) * 1.4);
        vec3 stein = mix(vec3(0.075, 0.05, 0.045) * (0.6 + rausch(q * 23.0)), vec3(1.7, 0.5, 0.06), innen);
        c = mix(c, stein, da);
      }
      float tt, wo;
      float ab = strecke(o, s, ort * 0.86, ort, tt, wo);
      if (tt > 0.0 && tt < tp) c += vec3(1.0, 0.42, 0.08) * exp(-pow(ab / (gross * 0.45 + 0.015), 2.0)) * wo * wo * 0.7;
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
