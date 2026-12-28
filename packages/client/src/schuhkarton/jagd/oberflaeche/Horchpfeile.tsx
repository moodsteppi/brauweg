/**
 * Wen das Horchen verraten hat, der aber gerade nicht im Bild ist: am Rand sein Gesicht mit einem Pfeil in seiner Farbe. Nach ein paar
 * Sekunden ist er weg, und er zeigt nur, wo jemand WAR. Liegt die Stelle im Bild, laufen dort Ringe über den Boden, und hier steht nichts.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';

import type { MenschId } from '@brauweg/schuhkarton-kern/jagd/typen';

import { t } from '../../../i18n';
import { MENSCHFARBE } from '../../farben';
import { Gesicht, Pfeilbild } from './Bilder';
import type { Spielquelle } from './lage';

/** So lange bleibt ein Pfeil stehen (s). */
export const ECHO_S = 3;

/** So weit bleibt das Gesicht vom Rand weg: Der Pfeil steht außen daran und wäre hochkant sonst abgeschnitten. */
const RAND_PX = 56;

export interface Horchpfeil { mensch: MenschId; grad: number; /** 0 frisch bis 1 vorbei. */ alter: number }

/** Das Alien schaut immer nach −z: rechts im Bild ist +x, unten ist +z. */
export function horchpfeile(quelle: Spielquelle): Horchpfeil[] {
  const s = quelle.sicht(), pfeile: Horchpfeil[] = [];
  if (!s) return pfeile;
  const { hand } = s.alien;
  for (const e of quelle.gehoert().echos) {
    const alter = (s.zeit - e.um) / ECHO_S, p = quelle.imBild({ x: e.x, y: 0, z: e.z });
    if (alter < 0 || alter >= 1 || (p && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)) continue;
    const neu = { mensch: e.mensch, grad: (Math.round((Math.atan2(e.x - hand.x, hand.z - e.z) * 180) / Math.PI) + 360) % 360, alter: Math.round(alter * 50) / 50 };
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

export function Horchpfeile({ quelle }: { quelle: Spielquelle }): ReactNode {
  const halter = useRef<HTMLDivElement>(null), [pfeile, setPfeile] = useState<(Horchpfeil & { x: number; y: number })[]>([]);
  useEffect(() => {
    const uhr = setInterval(() => {
      const neu = horchpfeile(quelle), flaeche = neu.length && halter.current ? miss(halter.current) : null;
      setPfeile((alt) => (flaeche ? neu.map((p) => ({ ...p, ...echoPlatz(p.grad, flaeche) })) : alt.length ? [] : alt));
    }, 80);
    return () => clearInterval(uhr);
  }, [quelle]);
  return (
    <div ref={halter} className="skj-echos">
      {pfeile.map(({ mensch, grad, alter, x, y }) => (
        <span key={mensch} className="skj-echo" role="img" aria-label={t('schuhkarton.jagd.echo')} style={{ left: x, top: y, opacity: 1 - alter ** 4 }}>
          <Gesicht id={mensch} /><i style={{ transform: `rotate(${grad}deg) translateY(-34px)` }}><Pfeilbild grad={0} farbe={MENSCHFARBE[mensch]} /></i>
        </span>
      ))}
    </div>
  );
}
