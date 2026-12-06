export * from './cards.js';
export * from './order.js';
export * from './spielwert.js';
export * from './deal.js';
export * from './ruleset.js';
export * from './reizen.js';
export * from './scoring.js';
export * from './round.js';
export * from './party.js';
export * from './validator.js';
export * from './bot.js';
export * from './suchbot.js';

// Das Spielmodul selbst. Fuer die Plattform ist dies der einzige Einstieg;
// alles darueber ist die Engine, die nur der Adapter braucht.
export { skat, type SkatView } from './adapter.js';

// Der Lernpfad: Lektionen, deren Antworten diese Engine ausrechnet (lernen.ts).
// Unter eigenen Namen, weil der Server die Lernpfade aller Spiele nebeneinander
// einbindet und game-doppelkopf dieselben Bezeichner schon belegt.
export {
  type LernSchritt as SkatLernSchritt,
  type Lektion as SkatLektion,
  LEKTIONEN as SKAT_LEKTIONEN,
  UEBUNGS_LEKTION as SKAT_UEBUNGS_LEKTION,
  lektionVon as skatLektionVon,
  skatKartenName,
  SKAT_LERN_NAMEN,
} from './lernen.js';
