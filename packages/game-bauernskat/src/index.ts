export * from './karten.js';
export * from './partie.js';
export * from './sicht.js';
export { botZug } from './bot.js';

// Das Spielmodul selbst. Für die Plattform ist dies der einzige Einstieg.
export { bauernskat, STANDARD_RUNDEN } from './adapter.js';
