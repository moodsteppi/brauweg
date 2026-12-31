/**
 * Wen das Horchen verraten hat, der aber gerade nicht im Bild ist: am Rand sein Gesicht mit einem Pfeil in seiner Farbe. Nach ein paar
 * Sekunden ist er weg, und er zeigt nur, wo jemand WAR. Liegt die Stelle im Bild, laufen dort Ringe über den Boden, und hier steht nichts.
 *
 * Wer gerade ausbricht, dessen Gesicht geht zwei Sekunden lang mit: am Rand mit Pfeil und der Strecke dorthin, im Bild gleich über ihm. Danach schickt der Server den Ort nicht
 * mehr, und es ist weg. Läuft seine Kreatur frei herum, hört es sonst nur sie: Dann steht hier statt der Echos ihr Gesicht, mit den Metern bis zu ihr.
 */
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';

import type { MenschId, SkinId } from '@brauweg/schuhkarton-kern/jagd/typen';

import { t } from '../../../i18n';
import { SKINFARBE, TIERFARBE } from '../../farben';
import { skinVon } from '../../skin';
import { Gesicht, Pfeilbild, Tiergesicht } from './Bilder';
import type { Spielquelle } from './lage';

/** So lange bleibt ein Pfeil stehen (s). */
export const ECHO_S = 3;

/** So weit bleibt das Gesicht vom Rand weg: Der Pfeil steht außen daran und wäre hochkant sonst abgeschnitten. */
const RAND_PX = 56;
/** So hoch schwebt es über dem, der gerade im Bild ausbricht. */
const UEBER_IHM = 64;

/** `mensch` und `skin` fehlen bei der Kreatur. */
export interface Horchpfeil { mensch: MenschId | null; skin: SkinId | null; grad: number; /** 0 frisch bis 1 vorbei. */ alter: number; /** Er bricht aus, so viele Meter von der Hand. */ weit?: number; /** Er ist im Bild, dort, als Anteil von Breite und Höhe. */ bei?: { x: number; y: number } }

/** Das Alien schaut immer nach −z: rechts im Bild ist +x, unten ist +z. */
export function horchpfeile(quelle: Spielquelle): Horchpfeil[] {
  const s = quelle.sicht(), pfeile: Horchpfeil[] = [];
  if (!s) return pfeile;
  const { hand } = s.alien;
  const imBild = (o: { x: number; z: number }): { x: number; y: number } | null => {
    const p = quelle.imBild({ x: o.x, y: 0, z: o.z });
    return p && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 ? p : null;
  };
  const zeigt = (o: { x: number; z: number }): number | null => {
    return imBild(o) ? null : (Math.round((Math.atan2(o.x - hand.x, hand.z - o.z) * 180) / Math.PI) + 360) % 360;
  };
  for (const m of s.ausbrecher) {
    const bei = imBild(m);
    pfeile.push({ mensch: m.mensch, skin: skinVon(s.sitze, m.mensch), grad: bei ? 180 : zeigt(m)!, alter: 0, weit: Math.round(Math.hypot(m.x - hand.x, m.z - hand.z)), ...(bei && { bei }) });
  }
  const { tier, echos } = quelle.gehoert();
  if (s.nurKreatur) {
    const alter = tier ? (s.zeit - tier.um) / ECHO_S : 1, grad = tier && alter >= 0 && alter < 1 ? zeigt(tier) : null;
    return grad === null ? pfeile : [...pfeile, { mensch: null, skin: null, grad, alter: Math.round(alter * 50) / 50, weit: Math.round(Math.hypot(tier!.x - hand.x, tier!.z - hand.z)) }];
  }
  for (const e of echos) {
    const alter = (s.zeit - e.um) / ECHO_S, grad = zeigt(e);
    if (alter < 0 || alter >= 1 || grad === null || s.ausbrecher.some((m) => m.mensch === e.mensch)) continue;
    const neu = { mensch: e.mensch, skin: skinVon(s.sitze, e.mensch), grad, alter: Math.round(alter * 50) / 50 };
    const schon = pfeile.findIndex((x) => x.mensch === e.mensch);
    if (schon < 0) pfeile.push(neu); else if (pfeile[schon]!.alter > neu.alter) pfeile[schon] = neu;
  }
  return pfeile;
}

/** Wo die Knöpfe anfangen (px): Sie reichen von dort bis in die rechte untere Ecke. */
export interface Flaeche { b: number; h: number; knoepfe: { x: number; y: number } | null }
/** Auf einem Oval um die Mitte, ganz im Bild und nie unter den Knöpfen: Von dort rückt das Gesicht auf dem kürzeren Weg weg. */
export function echoPlatz(grad: number, { b, h, knoepfe }: Flaeche): { x: number; y: number } {
  const w = (grad * Math.PI) / 180, x = Math.max(RAND_PX, Math.min(b - RAND_PX, b * (0.5 + Math.sin(w) * 0.41))), y = h * (0.48 - Math.cos(w) * 0.33);
  if (!knoepfe) return { x, y };
  const links = knoepfe.x - RAND_PX, oben = knoepfe.y - RAND_PX;
  if (x <= links || y <= oben) return { x, y };
  return x - links < y - oben ? { x: links, y } : { x, y: oben };
}
function miss(el: HTMLElement): Flaeche {
  const a = el.getBoundingClientRect(), k = el.parentElement?.querySelector('.skj-knoepfe')?.getBoundingClientRect();
  return { b: a.width, h: a.height, knoepfe: k ? { x: k.left - a.left, y: k.top - a.top } : null };
}

/** `stehen`: Dorthin schreibt es, wo gerade Gesichter sind, damit nichts anderes daraufrutscht. */
export function Horchpfeile({ quelle, stehen }: { quelle: Spielquelle; stehen?: MutableRefObject<readonly { x: number; y: number }[]> }): ReactNode {
  const halter = useRef<HTMLDivElement>(null), [pfeile, setPfeile] = useState<(Horchpfeil & { x: number; y: number })[]>([]);
  useEffect(() => {
    const uhr = setInterval(() => {
      const neu = horchpfeile(quelle), flaeche = neu.length && halter.current ? miss(halter.current) : null;
      const jetzt = flaeche ? neu.map((p) => ({ ...p, ...(p.bei ? { x: p.bei.x * flaeche.b, y: Math.max(RAND_PX, p.bei.y * flaeche.h - UEBER_IHM) } : echoPlatz(p.grad, flaeche)) })) : [];
      if (stehen) stehen.current = jetzt;
      setPfeile((alt) => (jetzt.length || alt.length ? jetzt : alt));
    }, 80);
    return () => { clearInterval(uhr); if (stehen) stehen.current = []; };
  }, [quelle, stehen]);
  return (
    <div ref={halter} className="skj-echos">
      {pfeile.map(({ mensch, skin, grad, alter, weit, bei, x, y }) => (
        <span key={mensch ?? 'tier'} className="skj-echo" data-draussen={(weit !== undefined && skin !== null) || undefined} data-tier={skin === null || undefined} role="img" aria-label={t(skin === null ? 'schuhkarton.jagd.echo.kreatur' : weit === undefined ? 'schuhkarton.jagd.echo' : 'schuhkarton.jagd.echo.draussen')} style={{ left: x, top: y, opacity: 1 - alter ** 4 }}>
          {skin === null ? <Tiergesicht /> : <Gesicht id={skin} />}<i style={{ transform: `rotate(${grad}deg) translateY(-34px)` }}><Pfeilbild farbe={skin === null ? TIERFARBE : SKINFARBE[skin]} /></i>{weit !== undefined && !bei && <b>{weit} m</b>}
        </span>
      ))}
    </div>
  );
}
