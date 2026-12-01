import { fireEvent, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Zielwissen } from './Buehne';
import { DREH_JE_PIXEL, ZUG_TOT_PX, ZUG_VOLL_PX } from './kamera3d';
import { KAMERA_DREH_JE_PIXEL, Zielflaeche, useUebersichtHalten } from './Zielflaeche';

/*
 * Das Zielen: seitlich ziehen dreht, nach unten ziehen holt aus, Loslassen
 * schlägt. Geprüft wird, WANN die Fläche etwas meldet — die Rechnung selbst
 * (`zielAus`) steht in kamera3d.test.ts.
 *
 * Die Fälle hier sind die aus dem Review der Stilprobe (28.11.2026): Ein
 * verlorener Zeiger darf nie ein Schlag sein, und die Übersicht gehört dem
 * Finger, der sie aufgemacht hat. Seit dem 29.11.2026 dreht ein zweiter
 * Finger die Kamera (und bricht das Zielen ab, ohne zu schlagen).
 */

interface Stand {
  wissen: Zielwissen;
}

function Probe({
  darf,
  onLos,
  onStand,
  stand,
  loch,
}: {
  darf: () => boolean;
  onLos: (winkel: number, kraft: number) => boolean;
  onStand: (kraft: number, zieht: boolean) => void;
  stand: Stand;
  loch?: number;
}): React.JSX.Element {
  const ziel = useRef<Zielwissen>(stand.wissen);
  const uebersicht = useUebersichtHalten(ziel);
  return (
    <>
      <Zielflaeche ziel={ziel} darf={darf} onLos={onLos} onStand={onStand} loch={loch}>
        <span>Bühne</span>
      </Zielflaeche>
      <button type="button" data-uebersicht="" {...uebersicht}>
        Übersicht
      </button>
    </>
  );
}

function aufbau(darf = true, schlagGelingt = true, loch?: number) {
  const stand: Stand = { wissen: { winkel: 1, kraft: 0, zieht: false, schlagUm: 0, uebersicht: false } };
  const onLos = vi.fn((_winkel: number, _kraft: number) => schlagGelingt);
  const onStand = vi.fn();
  const { container, rerender } = render(
    <Probe darf={() => darf} onLos={onLos} onStand={onStand} stand={stand} loch={loch} />,
  );
  const flaeche = container.querySelector('[data-golf-zielflaeche]') as HTMLElement;
  const knopf = container.querySelector('[data-uebersicht]') as HTMLElement;
  const wechsleLoch = (neu: number): void =>
    rerender(<Probe darf={() => darf} onLos={onLos} onStand={onStand} stand={stand} loch={neu} />);
  return { stand, onLos, onStand, flaeche, knopf, wechsleLoch };
}

/** Der Browser verweigert das Fangen — wie manche WebViews es tun. */
function fangenGehtNicht(): void {
  Object.defineProperty(Element.prototype, 'setPointerCapture', {
    configurable: true,
    writable: true,
    value: () => {
      throw new Error('NotFoundError');
    },
  });
}

/** Das Fangen gelingt — dann kommt das Loslassen bei der Fläche an, nicht am Fenster. */
function fangenGeht(): void {
  Object.defineProperty(Element.prototype, 'setPointerCapture', { configurable: true, writable: true, value: () => {} });
}

const fangenVorher = Object.getOwnPropertyDescriptor(Element.prototype, 'setPointerCapture');
afterEach(() => {
  if (fangenVorher) Object.defineProperty(Element.prototype, 'setPointerCapture', fangenVorher);
  else delete (Element.prototype as { setPointerCapture?: unknown }).setPointerCapture;
});

/** Ein Zug weit genug nach unten für die halbe Kraft. */
const HALBE_KRAFT_PX = ZUG_TOT_PX + ZUG_VOLL_PX / 2;

describe('Zielflaeche', () => {
  it('ziehen dreht und holt aus, loslassen schlägt mit Richtung und Kraft', () => {
    const { stand, onLos, onStand, flaeche } = aufbau();
    fireEvent.pointerDown(flaeche, { pointerId: 1, clientX: 100, clientY: 100 });
    expect(stand.wissen.zieht).toBe(true);
    expect(onStand).toHaveBeenLastCalledWith(0, true);

    fireEvent.pointerMove(flaeche, { pointerId: 1, clientX: 150, clientY: 100 + HALBE_KRAFT_PX });
    // 50 Pixel nach rechts gezogen: Der Schuss dreht nach links (Schleuder).
    expect(stand.wissen.winkel).toBeCloseTo(1 - 50 * DREH_JE_PIXEL, 9);
    expect(stand.wissen.kraft).toBeCloseTo(0.5, 9);
    expect(onStand).toHaveBeenLastCalledWith(stand.wissen.kraft, true);

    const winkel = stand.wissen.winkel;
    fireEvent.pointerUp(flaeche, { pointerId: 1, clientX: 150, clientY: 100 + HALBE_KRAFT_PX });
    expect(onLos).toHaveBeenCalledTimes(1);
    expect(onLos.mock.calls[0]?.[0]).toBeCloseTo(winkel, 9);
    expect(onLos.mock.calls[0]?.[1]).toBeCloseTo(0.5, 9);
    // Danach ist der Zug vorbei: keine Kraft mehr, der Golfer hat ausgeholt.
    expect(stand.wissen.zieht).toBe(false);
    expect(stand.wissen.kraft).toBe(0);
    expect(stand.wissen.schlagUm).toBeGreaterThan(0);
    expect(onStand).toHaveBeenLastCalledWith(0, false);
  });

  it('der Winkel hängt am Zug seit dem Aufsetzen, nicht an der letzten Bewegung', () => {
    const { stand, flaeche } = aufbau();
    fireEvent.pointerDown(flaeche, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(flaeche, { pointerId: 1, clientX: 140, clientY: 100 });
    fireEvent.pointerMove(flaeche, { pointerId: 1, clientX: 100, clientY: 100 });
    // Zurück am Ausgangspunkt: wieder der Winkel vom Aufsetzen.
    expect(stand.wissen.winkel).toBeCloseTo(1, 9);
  });

  it('ein Tipp ohne Zug ist kein Schlag', () => {
    const { stand, onLos, flaeche } = aufbau();
    fireEvent.pointerDown(flaeche, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(flaeche, { pointerId: 1, clientX: 100, clientY: 102 });
    expect(onLos).not.toHaveBeenCalled();
    expect(stand.wissen.zieht).toBe(false);
  });

  it('fängt gar nicht erst an, wenn gerade nicht gezielt werden darf', () => {
    const { stand, onLos, onStand, flaeche } = aufbau(false);
    fireEvent.pointerDown(flaeche, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(flaeche, { pointerId: 1, clientX: 100, clientY: 100 + HALBE_KRAFT_PX });
    fireEvent.pointerUp(flaeche, { pointerId: 1, clientX: 100, clientY: 100 + HALBE_KRAFT_PX });
    expect(stand.wissen.zieht).toBe(false);
    expect(stand.wissen.kraft).toBe(0);
    expect(onLos).not.toHaveBeenCalled();
    expect(onStand).not.toHaveBeenCalled();
  });

  it('ein abgebrochener Zeiger schlägt nicht — und sperrt den nächsten Zug nicht', () => {
    const { stand, onLos, flaeche } = aufbau();
    fireEvent.pointerDown(flaeche, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(flaeche, { pointerId: 1, clientX: 100, clientY: 100 + HALBE_KRAFT_PX });
    fireEvent.pointerCancel(flaeche, { pointerId: 1 });
    expect(onLos).not.toHaveBeenCalled();
    expect(stand.wissen.zieht).toBe(false);
    expect(stand.wissen.kraft).toBe(0);

    fireEvent.pointerDown(flaeche, { pointerId: 2, clientX: 100, clientY: 100 });
    expect(stand.wissen.zieht).toBe(true);
  });

  it('geht der Zeiger verloren (Anruf, Systemgeste), ist das ein Abbruch und kein Schlag', () => {
    const { stand, onLos, flaeche } = aufbau();
    fireEvent.pointerDown(flaeche, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(flaeche, { pointerId: 1, clientX: 100, clientY: 100 + HALBE_KRAFT_PX });
    fireEvent.lostPointerCapture(flaeche, { pointerId: 1 });
    expect(onLos).not.toHaveBeenCalled();
    expect(stand.wissen.zieht).toBe(false);
    // Der nächste Zug geht wieder.
    fireEvent.pointerDown(flaeche, { pointerId: 1, clientX: 100, clientY: 100 });
    expect(stand.wissen.zieht).toBe(true);
  });

  it('ein zweiter Finger bricht das Zielen ab (kein Schlag), und beide drehen die Kamera', () => {
    const { stand, onLos, flaeche } = aufbau();
    fireEvent.pointerDown(flaeche, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(flaeche, { pointerId: 1, clientX: 100, clientY: 100 + HALBE_KRAFT_PX });
    const winkel = stand.wissen.winkel;

    fireEvent.pointerDown(flaeche, { pointerId: 2, clientX: 300, clientY: 300 });
    expect(stand.wissen.zieht).toBe(false);
    expect(stand.wissen.kraft).toBe(0);
    // Beide Finger 50 px nach rechts: Die Mitte wandert 50 px.
    fireEvent.pointerMove(flaeche, { pointerId: 1, clientX: 150, clientY: 100 });
    fireEvent.pointerMove(flaeche, { pointerId: 2, clientX: 350, clientY: 300 });
    expect(stand.wissen.blickDreh).toBeCloseTo(-50 * KAMERA_DREH_JE_PIXEL, 9);
    expect(stand.wissen.winkel).toBe(winkel);

    fireEvent.pointerUp(flaeche, { pointerId: 2, clientX: 350, clientY: 300 });
    fireEvent.pointerUp(flaeche, { pointerId: 1, clientX: 150, clientY: 100 });
    expect(onLos).not.toHaveBeenCalled();
    expect(stand.wissen.schlagUm).toBe(0);
  });

  it('wer nach dem Drehen zielt, zielt dorthin, wohin er schaut', () => {
    const { stand, onLos, flaeche } = aufbau();
    fireEvent.pointerDown(flaeche, { pointerId: 1, pointerType: 'mouse', button: 2, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(flaeche, { pointerId: 1, pointerType: 'mouse', clientX: 40, clientY: 100 });
    fireEvent.pointerUp(flaeche, { pointerId: 1, pointerType: 'mouse', button: 2, clientX: 40, clientY: 100 });
    const gedreht = stand.wissen.blickDreh ?? 0;
    expect(gedreht).toBeCloseTo(60 * KAMERA_DREH_JE_PIXEL, 9);

    fireEvent.pointerDown(flaeche, { pointerId: 3, clientX: 100, clientY: 100 });
    expect(stand.wissen.blickDreh).toBe(0);
    expect(stand.wissen.winkel).toBeCloseTo(1 + gedreht, 9);
    fireEvent.pointerMove(flaeche, { pointerId: 3, clientX: 100, clientY: 100 + HALBE_KRAFT_PX });
    fireEvent.pointerUp(flaeche, { pointerId: 3, clientX: 100, clientY: 100 + HALBE_KRAFT_PX });
    expect(onLos).toHaveBeenCalledWith(1 + gedreht, expect.any(Number));
  });

  it('auch ohne Zielen darf gedreht werden (der Ball rollt), und ein neues Loch stellt den Blick zurück', () => {
    const { stand, flaeche, wechsleLoch } = aufbau(false, true, 0);
    fireEvent.pointerDown(flaeche, { pointerId: 1, clientX: 100, clientY: 100 });
    expect(stand.wissen.zieht).toBe(false);
    fireEvent.pointerDown(flaeche, { pointerId: 2, clientX: 200, clientY: 100 });
    fireEvent.pointerMove(flaeche, { pointerId: 2, clientX: 300, clientY: 100 });
    expect(stand.wissen.blickDreh).toBeCloseTo(-50 * KAMERA_DREH_JE_PIXEL, 9);
    fireEvent.pointerUp(window, { pointerId: 2, clientX: 300, clientY: 100 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 100, clientY: 100 });
    wechsleLoch(1);
    expect(stand.wissen.blickDreh).toBe(0);
  });

  it('holt nur aus, wenn aus dem Loslassen ein SCHLAG wurde (nicht bei einer Fähigkeit)', () => {
    const { stand, onLos, flaeche } = aufbau(true, false);
    fireEvent.pointerDown(flaeche, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(flaeche, { pointerId: 1, clientX: 100, clientY: 100 + HALBE_KRAFT_PX });
    fireEvent.pointerUp(flaeche, { pointerId: 1, clientX: 100, clientY: 100 + HALBE_KRAFT_PX });
    expect(onLos).toHaveBeenCalledTimes(1);
    expect(stand.wissen.schlagUm).toBe(0);
  });

  it('ein Zug gehört zu seinem Loch: Wechselt es, bricht er ab — samt Kraftanzeige, ohne Schlag', () => {
    const { stand, onLos, onStand, flaeche, wechsleLoch } = aufbau(true, true, 0);
    fireEvent.pointerDown(flaeche, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(flaeche, { pointerId: 1, clientX: 100, clientY: 100 + HALBE_KRAFT_PX });
    expect(stand.wissen.kraft).toBeGreaterThan(0);

    // Scorepause vorbei, das nächste Loch läuft — der Finger liegt noch.
    wechsleLoch(1);
    expect(stand.wissen.zieht).toBe(false);
    expect(stand.wissen.kraft).toBe(0);
    expect(onStand).toHaveBeenLastCalledWith(0, false);

    fireEvent.pointerUp(flaeche, { pointerId: 1, clientX: 100, clientY: 100 + HALBE_KRAFT_PX });
    expect(onLos).not.toHaveBeenCalled();
    expect(stand.wissen.schlagUm).toBe(0);

    // Auf dem neuen Loch geht der nächste Zug ganz normal.
    fireEvent.pointerDown(flaeche, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(flaeche, { pointerId: 1, clientX: 100, clientY: 100 + HALBE_KRAFT_PX });
    fireEvent.pointerUp(flaeche, { pointerId: 1, clientX: 100, clientY: 100 + HALBE_KRAFT_PX });
    expect(onLos).toHaveBeenCalledTimes(1);
  });

  it('verweigert der Browser das Fangen, endet der Zug trotzdem — auch losgelassen neben der Fläche', () => {
    fangenGehtNicht();
    const { stand, onLos, flaeche } = aufbau();
    fireEvent.pointerDown(flaeche, { pointerId: 1, clientX: 100, clientY: 100 });
    // Außerhalb der Fläche weitergezogen und losgelassen: Nur das Fenster hört es.
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 100, clientY: 100 + HALBE_KRAFT_PX });
    expect(stand.wissen.kraft).toBeCloseTo(0.5, 9);
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 100, clientY: 100 + HALBE_KRAFT_PX });
    expect(onLos).toHaveBeenCalledTimes(1);
    expect(stand.wissen.zieht).toBe(false);

    // Kein hängender Zug: Der nächste fängt an — und einmal Loslassen schlägt einmal.
    fireEvent.pointerDown(flaeche, { pointerId: 2, clientX: 100, clientY: 100 });
    expect(stand.wissen.zieht).toBe(true);
    fireEvent.pointerMove(flaeche, { pointerId: 2, clientX: 100, clientY: 100 + HALBE_KRAFT_PX });
    fireEvent.pointerUp(flaeche, { pointerId: 2, clientX: 100, clientY: 100 + HALBE_KRAFT_PX });
    expect(onLos).toHaveBeenCalledTimes(2);
  });

  it('ohne Fangen bricht ein Abbruch am Fenster ab, ohne zu schlagen; fremde Finger am Fenster zählen nicht', () => {
    fangenGehtNicht();
    const { stand, onLos, flaeche } = aufbau();
    fireEvent.pointerDown(flaeche, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(flaeche, { pointerId: 1, clientX: 100, clientY: 100 + HALBE_KRAFT_PX });
    fireEvent.pointerUp(window, { pointerId: 7, clientX: 0, clientY: 0 });
    expect(stand.wissen.zieht).toBe(true);
    fireEvent.pointerCancel(window, { pointerId: 1 });
    expect(onLos).not.toHaveBeenCalled();
    expect(stand.wissen.zieht).toBe(false);
  });

  it('mit Fangen hängt nichts am Fenster', () => {
    fangenGeht();
    const { stand, onLos, flaeche } = aufbau();
    fireEvent.pointerDown(flaeche, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(flaeche, { pointerId: 1, clientX: 100, clientY: 100 + HALBE_KRAFT_PX });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 100, clientY: 100 + HALBE_KRAFT_PX });
    expect(onLos).not.toHaveBeenCalled();
    expect(stand.wissen.zieht).toBe(true);
    fireEvent.pointerUp(flaeche, { pointerId: 1, clientX: 100, clientY: 100 + HALBE_KRAFT_PX });
    expect(onLos).toHaveBeenCalledTimes(1);
  });

  it('die rechte Maustaste zielt nicht', () => {
    const { stand, flaeche } = aufbau();
    fireEvent.pointerDown(flaeche, { pointerId: 1, pointerType: 'mouse', button: 2, clientX: 100, clientY: 100 });
    expect(stand.wissen.zieht).toBe(false);
  });
});

describe('Übersicht halten', () => {
  it('gilt, solange der Knopf gehalten wird', () => {
    const { stand, knopf } = aufbau();
    fireEvent.pointerDown(knopf, { pointerId: 1 });
    expect(stand.wissen.uebersicht).toBe(true);
    fireEvent.pointerUp(knopf, { pointerId: 1 });
    expect(stand.wissen.uebersicht).toBe(false);
  });

  it('gehört dem Finger, der sie aufgemacht hat — ein zweiter schließt sie nicht', () => {
    const { stand, knopf } = aufbau();
    fireEvent.pointerDown(knopf, { pointerId: 1 });
    fireEvent.pointerDown(knopf, { pointerId: 2 });
    fireEvent.pointerUp(knopf, { pointerId: 2 });
    expect(stand.wissen.uebersicht).toBe(true);
    fireEvent.lostPointerCapture(knopf, { pointerId: 1 });
    expect(stand.wissen.uebersicht).toBe(false);
  });

  it('verweigert der Browser das Fangen, schließt ein Loslassen neben dem Knopf sie trotzdem', () => {
    fangenGehtNicht();
    const { stand, knopf } = aufbau();
    fireEvent.pointerDown(knopf, { pointerId: 1 });
    expect(stand.wissen.uebersicht).toBe(true);
    fireEvent.pointerUp(window, { pointerId: 2 });
    expect(stand.wissen.uebersicht).toBe(true);
    fireEvent.pointerUp(window, { pointerId: 1 });
    expect(stand.wissen.uebersicht).toBe(false);
    // Und sie lässt sich wieder öffnen.
    fireEvent.pointerDown(knopf, { pointerId: 3 });
    expect(stand.wissen.uebersicht).toBe(true);
  });
});
