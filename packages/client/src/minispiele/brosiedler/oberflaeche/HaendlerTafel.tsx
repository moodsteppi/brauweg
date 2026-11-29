/**
 * Brosiedler-Oberfläche: der fahrende Händler.
 *
 * Zwei Wege, wie im Kern (`index.ts`, Nachträge vom 29.11.):
 *
 * - AUFTRÄGE (Vorgabe): stehende Wünsche — „Ziegel kaufen bis 20“,
 *   „Fisch verkaufen über 40“. Der Händler arbeitet sie ab, wenn sein Schiff
 *   an einem eigenen Kontor anlegt, zum günstigen Preis. Das ist der Weg für
 *   Leute, die planen, und er läuft weiter, während man baut.
 * - SOFORT: kaufen und verkaufen jetzt gleich, aber teurer. Fünferschritte,
 *   weil Einzelstücke am Handy zwanzig Tipps für ein Haus voller Bretter
 *   bedeuten würden. Die gehandelte Menge kommt aus dem Ergebnis des Kerns
 *   (`id`), der selbst an Kasse, Lagerplatz und Vorrat kappt.
 *
 * Seit dem 29.11.2026 ist jede Ware EINE ruhige Zeile mit einem Satz („Kaufen,
 * bis 20 im Lager sind · 13 Taler/Stück“); Schalter und Mengen klappen erst
 * nach dem Antippen auf. Vorher standen 25 Zeilen mit je zwei Schaltern,
 * Preisen und Reglern untereinander (Prüfer, Mangel 7), und der feste Fuß
 * verdeckte die letzte. „Übernehmen“ steht deshalb jetzt im Fuß des Blatts,
 * nicht klebend im rollenden Inhalt.
 *
 * Die Aufträge werden als Kopie bearbeitet und erst mit „Übernehmen“
 * geschickt — sonst ginge bei jedem Tipp auf „+“ ein Befehl hinaus. Die Kopie
 * hält die Tafel selbst, nicht der Reiter: Der Reiter wird beim Wechsel zu
 * „Sofort“ abgebaut, und ein ungespeicherter Entwurf war beim Zurückwechseln
 * weg.
 */

import { useEffect, useRef, useState } from 'react';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { BAUSTOFFE, ENDWAREN, WAREN, type Befehl, type Ergebnis, type Sicht, type Ware } from '../kern';
import { Blatt } from './Blatt';
import { menge, taler } from './format';
import { AktionSymbol, Muenze, WarenSymbol } from './symbole';
import { wareName } from './texte';
import stil from './oberflaeche.module.css';

interface Props {
  sicht: Sicht;
  inselStart: number;
  /** Kommt man von einem Engpass („Händler“), ist diese Ware gleich aufgeklappt. */
  startWare?: Ware;
  onBefehl: (b: Befehl) => Ergebnis;
  onMeldung: (text: string) => void;
  onSchliessen: () => void;
}

const SCHRITT = 5;
const GRENZE_SCHRITT = 5;
const GRENZE_VORGABE = 20;

type Auftrag = Sicht['eigen']['handelsauftraege'][number];

/** Wichtige Waren zuerst: Baustoffe und Endwaren sind das, wofür man den Händler braucht. */
const REIHENFOLGE: Ware[] = [
  ...BAUSTOFFE,
  ...ENDWAREN.filter((w) => !(BAUSTOFFE as readonly Ware[]).includes(w)),
  ...WAREN.filter((w) => !ENDWAREN.includes(w) && !(BAUSTOFFE as readonly Ware[]).includes(w)),
];

export function HaendlerTafel({ sicht, inselStart, startWare, onBefehl, onMeldung, onSchliessen }: Props): React.JSX.Element {
  const eigene = sicht.inseln.filter((i) => i.besitzer === sicht.ich && i.lager);
  const [inselId, setInselId] = useState(eigene.some((i) => i.id === inselStart) ? inselStart : (eigene[0]?.id ?? -1));
  const [reiter, setReiter] = useState<'auftraege' | 'sofort'>('auftraege');
  const [entwurf, setEntwurf] = useState<Auftrag[]>(() => sicht.eigen.handelsauftraege.map((a) => ({ ...a })));
  const insel = eigene.find((i) => i.id === inselId) ?? eigene[0];
  const ziel = sicht.gebaeude.find((g) => g.id === sicht.haendlerZiel);
  const zielInsel = ziel ? sicht.inseln[ziel.insel]?.name : undefined;
  const geaendert = JSON.stringify(entwurf) !== JSON.stringify(sicht.eigen.handelsauftraege);

  return (
    <Blatt
      titel={t('brosiedler.haendler.titel')}
      unterzeile={zielInsel ? tf('brosiedler.haendler.unterwegs', { insel: zielInsel }) : t('brosiedler.haendler.text')}
      bild={<AktionSymbol name="haendler" groesse={44} />}
      onSchliessen={onSchliessen}
      fuss={
        reiter === 'auftraege' ? (
          <button
            type="button"
            className={stil.hauptknopf}
            style={{ width: '100%' }}
            disabled={!geaendert}
            onClick={() => {
              const gesendet = entwurf.map((a) => ({ ...a }));
              if (!onBefehl({ art: 'handelsauftraege', auftraege: gesendet }).ok) return;
              // Der Entwurf ist jetzt die bestätigte Liste: „Übernehmen“ wird wieder grau, bis man etwas ändert.
              setEntwurf(gesendet);
              onMeldung(t('brosiedler.haendler.auftraegeGespeichert'));
            }}
          >
            ✓ {t('brosiedler.haendler.uebernehmen')}
          </button>
        ) : undefined
      }
    >
      <div className={stil.chips} role="tablist">
        <button type="button" role="tab" aria-selected={reiter === 'auftraege'} className={stil.chip} data-an={reiter === 'auftraege' || undefined} onClick={() => setReiter('auftraege')}>
          <AktionSymbol name="aufgabe" groesse={18} /> {t('brosiedler.haendler.auftraege')}
        </button>
        <button type="button" role="tab" aria-selected={reiter === 'sofort'} className={stil.chip} data-an={reiter === 'sofort' || undefined} onClick={() => setReiter('sofort')}>
          <AktionSymbol name="schnell" groesse={18} /> {t('brosiedler.haendler.sofort')}
        </button>
      </div>
      {reiter === 'auftraege' ? (
        <Auftraege sicht={sicht} liste={entwurf} setListe={setEntwurf} startWare={startWare} />
      ) : (
        <>
          {eigene.length > 1 && (
            <div className={stil.chips} style={{ marginTop: 8 }}>
              {eigene.map((i) => (
                <button key={i.id} type="button" className={stil.chip} data-an={i.id === insel?.id || undefined} onClick={() => setInselId(i.id)}>
                  {i.name}
                </button>
              ))}
            </div>
          )}
          {insel && <Sofort sicht={sicht} inselId={insel.id} onBefehl={onBefehl} onMeldung={onMeldung} />}
        </>
      )}
    </Blatt>
  );
}

function Sofort({ sicht, inselId, onBefehl, onMeldung }: { sicht: Sicht; inselId: number; onBefehl: (b: Befehl) => Ergebnis; onMeldung: (text: string) => void }): React.JSX.Element {
  const insel = sicht.inseln[inselId];
  const preise = new Map(sicht.haendler.map((h) => [h.ware, h]));
  const handle = (w: Ware, n: number) => {
    const e = onBefehl({ art: 'handel', insel: inselId, ware: w, menge: n });
    if (e.ok && e.id) onMeldung(tf(n > 0 ? 'brosiedler.haendler.gekauft' : 'brosiedler.haendler.verkauft', { n: e.id, ware: wareName(w) }));
  };
  return (
    <>
      <p className={stil.leise}>
        {tf('brosiedler.haendler.fuer', { insel: insel.name })} · <Muenze groesse={13} /> {taler(sicht.eigen.taler)} · {t('brosiedler.haendler.sofortHinweis')}
      </p>
      <ul className={stil.handelsliste}>
        {REIHENFOLGE.map((w) => {
          const p = preise.get(w);
          if (!p) return null;
          const vorrat = insel.lager![w];
          return (
            <li key={w}>
              <WarenSymbol ware={w} groesse={32} />
              <div className={stil.listenText}>
                <b>{wareName(w)}</b>
                <small>
                  <AktionSymbol name="lager" groesse={14} /> {menge(vorrat)} · {tf('brosiedler.haendler.hat', { n: p.vorrat })}
                </small>
              </div>
              <button type="button" className={stil.handelknopf} data-art="kaufen" disabled={p.vorrat < 1 || sicht.eigen.taler < p.sofortKauf} onClick={() => handle(w, SCHRITT)} aria-label={`${t('brosiedler.haendler.kaufen')} ${wareName(w)}`}>
                <span>＋{SCHRITT}</span>
                <small>
                  <Muenze groesse={11} /> {tf('brosiedler.haendler.je', { n: p.sofortKauf })}
                </small>
              </button>
              <button type="button" className={stil.handelknopf} data-art="verkaufen" disabled={vorrat < 1 || p.nachfrage < 1} onClick={() => handle(w, -SCHRITT)} aria-label={`${t('brosiedler.haendler.verkaufen')} ${wareName(w)}`}>
                <span>−{SCHRITT}</span>
                <small>
                  <Muenze groesse={11} /> {tf('brosiedler.haendler.je', { n: p.sofortVerkauf })}
                </small>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Auftraege({
  sicht,
  liste,
  setListe,
  startWare,
}: {
  sicht: Sicht;
  liste: Auftrag[];
  setListe: React.Dispatch<React.SetStateAction<Auftrag[]>>;
  startWare?: Ware;
}): React.JSX.Element {
  const preise = new Map(sicht.haendler.map((h) => [h.ware, h]));
  const [offen, setOffen] = useState<Ware | null>(startWare ?? null);
  const zeile = useRef<HTMLLIElement>(null);
  useEffect(() => {
    zeile.current?.scrollIntoView({ block: 'center' });
  }, []);

  const finde = (w: Ware, r: Auftrag['richtung']) => liste.find((a) => a.ware === w && a.richtung === r);
  // Der Händler legt an jedem eigenen Kontor an; die Zahl ist der Vorrat aller eigenen Inseln.
  const vorrat = (w: Ware) => sicht.inseln.reduce((summe, i) => summe + (i.besitzer === sicht.ich && i.lager ? i.lager[w] : 0), 0);
  const schalte = (w: Ware, r: Auftrag['richtung']) =>
    setListe((alt) => (alt.some((a) => a.ware === w && a.richtung === r) ? alt.filter((a) => !(a.ware === w && a.richtung === r)) : [...alt, { ware: w, richtung: r, grenze: GRENZE_VORGABE }]));
  const stelle = (w: Ware, r: Auftrag['richtung'], d: number) =>
    setListe((alt) => alt.map((a) => (a.ware === w && a.richtung === r ? { ...a, grenze: Math.max(0, Math.min(10000, a.grenze + d)) } : a)));

  return (
    <>
      <p className={stil.leise}>{t('brosiedler.haendler.auftragErklaerung')}</p>
      <ul className={stil.auftragsliste}>
        {REIHENFOLGE.map((w) => {
          const p = preise.get(w);
          const kauf = finde(w, 'kaufen');
          const verkauf = finde(w, 'verkaufen');
          const auf = offen === w;
          return (
            <li key={w} ref={w === startWare ? zeile : undefined} data-aktiv={kauf || verkauf ? '' : undefined} data-offen={auf || undefined}>
              <button type="button" className={stil.auftragKopf} aria-expanded={auf} onClick={() => setOffen(auf ? null : w)}>
                <WarenSymbol ware={w} groesse={32} />
                <span className={stil.listenText}>
                  <b>
                    {wareName(w)} <small className={stil.auftragVorrat}>· {tf('brosiedler.haendler.imLager', { n: menge(vorrat(w)) })}</small>
                  </b>
                  {/* Der Auftrag als ein Satz: Was der Händler tut, bis wann und zu welchem Preis. */}
                  {kauf && <small className={stil.auftragSatz} data-art="kaufen">✓ {tf('brosiedler.haendler.kaufZeile', { n: kauf.grenze, preis: p?.kauf ?? '–' })}</small>}
                  {verkauf && <small className={stil.auftragSatz} data-art="verkaufen">✓ {tf('brosiedler.haendler.verkaufZeile', { n: verkauf.grenze, preis: p?.verkauf ?? '–' })}</small>}
                  {!kauf && !verkauf && <small>{t('brosiedler.haendler.keinAuftrag')}</small>}
                </span>
                <span className={stil.pfeil} aria-hidden="true">
                  {auf ? '▴' : '▾'}
                </span>
              </button>
              {auf && (
                <div className={stil.auftragRegeln}>
                  <Regel art="kaufen" an={!!kauf} grenze={kauf?.grenze} preis={p?.kauf} onSchalten={() => schalte(w, 'kaufen')} onStellen={(d) => stelle(w, 'kaufen', d)} />
                  <Regel art="verkaufen" an={!!verkauf} grenze={verkauf?.grenze} preis={p?.verkauf} onSchalten={() => schalte(w, 'verkaufen')} onStellen={(d) => stelle(w, 'verkaufen', d)} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Regel({ art, an, grenze, preis, onSchalten, onStellen }: { art: 'kaufen' | 'verkaufen'; an: boolean; grenze?: number; preis?: number; onSchalten: () => void; onStellen: (d: number) => void }): React.JSX.Element {
  return (
    <div className={stil.regel} data-art={art} data-an={an || undefined}>
      <label className={stil.schalter}>
        <input type="checkbox" checked={an} onChange={onSchalten} />
        <span>
          {art === 'kaufen' ? t('brosiedler.haendler.kaufenBisLang') : t('brosiedler.haendler.verkaufenUeberLang')}
          {preis !== undefined && (
            <small className={stil.regelPreis}>
              <Muenze groesse={11} /> {tf('brosiedler.haendler.preisJe', { n: preis })}
            </small>
          )}
        </span>
      </label>
      {an && grenze !== undefined && (
        <span className={stil.regelZahl}>
          <button type="button" onClick={() => onStellen(-GRENZE_SCHRITT)} aria-label="−">
            −
          </button>
          <b>{grenze}</b>
          <button type="button" onClick={() => onStellen(GRENZE_SCHRITT)} aria-label="+">
            +
          </button>
        </span>
      )}
    </div>
  );
}
