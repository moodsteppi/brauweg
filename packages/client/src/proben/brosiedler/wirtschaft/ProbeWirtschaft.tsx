import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';

import stil from './wirtschaft.module.css';
import {
  BETRIEBSARTEN,
  ENDWAREN,
  KETTE,
  NAMEN,
  WARENNAMEN,
  WERTE,
  kopiereWerte,
  simuliere,
  type Minutenwert,
  type Ware,
  type Werte,
} from './wirtschaft';

/**
 * Brosiedler, Wirtschafts-Probe (`/probe/brosiedler?fall=wirtschaft`).
 *
 * Zeigt die Simulation aus `wirtschaft.ts` als Kurven und lässt jede Zahl aus
 * `WERTE` direkt ändern. Jede Änderung rechnet sofort neu, damit man das
 * Gefühl für eine Stellschraube bekommt, ohne neu zu bauen. Gespeichert wird
 * nichts: Wer gute Werte findet, trägt sie in `WERTE` ein.
 */

const DAUERN = [30, 60, 120] as const;

/**
 * Reihenfarben: die dunklen Stufen der Referenzpalette, in fester Reihenfolge.
 * Gegen den Kartengrund #241c15 geprüft (Farbsehschwäche-Abstand mindestens
 * 8,4, Kontrast mindestens 3:1). Wer eine Farbe tauscht, prüft neu — zwei
 * Waren, die gleich aussehen, machen die Lagerkurve wertlos.
 */
const FARBEN = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#0ca30c'] as const;

/** Die Waren, die man im Lager sehen will: was die Bewohner essen und tragen, und die Baustoffe. */
const LAGERWAREN: Ware[] = ['fisch', 'most', 'brot', 'kleidung', 'holz', 'bretter'];

const ganz = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const genau = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });

function minuteText(minute: number): string {
  const m = Math.floor(minute);
  const s = Math.round((minute - m) * 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Werte lesen und schreiben über einen Pfad
// ---------------------------------------------------------------------------

type Pfad = readonly string[];

function liesWert(werte: Werte, pfad: Pfad): number {
  let ort: unknown = werte;
  for (const teil of pfad) ort = (ort as Record<string, unknown>)[teil];
  return ort as number;
}

/** Ändert eine Zahl in einer Kopie — `werte` selbst bleibt, sonst rechnet `useMemo` nie neu. */
function mitWert(werte: Werte, pfad: Pfad, zahl: number): Werte {
  const neu = kopiereWerte(werte);
  let ort = neu as unknown as Record<string, unknown>;
  for (const teil of pfad.slice(0, -1)) ort = ort[teil] as Record<string, unknown>;
  ort[pfad[pfad.length - 1]] = zahl;
  return neu;
}

// ---------------------------------------------------------------------------
// Zahlfeld
// ---------------------------------------------------------------------------

/**
 * Ein Zahlfeld mit eigenem Text. Gebunden an die Zahl selbst ließe sich
 * „0,“ oder ein leeres Feld nicht tippen: Jede Zwischenstufe würde sofort zur
 * Zahl und zurück, und das Komma verschwände unter dem Finger.
 */
function Zahlfeld({
  werte,
  pfad,
  name,
  onWerte,
}: {
  werte: Werte;
  pfad: Pfad;
  name: string;
  onWerte: (neu: Werte) => void;
}): React.JSX.Element {
  const wert = liesWert(werte, pfad);
  const [text, setText] = useState(String(wert));
  useEffect(() => {
    // Nur nachziehen, wenn die Zahl von außen kam (Zurücksetzen), nicht beim Tippen.
    setText((alt) => (Number(alt.replace(',', '.')) === wert ? alt : String(wert)));
  }, [wert]);
  const geaendert = liesWert(WERTE, pfad) !== wert;
  return (
    <input
      className={geaendert ? `${stil.zahl} ${stil.geaendert}` : stil.zahl}
      type="text"
      inputMode="decimal"
      aria-label={name}
      title={geaendert ? `Vorgabe: ${genau.format(liesWert(WERTE, pfad))}` : undefined}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const zahl = Number(e.target.value.trim().replace(',', '.'));
        if (e.target.value.trim() !== '' && Number.isFinite(zahl)) onWerte(mitWert(werte, pfad, zahl));
      }}
      onBlur={() => setText(String(wert))}
    />
  );
}

// ---------------------------------------------------------------------------
// Liniendiagramm (eigenes SVG, keine Bibliothek)
// ---------------------------------------------------------------------------

interface Linie {
  name: string;
  farbe: string;
  werte: number[];
}

/** Runde Teilung für die y-Achse: 1, 2, 2,5 oder 5 mal eine Zehnerpotenz. */
function teilung(spanne: number): number {
  if (!(spanne > 0)) return 1;
  const grob = spanne / 4;
  const potenz = 10 ** Math.floor(Math.log10(grob));
  for (const f of [1, 2, 2.5, 5, 10]) if (f * potenz >= grob) return f * potenz;
  return 10 * potenz;
}

/** Breite des Elements in Pixeln, damit die Schrift im SVG nicht mit der Fläche schrumpft. */
function useBreite(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [breite, setBreite] = useState(600);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const beobachter = new ResizeObserver(([eintrag]) => setBreite(Math.max(240, Math.round(eintrag.contentRect.width))));
    beobachter.observe(el);
    return () => beobachter.disconnect();
  }, []);
  return [ref, breite];
}

const HOEHE = 220;

function Liniendiagramm({
  titel,
  linien,
  format,
  referenz,
  direkt,
}: {
  titel: string;
  linien: Linie[];
  format: (zahl: number) => string;
  referenz?: { wert: number; text: string };
  /** Namen am Linienende — nur bei wenigen Linien, sonst überlappen sie. */
  direkt: boolean;
}): React.JSX.Element {
  const [ref, breite] = useBreite();
  const [aktiv, setAktiv] = useState<number | null>(null);
  const punkte = linien[0]?.werte.length ?? 0;
  const ende = punkte - 1;

  const links = 46;
  const rechts = direkt ? 78 : 14;
  const oben = 12;
  const unten = 26;
  const flaecheB = Math.max(1, breite - links - rechts);
  const flaecheH = HOEHE - oben - unten;

  const alle = linien.flatMap((l) => l.werte);
  if (referenz) alle.push(referenz.wert);
  const groesster = Math.max(1, ...alle);
  const kleinster = Math.min(0, ...alle);
  const schritt = teilung(groesster - kleinster);
  const yMax = Math.ceil(groesster / schritt) * schritt;
  const yMin = Math.floor(kleinster / schritt) * schritt;
  const x = (i: number): number => links + (punkte > 1 ? (i / (punkte - 1)) * flaecheB : 0);
  const y = (v: number): number => oben + (1 - (v - yMin) / (yMax - yMin || 1)) * flaecheH;

  const yMarken: number[] = [];
  for (let v = yMin; v <= yMax + schritt / 2; v += schritt) yMarken.push(v);
  // Markenabstand nach Pixeln, nicht nach Minuten: 120 Minuten in 20er-Schritten
  // passen am PC, am Handy stießen „100“ und „120 min“ zusammen.
  const xSchritt = [5, 10, 20, 30, 60].find((m) => (m / Math.max(1, ende)) * flaecheB >= 44) ?? 60;
  const xMarken: number[] = [];
  for (let m = 0; m < ende; m += xSchritt) if (x(ende) - x(m) >= 52) xMarken.push(m);
  if (ende > 0) xMarken.push(ende);

  // Namen am Ende auseinanderschieben, damit zwei ähnliche Endwerte lesbar bleiben.
  const etiketten = linien
    .map((l) => ({ name: l.name, farbe: l.farbe, y: y(l.werte[punkte - 1] ?? 0) }))
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < etiketten.length; i++) {
    if (etiketten[i].y - etiketten[i - 1].y < 14) etiketten[i].y = etiketten[i - 1].y + 14;
  }

  const waehle = (e: React.PointerEvent<SVGRectElement>): void => {
    const rahmen = e.currentTarget.getBoundingClientRect();
    const anteil = (e.clientX - rahmen.left) / Math.max(1, rahmen.width);
    setAktiv(Math.min(punkte - 1, Math.max(0, Math.round(anteil * (punkte - 1)))));
  };

  const zusammenfassung = `${titel}: ${linien.map((l) => `${l.name} ${format(l.werte[ende] ?? 0)}`).join(', ')} nach ${ende} Minuten`;

  return (
    <figure className={stil.karte}>
      <figcaption className={stil.kartenKopf}>
        <h2>{titel}</h2>
        {linien.length > 1 && (
          <ul className={stil.legende}>
            {linien.map((l) => (
              <li key={l.name}>
                <span className={stil.strich} style={{ background: l.farbe }} />
                {l.name}
              </li>
            ))}
          </ul>
        )}
      </figcaption>
      <div ref={ref} className={stil.diagramm}>
        <svg width={breite} height={HOEHE} role="img" aria-label={zusammenfassung}>
          {yMarken.map((v) => (
            <g key={v}>
              <line
                x1={links}
                x2={links + flaecheB}
                y1={y(v)}
                y2={y(v)}
                className={v === 0 ? stil.nulllinie : stil.gitter}
              />
              <text x={links - 6} y={y(v)} dy="0.32em" textAnchor="end" className={stil.achse}>
                {format(v)}
              </text>
            </g>
          ))}
          {/* Die Einheit hängt an der letzten Marke: Als eigenes Wort am Rand stieß sie mit der „60“ zusammen. */}
          {xMarken.map((m) => (
            <text key={m} x={x(m)} y={HOEHE - 8} textAnchor={m === ende ? 'end' : 'middle'} className={stil.achse}>
              {m === ende ? `${m} min` : m}
            </text>
          ))}
          {referenz && (
            <g>
              <line
                x1={links}
                x2={links + flaecheB}
                y1={y(referenz.wert)}
                y2={y(referenz.wert)}
                className={stil.referenz}
              />
              <text x={links + flaecheB - 4} y={y(referenz.wert) - 4} textAnchor="end" className={stil.achse}>
                {referenz.text}
              </text>
            </g>
          )}
          {linien.map((l) => (
            <path
              key={l.name}
              d={l.werte.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')}
              fill="none"
              stroke={l.farbe}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          {direkt &&
            etiketten.map((e) => (
              <g key={e.name}>
                <line x1={links + flaecheB + 6} x2={links + flaecheB + 14} y1={e.y} y2={e.y} stroke={e.farbe} strokeWidth={2} />
                <text x={links + flaecheB + 18} y={e.y} dy="0.32em" className={stil.etikett}>
                  {e.name}
                </text>
              </g>
            ))}
          {aktiv !== null && (
            <g>
              <line x1={x(aktiv)} x2={x(aktiv)} y1={oben} y2={oben + flaecheH} className={stil.fadenkreuz} />
              {linien.map((l) => (
                <circle key={l.name} cx={x(aktiv)} cy={y(l.werte[aktiv] ?? 0)} r={4} fill={l.farbe} className={stil.punkt} />
              ))}
            </g>
          )}
          {/* Die Trefferfläche ist die ganze Zeichenfläche: Am Handy trifft niemand eine 2-px-Linie. */}
          <rect
            x={links}
            y={0}
            width={flaecheB}
            height={HOEHE - unten}
            fill="transparent"
            style={{ touchAction: 'pan-y' }}
            onPointerMove={waehle}
            onPointerDown={waehle}
            onPointerLeave={() => setAktiv(null)}
          />
        </svg>
        {aktiv !== null && (
          <div
            className={stil.tooltip}
            style={aktiv > ende / 2 ? { right: breite - x(aktiv) + 10 } : { left: x(aktiv) + 10 }}
          >
            <strong>Minute {aktiv}</strong>
            {linien.map((l) => (
              <span key={l.name}>
                <span className={stil.strich} style={{ background: l.farbe }} />
                {l.name} <b>{format(l.werte[aktiv] ?? 0)}</b>
              </span>
            ))}
          </div>
        )}
      </div>
    </figure>
  );
}

// ---------------------------------------------------------------------------
// Tabellen der Stellschrauben
// ---------------------------------------------------------------------------

function Kostenzellen({
  werte,
  pfad,
  name,
  onWerte,
}: {
  werte: Werte;
  pfad: Pfad;
  name: string;
  onWerte: (neu: Werte) => void;
}): React.JSX.Element {
  return (
    <>
      {(['taler', 'holz', 'bretter'] as const).map((teil) => (
        <td key={teil}>
          <Zahlfeld werte={werte} pfad={[...pfad, teil]} name={`${name}: ${teil}`} onWerte={onWerte} />
        </td>
      ))}
    </>
  );
}

/** Einzelwerte, die in keine Zeile einer Tabelle passen. */
const REGELN: { titel: string; felder: { pfad: Pfad; name: string }[] }[] = [
  {
    titel: 'Start',
    felder: [
      { pfad: ['start', 'taler'], name: 'Taler' },
      { pfad: ['start', 'lager', 'fisch'], name: 'Fisch im Lager' },
      { pfad: ['start', 'lager', 'most'], name: 'Most im Lager' },
      { pfad: ['start', 'lager', 'holz'], name: 'Holz im Lager' },
      { pfad: ['start', 'lager', 'bretter'], name: 'Bretter im Lager' },
      { pfad: ['lagerMax'], name: 'Lager höchstens je Ware' },
    ],
  },
  {
    titel: 'Aufstieg und Zufriedenheit',
    felder: [
      { pfad: ['aufstieg', 'versorgungsschwelle'], name: 'Versorgungsschwelle (0–1)' },
      { pfad: ['aufstieg', 'dauer'], name: 'Voll versorgt für Aufstieg (s)' },
      { pfad: ['zufriedenheit', 'start'], name: 'Zufriedenheit neuer Häuser (0–1)' },
      { pfad: ['zufriedenheit', 'anstieg'], name: 'Anstieg je Minute' },
      { pfad: ['zufriedenheit', 'abfall'], name: 'Abfall je Minute bei Mangel' },
      { pfad: ['zufriedenheit', 'steuerGrund'], name: 'Steuer auch bei null (Anteil)' },
    ],
  },
  {
    titel: 'Bauplan-Bot',
    felder: [
      { pfad: ['bot', 'takt'], name: 'Handelt alle … Sekunden' },
      { pfad: ['bot', 'marge'], name: 'Marge auf den Verbrauch' },
      { pfad: ['bot', 'reserveHaus'], name: 'Reserve vor neuem Haus (Taler)' },
      { pfad: ['bot', 'reserveBetrieb'], name: 'Reserve vor neuem Betrieb (Taler)' },
      { pfad: ['bot', 'baustoffGrund'], name: 'Baustoffe je Minute (Grund)' },
      { pfad: ['bot', 'baustoffJeBewohner'], name: 'Baustoffe je Bewohner und Minute' },
      { pfad: ['bot', 'vorgriff'], name: 'Vorgriff: Hütten als Bürger zählen' },
      { pfad: ['bot', 'vorhut'], name: 'Vorhut: Aufstiege ohne Ketten' },
      { pfad: ['talerKnapp'], name: 'Kasse gilt als eng unter (Taler)' },
    ],
  },
];

function Stellschrauben({ werte, onWerte }: { werte: Werte; onWerte: (neu: Werte) => void }): React.JSX.Element {
  return (
    <section className={stil.abschnitt}>
      <div className={stil.abschnittKopf}>
        <h2>Stellschrauben</h2>
        <button type="button" className={stil.knopf} onClick={() => onWerte(kopiereWerte(WERTE))}>
          Zurücksetzen
        </button>
      </div>
      <p className={stil.hinweis}>Geänderte Felder leuchten. Jede Änderung rechnet sofort neu.</p>

      <h3>Betriebe</h3>
      <div className={stil.tabelleRahmen}>
        <table className={stil.tabelle}>
          <thead>
            <tr>
              <th>Betrieb</th>
              <th>Ware</th>
              <th>Takte (s)</th>
              <th>Unterhalt/min</th>
              <th>Bau Taler</th>
              <th>Holz</th>
              <th>Bretter</th>
            </tr>
          </thead>
          <tbody>
            {BETRIEBSARTEN.map((art) => {
              const { ware, rohstoff } = KETTE[art];
              return (
                <tr key={art}>
                  <th scope="row">{NAMEN[art].name}</th>
                  <td className={stil.leise}>
                    {rohstoff ? `${WARENNAMEN[rohstoff]} → ` : ''}
                    {WARENNAMEN[ware]}
                  </td>
                  <td>
                    <Zahlfeld werte={werte} pfad={['betriebe', art, 'takte']} name={`${NAMEN[art].name}: Takte`} onWerte={onWerte} />
                  </td>
                  <td>
                    <Zahlfeld werte={werte} pfad={['betriebe', art, 'unterhalt']} name={`${NAMEN[art].name}: Unterhalt`} onWerte={onWerte} />
                  </td>
                  <Kostenzellen werte={werte} pfad={['betriebe', art, 'bau']} name={NAMEN[art].name} onWerte={onWerte} />
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h3>Wohnen und Dienste</h3>
      <div className={stil.tabelleRahmen}>
        <table className={stil.tabelle}>
          <thead>
            <tr>
              <th>Gebäude</th>
              <th>Unterhalt/min</th>
              <th>Taler</th>
              <th>Holz</th>
              <th>Bretter</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Hütte bauen</th>
              <td className={stil.leise}>–</td>
              <Kostenzellen werte={werte} pfad={['huette', 'bau']} name="Hütte" onWerte={onWerte} />
            </tr>
            <tr>
              <th scope="row">Aufstieg zum Fachwerkhaus</th>
              <td className={stil.leise}>–</td>
              <Kostenzellen werte={werte} pfad={['aufstieg', 'kosten']} name="Aufstieg" onWerte={onWerte} />
            </tr>
            {(['marktplatz', 'kapelle'] as const).map((dienst) => (
              <tr key={dienst}>
                <th scope="row">{NAMEN[dienst].name}</th>
                <td>
                  <Zahlfeld
                    werte={werte}
                    pfad={['dienste', dienst, 'unterhalt']}
                    name={`${NAMEN[dienst].name}: Unterhalt`}
                    onWerte={onWerte}
                  />
                </td>
                <Kostenzellen werte={werte} pfad={['dienste', dienst, 'bau']} name={NAMEN[dienst].name} onWerte={onWerte} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>Stufen</h3>
      <p className={stil.hinweis}>Verbrauch je Bewohner und Minute, 0 heißt: braucht die Stufe nicht.</p>
      <div className={stil.tabelleRahmen}>
        <table className={stil.tabelle}>
          <thead>
            <tr>
              <th>Stufe</th>
              <th>Bewohner/Haus</th>
              <th>Steuer/Kopf</th>
              {ENDWAREN.map((ware) => (
                <th key={ware}>{WARENNAMEN[ware]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(['bauern', 'buerger'] as const).map((stufe) => {
              const name = stufe === 'bauern' ? 'Bauern' : 'Bürger';
              return (
                <tr key={stufe}>
                  <th scope="row">{name}</th>
                  <td>
                    <Zahlfeld werte={werte} pfad={['stufen', stufe, 'bewohnerJeHaus']} name={`${name}: Bewohner je Haus`} onWerte={onWerte} />
                  </td>
                  <td>
                    <Zahlfeld werte={werte} pfad={['stufen', stufe, 'steuer']} name={`${name}: Steuer`} onWerte={onWerte} />
                  </td>
                  {ENDWAREN.map((ware) => (
                    <td key={ware}>
                      <Zahlfeld
                        werte={werte}
                        pfad={['stufen', stufe, 'verbrauch', ware]}
                        name={`${name}: Verbrauch ${WARENNAMEN[ware]}`}
                        onWerte={onWerte}
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {REGELN.map((gruppe) => (
        <div key={gruppe.titel}>
          <h3>{gruppe.titel}</h3>
          <dl className={stil.regeln}>
            {gruppe.felder.map((feld) => (
              <div key={feld.pfad.join('.')}>
                <dt>{feld.name}</dt>
                <dd>
                  <Zahlfeld werte={werte} pfad={feld.pfad} name={feld.name} onWerte={onWerte} />
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Zahlen als Tabelle (für alle, die keine Kurven lesen wollen)
// ---------------------------------------------------------------------------

function Zahlentabelle({ reihe }: { reihe: Minutenwert[] }): React.JSX.Element {
  const schritt = reihe.length - 1 <= 30 ? 2 : 5;
  const zeilen = reihe.filter((r) => r.minute % schritt === 0 || r.minute === reihe.length - 1);
  return (
    <details className={stil.abschnitt}>
      <summary>Zahlen als Tabelle (alle {schritt} Minuten)</summary>
      <div className={stil.tabelleRahmen}>
        <table className={stil.tabelle}>
          <thead>
            <tr>
              <th>Min.</th>
              <th>Bauern</th>
              <th>Bürger</th>
              <th>Taler</th>
              <th>Taler/min</th>
              {LAGERWAREN.map((w) => (
                <th key={w}>{WARENNAMEN[w]}</th>
              ))}
              <th>Betriebe</th>
            </tr>
          </thead>
          <tbody>
            {zeilen.map((r) => (
              <tr key={r.minute}>
                <th scope="row">{r.minute}</th>
                <td>{r.bauern}</td>
                <td>{r.buerger}</td>
                <td>{ganz.format(r.taler)}</td>
                <td>{ganz.format(r.bilanz)}</td>
                {LAGERWAREN.map((w) => (
                  <td key={w}>{ganz.format(r.lager[w])}</td>
                ))}
                <td>{r.betriebe}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

// ---------------------------------------------------------------------------
// Seite
// ---------------------------------------------------------------------------

export function ProbeWirtschaft(): React.JSX.Element {
  const [dauerIndex, setDauerIndex] = useState(1);
  const [werte, setWerte] = useState<Werte>(() => kopiereWerte(WERTE));
  // Zurückgestellt, damit das Tippen flüssig bleibt, auch wenn 120 Minuten
  // durchgerechnet werden: React zeigt solange die alten Kurven.
  const werteSpaet = useDeferredValue(werte);
  const dauer = DAUERN[dauerIndex];
  const ergebnis = useMemo(() => simuliere(dauer, werteSpaet), [dauer, werteSpaet]);
  const { reihe, ereignisse, kennzahlen } = ergebnis;
  const ende = reihe[reihe.length - 1];

  const bewohner: Linie[] = [
    { name: 'Bauern', farbe: FARBEN[0], werte: reihe.map((r) => r.bauern) },
    { name: 'Bürger', farbe: FARBEN[1], werte: reihe.map((r) => r.buerger) },
  ];
  const taler: Linie[] = [{ name: 'Taler', farbe: FARBEN[3], werte: reihe.map((r) => r.taler) }];
  const lager: Linie[] = LAGERWAREN.map((ware, i) => ({
    name: WARENNAMEN[ware],
    farbe: FARBEN[i],
    werte: reihe.map((r) => r.lager[ware]),
  }));

  return (
    <div className={stil.seite} data-probe-seite="">
      <main className={stil.inhalt}>
        <header className={stil.kopf}>
          <p className={stil.oberzeile}>Brosiedler · Probe</p>
          <h1>Wirtschaft der Stufen 1–2</h1>
          <p className={stil.hinweis}>
            Ein Bauplan-Bot baut wie ein vernünftiger Spieler: Bauern mit Fisch und Most, dann Bürger mit Brot und
            Kleidung. Gerechnet wird jede Spielsekunde, gezeigt jede Minute.
          </p>
        </header>

        <section className={stil.kacheln} aria-label="Kennzahlen">
          <div className={stil.kachel}>
            <span>Erster Aufstieg</span>
            <strong>{kennzahlen.ersterAufstieg === null ? 'keiner' : `Min. ${minuteText(kennzahlen.ersterAufstieg)}`}</strong>
          </div>
          <div className={stil.kachel}>
            <span>Bewohner nach {dauer} min</span>
            <strong>{ganz.format(ende.bewohner)}</strong>
            <small>
              {ende.bauern} Bauern · {ende.buerger} Bürger
            </small>
          </div>
          <div className={stil.kachel}>
            <span>Tiefster Talerstand</span>
            <strong className={kennzahlen.tiefsterTaler < 0 ? stil.minus : undefined}>
              {ganz.format(kennzahlen.tiefsterTaler)}
            </strong>
            <small>bei Min. {minuteText(kennzahlen.tiefsterTalerMinute)}</small>
          </div>
          <div className={stil.kachel}>
            <span>Taler am Ende</span>
            <strong className={ende.taler < 0 ? stil.minus : undefined}>{ganz.format(ende.taler)}</strong>
            <small>
              {ende.bilanz >= 0 ? '+' : ''}
              {ganz.format(ende.bilanz)} je Minute · {ende.betriebe} Betriebe
            </small>
          </div>
        </section>

        <section className={stil.regler}>
          <label htmlFor="wirtschaft-dauer">
            Dauer: <strong>{dauer} Minuten</strong>
          </label>
          <input
            id="wirtschaft-dauer"
            type="range"
            min={0}
            max={DAUERN.length - 1}
            step={1}
            value={dauerIndex}
            onChange={(e) => setDauerIndex(Number(e.target.value))}
          />
          <div className={stil.reglerMarken} aria-hidden="true">
            {DAUERN.map((d) => (
              <span key={d}>{d} min</span>
            ))}
          </div>
        </section>

        <Liniendiagramm titel="Bewohner je Stufe" linien={bewohner} format={(v) => ganz.format(v)} direkt />
        <Liniendiagramm
          titel="Taler"
          linien={taler}
          format={(v) => ganz.format(v)}
          referenz={{ wert: werteSpaet.talerKnapp, text: `eng unter ${ganz.format(werteSpaet.talerKnapp)}` }}
          direkt={false}
        />
        <Liniendiagramm titel="Lager" linien={lager} format={(v) => ganz.format(v)} direkt={false} />

        <section className={stil.abschnitt}>
          <h2>Ereignisse</h2>
          <ol className={stil.ereignisse}>
            {ereignisse.map((e, i) => (
              <li key={`${e.sekunde}-${i}`}>
                <span className={stil.ereignisMinute}>Min. {e.minute}</span>
                {e.text}
              </li>
            ))}
          </ol>
        </section>

        <Zahlentabelle reihe={reihe} />

        <Stellschrauben werte={werte} onWerte={setWerte} />
      </main>
    </div>
  );
}
