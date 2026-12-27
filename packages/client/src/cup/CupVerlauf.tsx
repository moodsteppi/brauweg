import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { t, uhrzeit, zahl } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { Fehler, Leer } from '../screens/Zustand';
import { CupPokal } from './CupPokal';
import { cupDatum } from './datum';
import type { CupVerlaufEintrag } from './sicht';

/** So viele Zeilen stehen da, bevor jemand „Mehr anzeigen" tippt. */
const ERST = 5;

/**
 * „Dein Verlauf": alle eigenen Cup-Runden, neueste zuerst, nach Tagen (Tom,
 * 27.12.2026). Ob eine Runde zählt, entscheidet der Server (`zaehlt`) — hier
 * wird sie nur blasser und trägt den Satz dazu, damit es auch ohne Farbe
 * lesbar ist.
 */
export function CupVerlauf({ stand }: {
  /** Neues Objekt je geladenem Cup-Stand: Der Verlauf lädt mit, sonst fehlt oben die eben gespielte Runde. */
  stand: unknown;
}): React.JSX.Element {
  const [runden, setRunden] = useState<readonly CupVerlaufEintrag[] | null>(null);
  const [weiter, setWeiter] = useState<string | null>(null);
  const [offen, setOffen] = useState(ERST);
  const [fehler, setFehler] = useState(false);
  const [laedt, setLaedt] = useState(false);
  /** Nur die jüngste Anfrage darf schreiben: Eine späte alte Seite hinge sonst doppelt an der neuen Liste. */
  const lauf = useRef(0);

  const holen = useCallback((vor?: string) => {
    const nr = ++lauf.current;
    setFehler(false);
    setLaedt(true);
    void api
      .cupVerlauf(vor)
      .then((v) => {
        if (nr !== lauf.current) return;
        setRunden((alt) => (vor && alt ? [...alt, ...v.runden] : v.runden));
        setWeiter(v.weiter);
      })
      .catch(() => nr === lauf.current && setFehler(true))
      .finally(() => nr === lauf.current && setLaedt(false));
  }, []);

  useEffect(() => {
    setOffen(ERST);
    holen();
    return () => {
      lauf.current++;
    };
  }, [stand, holen]);

  const zeigt = (runden ?? []).slice(0, offen);
  const tage: { tag: string; runden: CupVerlaufEintrag[] }[] = [];
  for (const r of zeigt) {
    const letzter = tage[tage.length - 1];
    if (letzter?.tag === r.tag) letzter.runden.push(r);
    else tage.push({ tag: r.tag, runden: [r] });
  }
  const mehrDa = runden !== null && (runden.length > offen || weiter !== null);

  return (
    <section className="cup-abschnitt cup-verlauf">
      <h2 className="cup-h2">{t('cup.verlauf.titel')}</h2>
      {runden?.length === 0 && <Leer text={t('cup.verlauf.leer')} />}
      {tage.map((d) => (
        <div key={d.tag} className="cup-verlauf-tag">
          <h3>{cupDatum(d.tag)}</h3>
          <ul className="cup-liste">
            {d.runden.map((r) => (
              <li key={`${r.zeit}-${r.spiel}`} className={`cup-runde${r.zaehlt ? '' : ' is-ersetzt'}`}>
                <time dateTime={r.zeit}>{uhrzeit(new Date(r.zeit))}</time>
                <span className="cup-runde-text">
                  <strong>{t(`game.${r.spiel}`)}</strong>
                  <span>
                    {tf('cup.spiele.platz', { platz: r.platz, von: r.sitze })}
                    {r.boost > 1 && ` · ${tf('cup.verlauf.boost', { f: zahl(r.boost) })}`}
                  </span>
                  {!r.zaehlt && <em>{t('cup.verlauf.ersetzt')}</em>}
                </span>
                <span className="cup-zahl">
                  <CupPokal groesse={20} />
                  {zahl(r.pokale)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {fehler && <Fehler text={t('cup.verlauf.fehler')} knopf={t('cup.nochmal')} onKnopf={() => holen(runden ? (weiter ?? undefined) : undefined)} />}
      {mehrDa && !fehler && (
        <button
          type="button"
          className="cup-mehr"
          disabled={laedt}
          onClick={() => {
            const ziel = offen + 15;
            setOffen(ziel);
            if (weiter && runden.length < ziel) holen(weiter);
          }}
        >
          {t('cup.verlauf.mehr')}
        </button>
      )}
    </section>
  );
}
