/**
 * Kleine Bilder der Teile für Tasche, Baurad und Automat. Gleiche Umrisse und Farben wie die Modelle: Was am
 * Boden liegt, findet man in der Anzeige wieder. Entworfen für 24 Pixel, daher ein dicker Strich und wenig Innenleben.
 */
import type { TeilArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE } from '../../../farben';
import { TEILFARBE as T } from './formen';

const T_ROT = FARBE.terrakotta, HELL = FARBE.creme;
const INHALT: Record<TeilArt, string> = {
  brett: `<g transform="rotate(-38 24 24)"><rect x="3" y="16.5" width="42" height="15" rx="7.4" fill="${T.brett}"/><path d="M35 16.5h2.6a7.5 7.5 0 0 1 0 15H35z" fill="${T_ROT}"/></g>`,
  schnur: `<path d="M34 34c5 5 9 5 11 1" fill="none"/><circle cx="22" cy="23" r="16.5" fill="${T.schnur}"/><path d="M8 17c9-3 19 1 26 17M12 11c10 0 20 7 25 18M7 25c7 0 13 4 17 13" fill="none" stroke="${HELL}" stroke-width="2.6"/>`,
  klammer: `<g transform="rotate(35 24 24)"><path d="M18.5 3.5l6 1-1.2 40-6-.6-4-24z" fill="${T.klammer}"/><path d="M29.5 3.5l-6 1 1.2 40 6-.6 4-24z" fill="${T.klammer}"/><circle cx="24" cy="27" r="4.6" fill="${HELL}"/></g>`,
  feder: `<path d="M12 41h24M12 41c-3-6 26-4 24-10M12 31c-3-6 26-4 24-10M12 21c-3-6 26-4 24-10M12 11C11 7 30 6 36 7" fill="none" stroke-width="8"/><path d="M12 41h24M12 41c-3-6 26-4 24-10M12 31c-3-6 26-4 24-10M12 21c-3-6 26-4 24-10M12 11C11 7 30 6 36 7" fill="none" stroke="${T.feder}" stroke-width="3.8"/>`,
  haken: `<path d="M18 15v14a9.5 9.5 0 0 0 19 0v-4" fill="none" stroke-width="10"/><path d="M37 17l-6.4 9.5h12.6z" fill="${T.haken}"/><circle cx="18" cy="9.5" r="5" fill="none" stroke-width="9"/><path d="M18 15v14a9.5 9.5 0 0 0 19 0v-4" fill="none" stroke="${T.haken}" stroke-width="5.4"/><circle cx="18" cy="9.5" r="5" fill="none" stroke="${T.haken}" stroke-width="4.2"/>`,
  klebeband: `<path d="M24 41h21v-6H34z" fill="${T.klebeband}"/><path fill-rule="evenodd" d="M24 6a18 18 0 1 0 0 36 18 18 0 0 0 0-36zm0 10.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15z" fill="${T.klebeband}"/><circle cx="24" cy="24" r="9.5" fill="none" stroke="#cfa673" stroke-width="3.4"/>`,
  batterie: `<g transform="rotate(20 24 24)"><rect x="19" y="3" width="10" height="6" rx="1.5" fill="#b7c3c5"/><rect x="13" y="8" width="22" height="36" rx="3.5" fill="${T.batterie}"/><path d="M13 19v-7.5A3.5 3.5 0 0 1 16.5 8h15a3.5 3.5 0 0 1 3.5 3.5V19z" fill="#e08a3c"/><path d="M24 25v11M18.5 30.5h11" stroke="${HELL}" stroke-width="3.4"/></g>`,
  ballon: `<path d="M24 35c-4 4 4 6 0 10" fill="none"/><path d="M24 3c9 0 14.5 6.5 14.5 14.5S30 34 24 34 9.5 25.5 9.5 17.5 15 3 24 3z" fill="${T.ballon}"/><path d="M21 37l3-4 3 4z" fill="${T.ballon}"/><path d="M16 15c.5-3 2-5 4.5-6" fill="none" stroke="${HELL}" stroke-width="3"/>`,
  knopf: `<circle cx="24" cy="24" r="19" fill="${T.knopf}"/><circle cx="24" cy="24" r="12.5" fill="none" stroke="${HELL}" stroke-width="2" opacity=".75"/><g fill="${FARBE.tinte}" stroke="none"><circle cx="19.5" cy="19.5" r="2.7"/><circle cx="28.5" cy="19.5" r="2.7"/><circle cx="19.5" cy="28.5" r="2.7"/><circle cx="28.5" cy="28.5" r="2.7"/></g>`,
};

/** Fertiger SVG-Text ohne eigene Größe; er füllt, was ihn umgibt. Die Beschriftung kommt aus der Anzeige. */
export const teilsymbol = (art: TeilArt): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><g stroke="${FARBE.tinte}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">${INHALT[art]}</g></svg>`;
/** Dasselbe als Bildadresse, für `<img src>` und CSS. */
export const teilsymbolAdresse = (art: TeilArt): string => `data:image/svg+xml,${encodeURIComponent(teilsymbol(art))}`;
