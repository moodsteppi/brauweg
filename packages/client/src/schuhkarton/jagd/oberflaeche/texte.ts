/** Aus Werten werden Sätze. Alles mit zusammengesetztem Schlüssel steht hier, damit die Bauteile nur Wörter bekommen. */
import type { SpielArt, WerkzeugArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { STOERT } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { tf, tn } from '../../../i18n/einsetzen';
import type { Hinweis } from './hinweis';
import type { Andere, Ziel } from './lage';
import type { TatArt } from './tun';

export const tatName = (art: TatArt): string => t(`schuhkarton.jagd.tat.${art}`);
/** Was die Panne das Alien kostet. */
export const pannenSatz = (spiel: SpielArt): string => t(`schuhkarton.jagd.panne.${STOERT[spiel]}`);
/** Was kaputt ist, sagt dasselbe Wort wie im Minispiel. */
export const werkzeugName = (art: WerkzeugArt): string => t(`schuhkarton.jagd.werkzeug.${art}`);
export const hinweisSatz = (h: Hinweis): string => (h.text === 'kaputt' && h.spiel) ? `${t(`schuhkarton.minispiel.panne.${h.spiel}`)} ${pannenSatz(h.spiel)}.` : tf(`schuhkarton.jagd.hinweis.${h.text}`, { n: h.n ?? 0, werkzeug: h.werkzeug ? werkzeugName(h.werkzeug) : '', weg: h.weg ? t(`schuhkarton.jagd.weg.${h.weg}`) : '' });
export const uhrzeit = (sekunden: number): string => `${Math.floor(sekunden / 60)}:${String(sekunden % 60).padStart(2, '0')}`;
export const lebenSatz = (n: number): string => tn('schuhkarton.jagd.leben', n);

export const richtungSatz = (grad: number): string => t(`schuhkarton.jagd.richtung.${(['vorn', 'rechts', 'hinten', 'links'] as const)[Math.round(grad / 90) % 4]!}`);
export const zielSatz = ({ art, grad, weit }: Ziel): string => `${t(`schuhkarton.jagd.ziel.${art}`)}: ${richtungSatz(grad)}, ${tf('schuhkarton.jagd.meter', { n: weit })}`;
export function andererSatz({ lage, grad }: Andere, name: string): string {
  const satz = tf(`schuhkarton.jagd.andere.${lage}`, { name });
  return grad === null ? satz : `${satz}, ${richtungSatz(grad)}`;
}
