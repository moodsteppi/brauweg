import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { ApiError, api, type Me, type Platz, type Preis, type RegalStueck, type Shop } from '../api';
import { t, zahl } from '../i18n';
import { mitEdelsteinen } from '../laufzeit';
import { LobbyFigur } from '../startseite/LobbyFigur';
import { AnprobeFigur } from './AnprobeFigur';
import { EMOTES, rasterVon, type Emote } from '../startseite/lobby';
import { Pfeil } from './ProfilNeu';
import { kachelBild } from './skin';
import { BRO_TEILE, eigeneTeile, hatEbene, kachelVonTeil, mitTeil, platzVon, type TeilPlatz } from './sets';
import { merkeSpindGesehen, type Reiter } from './spind-merker';

import './spind.css';

/**
 * Der Spind mit Sets (Robin, 05.12.2026; Entwurf
 * `D:/Claude/entwuerfe/spind-sets/entwurf-spind-sets.png`): oben der eigene
 * Pinguin auf dem Podest, darunter die Reiter Sets, Kopf, Hals, Brille,
 * Oberteil und Emotes, ein Raster aus gemalten Kacheln und unten ein großer
 * Knopf.
 *
 * **Ein Set ist ein Look aus Teilen**, und jedes Teil lässt sich mit Teilen
 * anderer Sets mischen. Der Pinguin darunter ist für alle derselbe. Am Server
 * ist ein Set weiter ein Stück im Platz `skin` (Besitz, Preis), die Teile
 * liegen in `hut`, `hals`, `brille` und `oberteil` und gehören dem, der das Set
 * hat (`set` am Regalstück). Man kauft das ganze Set oder ein Teil einzeln.
 *
 * **Was man sieht, sagt der Server** (`me.teile`). Wer noch einen alten Skin
 * trägt oder nie etwas angezogen hat, sieht dessen Set bzw. „Bro“; beim
 * ersten Umziehen schreibt der Spind deshalb `skin-basis` und alle Plätze
 * (`anziehen`), damit aus dem gezeigten Look ein gespeicherter wird.
 *
 * Die alten gezeichneten Extras (Strohhut, Sonnenbrille …) stehen nicht mehr
 * im Spind — sie passten nicht auf den gemalten Pinguin (Robin: ausblenden).
 */
export function Spind({
  me,
  start = 'skins',
  onClose,
  onGeaendert,
}: {
  me: Me;
  start?: Reiter;
  onClose: () => void;
  /** Nach Kauf oder Anziehen: `/api/me` neu laden (Guthaben, getragen). */
  onGeaendert: () => void;
  /** Früher: Hüte und Brillen gab es nur im Tagesmarkt. Seit den Sets kauft man im Spind. */
  onTagesmarkt?: (itemId: string) => void;
}): React.JSX.Element {
  const [reiter, setReiter] = useState<Reiter>(start);
  const [shop, setShop] = useState<Shop | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [frage, setFrage] = useState<Kaufziel | null>(null);
  // Was der Pinguin gerade zeigt. Nach dem Anziehen gleich lokal, bis `/api/me` nachkommt.
  const [getragen, setGetragen] = useState<readonly string[]>(() => eigeneTeile(me));
  useEffect(() => setGetragen(eigeneTeile(me)), [me]);
  // Was am Server steht, je Platz. Nicht `me.avatar` direkt: `/api/me` kommt
  // erst nach dem Speichern nach, und wer in der Zeit den Hut ablegt und
  // wieder aufsetzt, hätte sonst beim zweiten Mal nichts geschickt (der alte
  // Stand sagt ja „Hut auf“) und stünde ohne da.
  const amServer = useRef<Partial<Record<string, string | null>>>({});
  useEffect(() => {
    amServer.current = { ...me.avatar };
  }, [me]);
  const [wahl, setWahl] = useState<Record<Reiter, string>>(() => ({
    skins: '',
    huete: '',
    hals: '',
    brillen: '',
    oberteile: '',
    emotes: 'tanzen',
  }));
  // Die Bühne spielt die gewählte Bewegung; eine ohne Schleife einmal, dann Stand.
  const [buehnenEmote, setBuehnenEmote] = useState<Emote>('stand');
  const edelsteine = mitEdelsteinen();

  const laden = useCallback((): void => {
    void api
      .shop()
      .then(setShop)
      .catch(() => setFehler('Der Spind ließ sich nicht laden.'));
  }, []);
  useEffect(laden, [laden]);
  useEffect(() => merkeSpindGesehen(), []);

  useEffect(() => {
    // Escape schließt erst die Rückfrage, dann den Spind — sonst ginge mit
    // einer offenen Kaufrückfrage gleich der ganze Spind zu.
    const taste = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      if (frage) {
        if (!laeuft) setFrage(null);
      } else onClose();
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [onClose, frage, laeuft]);

  const regal = (platz: Platz): RegalStueck[] => shop?.regale.find((r) => r.slot === platz)?.stuecke ?? [];
  const sets = regal('skin');
  /** Alle Teile mit gemalter Ebene, quer über die Plätze — die alten Extras fallen hier heraus. */
  const alleTeile = useMemo(
    () => (shop?.regale ?? []).flatMap((r) => r.stuecke).filter((s) => hatEbene(s.id)),
    [shop],
  );
  const teileVonSet = (setId: string): string[] =>
    setId === 'skin-basis' ? [...BRO_TEILE] : alleTeile.filter((s) => s.set === setId).map((s) => s.id);
  const setName = (setId: string | undefined): string | null => {
    if (!setId) return null;
    const set = sets.find((s) => s.id === setId);
    return set ? t(set.nameKey) : null;
  };
  /**
   * Kaufbare Emotes (seit #466 Ware `lobbyemote` in tischware.ts, Kennung
   * `lobbyemote-<emote>`). Die freien Emotes stehen bewusst nicht im Katalog.
   * Anziehen gibt es nicht: Ein Emote spielt man ab, man trägt es nicht.
   */
  const emoteWaren = (shop?.tischware ?? []).filter((w) => w.art === 'lobbyemote');
  const PLATZ: Partial<Record<Reiter, TeilPlatz>> = { huete: 'hut', hals: 'hals', brillen: 'brille', oberteile: 'oberteil' };
  const fachPlatz = PLATZ[reiter];
  const fachTeile = fachPlatz ? alleTeile.filter((s) => platzVon(s.id) === fachPlatz) : [];
  const traegtTeil = (id: string): boolean => getragen.includes(id);
  const traegtSet = (setId: string): boolean => {
    const teile = teileVonSet(setId);
    return teile.length > 0 && teile.every(traegtTeil) && getragen.every((id) => teile.includes(id));
  };

  // Auf der Bühne: das Getragene — im Reiter Sets mit dem angetippten Set,
  // in den Teile-Reitern mit dem angetippten Teil anprobiert (auch, wenn es
  // noch nicht gehört; anprobieren geht immer).
  const buehnenTeile = ((): readonly string[] => {
    if (reiter === 'skins' && wahl.skins) return teileVonSet(wahl.skins);
    if (fachPlatz && wahl[reiter] !== '') return mitTeil(getragen, fachPlatz, wahl[reiter] === 'nichts' ? null : wahl[reiter]!);
    return getragen;
  })();

  const melde = (err: unknown, ersatz: string): void => {
    setFehler(err instanceof ApiError ? t(err.messageKey) : ersatz);
  };

  /**
   * Einen Look speichern: `skin-basis` (falls noch ein alter Skin oder nichts
   * gesetzt ist) und je Platz das Teil oder leer. Nur was sich ändert, geht
   * an den Server — der Reihe nach, damit ein Fehler mittendrin nichts
   * überspringt.
   */
  const speichere = async (teile: readonly string[]): Promise<void> => {
    const stand = amServer.current;
    if (stand.skin !== 'skin-basis') {
      await api.wear('skin', 'skin-basis');
      stand.skin = 'skin-basis';
    }
    for (const platz of ['hut', 'hals', 'brille', 'oberteil'] as const) {
      const id = teile.find((t) => platzVon(t) === platz) ?? null;
      const vorher = stand[platz] ?? null;
      // „Keine Brille“ ist ein Stück, aber dasselbe wie leer.
      if (id === vorher || (id === null && vorher === 'brille-keine')) continue;
      await api.wear(platz, id);
      stand[platz] = id;
    }
  };

  const anziehen = (teile: readonly string[], jubeln = false): void => {
    if (laeuft) return;
    setLaeuft(true);
    setFehler(null);
    void speichere(teile)
      .then(() => {
        setGetragen(teile);
        setWahl((alt) => ({ ...alt, [reiter]: '' }));
        if (jubeln) setBuehnenEmote('jubeln');
      })
      .catch((err: unknown) => melde(err, 'Anziehen hat nicht geklappt.'))
      .finally(() => {
        onGeaendert();
        setLaeuft(false);
      });
  };

  const kaufen = (ziel: Kaufziel): void => {
    if (laeuft) return;
    setLaeuft(true);
    setFehler(null);
    void api
      .buyItem(ziel.id, edelsteine ? 'gems' : 'coins')
      // Gekauft heißt angezogen: Wer 450 Edelsteine ausgibt, will den Look
      // nicht erst suchen. Ein Emote führt er gleich vor.
      .then(async () => {
        if (ziel.teile) {
          await speichere(ziel.teile);
          setGetragen(ziel.teile);
          setWahl((alt) => ({ ...alt, [reiter]: '' }));
        }
      })
      .then(() => setBuehnenEmote(ziel.emote ?? 'jubeln'))
      .catch((err: unknown) => melde(err, 'Der Kauf hat nicht geklappt.'))
      .finally(() => {
        // Auch wenn nur das Anziehen danach scheitert, ist schon abgebucht:
        // Besitz und Guthaben in jedem Fall neu holen, sonst stünde das
        // Gekaufte weiter mit Preis da.
        setFrage(null);
        laden();
        onGeaendert();
        setLaeuft(false);
      });
  };

  const waehle = (id: string): void => {
    setWahl((alt) => ({ ...alt, [reiter]: id }));
    setFehler(null);
    if (reiter === 'skins') setBuehnenEmote('winken');
    if (reiter === 'emotes') setBuehnenEmote(id as Emote);
  };

  /**
   * Gezahlt wird in Edelsteinen (in der App, wo es keine gibt, in Münzen —
   * der Server nimmt beide, der Münzpreis folgt aus dem Kurs).
   */
  const preisVon = (preis: Preis): number => (edelsteine ? preis.gems : preis.coins);
  const zielPreis = (ziel: Kaufziel): number => preisVon(ziel.preis);
  const guthaben = edelsteine ? me.gems : me.coins;

  const unterVon = (s: RegalStueck, traegt: boolean): Unter =>
    traegt
      ? { art: 'traegt' }
      : s.besessen
        ? // Was nichts kostet, hat niemand gekauft — es gehört allen.
          { art: s.preis.gems === 0 && s.preis.coins === 0 ? 'gratis' : 'gekauft' }
        : s.geschenk
          ? { art: 'geschenk' }
          : { art: 'preis', betrag: preisVon(s.preis), edelsteine };

  // --- Raster je Reiter -----------------------------------------------------
  const kacheln = ((): KachelDaten[] => {
    if (reiter === 'emotes') {
      return EMOTES.map((e): KachelDaten => {
        const ware = emoteWaren.find((w) => w.wert === e.emote);
        return {
          id: e.emote,
          name: ware ? t(ware.nameKey) : e.name,
          seltenheit: ware?.seltenheit ?? (e.preis ? 'episch' : 'gewoehnlich'),
          unter: ware
            ? ware.besessen
              ? { art: 'gekauft' }
              : { art: 'preis', betrag: preisVon(ware.preis), edelsteine }
            : // Ein Emote mit Preis, das der Katalog (noch) nicht führt, ist nicht zu haben.
              e.preis
              ? { art: 'bald' }
              : { art: 'frei' },
          bild: <LobbyFigur figur="basis" teile={getragen} emote={e.emote} hoehe="100cqh" standbild={0.45} />,
        };
      });
    }
    if (reiter === 'skins') {
      return sets.map((s) => ({
        id: s.id,
        name: t(s.nameKey),
        seltenheit: s.seltenheit,
        unter: unterVon(s, traegtSet(s.id)),
        bild: <LobbyFigur figur="basis" teile={teileVonSet(s.id)} emote="stand" hoehe="100cqh" standbild={0} />,
      }));
    }
    const nichts: KachelDaten = {
      id: 'nichts',
      name: 'Nichts',
      seltenheit: 'gewoehnlich',
      unter: fachPlatz && !getragen.some((id) => platzVon(id) === fachPlatz) ? { art: 'traegt' } : { art: 'frei' },
      bild: <span />,
    };
    return [
      nichts,
      ...fachTeile.map((s) => ({
        id: s.id,
        name: t(s.nameKey),
        seltenheit: s.seltenheit,
        unter: unterVon(s, traegtTeil(s.id)),
        marke: setName(s.set) ?? (BRO_TEILE.includes(s.id) ? 'Bro' : undefined),
        bild: <img src={kachelVonTeil(s.id) ?? ''} alt="" />,
      })),
    ];
  })();

  // --- der große Knopf ------------------------------------------------------
  const knopf = ((): { text: string; aus?: boolean; tun?: () => void } => {
    const id = wahl[reiter] ?? '';
    if (reiter === 'emotes') {
      const eintrag = EMOTES.find((e) => e.emote === id);
      const ware = emoteWaren.find((w) => w.wert === id);
      if (ware && !ware.besessen) {
        return {
          text: 'Kaufen',
          tun: () => setFrage({ id: ware.id, nameKey: ware.nameKey, preis: ware.preis, bild: `/start/gruppe/emotes/${id}.webp`, emote: id as Emote }),
        };
      }
      if (!ware && eintrag?.preis) return { text: 'Kommt bald', aus: true };
      return { text: 'Vorführen', tun: () => setBuehnenEmote(id as Emote) };
    }
    if (reiter === 'skins') {
      const set = sets.find((s) => s.id === id);
      if (!set) return { text: 'Set wählen', aus: true };
      const teile = teileVonSet(set.id);
      if (traegtSet(set.id)) return { text: 'Angezogen ✓', aus: true };
      if (set.besessen) return { text: 'Set anziehen', tun: () => anziehen(teile, true) };
      return {
        text: `Set kaufen · ${zahl(preisVon(set.preis))}`,
        tun: () => setFrage({ id: set.id, nameKey: set.nameKey, preis: set.preis, bild: kachelVonTeil(teile[0] ?? '') ?? '', teile }),
      };
    }
    if (!fachPlatz) return { text: 'Wählen', aus: true };
    if (id === 'nichts') {
      const leer = !getragen.some((t) => platzVon(t) === fachPlatz);
      return leer ? { text: 'Nichts an ✓', aus: true } : { text: 'Ablegen', tun: () => anziehen(mitTeil(getragen, fachPlatz, null)) };
    }
    const stueck = fachTeile.find((s) => s.id === id);
    if (!stueck) return { text: reiter === 'huete' ? 'Kopfteil wählen' : 'Wählen', aus: true };
    if (traegtTeil(id)) return { text: 'Ablegen', tun: () => anziehen(mitTeil(getragen, fachPlatz, null)) };
    if (stueck.besessen) return { text: 'Anziehen', tun: () => anziehen(mitTeil(getragen, fachPlatz, id)) };
    if (stueck.geschenk) return { text: 'Nur zu bekommen', aus: true };
    return {
      text: `Kaufen · ${zahl(preisVon(stueck.preis))}`,
      tun: () =>
        setFrage({
          id: stueck.id,
          nameKey: stueck.nameKey,
          preis: stueck.preis,
          bild: kachelVonTeil(stueck.id) ?? '',
          teile: mitTeil(getragen, fachPlatz, stueck.id),
          set: sets.find((s) => s.id === stueck.set),
        }),
    };
  })();

  const reiterListe: { id: Reiter; name: string; zeichen: React.JSX.Element }[] = [
    { id: 'skins', name: 'Sets', zeichen: <ZeichenSkin /> },
    { id: 'huete', name: 'Kopf', zeichen: <ZeichenHut /> },
    { id: 'hals', name: 'Hals', zeichen: <ZeichenHals /> },
    { id: 'brillen', name: 'Brille', zeichen: <ZeichenBrille /> },
    { id: 'oberteile', name: 'Oberteil', zeichen: <ZeichenOberteil /> },
    { id: 'emotes', name: 'Emotes', zeichen: <ZeichenEmote /> },
  ];

  const emoteFertig = (): void => setBuehnenEmote('stand');
  const schleife = rasterVon(buehnenEmote).schleife;
  const hinweis: Partial<Record<Reiter, string>> = {
    skins: 'Ein Set ist ein Look. Jedes Teil daraus kannst du danach mit anderen kombinieren.',
    huete: 'Alle Kopfteile aus allen Sets — einzeln oder mit dem ganzen Set.',
    hals: 'Schal, Fliege und mehr — aus allen Sets.',
    brillen: 'Mehr Brillen kommen mit neuen Sets.',
    oberteile: 'Kette und Pullunder — eins zur Zeit.',
  };

  return createPortal(
    <div className="sp sp-spind" role="dialog" aria-modal="true" aria-label="Spind">
      <div className="sp-buehne">
        <header className="sp-kopf">
          <button type="button" className="sp-rund" onClick={onClose} aria-label="Zurück">
            <Pfeil />
          </button>
          <h1 className="sp-titel">Spind</h1>
          <span className="sp-guthaben" aria-label={edelsteine ? `${me.gems} Edelsteine` : `${me.coins} Münzen`}>
            <img src={edelsteine ? '/hub/symbol-edelstein.webp' : '/hub/symbol-muenze.webp'} alt="" />
            {zahl(guthaben)}
          </span>
        </header>
        <button
          type="button"
          className="sp-buehnenfigur"
          aria-label="Winken"
          onClick={() => setBuehnenEmote(buehnenEmote === 'stand' ? 'winken' : buehnenEmote)}
        >
          <AnprobeFigur
            key={buehnenEmote}
            emote={buehnenEmote}
            hoehe="96cqh"
            teile={buehnenTeile}
            onFertig={schleife ? undefined : emoteFertig}
          />
        </button>
      </div>

      <nav className="sp-reiter" aria-label="Fächer">
        {reiterListe.map((r) => (
          <button
            key={r.id}
            type="button"
            className="sp-reiterknopf"
            data-an={reiter === r.id || undefined}
            aria-pressed={reiter === r.id}
            onClick={() => {
              setReiter(r.id);
              setFehler(null);
              // Ging das Laden schief, ist der Reiterwechsel der zweite Versuch.
              if (!shop) laden();
              setBuehnenEmote(r.id === 'emotes' ? (wahl.emotes as Emote) : 'stand');
            }}
          >
            {r.zeichen}
            {r.name}
          </button>
        ))}
      </nav>

      <div className="sp-fach">
        {hinweis[reiter] && <p className="sp-hinweis">{hinweis[reiter]}</p>}
        {!shop && reiter !== 'emotes' && !fehler && <p className="sp-hinweis">Der Spind wird aufgeschlossen …</p>}
        <div className="sp-raster">
          {kacheln.map((k) => (
            <button
              key={k.id}
              type="button"
              className="sp-kachel"
              data-gewaehlt={wahl[reiter] === k.id || undefined}
              style={{ backgroundImage: `url(${kachelBild(k.seltenheit)})` }}
              onClick={() => waehle(k.id)}
              aria-label={`${k.name}${k.marke ? ` (Set ${k.marke})` : ''}${unterText(k.unter)}`}
            >
              {k.marke && <span className="sp-kachel-set">{k.marke}</span>}
              <span className="sp-kachel-bild">{k.bild}</span>
              <span className="sp-kachel-schild">
                <strong>{k.name}</strong>
                <Unterzeile unter={k.unter} />
              </span>
            </button>
          ))}
        </div>
      </div>

      <footer className="sp-fuss">
        {fehler && (
          <p className="sp-fehler" role="alert">
            {fehler}
          </p>
        )}
        <button type="button" className="sp-gold" disabled={knopf.aus || laeuft} onClick={knopf.tun}>
          {laeuft ? '…' : knopf.text}
        </button>
      </footer>

      {frage && (
        <div className="sp-frage-grund" onClick={() => !laeuft && setFrage(null)}>
          <div className="sp-frage" role="alertdialog" aria-label={`${t(frage.nameKey)} kaufen`} onClick={(e) => e.stopPropagation()}>
            <img className="sp-frage-bild" src={frage.bild} alt="" />
            <h2>{t(frage.nameKey)}</h2>
            <p>
              Kostet <b>{zahl(zielPreis(frage))}</b> {edelsteine ? 'Edelsteine' : 'Münzen'} — du hast {zahl(guthaben)}.
            </p>
            {frage.set && !frage.set.besessen && (
              <p className="sp-hinweis">
                Oder das ganze Set {t(frage.set.nameKey)} für {zahl(preisVon(frage.set.preis))}.
              </p>
            )}
            {guthaben < zielPreis(frage) && <p className="sp-fehler">Dafür reicht es noch nicht.</p>}
            <div className="sp-frage-knoepfe">
              {/* Fokus auf „Abbrechen“: Die Rückfrage ist der Ort, an dem man steht, und Enter kauft so nichts. */}
              <button type="button" className="sp-holz" disabled={laeuft} onClick={() => setFrage(null)} autoFocus>
                Abbrechen
              </button>
              <button type="button" className="sp-gold sp-gold-klein" disabled={laeuft || guthaben < zielPreis(frage)} onClick={() => kaufen(frage)}>
                {laeuft ? 'Kauft …' : 'Kaufen'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}

/** Was die Kaufrückfrage kaufen soll: ein Set oder Teil (danach anziehen) oder ein Emote (danach vorführen). */
interface Kaufziel {
  readonly id: string;
  readonly nameKey: string;
  readonly preis: Preis;
  readonly bild: string;
  /** Der Look nach dem Kauf — wird gleich angezogen. */
  readonly teile?: readonly string[];
  /** Bei einem Einzelteil: sein Set, als Hinweis auf den günstigeren Weg. */
  readonly set?: RegalStueck;
  readonly emote?: Emote;
}

type Unter =
  | { art: 'traegt' }
  | { art: 'gekauft' }
  | { art: 'gratis' }
  | { art: 'geschenk' }
  | { art: 'frei' }
  | { art: 'bald' }
  | { art: 'preis'; betrag: number; edelsteine: boolean };

interface KachelDaten {
  readonly id: string;
  readonly name: string;
  readonly seltenheit: string;
  readonly unter: Unter;
  readonly bild: React.JSX.Element;
  /** Aus welchem Set (Schild oben links). */
  readonly marke?: string;
}

function unterText(unter: Unter): string {
  switch (unter.art) {
    case 'traegt':
      return ', angezogen';
    case 'gekauft':
      return ', gekauft';
    case 'gratis':
      return ', gehört dir';
    case 'geschenk':
      return ', nur zu bekommen';
    case 'bald':
      return ', kommt bald';
    case 'frei':
      return '';
    case 'preis':
      return `, ${unter.betrag} ${unter.edelsteine ? 'Edelsteine' : 'Münzen'}`;
  }
}

function Unterzeile({ unter }: { unter: Unter }): React.JSX.Element | null {
  switch (unter.art) {
    case 'traegt':
      return <span className="sp-marke is-an">✓ Angezogen</span>;
    case 'gekauft':
      return <span className="sp-marke is-gekauft">✓ Gekauft</span>;
    case 'gratis':
      return <span className="sp-marke is-gekauft">Gehört dir</span>;
    case 'geschenk':
      return <span className="sp-marke">Geschenk</span>;
    case 'bald':
      return <span className="sp-marke">Bald</span>;
    case 'frei':
      return null;
    case 'preis':
      return (
        <span className="sp-marke is-preis">
          <img src={unter.edelsteine ? '/hub/symbol-edelstein.webp' : '/hub/symbol-muenze.webp'} alt="" />
          {zahl(unter.betrag)}
        </span>
      );
  }
}

// Gezeichnete Reiterzeichen (keine Emoji: die sehen je Gerät anders aus).
function ZeichenSkin(): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor">
      <path d="M8 3l-5 3 2 5 2-1v11h10V10l2 1 2-5-5-3c-.5 1.7-2 3-4 3s-3.5-1.3-4-3z" />
    </svg>
  );
}
function ZeichenHut(): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor">
      <path d="M6 15c0-6 2.5-9 6-9s6 3 6 9zM2 17c3 2 17 2 20 0-1 3-19 3-20 0z" />
    </svg>
  );
}
function ZeichenBrille(): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width="22" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4">
      <circle cx="6.5" cy="13" r="4" />
      <circle cx="17.5" cy="13" r="4" />
      <path d="M10.5 12.5c1-1 2-1 3 0" />
    </svg>
  );
}
function ZeichenOberteil(): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2">
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4.5" fill="currentColor" stroke="none" />
    </svg>
  );
}
function ZeichenEmote(): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      {/* Feste Goldfarbe: auf dem aktiven (goldenen) Reiter wäre `currentColor` dunkel und das Gesicht weg. */}
      <circle cx="12" cy="12" r="10" fill="#ffd24a" stroke="#7a4a0a" strokeWidth="1.2" />
      <circle cx="8.5" cy="10" r="1.5" fill="#3a2208" />
      <circle cx="15.5" cy="10" r="1.5" fill="#3a2208" />
      <path d="M7.5 14c1.5 3 7.5 3 9 0" stroke="#3a2208" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}
function ZeichenHals(): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor">
      <path d="M4 7c4 3 12 3 16 0l1 3c-2 2-4 3-6 3l1 8h-4l-1-6-1 6H6l1-8c-2 0-4-1-5-3z" />
    </svg>
  );
}
