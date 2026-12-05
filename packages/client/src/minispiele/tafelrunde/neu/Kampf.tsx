/**
 * Der Kampf in TafelrundeNeu — die Arena hochkant aus `arenaReihen`, mit
 * Lebensbalken samt Schildanteil, Manabalken, Sternen und den Effekten von
 * Faehigkeiten und Marken.
 *
 * ES WIRD NICHTS GERECHNET. Die Uhr nimmt die faelligen Ereignisse vom
 * Protokoll (`spieleBisNeu` in abspielen.ts, darunter `wendeAn` der alten
 * Anzeige) und zeichnet, was dasteht. Volles Mana kommt aus der Sicht
 * (`faehigkeiten`), das aktuelle aus jedem Treffer (`manaWer`/`manaZiel`),
 * und beim `faehigkeit`-Ereignis faellt der Balken auf null.
 *
 * DIE UHR: `requestAnimationFrame` treibt sie, neu gezeichnet wird aber nur,
 * wenn ein Ereignis faellig war oder eine Viertelsekunde um ist (Effekte und
 * Zustaende laufen ab). Die Bildfolgen der Figuren schiebt der Takt direkt am
 * Element — dieselbe Ueberlegung wie in der alten Kampfanzeige: Ein Bildwechsel ist
 * keine Aenderung des Kampfes.
 *
 * DER NULLPUNKT gilt fuer die ganze Runde (`nullpunkt`), nicht fuer den
 * gezeigten Kampf: Wer oben einen Mitspieler antippt, sieht dessen Kampf an
 * der Stelle, an der er gerade ist, und nicht von vorn. Wer mitten im Kampf
 * verbindet, springt per `startVersatz` an die richtige Stelle.
 */

import { type ReactNode, useEffect, useRef, useState } from 'react';

import { type Bildstand, type Kampftakt, bildstand, blattVersatz, gleitenMs, zellWeite } from '../bildfolge';
import {
  type Kampfpaarung,
  type Seite,
  gezeichneterPlatz,
  meineSeite,
  startVersatz,
} from '../kampfbericht';
import type { Einheit, Faehigkeit } from '../sicht';
import { einheitName, tz } from '../text';
import { rastermass, wabenLage } from '../zuege';
import {
  type AbspielstandNeu,
  type FigurNeu,
  anfangsstandNeu,
  manaAnteil,
  spieleBisNeu,
  zustandAktiv,
} from './abspielen';
import type { Schauplatz } from '../../../figuren3d/grafik-neu';
import { spiele } from '../../../klang';
import { Arenabild, Raster } from './Feld';
import { Effektbild, Figur, Sterne, uiHintergrund } from './grafik';
import { Geschossbild, type Punkt, Trefferzahlbild, geschosseIm, zahlenIm } from './Geschosse';
import { KAMPFTON_ABSTAND_MS, kampfton } from './klaenge';
import { useZoom } from './zoom';
import stil from './neu.module.css';

/** Wie lange nach dem letzten Ereignis die Uhr noch laeuft (Ausblenden, Effekte). */
const NACHLAUF_MS = 1500;

/** Wie oft hoechstens neu gezeichnet wird, wenn kein Ereignis faellig war. */
const ZEICHENTAKT_MS = 250;

function naechstesBild(tick: () => void): () => void {
  if (typeof window.requestAnimationFrame === 'function') {
    const h = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(h);
  }
  const h = window.setTimeout(tick, 16);
  return () => window.clearTimeout(h);
}

/** Das Blatt einer Figur auf ihr Bild schieben — nur `transform`, kein Umbruch. */
function bildSchieben(el: HTMLImageElement, stand: Bildstand): void {
  const versatz = blattVersatz(stand);
  if (el.style.transform !== versatz) el.style.transform = versatz;
  const weite = String(zellWeite(stand));
  const kasten = el.parentElement;
  if (kasten && kasten.style.getPropertyValue('--tr-zellweite') !== weite) {
    kasten.style.setProperty('--tr-zellweite', weite);
  }
}

/**
 * Lebensbalken mit Schildanteil — beides als Anteil am hoechsten Leben.
 *
 * Seit dem 28.11.2026 in einem gemalten Messingrahmen (`uiBild('balken')`),
 * als `border-image` UEBER der Fuellung (Stylesheet, `::after`): So bleiben
 * die runden Kappen bei 40 px Breite rund, und die Fuellung laeuft bis unter
 * die Kappen statt eine Kappenbreite davor zu enden. Die Fuellung steckt
 * deshalb in einem eigenen Innenteil, das sie an die Rundung schneidet.
 */
export function Lebensbalken({
  leben,
  hoechstes,
  schild,
  seite,
}: {
  leben: number;
  hoechstes: number;
  schild: number;
  seite: 'unten' | 'oben';
}): React.JSX.Element {
  const anteil = hoechstes > 0 ? Math.max(0, Math.min(1, leben / hoechstes)) : 0;
  // Der Schild steht RECHTS neben dem Leben und wird am Balkenende gekappt —
  // ein Schild ueber das volle Leben hinaus ist trotzdem sichtbar, nur voll.
  const schildAnteil = hoechstes > 0 ? Math.max(0, Math.min(1 - anteil, schild / hoechstes)) : 0;
  return (
    <span className={stil.lebensbalken} data-seite={seite} aria-hidden="true" {...uiHintergrund('balken', '--tn-balken')}>
      <span className={stil.lebensInnen}>
        <i className={stil.leben} style={{ width: `${anteil * 100}%` }} />
        {schildAnteil > 0 && (
          <i className={stil.schildanteil} style={{ left: `${anteil * 100}%`, width: `${schildAnteil * 100}%` }} />
        )}
      </span>
    </span>
  );
}

/** Manabalken — nur fuer Einheiten mit aktiver Faehigkeit. */
export function Manabalken({ anteil, voll }: { anteil: number; voll: boolean }): React.JSX.Element {
  return (
    <span className={stil.manabalken} data-voll={voll ? '' : undefined} aria-hidden="true">
      <i style={{ width: `${anteil * 100}%` }} />
    </span>
  );
}

interface Anzeige {
  readonly stand: AbspielstandNeu;
  readonly zeitMs: number;
  readonly fuer: string;
}

export function Kampf({
  kampf,
  ich,
  zeigt,
  arenaReihen,
  brettSpalten,
  zeitraffer,
  schrittMs,
  katalog,
  faehigkeiten,
  frist,
  nameVon,
  lebenVon,
  verblasst,
  rundeBisMs = 0,
  schauplatz,
  nachEnde,
}: {
  /** Der abzuspielende Kampf (der eigene oder der eines angetippten Sitzes). */
  kampf: Kampfpaarung | null;
  ich: number | null;
  /** Aus wessen Sicht gezeichnet wird — seine Seite steht unten. */
  zeigt: number | null;
  arenaReihen: number;
  brettSpalten: number;
  zeitraffer: number;
  schrittMs: number;
  katalog: Record<string, Einheit>;
  faehigkeiten: Record<string, Faehigkeit | null>;
  frist: number | null;
  nameVon: (sitz: number) => string;
  /** Die Leben eines Sitzes fuer das Namensschild; ohne Angabe nur Name und Truppen. */
  lebenVon?: (sitz: number) => number | null;
  verblasst?: boolean;
  /**
   * Wie lange der laengste Kampf der Runde dauert. Bis dahin laeuft die Uhr
   * weiter, auch wenn der gezeigte Kampf schon vorbei ist — sonst wuesste das
   * Rundenende nicht, welche Paare noch kaempfen (Robin, 27.11.2026: „wirkt
   * wie ein ewig langer Ladebildschirm").
   */
  rundeBisMs?: number;
  /** Fuer die gemalte Arena hinter dem Feld (`Arenabild`); ohne Angabe keine. */
  schauplatz?: Schauplatz;
  /** Was nach dem Ende ueber der Arena steht (das Rundenende), mit dem Stand der Uhr. */
  nachEnde?: (ende: { sieger: Seite | null; seite: Seite | null; schaden: number; zeitMs: number }) => ReactNode;
}): React.JSX.Element | null {
  const bericht = kampf?.bericht ?? null;
  const schluessel = kampf && bericht ? `${kampf.a}:${kampf.b}:${bericht.saat}` : null;
  const takt: Kampftakt = { zeitraffer, schrittMs };
  const [ruhig] = useState<boolean>(
    () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const blaetter = useRef(new Map<number, HTMLImageElement>());
  const zoom = useZoom();
  const quelle = useRef(bericht);
  quelle.current = bericht;
  /* Fuer die Kampfklaenge: Katalog und Verblassen ueber Refs, weil die Uhr
     am Schluessel des Kampfes haengt und nicht neu startet. */
  const tonWissen = useRef({ katalog, verblasst });
  tonWissen.current = { katalog, verblasst };
  const nullpunkt = useRef<number | null>(null);
  const [gemeldet, setAnzeige] = useState<Anzeige | null>(null);
  const anzeige: Anzeige | null =
    gemeldet && gemeldet.fuer === schluessel
      ? gemeldet
      : bericht && schluessel
        ? { stand: anfangsstandNeu(bericht), zeitMs: 0, fuer: schluessel }
        : null;

  useEffect(() => {
    if (schluessel === null) return;
    const b = quelle.current;
    if (!b) return;
    const jetzt = Date.now();
    if (nullpunkt.current === null) nullpunkt.current = jetzt - startVersatz(b.dauerMs, frist, jetzt);
    let stand = anfangsstandNeu(b);
    let letzterTakt = -1;
    /* Bis wohin die Klaenge gespielt sind. Beim ersten Bild auf die Startzeit
       gesetzt: Wer spaet dazukommt, soll nicht alles Verpasste auf einmal
       hoeren. */
    let gehoertBis: number | null = null;
    let letzterTon = 0;
    let lebt = true;
    let anhalten = (): void => {};
    // Die Uhr laeuft bis zum Ende der RUNDE, nicht nur des gezeigten Kampfes.
    const schluss = Math.max(b.dauerMs, rundeBisMs) + NACHLAUF_MS;
    const tick = (): void => {
      if (!lebt) return;
      const zeitMs = Math.max(0, Math.min(Date.now() - nullpunkt.current!, schluss));
      const neu = spieleBisNeu(stand, b, zeitMs);
      if (gehoertBis === null) gehoertBis = zeitMs;
      else if (zeitMs > gehoertBis) {
        const { katalog: kat, verblasst: blass } = tonWissen.current;
        const jetztMs = Date.now();
        if (blass) gehoertBis = zeitMs;
        /* Gedrosselt bleibt `gehoertBis` stehen: Die Ereignisse warten bis zum
           naechsten freien Bild und konkurrieren dann mit den neuen — sonst
           verschluckte ein Treffer den Tod 30 ms spaeter (codex, 03.12.). */
        else if (jetztMs - letzterTon >= KAMPFTON_ABSTAND_MS) {
          const von = gehoertBis;
          gehoertBis = zeitMs;
          const frisch = b.ereignisse.filter((e) => e.zeitMs > von && e.zeitMs <= zeitMs);
          const einheitVon = (id: number): Einheit | undefined => {
            const f = neu.figuren.find((x) => x.id === id);
            return f ? kat[f.einheitId] : undefined;
          };
          const ton = frisch.length > 0 ? kampfton(frisch, einheitVon) : null;
          if (ton) {
            letzterTon = jetztMs;
            spiele(ton.name, ton.lautstaerke);
          }
        }
      }
      const zeichentakt = Math.floor(zeitMs / ZEICHENTAKT_MS);
      if (neu !== stand || zeichentakt !== letzterTakt) {
        stand = neu;
        letzterTakt = zeichentakt;
        setAnzeige({ stand: neu, zeitMs, fuer: schluessel });
      }
      for (const f of stand.figuren) {
        const el = blaetter.current.get(f.id);
        if (el) bildSchieben(el, bildstand(f, zeitMs, takt, ruhig));
      }
      if (zeitMs >= schluss) return;
      anhalten = naechstesBild(tick);
    };
    anhalten = naechstesBild(tick);
    return () => {
      lebt = false;
      anhalten();
    };
    // Am Schluessel des Kampfes, nicht am Bericht-Objekt (CLAUDE.md).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schluessel]);

  if (!kampf || !bericht || !anzeige) return null;

  const seite = meineSeite(kampf, zeigt);
  const ichSeite = meineSeite(kampf, ich);
  const gedreht = seite === 1;
  const unten: Seite = seite ?? 0;
  const felder = arenaReihen * brettSpalten;
  const mass = rastermass(arenaReihen, brettSpalten);
  const sitzVon = (s: Seite): number => (s === 0 ? kampf.a : kampf.b);
  const beschriftung = (s: Seite): string => {
    const name = s === ichSeite ? tz('leiste.du') : nameVon(sitzVon(s));
    return s === 1 && kampf.geist ? tz('kampf.abbildVon', { name }) : name;
  };
  const stehende = (s: Seite): number => anzeige.stand.figuren.filter((f) => f.seite === s && !f.tot).length;
  const gesamt = (s: Seite): number => bericht.start.filter((f) => f.seite === s).length;
  const oben: Seite = unten === 0 ? 1 : 0;
  const wimpelOben = uiHintergrund('wimpel', '--tn-wimpel');
  const wimpelUnten = uiHintergrund('wimpel-blau', '--tn-wimpel');
  /*
   * Die Namensschilder in den Ecken (seit dem 05.12.2026, Robin nach dem
   * Vorbild): der Gegner oben links, die eigene Seite unten rechts — klein,
   * damit sie der Arena nichts nehmen. Name auf dem Wimpel (rot oben, blau
   * unten; ohne Bild farbige Schrift), daneben die Leben des Spielers und ein
   * Balken, wie viele seiner Truppen noch stehen. Der Satz „x von y stehen"
   * bleibt fuer Vorlesegeraete.
   */
  const schild = (s: Seite, lage: 'oben' | 'unten'): React.JSX.Element => {
    const stehen = stehende(s);
    const von = gesamt(s);
    // Ein Abbild (Geist) hat keine eigenen Leben, die hier zaehlen.
    const leben = s === 1 && kampf.geist ? null : (lebenVon?.(sitzVon(s)) ?? null);
    return (
      <div className={stil.kampfSeite} data-lage={lage}>
        <strong {...(lage === 'oben' ? wimpelOben : wimpelUnten)}>{beschriftung(s)}</strong>
        <span className={stil.kampfZeile}>
          {leben !== null && (
            <span className={stil.kampfLeben}>
              <span aria-hidden="true">♥</span> {leben}
            </span>
          )}
          <span
            className={stil.kampfStaerke}
            style={{ '--anteil': von > 0 ? stehen / von : 0 } as React.CSSProperties}
            role="img"
            aria-label={tz('kampf.stehen', { stehen, gesamt: von })}
          />
        </span>
      </div>
    );
  };
  /* Die Mitte einer Figur in Prozent der Arena — Start und Ziel der Geschosse. */
  const mitteVon = (id: number): Punkt | null => {
    const f = anzeige.stand.figuren.find((x) => x.id === id);
    if (!f) return null;
    const p = gezeichneterPlatz(f.platz, felder, gedreht);
    const lage = wabenLage(mass, Math.floor(p / brettSpalten), p % brettSpalten);
    return { x: lage.links + mass.wabenBreite / 2, y: lage.oben + mass.wabenHoehe / 2 };
  };
  const geschosse = ruhig
    ? []
    : geschosseIm(bericht, anzeige.stand.figuren, katalog, anzeige.zeitMs, ZEICHENTAKT_MS);
  const zahlen = zahlenIm(bericht, anzeige.zeitMs, ZEICHENTAKT_MS);

  return (
    <section
      className={stil.kampf}
      data-verblasst={verblasst ? '' : undefined}
      role="group"
      aria-label={tz('kampf.titel')}
    >
      {schild(oben, 'oben')}
      {/* Der Rahmen faengt die Finger fuers Zoomen und Verschieben (zoom.ts),
          die Arena darin wird verschoben und vergroessert. */}
      <div className={stil.arenaRahmen} data-gezoomt={zoom.stand.skala > 1 ? '' : undefined} {...zoom.rufe}>
        <div
          ref={zoom.arena}
          className={stil.arena}
          style={{ '--verhaeltnis': mass.seitenverhaeltnis, ...zoom.stil } as React.CSSProperties}
        >
          {schauplatz && <Arenabild schauplatz={schauplatz} art="ganz" />}
          {/* Das Raster nur als Hauch: Im Kampf ist es Orientierung, nicht Bedienung. */}
          <Raster reihen={arenaReihen} spalten={brettSpalten} klasse={stil.arenaRaster} />
          {anzeige.stand.figuren.map((f) => (
            <Kampffigur
              blicktLinks={blicktLinks(f.blick, anzeige.zeitMs, (platz) => {
                const p = gezeichneterPlatz(platz, felder, gedreht);
                return wabenLage(mass, Math.floor(p / brettSpalten), p % brettSpalten).links;
              })}
              key={f.id}
              f={f}
              einheit={katalog[f.einheitId]}
              voll={faehigkeiten[f.einheitId]?.art === 'aktiv' ? faehigkeiten[f.einheitId]!.mana : null}
              zeitMs={anzeige.zeitMs}
              lage={wabenLage(mass, Math.floor(gezeichneterPlatz(f.platz, felder, gedreht) / brettSpalten), gezeichneterPlatz(f.platz, felder, gedreht) % brettSpalten)}
              breite={mass.wabenBreite}
              hoehe={mass.wabenHoehe}
              reihe={Math.floor(gezeichneterPlatz(f.platz, felder, gedreht) / brettSpalten)}
              seite={f.seite === unten ? 'unten' : 'oben'}
              gleitenMs={gleitenMs(takt)}
              effekte={anzeige.stand.effekte.filter((x) => x.figur === f.id)}
              gib={(el) => {
                if (el) blaetter.current.set(f.id, el);
                else blaetter.current.delete(f.id);
              }}
            />
          ))}
          {geschosse.map((g) => {
            const von = mitteVon(g.wer);
            const nach = mitteVon(g.ziel);
            if (!von || !nach) return null;
            return (
              <Geschossbild
                key={`${schluessel}:${g.nr}`}
                geschoss={g}
                von={von}
                nach={nach}
                zeitMs={anzeige.zeitMs}
                verhaeltnis={mass.seitenverhaeltnis}
              />
            );
          })}
          {zahlen.map((z) => {
            const mitte = mitteVon(z.ziel);
            if (!mitte) return null;
            // Ueber dem Kopf, wo der Lebensbalken sitzt.
            const ort = { x: mitte.x, y: mitte.y - mass.wabenHoehe * 0.45 };
            return <Trefferzahlbild key={`${schluessel}:z${z.nr}`} zahl={z} ort={ort} zeitMs={anzeige.zeitMs} />;
          })}
        </div>
      </div>
      {schild(unten, 'unten')}
      {anzeige.stand.ende &&
        nachEnde?.({
          sieger: anzeige.stand.ende.sieger,
          seite: ichSeite,
          schaden: anzeige.stand.ende.sieger === null ? 0 : bericht.schaden,
          zeitMs: anzeige.zeitMs,
        })}
    </section>
  );
}

/**
 * Wie lange eine Figur zur Seite schaut, nachdem sie gelaufen ist oder
 * geschlagen hat. Danach wieder nach vorn — sonst blieb sie nach dem ersten
 * Schritt fuer den Rest des Kampfs seitlich stehen (Robin, 28.11.2026). Gut
 * ein Schritt lang: lang genug, dass man den Schlag zur Seite sieht, kurz
 * genug, dass die Arena nicht voller Seitenansichten steht.
 */
export const BLICK_MS = 900;

/**
 * Schaut die Figur nach links? Aus ihrem letzten Blick (`FigurNeu.blick`),
 * gemessen an der GEZEICHNETEN Lage — bei gedrehter Arena ist links und rechts
 * vertauscht. null: kein frischer Blick oder senkrecht (gleiche Spalte), dann
 * schaut sie nach vorn (ungespiegelt, wie die Bildfolgen gerendert sind).
 */
function blicktLinks(
  blick: FigurNeu['blick'],
  zeitMs: number,
  links: (platz: number) => number,
): boolean | null {
  if (!blick || zeitMs - blick.ab > BLICK_MS) return null;
  const dx = links(blick.nach) - links(blick.von);
  if (Math.abs(dx) < 0.01) return null;
  return dx < 0;
}

function Kampffigur({
  blicktLinks: links,
  f,
  einheit,
  voll,
  zeitMs,
  lage,
  breite,
  hoehe,
  reihe,
  seite,
  gleitenMs: gleiten,
  effekte,
  gib,
}: {
  /** Siehe `blicktLinks`; null heisst nach vorn, fuer beide Seiten gleich. */
  blicktLinks: boolean | null;
  f: FigurNeu;
  einheit: Einheit | undefined;
  voll: number | null;
  zeitMs: number;
  lage: { links: number; oben: number };
  breite: number;
  hoehe: number;
  reihe: number;
  seite: 'unten' | 'oben';
  gleitenMs: number;
  effekte: AbspielstandNeu['effekte'];
  gib: (el: HTMLImageElement | null) => void;
}): React.JSX.Element {
  const mana = manaAnteil(f.mana, voll);
  const name = einheit ? einheitName(einheit) : f.einheitId;
  return (
    <div
      className={stil.kampfFigur}
      data-seite={seite}
      data-tot={f.tot ? '' : undefined}
      data-betaeubt={zustandAktiv(f, 'betaeubt', zeitMs) ? '' : undefined}
      data-langsam={zustandAktiv(f, 'langsam', zeitMs) ? '' : undefined}
      data-brand={zustandAktiv(f, 'brand', zeitMs) ? '' : undefined}
      data-kampfgeist={zustandAktiv(f, 'kampfgeist', zeitMs) ? '' : undefined}
      data-panzer={zustandAktiv(f, 'panzer', zeitMs) || zustandAktiv(f, 'schildwall', zeitMs) ? '' : undefined}
      data-wirkt={f.faehigkeitAb !== null && zeitMs - f.faehigkeitAb < 500 ? '' : undefined}
      style={
        {
          left: `${lage.links}%`,
          top: `${lage.oben}%`,
          width: `${breite}%`,
          height: `${hoehe}%`,
          zIndex: 10 + reihe,
          '--gleiten': `${gleiten}ms`,
        } as React.CSSProperties
      }
      aria-label={tz('kampf.figur', {
        name,
        stufe: f.stufe,
        zustand: f.tot ? tz('kampf.gefallen') : tz('kampf.leben', { leben: f.leben, hoechstes: f.hoechstesLeben }),
      })}
    >
      {!f.tot && (
        <span className={stil.kampfKopf}>
          <Sterne stufe={f.stufe} klasse={stil.kampfSterne} />
          <Lebensbalken leben={f.leben} hoechstes={f.hoechstesLeben} schild={f.schild} seite={seite} />
          {mana !== null && <Manabalken anteil={mana} voll={mana >= 1} />}
        </span>
      )}
      {einheit && <Figur einheit={einheit} klasse={stil.arenaFigur} spiegeln={links ?? false} gib={gib} />}
      {effekte.map((x) => (
        <Effektbild key={x.schluessel} name={x.name} wirker={x.wirker} />
      ))}
    </div>
  );
}
