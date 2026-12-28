/**
 * Brosiedler-Oberfläche: das Startmenü und seine Blätter.
 *
 * Ein großes Titelbild, darauf das Logo und die drei Spielstände als
 * Holztafel. „Fortsetzen“ führt zum zuletzt gespeicherten Platz — das ist,
 * was man in neun von zehn Fällen will —, die Plätze selbst darunter.
 *
 * Das Titelbild (`public/brosiedler/titel.webp`) kommt vom Grafik-Agenten;
 * bis es da ist, steht ein gemalter Verlauf (Abendhimmel über dem Meer).
 * Vorgeladen wird es wie die Symbole, damit kein halbes Bild aufblitzt.
 */

import { useEffect, useState } from 'react';

import { t } from '../../../i18n';
import { tf, tn } from '../../../i18n/einsetzen';
import { inApp } from '../../../laufzeit';
import { BOTSTAERKEN, STUFEN, type Botstaerke, type Einstellungen as KernEinstellungen, type Nachrechnung, type Sicht, type Ware } from '../kern';
import { Abschnitt, Blatt } from './Blatt';
import { dauer, menge, taler, vorWann } from './format';
import { QUALITAETEN, type Einstellungen, type Qualitaetswahl, type Speicherplatz } from './speicher';
import { AktionSymbol, Muenze, StufenSymbol, WarenSymbol } from './symbole';
import stil from './oberflaeche.module.css';

/** Titelbild vorladen; bis dahin (oder ohne Bild) bleibt der Verlauf. */
function useTitelbild(): string | null {
  const [bild, setBild] = useState<string | null>(null);
  useEffect(() => {
    if (typeof Image === 'undefined') return;
    const quelle = '/brosiedler/titel.webp';
    const b = new Image();
    let lebt = true;
    b.onload = () => {
      void (b.decode ? b.decode() : Promise.resolve()).then(
        () => lebt && setBild(quelle),
        () => undefined,
      );
    };
    b.src = quelle;
    return () => {
      lebt = false;
    };
  }, []);
  return bild;
}

export function Titelgrund(): React.JSX.Element {
  const bild = useTitelbild();
  return <div className={stil.titelbild} data-bild={bild ? '' : undefined} style={bild ? ({ '--bs-titel': `url(${bild})` } as React.CSSProperties) : undefined} />;
}

interface MenueProps {
  plaetze: Speicherplatz[];
  zuletzt: number;
  onSpielen: (platz: number) => void;
  onNeu: () => void;
  onLoeschen: (platz: number) => void;
  onEinstellungen: () => void;
  /** Zurück in den Hub — nur, wenn das Spiel aus dem Hub geöffnet wurde. */
  onZurueck?: () => void;
  /** Nur auf staging: die Beispielsiedlung in einen freien Platz legen. */
  onBeispiel?: () => void;
}

export function Startmenue({ plaetze, zuletzt, onSpielen, onNeu, onLoeschen, onEinstellungen, onZurueck, onBeispiel }: MenueProps): React.JSX.Element {
  const [loeschen, setLoeschen] = useState<number | null>(null);
  const jetzt = Date.now();
  return (
    <div className={stil.menue}>
      <Titelgrund />
      <div className={stil.menueInhalt} data-start>
        <div className={stil.logo}>
          <h1>{t('brosiedler.titel')}</h1>
          <p>{t('brosiedler.untertitel')}</p>
        </div>
        <div className={stil.menueLuft} />
        <div className={stil.menueKnoepfe}>
          {/* Der goldene Knopf ist immer der nächste Schritt: Fortsetzen, oder ohne Spielstand das neue Spiel. */}
          {zuletzt >= 0 ? (
            <button type="button" className={stil.hauptknopf} onClick={() => onSpielen(zuletzt)}>
              <AktionSymbol name="tempo" groesse={24} /> {t('brosiedler.menue.fortsetzen')}
            </button>
          ) : (
            <button type="button" className={stil.hauptknopf} onClick={onNeu}>
              <AktionSymbol name="hafen" groesse={24} /> {t('brosiedler.menue.neu')}
            </button>
          )}
        </div>
        <section className={stil.holzblatt} style={{ animationDelay: '120ms' }}>
          <h2>{t('brosiedler.menue.spielstaende')}</h2>
          <div className={stil.plaetze}>
            {plaetze.map((p, i) => (
              <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button
                  type="button"
                  className={stil.platz}
                  style={{ flex: 1, minWidth: 0 }}
                  data-leer={p.art === 'leer' || undefined}
                  data-zuletzt={i === zuletzt || undefined}
                  onClick={() => (p.art === 'belegt' ? onSpielen(i) : p.art === 'leer' ? onNeu() : undefined)}
                  disabled={p.art === 'kaputt'}
                >
                  <span className={stil.platzNummer}>{i + 1}</span>
                  <span className={stil.platzText}>
                    {p.art === 'belegt' ? (
                      <>
                        <b>{tf('brosiedler.platz.siedlung', { name: p.kopf.name })}</b>
                        <small>
                          <StufenSymbol stufe={STUFEN[Math.max(0, Math.min(3, p.kopf.stufe))]} groesse={14} /> {tn('brosiedler.platz.bewohner', p.kopf.bewohner, { n: menge(p.kopf.bewohner) })} ·{' '}
                          {tf('brosiedler.platz.spielzeit', { dauer: dauer(p.kopf.takt) })}
                        </small>
                        {/* 0 = Zeitpunkt unbekannt (alter Platz ohne Kopfzeile) — „vor 20 000 Tagen“ hilft niemandem. */}
                        {p.kopf.gespeichert > 0 && <small>{tf('brosiedler.platz.zuletzt', { wann: vorWann(p.kopf.gespeichert, jetzt) })}</small>}
                      </>
                    ) : p.art === 'leer' ? (
                      <>
                        <b>{t('brosiedler.platz.leer')}</b>
                        <small>{t('brosiedler.platz.leerHinweis')}</small>
                      </>
                    ) : (
                      <>
                        <b>{tf('brosiedler.platz.titel', { n: i + 1 })}</b>
                        <small>{t('brosiedler.platz.kaputt')}</small>
                      </>
                    )}
                  </span>
                </button>
                {p.art !== 'leer' && (
                  <button type="button" className={stil.platzLoeschen} onClick={() => setLoeschen(i)} aria-label={t('brosiedler.platz.loeschen')}>
                    🗑
                  </button>
                )}
              </div>
            ))}
          </div>
          {onBeispiel && plaetze.some((p) => p.art === 'leer') && (
            <button type="button" className={stil.zweitknopf} style={{ width: '100%', marginTop: 10 }} onClick={onBeispiel} data-beispiel>
              <StufenSymbol stufe="adel" groesse={20} /> {t('brosiedler.demo.knopf')}
            </button>
          )}
        </section>
        <div className={stil.menueKnoepfe} style={{ flexDirection: 'row' }}>
          {zuletzt >= 0 && (
            <button type="button" className={stil.zweitknopf} style={{ flex: 1 }} onClick={onNeu}>
              <AktionSymbol name="hafen" groesse={22} /> {t('brosiedler.menue.neu')}
            </button>
          )}
          {zuletzt < 0 && <span style={{ flex: 1 }} />}
          {onZurueck && (
            <button type="button" className={stil.zweitknopf} style={{ flex: '0 0 auto' }} onClick={onZurueck} data-zurueck>
              {t('brosiedler.menue.zurueck')}
            </button>
          )}
          <button type="button" className={stil.zweitknopf} style={{ flex: '0 0 auto' }} onClick={onEinstellungen} aria-label={t('brosiedler.menue.einstellungen')}>
            <AktionSymbol name="menue" groesse={26} />
          </button>
        </div>
      </div>
      {loeschen !== null && (
        <Blatt titel={t('brosiedler.platz.loeschen')} onSchliessen={() => setLoeschen(null)} niedrig fuss={
          <div className={stil.knopfreihe}>
            <button type="button" className={stil.zweitknopf} onClick={() => setLoeschen(null)}>
              {t('brosiedler.bau.abbrechen')}
            </button>
            <button
              type="button"
              className={stil.gefahrknopf}
              onClick={() => {
                onLoeschen(loeschen);
                setLoeschen(null);
              }}
            >
              {t('brosiedler.platz.loeschenJa')}
            </button>
          </div>
        }>
          <p>{t('brosiedler.platz.loeschenFrage')}</p>
        </Blatt>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Neues Spiel
// ---------------------------------------------------------------------------

export function zufallsSaat(): number {
  // Die Saat darf aus der Uhr kommen: Sie wird beim Anlegen einmal gewürfelt und
  // steht danach fest im Spielstand. Der Kern selbst sieht nie eine Uhr.
  return (Math.floor(Math.random() * 900000) + 100000) >>> 0;
}

export function NeuesSpiel({
  onLos,
  onZurueck,
  voll,
  entwurf,
  fehler,
}: {
  onLos: (e: KernEinstellungen) => void;
  onZurueck: () => void;
  voll: boolean;
  /** Die Eingaben eines Versuchs, der nicht gespeichert werden konnte — sie sollen nicht verloren gehen. */
  entwurf?: KernEinstellungen;
  fehler?: string;
}): React.JSX.Element {
  // Der Name kommt aus dem Entwurf nur zurück, wenn ihn jemand eingegeben hat — nicht die Vorgabe „Siedler“.
  const [name, setName] = useState(() => (entwurf?.spielerName && entwurf.spielerName !== t('brosiedler.neu.nameVorgabe') ? entwurf.spielerName : ''));
  const [bots, setBots] = useState(entwurf?.bots ?? 1);
  const [staerke, setStaerke] = useState<Botstaerke>(entwurf?.staerke ?? 'mittel');
  const [kampf, setKampf] = useState(entwurf?.kampf ?? true);
  const [saat, setSaat] = useState(() => entwurf?.saat ?? zufallsSaat());
  return (
    <div className={stil.menue}>
      <Titelgrund />
      <div className={stil.menueInhalt}>
        <div className={stil.logo} style={{ margin: '1vh 0 0' }}>
          <h1 style={{ fontSize: 'clamp(34px, 10vw, 52px)' }}>{t('brosiedler.neu.titel')}</h1>
        </div>
        <section className={stil.holzblatt}>
          <label className={stil.feld}>
            <span>{t('brosiedler.neu.name')}</span>
            <input type="text" maxLength={24} value={name} placeholder={t('brosiedler.neu.nameVorgabe')} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className={stil.feld}>
            <span>{t('brosiedler.neu.bots')}</span>
            <div className={stil.chips}>
              {[0, 1, 2, 3].map((n) => (
                <button key={n} type="button" className={stil.chip} data-an={bots === n || undefined} onClick={() => setBots(n)}>
                  {n === 0 ? t('brosiedler.neu.botsKeine') : n}
                </button>
              ))}
            </div>
          </div>
          {bots > 0 && (
            <div className={stil.feld}>
              <span>{t('brosiedler.neu.staerke')}</span>
              <div className={stil.chips}>
                {BOTSTAERKEN.map((s) => (
                  <button key={s} type="button" className={stil.chip} data-an={staerke === s || undefined} onClick={() => setStaerke(s)}>
                    {t(`brosiedler.staerke.${s}`)}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className={stil.feld}>
            <span>{t('brosiedler.neu.kampf')}</span>
            <div className={stil.chips}>
              <button type="button" className={stil.chip} data-an={kampf || undefined} onClick={() => setKampf(true)}>
                <AktionSymbol name="angriff" groesse={20} /> {t('brosiedler.neu.an')}
              </button>
              <button type="button" className={stil.chip} data-an={!kampf || undefined} onClick={() => setKampf(false)}>
                <AktionSymbol name="haendler" groesse={20} /> {t('brosiedler.neu.aus')}
              </button>
            </div>
            <small>{kampf ? t('brosiedler.neu.kampfAn') : t('brosiedler.neu.kampfAus')}</small>
          </div>
          <label className={stil.feld}>
            <span>{t('brosiedler.neu.saat')}</span>
            <span className={stil.saatZeile}>
              <input type="number" inputMode="numeric" value={saat} onChange={(e) => setSaat(Math.max(0, Math.floor(Number(e.target.value) || 0)))} />
              <button type="button" className={stil.zweitknopf} onClick={() => setSaat(zufallsSaat())}>
                🎲 {t('brosiedler.neu.saatWuerfeln')}
              </button>
            </span>
            <small>{t('brosiedler.neu.saatHinweis')}</small>
          </label>
          {voll && <p className={stil.warnung}>{t('brosiedler.platz.voll')}</p>}
          {fehler && !voll && <p className={stil.warnung}>{fehler}</p>}
        </section>
        <div className={stil.menueKnoepfe}>
          <button
            type="button"
            className={stil.hauptknopf}
            disabled={voll}
            onClick={() => onLos({ saat, bots, staerke, kampf, spielerName: name.trim() || t('brosiedler.neu.nameVorgabe') })}
          >
            <AktionSymbol name="hafen" groesse={24} /> {t('brosiedler.neu.los')}
          </button>
          <button type="button" className={stil.zweitknopf} onClick={onZurueck}>
            ‹ {t('brosiedler.menue.zurueck')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Einstellungen
// ---------------------------------------------------------------------------

export function EinstellungenBlatt({ einstellungen, onAendern, onSchliessen }: { einstellungen: Einstellungen; onAendern: (e: Einstellungen) => void; onSchliessen: () => void }): React.JSX.Element {
  const [zurueckgesetzt, setZurueckgesetzt] = useState(false);
  return (
    <Blatt
      titel={t('brosiedler.einst.titel')}
      bild={<AktionSymbol name="menue" groesse={44} />}
      onSchliessen={onSchliessen}
      fuss={
        <button type="button" className={stil.hauptknopf} style={{ width: '100%' }} onClick={onSchliessen}>
          {t('brosiedler.einst.fertig')}
        </button>
      }
    >
      <Abschnitt titel={t('brosiedler.einst.qualitaet')}>
        <div className={stil.chips}>
          {QUALITAETEN.map((q: Qualitaetswahl) => (
            <button key={q} type="button" className={stil.chip} data-an={einstellungen.qualitaet === q || undefined} onClick={() => onAendern({ ...einstellungen, qualitaet: q })}>
              {t(`brosiedler.qualitaet.${q}`)}
            </button>
          ))}
        </div>
        <p className={stil.leise}>{t('brosiedler.einst.qualitaetHinweis')}</p>
      </Abschnitt>
      {/* Nicht in der App: Apple lehnt „kommt bald“ ab (App Review Guideline 2.1). */}
      {!inApp && (
        <Abschnitt titel={t('brosiedler.einst.ton')} zusatz={t('brosiedler.einst.tonBald')}>
          <p className={stil.leise}>🔇 {t('brosiedler.einst.tonBald')}</p>
        </Abschnitt>
      )}
      <Abschnitt titel={t('brosiedler.einst.hinweise')}>
        <button
          type="button"
          className={stil.chip}
          onClick={() => {
            onAendern({ ...einstellungen, hinweiseGesehen: [], hinweiseAus: false });
            setZurueckgesetzt(true);
          }}
        >
          ↺ {t('brosiedler.einst.hinweiseZuruecksetzen')}
        </button>
        {zurueckgesetzt && <p className={stil.leise}>{t('brosiedler.einst.hinweiseZurueckgesetzt')}</p>}
      </Abschnitt>
    </Blatt>
  );
}

// ---------------------------------------------------------------------------
// Laden und „Während du weg warst …“
// ---------------------------------------------------------------------------

export function Ladeschirm({ text }: { text: string }): React.JSX.Element {
  return (
    <div className={stil.ladeschirm}>
      <Titelgrund />
      <div className={stil.kompass} aria-hidden="true" />
      <p>{text}</p>
    </div>
  );
}

/** Was der Spieler beim Zurückkommen sieht: verstrichene Zeit, Taler, Waren — alles aus der Nachrechnung des Kerns. */
export function WegBlatt({ weg, abwesend, sicht, onWeiter }: { weg: Nachrechnung; abwesend: number; sicht: Sicht; onWeiter: () => void }): React.JSX.Element {
  const eigene = new Set(sicht.inseln.filter((i) => i.besitzer === sicht.ich).map((i) => i.id));
  const summe = new Map<Ware, number>();
  weg.hergestellt.forEach((waren, insel) => {
    if (!eigene.has(insel)) return;
    for (const [w, n] of Object.entries(waren) as [Ware, number][]) summe.set(w, (summe.get(w) ?? 0) + n);
  });
  const liste = [...summe.entries()].filter(([, n]) => n >= 1).sort((a, b) => b[1] - a[1]);
  const plus = weg.taler[sicht.ich] ?? 0;
  return (
    <Blatt
      titel={t('brosiedler.weg.titel')}
      unterzeile={tf('brosiedler.weg.dauer', { dauer: dauer(abwesend) })}
      bild={<AktionSymbol name="schnell" groesse={44} />}
      onSchliessen={onWeiter}
      fuss={
        <button type="button" className={stil.hauptknopf} style={{ width: '100%' }} onClick={onWeiter}>
          <AktionSymbol name="hafen" groesse={24} /> {t('brosiedler.weg.weiter')}
        </button>
      }
    >
      {abwesend > weg.sekunden + 60 && <p className={stil.leise}>{t('brosiedler.weg.gekappt')}</p>}
      {plus < 1 && liste.length === 0 ? (
        <p>{t('brosiedler.weg.nichts')}</p>
      ) : (
        <>
          {plus >= 1 && (
            <Abschnitt titel={t('brosiedler.weg.taler')}>
              <div className={stil.grossZahl}>
                <Muenze groesse={30} /> +{taler(plus)}
              </div>
            </Abschnitt>
          )}
          {liste.length > 0 && (
            <Abschnitt titel={t('brosiedler.weg.hergestellt')}>
              <div className={stil.wegZahlen}>
                {liste.map(([w, n]) => (
                  <span key={w}>
                    <WarenSymbol ware={w} groesse={30} nackt /> {menge(n)}
                  </span>
                ))}
              </div>
            </Abschnitt>
          )}
        </>
      )}
    </Blatt>
  );
}
