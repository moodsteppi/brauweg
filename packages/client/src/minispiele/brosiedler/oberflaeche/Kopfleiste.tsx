/**
 * Brosiedler-Oberfläche: die Leiste oben (Plan, Abschnitt 6).
 *
 * Taler mit Bilanz je Minute, Bewohner je Stufe und die knappsten Waren —
 * die drei Fragen, die man sich alle paar Sekunden stellt: Reicht das Geld?
 * Wächst die Stadt? Was fehlt? Alles andere steht in den Tafeln.
 *
 * Die Bewohner zeigen nur Stufen, die schon erreicht sind: Eine Reihe
 * „0 Bürger · 0 Kaufleute · 0 Adel“ am Anfang wäre eine Liste von Mängeln.
 */

import { t } from '../../../i18n';
import { STUFEN, type Sicht, type Ware } from '../kern';
import { dauer, jeMinute, taler, menge } from './format';
import { Muenze, StufenSymbol, WarenSymbol } from './symbole';
import { stufeName, wareName } from './texte';
import stil from './oberflaeche.module.css';

interface Props {
  eigen: Sicht['eigen'];
  onLager: (ware?: Ware) => void;
  /** Ein Wert pro Sekunde reicht; die Leiste blinkt kurz, wenn Taler fehlen. */
  talerFehlen?: boolean;
}

/** Ab wie vielen Minuten Vorrat eine Ware nicht mehr knapp heißt. */
const KNAPP_AB = 30;

export function Kopfleiste({ eigen, onLager, talerFehlen }: Props): React.JSX.Element {
  const stufen = STUFEN.slice(0, STUFEN.indexOf(eigen.hoechsteStufe) + 1);
  const knapp = eigen.knappsteWaren.filter((k) => k.minuten < KNAPP_AB);
  return (
    <div className={stil.kopfleiste}>
      <div className={stil.plakette} data-fehlt={talerFehlen || undefined} title={t('brosiedler.kopf.taler')}>
        <Muenze groesse={20} />
        <span className={stil.talerZahl}>{taler(eigen.taler)}</span>
        <small className={stil.bilanz} data-ton={eigen.bilanz >= 0 ? 'gut' : 'schlecht'} title={t('brosiedler.kopf.bilanz')}>
          {jeMinute(eigen.bilanz)}
        </small>
      </div>

      <div className={stil.plakette} title={t('brosiedler.kopf.bewohner')}>
        {stufen.map((s) => (
          <span key={s} className={stil.stufenZahl} title={stufeName(s)}>
            <StufenSymbol stufe={s} groesse={17} />
            <b>{menge(eigen.bewohner[s])}</b>
          </span>
        ))}
      </div>

      <button type="button" className={stil.plakette} data-knopf onClick={() => onLager(knapp[0]?.ware)} aria-label={t('brosiedler.kopf.knapp')}>
        {eigen.bewohnerGesamt === 0 ? (
          // Leer statt „Alles versorgt“: Ohne Bewohner ist nichts versorgt, nur nichts verlangt.
          <span className={stil.leerZustand}>{t('brosiedler.kopf.leer')}</span>
        ) : knapp.length === 0 ? (
          <span className={stil.allesGut}>✓ {t('brosiedler.kopf.alles')}</span>
        ) : (
          knapp.map((k) => (
            <span key={k.ware} className={stil.knappeWare} data-ernst={k.minuten < 5 ? 'hoch' : k.minuten < 15 ? 'mittel' : undefined} title={wareName(k.ware)}>
              <WarenSymbol ware={k.ware} groesse={20} nackt />
              <small>{k.minuten < 1 ? '0' : dauer(k.minuten * 60)}</small>
            </span>
          ))
        )}
      </button>
    </div>
  );
}
