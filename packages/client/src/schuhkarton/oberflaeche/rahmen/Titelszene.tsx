/** Was nur das Titelbild braucht: die Landschaft ums Haus, das aufgedeckte Haus mit seinen vier Zimmern, die Garage mit dem Raumschiff, der lange Arm. Farben stehen in den Teilen, nicht im CSS. */
import type { ReactNode } from 'react';

import { FARBE } from '../../farben';
import { Fluchtschild, HAUSFARBE } from '../../jagd/oberflaeche/Kulisse';
import { AlienArm, MenschG } from './Figuren';

/** Dicker als in der Anleitung: Auf dem Handy ist das ganze Bild keine 350 Punkte breit. */
export const STRICH = { stroke: FARBE.tinte, strokeWidth: 5, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
export const FEIN = { ...STRICH, strokeWidth: 3.5 } as const;

/** Die Farben der Spielwelt, von Karte, Haus und Garage abgenommen. */
export const WELT = {
  himmel: '#cfe3e6', fern: '#8fb98a', wiese: HAUSFARBE.wiese, halm: '#7fae66', weg: '#ead0a0', strasse: '#8d8792', wasser: '#a5d3e0', fels: '#a9b3b8', tanne: '#4b8a68', tanne2: '#3f7760', laub: '#83b05a', laub2: '#a5bf5c', stamm: '#8f5d3c',
  tor: '#5f9a58', knauf: '#e0a03a', bretter: '#d8b27c', fuge: '#a47d4c', zaun: '#f0dcb4',
} as const;
const ZIMMER = {
  blau: '#6fa3b6', blau2: '#5d90a4', rosa: '#dfaa98', rosa2: '#cd9584', gruen: '#c0d6a0', gruen2: '#a6c386', gelb: '#f3dc9a', gelb2: '#e8bf5e', flausch: '#b3a0c4', dielen: '#d3a273', dielen2: '#b98454', hell: '#e6dfce', kachel: '#f1f3e8', kachel2: '#a5c7c1',
  grau: '#9d96ad', grau2: '#89829b', beton: '#b5b0be', beton2: '#8f889c',
} as const;
/** So weit nach vorn reichen Bad und Garage; hier steht ihre vordere Mauer. */
export const VORN = 590;
const LAMPEN = ['#7df0d2', FARBE.senf, '#ff9ed2'] as const;

/* ------------------------------------------------ Landschaft */
const Berg = ({ x, y, b, h }: { x: number; y: number; b: number; h: number }): ReactNode => (
  <g transform={`translate(${x} ${y})`}>
    <path d={`M${-b / 2} 0L0 ${-h}L${b / 2} 0Z`} fill={WELT.fels} {...FEIN} />
    <path d={`M0 ${-h}L${b * 0.19} ${-h * 0.62}L${b * 0.1} ${-h * 0.68}L${b * 0.03} ${-h * 0.52}L${-b * 0.06} ${-h * 0.66}L${-b * 0.18} ${-h * 0.64}Z`} fill={FARBE.creme} {...FEIN} />
  </g>
);
const Tanne = ({ x, y, s = 1, hell }: { x: number; y: number; s?: number; hell?: boolean }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-6 -20V2H6V-20Z" fill={WELT.stamm} {...FEIN} />
    <path d="M0 -122L20 -84L12 -86L31 -50L20 -53L40 -14Q0 -4 -40 -14L-20 -53L-31 -50L-12 -86L-20 -84Z" fill={hell ? WELT.tanne : WELT.tanne2} {...FEIN} />
  </g>
);
const Laubbaum = ({ x, y, s = 1, hell }: { x: number; y: number; s?: number; hell?: boolean }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-7 -44L-9 2H9L7 -44Z" fill={WELT.stamm} {...FEIN} />
    <path d="M-30 -42C-50 -48 -48 -76 -32 -80C-32 -104 0 -114 14 -100C36 -102 46 -80 38 -68C48 -52 32 -38 18 -42C6 -32 -18 -32 -30 -42Z" fill={hell ? WELT.laub2 : WELT.laub} {...FEIN} />
  </g>
);
export const Busch = ({ x, y, s = 1 }: { x: number; y: number; s?: number }): ReactNode => (
  <path transform={`translate(${x} ${y}) scale(${s})`} d="M-34 0C-46 -10 -36 -28 -22 -26C-18 -42 6 -44 12 -32C28 -38 42 -20 34 0Z" fill={WELT.laub} {...FEIN} />
);
/** Die Straßenlaterne; ihr Schirm ist eine kleine Untertasse. */
const Laterne = ({ x, y, s = 1 }: { x: number; y: number; s?: number }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M0 0V-118Q0 -142 26 -140" fill="none" stroke={FARBE.tinte} strokeWidth="13" strokeLinecap="round" />
    <path d="M0 0V-118Q0 -142 26 -140" fill="none" stroke="#3f7760" strokeWidth="6" strokeLinecap="round" />
    <ellipse cx="34" cy="-120" rx="12" ry="9" fill="#fff0b0" {...FEIN} />
    <path d="M4 -124C8 -132 18 -132 20 -136C24 -146 44 -146 48 -136C50 -132 60 -132 64 -124C54 -116 14 -116 4 -124Z" fill={WELT.knauf} {...FEIN} />
  </g>
);
const Vogel = ({ x, y, s = 1 }: { x: number; y: number; s?: number }): ReactNode => (
  <path transform={`translate(${x} ${y}) scale(${s})`} d="M-30 -10Q-14 -16 -2 0Q8 -18 28 -16Q14 -8 6 6L12 14L0 9Q-10 -4 -30 -10Z" fill={FARBE.tinte} />
);

/** Himmel, Berge, Wald, Straße und Wiese. Als Insel läuft alles in einen weichen, unregelmäßigen Rand aus; sonst füllt es das Bild bis an die Kanten. */
export const Landschaft = ({ insel }: { insel?: boolean }): ReactNode => (
  <>
    {insel
      ? <path d="M62 262C6 226 22 140 80 122C96 58 170 34 222 58C286 10 420 10 470 36C530 0 640 10 672 58C742 60 786 124 758 176C790 214 760 252 730 262Z" fill={WELT.himmel} opacity="0.8" />
      : <rect width="800" height="600" fill={WELT.himmel} />}
    <Berg x={142} y={240} b={210} h={176} />
    <Berg x={700} y={240} b={150} h={124} />
    <Berg x={606} y={240} b={240} h={198} />
    {insel
      ? <path d="M60 330C14 312 10 258 34 236C58 210 86 208 112 206C180 184 260 190 330 196H470C560 176 640 186 690 200C738 204 772 220 782 250C790 280 780 316 740 330Z" fill={WELT.fern} />
      : <path d="M-10 300V206C60 186 130 200 180 192C300 180 500 190 560 184C660 176 740 196 810 190V300Z" fill={WELT.fern} />}
    <Tanne x={62} y={258} s={0.94} /><Laubbaum x={176} y={236} s={0.72} hell /><Tanne x={124} y={246} s={1.12} hell />
    <Tanne x={742} y={262} s={1.1} />
    {insel ? (
      <>
        <path d="M60 268C6 288 -6 340 8 388C22 420 -16 462 0 508C10 556 66 566 96 588C150 612 240 596 310 602C430 614 560 610 676 602C742 604 772 572 780 536C812 500 796 450 790 410C806 360 806 300 742 266Z" fill={WELT.wiese} opacity="0.45" />
        <path d="M70 272C22 292 10 340 22 386C34 420 2 464 16 504C26 544 76 552 106 574C156 594 240 580 312 586C430 596 560 594 668 588C730 588 756 562 764 528C794 494 780 450 774 410C790 362 784 304 732 270Z" fill={WELT.wiese} />
      </>
    ) : <path d="M-10 268C120 244 680 244 810 268V610H-10Z" fill={WELT.wiese} />}
    {insel
      ? <Strasse oben="M36 312C76 272 134 250 210 246H560C640 246 712 256 762 284" unten="M772 318C712 286 640 274 560 274H210C140 278 84 298 32 350" mitte="M44 330C90 286 140 264 210 260M560 260C640 260 706 270 760 298" />
      : <Strasse oben="M-10 312C50 266 130 250 210 246H560C640 246 730 254 810 284" unten="M810 320C730 284 640 274 560 274H210C140 278 60 300 -10 352" mitte="M-10 332C54 284 138 264 210 260M560 260C640 260 730 270 810 302" />}
    <Laterne x={608} y={312} s={0.84} />
    <Bach ende={insel ? [588, 572] : [620, 620]} /><Laubbaum x={676} y={402} s={0.8} />
    <path d="M150 330l8 -15m-1 21l15 -13M644 462l8 -14m-1 20l14 -12M678 530l8 -14m-1 20l14 -12M124 486l8 -14m0 20l14 -12" fill="none" stroke={WELT.halm} strokeWidth="5" strokeLinecap="round" />
    <Vogel x={690} y={76} s={0.9} /><Vogel x={736} y={104} s={0.55} />
  </>
);
/** Ohne Strich an den Enden: Am weichen Rand der Insel sähe sie sonst abgeschnitten aus. `unten` läuft zurück, damit beide Ränder eine Fläche ergeben. */
const Strasse = ({ oben, unten, mitte }: { oben: string; unten: string; mitte: string }): ReactNode => (
  <>
    <path d={`${oben}${unten.replace('M', 'L')}Z`} fill={WELT.strasse} /><path d={oben + unten} fill="none" {...FEIN} strokeLinecap="butt" />
    <path d={mitte} fill="none" stroke={FARBE.creme} strokeWidth="4" strokeDasharray="18 13" />
  </>
);
/** Der Bach rechts im Garten, mit zwei Trittsteinen. `ende`: So weit reichen linkes und rechtes Ufer nach unten. */
const Bach = ({ ende: [links, rechts] }: { ende: readonly [number, number] }): ReactNode => (
  <>
    <path d={`M716 294C712 330 740 350 734 384C728 420 706 446 712 484C716 520 738 540 718 ${links}L758 ${rechts}C776 536 752 510 752 480C752 446 768 424 766 384C764 346 734 330 738 300Z`} fill={WELT.wasser} />
    <path d={`M716 294C712 330 740 350 734 384C728 420 706 446 712 484C716 520 738 540 718 ${links}M758 ${rechts}C776 536 752 510 752 480C752 446 768 424 766 384C764 346 734 330 738 300`} fill="none" {...FEIN} strokeLinecap="butt" />
    <path d="M748 366Q752 380 748 394M728 466Q726 480 730 494" fill="none" stroke={FARBE.creme} strokeWidth="4" strokeLinecap="round" />
    <ellipse cx="740" cy="430" rx="13" ry="7" fill={WELT.fels} {...FEIN} /><ellipse cx="740" cy="526" rx="13" ry="7" fill={WELT.fels} {...FEIN} />
  </>
);

/* ------------------------------------------------ Das Haus */
/** Ein Schlüssel wie im Kästchen der Anleitung, der Ring bei (x, y). */
export const Schluessel = ({ x, y, s = 1, dreh = 0 }: { x: number; y: number; s?: number; dreh?: number }): ReactNode => (
  <g transform={`translate(${x} ${y}) rotate(${dreh}) scale(${s})`} fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d="M0 9V43M0 40H12M0 30H9" stroke={FARBE.tinte} strokeWidth="14" /><circle r="11" stroke={FARBE.tinte} strokeWidth="15" />
    <path d="M0 9V43M0 40H12M0 30H9" stroke={FARBE.senf} strokeWidth="6.5" /><circle r="11" stroke={FARBE.senf} strokeWidth="7" />
  </g>
);
export const Mauerkrone = ({ d, farbe }: { d: string; farbe: string }): ReactNode => (
  <g fill="none" strokeLinecap="round" strokeLinejoin="round"><path d={d} stroke={FARBE.tinte} strokeWidth="14" /><path d={d} stroke={farbe} strokeWidth="6.5" /></g>
);
/** Die Ränder der Mauern von oben: außen herum, quer zwischen den Zimmern und einmal längs. */
const MAUERN = 'M110 420L195 222H530L610 420ZM161 301H562M355 222L361 420';

/**
 * Das Haus wie im Spiel: Dach ab, Blick schräg von vorn oben. Alle Linien in die Tiefe laufen auf den Punkt (367, -180) zu.
 * Hinten Schlafzimmer und Flur, vorn Wohnzimmer und Küche. Die vordere Mauer verdeckt den vordersten Streifen Boden
 * und die Füße derer, die dort stehen (`children`).
 */
export const Haus = ({ children }: { children?: ReactNode }): ReactNode => (
  <>
    <path d="M110 420L195 222H530L610 420V474H110Z" fill={WELT.bretter} {...STRICH} />
    {/* Schlafzimmer */}
    <path d="M161 301L195 222H355L357 301Z" fill={ZIMMER.blau} /><path d="M161 301L195 222L204 272L193 301Z" fill={ZIMMER.blau2} />
    <path d="M204 272H356L357 301H193Z" fill={ZIMMER.flausch} {...FEIN} />
    {/* Flur */}
    <path d="M355 222H530L562 301H357Z" fill={ZIMMER.rosa} /><path d="M562 301L530 222L522 272L532 301Z" fill={ZIMMER.rosa2} />
    <path d="M356 272H522L532 301H357Z" fill={ZIMMER.hell} {...FEIN} />
    <path d="M250 301V274H330V301Z" fill={FARBE.creme} {...FEIN} /><path d="M282 301V274H330V301Z" fill={FARBE.terrakotta} {...FEIN} /><path d="M298 288H299M314 288H315" stroke={FARBE.creme} strokeWidth="9" strokeLinecap="square" /><path d="M240 301V254H250V301Z" fill={WELT.stamm} {...FEIN} />
    <path d="M385 301V238H433V301Z" fill={WELT.stamm} {...FEIN} /><path d="M390 262H428M390 284H428" stroke={FARBE.tinte} strokeWidth="3" /><path d="M396 260V246M404 260V244M414 260V248" stroke={FARBE.senf} strokeWidth="6" /><path d="M398 282V268M410 282V266M420 282V270" stroke={FARBE.creme} strokeWidth="6" />
    {/* Wohnzimmer */}
    <path d="M110 420L161 301H358L361 420Z" fill={ZIMMER.gruen} /><path d="M110 420L161 301L171 361L150 420Z" fill={ZIMMER.gruen2} />
    <path d="M190 306V356M212 306V356M234 306V356M256 306V356M278 306V356M300 306V356M322 306V356M344 306V356" stroke={ZIMMER.gruen2} strokeWidth="6" strokeDasharray="7 11" strokeLinecap="round" />
    <path d="M171 361H359L361 420H150Z" fill={ZIMMER.dielen} {...FEIN} /><path d="M166 376H359M159 396H360" stroke={ZIMMER.dielen2} strokeWidth="3" />
    {/* Küche */}
    <path d="M358 301H562L610 420H361Z" fill={ZIMMER.gelb} /><path d="M364 312H552M364 336H552" stroke={ZIMMER.gelb2} strokeWidth="12" strokeDasharray="12 12" /><path d="M376 324H552M376 348H552" stroke={ZIMMER.gelb2} strokeWidth="12" strokeDasharray="12 12" />
    <path d="M610 420L562 301L552 361L573 420Z" fill={ZIMMER.gelb2} />
    <path d="M359 361H552L573 420H361Z" fill={ZIMMER.kachel} {...FEIN} /><path d="M360 378H558M360 398H565M400 361L398 420M440 361L444 420M480 361L490 420M518 361L534 420" stroke={ZIMMER.kachel2} strokeWidth="4" />

    <Mauerkrone d={MAUERN} farbe={FARBE.creme} />
    <MenschG id={3} x={222} y={390} s={0.55} miene="erschrocken" />
    <Sofa x={218} y={402} />
    <Tisch x={432} y={412} />
    {children}
    <Mauerkrone d="M110 420H610" farbe={FARBE.creme} />
    <path d="M110 438H610M110 456H610" stroke={WELT.fuge} strokeWidth="3" /><path d="M110 430V474H610V430" fill="none" {...STRICH} />
  </>
);
const Sofa = ({ x, y }: { x: number; y: number }): ReactNode => (
  <g transform={`translate(${x} ${y})`} fill={FARBE.pflaume} {...FEIN}>
    <path d="M-48 -8V-46Q-48 -56 -38 -56H38Q48 -56 48 -46V-8Z" /><path d="M0 -54V-26" />
    <path d="M-44 -28H44V-4H-44Z" fill="#934a70" /><path d="M0 -28V-4" />
    <path d="M-60 0V-32Q-60 -40 -52 -40Q-44 -40 -44 -32V0ZM60 0V-32Q60 -40 52 -40Q44 -40 44 -32V0Z" />
  </g>
);
/** Der Küchentisch von schräg oben, mit Läufer und Obstschale. */
const Tisch = ({ x, y }: { x: number; y: number }): ReactNode => (
  <g transform={`translate(${x} ${y})`} fill="#c98a52" {...FEIN}>
    <path d="M-46 0V-26H-38V0ZM46 0V-26H38V0Z" /><path d="M-40 -46H40L54 -22H-54Z" /><path d="M-54 -22H54V-14H-54Z" />
    <path d="M-15 -46H15L20 -22H-20Z" fill={FARBE.terrakotta} /><path d="M-13 -34H13" stroke={FARBE.creme} strokeWidth="4" />
    <circle cx="-7" cy="-46" r="7" fill={FARBE.senf} /><circle cx="7" cy="-46" r="7" fill={FARBE.terrakotta} /><path d="M-18 -44H18Q14 -28 0 -28Q-14 -28 -18 -44Z" fill={FARBE.blaugrau} />
  </g>
);

/** Die Garage, vorn rechts angebaut: grauer Beton, Leuchtplanet an der Wand, mittendrin das runde Raumschiff. */
export const Garage = (): ReactNode => (
  <>
    <path d={`M371 432H612L675 ${VORN}V${VORN + 36}H371Z`} fill={WELT.bretter} {...STRICH} />
    <path d={`M371 432H612L675 ${VORN}H371Z`} fill={ZIMMER.grau} /><path d={`M675 ${VORN}L612 432L602 498L640 ${VORN}Z`} fill={ZIMMER.grau2} />
    <path d="M456 450h22m62 0h22M548 468h22M436 486h22m110 0h22" stroke={ZIMMER.grau2} strokeWidth="7" />
    <g fill="none" strokeLinecap="round"><circle cx="410" cy="464" r="11" stroke={LAMPEN[2]} strokeWidth="6" /><path d="M389 472Q412 472 431 456" stroke={LAMPEN[0]} strokeWidth="6" /></g>
    <path d={`M371 498H602L640 ${VORN}H371Z`} fill={ZIMMER.beton} {...FEIN} /><path d={`M371 530H615M420 498L414 ${VORN}M560 498L582 ${VORN}`} stroke={ZIMMER.beton2} strokeWidth="3" />
    <Untertasse x={497} y={528} s={1.08} />
    <Mauerkrone d={`M371 432H612L675 ${VORN}H371Z`} farbe="#cfc8d8" />
    <path d={`M371 ${VORN + 18}H675`} stroke={WELT.fuge} strokeWidth="3" /><path d={`M371 ${VORN + 10}V${VORN + 36}H675V${VORN + 10}`} fill="none" {...STRICH} />
  </>
);
const Untertasse = ({ x, y, s = 1 }: { x: number; y: number; s?: number }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s})`} {...FEIN}>
    <path d="M-62 14Q-48 38 0 38Q48 38 62 14Z" fill="#6d6780" />
    <ellipse rx="98" ry="28" fill="#c9c2d4" strokeWidth="4.5" /><ellipse cy="-7" rx="64" ry="16" fill="#8d86a3" />
    <path d="M-58 -10C-56 -76 56 -76 58 -10Q0 14 -58 -10Z" fill="#b2dc86" strokeWidth="4.5" /><path d="M-40 -26C-36 -42 -26 -50 -14 -54" fill="none" stroke={FARBE.creme} strokeWidth="6" />
    {[-78, -47, -16, 16, 47, 78].map((l, i) => <circle key={l} cx={l} cy={Math.round(18 * Math.sqrt(1 - (l / 98) ** 2) + 1)} r="6" fill={LAMPEN[i % 3]} strokeWidth="2.5" />)}
  </g>
);

/* ------------------------------------------------ Das Alien greift zu */
/** Der Arm steigt hinter dem Haus auf und kommt vorn herunter; der Bogen zerfällt am Scheitel, damit das Haus dazwischen passt. */
const AUFWAERTS = 'M432 262C430 160 434 84 488 82', ABWAERTS = 'M486 82C540 80 548 150 548 246';
const Aermel = ({ d }: { d: string }): ReactNode => (
  <g fill="none"><path d={d} stroke={FARBE.tinte} strokeWidth="54" /><path d={d} stroke={FARBE.blaugrau} strokeWidth="45" /><path d={d} stroke={FARBE.creme} strokeWidth="45" strokeDasharray="15 30" /></g>
);
export const ArmHinten = (): ReactNode => <g className="sk-titel-arm"><Aermel d={AUFWAERTS} /></g>;
export const ArmVorn = (): ReactNode => (
  <g className="sk-titel-arm">
    <AlienArm x={548} y={322} s={0.98} laenge={30} />
    <Aermel d={ABWAERTS} /><path d="M524 246H572" {...STRICH} />
  </g>
);
/** Schulter und Rücken im selben Ringelhemd, damit der Arm nicht aus dem Nichts kommt. */
export const Schulter = (): ReactNode => (
  <path d="M340 262C344 208 396 180 444 214V262Z" fill={FARBE.blaugrau} {...STRICH} />
);
/** Lider zum Blinzeln, für ein AlienG mit derselben Lage. Zu sehen sind sie nur, solange rahmen.css sie bewegt; in der Datei für die Startseite bleiben die Augen offen. */
export const Lider = ({ x, y, s }: { x: number; y: number; s: number }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s})`}><g className="sk-titel-lid" opacity="0">{[-46, 46].map((l) => <g key={l}><ellipse cx={l} cy="-10" rx="30" ry="27" fill={FARBE.pflaume} /><path d={`M${l - 26} -10Q${l} 16 ${l + 26} -10`} fill="none" {...FEIN} strokeWidth="5" /></g>)}</g></g>
);
/** Die andere Hand hält sich an der hinteren Mauer fest. */
export const Klammerhand = ({ x, y }: { x: number; y: number }): ReactNode => (
  <g transform={`translate(${x} ${y})`} fill="none" strokeLinecap="round">
    {[-22, 0, 22].map((f) => <g key={f}><path d={`M${f} -8V12`} stroke={FARBE.tinte} strokeWidth="24" /><path d={`M${f} -8V12`} stroke={f === 0 ? '#a65c80' : FARBE.pflaume} strokeWidth="16" /></g>)}
  </g>
);

/* ------------------------------------------------ Vorn im Garten */
/** Lattenzaun von links nach rechts, Fuß bei `y`. */
export const Zaun = ({ x, y, n }: { x: number; y: number; n: number }): ReactNode => (
  <g transform={`translate(${x} ${y})`} fill={WELT.zaun} {...FEIN}>
    <path d={`M-4 -12H${n * 16}M-4 -24H${n * 16}`} strokeWidth="6" />
    {Array.from({ length: n }, (_, i) => <path key={i} d={`M${i * 16} 0V-28L${i * 16 + 6} -36L${i * 16 + 12} -28V0Z`} />)}
  </g>
);
/** Das Gartentor mit dem Fluchtschild, Mitte unten bei (x, y). Der Pfeil zeigt nach links, dorthin, wo der Weg hinausführt. */
export const Gartentor = ({ x, y, s = 1 }: { x: number; y: number; s?: number }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s})`} fill={WELT.tor} {...STRICH} strokeWidth="4">
    <path d="M-60 0V-92H-44V0ZM60 0V-92H44V0Z" /><path d="M-44 -86H44V-76H-44Z" />
    <circle cx="-52" cy="-100" r="13" fill={WELT.knauf} /><circle cx="52" cy="-100" r="13" fill={WELT.knauf} />
    <g transform="scale(-1 1)"><Fluchtschild x={0} y={-82} s={0.9} /></g>
  </g>
);
/** Der Weg vorn am Haus entlang, durchs Tor und links hinauf zur Straße. */
export const Weg = (): ReactNode => (
  <path d="M694 570L654 561V540H170C130 540 112 520 112 488C112 452 118 420 106 388C94 354 92 330 106 294L76 312C60 340 50 370 46 400C42 440 30 470 36 500C44 546 96 574 170 580C340 588 560 586 694 582Z" fill={WELT.weg} {...FEIN} />
);

/** Der Rumpf hört am Saum auf, darunter kommen eigene Beine. */
const RUMPF = 'sk-titel-rumpf';
/** Einer im Lauf nach links, Füße bei (x, y); die Striche hinter ihm folgen der Biegung des Wegs. Die Figuren können nur stehen; hier laufen sie mit angezogenem Knie, sonst liest man die Flucht nicht. */
export const Renner = ({ x, y, s }: { x: number; y: number; s: number }): ReactNode => (
  <>
    <path d={`M${x} ${y + 12}q5 12 15 18M${x + 17} ${y + 8}q4 9 11 14`} fill="none" stroke={FARBE.creme} strokeWidth="6" strokeLinecap="round" />
    <g transform={`translate(${x} ${y}) rotate(-9) scale(${s})`}>
        <path d="M8 -36L15 -19L34 -19M-8 -36L-25 -27L-24 -8" fill="none" stroke={FARBE.tinte} strokeWidth="16" strokeLinejoin="round" /><path d="M8 -36L15 -19L34 -19M-8 -36L-25 -27L-24 -8" fill="none" stroke="#3b4353" strokeWidth="10.5" strokeLinejoin="round" />
        <ellipse cx="38" cy="-20" rx="6" ry="10" fill={FARBE.creme} {...FEIN} /><ellipse cx="-28" cy="-4" rx="11" ry="6" fill={FARBE.creme} {...FEIN} />
        <clipPath id={RUMPF}><path d="M-60 -170H60V-31H-60Z" /></clipPath>
        <g clipPath={`url(#${RUMPF})`}><MenschG id={0} haltung="jubelt" /></g>
    </g>
  </>
);
