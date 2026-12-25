/**
 * Was die Anzeige zeigt, als schlichte Werte aus der Sicht gerechnet. Kein React, damit es sich ohne Bildschirm prüfen lässt.
 *
 * Alles hier ist gerundet: Zwanzigmal in der Sekunde kommt eine neue Sicht, gezeichnet wird nur, wenn sich davon etwas
 * Sichtbares geändert hat (useLage vergleicht den Text der Lage).
 */
import { useEffect, useRef, useState } from 'react';

import { BAHNHOF, EBENE, KLAPPEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import type {
  BauwerkArt, GrossTeil, KleinTeil, MenschId, MenschSicht, MenschStand, PflichtStufe, Phase, Punkt3, Sicht, SpielArt, TeilArt, Zeichen,
} from '@brauweg/schuhkarton-kern/jagd/typen';
import { AUTOMATWERTE, BAUEN, BAUWERK, BAUWERKE, GLASWERTE, KLAPPE, KLOPFEN, SCHUETTELN } from '@brauweg/schuhkarton-kern/jagd/werte';

import { hinweisAlien, hinweisMensch, type Hinweis, type Seit } from './hinweis';
import { automatOffen, fehlendes, wasTutTun, type Geist, type Tat } from './tun';

// ---------------------------------------------------------------- Richtung

/** Wohin es von hier aus geht. `grad` im Uhrzeigersinn, 0 = geradeaus (am Bildschirm: nach oben). */
export interface Weiser { grad: number; hoehe: -1 | 0 | 1 }
/** Darunter ist es dieselbe Ebene: halb so viel wie von einer Ebene zur nächsten. */
const EBENENSPRUNG = EBENE.e1 / 2;
const SCHRITT = 5;

/** `gier` ist die Blickrichtung der Kamera, gezählt wie MenschSicht.winkel: 0 schaut nach +z. */
export function weiser(von: Punkt3, nach: Punkt3, gier: number): Weiser {
  const dx = nach.x - von.x, dz = nach.z - von.z, dy = nach.y - von.y;
  const vorn = dx * Math.sin(gier) + dz * Math.cos(gier), rechts = -dx * Math.cos(gier) + dz * Math.sin(gier);
  const grad = (Math.round((Math.atan2(rechts, vorn) * 180) / Math.PI / SCHRITT) * SCHRITT + 360) % 360;
  return { grad, hoehe: dy > EBENENSPRUNG ? 1 : dy < -EBENENSPRUNG ? -1 : 0 };
}

// ---------------------------------------------------------------- Merken

/** Was die Sicht nicht sagt und das Gerät sich deshalb merkt: seit wann etwas gilt. */
export interface Merker extends Seit { /** Klappe → Spielzeit, zu der sie angekündigt wurde. */ klappen: Record<number, number> }

export function merke(alt: Merker | null, sicht: Sicht): Merker {
  const { zeit } = sicht, stufe = sicht.alien.pflicht?.stufe ?? null, { phase } = sicht.uhr;
  const klappen: Record<number, number> = {};
  for (const k of sicht.nachschub.klappen) if (k.zustand === 'angekuendigt') klappen[k.nr] = alt?.klappen[k.nr] ?? zeit;
  return {
    stufe, stufeSeit: alt?.stufe === stufe ? alt.stufeSeit : zeit,
    phase, phaseSeit: alt?.phase === phase ? alt.phaseSeit : zeit,
    klappen,
  };
}

// ---------------------------------------------------------------- Nachschub

export interface Nachschub { weg: 'klappe' | 'zug'; /** Ganze Sekunden bis dahin, 0 = jetzt. */ in: number; weiser: Weiser }

const abstand = (a: Punkt3, b: Punkt3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const ZUGHALT: Punkt3 = { x: BAHNHOF.x, y: EBENE.e0, z: BAHNHOF.z };

/** Was schon da ist, geht vor; sonst das, was als Nächstes kommt. */
export function naechsterNachschub(sicht: Sicht, merker: Merker, von: Punkt3, gier: number): Nachschub | null {
  const { klappen, zug } = sicht.nachschub;
  const bei = (nr: number): Punkt3 => KLAPPEN[nr]!;
  const zeige = (weg: Nachschub['weg'], sekunden: number, ort: Punkt3): Nachschub => ({ weg, in: Math.max(0, Math.ceil(sekunden)), weiser: weiser(von, ort, gier) });
  const voll = klappen.filter((k) => k.zustand === 'voll').sort((a, b) => abstand(von, bei(a.nr)) - abstand(von, bei(b.nr)))[0];
  if (voll) return zeige('klappe', 0, bei(voll.nr));
  const beladen = zug.wagen.some((w) => w.teil !== null);
  if (zug.zustand === 'haelt' && beladen) return zeige('zug', 0, ZUGHALT);
  const bald = klappen.filter((k) => k.zustand === 'angekuendigt')
    .map((k) => ({ nr: k.nr, rest: Math.max(1, (merker.klappen[k.nr] ?? sicht.zeit) + KLAPPE.ankuendigung - sicht.zeit) }))
    .sort((a, b) => a.rest - b.rest)[0];
  if (bald) return zeige('klappe', bald.rest, bei(bald.nr));
  return zug.zustand === 'faehrt' ? zeige('zug', Math.max(1, zug.bis - sicht.zeit), ZUGHALT) : null;
}

// ---------------------------------------------------------------- Baurad

export interface Bauplan {
  art: BauwerkArt;
  /** Ziffer auf der Tastatur; bleibt fest, auch wenn sich die Reihenfolge ändert. */
  ziffer: number;
  teile: { art: TeilArt; da: number; soll: number }[];
  baubar: boolean;
}
/** So weit reicht der Blick nach Teilen, die herumliegen: ein paar Schritte auf derselben Ebene. */
export const GRIFFBEREIT = 4;

/**
 * Alle sieben Bauwerke mit dem, was dafür da ist. „Da“ heißt: in Tasche und Händen oder ein paar Schritte entfernt. Nur die
 * Tasche zu zählen, hieße: Eine Leiter wäre nie baubar, denn zwei Bretter trägt niemand zugleich.
 */
export function bauplaene(sicht: Sicht, ich: MenschSicht): Bauplan[] {
  const da = new Map<TeilArt, number>(), zaehle = (art: TeilArt): void => { da.set(art, (da.get(art) ?? 0) + 1); };
  if (ich.haende) zaehle(ich.haende);
  ich.geheim?.tasche.forEach(zaehle);
  for (const t of sicht.teile) if (Math.hypot(t.x - ich.x, t.z - ich.z) <= GRIFFBEREIT && Math.abs(t.y - ich.y) <= EBENENSPRUNG) zaehle(t.art);
  return BAUWERKE.map((art, i) => {
    const teile = (Object.entries(BAUWERK[art].teile) as [TeilArt, number][]).map(([teil, soll]) => ({ art: teil, soll, da: Math.min(soll, da.get(teil) ?? 0) }));
    return { art, ziffer: i + 1, teile, baubar: teile.every((t) => t.da >= t.soll) };
  });
}

/** Baubares zuerst, danach das, dem am wenigsten fehlt; bei Gleichstand die Reihenfolge der Ziffern. */
export function baureihenfolge(plaene: readonly Bauplan[]): BauwerkArt[] {
  const fehlt = (p: Bauplan): number => p.teile.reduce((s, t) => s + t.soll - t.da, 0);
  return [...plaene].sort((a, b) => fehlt(a) - fehlt(b) || a.ziffer - b.ziffer).map((p) => p.art);
}

// ---------------------------------------------------------------- Die Lage

export interface Glas { nr: number; insassen: MenschId[]; weiser: Weiser | null }
export interface Schild { id: number; art: BauwerkArt; ort: Punkt3; fehlt: { art: TeilArt; n: number }[]; stand: number }

export interface MenschLage {
  /** null: nicht mehr in der Arena, also draußen. */
  id: MenschId;
  leben: number;
  drin: boolean;
  tasche: KleinTeil[];
  haende: GrossTeil | null;
  knoepfe: number;
  tat: Tat;
  zeichen: Zeichen | null;
  plaene: Bauplan[];
  /** Höchstzahl erreicht. */
  bauenVoll: boolean;
  /** Bauen, Automat und Zeichen gehen nur, wer frei steht. */
  frei: boolean;
  automat: { angebot: TeilArt[]; arbeitet: boolean; fehlt: number } | null;
  schilder: Schild[];
}
export interface Pausenring { /** Restsekunden, 0 = bereit. */ rest: number; /** 0 bis 1, wie weit die Pause um ist. */ stand: number }
export interface AlienLage {
  /** Während des Minispiels: nur Uhr und Gläser. */
  weg: boolean;
  klopfen: Pausenring;
  schuetteln: Pausenring;
  tasche: TeilArt[];
  /** Solange es gerufen wird, geht kein neues Schütteln. */
  gerufen: boolean;
}
export interface Lage {
  rolle: 'mensch' | 'alien';
  phase: Phase;
  rest: number;
  entkommen: number;
  brauchen: number;
  menschen: number;
  imGlas: number;
  glaeser: Glas[];
  nachschub: Nachschub | null;
  hinweis: Hinweis | null;
  stufe: PflichtStufe | null;
  spiel: SpielArt | null;
  mensch: MenschLage | null;
  alien: AlienLage | null;
}

/** Schilder über weiter entfernten Baustellen wären nur noch Gewimmel. */
const SCHILDWEITE = 9;
const sitzt = (s: MenschStand): boolean => s.lage === 'glas' || s.lage === 'endgueltig';
const hundertstel = (w: number): number => Math.round(w * 100) / 100;

function menschLage(sicht: Sicht, id: MenschId, geist: Geist | null): MenschLage {
  const f = sicht.menschen.find((m) => m.id === id) ?? null, stand = sicht.stand.find((s) => s.id === id);
  const tat: Tat = f ? wasTutTun(sicht, f, geist) : { art: 'nichts', teil: null, halten: false, stand: 0 };
  const frei = f !== null && !['zappeln', 'helfen', 'warten', 'benommen'].includes(tat.art);
  const { angebot = [], arbeitet } = sicht.nachschub.automat, knoepfe = f?.geheim?.knoepfe ?? 0;
  return {
    id, leben: GLASWERTE.leben - (stand?.faenge ?? 0), drin: f !== null,
    tasche: f?.geheim?.tasche ?? [], haende: f?.haende ?? null, knoepfe,
    tat: { ...tat, stand: hundertstel(tat.stand) }, zeichen: f?.zeichen ?? null,
    plaene: f ? bauplaene(sicht, f) : [],
    bauenVoll: sicht.baustellen.length + sicht.bauwerke.length >= BAUEN.hoechstens,
    frei,
    automat: f && frei && automatOffen(sicht, id) ? { angebot, arbeitet, fehlt: Math.max(0, AUTOMATWERTE.preis - knoepfe) } : null,
    schilder: !f || !frei ? [] : sicht.baustellen.filter((b) => abstand(f, b.ort) <= SCHILDWEITE)
      .map((b) => ({ id: b.id, art: b.art, ort: { x: b.ort.x, y: b.ort.y + 1.5, z: b.ort.z }, fehlt: fehlendes(b.art, b.drin), stand: hundertstel(b.fortschritt) })),
  };
}

const ring = (rest: number, ganz: number): Pausenring => ({ rest: Math.ceil(rest), stand: hundertstel(1 - Math.min(1, rest / ganz)) });

export function lageAus(sicht: Sicht, merker: Merker, gier = Math.PI, geist: Geist | null = null): Lage {
  const { ich, alien } = sicht, stufe = alien.pflicht?.stufe ?? null, istAlien = ich.rolle === 'alien';
  const f = ich.mensch === null ? null : sicht.menschen.find((m) => m.id === ich.mensch) ?? null;
  const von: Punkt3 | null = istAlien ? alien.hand : f;
  const weg = istAlien && stufe !== null && stufe !== 'ruf';
  // Das Alien schaut immer von vorn in den Karton, also nach −z.
  const blick = istAlien ? Math.PI : gier;
  const mensch = ich.mensch === null ? null : menschLage(sicht, ich.mensch, geist);
  return {
    rolle: ich.rolle, phase: sicht.uhr.phase, rest: Math.ceil(sicht.uhr.rest),
    entkommen: sicht.entkommen, brauchen: sicht.muessenEntkommen,
    menschen: sicht.stand.length,
    // Aus `stand`: Die Gläser selbst sind in der Sicht des Alien leer, solange es weg ist.
    imGlas: sicht.stand.filter(sitzt).length,
    glaeser: sicht.glaeser.filter((g) => g.insassen.length > 0)
      .map((g) => ({ nr: g.nr, insassen: [...g.insassen], weiser: von && !istAlien && f?.imGlas !== g.nr ? weiser(von, { x: g.x, y: 0, z: g.z }, blick) : null })),
    nachschub: von && !weg && (istAlien || f?.imGlas === null) ? naechsterNachschub(sicht, merker, von, blick) : null,
    hinweis: istAlien ? hinweisAlien(sicht, merker) : hinweisMensch(sicht, f, mensch?.tat ?? null, geist, merker),
    stufe, spiel: alien.pflicht?.spiel ?? null,
    mensch,
    alien: istAlien ? {
      weg, gerufen: stufe !== null,
      klopfen: ring(alien.eigen?.klopfPause ?? 0, KLOPFEN.pause), schuetteln: ring(alien.eigen?.schuettelPause ?? 0, SCHUETTELN.pause),
      tasche: alien.eigen?.tasche ?? [],
    } : null,
  };
}

/** Wo die Anzeige ihre Werte herbekommt. Alles sind Abfragen, keine Werte: Gefragt wird, wenn gezeichnet wird. */
export interface Spielquelle {
  sicht(): Sicht | null;
  /** Blickrichtung der Kamera in Bogenmaß, 0 schaut nach +z. */
  gier(): number;
  /** Ort in der Arena → Punkt auf der Fläche in echten Bildschirmpixeln (ohne PC-Zoom, wie clientWidth der Leinwand); null, wenn er hinter der Kamera liegt. */
  aufSchirm(ort: Punkt3): { x: number; y: number } | null;
}

/** Schaut alle 50 ms nach und zeichnet nur neu, wenn sich etwas Sichtbares geändert hat. */
export function useLage(quelle: Spielquelle, geist: Geist | null): Lage | null {
  const [lage, setLage] = useState<Lage | null>(null);
  const geistJetzt = useRef(geist);
  geistJetzt.current = geist;
  const schluessel = geist && `${geist.bauwerk} ${geist.passt}`;
  const merker = useRef<Merker | null>(null);
  useEffect(() => {
    let zuletzt = '';
    const lies = (): void => {
      const s = quelle.sicht();
      if (!s) return;
      merker.current = merke(merker.current, s);
      const neu = lageAus(s, merker.current, quelle.gier(), geistJetzt.current), text = JSON.stringify(neu);
      if (text !== zuletzt) { zuletzt = text; setLage(neu); }
    };
    lies();
    const uhr = setInterval(lies, 50);
    return () => clearInterval(uhr);
  }, [quelle, schluessel]);
  return lage;
}
