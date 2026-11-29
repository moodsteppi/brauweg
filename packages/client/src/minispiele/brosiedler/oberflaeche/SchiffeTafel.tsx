/**
 * Brosiedler-Oberfläche: Schiffe und der Handelsrouten-Editor.
 *
 * Plan, Abschnitt 4: „Handelsrouten … laufen automatisch, man legt sie mit
 * wenigen Tipps an.“ Eine Route ist eine Liste von Halten an eigenen
 * Kontoren; an jedem Halt wird erst entladen, dann bis zu einer Menge
 * geladen (so rechnet der Kern, `bedieneHalt`). Der Editor zeigt genau das
 * als Karten von oben nach unten: Halt 1 → Halt 2 → … und zurück zu Halt 1.
 *
 * Bearbeitet wird eine Kopie; erst „Route übernehmen“ schickt den Befehl.
 * Ein halb bearbeiteter Halt soll das fahrende Schiff nicht schon umlenken.
 *
 * LESBAR seit dem 29.11.2026 (Prüfer, Mangel 6): Oben steht die Route als
 * „Kieselbucht → Tannenrück“, jede Ware ist eine Zeile mit einem Satz
 * („Bretter laden · bis zu 20 an Bord“, „Holz entladen · alles ins Lager“),
 * und vor dem Übernehmen fasst ein Abschnitt jeden Halt zusammen und nennt
 * die höchste geplante Belegung des Laderaums (`geplanteBelegung`). Vorher
 * standen Ein- und Ausladen als Symbole zwischen Plus, Minus und „bis 20“.
 */

import { useState } from 'react';

import { t } from '../../../i18n';
import { tf, tn } from '../../../i18n/einsetzen';
import { WAREN, type Befehl, type Ergebnis, type Halt, type Route, type SchiffSicht, type Sicht, type Ware } from '../kern';
import { Abschnitt, Balken, Blatt } from './Blatt';
import { menge } from './format';
import { entferneHalt, entwurfAus, geplanteBelegung, halteFuerKern, schluesselgeber, type Entwurfshalt } from './routenentwurf';
import { AktionSymbol, WarenSymbol } from './symbole';
import { schiffName, wareName } from './texte';
import stil from './oberflaeche.module.css';

interface Props {
  sicht: Sicht;
  onBefehl: (b: Befehl) => Ergebnis;
  onZeige: (x: number, y: number) => void;
  /** Kriegsschiff: Ziel auf der Karte wählen (Wasserfeld zum Hinfahren, fremdes Kontor zum Angreifen). */
  onZiel?: (schiff: SchiffSicht, modus: 'fahren' | 'angriff') => void;
  onSchliessen: () => void;
}

/** Schritt der Lademenge: Laderaum 40 in Schritten von 5 sind acht Tipps bis voll — mehr nicht. */
const SCHRITT = 5;

export function SchiffeTafel({ sicht, onBefehl, onZeige, onZiel, onSchliessen }: Props): React.JSX.Element {
  const eigene = sicht.schiffe.filter((s) => s.besitzer === sicht.ich);
  const [bearbeitet, setBearbeitet] = useState<number | null>(null);
  const schiff = eigene.find((s) => s.id === bearbeitet);

  if (schiff) {
    return <RoutenEditor schiff={schiff} sicht={sicht} onBefehl={onBefehl} onZurueck={() => setBearbeitet(null)} onSchliessen={onSchliessen} />;
  }

  return (
    <Blatt titel={t('brosiedler.routen.titel')} bild={<AktionSymbol name="schiffe" groesse={44} />} onSchliessen={onSchliessen}>
      {eigene.length === 0 ? (
        <p className={stil.leise}>{t('brosiedler.routen.keine')}</p>
      ) : (
        <div className={stil.liste}>
          {eigene.map((s) => (
            <SchiffKarte
              key={s.id}
              s={s}
              sicht={sicht}
              onBearbeiten={() => setBearbeitet(s.id)}
              onZeige={() => onZeige(s.x, s.y)}
              onZiel={onZiel ? (modus) => onZiel(s, modus) : undefined}
              onFeuerEin={() => onBefehl({ art: 'angriff', schiff: s.id, ziel: null })}
            />
          ))}
        </div>
      )}
    </Blatt>
  );
}

function ladungsSumme(s: SchiffSicht): number {
  return Object.values(s.ladung ?? {}).reduce((a, b) => a + (b ?? 0), 0);
}

/**
 * Ein Schiff in der Liste. Handelsschiffe fahren Routen; Kriegsschiffe
 * bekommen ihr Ziel auf der Karte: „Fahren“ und dann ein Wasserfeld antippen,
 * „Angreifen“ und dann ein fremdes Kontor. Das Angriffsziel steht in der
 * Karte, solange es gilt, mit „Feuer einstellen“ daneben.
 */
function SchiffKarte({
  s,
  sicht,
  onBearbeiten,
  onZeige,
  onZiel,
  onFeuerEin,
}: {
  s: SchiffSicht;
  sicht: Sicht;
  onBearbeiten: () => void;
  onZeige: () => void;
  onZiel?: (modus: 'fahren' | 'angriff') => void;
  onFeuerEin: () => void;
}): React.JSX.Element {
  const summe = ladungsSumme(s);
  const ziel = s.angriff >= 0 ? sicht.gebaeude.find((g) => g.id === s.angriff) : undefined;
  const ladung = (Object.entries(s.ladung ?? {}) as [Ware, number][]).filter(([, n]) => n >= 1);
  return (
    <div className={stil.schiffKarte}>
      <div className={stil.schiffKopf}>
        <AktionSymbol name={s.art === 'kriegsschiff' ? 'angriff' : 'schiffe'} groesse={40} />
        <div className={stil.listenText}>
          <b>{s.name || schiffName(s.art)}</b>
          <small>
            {schiffName(s.art)} · {t(`brosiedler.routen.${s.zustand}`)}
          </small>
        </div>
        <button type="button" className={stil.kleinknopf} onClick={onZeige}>
          <AktionSymbol name="zeigen" groesse={18} /> {t('brosiedler.routen.zeigen')}
        </button>
      </div>
      {s.lebenspunkte < s.lebenspunkteMax && <Balken wert={s.lebenspunkte / s.lebenspunkteMax} art={s.lebenspunkte / s.lebenspunkteMax < 0.4 ? 'rot' : 'gruen'} />}
      {s.laderaum > 0 && (
        <div className={stil.ladung}>
          <small>
            {t('brosiedler.routen.ladung')} {menge(summe)}/{s.laderaum}
          </small>
          {ladung.length === 0 ? (
            <small className={stil.leise}>{t('brosiedler.routen.leer')}</small>
          ) : (
            ladung.map(([w, n]) => (
              <span key={w} className={stil.wareMini}>
                <WarenSymbol ware={w} groesse={16} nackt />
                {menge(n)}
              </span>
            ))
          )}
        </div>
      )}
      {s.art === 'kriegsschiff' && (
        <>
          {ziel && (
            <div className={stil.routeZeile}>
              <span>{tf('brosiedler.routen.greiftAn', { insel: sicht.inseln[ziel.insel]?.name ?? '?' })}</span>
              <button type="button" className={stil.zweitknopf} onClick={onFeuerEin}>
                {t('brosiedler.routen.feuerEin')}
              </button>
            </div>
          )}
          {onZiel && (
            <div className={stil.knopfreihe}>
              <button type="button" className={stil.zweitknopf} onClick={() => onZiel('fahren')}>
                <AktionSymbol name="fahren" groesse={22} /> {t('brosiedler.routen.fahren')}
              </button>
              <button type="button" className={stil.hauptknopf} onClick={() => onZiel('angriff')}>
                <AktionSymbol name="angriff" groesse={22} /> {t('brosiedler.routen.angreifen')}
              </button>
            </div>
          )}
        </>
      )}
      {s.art === 'handelsschiff' && (
        <div className={stil.routeZeile}>
          <span>{s.route ? routenText(s.route, sicht) : t('brosiedler.routen.ohne')}</span>
          <button type="button" className={stil.zweitknopf} onClick={onBearbeiten}>
            {s.route ? t('brosiedler.routen.bearbeiten') : t('brosiedler.routen.anlegen')}
          </button>
        </div>
      )}
    </div>
  );
}

function routenText(r: Route, sicht: Sicht): string {
  const namen = r.halte.map((h) => sicht.inseln[h.insel]?.name ?? '?');
  return `${tn('brosiedler.routen.halte', r.halte.length)}: ${namen.join(' → ')}`;
}

/**
 * Die Waren zur Auswahl, das Wahrscheinliche zuerst: Zum Laden, was auf der
 * Insel des Halts liegt (nach Menge); zum Entladen, was an anderen Halten
 * geladen wird. Beim Anspielen standen Holz und Bretter — die erste Fracht
 * zu jeder neuen Insel — ganz unten unter 23 anderen Waren.
 */
function warenFuer(h: Halt, art: 'laden' | 'entladen', halte: Halt[], sicht: Sicht): Ware[] {
  const lager = sicht.inseln[h.insel]?.lager;
  const geladen = new Set(halte.filter((x) => x !== h).flatMap((x) => x.laden.map((l) => l.ware)));
  const rest = WAREN.filter((w) => (art === 'laden' ? !h.laden.some((l) => l.ware === w) : !h.entladen.includes(w)));
  const wert = (w: Ware) => (art === 'laden' ? (lager?.[w] ?? 0) : geladen.has(w) ? 1 : 0);
  return rest
    .map((w, i) => ({ w, i, v: wert(w) }))
    .sort((a, b) => b.v - a.v || a.i - b.i)
    .map((x) => x.w);
}

function RoutenEditor({ schiff, sicht, onBefehl, onZurueck, onSchliessen }: { schiff: SchiffSicht; sicht: Sicht; onBefehl: (b: Befehl) => Ergebnis; onZurueck: () => void; onSchliessen: () => void }): React.JSX.Element {
  // Halte nur an Inseln mit eigenem Kontor — andere lehnt der Kern ohnehin ab.
  const kontorInseln = sicht.inseln.filter((i) => i.besitzer === sicht.ich);
  const [neuerSchluessel] = useState(schluesselgeber);
  const [halte, setHalte] = useState<Entwurfshalt[]>(() => {
    const k = entwurfAus(schiff.route, neuerSchluessel);
    if (k.length) return k;
    // Neue Route: die ersten beiden eigenen Inseln vorschlagen — mit einer Insel geht es nicht.
    return kontorInseln.slice(0, 2).map((i) => ({ schluessel: neuerSchluessel(), insel: i.id, laden: [], entladen: [] }));
  });
  /** Die offene Warenauswahl, am Schlüssel des Halts — nicht am Listenplatz (siehe routenentwurf.ts). */
  const [waehlen, setWaehlen] = useState<{ halt: number; art: 'laden' | 'entladen' } | null>(null);

  const aendere = (schluessel: number, f: (h: Entwurfshalt) => Entwurfshalt) => setHalte((alt) => alt.map((h) => (h.schluessel === schluessel ? f(h) : h)));
  const entferne = (schluessel: number) => {
    const r = entferneHalt(halte, schluessel, waehlen);
    setHalte(r.halte);
    setWaehlen(r.auswahl);
  };

  const uebernehmen = () => {
    if (onBefehl({ art: 'route', schiff: schiff.id, route: { halte: halteFuerKern(halte) } }).ok) onZurueck();
  };

  const inselName = (id: number) => sicht.inseln[id]?.name ?? '?';
  const weg = halte.map((h) => inselName(h.insel)).join(' → ');
  const belegung = geplanteBelegung(halteFuerKern(halte), schiff.laderaum);

  const fuss = (
    <div className={stil.knopfreihe}>
      {schiff.route && (
        <button type="button" className={stil.gefahrknopf} onClick={() => onBefehl({ art: 'route', schiff: schiff.id, route: null }).ok && onZurueck()}>
          {t('brosiedler.routen.aufloesen')}
        </button>
      )}
      <button type="button" className={stil.hauptknopf} disabled={halte.length < 2} onClick={uebernehmen}>
        ✓ {t('brosiedler.routen.uebernehmen')}
      </button>
    </div>
  );

  return (
    <Blatt
      titel={halte.length ? weg : schiff.name || schiffName(schiff.art)}
      unterzeile={`${schiff.name || schiffName(schiff.art)} · ${tf('brosiedler.routen.laderaum', { n: schiff.laderaum })}`}
      bild={
        <button type="button" className={stil.zurueckknopf} onClick={onZurueck} aria-label={t('brosiedler.menue.zurueck')}>
          ‹
        </button>
      }
      onSchliessen={onSchliessen}
      fuss={fuss}
    >
      {halte.length < 2 && <p className={stil.warnung}>{t('brosiedler.routen.mindestens')}</p>}
      <ol className={stil.halte}>
        {halte.map((h, i) => (
          <li key={h.schluessel} className={stil.halt}>
            <div className={stil.haltKopf}>
              <span className={stil.haltNummer}>{i + 1}</span>
              <select value={h.insel} onChange={(e) => aendere(h.schluessel, (alt) => ({ ...alt, insel: Number(e.target.value) }))} aria-label={tf('brosiedler.routen.halt', { n: i + 1 })}>
                {kontorInseln.map((ins) => (
                  <option key={ins.id} value={ins.id}>
                    {ins.name}
                  </option>
                ))}
              </select>
              <button type="button" className={stil.kleinknopf} onClick={() => entferne(h.schluessel)} aria-label={t('brosiedler.routen.haltWeg')}>
                ✕
              </button>
            </div>
            {/* Erst entladen, dann laden — in der Reihenfolge, in der der Kern den Halt bedient. */}
            <ul className={stil.frachtliste}>
              {h.entladen.map((w) => (
                <li key={`e-${w}`} data-art="entladen">
                  <WarenSymbol ware={w} groesse={28} />
                  <span className={stil.listenText}>
                    <b>{tf('brosiedler.routen.entladenZeile', { ware: wareName(w) })}</b>
                    <small>{t('brosiedler.routen.entladenMenge')}</small>
                  </span>
                  <button type="button" className={stil.frachtWeg} onClick={() => aendere(h.schluessel, (alt) => ({ ...alt, entladen: alt.entladen.filter((x) => x !== w) }))} aria-label={t('brosiedler.routen.haltWeg')}>
                    ✕
                  </button>
                </li>
              ))}
              {h.laden.map((l, j) => (
                <li key={`l-${l.ware}`} data-art="laden">
                  <WarenSymbol ware={l.ware} groesse={28} />
                  <span className={stil.listenText}>
                    <b>{tf('brosiedler.routen.ladenZeile', { ware: wareName(l.ware) })}</b>
                    <small>{tf('brosiedler.routen.ladenMenge', { n: l.menge })}</small>
                  </span>
                  <span className={stil.regelZahl}>
                    <button type="button" onClick={() => aendere(h.schluessel, (alt) => ({ ...alt, laden: alt.laden.map((x, k) => (k === j ? { ...x, menge: Math.max(SCHRITT, x.menge - SCHRITT) } : x)) }))} aria-label="−">
                      −
                    </button>
                    <button type="button" onClick={() => aendere(h.schluessel, (alt) => ({ ...alt, laden: alt.laden.map((x, k) => (k === j ? { ...x, menge: Math.min(schiff.laderaum, x.menge + SCHRITT) } : x)) }))} aria-label="+">
                      +
                    </button>
                  </span>
                  <button type="button" className={stil.frachtWeg} onClick={() => aendere(h.schluessel, (alt) => ({ ...alt, laden: alt.laden.filter((_, k) => k !== j) }))} aria-label={t('brosiedler.routen.haltWeg')}>
                    ✕
                  </button>
                </li>
              ))}
            </ul>
            <div className={stil.frachtDazu}>
              <button type="button" className={stil.warenchip} data-neu onClick={() => setWaehlen({ halt: h.schluessel, art: 'entladen' })}>
                ⬇ {t('brosiedler.routen.wareEntladen')}
              </button>
              <button type="button" className={stil.warenchip} data-neu onClick={() => setWaehlen({ halt: h.schluessel, art: 'laden' })}>
                ⬆ {t('brosiedler.routen.wareLaden')}
              </button>
            </div>
            {waehlen?.halt === h.schluessel && (
              <Abschnitt titel={waehlen.art === 'laden' ? t('brosiedler.routen.wareLaden') : t('brosiedler.routen.wareEntladen')}>
                <div className={stil.warenraster}>
                  {warenFuer(h, waehlen.art, halte, sicht).map((w) => (
                    <button
                      key={w}
                      type="button"
                      title={wareName(w)}
                      onClick={() => {
                        aendere(h.schluessel, (alt) =>
                          waehlen.art === 'laden'
                            ? { ...alt, laden: [...alt.laden, { ware: w, menge: Math.min(schiff.laderaum, 20) }] }
                            : { ...alt, entladen: [...alt.entladen, w] },
                        );
                        setWaehlen(null);
                      }}
                    >
                      <WarenSymbol ware={w} groesse={30} />
                      <small>{wareName(w)}</small>
                    </button>
                  ))}
                </div>
              </Abschnitt>
            )}
          </li>
        ))}
      </ol>
      {halte.length < 8 && kontorInseln.length > 0 && (
        <button
          type="button"
          className={stil.zweitknopf}
          onClick={() => {
            const letzte = halte[halte.length - 1]?.insel;
            const naechste = kontorInseln.find((ins) => ins.id !== letzte) ?? kontorInseln[0];
            setHalte((alt) => [...alt, { schluessel: neuerSchluessel(), insel: naechste.id, laden: [], entladen: [] }]);
          }}
        >
          ＋ {t('brosiedler.routen.haltDazu')}
        </button>
      )}
      {halte.length >= 2 && (
        <Abschnitt titel={t('brosiedler.routen.zusammenfassung')}>
          <ol className={stil.routeSumme}>
            {halte.map((h, i) => {
              const teile: string[] = [];
              if (h.entladen.length) teile.push(tf('brosiedler.routen.haltEntlaedt', { liste: h.entladen.map(wareName).join(', ') }));
              if (h.laden.length) teile.push(tf('brosiedler.routen.haltLaedt', { liste: h.laden.map((l) => `${wareName(l.ware)} (${l.menge})`).join(', ') }));
              return (
                <li key={h.schluessel}>
                  <span className={stil.haltNummer}>{i + 1}</span>
                  <span>
                    <b>{inselName(h.insel)}</b> {teile.length ? teile.join(' · ') : t('brosiedler.routen.haltNichts')}
                    <small> · {menge(belegung.nachHalt[i])}/{schiff.laderaum}</small>
                  </span>
                </li>
              );
            })}
            <li data-zurueck>↺ {tf('brosiedler.routen.zurueck', { insel: inselName(halte[0].insel) })}</li>
          </ol>
          <div className={stil.zeile}>
            <span>{tf('brosiedler.routen.belegung', { n: menge(belegung.hoechstens), m: schiff.laderaum })}</span>
          </div>
          <Balken wert={belegung.hoechstens / schiff.laderaum} art={belegung.gekappt ? 'rot' : 'messing'} />
          {belegung.gekappt && <p className={stil.warnung}>{t('brosiedler.routen.gekappt')}</p>}
        </Abschnitt>
      )}
    </Blatt>
  );
}
