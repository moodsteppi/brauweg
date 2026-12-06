/**
 * Pinguin-Kegeln als Spielmodul der Plattform (Online-Tisch, Gruppe, Quick-Play).
 *
 * Anders als Golf rechnet hier der SERVER jeden Wurf nach: Die Physik ist
 * Rapier als WebAssembly und damit auf jedem Gerät bitgleich (physik.ts).
 * Der Werfende sieht seinen Wurf sofort und schickt nur die Eingabe; der
 * Server zählt mit derselben Rechnung, und Bot-Würfe (Bot-Sitz oder
 * Vertretung nach der Zugzeit) rechnet nur er. So bleibt das Modul eine
 * reine Funktion seiner Eingaben, und kein Gerät kann ein Ergebnis behaupten.
 *
 * Das WebAssembly wird beim Laden des Moduls einmal geladen (Top-Level-await):
 * act und botAction sind synchron, die Plattform wartet auf nichts.
 */
import { snapshotCodec, spielartAus, type GameModule, type PartyStanding, type Spielart } from '@brauweg/game-api';
import { physikLaden, wurfRechnen } from './physik.js';
import { botWurf, type BotStufe } from './bot.js';
import { erstellen, rangliste, sichtFuer, verlassen, werfen, type Aktion, type Partie, type Regeln, type Sicht } from './partie.js';

// Scheitert das WebAssembly, startet der Server trotzdem; jeder Wurf wirft dann
// verständlich („Physik nicht geladen“), statt die ganze Registry mitzureißen.
await physikLaden().catch((e: unknown) => console.error('Pinguin-Kegeln: Physik ließ sich nicht laden', e));

/** Kurz zuerst: Quick-Play nimmt die erste Spielart, und mit Fremden sind fünf Durchgänge angenehmer. */
export const SPIELARTEN: readonly Spielart[] = [
  // `variante` trägt die Kennung (spielartAus): Sonst landeten beide in derselben Suchschlange.
  spielartAus('kurz', { durchgaenge: 10 }, { durchgaenge: 5 }),
  spielartAus('klassisch', { durchgaenge: 10 }),
];
const SITZE = [1, 2, 3, 4, 5, 6, 7, 8] as const;
const codec = snapshotCodec<Partie>(1);
// Ohne Bildaufzeichnung: Der Server braucht nur die gefallenen Kegel.
const umwerfen = (e: Parameters<typeof wurfRechnen>[0], stehend: number) => wurfRechnen(e, stehend, false).gefallen;

export const kegeln: GameModule<Partie, Aktion, Sicht, Regeln> = {
  meta: {
    id: 'kegeln', nameKey: 'game.kegeln', availability: 'playable', seatCounts: SITZE,
    // Quick-Play baut Vierertische: Reihum wartet jeder auf alle anderen.
    suchSitze: 4,
    rotationSize: () => 1, suggestedRounds: () => [1], xpBasisZaehltKarten: false,
    // Ein Wurf dauert mit Zielen und Zuschauen gut zehn Sekunden; 90 s lassen
    // Luft zum Handy-Weiterreichen, bevor ein Bot für einen Wurf einspringt.
    zugzeitMs: 90_000,
    spielarten: SPIELARTEN,
  },
  protocolVersion: 1,
  defaultConfig: () => ({ durchgaenge: 10 }),
  validateConfig(config, seats, rounds) {
    if (!config || typeof config !== 'object' || Array.isArray(config)) return [{ path: 'config', messageKey: 'ruleset.notAnObject', severity: 'error' }];
    const d = (config as Record<string, unknown>).durchgaenge;
    if (d !== 5 && d !== 10) return [{ path: 'durchgaenge', messageKey: 'ruleset.invalid', severity: 'error' }];
    if (!(SITZE as readonly number[]).includes(seats)) return [{ path: 'seats', messageKey: 'ruleset.tableSizeUnsupported', severity: 'error' }];
    return rounds === 1 ? [] : [{ path: 'rounds', messageKey: 'ruleset.roundsOutOfRange', severity: 'error' }];
  },
  createParty: ({ seats, config }) => erstellen(seats, config),
  act(p, sitz, aktion) {
    if (aktion?.art === 'aufgeben') return verlassen(p, sitz);
    if (aktion?.art !== 'wurf') throw new Error('Unbekannte Aktion');
    // Online ist die Wurfnummer Pflicht: Ohne sie könnte ein wiederholter Auftrag
    // beim nächsten Wurf desselben Sitzes noch einmal zählen (codex-Befund).
    if (typeof aktion.nr !== 'number') throw new Error('Wurf ohne Wurfnummer');
    return werfen(p, sitz, aktion.eingabe, umwerfen, aktion.bot === true, aktion.nr, aktion.anfrage);
  },
  // Nur der Bot-Weg darf `bot` setzen: Ein Gerät, das es mitschickt, wirft trotzdem als Mensch.
  vomGeraet: (a) => (a?.art === 'wurf' ? { art: 'wurf', eingabe: a.eingabe, ...(a.nr !== undefined ? { nr: a.nr } : {}), ...(a.anfrage !== undefined ? { anfrage: a.anfrage } : {}) } : a),
  currentActor: (p) => (p.fertig ? null : p.amZug),
  // Ein Wurf ist ein Punkt in einem Raum aus vier Zahlen, nicht aufzählbar;
  // der Bildschirm baut ihn aus der Wurfgeste (wie Skat beim Drücken).
  legalActions: () => [],
  isFinished: (p) => p.fertig,
  // Bestleistung je Länge (docs/BESTLEISTUNG.md): nur am fertigen Bogen und nicht für
  // Gegangene. Bots ohne Konto und Tische mit Gast verbucht der Server selbst nicht.
  standings: (p): PartyStanding[] => rangliste(p).map(r => ({
    seat: r.sitz, points: r.punkte, place: r.platz, left: r.verlassen,
    ...(p.fertig && !r.verlassen ? { bestleistungen: [{ inhaltId: p.regeln.durchgaenge === 5 ? 'kurz' : 'klassisch', wert: r.punkte, richtung: 'hoch' as const }] } : {}),
  })),
  markLeft: verlassen,
  viewFor: (p, sitz, seit) => sichtFuer(p, sitz, seit ?? 0),
  spectatorView: (p) => sichtFuer(p, null),
  viewCursor: (p) => p.protokoll.length,
  botAction: (s, level) => {
    if (s.meinSitz === null || s.amZug !== s.meinSitz) throw new Error('Bot ist nicht am Zug');
    return { art: 'wurf', eingabe: botWurf(s.stehend, s.wurfNr, s.meinSitz, (level ?? 'standard') as BotStufe), nr: s.wurfNr + 1, bot: true };
  },
  serialize: codec.serialize, deserialize: codec.deserialize,
  xpBasis: (p) => (p.fertig ? Object.fromEntries(p.wuerfe.map((_, i) => [i, p.verlassen.includes(i) ? 0 : p.regeln.durchgaenge * 10])) : {}),
};
