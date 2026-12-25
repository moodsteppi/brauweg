/**
 * „Allein gegen Bots“ (09.12.2026): erst die Wahl zwischen den Pokalen und einem Einzelrennen auf jeder Strecke,
 * dann fährt `ProbeKart` den Plan. Vorher gab es allein nur ein Rennen auf dem Burghof.
 *
 * Die Pokale sammeln Sterne (`pokal.ts`); der nächste ist erst mit einem Stern im vorigen frei. Einzelrennen sind
 * immer alle offen — gesperrt wird nur der Weg durch die Pokale, nicht der Inhalt.
 */

import { useEffect, useState } from 'react';

import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { cupName, streckenName } from './namen';
import { type AlleinPlan, ProbeKart } from './ProbeKart';
import { POKALE, pokaleAbgleichen, pokalFrei, pokalStand, sterneGesamt, vorigerPokal, zufallsStrecken } from './pokal';
import { STRECKEN } from './strecken';
import stil from './kart.module.css';

/** Einzelrennen in der Reihenfolge der Pokale, danach die Nachtfassung. */
const EINZEL = ['burghof', 'wolkeninsel', 'piratenbucht', 'bergwerk', 'sofie', 'weihnachtsmarkt', 'eisberg', 'goettingen', 'burgnacht'].filter((k) => STRECKEN[k]);

export function Allein({ onZurueck }: { onZurueck: () => void }): React.JSX.Element {
  const [plan, setPlan] = useState<AlleinPlan | null>(null);
  const [lauf, setLauf] = useState(0);
  // Beim Öffnen und nach jedem Pokal mit dem Konto abgleichen; bringt das Konto mehr mit, zeichnet das Menü neu.
  const [, neuZeichnen] = useState(0);
  useEffect(() => {
    if (plan) return;
    let weg = false;
    void pokaleAbgleichen().then((anders) => {
      if (anders && !weg) neuZeichnen((n) => n + 1);
    });
    return () => {
      weg = true;
    };
  }, [plan]);
  if (plan) return <ProbeKart key={lauf} plan={plan} onZurueck={() => setPlan(null)} />;
  const waehlen = (p: AlleinPlan): void => {
    setLauf((n) => n + 1);
    setPlan(p);
  };
  return (
    <div className={stil.seite} style={{ background: 'linear-gradient(rgba(10, 24, 40, 0.35), rgba(10, 24, 40, 0.55)), url(/hub/banner-kart.webp) center / cover, #4f9fe3' }}>
      <div className={stil.blatt}>
        <p className={stil.oben}>{tf('kart.allein.sterne', { n: sterneGesamt(), von: POKALE.length * 3 })}</p>
        <h1>{t('kart.allein.titel')}</h1>
        <div className={stil.pokalwahl}>
          {POKALE.map((p) => {
            const frei = pokalFrei(p.name);
            const st = pokalStand(p.name);
            return (
              <button key={p.name} type="button" disabled={!frei} data-krone={st.krone ? '' : undefined} onClick={() => waehlen({ strecken: p.zufall ? zufallsStrecken() : p.strecken, pokal: p })}>
                <b>{cupName(p.name)}</b>
                <small>
                  {p.zufall
                    ? t('kart.allein.zufall')
                    : frei
                      ? p.strecken.map((s) => streckenName(STRECKEN[s] ?? { kennung: s, name: s })).join(' · ')
                      : tf('kart.allein.gesperrt', { cup: cupName(vorigerPokal(p.name)?.name ?? p.name) })}
                </small>
                <span aria-label={tf('kart.sterne', { n: st.sterne })}>
                  {[1, 2, 3].map((n) => (
                    <i key={n} data-an={n <= st.sterne ? '' : undefined} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
        <p className={`${stil.klein} ${stil.alleinZwischen}`}>
          {t('kart.allein.einzel')}
        </p>
        <div className={`${stil.zeitwahl} ${stil.alleinEinzel}`}>
          {EINZEL.map((k) => (
            <button key={k} type="button" onClick={() => waehlen({ strecken: [k] })}>
              <b>{streckenName(STRECKEN[k]!)}</b>
            </button>
          ))}
        </div>
        <button type="button" className={stil.zurueck} onClick={onZurueck}>
          {t('tisch.zurueck')}
        </button>
      </div>
    </div>
  );
}

export default Allein;
