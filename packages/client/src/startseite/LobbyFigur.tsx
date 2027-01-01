import { useEffect, useRef, useState } from 'react';

import {
  BLATT_KANTE,
  BLATT_SPALTEN,
  BLATT_ZEILEN,
  fussVon,
  blattVon,
  buehnenBlattVon,
  hatTeile,
  rasterVon,
  teilBlattVon,
  teilBuehnenBlattVon,
  LEINWAND_2D,
  TEILE_2D,
  TEILE_IM_BILD_2D,
  bild2D,
  pose2D,
  teilBild2D,
  TEILE,
  type Emote,
  type Figur,
  type Teil,
} from './lobby';
import { type Kulisse, kulissenFigur, useBildstand } from './kulisse';
import { pinguinNeu } from './pinguin-schalter';

/** Bühnenblätter, die schon geladen sind — ein zweites Mal blitzt nichts. */
const geladen = new Set<string>();

/**
 * Das scharfe Bühnenblatt, sobald die Figur größer steht, als das normale
 * Blatt hergibt (Zelle mal Gerätepixel). Bis es geladen ist, bleibt das
 * normale Blatt stehen: lieber kurz weich als kurz leer.
 */
function useBuehnenBlatt(element: React.RefObject<HTMLSpanElement | null>, urls: readonly string[] | null): boolean {
  // Ein Schlüssel statt des Felds: Das Feld ist bei jedem Zeichnen neu.
  const schluessel = urls?.join('|') ?? '';
  const url = urls?.[0] ?? null;
  const [gross, setGross] = useState(false);
  const [, setGeladen] = useState(0);

  useEffect(() => {
    const el = element.current;
    if (!url || !el || typeof ResizeObserver === 'undefined') return;
    const pruefe = (): void => {
      // 1,25: knapp darüber sieht man den Unterschied noch nicht, und das
      // große Blatt kostet Ladezeit.
      setGross(el.getBoundingClientRect().height * (window.devicePixelRatio || 1) > BLATT_KANTE * 1.25);
    };
    pruefe();
    const beobachter = new ResizeObserver(pruefe);
    beobachter.observe(el);
    return () => beobachter.disconnect();
  }, [element, url]);

  useEffect(() => {
    if (!schluessel || !gross) return;
    let aktiv = true;
    // Körper und Teile zusammen: Ein scharfer Körper unter weicher Kappe sähe
    // nach Fehler aus, also erst umschalten, wenn alle da sind.
    for (const u of schluessel.split('|')) {
      if (geladen.has(u)) continue;
      const bild = new Image();
      bild.onload = () => {
        geladen.add(u);
        if (aktiv) setGeladen((n) => n + 1);
      };
      bild.src = u;
    }
    return () => {
      aktiv = false;
    };
  }, [schluessel, gross]);

  return !!schluessel && gross && schluessel.split('|').every((u) => geladen.has(u));
}


/**
 * Ein Lobby-Pinguin als Bildfolge: ein Blatt je Figur, eine Zeile je Emote.
 *
 * **Bildfolgen statt Live-3D.** Bis zu acht Figuren mit eigener Bewegung auf
 * einer Bühne, am Handy, neben dem ganzen Hub: Eine WebGL-Leinwand dafür
 * kostete Akku und einen Kontext (CLAUDE.md, „Context Lost“). Die Blätter
 * sind aus echten 3D-Modellen gerendert und sehen genauso aus.
 *
 * Gezeichnet wird über `background-position` in Prozent, damit die Figur jede
 * Größe annehmen kann — die Bühne skaliert sie mit der Gruppe.
 *
 * Eine Bewegung ohne Schleife läuft einmal und meldet sich dann über
 * `onFertig`; der Aufrufer schaltet zurück auf `stand`.
 */
export function LobbyFigur({
  figur,
  emote,
  onFertig,
  hoehe,
  standbild: standbildWunsch,
  teile = [],
  kulisse = null,
}: {
  figur: Figur;
  emote: Emote;
  onFertig?: () => void;
  /** CSS-Höhe der Figur (z. B. `42cqh`); die Breite folgt dem Raster. */
  hoehe: string;
  /** Nur ein Bild zeigen (Emote-Rad): das wievielte, 0–1 der Folge. */
  standbild?: number;
  /** Angezogene Teile (Kappe, Brille, Münze) — wirken nur beim neuen Grundpinguin. */
  teile?: readonly Teil[];
  /** Die Welt, in der die Figur steht (kulisse.ts): Hat sie eigene Blätter, gelten die. */
  kulisse?: Kulisse | null;
}): React.JSX.Element {
  const flach = pose2D(figur, emote);
  if (flach) return <Figur2D figur={figur} emote={emote} pose={flach} hoehe={hoehe} onFertig={onFertig} standbild={standbildWunsch !== undefined} teile={teile} />;
  return <Figur3D figur={figur} emote={emote} onFertig={onFertig} hoehe={hoehe} standbild={standbildWunsch} teile={teile} kulisse={kulisse} />;
}

/**
 * Die gemalte 2D-Figur (Tom, 01.12.2026 — 3D-Renderings gingen nicht, der
 * Kalender sollte in den Store). Je Pose ein Standbild; bewegt wird mit CSS
 * (`startgruppe.css`, `.sg-figur-2d`): ein Emote hüpft bzw. wippt für die
 * Dauer seines Rasters und meldet sich dann wie die 3D-Folge über `onFertig`.
 * Die Teile liegen als ganze Ebenen darüber — der Kopf steht in jeder Pose an
 * derselben Stelle (Bestellung, Regel 3); beim Verbeugen nicht, dann ohne Teile.
 */
function Figur2D({
  figur,
  emote,
  pose,
  hoehe,
  onFertig,
  standbild,
  teile,
}: {
  figur: Figur;
  emote: Emote;
  pose: Emote;
  hoehe: string;
  onFertig?: () => void;
  standbild: boolean;
  teile: readonly Teil[];
}): React.JSX.Element {
  const fertig = useRef(onFertig);
  fertig.current = onFertig;
  const raster = rasterVon(emote);
  useEffect(() => {
    if (standbild || emote === 'stand' || raster.schleife) return;
    const uhr = window.setTimeout(() => fertig.current?.(), raster.sekunden * 1000);
    return () => window.clearTimeout(uhr);
  }, [emote, standbild, raster]);
  const ebenen = [
    // Nur der Grundpinguin trägt Teile. Ohne `?pinguin=neu` (App, Produktion) trägt er
    // Kappe, Brille und Münze fest — im alten 3D-Blatt eingebrannt —, also hier alle drei.
    ...(figur === 'basis' && pose !== 'verbeugen' && !TEILE_IM_BILD_2D
      ? (pinguinNeu ? teile : TEILE).filter((t) => TEILE_2D.includes(t)).map(teilBild2D)
      : []),
    bild2D(figur, pose),
  ];
  return (
    <span
      className="sg-figur sg-figur-2d"
      data-emote={standbild ? 'stand' : emote}
      aria-hidden="true"
      style={{
        height: hoehe,
        aspectRatio: String(LEINWAND_2D.breite / LEINWAND_2D.hoehe),
        backgroundImage: ebenen.map((u) => `url(${u})`).join(', '),
        backgroundSize: '100% 100%',
        backgroundRepeat: 'no-repeat',
        marginBottom: `calc(${hoehe} * ${(LEINWAND_2D.fuss - 1).toFixed(3)})`,
        ['--sg-dauer' as string]: `${raster.sekunden}s`,
      }}
    />
  );
}

function Figur3D({
  figur,
  emote,
  onFertig,
  hoehe,
  standbild: standbildWunsch,
  teile = [],
  kulisse,
}: {
  figur: Figur;
  emote: Emote;
  onFertig?: () => void;
  hoehe: string;
  standbild?: number;
  teile?: readonly Teil[];
  kulisse: Kulisse | null;
}): React.JSX.Element {
  const raster = rasterVon(emote);
  // In einer Kulisse mit eigenen Figuren gibt es nur das scharfe Blatt je Bewegung. Lädt das einer Bewegung
  // noch, steht die Figur so lange in derselben Welt still, und die Bewegung beginnt erst mit ihrem Blatt.
  const eigenes = kulissenFigur(kulisse, figur, emote);
  const eigenesStand = useBildstand(eigenes);
  const ruhig = kulissenFigur(kulisse, figur, 'stand');
  const ruhigStand = useBildstand(ruhig);
  const wartet = eigenesStand === 'laedt' && !!eigenes;
  // Im Stand steht der Pinguin still (Robin, 29.11.2026: das leichte Dauerwippen wirkte „längender“) —
  // bewegt wird er nur, wenn er ein Emote spielt.
  const standbild = standbildWunsch ?? (emote === 'stand' ? 0 : undefined);
  const [bild, setBild] = useState(() => (standbild === undefined ? 0 : Math.min(raster.bilder - 1, Math.round(standbild * (raster.bilder - 1)))));
  const fertig = useRef(onFertig);
  const element = useRef<HTMLSpanElement>(null);
  // Oben liegt, was zuerst steht: die Münze über der Brille über der Kappe
  // spielt keine Rolle (sie berühren sich nicht), aber alle über dem Körper.
  const getragen = hatTeile(figur) ? teile : [];
  const koerperScharf = eigenes && eigenesStand !== 'fehlt' ? null : buehnenBlattVon(figur, emote);
  const scharf = useBuehnenBlatt(element, koerperScharf ? [koerperScharf, ...getragen.map((t) => teilBuehnenBlattVon(t, emote))] : null);
  fertig.current = onFertig;

  useEffect(() => {
    if (wartet) return;
    if (standbild !== undefined) {
      setBild(Math.min(raster.bilder - 1, Math.round(standbild * (raster.bilder - 1))));
      return;
    }
    setBild(0);
    const takt = (raster.sekunden * 1000) / raster.bilder;
    let nr = 0;
    const uhr = window.setInterval(() => {
      nr += 1;
      if (nr >= raster.bilder) {
        if (raster.schleife) nr = 0;
        else {
          window.clearInterval(uhr);
          fertig.current?.();
          return;
        }
      }
      setBild(nr);
    }, takt);
    return () => window.clearInterval(uhr);
  }, [emote, figur, raster, standbild, wartet]);

  const gemalt = eigenes && eigenesStand === 'da' ? { url: eigenes, raster, bild: Math.min(bild, raster.bilder - 1) } : ruhig && ruhigStand === 'da' && wartet ? { url: ruhig, raster: rasterVon('stand'), bild: 0 } : null;
  if (gemalt) {
    return (
      <span
        ref={element}
        className="sg-figur"
        data-kulisse={kulisse}
        aria-hidden="true"
        style={{
          height: hoehe,
          aspectRatio: String(gemalt.raster.weite),
          backgroundImage: `url(${gemalt.url})`,
          backgroundSize: `${gemalt.raster.bilder * 100}% 100%`,
          backgroundPosition: `${gemalt.raster.bilder <= 1 ? 0 : (gemalt.bild / (gemalt.raster.bilder - 1)) * 100}% 0%`,
          marginBottom: `calc(${hoehe} * ${(fussVon(figur) - 1).toFixed(3)})`,
        }}
      />
    );
  }

  // Zelle in Blatteinheiten (Zellhöhe = 1).
  const zellBreite = raster.weite;
  const x = bild * zellBreite;
  const y = raster.zeile;
  // background-position in %: Versatz / (Blattgröße − Ausschnitt).
  const px = BLATT_SPALTEN - zellBreite <= 0 ? 0 : (x / (BLATT_SPALTEN - zellBreite)) * 100;
  const py = BLATT_ZEILEN - 1 <= 0 ? 0 : (y / (BLATT_ZEILEN - 1)) * 100;
  // Das Bühnenblatt ist nur EINE Zeile: die Bilder dieser Bewegung nebeneinander.
  const zeileX = raster.bilder <= 1 ? 0 : (bild / (raster.bilder - 1)) * 100;
  return (
    <span
      ref={element}
      className="sg-figur"
      aria-hidden="true"
      style={{
        height: hoehe,
        aspectRatio: String(zellBreite),
        // Mehrere Hintergründe mit EINER Größe und EINER Lage: Teile und
        // Körper liegen im selben Raster, ein Wert gilt für alle Ebenen.
        ...(scharf && koerperScharf
          ? {
              backgroundImage: [...getragen.map((t) => teilBuehnenBlattVon(t, emote)), koerperScharf].map((u) => `url(${u})`).join(', '),
              backgroundSize: `${raster.bilder * 100}% 100%`,
              backgroundPosition: `${zeileX}% 0%`,
            }
          : {
              backgroundImage: [...getragen.map(teilBlattVon), blattVon(figur)].map((u) => `url(${u})`).join(', '),
              backgroundSize: `${(BLATT_SPALTEN / zellBreite) * 100}% ${BLATT_ZEILEN * 100}%`,
              backgroundPosition: `${px}% ${py}%`,
            }),
        // Die Füße stehen im Blatt nicht am Zellrand, sondern bei FUSS — so
        // tief rückt die Figur nach unten, damit sie auf der Linie steht.
        marginBottom: `calc(${hoehe} * ${(fussVon(figur) - 1).toFixed(3)})`,
      }}
    />
  );
}
