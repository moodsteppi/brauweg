/**
 * Pinguin-Kegeln als BroRemote-Spiel: der Gastgeber (Fernseher, großer
 * Bildschirm) zeigt die Halle und führt die Partie, die Handys werfen.
 *
 * Wie bei BroTanks rechnet nur der Gastgeber (docs/BROREMOTE-ARTILLERIE.md):
 * Die Handys schicken `kegelziel` (Vorschau auf dem Fernseher) und
 * `kegelwurf`, der Raumkern prüft nur die Form. Ob jemand dran ist und ob die
 * Wurfnummer stimmt, entscheidet diese Datei. Jedes Handy bekommt seinen
 * Stand als privaten Block `kegel` (Raumkern: KegelPrivat).
 *
 * Fehlt der Bro am Zug länger als 20 Sekunden (Handy weg, Akku leer), wirft
 * ein Bot für ihn — sonst stünde die ganze Runde.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import type { Aktion, KegelPrivat, Privat, Spieler } from '@brauweg/broremote-kern';
import type { WurfEingabe } from '@brauweg/game-kegeln/bahn';
import { botWurf } from '@brauweg/game-kegeln/bot';
import { erstellen, rangliste, sichtFuer, verlassen, werfen, type Partie } from '@brauweg/game-kegeln/partie';
import { frischerSatz, type Durchgaenge } from '@brauweg/game-kegeln/wertung';
import type { EingabeEmpfang } from '../building/BauArena';
import { t } from '../../i18n';
import { tf } from '../../i18n/einsetzen';
import type { BuehnenWurf } from '../../minispiele/kegeln/Buehne';
import { Endstand } from '../../minispiele/kegeln/Endstand';
import '../../minispiele/kegeln/kegeln.css';

const Spielansicht = lazy(() => import('../../minispiele/kegeln/Spielansicht').then((m) => ({ default: m.Spielansicht })));
const VERTRETUNG_MS = 20_000;
/** Ist das Handy da, aber niemand wirft (weggelegt, eingeschlafen), springt der Bot später ein. */
const UNTAETIG_MS = 60_000;
const SPEICHER = 'brauweg.kegeln.broremote.';
/**
 * Der Stand liegt im localStorage (nicht nur sessionStorage): So übersteht er auch ein
 * geschlossenes und wieder geöffnetes Gastgeberfenster. Ein Raum lebt höchstens zwölf
 * Stunden (docs/BROREMOTE.md), ältere Stände werden beim Öffnen weggeräumt.
 */
function raeumeAlteStaende(): void {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (!k?.startsWith(SPEICHER)) continue;
      const am = (JSON.parse(localStorage.getItem(k) ?? 'null') as { am?: number } | null)?.am ?? 0;
      if (Date.now() - am > 12 * 3600_000) localStorage.removeItem(k);
    }
  } catch { /* gesperrt */ }
}

type Eigenschaften = {
  id: string; seed: number; spieler: Spieler[]; verbunden: boolean; durchgaenge: Durchgaenge;
  eingaben: MutableRefObject<EingabeEmpfang | null>; privat(id: string, p: Privat): void; zurLobby(): void;
};

export default function KegelArena(p: Eigenschaften): React.JSX.Element {
  // Die Sitzordnung steht mit dem Start fest; wer später geht, wird übersprungen.
  // Gespeicherter Stand dieses Fernsehers (sessionStorage): Sitzordnung und Partie gehören zusammen.
  const gespeichert = useRef<{ v: 1; sitze: Spieler[]; partie: Partie } | null | undefined>(undefined);
  if (gespeichert.current === undefined) {
    try {
      raeumeAlteStaende();
      const alt = JSON.parse(localStorage.getItem(SPEICHER + p.id) ?? 'null') as { v?: number; sitze?: Spieler[]; partie?: Partie } | null;
      // Nur übernehmen, wenn jeder Bro im Raum auch in der gespeicherten Sitzordnung steht.
      gespeichert.current = alt && alt.v === 1 && Array.isArray(alt.sitze) && alt.partie && Array.isArray(alt.partie.protokoll)
        && p.spieler.every((s) => alt.sitze!.some((x) => x.id === s.id)) && alt.partie.sitze === alt.sitze.length
        ? { v: 1, sitze: alt.sitze, partie: alt.partie } : null;
    } catch { gespeichert.current = null; }
  }
  const anfang = useRef(gespeichert.current?.sitze ?? p.spieler);
  // Der Stand liegt zusätzlich im sessionStorage des Gastgebers: Lädt der Fernseher neu,
  // geht es mit derselben Partie weiter statt mit einer leeren (codex-Befund).
  // Ein angenommener, noch nicht gewerteter Wurf geht beim Neuladen verloren; derselbe
  // Bro wirft dann einfach noch einmal (die Wurfnummer ist ja noch frei).
  const [partie, setPartie] = useState<Partie>(() => gespeichert.current?.partie ?? erstellen(Math.max(1, anfang.current.length), { durchgaenge: p.durchgaenge }));
  useEffect(() => { try { localStorage.setItem(SPEICHER + p.id, JSON.stringify({ v: 1, am: Date.now(), sitze: anfang.current, partie })); } catch { /* voll oder gesperrt */ } }, [partie, p.id]);
  const [wurf, setWurf] = useState<(BuehnenWurf & { sitz: number; vertreten: boolean }) | null>(null);
  const [ziel, setZiel] = useState<WurfEingabe | null>(null);
  /** Physik fehlt dauerhaft: keine Würfe und keine Vertretung mehr, bis neu geladen ist. */
  const angehalten = useRef(false);
  const [halt, setHalt] = useState(false);
  const zaehler = useRef(0);
  const sicht = useMemo(() => sichtFuer(partie, null), [partie]);
  const dran = partie.fertig ? null : partie.amZug;
  const werte = useRef({ partie, wurf, dran }); werte.current = { partie, wurf, dran };
  /** Synchron reserviert: Zwei Nachrichten vor dem nächsten Render dürfen nicht beide werfen. */
  const reserviert = useRef<number | null>(null);

  const starte = useCallback((sitz: number, eingabe: WurfEingabe, vertreten = false) => {
    const { partie: pa } = werte.current;
    if (reserviert.current === pa.protokoll.length + 1) return;
    reserviert.current = pa.protokoll.length + 1;
    const b = sichtFuer(pa, null).boegen[sitz]!;
    setZiel(null);
    setWurf({ id: ++zaehler.current, sitz, eingabe, vorher: pa.stehend, ballFarbe: anfang.current[sitz]?.farbe ?? '#2f6bff', ersterWurf: frischerSatz(b, pa.regeln.durchgaenge), vertreten });
  }, []);

  // Eingaben der Handys
  useEffect(() => {
    p.eingaben.current = (id: string, a: Aktion) => {
      const { partie: pa, wurf: w, dran: d } = werte.current;
      const sitz = anfang.current.findIndex((s) => s.id === id);
      if (angehalten.current || sitz < 0 || d === null || sitz !== d || w || reserviert.current === pa.protokoll.length + 1) return;
      if (a.art === 'kegelziel') { if (a.zug === undefined || a.zug === pa.protokoll.length + 1) setZiel({ x: a.x, richtung: a.richtung, kraft: a.kraft, drall: a.drall }); }
      else if (a.art === 'kegelwurf' && a.zug === pa.protokoll.length + 1) starte(sitz, { x: a.x, richtung: a.richtung, kraft: a.kraft, drall: a.drall });
    };
    return () => { p.eingaben.current = null; };
  }, [p.eingaben, starte]);

  // Wer die Lobby verlässt, wird in der Partie übersprungen.
  // Eine leere Liste bei getrennter Leitung heißt „weiß nicht“, bei bestehender Leitung „alle weg“.
  const weg = p.spieler.length || p.verbunden ? anfang.current.filter((s) => !p.spieler.some((x) => x.id === s.id)).map((s) => anfang.current.indexOf(s)) : [];
  const wegSchluessel = weg.join(',');
  useEffect(() => {
    if (!wegSchluessel) return;
    setPartie((pa) => wegSchluessel.split(',').map(Number).reduce((x, s) => verlassen(x, s), pa));
  }, [wegSchluessel]);

  // Fehlt der Bro am Zug, wirft nach einer Weile ein Bot für ihn.
  const fehlt = dran !== null && !p.spieler.some((s) => s.id === anfang.current[dran]?.id && s.verbunden);
  const nr = partie.protokoll.length;
  useEffect(() => {
    if (dran === null || wurf || angehalten.current) return;
    const t = setTimeout(() => {
      const pa = werte.current.partie;
      // Nur für genau diesen Wurf: Hat sich inzwischen etwas getan, verfällt der Zeitgeber.
      if (werte.current.dran === dran && !werte.current.wurf && pa.protokoll.length === nr) starte(dran, botWurf(pa.stehend, pa.protokoll.length, dran, 'standard'), true);
    }, fehlt ? VERTRETUNG_MS : UNTAETIG_MS);
    return () => clearTimeout(t);
  }, [fehlt, dran, wurf, starte, nr]);

  const wurfRef = useRef(wurf); wurfRef.current = wurf;
  const ende = useCallback((id: number, gefallen: number) => {
    const w = wurfRef.current;
    if (!w || w.id !== id) return;
    wurfRef.current = null;
    reserviert.current = null;
    setWurf(null);
    // Ging der Werfer während der Animation (Zug weitergeschaltet, Partie vorbei),
    // verfällt der Wurf, statt im Updater eine Ausnahme zu werfen (codex-Befund).
    setPartie((pa) => {
      if (pa.fertig || pa.amZug !== w.sitz || pa.stehend !== w.vorher) return pa;
      try { return werfen(pa, w.sitz, w.eingabe, () => gefallen, w.vertreten); } catch { return pa; }
    });
  }, []);

  // Eine Vorschau gilt nur für den Wurf, für den sie kam.
  useEffect(() => { setZiel(null); }, [dran, partie.protokoll.length]);

  // Privater Stand für jedes Handy
  const platz = useMemo(() => rangliste(partie), [partie]);
  const privatRef = useRef(p.privat); privatRef.current = p.privat;
  const phase: KegelPrivat['phase'] = partie.fertig ? 'ende' : wurf ? 'rollen' : 'zielen';
  const verbindungen = p.spieler.map((s) => `${s.id}:${s.verbunden ? 1 : 0}`).join(',') + (p.verbunden ? '+' : '-');
  useEffect(() => {
    anfang.current.forEach((s, i) => {
      const b = sicht.boegen[i]!;
      const kegel: KegelPrivat = {
        // Angehalten (Physik fehlt): Kein Handy soll noch zum Werfen auffordern.
        phase: halt ? 'warten' : dran === i ? phase : partie.fertig ? 'ende' : 'warten',
        amZug: !halt && dran === i && !wurf && !partie.fertig,
        dran: (dran !== null ? anfang.current[dran]?.name : '')?.slice(0, 24) ?? '',
        zug: partie.protokoll.length + 1,
        stehend: partie.stehend,
        durchgang: Math.min(partie.regeln.durchgaenge, b.laufend + 1),
        durchgaenge: partie.regeln.durchgaenge,
        wurfImDurchgang: Math.min(2, b.wurfImDurchgang),
        punkte: Math.min(300, b.gesamt),
        platz: Math.min(4, platz[i]?.platz ?? 1),
        spielerzahl: Math.min(4, anfang.current.length),
        // Gewonnen nur bei alleinigem Platz 1 (der Fernseher sagt sonst „Unentschieden“).
        ...(partie.fertig ? { gewonnen: platz[i]?.platz === 1 && !platz[i]?.verlassen && platz.filter((x) => x.platz === 1 && !x.verlassen).length === 1 } : {}),
      };
      privatRef.current(s.id, { kegel, amZug: kegel.amZug });
    });
  // Auch nach einem Wiederverbinden neu senden: Der Raum vergisst private Stände beim Abschnittswechsel.
  }, [partie, wurf, dran, phase, platz, sicht.boegen, verbindungen, halt]);

  const namen = anfang.current.map((s) => s.name);
  const farben = anfang.current.map((s) => s.farbe);
  const rang = [...platz].sort((a, b) => a.platz - b.platz);
  const hinweis = !p.verbunden ? t('kegeln.tv.verbindung')
    : dran !== null && fehlt ? tf('kegeln.tv.warten', { name: namen[dran]! })
    : dran !== null && !wurf ? tf('kegeln.tv.zielt', { name: namen[dran]! }) : null;
  return (
    <Suspense fallback={<p>{t('kegeln.tv.laden')}</p>}>
      <Spielansicht
        ansicht="fernseher"
        lage={{ namen, farben, boegen: sicht.boegen, durchgaenge: partie.regeln.durchgaenge, amZug: dran, stehend: partie.stehend, fertig: partie.fertig, ichDarf: false, hinweis }}
        wurf={wurf}
        fremdeVorschau={ziel}
        onWerfen={() => {}}
        onWurfEnde={ende}
        onWurfAbbruch={(id) => { if (wurfRef.current?.id === id) { angehalten.current = true; setHalt(true); wurfRef.current = null; reserviert.current = null; setWurf(null); } }}
        onBack={p.zurLobby}
        schluss={partie.fertig && !wurf ? (
          <Endstand
            titel={(() => { const s = rang.filter((r) => r.platz === 1 && !r.verlassen); return s.length === 1 ? tf('kegeln.ende.andere', { name: namen[s[0]!.sitz]! }) : t(s.length > 1 ? 'kegeln.ende.unentschieden' : 'kegeln.ende.vorbei'); })()}
            feiern={rang.filter((r) => r.platz === 1 && !r.verlassen).length === 1}
            plaetze={rang.map((r) => ({ sitz: r.sitz, name: namen[r.sitz]!, farbe: farben[r.sitz]!, punkte: r.punkte, platz: r.platz, verlassen: r.verlassen }))}
            boegen={sicht.boegen} durchgaenge={partie.regeln.durchgaenge} namen={namen} farben={farben}
            kinder={<button className="kg-gold" onClick={p.zurLobby}>{t('kegeln.tv.lobby')}</button>}
          />
        ) : null}
      />
    </Suspense>
  );
}
