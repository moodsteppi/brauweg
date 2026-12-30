// @vitest-environment node
import { PROTOKOLL, Sichtsender, type AnClient, type AnServer, type Lobby } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ladeZugang, Netz } from './netz';
import { merkeSkin } from './skin';

class Leitung {
  static alle: Leitung[] = [];
  static get letzte(): Leitung { return Leitung.alle.at(-1)!; }
  readyState = 0;
  gesendet: AnServer[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  constructor() { Leitung.alle.push(this); }
  send(t: string): void { this.gesendet.push(JSON.parse(t) as AnServer); }
  close(): void { this.readyState = 3; }
  auf(): void { this.readyState = 1; this.onopen?.(); }
  sag(n: AnClient | string): void { this.onmessage?.({ data: typeof n === 'string' ? n : JSON.stringify(n) }); }
  ab(code = 1006): void { this.readyState = 3; this.onclose?.({ code }); }
}

const SCHLUESSEL = 'a'.repeat(48);
const zugang: AnClient = { t: 'zugang', code: 'ABC234', schluessel: SCHLUESSEL, ich: 'p1' };
const lobby = (laeuft = false): AnClient => ({
  t: 'lobby', lobby: { code: 'ABC234', ich: 'p1', gastgeber: 'p1', plaetze: 2, alien: 'zufall', leute: [{ id: 'p1', name: 'Bo', da: true, skin: 0 }], bots: [1], laeuft } satisfies Lobby,
});

let netz: Netz;
const imRaum = (): void => { netz.raumAufmachen('Bo', 2); Leitung.letzte.auf(); Leitung.letzte.sag(zugang); Leitung.letzte.sag(lobby()); };
beforeEach(() => { vi.useFakeTimers(); sessionStorage.clear(); localStorage.clear(); Leitung.alle = []; netz = new Netz(() => new Leitung() as unknown as WebSocket); });
afterEach(() => { netz.schliessen(); vi.useRealTimers(); });

describe('Netz', () => {
  it('macht einen Raum auf und merkt sich den Platz', () => {
    imRaum();
    expect(Leitung.letzte.gesendet[0]).toEqual({ t: 'neu', v: PROTOKOLL, name: 'Bo', plaetze: 2 });
    expect(netz.stand).toMatchObject({ lage: 'offen', lobby: { code: 'ABC234' }, grund: null });
    expect(ladeZugang()).toMatchObject({ code: 'ABC234', schluessel: SCHLUESSEL });
  });

  it('wünscht sich in jedem neuen Raum die gemerkte Figur, aber nicht beim Wiederkommen: Da hat man sie noch', () => {
    merkeSkin(5);
    imRaum();
    expect(Leitung.letzte.gesendet[0]).toEqual({ t: 'neu', v: PROTOKOLL, name: 'Bo', plaetze: 2, skin: 5 });
    Leitung.letzte.ab(); vi.advanceTimersByTime(300); Leitung.letzte.auf();
    expect(Leitung.letzte.gesendet[0]).toEqual({ t: 'weiter', v: PROTOKOLL, code: 'ABC234', schluessel: SCHLUESSEL });
    netz.beitreten('Bo', 'ABC234'); Leitung.letzte.auf();
    expect(Leitung.letzte.gesendet[0]).toMatchObject({ t: 'beitreten', skin: 5 });
    netz.mitGruppe('Bo', 'g', false); Leitung.letzte.auf();
    expect(Leitung.letzte.gesendet[0]).toMatchObject({ t: 'gruppe', skin: 5 });
  });

  it('kommt nach einem Abriss von selbst mit dem Schlüssel zurück und zeigt solange die Lobby weiter', () => {
    imRaum();
    Leitung.letzte.ab();
    expect(netz.stand).toMatchObject({ lage: 'wiederkommen', lobby: { code: 'ABC234' } });
    vi.advanceTimersByTime(300);
    expect(Leitung.alle).toHaveLength(2);
    Leitung.letzte.auf();
    expect(Leitung.letzte.gesendet[0]).toEqual({ t: 'weiter', v: PROTOKOLL, code: 'ABC234', schluessel: SCHLUESSEL });
    Leitung.letzte.sag(zugang);
    expect(netz.stand.lage).toBe('offen');
  });

  it('hält eine stumme Leitung für tot, auch wenn der Browser nichts meldet', () => {
    imRaum();
    vi.advanceTimersByTime(14_000);
    expect(Leitung.alle.length).toBeGreaterThan(1);
    expect(Leitung.alle[0]!.gesendet.some((n) => n.t === 'ping')).toBe(true);
  });

  it('gibt nach gut einer Minute auf, behält aber den Platz für den nächsten Versuch', () => {
    imRaum();
    for (let i = 0; i < 60 && netz.stand.grund === null; i++) { Leitung.letzte.ab(); vi.advanceTimersByTime(2600); }
    expect(netz.stand).toMatchObject({ lage: 'aus', grund: 'unerreichbar' });
    expect(ladeZugang()).not.toBeNull();
    const n = Leitung.alle.length;
    vi.advanceTimersByTime(60_000);
    expect(Leitung.alle).toHaveLength(n);
    expect(netz.weiterspielen()).toBe(true);
  });

  it('meldet einen Server, der nie antwortet, nach dem zweiten Versuch', () => {
    netz.beitreten('Bo', 'ABC234');
    Leitung.letzte.ab(); vi.advanceTimersByTime(300); Leitung.letzte.ab();
    expect(netz.stand).toMatchObject({ lage: 'aus', grund: 'unerreichbar' });
  });

  it('kämpft nicht um den Platz, wenn ein zweiter Reiter ihn übernommen hat', () => {
    imRaum();
    Leitung.letzte.ab(4002);
    vi.advanceTimersByTime(60_000);
    expect(Leitung.alle).toHaveLength(1);
    expect(netz.stand.grund).toBe('ersetzt');
  });

  it('vergisst den Platz bei einer endgültigen Absage und beim Verlassen', () => {
    imRaum();
    Leitung.letzte.sag({ t: 'fehler', grund: 'platzWeg', fatal: true });
    expect(ladeZugang()).toBeNull();
    expect(netz.stand.grund).toBe('platzWeg');
    imRaum();
    netz.verlassen();
    expect(Leitung.letzte.gesendet.at(-1)).toEqual({ t: 'verlassen' });
    expect(ladeZugang()).toBeNull();
  });

  it('setzt Teil-Sichten zusammen, weckt die Oberfläche nur bei neuem Kopf und meldet Ereignisse einmal', () => {
    imRaum();
    Leitung.letzte.sag(lobby(true));
    const runde = new Runde({ startwert: 1, sitze: [{ rolle: 'alien', name: 'A', bot: true }, { rolle: 'mensch', name: 'Bo', bot: false }] });
    const sender = new Sichtsender();
    // Gelandet wird beim Hinstellen, das meldet die eigene Vorhersage und nicht der Server.
    const gemeldet: string[] = [], gehoert: string[] = [];
    let geweckt = 0, gesehen = 0;
    netz.abonnieren(() => geweckt++);
    netz.ablauf.beiEreignis = (e) => gehoert.push(e.art);
    // Eine Minute: Darin geht das Alien und kommt wieder, und dann sucht und greift es.
    for (let i = 0; i < 1200; i++) {
      runde.schritt();
      const s = runde.sichtFuer(1, gesehen);
      gemeldet.push(...s.ereignisse.map((e) => e.art));
      Leitung.letzte.sag(sender.nachricht(s));
      gesehen = runde.letztesEreignis;
    }
    expect(netz.stand.kopf).toEqual({ phase: runde.welt.uhr.phase, rolle: 'mensch', ergebnis: null });
    // 1200 Sichten, aber geweckt wird die Seite nur, wenn sie umschalten muss.
    expect(geweckt).toBeLessThan(4);
    expect(gemeldet.length).toBeGreaterThan(3);
    expect(gehoert.filter((a) => a !== 'landung')).toEqual(gemeldet.filter((a) => a !== 'landung'));
    expect(netz.ablauf.sicht).toEqual(JSON.parse(JSON.stringify({ ...runde.sichtFuer(1, gesehen), ereignisse: netz.ablauf.sicht!.ereignisse })));
    Leitung.letzte.sag(lobby(false));
    expect(netz.stand.kopf).toBeNull();
  });
});
