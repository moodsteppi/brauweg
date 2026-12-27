import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { t, uhrzeit, zahl } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { Fehler, Leer } from '../screens/Zustand';
import { CupPokal } from './CupPokal';
import { cupDatum } from './datum';
import type { CupStand, CupVerlauf as VerlaufSeite, CupVerlaufEintrag } from './sicht';

/** So viele Zeilen stehen da, bevor jemand „Mehr anzeigen" tippt. */
const ERST = 5;

/**
 * Bringt die frisch geladene erste Seite nichts Neues? Verglichen wird nur ihr
 * Stück der Liste, denn dahinter können schon ältere Seiten hängen.
 */
function unveraendert(alt: readonly CupVerlaufEintrag[] | null, neu: VerlaufSeite): boolean {
  if (!alt || (alt.length > neu.runden.length && neu.weiter === null)) return false;
  return JSON.stringify(alt.slice(0, neu.runden.length)) === JSON.stringify(neu.runden);
}

/**
 * „Dein Verlauf": alle eigenen Cup-Runden, neueste zuerst, nach Tagen (Tom,
 * 27.12.2026). Ob eine Runde zählt, entscheidet der Server (`zaehlt`) — hier
 * wird sie nur blasser und trägt den Satz dazu, damit es auch ohne Farbe
 * lesbar ist.
 */
export function CupVerlauf({ stand }: {
  /** Neues Objekt je geladenem Cup-Stand: Der Verlauf lädt mit, sonst fehlt oben die eben gespielte Runde. */
  stand: CupStand;
}): React.JSX.Element {
  const [runden, setRunden] = useState<readonly CupVerlaufEintrag[] | null>(null);
  const [weiter, setWeiter] = useState<string | null>(null);
  const [offen, setOffen] = useState(ERST);
  const [fehler, setFehler] = useState(false);
  const [laedt, setLaedt] = useState(false);
  /** Nur die jüngste Anfrage darf schreiben: Eine späte alte Seite hinge sonst doppelt an der neuen Liste. */
  const lauf = useRef(0);
  /** Welche Seite zuletzt angefragt wurde: „Erneut versuchen" holt genau die, nicht die nächste ältere. */
  const letzte = useRef<string | undefined>(undefined);
  /** Dasselbe wie `runden`, zum Vergleichen beim Neuladen. */
  const da = useRef<readonly CupVerlaufEintrag[] | null>(null);

  const holen = useCallback((vor?: string) => {
    const nr = ++lauf.current;
    letzte.current = vor;
    setFehler(false);
    setLaedt(true);
    void api
      .cupVerlauf(vor)
      .then((v) => {
        if (nr !== lauf.current) return;
        const alt = da.current;
        // Der Stand lädt auch beim Zurückkommen in die App: Ohne neue Runde bleibt der Verlauf aufgeklappt.
        if (!vor && unveraendert(alt, v)) return;
        if (!vor) setOffen(ERST);
        da.current = vor && alt ? [...alt, ...v.runden] : v.runden;
        setRunden(da.current);
        setWeiter(v.weiter);
      })
      .catch(() => nr === lauf.current && setFehler(true))
      .finally(() => nr === lauf.current && setLaedt(false));
  }, []);

  useEffect(() => {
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
      {runden?.length === 0 && <Leer text={t(stand.phase === 'laeuft' ? 'cup.verlauf.leer' : 'cup.vorbei')} />}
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
      {fehler && <Fehler text={t('cup.verlauf.fehler')} knopf={t('cup.nochmal')} onKnopf={() => holen(letzte.current)} />}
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
