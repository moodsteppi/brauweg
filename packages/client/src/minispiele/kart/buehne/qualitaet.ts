/**
 * Qualitätsstufen fürs Kartrennen (Grafik-Plan G6, iPhone-Leistung).
 *
 * Seit G5 steht so viel Deko an der Strecke, dass ein Handy sie nicht in voller
 * Pracht zeichnen kann. Drei Stufen regeln, was am meisten kostet:
 * - **dpr:** Pixel je CSS-Pixel. Höchstens 1,5, auch auf dem Retina-iPhone (3):
 *   Dreimal so viele Pixel sieht man bei der Bewegung nicht, man spürt sie nur.
 * - **schatten:** Größe der Schattenkarte, 0 = keine Schatten.
 * - **bloom:** das Leuchten (Nachbearbeitung, halbe Auflösung).
 * - **dichte:** Anteil der fernen Füllung (Wälder an den Hängen, zweite Baumreihe).
 * - **sicht:** Bis zu dieser Entfernung werden Deko-Kacheln gezeichnet; der Dunst
 *   endet bei 520, was dahinter steht, sieht man ohnehin kaum.
 *
 * - **hd / nahBis / alleSchatten:** nur die PC-Stufe „ultra“ (Robin, 06.12.2026:
 *   „am PC geht mehr“). Sie lädt die HD-Fassungen der Tripo-Modelle
 *   (`<name>_hd.glb`, ~19k Dreiecke, 2048er-Texturen, siehe `hd.ts`), zeigt die
 *   leichten Fernfassungen erst ab `nahBis` und lässt fast alles Schatten werfen.
 *   Das Handy bleibt bei den gekürzten Fassungen (5–8k, 1024 px).
 *
 * Gewählt wird einmal beim Laden: `?qualitaet=ultra|hoch|mittel|niedrig` (zum
 * Prüfen), sonst nach Gerät. Läuft es trotzdem zu langsam, senkt der
 * Leistungswächter in `Buehne.tsx` erst die Auflösung und schaltet dann das
 * Leuchten ab, ohne dass jemand etwas einstellen muss.
 */

import { inApp } from '../../../laufzeit';

export type Stufe = 'ultra' | 'hoch' | 'mittel' | 'niedrig';

export interface Qualitaet {
  stufe: Stufe;
  dpr: number;
  schatten: number;
  bloom: boolean;
  dichte: number;
  sicht: number;
  hd: boolean;
  nahBis: number;
  alleSchatten: boolean;
}

const STUFEN: Record<Stufe, Omit<Qualitaet, 'stufe'>> = {
  // dpr 2: Am PC-Bildschirm sieht man die volle Auflösung, anders als beim Handy in der Bewegung.
  ultra: { dpr: 2, schatten: 4096, bloom: true, dichte: 1, sicht: 520, hd: true, nahBis: 300, alleSchatten: true },
  hoch: { dpr: 1.5, schatten: 2048, bloom: true, dichte: 1, sicht: 520, hd: false, nahBis: 140, alleSchatten: false },
  mittel: { dpr: 1.25, schatten: 1024, bloom: true, dichte: 0.6, sicht: 380, hd: false, nahBis: 140, alleSchatten: false },
  niedrig: { dpr: 1, schatten: 0, bloom: false, dichte: 0.25, sicht: 260, hd: false, nahBis: 140, alleSchatten: false },
};

function geraetStufe(): Stufe {
  if (typeof navigator === 'undefined') return 'hoch';
  const handy = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  // Kein Handy = PC (auch der Fernseher-Rechner bei BroRemote): volle Pracht, der Leistungswächter fängt schwache Grafik ab.
  if (!handy) return 'ultra';
  // deviceMemory gibt es nur in Chrome; auf dem iPhone fehlt es, dann zählen die Kerne.
  const speicher = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const kerne = navigator.hardwareConcurrency ?? 4;
  if ((speicher !== undefined && speicher < 4) || kerne < 4) return 'niedrig';
  return 'mittel';
}

function waehle(): Qualitaet {
  let stufe = geraetStufe();
  if (typeof location !== 'undefined') {
    const wunsch = new URLSearchParams(location.search).get('qualitaet');
    if (wunsch === 'ultra' || wunsch === 'hoch' || wunsch === 'mittel' || wunsch === 'niedrig') stufe = wunsch;
  }
  // In der App nie ultra: Die HD-Modelle (`*_hd.glb`) fehlen im App-Bündel (web-uebernehmen.mjs,
  // web-einbauen.sh), sonst fehlten die Modelle ganz. Das Bündel lag schon ohne sie bei 192 MB,
  // Play nimmt fürs Basismodul höchstens 200 MB.
  if (inApp && stufe === 'ultra') stufe = 'hoch';
  return { stufe, ...STUFEN[stufe] };
}

export const QUALITAET: Qualitaet = waehle();
