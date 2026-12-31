/**
 * Die drei Aufgaben am Terrarium: Loch in die Scheibe schneiden, den Riegelstift herausziehen, das Glöckchen ruhig halten. Gespielt wird am Gegenstand selbst: Die Kamera geht nah heran (nahblick.ts),
 * was man bewegt, steht als Modell im Haus (werkbank.ts), und darüber liegt nur eine durchsichtige Fläche für den Finger mit einer schmalen Leiste.
 *
 * Es zählt allein, dass man leise ist. Wie nah man daran ist, gehört zu werden, zeigt der Balken unter dem Satz; geht es daneben, hört es das Alien, und die Aufgabe beginnt von vorn.
 * Gewertet wird im Server, gezeigt sofort (knackspiel/knackbuch.ts), wie bei den Karten zum Knacken. Abbrechen geht jederzeit: mit dem Knopf, mit Q oder B, oder man läuft mit WASD weg.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type ComponentType, type ReactNode } from 'react';

import type { Knackaufgabe, KnackZug, TerrariumArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT } from '@brauweg/schuhkarton-kern/jagd/werte';

import { t } from '../../../i18n';
import type { Guete } from '../../modelle/stil-haus';
import { beimDruck } from '../../oberflaeche/druck';
import { fuehle } from '../../oberflaeche/fuehlbar';
import { Knackbuch, type Knackbild, type Knackstelle, type Regung } from '../knackspiel/knackbuch';
import '../knackspiel/knackspiel.css';
import { pfeile, useTasten } from '../knackspiel/tasten';
import { Annahme, jetzt, useBilder, type Werkstatt } from '../minispiele/Buehne';
import { useSeiten } from '../minispiele/Minispiel';
import { Kreuzbild } from '../oberflaeche/Bilder';
import { Patzer, type Ruf } from '../oberflaeche/Patzer';
import { Zeichen } from '../oberflaeche/Zeichen';
import { durchblick, istHoch } from '../werkfeld/lage';
import { Werkfeld } from '../werkfeld/werkfeld';
import { Gloeckchen } from './Gloeckchen';
import { Haken } from './Haken';
import { NAHBLICK } from './nahblick';
import { Schnitt } from './Schnitt';
import type { Aufgabenteil, Tisch } from './teil';
import './terrariumspiel.css';

/** Die Aufgabe trägt ihr Spiel im Feld `art`; welches es ist, weiß der Übersetzer hier nicht mehr. */
const TEILE = { schnitt: Schnitt, haken: Haken, gloeckchen: Gloeckchen } as unknown as Readonly<Record<TerrariumArt, ComponentType<Aufgabenteil<Knackaufgabe>>>>;
/** So lange ruckt das Feld nach einem Fehler, und so weit (Sekunden, Einheiten). */
const RUCK = { dauer: 0.4, weit: 9 } as const;
/** Ab hier (0 bis 1) wird der Balken gelb und dann rot. */
const LAUT = { gelb: 0.5, rot: 0.78 } as const;

export interface TerrariumspielProps {
  stelle: Knackstelle;
  /** Die Serverzeit, wie sie gerade auf dem Bildschirm steht. */
  zeit: () => number;
  schicke: (zug: KnackZug) => number;
  onAbbrechen: () => void;
  /** Eine Schallwelle ist unterwegs und fände ihn hier. */
  horcht?: boolean;
  guete?: Guete;
  /** Bekommt das Werkfeld, sobald es steht, und null, wenn es wieder weg ist. Muss über alle Aufrufe dieselbe Funktion bleiben. */
  haenge?(w: Werkfeld | null): void;
}

export function Terrariumspiel({ stelle, zeit, schicke, onAbbrechen, horcht = false, guete = 'niedrig', haenge }: TerrariumspielProps): ReactNode {
  const schickt = useRef(schicke), [, zeichne] = useReducer((n: number) => n + 1, 0);
  schickt.current = schicke;
  /** Einen Takt nach, wie bei den Karten: Der Server wertet keinen Zug für später als seinen letzten Takt. */
  const uhr = useCallback(() => zeit() - DT, [zeit]), uhrzeit = useRef(uhr);
  uhrzeit.current = uhr;
  const buch = useMemo(() => new Knackbuch((zug) => schickt.current(zug)), []);
  // Schon beim Zeichnen, nicht danach: Sonst stünde für ein Bild noch die alte Aufgabe da.
  useMemo(() => buch.sicht(stelle, uhr()), [buch, stelle, uhr]);
  const { spiel } = buch, bild = buch.bild(uhr())!, { aufgabe, fertig, gesperrt } = bild, art = aufgabe.art as TerrariumArt, Teil = TEILE[art];

  const fehler = useRef(0), laut = useRef<{ k: number; ruf: Ruf }>({ k: 0, ruf: 'daneben' }), ruckt = useRef(-1), [ruf, setzeRuf] = useState<{ wort: Ruf } | null>(null);
  const [sanft] = useState(() => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  const zeige = useCallback((r: Regung): Regung => {
    if (r === 'gut') fuehle('erfuellt');
    if (r === 'fehler') { fehler.current++; setzeRuf({ wort: laut.current.ruf }); if (!sanft) ruckt.current = jetzt(); }
    if (r) zeichne();
    return r;
  }, [sanft]);

  const liegt = useTasten(() => undefined, () => undefined, onAbbrechen);
  const tisch = useMemo((): Tisch => {
    const um = (): number => uhrzeit.current();
    let letztes: Knackbild | null = null;
    return {
      // Kommt mitten im Zeichnen schon die nächste Aufgabe, sieht diese noch einmal ihren eigenen letzten Stand.
      bild() { const b = buch.spiel === spiel ? buch.bild(um()) : null; return b ? (letztes = b) : letztes!; },
      zeit: um,
      frei: () => da.current && buch.spiel === spiel && buch.frei(um()),
      tu: (zug) => zeige(buch.zug(zug, zug.um)),
      sammle: (zug) => zeige(buch.sammle(zug, zug.um)),
      fehler: () => fehler.current,
      richtung() { const { x, y } = pfeile(liegt), l = Math.max(1, Math.hypot(x, y)); return { x: x / l, y: y / l, stick: liegt.stick.x !== 0 || liegt.stick.y !== 0 }; },
      laut(k, ruf) { laut.current = { k, ruf }; },
    };
  }, [buch, spiel, liegt, zeige]);

  /** Solange die Kamera noch unterwegs ist, zählt kein Finger: Man sähe nicht, was er tut. */
  const da = useRef(false), [, kommtAn] = useState(0), ab = useRef<{ spiel: string; um: number } | null>(null);
  if (ab.current?.spiel !== spiel) { ab.current = { spiel, um: jetzt() + (sanft ? 0 : ab.current ? NAHBLICK.weiter : NAHBLICK.hin) }; da.current = sanft; }

  const flaeche = useRef<HTMLDivElement>(null), seiten = useSeiten(flaeche), hoch = istHoch(seiten), balken = useRef<HTMLElement>(null);
  const werk = useMemo(() => new Werkfeld(art, hoch, guete), [art, hoch, guete]);
  useLayoutEffect(() => { haenge?.(werk); return () => { haenge?.(null); werk.entsorgen(); }; }, [werk, haenge]);
  useEffect(() => { fuehle('halten'); return () => { liegt.unten.clear(); }; }, [liegt, spiel]);
  const gezeigt = useRef('');
  gezeigt.current = `${gesperrt} ${fertig}`;
  useBilder((um) => {
    if (!da.current && um >= ab.current!.um) { da.current = true; kommtAn((n) => n + 1); }
    werk.zeit(um);
    zeige(buch.schritt(uhr()));
    const { k } = laut.current, b = buch.bild(uhr())!, b2 = balken.current!, stand = `${b.gesperrt} ${b.fertig}`;
    b2.style.transform = `scaleX(${(b.gesperrt ? 1 : k).toFixed(3)})`;
    b2.dataset.laut = b.gesperrt || k > LAUT.rot ? 'rot' : k > LAUT.gelb ? 'gelb' : 'leise';
    // Das Ende der Sperre soll man sofort sehen, nicht erst mit der nächsten Sicht.
    if (gezeigt.current !== stand) { gezeigt.current = stand; zeichne(); }
    if (ruckt.current < 0) return;
    const s = (um - ruckt.current) / RUCK.dauer, weit = Math.max(0, 1 - s) * RUCK.weit;
    werk.ruecke(Math.sin(s * 21) * weit, Math.cos(s * 17) * weit * 0.3);
    if (s >= 1) ruckt.current = -1;
  });

  const offen = da.current && !gesperrt && !fertig;
  const annahme = useMemo((): Werkstatt => ({ offen, beginnt: () => undefined, feld: werk.lage.feld, werk, blick: durchblick(art, seiten), seiten, sanft }), [offen, werk, art, seiten, sanft]);
  return (
    <div ref={flaeche} className="skm skt" data-spiel={art} data-gesperrt={gesperrt || undefined} data-fertig={fertig || undefined} role="group" aria-label={t(`schuhkarton.jagd.knack.${art}`)}>
      <Annahme.Provider value={annahme}><Teil key={spiel} aufgabe={aufgabe} tisch={tisch} /></Annahme.Provider>
      <div className="skm-leiste">
        <div className="skm-warnrand" data-an={gesperrt || undefined} />
        <div className="skm-kopf" data-fertig={fertig || undefined}>
          <div>{!gesperrt && <small>{t('schuhkarton.jagd.knack.leise')}</small>}<p role="status">{t(`schuhkarton.jagd.knack.${gesperrt ? 'fehler.' : ''}${art}`)}</p></div>
          <span className="skm-punkte" aria-hidden="true">{Array.from({ length: stelle.riegel }, (_, i) => <i key={i} data-an={i < stelle.auf + Number(fertig) || undefined} />)}</span>
          <span className="skt-laut" aria-hidden="true"><i ref={balken} /></span>
        </div>
        <Patzer ruf={ruf} />
        <span className="skk-ab skt-ab">
          <button type="button" data-ruft={horcht || undefined} {...beimDruck(() => { fuehle('druck'); onAbbrechen(); })}><Kreuzbild /><b>{t('schuhkarton.jagd.knack.abbrechen')}</b><Zeichen griff="abbrechen" /></button>
        </span>
      </div>
    </div>
  );
}
