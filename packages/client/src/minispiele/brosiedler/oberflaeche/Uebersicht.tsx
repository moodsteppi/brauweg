/**
 * Brosiedler-Oberfläche: zwei kleine Übersichtstafeln (seit 29.11.2026).
 *
 * - ENGPÄSSE: hinter der Engpass-Anzeige der Kopfleiste. Oben der Engpass,
 *   an dem die Stadt hängt, mit Grund und den Wegen, ihn zu beheben; darunter
 *   die Waren, die bald ausgehen. Vorher stand oben eine Reihe Warensymbole
 *   mit Minuten, und welche davon zählte, musste man selbst herausfinden.
 * - SEEFAHRT: Inseln, Schiffe und Händler hinter einem Knopf statt dreien.
 *   Am Handy rahmten fünf beschriftete Seitenknöpfe die Karte ein (Prüfer,
 *   Mangel 3); jede Zeile hier sagt gleich, was dort los ist.
 */

import { t } from '../../../i18n';
import { tf, tn } from '../../../i18n/einsetzen';
import type { Dienst, Sicht, Ware } from '../kern';
import { Abschnitt, Blatt } from './Blatt';
import { dauer } from './format';
import { engpaesse } from './Kopfleiste';
import { behebe, type Sprung } from './spruenge';
import { AktionSymbol, GebaeudeSymbol, WarenSymbol } from './symbole';
import { dienstName, gebaeudeName, wareName } from './texte';
import stil from './oberflaeche.module.css';

/** Die Knöpfe zu einer Ursache: bauen, Straße, Händler. */
export function Sprungknoepfe({ spruenge, onSprung }: { spruenge: Sprung[]; onSprung: (s: Sprung) => void }): React.JSX.Element | null {
  if (!spruenge.length) return null;
  return (
    <span className={stil.sprungreihe}>
      {spruenge.map((s) => (
        <button key={s.art === 'bauen' ? s.gebaeude : s.art} type="button" className={stil.sprungknopf} onClick={() => onSprung(s)}>
          {s.art === 'bauen' ? (
            <>
              <GebaeudeSymbol art={s.gebaeude} groesse={20} />
              {tf('brosiedler.sprung.bauen', { name: gebaeudeName(s.gebaeude) })}
            </>
          ) : s.art === 'haendler' ? (
            <>
              <AktionSymbol name="haendler" groesse={20} />
              {t('brosiedler.sprung.haendler')}
            </>
          ) : (
            <>
              <AktionSymbol name="strasse" groesse={20} />
              {t('brosiedler.sprung.strasse')}
            </>
          )}
        </button>
      ))}
    </span>
  );
}

export function EngpassTafel({ sicht, onSprung, onLager, onSchliessen }: { sicht: Sicht; onSprung: (s: Sprung) => void; onLager: (ware: Ware) => void; onSchliessen: () => void }): React.JSX.Element {
  const { engpass, knapp } = engpaesse(sicht.eigen);
  return (
    <Blatt titel={t('brosiedler.engpass.titel')} unterzeile={t('brosiedler.engpass.unterzeile')} bild={<AktionSymbol name="lager" groesse={44} />} onSchliessen={onSchliessen} niedrig>
      {!engpass && !knapp.length && <p className={stil.allesGutZeile}>✓ {t('brosiedler.engpass.alles')}</p>}
      {engpass && (
        <div className={stil.engpassKarte}>
          <small>{t('brosiedler.engpass.ausschlaggebend')}</small>
          <div className={stil.engpassKopf}>
            {engpass.art === 'ware' ? <WarenSymbol ware={engpass.id as Ware} groesse={40} /> : <GebaeudeSymbol art={engpass.id as Dienst} groesse={40} />}
            <div className={stil.listenText}>
              <b>
                {engpass.art === 'ware' ? wareName(engpass.id as Ware) : dienstName(engpass.id as Dienst)} · {tn('brosiedler.engpass.haeuser', engpass.haeuser)}
              </b>
              <small>
                {t(`brosiedler.bedarf.${engpass.grund}`)}
                {sicht.inseln.filter((i) => i.besitzer === sicht.ich).length > 1 && ` · ${tf('brosiedler.engpass.auf', { insel: sicht.inseln[engpass.insel]?.name ?? '' })}`}
              </small>
            </div>
          </div>
          <Sprungknoepfe spruenge={behebe(engpass, sicht)} onSprung={onSprung} />
        </div>
      )}
      {knapp.length > 0 && (
        <Abschnitt titel={t('brosiedler.engpass.knapp')}>
          <ul className={stil.knappListe}>
            {knapp.map((k) => (
              <li key={k.ware}>
                <button type="button" onClick={() => onLager(k.ware)}>
                  <WarenSymbol ware={k.ware} groesse={30} />
                  <b>{wareName(k.ware)}</b>
                  <small data-ernst={k.minuten < 5 ? 'hoch' : k.minuten < 15 ? 'mittel' : undefined}>
                    {k.minuten < 1 ? t('brosiedler.engpass.aufgebraucht') : tf('brosiedler.engpass.reicht', { dauer: dauer(k.minuten * 60) })}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        </Abschnitt>
      )}
    </Blatt>
  );
}

export function SeefahrtTafel({ sicht, onInseln, onSchiffe, onHaendler, onSchliessen }: { sicht: Sicht; onInseln: () => void; onSchiffe: () => void; onHaendler: () => void; onSchliessen: () => void }): React.JSX.Element {
  const eigene = sicht.inseln.filter((i) => i.besitzer === sicht.ich).length;
  const freie = sicht.inseln.filter((i) => i.besitzer < 0).length;
  const schiffe = sicht.schiffe.filter((s) => s.besitzer === sicht.ich);
  const ohneRoute = schiffe.filter((s) => s.art === 'handelsschiff' && !s.route).length;
  const ziel = sicht.gebaeude.find((g) => g.id === sicht.haendlerZiel);
  const zielInsel = ziel ? sicht.inseln[ziel.insel]?.name : undefined;
  const zeilen: { id: string; symbol: 'inseln' | 'schiffe' | 'haendler'; titel: string; text: string; los: () => void }[] = [
    { id: 'inseln', symbol: 'inseln', titel: t('brosiedler.insel.titel'), text: tf('brosiedler.seefahrt.inseln', { eigen: eigene, frei: freie }), los: onInseln },
    {
      id: 'schiffe',
      symbol: 'schiffe',
      titel: t('brosiedler.routen.titel'),
      text: schiffe.length ? tf('brosiedler.seefahrt.schiffe', { n: schiffe.length, ohne: ohneRoute }) : t('brosiedler.seefahrt.keinSchiff'),
      los: onSchiffe,
    },
    { id: 'haendler', symbol: 'haendler', titel: t('brosiedler.haendler.titel'), text: zielInsel ? tf('brosiedler.haendler.unterwegs', { insel: zielInsel }) : t('brosiedler.haendler.text'), los: onHaendler },
  ];
  return (
    <Blatt titel={t('brosiedler.seefahrt.titel')} unterzeile={t('brosiedler.seefahrt.unterzeile')} bild={<AktionSymbol name="seefahrt" groesse={44} />} onSchliessen={onSchliessen} niedrig>
      <div className={stil.liste}>
        {zeilen.map((z) => (
          <button key={z.id} type="button" className={stil.zielzeile} onClick={z.los}>
            <AktionSymbol name={z.symbol} groesse={40} />
            <span className={stil.listenText}>
              <b>{z.titel}</b>
              <small>{z.text}</small>
            </span>
            <span className={stil.pfeil} aria-hidden="true">
              ›
            </span>
          </button>
        ))}
      </div>
    </Blatt>
  );
}
