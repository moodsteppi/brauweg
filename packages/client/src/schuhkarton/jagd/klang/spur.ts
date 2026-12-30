/**
 * Lädt die Tonspur mit den echten Aufnahmen. Sie ist eine Zugabe: Das Spiel wartet nie darauf, und solange sie fehlt (langsames Netz,
 * offline, kaputte Datei, alter Browser), klingt alles so, wie es rezepte.ts rechnet. Deshalb wirft hier nichts, und niemand erfährt davon.
 *
 *     const spur = leiheSpur();   // beginnt zu laden, falls die Töne an sind
 *     spur.da();                  // die Spur oder null; darf bei jedem Klang gefragt werden
 *     spur.zurueck();             // der letzte gibt den Speicher frei: entpackt sind es rund 14 MB
 */
import { holeEinstellungen } from '../../../klang';
import type { Spur } from '../../klang/pult';
import { TONSPUR } from './aufnahmen';

export interface Leihe { da(): Spur | null; zurueck(): void }

/** So liegt sie in der Datei. In dieser Rate entpackt, kostet sie am wenigsten Speicher; umrechnen muss der Browser beim Abspielen ohnehin. */
const RATE = 32000;
/** So lange (ms) nach einem Fehlschlag bleibt es ruhig. */
const PAUSE = 30_000;
/** So viel Stille (s) stellt ein Decoder höchstens voran. Mehr heißt: Das ist nicht unsere Datei. */
const VERSATZ = 0.15;

let spur: Spur | null = null, laedt = false, wieder = 0, halter = 0;

export function leiheSpur(): Leihe {
  let meine = true;
  halter += 1;
  lade();
  return {
    // Wer die Töne erst mitten in der Runde aufdreht, soll sie auch noch bekommen.
    da: () => { if (!spur) lade(); return spur; },
    zurueck: () => {
      if (!meine) return;
      meine = false;
      halter -= 1;
      if (halter === 0) spur = null;
    },
  };
}

function lade(): void {
  if (spur || laedt || Date.now() < wieder || holeEinstellungen().sounds === 0) return;
  laedt = true;
  void hole().catch(() => null).then((s) => {
    laedt = false;
    if (!s) wieder = Date.now() + PAUSE;
    else if (halter > 0) spur = s;
  });
}

async function hole(): Promise<Spur | null> {
  const Bau = globalThis.OfflineAudioContext ?? (globalThis as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (!Bau) return null;
  const antwort = await fetch(TONSPUR.pfad);
  if (!antwort.ok) return null;
  const roh = await antwort.arrayBuffer();
  const k = new Bau(1, 1, RATE);
  // Alte Safaris kennen nur die Rückrufe, neue liefern ein Versprechen.
  const puffer = await new Promise<AudioBuffer>((gut, schlecht) => { void k.decodeAudioData(roh, gut, schlecht)?.catch(schlecht); });
  const versatz = versatzVon(puffer.getChannelData(0), puffer.sampleRate);
  return versatz === null || puffer.duration < TONSPUR.dauer + versatz - 0.05 ? null : { puffer, versatz };
}

/** Wo der Knacks am Anfang sitzt, sagt, wie viel Stille der Decoder vorangestellt hat. `null`: Da ist keiner. */
export function versatzVon(werte: Float32Array, rate: number): number | null {
  const n = Math.min(werte.length, Math.round((TONSPUR.marke + VERSATZ + 0.02) * rate));
  let hoechst = 0;
  for (let i = 0; i < n; i += 1) hoechst = Math.max(hoechst, Math.abs(werte[i]!));
  if (hoechst < 0.3) return null;
  let i = 0;
  while (Math.abs(werte[i]!) < hoechst / 2) i += 1;
  const versatz = i / rate - TONSPUR.marke;
  return Math.abs(versatz) > VERSATZ ? null : versatz;
}
