/**
 * Das Haus des Alien: vier Zimmer im Ring, im Wohnzimmer der Schuhkarton mit den Menschen, ringsum der Garten.
 *
 * Kosten: Je Zimmer drei Zeichenaufrufe und für den Garten drei, alle mit denselben Werkstoffen, dazu einer für alle Dellen im Boden.
 * Ein Zimmer, das niemand sehen kann, wird gar nicht erst gezeichnet, und von den übrigen nur, was im Blickfeld liegt.
 */
import { Group, type Bone } from 'three';

import { DURCHGAENGE } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { DurchgangSicht, KastenSicht, Krater, MenschId, Punkt, Punkt3, SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Bauart, Modell } from '../../modelle/schnittstellen';
import { Bastler, klemme, Stoffsatz, wuerfel, type Fertig } from '../../modelle/stil-haus';
import { Ausgaenge } from './ausgaenge';
import { SCHNITT, type Abteil, type Haus, type Ort } from './formen';
import { baueGarten } from './garten';
import { Gartentueren } from './gartentueren';
import { baueKarton } from './karton';
import { Klapperzeug, wenigerBewegung, type Geklirr } from './klappern';
import { Krachzeug, type Anschlag } from './krachzeug';
import { baueMoebel, Kaesten } from './moebelbau';
import { auskunft, Blickwechsel, Sichtgruppe } from './raumblick';
import { hochplatten } from './riesenmoebel';
import { baueRisse } from './risse';
import { rohrloecher } from './rohrloecher';
import { Haustierglaeser } from './haustierglas';
import { Sabotagen, type Sabotagelage } from './sabotage/maschinen';
import { baueTischglas } from './tischglas';
import { baueZimmer, LOCHSTAUCHUNG } from './zimmer';

export { SCHNITT } from './formen';
export type Ansicht = 'alien' | 'mensch';
export interface Hausmodell extends Modell {
  /** Aus wessen Augen man zuschaut. Der erste Aufruf stellt sofort, jeder weitere senkt oder hebt die Wände sichtbar. */
  ansicht: (rolle: Ansicht) => void;
  /** Je Bild: wie weit die Wände für das Alien trotzdem oben sind, 0 bis 1. Fliegt es zu etwas Kaputtem (anflug.ts), wachsen sie mit; an ihnen hängt manches davon. */
  heben: (anteil: number) => void;
  /** Je Bild oder bei Änderung; jeder Durchgang und jedes Kästchen bewegt sich von selbst dorthin. */
  durchgaenge: (d: readonly DurchgangSicht[]) => void;
  kaesten: (k: readonly KastenSicht[]) => void;
  /** Je Bild: welche der drei Gartentüren das Alien gerade offen hat. */
  gartentueren: (auf: readonly boolean[]) => void;
  /** `Sicht.krater`, je Bild. */
  krater: (liste: readonly Krater[], zeit: number) => void;
  /** Ereignis `krach`: Genau dieser Krachmacher spielt seine Szene. `fuss`: Dort trat jemand darauf. */
  krach: (stelle: number, fuss?: Punkt) => void;
  /** Je Bild, vor `aktualisieren`: Hier stehen Füße. Die Klaviermatten drücken genau die Tasten darunter; geliefert werden die, die eben hinuntergingen. */
  betritt: (fuesse: readonly Punkt3[]) => Anschlag[];
  /** Bei `ort` erzittert der Boden: Was in `weit` Metern lose steht, hängt oder liegt, klappert. `kraft`: 1 wie die Faust. Liefert, was dabei klirrt. */
  beben: (ort: Punkt, weit: number, kraft: number) => Geklirr | null;
  /** Ereignis `durchgang`: Was dort aufgeklappt ist oder hängt, schwingt hinter dem her, der hindurch ist. */
  durch: (nr: number) => void;
  /** Je Bild: welche Sabotagen bereit sind, wie weit jede schon abgelaufen ist, und was gerade kaputt ist. */
  sabotagen: (alle: readonly Sabotagelage[], kaputt: ReadonlySet<SpielArt>, dt: number) => void;
  /** Je Bild: wer raus ist. Für den steht ein Einmachglas auf dem Couchtisch. `sofort`: Der Deckel ist schon drauf. */
  glaeser: (raus: readonly MenschId[], sofort: boolean) => void;
  /** Neue Runde: Der nächste Stand steht sofort da, nichts fällt oder klappt erst noch auf. */
  neu: () => void;
}

/** Schwächeres ist nur ein Schritt des Alien: Davon klirrt der Topf, aber keine Glocke. Sonst sähe es aus, als wäre jemand hineingetreten. */
const SCHRITTBEBEN = 0.35;
/** Sekunden, bis die Wände unten oder oben sind. */
const SENKZEIT = 0.6;
const ORTE: readonly Ort[] = ['schlafzimmer', 'flur', 'wohnzimmer', 'kueche', 'garten'];

export function baueHaus({ guete }: Bauart): Hausmodell {
  const sanft = wenigerBewegung();
  const fein = guete === 'hoch', ecken = fein ? 16 : 9, z = wuerfel(11), gruppe = new Group(), satz = new Stoffsatz(guete);
  gruppe.name = 'haus';
  const h = Object.fromEntries(ORTE.map((o) => { const k = new Bastler(), je = (was: string): Bone => k.gelenk(`${was}-${o}`); return [o, { k, boden: je('boden'), fest: je('fest'), krone: je('krone'), wand: je('wand'), oben: je('oben'), loch: je('loch') }]; })) as Record<Ort, Abteil> satisfies Haus;
  baueZimmer(h, z, ecken);
  baueGarten(h.garten, z, fein);
  hochplatten(h);
  baueKarton(h.wohnzimmer, wuerfel(31));
  rohrloecher(h);
  const pressen = baueMoebel(h, ecken), kaesten = new Kaesten(h, sanft), wege = new Ausgaenge(h, z, sanft), tueren = new Gartentueren(h, sanft), krach = new Krachzeug(h, wuerfel(23), fein, sanft), sabotagen = new Sabotagen(h), glaeser = new Haustierglaeser(h), risse = baueRisse(fein), klappern = new Klapperzeug(h, sanft);
  const ortsfest = [...ORTE.flatMap((o) => { const { boden, fest, krone, wand, oben, loch } = h[o]; return [boden, fest, krone, wand, oben, loch]; }), ...pressen.map((p) => p.bone)], bereiche = [...kaesten.bereiche(), ...tueren.bereiche(), ...wege.bereiche(), ...krach.bereiche(), ...sabotagen.bereiche(), ...glaeser.bereiche(), ...klappern.bereiche()];
  let draussen = true;
  const fertig = ORTE.map((o): Fertig => {
    const wechsel = new Blickwechsel();
    let da = true;
    const teil = new Sichtgruppe((kamera) => {
      Object.assign(auskunft(kamera), { tief: tief > 0 });
      if (!wechsel.neu(kamera)) return da;
      da = o === 'garten' || wechsel.raum(o);
      if (o === 'garten' && wechsel.garten() !== draussen) { draussen = !draussen; sortiere(); }
      if (da) f.siehe(wechsel);
      return da;
    });
    teil.name = o;
    gruppe.add(teil);
    const { k } = h[o], f = k.fertig(teil.inhalt, guete, fein ? 0.6 : 0.9, satz, ortsfest.filter((b) => k.gelenke.includes(b)), bereiche.filter(([b]) => k.gelenke.includes(b)));
    return f;
  });
  gruppe.add(risse.netz);
  const platten = baueTischglas();
  gruppe.add(platten.netz);
  gruppe.add(sabotagen.gruppe, glaeser.netz);

  const innen = pressen.filter((p) => p.schattenlos).map((p) => p.bone);
  let rolle: Ansicht | null = null, tief = 0, ziel = 0, gehoben = 0, sortiert = false;
  function stelleWaende(): void {
    const t = 1 - tief * tief * (3 - 2 * tief);
    for (const o of ORTE) {
      const { wand, oben, loch } = h[o];
      wand.matrix.makeScale(1, t, 1).setPosition(0, SCHNITT * (1 - t), 0);
      // Tischplatten, Lampen und Bilder klappen mit den Wänden auf wie in einem Bilderbuch.
      oben.matrix.makeScale(1, klemme((0.9 - tief) / 0.6), 1);
      loch.matrix.makeScale(1, 1 + (LOCHSTAUCHUNG - 1) * (1 - t), 1);
    }
    platten.stelle(1 - t);
    for (const p of pressen) p.bone.matrix.makeScale(1, 1 + (p.anteil - 1) * (1 - t), 1);
    klappern.folge();
    sortiert = false;
  }
  /** Was niemand sehen kann, kommt aus der Dreiecksliste. Der Boden wirft keinen Schatten, und die hohen Wände auch nicht: Darunter läge das ganze Haus im Dunkeln. */
  function sortiere(): void {
    sortiert = true;
    const weg = [...wege.verborgen(tief), ...tueren.verborgen(tief), ...kaesten.verborgen(), ...krach.verborgen(), ...sabotagen.verborgen(tief), ...glaeser.verborgen()], je = new Set(weg);
    ORTE.forEach((o, i) => {
      const { boden, fest, krone, wand, oben, k } = h[o];
      if (tief >= 1) { je.add(wand); je.add(oben); }
      if (tief <= 0) je.add(krone);
      if (o === 'garten' && !draussen) { je.add(boden); je.add(wand); je.add(fest); }
      // Was lose an einem Träger hängt, macht es wie er.
      for (const b of [...klappern.von(je)]) je.add(b);
      const schattenlos = [boden, krone, wand, oben, ...innen];
      fertig[i]!.verstecke(k.gelenke.filter((b) => je.has(b)), [...schattenlos, ...klappern.von(new Set(schattenlos))]);
    });
  }
  stelleWaende();

  return {
    gruppe,
    ansicht(neu) {
      if (neu === rolle) return;
      ziel = neu === 'alien' ? 1 : 0;
      if (rolle === null) { tief = ziel; stelleWaende(); }
      rolle = neu;
    },
    heben(anteil) {
      if (anteil === gehoben) return;
      gehoben = anteil;
      tief = Math.max(0, ziel - gehoben);
      stelleWaende();
    },
    durchgaenge(alle) { wege.setze(alle); },
    kaesten(alle) { kaesten.setze(alle); },
    krater(liste, jetzt) { risse.stelle(liste, jetzt); },
    gartentueren(auf) { tueren.setze(auf); },
    krach(stelle, fuss) { krach.macht(stelle, fuss); },
    betritt: (fuesse) => krach.betritt(fuesse),
    beben(ort, weit, kraft) { if (kraft > SCHRITTBEBEN) krach.bebe(ort, weit, kraft); return klappern.bebe(ort, weit, kraft); },
    durch(nr) { wege.schwinge(nr); if (DURCHGAENGE[nr]?.art === 'leiter') klappern.bebe(DURCHGAENGE[nr]!.a, 1, 1); },
    sabotagen(alle, kaputt, dt) { sabotagen.setze(alle, kaputt, dt); },
    glaeser(raus, sofort) { glaeser.setze(raus, sofort); },
    neu() { wege.neu(); kaesten.neu(); tueren.neu(); krach.neu(); klappern.neu(); sabotagen.neu(); glaeser.neu(); sortiert = false; },
    aktualisieren(dt) {
      satz.uniformen.uZeit.value += dt;
      const wegeNeu = wege.aktualisieren(dt), tuerenNeu = tueren.aktualisieren(dt, tief), kaestenNeu = kaesten.aktualisieren(dt), krachNeu = krach.aktualisieren(dt), sabotagenNeu = sabotagen.aktualisieren(dt, klemme((0.9 - tief) / 0.6)), glasNeu = glaeser.aktualisieren(dt);
      klappern.aktualisieren(dt);
      if (gehoben === 0 && tief !== ziel) { tief = klemme(tief + (Math.sign(ziel - tief) * dt) / SENKZEIT); stelleWaende(); }
      if (wegeNeu || tuerenNeu || kaestenNeu || krachNeu || sabotagenNeu || glasNeu || !sortiert) sortiere();
    },
    entsorgen() { for (const f of fertig) f.entsorgen(); satz.entsorgen(); risse.entsorgen(); platten.entsorgen(); sabotagen.entsorgen(); glaeser.entsorgen(); },
  };
}
