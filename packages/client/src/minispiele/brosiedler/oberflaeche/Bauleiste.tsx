/**
 * Brosiedler-Oberfläche: die Bauleiste unten (Plan, Abschnitt 6).
 *
 * Unten eine Reihe Reiter (Wohnen, Rohstoffe, Werkstätten, Öffentlich,
 * Hafen & Wehr, Straße, Abriss), darüber — wenn ein Reiter offen ist — die
 * Gebäude als Karten zum Wischen. Jede Karte sagt, was es kostet, und färbt
 * rot, was gerade fehlt; gesperrte Gebäude stehen mit „ab Bürger“ grau
 * dabei, damit man weiß, worauf man hinarbeitet.
 *
 * Ob gebaut werden DARF, entscheidet der Kern (`freigeschaltet` in der
 * Sicht, `pruefeBauen` am Geist). Die Leiste vergleicht nur die Kosten mit
 * Kasse und Lager, um das Rot zu zeigen — das ist Anzeige, keine Regel:
 * Baut man trotzdem, antwortet der Kern mit seinem Grund.
 */

import { useEffect, useRef, useState } from 'react';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { BAUSTOFFE, GEBAEUDE, GEBAEUDE_IDS, STUFEN, WERTE, type GebaeudeId, type Gruppe, type Kosten, type Lager, type Sicht } from '../kern';
import { bilanz, taler } from './format';
import { AktionSymbol, GebaeudeSymbol, Muenze, WarenSymbol } from './symbole';
import { gebaeudeName, stufeName } from './texte';
import stil from './oberflaeche.module.css';

/**
 * `aufforsten` kommt nicht aus der Leiste, sondern vom Knopf in der Tafel
 * eines Försters, `schiffsziel` aus der Schiffstafel (Kriegsschiff: Ziel auf
 * der Karte antippen).
 */
export type Werkzeug =
  | { art: 'ansehen' }
  | { art: 'bauen'; gebaeude: GebaeudeId }
  | { art: 'strasse' }
  | { art: 'abriss' }
  | { art: 'aufforsten'; foerster: number }
  | { art: 'schiffsziel'; schiff: number; modus: 'fahren' | 'angriff' };

export type Reiter = Gruppe | 'strasse' | 'abriss';
/** Die Reihenfolge der Reiter; jeder Reiter hat sein gemaltes Symbol `aktion-<id>.webp` (symbole.tsx). */
const REITER: Reiter[] = ['wohnen', 'rohstoff', 'werkstatt', 'oeffentlich', 'hafen', 'strasse', 'abriss'];

/** Was an Kosten fehlt: Taler und je Baustoff true, wenn es nicht reicht. */
export function fehlendeKosten(kosten: Kosten, kasse: number, lager: Lager | null): { taler: boolean; stoffe: Partial<Record<(typeof BAUSTOFFE)[number], boolean>> } {
  const stoffe: Partial<Record<(typeof BAUSTOFFE)[number], boolean>> = {};
  for (const b of BAUSTOFFE) {
    const n = kosten[b] ?? 0;
    if (n > 0) stoffe[b] = !lager || lager[b] + 1e-9 < n;
  }
  return { taler: kasse < kosten.taler, stoffe };
}

interface Props {
  sicht: Sicht;
  /** Lager der Insel, auf der gerade gebaut wird (Heimat oder die angesehene). */
  lager: Lager | null;
  werkzeug: Werkzeug;
  onWerkzeug: (w: Werkzeug) => void;
  /** Meldet, ob die Karten offen sind — dann weicht der Einstiegshinweis, der sonst darüber läge. */
  onOffen?: (offen: boolean) => void;
  /** Worauf der Einstiegshinweis zeigt: Dieser Reiter und diese Karte leuchten. */
  hervor?: { reiter: Reiter; gebaeude?: GebaeudeId } | null;
  /** „Zeig mir“ aus der Aufgabe: Diesen Reiter aufklappen. `nr` zählt hoch, damit derselbe Wunsch zweimal wirkt. */
  oeffnen?: { reiter: Gruppe; nr: number } | null;
}

export function Bauleiste({ sicht, lager, werkzeug, onWerkzeug, onOffen, hervor, oeffnen }: Props): React.JSX.Element {
  const [offen, setOffen] = useState<Reiter | null>(null);
  const oeffnenNr = oeffnen?.nr ?? 0;
  useEffect(() => {
    if (oeffnen) setOffen(oeffnen.reiter);
    // Am Zähler, nicht am Objekt (CLAUDE.md): Jeder Tipp auf „Zeig mir“ öffnet einmal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oeffnenNr]);
  const istOffen = offen !== null;
  useEffect(() => onOffen?.(istOffen), [istOffen, onOffen]);
  // Die Karte, auf die der Hinweis zeigt, in Sicht rollen: Der Marktplatz stand am Handy halb außerhalb.
  const karten = useRef<HTMLDivElement>(null);
  const hervorKarte = hervor?.gebaeude;
  useEffect(() => {
    if (!offen || !hervorKarte) return;
    const el = karten.current?.querySelector<HTMLElement>('[data-hervor]');
    el?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [offen, hervorKarte]);
  const frei = new Set(sicht.eigen.freigeschaltet);
  const hoechste = STUFEN.indexOf(sicht.eigen.hoechsteStufe);

  const waehleReiter = (r: Reiter) => {
    if (r === 'strasse' || r === 'abriss') {
      setOffen(null);
      onWerkzeug(werkzeug.art === r ? { art: 'ansehen' } : { art: r });
      return;
    }
    setOffen((o) => (o === r ? null : r));
  };

  const liste = offen
    ? GEBAEUDE_IDS.filter((id) => {
        const def = GEBAEUDE[id];
        if (def.gruppe !== offen) return false;
        // Kampfgebäude bei abgeschaltetem Kampf gar nicht erst zeigen: „nur mit Kampf“ ist
        // in diesem Spielstand ein Versprechen, das nie eingelöst wird.
        if (def.kampf && !sicht.kampf) return false;
        return true;
      })
    : [];

  return (
    <nav className={stil.bauleiste} aria-label={t('brosiedler.bau.setzen')}>
      {offen && (
        <div className={stil.baukarten} key={offen} ref={karten}>
          {liste.map((id) => {
            const def = GEBAEUDE[id];
            const ist = frei.has(id);
            const fehlt = fehlendeKosten(def.kosten, sicht.eigen.taler, lager);
            const gewaehlt = werkzeug.art === 'bauen' && werkzeug.gebaeude === id;
            const sperre = !def.baubar ? t('brosiedler.bau.nurAufstieg') : STUFEN.indexOf(def.stufe) > hoechste ? tf('brosiedler.bau.abStufe', { stufe: stufeName(def.stufe) }) : null;
            return (
              <button
                key={id}
                type="button"
                className={stil.baukarte}
                data-gesperrt={!ist || undefined}
                data-gewaehlt={gewaehlt || undefined}
                data-hervor={(ist && hervor?.gebaeude === id) || undefined}
                disabled={!ist}
                onClick={() => {
                  onWerkzeug(gewaehlt ? { art: 'ansehen' } : { art: 'bauen', gebaeude: id });
                  if (!gewaehlt) setOffen(null);
                }}
              >
                <GebaeudeSymbol art={id} groesse={44} />
                <strong>{gebaeudeName(id)}</strong>
                {sperre ? (
                  <span className={stil.sperre}>🔒 {sperre}</span>
                ) : (
                  <span className={stil.kosten}>
                    <span data-fehlt={fehlt.taler || undefined}>
                      <Muenze groesse={12} />
                      {taler(def.kosten.taler)}
                    </span>
                    {/* Fehlt ein Baustoff, steht „0/5“ statt „5“: Dann sieht man, wie viel noch fehlt. */}
                    {BAUSTOFFE.filter((b) => (def.kosten[b] ?? 0) > 0).map((b) => (
                      <span key={b} data-fehlt={fehlt.stoffe[b] || undefined}>
                        <WarenSymbol ware={b} groesse={13} nackt />
                        {fehlt.stoffe[b] ? `${Math.floor(lager?.[b] ?? 0)}/${def.kosten[b]}` : def.kosten[b]}
                      </span>
                    ))}
                  </span>
                )}
                {!sperre && def.unterhalt > 0 && <small className={stil.unterhalt}>{tf('brosiedler.bau.unterhalt', { wert: bilanz(-def.unterhalt) })}</small>}
              </button>
            );
          })}
        </div>
      )}
      <div className={stil.reiter} role="tablist">
        {REITER.map((r) => {
          const aktiv = offen === r || werkzeug.art === r || (werkzeug.art === 'bauen' && !offen && GEBAEUDE[werkzeug.gebaeude].gruppe === r);
          return (
            <button
              key={r}
              type="button"
              role="tab"
              aria-selected={aktiv}
              data-aktiv={aktiv || undefined}
              // Nur, solange keine andere Kategorie offen ist: Sonst leuchteten zwei Reiter zugleich.
              data-hervor={(!aktiv && !offen && werkzeug.art === 'ansehen' && hervor?.reiter === r) || undefined}
              onClick={() => waehleReiter(r)}
            >
              <AktionSymbol name={r} groesse={22} />
              <small>{t(`brosiedler.kat.${r}`)}</small>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/** Kosten einer Straße je Feld — aus dem Katalog, damit der Hinweis nie eine andere Zahl nennt als der Kern abbucht. */
export const STRASSENKOSTEN = WERTE.strasseKosten;
