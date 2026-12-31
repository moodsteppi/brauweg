/** Die Suppe kocht über: sechs Runden rühren. Wer hetzt, dem spritzt sie. Der Schaum über dem Rand wird mit jeder Runde kleiner. */
import { useLayoutEffect, useRef, type ReactNode } from 'react';

import { hastJetzt } from '@brauweg/schuhkarton-kern/jagd/spiele/suppe';
import { spielZug } from '@brauweg/schuhkarton-kern/jagd/spiele/index';
import type { SpielSicht, SuppeAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { useGeraet } from '../eingabe/geraet';
import { baueSuppe, BLASEN, GLUT, RAND, SCHAUM, TOPF } from '../werkfeld/suppe';
import { Buehne, Pfeiltasten, Taste, gehalten, klemme, pfeil, useBau, useBilder, useHand, useSeit, useTasten, useWerkstatt, type Ort, type Spielteil } from './Buehne';

/** Näher an der Mitte ist die Richtung des Fingers nur Zittern. */
const MITTE = 14;
/** Abstand zwischen zwei Zügen in Sekunden: rund 18 je Sekunde, die Regel erwartet 10 bis 20. */
const SENDEN = 0.055;
const KREIS = 2 * Math.PI;
/**
 * Pfeile rechts und links rühren: Wer hält, wird immer schneller und muss rechtzeitig loslassen, wie mit dem Finger auch. Runden je Sekunde, und je
 * Sekunde so viel mehr oder weniger. Der Stick rührt selbst, sobald er weit genug draußen ist.
 */
const TASTE = { ab: 0.55, mehr: 0.55, weniger: 1.6, hoechstens: 2.4 } as const, STICK_AB = 0.6;
/** So lange braucht ein Schaumberg, bis er weg ist (Sekunden). */
const VERGEHT = 0.35;

export function Suppe({ aufgabe, punkte, unterwegs, gesperrt, fertig, hoch, vormachen, melde }: Spielteil<Extract<SpielSicht, { art: 'suppe' }>>): ReactNode {
  const { sanft } = useWerkstatt(), teile = useBau(baueSuppe, []), hand = useHand('greift', -34, 0.86), falschUm = useSeit(gesperrt);
  /** Wie viel von jedem Schaumberg noch da ist. */
  const schaum = useRef<number[]>([]);
  /** Dieselbe Rechnung wie auf dem Server, mit der Uhr des Geräts: So merkt man die Hast, bevor die Antwort da ist. */
  const eigene = useRef<SuppeAufgabe>({ art: 'suppe', gedreht: 0, hast: 0, hastUm: 0, winkel: null });
  const finger = useRef<{ winkel: number; weite: number } | null>(null), gesendet = useRef(0), lage = useRef({ winkel: -0.6, weite: 66, schwung: 0, dreht: 0, um: 0 });

  useLayoutEffect(() => { if (gesperrt) { eigene.current.hast = 0; eigene.current.winkel = null; } }, [gesperrt]);
  // Läuft die eigene Rechnung weg (ein Zug ging verloren), gilt die des Servers. Bis 0,6 Runden ist es nur der Weg durch die Leitung.
  useLayoutEffect(() => {
    const e = eigene.current;
    if (aufgabe && unterwegs.length === 0 && Math.abs(Math.abs(e.gedreht) - aufgabe.runden) > 0.6) e.gedreht = (Math.sign(e.gedreht) || 1) * aufgabe.runden;
  }, [aufgabe, unterwegs]);

  /** Mit den Pfeilen: Tempo und Winkel. */
  const dreht = useRef(0), ohneFinger = useRef(false);
  const unten = useTasten((code) => (pfeil(code)?.x ?? 0) !== 0);
  useBilder((t) => {
    const l = lage.current, dt = Math.min(0.05, t - l.um), s = unten.stick, weit = Math.hypot(s.x, s.y), richtung = weit > 0 ? 0 : gehalten(unten).x;
    l.um = t;
    if (richtung && Math.sign(dreht.current) !== -richtung) dreht.current = richtung * Math.min(TASTE.hoechstens, Math.max(TASTE.ab, Math.abs(dreht.current)) + TASTE.mehr * dt);
    else dreht.current = Math.sign(dreht.current) * Math.max(0, Math.abs(dreht.current) - TASTE.weniger * dt);
    if (weit > STICK_AB) { finger.current = { winkel: Math.atan2(s.y, s.x), weite: 74 }; ohneFinger.current = true; } else if (dreht.current) { const w = l.winkel + dreht.current * KREIS * dt; finger.current = { winkel: Math.atan2(Math.sin(w), Math.cos(w)), weite: 70 }; ohneFinger.current = true; } else if (ohneFinger.current) { finger.current = null; ohneFinger.current = false; }
    const f = finger.current;
    let { winkel, weite } = l;
    if (f) { winkel = f.winkel; weite = f.weite; } else if (vormachen) { winkel = ((t * 0.8 * KREIS) % KREIS) - Math.PI; weite = 70; }
    const weg = ((winkel - l.winkel) / KREIS) - Math.round((winkel - l.winkel) / KREIS);
    // Die Suppe dreht sich träge mit und läuft nach.
    l.schwung += ((dt > 0 ? weg / dt : 0) * 0.55 - l.schwung) * (1 - Math.exp(-dt * 5));
    l.dreht += l.schwung * dt * 360;
    l.winkel = winkel; l.weite += (weite - l.weite) * (1 - Math.exp(-dt * 20));

    if (f && aufgabe && !gesperrt && !fertig && t - gesendet.current >= SENDEN) {
      gesendet.current = t;
      const zug = { spiel: 'suppe', winkel: f.winkel } as const;
      const urteil = spielZug(eigene.current, zug, t);
      // Die letzte Runde gilt erst, wenn der Server sie meldet: Läge das Gerät eine Spur vor ihm, nähme die Bühne den Finger zu
      // früh weg, und die fehlenden Grad kämen nie an. Bis dahin geht jeder Zug hinaus, auch wenn die eigene Rechnung fertig ist.
      const runde = Math.floor(Math.abs(eigene.current.gedreht) + 1e-6), letzte = urteil === 'gut' && runde >= aufgabe.anzahl;
      melde(zug, urteil === 'nichts' || letzte ? 'weiter' : urteil, wo(l.winkel, 70), runde);
    }
    const hast = gesperrt ? 1 : Math.max(aufgabe && !f ? aufgabe.hast : 0, hastJetzt(eigene.current, t) / SPIEL.suppe.vorsprung);
    const o = wo(l.winkel, l.weite);
    teile.einlage.setze(TOPF.x, TOPF.y, { dreh: l.dreht });
    // Je hastiger, desto wilder blubbert es, und desto mehr vom Rand glüht.
    teile.blasen.forEach((b, i) => { const [x, y] = BLASEN[i]!, k = (t * (0.7 + hast) + i * 0.37) % 1; if (fertig && !sanft && k > 0.9) b.weg(); else b.setze(TOPF.x + x * (0.9 + hast * 0.28), TOPF.y + y * (0.9 + hast * 0.28), { z: fertig ? -4 : 2, s: sanft ? 0.9 : (0.25 + 0.95 * Math.sin(Math.PI * k)) * (fertig ? 0.6 : 1) }); });
    teile.glut.forEach((g, i) => { if (i < Math.round(klemme(hast) * GLUT)) g.setze(TOPF.x, TOPF.y); else g.weg(); });
    teile.flammen.setze(TOPF.x, TOPF.y, { s: sanft ? 1 : 1 + 0.025 * Math.sin(t * 19), dreh: sanft ? 0 : 3 * Math.sin(t * 7) });
    SCHAUM.forEach((s, i) => { const k = (schaum.current[i] = klemme((schaum.current[i] ?? 1) + (fertig || i < punkte ? -dt : dt) / VERGEHT)); teile.schaum[i]!.setze(s.x, s.y, { z: 16, dreh: s.dreh, s: k * (sanft ? 1 : 1 + 0.05 * Math.sin(t * 4 + i * 1.7) + 0.1 * hast) }); });
    const spritzt = gesperrt ? (t - falschUm) / 0.6 : -1;
    teile.spritzer.forEach((p, i) => { const w = (i / teile.spritzer.length) * KREIS + 0.35, r = RAND * (0.55 + 0.75 * klemme(spritzt)); if (spritzt >= 0 && spritzt < 1) p.setze(TOPF.x + Math.cos(w) * r, TOPF.y + Math.sin(w) * r, { z: 20 + 240 * spritzt * (1 - spritzt), dreh: (w * 180) / Math.PI + 90 }); else p.weg(); });
    teile.loeffel.setze(o.x, o.y);
    hand.setze({ x: o.x + 48, y: o.y + 44 }, vormachen, 1, 44);
  });

  const ruehrt = (o: Ort): void => {
    const x = o.x - TOPF.x, y = o.y - TOPF.y, weit = Math.hypot(x, y);
    if (weit < MITTE) return;
    finger.current = { winkel: Math.atan2(y, x), weite: Math.min(82, Math.max(38, weit)) };
  };

  return (
    <Buehne finger={{ runter: ruehrt, zieht: ruehrt, hoch: () => { finger.current = null; } }}>
      {!hoch && <Ruehrtasten />}
    </Buehne>
  );
}
const Ruehrtasten = (): ReactNode => (useGeraet() === 'pad' ? <Pfeiltasten x={-34} y={326} /> : <><Taste x={34} y={326} an={180} /><Taste x={68} y={326} an={0} /></>);
const wo = (winkel: number, weite: number): Ort => ({ x: TOPF.x + Math.cos(winkel) * weite, y: TOPF.y + Math.sin(winkel) * weite });
