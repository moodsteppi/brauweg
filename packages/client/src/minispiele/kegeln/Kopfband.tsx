/**
 * Kopf, Dran-Schild, Wechselbanner und Zeitbalken der Kegel-Partie
 * (Testrunde 05.12.2026, Robin: „oben die Namen sind nicht angepasst und wie
 * eben in Tafelrunde fehlen die Gegner-Anzeigen, wenn sie dran sind,
 * Rundenbeginn, Timer unten, Rahmen“).
 *
 * **Gemalte Teile** (runder Knopf, Plakette, Timer-Medaille, Spielerschild)
 * sind die von Tafelrunde neu unter `/tafelrunde/neu/ui/` — dieselben wie im
 * Golf-Kopfband, als CSS-Hintergrund, kein `<img>` auf eine Datei, die fehlen
 * könnte.
 *
 * **Bis acht Spieler ohne Überlauf bei 375 px:** Die Schilder stehen im Raster
 * mit höchstens vier Spalten (wie Golf). Vorher lief eine einzige Zeile über
 * den Rand, ab dem dritten Namen war abgeschnitten.
 *
 * Gerechnet wird hier nichts: Stand, Durchgang und Frist kommen fertig aus
 * der `Lage` des Aufrufers.
 */
import { useEffect, useRef, useState } from 'react';
import { t } from '../../i18n';
import { tf, tn } from '../../i18n/einsetzen';

/** Unter so vielen Sekunden wird die Medaille rot (wie im Golf). */
const KNAPP_S = 10;

/** Sekunden bis zur Frist, jede Viertelsekunde. Am Schlüssel `frist` (CLAUDE.md). */
function useRestzeit(frist: number | null): number | null {
  const [rest, setRest] = useState<number | null>(null);
  useEffect(() => {
    if (frist === null) { setRest(null); return; }
    const tick = () => setRest(Math.max(0, Math.ceil((frist - Date.now()) / 1000)));
    tick();
    const uhr = window.setInterval(tick, 250);
    return () => window.clearInterval(uhr);
  }, [frist]);
  return rest;
}

/** Profilbild oder der erste Buchstabe — ein kaputtes Bild fällt auf den Buchstaben zurück. */
export function Gesicht({ name, bild, farbe, klasse }: { name: string; bild: string | null | undefined; farbe: string; klasse: string }): React.JSX.Element {
  const [kaputt, setKaputt] = useState<string | null>(null);
  const ring = { '--kg-ring': farbe } as React.CSSProperties;
  if (bild && bild !== kaputt) return <img className={klasse} style={ring} src={bild} alt="" onError={() => setKaputt(bild)} />;
  return <span className={klasse} style={ring} data-ersatz="" aria-hidden="true">{(name.trim()[0] ?? '?').toUpperCase()}</span>;
}

export function Kopfband({ namen, farben, gesamt, amZug, ich, fertig, durchgang, durchgaenge, wurfImDurchgang, frist, standOffen, onStand, onBack, zusatz }: {
  namen: readonly string[];
  farben: readonly string[];
  gesamt: readonly number[];
  amZug: number | null;
  ich: number | null;
  fertig: boolean;
  durchgang: number;
  durchgaenge: number;
  wurfImDurchgang: number;
  frist: number | null;
  standOffen: boolean;
  onStand: () => void;
  onBack: () => void;
  zusatz?: React.ReactNode;
}): React.JSX.Element {
  const rest = useRestzeit(fertig ? null : frist);
  const spalten = Math.max(1, Math.min(4, namen.length));
  return (
    <>
      <div className="kg-kopfzeile">
        <button className="kg-zurueck" onClick={onBack} aria-label={t('tisch.zurueck')}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg></button>
        <div className="kg-plakette">
          <strong>{fertig ? t('kegeln.ende.vorbei') : tf('kegeln.durchgangVon', { n: durchgang, von: durchgaenge })}</strong>
          {!fertig && <small>{tf('kegeln.wurf', { n: Math.max(0, wurfImDurchgang) + 1 })}</small>}
        </div>
        {rest !== null && <span className="kg-uhr" role="timer" aria-label={tn('kegeln.rest', rest)} data-knapp={rest <= KNAPP_S ? '' : undefined}>{rest}</span>}
        {zusatz}
        <button className="kg-zurueck kg-stand-knopf" onClick={onStand} aria-expanded={standOffen} aria-label={t('kegeln.stand.zeigen')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M5 6h14M5 12h14M5 18h9" /></svg>
        </button>
      </div>
      <button className="kg-schilder" style={{ '--kg-spalten': spalten } as React.CSSProperties} onClick={onStand} aria-label={t('kegeln.stand.zeigen')}>
        {namen.map((n, i) => (
          <span key={i} className="kg-schild" data-dran={i === amZug && !fertig ? '' : undefined} data-ich={i === ich ? '' : undefined}>
            <i style={{ background: farben[i] }} aria-hidden="true" />
            <span className="kg-schild-name">{i === ich ? t('tisch.online.du') : n}</span>
            <b>{gesamt[i] ?? 0}</b>
          </span>
        ))}
      </button>
    </>
  );
}

/** Wer gerade wirft — groß mit Bild unter dem Kopf, damit man auch die Gegner sieht. */
export function DranSchild({ name, bild, farbe, ichDran, status }: { name: string; bild: string | null | undefined; farbe: string; ichDran: boolean; status: string }): React.JSX.Element {
  return (
    <div className="kg-dran" role="status" aria-live="polite" data-ich={ichDran ? '' : undefined}>
      <Gesicht name={name} bild={bild} farbe={farbe} klasse="kg-dran-bild" />
      <span className="kg-dran-text"><b>{ichDran ? t('tisch.online.du') : name}</b><small>{status}</small></span>
    </div>
  );
}

/**
 * Die eigene Zugzeit läuft schon, während noch Würfe der anderen zu sehen
 * sind. Sie steht unten beim Vorspulen: Die Medaille oben gehört dem, der
 * gerade wirft. `tippbar`: Im Schnelllauf ändert Tippen nichts, dann steht es
 * auch nicht da.
 */
export function GleichDran({ frist, tippbar }: { frist: number; tippbar: boolean }): React.JSX.Element | null {
  const rest = useRestzeit(frist);
  if (rest === null) return null;
  return (
    <p className="kg-vorspulen kg-gleich">
      <b role="timer" data-knapp={rest <= KNAPP_S ? '' : undefined}>{tn('kegeln.gleichDran', rest)}</b>
      {tippbar && <span>{t('kegeln.vorspulen')}</span>}
    </p>
  );
}

/**
 * Banner beim Spielerwechsel und zu Beginn jedes Durchgangs. Es wartet, bis
 * keine Ansage (Strike, Spare) und kein Wurf mehr läuft, damit sich beides
 * nicht überdeckt — der Schlüssel ist `sitz:durchgang`, eine Zeichenkette.
 */
export function useWechselbanner(schluessel: string | null, frei: boolean): { sitz: number; durchgang: number; neuerDurchgang: boolean; n: number } | null {
  const gezeigt = useRef<string | null>(null);
  const letzterDurchgang = useRef(0);
  const zaehler = useRef(0);
  const [banner, setBanner] = useState<{ sitz: number; durchgang: number; neuerDurchgang: boolean; n: number } | null>(null);
  useEffect(() => {
    if (!schluessel || !frei || schluessel === gezeigt.current) return;
    gezeigt.current = schluessel;
    const [sitz, durchgang] = schluessel.split(':').map(Number) as [number, number];
    const neuerDurchgang = durchgang > letzterDurchgang.current;
    letzterDurchgang.current = Math.max(letzterDurchgang.current, durchgang);
    setBanner({ sitz, durchgang, neuerDurchgang, n: ++zaehler.current });
  }, [schluessel, frei]);
  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 1800);
    return () => clearTimeout(t);
  }, [banner]);
  return banner;
}

export function Wechselbanner({ titel, name, bild, farbe, zeile }: { titel: string | null; name: string; bild: string | null | undefined; farbe: string; zeile: string | null }): React.JSX.Element {
  return (
    <div className={`kg-wechsel${zeile ? '' : ' ist-nur-titel'}`} aria-hidden="true">
      {titel && <small>{titel}</small>}
      {zeile && <div className="kg-wechsel-zeile"><Gesicht name={name} bild={bild} farbe={farbe} klasse="kg-wechsel-bild" /><strong>{zeile}</strong></div>}
    </div>
  );
}

/**
 * Der dünne Zeitbalken ganz unten, von voll nach leer bis zur Frist. Die Sicht
 * nennt nur die Frist, nicht die Zugzeit — als voll gilt, was beim ersten
 * Blick noch übrig war (wie in Tafelrunde). Die Medaille oben bleibt die
 * genaue Angabe.
 */
export function Zeitbalken({ frist }: { frist: number | null }): React.JSX.Element | null {
  const [anteil, setAnteil] = useState<number | null>(null);
  useEffect(() => {
    if (frist === null) { setAnteil(null); return; }
    const gesamt = Math.max(1, frist - Date.now());
    const tick = () => setAnteil(Math.max(0, Math.min(1, (frist - Date.now()) / gesamt)));
    tick();
    const uhr = window.setInterval(tick, 250);
    return () => window.clearInterval(uhr);
  }, [frist]);
  if (anteil === null) return null;
  return <div className="kg-zeitbalken" aria-hidden="true"><span style={{ transform: `scaleX(${anteil})` }} data-knapp={anteil < 0.15 ? '' : undefined} /></div>;
}
