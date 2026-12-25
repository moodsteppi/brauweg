/**
 * Probe des Pinguin-Kartrennens: `/probe/kart` (Robin, 06.12.2026: „wenn du
 * das kochst wär genial").
 *
 * Allein ohne Netz: Burghof-Ring gegen drei Bots. Bühne, Anzeige und
 * Steuerung kommen aus `Rennbild.tsx` (dasselbe wie online); hier stehen nur
 * die Wahlphase (Baukasten, seit 09.12.2026 statt Startblatt und Kameraflug)
 * und das Ergebnis.
 *
 * Seit dem 09.12.2026 auch „Allein gegen Bots“ mit Streckenwahl und Pokalen
 * (`plan`): Ein Pokal fährt seine Strecken nacheinander gegen dieselben Bots,
 * nach jedem Rennen die Zwischenwertung, am Ende Sterne (`pokal.ts`).
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { api } from '../../api';
import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { figurVonSkin } from '../../spind/skin';
import { klangWecken } from './klang';
import { wahlLaden } from './baukasten';
import { botWahlMerken, gemerkteBotWahl } from './botwahl';
import { Cupwertung } from './Cupwertung';
import { cupName, streckenName } from './namen';
import { type Pokal, POKAL_PUNKTE, pokalEintragen, pokalFolge } from './pokal';
import { botStaerkeSetzen, type BotWahl, figurenVerteilen, neuesRennen, plaetze, type Rennen, teileSetzen } from './rennen';
import { Ergebnisliste, type Lenkart, lenkartLaden, querFesthalten, Rennbild, zeilenAusRennen } from './Rennbild';
import { Wahlphase } from './Wahlphase';
import { baueStrecke, type Strecke } from './strecke';
import type { KartCup } from './sicht';
import { BURGHOF_RING, STRECKEN } from './strecken';
import stil from './kart.module.css';

type Phase = 'start' | 'rennen' | 'ziel';

/** `?auto`: Das eigene Kart fährt wie ein Bot und das Rennen startet sofort — zum Ansehen und Prüfen ohne Hände. */
const AUTO = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('auto');
// `?strecke=wolkeninsel` wählt eine andere Strecke aus `STRECKEN` (Probe der Wolkeninsel, 06.12.2026).
const STRECKE_PROBE = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('strecke') : null;
const PROBE_FOLGE = [STRECKE_PROBE && STRECKEN[STRECKE_PROBE] ? STRECKE_PROBE : 'burghof'];
/** `?skin=tom` zum Ansehen eines Skins ohne Anmeldung; sonst der getragene Skin aus `me`. */
const SKIN_PROBE = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('skin') : null;

/** Was allein gefahren wird: eine Strecke oder ein Pokal (mehrere nacheinander, mit Wertung). */
export interface AlleinPlan {
  strecken: readonly string[];
  pokal?: Pokal;
}

// Die Strecken aus der Folge, nicht aus dem Pokal: Beim Zufallscup sind sie erst beim Start gezogen (pokal.ts).
const leererCup = (p: Pokal, strecken: readonly string[], n: number): KartCup => ({ name: p.name, strecken, nr: 0, punkte: Array.from({ length: n }, () => 0), rennen: [], zuletzt: Array.from({ length: n }, () => 0) });

export function ProbeKart({ onZurueck, plan }: { onZurueck?: () => void; plan?: AlleinPlan } = {}): React.JSX.Element {
  const folge = plan?.strecken.length ? plan.strecken : PROBE_FOLGE;
  const pokal = plan?.pokal ?? null;
  /** Das wievielte Rennen der Folge gerade dran ist. */
  const [nr, setNr] = useState(0);
  const strecke = useMemo<Strecke>(() => baueStrecke(STRECKEN[folge[nr] ?? ''] ?? BURGHOF_RING), [folge, nr]);
  const [cup, setCup] = useState<KartCup | null>(null);
  /** Die Bot-Stärke, mit der der Pokal begann: Sie zählt für die Krone, und mittendrin lässt sie sich nicht ändern. */
  const pokalStufe = useRef<BotWahl>('gemischt');
  const [endstand, setEndstand] = useState<{ folge: number[]; ergebnis: ReturnType<typeof pokalEintragen> } | null>(null);
  const [phase, setPhase] = useState<Phase>(AUTO ? 'rennen' : 'start');
  const [lenkart, setLenkart] = useState<Lenkart>(lenkartLaden);
  const [lauf, setLauf] = useState(0);
  const [skin, setSkin] = useState(() => figurVonSkin(SKIN_PROBE ? `skin-${SKIN_PROBE}` : null));
  const [name, setName] = useState(() => t('tisch.online.du'));
  /** Für welchen Lauf die Bühne steht; vorher bleibt „Bereit!“ ein Ladebalken. */
  const [geladenLauf, setGeladenLauf] = useState(-1);
  const [botWahl, setBotWahl] = useState(gemerkteBotWahl);
  const rennen = useRef<Rennen>(neuesRennen(strecke, name, '#3d9a4a', AUTO, skin, wahlLaden(), gemerkteBotWahl()));
  // Der eigene Skin fährt. Ohne Anmeldung (Probe) bleibt es beim Start-Pinguin.
  useEffect(() => {
    if (SKIN_PROBE) return;
    let weg = false;
    api
      .me()
      .then((me) => {
        if (weg) return;
        setSkin(figurVonSkin(me.avatar.skin));
        if (me.displayName) setName(me.displayName);
      })
      .catch(() => undefined);
    return () => {
      weg = true;
    };
  }, []);
  // Kommt der Skin erst nach dem Aufbau (Netz), trägt ihn das wartende Rennen sofort.
  useEffect(() => {
    if (rennen.current.zeit < 0) figurenVerteilen(rennen.current, skin);
  }, [skin]);
  // Nur in der Entwicklung: das Rennen zum Nachsehen im Browser (Lage, Höhe, Rettungen).
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { kartRennen?: () => Rennen }).kartRennen = () => rennen.current;
  }, []);

  // „Bereit!“ in der Wahlphase: Die Bühne steht schon, nur die Teile kommen noch ins wartende Kart — ein neues
  // Rennen hieße eine neue Bühne, und die lüde alles noch einmal.
  const starten = (teile: Parameters<typeof teileSetzen>[2]): void => {
    querFesthalten();
    // Der Ton braucht diese Geste: Ohne sie bleibt der AudioContext auf iOS stumm.
    klangWecken();
    rennen.current.fahrer[rennen.current.ich]!.name = name;
    teileSetzen(rennen.current, rennen.current.ich, teile);
    if (pokal && nr === 0) {
      pokalStufe.current = botWahl;
      setCup(leererCup(pokal, folge, rennen.current.fahrer.length));
      setEndstand(null);
    }
    setPhase('rennen');
  };
  // Ein neues Rennen auf der Strecke `n` der Folge, neue Bühne, und wieder die Wahlphase davor — dort lädt sie.
  const neuAufbauen = (n: number): void => {
    const s = n === nr ? strecke : baueStrecke(STRECKEN[folge[n] ?? ''] ?? BURGHOF_RING);
    rennen.current = neuesRennen(s, name, '#3d9a4a', AUTO, skin, wahlLaden(), pokal && n > 0 ? pokalStufe.current : gemerkteBotWahl());
    setNr(n);
    setLauf((x) => x + 1);
    setPhase('start');
  };
  // „Nochmal“: dasselbe Rennen bzw. der Pokal von vorn.
  const nochmal = (): void => {
    setCup(null);
    setEndstand(null);
    neuAufbauen(0);
  };
  // Im Ziel: im Pokal die Punkte dieses Rennens dazu. Wer noch fährt, zählt mit dem Platz, den er gerade hat.
  const cupJetzt = cup;
  const imZiel = (): void => {
    setPhase((p) => (p === 'rennen' ? 'ziel' : p));
    if (!pokal) return;
    // Mit `?auto` gibt es kein „Bereit!“, das den Pokal anlegt — dann hier.
    const cup = cupJetzt ?? leererCup(pokal, folge, rennen.current.fahrer.length);
    if (cup.rennen.length > nr) return;
    const pl = plaetze(rennen.current);
    const zuletzt = rennen.current.fahrer.map((_, i) => POKAL_PUNKTE[(pl[i] ?? 8) - 1] ?? 0);
    const neu: KartCup = { ...cup, nr, punkte: cup.punkte.map((x, i) => x + (zuletzt[i] ?? 0)), rennen: [...cup.rennen, rennen.current.fahrer.map((_, i) => pl[i] ?? 8)], zuletzt };
    setCup(neu);
    if (nr === folge.length - 1) {
      const f = pokalFolge(neu.punkte, neu.rennen[neu.rennen.length - 1]!);
      setEndstand({ folge: f, ergebnis: pokalEintragen(pokal.name, f.indexOf(rennen.current.ich) + 1, pokalStufe.current) });
    }
  };

  const r = rennen.current;
  const platz = plaetze(r)[r.ich] ?? r.fahrer.length;
  const letztes = nr === folge.length - 1;
  const oben = pokal
    ? tf('kart.kopf.cup', { cup: cupName(pokal.name), n: nr + 1, von: folge.length })
    : tf(onZurueck ? 'kart.kopf.allein' : 'kart.kopf.probe', { n: strecke.plan.runden });

  return (
    <Rennbild rennen={rennen} lauf={lauf} laeuft={phase === 'rennen'} zeigen={phase !== 'start'} lenkart={lenkart} auto={AUTO} onZiel={imZiel} onGeladen={() => setGeladenLauf(lauf)}>
      {phase === 'start' && (
        <Wahlphase
          strecke={streckenName(strecke.plan)}
          ober={oben}
          kennung={strecke.plan.kennung}
          skin={skin}
          farbe="#3d9a4a"
          geladen={geladenLauf === lauf}
          lenkart={lenkart}
          onLenkart={setLenkart}
          onBereit={starten}
          {...(pokal && nr > 0 ? {} : { bots: botWahl })}
          onBots={(b) => {
            // Bot-Stärke (Robin, 09.12.2026): in Bot-Runden wählbar, Vorgabe je ein leichter, mittlerer, schwerer.
            botWahlMerken(b);
            setBotWahl(b);
            botStaerkeSetzen(rennen.current, b);
          }}
          {...(onZurueck ? { onZurueck } : {})}
        />
      )}

      {phase === 'ziel' && pokal && cup && (
        <div className={`${stil.blatt} ${stil.cupblatt}`}>
          <p className={stil.oben}>
            {cupName(pokal.name)} · {endstand ? t('kart.endwertung') : tf('kart.nachRennen', { n: nr + 1, von: folge.length })}
          </p>
          {endstand ? (
            <h1>{endstand.folge[0] === r.ich ? tf('kart.cupGewonnen', { cup: cupName(pokal.name) }) : tf('tisch.ende.platz', { platz: endstand.folge.indexOf(r.ich) + 1 })}</h1>
          ) : (
            <h1>{platz === 1 ? t('kart.gewonnen') : tf('tisch.ende.platz', { platz })}</h1>
          )}
          {endstand && <Sterne ergebnis={endstand.ergebnis} />}
          <Cupwertung cup={cup} fahrer={r.fahrer} ich={r.ich} weg={[]} {...(endstand ? { folge: endstand.folge } : {})} />
          {!letztes ? (
            <>
              <button type="button" className={stil.los} onClick={() => neuAufbauen(nr + 1)}>
                {tf('kart.pokal.weiter', { strecke: streckenName(STRECKEN[folge[nr + 1] ?? ''] ?? BURGHOF_RING) })}
              </button>
              {onZurueck && (
                <button type="button" className={stil.zurueck} onClick={onZurueck}>
                  {t('kart.pokal.verlassen')}
                </button>
              )}
            </>
          ) : (
            <>
              <button type="button" className={stil.los} onClick={nochmal}>
                {t('kart.pokal.nochmal')}
              </button>
              {onZurueck && (
                <button type="button" className={stil.zurueck} onClick={onZurueck}>
                  {t('tisch.zurueck')}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {phase === 'ziel' && !pokal && (
        <div className={stil.blatt}>
          <p className={stil.oben}>{t('kart.ziel')}</p>
          <h1>{platz === 1 ? t('kart.gewonnen') : tf('tisch.ende.platz', { platz })}</h1>
          <Ergebnisliste zeilen={zeilenAusRennen(r)} />
          <button type="button" className={stil.los} onClick={nochmal}>
            {t('kart.nochmal')}
          </button>
          {onZurueck && (
            <button type="button" className={stil.zurueck} onClick={onZurueck}>
              {t('tisch.zurueck')}
            </button>
          )}
        </div>
      )}
    </Rennbild>
  );
}

/** Die Sterne am Ende eines Pokals: drei Plätze, die gewonnenen leuchten nacheinander auf. */
function Sterne({ ergebnis }: { ergebnis: ReturnType<typeof pokalEintragen> }): React.JSX.Element {
  return (
    <div className={stil.pokalsterne}>
      <div aria-label={tf('kart.sterne', { n: ergebnis.sterne })}>
        {[1, 2, 3].map((n) => (
          <i key={n} data-an={n <= ergebnis.sterne ? '' : undefined} style={{ '--i': n } as React.CSSProperties} />
        ))}
      </div>
      {ergebnis.krone && <p>{t('kart.pokal.krone')}</p>}
      {!ergebnis.krone && ergebnis.mehr && <p>{t('kart.pokal.rekord')}</p>}
      {ergebnis.frei && <p data-frei="">{tf('kart.pokal.frei', { cup: cupName(ergebnis.frei.name) })}</p>}
    </div>
  );
}

export default ProbeKart;
