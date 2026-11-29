/**
 * Brosiedler-Oberfläche: Symbole für Waren, Gebäude, Stufen und Taler.
 *
 * Die gemalten Symbole kommen nach und nach vom Grafik-Agenten
 * (`public/brosiedler/ui/<ware>.webp`, `public/brosiedler/ui/geb-<id>.webp`).
 * Bis dahin — und falls eines fehlt — steht ein Zeichen in einer
 * Messingfassung: CLAUDE.md, „Kein <img> auf eine Datei, die es noch nicht
 * gibt“ — ein weißer Kasten sieht nach Fehler aus, ein Zeichen nach Absicht.
 * Deshalb wird erst vorgeladen und das Bild nur gezeigt, wenn es wirklich
 * dekodiert hat. Das Ergebnis je Adresse merkt sich die Seite, damit nicht
 * jede Kachel der Bauleiste ihre eigene Anfrage schickt.
 */

import { useEffect, useState } from 'react';

import type { GebaeudeId, Stufe, Ware } from '../kern';
import { gebaeudeName, stufeName, wareName } from './texte';
import stil from './oberflaeche.module.css';

type Ladezustand = 'laedt' | 'da' | 'fehlt';
const bekannt = new Map<string, Ladezustand>();
const warten = new Map<string, Promise<Ladezustand>>();

function lade(quelle: string): Promise<Ladezustand> {
  const schon = bekannt.get(quelle);
  if (schon && schon !== 'laedt') return Promise.resolve(schon);
  let p = warten.get(quelle);
  if (!p) {
    p = new Promise<Ladezustand>((fertig) => {
      if (typeof Image === 'undefined') {
        fertig('fehlt');
        return;
      }
      const bild = new Image();
      // Der Dev-Server antwortet auf fehlende Dateien mit index.html und 200 —
      // erst `decode` merkt, dass das kein Bild ist.
      bild.onload = () => {
        const fertigDekodiert = bild.decode ? bild.decode().then(() => 'da' as const, () => 'fehlt' as const) : Promise.resolve('da' as const);
        void fertigDekodiert.then(fertig);
      };
      bild.onerror = () => fertig('fehlt');
      bild.src = quelle;
    }).then((z) => {
      bekannt.set(quelle, z);
      warten.delete(quelle);
      return z;
    });
    warten.set(quelle, p);
  }
  return p;
}

/** Die erste Quelle aus der Liste, die sich laden lässt — oder null. */
function useErstesBild(quellen: readonly string[]): string | null {
  const schluessel = quellen.join('|');
  const sofort = quellen.find((q) => bekannt.get(q) === 'da') ?? null;
  // Das Ergebnis hängt am Schlüssel, für den es gesucht wurde: Steigt ein Haus auf (neue Quellen),
  // zeigte das alte Ergebnis sonst das alte Symbol, bis die neue Quelle geprüft war.
  const [gefunden, setGefunden] = useState<{ schluessel: string; bild: string | null }>({ schluessel, bild: sofort });
  useEffect(() => {
    let lebt = true;
    void (async () => {
      for (const q of schluessel.split('|')) {
        if ((await lade(q)) === 'da') {
          if (lebt) setGefunden({ schluessel, bild: q });
          return;
        }
      }
      if (lebt) setGefunden({ schluessel, bild: null });
    })();
    return () => {
      lebt = false;
    };
    // Am Schlüssel, nicht am Feld: Ein neues Feld mit denselben Adressen soll nicht neu laden.
  }, [schluessel]);
  return gefunden.schluessel === schluessel ? gefunden.bild : sofort;
}

interface BildchenProps {
  quellen: readonly string[];
  zeichen: string;
  name: string;
  groesse?: number;
  /** Ohne Messingfassung, z. B. in einer Zeile Fließtext. */
  nackt?: boolean;
}

export function Bildchen({ quellen, zeichen, name, groesse = 28, nackt }: BildchenProps): React.JSX.Element {
  const bild = useErstesBild(quellen);
  return (
    <span
      className={nackt ? stil.symbolNackt : stil.symbol}
      style={{ '--bs-symbol': `${groesse}px` } as React.CSSProperties}
      // Ohne Namen ist das Symbol Schmuck in einem beschrifteten Knopf: dann für Vorleser unsichtbar.
      role={name ? 'img' : undefined}
      aria-label={name || undefined}
      aria-hidden={name ? undefined : true}
      title={name || undefined}
    >
      {bild ? <img src={bild} alt="" draggable={false} /> : <span aria-hidden="true">{zeichen}</span>}
    </span>
  );
}

const WARENZEICHEN: Record<Ware, string> = {
  fisch: '🐟',
  obst: '🍎',
  most: '🧃',
  weizen: '🌾',
  mehl: '🥣',
  brot: '🍞',
  wolle: '🧶',
  kleidung: '👕',
  hopfen: '🌿',
  bier: '🍺',
  trauben: '🍇',
  wein: '🍷',
  wachs: '🍯',
  kerzen: '🕯️',
  gold: '🥇',
  schmuck: '💍',
  holz: '🪵',
  bretter: '🪚',
  lehm: '🟤',
  ziegel: '🧱',
  erz: '🪨',
  eisen: '⚙️',
  werkzeug: '🔨',
  sand: '⏳',
  glas: '🪟',
};

const GEBAEUDEZEICHEN: Record<GebaeudeId, string> = {
  huette: '🛖',
  fachwerkhaus: '🏠',
  buergerhaus: '🏘️',
  stadtpalais: '🏰',
  kontor: '⚓',
  lagerhaus: '📦',
  marktplatz: '🏪',
  kapelle: '⛪',
  wirtshaus: '🍻',
  badehaus: '♨️',
  holzfaeller: '🪓',
  fischer: '🎣',
  obstgarten: '🍎',
  schaffarm: '🐑',
  weizenfeld: '🌾',
  hopfengarten: '🌿',
  weinberg: '🍇',
  imkerei: '🐝',
  goldmine: '⛏️',
  erzmine: '⛏️',
  lehmgrube: '🟤',
  sandgrube: '⏳',
  mosterei: '🧃',
  muehle: '🌬️',
  baeckerei: '🥖',
  weberei: '🧵',
  brauerei: '🍺',
  kelterei: '🍷',
  kerzenzieher: '🕯️',
  goldschmied: '💍',
  saegewerk: '🪚',
  ziegelei: '🧱',
  schmelze: '🔥',
  schmiede: '⚒️',
  glashuette: '🪟',
  werft: '⛵',
  wachturm: '🗼',
  foerster: '🌲',
};

/** Hüte als Zeichen der Stufen: Man erkennt die Leute daran schon in der Kopfleiste. */
const STUFENZEICHEN: Record<Stufe, string> = { bauern: '👒', buerger: '🧢', kaufleute: '🎩', adel: '👑' };

/**
 * Gemalte Gebäudebilder der Probe (Weg A). Sie stehen nur als Rückfall in
 * der Liste, solange es die eigenen Symbole nicht gibt — und nur die sechs,
 * die es wirklich gibt, damit keine Anfrage ins Leere geht.
 */
const PROBEBILDER = new Set<GebaeudeId>(['buergerhaus', 'fischer', 'holzfaeller', 'huette', 'kontor', 'muehle']);

export function WarenSymbol({ ware, groesse, nackt }: { ware: Ware; groesse?: number; nackt?: boolean }): React.JSX.Element {
  return <Bildchen quellen={[`/brosiedler/ui/${ware}.webp`]} zeichen={WARENZEICHEN[ware]} name={wareName(ware)} groesse={groesse} nackt={nackt} />;
}

export function GebaeudeSymbol({ art, groesse, nackt }: { art: GebaeudeId; groesse?: number; nackt?: boolean }): React.JSX.Element {
  const quellen = [`/brosiedler/ui/geb-${art}.webp`];
  if (PROBEBILDER.has(art)) quellen.push(`/brosiedler/probe/geb/${art}.webp`);
  return <Bildchen quellen={quellen} zeichen={GEBAEUDEZEICHEN[art]} name={gebaeudeName(art)} groesse={groesse} nackt={nackt} />;
}

/**
 * Die Stufen zeigen ihr Haus (seit 29.11.2026): Eigene Stufenbilder gibt es
 * nicht, und bis dahin standen hier Hut-Emoji neben dem gemalten Set — in der
 * Kopfleiste, auf jedem Spielstand und in der Haustafel. Das Haus der Stufe
 * ist das Nächstpassende und im selben Stil.
 */
const STUFENHAUS: Record<Stufe, GebaeudeId> = { bauern: 'huette', buerger: 'fachwerkhaus', kaufleute: 'buergerhaus', adel: 'stadtpalais' };

export function StufenSymbol({ stufe, groesse = 20 }: { stufe: Stufe; groesse?: number }): React.JSX.Element {
  return <Bildchen quellen={[`/brosiedler/ui/geb-${STUFENHAUS[stufe]}.webp`]} zeichen={STUFENZEICHEN[stufe]} name={stufeName(stufe)} groesse={groesse} nackt />;
}

/**
 * Die Seiten- und Aktionssymbole (seit 29.11.2026): EIN gemaltes Set im Stil
 * der Waren- und Gebäudesymbole, `public/brosiedler/ui/aktion-<name>.webp`.
 * Vorher standen hier Emoji aus vier Familien nebeneinander — der Prüfer
 * nannte genau das den „günstigen Eindruck“. Das Zeichen bleibt nur Rückfall,
 * bis das Bild dekodiert hat.
 */
export type Aktion =
  | 'ziele'
  | 'lager'
  | 'seefahrt'
  | 'inseln'
  | 'schiffe'
  | 'haendler'
  | 'menue'
  | 'wohnen'
  | 'rohstoff'
  | 'werkstatt'
  | 'oeffentlich'
  | 'hafen'
  | 'strasse'
  | 'abriss'
  | 'pause'
  | 'tempo'
  | 'schnell'
  | 'bauen'
  | 'drehen'
  | 'abbrechen'
  | 'aufgabe'
  | 'zeigen'
  | 'fahren'
  | 'angriff';

const AKTIONSZEICHEN: Record<Aktion, string> = {
  ziele: '🏆',
  lager: '📦',
  seefahrt: '☸',
  inseln: '🗺️',
  schiffe: '⛵',
  haendler: '⚖️',
  menue: '⚙',
  wohnen: '🏠',
  rohstoff: '🌾',
  werkstatt: '⚒️',
  oeffentlich: '⛪',
  hafen: '⚓',
  strasse: '🛤️',
  abriss: '⛏️',
  pause: '❚❚',
  tempo: '▶',
  schnell: '⏩',
  bauen: '🔨',
  drehen: '⟳',
  abbrechen: '✕',
  aufgabe: '📜',
  zeigen: '🔭',
  fahren: '🧭',
  angriff: '⚔️',
};

export function AktionSymbol({ name, groesse = 24, titel }: { name: Aktion; groesse?: number; titel?: string }): React.JSX.Element {
  return <Bildchen quellen={[`/brosiedler/ui/aktion-${name}.webp`]} zeichen={AKTIONSZEICHEN[name]} name={titel ?? ''} groesse={groesse} nackt />;
}

/** Die Talermünze: gezeichnet statt Bild, damit sie in jeder Größe scharf bleibt. */
export function Muenze({ groesse = 18 }: { groesse?: number }): React.JSX.Element {
  return <span className={stil.muenze} style={{ '--bs-symbol': `${groesse}px` } as React.CSSProperties} aria-hidden="true" />;
}

export { WARENZEICHEN, GEBAEUDEZEICHEN, STUFENZEICHEN };
