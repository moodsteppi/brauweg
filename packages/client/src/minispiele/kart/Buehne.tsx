/**
 * Die 3D-Bühne des Pinguin-Kartrennens (Strecke 2.0, 06.12.2026).
 *
 * **Golf-Welten wiederverwenden** (Robin, 06.12.2026: Strecken in den
 * Golf-Welten): Kacheln, Panorama, Licht und Modelle kommen aus
 * `golf/neu/kurse3d.ts` und `stoffe.tsx`. Neu gebaut ist, was es dort nicht
 * gibt — die Teile stehen unter `buehne/`:
 *
 * - `Strassenbau` — Fahrbahn je Belag, Tunnel, Wehrgang, Brücken, Wasser,
 *   Startbogen, Turbofelder, Schanzen, Aufwind
 * - `Deko` — Stroh, Häuserzeile, Burgmauer, Türme, Bäume (als Scharen)
 * - `Weide`, `Festschmuck`, `Rand` — Kuhweide, Wimpel und Fahnen, Blumenbüsche und Feldzaun
 * - `Bewegtes` — Item-Würfel, Fallgitter, Fässer, Heuwagen
 * - `Items` — Schneebälle, Ölflecken, Quallen, Wolken, Schild, Wirbel
 * - `Karts` — Karts, Fahrer, Funken, Gleitschirm, Rettungsmöwe
 * - `Kamera` — Kamera und fester Takt (1/60 s, höchstens sechs Nachholschritte)
 * - `Wolkenwelt` — die ganze Welt der Wolkeninsel (statt Deko, Weide, Festschmuck, Rand)
 * - `Buchtwelt` — ebenso die Piratenbucht: Inselboden, Meer, Hafen, Strand, Dschungel, Totenkopffelsen
 * - `Bergwelt` — ebenso das Bergwerk: Tal und Massiv, Schlucht, Stollen, Kaverne mit Glutgrube, Lorenbahn, Bergdorf
 * - `Hofwelt` — ebenso Sofies Bauernhof: Hofebene und Bachtal, Bergscheune mit Heuboden über der Remise, Kuhstall, Silos
 * - `Marktwelt` — ebenso der Weihnachtsmarkt: Häuserschlucht, drehende Pyramide, Lebkuchenhaus, Eisplatz, Dachsteg
 * - `Gletscherwelt` — ebenso der Eisberg-Gletscher: Iglu-Dorf, Schollenbrücke, Gletscher mit Spalten, Kristallhöhle, Eisrutsche
 * - `Goettingenwelt` — ebenso Göttingen: Brauweg mit der Zentrale, Freibad, Kiessee, Wall als Damm, Altstadt, Palmenhaus
 *
 * **Eine Leinwand, Scharen statt Kopien** (CLAUDE.md, „Context Lost").
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { DefaultLoadingManager, NeutralToneMapping, PerspectiveCamera } from 'three';

import { Hindernisse, Wuerfel } from './buehne/Bewegtes';
import { Deko } from './buehne/Deko';
import { Festschmuck } from './buehne/Festschmuck';
import { ABENDROT, BERGLUFT, BURG_ABEND, GeteilteSicht, Glanzlicht, LANDLUFT, POLARNACHT, SOMMERTAG, SPAETSOMMER, WINTERABEND, WOLKENTAG } from './buehne/Glanzlicht';
import { ABEND } from './buehne/abend';
import { Abenddaemmer } from './buehne/Abendlicht';
import { BUCHT_KURS, Buchtwelt } from './buehne/Buchtwelt';
import { Bergwelt } from './buehne/Bergwelt';
import { Hofwelt } from './buehne/Hofwelt';
import { Goettingenwelt } from './buehne/Goettingenwelt';
import { Marktwelt } from './buehne/Marktwelt';
import { eisHorizont, Gletscherwelt, Polarlicht } from './buehne/Gletscherwelt';
import { type Anzeigestand, type Steuerung } from './buehne/gemeinsam';
import { Himmel, Wolken } from './buehne/Himmel';
import { BurgAufsteller } from './buehne/Burgkulisse';
import { Kulissenring } from './buehne/Kulisse';
import { Items } from './buehne/Items';
import { Rand } from './buehne/Rand';
import { Kamera, Takt } from './buehne/Kamera';
import { Geist } from './buehne/Geist';
import { Karts, useFigur } from './buehne/Karts';
import { Strassenbau } from './buehne/Strassenbau';
import { WeideDeko } from './buehne/Weide';
import { Wolkenwelt } from './buehne/Wolkenwelt';
import { Leistungswaechter } from './buehne/Leistung';
import { QUALITAET } from './buehne/qualitaet';
import { KartKlang } from './klang';
import { useLademitschnitt } from './vorladen';

/** Panorama der Bucht: erster Streifen vom Golf-Kurs, zweiter mit dem Fischerdorf auf einer Insel (nur Kart). */
// Seit 07.12. abends: offenes Meer mit nur winzigen Inseln weit draußen. Vorher stand das Golf-Panorama mit dem
// Fischerdorf dahinter; über dem Wasser wirkten die gemalten Häuser zum Greifen nah, und ihr dunkelblaues Meer stieß
// hart an das türkise 3D-Wasser (Robin). Beide Bilder sind so beschnitten, dass der Horizont auf 0,353 liegt.
const BUCHT_STREIFEN = ['/kart/bucht/kulisse/meer-1.webp', '/kart/bucht/kulisse/meer-2.webp'] as const;
/** Farbe des 3D-Wassers an der Naht zum Panorama (gemessen am Bild, mit Dunst); dahin läuft das gemalte Meer aus. */
const BUCHT_MEER = '#657473';
const BERG_STREIFEN = ['/kart/berg/kulisse/panorama-1.webp', '/kart/berg/kulisse/panorama-2.webp'] as const;
const BERG_RING = ['/kart/berg/kulisse/ring-1.webp', '/kart/berg/kulisse/ring-2.webp'] as const;
// Burghof: eigenes Bauernland-Panorama ohne See (das alte Golf-Panorama hatte einen dunkelblauen See, der hart an
// das hellblaue 3D-Wasser stieß, Robin 07.12.) und davor ein Ring aus Hügeln mit Kapelle, Mühle und Fachwerkhof.
const BURG_STREIFEN = ['/kart/burg/kulisse/panorama-1.webp', '/kart/burg/kulisse/panorama-2.webp'] as const;
const BURG_RING = ['/kart/burg/kulisse/ring-1.webp'] as const;
// Sofies Hof: eigenes Bauernland ohne Burg (die Märchenburg des Burghofs stand sonst über dem Bauernhof), davor
// kein Hügelring (der des Burghofs trägt kleine Burgen).
const HOF_STREIFEN = ['/kart/hof/kulisse/panorama-1.webp', '/kart/hof/kulisse/panorama-2.webp'] as const;
// Weihnachtsmarkt: verschneite Hügel mit Tannenwald, Burg und Stadtmauer in der blauen Stunde — dahinter verliert
// sich die Altstadt, statt am Rand der Häuser aufzuhören.
const MARKT_STREIFEN = ['/kart/markt/kulisse/panorama-1.webp', '/kart/markt/kulisse/panorama-2.webp'] as const;
// Eisberg-Gletscher: Gletscherwände, Tafeleisberge und Fjordberge im Polarlicht — das Band aus Presseis unten
// deckt die Naht zwischen dem 3D-Meer und dem gemalten Horizont.
const EIS_STREIFEN = ['/kart/eis/kulisse/panorama-1.webp', '/kart/eis/kulisse/panorama-2.webp'] as const;
// Göttingen: Dächer der Altstadt, Kirchtürme und dahinter die bewaldeten Hügel mit der Plesse — Sommerhimmel.
const GOE_STREIFEN = ['/kart/goettingen/kulisse/panorama-1.webp', '/kart/goettingen/kulisse/panorama-2.webp'] as const;
// Wolkeninsel: ein Ring schwebender Inseln über gemalten Wolken; das 3D-Wolkenmeer (−26) schneidet durch dessen
// Wolkenband, so geht das gemalte Meer ohne Kante ins echte über.
const WOLKE_RING = ['/kart/wolke/kulisse/ring-1.webp'] as const;
import type { Rennen } from './rennen';

export type { Anzeigestand, Steuerung };

/** Hängt den Kartklang an das Bild: liest das Rennen, spielt Änderungen, räumt beim Verlassen auf. */
function Klang({ rennen, laeuft, hoerer }: { rennen: React.RefObject<Rennen>; laeuft: boolean; hoerer?: readonly number[] | undefined }): null {
  // BroRemote: Am Fernseher klingen die Motoren aller Menschen im geteilten Bild, nicht nur der von Fahrer 1.
  const schluessel = hoerer?.join(',') ?? '';
  // eslint-disable-next-line react-hooks/exhaustive-deps -- am Schlüssel, nicht am Feld (CLAUDE.md: Effekte an Schlüssel hängen)
  const wache = useMemo(() => new KartKlang(hoerer), [schluessel]);
  useEffect(() => {
    // `anmelden` auch nach einem `beenden` derselben Wache (StrictMode hängt Effekte zweimal ein).
    wache.anmelden();
    const sicht = (): void => wache.pause(document.hidden);
    document.addEventListener('visibilitychange', sicht);
    return () => {
      document.removeEventListener('visibilitychange', sicht);
      wache.beenden();
    };
  }, [wache]);
  useFrame(() => wache.takt(rennen.current, laeuft));
  return null;
}

/**
 * Offene Abrufe aller Lader ohne eigenen Manager (GLTFLoader, TextureLoader — also jedes Modell und jedes Bild der
 * Welten). Beim Laden des Moduls angemeldet, nicht erst in `Geladen`: Die Welten fangen im selben Durchgang an zu
 * laden, deren Abrufe wären sonst nie gezählt worden. Ein Fehler meldet three als `itemError` UND `itemEnd`.
 */
let offeneAbrufe = 0;
let begonneneAbrufe = 0;
let beendeteAbrufe = 0;
/** Bisher begonnene und beendete Abrufe — für den Ladebalken (`Ladebild` in Rennbild.tsx), der sich beim Öffnen den Stand merkt. */
export const abrufstand = (): { begonnen: number; beendet: number } => ({ begonnen: begonneneAbrufe, beendet: beendeteAbrufe });
if (typeof window !== 'undefined') {
  const m = DefaultLoadingManager;
  const start = m.itemStart.bind(m);
  const ende = m.itemEnd.bind(m);
  m.itemStart = (url: string): void => {
    offeneAbrufe += 1;
    begonneneAbrufe += 1;
    start(url);
  };
  m.itemEnd = (url: string): void => {
    offeneAbrufe = Math.max(0, offeneAbrufe - 1);
    beendeteAbrufe += 1;
    ende(url);
  };
}
/** So lange wartet `Geladen` höchstens auf die letzten Abrufe — ein hängender Abruf darf das Rennen nicht aufhalten. */
const LADEN_HOECHSTENS = 12;

/**
 * Meldet einmal, dass die Bühne wirklich zeichnet. Online darf man erst dann
 * „Bereit!“ tippen (06.12.2026: Niklas' Bühne lud noch, er war schon bereit,
 * das Rennen ging ohne ihn los). Zehn Bilder statt eines: Das erste Bild
 * kommt oft, bevor die Shader übersetzt sind, und dann hängt es noch einmal.
 *
 * Und erst, wenn nichts mehr lädt (0,4 s lang kein offener Abruf): Daran hängt auch der Start-Kameraflug. Nach zehn
 * Bildern lud Sofies Hof noch alle Modelle, der Überblick zeigte die halbe Karte leer, und bei „Los“ wuchsen die
 * Bäume erst nach (Robin, 09.12.2026: „bei der Rundfahrt ist die halbe Map nicht geladen“).
 */
function Geladen({ onGeladen }: { onGeladen: () => void }): null {
  const bilder = useRef(0);
  const ruhig = useRef(0);
  const zeit = useRef(0);
  const gemeldet = useRef(false);
  useFrame((_, dt) => {
    if (gemeldet.current) return;
    bilder.current += 1;
    zeit.current += Math.min(dt, 0.25);
    ruhig.current = offeneAbrufe === 0 ? ruhig.current + dt : 0;
    if (bilder.current >= 10 && (ruhig.current > 0.4 || zeit.current > LADEN_HOECHSTENS)) {
      gemeldet.current = true;
      onGeladen();
    }
  });
  return null;
}

export function KartBuehne({
  rennen,
  steuerung,
  onStand,
  laeuft,
  vorspann = false,
  onGeladen,
  geteilt,
}: {
  rennen: React.RefObject<Rennen>;
  steuerung: React.RefObject<Steuerung>;
  onStand: (s: Anzeigestand) => void;
  laeuft: boolean;
  /** Vor dem Start der Kameraflug über die Strecke (Kamera.tsx, `START_FLUG`). */
  vorspann?: boolean;
  /** Die Bühne zeichnet (einmal, nach den ersten Bildern). */
  onGeladen?: (() => void) | undefined;
  /** BroRemote am Fernseher: je Eintrag ein Ausschnitt, der diesem Fahrerindex folgt. */
  geteilt?: readonly number[] | undefined;
}): React.JSX.Element {
  const strecke = rennen.current.strecke;
  // Geladen = alles da: Daran hängen „Bereit!“ (online) und der Start des Kameraflugs.
  const [bereit, setBereit] = useState(false);
  const meldeGeladen = useRef(onGeladen);
  meldeGeladen.current = onGeladen;
  const geladen = useCallback(() => {
    setBereit(true);
    meldeGeladen.current?.();
  }, []);
  // Was diese Strecke lädt, merkt sich das Gerät fürs Vorladen in der nächsten Suche (vorladen.ts).
  useLademitschnitt(strecke.plan.kennung);
  const figur = useFigur();
  const mitte = useMemo<[number, number]>(() => {
    let x = 0;
    let z = 0;
    for (const p of strecke.proben) {
      x += p.x;
      z += p.z;
    }
    return [x / strecke.proben.length, z / strecke.proben.length];
  }, [strecke]);
  // Das Bergwerk reicht mit der Passstraße bis 372 aus der Mitte — weiter als das Panorama (360): Auf der Passhöhe
  // fuhr man sonst durch die gemalten Felder. Dort steht es 150 hinter dem fernsten Punkt (Sichtweite 1000: 372 + 522 bleibt darunter).
  const fernster = useMemo(() => {
    let weit = 0;
    for (const p of strecke.proben) weit = Math.max(weit, Math.hypot(p.x - mitte[0], p.z - mitte[1]));
    return weit;
  }, [strecke, mitte]);
  // Seit dem Kulissenring (07.12.) noch weiter hinaus: Der Ring steht 110 hinter dem fernsten Punkt (näher stand
  // eine bemalte Felswand wie ein Vorhang über der Abfahrt), das Panorama 100 dahinter.
  const panoramaWeit = strecke.plan.welt === 'berg' ? Math.min(950 - fernster, Math.max(360, fernster + 210)) : 360;
  // Burghof: Der Ring steht auf dem Geländekamm (Gelaende.tsx, r 215–345), der seinen Fuß verdeckt; das Panorama
  // 90 dahinter, damit beide beim Fahren gegeneinander wandern.
  const burgRing = Math.max(335, fernster + 80);
  // Jede Welt hat ihr eigenes Licht und ihre eigene Kulisse; Fahrbahn, Karts und Items teilen alle.
  const wolke = strecke.plan.welt === 'wolke';
  const bucht = strecke.plan.welt === 'bucht';
  const berg = strecke.plan.welt === 'berg';
  // Nacht gibt es bisher nur im Burghof: als eigene Spielart „Burghof bei Nacht“ (in der Lobby die Tageszeit
  // unter der Burghof-Kachel) oder auf der Probe-Seite mit `?abend` (abend.ts).
  const nacht = ABEND || !!strecke.plan.nacht;
  const hof = strecke.plan.welt === 'hof';
  const markt = strecke.plan.welt === 'markt';
  const goettingen = strecke.plan.welt === 'goettingen';
  const gletscher = strecke.plan.welt === 'gletscher';
  const s = wolke ? WOLKENTAG : bucht ? ABENDROT : berg ? BERGLUFT : hof ? SPAETSOMMER : markt ? WINTERABEND : gletscher ? POLARNACHT : goettingen ? SOMMERTAG : nacht ? BURG_ABEND : LANDLUFT;
  // Sichtweite: Göttingen reicht bis 470 aus der Mitte, das Panorama steht damit 640 weit. Vom Rand der Strecke lag
  // die Gegenseite des Zylinders über 1000 entfernt, und die Kamera schnitt dort Löcher in den Horizont, durch die
  // der blanke Himmel schien (erste Probe, 09.12.). Die anderen Welten bleiben bei 1000.
  const sicht = goettingen ? Math.max(1000, fernster + burgRing + 150) : 1000;
  const anzahl = geteilt?.length ?? 0;
  const kameras = useMemo(() => Array.from({ length: anzahl }, () => new PerspectiveCamera(60, 1, 0.3, sicht)), [anzahl, sicht]);
  return (
    <Canvas
      // Qualitätsstufe (G6): dpr höchstens 1,5, Schatten je nach Gerät; der Leistungswächter senkt bei Bedarf weiter.
      shadows={QUALITAET.schatten > 0 ? 'soft' : false}
      dpr={[1, QUALITAET.dpr]}
      camera={{ fov: 70, near: 0.3, far: sicht, position: [0, 5, 10] }}
      // Neutral statt ACES: ACES entsättigt helle Flächen, das Bild wirkte milchig (Robin, 06.12.2026).
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: NeutralToneMapping, toneMappingExposure: s.belichtung }}
    >
      <color attach="background" args={[s.himmel.horizont]} />
      <fog attach="fog" args={[s.dunst.farbe, s.dunst.von, s.dunst.bis]} />
      <Glanzlicht rennen={rennen} s={s} geteilt={!!geteilt} />
      {s.nacht && <Abenddaemmer nacht={s.nacht} />}
      {geteilt && <GeteilteSicht rennen={rennen} s={s} kameras={kameras} fahrer={geteilt} />}
      <Leistungswaechter />
      {/* Bucht: gemaltes offenes Meer; die Horizontlinie (0,353 im Bild) liegt auf Augenhöhe, das gemalte Meer
          darunter läuft in die Farbe des 3D-Wassers aus (Himmel.tsx, `meer`). */}
      {bucht ? (
        <Himmel mitte={mitte} abend={s.himmel} kurs={BUCHT_KURS} horizont={0.353} toenen={0.25} streifen={BUCHT_STREIFEN} meer={BUCHT_MEER} />
      ) : berg ? (
        // Bergwerk: eigenes, schon abendlich gemaltes Alpenpanorama statt des Bauernlands vom Burghof (Robin, 07.12.:
        // „im Hintergrund dasselbe Panorama wie im Burghof“), davor der gemalte Ring mit Felsflanken und Fördertürmen.
        <>
          <Himmel mitte={mitte} abend={s.himmel} radius={panoramaWeit} toenen={0.2} streifen={BERG_STREIFEN} />
          <Kulissenring mitte={mitte} radius={fernster + 110} streifen={BERG_RING} hoehe={75} fuss={-10} />
        </>
      ) : gletscher ? (
        // Eisberg: Das Panorama steht hinter dem Meer, wo es endet (`eisHorizont`); davor treiben die Eisberge
        // der Welt, darüber wehen die Polarlichter.
        <>
          <Himmel mitte={mitte} abend={s.himmel} radius={eisHorizont(strecke, mitte)} toenen={0.15} streifen={EIS_STREIFEN} />
          <Polarlicht mitte={mitte} />
        </>
      ) : wolke ? (
        <>
          <Himmel mitte={mitte} abend={s.himmel} panorama={false} radius={panoramaWeit} />
          {/* Zwei Ringe, verschieden groß und gegeneinander gedreht: Mit einem allein stand am Horizont eine gleichmäßige
              Reihe gleicher Inseln. Der nähere 200 hinter dem fernsten Punkt, damit die fernen 3D-Inseln (bis ~410 aus der
              Mitte) und die Wolkenburg davor stehen; der fernere bleibt unter der Sichtweite 1000. */}
          <Kulissenring mitte={mitte} radius={fernster + 200} streifen={WOLKE_RING} hoehe={140} fuss={-26 - 140 * 0.14} />
          <Kulissenring mitte={mitte} radius={fernster + 330} streifen={WOLKE_RING} hoehe={190} fuss={-26 - 190 * 0.14} versatz={1.3} />
        </>
      ) : (
        <>
          <Himmel mitte={mitte} abend={s.himmel} radius={burgRing + 90} toenen={0.2} streifen={hof ? HOF_STREIFEN : markt ? MARKT_STREIFEN : goettingen ? GOE_STREIFEN : BURG_STREIFEN} />
          {/* Der Hügelring des Burghofs trägt kleine Burgen — am Hof und am Markt steht das Panorama allein. */}
          {!hof && !markt && !goettingen && <Kulissenring mitte={mitte} radius={burgRing} streifen={BURG_RING} hoehe={80} fuss={-6} />}
        </>
      )}
      <Wolken mitte={mitte} tief={wolke} />
      <Strassenbau strecke={strecke} />
      {wolke ? (
        <Wolkenwelt strecke={strecke} mitte={mitte} rennen={rennen} />
      ) : bucht ? (
        <Buchtwelt strecke={strecke} mitte={mitte} rennen={rennen} />
      ) : strecke.plan.welt === 'berg' ? (
        <Bergwelt strecke={strecke} mitte={mitte} rennen={rennen} />
      ) : strecke.plan.welt === 'hof' ? (
        <Hofwelt strecke={strecke} mitte={mitte} rennen={rennen} />
      ) : markt ? (
        <Marktwelt strecke={strecke} mitte={mitte} rennen={rennen} />
      ) : gletscher ? (
        <Gletscherwelt strecke={strecke} mitte={mitte} rennen={rennen} />
      ) : goettingen ? (
        <Goettingenwelt strecke={strecke} mitte={mitte} rennen={rennen} />
      ) : (
        <>
          <Deko strecke={strecke} rennen={rennen} abend={!!s.nacht} />
          <WeideDeko strecke={strecke} />
          <Festschmuck strecke={strecke} />
          <Rand strecke={strecke} />
          <BurgAufsteller strecke={strecke} mitte={mitte} ring={burgRing} />
        </>
      )}
      <Wuerfel rennen={rennen} />
      <Hindernisse rennen={rennen} />
      <Items rennen={rennen} />
      <Karts rennen={rennen} figur={figur} />
      <Geist rennen={rennen} />
      {/* Keine Scheinwerfer an den Karts mehr, auf keiner Strecke: Robin, 09.12.2026: „das licht der autos auf allen
          maps raus das macht die maps nur komisch hell“ (Glühpunkte, Lichtbalken und Fleck vor jedem Kart). Die
          Laternen und Lichterketten der Welten tragen den Abend allein. `Scheinwerfer` bleibt in Abendlicht.tsx liegen. */}
      {geteilt ? geteilt.map((f, i) => <Kamera key={i} rennen={rennen} laeuft={laeuft} fahrer={f} kamera={kameras[i]} />) : <Kamera rennen={rennen} laeuft={laeuft} vorspann={vorspann} losfliegen={bereit} />}
      <Takt rennen={rennen} steuerung={steuerung} onStand={onStand} laeuft={laeuft} />
      {/* Nach dem Takt, damit der Klang den frisch gerechneten Stand liest. */}
      <Klang rennen={rennen} laeuft={laeuft} hoerer={geteilt} />
      <Geladen onGeladen={geladen} />
    </Canvas>
  );
}
