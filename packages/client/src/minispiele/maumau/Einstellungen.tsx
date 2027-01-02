import { t } from '../../i18n';
import { Abschnitt, Chipwahl } from '../../startseite/Einstellungsteile';
import { tf } from '../../i18n/einsetzen';
import { MauRegelwerk } from './Regelwerk';
import type { MauMauRegeln } from './sicht';
import { type Auffuellen, mauTischgroesse, maxStartKarten } from './tischgroesse';

/**
 * Mau-Mau im Einstellungsblatt der Spielwahl (Tom, 05.12.2026): wie viele am
 * Tisch sitzen (der Rest sind Bots), Startkarten, Punktegrenze und das
 * Regelwerk zum Nachlesen. Seit dem 06.12.2026 mit den Bausteinen aus
 * startseite/Einstellungsteile.tsx (Chips statt Auswahllisten). Die Schalter der Hausregeln (Sieben, Acht, Bube …)
 * kommen wie bei jedem Spiel aus den Wahrheitswerten des Regelsatzes
 * („Spielregeln anpassen“ in StartGruppe.tsx).
 *
 * Welche Zahlen gültig sind, prüft der Server (`validateConfig`); hier stehen
 * nur die Auswahllisten. Mehr als 27 Karten auf allen Händen zusammen lehnt
 * er ab — darum bietet die Liste dann weniger Startkarten an. Wie groß der
 * Tisch wird, hängt daran, wer die freien Plätze füllt (tischgroesse.ts).
 */
export function MauEinstellungen({
  config,
  gruppe,
  sitze: gewaehlt,
  auffuellen,
  onConfig,
  onSitze,
}: {
  config: Record<string, unknown>;
  gruppe: number;
  /** Gewählte Plätze mit Bots; ohne Wahl nimmt der Server die Suchgröße vier. */
  sitze: number | undefined;
  auffuellen: Auffuellen;
  onConfig: (config: Record<string, unknown>) => void;
  onSitze: (sitze: number) => void;
}): React.JSX.Element {
  const regeln = config as unknown as MauMauRegeln;
  const sitze = mauTischgroesse(auffuellen, gruppe, gewaehlt);
  const maxKarten = maxStartKarten(sitze);
  const plaetze = [2, 3, 4, 5].filter((n) => n >= Math.max(2, gruppe));
  const bots = sitze - gruppe;
  // Dieselben Bausteine wie jede andere Einstellung im Regel-Blatt (Robin, 06.12.2026):
  // Abschnitt mit Zeichen, Zahlen als Chips statt Auswahllisten.
  return (
    <>
      {auffuellen === 'bots' && (
        <Abschnitt
          zeichen="👥"
          titel={t('maumau.einst.spieler')}
          rechts={bots === 0 ? t('maumau.einst.keinBot') : bots === 1 ? t('maumau.einst.bot') : tf('maumau.einst.bots', { n: bots })}
        >
          <Chipwahl
            label={t('maumau.einst.spieler')}
            wert={sitze}
            werte={plaetze.map((n) => ({ wert: n, name: String(n) }))}
            onWahl={onSitze}
          />
        </Abschnitt>
      )}
      <Abschnitt zeichen="🃏" titel={t('maumau.einst.startKarten')}>
        <Chipwahl
          label={t('maumau.einst.startKarten')}
          wert={Math.min(regeln.startKarten, maxKarten)}
          werte={Array.from({ length: maxKarten - 2 }, (_, i) => i + 3).map((n) => ({ wert: n, name: String(n) }))}
          onWahl={(n) => onConfig({ ...config, startKarten: n })}
        />
      </Abschnitt>
      <Abschnitt zeichen="🏁" titel={t('maumau.einst.bisPunkte')}>
        <Chipwahl
          label={t('maumau.einst.bisPunkte')}
          wert={regeln.bisPunkte}
          werte={[0, 50, 100, 150, 200].map((n) => ({
            wert: n,
            name: n === 0 ? t('maumau.einst.bisPunkteAus') : String(n),
          }))}
          onWahl={(n) => onConfig({ ...config, bisPunkte: n })}
        />
      </Abschnitt>
      <details className="mau-einst-regelwerk sg-einst-mehr">
        <summary>📖 {t('maumau.regelwerk')}</summary>
        <MauRegelwerk regeln={regeln} />
      </details>
    </>
  );
}
