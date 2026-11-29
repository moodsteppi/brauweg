/**
 * Brosiedler-Oberfläche: die Meilensteine.
 *
 * Eine Endlos-Siedlung hat kein Ende, aber sie braucht eine Richtung (Plan,
 * Abschnitt 1). Oben steht deshalb groß das nächste offene Ziel, darunter
 * alle in der Reihenfolge des Katalogs — erreichte mit Haken und Spielzeit.
 */

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import type { Sicht } from '../kern';
import { Balken, Blatt } from './Blatt';
import { dauer } from './format';
import { zielName } from './texte';
import stil from './oberflaeche.module.css';

export function ZieleTafel({ sicht, onSchliessen }: { sicht: Sicht; onSchliessen: () => void }): React.JSX.Element {
  // Eroberung und Piraten gibt es ohne Kampf nicht — ein Ziel, das nie erreichbar ist, wäre ein Vorwurf.
  const ziele = sicht.ziele.filter((z) => sicht.kampf || (z.id !== 'erste_eroberung' && z.id !== 'piraten_versenkt'));
  const erreicht = ziele.filter((z) => z.erreicht !== null).length;
  const naechstes = ziele.find((z) => z.erreicht === null);
  return (
    <Blatt titel={t('brosiedler.ziele.titel')} unterzeile={tf('brosiedler.ziele.stand', { n: erreicht, m: ziele.length })} bild={<span className={stil.symbol} style={{ '--bs-symbol': '44px' } as React.CSSProperties}>🏆</span>} onSchliessen={onSchliessen}>
      <Balken wert={ziele.length ? erreicht / ziele.length : 0} art="gruen" />
      {naechstes && (
        <div className={stil.naechstesZiel}>
          <small>{t('brosiedler.ziele.naechstes')}</small>
          <b>{zielName(naechstes.id)}</b>
        </div>
      )}
      <ol className={stil.zielliste}>
        {ziele.map((z) => (
          <li key={z.id} data-erreicht={z.erreicht !== null || undefined}>
            <span className={stil.zielHaken} aria-hidden="true">
              {z.erreicht !== null ? '✓' : ''}
            </span>
            <span>{zielName(z.id)}</span>
            {z.erreicht !== null && <small>{dauer(z.erreicht)}</small>}
          </li>
        ))}
      </ol>
    </Blatt>
  );
}
