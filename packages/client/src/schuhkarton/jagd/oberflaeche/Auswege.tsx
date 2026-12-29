/**
 * Zu jedem Ausgang ein kleiner grüner Pfeil: Steht der Ausgang im Bild, hängt sein Schild darüber, sonst klebt es ganz am Rand und zeigt
 * dorthin. Das Alien sieht immer alle drei, es muss ja wissen, was es bewacht; Menschen nur, was sie schon gefunden haben. Solange Schlüssel oder
 * Werkzeug fehlen, sind sie blass. Ein gelbes führt zu einem Werkzeug, das jemand liegen sah.
 *
 * Trägt das Alien jemanden, zeigen sie stattdessen auf die Gläser, und das nächste ist am größten.
 *
 * Genauso, nur größer und rot, für alles, was beim Alien kaputt ist: Es muss hinlaufen und dort reparieren.
 *
 * Ist jemand im Garten, zeigen sie auf die Tore. Bewegt werden sie mit jedem Bild an React vorbei, wie der Wegpunkt. Vorgelesen wird nur
 * der Wegpunkt; mehrere Richtungen auf dem Bildschirm sagen ohne Bild nichts.
 */
import { useEffect, useRef, type MutableRefObject, type ReactNode } from 'react';

import type { SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { Fluchtbild, Glasbild, Pannenbild, Werkzeugbild } from './Bilder';
import { glasort, pannenort, richtung, type Ausweg, type Spielquelle } from './lage';
import { platzAmSchirm, type Platz, type Raender, type Rahmen } from './Wegpunkt';

/** So weit vom Rand (px), so weit von einem anderen Zeichen, und so hoch über dem Boden hängt das Schild (Meter). */
const RAND = 27, ABSTAND = 36, VOM_WEGPUNKT = 48, VOM_GESICHT = 62, HOCH = 2.4;
/** Dasselbe für das Zeichen zu etwas Kaputtem: Es ist größer. */
const PANNE_RAND = 36, PANNE_ABSTAND = 54;
/** Und so viel tiefer beginnt es oben: Mit seiner Spitze läge es sonst auf dem Hinweis, der gerade dazu auffordert. */
const PANNE_OBEN = { hoch: 42, quer: 30 } as const;
type Stelle = { x: number; y: number };

/** `knoepfe`: Dort fangen sie an und reichen bis in die rechte untere Ecke. */
export const auswegRaender = ({ b, h }: Rahmen, rolle: 'mensch' | 'alien'): Raender =>
  ({ links: RAND, rechts: b - RAND, oben: rolle === 'mensch' ? (h > b ? Math.min(196, h * 0.4) : 122) : h > b ? 112 : 74, unten: h - RAND });

/** In solchen Schritten (px) wird am Rand entlang gesucht. */
const SCHRITT = 3;
/**
 * Schiebt ein Zeichen am Rand entlang zur nächsten Stelle, an der es weder auf den Knöpfen noch auf einem anderen liegt. Was über seinem
 * Ausgang schwebt, bleibt dort, außer die Knöpfe verdecken es: Dann steht es links daneben und zeigt hin.
 */
export function ausweichen(p: Platz, { links, rechts, oben, unten }: Raender, knoepfe: Stelle | null, andere: readonly (Stelle & { weg: number })[]): Platz {
  const verdeckt = knoepfe !== null && p.x > knoepfe.x - RAND && p.y > knoepfe.y - RAND;
  if (!p.rand) return verdeckt ? { x: knoepfe.x - RAND, y: p.y, rand: true, dreh: 90 } : p;
  // Der freie Rand als ein Weg: rechts von den Knöpfen hinauf, oben hinüber, links hinunter und unten wieder bis an die Knöpfe.
  // Auf einem flachen Schirm reichen die Knöpfe bis dorthin hinauf, wo er anfängt: Dann beginnt er oben links von ihnen.
  const flach = knoepfe !== null && knoepfe.y - RAND < oben, halt = knoepfe ? knoepfe.x - RAND : rechts;
  const ecken: Stelle[] = [...(flach ? [{ x: halt, y: oben }] : [{ x: rechts, y: knoepfe ? knoepfe.y - RAND : unten }, { x: rechts, y: oben }]), { x: links, y: oben }, { x: links, y: unten }, { x: halt, y: unten }];
  const stuecke = ecken.slice(1).map((e, i) => { const von = ecken[i]!; return { von, bis: e, lang: Math.hypot(e.x - von.x, e.y - von.y) }; });
  const bei = (weg: number): Stelle | null => {
    if (weg < 0) return null;
    for (const { von, bis, lang } of stuecke) { if (weg <= lang) return { x: von.x + ((bis.x - von.x) * weg) / (lang || 1), y: von.y + ((bis.y - von.y) * weg) / (lang || 1) }; weg -= lang; }
    return null;
  };
  let hier = 0, naechste = Infinity, vorher = 0;
  for (const { von, bis, lang } of stuecke) {
    const t = Math.min(1, Math.max(0, ((p.x - von.x) * (bis.x - von.x) + (p.y - von.y) * (bis.y - von.y)) / (lang ** 2 || 1))), weit = Math.hypot(von.x + (bis.x - von.x) * t - p.x, von.y + (bis.y - von.y) * t - p.y);
    if (weit < naechste) { naechste = weit; hier = vorher + t * lang; }
    vorher += lang;
  }
  for (let d = 0; d < vorher; d += SCHRITT) for (const s of d ? [d, -d] : [0]) {
    const o = bei(hier + s);
    if (o && andere.every((a) => Math.hypot(a.x - o.x, a.y - o.y) >= a.weg)) return { ...p, ...o };
  }
  return p;
}

/** Wohin es von einem selbst aus geht. Das Alien schaut immer nach −z. */
function gradZu(quelle: Spielquelle, ort: Stelle & { z: number }): number {
  const s = quelle.sicht()!, ich = s.menschen.find((m) => m.id === s.ich.mensch);
  return ich && s.ich.rolle === 'mensch' ? richtung(ich, ort, quelle.blick().gier) : richtung(s.alien.hand, ort, Math.PI);
}

const KEINE: readonly never[] = [];
/** Wegpunkt und Gesichter (Horchpfeile) sagen mehr als ein Ausgang: Vor ihnen weicht er aus. */
export function Auswege({ quelle, rolle, auswege, pannen = KEINE, glaeser = KEINE, davor = null, wegpunkt, gesichter }: { quelle: Spielquelle; rolle: 'mensch' | 'alien'; auswege: readonly Ausweg[]; pannen?: readonly SpielArt[]; /** Das nächste zuerst. */ glaeser?: readonly number[]; davor?: SpielArt | null; wegpunkt?: MutableRefObject<Stelle | null>; gesichter?: MutableRefObject<readonly Stelle[]> }): ReactNode {
  const halter = useRef<HTMLDivElement>(null), jetzt = useRef({ auswege, pannen, glaeser });
  jetzt.current = { auswege, pannen, glaeser };
  useEffect(() => {
    const el = halter.current!, rahmen: Rahmen = { b: 0, h: 0 };
    let bild = 0, knoepfe: Stelle | null = null, gemessen = 0;
    const miss = (um: number): void => {
      // Knöpfe kommen und gehen; jedes Bild nachzumessen, zwänge den Browser jedes Mal zum Umbruch.
      if (um < gemessen + 300) return;
      gemessen = um;
      rahmen.b = el.clientWidth; rahmen.h = el.clientHeight;
      const a = el.getBoundingClientRect(), k = el.parentElement?.querySelector('.skj-knoepfe')?.getBoundingClientRect(), zoom = a.width / Math.max(1, rahmen.b);
      knoepfe = k && k.width > 0 ? { x: (k.left - a.left) / zoom, y: (k.top - a.top) / zoom } : null;
    };
    const male = (um: number): void => {
      bild = requestAnimationFrame(male);
      if (!quelle.sicht()) return;
      miss(um);
      const raender = auswegRaender(rahmen, rolle), w = wegpunkt?.current;
      const belegt = [...(w ? [{ x: w.x, y: w.y, weg: VOM_WEGPUNKT }] : []), ...(gesichter?.current ?? []).map(({ x, y }) => ({ x, y, weg: VOM_GESICHT }))];
      const mehr = PANNE_RAND - RAND, weiter: Raender = { links: raender.links + mehr, rechts: raender.rechts - mehr, oben: raender.oben + (rahmen.h > rahmen.b ? PANNE_OBEN.hoch : PANNE_OBEN.quer), unten: raender.unten - mehr };
      // Wohin mit dem Gefangenen, kommt zuerst, dann was kaputt ist: Davor rücken die Ausgänge zur Seite.
      const zeichen = [...jetzt.current.glaeser.map((nr) => ({ ort: glasort(nr), r: weiter, weg: PANNE_ABSTAND })), ...jetzt.current.pannen.map((spiel) => ({ ort: pannenort(spiel), r: weiter, weg: PANNE_ABSTAND })), ...jetzt.current.auswege.map(({ ort }) => ({ ort: { ...ort, y: ort.y + HOCH }, r: raender, weg: ABSTAND }))];
      zeichen.forEach(({ ort, r, weg }, i) => {
        const kind = el.children[i] as HTMLElement | undefined;
        if (!kind) return;
        const p = ausweichen(platzAmSchirm(quelle.imBild(ort), gradZu(quelle, ort), rahmen, r, 0), r, knoepfe, belegt);
        belegt.push({ x: p.x, y: p.y, weg });
        kind.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
        kind.style.setProperty('--dreh', `${p.dreh.toFixed(0)}deg`);
      });
    };
    male(performance.now());
    return () => cancelAnimationFrame(bild);
  }, [quelle, rolle, wegpunkt, gesichter]);
  return (
    <div ref={halter} className="skj-auswege" aria-hidden="true">
      {glaeser.map((nr, i) => <span key={`glas${nr}`} data-art="glas" data-nah={i === 0 || undefined}><i /><b><Glasbild /></b></span>)}
      {pannen.map((spiel) => <span key={spiel} data-art="panne" data-davor={spiel === davor || undefined}><i /><b><Pannenbild spiel={spiel} /></b></span>)}
      {auswege.map((a) => (
        <span key={`${a.art}${a.nr}`} data-art={a.art} data-offen={a.offen || undefined} data-zu={a.zu || undefined}><i /><b>{a.werkzeug ? <Werkzeugbild art={a.werkzeug} /> : <Fluchtbild />}</b></span>
      ))}
    </div>
  );
}
