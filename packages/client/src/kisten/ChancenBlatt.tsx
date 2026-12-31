import type { KistenChancen } from '../api';
import { t } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { mitEdelsteinen } from '../laufzeit';
import { HbBlatt } from '../screens/HbBlatt';
import { kistenBild, kistenName, prozent } from './kisten';

import './chancen-blatt.css';

/**
 * „Was in den Kisten steckt" — die Chancen je Kiste, wie Apple (3.1.1) und
 * Google Play es für zufällige Inhalte vor dem Kauf verlangen. Zu Weihnachten
 * schon angezeigt, obwohl erst im Januar Geld fließt (Kisten-Rework, Shop).
 *
 * Die Zahlen kommen aus `chancenListe()` am Server — derselben Tabelle, aus
 * der gewürfelt wird. Eine eigene Fassung hier wäre die zweite Wahrheit, und
 * eine falsche Chancenangabe ist bei Lootboxen kein Schönheitsfehler.
 */
export function ChancenBlatt({ chancen, onClose }: { chancen: readonly KistenChancen[]; onClose: () => void }): React.JSX.Element {
  return (
    <HbBlatt titel={t('kisten.chancen.titel')} onClose={onClose}>
      <p className="hb-text cb-einleitung">{t('kisten.chancen.text')}</p>
      <div className="cb-liste">
        {chancen.map((c) => (
          <section key={c.art} className="cb-kiste">
            <header>
              <img src={kistenBild(c.art)} alt="" />
              <strong>{kistenName(c.art)}</strong>
            </header>
            <ul>{zeilenVon(c).map((z) => <li key={z}>{z}</li>)}</ul>
          </section>
        ))}
      </div>
    </HbBlatt>
  );
}

function zeilenVon(c: KistenChancen): string[] {
  const z: string[] = [tf('kisten.chancen.muenzen', { von: c.muenzen[0], bis: c.muenzen[1] })];
  if (c.teile.anzahl > 0 && c.teile.chance > 0) {
    z.push(c.teile.chance >= 1 ? tn('kisten.chancen.teile', c.teile.anzahl) : tf('kisten.chancen.teilChance', { p: prozent(c.teile.chance) }));
    if (c.teile.mindestEpisch > 0) z.push(tf('kisten.chancen.mindestEpisch', { n: c.teile.mindestEpisch }));
    z.push(tf('kisten.chancen.stufen', { s: prozent(c.stufen.selten), e: prozent(c.stufen.episch), l: prozent(c.stufen.legendaer) }));
  }
  if (c.joker > 0) z.push(tf('kisten.chancen.joker', { p: prozent(c.joker) }));
  if (c.boost > 0) z.push(tf('kisten.chancen.boost', { p: prozent(c.boost) }));
  if (c.emote > 0) z.push(tf('kisten.chancen.emote', { p: prozent(c.emote) }));
  if (c.tischware > 0) z.push(tf('kisten.chancen.tischware', { p: prozent(c.tischware) }));
  // Nicht in der App: Dort gibt es keine Edelsteine zu sehen, also auch keine Chance darauf.
  if (c.edelsteine && mitEdelsteinen()) z.push(tf('kisten.chancen.edelsteine', { p: prozent(c.edelsteine.chance), von: c.edelsteine.von, bis: c.edelsteine.bis }));
  if (c.skin > 0) z.push(tf('kisten.chancen.skin', { p: prozent(c.skin) }));
  if (c.aufschliessenMs > 0) z.push(tf('kisten.chancen.aufschliessen', { n: Math.round(c.aufschliessenMs / 3_600_000) }));
  return z;
}
