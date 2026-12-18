/**
 * BroLegends: Startbild, Ladebild und Endbild (Tom, 14.12.2026: „Loading Screen, als auch Final Screen, wenn das
 * Spiel vorbei ist … die Stats mal so ein bisschen anzeigen, quasi wie bei Tab … den Startscreen … ein bisschen
 * netter").
 *
 * - `Kunst`: das große Bild dahinter. Die gemalten Bilder sind bestellt (docs/brolegends-bildbestellung.md,
 *   Bildbestellung 3, Ordner `kunst/`); bis sie da sind, malt das Spiel selbst eine Nacht über dem Eis mit
 *   Nordlicht und zwei Eistürmen, blau gegen rot.
 * - `Logo`: der Schriftzug, gesetzt statt gemalt, damit er auf jedem Gerät scharf ist.
 * - `Ladebild`: solange die Bühne lädt — Schriftzug, Fortschritt und ein Tipp, der wechselt.
 * - `Endbild`: Sieg oder Niederlage, Stand, Spielzeit, Auszeichnungen und darunter dieselbe Gegenüberstellung wie
 *   in der Übersicht auf Tab (`Uebersicht.tsx`).
 *
 * Keine Emojis (docs/BROLEGENDS.md): Zeichen kommen aus `Zeichen.tsx`.
 */

import React, { useEffect, useState } from 'react';

import { kunstUrl } from './bilder';
import { ELEMENTE, ELEMENT_REIHE, elementZeichen } from './kern/elemente';
import { type Held, type Welt } from './kern/welt';
import { useRechner } from './rechner';
import { Siegel } from './Siegel';
import { Seite, Vergleichstafel } from './Uebersicht';
import { Zeichen } from './Zeichen';
import { TEAMFARBE } from './zielhilfe';
import stil from './bildschirme.module.css';
import us from './uebersicht.module.css';

// ---------------------------------------------------------------------------
// Kunst und Logo
// ---------------------------------------------------------------------------

/** Ob das Fenster breiter als hoch ist — für die Wahl zwischen hochkant und quer gemaltem Bild. */
function useQuer(): boolean {
  const frage = '(orientation: landscape)';
  const [quer, setQuer] = useState(() => typeof matchMedia === 'function' && matchMedia(frage).matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const m = matchMedia(frage);
    const neu = (): void => setQuer(m.matches);
    m.addEventListener('change', neu);
    return () => m.removeEventListener('change', neu);
  }, []);
  return quer;
}

/** Die Sterne der gemalten Nacht: fest verteilt, damit das Bild beim Neuzeichnen nicht flackert. */
const STERNE = Array.from({ length: 46 }, (_, i) => ({ x: (i * 97.3) % 400, y: (i * 53.7) % 360, r: 0.6 + ((i * 7) % 5) * 0.25 }));

/** Ein Eisturm als Umriss: Sockel, Schaft, Kristallspitze und ein Kern in der Teamfarbe. */
function Eisturm({ x, farbe, spiegel }: { x: number; farbe: string; spiegel?: boolean }): React.JSX.Element {
  return (
    <g transform={`translate(${x} 0)${spiegel ? ' scale(-1 1)' : ''}`}>
      <ellipse cx="0" cy="612" rx="46" ry="10" fill={farbe} opacity="0.35" className={stil.turmschein} />
      <path d="M-34 612 L-26 570 L26 570 L34 612 Z" fill="#1b2a52" />
      <path d="M-22 572 L-16 470 L16 470 L22 572 Z" fill="#26407a" />
      <path d="M-16 472 L-4 380 L0 352 L6 384 L16 472 Z" fill="#9fdcff" opacity="0.92" />
      <path d="M-4 380 L0 352 L6 384 L2 470 Z" fill="#e6f7ff" opacity="0.8" />
      <path d="M-30 480 L-22 440 L-14 478 Z M14 478 L22 436 L30 480 Z" fill="#7cc6f2" opacity="0.85" />
      <circle cx="0" cy="430" r="9" fill={farbe} className={stil.turmkern} />
    </g>
  );
}

/**
 * Das große Bild hinter Start, Laden und Ende. Ist das gemalte (`kunst/<name>-hoch` oder `-quer`, sonst
 * `kunst/<name>`) da, steht es dort; sonst die gemalte Nacht aus SVG.
 */
export function Kunst({ name, className }: { name: string; className?: string }): React.JSX.Element {
  const quer = useQuer();
  const url = kunstUrl(`${name}-${quer ? 'quer' : 'hoch'}`) ?? kunstUrl(name);
  if (url) return <img className={`${stil.kunst} ${className ?? ''}`} src={url} alt="" draggable={false} />;
  // Quer wird die Nacht dreimal so breit: Die Berge stehen nebeneinander, die Türme rücken auseinander.
  const breite = quer ? 1200 : 400;
  const kacheln = quer ? [0, 400, 800] : [0];
  const dehnen = `scale(${breite / 400} 1)`;
  return (
    <svg className={`${stil.kunst} ${className ?? ''}`} viewBox={`0 0 ${breite} 700`} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="bl-himmel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#070a24" />
          <stop offset="0.45" stopColor="#1b1850" />
          <stop offset="0.8" stopColor="#2c4a8c" />
          <stop offset="1" stopColor="#5d8fc8" />
        </linearGradient>
        <linearGradient id="bl-eis" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#bfe6ff" />
          <stop offset="1" stopColor="#4d7fb8" />
        </linearGradient>
        <filter id="bl-weich" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
      </defs>
      <rect width={breite} height="700" fill="url(#bl-himmel)" />
      {kacheln.map((k) =>
        STERNE.map((s, i) => <circle key={`${k}-${i}`} cx={k + s.x} cy={s.y} r={s.r} fill="#fff" opacity={0.4 + (i % 4) * 0.15} className={i % 5 === 0 ? stil.funkeln : undefined} />),
      )}
      {/* Nordlicht */}
      <g filter="url(#bl-weich)" className={stil.nordlicht} transform={dehnen}>
        <path d="M-40 210 C 60 120, 160 260, 260 150 S 420 120, 460 180" stroke="#5dffb8" strokeWidth="34" fill="none" opacity="0.45" />
        <path d="M-40 260 C 80 200, 200 300, 300 220 S 420 210, 460 240" stroke="#a77bff" strokeWidth="26" fill="none" opacity="0.4" />
      </g>
      {/* Berge hinten und vorn, mit Schneekappen */}
      {kacheln.map((k) => (
        <g key={k} transform={`translate(${k} 0)`}>
          <path d="M0 500 L50 420 L95 470 L150 380 L205 455 L260 395 L320 470 L370 410 L400 450 L400 560 L0 560 Z" fill="#203a72" />
          <path d="M150 380 L170 410 L158 406 L150 420 L140 404 L130 410 Z M260 395 L278 420 L265 417 L258 428 L250 416 L242 420 Z" fill="#dff2ff" opacity="0.85" />
          <path d="M0 560 L40 500 L90 540 L140 495 L200 545 L250 505 L300 548 L350 500 L400 540 L400 620 L0 620 Z" fill="#16295a" />
        </g>
      ))}
      {/* Die beiden Türme, blau gegen rot */}
      <Eisturm x={breite * (quer ? 0.3 : 0.195)} farbe={TEAMFARBE[0]} />
      <Eisturm x={breite * (quer ? 0.7 : 0.805)} farbe={TEAMFARBE[1]} spiegel />
      {/* Das Eis vorn mit dem gefrorenen Fluss */}
      <g transform={dehnen}>
        <path d="M0 606 Q 200 588 400 606 L400 700 L0 700 Z" fill="url(#bl-eis)" />
        <path d="M120 700 Q 190 640 200 604 Q 212 640 280 700 Z" fill="#8fd3ff" opacity="0.55" />
        <path d="M0 640 Q 120 628 170 650 M230 650 Q 300 628 400 640" stroke="#ffffff" strokeWidth="2" opacity="0.5" fill="none" />
      </g>
    </svg>
  );
}

/** Der Schriftzug: golden, mit einem Eiskristall darüber. */
export function Logo({ unter = 'Die Pinguin-Arena', klein }: { unter?: string; klein?: boolean }): React.JSX.Element {
  return (
    <div className={stil.logo} data-klein={klein ? '' : undefined}>
      <svg className={stil.kristall} viewBox="0 0 120 24" aria-hidden="true">
        <path d="M0 12 H44 M76 12 H120" stroke="currentColor" strokeWidth="1.5" />
        <path d="M60 1 L67 12 L60 23 L53 12 Z" fill="currentColor" />
        <path d="M46 12 L50 8 L54 12 L50 16 Z M66 12 L70 8 L74 12 L70 16 Z" fill="currentColor" opacity="0.7" />
      </svg>
      <h1>BroLegends</h1>
      {unter && <p>{unter}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Ladebild
// ---------------------------------------------------------------------------

/** Tipps fürs Warten. `rechner` nur am Rechner, `handy` nur am Handy. */
const TIPPS: readonly { text: string; nur?: 'rechner' | 'handy' }[] = [
  { text: 'Gleiche Elemente verstärken sich: ab zwei gibt es einen Bonus, mit drei und vier die starken.' },
  { text: 'Tab halten zeigt die Übersicht: beide Seiten, alle Zahlen und deinen nächsten Draft.', nur: 'rechner' },
  { text: 'Rechtsklick auf die Minikarte schickt deinen Pinguin quer über die Karte.', nur: 'rechner' },
  { text: 'Shift und Q, E, F oder R setzt einen Punkt, ohne zu suchen.', nur: 'rechner' },
  { text: 'Tipp auf die Minikarte, und dein Pinguin läuft dorthin.', nur: 'handy' },
  { text: 'Der Knopf „Übersicht" zeigt beide Seiten und deinen nächsten Draft.', nur: 'handy' },
  { text: 'Meisterstücke liegen auf 1 bis 4 — manche kann man auslösen.' },
  { text: 'Im Busch sieht dich niemand, außer ein Gegner oder ein Wachposten steht mit drin.' },
  { text: 'Der Eisdrache in der Mitte macht dein ganzes Team stärker.' },
  { text: 'Am Brunnen heilst du dich und kaufst beim Händler.' },
  { text: 'Meisterstücke mit Element zählen wie eine Fähigkeit dieses Elements.' },
  { text: 'Fähigkeiten brauchen einen Moment: Erst holt der Pinguin aus, dann wirkt es. Läufst du aus dem Kreis, trifft es dich nicht.' },
  { text: 'Rote Kreise und Bahnen am Boden gehören dem Gegner. Füllt sich die Fläche, schlägt es ein — raus da.' },
  { text: 'Betäubst du einen Gegner, während er ausholt, bricht sein Wurf ab.' },
  { text: 'Schilde und Sprünge wirken sofort. Siehst du eine Ansage kommen, ist das deine Antwort.' },
];

/**
 * Solange die Bühne lädt: Schriftzug, ein Balken und ein Tipp, der alle paar Sekunden wechselt. Ist sie fertig,
 * läuft der Balken voll und das Bild blendet aus; danach zeichnet es nichts mehr.
 */
export function Ladebild({ geladen, zeile }: { geladen: boolean; zeile?: string }): React.JSX.Element | null {
  const rechner = useRechner();
  const tipps = TIPPS.filter((t) => !t.nur || t.nur === (rechner ? 'rechner' : 'handy'));
  const [nr, setNr] = useState(() => Math.floor(Math.random() * tipps.length));
  const [stand, setStand] = useState(0.06);
  const [weg, setWeg] = useState(false);
  useEffect(() => {
    if (geladen) {
      setStand(1);
      const t = setTimeout(() => setWeg(true), 650);
      return () => clearTimeout(t);
    }
    // Bis die Bühne meldet: langsam auf 92 % zu, nie ganz voll.
    const t = setInterval(() => setStand((s) => s + (0.92 - s) * 0.06), 120);
    return () => clearInterval(t);
  }, [geladen]);
  useEffect(() => {
    const t = setInterval(() => setNr((x) => (x + 1) % tipps.length), 4200);
    return () => clearInterval(t);
  }, [tipps.length]);
  if (weg) return null;
  return (
    <div className={stil.laden} data-fertig={geladen ? '' : undefined} role="status" aria-live="polite" aria-label={geladen ? 'Geladen' : 'Lädt'}>
      <Kunst name="laden" />
      <div className={stil.ladeinhalt}>
        <Logo unter={zeile ?? 'Die Pinguin-Arena'} />
        <ul className={stil.elementreihe} aria-hidden="true">
          {ELEMENT_REIHE.map((e, i) => (
            <li key={e} style={{ animationDelay: `${i * 0.18}s` }}>
              <Siegel gruppe="elemente" name={e} zeichen={elementZeichen(e)} farbe={ELEMENTE[e].farbe} groesse={34} form="rund" lebendig />
            </li>
          ))}
        </ul>
        <div className={stil.balken}>
          <i style={{ width: `${Math.round(stand * 100)}%` }} />
        </div>
        <p className={stil.ladezeile}>{geladen ? 'Bereit' : 'Die Arena friert ein …'}</p>
        <p className={stil.tipp} key={nr}>
          <b>Tipp</b> {tipps[nr % tipps.length]!.text}
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Endbild
// ---------------------------------------------------------------------------

/** Spielzeit als „12:34". */
const uhr = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Auszeichnungen: wer in welcher Wertung vorn lag. Nur, wo es etwas zu zählen gab. */
function auszeichnungen(helden: readonly Held[]): { titel: string; zeichen: string; h: Held; wert: string }[] {
  const bester = (f: (h: Held) => number): Held | null => {
    let b: Held | null = null;
    for (const h of helden) if (f(h) > 0 && (!b || f(h) > f(b))) b = h;
    return b;
  };
  const liste: { titel: string; zeichen: string; h: Held | null; wert: (h: Held) => string }[] = [
    { titel: 'Meiste Kills', zeichen: 'schwerter', h: bester((h) => h.kills), wert: (h) => `${h.kills}` },
    { titel: 'Vasallenjäger', zeichen: 'klinge', h: bester((h) => h.vasallen), wert: (h) => `${h.vasallen}` },
    { titel: 'Goldschatz', zeichen: 'muenze', h: bester((h) => h.verdient), wert: (h) => `${Math.floor(h.verdient)}` },
    { titel: 'Drachentöter', zeichen: 'drache', h: bester((h) => h.drachen), wert: (h) => `${h.drachen}` },
    { titel: 'Lagerräumer', zeichen: 'kraft', h: bester((h) => h.lager), wert: (h) => `${h.lager}` },
  ];
  return liste.filter((x): x is typeof x & { h: Held } => x.h !== null).map((x) => ({ titel: x.titel, zeichen: x.zeichen, h: x.h, wert: x.wert(x.h) }));
}

export interface EndbildProps {
  welt: Welt;
  /** Sitz dieses Geräts. */
  ich: number;
  sieg: boolean | null;
  grund: string;
  /** Kills: eigenes Team, Gegner (online meldet sie der Server). */
  kills: readonly [number, number];
  onNochmal?: () => void;
  onZurueck: () => void;
  zurueckText?: string;
}

/** Das Ende: großes Urteil oben, darunter alles wie auf Tab — wer was gekauft, gewählt und geschafft hat. */
export function Endbild({ welt: w, ich, sieg, grund, kills, onNochmal, onZurueck, zurueckText = 'Zurück' }: EndbildProps): React.JSX.Element {
  const rechner = useRechner();
  const h = w.helden[ich]!;
  const team = h.team;
  const meine = w.helden.filter((x) => x.team === team);
  const gegner = w.helden.filter((x) => x.team !== team);
  const ehren = auszeichnungen(w.helden);
  const art = sieg === null ? 'gleich' : sieg ? 'sieg' : 'niederlage';
  return (
    <div className={stil.ende} data-art={art} role="dialog" aria-label={sieg === null ? 'Unentschieden' : sieg ? 'Sieg' : 'Niederlage'}>
      <header className={stil.endkopf}>
        <Kunst name={sieg === false ? 'niederlage' : 'sieg'} className={stil.endkunst} />
        <div className={stil.urteil}>
          <p className={stil.grund}>{grund}</p>
          <h1>{sieg === null ? 'Unentschieden' : sieg ? 'Sieg!' : 'Niederlage'}</h1>
          <div className={stil.endstand}>
            <span style={{ color: TEAMFARBE[team as 0 | 1] }}>
              {kills[0]}
              <small>{meine.length > 1 ? 'dein Team' : 'du'}</small>
            </span>
            <i>:</i>
            <span style={{ color: TEAMFARBE[(1 - team) as 0 | 1] }}>
              {kills[1]}
              <small>{gegner.length > 1 ? 'Gegner' : (gegner[0]?.name ?? 'Gegner')}</small>
            </span>
          </div>
          <p className={stil.spielzeit}>Spielzeit {uhr(w.zeit)}</p>
        </div>
      </header>

      {ehren.length > 0 && (
        <ul className={stil.ehren}>
          {ehren.map((e) => (
            <li key={e.titel} style={{ '--team': TEAMFARBE[e.h.team as 0 | 1] } as React.CSSProperties}>
              <Zeichen name={e.zeichen} />
              <span>
                <small>{e.titel}</small>
                <b>
                  {e.h.name}
                  {e.h.sitz === ich ? ' (du)' : ''} · {e.wert}
                </b>
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className={`${us.spalten} ${stil.endspalten}`}>
        <div className={us.seiten}>
          {meine.map((x) => (
            <Seite key={x.sitz} h={x} du={x === h} breit={rechner} />
          ))}
        </div>
        <Vergleichstafel welt={w} team={team} />
        <div className={us.seiten}>
          {gegner.map((x) => (
            <Seite key={x.sitz} h={x} du={false} breit={rechner} />
          ))}
        </div>
      </div>

      <footer className={stil.endfuss}>
        {onNochmal && (
          <button type="button" className={stil.nochmal} onClick={onNochmal}>
            Noch eine Runde
          </button>
        )}
        <button type="button" className={stil.endzurueck} onClick={onZurueck}>
          {zurueckText}
        </button>
      </footer>
    </div>
  );
}
