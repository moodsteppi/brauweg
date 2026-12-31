/**
 * Alle kleinen Bilder der Fangjagd, aus Code gezeichnet: dicke Tintenlinie, flache Farbe, keine Schrift im Bild.
 * Jedes füllt ein Feld von 48 × 48 und ist für Vorleser unsichtbar; der Text steht immer daneben.
 */
import type { ReactNode } from 'react';

import type { KartonwegArt, Pannenart, SkinId, WerkzeugArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE, SKINFARBE } from '../../farben';
import { ALIENFARBEN } from '../../modelle/alien/palette';
import { Churrogesicht } from '../../oberflaeche/rahmen/Churro';
import { istPinguin, Pinguingesicht } from '../../oberflaeche/rahmen/Pinguine';
import type { TatArt } from './tun';

const { blaugrau, blattgruen, terrakotta, senf, pflaume, creme, papier } = FARBE;
const FLAUSCH = '#5d4777', HOLZ = '#d9a86c', WAND = '#e9d3ab', GLAS = '#cfe5ea', LOCH = '#4a3f4d', STAHL = '#d3dde0', PAPPE = '#cf9f63', ZIEGEL = '#c98d6c', ERDE = '#9b7753', FUCHS = '#d9743a', NUSS = '#c08243', LASER = '#ff3d6e', ZELLE = '#a4f25a';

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
/** Die Figur auf allen vieren, nach rechts. */
const Kriecher = ({ x, y }: { x: number; y: number }): ReactNode => (
  <g transform={`translate(${x} ${y})`}><path d="M-9 6V0a5 5 0 0 1 5-5H4V6Z" fill={blaugrau} /><path d="M-9 6v3M4 6v3" /><circle cx="8" cy="-7" r="5" fill={creme} /></g>
);

/** Ein Loch im Boden, aus dem eine Leiter schaut. */
const Leiter = (): ReactNode => <><path d="M4 22h40v21H4Z" fill={LOCH} /><path d="M9 12v28m14-28v28M9 18h14M9 26h14M9 34h14" stroke={FARBE.tinte} strokeWidth="7.5" /><path d="M9 12v28m14-28v28M9 18h14M9 26h14M9 34h14" stroke={senf} strokeWidth="3" /></>;

/** Der Kopf der Kreatur, um die Mitte: Fledermausohren, zwei riesige Augen, zwei Zähnchen. Auch auf der Karte. */
export const KreaturG = (): ReactNode => (
  <g strokeLinejoin="round"><path d="M-13 -5 -15 -19-4 -12Zm26 0 2 -14-11 7Z" fill={FLAUSCH} /><circle cy="2" r="14" fill={FLAUSCH} /><circle cx="-6" cy="1" r="5.6" fill={creme} strokeWidth="1.6" /><circle cx="6" cy="1" r="5.6" fill={creme} strokeWidth="1.6" />
    <g stroke="none"><circle cx="-5" cy="2" r="3.7" fill={FARBE.tinte} /><circle cx="5" cy="2" r="3.7" fill={FARBE.tinte} /><circle cx="-6.4" cy="0.4" r="1.4" fill={creme} /><circle cx="3.6" cy="0.4" r="1.4" fill={creme} /><path d="M-3.4 9.4h2.8l-1.4 3.4ZM0.6 9.4h2.8l-1.4 3.4Z" fill={creme} /></g></g>
);

/** Auch die Wege aus dem Schuhkarton: Sie haben keinen Knopf, aber ein Zeichen, das hinzeigt. */
type Bildart = TatArt | KartonwegArt;
const TAT: Partial<Record<Bildart, ReactNode>> = {
  zappeln: <><circle cx="24" cy="12" r="6" fill={creme} /><path d="M18 34V25a6 6 0 0 1 12 0v9Z" fill={blaugrau} /><path d="m18 26-8-7m20 7 8-7M20 34l-6 8m14-8 6 8M5 28c-2 3-2 6 0 9m38-9c2 3 2 6 0 9" /></>,
  klebt: <><path d="M4 4h40v40H4Z" fill={creme} /><path d="M24 5l-3 5m-15 12 5 1m31-3-5 2M10 42l4-4m25 3-4-4" /><circle cx="24" cy="14" r="6" fill={terrakotta} /><path d="M19 22h10l1 11H18Z" fill={blaugrau} /><path d="m19 24-9-7m19 7 9-7M20 33l-6 9m14-9 6 9" strokeWidth="4.5" /></>,
  aufstehen: <><path d="M3 43h42" strokeWidth="4" /><g transform="rotate(-52 14 38)"><path d="M8 40V28a6 6 0 0 1 12 0v12Z" fill={blaugrau} /><circle cx="14" cy="18" r="6" fill={creme} /></g><path d="m14 36 15 0 9 6" strokeWidth="5" /><path d="M36 31V8m-8 8 8-8 8 8" stroke={FARBE.tinte} strokeWidth="9" /><path d="M36 31V8m-8 8 8-8 8 8" stroke={creme} strokeWidth="3.5" /></>,
  knacken: <><path d="M12 22v-6a11 11 0 0 1 22 0" /><rect x="6" y="21" width="32" height="23" rx="5" fill={senf} /><path d="M22 30v7" strokeWidth="6" /><path d="M43 6 27 29" stroke={FARBE.tinte} strokeWidth="7" /><path d="M43 6 27 29" stroke={creme} strokeWidth="2.5" /></>,
  stemmen: <><path d="M2 21h11m22 0h11" strokeWidth="4.5" /><g transform="rotate(-14 24 13)"><rect x="8" y="6" width="32" height="10" rx="2" fill={terrakotta} /><path d="M12 13h27" stroke={creme} strokeWidth="3" /></g><circle cx="24" cy="29" r="5" fill={creme} /><path d="M18 45v-6a6 6 0 0 1 12 0v6Z" fill={blaugrau} /><path d="m18 38-4-14m16 14 4-16" strokeWidth="4" /></>,
  brett: <><Leiter /><path d="M36 3v13m-6-5 6 6 6-6" strokeWidth="4.5" /></>,
  hinauf: <><Leiter /><path d="M36 17V4m-6 5 6-6 6 6" strokeWidth="4.5" /></>,
  bodenloch: <><path d="M9 24v14c0 9 30 9 30 0V24" fill={PAPPE} /><ellipse cx="24" cy="24" rx="15" ry="7" fill={LOCH} /><path d="M24 2v22m-8-8 8 8 8-8" stroke={FARBE.tinte} strokeWidth="9" /><path d="M24 2v22m-8-8 8 8 8-8" stroke={creme} strokeWidth="3.5" /></>,
  wandloch: <><path d="M3 4h42v40H3Z" fill={PAPPE} /><path d="m12 37-3-11 5-10 8 1 7-6 9 7-1 9 3 9-9 3Z" fill={blattgruen} /><Kriecher x={22} y={31} /></>,
  startloch: <><path d="M3 4h42v40H3Z" fill={PAPPE} /><path d="M11 44 12 24l5-9 8-2 8 3 4 9 1 19Z" fill={blattgruen} /><Kriecher x={22} y={31} /></>,
  seil: <><path d="M3 4h42v11H3Z" fill={PAPPE} /><path d="M17 5v40" stroke={FARBE.tinte} strokeWidth="6.5" /><path d="M17 5v40" stroke={senf} strokeWidth="2.6" /><Kerl x={24} y={23} /><path d="M40 21v18m-5-5 5 5 5-5" strokeWidth="4" /></>,
  leiter: <><path d="M3 4h42v40H3Z" fill={PAPPE} /><path d="M10 3v42M26 3v42M10 12h16M10 22h16M10 32h16M10 41h16" stroke={FARBE.tinte} strokeWidth="7" /><path d="M10 3v42M26 3v42M10 12h16M10 22h16M10 32h16M10 41h16" stroke={senf} strokeWidth="3" /><path d="M37 40V10m-6 7 6-7 6 7" stroke={FARBE.tinte} strokeWidth="8" /><path d="M37 40V10m-6 7 6-7 6 7" stroke={creme} strokeWidth="3.5" /></>,
  ziehen: <><path d="M27 5q9-4 17 0v40H27q-4-5 0-10-5-5 0-10-5-5 0-10-4-5 0-10Z" fill={blattgruen} /><Kerl x={16} y={20} /><path d="m18 26 8-8M8 17V5m-5 5 5-5 5 5" strokeWidth="4" /></>,
  klappe: <><path d="M4 4h40v39H4Z" fill={HOLZ} /><path d="M13 43V26q0-8 11-8t11 8v17Z" fill={blattgruen} /><Kriecher x={22} y={33} /></>,
  fenster: <><path d="M6 5h36v32H6Z" fill={GLAS} /><path d="M3 38h42" strokeWidth="6" /><path d="M24 5v31M6 21h36" /><path d="M10 9h11v24H10Z" fill={blattgruen} /><path d="m30 28 8-8m0 7v-7h-7" strokeWidth="4" /></>,
  gitter: <><path d="M4 6h40v36H4Z" fill={LOCH} /><path d="M10 6v36M38 6v36" strokeWidth="5" /><path d="M10 13h28M10 21h28" /><Kriecher x={22} y={34} /></>,
  mauerloch: <><path d="M3 5h42v38H3Z" fill={ZIEGEL} /><path d="M3 15h42M3 27h42M14 5v10M34 5v10M8 15v12M40 15v12" strokeWidth="2" /><path d="M13 43V26l5-8 9-3 7 6 2 9v13Z" fill={blattgruen} /><Kriecher x={22} y={34} /></>,
  oberlicht: <><path d="M12 3h30v18H12Z" fill={blattgruen} /><path d="M12 3h30M12 21h30" strokeWidth="5" /><path d="M20 12v33" stroke={FARBE.tinte} strokeWidth="6.5" /><path d="M20 12v33" stroke={senf} strokeWidth="2.6" /><Kerl x={27} y={24} /></>,
  abfluss: <><circle cx="27" cy="25" r="19" fill={STAHL} /><circle cx="27" cy="25" r="13.5" fill={LOCH} /><Kriecher x={20} y={34} /></>,
  grabung: <><path d="M3 4h42v40H3Z" fill={ERDE} /><path d="M11 44q-3-14 4-22t16-3q9 5 8 25Z" fill={blattgruen} /><Kriecher x={22} y={34} /><path d="M8 11h5M36 10h5M26 9h.1" strokeWidth="4" /></>,
  toilette: <><path d="M31 3h13v22H31Z" fill={creme} /><path d="M5 20h34q0 13-11 16v9H14v-9Q5 32 5 20Z" fill={creme} /><path d="M2 20h39" strokeWidth="6" /><path d="M17 2v11m-6-5 6 6 6-6" stroke={FARBE.tinte} strokeWidth="8" /><path d="M17 2v11m-6-5 6 6 6-6" stroke={blattgruen} strokeWidth="3.5" /></>,
  kippfenster: <><path d="M5 6h38v34H5Z" fill={GLAS} /><path d="M5 40 12 12h24l7 28" fill={blattgruen} /><path d="M2 41h44" strokeWidth="6" /><Kriecher x={22} y={33} /></>,
  // Aus dem Wildgarten: das Eichhörnchen mit Fliegerbrille, der Mäher mit seinen Lasern, das Boot mit der Briefmarke, und die Kurbel am Damm.
  eichhorn: <><path d="M33 44c12-3 15-15 11-23S32 9 32 17c0 5 7 5 6 11-1 5-8 4-10 9Z" fill={FUCHS} /><path d="M10 16 8 4l9 6m5 0 8-6-1 13" fill={FUCHS} /><path d="M6 21c0-15 27-15 27 0 0 7-5 11-5 16l3 7H9l3-7c-1-5-6-9-6-16Z" fill={FUCHS} /><path d="M14 32c0-6 12-6 12 0l-1 9H15Z" fill={creme} stroke="none" /><circle cx="13" cy="20" r="5" fill={GLAS} /><circle cx="26" cy="20" r="5" fill={GLAS} /><path d="M18 20h3M17 28h5" /></>,
  maeher: <><path d="M9 30V19h11l3 7h16l4 5v6H9Z" fill={terrakotta} /><path d="M12 19V8m-4 0h9" strokeWidth="4" /><path d="M29 26v-5h5" strokeWidth="4" /><circle cx="16" cy="37" r="8" fill={LOCH} /><circle cx="16" cy="37" r="2.6" fill={senf} /><circle cx="36" cy="39" r="5.5" fill={LOCH} /><path d="M42 24 47 10M38 20l1-15" stroke={FARBE.tinte} strokeWidth="6" /><path d="M42 24 47 10M38 20l1-15" stroke={LASER} strokeWidth="2.6" /></>,
  papierboot: <><path d="M23 30V4" strokeWidth="4" /><path d="M25 6h17v19H25Z" fill={terrakotta} /><circle cx="33.5" cy="15" r="4.5" fill={creme} strokeWidth="2" /><path d="M3 24l7 4h27l8-4-8 14H11Z" fill={creme} /><path d="M2 43q5-5 11 0t11 0 11 0 11 0" stroke={blaugrau} strokeWidth="5" /></>,
  kurbeln: <><path d="M4 45V30l9-3v18M44 45V30l-9-3v18" fill={HOLZ} /><path d="M13 14h22v18H13Z" fill={HOLZ} /><path d="M20 14v18M28 14v18" strokeWidth="2" /><path d="M24 14V3m-6 5 6-6 6 6" strokeWidth="4.5" /><path d="M13 41q5-4 11 0t11 0" stroke={blaugrau} strokeWidth="5" /></>,
  bretterloch: <><path d="M3 4h42v40H3Z" fill={PAPPE} /><path d="m11 44-2-9 4-8 7-3 5-5 8 4 6 9-1 12Z" fill={LOCH} /><Kriecher x={21} y={35} /><path d="m5 11 37 9" stroke={FARBE.tinte} strokeWidth="12" /><path d="m5 11 37 9" stroke={HOLZ} strokeWidth="6.5" /><path d="M8 11.7h.1M38 19h.1" strokeWidth="4" /></>,
  rutsche: <><path d="M20 2h9v42h-9Z" fill="#7fcab4" /><path d="M41 7q2 7-16 9T9 25q1 7 18 8t17 10" stroke={FARBE.tinte} strokeWidth="11" /><path d="M41 7q2 7-16 9T9 25q1 7 18 8t17 10" stroke={terrakotta} strokeWidth="5.5" /><path d="M20 2h9v9h-9Z" fill="#7fcab4" /><g transform="translate(-13 6)"><path d="M21 23v-6a6 6 0 0 1 12 0v2l9 2v5H25Z" fill={blaugrau} /><circle cx="27" cy="7.5" r="5.5" fill={creme} /></g></>,
  schiffsluke: <><path d="M13 13a11 9 0 0 1 22 0Z" fill={GLAS} /><path d="M3 18q0-6 21-6t21 6q-4 8-21 8T3 18Z" fill="#b9b0cc" /><path d="M16 24h16l-2 4H18Z" fill={LOCH} /><path d="m33 26 8 5" strokeWidth="5" /><path d="M9 16h.1M39 16h.1" stroke={senf} strokeWidth="4.5" /><Kerl x={24} y={27} /><path d="M10 43v-9m-4 4 4-4 4 4" strokeWidth="4" /></>,
  // Der Weg durch die Luft: die Hakenkanone, das Fadenkreuz, das Seil hinauf und das Papierflugzeug. Und im Steigrohr wieder hinunter.
  zielen: <><path d="M9 44 13 30h16l5 14Z" fill={blaugrau} /><path d="m14 31 14-20 9 6-13 19Z" fill={senf} /><path d="M33 13c-1-6 2-10 7-10M33 13c5 3 9 1 11-3" strokeWidth="4" /><circle cx="20" cy="31" r="4.5" fill={creme} /></>,
  schiessen: <><circle cx="24" cy="24" r="16" fill={creme} /><circle cx="24" cy="24" r="8" fill={terrakotta} /><path d="M24 3v13m0 16v13M3 24h13m16 0h13" strokeWidth="4" /></>,
  hangeln: <><path d="M15 3v42" stroke={FARBE.tinte} strokeWidth="7" /><path d="M15 3v42" stroke={senf} strokeWidth="3" /><Kerl x={24} y={22} /><path d="M39 36V11m-6 7 6-7 6 7" strokeWidth="4.5" /></>,
  federn: <><path d="M4 36q20-15 40-3-20 12-40 3Z" fill={blattgruen} /><path d="M10 35q14-6 27-2" fill="none" /><path d="M24 24V5m-7 7 7-7 7 7" strokeWidth="4" /><path d="M9 43q14 4 30 0" fill="none" /></>,
  seiltakt: <><path d="M24 2v44" stroke={FARBE.tinte} strokeWidth="7" /><path d="M24 2v44" stroke={senf} strokeWidth="3" /><path d="M17 12h14v8H17ZM15 26h14v8H15Z" fill={creme} /><path d="M41 32V13m-5 6 5-6 5 6M7 32V13m-5 6 5-6 5 6" strokeWidth="4" /></>,
  abheben: <><path d="M3 27 45 7 31 39 21 29Z" fill={papier} /><path d="M45 7 21 29v13l6-8" fill={GLAS} /><path d="M8 38c3-2 5-2 8-1M5 44c4-2 7-2 11 0" strokeWidth="3" /></>,
  umkehren: <><path d="M14 3h20v42H14Z" fill={STAHL} /><path d="M12 9h24M12 39h24" strokeWidth="5" /><path d="M24 15v18m-7-7 7 7 7-7" strokeWidth="5" /></>,
  terrarium: <><path d="M4 44V15h40v29Z" fill={GLAS} /><path d="M2 15 40 3l3 8" fill="none" strokeWidth="5" /><g transform="translate(24 31) scale(0.8)"><KreaturG /></g></>,
  luke: <><path d="M4 30 24 20l20 10-20 13Z" fill={LOCH} /><path d="M24 20 44 30V11L24 3Z" fill={HOLZ} /><Kerl x={20} y={15} /></>,
};
/** Loslassen: eine offene Hand, und er fällt. */
/** Eine Figur, die sich in den Hüften wiegt, mit zwei Noten. */
export const Tanzbild = (): ReactNode => <Bild><path d="M20 20q8 8 1 15M20 22l-10-7M21 23l9 6M21 35l-7 11M21 35l9 10" strokeWidth="4.5" fill="none" /><circle cx="19" cy="11" r="6.5" fill={senf} /><path d="M35 24V9l9-3v14" strokeWidth="3.4" fill="none" /><circle cx="32" cy="24" r="3.4" fill={FARBE.tinte} /><circle cx="41" cy="20" r="3.4" fill={FARBE.tinte} /></Bild>;
export const Losbild = (): ReactNode => <Bild><path d="M14 2v18" stroke={FARBE.tinte} strokeWidth="7" /><path d="M14 2v18" stroke={senf} strokeWidth="3" /><Kerl x={28} y={12} /><path d="M28 33v12m-6-6 6 6 6-6" strokeWidth="4.5" /></Bild>;
export const TatBild = ({ art }: { art: Bildart }): ReactNode => { const bild = TAT[art] ?? STREICH[art]; return bild ? <Bild>{bild}</Bild> : null; };

/** Womit ein Ausgang aufgeht; jedes liegt schräg im Feld. */
const Doppelt = ({ d, farbe, dick }: { d: string; farbe: string; dick: number }): ReactNode => <g fill="none"><path d={d} stroke={FARBE.tinte} strokeWidth={dick + 6} /><path d={d} stroke={farbe} strokeWidth={dick} /></g>;
const WERKZEUG: Record<WerkzeugArt, ReactNode> = {
  schraubenzieher: <><Doppelt d="M23 25 40 8" farbe={STAHL} dick={3.5} /><Doppelt d="M10 38 21 27" farbe={terrakotta} dick={10} /></>,
  brechstange: <Doppelt d="M6 42 33 12c5-5 12-2 9 6" farbe={blaugrau} dick={5} />,
  bolzenschneider: <><Doppelt d="M9 42 25 22M39 42 23 22" farbe={terrakotta} dick={5} /><path d="M24 24c-9-4-12-12-7-20 2 5 5 8 7 10 2-2 5-5 7-10 5 8 2 16-7 20Z" fill={STAHL} /></>,
  saege: <><path d="M20 22 44 5v7l-4 1v5l-5 0-1 5-5 0-1 5-5 1Z" fill={STAHL} /><path d="M5 34 17 20l10 10-8 13a4 4 0 0 1-6 1l-8-6a3 3 0 0 1 0-4Z" fill={HOLZ} /><path d="m13 35 6-7" stroke={FARBE.tinte} strokeWidth="5" /></>,
  spitzhacke: <><Doppelt d="M8 43 31 16" farbe={HOLZ} dick={5} /><path d="M12 9Q29 3 38 11T43 36Q38 24 31 18T12 9Z" fill={STAHL} /></>,
  greifhaken: <><Doppelt d="M24 38V17M24 17C24 8 10 6 8 17M24 17C24 8 38 6 40 17" farbe={STAHL} dick={3.5} /><circle cx="24" cy="40" r="5" fill="none" strokeWidth="4" /></>,
  poempel: <><Doppelt d="M9 41 24 25" farbe={HOLZ} dick={5} /><path d="M17 21q13-15 21-15l6 6q0 9-15 21Z" fill={terrakotta} transform="rotate(0 30 20)" /><path d="m33 5 12 12" strokeWidth="6" /></>,
  schaufel: <><Doppelt d="M27 21 41 7" farbe={HOLZ} dick={5} /><path d="m35 3 10 10" strokeWidth="7" /><path d="m21 17 10 10c-1 9-9 16-25 17 1-16 7-24 15-27Z" fill={STAHL} /><path d="m24 24-9 9" /></>,
  klobuerste: <><Doppelt d="M22 26 41 7" farbe={STAHL} dick={5} /><path d="m20 17 3 4 5-1-1 5 4 3-5 2 1 5-5-1-2 5-4-3-4 4-1-5-5 1 1-5-5-2 4-4-3-4 5-1v-5l5 2Z" fill={creme} /><path d="M15 28h.1M20 24h.1M20 31h.1" strokeWidth="3.5" /></>,
  nuss: <><path d="M24 5q17 9 14 24-4 13-14 14-10-1-14-14-3-15 14-24Z" fill={NUSS} /><path d="M7 27q-3 17 17 18 20-1 17-18l-6 6-5-7-6 7-6-7-5 7Z" fill={blattgruen} /><path d="M17 15q-3 3-3 7" stroke={creme} strokeWidth="3" /></>,
  laserzelle: <><path d="M17 8q0-5 7-5t7 5" strokeWidth="4" /><path d="M12 9h24v7H12Zm0 24h24v8H12Z" fill={LOCH} /><path d="M14 16h20v17H14Z" fill={ZELLE} /><path d="m27 17-7 8h7l-5 8" stroke={FARBE.tinte} strokeWidth="3.4" /></>,
  kurbel: <><Doppelt d="M11 13 32 34" farbe={STAHL} dick={5} /><circle cx="11" cy="13" r="7.5" fill={terrakotta} /><path d="M11 13h.1" strokeWidth="5" /><Doppelt d="M34 32 42 24" farbe={blaugrau} dick={9} /></>,
};

/** Der Fernseher läuft: Untertasse im Bild, daneben der rote Knopf. */
const FLIMMERT = <><path d="m15 3 9 8 9-8" /><rect x="3" y="11" width="42" height="29" rx="5" fill={LOCH} /><rect x="8" y="16" width="25" height="19" rx="3" fill={GLAS} /><path d="M13 27c0-4 15-4 15 0Z" fill={blattgruen} /><path d="M39 18v5" stroke={creme} strokeWidth="4" /><circle cx="39" cy="32" r="3.5" fill={terrakotta} /><path d="M12 44h4m16 0h4" strokeWidth="5" /></>;
/** Der Motor vom Raumschiff: rot, gerippt, mit dem Seil zum Anreißen. */
const BOLLERT = <><path d="M13 20h22l4 6v14H9V26Z" fill={terrakotta} /><path d="M9 29h30M9 34h30" /><path d="M17 20v-6h14v6Z" fill={STAHL} /><path d="M35 17q10-2 9-12" stroke={FARBE.tinte} strokeWidth="3" /><path d="M40 3h7" strokeWidth="5" /><path d="M3 24l4 2M2 32h5M3 40l4-2" stroke={terrakotta} strokeWidth="4" /></>;
/** Der Wasserhahn der Badewanne, weit offen; und die Heizung, an der es klopft. */
const LAEUFT = <><path d="M6 12h20q12 0 12 12v3H28v-3q0-3-3-3H6Z" fill={STAHL} /><path d="M16 12V6M9 5h14" stroke={terrakotta} strokeWidth="5" /><path d="M29 30h8v9h-8Z" fill={GLAS} /><path d="M3 41q5-4 10 0t10 0 10 0 10 0" stroke={blaugrau} strokeWidth="5" /></>;
const KLOPFT = <><path d="M6 14h7v28H6Zm11 0h7v28h-7Zm11 0h7v28h-7Z" fill={creme} /><path d="M3 20h36M3 36h36" strokeWidth="4" /><path d="M40 28h6" strokeWidth="5" /><path d="M10 9q-3-3 0-6m11 6q-3-3 0-6m11 6q-3-3 0-6" stroke={terrakotta} strokeWidth="3.5" /></>;
/** Was im Haus kaputtgehen kann. */
const PANNE: Record<Pannenart, ReactNode> = {
  kessel: <><path d="M9 26a13 11 0 0 1 26 0l3 17H6Z" fill={blaugrau} /><path d="M36 32c4-1 5-6 9-9M14 17c0-12 16-12 16 0" /><path d="M22 14v-3" strokeWidth="5" /><path d="M40 16c-3-4 3-6 0-10" /></>,
  fliege: <><path d="M22 22C10 5 0 14 8 21s14 3 14 1Zm4 0C38 5 48 14 40 21s-14 3-14 1Z" fill={GLAS} /><path d="M17 27a7 8 0 0 1 14 0v7a7 8 0 0 1-14 0Z" fill={pflaume} /><path d="M20 21h.1M28 21h.1" stroke={terrakotta} strokeWidth="6" /><path d="m16 31-7 4m23-4 7 4" /></>,
  suppe: <><path d="M7 21h34v16a6 6 0 0 1-6 6H13a6 6 0 0 1-6-6Z" fill={blaugrau} /><path d="M5 21c0-7 6-9 9-6 3-5 9-5 11 0 4-5 9-3 10 0 4-2 9 1 8 6-2 3-4 1-5 3s0 7-3 7-2-7-4-9c-3 1-20 0-22 1s0 6-2 6-2-7-2-8Z" fill={terrakotta} /></>,
  kabel: <><path d="M24 4a13 13 0 0 1 7 24v5H17v-5a13 13 0 0 1 7-24Z" fill={papier} /><path d="M18 39h12m-9 5h6" /><path d="M8 6 40 40" stroke={terrakotta} strokeWidth="5" /></>,
  socken: <><path d="M6 5h17v18l10 8a7 7 0 0 1-8 11L9 33a7 7 0 0 1-3-6Z" fill={terrakotta} /><path d="M6 12h17" stroke={creme} strokeWidth="4" /><path d="M36 6v.1M42 15v.1M35 20v.1" stroke={blaugrau} strokeWidth="7" /></>,
  rohr: <><path d="M2 12h16v14H2Z" fill={blaugrau} /><path d="M30 12h16v14H30Z" fill={blaugrau} /><path d="M18 9v20M30 9v20" strokeWidth="5" /><path d="M24 15c7 9 9 13 9 18a9 9 0 0 1-18 0c0-5 2-9 9-18Z" fill={GLAS} /><path d="M5 38l-1 5M43 38l1 5" stroke={blaugrau} strokeWidth="5" /></>,
  muell: <><path d="M10 17h28l-3 27H13Z" fill={blattgruen} /><path d="M6 16h36" strokeWidth="5" /><path d="M18 11c1-8 11-8 12 0" /><path d="M19 23l1 15m9-15-1 15" /><path d="M31 13C35 3 44 6 41 15" stroke={FARBE.tinte} strokeWidth="9" /><path d="M31 13C35 3 44 6 41 15" stroke={senf} strokeWidth="4" /></>,
  katze: <><path d="M7 7l11 7h12L41 7v18a17 16 0 0 1-34 0Z" fill={senf} /><path d="M17 24v.1M31 24v.1" strokeWidth="6" /><path d="M21 31h6l-3 3Z" fill={terrakotta} /><path d="M24 34v3M2 29l9 1M2 37l9-2M46 29l-9 1M46 37l-9-2" /></>,
  teller: <><ellipse cx="24" cy="12" rx="19" ry="8" fill={creme} /><ellipse cx="24" cy="11" rx="9" ry="3" /><path d="M24 20v24M15 45h18" stroke={FARBE.tinte} strokeWidth="7" /><path d="M24 20v23" stroke={HOLZ} strokeWidth="2.5" /><path d="M4 26c3 4 8 6 12 6m28-6c-3 4-8 6-12 6" /></>,
  buecher: <><path d="M4 43h40" strokeWidth="5" /><path d="M6 12h9v31H6Z" fill={terrakotta} /><path d="M15 7h9v36h-9Z" fill={blaugrau} /><path d="M26 14l9-4 11 29-9 4Z" fill={senf} /><path d="M9 19h3m6-5h3" stroke={creme} /></>,
  schalter: <><rect x="9" y="3" width="30" height="42" rx="5" fill={creme} /><rect x="17" y="11" width="14" height="26" rx="7" fill={LOCH} /><circle cx="24" cy="30" r="7" fill={terrakotta} /></>,
  lampe: <><path d="M14 4h20l7 18H7Z" fill={senf} /><path d="M24 22v18M14 44h20" strokeWidth="6" /><path d="M24 29l-6 5m13-20-5-6-4 8 6 4" stroke={FARBE.tinte} /><path d="M40 28l5 4M40 36h6" stroke={terrakotta} strokeWidth="4" /></>,
  fernseher: FLIMMERT, motor: BOLLERT, wanne: LAEUFT,
};
/** Der Flitzer von der Seite, die Nase rechts. */
const Cabrio = (): ReactNode => <><path d="M3 38V25l5-3h7l3 8h10l3-7 11 4q4 2 4 6v5Z" fill={senf} /><path d="m29 24-5-8" strokeWidth="4" /><circle cx="13" cy="38" r="6.5" fill={LOCH} /><circle cx="36" cy="38" r="6.5" fill={LOCH} /><path d="M13 38v.1M36 38v.1" stroke={creme} strokeWidth="5" /></>;
/** Nur der Flitzer: hier geht es mit ihm hinaus. */
export const Autobild = (): ReactNode => <Bild><g transform="translate(0 -6)"><Cabrio /></g></Bild>;
/** Womit man sabotiert: das Aufziehauto, die Dominosteine, die Laserpistole, der Fernseher, der Motor. Dazu das Dach der Garage, der Flitzer und die Gießkanne. */
const STREICH: Partial<Record<Bildart, ReactNode>> = {
  auto: <><path d="M9 22V11M3 6h12v5H3Z" fill={senf} /><path d="M3 34v-9l9-3 5-9h14l7 9 7 2v10Z" fill={terrakotta} /><path d="M19 22l2-5h7l4 5Z" fill={GLAS} /><circle cx="14" cy="36" r="6.5" fill={LOCH} /><circle cx="35" cy="36" r="6.5" fill={LOCH} /></>,
  domino: <><path d="M3 43h42" strokeWidth="5" /><path d="M35 8h9v34h-9Z" fill={creme} /><path d="m21 14 9-3 9 29-9 3Z" fill={creme} transform="rotate(-2 30 28)" /><path d="m5 22 7-6 19 23-7 5Z" fill={creme} /><path d="M39.5 17v.1M39.5 32v.1M28 21v.1M32 33v.1M13 23v.1M22 34v.1" strokeWidth="5" /></>,
  laser: <><path d="M31 15h16" stroke={FARBE.tinte} strokeWidth="10" /><path d="M31 15h16" stroke="#ff5fc8" strokeWidth="5" /><path d="M3 9h22l7 3v7l-7 3H15l-3 5h-3l-4-5H3Z" fill={pflaume} /><path d="M7 21h10l-3 22H4Z" fill={pflaume} /><path d="M17 24c6 0 6 8-1 8" fill="none" /><path d="M12 9V4h8v5" fill={senf} /></>,
  fernseher: FLIMMERT, motor: BOLLERT, hahn: LAEUFT, heizung: KLOPFT,
  einsteigen: <><Kerl x={22} y={12} /><path d="M22 3v9m-4-4 4 4 4-4" stroke={terrakotta} strokeWidth="3.5" /><Cabrio /></>,
  dach: <><path d="M4 44V25h6v19M44 44V25h-6v19" fill={blaugrau} /><path d="M10 25 5 6l6-2 5 19Z" fill={senf} /><path d="m38 25 5-19-6-2-5 19Z" fill={senf} /><path d="m8 10 5-1m-3 8 5-1m25-6-5-1m3 8-5-1" strokeWidth="3.5" /><path d="M24 40V16m-7 7 7-8 7 8" stroke={terrakotta} strokeWidth="5" /></>,
  kippen: <><path d="M3 45V30h13" fill="none" strokeWidth="5" /><g transform="rotate(62 24 20)"><path d="M14 10a10 9 0 0 1 20 0" fill="none" /><path d="M13 9h22l-3 24H16Z" fill={creme} /><path d="M13 9h22l-1 8H14Z" fill={terrakotta} /></g><path d="M34 22c8 1 9 8 9 22-6 2-10 1-12 0 2-10 1-15-1-18Z" fill={terrakotta} /><path d="M24 40v.1M19 45v.1" stroke={terrakotta} strokeWidth="5" /></>,
  giessen: <><path d="M30 13c13-5 17 16 3 19" stroke={FARBE.tinte} strokeWidth="8" /><path d="M30 13c13-5 17 16 3 19" stroke={blaugrau} strokeWidth="3" /><path d="M15 27 5 13" strokeWidth="8" /><path d="M15 27 5 13" stroke={blaugrau} strokeWidth="3" /><path d="M13 12h20l3 24H12Z" fill={blaugrau} /><path d="M13 19h21" /><path d="M4 21v5m-1 5v5m-1 5v4" stroke={GLAS} strokeWidth="4" /></>,
  reiten: <><g transform="translate(24 32) scale(1.05)"><KreaturG /></g><Kerl x={24} y={7} /></>,
  absitzen: <><g transform="translate(17 32) scale(0.95)"><KreaturG /></g><path d="M20 14C24 3 36 4 39 20m-6-5 6 6 5-7" strokeWidth="4.5" /></>,
  hinausreiten: <><path d="M17 3h28v42H17Z" fill={blattgruen} /><g transform="translate(18 27) scale(1.05)"><KreaturG /></g><path d="M34 12h10m-5-5 5 5-5 5" stroke={creme} strokeWidth="4" /></>,
  segeln: <><path d="M20 23C10 5 4 9 2 24q6-3 9 1 4-4 9 3Zm8 0C38 5 44 9 46 24q-6-3-9 1-4-4-9 3Z" fill={pflaume} /><g transform="translate(24 27) scale(0.85)"><KreaturG /></g><path d="M12 43h24" strokeWidth="4" /></>,
  aussteigen: <><Cabrio /><path d="M22 25C22 9 32 5 41 9m-6-6 6 6-8 4" strokeWidth="4.5" /></>,
};
/** Dieselben Zeichnungen als Gruppe, für die großen Bilder in Anleitung und Übung. (x, y) ist die Mitte, 48 breit. */
const Gruppe = ({ x, y, s = 1, children }: { x: number; y: number; s?: number; children: ReactNode }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s}) translate(-24 -24)`} fill="none" stroke={FARBE.tinte} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">{children}</g>
);
type Lage = { x: number; y: number; s?: number };
export const Pannenbild = ({ spiel }: { spiel: Pannenart }): ReactNode => <Bild>{PANNE[spiel]}</Bild>;

/** Die Waffen des Alien. Klein sehen sie alle gleich aus: Welche es ist, sagt die Farbe ihres Ausgangs, die von außen kommt (farbstil.ts). `kreuz`: Hier passt sie nicht. */
const WAFFE = <><path d="M32 13h13M32 22h13" strokeWidth="5" /><path d="M4 9h25l4 4v9l-4 4H18l-3 4 3 13H7L4 27Z" fill={blaugrau} /><path d="M8 13h15v9H8Z" fill="var(--ausgang, #f2c53d)" /><circle cx="42" cy="17.5" r="4.5" fill="var(--ausgang, #f2c53d)" /><path d="M18 30c7 1 8-3 7-4M11 9V4h10v5" /></>;
export const Waffenbild = ({ kreuz = false }: { kreuz?: boolean }): ReactNode => <Bild>{WAFFE}{kreuz && <><path d="M8 40 40 8" stroke={creme} strokeWidth="11" /><path d="M8 40 40 8" stroke={terrakotta} strokeWidth="6" /></>}</Bild>;
export const WaffenG = (lage: Lage): ReactNode => <Gruppe {...lage}>{WAFFE}</Gruppe>;

export const WerkzeugG = ({ art, ...lage }: Lage & { art: WerkzeugArt }): ReactNode => <Gruppe {...lage}>{WERKZEUG[art]}</Gruppe>;
export const Werkzeugbild = ({ art }: { art: WerkzeugArt }): ReactNode => <Bild>{WERKZEUG[art]}</Bild>;
/** Erledigt. */
export const Hakenbild = (): ReactNode => <svg className="skj-haken" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 13 5 5 9-12" fill="none" stroke={FARBE.tinte} strokeWidth="9" /><path d="m5 13 5 5 9-12" fill="none" stroke="#8fe06a" strokeWidth="4.5" /></svg>;
/** Ob es hier hinausgeht, weiß noch niemand. */
export const Fragebild = (): ReactNode => <Bild><path d="M14 15a10 9 0 1 1 15 8c-4 2-5 4-5 8M24 41v.1" fill="none" strokeWidth="7.5" /></Bild>;

/** Der offene Schuhkarton, schräg von oben. */
export const Kartonbild = (): ReactNode => <Bild><path d="M4 18 13 7h22l9 11Z" fill={LOCH} /><path d="M4 18h40v24H4Z" fill={PAPPE} /><path d="M4 26h40" /><path d="M20 34h8" strokeWidth="5" /></Bild>;
/** Draußen im Garten. */
export const Rausbild = (): ReactNode => <Bild><circle cx="37" cy="11" r="7" fill={senf} /><path d="M3 43q18-15 42-4v4Z" fill={blattgruen} /><Kerl x={19} y={15} /></Bild>;
/** Im Einmachglas mit Deckel: Das Alien hat ihn behalten. */
export const Glasbild = (): ReactNode => (
  <Bild>
    <path d="M12 12h24l4 6v23q0 4-4 4H12q-4 0-4-4V18Z" fill={GLAS} />
    <path d="M17 45V34a7 7 0 0 1 14 0v11Z" fill={blaugrau} /><circle cx="24" cy="25" r="6" fill={creme} />
    <path d="M9 3h30v9H9Z" fill={terrakotta} /><path d="M17 7.5v.1M24 7.5v.1M31 7.5v.1" strokeWidth="4" /><path d="M13 21v14" stroke={creme} strokeWidth="3.5" />
  </Bild>
);
/** Der goldene Schlüssel, wie er über den Kästchen schwebt. */
export const Schluesselbild = (): ReactNode => <Bild><g fill="none"><path d="M24 23v20m0-3h9m-9-7h7" stroke={FARBE.tinte} strokeWidth="11" /><circle cx="24" cy="13" r="8" stroke={FARBE.tinte} strokeWidth="12" /><path d="M24 23v20m0-3h9m-9-7h7" stroke={senf} strokeWidth="5" /><circle cx="24" cy="13" r="8" stroke={senf} strokeWidth="6" /></g></Bild>;
/** Eine Tür ins Grüne. */
export const Ausgangbild = (): ReactNode => <Bild><path d="M8 4h32v40H8Z" fill={blattgruen} /><path d="M8 4 28 11v36L8 44Z" fill={HOLZ} /><path d="M23 28v.1" strokeWidth="6" /></Bild>;
/** Das Gartentor, zwei Latten offen. */
export const Torbild = (): ReactNode => <Bild><path d="M3 43V17l5-6 5 6v26Zm32 0V17l5-6 5 6v26Z" fill={HOLZ} /><path d="M13 21l10 4v15l-10 3m0-14 10 3" fill={WAND} /><path d="M27 32h8m0 0-4-4m4 4-4 4" stroke={blattgruen} strokeWidth="4" /></Bild>;
/** Das Männchen vom Fluchtschild; es hängt auch im Haus über jedem Ausgang. */
export const Fluchtbild = (): ReactNode => (
  <svg className="skj-bild" viewBox="0 0 48 48" aria-hidden="true"><circle cx="30" cy="9" r="5" fill={creme} stroke="none" /><path d="M12 21l8-5 8 3 4 7 7 1M27 19l-6 12 8 5-1 9M21 31l-4 7H7" fill="none" stroke={creme} strokeWidth="5.5" /></svg>
);
/** Eine offene Hand von vorn: halt. */
export const Haltbild = (): ReactNode => <Bild><g transform="translate(0 2)"><path d="M12 27V14a3 3 0 0 1 6 0v8-13a3 3 0 0 1 6 0v12-14a3 3 0 0 1 6 0v15-10a3 3 0 0 1 6 0v18c0 9-5 14-13 14-6 0-9-3-12-8l-6-9c-2-4 3-6 5-3Z" fill={creme} /></g></Bild>;
/** Zugehaltene Augen: Gerade sieht einen niemand. */
export const Versteckbild = (): ReactNode => <Bild><path d="M4 25Q24 6 44 25 24 42 4 25Z" fill={creme} /><circle cx="24" cy="24" r="6" fill={FARBE.tinte} /><path d="M7 43 41 5" stroke={creme} strokeWidth="9" /><path d="M7 43 41 5" stroke={terrakotta} strokeWidth="5" /></Bild>;
export const Springbild = (): ReactNode => <Bild><Kerl x={24} y={9} />{pfeil(9, 40, 0, -20)}{pfeil(39, 40, 0, -20)}<path d="M15 43h18" strokeDasharray="4 5" /></Bild>;
/** Das ganze Haus auf einmal, für die Übersicht des Alien. */
export const Hausbild = (): ReactNode => <Bild><path d="M4 21 24 5l20 16v22H4Z" fill={WAND} /><path d="M4 30h40M19 30v13M30 14v16" /></Bild>;
/** Die Hand ganz nah: zugreifen oder zurück aus der Übersicht. */
export const Handbild = (): ReactNode => <Bild><g transform="translate(2 0) scale(0.92)"><Hand /></g></Bild>;
/** Etwas sinkt auf den Boden. */
export const Abstellbild = (): ReactNode => <Bild><rect x="12" y="20" width="24" height="18" rx="3" fill={HOLZ} />{pfeil(24, 2, 0, 13)}<path d="M4 43h40" strokeWidth="5" /></Bild>;
/** Die Faust auf dem Boden, darunter Risse. */
export const Faustbild = (): ReactNode => (
  <Bild>
    <path d="M17 13V3h14v10" fill={creme} /><path d="M10 17a5 5 0 0 1 5-5h17a6 6 0 0 1 6 6v8a7 7 0 0 1-7 7H17a7 7 0 0 1-7-7Z" fill={creme} />
    <path d="M17 33v-8m7 8v-8m7 8v-8M10 21h12" /><path d="M24 38v7M14 38 7 44M34 38l7 6M4 35H1M44 35h3" stroke={terrakotta} strokeWidth="4" />
  </Bild>
);
/** Jemand fliegt im Bogen davon. */
export const Wurfbild = (): ReactNode => (
  <Bild>
    <path d="M4 44C4 31 8 23 15 18" stroke={terrakotta} strokeWidth="5" /><g transform="translate(29 20) rotate(58) scale(1.55)"><Kerl x={0} y={-9} /></g>
  </Bild>
);
/** Jemand fliegt im Bogen in den offenen Schuhkarton. */
export const Einwurfbild = (): ReactNode => (
  <Bild>
    <path d="M3 27C5 13 13 5 22 5" stroke={terrakotta} strokeWidth="4" /><g transform="translate(31 17) rotate(105) scale(1.25)"><Kerl x={0} y={-9} /></g>
    <path d="M12 29h32l-3 16H15Z" fill="#d9a866" /><path d="M12 29 5 34M44 29l3 5" />
  </Bild>
);
/** Ein großes Ohr, und etwas kommt an. */
export const Horchbild = (): ReactNode => (
  <Bild>
    <path d="M15 37C14 30 7 26 7 17a13 13 0 0 1 26 0c0 8-7 9-8 15s-8 12-10 5Z" fill={creme} /><path d="M14 18a6 6 0 0 1 12 0c0 5-6 4-7 9" />
    <path d="M37 9c3 5 3 12 0 17M43 5c5 8 5 17 0 25" stroke={terrakotta} strokeWidth="4" />
  </Bild>
);
/** Es hat gekracht: ein Zackenstern. */
export const Krachbild = (): ReactNode => <Bild><path d="M24 3l5 10 10-5-3 11 10 4-10 5 4 11-11-4-5 10-5-10-11 4 4-11-10-5 10-4-3-11 10 5Z" fill={senf} /><path d="M24 16v9M24 31v.1" strokeWidth="5" /></Bild>;
/** Weg hier. */
export const Kreuzbild = (): ReactNode => <Bild><path d="M7 7 41 41M41 7 7 41" /></Bild>;
export const Menuebild = (): ReactNode => <Bild><path d="M8 14h32M8 24h32M8 34h32" strokeWidth="5" /></Bild>;

/** Zeigt nach oben; wohin es wirklich geht, dreht das Element ringsum. */
export const Pfeilbild = ({ farbe }: { farbe: string }): ReactNode => <Bild><path d="M24 5 38 38 24 30 10 38Z" fill={farbe} /></Bild>;

/** Das Gesicht der ausgebüxten Kreatur. */
export const Tiergesicht = (): ReactNode => <Bild><g transform="translate(24 27) scale(1.15)"><KreaturG /></g></Bild>;
/** Gesicht einer Figur mit ihrem Erkennungszeichen, damit niemand nur nach der Farbe gehen muss. Bei den verkleideten Pinguinen und beim Churro ist es der Kopf ihrer Zeichnung. */
export const Gesicht = ({ id }: { id: SkinId }): ReactNode => (id === 13 ? <Bild><Churrogesicht /></Bild> : id !== 5 && istPinguin(id) ? <Bild><Pinguingesicht id={id} /></Bild> : (
  <Bild>
    {id === 1 && <><circle cx="10" cy="11" r="6" fill="#3a2430" /><circle cx="38" cy="11" r="6" fill="#3a2430" /></>}
    {id === 4 && <path d="M6 33a7.5 7.5 0 0 1-2-13a7.5 7.5 0 0 1 6-11a8 8 0 0 1 14-4a8 8 0 0 1 14 4a7.5 7.5 0 0 1 6 11a7.5 7.5 0 0 1-2 13Z" fill="#4d3034" />}
    <circle cx="24" cy="25" r="16" fill={id === 5 ? '#4e5a78' : id === 6 ? SKINFARBE[6] : creme} />
    {id === 0 && <path d="M9 37c8 6 22 6 30 0v8H9Z" fill={SKINFARBE[0]} />}
    {id === 1 && <path d="M8 22C8 9 40 9 40 22 30 17 18 17 8 22Z" fill="#3a2430" />}
    {id === 2 && <path d="M7 20C9 8 24 1 40 3c-4 4-1 10 0 17Z" fill={SKINFARBE[2]} />}
    {id === 3 && <><path d="M11 16C11 0 37 0 37 16Z" fill={SKINFARBE[3]} /><path d="M2 23C6 14 14 12 24 12s18 2 22 11C38 20 32 19 24 19S10 20 2 23Z" fill={SKINFARBE[3]} /></>}
    {id === 4 && <><path d="M8 24C6 4 42 4 40 24 34 15 14 15 8 24Z" fill="#4d3034" /><path d="M9 18C13 9 35 9 39 18" fill="none" strokeWidth="9" /><path d="M9 18C13 9 35 9 39 18" fill="none" stroke={SKINFARBE[4]} strokeWidth="4.5" /></>}
    {id === 5 && <>
      <path d="M24 18C21 12 11 14 11 24 11 33 17 38 24 38s13-5 13-14C37 14 27 12 24 18Z" fill={creme} stroke="none" />
      <path d="M8 24C4 3 44 3 40 24" fill="none" strokeWidth="8" /><path d="M8 24C4 3 44 3 40 24" fill="none" stroke={SKINFARBE[5]} strokeWidth="3.5" />
      <ellipse cx="7" cy="26" rx="4.5" ry="7" fill={SKINFARBE[5]} /><ellipse cx="41" cy="26" rx="4.5" ry="7" fill={SKINFARBE[5]} />
      <path d="M18.5 31.5Q24 25 29.5 31.5 24 38 18.5 31.5Z" fill={FARBE.schnabel} strokeWidth="2.2" />
    </>}
    {id === 6 && <>
      <path d="M18 11 26 1l4 10Z" fill="#ffc94d" /><ellipse cx="24" cy="29.5" rx="11.5" ry="9.5" fill={creme} />
      <circle cx="13" cy="11" r="5.5" fill={creme} /><circle cx="35" cy="11" r="5.5" fill={creme} /><path d="M13 11h.1M35 11h.1" strokeWidth="4" /><path d="M20 16h.1M28 16h.1" strokeWidth="2.6" />
    </>}
    {id === 7 && <>
      <path d="M12 18C2 17 2 7 11 7 13 1 21 0 24 3 28 0 36 1 37 7c9 0 9 10-1 11Z" fill="#fff" /><path d="M10 15h28v6.5H10Z" fill={SKINFARBE[7]} />
      <path d="M10 36c8 6 20 6 28 0l-1 6-9 1-4 4-4-4-9-1Z" fill={SKINFARBE[7]} />
    </>}
    <path d={id === 5 ? 'M17.5 24h.1M30.5 24h.1' : id > 5 ? 'M18.5 29h.1M29.5 29h.1' : 'M18 26h.1M30 26h.1'} strokeWidth="5" />
  </Bild>
));
/** Dasselbe vom Alien. */
export const Aliengesicht = ({ nr = 0 }: { nr?: number }): ReactNode => (
  <Bild>
    <path d="M17 13 11 4M31 13l6-9" /><circle cx="10" cy="5" r="3.5" fill={terrakotta} /><circle cx="38" cy="5" r="3.5" fill={terrakotta} />
    <path d="M24 10c12 0 19 7 19 16S35 43 24 43 5 35 5 26s7-16 19-16Z" fill={ALIENFARBEN[nr]} />
    <circle cx="16" cy="25" r="6.5" fill={creme} /><circle cx="32" cy="25" r="6.5" fill={creme} /><path d="M17 26h.1M31 26h.1" strokeWidth="6" /><path d="M18 36q6 4 12 0" />
  </Bild>
);
/** Beim Zuschauen: losfliegen und jemandem hinterher. */
export const Fliegbild = (): ReactNode => <Bild><path d="M3 22 45 5 34 42 22 31Z" fill={creme} /><path d="M45 5 22 31l-1 12 7-7" fill={blaugrau} /></Bild>;
export const Folgebild = (): ReactNode => <Bild><Kerl x={35} y={13} f={terrakotta} /><path d="M3 21h13v16H3Zm13 5 8-5v16l-8-5" fill={blaugrau} /><circle cx="6" cy="16" r="4" fill={creme} /><circle cx="14" cy="15" r="5" fill={creme} /></Bild>;
/** Ein Leben: ausgemalt, solange es da ist, sonst durchgestrichen. */
export const Lebenbild = ({ da }: { da: boolean }): ReactNode => (
  <Bild><path d="M24 41C11 32 5 25 5 17a10 10 0 0 1 19-4 10 10 0 0 1 19 4c0 8-6 15-19 24Z" fill={da ? terrakotta : creme} />{!da && <path d="M8 40 40 6" />}</Bild>
);
