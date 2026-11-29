import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Kopfband } from './Kopfband';
import { sitzNamen } from './helfer';
import { beispielAnzeige, beispielFarben, beispielSitze } from './testdaten';

/*
 * Das Kopfband über der Bühne: Loch, Par, Bahn, Timer-Medaille und die
 * Spielerschilder. Geprüft wird, was ein Spieler dort abliest — und dass
 * acht Schilder in höchstens vier Spalten stehen (bei 375 px also zwei
 * Zeilen statt eines Überlaufs). Die Breite selbst kann jsdom nicht messen;
 * das Raster kommt aus einer Zahl, und die steht hier.
 */

function band(anzahl: number, teile: Parameters<typeof beispielAnzeige>[1] = {}, eigenerSitz = 0) {
  const onVerlassen = vi.fn();
  const onRegeln = vi.fn();
  const ergebnis = render(
    <Kopfband
      anzeige={beispielAnzeige(anzahl, teile)}
      namen={sitzNamen(beispielSitze(anzahl), anzahl)}
      farben={beispielFarben(anzahl)}
      eigenerSitz={eigenerSitz}
      kursName="Burghof"
      onVerlassen={onVerlassen}
      onRegeln={onRegeln}
    />,
  );
  return { ...ergebnis, onVerlassen, onRegeln };
}

describe('Kopfband', () => {
  it('zeigt Loch, Par, Kurs und Bahn in der Plakette', () => {
    const { container } = band(4);
    const plakette = container.querySelector('[data-golf-plakette]');
    expect(plakette).toHaveTextContent('Loch 3/6 · Par 3');
    expect(plakette).toHaveTextContent('Burghof · Die Zugbrücke');
  });

  it('zeigt ohne Kurs nur den Namen der Bahn (alte Bahn)', () => {
    const { container } = render(
      <Kopfband
        anzeige={beispielAnzeige(2, { bahn: 'Der Sandkasten', kurs: '' })}
        namen={['Robin', 'Tom']}
        farben={beispielFarben(2)}
        eigenerSitz={0}
        onVerlassen={() => {}}
        onRegeln={() => {}}
      />,
    );
    expect(container.querySelector('[data-golf-plakette] small')).toHaveTextContent(/^Der Sandkasten$/);
  });

  it('die Timer-Medaille zeigt die Restzeit und wird unter zehn Sekunden rot', () => {
    const { rerender, container } = band(2, { restS: 65 });
    const uhr = screen.getByRole('timer');
    expect(uhr).toHaveTextContent('1:05');
    expect(uhr).toHaveAccessibleName('Restzeit 1:05');
    expect(uhr).not.toHaveAttribute('data-knapp');

    const neu = (restS: number, pause = false) =>
      rerender(
        <Kopfband
          anzeige={beispielAnzeige(2, { restS, pause })}
          namen={['Robin', 'Tom']}
          farben={beispielFarben(2)}
          eigenerSitz={0}
          onVerlassen={() => {}}
          onRegeln={() => {}}
        />,
      );
    neu(11);
    expect(container.querySelector('[data-golf-uhr]')).not.toHaveAttribute('data-knapp');
    neu(10);
    expect(container.querySelector('[data-golf-uhr]')).toHaveAttribute('data-knapp');
    expect(container.querySelector('[data-golf-uhr]')).toHaveTextContent('0:10');
    // Zwischen zwei Löchern drängt nichts: Die Uhr des vergangenen Lochs bleibt ruhig.
    neu(3, true);
    expect(container.querySelector('[data-golf-uhr]')).not.toHaveAttribute('data-knapp');
  });

  it('je Spieler ein Schild mit Name, Schlägen in diesem Loch und Summe', () => {
    const { container } = band(4);
    const schilder = container.querySelectorAll('[data-golf-schild]');
    expect(schilder).toHaveLength(4);

    // Das eigene Schild heißt „Du" und ist hervorgehoben; vorgelesen wird der Name.
    const eigenes = schilder[0] as HTMLElement;
    expect(eigenes).toHaveAttribute('data-ich');
    expect(within(eigenes).getByText('Du')).toBeInTheDocument();
    expect(eigenes).toHaveAccessibleName('Robin: 2 in diesem Loch, 11 insgesamt');

    const tom = schilder[1] as HTMLElement;
    expect(tom).not.toHaveAttribute('data-ich');
    expect(tom).toHaveTextContent('Tom');
    expect(tom.querySelector('b')).toHaveTextContent('3');
    expect(tom.querySelector('em')).toHaveTextContent('14');
  });

  it('färbt den Ball jedes Schilds in der Spielerfarbe', () => {
    const { container } = band(3);
    const farben = beispielFarben(3);
    const baelle = [...container.querySelectorAll('[data-golf-schild] > i')] as HTMLElement[];
    expect(baelle).toHaveLength(3);
    // jsdom schreibt Farben als rgb(); verglichen wird über ein Vergleichselement.
    baelle.forEach((ball, sitz) => {
      const probe = document.createElement('i');
      probe.style.background = farben[sitz]!;
      expect(ball.style.background).toBe(probe.style.background);
    });
  });

  it('markiert, wer eingelocht hat, und wer nicht mehr dabei ist', () => {
    const { container } = band(8);
    const schild = (sitz: number) => container.querySelector(`[data-golf-schild="${sitz}"]`) as HTMLElement;
    // Sitz 2 hat mit einem Schlag eingelocht.
    expect(schild(2)).toHaveAttribute('data-fertig');
    expect(schild(2).querySelector('b')).toHaveTextContent('✓1');
    expect(schild(1)).not.toHaveAttribute('data-fertig');
    // Sitz 6 ist ausgestiegen.
    expect(schild(6)).toHaveAttribute('data-weg');
    expect(schild(0)).not.toHaveAttribute('data-weg');
  });

  it('stellt acht Schilder in vier Spalten — zwei Zeilen statt Überlauf', () => {
    const { container } = band(8);
    const liste = container.querySelector('[data-golf-schilder]') as HTMLElement;
    expect(liste).toHaveAttribute('data-golf-schilder', '8');
    expect(liste.style.getPropertyValue('--gn-spalten')).toBe('4');
    expect(container.querySelectorAll('[data-golf-schild]')).toHaveLength(8);
    // Namenlose Bots sind durchgezählt, damit zwei Schilder nicht gleich heißen.
    expect(screen.getByText('Bot 1')).toBeInTheDocument();
    expect(screen.getByText('Bot 2')).toBeInTheDocument();
  });

  it('nimmt bei wenigen Spielern so viele Spalten, wie es Spieler gibt', () => {
    for (const anzahl of [1, 2, 3, 4, 5]) {
      const { container, unmount } = band(anzahl);
      const liste = container.querySelector('[data-golf-schilder]') as HTMLElement;
      expect(liste.style.getPropertyValue('--gn-spalten')).toBe(String(Math.min(4, anzahl)));
      unmount();
    }
  });

  it('das rote X und der Regelknopf melden sich beim Aufrufer', () => {
    const { onVerlassen, onRegeln } = band(2);
    fireEvent.click(screen.getByRole('button', { name: 'Partie verlassen' }));
    expect(onVerlassen).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'So spielt man Golf' }));
    expect(onRegeln).toHaveBeenCalledTimes(1);
  });

  it('kommt ohne <img> aus — die gemalten Teile sind Hintergründe', () => {
    const { container } = band(8);
    expect(container.querySelector('img')).toBeNull();
  });
});
