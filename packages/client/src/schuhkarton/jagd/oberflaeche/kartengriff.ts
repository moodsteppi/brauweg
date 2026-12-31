/**
 * Die Karte vor dem Spiel in der Hand: ein Finger oder die Maus schiebt, zwei Finger zoomen um den Punkt dazwischen, ein Doppeltipp geht hinein und wieder hinaus, Mausrad
 * und Trackpad zoomen um den Zeiger, dazu + − 0 und die Pfeile. Was dabei herauskommt, rechnet kartenzoom.ts.
 *
 * Wer schiebt, will nichts antippen: Den Klick danach schluckt dieser Griff. Und solange die Karte offen ist, zoomt und rollt hier nie die Seite.
 */
import { begrenze, DAUER, doppeltipp, ganz, gleite, radfaktor, schwungAus, zurWelt, ziehe, ZOOM, zwischen, type Flaeche, type Kartenblick, type Kasten, type Spurpunkt, type Stelle } from './kartenzoom';

/** So weit (Bildpunkte) darf ein Tipp wackeln. */
const ZIEHT = 8;
/** Zwei Tipps gehören zusammen, wenn sie so kurz nacheinander (Sekunden) und so nah beieinander (Bildpunkte) kommen. */
const DOPPELT = { s: 0.3, px: 36 } as const;
const PFEILE: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export interface Kartengriff {
  /** Näher (über 1) oder weiter weg, um die Mitte. */
  um(mal: number): void;
  /** Rückt ins Bild, was dort nicht zu sehen ist, etwa ein Zeichen, zu dem jemand mit der Tabtaste springt. */
  hole(ort: { x: number; z: number }): void;
  /** Der Kasten hat eine neue Größe. */
  passe(): void;
  entsorgen(): void;
}

/** `sanft`: weniger Bewegung, also kein Schwung und keine Fahrt. */
export function kartengriff(flaeche: HTMLElement, { plan, kasten, sanft, melde }: { plan: Flaeche; kasten: () => Kasten; sanft: boolean; melde: (blick: Kartenblick) => void }): Kartengriff {
  const ab = new AbortController(), { signal } = ab, finger = new Map<number, Stelle>();
  let blick = ganz(plan), bild = 0, spur: Spurpunkt[] = [], start: Stelle | null = null, tipp: Spurpunkt | null = null, schluckt = false;

  const setze = (neu: Kartenblick): void => { if (neu.x === blick.x && neu.z === blick.z && neu.zoom === blick.zoom) return; blick = neu; melde(neu); };
  /** Wohin die Fahrt geht. Zwei Drucke nacheinander zählen zusammen: Der zweite geht vom Ziel des ersten aus. */
  let ziel: Kartenblick | null = null;
  const woHin = (): Kartenblick => ziel ?? blick, halt = (): void => { cancelAnimationFrame(bild); bild = 0; ziel = null; };
  /** Ruft je Bild, bis es `false` heißt. */
  const laufe = (schritt: (dt: number) => boolean): void => {
    halt();
    let vorher = performance.now();
    const weiter = (jetzt: number): void => { const dt = Math.min(0.05, Math.max(0, jetzt - vorher) / 1000); vorher = jetzt; if (schritt(dt)) bild = requestAnimationFrame(weiter); else halt(); };
    bild = requestAnimationFrame(weiter);
  };
  const fahre = (nach: Kartenblick): void => {
    if (sanft) { halt(); setze(nach); return; }
    const von = blick;
    let f = 0;
    laufe((dt) => { f += dt / DAUER; setze(zwischen(von, nach, f)); return f < 1; });
    ziel = nach;
  };
  const mitte = (): Stelle => { const k = kasten(); return { x: k.b / 2, y: k.h / 2 }; };
  const um = (mal: number): void => fahre(ziehe(woHin(), plan, kasten(), mitte(), mitte(), mal));
  const schiebe = (dx: number, dy: number): void => { const m = mitte(); fahre(ziehe(woHin(), plan, kasten(), m, { x: m.x - dx * kasten().b, y: m.y - dy * kasten().h })); };

  const stelle = (e: MouseEvent): Stelle => { const r = flaeche.getBoundingClientRect(); return { x: e.clientX - r.left - flaeche.clientLeft, y: e.clientY - r.top - flaeche.clientTop }; };
  const amKnopf = (e: Event): boolean => (e.target as Element).closest('button') !== null;
  const zwei = (): { mitte: Stelle; weit: number } => { const [a, b] = [...finger.values()] as [Stelle, Stelle]; return { mitte: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, weit: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }; };

  flaeche.addEventListener('pointerdown', (e) => {
    if (finger.size === 0) schluckt = false;
    if (amKnopf(e) || e.button !== 0 || finger.size >= 2) return;
    // Der Finger hält an, was noch rutscht. Auch das ist kein Tipp auf ein Zeichen.
    if (bild) { schluckt = true; halt(); }
    const da = stelle(e);
    finger.set(e.pointerId, da);
    spur = [{ ...da, um: e.timeStamp / 1000 }];
    start = da;
    if (finger.size === 2) { schluckt = true; tipp = null; }
  }, { signal });
  window.addEventListener('pointermove', (e) => {
    const vorher = finger.get(e.pointerId);
    if (!vorher || !start) return;
    const da = stelle(e);
    if (finger.size === 2) {
      const alt = zwei();
      finger.set(e.pointerId, da);
      const neu = zwei();
      setze(ziehe(blick, plan, kasten(), alt.mitte, neu.mitte, neu.weit / alt.weit));
      return;
    }
    if (!schluckt && Math.hypot(da.x - start.x, da.y - start.y) < ZIEHT) return;
    if (flaeche.dataset.zieht === undefined) {
      flaeche.dataset.zieht = '';
      // Erst jetzt: Hielte der Kasten den Zeiger von Anfang an fest, käme auch der Klick eines Tipps bei ihm an und nicht beim Zeichen.
      try { flaeche.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
    }
    schluckt = true;
    finger.set(e.pointerId, da);
    spur = [...spur.slice(-12), { ...da, um: e.timeStamp / 1000 }];
    setze(ziehe(blick, plan, kasten(), vorher, da));
  }, { signal });
  const hoch = (e: PointerEvent): void => {
    if (!finger.delete(e.pointerId)) return;
    if (finger.size > 0) { spur = []; return; }
    delete flaeche.dataset.zieht;
    start = null;
    const um = e.timeStamp / 1000, da = { ...stelle(e), um };
    if (e.type === 'pointercancel') { tipp = null; return; }
    if (schluckt) {
      tipp = null;
      const schwung = sanft ? null : schwungAus(spur, um);
      let s = schwung;
      if (s) laufe((dt) => { const g = gleite(s!, dt), m = mitte(); setze(ziehe(blick, plan, kasten(), m, { x: m.x + g.weg.x, y: m.y + g.weg.y })); s = g.schwung; return s !== null; });
      return;
    }
    if (tipp && um - tipp.um < DOPPELT.s && Math.hypot(da.x - tipp.x, da.y - tipp.y) < DOPPELT.px) {
      // Der zweite Tipp zoomt nur. Was der erste gewählt hat, bleibt gewählt.
      schluckt = true; tipp = null;
      fahre(doppeltipp(blick, plan, kasten(), da));
    } else tipp = da;
  };
  window.addEventListener('pointerup', hoch, { signal });
  window.addEventListener('pointercancel', hoch, { signal });
  // Ein Druck mit Tasten, Controller oder Vorleser kommt mit `detail` 0 und ist immer gemeint.
  flaeche.addEventListener('click', (e) => { if (schluckt && e.detail > 0 && !amKnopf(e)) { e.stopPropagation(); e.preventDefault(); } }, { signal, capture: true });

  flaeche.addEventListener('wheel', (e) => {
    e.preventDefault();
    halt();
    const da = stelle(e);
    setze(ziehe(blick, plan, kasten(), da, da, radfaktor(e)));
  }, { signal, passive: false });
  // Safari kennt `touch-action` nicht überall und meldet das Kneifen noch einmal auf seine Art.
  for (const art of ['gesturestart', 'gesturechange', 'touchmove']) flaeche.addEventListener(art, (e) => { if (e.cancelable) e.preventDefault(); }, { signal, passive: false });

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '+' || e.key === '=') um(ZOOM.knopf);
    else if (e.key === '-') um(1 / ZOOM.knopf);
    else if (e.key === '0') fahre(ganz(plan));
    else {
      // Auf dem ganzen Plan gibt es nichts zu schieben: Dann wandern die Pfeile wie überall von Knopf zu Knopf (eingabe/navigation.ts).
      const pfeil = PFEILE[e.key], z = e.target;
      if (!pfeil || blick.zoom <= 1 || (z instanceof Element && z !== document.body && !flaeche.contains(z))) return;
      schiebe(pfeil[0] * ZOOM.schritt, pfeil[1] * ZOOM.schritt);
    }
    e.preventDefault();
  }, { signal });

  return {
    um,
    hole({ x, z }) {
      const k = kasten(), a = zurWelt(woHin(), plan, k, { x: 0, y: 0 }), b = zurWelt(woHin(), plan, k, { x: k.b, y: k.h });
      if (x < a.x || x > b.x || z < a.z || z > b.z) fahre(begrenze({ ...woHin(), x, z }, plan, k));
    },
    passe() { halt(); setze(begrenze(blick, plan, kasten())); },
    entsorgen() { halt(); ab.abort(); finger.clear(); },
  };
}
