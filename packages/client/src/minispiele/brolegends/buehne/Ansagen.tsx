/**
 * BroLegends, Bühne: die Ansagen am Boden (Tom, 18.12.2026: „erst eine Animation, ein Kreis, der sich bildet, und
 * dann kommt der Schaden").
 *
 * Solange ein Pinguin ausholt (kern/welt.ts, `WIRK`), liegt am Boden, was gleich kommt — genau so groß, wie es
 * trifft: ein Kreis für Felder, eine Bahn mit Pfeilspitze für Würfe in eine Richtung, ein Bogen für den
 * Halsschwung, ein Balken für die Eiswand, eine Marke, die sich um ein anvisiertes Ziel zuzieht. Die Fläche füllt
 * sich mit der Wirkzeit; ist sie voll, schlägt es ein. Der fallende Meteor gehört dazu: Sein Kreis füllt sich
 * über Ausholen und Sturz in einem Zug.
 *
 * Das eigene Team sieht seine Ansagen in der Farbe der Fähigkeit. Die der Gegner sind rot, gestreift und pulsieren:
 * Gefahr, raus da. Gezeichnet wird nur, was das eigene Team sieht — holt ein Gegner im Busch aus, bleibt der
 * Boden leer.
 *
 * Alles in einem Zeichenaufruf: eine Fläche je Ansage, die Form rechnet die Grafikkarte aus dem Abstand zum Rand.
 * Heller Rand mit dunklem Saum, weil der Boden helles Eis ist (docs/BROLEGENDS.md, Zauberbilder).
 */

import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, PlaneGeometry, ShaderMaterial } from 'three';

import { type Faehigkeit, faehigkeitPer } from '../kern/faehigkeiten';
import { type Welt, einheit, wirkStand } from '../kern/welt';
import { zeige, zuschauerTeam } from './sichtbar';

type WeltRef = React.RefObject<Welt>;

/** Mehr als vier Pinguine holen nie zugleich aus; dazu ein paar fallende Meteore. */
const ANSAGEN_MAX = 12;

const FORM = { kreis: 0, bahn: 1, bogen: 2, marke: 3, balken: 4 } as const;

/** Die Farbe der Gefahr: Ansagen der Gegner, egal welche Fähigkeit. */
const GEFAHR = 0xff2a1a;

/** Wie breit eine Bahn ist (Meter, ganze Breite) — so breit, wie die Fähigkeit im Kern trifft. */
function bahnBreite(f: Faehigkeit): number {
  switch (f.id) {
    case 'lawine':
      return 4.4;
    case 'felsspalt':
      return 2;
    case 'blitz':
      return 1.8;
    case 'kopfnuss':
      return 1.6;
    default:
      return 1.4;
  }
}

/** Der halbe Öffnungswinkel des Halsschwungs (kern/welt.ts, `SCHWUNG_COS`). */
const BOGEN_HALB = (65 * Math.PI) / 180;

/** Der Meteor fällt nach dem Ausholen so lange (kern/welt.ts, Feld `brocken`). */
const STURZ = 0.9;

const ECKE = /* glsl */ `
  attribute vec4 aOrt;
  attribute vec2 aGroesse;
  attribute vec4 aArt;
  attribute vec3 aFarbe;
  varying vec2 vP;
  varying vec2 vG;
  varying vec4 vArt;
  varying vec3 vFarbe;
  void main() {
    vArt = aArt;
    vFarbe = aFarbe;
    vG = aGroesse;
    // Meter um die Mitte der Fläche: x quer, y längs (in Wurfrichtung).
    vec2 q = vec2(position.x * aGroesse.x, position.z * aGroesse.y);
    vP = q;
    float c = cos(aOrt.z);
    float s = sin(aOrt.z);
    vec3 welt = vec3(aOrt.x + q.x * c + q.y * s, aOrt.w, aOrt.y - q.x * s + q.y * c);
    gl_Position = projectionMatrix * viewMatrix * vec4(welt, 1.0);
  }
`;

const FLAECHE = /* glsl */ `
  uniform float uZeit;
  varying vec2 vP;
  varying vec2 vG;
  varying vec4 vArt;
  varying vec3 vFarbe;

  // 1 auf dem Streifen um d = 0, halbe Breite h, mit weicher Kante.
  float band(float d, float h) {
    return 1.0 - smoothstep(h - 0.035, h + 0.035, abs(d));
  }

  void main() {
    float form = vArt.x;
    float stand = clamp(vArt.y, 0.0, 1.0);
    float feind = vArt.z;
    vec3 dunkel = vec3(0.03, 0.05, 0.11);
    vec3 hell = mix(vFarbe, vec3(1.0), feind > 0.5 ? 0.16 : 0.3);
    // Gegner pulsieren: Der Rand atmet schnell.
    float puls = feind > 0.5 ? 0.82 + 0.18 * sin(uZeit * 13.0) : 1.0;
    vec3 farbe = vFarbe;
    float deck = 0.0;

    if (form > 2.5 && form < 3.5) {
      // Marke um ein anvisiertes Ziel: ein offener Ring, der sich dreht und zuzieht, und ein fester um die Füße.
      float R = vArt.w;
      float r = length(vP);
      float winkel = atan(vP.x, vP.y);
      float weit = R * (2.15 - 1.15 * stand);
      float luecke = smoothstep(0.22, 0.34, abs(sin(2.0 * winkel + uZeit * 2.6)));
      float ring = band(r - weit, 0.17) * luecke;
      float saum = band(r - weit, 0.3) * luecke;
      float fest = band(r - R, 0.11);
      float festSaum = band(r - R, 0.21);
      // Vier Zacken zeigen von außen auf das Ziel.
      float zacke = (1.0 - smoothstep(0.2, 0.3, abs(sin(2.0 * winkel + 0.7854)) * r)) * step(R + 0.1, r) * step(r, weit - 0.05);
      float licht = max(ring, max(fest, zacke * 0.9));
      float schatten = max(saum, max(festSaum, zacke));
      float innen = (1.0 - smoothstep(R - 0.1, R, r)) * (0.14 + 0.3 * stand);
      farbe = mix(mix(vFarbe, dunkel, clamp(schatten, 0.0, 1.0)), hell, licht);
      deck = max(max(licht * 0.96 * puls, (schatten - licht) * 0.55), innen);
      if (deck < 0.01) discard;
      gl_FragColor = vec4(farbe, deck);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }

    // d: Abstand zum Rand in Metern (innen negativ) · g: wie weit vom Ursprung (0–1) · lang: g in Metern.
    float d = 1.0;
    float g = 0.0;
    float lang = 1.0;
    float muster = 0.0;
    if (form < 0.5) {
      float R = vG.x * 0.5;
      float r = length(vP);
      d = r - R;
      g = r / R;
      lang = R;
      // Gegner: schräge Warnstreifen, die langsam wandern.
      muster = step(0.5, fract((vP.x + vP.y) / 1.1 - uZeit * 0.7));
    } else if (form < 1.5) {
      float W = vG.x;
      float L = vG.y;
      float y = vP.y + L * 0.5;
      float spitze = min(W * 0.95, L * 0.4);
      float halb = W * 0.5;
      float schraeg = 1.0;
      if (y > L - spitze) {
        halb = W * 0.5 * (L - y) / spitze;
        schraeg = spitze / length(vec2(spitze, W * 0.5));
      }
      d = max((abs(vP.x) - halb) * schraeg, -y);
      g = y / L;
      lang = L;
      // Winkel, die nach vorn laufen: Dahin geht es.
      muster = step(0.62, fract((y - abs(vP.x) * 0.9) / 1.9 - uZeit * 1.5));
    } else if (form < 2.5) {
      float R = vG.x * 0.5;
      float r = max(length(vP), 0.0001);
      float winkel = acos(clamp(vP.y / r, -1.0, 1.0));
      d = max(r - R, (winkel - vArt.w) * r);
      g = r / R;
      lang = R;
      muster = step(0.5, fract(r / 1.2 - uZeit * 1.2));
    } else {
      float W = vG.x;
      float L = vG.y;
      d = max(abs(vP.x) - W * 0.5, abs(vP.y) - L * 0.5);
      g = abs(vP.y) / (L * 0.5);
      lang = L * 0.5;
      muster = step(0.5, fract(abs(vP.y) / 1.0 - uZeit * 1.0));
    }
    if (d > 0.0) discard;

    float feld = 1.0 - smoothstep(-0.52, -0.46, d);
    float saumInnen = smoothstep(-0.52, -0.46, d) * (1.0 - smoothstep(-0.36, -0.31, d));
    float kante = smoothstep(-0.36, -0.31, d) * (1.0 - smoothstep(-0.10, -0.06, d));
    float saumAussen = smoothstep(-0.10, -0.06, d);
    // Was schon „geladen" ist, und die helle Linie an seiner Front.
    float voll = feld * (1.0 - smoothstep(stand - 0.04 / lang, stand + 0.04 / lang, g));
    float front = feld * band((g - stand) * lang, 0.085) * step(0.03, stand) * step(stand, 0.985);

    float grund = feind > 0.5 ? 0.2 : 0.18;
    float mehr = feind > 0.5 ? 0.38 : 0.38;
    deck = feld * (grund + voll * mehr + muster * (feind > 0.5 ? 0.13 : 0.07) * (0.5 + 0.5 * voll));
    float saum = max(saumInnen, saumAussen);
    farbe = mix(farbe, dunkel, saum);
    deck = max(deck, saum * 0.72);
    farbe = mix(farbe, hell, kante);
    deck = max(deck, kante * 0.97 * puls);
    farbe = mix(farbe, mix(hell, vec3(1.0), 0.5), front);
    deck = max(deck, front * 0.9);
    if (deck < 0.01) discard;
    gl_FragColor = vec4(farbe, deck);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Farben als Zahl oder „#rrggbb" → lineare Anteile; jede nur einmal umgerechnet. */
const farblager = new Map<number | string, readonly [number, number, number]>();
const hilf = new Color();
function anteile(farbe: number | string): readonly [number, number, number] {
  let f = farblager.get(farbe);
  if (!f) {
    hilf.set(farbe);
    f = [hilf.r, hilf.g, hilf.b];
    farblager.set(farbe, f);
  }
  return f;
}

export function Ansagen({ welt }: { welt: WeltRef }): React.JSX.Element {
  const teile = useMemo(() => {
    // Flach am Boden: Die Fläche liegt in x und z, ihre Länge zeigt nach +z.
    const flaeche = new PlaneGeometry(1, 1);
    flaeche.rotateX(Math.PI / 2);
    const geo = new InstancedBufferGeometry();
    geo.index = flaeche.index;
    geo.setAttribute('position', flaeche.getAttribute('position'));
    const ort = new InstancedBufferAttribute(new Float32Array(ANSAGEN_MAX * 4), 4);
    const groesse = new InstancedBufferAttribute(new Float32Array(ANSAGEN_MAX * 2), 2);
    const art = new InstancedBufferAttribute(new Float32Array(ANSAGEN_MAX * 4), 4);
    const farbe = new InstancedBufferAttribute(new Float32Array(ANSAGEN_MAX * 3), 3);
    for (const a of [ort, groesse, art, farbe]) a.setUsage(DynamicDrawUsage);
    geo.setAttribute('aOrt', ort);
    geo.setAttribute('aGroesse', groesse);
    geo.setAttribute('aArt', art);
    geo.setAttribute('aFarbe', farbe);
    geo.instanceCount = 0;
    const mat = new ShaderMaterial({ uniforms: { uZeit: { value: 0 } }, vertexShader: ECKE, fragmentShader: FLAECHE, transparent: true, depthWrite: false, side: DoubleSide });
    return { geo, mat, ort, groesse, art, farbe };
  }, []);
  useEffect(
    () => () => {
      teile.geo.dispose();
      teile.mat.dispose();
    },
    [teile],
  );
  useFrame((s) => {
    const w = welt.current;
    const o = teile.ort.array as Float32Array;
    const g = teile.groesse.array as Float32Array;
    const a = teile.art.array as Float32Array;
    const c = teile.farbe.array as Float32Array;
    const meins = zuschauerTeam();
    let n = 0;
    /** Eine Ansage eintragen: Ort der Mitte, Drehung, Breite × Länge, Form, Stand, wessen, Zusatz, Farbe. */
    const setze = (x: number, z: number, dreh: number, breit: number, lang: number, form: number, stand: number, team: number, zusatz: number, farbe: string): void => {
      if (n >= ANSAGEN_MAX) return;
      const feind = team !== meins;
      o.set([x, z, dreh, 0.13 + n * 0.004], n * 4);
      g.set([breit, lang], n * 2);
      a.set([form, stand, feind ? 1 : 0, zusatz], n * 4);
      c.set(anteile(feind ? GEFAHR : farbe), n * 3);
      n += 1;
    };
    for (const h of w.helden) {
      const stand = wirkStand(h);
      // Wen das eigene Team nicht sieht, dessen Ansage sieht es auch nicht.
      if (!stand || !zeige(w, h)) continue;
      const f = stand.f;
      if (f.zielart === 'einheit') {
        const opfer = einheit(w, h.wirkZiel);
        const r = (opfer?.r ?? 0.8) + 0.75;
        setze(opfer?.x ?? h.wirkX, opfer?.z ?? h.wirkZ, 0, r * 4.6, r * 4.6, FORM.marke, stand.anteil, h.team, r, f.farbe);
      } else if (f.zielart === 'sofort') {
        if (f.radius > 0) setze(h.x, h.z, 0, f.radius * 2, f.radius * 2, FORM.kreis, stand.anteil, h.team, 0, f.farbe);
      } else if (f.zielart === 'punkt') {
        if (f.id === 'eiswand') {
          // Die Wand steht quer zur Wurfrichtung.
          setze(h.wirkX, h.wirkZ, Math.atan2(h.wirkZ - h.z, -(h.wirkX - h.x)), 1.7, f.radius * 2, FORM.balken, stand.anteil, h.team, 0, f.farbe);
        } else if (f.radius > 0) {
          // Der Meteor fällt nach dem Ausholen noch: Sein Kreis ist erst beim Einschlag voll.
          const anteil = f.id === 'meteor' ? (stand.anteil * f.wirkzeit) / (f.wirkzeit + STURZ) : stand.anteil;
          setze(h.wirkX, h.wirkZ, 0, f.radius * 2, f.radius * 2, FORM.kreis, anteil, h.team, 0, f.farbe);
        }
      } else if (f.id === 'halsschwung') {
        setze(h.x, h.z, Math.atan2(h.wirkX, h.wirkZ), f.reichweite * 2, f.reichweite * 2, FORM.bogen, stand.anteil, h.team, BOGEN_HALB, f.farbe);
      } else {
        // Die Bahn beginnt vor den Füßen des Werfers und reicht so weit wie der Wurf.
        const ab = 0.7;
        const lang = f.reichweite - ab;
        setze(h.x + h.wirkX * (ab + lang / 2), h.z + h.wirkZ * (ab + lang / 2), Math.atan2(h.wirkX, h.wirkZ), bahnBreite(f), lang, FORM.bahn, stand.anteil, h.team, 0, f.farbe);
      }
    }
    const meteor = faehigkeitPer('meteor');
    for (const feld of w.felder) {
      if (feld.art !== 'brocken') continue;
      const vorweg = meteor ? meteor.wirkzeit : 0;
      const anteil = (vorweg + (feld.dauer - feld.uhr)) / (vorweg + feld.dauer);
      setze(feld.x, feld.z, 0, feld.r * 2, feld.r * 2, FORM.kreis, anteil, feld.team, 0, meteor?.farbe ?? '#ff8a1f');
    }
    teile.geo.instanceCount = n;
    if (n > 0) {
      teile.ort.needsUpdate = true;
      teile.groesse.needsUpdate = true;
      teile.art.needsUpdate = true;
      teile.farbe.needsUpdate = true;
    }
    teile.mat.uniforms.uZeit!.value = s.clock.elapsedTime;
  });
  return <mesh geometry={teile.geo} material={teile.mat} frustumCulled={false} renderOrder={4} />;
}
