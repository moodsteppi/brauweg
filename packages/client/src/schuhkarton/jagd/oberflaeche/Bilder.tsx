/**
 * Alle kleinen Bilder der Fangjagd, aus Code gezeichnet: dicke Tintenlinie, flache Farbe, keine Schrift im Bild.
 * Jedes füllt ein Feld von 48 × 48 und ist für Vorleser unsichtbar; der Text steht immer daneben.
 */
import type { ReactNode } from 'react';

import type { BauwerkArt, SpielArt, TeilArt, Zeichen } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE, MENSCHFARBE } from '../../farben';
import type { TatArt } from './tun';

const { blaugrau, blattgruen, terrakotta, senf, pflaume, creme, papier } = FARBE;
const HOLZ = '#d9a86c', PAPPE = '#c99a63', GLAS = '#cfe5ea';

const Bild = ({ children }: { children: ReactNode }): ReactNode => <svg className="skj-bild" viewBox="0 0 48 48" aria-hidden="true">{children}</svg>;
/** Eine kleine Figur; `x` und `y` sind die Mitte des Kopfes, die Füße stehen 18 tiefer. */
const Kerl = ({ x, y, f = blaugrau }: { x: number; y: number; f?: string }): ReactNode => (
  <g><path d={`M${x - 6} ${y + 18}v-6a6 6 0 0 1 12 0v6Z`} fill={f} /><circle cx={x} cy={y} r="5" fill={creme} /></g>
);
function pfeil(x: number, y: number, dx: number, dy: number): ReactNode {
  const l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, sx = x + dx, sy = y + dy;
  return <path d={`M${x} ${y}L${sx} ${sy}M${sx - ux * 6 - uy * 5} ${sy - uy * 6 + ux * 5}L${sx} ${sy}L${sx - ux * 6 + uy * 5} ${sy - uy * 6 - ux * 5}`} />;
}
const Hand = (): ReactNode => (
  <path d="M15 27V13a3 3 0 0 1 6 0v9-13a3 3 0 0 1 6 0v13-11a3 3 0 0 1 6 0v12-7a3 3 0 0 1 6 0v13c0 8-5 13-12 13-6 0-9-3-12-8l-6-9c-2-4 3-6 5-3Z" fill={creme} />
);
/** Umgedrehtes Einmachglas. */
const Glasform = (): ReactNode => <><path d="M9 43V14a9 9 0 0 1 9-9h12a9 9 0 0 1 9 9v29Z" fill={GLAS} /><path d="M5 43h38" /><path d="M15 15v9" stroke={creme} /></>;
const Hammer = (): ReactNode => <><path d="M20 21 8 40" strokeWidth="8" /><path d="M20 21 8 40" stroke={HOLZ} strokeWidth="3.5" /><path d="m13 10 21 13-5 8L8 18Z" fill={blaugrau} /></>;
const Leiter = (): ReactNode => <path d="M15 44V4m18 40V4M15 12h18M15 22h18M15 32h18" strokeWidth="4" />;

const TEIL: Record<TeilArt, ReactNode> = {
  schnur: <><path d="M12 12c12-9 28 0 22 9s-25 3-23 12 18 8 25 3" strokeWidth="10" /><path d="M12 12c12-9 28 0 22 9s-25 3-23 12 18 8 25 3" stroke={senf} strokeWidth="4.5" /></>,
  klammer: <><path d="M18 5h6v38h-6l-5-8V13ZM30 5h-6v38h6l5-8V13Z" fill={HOLZ} /><path d="M13 19h22" stroke={blaugrau} strokeWidth="5" /></>,
  feder: <path d="M12 43h24M34 39 14 34l20-6-20-6 20-6-20-6 20-5M13 4h22" />,
  haken: <><path d="M24 5v23a8 8 0 1 1-15 4" strokeWidth="9" /><path d="M24 5v23a8 8 0 1 1-15 4" stroke={blaugrau} strokeWidth="3.5" /><path d="M24 14h13" strokeWidth="5" /></>,
  klebeband: <><circle cx="22" cy="23" r="17" fill={senf} /><circle cx="22" cy="23" r="7" fill={creme} /><path d="M22 40h22v-6l-9 0" fill={senf} /></>,
  batterie: <><path d="M19 4h10v6H19Z" fill={blaugrau} /><rect x="13" y="10" width="22" height="34" rx="3" fill={terrakotta} /><path d="M13 20h22" /><path d="M24 27v10m-5-5h10" stroke={creme} strokeWidth="4" /></>,
  brett: <><path d="m5 33 28-24 10 6-28 25Z" fill={HOLZ} /><path d="m16 31 16-14" strokeWidth="2" /><path d="M10 34h.1M37 15h.1" strokeWidth="5" /></>,
  ballon: <><path d="M24 34c-8 0-14-8-14-16a14 14 0 0 1 28 0c0 8-6 16-14 16Zm-4 4 4-4 4 4Z" fill={terrakotta} /><path d="M24 38c-4 3 3 4 0 8" strokeWidth="2.5" /><path d="M17 17a8 8 0 0 1 4-6" stroke={creme} /></>,
  knopf: <><circle cx="24" cy="24" r="18" fill={blaugrau} /><circle cx="24" cy="24" r="11.5" strokeWidth="2" /><path d="M20 20h.1M28 20h.1M20 28h.1M28 28h.1" strokeWidth="5" /></>,
};
export const TeilBild = ({ art }: { art: TeilArt }): ReactNode => <Bild>{TEIL[art]}</Bild>;

const BAUWERK: Record<BauwerkArt, ReactNode> = {
  leiter: <><Leiter />{pfeil(42, 30, 0, -20)}</>,
  hakenseil: <><path d="M4 8h22v7H4Z" fill={PAPPE} /><path d="M26 8c8-3 11 4 6 7" strokeWidth="4" /><path d="M29 12v32" strokeWidth="7" /><path d="M29 12v32" stroke={senf} strokeWidth="3" /><path d="M25 24h8m-8 11h8" /></>,
  sprungfeder: <><path d="M10 44h28M34 41 14 37l20-5-20-5 20-4" /><path d="M9 19h30v4H9Z" fill={terrakotta} />{pfeil(24, 14, 0, -10)}</>,
  rampe: <><path d="M4 42 40 14v28Z" fill={HOLZ} /><path d="M16 33v9m12-18v18" strokeWidth="2.5" /><Kerl x={14} y={11} /></>,
  ballonkorb: <><path d="M16 17a7 8 0 1 0-1 0m17 0a7 8 0 1 0 1 0" fill={terrakotta} /><path d="m15 18 0 12m17-12 0 12" strokeWidth="2.5" /><path d="M9 30h30l-4 14H13Z" fill={HOLZ} /><path d="M11 37h26" strokeWidth="2" /></>,
  blinklampe: <><path d="M14 28a11 11 0 0 1 20 0v6H14Z" fill={senf} /><path d="M10 34h28v9H10Z" fill={blaugrau} /><path d="M24 11V4M12 16 7 11m29 5 5-5M8 26H3m42 0h-5" /></>,
  pappdach: <><path d="M3 22 24 7l21 15-4 5-17-12L7 27Z" fill={PAPPE} /><Kerl x={24} y={25} /></>,
};
export const BauwerkBild = ({ art }: { art: BauwerkArt }): ReactNode => <Bild>{BAUWERK[art]}</Bild>;

const TAT: Record<Exclude<TatArt, 'nehmen' | 'einlegen' | 'ablegen'>, ReactNode> = {
  zappeln: <><circle cx="24" cy="12" r="6" fill={creme} /><path d="M18 34V25a6 6 0 0 1 12 0v9Z" fill={blaugrau} /><path d="m18 26-8-7m20 7 8-7M20 34l-6 8m14-8 6 8M5 28c-2 3-2 6 0 9m38-9c2 3 2 6 0 9" /></>,
  helfen: <><Glasform /><Kerl x={24} y={22} /><path d="m15 28-3-5m21 5 3-5" /></>,
  warten: <><Glasform /><Kerl x={24} y={23} /></>,
  benommen: <><circle cx="24" cy="29" r="13" fill={creme} /><path d="m17 25 5 5m0-5-5 5m9-5 5 5m0-5-5 5M20 37h8" strokeWidth="2.5" /><path d="M9 11c6-8 25-8 30 0" stroke={senf} strokeWidth="4" strokeDasharray="1 8" /></>,
  aussteigen: <><path d="M4 24h26v20H4Z" fill={PAPPE} /><path d="M10 24v20" strokeWidth="2" />{pfeil(17, 16, 22, 0)}<path d="M17 16v8M39 16v20" strokeDasharray="4 6" /></>,
  befreien: <><g transform="rotate(-20 24 40) translate(0 -3)"><Glasform /></g><Kerl x={30} y={25} /></>,
  hinstellen: <><path d="M14 8h20v24H14Z" fill={papier} strokeDasharray="5 5" />{pfeil(24, 14, 0, 12)}<path d="M6 42h36" strokeWidth="5" /></>,
  passtNicht: <><path d="M12 7h24v28H12Z" fill={papier} strokeDasharray="5 5" /><path d="m17 14 14 14m0-14L17 28" stroke={terrakotta} strokeWidth="5" /><path d="M6 43h36" /></>,
  bauen: <Hammer />,
  oeffnen: <><path d="M9 16h30v28H9Z" fill={PAPPE} /><path d="m9 16-6 9m36-9 6 9" />{pfeil(24, 36, 0, -28)}</>,
  automat: <><circle cx="24" cy="18" r="14" fill={GLAS} /><path d="M17 14h.1M26 11h.1M30 19h.1M21 22h.1" strokeWidth="6" stroke={terrakotta} /><path d="M12 31h24l3 13H9Z" fill={terrakotta} /><path d="M24 35v4" stroke={creme} strokeWidth="5" /></>,
  automatZu: <path d="m12 12 24 24m0-24L12 36" strokeWidth="6" />,
  nichts: <Hand />,
};
export function TatBild({ art, teil }: { art: TatArt; teil: TeilArt | null }): ReactNode {
  if (art !== 'nehmen' && art !== 'einlegen' && art !== 'ablegen') return <Bild>{TAT[art]}</Bild>;
  return (
    <Bild>
      <g transform="translate(9 0) scale(0.72)">{TEIL[teil ?? 'brett']}</g>
      {art === 'nehmen' ? pfeil(8, 40, 0, -24) : pfeil(7, 12, 0, 26)}
      <path d="M16 43h26" strokeWidth={art === 'einlegen' ? 6 : 3} />
    </Bild>
  );
}

const ZEICHEN: Record<Zeichen, ReactNode> = {
  hierher: <><path d="M24 43C15 32 11 26 11 18a13 13 0 0 1 26 0c0 8-4 14-13 25Z" fill={blattgruen} /><circle cx="24" cy="18" r="5" fill={creme} /></>,
  achtung: <><path d="M24 5 45 42H3Z" fill={terrakotta} /><path d="M24 18v11" strokeWidth="5" /><path d="M24 36h.1" strokeWidth="5.5" /></>,
  hilfe: <><circle cx="24" cy="24" r="19" fill={terrakotta} /><circle cx="24" cy="24" r="8" fill={creme} /><path d="m11 11 7 7m19-7-7 7m7 19-7-7m-19 7 7-7" stroke={creme} strokeWidth="5" /></>,
  bauen: <Hammer />,
  teil: <><path d="M7 20h34v23H7Z" fill={PAPPE} /><path d="M7 20h34M24 20v9" /><path d="m24 3 3 5 6 1-4 4 1 5-6-2-6 2 1-5-4-4 6-1Z" fill={senf} strokeWidth="2.5" /></>,
  ja: <><circle cx="24" cy="24" r="19" fill={blattgruen} /><path d="m14 25 7 7 14-16" strokeWidth="5" /></>,
  nein: <><circle cx="24" cy="24" r="19" fill={creme} /><path d="m16 16 16 16m0-16L16 32" stroke={terrakotta} strokeWidth="6" /></>,
  danke: <path d="M24 41C11 32 5 25 5 17a10 10 0 0 1 19-4 10 10 0 0 1 19 4c0 8-6 15-19 24Z" fill={terrakotta} />,
};
export const ZeichenBild = ({ zeichen }: { zeichen: Zeichen }): ReactNode => <Bild>{ZEICHEN[zeichen]}</Bild>;

/** Was das Alien gerade aus dem Haus ruft. */
const RUF: Record<SpielArt, ReactNode> = {
  kessel: <><path d="M9 26a13 11 0 0 1 26 0l3 17H6Z" fill={blaugrau} /><path d="M36 32c4-1 5-6 9-9M14 17c0-12 16-12 16 0" /><path d="M22 14v-3" strokeWidth="5" /><path d="M40 16c-3-4 3-6 0-10" /></>,
  fliege: <><path d="M22 22C10 5 0 14 8 21s14 3 14 1Zm4 0C38 5 48 14 40 21s-14 3-14 1Z" fill={GLAS} /><path d="M17 27a7 8 0 0 1 14 0v7a7 8 0 0 1-14 0Z" fill={pflaume} /><path d="M20 21h.1M28 21h.1" stroke={terrakotta} strokeWidth="6" /><path d="m16 31-7 4m23-4 7 4" /></>,
  suppe: <><path d="M7 21h34v16a6 6 0 0 1-6 6H13a6 6 0 0 1-6-6Z" fill={blaugrau} /><path d="M5 21c0-7 6-9 9-6 3-5 9-5 11 0 4-5 9-3 10 0 4-2 9 1 8 6-2 3-4 1-5 3s0 7-3 7-2-7-4-9c-3 1-20 0-22 1s0 6-2 6-2-7-2-8Z" fill={terrakotta} /></>,
  kabel: <><path d="M24 4a13 13 0 0 1 7 24v5H17v-5a13 13 0 0 1 7-24Z" fill={papier} /><path d="M18 39h12m-9 5h6" /><path d="M8 6 40 40" stroke={terrakotta} strokeWidth="5" /></>,
  socken: <><path d="M6 5h17v18l10 8a7 7 0 0 1-8 11L9 33a7 7 0 0 1-3-6Z" fill={terrakotta} /><path d="M6 12h17" stroke={creme} strokeWidth="4" /><path d="M36 6v.1M42 15v.1M35 20v.1" stroke={blaugrau} strokeWidth="7" /></>,
};
/** Dieselben Zeichnungen als Gruppe, für die großen Bilder in Anleitung und Übung. (x, y) ist die Mitte, 48 breit. */
const Gruppe = ({ x, y, s = 1, children }: { x: number; y: number; s?: number; children: ReactNode }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s}) translate(-24 -24)`} fill="none" stroke={FARBE.tinte} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">{children}</g>
);
type Lage = { x: number; y: number; s?: number };
export const TeilG = ({ art, ...lage }: Lage & { art: TeilArt }): ReactNode => <Gruppe {...lage}>{TEIL[art]}</Gruppe>;
export const RufG = ({ spiel, ...lage }: Lage & { spiel: SpielArt }): ReactNode => <Gruppe {...lage}>{RUF[spiel]}</Gruppe>;
export const RufBild = ({ spiel }: { spiel: SpielArt }): ReactNode => <Bild>{RUF[spiel]}</Bild>;

export const Glasbild = (): ReactNode => <Bild><Glasform /></Bild>;
export const Paeckchenbild = (): ReactNode => <Bild><rect x="6" y="19" width="36" height="24" rx="2" fill={PAPPE} /><path d="M6 27h36" /><path d="M24 19v24" stroke={senf} strokeWidth="6" />{pfeil(24, 2, 0, 11)}</Bild>;
export const Zugbild = (): ReactNode => <Bild><path d="M5 34V18h16v-8h21v24Z" fill={terrakotta} /><path d="M27 15h9v8h-9Z" fill={GLAS} /><path d="M9 18v-8h6v8" fill={blaugrau} /><circle cx="14" cy="37" r="6" fill={creme} /><circle cx="34" cy="37" r="6" fill={creme} /></Bild>;
export const Rausbild = (): ReactNode => <Bild><path d="M6 22h36v22H6Z" fill={PAPPE} /><path d="m6 22 6-7m30 7-6-7" />{pfeil(24, 34, 0, -29)}</Bild>;
export const Klopfbild = (): ReactNode => <Bild><g transform="translate(-1 -5) scale(0.9)"><path d="M14 30V18a3 3 0 0 1 6 0a3 3 0 0 1 6 0a3 3 0 0 1 6 0a3 3 0 0 1 6 0v12c0 7-5 11-12 11s-12-4-12-11Z" fill={creme} /><path d="M20 18v7m6-7v7m6-7v7" /></g><path d="M4 43h40M6 34l-3-4m39 4 3-4" strokeWidth="4" /></Bild>;
export const Schuettelbild = (): ReactNode => <Bild><g transform="rotate(-10 24 26)"><path d="M11 14h26v24H11Z" fill={PAPPE} /><path d="M11 21h26" /></g><path d="M5 14c-3 5-3 10 0 15m38-10c3 5 3 10 0 15" /></Bild>;
export const Springbild = (): ReactNode => <Bild><Kerl x={24} y={9} />{pfeil(9, 40, 0, -20)}{pfeil(39, 40, 0, -20)}<path d="M15 43h18" strokeDasharray="4 5" /></Bild>;
export const Hammerbild = (): ReactNode => <Bild><Hammer /></Bild>;
export const Kreuzbild = (): ReactNode => <Bild>{TAT.automatZu}</Bild>;
export const Handbild = (): ReactNode => <Bild><Hand /></Bild>;
export const Sprechblase = (): ReactNode => <Bild><path d="M8 8h32a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H25L14 43v-9H8a4 4 0 0 1-4-4V12a4 4 0 0 1 4-4Z" fill={creme} /><path d="M15 21h.1M24 21h.1M33 21h.1" strokeWidth="5" /></Bild>;
export const Menuebild = (): ReactNode => <Bild><path d="M8 14h32M8 24h32M8 34h32" strokeWidth="5" /></Bild>;
export const Hakenbild = (): ReactNode => <Bild>{ZEICHEN.ja}</Bild>;

/** Zeigt, wohin es geht. Ein Punkt unter oder über dem Pfeil heißt: andere Ebene. */
export const Pfeilbild = ({ grad, hoehe }: { grad: number; hoehe: -1 | 0 | 1 }): ReactNode => (
  <svg className="skj-bild skj-pfeil" viewBox="0 0 48 48" aria-hidden="true">
    <path style={{ transform: `rotate(${grad}deg)` }} d="M24 5 38 38 24 30 10 38Z" fill={senf} />
    {hoehe !== 0 && <path d={hoehe > 0 ? 'm35 12 6-7 6 7m-12 8 6-7 6 7' : 'm35 32 6 7 6-7m-12 -8 6 7 6-7'} strokeWidth="3.5" />}
  </svg>
);

/** Gesicht eines Menschen mit seinem Erkennungszeichen, damit niemand nur nach der Farbe gehen muss. */
export const Gesicht = ({ id }: { id: 0 | 1 | 2 }): ReactNode => (
  <Bild>
    {id === 1 && <><circle cx="10" cy="11" r="6" fill="#3a2430" /><circle cx="38" cy="11" r="6" fill="#3a2430" /></>}
    <circle cx="24" cy="25" r="16" fill={creme} />
    {id === 0 && <path d="M9 37c8 6 22 6 30 0v8H9Z" fill={MENSCHFARBE[0]} />}
    {id === 1 && <path d="M8 22C8 9 40 9 40 22 30 17 18 17 8 22Z" fill="#3a2430" />}
    {id === 2 && <path d="M7 20C9 8 24 1 40 3c-4 4-1 10 0 17Z" fill={MENSCHFARBE[2]} />}
    <path d="M18 26h.1M30 26h.1" strokeWidth="5" />
  </Bild>
);
/** Ein Leben: ausgemalt, solange es da ist, sonst durchgestrichen. */
export const Lebenbild = ({ da }: { da: boolean }): ReactNode => (
  <Bild><path d="M24 41C11 32 5 25 5 17a10 10 0 0 1 19-4 10 10 0 0 1 19 4c0 8-6 15-19 24Z" fill={da ? terrakotta : creme} />{!da && <path d="M8 40 40 6" />}</Bild>
);
