import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { neuerStand, schritt } from './PadNavigation';

/** jsdom kennt kein Layout — jeder Knopf bekommt seine Lage aus data-lage="x,y". */
function lageAus(this: HTMLElement): DOMRect {
  const [x, y] = (this.dataset.lage ?? '0,0').split(',').map(Number) as [number, number];
  return { left: x, top: y, width: 40, height: 20, right: x + 40, bottom: y + 20, x, y, toJSON: () => ({}) } as DOMRect;
}

function pad(knoepfe: number[] = [], achsen: [number, number] = [0, 0], id = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e)'): Gamepad {
  const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: knoepfe.includes(i), touched: false, value: knoepfe.includes(i) ? 1 : 0 }));
  return { id, index: 0, connected: true, mapping: 'standard', axes: achsen, buttons, timestamp: 0, vibrationActuator: null, hapticActuators: [] } as unknown as Gamepad;
}

let klicks: string[];

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(lageAus);
  klicks = [];
  document.body.innerHTML = `
    <button id="links" data-lage="0,100">Links</button>
    <button id="spielen" data-pad-haupt data-lage="100,100">Spielen</button>
    <button id="rechts" data-lage="200,100">Rechts</button>
    <button id="oben" data-lage="100,0">Oben</button>`;
  for (const b of document.querySelectorAll('button')) b.addEventListener('click', () => klicks.push(b.id));
});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  document.documentElement.classList.remove('pad-nav');
});

/** Einmal drücken und loslassen, wie ein Daumen. */
function tippen(stand: ReturnType<typeof neuerStand>, gedrueckt: Gamepad, t = 0): void {
  schritt([gedrueckt], stand, t);
  schritt([pad()], stand, t + 50);
}

describe('PadNavigation', () => {
  it('A ohne Auswahl drückt den Hauptknopf — erst beim Loslassen', () => {
    const stand = neuerStand();
    schritt([pad([0])], stand, 0);
    expect(klicks).toEqual([]);
    schritt([pad()], stand, 50);
    expect(klicks).toEqual(['spielen']);
  });

  it('Y drückt immer den Hauptknopf', () => {
    const stand = neuerStand();
    (document.getElementById('rechts') as HTMLElement).focus();
    tippen(stand, pad([3]));
    expect(klicks).toEqual(['spielen']);
  });

  it('der Stick wählt erst den Hauptknopf, dann den Nachbarn in Richtung', () => {
    const stand = neuerStand();
    tippen(stand, pad([], [1, 0]));
    expect(document.activeElement?.id).toBe('spielen');
    expect(document.documentElement.classList.contains('pad-nav')).toBe(true);
    tippen(stand, pad([], [1, 0]), 100);
    expect(document.activeElement?.id).toBe('rechts');
    tippen(stand, pad([14]), 200);
    tippen(stand, pad([14]), 300);
    expect(document.activeElement?.id).toBe('links');
    tippen(stand, pad([15]), 400);
    tippen(stand, pad([], [0, -1]), 500);
    expect(document.activeElement?.id).toBe('oben');
    tippen(stand, pad([0]), 600);
    expect(klicks).toEqual(['oben']);
  });

  it('gehaltener Stick wiederholt erst nach einer Pause', () => {
    const stand = neuerStand();
    (document.getElementById('links') as HTMLElement).focus();
    schritt([pad([], [1, 0])], stand, 0);
    expect(document.activeElement?.id).toBe('spielen');
    schritt([pad([], [1, 0])], stand, 200);
    expect(document.activeElement?.id).toBe('spielen');
    schritt([pad([], [1, 0])], stand, 400);
    expect(document.activeElement?.id).toBe('rechts');
  });

  it('Switch: A ist der rechte Knopf, unten ist B', () => {
    const stand = neuerStand();
    const pro = (k: number[]): Gamepad => pad(k, [0, 0], 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)');
    tippen(stand, pro([0]));
    expect(klicks).toEqual([]);
    tippen(stand, pro([1]), 100);
    expect(klicks).toEqual(['spielen']);
  });

  it('B schickt Esc', () => {
    const stand = neuerStand();
    const esc = vi.fn();
    document.addEventListener('keydown', (e) => e.key === 'Escape' && esc());
    tippen(stand, pad([1]));
    expect(esc).toHaveBeenCalledTimes(1);
  });

  it('B schließt ein Fenster, das nicht auf Esc hört, über dessen Schließen-Knopf', () => {
    vi.useFakeTimers();
    try {
      document.body.insertAdjacentHTML('beforeend', '<div role="dialog" data-lage="0,0"><button id="x" aria-label="Schließen" data-lage="300,0">×</button><button id="w" data-lage="300,50">Feldherr</button></div>');
      (document.getElementById('x') as HTMLElement).addEventListener('click', () => klicks.push('x'));
      const stand = neuerStand();
      tippen(stand, pad([1]));
      expect(klicks).toEqual([]);
      vi.advanceTimersByTime(100);
      expect(klicks).toEqual(['x']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('B schließt nicht doppelt, wenn das Fenster Esc selbst behandelt', () => {
    vi.useFakeTimers();
    try {
      document.body.insertAdjacentHTML('beforeend', '<div role="dialog" data-lage="0,0"><button id="x" aria-label="Schließen" data-lage="300,0">×</button></div>');
      (document.getElementById('x') as HTMLElement).addEventListener('click', () => klicks.push('x'));
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') e.preventDefault(); }, { once: true });
      tippen(neuerStand(), pad([1]));
      vi.advanceTimersByTime(100);
      expect(klicks).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('schweigt, solange ein Spiel den Controller liest', () => {
    document.body.insertAdjacentHTML('beforeend', '<div data-pad-spiel="true"></div>');
    const stand = neuerStand();
    tippen(stand, pad([0]));
    tippen(stand, pad([3]), 100);
    tippen(stand, pad([], [1, 0]), 200);
    expect(klicks).toEqual([]);
    expect(document.activeElement).toBe(document.body);
  });

  it('beim Controller-Beitritt startet nur Y, A bleibt fürs Mitfahren', () => {
    document.body.insertAdjacentHTML('beforeend', '<div data-pad-spiel="beitritt"></div>');
    const stand = neuerStand();
    tippen(stand, pad([0]));
    expect(klicks).toEqual([]);
    tippen(stand, pad([3]), 100);
    expect(klicks).toEqual(['spielen']);
  });

  it('im offenen Fenster bleibt die Auswahl drin', () => {
    document.body.insertAdjacentHTML('beforeend', '<div role="dialog"><button id="zu" data-lage="300,300">Zu</button></div>');
    (document.getElementById('zu') as HTMLElement).addEventListener('click', () => klicks.push('zu'));
    const stand = neuerStand();
    tippen(stand, pad([], [-1, 0]));
    expect(document.activeElement?.id).toBe('zu');
    tippen(stand, pad([], [-1, 0]), 100);
    expect(document.activeElement?.id).toBe('zu');
    tippen(stand, pad([0]), 200);
    expect(klicks).toEqual(['zu']);
  });

  it('gesperrte Knöpfe werden übersprungen', () => {
    (document.getElementById('rechts') as HTMLButtonElement).disabled = true;
    const stand = neuerStand();
    (document.getElementById('spielen') as HTMLElement).focus();
    tippen(stand, pad([], [1, 0]));
    expect(document.activeElement?.id).toBe('spielen');
  });

  it('wartet der gewählte Knopf auf eine Antwort, bleibt er gewählt, und A drückt nichts', () => {
    const spielen = document.getElementById('spielen') as HTMLElement;
    spielen.focus();
    spielen.setAttribute('aria-disabled', 'true');
    const stand = neuerStand();
    tippen(stand, pad([0]));
    tippen(stand, pad([3]), 100);
    expect(klicks).toEqual([]);
    expect(document.activeElement).toBe(spielen);
    // Weg kommt man trotzdem, von hier aus und nicht vom ersten Knopf der Seite.
    tippen(stand, pad([], [1, 0]), 200);
    expect(document.activeElement?.id).toBe('rechts');
    spielen.removeAttribute('aria-disabled');
    spielen.focus();
    tippen(stand, pad([0]), 300);
    expect(klicks).toEqual(['spielen']);
  });
});
