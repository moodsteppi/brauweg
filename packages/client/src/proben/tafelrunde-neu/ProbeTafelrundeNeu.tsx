/**
 * Probe `/probe/tafelrunde-neu?fall=…` — die neue Oberflaeche von Tafelrunde
 * mit aufgezeichneten Sichten, ohne Server und ohne Anmeldung.
 *
 * Wofuer: die Sichtprobe bei drei Handygroessen (Umsetzungsplan, Abschnitt 8)
 * und das Ansehen gelieferter Grafik, ohne eine Partie zu spielen. Dieselbe
 * Bauart wie `/probe/ruestkammer` und `/probe/kampf`: Die ECHTEN Bausteine
 * werden eingehaengt, nichts nachgebaut. Die Sichten stammen aus einer
 * echten Bot-Partie (`szene-erzeugen.mjs`).
 *
 * Faelle: einstieg, erstellen, suche, wartesaal, wartesaal-drei (drei Menschen,
 * Plaetze „weggelassen“ — startet nicht), ladebild, ruesten (Vorgabe), marke
 * (Marke angetippt: Ring und Pop-up), blatt (Einheitenblatt), regeln, fremd
 * (Mitspieler oben angetippt: sein Brett statt des eigenen), kampf,
 * kampfladen (Kampf mit aufgeklapptem Laden), zuschauen (eigener Kampf
 * vorbei, andere laufen noch), ende. Dazu `&uebung` fuer jeden Fall: der
 * Tisch als Uebungstisch aus dem Lernpfad, mit Tipp zur Lage (uebungstipp.ts).
 */

import { useEffect, useMemo, useState } from 'react';

import type { Einheit, TafelrundeSicht } from '../../minispiele/tafelrunde/sicht';
import { EinstiegSeite, ErstellenSeite } from '../../minispiele/tafelrunde/neu/Einstieg';
import { Ladebild } from '../../minispiele/tafelrunde/neu/Ladebild';
import { type Aktion, Spieltisch, type Tischwissen } from '../../minispiele/tafelrunde/neu/Spieltisch';
import { SucheSeite } from '../../minispiele/tafelrunde/neu/Suche';
import { SITZ_WAHL, botStufen } from '../../minispiele/tafelrunde/neu/useLobby';
import { WartesaalSeite } from '../../minispiele/tafelrunde/neu/Wartesaal';
import szene from './szene.json';

const SZENE_RUEST = szene.ruest as unknown as TafelrundeSicht;
const SZENE_KAMPF = szene.kampf as unknown as TafelrundeSicht;
const LEGAL = szene.legal as unknown as Aktion[];

/* Seit dem 28.11.2026 neu aufgezeichnet: `naechsterGegner` und `kampfZuege`
   kommen aus dem Modul wie am Tisch. */
const RUEST: TafelrundeSicht = SZENE_RUEST;
const KAMPF: TafelrundeSicht = SZENE_KAMPF;

const SITZE = [
  { seat: 0, displayName: 'Robin', accountId: 'r', avatarUrl: null, isBot: false },
  { seat: 1, displayName: 'Tom', accountId: 't', avatarUrl: null, isBot: false },
  { seat: 2, displayName: null, accountId: null, avatarUrl: null, isBot: true },
  { seat: 3, displayName: 'Ida', accountId: 'l', avatarUrl: null, isBot: false },
];

export function probeFall(): string {
  return new URLSearchParams(window.location.search).get('fall') ?? 'ruesten';
}

/** Nach dem ersten Bild einen Knopf antippen — fuer Faelle hinter einem Tipp. */
function useTipp(fall: string): void {
  useEffect(() => {
    const uhr = window.setTimeout(() => {
      if (fall === 'marke') {
        (document.querySelector('[aria-pressed]') as HTMLElement | null)?.click();
      }
      if (fall === 'blatt') {
        // Die erste eigene Einheit: Enter ist der Tastaturweg zum Blatt.
        const zelle = document.querySelector('[data-ziel^="brett:"][role="button"]');
        zelle?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      }
      if (fall === 'fremd') {
        // Der naechste Gegner oben in der Leiste (rot umrandet).
        (document.querySelector('[data-gegner]') as HTMLElement | null)?.click();
      }
      if (fall === 'kampfladen') {
        (document.querySelector('button[aria-label="Laden öffnen"], button[aria-label="Open shop"]') as HTMLElement | null)?.click();
      }
      if (fall === 'regeln') {
        (document.querySelector('button[aria-label="So spielt man Tafelrunde"], button[aria-label="How to play Tafelrunde"]') as HTMLElement | null)?.click();
      }
    }, 300);
    return () => window.clearTimeout(uhr);
  }, [fall]);
}

export function ProbeTafelrundeNeu(): React.JSX.Element {
  const fall = probeFall();
  useTipp(fall);
  const wissen: Tischwissen = useMemo(
    () => ({
      katalog: Object.fromEntries((RUEST.katalog ?? []).map((e: Einheit) => [e.id, e])),
      synergieTabelle: RUEST.synergieTabelle ?? [],
      stufenwerte: RUEST.stufenwerte ?? {},
      faehigkeiten: RUEST.faehigkeiten ?? {},
    }),
    [],
  );
  const nichts = (): void => {};

  if (fall === 'einstieg') {
    return (
      <EinstiegSeite
        aktiv={23}
        startet={false}
        fehler={null}
        regelwissen={{ katalog: wissen.katalog, faehigkeiten: wissen.faehigkeiten, synergieTabelle: wissen.synergieTabelle }}
        onBack={nichts}
        onSuche={nichts}
        onErstellen={nichts}
        onBeitreten={nichts}
        onBots={nichts}
      />
    );
  }
  if (fall === 'erstellen') {
    return (
      <ErstellenSeite
        sitzWahl={SITZ_WAHL}
        sitze={4}
        oeffentlich={false}
        botsFuellen
        botStufe="standard"
        botStufen={botStufen()}
        startet={false}
        fehler={null}
        onSitze={nichts}
        onOeffentlich={nichts}
        onBotsFuellen={nichts}
        onBotStufe={nichts}
        onErstellen={nichts}
        onZurueck={nichts}
      />
    );
  }
  if (fall === 'suche') {
    return (
      <SucheSeite
        sekunden={19}
        suchende={5}
        wartende={[
          { id: 'r', name: 'Robin', bildUrl: null },
          { id: 't', name: 'Tom', bildUrl: null },
          { id: 'l', name: 'Ida', bildUrl: null },
          { id: 'm', name: 'Mats', bildUrl: null },
          { id: 'j', name: 'Jule', bildUrl: null },
        ]}
        onAbbrechen={nichts}
      />
    );
  }
  if (fall === 'wartesaal' || fall === 'wartesaal-drei') {
    const drei = fall === 'wartesaal-drei';
    const menschen = SITZE.filter((p) => p.accountId).slice(0, drei ? 3 : 2);
    return (
      <WartesaalSeite
        tischId="probe"
        wartesaal={{ code: 'KX7M9Q', gastgeber: true, botsFuellen: !drei }}
        sitze={[0, 1, 2, 3].map((seat) => ({
          ...(menschen[seat] ?? { displayName: null, accountId: null, avatarUrl: null, isBot: false }),
          seat,
        }))}
        sitzWahl={SITZ_WAHL}
        fehler={null}
        botStufe="standard"
        botStufen={botStufen()}
        onBotStufe={nichts}
        onBotsFuellen={nichts}
        onStart={nichts}
        onAbbrechen={nichts}
      />
    );
  }
  if (fall === 'ladebild') return <Ladebild erledigt={7} gesamt={19} onAbbrechen={nichts} />;

  if (fall === 'kauf') return <KaufProbe wissen={wissen} />;

  const imKampf = fall === 'kampf' || fall === 'kampfladen' || fall === 'zuschauen';
  const sicht =
    imKampf
      ? KAMPF
      : fall === 'ende'
        ? {
            ...RUEST,
            fertig: true,
            sieger: RUEST.ich,
            phase: 'ende' as const,
            // Die Rangliste so, wie sie nach einem Sieg aussaehe: ich vorn.
            platzierung: [...RUEST.platzierung]
              .sort((a, b) => Number(b.sitz === RUEST.ich) - Number(a.sitz === RUEST.ich))
              .map((p, i) => ({ ...p, platz: i + 1 })),
          }
        : RUEST;
  return (
    <Spieltisch
      /* Eine feste Kennung, damit die Probe einen festen Schauplatz hat;
         `?tisch=` waehlt einen anderen (zum Ansehen aller vier). */
      tischKennung={new URLSearchParams(window.location.search).get('tisch') ?? 'probe-tafelrunde'}
      sicht={sicht}
      wissen={wissen}
      /* Im Kampf ist `legalActions` leer; was dort geht, steht in `kampfZuege`. */
      legaleZuege={imKampf ? [] : LEGAL}
      revision={1}
      /* `zuschauen`: Die Frist ist JETZT, also springt die Arena ans Ende des
         eigenen Kampfes (`startVersatz`) — die anderen laufen noch. */
      frist={fall === 'zuschauen' ? Date.now() : null}
      rundenfrist={imKampf ? null : Date.now() + 42_000}
      sitze={SITZE}
      trophaeen={fall === 'ende' ? [{ seat: RUEST.ich ?? 0, delta: 24 }] : undefined}
      onAktion={nichts}
      onZurueck={nichts}
      onNochmal={nichts}
      uebung={new URLSearchParams(window.location.search).has('uebung')}
    />
  );
}

/**
 * `?fall=kauf` — der Kaufflug (Kaufflug.tsx) zum Ansehen: Ein Tipp auf eine
 * Ladenkarte legt die Einheit auf den ersten freien Bankplatz, so wie es der
 * Server taete. NUR HIER IN DER PROBE steht diese Regel im Client — der echte
 * Tisch bekommt den Platz mit der Sicht.
 */
function KaufProbe({ wissen }: { wissen: Tischwissen }): React.JSX.Element {
  const [stand, setStand] = useState({ sicht: RUEST, revision: 1 });
  const kaufe = (aktion: Aktion): void => {
    if (aktion.typ !== 'kaufen') return;
    window.setTimeout(() => {
      setStand(({ sicht, revision }) => {
        const eigenes = sicht.eigenes;
        if (!eigenes) return { sicht, revision };
        const id = eigenes.laden[aktion.platz];
        const frei = eigenes.bank.indexOf(null);
        if (!id || frei < 0) return { sicht, revision: revision + 1 };
        const laden = [...eigenes.laden];
        laden[aktion.platz] = null;
        const bank = [...eigenes.bank];
        bank[frei] = { id, stufe: 1 };
        return { sicht: { ...sicht, eigenes: { ...eigenes, laden, bank } }, revision: revision + 1 };
      });
    }, 80);
  };
  const legal = useMemo(
    () => (stand.sicht.eigenes?.laden ?? []).flatMap((id, platz) => (id ? [{ typ: 'kaufen', platz } as Aktion] : [])),
    [stand.sicht],
  );
  return (
    <Spieltisch
      tischKennung="probe-tafelrunde"
      sicht={stand.sicht}
      wissen={wissen}
      legaleZuege={legal}
      revision={stand.revision}
      frist={null}
      rundenfrist={Date.now() + 42_000}
      sitze={SITZE}
      onAktion={kaufe}
      onZurueck={() => {}}
      onNochmal={() => {}}
    />
  );
}
