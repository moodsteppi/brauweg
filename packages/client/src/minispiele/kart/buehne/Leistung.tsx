/**
 * Leistungswächter (Grafik-Plan G6): Hält das Rennen flüssig, auch wenn die
 * Qualitätsstufe für das Gerät zu hoch geraten ist.
 *
 * Die Stufe wird beim Laden nach Gerät geraten (`qualitaet.ts`). Ein iPhone
 * mit wenig Spielraum (warm, Stromsparen, alte Generation) läuft trotzdem
 * zäh, und Ruckeln stört beim Fahren mehr als ein weicheres Bild. Darum misst
 * der Wächter nach dem Start die Bildrate und senkt in Stufen:
 * erst die Auflösung (bis dpr 1), dann das Leuchten, zuletzt die Schatten. Hoch geht er nicht
 * wieder: Ein Wechsel hin und her fiele mehr auf als ein etwas weicheres Bild.
 */

import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Mesh } from 'three';

import { QUALITAET } from './qualitaet';

/** Gemeinsamer Stand, den die Nachbearbeitung je Bild liest (kein React-Zustand: kein Neuaufbau). */
export const leistung = { bloom: QUALITAET.bloom, dpr: QUALITAET.dpr, schatten: QUALITAET.schatten > 0 };

/** Unter dieser Bildrate wird gesenkt. 40 statt 60: Viele Handys deckeln im Stromsparen bei 30–40. */
const ZIEL_FPS = 40;
/** So lange wird je Stufe gemessen; die ersten Sekunden (Laden, Shader übersetzen) zählen nicht. */
const FENSTER = 2.5;
const ANLAUF = 4;

export function Leistungswaechter(): null {
  const setDpr = useThree((s) => s.setDpr);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const mess = useRef({ seit: 0, bilder: 0, zeit: 0 });
  useFrame((_, dt) => {
    const m = mess.current;
    m.seit += dt;
    if (m.seit < ANLAUF) return;
    m.bilder += 1;
    m.zeit += dt;
    if (m.zeit < FENSTER) return;
    const fps = m.bilder / m.zeit;
    m.bilder = 0;
    m.zeit = 0;
    if (fps >= ZIEL_FPS) return;
    if (leistung.dpr > 1) {
      leistung.dpr = Math.max(1, leistung.dpr - 0.25);
      setDpr(leistung.dpr);
    } else if (leistung.bloom) {
      leistung.bloom = false;
    } else if (leistung.schatten) {
      // Zuletzt die Schatten: Der Schattenpass zeichnet die nahe Stadt ein zweites Mal.
      // Die Stoffe müssen neu übersetzt werden (einmal ein kurzer Ruck), sonst lesen sie weiter die alte Karte.
      leistung.schatten = false;
      gl.shadowMap.enabled = false;
      scene.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) m.needsUpdate = true;
      });
    }
  });
  return null;
}
