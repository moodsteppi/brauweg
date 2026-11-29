/**
 * Brosiedler-Oberfläche: die Tafel eines angetippten Gebäudes.
 *
 * Je nach Art zeigt sie, was man an diesem Gebäude entscheiden kann:
 * Betriebe ihre Kette (was rein, was raus, wie schnell, ob angeschlossen),
 * Häuser ihren Bedarf, ihre Zufriedenheit und den Weg zum Aufstieg, die
 * Werft ihre Schiffe. Unten stehen Stilllegen und Abreißen — Abreißen erst
 * nach einer Rückfrage, weil man es am Handy mit dem Daumen leicht streift.
 */

import { useState } from 'react';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import {
  BAUSTOFFE,
  GEBAEUDE,
  SCHIFFE,
  SCHIFFSARTEN,
  STUFEN,
  WERTE,
  type Bedarf,
  type Befehl,
  type Dienst,
  type Ergebnis,
  type GebaeudeSicht,
  type Lager,
  type Sicht,
  type Ware,
} from '../kern';
import { Abschnitt, Balken, Blatt } from './Blatt';
import { fehlendeKosten } from './Bauleiste';
import { bilanz, dauer, menge, prozent, taler } from './format';
import { AktionSymbol, GebaeudeSymbol, Muenze, StufenSymbol, WarenSymbol } from './symbole';
import { dienstName, gebaeudeName, schiffName, stufeName, wareName } from './texte';
import { behebe, type Sprung } from './spruenge';
import { Sprungknoepfe } from './Uebersicht';
import stil from './oberflaeche.module.css';

interface Props {
  g: GebaeudeSicht;
  sicht: Sicht;
  onBefehl: (b: Befehl) => Ergebnis;
  /** Förster: Felder zum Bepflanzen auf der Karte wählen. */
  onAufforsten?: () => void;
  /** Ein offenes Bedürfnis beheben: bauen, Straße, Händler. */
  onSprung?: (s: Sprung) => void;
  onSchliessen: () => void;
}

export function GebaeudeTafel({ g, sicht, onBefehl, onAufforsten, onSprung, onSchliessen }: Props): React.JSX.Element {
  const def = GEBAEUDE[g.art];
  const insel = sicht.inseln[g.insel];
  const lager: Lager | null = insel?.lager ?? null;
  const eigen = g.besitzer === sicht.ich;
  const [abrissFrage, setAbrissFrage] = useState(false);
  const besitzer = sicht.spieler[g.besitzer];

  const unterzeile = eigen ? insel?.name : tf('brosiedler.tafel.fremd', { name: besitzer?.name ?? '?' });

  const fuss = eigen ? (
    abrissFrage ? (
      <div className={stil.rueckfrage}>
        <p>{t('brosiedler.tafel.abreissenFrage')}</p>
        <div className={stil.knopfreihe}>
          <button type="button" className={stil.zweitknopf} onClick={() => setAbrissFrage(false)}>
            {t('brosiedler.bau.abbrechen')}
          </button>
          <button
            type="button"
            className={stil.gefahrknopf}
            onClick={() => {
              if (onBefehl({ art: 'abreissen', id: g.id }).ok) onSchliessen();
              else setAbrissFrage(false);
            }}
          >
            {t('brosiedler.tafel.abreissenJa')}
          </button>
        </div>
      </div>
    ) : (
      <div className={stil.knopfreihe}>
        {def.betrieb && (
          <button type="button" className={stil.zweitknopf} onClick={() => onBefehl({ art: 'stilllegen', id: g.id, still: !g.stillgelegt })}>
            <AktionSymbol name={g.stillgelegt ? 'tempo' : 'pause'} groesse={20} /> {g.stillgelegt ? t('brosiedler.tafel.anwerfen') : t('brosiedler.tafel.stilllegen')}
          </button>
        )}
        <button type="button" className={stil.gefahrknopf} onClick={() => setAbrissFrage(true)}>
          <AktionSymbol name="abriss" groesse={22} /> {t('brosiedler.tafel.abreissen')}
        </button>
      </div>
    )
  ) : undefined;

  return (
    <Blatt titel={gebaeudeName(g.art)} unterzeile={unterzeile} bild={<GebaeudeSymbol art={g.art} groesse={48} />} onSchliessen={onSchliessen} fuss={fuss} niedrig>
      {g.beschuss > 0 && (
        <div className={stil.warnung}>
          <AktionSymbol name="angriff" groesse={20} /> {t('brosiedler.tafel.beschuss')}
          <Balken wert={g.beschuss} art="rot" />
        </div>
      )}
      {eigen && g.haus && <HausTeil g={g} sicht={sicht} lager={lager} onBefehl={onBefehl} onSprung={onSprung} />}
      {eigen && def.betrieb && <BetriebTeil g={g} lager={lager} />}
      {eigen && g.art === 'werft' && <WerftTeil g={g} sicht={sicht} lager={lager} onBefehl={onBefehl} />}
      {eigen && def.foerster && (
        <Abschnitt titel={t('brosiedler.tafel.foerster')}>
          <p className={stil.leise}>{tf('brosiedler.tafel.foersterText', { n: def.foerster.reichweite, s: def.foerster.takte })}</p>
          <button type="button" className={stil.hauptknopf} style={{ width: '100%' }} onClick={onAufforsten}>
            <GebaeudeSymbol art="foerster" groesse={24} nackt /> {t('brosiedler.tafel.aufforsten')}
          </button>
        </Abschnitt>
      )}
      {(def.dienst || def.einfluss || def.lager) && (
        <div className={stil.kennzahlen}>
          {def.dienst && (
            <span>
              <AktionSymbol name="zeigen" groesse={16} /> {tf('brosiedler.tafel.reichweite', { n: def.dienst.reichweite })}
            </span>
          )}
          {def.einfluss && (
            <span>
              <AktionSymbol name="inseln" groesse={16} /> {tf('brosiedler.tafel.einfluss', { n: def.einfluss })}
            </span>
          )}
          {def.lager && <span><AktionSymbol name="lager" groesse={16} /> {tf('brosiedler.tafel.lagerplatz', { n: def.lager })}</span>}
        </div>
      )}
      {eigen && !g.haus && (
        <div className={stil.zeile}>
          <span>{t('brosiedler.tafel.unterhalt')}</span>
          <b>
            <Muenze groesse={14} /> {bilanz(-(g.stillgelegt ? def.unterhalt / 2 : def.unterhalt))}/min
          </b>
        </div>
      )}
    </Blatt>
  );
}

function HausTeil({ g, sicht, lager, onBefehl, onSprung }: { g: GebaeudeSicht; sicht: Sicht; lager: Lager | null; onBefehl: (b: Befehl) => Ergebnis; onSprung?: (s: Sprung) => void }): React.JSX.Element {
  const h = g.haus!;
  const idx = STUFEN.indexOf(h.stufe);
  const naechste = idx < STUFEN.length - 1 ? STUFEN[idx + 1] : null;
  const gesperrt = naechste ? sicht.eigen.aufstiegSperre[naechste] : false;
  // Offene zuerst, und zwar als eigene Zeilen mit Grund; die erfüllten stehen klein darunter.
  const offen = h.bedarf.map((b, i) => ({ b, i })).filter(({ b }) => !b.erfuellt);
  const erfuellt = h.bedarf.filter((b) => b.erfuellt);
  const engpass = h.engpass >= 0 ? h.bedarf[h.engpass] : null;
  const name = (b: Bedarf) => (b.art === 'ware' ? wareName(b.id as Ware) : dienstName(b.id as Dienst));
  const symbol = (b: Bedarf, n: number) => (b.art === 'ware' ? <WarenSymbol ware={b.id as Ware} groesse={n} /> : <GebaeudeSymbol art={b.id as Dienst} groesse={n} />);
  return (
    <>
      <div className={stil.hausKopf}>
        <div>
          <small>{t('brosiedler.tafel.bewohner')}</small>
          <b>
            {h.bewohner} · {stufeName(h.stufe)}
          </b>
        </div>
        <div className={stil.zufrieden}>
          <small>
            {t('brosiedler.tafel.zufriedenheit')} <b>{prozent(h.zufriedenheit)}</b> <span aria-hidden="true">{h.zufriedenheitSteigt ? '▲' : '▼'}</span>
          </small>
          <Balken wert={h.zufriedenheit} art={h.zufriedenheit < 0.45 ? 'rot' : 'gruen'} />
        </div>
      </div>
      {/* Woher der Wert kommt: Er steigt nur bei voller Versorgung, und an ihm hängt die Steuer. */}
      <p className={stil.erklaerung} data-ton={h.zufriedenheitSteigt ? 'gut' : 'schlecht'}>
        {h.zufriedenheitSteigt
          ? tf('brosiedler.tafel.zufriedenSteigt', { steuer: prozent(h.steueranteil) })
          : tf('brosiedler.tafel.zufriedenSinkt', { ist: prozent(h.versorgung), soll: prozent(WERTE.aufstieg.versorgungsschwelle), steuer: prozent(h.steueranteil) })}
      </p>
      {engpass && (
        <div className={stil.engpassKarte} data-klein>
          <small>{t('brosiedler.engpass.ausschlaggebend')}</small>
          <div className={stil.engpassKopf}>
            {symbol(engpass, 34)}
            <div className={stil.listenText}>
              <b>{name(engpass)}</b>
              <small>{t(`brosiedler.bedarf.${engpass.grund}`)}</small>
            </div>
          </div>
          {onSprung && <Sprungknoepfe spruenge={behebe(engpass, sicht)} onSprung={onSprung} />}
        </div>
      )}
      <Abschnitt titel={t('brosiedler.tafel.bedarf')}>
        {offen.length > 0 && (
          <ul className={stil.bedarfOffen}>
            {offen
              .filter(({ i }) => i !== h.engpass)
              .map(({ b }) => (
                <li key={`${b.art}-${b.id}`}>
                  {symbol(b, 30)}
                  <span className={stil.listenText}>
                    <b>{name(b)}</b>
                    {b.grund && <small>{t(`brosiedler.bedarf.${b.grund}`)}</small>}
                  </span>
                  <i aria-label={t('brosiedler.tafel.fehlt')}>✗</i>
                </li>
              ))}
          </ul>
        )}
        {erfuellt.length > 0 && (
          <ul className={stil.bedarf}>
            {erfuellt.map((b) => (
              <li key={`${b.art}-${b.id}`} data-erfuellt>
                {symbol(b, 26)}
                <span>{name(b)}</span>
                <i aria-label={t('brosiedler.tafel.versorgt')}>✓</i>
              </li>
            ))}
          </ul>
        )}
      </Abschnitt>
      {naechste ? (
        <Abschnitt titel={tf('brosiedler.tafel.aufstieg', { stufe: stufeName(naechste) })} zusatz={prozent(h.aufstieg)}>
          <Balken wert={h.aufstieg} />
          {/* Beim Anspielen standen alle Bedürfnisse auf ✓, und der Balken rührte sich trotzdem nicht:
              Es reichte nur nicht für alle Häuser (90 % statt 95 %). Das sagt diese Zeile. */}
          {!h.wartetAufPlatz && h.versorgung < WERTE.aufstieg.versorgungsschwelle && h.bedarf.every((b) => b.erfuellt) && (
            <p className={stil.warnung}>{tf('brosiedler.tafel.versorgungKnapp', { ist: prozent(h.versorgung), soll: prozent(WERTE.aufstieg.versorgungsschwelle) })}</p>
          )}
          <p className={stil.leise}>{h.wartetAufPlatz ? t('brosiedler.tafel.wartetPlatz') : t('brosiedler.tafel.aufstiegErklaerung')}</p>
          {h.aufstiegKosten && (Object.keys(h.aufstiegKosten).length > 0 || h.aufstiegTaler > 0) && (
            <div className={stil.kostenZeile}>
              <small>{t('brosiedler.tafel.aufstiegKosten')}</small>
              {h.aufstiegTaler > 0 && (
                <span data-fehlt={sicht.eigen.taler < h.aufstiegTaler || undefined}>{taler(h.aufstiegTaler)}</span>
              )}
              {BAUSTOFFE.filter((b) => (h.aufstiegKosten![b] ?? 0) > 0).map((b) => (
                <span key={b} data-fehlt={!lager || lager[b] < (h.aufstiegKosten![b] ?? 0) || undefined}>
                  <WarenSymbol ware={b} groesse={16} nackt /> {h.aufstiegKosten![b]}
                </span>
              ))}
            </div>
          )}
          <label className={stil.schalter}>
            <input type="checkbox" checked={gesperrt} onChange={(e) => onBefehl({ art: 'aufstiegSperre', stufe: naechste, gesperrt: e.target.checked })} />
            <span>{tf('brosiedler.tafel.aufstiegSperren', { stufe: stufeName(naechste) })}</span>
          </label>
          {gesperrt && <p className={stil.leise}>{t('brosiedler.tafel.aufstiegGesperrt')}</p>}
        </Abschnitt>
      ) : (
        <p className={stil.leise}>
          <StufenSymbol stufe="adel" groesse={18} /> {t('brosiedler.tafel.aufstiegHoechste')}
        </p>
      )}
    </>
  );
}

function BetriebTeil({ g, lager }: { g: GebaeudeSicht; lager: Lager | null }): React.JSX.Element {
  const b = GEBAEUDE[g.art].betrieb!;
  // Rate je Minute bei der jetzigen Weglänge und (Holzfäller) dem Wald. `tempo` und `waldTempo` kommen aus der Sicht, die
  // Takte je Einheit aus dem Katalog — so stimmt die Zahl mit `produktion` der Insel überein.
  const rate = g.stillgelegt || !g.angeschlossen ? 0 : (60 / b.takte) * g.tempo * g.waldTempo;
  const zustand = g.stillgelegt ? 'still' : g.arbeitet ? 'arbeitet' : 'wartet';
  return (
    <>
      <div className={stil.kette}>
        {b.rohstoffe.length > 0 && (
          <>
            <div className={stil.ketteGlied}>
              <small>{t('brosiedler.tafel.braucht')}</small>
              <div>
                {b.rohstoffe.map((r) => (
                  <span key={r} className={stil.wareMitZahl} data-fehlt={!lager || lager[r] < 1 || undefined}>
                    <WarenSymbol ware={r} groesse={34} />
                    <b>{lager ? menge(lager[r]) : '–'}</b>
                  </span>
                ))}
              </div>
            </div>
            <span className={stil.ketteFeil} aria-hidden="true">
              ➜
            </span>
          </>
        )}
        <div className={stil.ketteGlied} data-haupt>
          <small>{t('brosiedler.tafel.stellt')}</small>
          <div>
            <span className={stil.wareMitZahl}>
              <WarenSymbol ware={b.ware} groesse={40} />
              <b>{lager ? menge(lager[b.ware]) : '–'}</b>
            </span>
          </div>
          <small className={stil.rate}>{tf('brosiedler.tafel.rate', { n: rate.toFixed(1).replace(/\.0$/, '') })}</small>
        </div>
      </div>
      <div className={stil.zeile}>
        <span className={stil.status} data-zustand={zustand}>
          {t(`brosiedler.tafel.${zustand}`)}
        </span>
        <span>{t('brosiedler.tafel.fortschritt')}</span>
      </div>
      <Balken wert={g.fortschritt} art={zustand === 'arbeitet' ? 'gruen' : 'messing'} />
      <div className={stil.zeile}>
        <span>{t('brosiedler.tafel.effizienz')}</span>
        <b>{prozent(g.angeschlossen && !g.stillgelegt ? g.tempo * g.waldTempo : 0)}</b>
      </div>
      {GEBAEUDE[g.art].lage.wald && (
        <>
          <div className={stil.zeile}>
            <span>
              <WarenSymbol ware="holz" groesse={16} nackt /> {t('brosiedler.tafel.wald')}
            </span>
            <b>{tf('brosiedler.tafel.baeume', { n: g.wald })}</b>
          </div>
          <Balken wert={g.waldTempo} art={g.waldTempo < 0.5 ? 'rot' : 'gruen'} beschriftung={t('brosiedler.tafel.wald')} />
          {g.waldTempo < 1 && <p className={g.wald === 0 ? stil.warnung : stil.leise}>{g.wald === 0 ? t('brosiedler.tafel.waldLeer') : t('brosiedler.tafel.waldLicht')}</p>}
        </>
      )}
      <p className={g.angeschlossen ? stil.leise : stil.warnung}>
        {g.angeschlossen ? (
          <>
            <AktionSymbol name="strasse" groesse={18} /> {tf('brosiedler.tafel.angeschlossen', { n: g.weglaenge })}
          </>
        ) : (
          <>
            <AktionSymbol name="strasse" groesse={18} /> {t('brosiedler.tafel.nichtAngeschlossen')}
          </>
        )}
      </p>
    </>
  );
}

function WerftTeil({ g, sicht, lager, onBefehl }: { g: GebaeudeSicht; sicht: Sicht; lager: Lager | null; onBefehl: (b: Befehl) => Ergebnis }): React.JSX.Element {
  const hoechste = STUFEN.indexOf(sicht.eigen.hoechsteStufe);
  if (g.bau) {
    const rest = (1 - g.bau.anteil) * SCHIFFE[g.bau.art].bauzeit;
    return (
      <Abschnitt titel={t('brosiedler.tafel.werft')}>
        <p>{tf('brosiedler.tafel.werftBaut', { schiff: schiffName(g.bau.art), dauer: dauer(rest) })}</p>
        <Balken wert={g.bau.anteil} art="gruen" />
      </Abschnitt>
    );
  }
  const arten = SCHIFFSARTEN.filter((a) => SCHIFFE[a].baubar && (!SCHIFFE[a].kampf || sicht.kampf));
  return (
    <Abschnitt titel={t('brosiedler.tafel.werft')}>
      <div className={stil.liste}>
        {arten.map((a) => {
          const d = SCHIFFE[a];
          const gesperrt = STUFEN.indexOf(d.stufe) > hoechste;
          const fehlt = fehlendeKosten(d.kosten, sicht.eigen.taler, lager);
          return (
            <button key={a} type="button" className={stil.listenknopf} disabled={gesperrt} onClick={() => onBefehl({ art: 'schiffBauen', werft: g.id, schiff: a })}>
              <AktionSymbol name={a === 'kriegsschiff' ? 'angriff' : 'schiffe'} groesse={34} />
              <span className={stil.listenText}>
                <b>{schiffName(a)}</b>
                {gesperrt ? (
                  <small>🔒 {tf('brosiedler.bau.abStufe', { stufe: stufeName(d.stufe) })}</small>
                ) : (
                  <span className={stil.kosten}>
                    <span data-fehlt={fehlt.taler || undefined}>
                      <Muenze groesse={12} />
                      {taler(d.kosten.taler)}
                    </span>
                    {BAUSTOFFE.filter((b) => (d.kosten[b] ?? 0) > 0).map((b) => (
                      <span key={b} data-fehlt={fehlt.stoffe[b] || undefined}>
                        <WarenSymbol ware={b} groesse={13} nackt />
                        {d.kosten[b]}
                      </span>
                    ))}
                    <span>
                      <AktionSymbol name="bauen" groesse={13} />
                      {dauer(d.bauzeit)}
                    </span>
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </Abschnitt>
  );
}
