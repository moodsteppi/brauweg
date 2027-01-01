/**
 * Hält Sätze und Felder von den Menschen im Bild fern: Der Hinweis rückt ein Stück hinunter, ein Gesicht am Rand zur Seite, und was fest an seiner Ecke sitzt,
 * wird durchscheinend, solange jemand dahinter ist. Drücken lässt sich alles weiterhin. Die Zeichen, die an einem Ort im Haus hängen, machen das selbst
 * (Auswege.tsx, Wegpunkt.tsx).
 *
 * Er sucht sich seine Felder im fertigen Bild, statt dass jedes davon wüsste: Sie kommen und gehen, und keines soll dafür neu zeichnen. Verschoben wird über
 * `--weg-x` und `--weg-y`, das jeweilige `translate` in jagd.css rechnet sie dazu.
 */
import { useEffect, useRef, type ReactNode } from 'react';

import type { Spielquelle } from './lage';
import { DAHEIM, inPunkten, machePlatz, Platzmacher, verschoben, type Kasten, type Weg } from './platzmachen';

/** Was weicht, wohin und wie weit (px). Ohne Weg wird es nur blass, und dann genügt weniger Abstand bis zum Zurückkommen: Es springt ja nicht. */
const FELDER: readonly { wahl: string; wege: readonly Weg[]; hoechstens: number; weit?: number }[] = [
  { wahl: '.skj-hinweis, .skj-horcht p', wege: ['runter', 'hoch'], hoechstens: 260 },
  { wahl: '.skj-versteckt, .skj-klickrat', wege: ['hoch', 'runter'], hoechstens: 140 },
  { wahl: '.skj-echo', wege: ['hoch', 'runter', 'links', 'rechts'], hoechstens: 110 },
  // Der Knopf, an dem man gerade zappelt oder im Takt zieht (`skj-tun`), bleibt fest: Da zählt jeder Schlag.
  { wahl: '.skj-laerm b, .skj-taschen, .skj-andere, .skj-stand, .skj-karte:not([data-gross]), .skj-knoepfe button:not(.skj-tun)', wege: [], hoechstens: 0, weit: 10 },
];
/** Darauf rückt nichts: Dort wird gedrückt, oder es steht schon etwas da. */
const BESETZT = '.skj-knoepfe, .skj-stand, .skj-karte, .skj-taschen, .skj-andere, .skj-raus, .skj-auswege b, .skj-wegpunkt > span';
/** So oft (ms) wird nachgemessen, wo alles liegt. In jedem Bild zwänge das den Browser jedes Mal zum Umbruch. */
const MESSEN = 200, RAND = 8;

interface Feld { el: HTMLElement; art: (typeof FELDER)[number]; /** Wo es läge, wenn niemand da wäre. */ daheim: Kasten; /** So viel größer erscheint es, als es in seinem Halter ist (großer Bildschirm). */ zoom: number }

export function Freihalter({ quelle }: { quelle: Spielquelle }): ReactNode {
  const hier = useRef<HTMLElement>(null);
  useEffect(() => {
    const anzeige = hier.current!.parentElement!, macher = new WeakMap<HTMLElement, Platzmacher>();
    let bild = 0, gemessen = -Infinity, zuletzt = performance.now(), b = 0, h = 0, felder: Feld[] = [], besetzt: Kasten[] = [];
    const miss = (): void => {
      const a = anzeige.getBoundingClientRect(), kasten = (el: Element): Kasten => { const r = el.getBoundingClientRect(); return { x0: r.left - a.left, x1: r.right - a.left, y0: r.top - a.top, y1: r.bottom - a.top }; };
      b = a.width; h = a.height;
      felder = FELDER.flatMap((art) => [...anzeige.querySelectorAll<HTMLElement>(art.wahl)].map((el): Feld => { const m = macher.get(el), k = kasten(el); return { el, art, daheim: m ? verschoben(k, -m.x, -m.y) : k, zoom: (k.x1 - k.x0) / (el.offsetWidth || 1) || 1 }; }));
      besetzt = [...anzeige.querySelectorAll(BESETZT)].map(kasten).filter((k) => k.x1 > k.x0);
    };
    const halte = (um: number): void => {
      bild = requestAnimationFrame(halte);
      const leute = quelle.leute?.() ?? [], dt = Math.min(0.1, Math.max(0, (um - zuletzt) / 1000));
      zuletzt = um;
      if (um >= gemessen + MESSEN) { gemessen = um; miss(); }
      const px = inPunkten(leute, b, h), da = [...besetzt];
      for (const { el, art, daheim, zoom } of felder) {
        let m = macher.get(el);
        // Von den meisten weiß man: Da war nie jemand.
        if (!m && !px.length) continue;
        if (!m) macher.set(el, (m = new Platzmacher()));
        const passt = (k: Kasten): boolean => k.x0 >= RAND && k.x1 <= b - RAND && k.y0 >= RAND && k.y1 <= h - RAND && !da.some((e) => k.x0 < e.x1 && k.x1 > e.x0 && k.y0 < e.y1 && k.y1 > e.y0);
        m.stelle(machePlatz(daheim, px, m.versatz, { ...art, erlaubt: passt }), dt);
        if (art.wege.length) {
          if (m.versatz !== DAHEIM) da.push(verschoben(daheim, m.versatz.dx, m.versatz.dy));
          for (const [name, wert] of [['--weg-x', m.x], ['--weg-y', m.y]] as const) { const px = `${(wert / zoom).toFixed(1)}px`; if (el.style.getPropertyValue(name) !== px) el.style.setProperty(name, px); }
        }
        if (el.hasAttribute('data-blass') !== m.versatz.blass) el.toggleAttribute('data-blass', m.versatz.blass);
      }
    };
    bild = requestAnimationFrame(halte);
    return () => cancelAnimationFrame(bild);
  }, [quelle]);
  return <i ref={hier} hidden />;
}
