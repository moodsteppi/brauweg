/**
 * Das Spiel im Glas: Auf der Scheibe leuchtet eine Stelle auf, ein Ring zieht sich um sie zusammen. Wer genau dann tippt, wenn er sitzt,
 * schlägt einen Sprung hinein. Fehlerlos kommt man ein Viertel früher heraus; wie viele Sekunden es schon sind, steht oben rechts.
 *
 * Die Karte liegt dort, wo sonst die zum Knacken liegt, und benimmt sich wie sie (knackspiel/): Gewertet wird im Server, gezeigt sofort.
 * Kommt Hilfe von außen, macht sie dem großen Knopf zum Mittippen Platz.
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type PointerEvent, type ReactNode } from 'react';

import type { Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT, KNACKFELD } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { zahl } from '../../../i18n/format';
import { FARBE } from '../../farben';
import { fuehle } from '../../oberflaeche/fuehlbar';
import '../knackspiel/knackspiel.css';
import { useTasten } from '../knackspiel/tasten';
import { aufBuehne, useBilder } from '../minispiele/Buehne';
import { Glasbuch, type Glasstelle } from './glasbuch';

/** Halbmesser der Stelle, so weit außen erscheint der Ring, und so weit daneben (Einheiten der Karte) darf der Finger landen. */
const HALB = 25, RING = 40, DANEBEN = 62;
const KARTE = { x: 0, y: 0, ...KNACKFELD };

/** Ein Sprung im Glas, immer derselbe zu derselben Nummer. */
function sprung(nr: number, [x, y]: Stelle, stark: boolean): string {
  let zug = '';
  for (let s = 0; s < 7; s++) {
    const w = (s / 7) * 2 * Math.PI + nr * 1.7, lang = (stark ? 1 : 0.6) * (30 + ((s * 13 + nr * 29) % 26)), knick = (s + nr) % 2 ? 0.3 : -0.3;
    zug += `M${x} ${y}L${(x + Math.cos(w + knick) * lang * 0.5).toFixed(1)} ${(y + Math.sin(w + knick) * lang * 0.5).toFixed(1)}L${(x + Math.cos(w) * lang).toFixed(1)} ${(y + Math.sin(w) * lang).toFixed(1)}`;
  }
  return zug;
}

export interface GlaskarteProps { stelle: Glasstelle; zeit: () => number; schicke: (stelle: number, um: number) => void }

export function Glaskarte({ stelle, zeit, schicke }: GlaskarteProps): ReactNode {
  const feld = useRef<HTMLDivElement>(null), ringe = useRef<SVGGElement>(null), schickt = useRef(schicke), [, zeichne] = useReducer((n: number) => n + 1, 0);
  schickt.current = schicke;
  // Einen Takt nach, wie beim Knacken: Der Server wertet keinen Schlag für später als seinen letzten Takt.
  const uhr = useCallback(() => zeit() - DT, [zeit]);
  const buch = useMemo(() => new Glasbuch((nr, um) => schickt.current(nr, um)), []);
  useMemo(() => buch.sicht(stelle, uhr()), [buch, stelle, uhr]);

  const [regung, setRegung] = useState<{ art: 'genau' | 'gut' | 'daneben'; nr: number; seit: number } | null>(null);
  useEffect(() => { if (!regung) return; const weg = setTimeout(() => setRegung(null), 700); return () => clearTimeout(weg); }, [regung]);
  const schlage = (nr?: number): void => {
    const um = uhr(), ziel = nr ?? buch.ziele(um)[0]?.nr, urteil = buch.schlage(um, ziel);
    if (urteil === 'nichts' || ziel === undefined) return;
    fuehle(urteil === 'daneben' ? 'gesperrt' : urteil === 'genau' ? 'halten' : 'druck');
    setRegung({ art: urteil, nr: ziel, seit: um });
  };
  useTasten((was) => { if (was === 'druck') schlage(); }, () => undefined);

  const ziele = buch.ziele(uhr()), spiel = buch.spiel()!, gezeigt = useRef('');
  const kennung = (um: number): string => `${buch.ziele(um).map((z) => `${z.nr}${z.jetzt ? '!' : ''}`).join()} ${buch.vorbei(um)}`;
  gezeigt.current = kennung(uhr());
  useBilder(() => {
    const um = uhr();
    // Was kommt, gilt und geht, zeichnet React; den Ring bewegt jedes Bild selbst.
    if (kennung(um) !== gezeigt.current) { zeichne(); return; }
    buch.ziele(um).forEach((z, i) => ringe.current?.children[i]?.querySelector('.skg-ring')?.setAttribute('r', (HALB + RING * Math.max(0, z.rest)).toFixed(1)));
  });

  const tippe = (e: PointerEvent): void => {
    if (e.button > 0) return;
    e.preventDefault();
    const o = aufBuehne(feld.current!.getBoundingClientRect(), e.clientX, e.clientY, KARTE);
    const nah = buch.ziele(uhr()).map((z) => ({ nr: z.nr, weit: Math.hypot(z.x - o.x, z.y - o.y) })).filter((z) => z.weit <= DANEBEN).sort((a, b) => a.weit - b.weit)[0];
    if (nah) schlage(nah.nr);
  };
  const vorbei = buch.vorbei(uhr()), gespart = buch.gespart(), satz = regung ? `schuhkarton.jagd.glas.${regung.art}` : vorbei ? 'schuhkarton.jagd.glas.vorbei' : 'schuhkarton.jagd.glas.tipp';
  return (
    <div className="skk skg" data-art="glas" role="group" aria-label={t('schuhkarton.jagd.glas.name')} data-regung={regung ? `${regung.art}${regung.nr % 2}` : undefined} onPointerDown={tippe} onContextMenu={(e) => e.preventDefault()}>
      <header>
        <p role="status">{t(satz)}</p>
        {gespart > 0.05 && <b className="skg-gespart">{tf('schuhkarton.jagd.glas.gespart', { n: zahl(gespart, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })}</b>}
      </header>
      <div ref={feld} className="skk-spiel">
        <svg className="skk-bild" viewBox={`0 0 ${KNACKFELD.b} ${KNACKFELD.h}`} aria-hidden="true">
          <rect className="skg-scheibe" x="1.5" y="1.5" width={KNACKFELD.b - 3} height={KNACKFELD.h - 3} rx="16" />
          <path d="M22 118 74 18h26L48 118Zm44 0L118 18h9L75 118Z" fill={FARBE.creme} fillOpacity="0.55" />
          {spiel.stellen.map((s, nr) => (spiel.schlaege[nr] ? <g key={nr} className="skg-sprung"><path d={sprung(nr, s, spiel.schlaege[nr] === 1)} stroke={FARBE.creme} strokeWidth="6" /><path d={sprung(nr, s, spiel.schlaege[nr] === 1)} stroke={FARBE.tinte} strokeWidth="2.4" /></g> : null))}
          <g ref={ringe}>
            {ziele.map((z) => (
              <g key={z.nr} className="skg-ziel" data-jetzt={z.jetzt || undefined}>
                <circle cx={z.x} cy={z.y} r={HALB} />
                <path d={`M${z.x - 9} ${z.y}h18M${z.x} ${z.y - 9}v18`} />
                <circle className="skg-ring" cx={z.x} cy={z.y} r={HALB + RING * Math.max(0, z.rest)} />
              </g>
            ))}
          </g>
        </svg>
      </div>
      <kbd>{t('schuhkarton.jagd.knack.taste.leer')}</kbd>
      <span className="skg-reihe" aria-hidden="true">{spiel.stellen.map((_, nr) => { const s = spiel.schlaege[nr]; return <i key={nr} data-wert={s === null || s === undefined ? undefined : s === 1 ? 'genau' : s > 0 ? 'gut' : 'daneben'} />; })}</span>
    </div>
  );
}
