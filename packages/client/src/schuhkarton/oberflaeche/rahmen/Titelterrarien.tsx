/** Der Terrarienraum im Titelbild, vorn rechts neben dem Bad wie im Spiel: Momos Glashaus, das Spacarium und der kleine Planet auf Tischen, das große Aquarium mit jemandem darin und kleine Welten an der Wand. Gleicher Strich und gleicher Fluchtpunkt (367, -180) wie die Zimmer in Titelszene.tsx. */
import type { ReactNode } from 'react';

import { FARBE } from '../../farben';
import { KreaturG } from '../../jagd/oberflaeche/Bilder';
import { FEIN, Mauerkrone, STRICH, VORN, WELT } from './Titelszene';

/** Vom Raum im Spiel abgenommen (jagd/modelle/terrarien, zimmer.ts): dunkel, damit die Becken leuchten. */
const RAUM = {
  wand: '#5a5686', wand2: '#4a4672', sockel: '#37475a', boden: '#6a6289', fuge: '#534c70', glas: '#c9f2e6', moos: '#5d9a4c', moos2: '#7fb95c', ast: '#8f5d3c', hoehle: '#7d7691', becken: '#49c3d4', tief: '#2f93b0', kies: '#f0d79a',
  holz: '#b98a5e', weltall: '#231a45', energie: '#c77bff', qualle: '#ff9ed2', fisch: '#ff9a4d', fisch2: '#ffd94d', welten: ['#9be86a', '#ffb45e'],
} as const;
/** Ein Fenster in der rechten Wand: `a` bis `b` in die Tiefe (0 hinten, 1 vorn), `u` bis `o` in der Höhe. */
const anDerWand = (a: number, b: number, u: number, o: number): string => `M${[[a, u], [b, u], [b, o], [a, o]].map(([t, h]) => `${Math.round(602 + 38 * t! + (10 + 25 * t!) * h!)} ${Math.round(498 + 92 * t! - 66 * (1 - t!) * h!)}`).join('L')}Z`;

/** Vom Boden bis zur Decke, und jemand schwimmt darin: Um den Kopf hat er eine Luftblase, und mit der Hand hält er sich an einem großen Fisch fest. */
const Aquarium = (): ReactNode => (
  <>
    <path d="M552 444H617V584H552Z" fill={RAUM.becken} /><path d="M552 520Q568 512 585 520T617 518V584H552Z" fill={RAUM.tief} /><path d="M552 584V574Q568 567 586 574T617 571V584Z" fill={RAUM.kies} />
    <path d="M552 452Q560 447 568 452T585 452T601 452T617 452" fill="none" stroke={FARBE.creme} strokeWidth="3.5" strokeLinecap="round" />
    {/* Koralle und Tang am Grund, oben eine Qualle. */}
    <path d="M601 574V556M601 566L594 557M601 562L609 551" fill="none" stroke={RAUM.qualle} strokeWidth="5.5" strokeLinecap="round" /><path d="M559 575c-5 -11 6 -14 0 -27M567 576c-4 -8 4 -10 0 -18" fill="none" stroke={RAUM.moos2} strokeWidth="5" strokeLinecap="round" />
    <path d="M598 478q-3 5 0 10M604 479q3 5 0 11M610 478q3 5 0 9" fill="none" stroke={RAUM.qualle} strokeWidth="2.8" strokeLinecap="round" /><path d="M594 478C594 463 614 463 614 478Z" fill={RAUM.qualle} {...FEIN} strokeWidth="2.5" />
    {/* Der Fisch zieht, der Taucher hängt daran. */}
    <g transform="translate(597 516)" fill={RAUM.fisch2} {...FEIN} strokeWidth="3"><path d="M-11 0L-21 -8V8Z" /><ellipse rx="14" ry="10" /><path d="M-2 -9q4 -7 9 -2" fill={RAUM.fisch} /><circle cx="7" cy="-2.5" r="1.4" /></g>
    <path d="M578 529L589 520" stroke={FARBE.tinte} strokeWidth="8" strokeLinecap="round" /><path d="M578 529L589 520" stroke="#a86b48" strokeWidth="4" strokeLinecap="round" />
    <path d="M569 534L561 549M575 536L570 552" stroke={FARBE.tinte} strokeWidth="8.5" strokeLinecap="round" /><path d="M569 534L561 549M575 536L570 552" stroke="#3a4a63" strokeWidth="4" strokeLinecap="round" />
    <path d="M567 522L579 525L577 539L565 537Z" fill={RAUM.fisch} {...FEIN} strokeWidth="3" />
    <circle cx="571" cy="510" r="9" fill="#a86b48" {...FEIN} strokeWidth="3" /><path d="M562 508Q562 498 572 499T580 507Q573 503 562 508Z" fill="#3a2430" {...FEIN} strokeWidth="2.5" /><circle cx="570" cy="511" r="1.3" fill={FARBE.tinte} /><circle cx="576" cy="510" r="1.3" fill={FARBE.tinte} />
    <circle cx="571" cy="509" r="15" fill={FARBE.creme} fillOpacity="0.1" stroke={FARBE.creme} strokeWidth="2.5" /><path d="M561 503Q564 498 569 497" fill="none" stroke={FARBE.creme} strokeWidth="3" strokeLinecap="round" />
    <g fill="none" stroke={FARBE.creme} strokeWidth="2.3"><circle cx="576" cy="487" r="2.8" /><circle cx="570" cy="477" r="2" /><circle cx="578" cy="467" r="2.6" /></g>
    <path d="M559 462V496" stroke={FARBE.creme} strokeWidth="4.5" strokeLinecap="round" opacity="0.7" /><path d="M552 444H617V584H552Z" fill="none" {...STRICH} />
  </>
);

export const Terrarien = (): ReactNode => (
  <>
    <path d={`M371 432H612L675 ${VORN}V${VORN + 36}H371Z`} fill={WELT.bretter} {...STRICH} />
    <path d={`M371 432H612L675 ${VORN}H371Z`} fill={RAUM.wand} /><path d="M371 480H605V498H371Z" fill={RAUM.sockel} />
    <path d={`M675 ${VORN}L612 432L602 498L640 ${VORN}Z`} fill={RAUM.wand2} />
    {RAUM.welten.map((f, i) => <path key={f} d={anDerWand(0.05 + i * 0.25, 0.24 + i * 0.25, 0.14, 0.72)} fill={f} {...FEIN} />)}
    <path d={`M371 498H602L640 ${VORN}H371Z`} fill={RAUM.boden} {...FEIN} /><path d={`M371 524H613M371 556H626M436 498L432 ${VORN}M500 498L510 ${VORN}M556 498L578 ${VORN}`} stroke={RAUM.fuge} strokeWidth="3" />
    {/* Was leuchtet, wirft einen Schein auf Wand und Boden. */}
    <ellipse cx="514" cy="488" rx="36" ry="38" fill={RAUM.energie} opacity="0.35" /><ellipse cx="580" cy="586" rx="58" ry="10" fill={RAUM.becken} opacity="0.45" />
    {/* Das Spacarium auf seinem Tisch: ein Stück Weltall, darin Wesen wie Nervenzellen, deren Fäden sich verbunden haben. */}
    <path d="M492 505V526M536 505V526" {...STRICH} /><path d="M484 498H542L545 506H482Z" fill={RAUM.holz} {...FEIN} />
    <path d="M488 458H539V498H488Z" fill={RAUM.weltall} {...FEIN} strokeWidth="4.5" />
    <g fill="none" stroke={RAUM.energie} strokeWidth="2.6" strokeLinecap="round"><path d="M503 482L517 472L527 485M503 482l-7 -7M503 482l-6 8M503 482l4 9M517 472l-3 -8M517 472l8 -6M527 485l6 -5M527 485l2 8" /></g>
    <g fill="#f6dcff"><circle cx="503" cy="482" r="3.4" /><circle cx="517" cy="472" r="3.4" /><circle cx="527" cy="485" r="3.4" /></g><g fill={FARBE.creme}><circle cx="496" cy="465" r="1.3" /><circle cx="533" cy="469" r="1.3" /><circle cx="513" cy="492" r="1.3" /><circle cx="506" cy="467" r="0.9" /></g>
    {/* Der kleine Planet schwebt in seinem Glas. */}
    <path d="M505 560V582M521 560V582" {...STRICH} /><path d="M491 554H535L538 562H488Z" fill={RAUM.holz} {...FEIN} /><path d="M494 520H532V554H494Z" fill={RAUM.weltall} {...FEIN} strokeWidth="4.5" />
    <circle cx="513" cy="537" r="12" fill="#4f9fd0" /><path d="M503 533q4 -6 9 -2t9 0M509 544q4 -4 9 -1" fill="none" stroke="#7fc45e" strokeWidth="4.5" strokeLinecap="round" /><path d="M504 531Q507 527 511 526" fill="none" stroke={FARBE.creme} strokeWidth="2.5" strokeLinecap="round" />
    {/* Momos Glashaus steht auf einem Tisch: hinten Ast und Höhle, vorn Moos, und sie schaut heraus. */}
    <path d="M392 560V584M476 560V584" {...STRICH} strokeWidth="6" /><path d="M378 548H486V560H378Z" fill={RAUM.holz} {...FEIN} />
    <path d="M382 466L381 440H466L478 466Z" fill={RAUM.glas} opacity="0.5" /><path d="M382 466H478V548H382Z" fill="#2f5a4c" />
    <path d="M385 498C408 478 432 490 452 476C460 471 469 470 476 471" fill="none" stroke={FARBE.tinte} strokeWidth="12" /><path d="M385 498C408 478 432 490 452 476C460 471 469 470 476 471" fill="none" stroke={RAUM.ast} strokeWidth="6.5" />
    <path d="M393 485c-7 -11 6 -18 11 -11c4 -9 18 -5 15 4c7 2 5 11 -2 11z" fill={RAUM.moos2} {...FEIN} /><path d="M382 548V527Q394 516 407 525Q424 514 441 526Q459 516 478 529V548Z" fill={RAUM.moos} {...FEIN} />
    <g transform="translate(436 513) scale(1.35)"><KreaturG /></g>
    <path d="M391 474V512M399 474V491" stroke={FARBE.creme} strokeWidth="5" strokeLinecap="round" opacity="0.75" />
    <path d="M382 466H478V548H382ZM382 466L381 440H466L478 466" fill="none" {...STRICH} />
    <Aquarium />

    <Mauerkrone d={`M371 432H612L675 ${VORN}H371Z`} farbe={FARBE.creme} />
    <path d={`M371 ${VORN + 18}H675`} stroke={WELT.fuge} strokeWidth="3" /><path d={`M371 ${VORN + 10}V${VORN + 36}H675V${VORN + 10}`} fill="none" {...STRICH} />
  </>
);
