import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ProbeGolfNeuUi } from './ProbeGolfNeuUi';
import { setzeUmfang } from '../../umfang';

/*
 * Die Probe der Oberfläche zeigt jeden Fall ohne Server und ohne 3D-Bühne —
 * sonst stünde die Sichtprobe vor einer leeren Seite. Geprüft wird, dass
 * jeder Fall zeichnet und das zeigt, wofür er da ist.
 */

function oeffne(suche: string): void {
  window.history.replaceState(null, '', `/probe/golf-neu-ui${suche}`);
}

describe('Probe /probe/golf-neu-ui', () => {
  afterEach(() => oeffne(''));

  it.each(['einstieg', 'bots', 'suche', 'wartesaal', 'ladebild', 'kopfband', 'scorekarte', 'abschluss', 'regeln', 'verlassen'])(
    'Fall %s zeichnet',
    (fall) => {
      oeffne(`?fall=${fall}`);
      const { container } = render(<ProbeGolfNeuUi />);
      expect(container.firstChild).not.toBeNull();
    },
  );

  it('ohne Angabe: der Einstieg mit den drei Kursen', () => {
    oeffne('');
    render(<ProbeGolfNeuUi />);
    for (const name of ['Burghof', 'Piratenbucht', 'Eisberg']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
  });

  it('Suche: Restzeit und neutraler Satz, keine Wartenden (Robin, 06.12.2026)', () => {
    oeffne('?fall=suche');
    render(<ProbeGolfNeuUi />);
    expect(screen.getByLabelText('Geschätzte Wartezeit: etwa 30 Sekunden')).toHaveTextContent('~30 s');
    expect(screen.getByText('Geschätzte Wartezeit – wir stellen den Tisch zusammen …')).toBeInTheDocument();
    expect(screen.queryByText('Maximiliane')).toBeNull();
  });

  it('Wartesaal: Code, Link teilen, Einladen und der Startknopf des Gastgebers', () => {
    oeffne('?fall=wartesaal');
    render(<ProbeGolfNeuUi />);
    expect(screen.getByRole('button', { name: /Beitrittscode K7X9MQ/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Link teilen' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Freund einladen' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Starten' })).toBeInTheDocument();
  });

  it('Wartesaal als Mitspieler und mit Gast: kein Startknopf, dafür der Hinweis (ohne Umfang `kisten`)', () => {
    setzeUmfang(['golf']);
    try {
      oeffne('?fall=wartesaal&host=0&gast=1');
      const { container } = render(<ProbeGolfNeuUi />);
      expect(screen.queryByRole('button', { name: 'Starten' })).toBeNull();
      expect(container.querySelector('[data-gast-hinweis]')).not.toBeNull();
    } finally {
      setzeUmfang(null);
    }
  });

  it('Kopfband mit acht Spielern: acht Schilder in vier Spalten, dazu Ansage, Kraft und Fähigkeit', () => {
    oeffne('?fall=kopfband&spieler=8');
    const { container } = render(<ProbeGolfNeuUi />);
    const schilder = container.querySelector('[data-golf-schilder]') as HTMLElement;
    expect(schilder).toHaveAttribute('data-golf-schilder', '8');
    expect(schilder.style.getPropertyValue('--gn-spalten')).toBe('4');
    expect(container.querySelector('[data-golf-effekt]')).toHaveAttribute('data-golf-effekt', 'wind');
    expect(container.querySelector('[data-golf-kraft]')).not.toBeNull();
    expect(container.querySelector('[data-golf-faehigkeit]')).toHaveAttribute('data-golf-faehigkeit', 'bombe');

    // Die Bombe wird gezielt: Ein Tipp stellt um, ein zweiter bricht ab.
    const knopf = container.querySelector('[data-golf-faehigkeit-knopf]') as HTMLElement;
    expect(knopf).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(knopf);
    expect(knopf).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Ziehen zielt die Fähigkeit, Loslassen setzt sie ein.')).toBeInTheDocument();
  });

  it('Kopfband mit gesperrter Fähigkeit: Der Knopf ist aus und nennt den Grund', () => {
    oeffne('?fall=kopfband&faehigkeit=eisblock&knapp=1');
    const { container } = render(<ProbeGolfNeuUi />);
    expect(container.querySelector('[data-golf-faehigkeit-knopf]')).toBeDisabled();
    expect(screen.getByText('Du führst. Störungen sind für die Verfolger.')).toBeInTheDocument();
    expect(container.querySelector('[data-golf-uhr]')).toHaveAttribute('data-knapp');
    expect(screen.getByText('Alle warten auf dich: 6')).toBeInTheDocument();
  });

  it('Scorekarte: die Tafel mit Bahnrekord und Replay', () => {
    oeffne('?fall=scorekarte&spieler=8');
    const { container } = render(<ProbeGolfNeuUi />);
    expect(container.querySelectorAll('[data-golf-scorezeile]')).toHaveLength(8);
    expect(screen.getByText('2 (Anna)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nochmal ansehen' })).toBeInTheDocument();
  });

  it('Abschluss: Podest, Trophäen und die Siegerfassung', () => {
    oeffne('?fall=abschluss');
    const mitte = render(<ProbeGolfNeuUi />);
    expect(mitte.container.querySelectorAll('[data-golf-podest]')).toHaveLength(3);
    expect(mitte.container.querySelector('[data-golf-trophaeen]')).not.toBeNull();
    mitte.unmount();

    oeffne('?fall=abschluss&platz=1');
    render(<ProbeGolfNeuUi />);
    expect(screen.getByRole('heading', { level: 1, name: 'Gewonnen!' })).toBeInTheDocument();
  });

  it('Verlassen: die Rückfrage steht offen', () => {
    oeffne('?fall=verlassen');
    render(<ProbeGolfNeuUi />);
    expect(screen.getByRole('dialog', { name: 'Partie verlassen?' })).toBeInTheDocument();
  });
});
