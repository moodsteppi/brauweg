import { useState } from 'react';

import {
  BUCH,
  EINTRAEGE,
  type Eintrag,
  buchPreis,
  buchStufe,
  type FaehigkeitArt,
  poolGroesse,
  type Rang,
  VERKAUF_ANTEIL,
  type Kennzahl,
  MAX_MANUFAKTUR,
  offlineMs,
  type ManufakturStand,
  type Menge,
  type Ziel,
  ausbauVorschau,
  arbeiter,
  faehigkeitBereit,
  MAX_PRESSEN,
  MAX_RENOVIERUNG,
  hoechsterOrt,
  renovierVorschau,
  renovierung,
  kannUmziehen,
  einstellPreis,
  einstellenLeistbar,
  platzVon,
  stationVon,
} from '@brauweg/manufaktur-kern';

import { t } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import { HbBlatt } from '../screens/HbBlatt';
import { abzeichenBild, buchBild, faehigkeitBild, siegelBild, sternBild, manufakturBild, medaillonBild, meisterBild } from './bilder';
import { aufzaehlung, faehigkeitText, manufakturName, rangName, stationKennung, stationName, zusammen } from './namen';
import { dauer, gezeigt, kurz, proSekunde, sekunden, talerText } from './zahlen';

const MENGEN: Menge[] = [1, 10, 50, 'max'];

/**
 * „Es fehlen … Taler" am gesperrten Knopf. Aufgerundet, weil `kurz` abrundet:
 * Fehlte weniger als ein Taler, stand dort „Es fehlen 0 Taler". Der kleine
 * Abzug ist die Toleranz, mit der auch der Kern bezahlen laesst — ohne ihn
 * machte Gleitkomma aus 60 fehlenden Talern 61.
 */
function fehltText(betrag: number): string {
  const n = Math.max(1, Math.ceil(betrag - 1e-9));
  return tn('manufaktur.fehlen', n, { n: kurz(n) });
}

function kennwert(k: Pick<Kennzahl, 'einheit'>, wert: number): string {
  return k.einheit === 'sekunden' ? sekunden(wert) : kurz(wert);
}

/** Alle Stationen in der Reihenfolge der Kette, von oben nach unten. */
export function alleZiele(stand: ManufakturStand): Ziel[] {
  return [{ art: 'versand' }, { art: 'paternoster' }, ...stand.pressen.map((_, index) => ({ art: 'presse' as const, index }))];
}

/**
 * Das Upgrade-Blatt: oeffnet sich beim Tipp auf ein Schild. Hauptzeile ist
 * die Leistung pro Sekunde vorher → nachher; darunter nur, was sich sonst noch
 * aendert. „Leistung pro Sekunde" allein sagte nicht, was da gezaehlt wird
 * (Rueckmeldung 23.10.2026): Gemeint ist immer der Warenwert in Talern, aber
 * er entsteht an der Presse, faehrt im Paternoster und wird am Wagen verkauft
 * — deshalb eigene Texte je Station (`manufaktur.haupt.…`). Die Kaufmengen zeigen ihren Preis, und es gibt genau einen
 * Kaufen-Knopf — gold, wenn bezahlbar, sonst mit dem, was noch fehlt.
 */
export function UpgradeBlatt({
  stand,
  ziel,
  onKaufen,
  onClose,
}: {
  stand: ManufakturStand;
  ziel: Ziel;
  onKaufen: (menge: Menge) => void;
  onClose: () => void;
}): React.JSX.Element {
  const [menge, setMenge] = useState<Menge>(1);
  const v = ausbauVorschau(stand, ziel, menge);
  const balken = v.meilenstein;
  // Nur Zeilen, die sich sichtbar aendern — eine Zeile „4 → 4" ist Laerm.
  const zeilen = v.kennzahlen.filter((k) => kennwert(k, k.vorher) !== kennwert(k, k.nachher));
  const fehlt = Math.max(0, v.kosten - stand.taler);
  const amEnde = v.neueStufe <= v.stufe;
  return (
    <HbBlatt titel={stationName(ziel)} onClose={onClose} klasse="is-klein">
      <div className="mf-blatt">
        <div className="mf-blatt-kopf">
          <img className="mf-medaillon" src={medaillonBild(ziel.art)} alt="" draggable={false} />
          <p className="mf-blatt-stufe" aria-label={tf('manufaktur.stufe.auf', { a: v.stufe, b: v.neueStufe })}>
            {tf('manufaktur.stufe', { n: v.stufe })} → <b>{v.neueStufe}</b>
          </p>
        </div>
        <div className="mf-hauptzeile">
          <small>{t(`manufaktur.haupt.${ziel.art}`)}</small>
          <span>
            {proSekunde(v.leistung.vorher)} → <b>{proSekunde(v.leistung.nachher)}</b>
          </span>
          <em>{t(`manufaktur.haupt.${ziel.art}.text`)}</em>
        </div>
        {zeilen.length > 0 && (
          <dl className="mf-kennzahlen">
            {zeilen.map((k) => (
              <div key={k.einheit}>
                <dt>{t(`manufaktur.kennzahl.${ziel.art}.${k.einheit}`)}</dt>
                <dd>
                  {kennwert(k, k.vorher)} → <b>{kennwert(k, k.nachher)}</b>
                </dd>
              </div>
            ))}
          </dl>
        )}
        {balken && (
          <div className="mf-meilenstein">
            <span>
              {/* Neue Arbeiter gibt es nur bis Stufe 100 — danach waere der Satz gelogen. */}
              {tf(ziel.art === 'presse' && arbeiter(balken.bis) > arbeiter(v.stufe) ? 'manufaktur.ausbau.meilenstein.arbeiter' : 'manufaktur.ausbau.meilenstein', { n: balken.bis })}
            </span>
            <span className="mf-fortschritt" aria-label={tf('manufaktur.stufe.von', { a: v.stufe, b: balken.bis })}>
              <i style={{ width: `${((v.stufe - balken.von) / (balken.bis - balken.von)) * 100}%` }} />
            </span>
          </div>
        )}
        {/* Rabatt-Meister wirkt: der Kniff „rein, viel kaufen, zuruecktauschen" soll man sehen. */}
        {v.rabatt > 0 && (
          <p className="mf-rabatt" role="status">
            {tf('manufaktur.ausbau.rabatt', { n: Math.round(v.rabatt * 100), zeit: bereitIn(v.rabattBis - (stand.zeit ?? 0)) })}
          </p>
        )}
        <div className="mf-mengen" role="radiogroup" aria-label={t('manufaktur.ausbau.menge')}>
          {MENGEN.map((m) => {
            const option = ausbauVorschau(stand, ziel, m);
            return (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={menge === m}
                className={`mf-menge${menge === m ? ' is-an' : ''}${option.leistbar ? ' is-leistbar' : ''}`}
                onClick={() => setMenge(m)}
              >
                <b>{m === 'max' ? `${t('manufaktur.ausbau.max')}${option.neueStufe > option.stufe ? ` +${option.neueStufe - option.stufe}` : ''}` : `x${m}`}</b>
                <small>{option.neueStufe > option.stufe ? kurz(option.kosten) : '-'}</small>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className={`hb-kn is-haupt is-breit mf-kaufen${v.leistbar ? ' is-gold' : ' is-gedaempft'}`}
          disabled={!v.leistbar}
          onClick={() => onKaufen(menge)}
        >
          {amEnde ? (
            t('manufaktur.ausbau.hoechste')
          ) : v.leistbar ? (
            <>
              {t('manufaktur.ausbau.kaufen')} · <i className="mf-taler" aria-hidden="true" />{' '}
              {v.rabatt > 0 && <s className="mf-alter-preis">{kurz(v.kostenOhneRabatt)}</s>} {kurz(v.kosten)}
            </>
          ) : (
            fehltText(fehlt)
          )}
        </button>
      </div>
    </HbBlatt>
  );
}

function bereitIn(ms: number): string {
  const rest = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')}`;
}

/**
 * Das Meister-Blatt (Phase 1, 24.10.2026): je Station der zugewiesene Meister
 * mit Rang, Faehigkeit, Countdown und Ausloesen, darunter der Pool mit
 * Zuweisen und Verkaufen, zuletzt Einstellen mit Preis. Aus der Welt (Tipp
 * auf einen Platz) zeigt es nur die eine Station, aus der Leiste alle.
 */
export function MeisterBlatt({
  onSchule,
  stand,
  jetzt,
  markiert,
  onEinstellen,
  onFaehigkeit,
  onZuweisen,
  onVerkaufen,
  onClose,
}: {
  stand: ManufakturStand;
  jetzt: number;
  markiert?: Ziel;
  onEinstellen: (ziel: Ziel) => void;
  onFaehigkeit: (ziel: Ziel) => void;
  onZuweisen: (ziel: Ziel, id: number) => void;
  onVerkaufen: (ziel: Ziel, id: number) => void;
  onSchule: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const ziele = markiert ? [markiert] : alleZiele(stand);
  return (
    <HbBlatt titel={markiert ? stationName(markiert) : t('manufaktur.leiste.meister')} onClose={onClose} klasse="is-klein">
      <div className="mf-blatt">
        <button type="button" className="hb-kn is-gold is-breit" onClick={onSchule}>{t('manufaktur.meister.schule')}</button>
        {!markiert && (
          <p className="hb-text mf-blatt-hinweis">
            {t('manufaktur.meister.hinweis')}
          </p>
        )}
        {ziele.map((z) => (
          <MeisterAbschnitt
            key={stationKennung(z)}
            stand={stand}
            ziel={z}
            jetzt={jetzt}
            mitTitel={!markiert}
            onEinstellen={onEinstellen}
            onFaehigkeit={onFaehigkeit}
            onZuweisen={onZuweisen}
            onVerkaufen={onVerkaufen}
          />
        ))}
      </div>
    </HbBlatt>
  );
}

function MeisterAbschnitt({
  stand,
  ziel,
  jetzt,
  mitTitel,
  onEinstellen,
  onFaehigkeit,
  onZuweisen,
  onVerkaufen,
}: {
  stand: ManufakturStand;
  ziel: Ziel;
  jetzt: number;
  mitTitel: boolean;
  onEinstellen: (ziel: Ziel) => void;
  onFaehigkeit: (ziel: Ziel) => void;
  onZuweisen: (ziel: Ziel, id: number) => void;
  onVerkaufen: (ziel: Ziel, id: number) => void;
}): React.JSX.Element {
  const s = stationVon(stand, ziel)!;
  const platz = platzVon(stand, ziel);
  const zugewiesen = platz.pool.find((m) => m.id === platz.zugewiesen);
  const andere = platz.pool.filter((m) => m.id !== platz.zugewiesen);
  const preis = einstellPreis(stand, ziel);
  const voll = platz.pool.length >= poolGroesse(stand);
  const leistbar = einstellenLeistbar(stand, ziel);
  const wirkt = jetzt < s.faehigkeitBis;
  const bereit = faehigkeitBereit(s, jetzt);
  return (
    <section className="mf-meister-abschnitt" aria-label={stationName(ziel)}>
      {mitTitel && <h3>{stationName(ziel)}</h3>}
      {zugewiesen ? (
        <div className={`mf-meister-karte is-zugewiesen${wirkt ? ' is-wirkt' : ''}`}>
          <MeisterBild ziel={ziel} rang={zugewiesen.rang} />
          <span className="mf-meisterliste-text">
            <strong>
              {rangName(zugewiesen.rang)} <FaehigkeitZeichen art={zugewiesen.art} />
            </strong>
            <small>{faehigkeitText(stand, ziel.art, zugewiesen.rang, zugewiesen.art)}</small>
            <small className={wirkt ? 'is-wirkt' : undefined}>
              {wirkt ? tf('manufaktur.meister.wirktNoch', { zeit: bereitIn(s.faehigkeitBis - jetzt) }) : bereit ? t('manufaktur.meister.bereit') : tf('manufaktur.meister.bereitIn', { zeit: bereitIn(s.abklingenBis - jetzt) })}
            </small>
          </span>
          <button type="button" className={`hb-kn${bereit ? ' is-gold' : ''}`} disabled={!bereit} onClick={() => onFaehigkeit(ziel)}>
            {t('manufaktur.meister.ausloesen')}
          </button>
        </div>
      ) : (
        <p className="hb-text mf-meister-leer">{t('manufaktur.meister.keiner')}</p>
      )}
      {andere.length > 0 && (
        <ul className="mf-meister-pool">
          {andere.map((m) => {
            const pausiert = jetzt < m.abklingenBis;
            return (
              <li key={m.id} className="mf-meister-karte">
                <MeisterBild ziel={ziel} rang={m.rang} />
                <span className="mf-meisterliste-text">
                  <strong>
                    {rangName(m.rang)} <FaehigkeitZeichen art={m.art} />
                  </strong>
                  <small>{faehigkeitText(stand, ziel.art, m.rang, m.art)}</small>
                  {pausiert && <small>{tf('manufaktur.meister.bereitIn', { zeit: bereitIn(m.abklingenBis - jetzt) })}</small>}
                </span>
                <span className="mf-meister-knoepfe">
                  <button type="button" className="hb-kn" onClick={() => onZuweisen(ziel, m.id)}>
                    {t('manufaktur.meister.zuweisen')}
                  </button>
                  <button
                    type="button"
                    className="hb-kn is-leise"
                    onClick={() => onVerkaufen(ziel, m.id)}
                    aria-label={tf('manufaktur.meister.verkaufen.name', { rang: rangName(m.rang), n: kurz(m.preis * VERKAUF_ANTEIL) })}
                  >
                    {tf('manufaktur.meister.verkaufen', { n: kurz(m.preis * VERKAUF_ANTEIL) })}
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <button
        type="button"
        className={`hb-kn is-breit mf-einstellen${leistbar ? ' is-gold' : ''}`}
        disabled={!leistbar}
        onClick={() => onEinstellen(ziel)}
        aria-label={voll ? t('manufaktur.meister.poolVoll') : tf('manufaktur.meister.einstellen.name', { n: kurz(preis) })}
      >
        {voll ? (
          tf('manufaktur.meister.poolVoll.anzahl', { n: poolGroesse(stand) })
        ) : (
          <>
            {t('manufaktur.meister.einstellen')} · <i className="mf-taler" aria-hidden="true" /> {kurz(preis)}
          </>
        )}
      </button>
    </section>
  );
}

/**
 * Bruststueck mit Rang-Ring (Bronze, Silber, Gold). Der Ring steht da, bis
 * die Abzeichen aus outputs/rig2/ kommen (docs/ASSETS-KARTENMANUFAKTUR-RIG2.md).
 */
function MeisterBild({ ziel, rang }: { ziel: Ziel; rang: Rang }): React.JSX.Element {
  return (
    <span className={`mf-meister-bild is-${rang}`}>
      <img src={meisterBild(ziel.art)} alt="" draggable={false} />
      <img className="mf-abzeichen" src={abzeichenBild(rang)} alt="" draggable={false} />
    </span>
  );
}

function FaehigkeitZeichen({ art }: { art: FaehigkeitArt }): React.JSX.Element {
  return <img className="mf-faehigkeit-zeichen" src={faehigkeitBild(art)} alt={t(`manufaktur.zeichen.${art}`)} draggable={false} />;
}

/** Tipp auf die Leerlauf-Anzeige: was offline laeuft und welche Meister fehlen. */
export function LeerlaufBlatt({
  stand,
  ertrag,
  onMeister,
  onClose,
}: {
  stand: ManufakturStand;
  ertrag: number;
  onMeister: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const fehlen = alleZiele(stand).filter((z) => !stationVon(stand, z)!.meister);
  // Ohne Versand- oder Paternoster-Meister kommt offline nichts an;
  // fehlende Pressen-Meister senken den Ertrag nur.
  const kette = fehlen.filter((z) => z.art !== 'presse');
  return (
    <HbBlatt titel={t('manufaktur.leerlauf')} onClose={onClose} klasse="is-klein">
      <div className="mf-blatt">
        {/* Einnahmen werden abgerundet wie ueberall (zahlen.ts) — die Form richtet sich nach der Zahl, die dasteht. */}
        <p className="mf-blatt-stufe">{tn('manufaktur.leerlauf.rate', gezeigt(ertrag), { n: kurz(ertrag) })}</p>
        <p className="hb-text">
          {/* Der Deckel waechst mit der „Laengeren Nachtschicht" — fest „eine Stunde" war danach falsch. */}
          {tn('manufaktur.leerlauf.text', offlineMs(stand) / 3_600_000)}
        </p>
        {kette.length > 0 && (
          <p className="hb-text mf-blatt-warnung">
            {tf('manufaktur.leerlauf.stau', { wer: aufzaehlung(kette.map(stationName)) })}
          </p>
        )}
        {fehlen.length > 0 ? (
          <>
            <p className="hb-text">{tf('manufaktur.leerlauf.fehlen', { wer: fehlen.map((z) => zusammen(stationName(z))).join(', ') })}</p>
            <button type="button" className="hb-kn is-haupt is-breit" onClick={onMeister}>
              {t('manufaktur.leerlauf.ansehen')}
            </button>
          </>
        ) : (
          <p className="hb-text">{t('manufaktur.leerlauf.alle')}</p>
        )}
      </div>
    </HbBlatt>
  );
}

/**
 * Willkommen zurueck: was in der Abwesenheit passiert ist. Liegt das
 * Produzierte weit ueber dem Verkauften, steht die Ware im Stau — dann sagt
 * das Blatt, wo, und fuehrt zu den fehlenden Meistern.
 */
export function WillkommenBlatt({
  stand,
  offline,
  onMeister,
  onClose,
}: {
  stand: ManufakturStand;
  offline: { sekunden: number; taler: number; produziert?: number };
  onMeister: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const produziert = offline.produziert ?? offline.taler;
  const schlafend = ([{ art: 'paternoster' }, { art: 'versand' }] as const).filter((z) => !stand[z.art].meister).map(stationName);
  const stau = produziert > offline.taler * 1.5 && schlafend.length > 0;
  return (
    <HbBlatt titel={t('manufaktur.zurueck')} onClose={onClose} klasse="is-klein">
      <div className="hb-rueckfrage">
        <p className="hb-text">{tf('manufaktur.zurueck.weg', { dauer: dauer(offline.sekunden) })}</p>
        <p className="mf-offline-betrag">
          <i className="mf-taler is-gross" aria-hidden="true" />+{talerText(offline.taler)}
        </p>
        {stau ? (
          <>
            <p className="hb-text mf-blatt-warnung">
              {tn('manufaktur.zurueck.stau', schlafend.length, { menge: kurz(produziert), wer: aufzaehlung(schlafend) })}
            </p>
            <button type="button" className="hb-kn is-haupt is-breit is-gold" onClick={onMeister}>
              {t('manufaktur.zurueck.einstellen')}
            </button>
            <button type="button" className="hb-leise-knopf" onClick={onClose}>
              {t('manufaktur.zurueck.spaeter')}
            </button>
          </>
        ) : (
          <button type="button" className="hb-kn is-haupt is-breit is-gold" onClick={onClose}>
            {t('manufaktur.weiter')}
          </button>
        )}
      </div>
    </HbBlatt>
  );
}

/** Sterne einer Renovierung: gefuellt bis `stufe`, von vier (im Palast darueber eine Zahl). */
function Sterne({ stufe }: { stufe: number }): React.JSX.Element {
  return (
    <span className="mf-sterne" aria-label={tf('manufaktur.sterne', { a: Math.min(stufe, MAX_RENOVIERUNG), b: MAX_RENOVIERUNG })}>
      {Array.from({ length: MAX_RENOVIERUNG }, (_, i) => (
        <img key={i} className={i < stufe ? 'is-voll' : undefined} src={sternBild()} alt="" draggable={false} />
      ))}
      {stufe > MAX_RENOVIERUNG && <b className="mf-jubilaeen">+{stufe - MAX_RENOVIERUNG}</b>}
    </span>
  );
}

/**
 * Das Manufaktur-Blatt (Phase 2): Renovieren mit Stufe, Multiplikator,
 * Preis und Bedingung; Umziehen in einen neuen Ort; Wechseln an einen schon
 * erreichten. Die Warnung „Stufen werden zurueckgesetzt, Meister bleiben"
 * steht direkt am Knopf, die Rueckfrage kommt danach.
 */
export function ManufakturBlatt({
  stand,
  debug,
  onDebug,
  onRenovieren,
  onUmziehen,
  onWechseln,
  onClose,
}: {
  stand: ManufakturStand;
  /** Debug-Ansicht: Anker, Drehpunkte und Bildrate — zum Pruefen gelieferter Teile. */
  debug: boolean;
  onDebug: (an: boolean) => void;
  onRenovieren: () => void;
  onUmziehen: () => void;
  onWechseln: (nach: number) => void;
  onClose: () => void;
}): React.JSX.Element {
  const r = renovierVorschau(stand);
  const voll = !r.istJubilaeum && r.stufe >= MAX_RENOVIERUNG;
  const naechste = stand.manufaktur < MAX_MANUFAKTUR ? stand.manufaktur + 1 : null;
  const neuerOrt = naechste !== null && hoechsterOrt(stand) === stand.manufaktur;
  const fehltPressen = Math.max(0, MAX_PRESSEN - stand.pressen.length);
  const orte = Array.from({ length: hoechsterOrt(stand) }, (_, i) => i + 1);
  // Bei 360 px passt der Titel nicht in eine Zeile: Die Zahl bleibt beim letzten Wort, statt allein darunter zu stehen.
  const titel = `${manufakturName(stand.manufaktur)} · ${stand.manufaktur}/${MAX_MANUFAKTUR}`;
  return (
    <HbBlatt titel={titel.replaceAll(' · ', '\u00a0·\u00a0')} label={titel} onClose={onClose} klasse="is-klein">
      <div className="mf-blatt">
        <section className="mf-renovieren" aria-label={t(r.istJubilaeum ? 'manufaktur.jubilaeum' : 'manufaktur.renovieren')}>
          <span className="mf-umzug-bild" style={{ backgroundImage: `url(${manufakturBild(stand.manufaktur)})` }}>
            <strong>{r.istJubilaeum ? tf('manufaktur.jubilaeum.nummer', { n: r.neueStufe - MAX_RENOVIERUNG }) : t('manufaktur.renovieren')}</strong>
            <Sterne stufe={r.stufe} />
          </span>
          {voll ? (
            <p className="hb-text">{tf('manufaktur.renovieren.voll', { n: kurz(r.faktorVorher) })}</p>
          ) : (
            <>
              <div className="mf-hauptzeile">
                <small>{t('manufaktur.renovieren.dauerhaft')}</small>
                <span>
                  ×{kurz(r.faktorVorher)} → <b>×{kurz(r.faktorNachher)}</b>
                </span>
                <em>
                  {r.siegel > 0 ? (
                    <>
                      {t('manufaktur.renovieren.siegel.davor')} <img className="mf-buch-preis" src={siegelBild()} alt="" /> {tn('manufaktur.renovieren.siegel', r.siegel)}
                    </>
                  ) : (
                    t('manufaktur.renovieren.palast')
                  )}
                </em>
              </div>
              <p className="mf-warnung">{t('manufaktur.renovieren.warnung')}</p>
              <button
                type="button"
                className={`hb-kn is-haupt is-breit${r.leistbar ? ' is-gold' : ' is-gedaempft'}`}
                disabled={!r.leistbar}
                onClick={onRenovieren}
              >
                {!r.moeglich ? (
                  tn('manufaktur.erstPressen', fehltPressen)
                ) : r.leistbar ? (
                  <>
                    {t(r.istJubilaeum ? 'manufaktur.jubilaeum.feiern' : 'manufaktur.renovieren')} · <i className="mf-taler" aria-hidden="true" /> {kurz(r.kosten)}
                  </>
                ) : (
                  fehltText(r.kosten - stand.taler)
                )}
              </button>
            </>
          )}
        </section>

        {neuerOrt && (
          <section className="mf-umziehen" aria-label={t('manufaktur.umziehen')}>
            <span className="mf-umzug-bild" style={{ backgroundImage: `url(${manufakturBild(naechste)})` }}>
              <strong>{manufakturName(naechste)}</strong>
            </span>
            <p className="hb-text">
              {/* Nicht „leistet doppelt so viel": Umziehen geht erst nach dem Renovieren, und dessen Faktor bleibt am alten Ort. */}
              {t('manufaktur.umziehen.text')}
            </p>
            <button
              type="button"
              className={`hb-kn is-haupt is-breit${kannUmziehen(stand) ? ' is-gold' : ''}`}
              disabled={!kannUmziehen(stand)}
              onClick={onUmziehen}
            >
              {kannUmziehen(stand)
                ? t('manufaktur.umziehen')
                : r.stufe < 1
                  ? t('manufaktur.umziehen.erstRenovieren')
                  : tn('manufaktur.erstPressen', fehltPressen)}
            </button>
          </section>
        )}

        {orte.length > 1 && (
          <section className="mf-orte" aria-label={t('manufaktur.orte')}>
            <h3>{t('manufaktur.orte.titel')}</h3>
            <p className="hb-text">{t('manufaktur.orte.text')}</p>
            <ul>
              {orte.map((o) => (
                <li key={o} className={o === stand.manufaktur ? 'is-hier' : undefined}>
                  <span className="mf-orte-text">
                    <strong>{manufakturName(o)}</strong>
                    <Sterne stufe={renovierung(stand, o)} />
                  </span>
                  {o === stand.manufaktur ? (
                    <small>{t('manufaktur.orte.hier')}</small>
                  ) : (
                    <button type="button" className="hb-kn" onClick={() => onWechseln(o)}>
                      {t('manufaktur.orte.hierher')}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <label className="mf-debug">
          <input type="checkbox" checked={debug} onChange={(e) => onDebug(e.target.checked)} /> {t('manufaktur.debug')}
        </label>
      </div>
    </HbBlatt>
  );
}

/** Die Zahl zur Wirkung je Eintrag; der Satz dazu steht als `manufaktur.buch.<eintrag>.wirkung` im Woerterbuch. */
const BUCH_ZAHL: Record<Eintrag, (stufe: number) => number> = {
  nachtschicht: (s) => 1 + s,
  ruf: (s) => 10 * s,
  erfahrene: (s) => 15 * s,
  pausen: (s) => 10 * s,
  feilschen: (s) => 5 * s,
  bewerber: (s) => [5, 8, 12][s]!,
  bautrupps: (s) => 25 * s,
  lager: (s) => 5 + 2 * s,
};

function buchWirkung(e: Eintrag, stufe: number): string {
  return tf(`manufaktur.buch.${e}.wirkung`, { n: BUCH_ZAHL[e](stufe) });
}

/**
 * Das Werkstattbuch (Phase 3): dauerhafte Verbesserungen fuer Siegel. Wird
 * nie zurueckgesetzt — deshalb steht oben, woher Siegel kommen.
 */
export function BuchBlatt({
  stand,
  onKaufen,
  onClose,
}: {
  stand: ManufakturStand;
  onKaufen: (eintrag: Eintrag) => void;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <HbBlatt titel={t('manufaktur.buch')} onClose={onClose} klasse="is-klein">
      <div className="mf-blatt mf-buch">
        <p className="mf-buch-siegel" aria-label={tn('manufaktur.buch.siegel', stand.siegel)}>
          <img src={siegelBild()} alt="" draggable={false} /> {stand.siegel}
          <small>{t('manufaktur.buch.woher')}</small>
        </p>
        <ul className="mf-buch-liste">
          {EINTRAEGE.map((e) => {
            const stufe = buchStufe(stand, e);
            const max = BUCH[e].length;
            const preis = buchPreis(stand, e);
            const name = t(`manufaktur.buch.${e}`);
            const leistbar = preis !== null && stand.siegel >= preis;
            return (
              <li key={e}>
                <img className="mf-buch-zeichen" src={buchBild(e)} alt="" draggable={false} />
                <span className="mf-buch-text">
                  <strong>{name}</strong>
                  <small>
                    {stufe > 0 ? buchWirkung(e, stufe) : t('manufaktur.buch.nochNicht')}
                    {preis !== null && (
                      <>
                        {' → '}
                        <b>{buchWirkung(e, stufe + 1)}</b>
                      </>
                    )}
                  </small>
                  <span className="mf-buch-stufen" aria-label={tf('manufaktur.stufe.von', { a: stufe, b: max })}>
                    {Array.from({ length: max }, (_, i) => (
                      <i key={i} className={i < stufe ? 'is-voll' : undefined} />
                    ))}
                  </span>
                </span>
                <button
                  type="button"
                  className={`hb-kn${leistbar ? ' is-gold' : ''}`}
                  disabled={!leistbar}
                  onClick={() => onKaufen(e)}
                  aria-label={preis === null ? tf('manufaktur.buch.voll.name', { name }) : tn('manufaktur.buch.kaufen', preis, { name })}
                >
                  {preis === null ? (
                    t('manufaktur.buch.voll')
                  ) : (
                    <>
                      <img className="mf-buch-preis" src={siegelBild()} alt="" draggable={false} /> {preis}
                    </>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </HbBlatt>
  );
}
