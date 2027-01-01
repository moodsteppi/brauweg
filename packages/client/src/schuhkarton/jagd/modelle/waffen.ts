/**
 * Die Waffen des Alien im Haus: wo sie liegen, wie es sie trägt und wie es damit auf einen Ausgang schießt. Wie jede aussieht, steht in waffenform.ts.
 *
 * Was herumliegt, dreht sich wie ein Werkzeug schräg über einem Ring in der Farbe seines Ausgangs; dieselbe Farbe hat die Kugel auf ihrem Rücken. In der Hand zeigt sie immer
 * dorthin, wo sie hingehört: So sieht das Alien den Weg, ohne auf den Rand zu schauen. Den Strahl sehen alle, denn für einen Menschen heißt er: jetzt oder gar nicht.
 */
import { Group, Matrix4, Vector3 } from 'three';

import type { Ausgangfarbe, Punkt3, WaffenArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { WAFFENSPIELE } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Bauart } from '../../modelle/schnittstellen';
import { Bastler, FLECK, klemme, lage, mische } from '../../modelle/stil-haus';
import { HEBEHOEHE } from './dinge';
import { AUSGANGFARBEN } from './formen';
import { GLUTORT, MUENDUNG, STRAHLFARBE, waffenform } from './waffenform';
import { fundring } from './werkzeug';

/** Im Haus ist sie größer als im Minispiel: Sie soll unter einer Hand hervorschauen, die selbst drei Meter breit ist. */
const GROSS = 1.35;
/** So hoch über dem, was unter der Hand ist, hängt ihr Griff. */
export const HAENGT = HEBEHOEHE + 0.7;
/** Und um so viel ist die Hand darüber höher als mit einem Ding. */
export const WAFFENHOCH = 1.25;
/** Sekunden vom Boden in die Hand. */
const HEBEN = 0.28;
/** Hier hält es sie beim Zumachen: vor der Brust, im Raum des Körpers (Blick nach −z). Seine Hände greifen dorthin (alien/pflicht.ts). */
export const ANSCHLAG = { x: 0.2, y: 5.2, z: -3.1 } as const;
/** So oft je Sekunde stößt der Strahl aus. */
const STOESSE = 3.2;

export interface Waffenlage {
  art: WaffenArt;
  farbe: Ausgangfarbe;
  /** Der Griff; liegt sie, die Stelle am Boden. Alles schon so, wie es im Bild ist (ebene.ts). */
  ort: Punkt3;
  /** So lange (s) ist sie schon dort. */
  seit: number;
  /** Dorthin zeigt sie. `null`: Sie liegt und dreht sich. */
  ziel: Punkt3 | null;
  /** Das Alien steht am Ausgang und schießt. */
  schiesst: boolean;
  /** Von dort hebt die Hand sie gerade auf. */
  von: Punkt3 | null;
}
export interface Waffenmodell {
  gruppe: Group;
  stelle(waffen: readonly Waffenlage[]): void;
  aktualisieren(dt: number): void;
  /** Wo sie herauskommt; gilt nach `stelle`. `null`: Sie ist gerade nirgends. */
  muendung(art: WaffenArt): Punkt3 | null;
  entsorgen(): void;
}

const VORN = new Vector3(), OBEN = new Vector3(0, 1, 0), SEITE = new Vector3(), HOCH = new Vector3();
/** Der Griff bei `p`, der Lauf auf `ziel`. */
export function richte(m: Matrix4, p: Punkt3, ziel: Punkt3, gross = GROSS): Matrix4 {
  VORN.set(ziel.x - p.x, ziel.y - p.y, ziel.z - p.z);
  if (VORN.lengthSq() < 1e-6) VORN.set(1, 0, 0);
  VORN.normalize();
  SEITE.crossVectors(VORN, OBEN);
  if (SEITE.lengthSq() < 1e-6) SEITE.set(0, 0, 1);
  SEITE.normalize();
  HOCH.crossVectors(SEITE, VORN);
  return m.makeBasis(VORN, HOCH, SEITE).scale(new Vector3(gross, gross, gross)).setPosition(p.x, p.y, p.z);
}

export function baueWaffen({ guete }: Bauart): Waffenmodell {
  const k = new Bastler(), gruppe = new Group();
  gruppe.name = 'waffen';
  const teile = WAFFENSPIELE.map((art) => {
    const teil = k.gelenk(`waffe-${art}`), strahl = k.gelenk(`strahl-${art}`);
    k.an(teil, () => k.stueck(() => waffenform(k, art)));
    // Einen Meter lang nach vorn, damit sich die Länge als Maß setzen lässt; zwei Lagen, innen heller.
    k.an(strahl, () => { for (const [r, farbe] of [[0.2, STRAHLFARBE[art]], [0.09, '#ffffff']] as const) k.bei(lage(0, 0, 0, 0, 0, -Math.PI / 2), () => k.drehkoerper([[r * 0.5, 0], [r, 0.08], [r, 0.94], [r * 1.7, 1]], 7, { farbe, linie: 0, licht: [0.9, 1] })); });
    return { art, teil, strahl, muendung: null as Punkt3 | null };
  });
  // Von jeder Farbe gibt es nur einen Ausgang, also auch nur eine Waffe.
  const farben = AUSGANGFARBEN.map((farbe, i) => {
    const glut = k.gelenk(`waffenglut-${i}`), ring = k.gelenk(`waffenring-${i}`);
    k.an(glut, () => { k.kugel(GLUTORT.r, 10, { farbe, linie: 1.4, licht: [0.55, 0.95] }); });
    k.an(ring, () => { k.bei(new Matrix4().makeScale(1.5, 1, 1.5), () => fundring(k, farbe)); k.bei(lage(0, 0.06, 0, 0, -Math.PI / 2), () => k.fleck(FLECK.schein, 2.6, 2.6, farbe, 0.5, 0.5, 0.5)); });
    return { glut, ring };
  });
  const fertig = k.fertig(gruppe, guete, guete === 'niedrig' ? 0.9 : 0.6), m = new Matrix4(), mass = new Vector3(), v = new Vector3();
  gruppe.visible = false;
  let uhr = 0;

  return {
    gruppe,
    stelle(waffen) {
      gruppe.visible = waffen.length > 0;
      for (const t of teile) t.muendung = null;
      if (!gruppe.visible) return;
      const da = new Set(), i = (f: Ausgangfarbe): (typeof farben)[number] => farben[f]!;
      for (const w of waffen) {
        const t = teile.find((e) => e.art === w.art)!, { glut, ring } = i(w.farbe);
        da.add(t.teil).add(glut);
        if (!w.ziel) {
          // Schräg, damit man sie von vorn und von oben erkennt.
          t.teil.matrix.copy(lage(w.ort.x, w.ort.y + 1.25 + 0.1 * Math.sin(uhr * 2.1 + w.farbe), w.ort.z, uhr * 0.7, -0.75)).scale(mass.setScalar(GROSS));
          const s = 1 + 0.07 * Math.sin(uhr * 4 + w.farbe);
          ring.matrix.makeTranslation(w.ort.x, w.ort.y, w.ort.z).multiply(m.makeScale(s, 1, s));
          da.add(ring);
        } else {
          const s = w.von ? klemme(w.seit / HEBEN) : 1, g = s * s * (3 - 2 * s), stoss = w.schiesst ? 0.12 * Math.max(0, Math.sin(uhr * STOESSE * Math.PI * 2)) : 0;
          const p = w.von ? { x: mische(w.von.x, w.ort.x, g), y: mische(w.von.y + 1.25, w.ort.y, g), z: mische(w.von.z, w.ort.z, g) } : w.ort;
          richte(t.teil.matrix, p, w.ziel);
          // In der Hand schaukelt sie ein wenig, beim Schießen stößt sie zurück.
          t.teil.matrix.multiply(w.schiesst ? m.makeTranslation(-stoss, 0, 0) : lage(0, 0, 0, Math.sin(uhr * 3.7) * 0.05, Math.sin(uhr * 4.6) * 0.06, Math.sin(uhr * 5.3 + 1) * 0.04));
        }
        v.set(MUENDUNG, 0, 0).applyMatrix4(t.teil.matrix);
        t.muendung = { x: v.x, y: v.y, z: v.z };
        if (w.schiesst && w.ziel) {
          const lang = Math.hypot(w.ziel.x - v.x, w.ziel.y - v.y, w.ziel.z - v.z), puls = 0.75 + 0.5 * Math.abs(Math.sin(uhr * STOESSE * Math.PI));
          richte(t.strahl.matrix, t.muendung, w.ziel, 1).scale(mass.set(Math.max(0.2, lang), puls, puls));
          da.add(t.strahl);
        }
        glut.matrix.copy(t.teil.matrix).multiply(lage(GLUTORT.x, GLUTORT.y, 0)).scale(mass.setScalar(1 + 0.12 * Math.sin(uhr * (w.schiesst ? 14 : 5))));
      }
      fertig.verstecke([...teile.flatMap((t) => [t.teil, t.strahl]), ...farben.flatMap((f) => [f.glut, f.ring])].filter((b) => !da.has(b)), teile.map((t) => t.strahl));
    },
    aktualisieren(dt) { uhr += dt; fertig.uniformen.uZeit.value += dt; },
    muendung: (art) => teile.find((t) => t.art === art)!.muendung,
    entsorgen() { fertig.entsorgen(); gruppe.removeFromParent(); },
  };
}
