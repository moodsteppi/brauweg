import { useState } from 'react';

import { gruppeApi, type GruppenSicht } from '../api';
import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { nurNeueSpielarten } from '../minispiele/golf/neu/filter';
import { spielartName } from '../spielarten/SpielartKarten';
import { useSpielarten } from '../spielarten/useSpielarten';
import { modusBild, Unterblatt } from './StartGruppe';

/**
 * Das kleine Blatt im Spiele-Reiter, wenn man in einer Gruppe steht (Robin,
 * 29.11.2026: „mit Freunden spielen löst der Homescreen — dann kann man da
 * bis auf so eine kleine Einstellung immer direkt rein“).
 *
 * Allein führt ein Tipp aufs Spiel wie bisher direkt in den Spieleinstieg;
 * dieses Blatt kommt nur in der Gruppe: Spielart wählen, „Mit Gruppe
 * spielen“ — und alle sitzen am selben Tisch. Wer nicht führt, sieht, wer
 * startet, und kann trotzdem allein in den Einstieg.
 */
export function SpielBlatt({
  gameId,
  name,
  gruppe,
  onEinstieg,
  onResume,
  onSuche,
  onZu,
}: {
  gameId: string;
  name: string;
  gruppe: GruppenSicht;
  /** Der bisherige Spieleinstieg (Quick-Play, Bots, Freunde). */
  onEinstieg: () => void;
  onResume?: (gameId: string, tableId: string) => void;
  /** Die Suche läuft — die Startseite zeigt sie (und geht von dort an den Tisch). */
  onSuche?: () => void;
  onZu: () => void;
}): React.JSX.Element {
  // Golf zeigt nur die neuen Kurse (Robin, 06.12.2026: die alten Maps brauchen wir in der Auswahl nicht mehr).
  const alleArten = useSpielarten(gameId);
  const arten = gameId === 'golf' ? nurNeueSpielarten(alleArten) : alleArten;
  const [startet, setStartet] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const ichFuehre = gruppe.fuehrt === gruppe.ich;
  const n = gruppe.mitglieder.length;
  const fuehrer = gruppe.mitglieder.find((m) => m.id === gruppe.fuehrt)?.name ?? '';

  const los = async (): Promise<void> => {
    setStartet(true);
    setFehler(null);
    try {
      const art = arten.gewaehlt;
      // Online zuerst: Die Gruppe sucht gemeinsam, die Startseite zeigt die Suche und geht hin, wenn der Tisch steht.
      const sicht = await gruppeApi.start(gameId, art?.id ?? null, art?.config, 'online');
      if (sicht.tisch && !sicht.suche && sicht.tisch.teilnehmer.includes(sicht.ich)) onResume?.(sicht.tisch.gameId, sicht.tisch.id);
      onZu();
      // Suche, Countdown oder „wartet auf die anderen“: Das alles zeigt die Lobby.
      if (sicht.suche || sicht.countdownRest != null || !sicht.tisch) onSuche?.();
    } catch (e) {
      const code = (e as { code?: string }).code;
      setFehler(code === 'gruppeZuGross' ? tf('sg.blatt.zuWenigPlaetze', { spiel: name, n }) : t('sg.blatt.tischFehler'));
    } finally {
      setStartet(false);
    }
  };

  return (
    <Unterblatt titel={name} unter={ichFuehre ? tf('sg.wahl.gruppe', { n }) : tf('sg.blatt.fuehrt', { name: fuehrer })} onZu={onZu}>
      <span className="sg-spielblatt-bild" style={{ backgroundImage: `url(${modusBild(gameId)})` }} />
      {arten.spielarten && arten.spielarten.length > 1 && (
        <div className="sg-chips sg-spielblatt-arten" role="radiogroup" aria-label={t('sg.spielart')}>
          {arten.spielarten.map((a) => (
            <button
              key={a.id}
              type="button"
              role="radio"
              aria-checked={arten.gewaehlt?.id === a.id}
              data-an={arten.gewaehlt?.id === a.id || undefined}
              onClick={() => arten.waehle(a.id)}
            >
              {spielartName(gameId, a.id)}
            </button>
          ))}
        </div>
      )}
      {fehler && <p className="sg-leise sg-hinweis">{fehler}</p>}
      <div className="sg-spielblatt-knoepfe">
        {ichFuehre ? (
          <button type="button" className="sg-spielen" data-fuehrt="" onClick={() => void los()} disabled={startet}>
            <img src="/hub/start-einstiege/play.webp" alt="" />
            <span>
              <strong>{t('sg.blatt.mitGruppe')}</strong>
              <small>{tf('sg.blatt.mitGruppeText', { n })}</small>
            </span>
          </button>
        ) : (
          <>
            <p className="sg-leise sg-hinweis">{tf('sg.blatt.nurFuehrer', { name: fuehrer })}</p>
            <button
              type="button"
              className="sg-gold sg-breit"
              disabled={startet}
              onClick={() => {
                const art = arten.gewaehlt;
                void gruppeApi
                  .vorschlag({ spiel: gameId, art: art?.id ?? null, config: art?.config, auffuellen: 'online' })
                  .then(() => { onZu(); onSuche?.(); })
                  .catch(() => setFehler(t('sg.blatt.tischFehler')));
              }}
            >
              {t('sg.wahl.vorschlagen')}
            </button>
          </>
        )}
        <button type="button" className="sg-holz sg-breit" onClick={onEinstieg}>
          {t('sg.blatt.allein')}
        </button>
      </div>
    </Unterblatt>
  );
}
