/** Eine Schnur in Wellen in eine Rille legen: Quer gezogen werden die Wellen länger, hoch gezogen höher. Beides zugleich muss stimmen. */
import type { KnackZug, WelleAufgabe, Wellenform } from '../typen.js';
import { KNACK, KNACKFELD } from '../werte.js';
import { einstellen } from './einstellen.js';
import type { Knackspiel } from './index.js';

const { welle: Z } = KNACK;
/** Gegen die Rundung. */
const EPS = 1e-6;

/** Höhe der Welle an dieser Stelle der Karte, nach unten gezählt wie auf der Karte. Links ist sie festgenagelt. */
export const welleBei = ({ wellen, hoehe }: Wellenform, x: number): number => KNACKFELD.h / 2 - hoehe * Math.sin((2 * Math.PI * wellen * x) / KNACKFELD.b);
/** Was davon schon stimmt. */
export const passtZu = ({ hier, ziel }: Pick<WelleAufgabe, 'hier' | 'ziel'>): Record<keyof Wellenform, boolean> =>
  ({ wellen: Math.abs(hier.wellen - ziel.wellen) <= Z.wellen.genau + EPS, hoehe: Math.abs(hier.hoehe - ziel.hoehe) <= Z.hoehe.genau + EPS });

/** Ein Wert für das Ziel und einer für den Anfang, der deutlich danebenliegt, aber mit einem Zug zu erreichen ist. */
function paar(zufall: () => number, { von, bis, weg }: { von: number; bis: number; weg: { von: number; bis: number } }): [ziel: number, hier: number] {
  const rund = (v: number): number => Math.round(v * 1000) / 1000, ziel = von + zufall() * (bis - von), weit = weg.von + zufall() * (weg.bis - weg.von), hoch = zufall() < 0.5;
  const drin = (v: number): boolean => v >= von && v <= bis, hier = hoch ? ziel + weit : ziel - weit;
  return [rund(ziel), rund(drin(hier) ? hier : hoch ? ziel - weit : ziel + weit)];
}

export const welle: Knackspiel<WelleAufgabe, Extract<KnackZug, { spiel: 'welle' }>> = {
  neu(zufall) {
    const [wellen, warWellen] = paar(zufall, Z.wellen), [hoehe, warHoehe] = paar(zufall, Z.hoehe);
    return { art: 'welle', ziel: { wellen, hoehe }, hier: { wellen: warWellen, hoehe: warHoehe }, drinSeit: null, offen: false };
  },
  ...einstellen(Z.halten, (a, { wellen, hoehe }) => { const bewegt = a.hier.wellen !== wellen || a.hier.hoehe !== hoehe; a.hier = { wellen, hoehe }; return bewegt; }, (a) => { const p = passtZu(a); return p.wellen && p.hoehe; }),
};
