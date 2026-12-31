/**
 * Das Wesen eines Bots. Bis 31.12.2026 spielten alle gleich, und wer oft mit ihnen spielte, kannte sie nach einer Runde. Jetzt zieht jeder zu Beginn sein eigenes und
 *   behält es bis zum Schluss: Der eine knackt flink und springt, der andere sitzt lange vor jedem Kästchen und nimmt lieber die Leiter.
 *
 * Jede Eigenschaft geht von −1 bis 1, und 0 ist genau die Stärkestufe aus werte.ts. Die Stufe verschiebt also weiter alles, das Wesen kommt obendrauf. Wie viel eine
 *   Eigenschaft ausmacht, steht dort in WESEN.
 */
import { startwertFuer, zufallAus } from '../../zufall.js';
import { VORHABEN, WESEN, type AlienStaerke, type MenschStaerke, type Spanne } from './werte.js';

export interface MenschWesen {
  /** Wie schnell und wie sicher er knackt und wie lange er überlegt. */
  geschick: number;
  /** Wie nah er dem Alien bei der Arbeit kommt, wie bald er sich aus dem Versteck traut und ob er im Schuhkarton lieber springt. */
  mut: number;
  /** Unten: Er geht geradewegs zum nächsten Kästchen. Oben: Er schweift ab und macht Unfug. */
  neugier: number;
  /** Oben setzt er sich zu jemandem dazu, der schon knackt, unten geht er lieber woandershin. */
  teamgeist: number;
}
export interface AlienWesen {
  /** Wie oft es horcht und einem Geräusch nachgeht. */
  ohr: number;
  /** Wie lange es bei einem Opfer oder einer Spur bleibt. */
  zaeh: number;
  /** Wie genau und wie schnell es zupackt. */
  griff: number;
  /** Oben macht es offene Ausgänge gern wieder zu und läuft dafür weit, unten jagt es lieber weiter (waffen.ts). */
  riegelt: number;
}

/** Die eigene Zufallsfolge eines Bots für alles, was mit dem Wesen zu tun hat. Eine einzige Zahl aus dem Zufall der Runde genügt dafür, und dessen Folge bleibt für alles andere, wie sie war. */
export const eigeneFolge = (zahl: number): (() => number) => zufallAus(startwertFuer(Math.floor(zahl * 2 ** 32), 'wesen'));
/** Öfter deutlich als halb und halb: Zwischen lauter Mittelmäßigen fiele keiner auf. */
const eigenschaft = (zufall: () => number): number => Math.sin((zufall() - 0.5) * Math.PI);
export const zieheMensch = (zufall: () => number): MenschWesen => ({ geschick: eigenschaft(zufall), mut: eigenschaft(zufall), neugier: eigenschaft(zufall), teamgeist: eigenschaft(zufall) });
export const zieheAlien = (zufall: () => number): AlienWesen => ({ ohr: eigenschaft(zufall), zaeh: eigenschaft(zufall), griff: eigenschaft(zufall), riegelt: eigenschaft(zufall) });

const mal = ([von, bis]: Spanne, m: number): Spanne => [von * m, bis * m];

/**
 * Seine Stärke, wie sie mit seinem Geschick aussieht. Ausweichen und Zappeln hängen nicht daran: Das übt niemand am Schloss. Länger überlegen lässt es den Ungeschickten auch nicht:
 *   Wer im leeren Zimmer herumsteht, sieht nicht ungeschickt aus, sondern kaputt.
 */
export function geschickt(st: MenschStaerke, { geschick }: MenschWesen): MenschStaerke {
  const flink = WESEN.geschick ** geschick;
  return {
    ...st, denken: mal(st.denken, Math.min(1, 1 / flink)), ansehen: mal(st.ansehen, 1 / flink), zug: mal(st.zug, 1 / flink), kippt: mal(st.kippt, 1 / Math.sqrt(flink)), verzieht: Math.min(WESEN.verziehtBis, st.verzieht / flink),
    wischt: st.wischt * flink, zieht: st.zieht * flink, sucht: st.sucht * flink, dreht: st.dreht * flink, schiebt: st.schiebt * flink, dehnt: st.dehnt * flink,
  };
}
/** Springt er diesmal aus dem Schuhkarton, oder nimmt er die Leiter? Gewürfelt wird jedes Mal neu: Auch der Vorsichtige springt hin und wieder. */
export const springtHinaus = ({ geschick, mut }: MenschWesen, zufall: number): boolean => zufall < WESEN.springt + WESEN.springtEher * (geschick + mut);
/**
 * Nimmt er sich den Weg durch die Luft vor? Dazu gehört Mut und Geschick: Wem eins davon ganz fehlt, der lässt es, wer beides hat, tut es viermal so oft. Beide sind im
 *   Mittel 0 und wissen nichts voneinander, über alle Bots gerechnet bleibt es also genau bei VORHABEN.flieger.
 */
export const nimmtDenFlieger = ({ geschick, mut }: MenschWesen, zufall: number): boolean => zufall < VORHABEN.flieger * (1 + geschick) * (1 + mut);

/** Springt er auf die Kreatur, wenn sie frei herumläuft? Je mutiger, desto eher, und wer sie selbst befreit hat, weiß erst recht, wozu. */
export const willReiten = ({ mut }: MenschWesen, befreite: boolean, zufall: number): boolean => zufall < VORHABEN.reiten * (1 + mut) * (befreite ? VORHABEN.reitenBefreit : 1);

export function geuebt(st: AlienStaerke, { ohr, griff }: AlienWesen): AlienStaerke {
  const hoert = WESEN.ohr ** ohr, genau = WESEN.griff ** griff;
  return { ...st, horcht: mal(st.horcht, 1 / hoert), hoertHin: Math.min(1, st.hoertHin * hoert), daneben: st.daneben / genau, reaktion: mal(st.reaktion, 1 / genau) };
}
