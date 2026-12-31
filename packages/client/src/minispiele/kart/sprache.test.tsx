import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from '../../api';
import { hatText, setzeSprachwahl, t } from '../../i18n';
import { Allein } from './Allein';
import { ansageSchlecht, ansageText } from './ansagen';
import { STANDARD_WAHL, TEILE, TEILGRUPPEN, wahlMerken } from './baukasten';
import { BOT_WAHLEN } from './botwahl';
import type { Anzeigestand } from './buehne/gemeinsam';
import { geistMerken, neueAufnahme } from './geist';
import { ITEMS } from './items';
import itemQuelle from './items.ts?raw';
import { cupName, streckenName } from './namen';
import { PcSteuerung } from './PcSteuerung';
import { POKALE, setzePokalLeitung } from './pokal';
import { ProbeKart } from './ProbeKart';
import { type Lenkart, Lenkwahl, Rennbild } from './Rennbild';
import { neuesRennen, type Rennen } from './rennen';
import rennQuelle from './rennen.ts?raw';
import { baueStrecke } from './strecke';
import { BURGHOF_RING, STRECKEN } from './strecken';
import { Wahlphase } from './Wahlphase';
import { Zeitfahren } from './Zeitfahren';

/*
 * Das Kartrennen in beiden Sprachen. Gerechnet und gezeichnet wird hier nichts: Die 3D-Bühne ist durch einen
 * Platzhalter ersetzt, der sofort „geladen“ meldet und den Stand durchreicht, den der Test vorgibt. Alles, was der
 * Spieler liest, liegt als HTML darüber.
 */
const buehne = vi.hoisted(() => ({ zeit: 12, ansage: '' }));
vi.mock('./Buehne', async (echt) => {
  const { useEffect } = await import('react');
  return {
    ...(await echt<typeof import('./Buehne')>()),
    KartBuehne: ({ onStand, onGeladen }: { onStand: (s: Anzeigestand) => void; onGeladen?: () => void }) => {
      useEffect(() => {
        onStand({ zeit: buehne.zeit, tempo: 20, boost: false, driftStufe: 1, ansage: buehne.ansage });
        onGeladen?.();
      }, []);
      return null;
    },
  };
});
vi.mock('./buehne/Karts', async (echt) => ({ ...(await echt<typeof import('./buehne/Karts')>()), useFigur: () => null }));
vi.mock('./buehne/bausatz', async (echt) => ({ ...(await echt<typeof import('./buehne/bausatz')>()), useTeilvorlagen: () => new Map() }));
vi.mock('@react-three/fiber', async (echt) => ({ ...(await echt<typeof import('@react-three/fiber')>()), Canvas: () => null }));

let touch = false;
let hochkant = false;
const ohne = (): void => undefined;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  localStorage.clear();
  touch = false;
  hochkant = false;
  buehne.zeit = 12;
  buehne.ansage = '';
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (q: string) => ({
      matches: (q === '(pointer: coarse)' && touch) || (q === '(orientation: portrait)' && hochkant),
      media: q,
      addEventListener() {},
      removeEventListener() {},
    }),
  });
  // Ohne Netz: Skin, Name und Besitz kommen nie an, das Menü bleibt beim Start-Pinguin.
  vi.spyOn(api, 'me').mockReturnValue(new Promise(() => undefined));
  vi.spyOn(api, 'shop').mockReturnValue(new Promise(() => undefined));
  setzePokalLeitung({ holen: () => new Promise(() => undefined), melden: () => new Promise(() => undefined) });
});
afterEach(() => {
  cleanup();
  setzePokalLeitung(null);
  vi.restoreAllMocks();
  vi.useRealTimers();
  setzeSprachwahl('de');
});

/** Alles, was man liest oder vorgelesen bekommt. */
function texte(): string {
  const ansagen = [...document.body.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label'));
  return [document.body.textContent, ...ansagen].join(' | ');
}
const DEUTSCH =
  /[äöüß]|Pokal|Rennen|Strecke|Stern|Zufall|Zurück|Runde|Gegner|Geist|Gesamt|Nochmal|Ziel|Platz|Bereit|Lenk|Brems|Links|Rechts|Falsch|Schatten|Handy|Kurven|Gewicht|Anzug|Reifen|Gleiter|Schwer|Leicht|Gemischt|Tast|Belegung|gekauft|halten/i;
/** Eigennamen bleiben deutsch: die Stadt und die Kartteile. */
const EIGEN = ['Göttingen', ...TEILE.map((teil) => teil.name)];
const deutscheReste = (): string | undefined => EIGEN.reduce((text, name) => text.replaceAll(name, ''), texte()).match(DEUTSCH)?.[0];

/** Das laufende Rennen von Probe und Zeitfahren (dieselbe Tür wie im Browser, nur in der Entwicklung offen). */
const rennen = (): Rennen => (window as unknown as { kartRennen: () => Rennen }).kartRennen();

describe('Texte zu Kennungen', () => {
  const rufe = [...new Set([...(rennQuelle + itemQuelle).matchAll(/'([A-ZÄÖÜ][^'\n]*!)'/g)].map((m) => m[1]!))];

  it('jede Ansage der Rennlogik ist übersetzt', () => {
    expect(rufe).toContain('Raketenstart!');
    expect(rufe.length).toBeGreaterThanOrEqual(26);
    for (const ruf of rufe) expect(ansageText(ruf), ruf).toBe(ruf);
    setzeSprachwahl('en');
    // „Trick!" heißt auf Englisch genauso.
    expect(rufe.filter((ruf) => ansageText(ruf) === ruf)).toEqual(['Trick!']);
    expect(ansageText('Rums!')).toBe('Crash!');
    expect(ansageText('Neu und noch ohne Text!')).toBe('Neu und noch ohne Text!');
  });

  it('Treffer und Fehler bleiben rot, in jeder Sprache', () => {
    setzeSprachwahl('en');
    expect(rufe.filter(ansageSchlecht).sort()).toEqual(
      ['Ausgerutscht!', 'Fallgitter!', 'Fass!', 'Geklaut!', 'Heuwagen!', 'Muh!', 'Qualle!', 'Regen!', 'Rums!', 'Schneeball!', 'Umgerutscht!', 'Weggewirbelt!', 'Zu früh!'].sort(),
    );
  });

  it('Items, Bot-Stärken, Teilgruppen, Strecken und Pokale haben einen Namen', () => {
    const schluessel = [...ITEMS.map((i) => `kart.item.${i}`), ...BOT_WAHLEN.map((b) => `kart.bots.${b}`), ...TEILGRUPPEN.map((g) => `shopneu.kart.gruppe.${g}`)];
    expect(schluessel.filter((k) => !hatText(k))).toEqual([]);
    for (const [kennung, plan] of Object.entries(STRECKEN)) {
      expect(plan.kennung).toBe(kennung);
      expect(streckenName(plan)).toBe(plan.name);
    }
    expect(POKALE.map((p) => cupName(p.name))).toEqual(['Zufallscup', 'Bro-Cup', 'Stern-Cup']);
    setzeSprachwahl('en');
    expect(new Set(ITEMS.map((i) => t(`kart.item.${i}`))).size).toBe(ITEMS.length);
    expect(t('kart.item.moewe')).toBe('Seagull thief');
    expect(Object.values(STRECKEN).filter((p) => streckenName(p) === p.name).map((p) => p.kennung)).toEqual(['goettingen']);
    expect(POKALE.map((p) => cupName(p.name))).toEqual(['Random Cup', 'Bro Cup', 'Star Cup']);
    expect(streckenName({ kennung: 'probe-ring', name: 'Probering' })).toBe('Probering');
  });
});

describe('Allein gegen Bots auf Englisch', () => {
  it('das Menü nennt Pokale, Strecken und was noch gesperrt ist', () => {
    setzeSprachwahl('en');
    render(<Allein onZurueck={ohne} />);
    expect(screen.getByRole('heading', { name: 'Cup or single race' })).toBeInTheDocument();
    expect(screen.getByText('Solo against bots · 0 of 9 stars')).toBeInTheDocument();
    expect(screen.getByText('Castle Ring · Cloud Island · Pirate Bay · Mine')).toBeInTheDocument();
    expect(screen.getByText('Unlock with a star in the Bro Cup')).toBeInTheDocument();
    expect(screen.getAllByLabelText('0 of 3 stars')).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument();
    expect(deutscheReste()).toBeUndefined();
  });

  it('auf Deutsch steht alles wie bisher', () => {
    render(<Allein onZurueck={ohne} />);
    expect(screen.getByText('Allein gegen Bots · Sterne 0 von 9')).toBeInTheDocument();
    expect(screen.getByText('Burghof-Ring · Wolkeninsel · Piratenbucht · Bergwerk')).toBeInTheDocument();
    expect(screen.getByText('Frei mit einem Stern im Bro-Cup')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zurück' })).toBeInTheDocument();
  });

  /** Das eigene Kart ist im Ziel, bevor „Ready!“ das Rennen startet: Das Zielblatt kommt sofort. */
  function insZiel(): void {
    const r = rennen();
    r.fahrer[r.ich]!.kart.ziel = 80.12;
    fireEvent.click(screen.getByRole('button', { name: 'Ready!' }));
  }

  it('Einzelrennen: Wahl davor, Zielblatt danach', () => {
    setzeSprachwahl('en');
    render(<ProbeKart plan={{ strecken: ['burghof'] }} onZurueck={ohne} />);
    expect(screen.getByText('Solo · 3 laps · 3 opponents')).toBeInTheDocument();
    expect(screen.getByText('Castle Ring')).toBeInTheDocument();
    expect(deutscheReste()).toBeUndefined();
    insZiel();
    expect(screen.getByText('Finish!')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'You won!' })).toBeInTheDocument();
    expect(screen.getByText('You')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Race again' })).toBeInTheDocument();
    expect(deutscheReste()).toBeUndefined();
  });

  it('Pokal: Zwischenwertung mit der nächsten Strecke', () => {
    setzeSprachwahl('en');
    render(<ProbeKart plan={{ strecken: ['burghof', 'wolkeninsel'], pokal: POKALE[1]! }} onZurueck={ohne} />);
    expect(screen.getByText('Bro Cup · Race 1 of 2')).toBeInTheDocument();
    insZiel();
    expect(screen.getByText('Bro Cup · After race 1 of 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next: Cloud Island' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Leave cup' })).toBeInTheDocument();
    expect(deutscheReste()).toBeUndefined();
  });

  it('Pokal: Endwertung mit Sternen, Rekord und dem nächsten Pokal', () => {
    setzeSprachwahl('en');
    render(<ProbeKart plan={{ strecken: ['burghof'], pokal: POKALE[1]! }} onZurueck={ohne} />);
    insZiel();
    expect(screen.getByText('Bro Cup · Final standings')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Bro Cup won!' })).toBeInTheDocument();
    expect(screen.getByLabelText('3 of 3 stars')).toBeInTheDocument();
    expect(screen.getByText('New record for this cup.')).toBeInTheDocument();
    expect(screen.getByText('Star Cup unlocked!')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Race cup again' })).toBeInTheDocument();
    expect(deutscheReste()).toBeUndefined();
  });
});

describe('Zeitfahren auf Englisch', () => {
  it('Streckenwahl, Startblatt mit Geist und Zielblatt', () => {
    setzeSprachwahl('en');
    geistMerken('burghof', { ...neueAufnahme(), runden: [30, 60, 90] }, 90, 'Mia');
    const { rerender } = render(<Zeitfahren onZurueck={ohne} />);
    expect(screen.getByText('Time trial · against your ghost')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Choose a track' })).toBeInTheDocument();
    expect(deutscheReste()).toBeUndefined();

    fireEvent.click(screen.getByRole('button', { name: /Castle Ring/ }));
    // Erst der Kameraflug, dann das Startblatt.
    act(() => {
      vi.advanceTimersByTime(9000);
    });
    expect(screen.getByText('Time trial · 3 laps')).toBeInTheDocument();
    expect(screen.getByText('Best time 1:30.00 — your ghost races along.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'With ghost' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'No ghost' })).toBeInTheDocument();
    expect(deutscheReste()).toBeUndefined();

    fireEvent.click(screen.getByRole('button', { name: 'Let’s go' }));
    const r = rennen();
    r.fahrer[r.ich]!.kart.ziel = 80.12;
    r.aufnahme!.runden.push(27, 54, 80.12);
    rerender(<Zeitfahren onZurueck={ohne} />);
    expect(screen.getByText('Finish! · Castle Ring')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'New best time!' })).toBeInTheDocument();
    expect(screen.getByText('Lap 3')).toBeInTheDocument();
    expect(screen.getByText('Total')).toBeInTheDocument();
    expect(screen.getByText('9.88 s faster than your ghost')).toBeInTheDocument();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Race again', 'Other track', 'Back']);
    expect(deutscheReste()).toBeUndefined();
  });
});

describe('Im Rennen auf Englisch', () => {
  function bild(r: Rennen, lenkart: Lenkart): React.JSX.Element {
    return <Rennbild rennen={{ current: r }} lauf={0} laeuft zeigen lenkart={lenkart} />;
  }
  const start = (): Rennen => neuesRennen(baueStrecke(BURGHOF_RING), 'Mia');

  it('Runden, Item, Ansage und Warnungen', () => {
    setzeSprachwahl('en');
    buehne.ansage = 'Rums!';
    const r = start();
    const ich = r.fahrer[r.ich]!;
    Object.assign(ich, { item: 'moewe', itemDreh: 0, vorrat: 1, falschUhr: 2, windschatten: 0.5 });
    const { rerender } = render(bild(r, 'joystick'));
    expect(screen.getByText('Lap')).toBeInTheDocument();
    expect(screen.getByLabelText('Seagull thief')).toBeInTheDocument();
    expect(screen.getByText('Crash!').parentElement).toHaveAttribute('data-art', 'schlecht');
    expect(screen.getByText('Wrong way!')).toBeInTheDocument();
    expect(screen.getByText('Slipstream')).toBeInTheDocument();
    ich.kart.weg = r.strecke.laenge * 1.5;
    rerender(bild(r, 'joystick'));
    expect(screen.getByText('Lap 2')).toBeInTheDocument();
    ich.kart.weg = r.strecke.laenge * 2.5;
    rerender(bild(r, 'joystick'));
    expect(screen.getByText('Final lap!')).toBeInTheDocument();
    expect(deutscheReste()).toBeUndefined();
  });

  it('die Ampel ruft GO!, eine gute Ansage bleibt golden', () => {
    setzeSprachwahl('en');
    buehne.zeit = 0.3;
    buehne.ansage = 'Raketenstart!';
    render(bild(start(), 'joystick'));
    expect(screen.getByText('GO!')).toBeInTheDocument();
    expect(screen.getByText('Rocket start!').parentElement).not.toHaveAttribute('data-art');
  });

  it.each<[Lenkart, string[]]>([
    ['joystick', ['Brake', 'Steer']],
    ['tasten', ['Brake', 'Left', 'Right']],
    ['neigen', ['Brake']],
  ])('Knöpfe am Handy mit Lenkart %s', (lenkart, namen) => {
    setzeSprachwahl('en');
    touch = true;
    render(bild(start(), lenkart));
    for (const name of namen) expect(screen.getByLabelText(name)).toBeInTheDocument();
    if (lenkart === 'neigen') expect(screen.getByText('📱 Tilt your phone to steer')).toBeInTheDocument();
    expect(deutscheReste()).toBeUndefined();
  });

  it('hochkant bittet es ums Drehen', () => {
    setzeSprachwahl('en');
    hochkant = true;
    render(bild(start(), 'joystick'));
    expect(screen.getByText('Turn your phone sideways')).toBeInTheDocument();
    expect(screen.getByText('The kart race is played in landscape.')).toBeInTheDocument();
  });
});

describe('Kartwahl und Steuerung auf Englisch', () => {
  const wahl = (geladen = true): React.JSX.Element => (
    <Wahlphase
      strecke="Castle Ring"
      ober="Online · 3 laps"
      kennung="burghof"
      skin="basis"
      farbe="#3d9a4a"
      geladen={geladen}
      frist={9}
      fahrer={[{ name: 'Mia', farbe: '#ffffff', bereit: true, ich: true }]}
      lenkart="joystick"
      onLenkart={ohne}
      onBereit={ohne}
      onZurueck={ohne}
      bots="gemischt"
      onBots={ohne}
    />
  );

  it('Teile, Werte, Bot-Stärke und Knöpfe', () => {
    setzeSprachwahl('en');
    touch = true;
    wahlMerken({ ...STANDARD_WAHL, kart: 'goldfisch' });
    const { rerender, container } = render(wahl(false));
    expect(screen.getByRole('dialog', { name: 'Choose your kart' })).toBeInTheDocument();
    expect(screen.getByText('Loading track …')).toBeInTheDocument();
    rerender(wahl());
    expect(screen.getByText('Ready! · 9')).toBeInTheDocument();
    expect([...container.querySelectorAll('dt')].map((d) => d.textContent)).toEqual(['Speed', 'Accel.', 'Weight', 'Turns']);
    expect(screen.getByRole('button', { name: 'Tyres: previous part' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Glider: next part' })).toBeInTheDocument();
    expect(screen.getByText('In the shop · standard part used')).toBeInTheDocument();
    expect(screen.getByLabelText('not bought')).toBeInTheDocument();
    expect(screen.getAllByRole('radio').map((k) => k.textContent)).toEqual(['Mixed', 'Easy', 'Medium', 'Hard', 'Joystick', 'Arrows', 'Tilt']);
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument();
    // Der Tipp ist ein Satz im Wörterbuch, die Knopfnamen darin sind fett.
    expect(texte()).toContain('Hold Drift and steer, release = boost');
    expect(screen.getByText('Brake').tagName).toBe('B');
    expect(deutscheReste()).toBeUndefined();
  });

  it('am Rechner die Tasten statt der Handy-Lenkung', () => {
    setzeSprachwahl('en');
    render(wahl());
    expect(screen.getByText('Hold drift and steer, release = boost. Ice cubes give items.')).toBeInTheDocument();
    expect(screen.getByText('Space / Shift')).toBeInTheDocument();
    expect(deutscheReste()).toBeUndefined();
  });

  it('das Startblatt des Zeitfahrens: Handy, Tastatur und Controller', () => {
    setzeSprachwahl('en');
    touch = true;
    const { unmount } = render(<Lenkwahl lenkart="joystick" onWahl={ohne} />);
    expect(screen.getByText('How do you want to steer?')).toBeInTheDocument();
    expect(screen.getAllByRole('button').map((k) => k.textContent)).toEqual(['🕹️ Joystick', '◀ ▶ Arrows', '📱 Tilt']);
    unmount();
    const { rerender } = render(<PcSteuerung familie={null} />);
    expect(screen.getByText('Connect keyboard / controller')).toBeInTheDocument();
    expect(screen.getByText('Your keys')).toBeInTheDocument();
    expect(deutscheReste()).toBeUndefined();
    rerender(<PcSteuerung familie="playstation" />);
    expect(screen.getByText('🎮 PlayStation detected')).toBeInTheDocument();
    expect(screen.getByText('PlayStation controller buttons')).toBeInTheDocument();
    expect(screen.getByLabelText('Controller layout')).toBeInTheDocument();
    expect(deutscheReste()).toBeUndefined();
  });
});
