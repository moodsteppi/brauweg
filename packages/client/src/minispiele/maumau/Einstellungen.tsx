import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { MauRegelwerk } from './Regelwerk';
import type { MauMauRegeln } from './sicht';

/**
 * Mau-Mau im Einstellungsblatt der Spielwahl (Tom, 05.12.2026): wie viele am
 * Tisch sitzen (der Rest sind Bots), Startkarten, Punktegrenze und das
 * Regelwerk zum Nachlesen. Die Schalter der Hausregeln (Sieben, Acht, Bube …)
 * kommen wie bei jedem Spiel aus den Wahrheitswerten des Regelsatzes
 * („Spielregeln anpassen“ in StartGruppe.tsx).
 *
 * Welche Zahlen gültig sind, prüft der Server (`validateConfig`); hier stehen
 * nur die Auswahllisten. Mehr als 27 Karten auf allen Händen zusammen lehnt
 * er ab — darum bietet die Liste dann weniger Startkarten an.
 */
export function MauEinstellungen({
  config,
  gruppe,
  sitze,
  mitBots,
  onConfig,
  onSitze,
}: {
  config: Record<string, unknown>;
  gruppe: number;
  sitze: number;
  mitBots: boolean;
  onConfig: (config: Record<string, unknown>) => void;
  onSitze: (sitze: number) => void;
}): React.JSX.Element {
  const regeln = config as unknown as MauMauRegeln;
  const tisch = mitBots ? sitze : gruppe;
  const maxKarten = Math.min(7, Math.floor(27 / Math.max(2, tisch)));
  const plaetze = [2, 3, 4, 5].filter((n) => n >= Math.max(2, gruppe));
  return (
    <div className="mau-einst">
      {mitBots && (
        <label>
          {t('maumau.einst.spieler')}
          <select value={sitze} onChange={(e) => onSitze(Number(e.target.value))}>
            {plaetze.map((n) => {
              const bots = n - gruppe;
              const zusatz = bots === 0 ? t('maumau.einst.keinBot') : bots === 1 ? t('maumau.einst.bot') : tf('maumau.einst.bots', { n: bots });
              return (
                <option key={n} value={n}>
                  {n} · {zusatz}
                </option>
              );
            })}
          </select>
        </label>
      )}
      <label>
        {t('maumau.einst.startKarten')}
        <select
          value={Math.min(regeln.startKarten, maxKarten)}
          onChange={(e) => onConfig({ ...config, startKarten: Number(e.target.value) })}
        >
          {Array.from({ length: maxKarten - 2 }, (_, i) => i + 3).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t('maumau.einst.bisPunkte')}
        <select value={regeln.bisPunkte} onChange={(e) => onConfig({ ...config, bisPunkte: Number(e.target.value) })}>
          {[0, 50, 100, 150, 200].map((n) => (
            <option key={n} value={n}>
              {n === 0 ? t('maumau.einst.bisPunkteAus') : tf('maumau.einst.punkte', { n })}
            </option>
          ))}
        </select>
      </label>
      <details className="mau-einst-regelwerk">
        <summary>{t('maumau.regelwerk')}</summary>
        <MauRegelwerk regeln={regeln} />
      </details>
    </div>
  );
}
