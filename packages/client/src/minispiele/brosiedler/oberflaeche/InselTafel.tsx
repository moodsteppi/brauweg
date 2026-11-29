/**
 * Brosiedler-Oberfläche: Inseln ansehen — eine einzelne (Antippen von
 * fremdem oder freiem Land) und alle als Liste („Inseln“ am Rand).
 *
 * Beim Anspielen am 29.11.2026 hakte genau hier der Schritt zur zweiten
 * Insel: Das Spiel sagte, Hopfen und Trauben wüchsen „auf anderen Inseln“,
 * aber nirgends stand, auf welchen, und am Handy findet man eine Insel 80
 * Felder weiter nicht durch Wischen. Die Liste nennt jede Insel mit dem, was
 * dort wächst, und fliegt auf Wunsch hin; die einzelne Tafel bietet auf
 * freiem Land gleich das Kontor an.
 */

import { useEffect, useRef } from 'react';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { FRUCHTBARKEITEN, type Fruchtbarkeit, type InselSicht, type Sicht, type Ware } from '../kern';
import { Abschnitt, Blatt } from './Blatt';
import { menge } from './format';
import { AktionSymbol, GebaeudeSymbol, WarenSymbol } from './symbole';
import { fruchtName, klimaName } from './texte';
import stil from './oberflaeche.module.css';

/** Die Ware, die eine Fruchtbarkeit liefert (für das Symbol). */
const FRUCHTWARE: Record<Fruchtbarkeit, Ware> = { obst: 'obst', hopfen: 'hopfen', wein: 'trauben', gold: 'gold', erz: 'erz', lehm: 'lehm' };

function besitzerText(insel: InselSicht, sicht: Sicht): string {
  if (insel.besitzer < 0) return t('brosiedler.insel.frei');
  if (insel.besitzer === sicht.ich) return t('brosiedler.insel.eigen');
  return tf('brosiedler.tafel.fremd', { name: sicht.spieler[insel.besitzer]?.name ?? '?' });
}

function Fruechte({ insel }: { insel: InselSicht }): React.JSX.Element {
  if (!insel.fruchtbarkeiten.length) return <small className={stil.leise}>{t('brosiedler.insel.nichtsBesonderes')}</small>;
  return (
    <span className={stil.chips}>
      {FRUCHTBARKEITEN.filter((f) => insel.fruchtbarkeiten.includes(f)).map((f) => (
        <span key={f} className={stil.wareMini} title={fruchtName(f)}>
          <WarenSymbol ware={FRUCHTWARE[f]} groesse={18} nackt />
          {fruchtName(f)}
        </span>
      ))}
    </span>
  );
}

export function InselTafel({ insel, sicht, onKontor, onSchliessen }: { insel: InselSicht; sicht: Sicht; onKontor: () => void; onSchliessen: () => void }): React.JSX.Element {
  const bewohner = insel.bewohner.bauern + insel.bewohner.buerger + insel.bewohner.kaufleute + insel.bewohner.adel;
  const frei = insel.besitzer < 0;
  const fuss = frei ? (
    <button type="button" className={stil.hauptknopf} style={{ width: '100%' }} onClick={onKontor}>
      <AktionSymbol name="hafen" groesse={24} /> {t('brosiedler.insel.kontorBauen')}
    </button>
  ) : undefined;
  return (
    <Blatt titel={insel.name} unterzeile={besitzerText(insel, sicht)} bild={<AktionSymbol name="inseln" groesse={44} />} onSchliessen={onSchliessen} fuss={fuss} niedrig>
      <div className={stil.kennzahlen}>
        <span>
          <AktionSymbol name="fahren" groesse={16} /> {tf('brosiedler.lager.klima', { klima: klimaName(insel.klima) })}
        </span>
        <span>
          <GebaeudeSymbol art="weizenfeld" groesse={16} nackt /> {tf('brosiedler.insel.felder', { n: menge(insel.felder) })}
        </span>
        {bewohner > 0 && (
          <span>
            <AktionSymbol name="wohnen" groesse={16} /> {tf('brosiedler.insel.bewohner', { n: menge(bewohner) })}
          </span>
        )}
      </div>
      <Abschnitt titel={t('brosiedler.lager.fruchtbar')}>
        <Fruechte insel={insel} />
      </Abschnitt>
      {frei && <p className={stil.leise}>{t('brosiedler.insel.freiHinweis')}</p>}
    </Blatt>
  );
}

/**
 * `empfohlen` (seit 29.11.2026): Kommt man über die Aufgabe „zweite Insel“
 * hierher, steht die passende freie Insel markiert da und ist in Sicht
 * gerollt — mit dem, was dort wächst und daheim fehlt.
 */
export function InselListe({
  sicht,
  empfohlen,
  onZeige,
  onSchliessen,
}: {
  sicht: Sicht;
  empfohlen?: { insel: number; fehlt: Fruchtbarkeit[] } | null;
  onZeige: (insel: InselSicht) => void;
  onSchliessen: () => void;
}): React.JSX.Element {
  const heimat = sicht.inseln[sicht.eigen.heimat];
  // Eigene zuerst, dann freie, dann fremde — je nach Entfernung zur Heimat. Die empfohlene ganz nach oben unter die eigenen.
  const rang = (i: InselSicht) => (i.besitzer === sicht.ich ? 0 : i.id === empfohlen?.insel ? 1 : i.besitzer < 0 ? 2 : 3);
  const weite = (i: InselSicht) => (heimat ? Math.hypot(i.mitteX - heimat.mitteX, i.mitteY - heimat.mitteY) : 0);
  const liste = [...sicht.inseln].sort((a, b) => rang(a) - rang(b) || weite(a) - weite(b));
  const markiert = useRef<HTMLLIElement>(null);
  useEffect(() => {
    markiert.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, []);
  return (
    <Blatt titel={t('brosiedler.insel.titel')} unterzeile={t('brosiedler.insel.unterzeile')} bild={<AktionSymbol name="inseln" groesse={44} />} onSchliessen={onSchliessen}>
      <ul className={stil.inselListe}>
        {liste.map((i) => {
          const empf = i.id === empfohlen?.insel;
          return (
            <li key={i.id} ref={empf ? markiert : undefined} data-eigen={i.besitzer === sicht.ich || undefined} data-frei={i.besitzer < 0 || undefined} data-empfohlen={empf || undefined}>
              <div className={stil.listenText}>
                {empf && <span className={stil.empfohlen}>★ {t(empfohlen!.fehlt.length ? 'brosiedler.insel.empfohlenKurz' : 'brosiedler.insel.empfohlenNaechste')}</span>}
                <b>{i.name}</b>
                <small>
                  {besitzerText(i, sicht)} · {klimaName(i.klima)} · {tf('brosiedler.insel.felder', { n: menge(i.felder) })}
                </small>
                <Fruechte insel={i} />
                {empf && empfohlen!.fehlt.length > 0 && <small className={stil.empfohlenGrund}>{tf('brosiedler.insel.empfohlen', { liste: empfohlen!.fehlt.map(fruchtName).join(', ') })}</small>}
              </div>
              <button type="button" className={stil.kleinknopf} data-haupt={empf || undefined} onClick={() => onZeige(i)}>
                <AktionSymbol name="zeigen" groesse={18} /> {t('brosiedler.routen.zeigen')}
              </button>
            </li>
          );
        })}
      </ul>
    </Blatt>
  );
}
