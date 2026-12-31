/**
 * Der Flitzer, mit dem Menschen durchs Haus fahren: ein gelbes Cabrio aus Pappe mit Glubschaugen als Scheinwerfern. Oben offen, damit man sieht, wer darin
 * sitzt, und mit einem Wimpel, der über Hocker und Schuhe schaut: So findet man es auch, wenn es irgendwo dazwischen steht.
 *
 * Wo es ist, sagt die Szene. Was hier dazukommt, ist alles aus der Bewegung gerechnet: Die Räder rollen so weit, wie es fuhr, die vorderen schlagen ein,
 * beim Gasgeben hebt es die Nase, in der Kurve legt es sich hinaus, und wer es wirft, sieht es sich überschlagen.
 */
import { Group, Matrix4, Vector3 } from 'three';

import type { FlitzerLage, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Bauart } from '../../modelle/schnittstellen';
import { strampeln } from '../../modelle/strampeln';
import { amBoden, Bastler, FARBE, FLECK, lage, type Anstrich, type P2 } from '../../modelle/stil-haus';
import { kasten, kreis } from './formen';

export interface Flitzerbild extends Punkt3 {
  winkel: number; tempo: number; lage: FlitzerLage;
  /** So hoch liegt, was darunter ist. */
  boden: number;
  /** Jemand sitzt darin und will aus der Hand: So viel des Takts, in dem er strampelt, ist um, 0 bis 1. `null`: niemand. */
  zappelt: number | null;
}
export interface Flitzermodell {
  gruppe: Group;
  /** `null`: nicht zu sehen. `sofort`: Es war eben noch woanders, also rechnet nichts mit dem Weg dazwischen. */
  stelle: (b: Flitzerbild | null, dt: number, sofort?: boolean) => void;
  /** Eben ist es gegen etwas gekracht, `staerke` 0 bis 1: Es staucht sich und federt aus. */
  ruettle: (staerke: number) => void;
  /** Hier sitzt, wer darin ist: Füße der Figur, mit allem, was das Auto gerade kippt. Gilt nach `stelle`. */
  readonly sitz: Matrix4;
  entsorgen: () => void;
}

const GELB = '#f2b632', ROT = '#c8452f', REIFEN = '#3d3843', CHROM = '#c3cfd2', R = Math.PI / 2;
const papp = (farbe: string, linie = 1.4): Anstrich => ({ farbe, muster: 'stift', linie });
/** Halbmesser der Räder, und wo sie sitzen: so weit außen, vorn und hinten. */
const RAD = 0.17, SPUR = 0.36, ACHSE = { vorn: 0.38, hinten: -0.38 } as const;
/** Die Mitte, um die es kippt und sich überschlägt. */
const SCHWERPUNKT = 0.3;
/** Wo die Füße der Figur sind, damit sie auf dem Polster sitzt und die Hände am Lenkrad hat. */
export const SITZPLATZ = { y: 0.13, z: -0.17 } as const;
/** Mitte des Lenkrads in den Maßen der Figur auf ihrem Platz; dorthin greift sie (`faehrt` in modelle/mensch/jagdzustaende.ts). */
export const LENKRAD = { y: 0.37, z: 0.22, r: 0.1 } as const;

/** Von der Seite, die Nase nach rechts: Wanne, darüber hinten das Heck und vorn die Haube. Dazwischen sitzt man. */
const WANNE: readonly P2[] = [[-0.56, 0.12], [0.56, 0.12], [0.62, 0.2], [0.6, 0.31], [0.24, 0.41], [0.14, 0.41], [0.1, 0.2], [-0.3, 0.2], [-0.34, 0.45], [-0.5, 0.45], [-0.6, 0.36], [-0.62, 0.2]];
/** Die Tür davor reicht höher, sonst sähe man der Figur auf die Knie. */
const TUER: readonly P2[] = [[-0.5, 0.15], [0.5, 0.15], [0.56, 0.24], [0.22, 0.4], [0.12, 0.42], [0.06, 0.35], [-0.24, 0.35], [-0.32, 0.45], [-0.46, 0.45], [-0.55, 0.34], [-0.56, 0.2]];

function karosse(k: Bastler): void {
  const gelb = papp(GELB, 1.7), hell = papp('#f9cf62', 1.4);
  // `platte` zeichnet in der Ebene; quer gedreht zeigt ihr Rechts nach vorn (+z).
  k.bei(lage(-0.26, 0, 0, -R), () => k.platte(WANNE, 0.52, gelb, gelb, hell));
  for (const s of [-1, 1] as const) {
    const aussen = s > 0 ? TUER.map(([z, y]): P2 => [-z, y]).reverse() : TUER;
    k.bei(lage(s * 0.31, 0, 0, s * R), () => {
      k.platte(aussen, 0.05, gelb, gelb, hell);
      // Ein Streifen, darauf ein Schild mit der Eins.
      k.blatt(kasten(0.86, 0.07).map(([x, y]): P2 => [x, y + 0.23]), { farbe: FARBE.creme, linie: 0.9 }, [], 0.004);
      k.blatt(kreis(0.115, 14).map(([x, y]): P2 => [x + s * 0.02, y + 0.265]), { farbe: FARBE.weiss, linie: 1.3 }, [], 0.01);
      k.zug([[s * 0.02 - 0.035, 0.3], [s * 0.02 + 0.01, 0.335], [s * 0.02 + 0.01, 0.2]], FARBE.tinte, 2.2, 0.016);
    });
  }
  // Polster, Lehne und das Brett mit den Uhren.
  k.bei(lage(0, 0.2, -0.13), () => k.quader(0.46, 0.06, 0.34, papp(ROT, 1)));
  k.bei(lage(0, 0.22, -0.3, 0, -0.16), () => k.quader(0.46, 0.4, 0.08, papp(ROT, 1.4)));
  k.bei(lage(0, 0.33, 0.12, Math.PI), () => { for (const s of [-1, 1]) k.blatt(kreis(0.04, 8).map(([x, y]): P2 => [x + s * 0.13, y]), { farbe: FARBE.weiss, linie: 1 }, [], 0.005); });
  // Die Scheibe, schräg nach hinten.
  k.bei(lage(0, 0.4, 0.2, 0, -0.42), () => {
    k.quader(0.5, 0.2, 0.025, { farbe: '#bfe0e6', linie: 1.4 });
    k.zug([[-0.14, 0.05], [-0.04, 0.15]], FARBE.weiss, 1.8, 0.016);
    k.zug([[-0.06, 0.04], [0.04, 0.14]], FARBE.weiss, 1.8, 0.016);
  });
  // Zwei Rennstreifen auf der Haube, vorn die Augen, der Kühler als Mund und die Stoßstange.
  for (const s of [-1, 1]) {
    k.bei(lage(s * 0.07, 0.364, 0.42, 0, 0.27), () => k.quader(0.07, 0.012, 0.36, { farbe: FARBE.creme, linie: 0.9 }));
    k.bei(lage(s * 0.17, 0.35, 0.56), () => { k.kugel(0.095, 9, { farbe: '#fff3b8', linie: 1.4, licht: [0.5, 0.9] }); k.bei(lage(-s * 0.012, 0.012, 0.082), () => k.kugel(0.038, 6, { farbe: FARBE.tinte, linie: 0 })); });
    k.bei(lage(s * 0.16, 0.2, -0.62, 0, R), () => k.drehkoerper([[0.035, -0.02], [0.04, 0.07]], 6, papp(CHROM, 1)));
    k.bei(lage(s * 0.2, 0.33, -0.6, Math.PI), () => k.blatt(kreis(0.05, 8), { farbe: ROT, linie: 1.1, licht: [0.2, 0.7] }, [], 0.008));
  }
  k.bei(lage(0, 0.25, 0.625), () => k.bogen(0, 0.03, 0.1, FARBE.tinte, 1.8, Math.PI * 1.15, Math.PI * 1.85, 7));
  for (const s of [-1, 1]) k.bei(lage(0, 0.12, s * 0.63), () => k.quader(0.66, 0.08, 0.06, papp(CHROM, 1.3)));
  // Der Wimpel hinten am langen Draht.
  k.schlauch([[0.24, 0.4, -0.52], [0.25, 0.8, -0.56], [0.25, 1.24, -0.62]], 0.012, 4, { farbe: FARBE.tinte, linie: 0.6 });
  k.bei(lage(0.25, 1.14, -0.62, R), () => { for (const dreh of [0, Math.PI]) k.bei(lage(0, 0, 0, dreh), () => k.blatt(dreh ? [[0, -0.1], [0, 0.1], [-0.34, 0]] : [[0, -0.1], [0.34, 0], [0, 0.1]], { farbe: ROT, linie: 1.3 }, [], 0.003)); });
}

/** Ein Rad mit der Achse längs x. Der Punkt außer der Mitte zeigt, dass es sich dreht. */
function rad(k: Bastler, s: number): void {
  k.bei(lage(s * 0.05, 0, 0, s * R), () => {
    k.platte(kreis(RAD, 14), 0.13, papp(REIFEN, 1.4), papp(REIFEN), papp('#4c4653', 1));
    k.blatt(kreis(RAD * 0.56, 10), { farbe: FARBE.creme, linie: 1.2 }, [], 0.004);
    k.blatt(kreis(0.035, 6).map(([a, b]): P2 => [a + RAD * 0.33, b]), { farbe: ROT }, [], 0.01);
  });
}

/** Wie schnell sich Nase, Seitenlage und Einschlag an das anpassen, was gerade geschieht (je Sekunde), und wie weit höchstens. */
const FEDERT = { rate: 9, nase: 0.1, seite: 0.13, einschlag: 0.5, steigt: 0.42 } as const;
/** Ab so viel Luft (m) darunter überschlägt es sich, so schnell (Bogenmaß je Sekunde). Danach fällt es auf die Räder. */
const UEBERSCHLAG = { ab: 0.35, dreht: 9.5, richtet: 14 } as const;
/** So schnell schwingt das Stauchen aus (je Sekunde), und so oft je Sekunde wippt es dabei. */
const STAUCHT = { aus: 5.5, takt: 5 } as const;
const nahe = (von: number, nach: number, rate: number, dt: number): number => von + (nach - von) * (1 - Math.exp(-rate * dt));
const klemme = (w: number, grenze: number): number => Math.max(-grenze, Math.min(grenze, w));
const kurz = (w: number): number => Math.atan2(Math.sin(w), Math.cos(w));

export function baueFlitzer({ guete }: Bauart): Flitzermodell {
  const k = new Bastler(), gruppe = new Group();
  gruppe.name = 'flitzer';
  const schatten = k.gelenk('flitzer-schatten'), wagen = k.gelenk('flitzer-wagen'), vorn = [k.gelenk('flitzer-rad-vorn-rechts'), k.gelenk('flitzer-rad-vorn-links')], hinten = k.gelenk('flitzer-rad-hinten'), lenkrad = k.gelenk('flitzer-lenkrad');
  k.an(schatten, () => k.bei(amBoden(0, 0, 0), () => k.fleck(FLECK.kasten, 0.5, 0.74, FARBE.tinte, 0.5, 0.5)));
  k.an(wagen, () => k.stueck(() => karosse(k)));
  [-1, 1].forEach((s, i) => k.an(vorn[i]!, () => rad(k, s)));
  k.an(hinten, () => { for (const s of [-1, 1]) k.bei(lage(s * SPUR, 0, 0), () => rad(k, s)); });
  k.an(lenkrad, () => {
    k.schlauch([...kreis(LENKRAD.r, 10), [LENKRAD.r, 0] as P2].map(([x, y]): [number, number, number] => [x, y, 0]), 0.017, 5, papp(FARBE.tinte, 0.8));
    k.schlauch([[-LENKRAD.r, 0, 0], [LENKRAD.r, 0, 0]], 0.012, 4, papp(FARBE.tinte, 0));
    k.schlauch([[0, 0, 0], [0, 0, 0.16]], 0.016, 4, papp(CHROM, 0.8));
  });
  const fertig = k.fertig(gruppe, guete, guete === 'niedrig' ? 0.9 : 0.6);
  gruppe.visible = false;

  const sitz = new Matrix4(), hin = new Matrix4().makeTranslation(0, -SCHWERPUNKT, 0), m = new Matrix4(), mass = new Vector3();
  let nase = 0, seite = 0, einschlag = 0, rollt = 0, salto = 0, uhr = 0, staucht = 0, seit = 0;
  let war: { winkel: number; tempo: number; y: number } | null = null;

  return {
    gruppe, sitz,
    ruettle(staerke) { staucht = Math.max(staucht * Math.exp(-STAUCHT.aus * seit), Math.min(1, staerke)); seit = 0; },
    stelle(b, dt, sofort = false) {
      gruppe.visible = b !== null;
      if (!b) { war = null; return; }
      uhr += dt; seit += dt;
      if (sofort || !war) { nase = seite = einschlag = salto = staucht = 0; war = { winkel: b.winkel, tempo: b.tempo, y: b.y }; }
      // Über die Schanze (autostrecke.ts) überschlägt es sich nicht: Wer lenkt, hat es im Griff. Die Nase zeigt dabei dorthin, wohin es geht, hinauf wie hinunter.
      const hand = b.lage === 'hand', luft = Math.max(0, b.y - b.boden), fliegt = !hand && b.lage !== 'faehrt' && luft > UEBERSCHLAG.ab;
      const steigt = dt > 0 && b.lage === 'faehrt' && b.tempo > 1 ? klemme((b.y - war.y) / dt / b.tempo, FEDERT.steigt) : 0;
      const dreht = dt > 0 ? kurz(b.winkel - war.winkel) / dt : 0, gibtGas = dt > 0 ? (b.tempo - war.tempo) / dt : 0, faehrt = !hand && !fliegt;
      war = { winkel: b.winkel, tempo: b.tempo, y: b.y };
      // Gas hebt die Nase, Bremsen drückt sie hinunter, die Kurve legt es nach außen.
      nase = nahe(nase, faehrt ? klemme(-gibtGas * 0.009, FEDERT.nase) - steigt : 0, FEDERT.rate, dt);
      seite = nahe(seite, faehrt ? klemme(dreht * b.tempo * 0.009, FEDERT.seite) : 0, FEDERT.rate, dt);
      einschlag = nahe(einschlag, faehrt ? klemme(dreht * 0.2, FEDERT.einschlag) : 0, FEDERT.rate * 1.4, dt);
      // In der Hand drehen sich die Räder noch leer aus und wackeln, wenn einer darin strampelt.
      rollt = (rollt + (b.tempo * dt) / RAD) % (Math.PI * 2);
      if (fliegt) salto = (salto + UEBERSCHLAG.dreht * dt) % (Math.PI * 2);
      else if (salto > 0) { salto = nahe(salto, salto > Math.PI ? Math.PI * 2 : 0, UEBERSCHLAG.richtet, dt); if (Math.abs(kurz(salto)) < 0.01) salto = 0; }

      const druck = staucht * Math.exp(-STAUCHT.aus * seit) * Math.cos(seit * STAUCHT.takt * Math.PI * 2), brummt = faehrt && b.tempo > 0.5 ? Math.sin(uhr * 61) * 0.006 : 0;
      const { holtAus, ruck } = strampeln(b.zappelt ?? 0), pendelt = hand ? (b.zappelt !== null ? { x: Math.sin(uhr * 13) * 0.16 * (1 - 0.6 * holtAus) + holtAus * 0.14 - ruck * 0.4, z: Math.sin(uhr * 17.3) * 0.2 * (1 - 0.6 * holtAus) } : { x: Math.sin(uhr * 4.3) * 0.05, z: Math.sin(uhr * 5.2) * 0.06 }) : { x: 0, z: 0 };
      wagen.matrix.copy(lage(b.x, b.y + SCHWERPUNKT + brummt, b.z, b.winkel, nase + salto + pendelt.x, seite + pendelt.z)).multiply(m.makeScale(1 + druck * 0.12, 1 - druck * 0.24, 1 + druck * 0.12)).multiply(hin);
      [-1, 1].forEach((s, i) => vorn[i]!.matrix.copy(wagen.matrix).multiply(lage(s * SPUR, RAD, ACHSE.vorn, einschlag)).multiply(m.makeRotationX(rollt)));
      hinten.matrix.copy(wagen.matrix).multiply(lage(0, RAD, ACHSE.hinten)).multiply(m.makeRotationX(rollt));
      lenkrad.matrix.copy(wagen.matrix).multiply(lage(0, SITZPLATZ.y + LENKRAD.y, SITZPLATZ.z + LENKRAD.z, 0, 0.5)).multiply(m.makeRotationZ(-einschlag * 2.4));
      sitz.copy(wagen.matrix).multiply(lage(0, SITZPLATZ.y, SITZPLATZ.z));
      const klein = Math.max(0.55, 1 - luft * 0.12);
      schatten.matrix.copy(lage(b.x, b.boden + 0.035, b.z, b.winkel)).scale(mass.set(klein, 1, klein));
    },
    entsorgen() { fertig.entsorgen(); gruppe.removeFromParent(); },
  };
}
