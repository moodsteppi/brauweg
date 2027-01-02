/** Aus Werten werden Sätze. Alles mit zusammengesetztem Schlüssel steht hier, damit die Bauteile nur Wörter bekommen. */
import type { Ausgangfarbe, Pannenart, WaffenArt, WerkzeugArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { STOERT } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { tf, tn } from '../../../i18n/einsetzen';
import type { Hinweis } from './hinweis';
import type { Andere, Ziel } from './lage';
import type { TatArt } from './tun';

export const tatName = (art: TatArt): string => t(`schuhkarton.jagd.tat.${art}`);
/** Was die Panne das Alien kostet. */
export const pannenSatz = (spiel: Pannenart): string => t(`schuhkarton.jagd.panne.${STOERT[spiel]}`);
/** Was kaputt ist, sagt dasselbe Wort wie im Minispiel. */
export const waffenName = (art: WaffenArt): string => t(`schuhkarton.minispiel.panne.${art}`);
export const werkzeugName = (art: WerkzeugArt): string => t(`schuhkarton.jagd.werkzeug.${art}`);
/** „Zum blauen Ausgang“, „den blauen Ausgang“: Im Deutschen passt dieselbe Form. */
export const farbwort = (farbe: Ausgangfarbe): string => t(`schuhkarton.jagd.farbe.${(['blau', 'orange', 'pink', 'gruen', 'violett', 'tuerkis'] as const)[farbe]}`);
export const hinweisSatz = (h: Hinweis): string => (h.text === 'kaputt' && h.spiel) ? `${t(`schuhkarton.minispiel.panne.${h.spiel}`)} ${pannenSatz(h.spiel)}.` : tf(`schuhkarton.jagd.hinweis.${h.text}`, { n: h.n ?? 0, werkzeug: h.werkzeug ? werkzeugName(h.werkzeug) : '', waffe: h.waffe ? waffenName(h.waffe) : '', farbe: h.farbe === undefined ? '' : farbwort(h.farbe) });
export const uhrzeit = (sekunden: number): string => `${Math.floor(sekunden / 60)}:${String(sekunden % 60).padStart(2, '0')}`;
export const lebenSatz = (n: number): string => tn('schuhkarton.jagd.leben', n);

const richtungSatz = (grad: number): string => t(`schuhkarton.jagd.richtung.${(['vorn', 'rechts', 'hinten', 'links'] as const)[Math.round(grad / 90) % 4]!}`);
export const zielSatz = ({ art, grad, weit, hinauf, schwimmt }: Ziel): string => `${t(`schuhkarton.jagd.ziel.${art}`)}: ${richtungSatz(grad)}, ${tf('schuhkarton.jagd.meter', { n: weit })}${hinauf ? `, ${t(schwimmt ? 'schuhkarton.jagd.ziel.schwimmen' : 'schuhkarton.jagd.ziel.oben')}` : ''}`;
export const andererSatz = ({ lage }: Andere, name: string): string => tf(`schuhkarton.jagd.andere.${lage}`, { name });
