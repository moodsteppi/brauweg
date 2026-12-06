import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/*
 * Die Partie von „Golf neu" — alles über der Bühne, an einem echten
 * `Golfnetz` mit nachgestellter Umgebung (kein Server, eine Uhr von Hand).
 *
 * Die 3D-Bühne selbst ist hier eine Attrappe: `three` darf in Vitest nicht
 * starten, und geprüft wird ohnehin, was die Oberfläche tut — ablesen,
 * Rückfrage vor dem Verlassen, Ladebild bis die Bühne steht, und dass die
 * Partie auch OHNE ein einziges Bild zu Ende gerechnet und gemeldet wird
 * (verdeckter Tab).
 */

/** Wie oft die Attrappe gezeichnet wurde — die echte Bühne ist die ganze 3D-Szene. */
const buehne = vi.hoisted(() => ({ gezeichnet: 0 }));

vi.mock('./Buehnenrahmen', () => ({
  default: ({ onBereit, onRueckfall }: { onBereit?: () => void; onRueckfall?: (grund: string | null) => void }) => {
    buehne.gezeichnet += 1;
    return (
      <div data-buehne-attrappe="">
        <button type="button" data-attrappe-bereit="" onClick={() => onBereit?.()} />
        <button type="button" data-attrappe-rueckfall="" onClick={() => onRueckfall?.('kein-webgl')} />
        <button type="button" data-attrappe-zurueck="" onClick={() => onRueckfall?.(null)} />
      </div>
    );
  },
}));

vi.mock('../../../api', () => ({
  // Der Bahnrekord fragt den Server; ohne Antwort zeigt die Scorekarte keine Zeile.
  api: { bestenliste: () => new Promise(() => {}) },
}));

import type { Karte } from '../karte';
import { Golfnetz, type NetzUmgebung } from '../netz';
import { TAKT_MS, VORLAUF_TAKTE, schlagErlaubt } from '../physik';
import type { GolfSicht } from '../sicht';
import { ZUG_TOT_PX, ZUG_VOLL_PX } from './kamera3d';
import { Partie } from './Partie';
import { beispielFarben } from './testdaten';

const BAHN: Karte = {
  id: 'neu-burghof-9-pruefbahn',
  name: 'Prüfbahn',
  kurs: 'burghof',
  schwierigkeit: 1,
  breite: 12,
  hoehe: 20,
  par: 2,
  schlagLimit: 8,
  zeitLimitS: 20,
  abschlaege: [
    [4, 17],
    [8, 17],
  ],
  loch: [6, 3],
  waende: [],
  zonen: [],
};

const SITZE = [
  { seat: 0, displayName: 'Robin', accountId: 'r', avatarUrl: null, isBot: false },
  { seat: 1, displayName: 'Tom', accountId: 't', avatarUrl: null, isBot: false },
];

function sicht(): GolfSicht {
  return {
    saat: 4711,
    sitze: 2,
    loecher: 2,
    bahnen: [BAHN.id, BAHN.id],
    botSitze: [],
    zuege: [],
    abIndex: 0,
    ausstiege: [],
    meldungen: {},
    ausgang: null,
    taktMs: TAKT_MS,
    vorlauf: VORLAUF_TAKTE,
    botStufe: 'standard',
  };
}

function aufbau() {
  const gesendet: unknown[] = [];
  let uhr = 0;
  const umgebung: NetzUmgebung = {
    sende: (a) => gesendet.push(a),
    sendeTakt: () => {},
    neuVerbinden: () => {},
    jetzt: () => uhr,
    karten: [BAHN],
  };
  const netz = new Golfnetz(umgebung);
  netz.nimmSicht(sicht());
  const onFertig = vi.fn();
  const onVerlassen = vi.fn();
  const ergebnis = render(
    <Partie
      netz={netz}
      eigenerSitz={0}
      sitze={SITZE}
      farben={beispielFarben(2)}
      hinweis={null}
      gastAmTisch={false}
      onFertig={onFertig}
      onVerlassen={onVerlassen}
    />,
  );
  return {
    ...ergebnis,
    netz,
    gesendet,
    onFertig,
    onVerlassen,
    stelleUhr: (ms: number) => {
      uhr = ms;
    },
  };
}

/** Lässt das nachgeladene Bühnenstück ankommen. */
async function durchatmen(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
  });
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Partie von Golf neu', () => {
  it('liest Loch, Bahn, Kurs und die Spieler aus dem Kern ab', async () => {
    const { container } = aufbau();
    await durchatmen();
    const plakette = container.querySelector('[data-golf-plakette]');
    expect(plakette).toHaveTextContent('Loch 1/2 · Par 2');
    expect(plakette).toHaveTextContent('Burghof · Prüfbahn');
    expect(container.querySelectorAll('[data-golf-schild]')).toHaveLength(2);
    expect(container.querySelector('[data-golf-schild="1"]')).toHaveTextContent('Tom');
    // Am Abschlag darf geschlagen werden — das sagt der Kern.
    expect(container.querySelector('[data-golf-partie]')).toHaveAttribute('data-golf-bereit', '1');
    // Klassischer Tisch: kein Loch-Effekt, kein Fähigkeitsknopf.
    expect(container.querySelector('[data-golf-effekt]')).toBeNull();
    expect(container.querySelector('[data-golf-faehigkeit]')).toBeNull();
  });

  it('das rote X fragt nach, bevor es verlässt', async () => {
    const { onVerlassen } = aufbau();
    await durchatmen();
    fireEvent.click(screen.getByRole('button', { name: 'Partie verlassen' }));
    let frage = screen.getByRole('dialog', { name: 'Partie verlassen?' });
    expect(within(frage).getByText(/Dein Ball wird aus der Partie genommen/)).toBeInTheDocument();

    fireEvent.click(within(frage).getByRole('button', { name: 'Weiterspielen' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onVerlassen).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Partie verlassen' }));
    frage = screen.getByRole('dialog', { name: 'Partie verlassen?' });
    fireEvent.click(within(frage).getByRole('button', { name: 'Verlassen' }));
    expect(onVerlassen).toHaveBeenCalledTimes(1);
  });

  it('das Regelblatt sagt mitten im Spiel, dass die Partie weiterläuft', async () => {
    aufbau();
    await durchatmen();
    fireEvent.click(screen.getByRole('button', { name: 'So spielt man Golf' }));
    const blatt = screen.getByRole('dialog', { name: 'So spielt man Golf' });
    expect(within(blatt).getByText('Die Partie läuft im Hintergrund weiter.')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('zeigt das Ladebild, bis die Bühne meldet, dass sie steht', async () => {
    const { container } = aufbau();
    await durchatmen();
    expect(container.querySelector('[data-buehne-attrappe]')).not.toBeNull();
    const ladebild = container.querySelector('[data-golf-ladebild]');
    expect(ladebild).toHaveAttribute('data-ueber');
    // Kopfband und X stehen schon — verlassen kann man auch während des Ladens.
    expect(screen.getByRole('button', { name: 'Partie verlassen' })).toBeInTheDocument();

    fireEvent.click(container.querySelector('[data-attrappe-bereit]') as HTMLElement);
    expect(container.querySelector('[data-golf-ladebild]')).toBeNull();
  });

  it('gibt das Ladebild nach der Frist auch frei, wenn die Bühne sich nie meldet', async () => {
    vi.useFakeTimers();
    const { container } = aufbau();
    await durchatmen();
    expect(container.querySelector('[data-golf-ladebild]')).not.toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(8100);
    });
    expect(container.querySelector('[data-golf-ladebild]')).toBeNull();
  });

  it('sagt es, wenn die Bühne auf die Draufsicht zurückfällt', async () => {
    const { container } = aufbau();
    await durchatmen();
    expect(container.querySelector('[data-golf-draufsicht]')).toBeNull();
    fireEvent.click(container.querySelector('[data-attrappe-rueckfall]') as HTMLElement);
    expect(container.querySelector('[data-golf-draufsicht]')).toHaveTextContent(/von oben/);
    // Kommt 3D nach einem verlorenen Kontext zurück (Neuversuch am nächsten Loch), geht der Hinweis.
    fireEvent.click(container.querySelector('[data-attrappe-zurueck]') as HTMLElement);
    expect(container.querySelector('[data-golf-draufsicht]')).toBeNull();
  });

  it('zeichnet die 3D-Bühne beim Zielen nicht neu (sie liest Kraft und Winkel selbst)', async () => {
    const { container } = aufbau();
    await durchatmen();
    const flaeche = container.querySelector('[data-golf-zielflaeche]') as HTMLElement;
    const vorher = buehne.gezeichnet;
    expect(vorher).toBeGreaterThan(0);
    // Jeder Schritt ändert die Kraft um mehrere Prozent und zeichnet damit
    // Partie und Kraftanzeige neu — bis zum 04.12.2026 jedes Mal auch die
    // ganze Szene, am Handy mitten im Ausholen.
    fireEvent.pointerDown(flaeche, { pointerId: 1, clientX: 100, clientY: 100 });
    for (let i = 1; i <= 8; i += 1) {
      fireEvent.pointerMove(flaeche, { pointerId: 1, clientX: 100, clientY: 100 + ZUG_TOT_PX + i * 12 });
    }
    expect(container.querySelector('[data-golf-kraft]')).not.toBeNull();
    expect(buehne.gezeichnet).toBe(vorher);
  });

  it('rechnet die Partie auch ohne ein einziges Bild zu Ende und meldet sie einmal', async () => {
    vi.useFakeTimers();
    const { onFertig, stelleUhr, container } = aufbau();
    await durchatmen();
    // Niemand schlägt: Beide Löcher laufen ins Zeitlimit. Die Wanduhr des
    // Tisches steht längst dahinter — der Zeitgeber muss nur noch nachrechnen.
    stelleUhr(120_000);
    for (let i = 0; i < 40 && onFertig.mock.calls.length === 0; i += 1) {
      await act(async () => {
        vi.advanceTimersByTime(450);
      });
    }
    expect(onFertig).toHaveBeenCalledTimes(1);
    const zustand = onFertig.mock.calls[0]?.[0];
    expect(zustand.fertig).toBe(true);
    expect(zustand.ergebnis).toHaveLength(2);
    // Weiterlaufen meldet nicht noch einmal.
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(onFertig).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-golf-partie]')).not.toBeNull();
  });

  /** Ein Zug weit genug nach unten für die halbe Kraft — losgelassen ist das ein Schlag. */
  const ZUG_PX = ZUG_TOT_PX + ZUG_VOLL_PX / 2;
  const zuege = (gesendet: unknown[]): unknown[] => gesendet.filter((a) => (a as { art?: string }).art === 'zug');

  it('ein Zug auf demselben Loch schlägt', async () => {
    const { container, gesendet } = aufbau();
    await durchatmen();
    const flaeche = container.querySelector('[data-golf-zielflaeche]') as HTMLElement;
    fireEvent.pointerDown(flaeche, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(flaeche, { pointerId: 1, clientX: 100, clientY: 100 + ZUG_PX });
    fireEvent.pointerUp(flaeche, { pointerId: 1, clientX: 100, clientY: 100 + ZUG_PX });
    expect(zuege(gesendet)).toHaveLength(1);
  });

  it('ein Zug vom alten Loch schlägt nicht auf der neuen Bahn — auch bevor die Anzeige abgelesen hat', async () => {
    const { container, gesendet, netz } = aufbau();
    await durchatmen();
    const flaeche = container.querySelector('[data-golf-zielflaeche]') as HTMLElement;
    expect(container.querySelector('[data-golf-partie]')).toHaveAttribute('data-golf-loch', '0');
    fireEvent.pointerDown(flaeche, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(flaeche, { pointerId: 1, clientX: 100, clientY: 100 + ZUG_PX });

    // Der Kern läuft weiter (Zeitlimit, Scorepause) bis ins nächste Loch, in
    // dem wieder geschlagen werden darf — die Anzeige hat das noch nicht gesehen.
    const kern = netz.kern!;
    for (let i = 0; i < 400 && !(kern.zustand().aktuell.loch === 1 && schlagErlaubt(kern.zustand(), 0)); i += 1) {
      kern.rechneBis(kern.takt + 5);
    }
    expect(kern.zustand().aktuell.loch).toBe(1);
    expect(schlagErlaubt(kern.zustand(), 0)).toBe(true);
    expect(container.querySelector('[data-golf-partie]')).toHaveAttribute('data-golf-loch', '0');

    fireEvent.pointerUp(flaeche, { pointerId: 1, clientX: 100, clientY: 100 + ZUG_PX });
    expect(zuege(gesendet)).toHaveLength(0);
  });
});
