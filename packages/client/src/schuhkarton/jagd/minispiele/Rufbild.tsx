/** Kleine Bilder für den Zettel am Rand: was im Haus los ist. 48er-Feld wie die übrigen Bilder der Anzeige. */
import type { ReactNode } from 'react';

import type { SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE } from '../../farben';

const BILD: Record<SpielArt, ReactNode> = {
  kessel: <><path d="M10 40C5 26 12 20 23 20C34 20 41 26 36 40Z" fill={FARBE.terrakotta} /><path d="M35 28L43 20" /><path d="M14 22C14 8 32 8 32 22" fill="none" /><path className="skm-wackelt" d="M42 13Q39 9 43 5M36 11Q33 7 37 3" fill="none" /></>,
  fliege: <><g className="skm-wackelt"><ellipse cx="14" cy="20" rx="10" ry="6" transform="rotate(24 14 20)" fill={FARBE.creme} /><ellipse cx="34" cy="20" rx="10" ry="6" transform="rotate(-24 34 20)" fill={FARBE.creme} /></g><ellipse cx="24" cy="29" rx="8" ry="11" fill={FARBE.blaugrau} /><circle cx="24" cy="15" r="6.5" fill={FARBE.terrakotta} /></>,
  suppe: <><path d="M9 24H39V38Q39 43 34 43H14Q9 43 9 38Z" fill={FARBE.blaugrau} /><path d="M9 29H3M39 29H45" /><path className="skm-wackelt" d="M8 24C2 18 9 12 15 15C17 7 28 7 30 14C38 10 45 18 40 24Z" fill={FARBE.creme} /></>,
  kabel: <><path d="M24 5C14 5 10 13 13 20C15 25 18 26 18 31H30C30 26 33 25 35 20C38 13 34 5 24 5Z" fill="#b9b3a4" /><path d="M19 37H29M21 43H27" /><path className="skm-wackelt" d="M7 40L41 6" stroke={FARBE.terrakotta} strokeWidth="5" /></>,
  socken: <><path d="M3 8Q24 13 45 8" fill="none" /><g className="skm-wackelt"><path d="M9 10H20V27C25 30 25 38 18 38H12C8 38 9 32 9 30Z" fill={FARBE.senf} /><path d="M28 10H39V27C44 30 44 38 37 38H31C27 38 28 32 28 30Z" fill={FARBE.terrakotta} /></g></>,
};
export const Rufbild = ({ spiel }: { spiel: SpielArt }): ReactNode => <svg className="skm-rufbild" viewBox="0 0 48 48" aria-hidden="true">{BILD[spiel]}</svg>;
