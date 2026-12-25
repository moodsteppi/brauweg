/**
 * Pinguin-Kartrennen in BroRemote: Der Fernseher (PC) rechnet und zeigt das
 * Rennen, die Handys sind nur Lenkräder (Robin, 06.12.2026: „man spielt am
 * Fernseher mit dem PC, und die Handys sind Controller; Ultra direkt am PC").
 *
 * - Geteilter Bildschirm: jeder Mensch sein eigener Ausschnitt mit eigener
 *   Kamera (Buehne `geteilt`). Eine gemeinsame Kamera auf den Führenden ließe
 *   alle anderen blind fahren.
 * - Freie Plätze bis sechs füllen Bots auf, wie im Online-Rennen.
 * - Eingaben: `steuerung` vom Handy (x = Lenken, Tasten drift/bremse/item).
 *   Das Item zündet an der Flanke (Taste neu gedrückt), weil der Controller
 *   gehaltene Tasten alle 150 ms wiederholt.
 * - Fällt ein Handy weg, übernimmt ein Bot sein Kart, bis es wieder da ist.
 * - Controller am Fernseher (Robin, 07.12.2026): In der Lobby per A
 *   beigetreten, fahren sie wie ein Handy mit — eigener Ausschnitt, eigenes
 *   Kart. Gelesen werden sie hier je Bild (eingabe/pads.ts), nicht über den
 *   Raum: Sie hängen am Fernseher selbst.
 * - Der Raum (broremote-kern) setzt die Strecke in den Seed: Rest durch 4 —
 *   0 Burghof, 1 Wolkeninsel, 2 Piratenbucht, 3 Bergwerk.
 */

import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { Aktion, KartPrivat, Privat, Spieler } from '@brauweg/broremote-kern';

import type { EingabeEmpfang } from '../building/BauArena';
import { kartVomPad, padNachIndex, usePadSchleife } from '../../eingabe/pads';
import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import { KartBuehne, type Steuerung } from '../../minispiele/kart/Buehne';
import { ausschnitte } from '../../minispiele/kart/buehne/Glanzlicht';
import { ItemBild } from '../../minispiele/kart/ItemBild';
import type { Item } from '../../minispiele/kart/items';
import { klangWecken } from '../../minispiele/kart/klang';
import { streckenName } from '../../minispiele/kart/namen';
import { rundeVon } from '../../minispiele/kart/physik';
import { onlineRennen, plaetze, type Rennen, type Startplatz } from '../../minispiele/kart/rennen';
import { Ergebnisliste, zeilenAusRennen, zeitText } from '../../minispiele/kart/Rennbild';
import { KART_FARBEN } from '../../minispiele/kart/sicht';
import { baueStrecke } from '../../minispiele/kart/strecke';
import { STRECKEN } from '../../minispiele/kart/strecken';
import { BROREMOTE_STRECKEN } from '../../minispiele/kart/streckewunsch';
import { pcZoom } from '../../pc-gross';
import stil from '../../minispiele/kart/kart.module.css';
import arena from './arena.module.css';
import { Uebersicht } from './Uebersicht';

/** So viele Karts stehen am Start; was die Menschen nicht belegen, fahren Bots. */
const FELD = 6;
/** Handy-Stand alle 250 ms — wie Building; der Raum erlaubt 80 Nachrichten je Sekunde. */
const PRIVAT_MS = 250;
/** Notbremse: Hängt jemand fest (Handy weg, kein Bot-Ersatz möglich), endet das Rennen trotzdem. */
const HOECHSTENS_S = 6 * 60;
/** Darunter (Layout-Pixel) passen Name, Platz, Runde und Item nicht mehr nebeneinander: Die Tafel wird zweizeilig. */
const SCHMAL = 560;

type Eigenschaften = {
  id: string; seed: number; spieler: Spieler[]; verbunden: boolean;
  eingaben: MutableRefObject<EingabeEmpfang | null>; privat(id: string, p: Privat): void; zurLobby(): void;
  /** Controller am Fernseher (Gamepad-Index), in der Lobby per A beigetreten. */
  pads?: readonly number[];
};

/** Wer ein Kart lenkt: ein Handy aus dem Raum oder ein Controller am Fernseher (`pad`). */
type Teilnehmer = { id: string; name: string; pad?: number };

/** Reihenfolge der Strecken im Seed; die Lobby schickt den Index als `karte`. */
const SEED_STRECKEN = BROREMOTE_STRECKEN;
/** Die Strecke zum Seed, so wie der Raum sie hineingelegt hat (Rest durch 3, siehe broremote-kern). */
export function streckeZumSeed(seed: number): (typeof SEED_STRECKEN)[number] {
  return SEED_STRECKEN[(seed >>> 0) % SEED_STRECKEN.length]!;
}

const RUHE: Steuerung = { lenken: 0, drift: false, bremse: false, zurueck: false, zuenden: false };

export default function KartArena(p: Eigenschaften): React.JSX.Element {
  const werte = useRef(p);
  werte.current = p;
  // Die Menschen in der Reihenfolge beim Start: Sitz i = Fahrer i, auch wenn später jemand die Verbindung verliert.
  const menschen = useRef<Teilnehmer[]>([
    ...p.spieler.filter((s) => !s.bot).map((s) => ({ id: s.id, name: s.name })),
    ...(p.pads ?? []).map((pad, n) => ({ id: `pad:${pad}`, name: `Controller ${n + 1}`, pad })),
  ].slice(0, 4)).current;
  // Die Menschen starten hinten wie im Solo-Rennen: Die Kamera hängt 7,8 hinter dem Kart, die Reihen
  // liegen 5,5 auseinander — wer vorne steht, hat sonst beim Countdown den Helm des Hintermanns im Bild.
  const feld = Math.max(FELD, menschen.length);
  const sitze = useRef(menschen.map((_, m) => feld - menschen.length + m)).current;
  const rennen = useRef<Rennen>(null as unknown as Rennen);
  if (!rennen.current) {
    const strecke = baueStrecke(STRECKEN[streckeZumSeed(p.seed)]!);
    const plaetzeListe: Startplatz[] = Array.from({ length: feld }, (_, i) => {
      const m = menschen[sitze.indexOf(i)];
      // Bots heißen „Bot N" (Robin, 05.12.: Namen nur für Auffüller der Online-Suche).
      return { name: m ? m.name : `Bot ${i + 1}`, farbe: KART_FARBEN[i % KART_FARBEN.length]!, figur: 'basis', bot: !m };
    });
    const r = onlineRennen(strecke, plaetzeListe, sitze[0] ?? 0);
    // Je Fahrer ein Platz, Bots ohne Eintrag (das Rennen liest `eingaben[fahrerIndex]`).
    r.eingaben = plaetzeListe.map((pl) => (pl.bot ? undefined : { eingabe: { lenken: 0, drift: false, bremse: false }, zuenden: false }));
    rennen.current = r;
  }
  const itemVorher = useRef<boolean[]>(menschen.map(() => false));
  const hupeVorher = useRef<boolean[]>(menschen.map(() => false));
  const steuerung = useRef<Steuerung>({ ...RUHE });
  const [, setTick] = useState(0);
  const [ende, setEnde] = useState(false);
  const sichten = sitze;
  const [groesse, setGroesse] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const neu = (): void => setGroesse({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', neu);
    // R3F misst die Leinwand über das Fenster; einmal anstoßen, sonst bleibt sie beim ersten Öffnen leer (CLAUDE.md).
    const anstoss = setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
    klangWecken();
    return () => {
      window.removeEventListener('resize', neu);
      clearTimeout(anstoss);
    };
  }, []);

  // Eingaben der Handys in die Tabelle des Rennens.
  useEffect(() => {
    p.eingaben.current = (id: string, a: Aktion) => {
      const i = menschen.findIndex((m) => m.id === id);
      const h = rennen.current.eingaben?.[sitze[i] ?? -1];
      if (i < 0 || !h) return;
      if (a.art === 'steuerung') {
        h.eingabe.lenken = Math.max(-1, Math.min(1, a.x));
        h.eingabe.drift = a.tasten.includes('drift');
        h.eingabe.bremse = a.tasten.includes('bremse');
        const item = a.tasten.includes('item');
        if (item && !itemVorher.current[i]) h.zuenden = true;
        itemVorher.current[i] = item;
      } else if (a.art === 'reset') {
        h.eingabe.lenken = 0;
        h.eingabe.drift = false;
        h.eingabe.bremse = false;
        itemVorher.current[i] = false;
      }
    };
    return () => {
      p.eingaben.current = null;
    };
  }, [p.eingaben, menschen, sitze]);

  // Wer die Verbindung verliert, wird für die Zeit zum Bot — ein stehendes Kart wäre ein Hindernis für alle.
  useEffect(() => {
    menschen.forEach((m, i) => {
      if (m.pad !== undefined) return;
      const da = p.spieler.some((s) => s.id === m.id && s.verbunden);
      const f = rennen.current.fahrer[sitze[i]!];
      if (f) f.bot = !da;
    });
  }, [p.spieler, menschen, sitze]);

  // Handy-Stand und Rennende.
  useEffect(() => {
    let ausgeliefert = false;
    const takt = setInterval(() => {
      const r = rennen.current;
      const platz = plaetze(r);
      const alleImZiel = sitze.every((sitz) => r.fahrer[sitz]!.kart.ziel !== null);
      const fertig = alleImZiel || r.zeit > HOECHSTENS_S;
      menschen.forEach((m, i) => {
        // Ein Controller hat kein Handy, das etwas anzeigen könnte.
        if (m.pad !== undefined) return;
        const sitz = sitze[i]!;
        const f = r.fahrer[sitz]!;
        const k = f.kart;
        const kart: KartPrivat = {
          phase: fertig ? 'ende' : r.zeit < 0 ? 'countdown' : k.ziel !== null ? 'ziel' : 'rennen',
          countdown: Math.max(0, Math.min(9, Math.ceil(-r.zeit))),
          platz: Math.min(8, platz[sitz] ?? 1),
          runde: Math.min(9, rundeVon(k, r.strecke)),
          runden: Math.min(9, r.strecke.plan.runden),
          item: f.kreisel > 0 ? 'kreisel' : (f.item ?? ''),
          spielerzahl: Math.min(8, r.fahrer.length),
          ...(fertig ? { gewonnen: platz[sitz] === 1 } : {}),
        };
        werte.current.privat(m.id, { kart });
      });
      if (fertig && !ausgeliefert) {
        ausgeliefert = true;
        // Kurz ausrollen lassen, dann die Wertung.
        setTimeout(() => setEnde(true), 2500);
      }
    }, PRIVAT_MS);
    return () => clearInterval(takt);
  }, [menschen, sitze]);

  // Controller je Bild in die Tabelle des Rennens. Fehlt einer (Akku leer), fährt ein Bot, bis er zurück ist.
  usePadSchleife(menschen.some((m) => m.pad !== undefined), () => {
    menschen.forEach((m, i) => {
      if (m.pad === undefined) return;
      const sitz = sitze[i]!;
      const f = rennen.current.fahrer[sitz];
      const h = rennen.current.eingaben?.[sitz];
      if (!f || !h) return;
      const pad = padNachIndex(m.pad);
      f.bot = !pad;
      if (!pad) return;
      const k = kartVomPad(pad);
      h.eingabe.lenken = k.lenken;
      h.eingabe.drift = k.drift;
      h.eingabe.bremse = k.bremse;
      if (k.item && !itemVorher.current[i]) h.zuenden = true;
      itemVorher.current[i] = k.item;
      // Hupe (L3): an der Flanke, die Bühne spielt sie mit dem Klang dieses Fahrers (hupe.ts).
      if (k.hupe && !hupeVorher.current[i]) h.hupen = true;
      hupeVorher.current[i] = !!k.hupe;
    });
  });

  const r = rennen.current;
  const platz = plaetze(r);
  const teile = ausschnitte(sichten.length, groesse.w, groesse.h);
  const frei = sichten.length === 3 ? ausschnitte(4, groesse.w, groesse.h)[3] : undefined;
  // Die Ausschnitte sind Leinwandpixel (= Bildschirmpixel, pc-gross.ts); die
  // Tafeln darueber stehen im gezoomten Baum.
  const z = pcZoom();
  const countdown = r.zeit < 0 ? Math.ceil(-r.zeit) : r.zeit < 0.8 ? 0 : -1;
  return (
    <section className={stil.werte} style={{ position: 'fixed', inset: 0, zIndex: 50, background: '#000' }} aria-label={t('broremote.kart.tv.aria')} data-pad-spiel={!ende || undefined}>
      <KartBuehne rennen={rennen} steuerung={steuerung} onStand={() => setTick((n) => n + 1)} laeuft geteilt={sichten} />
      {/* Je Ausschnitt eine kleine Tafel: Name, Platz, Runde, Item — die große Anzeige gibt es nur am Handy. */}
      {teile.map((teil, i) => {
        const f = r.fahrer[sichten[i]!]!;
        const k = f.kart;
        const item = (f.kreisel > 0 ? 'kreisel' : f.item) as Item | 'kreisel' | null;
        const stand = k.ziel !== null ? tf('broremote.kart.tv.ziel', { zeit: zeitText(k.ziel) }) : tf('broremote.kart.runde', { n: rundeVon(k, r.strecke), von: r.strecke.plan.runden });
        const weg = f.bot && k.ziel === null ? (menschen[i]?.pad !== undefined ? t('broremote.kart.tv.controllerWeg') : t('broremote.kart.tv.handyWeg')) : '';
        const schmal = teil.w / z < SCHMAL;
        return (
          <div key={i} style={{ position: 'absolute', left: teil.x / z, bottom: teil.y / z, width: teil.w / z, height: teil.h / z, pointerEvents: 'none', overflow: 'hidden', boxShadow: 'inset 0 0 0 2px rgba(0,0,0,0.6)' }}>
            {/* Schneegestöber und Tauchgang wie am Handy, nur je Ausschnitt (das Lichtnetz ragt über den Rand, daher overflow). */}
            {f.frost > 0 && <div className={stil.frost} style={{ opacity: Math.min(1, f.frost / 0.8) }} aria-hidden="true" />}
            {k.tauchen && <div className={stil.unterwasser} aria-hidden="true" />}
            {schmal ? (
              <div className={arena.tafel}>
                <div className={arena.zeile}>
                  <span className={arena.punkt} style={{ background: f.farbe }} />
                  <span className={arena.name}>{f.name}</span>
                </div>
                <div className={arena.zeile}>
                  <span className={arena.platz}>{platz[sichten[i]!]}.</span>
                  <span>{stand}</span>
                </div>
                {weg && <div className={arena.weg}>{weg}</div>}
              </div>
            ) : <div style={{ position: 'absolute', left: 12, top: 10, display: 'flex', alignItems: 'center', gap: 10, padding: '6px 12px', borderRadius: 14, background: 'rgba(20,24,40,0.62)', color: '#fff', font: '700 18px Nunito, sans-serif' }}>
              <span style={{ width: 14, height: 14, borderRadius: '50%', background: f.farbe }} />
              <span>{f.name}</span>
              <span style={{ font: '900 26px Nunito, sans-serif', color: '#ffd25a' }}>{platz[sichten[i]!]}.</span>
              <span style={{ opacity: 0.85 }}>{stand}</span>
              {weg && <span style={{ color: '#ff9a8a' }}>{weg}</span>}
            </div>}
            {item && item !== 'kreisel' && (
              <div className={schmal ? arena.item : undefined} style={schmal ? undefined : { position: 'absolute', right: 12, top: 10, padding: 6, borderRadius: 14, background: 'rgba(20,24,40,0.62)' }}>
                <ItemBild item={item} gross={schmal ? 32 : 48} />
              </div>
            )}
          </div>
        );
      })}
      {/* Drei Fahrer lassen das vierte Feld frei. */}
      {frei && (
        <Uebersicht rennen={r} platz={platz} sitze={sitze} schmal={frei.w / z < SCHMAL} hoch={frei.h > frei.w}
          ort={{ left: frei.x / z, bottom: frei.y / z, width: frei.w / z, height: frei.h / z }} />
      )}
      {countdown >= 0 && !ende && (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none', font: '900 140px Nunito, sans-serif', color: '#ffd25a', textShadow: '0 6px 0 #7a4b00, 0 10px 30px rgba(0,0,0,0.5)' }}>
          {countdown > 0 ? countdown : t('broremote.kart.los')}
        </div>
      )}
      {ende && (
        /* bottom:auto, weil data-unten sonst seinen unteren Rand mitbringt: Die Tafel endete am Handy vor der letzten Zeile. */
        <div className={stil.blatt} data-unten="" style={{ position: 'absolute', left: '50%', top: '50%', bottom: 'auto', transform: 'translate(-50%,-50%)', maxWidth: 520, width: '90%' }}>
          <p className={stil.oben}>BroRemote · {streckenName(r.strecke.plan)}</p>
          <h1>{t('broremote.kart.tv.zieleinlauf')}</h1>
          <Ergebnisliste zeilen={zeilenAusRennen(r).map((z, i) => ({ ...z, ich: sitze.includes(i) }))} />
          <button type="button" className="br-knopf" onClick={p.zurLobby}>
            {t('broremote.buehne.zurLobby')}
          </button>
        </div>
      )}
      <button type="button" className="br-link" style={{ position: 'absolute', right: 12, bottom: 10, color: '#fff' }} onClick={p.zurLobby}>
        {t('broremote.buehne.zurLobby')}
      </button>
    </section>
  );
}
