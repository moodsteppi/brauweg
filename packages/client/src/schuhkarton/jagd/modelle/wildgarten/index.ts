/**
 * Der Wildgarten im Bild: ein Raum unter freiem Himmel südlich und westlich vom Bad. Wo etwas ist, steht im Kern (wildgarten.ts); hier wird es gebaut und bewegt.
 *
 * Er ist ein eigenes Modell neben Haus und Umgebung, mit den Werkstoffen des Hauses. Gezeichnet wird er nur, wenn man draußen ist oder durch das gekippte Fenster schaut.
 * Kosten: drei Netze Gebasteltes, eines für den Boden, eines fürs Wasser, eines für die Luft, dazu das Laubwerk in wenigen Stücken, von denen nur die im Bild zählen.
 *
 *   fluss.ts        rechnet, wo Wasser ist, wohin es fließt und wie tief; danach richtet sich auch, wie tief eine Figur darin steht (ebene.ts)
 *   feld.ts         Abstände zu Wasser und Pfad als Bild für die Grafikkarte; boden.ts malt danach
 *   wasser.ts       der Fluss      laubwerk.ts   alles Grüne, das sich biegt, gepflanzt in bepflanzung.ts
 *   baum.ts, hecke.ts, hauswand.ts, uferzeug.ts     Gebasteltes
 *   leben.ts        Enten, Fische, Vögel, Frosch und Schnecke      luft.ts   Falter, Glühwürmchen, fallende Blätter, Samen, Lichtstrahlen
 */
import { Group, Matrix4, type Bone } from 'three';

import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { WILDGARTEN } from '@brauweg/schuhkarton-kern/jagd/wildgarten';
import { MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

import { Bastler, wuerfel, type Fertig, type Guete, type Stoffsatz } from '../../../modelle/stil-haus';
import { SCHNITT } from '../formen';
import { Blickwechsel, Sichtgruppe } from '../raumblick';
import { baueBaum } from './baum';
import { bepflanze } from './bepflanzung';
import { baueBoden } from './boden';
import { baueFeld } from './feld';
import { klemme } from './fluss';
import { baueHauswand } from './hauswand';
import { baueHecke } from './hecke';
import { Laubnetz } from './laubwerk';
import { Gartenleben } from './leben';
import { baueLuft } from './luft';
import { gartenuniformen } from './stoff';
import { baueStreu } from './streu';
import { baueUferzeug } from './uferzeug';
import { baueWasser } from './wasser';

export interface Wildfuss extends Punkt3 { tempo: number }
export interface Wildgartenmodell {
  gruppe: Group;
  /** Je Bild: Hier stehen Füße. Das Grün weicht aus, das Wasser zieht Ringe, die Enten machen einen Bogen. */
  fuesse(fuesse: readonly Wildfuss[], dt: number): void;
  /** Wie weit der Damm offen ist, 0 bis 1. */
  damm(offen: number): void;
  /** Ist die Schneise in die Hecke gebrannt, 0 zu bis 1 offen? Das Loch selbst baut, wer den Mäher baut. */
  schneise(offen: number): void;
  /** Ist im hohlen Baum der Harzboden da? Dann fehlt dort die Wiese, sonst sähe man nicht hinunter. */
  harzloch(offen: boolean): void;
  /** Hat eben eine Ente geschnattert? Dann ihr Ort, einmal; für den Ton. */
  schnattert(): Punkt3 | null;
  /** `tief`: wie weit die Wände für das Alien unten sind. Liefert, ob sich etwas zu sehen oder zu verbergen gibt. */
  aktualisieren(dt: number, tief: number): void;
  entsorgen(): void;
}
/** So niedrig wird die Hecke für das Alien: Sonst stünde die vordere vor allem, was dahinter liegt. */
export const HECKE_TIEF = 0.24;
/** Sekunden, bis der Damm im Bild ganz offen oder zu ist. */
const DAMMZEIT = 1.6;

export function baueWildgarten(guete: Guete, satz: Stoffsatz, sanft: boolean): Wildgartenmodell {
  const fein = guete === 'hoch', gruppe = new Group(), z = wuerfel(2027), k = new Bastler(), laub = new Laubnetz(), feld = baueFeld(), u = gartenuniformen(feld, sanft);
  // `wildgarten` heißt schon das Abteil im Haus: Dort hängt, was die Runde hinstellt, Kästchen und Ausgänge.
  gruppe.name = 'wildwelt';
  const je = (was: string): Bone => k.gelenk(`wild-${was}`), fest = je('fest'), hecke = je('hecke'), schneise = je('schneise'), wand = je('wand'), stamm = je('stamm'), krone = je('krone'), schnitt = je('schnitt');
  baueHecke(k, hecke, schneise, laub, z, fein);
  baueBaum(k, { fest, oben: stamm, krone, schnitt }, laub, z, fein);
  baueHauswand(k, wand, fest, laub, z, fein);
  const streu = baueStreu(z, fein);
  k.an(fest, () => { baueUferzeug(k, laub, streu, z, fein); bepflanze(k, laub, z, fein); });

  const leben = new Gartenleben(k, z, fein, sanft), luft = baueLuft(u, guete);
  const boden = baueBoden(u, guete), wasser = baueWasser(u, guete), blaetter = laub.fertig(u, guete), wechsel = new Blickwechsel(), ortsfest = [fest, hecke, schneise, wand, stamm, krone, schnitt];
  let hier: readonly Wildfuss[] = [];
  let da = true, tiefer = 0, offen = 0, brennt = 0, damm = 0, neu = true;
  const teil = new Sichtgruppe((kamera) => {
    if (!wechsel.neu(kamera)) return da;
    da = wechsel.wildgarten();
    if (da) { netz.siehe(wechsel); blaetter.schaue(kamera.position); }
    return da;
  });
  gruppe.add(teil);
  const netz: Fertig = k.fertig(teil.inhalt, guete, fein ? 0.6 : 0.9, satz, ortsfest, leben.bereiche());
  teil.inhalt.add(boden.netz, blaetter.gruppe, wasser.netz, luft.netz);

  const stelle = (): void => {
    const auf = 1 - tiefer * tiefer * (3 - 2 * tiefer), m = new Matrix4();
    hecke.matrix.makeScale(1, 1 + (HECKE_TIEF - 1) * (1 - auf), 1);
    schneise.matrix.copy(hecke.matrix).multiply(m.makeScale(1, Math.max(0.02, 1 - brennt), 1));
    wand.matrix.makeScale(1, auf, 1).setPosition(0, SCHNITT * (1 - auf), 0);
    // Stamm und Krone klappen weg; der Stumpf bleibt stehen.
    stamm.matrix.makeScale(1, Math.max(0.001, auf), 1).setPosition(0, 2 * (1 - auf), 0);
    krone.matrix.makeTranslation(0, 0, 0);
    // Hecke, Krone und Wand werfen keinen Schatten: Darunter läge der halbe Garten im Dunkeln.
    netz.verstecke([...(tiefer >= 1 ? [wand, stamm] : []), ...(tiefer > 0.35 ? [krone, ...leben.hoch] : []), ...(tiefer <= 0 ? [schnitt] : []), ...(brennt >= 1 ? [schneise] : [])], [hecke, schneise, krone, wand, schnitt]);
    u.uTief.value = 1 - auf;
  };
  stelle();
  return {
    gruppe,
    fuesse(liste, dt) {
      hier = liste.filter((f) => f.x > WILDGARTEN.x0 - 1 && f.x < WILDGARTEN.x1 + 1 && f.z > WILDGARTEN.z0 - 1 && f.y < 2.5);
      u.uFuesse.value.forEach((v, i) => {
        const f = hier[i];
        if (!f) { v.set(v.x, v.y, 0, 0); return; }
        const war = v.w > 0 && Math.hypot(v.x - f.x, v.y - f.z) < 1 ? v.z : 0, soll = f.tempo > MENSCH.leise ? 1 : 0;
        v.set(f.x, f.z, war + (soll - war) * (1 - Math.exp(-8 * dt)), 1);
      });
    },
    damm(o) { offen = klemme(o); },
    schneise(o) { if (o !== brennt) { brennt = klemme(o); neu = true; } },
    harzloch(offen) { u.uHarz.value = offen ? 1 : 0; },
    schnattert() { const o = leben.schnattert; leben.schnattert = null; return o; },
    aktualisieren(dt, tief) {
      u.uUhr.value = (u.uUhr.value + dt) % 3600;
      if (damm !== offen) { damm = klemme(damm + (Math.sign(offen - damm) * dt) / DAMMZEIT, Math.min(damm, offen), Math.max(damm, offen)); u.uDamm.value = damm; }
      // Gerechnet wird nur, solange jemand hinschaut.
      if (da) leben.schritt(Math.min(dt, 0.1), hier, damm);
      if (tief !== tiefer || neu) { tiefer = tief; neu = false; stelle(); }
    },
    entsorgen() { netz.entsorgen(); boden.entsorgen(); wasser.entsorgen(); blaetter.entsorgen(); luft.entsorgen(); feld.dispose(); },
  };
}
