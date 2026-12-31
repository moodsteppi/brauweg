/**
 * Das Zumachen mit den dreizehn Waffen: Man richtet sie auf den Ausgang und schießt. Die Bedienung ist bei allen dieselbe, damit niemand dreizehnmal neu lernt: Das Fadenkreuz folgt
 * dem Finger, der Maus oder dem Stick, und Loslassen (A, Leertaste) schießt. Ein Strahl brennt, solange man hält, die Schwerkraftkanone hält so lange fest, der Dornenwerfer zieht so lange seine Ranke, und die Kaugummikanone bläst so lange auf.
 * Was am Ausgang steht und was dabei geschieht, sagt der `Waffenbau` der jeweiligen Waffe (werkfeld/waffen/).
 */
import { useRef, type ReactNode } from 'react';

import { spielZug } from '@brauweg/schuhkarton-kern/jagd/spiele/index';
import type { SpielZug, WaffenArt, Waffenaufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT } from '@brauweg/schuhkarton-kern/jagd/werte';

import { aufFeld, ausFeld, baueWaffe, frostpunkt, haltung, strahle, waffenbau, type Feldort, type Schussbild } from '../werkfeld/waffen/index';
import { Buehne, Zeigertasten, entlang, gehalten, jetzt, klemme, pfeil, useBau, useBilder, useHand, useTasten, useWerkstatt, type Offenteil, type Ort } from './Buehne';
import { fortschritt } from './zugbuch';

/** Zwischen zwei Zügen eines Strahls (s): Die Regel nimmt ihn als abgesetzt, wenn länger nichts kommt. */
const SENDEN = 0.05;
/** Liegt ein Finger länger auf, rückt das Fadenkreuz über ihn, damit er nicht verdeckt, worauf er zielt. Wer nur tippt, trifft genau dort. */
const DARUEBER = { ab: 0.14, bis: 0.34, weit: 58 } as const;
/** So schnell wandert es mit Stick und Pfeilen, Einheiten je Sekunde: Ein Strahl braucht mehr Ruhe. */
const TEMPO = { schuss: 520, strahl: 330, griff: 520 } as const;
/** So lange klingt der Rückstoß nach, und so lange gehört ein Schuss noch ins Bild (s). */
const RUECKSTOSS = 0.22, SCHUSS_ZU_SEHEN = 1.2;
/** Einmal vormachen dauert so lange (s). */
const RUNDE = 2.4;

export function Waffe({ gesperrt, fertig, hoch, vormachen, stand, ziehe, schau }: Offenteil<Waffenaufgabe>): ReactNode {
  const { werk, sanft } = useWerkstatt(), art = werk.spiel as WaffenArt, bau = waffenbau(art), f = bau.fenster[hoch ? 'hoch' : 'quer'];
  const teile = useBau((m) => ({ ausgang: bau.baue(m, f, hoch), ...baueWaffe(m, art, werk.alien) }), [art, hoch]), hand = useHand('zeigt', -24, 0.84);
  /** Wohin gezielt wird: das Rohe vom Finger und das Fadenkreuz, das ihm weich folgt. */
  const soll = useRef<Feldort>({ x: 0.5, y: 0.62 }), kreuz = useRef<Feldort>({ x: 0.5, y: 0.62 });
  const finger = useRef<{ seit: number; o: Ort; maus: boolean } | null>(null), taste = useRef(false), gesendet = useRef(0), um = useRef(jetzt()), schuss = useRef<{ bild: Schussbild; ab: number } | null>(null);

  const klemmeAuf = (o: Ort): Feldort => { const p = ausFeld(f, o); return { x: klemme(p.x), y: klemme(p.y) }; };
  const zielt = (o: Ort, maus: boolean, seit: number): void => { soll.current = klemmeAuf({ x: o.x, y: o.y - (maus ? 0 : DARUEBER.weit * klemme((jetzt() - seit - DARUEBER.ab) / (DARUEBER.bis - DARUEBER.ab))) }); };
  const zug = (ort: Feldort, zeit: number): SpielZug => ({ spiel: art, x: ort.x, y: ort.y, um: zeit });
  /**
   * Ein Strahl kommt so weit, wie Zeit zwischen seinen Zügen liegt. Der Server steht aber immer auf seinem letzten Takt und kürzt, was danach liegt: Bei kurzer Leitung wäre er
   * hier fertig und dort noch nicht ganz. Einen Takt zurückdatiert rechnen beide dasselbe.
   */
  const dann = (zeit: number): number => (bau.weise === 'strahl' ? zeit - DT : zeit);
  /** Ein Schuss, ein Griff oder ein Stück Strahl, dorthin, wo das Fadenkreuz jetzt hinsoll. */
  const feuere = (): void => {
    const s = stand();
    if (!s) return;
    const ort = bau.kreuz?.(s.aufgabe, soll.current) ?? soll.current, urteil = ziehe(zug(soll.current, dann(s.zeit)), aufFeld(f, ort), bau.flug);
    kreuz.current = soll.current;
    if (bau.weise !== 'schuss' || (urteil !== 'gut' && urteil !== 'falsch')) return;
    schuss.current = { ab: jetzt(), bild: { ziel: ort, trifft: urteil === 'gut', k: 0, seit: 0, um: s.zeit, nr: fortschritt(s.aufgabe).stand } };
  };
  /** Druck und Loslassen, egal womit: Geschossen wird mit dem Finger beim Loslassen, mit der Taste gleich. */
  const runter = (mitTaste: boolean): void => { if (bau.weise === 'griff' || (bau.weise === 'schuss' && mitTaste)) feuere(); };
  const los = (mitTaste: boolean): void => { if (bau.weise === 'griff' ? hatGriff(stand()?.aufgabe) : bau.weise === 'schuss' && !mitTaste) feuere(); };

  const unten = useTasten((code) => {
    if (pfeil(code)) return true;
    if (code !== 'Space' && code !== 'Enter') return false;
    taste.current = true;
    runter(true);
    return true;
  }, (code) => { if (code === 'Space' || code === 'Enter') { taste.current = false; los(true); } });

  useBilder((t) => {
    const dt = Math.min(0.05, t - um.current), p = gehalten(unten), d = finger.current, s = stand(), a = s?.aufgabe ?? null, zeit = s?.zeit ?? 0;
    um.current = t;
    if (d) zielt(d.o, d.maus, d.seit);
    else if (p.x || p.y) soll.current = { x: klemme(soll.current.x + (p.x * TEMPO[bau.weise] * dt) / f.b), y: klemme(soll.current.y + (p.y * TEMPO[bau.weise] * dt) / f.h) };
    const haelt = (d !== null || taste.current) && !fertig;
    if (bau.weise === 'strahl' && haelt && !gesperrt && t - gesendet.current >= SENDEN) { gesendet.current = t; feuere(); }
    schau(aufFeld(f, soll.current));

    // Solange noch niemand etwas tat, macht die Hand es vor: hinzeigen, drücken, loslassen.
    const v = (t % RUNDE) / RUNDE, richtig = vormachen && a ? bau.richtig(a, zeit) : null, ruht: Ort = { x: f.x + f.b * 0.86, y: f.y + f.h * 1.02 };
    let zeigt: Ort | null = null, drueckt = false;
    if (richtig) {
      const da = aufFeld(f, richtig);
      zeigt = entlang([[0, ruht], [0.38, da], [0.86, da], [1, ruht]], v);
      drueckt = v > 0.4 && v < (bau.weise === 'schuss' ? 0.66 : 0.86);
      soll.current = klemmeAuf(zeigt);
    }
    kreuz.current = { x: kreuz.current.x + (soll.current.x - kreuz.current.x) * 0.55, y: kreuz.current.y + (soll.current.y - kreuz.current.y) * 0.55 };

    const ort = a ? (bau.kreuz?.(a, kreuz.current) ?? kreuz.current) : kreuz.current, brennt = bau.weise === 'strahl' && !fertig && (haelt || drueckt) && !gesperrt, auf = { ...aufFeld(f, a?.art === 'frost' && brennt ? frostpunkt(a, kreuz.current, zeit) : ort), z: 24 };
    const letzter = schuss.current, seit = letzter ? t - letzter.ab : Infinity;
    if (letzter && seit > SCHUSS_ZU_SEHEN) schuss.current = null;
    const bild: Schussbild | null = letzter && seit <= SCHUSS_ZU_SEHEN ? Object.assign(letzter.bild, { seit, k: seit / bau.flug }) : null;
    const h = haltung(hoch, auf), stoesst = sanft ? 0 : bild ? Math.max(0, 1 - seit / RUECKSTOSS) : brennt ? 0.12 + 0.06 * Math.sin(t * 40) : 0;
    h.setze(teile, stoesst);
    const passt = !fertig && !gesperrt && a !== null && bau.weise !== 'strahl' && trifftJetzt(a, zug(kreuz.current, zeit), zeit);
    bau.male(teile.ausgang, { a, zeit, t, ziel: ort, haelt: haelt || drueckt, passt, schuss: bild, muendung: h.muendung, fertig, gesperrt, sanft }, f);

    if (brennt) { strahle(teile.strahl, h.muendung, auf, 1 + (sanft ? 0 : 0.22 * Math.sin(t * 31))); teile.auftreffen.setze(auf.x, auf.y, { z: 26, s: 0.9 + (sanft ? 0 : 0.16 * Math.sin(t * 27)) }); } else { teile.strahl.weg(); teile.auftreffen.weg(); }
    if (bild && seit < 0.12) teile.blitz.setze(h.muendung.x, h.muendung.y, { z: h.muendung.z + 6, s: 1 + seit * 5, dreh: 40 * letzter!.ab }); else teile.blitz.weg();
    const o = aufFeld(f, ort);
    if (fertig || !a) { teile.kreuz.weg(); teile.passt.weg(); } else { teile[passt ? 'passt' : 'kreuz'].setze(o.x, o.y, { z: 92, s: passt && !sanft ? 1.08 : 1 }); teile[passt ? 'kreuz' : 'passt'].weg(); }
    if (zeigt) hand.setze({ x: zeigt.x + 8, y: zeigt.y + 10 }, drueckt, 1, 96); else hand.weg();
  });

  return (
    <Buehne finger={{
      runter: (o, maus) => { finger.current = { seit: jetzt(), o, maus }; zielt(o, maus, jetzt()); runter(false); },
      zieht: (o, maus) => { if (finger.current) Object.assign(finger.current, { o, maus }); },
      hoch: (o) => { const d = finger.current; finger.current = null; if (d) { zielt(o, d.maus, d.seit); los(false); } },
      schwebt: (o) => zielt(o, true, 0),
      weiter: bau.weise === 'strahl',
    }}>
      <Zeigertasten x={f.x + 6} y={f.y + f.h + 30} />
    </Buehne>
  );
}
const hatGriff = (a: Waffenaufgabe | undefined): boolean => ((a?.art === 'schwerkraft' || a?.art === 'dornen') && a.haelt !== null) || (a?.art === 'kaugummi' && a.seit !== null);
/** Träfe ein Schuss jetzt? Gefragt wird die Regel selbst, an einer Abschrift. */
function trifftJetzt(a: Waffenaufgabe, z: SpielZug, zeit: number): boolean {
  const urteil = spielZug(structuredClone(a), z, zeit);
  return urteil === 'gut' || (urteil === 'weiter' && (a.art === 'schwerkraft' || a.art === 'dornen') && a.haelt === null);
}
