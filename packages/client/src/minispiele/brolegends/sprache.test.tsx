// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * BroLegends in beiden Sprachen. Jede Szene zeigt einen Bildschirm in einem Zustand, auch in den seltenen (Tod,
 * Fallwarnung, abgelaufene Frist, Aufgabe des Gegners), und wird einmal auf Deutsch und einmal auf Englisch
 * gezeichnet. Gesucht wird nicht nur nach deutschen Wörtern: Was in beiden Sprachen GLEICH dasteht, ist entweder
 * ein Eigenname (`GLEICH`) oder ein Text, der am Wörterbuch vorbei im Bildschirm steht. So fällt auch „Tempo" auf,
 * das kein Muster für deutsche Wörter fände.
 *
 * Die 3D-Bühne ist ein Platzhalter, der sofort „geladen" meldet: jsdom hat kein WebGL, und alles, was man liest,
 * liegt als HTML darüber.
 */

const netz = vi.hoisted(() => ({ stand: null as unknown, code: 'ABCD', geladen: true }));
vi.mock('./Buehne', async () => {
  const { useEffect } = await import('react');
  return {
    Buehne: ({ onGeladen }: { onGeladen?: () => void }) => {
      useEffect(() => (netz.geladen ? onGeladen?.() : undefined), []);
      return null;
    },
  };
});
vi.mock('../../useTable', () => ({ useTable: () => netz.stand }));

import { api } from '../../api';
import { setzeSprachwahl, type Sprache } from '../../i18n';
import { tn } from '../../i18n/einsetzen';
import { useSprache } from '../../i18n/useSprache';
import { BroLegends } from '../../screens/BroLegends';
import { Allein } from './Allein';
import { Auswahl } from './Auswahl';
import { Endbild, Ladebild } from './Bildschirme';
import { Gast } from './funk';
import { type Element, ELEMENT_REIHE } from './kern/elemente';
import { ZUSTAENDE, ZUSTAND_REIHE } from './kern/faehigkeiten';
import { BUESCHE } from './kern/karte';
import { gegenstandNr } from './kern/laden';
import { E, type Held, type Welt, erzeugeWelt, lerne, startOrt } from './kern/welt';
import { klang } from './klang';
import { Haendler } from './Magie';
import { Regeln } from './Regeln';
import { REITER, Regelwerk, RegelwerkKnopf } from './Regelwerk';
import type { BroLegendsSicht } from './sicht';
import { Spielbild, type Steuerung } from './Spielbild';
import { Startwahl } from './Startwahl';
import { Uebersicht } from './Uebersicht';

const nichts = (): void => undefined;
let rechner = false;

// Einmal vorab: Der erste Abruf der Bühne dauert echte Zeit, und die Uhr der Szenen ist angehalten.
beforeAll(() => import('./Buehne'));
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  // Bot-Namen, Weltsaat und der erste Ladetipp hängen am Zufall: In beiden Sprachen muss dasselbe dastehen.
  vi.spyOn(Math, 'random').mockReturnValue(0.4);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(api, 'tischMitCode').mockImplementation(() => Promise.resolve({ table: { joinCode: netz.code } }) as never);
  vi.spyOn(api, 'leaveTable').mockResolvedValue({ ok: true } as never);
  Object.assign(HTMLElement.prototype, { setPointerCapture: nichts, releasePointerCapture: nichts });
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (q: string) => ({ matches: q.includes('hover') && rechner, media: q, addEventListener: nichts, removeEventListener: nichts }),
  });
  rechner = false;
  netz.stand = null;
  netz.geladen = true;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
  setzeSprachwahl('de');
});

// ---------------------------------------------------------------------------
// Welten
// ---------------------------------------------------------------------------

const tasche = (...ids: string[]): number[] => [...ids.map(gegenstandNr), -1, -1, -1, -1, -1, -1].slice(0, 6);

/** Eine Welt mitten im Duell: beide mit Fähigkeiten, Ware und Zahlen, wie im Schaukasten. */
function duell(sitze: 2 | 4 = 2): { w: Welt; h: Held; g: Held } {
  const w = erzeugeWelt(
    11,
    (['Tom', 'Kalle', 'Ida', 'Piet'] as const).slice(0, sitze).map((name, i) => ({ name, figur: 'basis', bot: i > 0, auto: ELEMENT_REIHE[i]! })),
  );
  const h = w.helden[0]!;
  const g = w.helden[1]!;
  const ort = startOrt(0);
  Object.assign(h, { x: ort.x, z: ort.z, stufe: 9, muenzen: 2350, kit: ['schneeball', 'frostschock', 'eisloch', ''], rang: [3, 2, 1, 0], punkte: 1, kills: 3, tode: 1, vasallen: 64, lager: 3, drachen: 1, drache: 1, verdient: 3920, schild: 80, posten: 1 });
  h.tasche = tasche('frostzepter', 'eisenstiefel', 'zauberbuch', 'kettenhemd');
  Object.assign(g, { stufe: 8, kit: ['seelenstrahl', 'fluch', 'schattenschritt', 'seelenernte'], rang: [3, 2, 2, 1], kills: 1, tode: 3 });
  g.tasche = tasche('engel', 'ring', 'riesenmorgenstern', 'glutfoliant');
  return { w, h, g };
}

/** Die meisten Zustände stehen unter ihrem Namen am Pinguin, drei unter einer eigenen Uhr (`zustandUhr` im Kern). */
const ZUSTANDSUHR: Record<string, string> = { schutzengel: 'engelUhr', frosthand: 'frostUhr', unterkuehlt: 'kaltUhr' };
const setzeZustand = (h: Held, z: string, sekunden: number): void => void Object.assign(h, { [ZUSTANDSUHR[z] ?? z]: sekunden });

/** Der Gang der Welt steht still: Die Szenen stellen selbst ein, was zu sehen ist. */
const stillSteuer = Object.fromEntries(['takt', 'wirke', 'lerne', 'waehle', 'kaufe', 'verkaufe', 'kaufePosten', 'stellePosten', 'nutze', 'waehleAuto'].map((n) => [n, nichts])) as unknown as Steuerung;

function Spiel({ w, laeuft = true, steuer = stillSteuer }: { w: Welt; laeuft?: boolean; steuer?: Steuerung }): React.JSX.Element {
  // Wie die Wurzel der App: Beim Umschalten zeichnet der Baum neu, ohne neu einzuhängen.
  useSprache();
  const welt = useRef(w);
  return <Spielbild welt={welt} ich={0} laeuft={laeuft} steuer={steuer} />;
}

const weiter = async (ms: number): Promise<void> => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};
async function zeige(bild: React.JSX.Element): Promise<void> {
  cleanup();
  render(bild);
  // Die Bühne wird nachgeladen: einmal durchatmen, dann einmal der Takt der Anzeige.
  await weiter(150);
}
const tipp = (wahl: string, nr = 0): void => {
  const ziel = document.querySelectorAll(wahl)[nr];
  if (!ziel) throw new Error(`Nicht im Bild: ${wahl} [${nr}]`);
  fireEvent.click(ziel);
};
const taste = (key: string, mehr = {}): void => void fireEvent.keyDown(window, { key, ...mehr });

/** Der Tisch, wie `useTable` ihn hält — nur, was BroLegends davon liest. */
function tisch(mehr: Record<string, unknown>): void {
  netz.stand = { view: null, table: null, error: null, connected: true, send: nichts, sendeFunk: nichts, reconnect: nichts, addBot: nichts, removeBot: nichts, startNow: nichts, ...mehr };
}
const platz = (seat: number, name: string | null, isBot = false): object => ({ seat, displayName: name, accountId: name ? `k${seat}` : null, isBot, avatarUrl: null, skin: null });
function sicht(sitze: 2 | 4, mehr: Partial<BroLegendsSicht>, seat = 0): void {
  const view: BroLegendsSicht = { saat: 11, sitze, botSitze: [], killZiel: 7, bereit: [], gestartet: false, ausstiege: [], ausgang: null, ...mehr };
  tisch({ view: { view, seat }, table: { status: 'playing', seats: ['Tom', 'Kalle', 'Ida', 'Piet'].slice(0, sitze).map((n, i) => platz(i, n)) } });
}
const online = (): Promise<void> => zeige(<BroLegends key={Math.random()} startTisch="t1" onBack={nichts} kontoId="k0" />);

// ---------------------------------------------------------------------------
// Szenen
// ---------------------------------------------------------------------------

/** Hält fest, was gerade zu lesen ist — mehrmals je Szene, wenn sie mehrere Bilder hat. */
type Merke = () => void;

const uebersicht = (d: ReturnType<typeof duell>, breit: boolean, gehalten: boolean, draftPlatz: number): React.JSX.Element => (
  <Uebersicht welt={d.w} ich={d.h} breit={breit} gehalten={gehalten} draftPlatz={draftPlatz} lernbar={(p) => p < 3 && d.h.rang[p]! < 3} onWaehle={nichts} onLerne={nichts} onZu={nichts} />
);
const laden = (held: Held, offen: boolean, breit: boolean): React.JSX.Element => <Haendler held={held} offen={offen} breit={breit} onKaufe={nichts} onVerkaufe={nichts} onPosten={nichts} onZu={nichts} />;

/** Sechsmal Eis: Auto-Angriff, vier Fähigkeiten und ein Meisterstück — mehr geht nicht. */
function volleSteine(h: Held): void {
  Object.assign(h, { auto: 'eis', kit: ['schneeball', 'frostschock', 'eisloch', 'lawine'], rang: [3, 2, 1, 1], tasche: tasche('frostzepter') });
}

/**
 * Drückt im Händler jeden Knopf einmal: So kommt jede Ware auf die Tafel, mit ihrem Bauplan und ihrem Kaufknopf.
 * Handy, volle Tasche und geschlossener Händler ändern nur die Knöpfe daneben: Dort genügt jede `schritt`-te Ware.
 */
async function jederKnopf(held: Held, offen: boolean, breit: boolean, merke: Merke, schritt = 1): Promise<void> {
  await zeige(laden(held, offen, breit));
  merke();
  for (let i = 0; i < document.querySelectorAll('button').length; i += schritt) {
    fireEvent.click(document.querySelectorAll('button')[i]!);
    merke();
  }
}

const EREIGNISSE: Record<string, [art: number, a: number, b: number]> = {
  'ich gefallen, erwischt': [E.heldTod, 0, 1],
  'ich gefallen': [E.heldTod, 0, 0],
  'Partner gefallen': [E.heldTod, 2, 1],
  'Gegner erledigt': [E.heldTod, 1, 1],
  'Gegner gefallen': [E.heldTod, 1, 0],
  'eigener Turm': [E.turmFall, 0, 0],
  'fremder Turm': [E.turmFall, 0, 1],
  Drache: [E.drache, 0, 0],
  'Drache erlegt': [E.monsterTod, 4, 0],
  'Drache beim Gegner': [E.monsterTod, 4, 1],
  'bei mir abgeprallt': [E.geblockt, 0, 0],
  'beim Gegner abgeprallt': [E.geblockt, 1, 0],
  Engel: [E.engel, 0, 0],
  'wieder da': [E.engel, 0, 1],
  'Engel beim Gegner': [E.engel, 1, 0],
  'Stufe 5': [E.stufe, 0, 5],
  'Stufe 7': [E.stufe, 0, 7],
  'Stufe 4': [E.stufe, 0, 4],
};

const SZENEN: Record<string, (merke: Merke) => Promise<void>> = {
  'Startbild': async (merke) => {
    await zeige(<BroLegends onBack={nichts} />);
    merke();
  },
  'Ladebild, alle Tipps': async (merke) => {
    for (const maus of [false, true]) {
      rechner = maus;
      await zeige(<Ladebild geladen={false} />);
      for (let i = 0; i < 24; i += 1) {
        merke();
        await weiter(4200);
      }
    }
    await zeige(<Ladebild geladen zeile="Kalle" />);
    merke();
  },
  'Allein: Startblatt, Startwahl, Verlassen, Ende': async (merke) => {
    for (const vier of [false, true]) {
      await zeige(<Allein zuViert={vier} onZurueck={nichts} />);
      merke();
      await weiter(1000);
      tipp('[data-im-spiel] > button', 1);
      await weiter(150);
      merke();
      for (const [sieger, grund] of [[0, 'nexus'], [1, 'kills']] as const) {
        const w = (window as unknown as { broLegends: () => Welt }).broLegends();
        for (const h of w.helden) h.auto ??= 'eis';
        await weiter(200);
        const knopf = [...document.querySelectorAll('button')].find((b) => b.textContent === '✕');
        if (knopf) {
          fireEvent.click(knopf);
          merke();
        }
        // Ein gefallener Nexus oder genug Kills: Das Ende rechnet der Kern, wie im Spiel.
        if (grund === 'nexus') w.nexus.find((n) => n.team !== sieger)!.tot = true;
        else w.helden[sieger]!.kills = w.killZiel;
        // Geprüft wird das Ende, wenn jemand fällt: Der Verlierer verbrennt.
        Object.assign(w.helden[1 - sieger]!, { hp: 0.01, brand: 50, brandUhr: 3 });
        await weiter(400);
        expect(w.ausgang?.grund).toBe(grund);
        merke();
        await zeige(<Allein key={grund} zuViert={vier} onZurueck={nichts} />);
        await weiter(1000);
        tipp('[data-im-spiel] > button', 1);
        await weiter(150);
      }
    }
  },
  'Startwahl: offen, Frist, gewählt, warten': async (merke) => {
    for (const breit of [false, true])
      for (const [gewaehlt, rest, offen] of [[null, null, 0], [null, 14.2, 1], [null, 0.6, 1], ['eis', null, 0], ['eis', 8, 1], ['feuer', 8, 3]] as [Element | null, number | null, number][]) {
        await zeige(<Startwahl gewaehlt={gewaehlt} rest={rest} offen={offen} breit={breit} onWaehle={nichts} />);
        merke();
      }
  },
  'Draft auf jedem Platz': async (merke) => {
    for (const breit of [false, true])
      for (const p of [0, 1, 2, 3]) {
        const { w, h } = duell();
        h.kit = h.kit.map((id, i) => (i === p ? '' : id));
        await zeige(<Auswahl held={h} saat={w.saat} platz={p} breit={breit} onWaehle={nichts} onSpaeter={nichts} />);
        merke();
        for (let i = 0; i < document.querySelectorAll('[role="button"]').length; i += 1) {
          tipp('[role="button"]', i);
          merke();
        }
      }
  },
  'Händler offen am Handy': (merke) => jederKnopf(duell().h, true, false, merke, 4),
  'Händler offen am Rechner, jede Ware': (merke) => jederKnopf(duell().h, true, true, merke),
  'Händler offen, volle Tasche und kein Geld': (merke) => {
    const { h } = duell();
    h.tasche = tasche('engel', 'wildherz', 'frostzepter', 'felsenpanzer', 'zauberbuch', 'kettenhemd');
    h.muenzen = 40;
    return jederKnopf(h, true, true, merke, 3);
  },
  'Händler: ein Element hat schon alle sechs Steine': (merke) => {
    const { h } = duell();
    volleSteine(h);
    return jederKnopf(h, true, true, merke, 3);
  },
  'Händler zu': (merke) => jederKnopf(duell().h, false, false, merke, 5),
  'Händler am Anfang: nichts gewählt, nichts in der Tasche': async (merke) => {
    const leer = duell().h;
    leer.tasche = tasche();
    leer.kit = ['', '', '', ''];
    leer.auto = null;
    await zeige(laden(leer, false, true));
    merke();
  },
  'Übersicht mit und ohne Draft': async (merke) => {
    for (const sitze of [2, 4] as const)
      for (const breit of [false, true])
        for (const draft of [-1, 3]) {
          const d = duell(sitze);
          d.w.tuerme[0]!.tot = true;
          await zeige(uebersicht(d, breit, breit, draft));
          merke();
          // Aufklappen lässt sich in jeder Fassung dasselbe: einmal am Rechner, einmal am Handy.
          if (sitze === 4 || draft < 0) continue;
          for (let i = 0; i < document.querySelectorAll('button').length; i += 1) {
            fireEvent.click(document.querySelectorAll('button')[i]!);
            merke();
          }
        }
    // Beide liegen, einer mit Zuständen, ein Element voll, ein Auslöser noch nicht wieder bereit, ein Platz frei auf E.
    const d = duell();
    volleSteine(d.h);
    d.h.aktivAbkling[0] = 47;
    for (const z of ZUSTAND_REIHE) setzeZustand(d.h, z, 3);
    await zeige(uebersicht(d, true, false, -1));
    merke();
    for (const x of [d.h, d.g]) Object.assign(x, { tot: true, wiederUhr: 4.3 });
    Object.assign(d.h, { kit: ['schneeball', '', 'eisloch', 'lawine'], rang: [3, 0, 1, 1] });
    await zeige(uebersicht(d, true, false, 1));
    merke();
    // Ganz am Anfang: nichts gewählt, nichts gekauft, kein Auto-Angriff.
    const w = erzeugeWelt(11, [{ name: 'Tom', figur: 'basis', bot: false }, { name: 'Kalle', figur: 'basis', bot: true }]);
    await zeige(uebersicht({ w, h: w.helden[0]!, g: w.helden[1]! }, true, false, -1));
    merke();
  },
  'Übersicht: Tippfeld über jedem Zeichen': async (merke) => {
    const d = duell();
    await zeige(uebersicht(d, true, false, 3));
    for (const e of document.querySelectorAll('[data-tipp-titel]')) {
      fireEvent.pointerOver(e, { pointerType: 'mouse' });
      merke();
    }
  },
  'Endbild': async (merke) => {
    for (const sitze of [2, 4] as const)
      for (const sieg of [true, false, null]) {
        await zeige(<Endbild welt={duell(sitze).w} ich={0} sieg={sieg} grund="·" kills={[7, 4]} onZurueck={nichts} {...(sieg ? { onNochmal: nichts } : {})} />);
        merke();
      }
  },
  'Regeln': async (merke) => {
    for (const maus of [false, true]) {
      rechner = maus;
      await zeige(<Regeln />);
      merke();
    }
  },
  'Regelwerk: jeder Reiter, jedes Element, jeder Rang': async (merke) => {
    await zeige(<RegelwerkKnopf />);
    merke();
    for (const maus of [false, true]) {
      rechner = maus;
      for (const r of REITER) {
        await zeige(<Regelwerk onZu={nichts} start={r.id} />);
        merke();
      }
    }
    for (const e of ELEMENT_REIHE) {
      await zeige(<Regelwerk onZu={nichts} start="faehigkeiten" element={e} />);
      for (const n of ['1', '2', '3']) {
        fireEvent.click([...document.querySelectorAll('[role="group"] button')].find((b) => b.textContent === n)!);
        merke();
      }
    }
  },
  'Spielbild: vor dem Start, mit allen Zuständen, im Gras': async (merke) => {
    for (const maus of [false, true])
      for (const sitze of [2, 4] as const) {
        rechner = maus;
        const { w, h, g } = duell(sitze);
        await zeige(<Spiel w={w} laeuft={false} />);
        merke();
        for (const x of [h, g]) {
          for (const z of ZUSTAND_REIHE) setzeZustand(x, z, 3);
          Object.assign(x, { yetiUhr: 20, kaiserUhr: 9, drache: 2 });
        }
        h.engelUhr = 0;
        const busch = BUESCHE[0]!;
        Object.assign(h, { x: busch.x, z: busch.z });
        w.gesehen[1]!.delete(h.id);
        await zeige(<Spiel w={w} />);
        merke();
      }
  },
  'Spielbild: leere Plätze, Startwahl, erste Schritte': async (merke) => {
    for (const maus of [false, true])
      for (const punkte of [0, 1]) {
        rechner = maus;
        const w = erzeugeWelt(11, [{ name: 'Tom', figur: 'basis', bot: false }, { name: 'Kalle', figur: 'basis', bot: true }]);
        const h = w.helden[0]!;
        await zeige(<Spiel w={w} />);
        merke();
        w.startUhr = 4.2;
        await weiter(100);
        merke();
        h.auto = 'eis';
        await weiter(100);
        merke();
        w.startUhr = 0;
        Object.assign(h, { punkte, stufe: punkte });
        await weiter(100);
        merke();
        // Der Draft geht auf und wird weggelegt: Danach ruft der Stufenruf.
        taste('Escape');
        await weiter(100);
        merke();
      }
  },
  'Spielbild: Stufenruf, Zielen, Händler, Übersicht': async (merke) => {
    for (const maus of [false, true]) {
      rechner = maus;
      for (const kit of [['schneeball', 'frostschock', 'eisloch', ''], ['schneeball', 'frostschock', '', 'meteor'], ['schneeball', 'frostschock', 'eisloch', 'meteor']]) {
        const { w, h } = duell();
        h.kit = kit;
        // Der dritte Fall: gewählt, aber noch nicht gelernt.
        h.rang = kit.map((id) => (id ? 1 : 0));
        await zeige(<Spiel w={w} />);
        merke();
        const knopf = document.querySelector('[data-platz="0"] button')!;
        fireEvent.pointerDown(knopf, { pointerId: 1, clientX: 0, clientY: 0, button: 0 });
        fireEvent.pointerMove(knopf, { pointerId: 1, clientX: 60, clientY: 0 });
        await weiter(100);
        merke();
        taste('Escape');
        h.rang[1] = 0;
        await weiter(100);
        merke();
        // Mit Shift einen Punkt setzen: Die Ansage nennt den neuen Rang.
        taste('E', { shiftKey: true });
        await weiter(100);
        merke();
        if (kit[3]) continue;
        taste('b');
        merke();
        taste('b');
        taste('Tab');
        merke();
        fireEvent.keyUp(window, { key: 'Tab' });
        taste('i');
        merke();
      }
    }
  },
  'Spielbild: Tod, Wiedereinstieg, Engel': async (merke) => {
    for (const maus of [false, true]) {
      rechner = maus;
      const { w, h, g } = duell();
      h.tasche = tasche('engel', 'ring', 'riesenmorgenstern', 'glutfoliant', 'zauberbuch');
      h.engelUhr = 2.1;
      await zeige(<Spiel w={w} />);
      merke();
      Object.assign(h, { engelUhr: 0, engelAbkling: 40, tot: true, wiederUhr: 6.4 });
      g.tot = true;
      await weiter(100);
      merke();
      expect(document.body.textContent).toContain('7');
      Object.assign(h, { tot: false, wiederUhr: 0, engelAbkling: 0 });
      await weiter(100);
      merke();
    }
  },
  'Spielbild: jede Ansage': async (merke) => {
    let nr = 1000;
    for (const [name, [art, a, b]] of Object.entries(EREIGNISSE)) {
      const { w } = duell(4);
      w.ereignisse = [{ nr: (nr += 1), art, a, b, x: 0, z: 0 }];
      await zeige(<Spiel w={w} />);
      expect(document.querySelectorAll('[aria-live] p'), name).toHaveLength(1);
      merke();
    }
  },
  'Online: Verbinden, Warteraum': async (merke) => {
    tisch({});
    await online();
    merke();
    for (const seats of [
      [platz(0, 'Tom'), platz(1, null)],
      [platz(0, 'Tom'), platz(1, null, true)],
      [platz(0, 'Tom'), platz(1, 'Kalle'), platz(2, null, true), platz(3, null)],
      [platz(0, null), platz(1, 'Tom')],
    ]) {
      tisch({ table: { status: 'waiting', seats } });
      await online();
      merke();
    }
  },
  'Online: Bereitraum, Warten auf andere': async (merke) => {
    for (const sitze of [2, 4] as const)
      for (const bereit of [[], [0], [0, 1]]) {
        sicht(sitze, { bereit, botSitze: sitze === 4 ? [3] : [] });
        await online();
        merke();
        await weiter(1000);
        merke();
      }
  },
  'Online: Bühne lädt noch, Verbindung stockt': async (merke) => {
    netz.geladen = false;
    sicht(2, {});
    await online();
    merke();
    await zeige(<Allein zuViert={false} onZurueck={nichts} />);
    merke();
    netz.geladen = true;
    // Als Gast, und seit fünf Sekunden kommt kein Funk mehr.
    vi.spyOn(Gast.prototype, 'takt').mockImplementation(function (this: Gast) {
      this.spiegel.da = true;
      this.stille = 5;
    });
    sicht(2, { gestartet: true }, 1);
    await online();
    await weiter(400);
    merke();
  },
  'Online: laufend, verlassen, jedes Ende': async (merke) => {
    for (const sitze of [2, 4] as const) {
      sicht(sitze, { gestartet: true });
      await online();
      await weiter(1000);
      fireEvent.click([...document.querySelectorAll('button')].find((b) => b.textContent === '✕')!);
      merke();
      for (const grund of ['nexus', 'kills', 'aufgabe', 'frist'] as const)
        for (const sieger of grund === 'frist' ? [null] : [0]) {
          sicht(sitze, { gestartet: true, ausgang: { sieger, grund, kills: [7, 3, 0, 1].slice(0, sitze) } });
          await online();
          await weiter(1000);
          merke();
        }
    }
  },
};

// ---------------------------------------------------------------------------
// Lesen und prüfen
// ---------------------------------------------------------------------------

const GELESEN = ['aria-label', 'title', 'alt', 'placeholder', 'data-tipp-titel', 'data-tipp'];

/** Alles, was man liest, vorgelesen bekommt oder als Tippfeld sieht — Stück für Stück, nicht aneinandergeklebt. */
function lies(sammlung: Set<string>, knoten: Node = document.body): void {
  const nimm = (text: string | null): void => {
    if (text?.trim()) sammlung.add(text.trim());
  };
  // Ein Durchgang für alles: Mit einer Suche je Attribut dauerte allein der Händler eine Minute.
  for (let k = knoten.firstChild; k; k = k.nextSibling) {
    if (k.nodeType === Node.TEXT_NODE) nimm(k.nodeValue);
    else if (k instanceof Element && k.tagName !== 'STYLE') {
      if (k.hasAttributes()) for (const name of GELESEN) nimm(k.getAttribute(name));
      lies(sammlung, k);
    }
  }
}

async function spiele(szene: string, sprache: Sprache): Promise<string[]> {
  setzeSprachwahl(sprache);
  rechner = false;
  const texte = new Set<string>();
  await SZENEN[szene]!(() => lies(texte));
  cleanup();
  return [...texte];
}

const DEUTSCH =
  /[äöüß„“]|\b(?:der|die|das|und|oder|nicht|ein|eine|einen|dein|deine|dem|den|du|dir|auf|mit|für|von|zum|zur|bei|ist|sind|wird|noch|alle|alles|jede[rs]?|Schaden|Leben|Stufe|Rang|Gegner|Turm|Fähigkeit|Abklingzeit|Tempo|Sekunden?|Münzen|Tasche|Laden|Wachposten|Zurück|Schließen|Punkt|Bonus frei|Weite|Nähe|Takt|Wellen|Drache|Lager|Vasallen?)\b/i;

/** Was in beiden Sprachen gleich heißt: Namen, Tasten und Wörter, die im Deutschen englisch sind. */
const GLEICH = new Set(['BroLegends', 'Zap', 'Meteor', 'Yeti', 'Ult', '· Ult', 'R · Ult', 'Ult (R)', 'Kills', 'Element', 'Bot', 'Tab', netz.code]);
const NAMEN = /\b(?:Tom|Kalle|Fiete|Ida|Piet|Smilla|Ole)\b/g;

describe('BroLegends auf Englisch', () => {
  for (const szene of Object.keys(SZENEN))
    it(szene, async () => {
      const deutsch = await spiele(szene, 'de');
      const englisch = await spiele(szene, 'en');
      expect(englisch.length).toBeGreaterThan(0);
      const ohneNamen = englisch.map((x) => x.replace(NAMEN, ''));
      expect(ohneNamen.filter((x) => DEUTSCH.test(x)), 'deutsche Reste').toEqual([]);
      expect(englisch.filter((x) => /brolegends\.|tisch\.|\bundefined\b|\bNaN\b/.test(x)), 'rohe Schlüssel').toEqual([]);
      expect(englisch.filter((x) => /[{}]/.test(x)), 'offene Lücken').toEqual([]);
      expect(englisch.filter((x) => /\d,\d(?!\d\d)|\d %|’/.test(x)), 'deutsche Zahlen').toEqual([]);
      const auchDeutsch = new Set(deutsch);
      expect(ohneNamen.filter((x, i) => auchDeutsch.has(englisch[i]!) && /[a-zäöü]{3}/i.test(x) && !GLEICH.has(x.trim())), 'in beiden Sprachen gleich').toEqual([]);
    }, 90_000);
});

describe('Sprachwechsel im laufenden Spiel', () => {
  it('Ansage und offene Übersicht ziehen mit, die Welt bleibt', async () => {
    setzeSprachwahl('de');
    const { w } = duell();
    w.ereignisse = [{ nr: 5000, art: E.drache, a: 0, b: 0, x: 0, z: 0 }];
    await zeige(<Spiel w={w} />);
    taste('i');
    const ansage = (): string | null | undefined => document.querySelector('[aria-live] p')?.textContent;
    const blatt = (): HTMLElement => document.querySelector('[role="dialog"]')!;
    expect(ansage()).toBe('Der Eisdrache ist erwacht');
    const vorher = blatt();
    expect(vorher.getAttribute('aria-label')).toBe('Übersicht');
    act(() => setzeSprachwahl('en'));
    expect(ansage()).toBe('The Ice Dragon is awake');
    // Dasselbe Blatt, nicht neu eingehängt: Sonst schlösse sich beim Umschalten alles, was offen steht.
    expect(blatt()).toBe(vorher);
    expect(blatt().getAttribute('aria-label')).toBe('Overview');
    const reste = new Set<string>();
    lies(reste);
    expect([...reste].filter((x) => DEUTSCH.test(x))).toEqual([]);
    expect(w.helden[0]!.kills).toBe(3);
    act(() => setzeSprachwahl('de'));
    expect(ansage()).toBe('Der Eisdrache ist erwacht');
  });

  it('allein heißt der Pinguin „Du" und auf Englisch „You", ohne neue Runde', async () => {
    setzeSprachwahl('de');
    const Wurzel = (): React.JSX.Element => {
      useSprache();
      return <Allein zuViert={false} onZurueck={nichts} />;
    };
    await zeige(<Wurzel />);
    const welt = (window as unknown as { broLegends: () => Welt }).broLegends;
    const w = welt();
    expect(w.helden[0]!.name).toBe('Du');
    act(() => setzeSprachwahl('en'));
    expect(w.helden[0]!.name).toBe('You');
    expect(welt()).toBe(w);
  });
});

it('die Ansage nach Shift + E nennt den Rang, den die Fähigkeit jetzt hat', async () => {
  setzeSprachwahl('en');
  const { w, h } = duell();
  await zeige(<Spiel w={w} steuer={{ ...stillSteuer, lerne: (platz) => void lerne(w, h, platz) }} />);
  taste('E', { shiftKey: true });
  expect(h.rang[1]).toBe(3);
  expect(document.querySelector('[aria-live] p')?.textContent).toMatch(/: Rank 3$/);
});

// Auf kurzen Handys lässt die Karte zweier Gegner die Zustände weg und verweist auf die Übersicht.
it('die Übersicht nennt die Zustände der anderen mit Restzeit, bei Gefallenen keine', async () => {
  const d = duell(4);
  const partner = d.w.helden.find((x) => x !== d.h && x.team === d.h.team)!;
  const [steht, liegt] = d.w.helden.filter((x) => x.team !== d.h.team) as [Held, Held];
  setzeZustand(d.h, 'betaeubt', 3);
  setzeZustand(partner, 'schutzengel', 1.2);
  setzeZustand(steht, 'betaeubt', 2.4);
  setzeZustand(liegt, 'betaeubt', 2.4);
  liegt.tot = true;
  await zeige(uebersicht(d, false, false, -1));
  const marken = (wer: Held): (string | null)[] => {
    const zeile = [...document.querySelectorAll('article')].find((x) => x.querySelector('header b')?.textContent?.startsWith(wer.name));
    if (!zeile) throw new Error(`Keine Zeile für ${wer.name}`);
    return [...zeile.querySelectorAll('em')].map((x) => x.textContent);
  };
  expect(marken(steht)).toEqual([`${ZUSTAENDE.betaeubt.wort} 3`]);
  expect(marken(partner)).toEqual([`${ZUSTAENDE.schutzengel.wort} 2`]);
  expect(marken(liegt)).toEqual([]);
  // Die eigenen stehen schon im Heldenblatt.
  expect(marken(d.h)).toEqual([]);
});

it('das Plus am Knopf nennt den neuen Rang wie Shift + E, und es tippt nur einmal', async () => {
  setzeSprachwahl('en');
  const { w, h } = duell();
  const ton = vi.spyOn(klang, 'tipp');
  await zeige(<Spiel w={w} steuer={{ ...stillSteuer, lerne: (platz) => void lerne(w, h, platz) }} />);
  tipp('[data-platz="1"] > button[data-platz] + button');
  expect(h.rang[1]).toBe(3);
  expect(document.querySelector('[aria-live] p')?.textContent).toMatch(/: Rank 3$/);
  expect(ton).toHaveBeenCalledTimes(1);
  ton.mockRestore();
});

it('das letzte Zehntel der Abklingzeit steht mit Komma auf Deutsch und mit Punkt auf Englisch', async () => {
  const { w, h } = duell();
  h.abkling[0] = 0.5;
  for (const [sprache, soll] of [['de', '0,5'], ['en', '0.5']] as const) {
    cleanup();
    setzeSprachwahl(sprache);
    await zeige(<Spiel w={w} />);
    expect(document.querySelector('button[data-platz="0"]')?.textContent).toContain(soll);
  }
});

it('eins heißt Einzahl: Kills, Tode, Sekunden und Waren', () => {
  const zeilen = (): string[] => ['kills', 'tode', 'start.frist', 'buch.stueck'].flatMap((k) => [1, 2].map((n) => tn(`brolegends.${k}`, n)));
  setzeSprachwahl('de');
  expect(zeilen()).toEqual(['1 Kill', '2 Kills', '1 Tod', '2 Tode', 'Noch 1 Sekunde', 'Noch 2 Sekunden', '1 Stück', '2 Stück']);
  setzeSprachwahl('en');
  expect(zeilen()).toEqual(['1 kill', '2 kills', '1 death', '2 deaths', '1 second left', '2 seconds left', '1 item', '2 items']);
});

describe('Marken über den eigenen Leben', () => {
  // Kurze Handys kappen die Liste von hinten. „Versteckt" hat keine zweite Anzeige und war deshalb unbemerkt weg.
  it('„Versteckt" steht zuerst, der Elementzähler zuletzt', async () => {
    const { w, h } = duell();
    const busch = BUESCHE[0]!;
    Object.assign(h, { x: busch.x, z: busch.z, yetiUhr: 48 });
    w.gesehen[1]!.delete(h.id);
    setzeZustand(h, 'brennt', 3.4);
    await zeige(<Spiel w={w} />);
    const reihe = [...document.querySelector('[class*=staerkung]')!.children].map((k) => k.textContent ?? '');
    expect(reihe.length).toBeGreaterThanOrEqual(4);
    expect(reihe[0]).toContain('Versteckt');
    const brennt = reihe.findIndex((t) => t.includes('Brennt'));
    expect(brennt).toBeGreaterThan(0);
    expect(brennt).toBeLessThan(reihe.length - 1);
    expect(document.querySelector('[class*=staerkung]')!.lastElementChild!.className).toContain('zaehler');
  });
});
