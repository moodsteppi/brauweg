/** Der Terrarienraum im Titelbild, vorn rechts neben dem Bad wie im Spiel: Momos Glashaus, das Aquarium, die Quallenkugel und kleine Welten an der Wand. Gleicher Strich und gleicher Fluchtpunkt (367, -180) wie die Zimmer in Titelszene.tsx. */
import type { ReactNode } from 'react';

import { FARBE } from '../../farben';
import { KreaturG } from '../../jagd/oberflaeche/Bilder';
import { FEIN, Mauerkrone, STRICH, VORN, WELT } from './Titelszene';

/** Vom Raum im Spiel abgenommen (jagd/modelle/terrarien, zimmer.ts): dunkel, damit die Becken leuchten. */
const RAUM = {
  wand: '#5a5686', wand2: '#4a4672', sockel: '#37475a', boden: '#6a6289', fuge: '#534c70', glas: '#c9f2e6', moos: '#5d9a4c', moos2: '#7fb95c', ast: '#8f5d3c', hoehle: '#7d7691', becken: '#49c3d4', tief: '#2f93b0', kies: '#f0d79a',
  kugel: '#a596ff', qualle: '#ff9ed2', fisch: '#ff9a4d', fisch2: '#ffd94d', welten: ['#9be86a', '#ffb45e'],
} as const;
/** Ein Fenster in der rechten Wand: `a` bis `b` in die Tiefe (0 hinten, 1 vorn), `u` bis `o` in der Höhe. */
const anDerWand = (a: number, b: number, u: number, o: number): string => `M${[[a, u], [b, u], [b, o], [a, o]].map(([t, h]) => `${Math.round(602 + 38 * t! + (10 + 25 * t!) * h!)} ${Math.round(498 + 92 * t! - 66 * (1 - t!) * h!)}`).join('L')}Z`;

const Fisch = ({ x, y, farbe, s = 1 }: { x: number; y: number; farbe: string; s?: number }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s})`} fill={farbe} {...FEIN} strokeWidth="2.5"><path d="M9 0L20 -8V8Z" /><ellipse rx="12" ry="8" /><circle cx="-5" cy="-2" r="1.2" /></g>
);

export const Terrarien = (): ReactNode => (
  <>
    <path d={`M371 432H612L675 ${VORN}V${VORN + 36}H371Z`} fill={WELT.bretter} {...STRICH} />
    <path d={`M371 432H612L675 ${VORN}H371Z`} fill={RAUM.wand} /><path d="M371 480H605V498H371Z" fill={RAUM.sockel} />
    <path d={`M675 ${VORN}L612 432L602 498L640 ${VORN}Z`} fill={RAUM.wand2} />
    {RAUM.welten.map((f, i) => <path key={f} d={anDerWand(0.05 + i * 0.25, 0.24 + i * 0.25, 0.14, 0.72)} fill={f} {...FEIN} />)}
    <path d={`M371 498H602L640 ${VORN}H371Z`} fill={RAUM.boden} {...FEIN} /><path d={`M371 524H613M371 556H626M436 498L432 ${VORN}M500 498L510 ${VORN}M556 498L578 ${VORN}`} stroke={RAUM.fuge} strokeWidth="3" />
    {/* Was leuchtet, wirft einen Schein auf Wand und Boden. */}
    <ellipse cx="536" cy="480" rx="46" ry="40" fill={RAUM.kugel} opacity="0.35" /><ellipse cx="566" cy="584" rx="76" ry="14" fill={RAUM.becken} opacity="0.4" />
    {/* Die Quallenkugel */}
    <path d="M522 502H550L556 520H516Z" fill={RAUM.sockel} {...FEIN} /><circle cx="536" cy="480" r="25" fill={RAUM.kugel} {...FEIN} strokeWidth="4.5" />
    <path d="M526 486q-4 6 0 11M536 487q4 6 0 12M546 486q4 6 0 11" fill="none" stroke={RAUM.qualle} strokeWidth="3.5" strokeLinecap="round" /><path d="M522 485C522 464 550 464 550 485Z" fill={RAUM.qualle} /><path d="M519 470Q523 462 531 460" fill="none" stroke={FARBE.creme} strokeWidth="4" strokeLinecap="round" />
    {/* Momos Glashaus: hinten Ast und Höhle, vorn Moos, und sie schaut heraus. */}
    <path d="M384 484L383 452H474L490 484Z" fill={RAUM.glas} opacity="0.5" /><path d="M384 484H490V580H384Z" fill="#2f5a4c" />
    <path d="M388 520C412 498 440 512 462 496C470 490 480 488 488 490" fill="none" stroke={FARBE.tinte} strokeWidth="13" /><path d="M388 520C412 498 440 512 462 496C470 490 480 488 488 490" fill="none" stroke={RAUM.ast} strokeWidth="7" />
    <path d="M396 505c-8 -12 6 -20 12 -12c4 -10 20 -6 17 4c8 2 6 12 -2 12z" fill={RAUM.moos2} {...FEIN} /><path d="M384 580V556Q396 544 410 554Q430 542 448 556Q468 544 490 558V580Z" fill={RAUM.moos} {...FEIN} />
    <g transform="translate(443 540) scale(1.5)"><KreaturG /></g>
    <path d="M394 492V536M402 492V512" stroke={FARBE.creme} strokeWidth="5" strokeLinecap="round" opacity="0.75" />
    <path d="M384 484H490V580H384ZM384 484L383 452H474L490 484" fill="none" {...STRICH} />
    {/* Das Aquarium */}
    <path d="M506 540L503 526H605L628 540Z" fill="#b6f0f2" {...FEIN} /><path d="M506 540H628V584H506Z" fill={RAUM.becken} /><path d="M506 562Q536 554 566 562T628 562V584H506Z" fill={RAUM.tief} /><path d="M506 584V578Q530 572 556 578T628 576V584Z" fill={RAUM.kies} />
    <path d="M518 580c-6 -10 6 -14 0 -26M612 579c6 -10 -6 -14 0 -24M604 580c-5 -8 3 -10 0 -17" fill="none" stroke={RAUM.moos2} strokeWidth="5" strokeLinecap="round" />
    <Fisch x={550} y={558} farbe={RAUM.fisch} /><Fisch x={586} y={566} farbe={RAUM.fisch2} s={0.72} /><g fill="none" stroke={FARBE.creme} strokeWidth="2.5"><circle cx="534" cy="549" r="3" /><circle cx="529" cy="556" r="2" /></g>
    <path d="M506 540H628V584H506Z" fill="none" {...STRICH} />

    <Mauerkrone d={`M371 432H612L675 ${VORN}H371Z`} farbe={FARBE.creme} />
    <path d={`M371 ${VORN + 18}H675`} stroke={WELT.fuge} strokeWidth="3" /><path d={`M371 ${VORN + 10}V${VORN + 36}H675V${VORN + 10}`} fill="none" {...STRICH} />
  </>
);
