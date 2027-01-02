/**
 * Die Karte zum Knacken: sechzehn kurze Spiele, die über dem unteren Rand des Bildes liegen. Nur die drei am Terrarium spielt man an der Scheibe selbst (terrarium/), und am Damm dreht der Finger außer auf der Karte auch an der Kurbel in der Welt (`Welt` in teil.tsx). Das Haus bleibt darüber frei, denn wer hier
 * spielt, muss die Hand kommen sehen. Hier stehen Rahmen, Finger und Tasten; jedes Spiel hat seine eigene Datei (teil.tsx). Gewertet
 * wird im Server; was man tut, zeigt die Karte sofort (knackbuch.ts).
 *
 * Abbrechen geht jederzeit: mit dem Knopf über der Karte (`onAbbrechen`), und dann steht man sofort still, oder indem man wegläuft. Horcht das
 * Alien gerade, drängt der Knopf (`horcht`). Wo nur getippt wird, wird aus einem Zug mit dem Finger wieder Laufen: Die Karte gibt ihn an die Spielfläche
 * darunter ab (`onWeg`). Wo der Finger selbst zieht oder hält, geht das nur neben der Karte. Am PC spielen Leertaste, Pfeile und
 * Ziffern, Q bricht ab, gelaufen wird mit WASD. Am Controller spielen A und der linke Stick, B bricht ab.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type PointerEvent, type ReactNode } from 'react';

import type { KnackArt, KnackZug, Knackaufgabe, Stelle, TerrariumArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT, KNACKFELD } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import { beimDruck } from '../../oberflaeche/druck';
import { fuehle } from '../../oberflaeche/fuehlbar';
import { aufBuehne, jetzt, useBilder } from '../minispiele/Buehne';
import { Kreuzbild } from '../oberflaeche/Bilder';
import { Patzer, type Ruf } from '../oberflaeche/Patzer';
import { Zeichen } from '../oberflaeche/Zeichen';
import { draht } from './Draht';
import { rasten } from './drehgriff';
import { echo } from './Echo';
import { giessen } from './Giessen';
import { kurbeln } from './Kurbeln';
import { marken } from './Marken';
import { halbieren } from './Halbieren';
import { kaefer } from './Kaefer';
import { kippkasten } from './Kippkasten';
import { Knackbuch, type Knackbild, type Knackstelle, type Regung } from './knackbuch';
import { knoten } from './Knoten';
import './knackspiel.css';
import './mehr.css';
import { latten } from './Latten';
import { merken } from './Merken';
import { schatten } from './Schatten';
import { schloss } from './Schloss';
import { pfeile, useTasten } from './tasten';
import { Schlossbild, Spieltasten, type Hand, type Spielteil, type Tisch } from './teil';
import { tresor } from './Tresor';
import { trennen } from './Trennen';
import { welle } from './Welle';
import { wippe } from './Wippe';
import { wischen } from './Wischen';

/** So weit (px) darf der Finger beim Tippen rutschen; darüber hinaus will jemand weg. */
const WEG_PX = 44;
const KARTE = { x: 0, y: 0, ...KNACKFELD };

/** Was auf der Karte gespielt wird. */
type Kartenart = Exclude<KnackArt, TerrariumArt>;
const TEILE = { schloss, wischen, latten, draht, tresor, merken, wippe, trennen, knoten, welle, kippkasten, echo, halbieren, schatten, kaefer, giessen, kurbeln, marken } satisfies Record<Kartenart, unknown>;
/** Was groß dasteht, wenn es danebenging; warum, sagt der Satz auf der Karte. Beim Wischen und überall, wo man nur einstellt, geht nichts schief. */
const RUF: Readonly<Record<Kartenart, Ruf>> = {
  schloss: 'daneben', wischen: 'daneben', latten: 'falsch', draht: 'beruehrt', tresor: 'daneben', merken: 'falsch', wippe: 'gekippt', trennen: 'daneben', knoten: 'daneben', welle: 'daneben',
  kippkasten: 'klebt', echo: 'nochZu', halbieren: 'schief', schatten: 'daneben', kaefer: 'geweckt', giessen: 'zuViel', kurbeln: 'daneben', marken: 'daneben',
};
/** Die Aufgabe trägt ihr Spiel im Feld `art`; welches es ist, weiß der Übersetzer hier nicht mehr. */
const teilFuer = (art: Kartenart): Spielteil<Knackaufgabe> => TEILE[art] as unknown as Spielteil<Knackaufgabe>;

export interface KnackspielProps {
  stelle: Knackstelle;
  /** Die Serverzeit, wie sie gerade auf dem Bildschirm steht. */
  zeit: () => number;
  schicke: (zug: KnackZug) => number;
  /** Der Finger will laufen: Die Spielfläche übernimmt ihn dort, wo er aufgesetzt hat. */
  onWeg?: (e: PointerEvent, ab: { x: number; y: number }) => void;
  onAbbrechen?: () => void;
  /** Eine Schallwelle ist unterwegs und fände ihn hier. */
  horcht?: boolean;
}

// ---------------------------------------------------------------- Karte

interface Finger { x: number; y: number; ort: Stelle; maus: boolean }

export function Knackspiel({ stelle, zeit, schicke, onWeg, onAbbrechen, horcht = false }: KnackspielProps): ReactNode {
  const karte = useRef<HTMLDivElement>(null), feld = useRef<HTMLDivElement>(null), stand = useRef<HTMLElement>(null), schickt = useRef(schicke), [, zeichne] = useReducer((n: number) => n + 1, 0);
  schickt.current = schicke;
  /**
   * Die Karte geht einen Takt nach. Der Server wertet keinen Zug für später als seinen letzten Takt, und bei einer schnellen Leitung
   * wäre die Zeit auf dem Bildschirm schon weiter: Er sähe den Zeiger noch neben dem Grünen, das man hier getroffen hat.
   */
  const uhr = useCallback(() => zeit() - DT, [zeit]);
  const buch = useMemo(() => new Knackbuch((zug) => schickt.current(zug)), []);
  // Schon beim Zeichnen, nicht danach: Sonst stünde für ein Bild noch das alte Schloss da.
  useMemo(() => buch.sicht(stelle, uhr()), [buch, stelle, uhr]);
  const { spiel } = buch, bild = buch.bild(uhr())!, { aufgabe } = bild, { art } = aufgabe, teil = teilFuer(art as Kartenart), { Bild, Welt } = teil;

  const [regung, setRegung] = useState<{ art: 'gut' | 'fehler'; nr: number } | null>(null);
  const [ruf, setRuf] = useState<{ wort: Ruf } | null>(null), artJetzt = useRef(art);
  artJetzt.current = art;
  const zeige = useCallback((r: Regung): Regung => {
    if (r === 'gut') fuehle('druck'); else if (r) setRuf({ wort: RUF[artJetzt.current as Kartenart] });
    if (r) { setRegung((alt) => ({ art: r, nr: (alt?.nr ?? 0) + 1 })); zeichne(); }
    return r;
  }, []);

  const uhrzeit = useRef(uhr);
  uhrzeit.current = uhr;
  const griff = useRef<Hand>({}), liegt = useTasten((was) => griff.current.taste?.(was), () => lassAlles.current(), onAbbrechen);
  const tisch = useMemo((): Tisch => {
    const zeitJetzt = (): number => uhrzeit.current();
    let letztes: Knackbild | null = null;
    return {
      // Kommt mitten im Zeichnen schon das nächste Spiel, sieht dieses noch einmal seinen eigenen letzten Stand.
      bild() { const b = buch.spiel === spiel ? buch.bild(zeitJetzt()) : null; return b ? (letztes = b) : letztes!; },
      zeit: zeitJetzt,
      frei: () => buch.spiel === spiel && buch.frei(zeitJetzt()),
      tu: (zug) => zeige(buch.zug(zug, zug.um)),
      sammle: (zug) => zeige(buch.sammle(zug, zug.um)),
      leere: () => buch.leere(zeitJetzt()),
      pfeile: () => pfeile(liegt),
      druck: () => liegt.druck,
    };
  }, [buch, spiel, liegt, zeige]);
  const hand = useMemo(() => { tisch.bild(); return teil.hand(tisch); }, [teil, tisch]);

  const finger = useRef(new Map<number, Finger>()), aktiv = useRef<number | null>(null);
  /** Hebt den führenden Finger; liegt noch einer, führt der weiter: So wechseln sich an der Wippe zwei Daumen ab. */
  const lass = (id: number): void => {
    if (!finger.current.delete(id) || aktiv.current !== id) return;
    const [naechster, f] = [...finger.current].at(-1) ?? [null, null];
    aktiv.current = naechster;
    if (f && teil.zieht) hand.runter?.(f.ort, f.maus); else hand.hoch?.();
  };
  const lassAlles = useRef(() => undefined as void);
  lassAlles.current = () => { finger.current.clear(); aktiv.current = null; hand.hoch?.(); };

  // Ein neues Spiel unter dem Finger, der noch vom vorigen liegt: Wo er ohnehin liegen bleibt, gilt er weiter.
  useLayoutEffect(() => {
    griff.current = hand;
    const f = aktiv.current === null ? undefined : finger.current.get(aktiv.current);
    if (f && teil.zieht) hand.runter?.(f.ort, f.maus);
    fuehle('halten');
  }, [hand, teil]);
  // Wer weggeht, lässt los, auch wenn der Finger noch auf dem Bildschirm liegt.
  useEffect(() => () => { liegt.unten.clear(); liegt.druck = false; griff.current.hoch?.(); }, [liegt]);

  const satzFuer = (b: Knackbild, um: number): string => (b.gesperrt ? `fehler.${art}` : teil.satz?.(b.aufgabe, um) ?? art);
  const satz = satzFuer(bild, uhr()), gezeigt = useRef(''), zuletzt = useRef(jetzt());
  gezeigt.current = `${satz} ${bild.fertig}`;
  useBilder((um) => {
    const dt = Math.min(0.1, Math.max(0, um - zuletzt.current));
    zuletzt.current = um;
    griff.current.bild?.(dt);
    zeige(buch.schritt(uhr()));
    const b = buch.bild(uhr())!;
    stand.current!.style.transform = `scaleX(${b.fortschritt.toFixed(3)})`;
    // Das Ende der Sperre soll man sofort sehen, nicht erst mit der nächsten Sicht.
    const da = `${satzFuer(b, uhr())} ${b.fertig}`;
    if (gezeigt.current !== da) { gezeigt.current = da; zeichne(); }
  });

  const aufFeld = (e: { clientX: number; clientY: number }): Stelle => {
    const o = aufBuehne((feld.current ?? karte.current)!.getBoundingClientRect(), e.clientX, e.clientY, KARTE);
    return [o.x, o.y];
  };
  const amRad = useRef<(e: WheelEvent) => void>(() => undefined);
  amRad.current = (e) => {
    if (!hand.rad || e.deltaY === 0) return;
    e.preventDefault();
    hand.rad(aufFeld(e), rasten(e.deltaY));
  };
  useEffect(() => {
    // React hört auf das Rad nur mit, ohne es aufhalten zu können: Dann rollte die Seite darunter.
    const el = karte.current!, rollt = (e: WheelEvent): void => amRad.current(e);
    el.addEventListener('wheel', rollt, { passive: false });
    return () => el.removeEventListener('wheel', rollt);
  }, []);
  return (<>
    {Welt && <Welt key={spiel} aufgabe={aufgabe} gesperrt={bild.gesperrt} tisch={tisch} hand={hand} />}
    <div ref={karte} className="skk" data-art={art} data-gesperrt={bild.gesperrt || undefined} data-fertig={bild.fertig || undefined} data-regung={regung && `${regung.art}${regung.nr % 2}`} role="group" aria-label={t(`schuhkarton.jagd.knack.${art}`)}
      onPointerDown={(e) => {
        if (e.button > 0) return;
        const f: Finger = { x: e.clientX, y: e.clientY, ort: aufFeld(e), maus: e.pointerType === 'mouse' };
        finger.current.set(e.pointerId, f);
        aktiv.current = e.pointerId;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
        hand.runter?.(f.ort, f.maus);
      }}
      onPointerMove={(e) => {
        const f = finger.current.get(e.pointerId);
        if (!f) return;
        if (teil.zieht) { f.ort = aufFeld(e); if (aktiv.current === e.pointerId) hand.zieht?.(f.ort); return; }
        if (!onWeg || f.maus || Math.hypot(e.clientX - f.x, e.clientY - f.y) < WEG_PX) return;
        lass(e.pointerId);
        onWeg(e, { x: f.x, y: f.y });
      }}
      onPointerUp={(e) => lass(e.pointerId)} onPointerCancel={(e) => lass(e.pointerId)} onLostPointerCapture={(e) => lass(e.pointerId)} onContextMenu={(e) => e.preventDefault()}>
      <header>
        <span className="skk-riegel" data-viele={stelle.riegel > 6 || undefined} aria-hidden="true">
          {Array.from({ length: stelle.riegel }, (_, i) => <svg key={i} viewBox="-34 -42 68 88" data-auf={i < stelle.auf || undefined}><Schlossbild x={0} y={4} s={1} auf={i < stelle.auf} /></svg>)}
        </span>
        <p role="status">{t(`schuhkarton.jagd.knack.${satz}`)}</p>
      </header>
      <div ref={feld} className="skk-spiel" key={spiel}><Bild aufgabe={aufgabe} gesperrt={bild.gesperrt} tisch={tisch} hand={hand} /></div>
      {teil.taste && <Spieltasten art={teil.taste} />}
      <span className="skk-stand" aria-hidden="true"><i ref={stand} /></span>
      <Patzer ruf={ruf} />
      {onAbbrechen && (
        // Der Druck gehört nicht dem Spiel darunter.
        <span className="skk-ab" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" data-ruft={horcht || undefined} {...beimDruck(() => { fuehle('druck'); onAbbrechen(); })}><Kreuzbild /><b>{t('schuhkarton.jagd.knack.abbrechen')}</b><Zeichen griff="abbrechen" /></button>
        </span>
      )}
    </div>
  </>);
}
