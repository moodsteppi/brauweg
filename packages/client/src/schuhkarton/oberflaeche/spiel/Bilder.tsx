/**
 * Alle Bilder der Anzeige, aus Code gezeichnet: dicke Tintenlinie, flache Farbe, keine Schrift im Bild.
 * Jedes füllt ein Feld von 48 × 48 und ist für Vorleser unsichtbar; der Text steht immer daneben.
 */
import type { ReactNode } from 'react';

import type { GeschenkArt, WunschArt, Zeichen } from '@brauweg/schuhkarton-kern/typen';

import { FARBE } from '../../farben';
import type { Tat } from './knopf';

const { tinte, blaugrau, blattgruen, terrakotta, senf, pflaume, creme, papier } = FARBE;

function Bild({ children, art }: { children: ReactNode; art?: string }): ReactNode {
  return <svg className={art ? `sks-bild ${art}` : 'sks-bild'} viewBox="0 0 48 48" aria-hidden="true">{children}</svg>;
}
/** Eine kleine Figur; `x` und `y` sind die Mitte des Kopfes. */
const Kerl = ({ x, y, f = blaugrau }: { x: number; y: number; f?: string }): ReactNode => (
  <g><path d={`M${x - 6} ${y + 18}v-6a6 6 0 0 1 12 0v6Z`} fill={f} /><circle cx={x} cy={y} r="5" fill={creme} /></g>
);
const pfeil = (x: number, y: number, dx: number, dy: number): ReactNode => {
  const l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, sx = x + dx, sy = y + dy;
  return <path d={`M${x} ${y}L${sx} ${sy}M${sx - ux * 6 - uy * 5} ${sy - uy * 6 + ux * 5}L${sx} ${sy}L${sx - ux * 6 + uy * 5} ${sy - uy * 6 - ux * 5}`} />;
};
const Kasten = ({ x, y, b = 18, h = 16, f = senf }: { x: number; y: number; b?: number; h?: number; f?: string }): ReactNode => (
  <rect x={x} y={y} width={b} height={h} rx="2.5" fill={f} />
);
const Hand = (): ReactNode => (
  <path d="M15 27V13a3 3 0 0 1 6 0v9-13a3 3 0 0 1 6 0v13-11a3 3 0 0 1 6 0v12-7a3 3 0 0 1 6 0v13c0 8-5 13-12 13-6 0-9-3-12-8l-6-9c-2-4 3-6 5-3Z" fill={creme} />
);
const Feder = (): ReactNode => <path d="M12 42h24M34 38 14 34l20-5-20-5 20-5-20-5 20-4M14 6h20" />;
const Loeffel = (): ReactNode => <><ellipse cx="16" cy="15" rx="8" ry="10" transform="rotate(-38 16 15)" fill={blaugrau} /><path d="m22 23 18 19" strokeWidth="5" /></>;
const Schalter = ({ an }: { an: boolean }): ReactNode => (
  <><rect x="6" y="14" width="36" height="20" rx="10" fill={an ? blattgruen : papier} /><circle cx={an ? 32 : 16} cy="24" r="6.5" fill={creme} /></>
);

const TAT: Record<Tat, ReactNode> = {
  benutzen: <Hand />,
  verstecken: <><Kerl x={24} y={16} /><path d="M4 28c6-5 10 3 16-1s10 4 24-1v17H4Z" fill={blattgruen} /></>,
  herauskommen: <><Kerl x={16} y={16} /><path d="M4 32c6-4 9 2 14-1s8 2 14 0v11H4Z" fill={blattgruen} />{pfeil(30, 18, 13, 0)}</>,
  ziehen: <><Kasten x={26} y={18} b={18} h={22} /><Kerl x={13} y={16} />{pfeil(26, 9, -16, 0)}<path d="M19 30h7" /></>,
  loslassen: <><Kasten x={27} y={18} b={17} h={22} /><Kerl x={11} y={16} /><path d="m20 24 3-3m-3 9h3m-3 6 3 3" /></>,
  tragen: <><Kasten x={13} y={5} b={22} h={13} /><Kerl x={24} y={25} /><path d="m18 36-5-16m17 16 5-16" /></>,
  ablegen: <><Kasten x={13} y={26} b={22} h={14} />{pfeil(24, 5, 0, 15)}<path d="M6 43h36" /></>,
  seil: <><path d="M14 10c12-8 26 0 20 8s-24 2-22 12 18 8 22 2" fill="none" strokeWidth="9" /><path d="M14 10c12-8 26 0 20 8s-24 2-22 12 18 8 22 2" fill="none" stroke={senf} strokeWidth="4" /></>,
  feder: <Feder />,
  loeffel: <Loeffel />,
  essen: <><path d="M6 24h36c0 10-7 17-18 17S6 34 6 24Z" fill={terrakotta} /><path d="M17 17c-4-4 4-6 0-11m8 11c-4-4 4-6 0-11m8 11c-4-4 4-6 0-11" /></>,
  ausruhen: <><path d="M5 21h7v9h24v-9h7v18H5Z" fill={terrakotta} /><path d="M12 30V17a4 4 0 0 1 4-4h16a4 4 0 0 1 4 4v13" fill={terrakotta} /><path d="M28 3h8l-8 6h8" strokeWidth="2.5" /></>,
  zudecken: <><Kasten x={12} y={22} b={24} h={19} f={papier} /><path d="M6 34V19c0-6 6-9 18-9s18 3 18 9v15l-6-4-6 4-6-4-6 4-6-4Z" fill={pflaume} /></>,
  anschalten: <Schalter an />,
  ausschalten: <Schalter an={false} />,
  graben: <><path d="M4 32h10c1 7 5 10 10 10s9-3 10-10h10" /><path d="M36 4 26 18" strokeWidth="5" /><path d="m21 15 9 6c-1 7-6 11-13 11-1-7 0-13 4-17Z" fill={blaugrau} /></>,
  klettern: <><path d="M13 44V5m20 39V5M13 13h20M13 23h20M13 33h20" /><path d="M40 20V6m-4 5 4-5 4 5" /></>,
  stapeln: <><Kasten x={9} y={29} b={30} h={14} f={terrakotta} /><Kasten x={14} y={16} b={20} h={13} />{pfeil(24, 2, 0, 9)}</>,
  einsteigen: <><path d="M7 25h34v18H7Z" fill={senf} /><path d="m7 25-4-8m38 8 4-8" />{pfeil(24, 3, 0, 16)}</>,
  aussteigen: <><path d="M7 25h34v18H7Z" fill={senf} /><path d="m7 25-4-8m38 8 4-8" />{pfeil(24, 20, 0, -16)}</>,
  zappeln: <><circle cx="24" cy="12" r="6" fill={creme} /><path d="M18 34V25a6 6 0 0 1 12 0v9Z" fill={blaugrau} /><path d="m18 26-8-7m20 7 8-7M20 34l-6 8m14-8 6 8M5 28c-2 3-2 6 0 9m38-9c2 3 2 6 0 9" /></>,
};
export const TatBild = ({ tat }: { tat: Tat }): ReactNode => <Bild>{TAT[tat]}</Bild>;

/** Die vier Gesten, die der Knopf anbietet. Der Kern kennt mehr, vier sind mit dem Daumen noch blind zu treffen. */
export const GESTEN = ['hierher', 'ziehen', 'leise', 'achtung'] as const satisfies readonly Zeichen[];
export type Geste = (typeof GESTEN)[number];
const GESTE: Record<Geste, ReactNode> = {
  hierher: <><path d="M24 43C15 32 11 26 11 18a13 13 0 0 1 26 0c0 8-4 14-13 25Z" fill={blattgruen} /><circle cx="24" cy="18" r="5" fill={creme} /></>,
  ziehen: <><Kerl x={12} y={15} f={blaugrau} /><Kerl x={36} y={15} f={terrakotta} /><path d="M18 26h12" strokeWidth="4" />{pfeil(33, 42, -18, 0)}</>,
  leise: <><circle cx="24" cy="24" r="19" fill={creme} /><path d="M15 19h.1M33 19h.1" strokeWidth="5" /><path d="M17 32c4-3 10-3 14 0" /><path d="M24 42V26" strokeWidth="8" /><path d="M24 42V26" stroke={senf} strokeWidth="3.5" /></>,
  achtung: <><path d="M24 5 45 42H3Z" fill={terrakotta} /><path d="M24 18v11" strokeWidth="5" /><path d="M24 36h.1" strokeWidth="5.5" /></>,
};
export const GestenBild = ({ geste }: { geste: Geste }): ReactNode => <Bild>{GESTE[geste]}</Bild>;
export const Sprechblase = (): ReactNode => <Bild><path d="M8 8h32a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H25L14 43v-9H8a4 4 0 0 1-4-4V12a4 4 0 0 1 4-4Z" fill={creme} /><path d="M15 21h.1M24 21h.1M33 21h.1" strokeWidth="5" /></Bild>;

const WUNSCH: Record<WunschArt, ReactNode> = {
  weich: <path d="M8 12c8 3 24 3 32 0 4-1 5 3 3 5-2 5-2 9 0 14 2 3 0 6-3 5-8-3-24-3-32 0-3 1-5-2-3-5 2-5 2-9 0-14-2-2-1-6 3-5Z" fill={pflaume} />,
  spielen: <><rect x="6" y="20" width="22" height="22" rx="4" fill={creme} /><path d="M13 27h.1M21 35h.1" strokeWidth="5" /><circle cx="33" cy="15" r="10" fill={terrakotta} /><path d="M24 12c6 3 12 3 18 0" /></>,
  warm: <><path d="M24 4c2 9 13 13 13 25a13 13 0 0 1-26 0c0-6 4-8 5-14 4 2 5 5 5 7 3-4 4-10 3-18Z" fill={terrakotta} /><path d="M24 41c-4 0-6-3-6-6 0-4 4-5 6-9 2 4 6 5 6 9 0 3-2 6-6 6Z" fill={senf} strokeWidth="2" /></>,
  geraeusch: <><path d="M5 18h9l11-9v30l-11-9H5Z" fill={blaugrau} /><path d="M32 17c4 4 4 10 0 14m6-20c8 7 8 19 0 26" /></>,
  sitzen: <><path d="M13 5v38M13 27h22v16" /><path d="M11 5h7v18h-7Z" fill={senf} /><rect x="11" y="22" width="26" height="7" rx="2" fill={senf} /></>,
  staerkung: <><path d="M24 15c-5-5-17-2-17 10 0 10 7 18 12 18 2 0 3-1 5-1s3 1 5 1c5 0 12-8 12-18 0-12-12-15-17-10Z" fill={terrakotta} /><path d="M24 15c0-5 1-8 4-10" /><path d="M29 10c3-4 7-4 10-3-1 4-5 6-10 3Z" fill={blattgruen} strokeWidth="2" /></>,
  schoen: <><path d="M24 26v18m0-5c-6 0-9-3-10-7 6 0 9 2 10 7Z" fill={blattgruen} /><g fill={senf}><circle cx="24" cy="8" r="5.5" /><circle cx="15" cy="15" r="5.5" /><circle cx="33" cy="15" r="5.5" /><circle cx="18" cy="24" r="5.5" /><circle cx="30" cy="24" r="5.5" /></g><circle cx="24" cy="16.5" r="5" fill={terrakotta} /></>,
};
export const WunschBild = ({ wunsch }: { wunsch: WunschArt }): ReactNode => <Bild>{WUNSCH[wunsch]}</Bild>;

const DING: Record<GeschenkArt, ReactNode> = {
  decke: <><path d="M5 14 37 8l6 25-32 8Z" fill={pflaume} /><path d="m7 21 32-6m-30 13 32-7" stroke={senf} /><path d="m11 41-1 4m8-6v4m8-6v4m8-6v4m8-6 1 4" strokeWidth="2" /></>,
  sofa: <><path d="M9 25V15a5 5 0 0 1 5-5h20a5 5 0 0 1 5 5v10" fill={terrakotta} /><path d="M24 10v17" /><path d="M4 23a4 4 0 0 1 8 0v6h24v-6a4 4 0 0 1 8 0v15H4Z" fill={terrakotta} /><path d="M10 38v5m28-5v5" /></>,
  suppe: <><path d="M5 25h38c0 10-7 17-19 17S5 35 5 25Z" fill={senf} /><path d="M10 25c4-3 24-3 28 0" fill={terrakotta} /><path d="M18 17c-4-4 4-6 0-11m10 11c-4-4 4-6 0-11" /></>,
  fernseher: <><rect x="5" y="14" width="38" height="26" rx="4" fill={senf} /><rect x="10" y="19" width="21" height="16" rx="3" fill={blaugrau} /><path d="M37 22h.1M37 30h.1" strokeWidth="5" /><path d="m16 4 8 10 8-10M12 40v4m24-4v4" /></>,
  ball: <><circle cx="24" cy="24" r="18" fill={terrakotta} /><path d="M8 17c10 7 22 7 32 0M8 31c10-7 22-7 32 0" /></>,
  teppich: <><path d="M9 11h30v26H9Z" fill={blaugrau} /><path d="M15 17h18v14H15Z" fill={papier} /><path d="M9 14H4m5 7H4m5 7H4m5 7H4m35-21h5m-5 7h5m-5 7h5m-5 7h5" strokeWidth="2" /></>,
  wecker: <><path d="M6 13a7 7 0 0 1 10-7M42 13a7 7 0 0 0-10-7" fill={senf} /><circle cx="24" cy="26" r="15" fill={creme} /><path d="M24 17v9l6 4M14 38l-4 5m24-5 4 5" /></>,
  pappfigur: <><circle cx="24" cy="11" r="7" fill={papier} /><path d="M14 38V25a10 7 0 0 1 20 0v13Z" fill={blaugrau} /><path d="M24 38v5m-9 1h18M20 11h.1m7.9 0h.1" /><path d="m30 38 7 6" /></>,
};
export const DingBild = ({ ding }: { ding: GeschenkArt }): ReactNode => <Bild>{DING[ding]}</Bild>;

export const Lupenbild = (): ReactNode => <Bild><circle cx="20" cy="20" r="14" fill={blaugrau} /><path d="M13 18a8 8 0 0 1 6-6" stroke={creme} /><path d="m31 31 12 12" strokeWidth="6" /></Bild>;
export const Paketbild = (): ReactNode => <Bild><rect x="7" y="20" width="34" height="23" rx="3" fill={terrakotta} /><rect x="4" y="13" width="40" height="9" rx="3" fill={terrakotta} /><path d="M24 13v30" stroke={senf} strokeWidth="5" /><path d="M24 12C14 12 13 3 18 4c4 0 6 8 6 8s2-8 6-8c5-1 4 8-6 8Z" fill={senf} /></Bild>;
/** Haus auf der Kante, Kiste mit Zitterstrichen, Wand mit Pfeil nach oben oder unten. */
export const Kippbild = (): ReactNode => <Bild><path d="m6 25 26-13 9 18-26 13Z" fill={terrakotta} /><path d="m19 19 9 18" /><path d="M8 13C14 5 24 3 33 6" />{pfeil(28, 4, 9, 4)}</Bild>;
export const Schuettelbild = (): ReactNode => <Bild><g transform="rotate(-10 24 26)"><Kasten x={12} y={16} b={24} h={21} /><path d="M12 23h24M24 16v7" /></g><path d="M5 14c-3 5-3 10 0 15m38-10c3 5 3 10 0 15" /></Bild>;
export const Wandbild = ({ hoch }: { hoch: boolean }): ReactNode => <Bild><path d="M6 44V26m36 18V26M4 44h40" /><Kasten x={9} y={hoch ? 5 : 21} b={30} h={18} f={blaugrau} />{hoch ? pfeil(24, 42, 0, -13) : pfeil(24, 3, 0, 13)}</Bild>;
export const Zurueckbild = (): ReactNode => <Bild><path d="M40 24H9m12-13L8 24l13 13" strokeWidth="5" /></Bild>;
export const Herzbild = (): ReactNode => <Bild><path d="M24 41C11 32 5 25 5 17a10 10 0 0 1 19-4 10 10 0 0 1 19 4c0 8-6 15-19 24Z" fill={terrakotta} /></Bild>;
export const Menuebild = (): ReactNode => <Bild art="sk-menuebild"><path d="M8 14h32M8 24h32M8 34h32" strokeWidth="5" /></Bild>;
/** Lautsprecher in derselben Strichart wie das Menübild; stumm mit Kreuz statt Wellen. */
export const Tonbild = ({ stumm }: { stumm: boolean }): ReactNode => <Bild art="sk-tonbild"><path d="M5 18h8l11-9v30l-11-9H5Z" strokeWidth="5" /><path d={stumm ? 'm33 18 11 12m0-12L33 30' : 'M32 17c4 4 4 10 0 14m6-20c8 7 8 19 0 26'} strokeWidth="5" /></Bild>;
export const Haken = (): ReactNode => <Bild art="sk-haken"><circle cx="24" cy="24" r="20" fill={blattgruen} /><path d="m14 25 7 7 14-16" strokeWidth="5" /></Bild>;

/** Die drei Augen unterscheiden sich in der Form: Blick zur Seite, zu, weit offen. */
export function Auge({ art }: { art: 'weg' | 'schlaeft' | 'wach' }): ReactNode {
  return (
    <Bild art="sk-auge">
      {art === 'schlaeft' ? <><path d="M5 22c8 12 30 12 38 0" fill={creme} /><path d="m9 29-4 5m13-1-2 6m14-6 2 6m7-10 4 5" /></>
        : art === 'weg' ? <><path d="M4 24c10-15 30-15 40 0-10 15-30 15-40 0Z" fill={creme} /><circle cx="35" cy="24" r="6" fill={tinte} /></>
          : <><circle cx="24" cy="26" r="17" fill={creme} /><circle cx="24" cy="26" r="7" fill={tinte} /><path d="M24 4v-1M8 8 7 7m33 1 1-1" strokeWidth="4" /></>}
    </Bild>
  );
}
