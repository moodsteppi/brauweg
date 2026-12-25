/** Aus Werten werden Sätze. Alles mit zusammengesetztem Schlüssel steht hier, damit die Bauteile nur Wörter bekommen. */
import type { BauwerkArt, MenschId, TeilArt, Zeichen } from '@brauweg/schuhkarton-kern/jagd/typen';

import { aktiveSprache, t } from '../../../i18n';
import { tf, tn } from '../../../i18n/einsetzen';
import type { Hinweis } from './hinweis';
import type { Nachschub, Weiser } from './lage';
import type { Tat } from './tun';

export const teilName = (art: TeilArt): string => t(`schuhkarton.jagd.teil.${art}`);
/** Mitten im Satz: „Take board“, aber „Brett nehmen“; Hauptwörter bleiben nur im Deutschen groß. */
const teilImSatz = (art: TeilArt): string => (aktiveSprache() === 'de' ? teilName(art) : teilName(art).toLowerCase());
export const bauwerkName = (art: BauwerkArt): string => t(`schuhkarton.jagd.bauwerk.${art}`);
export const wirkungKurz = (art: BauwerkArt): string => t(`schuhkarton.jagd.wirkung.${art}`);
export const zeichenName = (z: Zeichen): string => t(`schuhkarton.jagd.zeichen.${z}`);
export function tatName({ art, teil, zahl = 1 }: Pick<Tat, 'art' | 'teil' | 'zahl'>): string {
  if (!teil) return t(`schuhkarton.jagd.tat.${art}`);
  return zahl > 1 ? tf('schuhkarton.jagd.tat.einlegenMehrere', { n: zahl }) : tf(`schuhkarton.jagd.tat.${art}`, { teil: teilImSatz(teil) });
}
export const hinweisSatz = (h: Hinweis): string => tf(`schuhkarton.jagd.hinweis.${h.text}`, { n: h.n ?? 0 });
export const uhrzeit = (sekunden: number): string => `${Math.floor(sekunden / 60)}:${String(sekunden % 60).padStart(2, '0')}`;

export function richtungSatz(w: Weiser): string {
  const seite = (['vorn', 'rechts', 'hinten', 'links'] as const)[Math.round(w.grad / 90) % 4]!;
  const wohin = t(`schuhkarton.jagd.richtung.${seite}`);
  return w.hoehe === 0 ? wohin : `${wohin}, ${w.hoehe > 0 ? t('schuhkarton.jagd.richtung.hoeher') : t('schuhkarton.jagd.richtung.tiefer')}`;
}
export const nachschubZeit = (n: Nachschub): string => (n.in === 0 ? t('schuhkarton.jagd.nachschub.jetzt') : tf('schuhkarton.jagd.nachschub.in', { n: n.in }));
export const nachschubSatz = (n: Nachschub): string => `${t(`schuhkarton.jagd.nachschub.${n.weg}`)} ${nachschubZeit(n)}, ${richtungSatz(n.weiser)}`;
export function baustelleSatz(art: BauwerkArt, fehlt: readonly { art: TeilArt; n: number }[]): string {
  return fehlt.length === 0
    ? tf('schuhkarton.jagd.baustelle.bereit', { bauwerk: bauwerkName(art) })
    : tf('schuhkarton.jagd.baustelle.fehlt', { bauwerk: bauwerkName(art), teile: fehlt.map((f) => `${f.n} × ${teilName(f.art)}`).join(', ') });
}
export const glasSatz = (insassen: readonly MenschId[], name: (id: MenschId) => string): string => tf('schuhkarton.jagd.imGlas', { namen: insassen.map(name).join(', ') });
export const lebenSatz = (n: number): string => tn('schuhkarton.jagd.leben', n);
