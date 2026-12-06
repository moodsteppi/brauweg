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
 * Gewählt wird einmal beim Laden: `?qualitaet=hoch|mittel|niedrig` (zum
 * Prüfen), sonst nach Gerät. Läuft es trotzdem zu langsam, senkt der
 * Leistungswächter in `Buehne.tsx` erst die Auflösung und schaltet dann das
 * Leuchten ab, ohne dass jemand etwas einstellen muss.
 */

export type Stufe = 'hoch' | 'mittel' | 'niedrig';

export interface Qualitaet {
  stufe: Stufe;
  dpr: number;
  schatten: number;
  bloom: boolean;
  dichte: number;
  sicht: number;
}

const STUFEN: Record<Stufe, Omit<Qualitaet, 'stufe'>> = {
  hoch: { dpr: 1.5, schatten: 2048, bloom: true, dichte: 1, sicht: 520 },
  mittel: { dpr: 1.25, schatten: 1024, bloom: true, dichte: 0.6, sicht: 380 },
  niedrig: { dpr: 1, schatten: 0, bloom: false, dichte: 0.25, sicht: 260 },
};

function geraetStufe(): Stufe {
  if (typeof navigator === 'undefined') return 'hoch';
  const handy = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  if (!handy) return 'hoch';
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
    if (wunsch === 'hoch' || wunsch === 'mittel' || wunsch === 'niedrig') stufe = wunsch;
  }
  return { stufe, ...STUFEN[stufe] };
}

export const QUALITAET: Qualitaet = waehle();
