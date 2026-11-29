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
import type { Durchgaenge } from '@brauweg/game-kegeln/wertung';
import type { EingabeEmpfang } from '../building/BauArena';
import type { BuehnenWurf } from '../../minispiele/kegeln/Buehne';
import { Zettel } from '../../minispiele/kegeln/Zettel';
import '../../minispiele/kegeln/kegeln.css';

const Spielansicht = lazy(() => import('../../minispiele/kegeln/Spielansicht').then((m) => ({ default: m.Spielansicht })));
const VERTRETUNG_MS = 20_000;

type Eigenschaften = {
  id: string; seed: number; spieler: Spieler[]; verbunden: boolean; durchgaenge: Durchgaenge;
  eingaben: MutableRefObject<EingabeEmpfang | null>; privat(id: string, p: Privat): void; zurLobby(): void;
};

export default function KegelArena(p: Eigenschaften): React.JSX.Element {
  // Die Sitzordnung steht mit dem Start fest; wer später geht, wird übersprungen.
  const anfang = useRef(p.spieler);
  const [partie, setPartie] = useState<Partie>(() => erstellen(Math.max(1, anfang.current.length), { durchgaenge: p.durchgaenge }));
  const [wurf, setWurf] = useState<(BuehnenWurf & { sitz: number; vertreten: boolean }) | null>(null);
  const [ziel, setZiel] = useState<WurfEingabe | null>(null);
  const zaehler = useRef(0);
  const sicht = sichtFuer(partie, null);
  const dran = partie.fertig ? null : partie.amZug;
  const werte = useRef({ partie, wurf, dran }); werte.current = { partie, wurf, dran };

  const starte = useCallback((sitz: number, eingabe: WurfEingabe, vertreten = false) => {
    const { partie: pa } = werte.current;
    const b = sichtFuer(pa, null).boegen[sitz]!;
    setZiel(null);
    setWurf({ id: ++zaehler.current, sitz, eingabe, vorher: pa.stehend, ballFarbe: anfang.current[sitz]?.farbe ?? '#2f6bff', ersterWurf: b.wurfImDurchgang === 0 || b.stehenVorher === 10, vertreten });
  }, []);

  // Eingaben der Handys
  useEffect(() => {
    p.eingaben.current = (id: string, a: Aktion) => {
      const { partie: pa, wurf: w, dran: d } = werte.current;
      const sitz = anfang.current.findIndex((s) => s.id === id);
      if (sitz < 0 || d === null || sitz !== d || w) return;
      if (a.art === 'kegelziel') setZiel({ x: a.x, richtung: a.richtung, kraft: a.kraft, drall: a.drall });
      else if (a.art === 'kegelwurf' && a.zug === pa.protokoll.length + 1) starte(sitz, { x: a.x, richtung: a.richtung, kraft: a.kraft, drall: a.drall });
    };
    return () => { p.eingaben.current = null; };
  }, [p.eingaben, starte]);

  // Wer die Lobby verlässt, wird in der Partie übersprungen.
  const weg = p.spieler.length ? anfang.current.filter((s) => !p.spieler.some((x) => x.id === s.id)).map((s) => anfang.current.indexOf(s)) : [];
  const wegSchluessel = weg.join(',');
  useEffect(() => {
    if (!wegSchluessel) return;
    setPartie((pa) => wegSchluessel.split(',').map(Number).reduce((x, s) => verlassen(x, s), pa));
  }, [wegSchluessel]);

  // Fehlt der Bro am Zug, wirft nach einer Weile ein Bot für ihn.
  const fehlt = dran !== null && !p.spieler.some((s) => s.id === anfang.current[dran]?.id && s.verbunden);
  useEffect(() => {
    if (!fehlt || dran === null || wurf) return;
    const t = setTimeout(() => {
      const pa = werte.current.partie;
      if (werte.current.dran === dran && !werte.current.wurf) starte(dran, botWurf(pa.stehend, pa.protokoll.length, dran, 'standard'), true);
    }, VERTRETUNG_MS);
    return () => clearTimeout(t);
  }, [fehlt, dran, wurf, starte]);

  const wurfRef = useRef(wurf); wurfRef.current = wurf;
  const ende = useCallback((id: number, gefallen: number) => {
    const w = wurfRef.current;
    if (!w || w.id !== id) return;
    wurfRef.current = null;
    setWurf(null);
    setPartie((pa) => werfen(pa, w.sitz, w.eingabe, () => gefallen, w.vertreten));
  }, []);

  // Privater Stand für jedes Handy
  const platz = useMemo(() => rangliste(partie), [partie]);
  const privatRef = useRef(p.privat); privatRef.current = p.privat;
  const phase: KegelPrivat['phase'] = partie.fertig ? 'ende' : wurf ? 'rollen' : 'zielen';
  useEffect(() => {
    anfang.current.forEach((s, i) => {
      const b = sicht.boegen[i]!;
      const kegel: KegelPrivat = {
        phase: dran === i ? phase : partie.fertig ? 'ende' : 'warten',
        amZug: dran === i && !wurf && !partie.fertig,
        dran: (dran !== null ? anfang.current[dran]?.name : '')?.slice(0, 24) ?? '',
        zug: partie.protokoll.length + 1,
        stehend: partie.stehend,
        durchgang: Math.min(partie.regeln.durchgaenge, b.laufend + 1),
        durchgaenge: partie.regeln.durchgaenge,
        wurfImDurchgang: Math.min(2, b.wurfImDurchgang),
        punkte: Math.min(300, b.gesamt),
        platz: Math.min(4, platz[i]?.platz ?? 1),
        spielerzahl: Math.min(4, anfang.current.length),
        ...(partie.fertig ? { gewonnen: platz[i]?.platz === 1 } : {}),
      };
      privatRef.current(s.id, { kegel, amZug: kegel.amZug });
    });
  }, [partie, wurf, dran, phase, platz, sicht.boegen]);

  const namen = anfang.current.map((s) => s.name);
  const farben = anfang.current.map((s) => s.farbe);
  const rang = [...platz].sort((a, b) => a.platz - b.platz);
  const hinweis = !p.verbunden ? 'Verbindung zum Server wird wiederhergestellt …'
    : dran !== null && fehlt ? `Warte auf ${namen[dran]} … (gleich wirft ein Bot)`
    : dran !== null && !wurf ? `${namen[dran]} zielt am Handy` : null;
  return (
    <Suspense fallback={<p>Die Kegelhalle wird geladen.</p>}>
      <Spielansicht
        ansicht="fernseher"
        lage={{ namen, farben, boegen: sicht.boegen, durchgaenge: partie.regeln.durchgaenge, amZug: dran, stehend: partie.stehend, fertig: partie.fertig, ichDarf: false, hinweis }}
        wurf={wurf}
        fremdeVorschau={ziel}
        onWerfen={() => {}}
        onWurfEnde={ende}
        onBack={p.zurLobby}
        schluss={partie.fertig && !wurf ? (
          <div className="kg-ergebnis" role="dialog" aria-label="Ergebnis">
            <small>SPIEL VORBEI</small>
            <h2>{rang[0] ? `${namen[rang[0].sitz]} gewinnt!` : 'Fertig!'}</h2>
            <ol>{rang.map((r) => <li key={r.sitz}><b>{r.platz}.</b><i style={{ background: farben[r.sitz] }} />{namen[r.sitz]}<strong>{r.punkte}</strong></li>)}</ol>
            <Zettel namen={namen} farben={farben} boegen={sicht.boegen} durchgaenge={partie.regeln.durchgaenge} amZug={null} kompakt />
            <button className="kg-gold" onClick={p.zurLobby}>Zurück in die Lobby</button>
          </div>
        ) : null}
      />
    </Suspense>
  );
}
