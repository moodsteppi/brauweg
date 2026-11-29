/**
 * Brosiedler-Oberfläche: die Leiste oben (Plan, Abschnitt 6).
 *
 * Taler mit Bilanz je Minute, Bewohner und eine Engpass-Anzeige — die drei
 * Fragen, die man sich alle paar Sekunden stellt: Reicht das Geld? Wächst die
 * Stadt? Was fehlt? Alles andere steht in den Tafeln.
 *
 * FESTE PLÄTZE (seit 29.11.2026): Vorher wuchs jede Plakette mit ihrem
 * Inhalt, und am Handy sprangen die Tafeln je nach Zahl der Stufen und
 * knappen Waren in eine zweite oder dritte Zeile (Prüfer: „Wechselnde Werte
 * zwingen die oberen Tafeln sichtbar in unterschiedliche Zeilen“). Jetzt hat
 * jede eine feste Breite, die Bilanz steht unter dem Talerbetrag, die
 * Bewohner zeigen die Summe mit dem Hut der höchsten Stufe, und alle
 * Engpässe teilen sich EINE antippbare Anzeige.
 */

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import type { Dienst, Sicht, Ware } from '../kern';
import { jeMinute, menge, taler } from './format';
import { GebaeudeSymbol, Muenze, StufenSymbol, WarenSymbol } from './symbole';
import { stufeName } from './texte';
import stil from './oberflaeche.module.css';

interface Props {
  eigen: Sicht['eigen'];
  /** Antippen der Engpass-Anzeige. */
  onEngpass: () => void;
  /** Ein Wert pro Sekunde reicht; die Leiste blinkt kurz, wenn Taler fehlen. */
  talerFehlen?: boolean;
}

/** Ab wie vielen Minuten Vorrat eine Ware nicht mehr knapp heißt. */
export const KNAPP_AB = 30;

/** Alles, was die Engpass-Anzeige zählt: der Engpass der Stadt und die bald knappen Waren daneben. */
export function engpaesse(eigen: Sicht['eigen']): { engpass: Sicht['eigen']['engpass']; knapp: Sicht['eigen']['knappsteWaren'] } {
  const e = eigen.engpass;
  const knapp = eigen.knappsteWaren.filter((k) => k.minuten < KNAPP_AB && !(e?.art === 'ware' && e.id === k.ware));
  return { engpass: e, knapp };
}

export function Kopfleiste({ eigen, onEngpass, talerFehlen }: Props): React.JSX.Element {
  const { engpass, knapp } = engpaesse(eigen);
  const zahl = (engpass ? 1 : 0) + knapp.length;
  return (
    <div className={stil.kopfleiste}>
      <div className={stil.plakette} data-platz="taler" data-fehlt={talerFehlen || undefined} title={t('brosiedler.kopf.taler')}>
        <Muenze groesse={22} />
        <span className={stil.talerStapel}>
          <span className={stil.talerZahl}>{taler(eigen.taler)}</span>
          <small className={stil.bilanz} data-ton={eigen.bilanz >= 0 ? 'gut' : 'schlecht'} title={t('brosiedler.kopf.bilanz')}>
            {jeMinute(eigen.bilanz)}
          </small>
        </span>
      </div>

      <div className={stil.plakette} data-platz="bewohner" title={tf('brosiedler.kopf.bewohnerZahl', { n: menge(eigen.bewohnerGesamt), stufe: stufeName(eigen.hoechsteStufe) })}>
        <StufenSymbol stufe={eigen.hoechsteStufe} groesse={20} />
        <b className={stil.bewohnerZahl}>{menge(eigen.bewohnerGesamt)}</b>
      </div>

      <button type="button" className={stil.plakette} data-platz="engpass" data-knopf data-ernst={engpass ? 'hoch' : knapp.length ? 'mittel' : undefined} onClick={onEngpass} aria-label={t('brosiedler.kopf.engpass')}>
        {eigen.bewohnerGesamt === 0 ? (
          <span className={stil.leerZustand}>–</span>
        ) : zahl === 0 ? (
          <span className={stil.allesGut}>✓</span>
        ) : (
          <>
            {engpass ? (
              engpass.art === 'ware' ? (
                <WarenSymbol ware={engpass.id as Ware} groesse={22} nackt />
              ) : (
                <GebaeudeSymbol art={engpass.id as Dienst} groesse={22} />
              )
            ) : (
              <WarenSymbol ware={knapp[0].ware} groesse={22} nackt />
            )}
            <span className={stil.engpassZahl}>{zahl}</span>
          </>
        )}
      </button>
    </div>
  );
}
