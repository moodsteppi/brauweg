import { useEffect, useRef, useState } from 'react';

import { kulissenTeile } from './kulisse-teile';
import { type Emote, type Figur, FIGUREN } from './lobby';

/**
 * Die Kulisse der Startseite: Zu manchen Spielen gehört eine eigene Welt —
 * Bühne, Kistenplätze, Aufgaben, Spielen und Spielmodus im Look des Spiels.
 * Ausgelöst wird sie allein vom gewählten Spiel.
 *
 * Die Leiste oben (Profil, Pokale, Münzen, Edelsteine) und die Reiter unten
 * gehören ausdrücklich NICHT dazu: Sie sehen bei jedem Spiel gleich aus. Darum
 * hängt alles an `.sg[data-kulisse]` (kulisse.css) und nichts an `.hb`.
 *
 * Ein neues Spiel braucht vier Dinge: einen Eintrag in `KULISSEN`, die Bilder
 * `buehne-hoch.webp` und `buehne-quer.webp` unter `public/start/gruppe/kulisse/<spiel>/`,
 * seine Zeichen in `ZEICHEN` und einen Abschnitt in kulisse.css
 * (docs/ASSETS-START-KULISSEN.md).
 */
export type Kulisse = 'golf' | 'schuhkarton';

export const KULISSEN: readonly Kulisse[] = ['golf', 'schuhkarton'];

export function kulisseFuer(spiel: string): Kulisse | null {
  return KULISSEN.find((k) => k === spiel) ?? null;
}

/**
 * `hoch`: Die Bühne ist so breit wie die Seite (Handy, auch als Handyspalte am
 * PC). `quer`: Daneben ist Platz (Tablet und Handy quer, breiter Hub) — dort
 * steht das breite Bild, in dessen Mitte dieselbe Szene im selben Maßstab liegt.
 */
export type Form = 'hoch' | 'quer';

const WURZEL = '/start/gruppe/kulisse';

export function kulissenBild(kulisse: Kulisse, form: Form): string {
  return `${WURZEL}/${kulisse}/buehne-${form}.webp`;
}

/** Die kleinen Bilder der Seite, die in einer Kulisse anders aussehen; `null` = bleibt, wie es ist. */
export type Zeichen = 'aufgaben' | 'freunde' | 'plus' | 'ring';

const ZEICHEN: Readonly<Record<Kulisse, Readonly<Partial<Record<Zeichen, string>>>>> = {
  golf: { plus: 'plus.svg', ring: 'ring.svg' },
  schuhkarton: { aufgaben: 'aufgaben.svg', freunde: 'freunde.webp', plus: 'plus.svg', ring: 'ring.svg' },
};

export function zeichen(kulisse: Kulisse | null, was: Zeichen, sonst: string): string {
  const datei = kulisse && ZEICHEN[kulisse][was];
  return datei ? `${WURZEL}/${kulisse}/${datei}` : sonst;
}

/**
 * Das runde Bild im „Spielen“-Knopf. Beim Golf die gewählte Bahn: Das Titelbild
 * des Spiels ist ein Gemälde mit eigenem Hintergrund und verschwimmt im Ball.
 * `null` = das gewohnte Bild des Spiels.
 */
const GOLF_KURSE: readonly string[] = ['burghof', 'eisberg', 'piratenbucht', 'vulkangipfel', 'wolkeninseln'];

export function kulissenMedaillon(kulisse: Kulisse | null, art?: string): string | null {
  if (kulisse === 'golf') return `/golf/neu/kurs-${art && GOLF_KURSE.includes(art) ? art : 'burghof'}.webp`;
  if (kulisse === 'schuhkarton') return `${WURZEL}/schuhkarton/medaillon.webp`;
  return null;
}

/**
 * Das Figurenblatt im Look der Kulisse (eine Zeile, eine Bewegung) — oder
 * `null`, dann steht die gewohnte Figur da. Der Schuhkarton hat eigene, weil
 * seine Welt aus flachen Farben mit Tuschekanten besteht; der gemalte Golfplatz
 * verträgt die gewohnten.
 */
export function kulissenFigur(kulisse: Kulisse | null, figur: Figur, emote: Emote): string | null {
  return kulisse === 'schuhkarton' && FIGUREN.includes(figur) ? `${WURZEL}/schuhkarton/figuren/${figur}/${emote}.webp` : null;
}

// ---------------------------------------------------------------------------
// Laden
// ---------------------------------------------------------------------------

export type Ladestand = 'laedt' | 'da' | 'fehlt';

/** Was schon einmal geladen wurde — ein zweites Mal blitzt nichts. */
const stand = new Map<string, Ladestand>();

function lade(url: string, fertig: () => void): void {
  const bild = new Image();
  bild.onload = () => {
    stand.set(url, 'da');
    fertig();
  };
  // Nicht gemerkt: Wer gerade kein Netz hatte, soll das Bild beim nächsten Anlass trotzdem bekommen.
  bild.onerror = () => fertig();
  bild.src = url;
}

/** Lädt ein Bild und sagt, wie es darum steht. `null` lädt nichts. */
export function useBildstand(url: string | null): Ladestand {
  const [gescheitert, setGescheitert] = useState<string | null>(null);
  const [, setNeu] = useState(0);
  useEffect(() => {
    if (!url || stand.get(url) === 'da') return;
    let aktiv = true;
    lade(url, () => {
      if (!aktiv) return;
      if (stand.get(url) === 'da') setNeu((n) => n + 1);
      else setGescheitert(url);
    });
    return () => {
      aktiv = false;
    };
  }, [url]);
  if (!url) return 'laedt';
  if (stand.get(url) === 'da') return 'da';
  return gescheitert === url ? 'fehlt' : 'laedt';
}

/** Ob alle diese Bilder geladen sind. Eins, das fehlt, hält nichts auf. */
function useAlleGeladen(urls: readonly string[]): boolean {
  const [fertig, setFertig] = useState<readonly string[] | null>(null);
  const da = urls.every((u) => stand.get(u) === 'da');
  useEffect(() => {
    if (da) return;
    let aktiv = true, offen = 0;
    const eins = (): void => { if (--offen === 0 && aktiv) setFertig(urls); };
    for (const u of urls) if (stand.get(u) !== 'da') { offen++; lade(u, eins); }
    return () => {
      aktiv = false;
    };
  }, [urls, da]);
  return da || fertig === urls;
}

const KEINE: readonly string[] = [];
const bilder = (k: Kulisse): readonly string[] => kulissenTeile(k).map((x) => x.bild);
const BEWEGT: Readonly<Record<Kulisse, readonly string[]>> = { golf: bilder('golf'), schuhkarton: bilder('schuhkarton') };

/**
 * Die Kulisse, die JETZT zu sehen ist: erst wenn ihr großes Bild, ihre
 * beweglichen Teile (ohne sie stünde die Mühle ohne Flügel da) und die eigene
 * Figur geladen sind. Bis dahin steht, was vorher dastand — sonst sähe man beim
 * Wechseln Knöpfe aus Papier vor der Taverne. Gibt es für das gewählte Spiel
 * keine Kulisse, ist sie sofort weg.
 */
export function useKulisse(spiel: string, form: Form | null, figur: Figur): Kulisse | null {
  const ziel = kulisseFuer(spiel);
  const bild = useBildstand(ziel && form && kulissenBild(ziel, form));
  const eigene = kulissenFigur(form && ziel, figur, 'stand');
  const koerper = useBildstand(eigene);
  const teile = useAlleGeladen(ziel && form ? BEWEGT[ziel] : KEINE);
  const zuletzt = useRef<Kulisse | null>(null);
  // Ein fehlendes Figurenblatt hält nichts auf (dann steht die gewohnte Figur da), ein fehlendes Bühnenbild schon.
  const bereit = bild === 'da' && teile && (!eigene || koerper !== 'laedt');
  if (!ziel) zuletzt.current = null;
  // Beim Drehen des Geräts fehlt kurz das andere Bild: Die Kulisse bleibt stehen, das Bild darunter kommt nach.
  else if (bereit) zuletzt.current = ziel;
  return zuletzt.current;
}

/**
 * Ob neben der Bühne Platz ist: gemessen, weil Tablet, Handy quer, breiter Hub
 * und Handyspalte am PC vier verschiedene Regelwerke haben. Vor dem ersten
 * Messen `null`, sonst lüde der PC erst das falsche der beiden großen Bilder.
 * Ohne Regal (`da`) gibt es keine Bühne, auf der eine Kulisse stünde.
 */
export function useForm(buehne: React.RefObject<HTMLElement | null>, da: boolean): Form | null {
  const [form, setForm] = useState<Form | null>(null);
  useEffect(() => {
    const el = buehne.current;
    if (!da || !el) return;
    const seite = el.closest<HTMLElement>('.hb-inhalt');
    if (!seite || typeof ResizeObserver === 'undefined') {
      setForm('hoch');
      return;
    }
    const miss = (): void => {
      // 8 px Spiel für Rollbalken und gerundete Breiten.
      if (el.clientWidth > 0) setForm(seite.clientWidth > el.clientWidth + 8 ? 'quer' : 'hoch');
    };
    miss();
    const beobachter = new ResizeObserver(miss);
    beobachter.observe(el);
    beobachter.observe(seite);
    return () => beobachter.disconnect();
  }, [buehne, da]);
  return form;
}
