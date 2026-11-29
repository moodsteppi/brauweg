/**
 * Brosiedler-Oberfläche: das Lager einer Insel.
 *
 * Jede Insel hat ihr eigenes Lager (Plan, Abschnitt 2); oben stehen deshalb
 * die eigenen Inseln als Reiter. Die Waren sind nach dem geordnet, wofür man
 * sie braucht — erst, was die Bewohner verbrauchen, dann die Baustoffe, dann
 * der Rest —, und jede Zeile zeigt neben dem Vorrat, ob er gerade wächst
 * oder schrumpft. Das beantwortet die eigentliche Frage („reicht es?“)
 * schneller als die Zahl allein.
 */

import { useEffect, useRef, useState } from 'react';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { BAUSTOFFE, ENDWAREN, WAREN, type InselSicht, type Sicht, type Ware } from '../kern';
import { Abschnitt, Blatt } from './Blatt';
import { bilanz, menge } from './format';
import { WarenSymbol } from './symbole';
import { fruchtName, klimaName, wareName } from './texte';
import stil from './oberflaeche.module.css';

interface Props {
  sicht: Sicht;
  inselStart: number;
  /** Diese Ware hervorheben (aus der Kopfleiste: „was ist knapp?“). */
  ware?: Ware;
  onSchliessen: () => void;
}

const GRUPPEN: { titel: string; waren: readonly Ware[] }[] = [
  { titel: 'brosiedler.lager.endwaren', waren: ENDWAREN },
  { titel: 'brosiedler.lager.baustoffe', waren: BAUSTOFFE },
  { titel: 'brosiedler.lager.zwischen', waren: WAREN.filter((w) => !ENDWAREN.includes(w) && !(BAUSTOFFE as readonly Ware[]).includes(w)) },
];

export function LagerTafel({ sicht, inselStart, ware, onSchliessen }: Props): React.JSX.Element {
  const eigene = sicht.inseln.filter((i) => i.besitzer === sicht.ich && i.lager);
  const [inselId, setInselId] = useState(eigene.some((i) => i.id === inselStart) ? inselStart : (eigene[0]?.id ?? -1));
  const insel = eigene.find((i) => i.id === inselId) ?? eigene[0];
  const hervor = useRef<HTMLLIElement>(null);
  useEffect(() => {
    hervor.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [ware]);

  return (
    <Blatt titel={t('brosiedler.lager.titel')} unterzeile={insel ? tf('brosiedler.lager.platz', { n: menge(insel.lagerMax) }) : undefined} bild={<span className={stil.symbol} style={{ '--bs-symbol': '44px' } as React.CSSProperties}>📦</span>} onSchliessen={onSchliessen}>
      {!insel ? (
        <p className={stil.leise}>{t('brosiedler.lager.leer')}</p>
      ) : (
        <>
          {eigene.length > 1 && (
            <div className={stil.chips} role="tablist">
              {eigene.map((i) => (
                <button key={i.id} type="button" role="tab" aria-selected={i.id === insel.id} className={stil.chip} data-an={i.id === insel.id || undefined} onClick={() => setInselId(i.id)}>
                  {i.name}
                </button>
              ))}
            </div>
          )}
          <InselKopf insel={insel} />
          {GRUPPEN.map((gr) => (
            <Abschnitt key={gr.titel} titel={t(gr.titel)}>
              <ul className={stil.lagerliste}>
                {gr.waren.map((w) => {
                  const n = insel.lager![w];
                  const netto = (insel.produktion[w] ?? 0) - (insel.verbrauch[w] ?? 0);
                  const voll = insel.lagerMax > 0 ? n / insel.lagerMax : 0;
                  return (
                    <li key={w} ref={w === ware ? hervor : undefined} data-hervor={w === ware || undefined} data-leer={n < 1 || undefined}>
                      <WarenSymbol ware={w} groesse={30} />
                      <span className={stil.lagerName}>{wareName(w)}</span>
                      <span className={stil.lagerFuell} aria-hidden="true">
                        <span style={{ width: `${Math.min(1, voll) * 100}%` }} data-voll={voll >= 0.98 || undefined} />
                      </span>
                      <b>{menge(n)}</b>
                      <small data-ton={netto > 0.05 ? 'gut' : netto < -0.05 ? 'schlecht' : undefined}>{Math.abs(netto) < 0.05 ? '' : bilanz(netto)}</small>
                    </li>
                  );
                })}
              </ul>
            </Abschnitt>
          ))}
        </>
      )}
    </Blatt>
  );
}

function InselKopf({ insel }: { insel: InselSicht }): React.JSX.Element {
  return (
    <div className={stil.inselKopf}>
      <b>{insel.name}</b>
      <span>{tf('brosiedler.lager.klima', { klima: klimaName(insel.klima) })}</span>
      {insel.fruchtbarkeiten.length > 0 && (
        <span>
          {t('brosiedler.lager.fruchtbar')}: {insel.fruchtbarkeiten.map(fruchtName).join(', ')}
        </span>
      )}
    </div>
  );
}
