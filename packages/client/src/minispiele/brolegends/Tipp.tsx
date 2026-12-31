/**
 * BroLegends: Hinweise beim Draufzeigen (Tom, 19.12.2026: „Und alles soll hoverbar sein") und die Marken der
 * Wirkarten.
 *
 * Ein Element bekommt seinen Hinweis über Attribute (`{...tipp('Titel', 'Satz')}`), und **eine** `Tippschicht` je
 * Blatt zeigt ihn: am Rechner beim Draufzeigen, am Handy beim Antippen (noch einmal tippen oder daneben tippen
 * schließt). Der Kasten wird nach dem Messen ins Fenster geschoben — er läuft nie über den Rand, auch nicht bei
 * 390 Pixeln Breite. Der native `title` reicht dafür nicht: Er kommt am Handy gar nicht und am Rechner erst nach
 * einer Sekunde.
 */

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { WIRKARTEN, WIRKART_REIHE, type Wirkart, wirkartZeichen } from './kern/wirkarten';
import { Zeichen } from './Zeichen';
import stil from './tipp.module.css';

/**
 * Die Attribute für ein Element mit Hinweis: Titel, Satz (Zeilenumbrüche bleiben), Farbe und Wirkarten.
 * Als `HTMLAttributes` getypt, damit es sich auf jedes Element streuen lässt (`{...tipp('Titel', 'Satz')}`).
 */
export function tipp(titel: string, text = '', mehr: { farbe?: string | undefined; arten?: readonly Wirkart[] | undefined } = {}): React.HTMLAttributes<HTMLElement> {
  const a: Record<string, string> = { 'data-tipp-titel': titel };
  if (text) a['data-tipp'] = text;
  if (mehr.farbe) a['data-tipp-farbe'] = mehr.farbe;
  if (mehr.arten && mehr.arten.length > 0) a['data-tipp-arten'] = mehr.arten.join(',');
  return a as React.HTMLAttributes<HTMLElement>;
}

/** Eine Wirkart als Marke: ihr Zeichen in ihrer Farbe, mit `wort` auch ihr Wort. Der Hinweis erklärt sie. */
export function Wirkmarke({ art, wort }: { art: Wirkart; wort?: boolean }): React.JSX.Element {
  const info = WIRKARTEN[art];
  return (
    <em className={stil.marke} data-wort={wort ? '' : undefined} style={{ '--farbe': info.farbe } as React.CSSProperties} aria-label={info.wort} {...tipp(info.wort, info.text, { farbe: info.farbe })}>
      <Zeichen name={wirkartZeichen(art)} />
      {wort && <span>{info.wort}</span>}
    </em>
  );
}

/** Die Marken einer Fähigkeit oder eines Gegenstands. Nichts, wenn es (noch) keine Wirkart gibt. */
export function Wirkmarken({ arten, wort, className }: { arten: readonly Wirkart[]; wort?: boolean; className?: string }): React.JSX.Element | null {
  if (arten.length === 0) return null;
  return (
    <span className={`${stil.marken} ${className ?? ''}`}>
      {arten.map((a) => (
        <Wirkmarke key={a} art={a} {...(wort ? { wort } : {})} />
      ))}
    </span>
  );
}

/** Ein Wert als Marke: Zeichen und Zahl. Das Wort steht im Hinweis, nicht auf der Karte. */
export function Wertmarke({ zeichen, wert, name, text, farbe }: { zeichen: string; wert: string; name: string; text?: string; farbe?: string }): React.JSX.Element {
  return (
    <span className={stil.wert} style={{ '--farbe': farbe ?? '#ffe9a8' } as React.CSSProperties} {...tipp(`${name}: ${wert}`, text ?? '', { farbe })}>
      <Zeichen name={zeichen} />
      <b>{wert}</b>
    </span>
  );
}

interface Stand {
  quelle: HTMLElement;
  titel: string;
  text: string;
  farbe: string;
  arten: Wirkart[];
  /** Angetippt: bleibt, bis man es schließt. */
  fest: boolean;
}

const RAND = 8;
const ABSTAND = 8;

function lies(wurzel: HTMLElement, ziel: EventTarget | null, fest: boolean): Stand | null {
  const quelle = ziel instanceof Element ? ziel.closest<HTMLElement>('[data-tipp-titel]') : null;
  if (!quelle || !wurzel.contains(quelle)) return null;
  const bekannt = new Set<string>(WIRKART_REIHE);
  return {
    quelle,
    titel: quelle.dataset.tippTitel ?? '',
    text: quelle.dataset.tipp ?? '',
    farbe: quelle.dataset.tippFarbe ?? '',
    arten: (quelle.dataset.tippArten ?? '').split(',').filter((a): a is Wirkart => bekannt.has(a)),
    fest,
  };
}

/**
 * Die Schicht, die den Hinweis zeigt. `wurzel` ist das Blatt, in dem die Elemente mit `tipp(...)` liegen; die
 * Schicht selbst liegt fest über allem (`position: fixed`) und fängt keine Zeiger.
 */
export function Tippschicht({ wurzel }: { wurzel: React.RefObject<HTMLElement | null> }): React.JSX.Element | null {
  const [stand, setStand] = useState<Stand | null>(null);
  const kasten = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = wurzel.current;
    if (!el) return;
    const ueber = (e: PointerEvent): void => {
      if (e.pointerType !== 'mouse') return;
      const neu = lies(el, e.target, false);
      setStand((alt) => (neu ? (alt?.quelle === neu.quelle ? alt : neu) : alt?.fest ? alt : null));
    };
    const weg = (e: PointerEvent): void => {
      if (e.pointerType !== 'mouse') return;
      setStand((alt) => (alt && !lies(el, e.relatedTarget, false) ? null : alt));
    };
    // Antippen (und Klick): zeigt den Hinweis fest; dasselbe noch einmal oder daneben schließt ihn.
    // Ausnahme `data-tipp-maus`: Eine Karte, die beim Antippen schon etwas tut (im Händler: die Einzelansicht
    // füllen), zeigt ihren Hinweis nur beim Draufzeigen.
    const klick = (e: MouseEvent): void => {
      const gelesen = lies(el, e.target, true);
      const neu = gelesen && !gelesen.quelle.closest('[data-tipp-maus]') ? gelesen : null;
      setStand((alt) => (neu ? (alt?.fest && alt.quelle === neu.quelle ? null : neu) : null));
    };
    const zu = (): void => setStand(null);
    el.addEventListener('pointerover', ueber);
    el.addEventListener('pointerout', weg);
    el.addEventListener('click', klick);
    el.addEventListener('scroll', zu, true);
    window.addEventListener('resize', zu);
    return () => {
      el.removeEventListener('pointerover', ueber);
      el.removeEventListener('pointerout', weg);
      el.removeEventListener('click', klick);
      el.removeEventListener('scroll', zu, true);
      window.removeEventListener('resize', zu);
    };
  }, [wurzel]);

  // Nach jedem Zeichnen: messen und ins Fenster schieben. Unter die Quelle, wenn dort Platz ist, sonst darüber.
  useLayoutEffect(() => {
    const k = kasten.current;
    if (!k || !stand) return;
    if (!stand.quelle.isConnected) {
      setStand(null);
      return;
    }
    const q = stand.quelle.getBoundingClientRect();
    const b = k.offsetWidth;
    const h = k.offsetHeight;
    const fb = document.documentElement.clientWidth || window.innerWidth;
    const fh = window.innerHeight;
    const x = Math.max(RAND, Math.min(fb - b - RAND, q.left + q.width / 2 - b / 2));
    const unten = q.bottom + ABSTAND;
    const oben = q.top - ABSTAND - h;
    const y = unten + h <= fh - RAND ? unten : oben >= RAND ? oben : Math.max(RAND, fh - h - RAND);
    // Ein Vorfahr mit Weichzeichner (die Übersicht aus Glas) macht sich zum Bezug für `position: fixed` und rollt
    // den Kasten mit. Darum erst messen, wo der Kasten ohne Verschiebung liegt, und von dort aus schieben.
    k.style.transform = 'translate(0px, 0px)';
    const null0 = k.getBoundingClientRect();
    k.style.transform = `translate(${Math.round(x - null0.left)}px, ${Math.round(y - null0.top)}px)`;
    k.style.visibility = 'visible';
  });

  if (!stand) return null;
  return (
    <div ref={kasten} className={stil.tipp} role="tooltip" style={{ '--farbe': stand.farbe || undefined, visibility: 'hidden' } as React.CSSProperties}>
      <b>{stand.titel}</b>
      {stand.arten.length > 0 && (
        <span className={stil.marken}>
          {stand.arten.map((a) => (
            <em key={a} className={stil.marke} data-wort="" style={{ '--farbe': WIRKARTEN[a].farbe } as React.CSSProperties}>
              <Zeichen name={wirkartZeichen(a)} />
              <span>{WIRKARTEN[a].wort}</span>
            </em>
          ))}
        </span>
      )}
      {stand.text && <p>{stand.text}</p>}
    </div>
  );
}
