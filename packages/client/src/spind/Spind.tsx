import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

import { ApiError, api, type Me, type Platz, type Preis, type RegalStueck, type Shop } from '../api';
import { t, zahl } from '../i18n';
import { mitEdelsteinen } from '../plattform';
import { LobbyFigur } from '../startseite/LobbyFigur';
import { AnprobeFigur } from './AnprobeFigur';
import { StueckBild } from './StueckBild';
import { EMOTES, portraitVon, rasterVon, type Emote } from '../startseite/lobby';
import { Pfeil } from './ProfilNeu';
import { eigeneFigur, figurVonSkin, kachelBild } from './skin';
import { merkeSpindGesehen, type Reiter } from './spind-merker';

import './spind.css';

/**
 * Der Spind (Robin, 29.11.2026, Entwurf 1 `profil-p1.png`): oben die Figur auf
 * dem Podest, darunter die Reiter Skins, Hüte, Brillen und Emotes, ein Raster
 * aus gemalten Kacheln mit Seltenheitsrahmen und unten ein großer Knopf.
 *
 * **Was echt ist:** Skins kaufen und anziehen läuft gegen den Server
 * (`/api/shop/skin-…/buy`, `/api/me/avatar` mit Platz `skin`). Hüte und
 * Brillen sind die Stücke des Kleiderschranks; anziehen geht hier, gekauft
 * werden sie weiter im Tagesmarkt (der Server verkauft sie nur dort).
 *
 * **Was noch nicht geht:** Hüte und Brillen sitzen noch nicht auf dem
 * 3D-Pinguin — im Spind erscheinen sie als gemaltes Bild, die 3D-Modelle sind
 * ein späterer Schritt (Robin). Emotes lassen sich vorführen, gespeichert wird
 * keines; der Schneeball ist wie im Emote-Rad noch gesperrt.
 */
export function Spind({
  me,
  start = 'skins',
  onClose,
  onGeaendert,
  onTagesmarkt,
}: {
  me: Me;
  start?: Reiter;
  onClose: () => void;
  /** Nach Kauf oder Anziehen: `/api/me` neu laden (Guthaben, getragen). */
  onGeaendert: () => void;
  /** Ein Hut oder eine Brille, die man noch nicht hat: zum Tagesmarkt. */
  onTagesmarkt: (itemId: string) => void;
}): React.JSX.Element {
  const [reiter, setReiter] = useState<Reiter>(start);
  const [shop, setShop] = useState<Shop | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [frage, setFrage] = useState<Kaufziel | null>(null);
  const getragenSkin = me.avatar.skin ?? 'skin-basis';
  const [wahl, setWahl] = useState<Record<Reiter, string>>(() => ({
    skins: getragenSkin,
    huete: me.avatar.hut ?? '',
    brillen: me.avatar.brille ?? 'brille-keine',
    oberteile: me.avatar.oberteil ?? '',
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
  const skins = regal('skin');
  /**
   * Kaufbare Emotes (seit #466 Ware `lobbyemote` in tischware.ts, Kennung
   * `lobbyemote-<emote>`). Die freien Emotes stehen bewusst nicht im Katalog.
   * Anziehen gibt es nicht: Ein Emote spielt man ab, man trägt es nicht.
   */
  const emoteWaren = (shop?.tischware ?? []).filter((w) => w.art === 'lobbyemote');
  const huete = regal('hut');
  const brillen = regal('brille');
  const oberteile = regal('oberteil');
  /** Stücke und Platz je Reiter — eine Stelle statt verschachtelter Fragen. */
  const fach = (r: Reiter): { platz: Platz; liste: RegalStueck[] } =>
    r === 'skins'
      ? { platz: 'skin', liste: skins }
      : r === 'huete'
        ? { platz: 'hut', liste: huete }
        : r === 'oberteile'
          ? { platz: 'oberteil', liste: oberteile }
          : { platz: 'brille', liste: brillen };

  // Auf der Bühne steht der gewählte Skin, sonst der getragene — mit dem
  // getragenen Hut und der getragenen Brille. Im Reiter Hüte bzw. Brillen
  // probiert die Figur das angetippte Stück an, auch wenn es noch nicht
  // gehört (wie im Kleiderschrank: anprobieren geht immer).
  const buehnenFigur = reiter === 'skins' ? figurVonSkin(wahl.skins) : eigeneFigur(me);
  const buehnenHut = reiter === 'huete' ? wahl.huete || undefined : me.avatar.hut;
  const buehnenBrille = reiter === 'brillen' ? wahl.brillen : me.avatar.brille;
  const buehnenOberteil = reiter === 'oberteile' ? wahl.oberteile || undefined : me.avatar.oberteil;

  const melde = (err: unknown, ersatz: string): void => {
    setFehler(err instanceof ApiError ? t(err.messageKey) : ersatz);
  };

  const anziehen = (platz: Platz, itemId: string | null): void => {
    if (laeuft) return;
    setLaeuft(true);
    setFehler(null);
    void api
      .wear(platz, itemId)
      .then(() => {
        onGeaendert();
        if (platz === 'skin') setBuehnenEmote('jubeln');
      })
      .catch((err: unknown) => melde(err, 'Anziehen hat nicht geklappt.'))
      .finally(() => setLaeuft(false));
  };

  const kaufen = (ziel: Kaufziel): void => {
    if (laeuft) return;
    setLaeuft(true);
    setFehler(null);
    void api
      .buyItem(ziel.id, edelsteine ? 'gems' : 'coins')
      // Gekauft heißt angezogen: Wer 450 Edelsteine ausgibt, will den Pinguin
      // nicht erst suchen (wie im Kleiderschrank). Ein Emote führt er gleich vor.
      .then(() => (ziel.platz ? api.wear(ziel.platz, ziel.id).then(() => undefined) : undefined))
      .then(() => setBuehnenEmote(ziel.emote ?? 'jubeln'))
      .catch((err: unknown) => melde(err, 'Der Kauf hat nicht geklappt.'))
      .finally(() => {
        // Auch wenn nur das Anziehen danach scheitert, ist schon abgebucht:
        // Besitz und Guthaben in jedem Fall neu holen, sonst stünde der
        // gekaufte Skin weiter mit Preis da.
        setFrage(null);
        laden();
        onGeaendert();
      })
      .finally(() => setLaeuft(false));
  };

  const waehle = (id: string): void => {
    setWahl((alt) => ({ ...alt, [reiter]: id }));
    setFehler(null);
    if (reiter === 'skins') setBuehnenEmote('winken');
    if (reiter === 'emotes') setBuehnenEmote(id as Emote);
  };

  /**
   * Skins zahlt man im Spind in Edelsteinen (in der App, wo es keine gibt, in
   * Münzen). Hüte und Brillen verkauft der Server nur im Tagesmarkt gegen
   * Münzen — dort steht deshalb der Münzpreis, sonst stünde an der Kachel ein
   * Preis, zu dem man nirgends kaufen kann.
   */
  const inEdelsteinen = (stueck: RegalStueck): boolean => edelsteine && stueck.slot === 'skin';
  const preisVon = (stueck: RegalStueck): number => (inEdelsteinen(stueck) ? stueck.preis.gems : stueck.preis.coins);
  /** Was in der Rückfrage steht: Skins und Emotes zahlt man in Edelsteinen (in der App in Münzen). */
  const zielPreis = (ziel: Kaufziel): number => (edelsteine ? ziel.preis.gems : ziel.preis.coins);
  const guthaben = edelsteine ? me.gems : me.coins;

  // --- Raster je Reiter -----------------------------------------------------
  const kacheln = useMemo((): KachelDaten[] => {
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
              : { art: 'preis', betrag: edelsteine ? ware.preis.gems : ware.preis.coins, edelsteine }
            : // Ein Emote mit Preis, das der Katalog (noch) nicht führt, ist nicht zu haben.
              e.preis
              ? { art: 'bald' }
              : { art: 'frei' },
          bild: <LobbyFigur figur={eigeneFigur(me)} emote={e.emote} hoehe="100cqh" standbild={0.45} />,
        };
      });
    }
    const { platz: fachPlatz, liste: stuecke } = fach(reiter);
    const getragen = reiter === 'skins' ? getragenSkin : reiter === 'brillen' ? (me.avatar.brille ?? 'brille-keine') : me.avatar[fachPlatz];
    return stuecke.map((s) => ({
      id: s.id,
      name: t(s.nameKey),
      seltenheit: s.seltenheit,
      unter:
        s.id === getragen
          ? { art: 'traegt' }
          : s.besessen
            ? // Was nichts kostet, hat niemand gekauft — es gehört allen.
              { art: s.preis.gems === 0 && s.preis.coins === 0 ? 'gratis' : 'gekauft' }
            : s.geschenk
              ? { art: 'geschenk' }
              : { art: 'preis', betrag: preisVon(s), edelsteine: inEdelsteinen(s) },
      bild:
        reiter === 'skins' ? (
          <img src={portraitVon(figurVonSkin(s.id))} alt="" />
        ) : (
          <StueckBild itemId={s.id} slot={s.slot === 'skin' ? 'hut' : s.slot} groesse={4.2} />
        ),
    }));
    // preisVon hängt nur an `edelsteine`, das sich zur Laufzeit nicht ändert.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reiter, skins, huete, brillen, oberteile, getragenSkin, me, shop]);

  // --- der große Knopf ------------------------------------------------------
  const knopf = ((): { text: string; aus?: boolean; tun?: () => void } => {
    const id = wahl[reiter];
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
    const { platz, liste } = fach(reiter);
    const stueck = liste.find((s) => s.id === id);
    if (!stueck) return { text: reiter === 'huete' ? 'Hut wählen' : 'Wählen', aus: true };
    const traegt = reiter === 'skins' ? getragenSkin === id : me.avatar[platz] === id;
    if (traegt) {
      // Hut und Oberteil legt man ab; einen Skin nicht — man zieht einen
      // anderen an. Die Brille hat dafür ihr eigenes Stück „keine“.
      if (platz === 'hut' || platz === 'oberteil') return { text: 'Ablegen', tun: () => anziehen(platz, null) };
      return { text: 'Angezogen ✓', aus: true };
    }
    if (stueck.besessen) return { text: 'Anziehen', tun: () => anziehen(platz, id) };
    if (stueck.geschenk) return { text: 'Nur zu bekommen', aus: true };
    if (platz !== 'skin') return { text: 'Im Tagesmarkt ansehen', tun: () => onTagesmarkt(id) };
    return {
      text: 'Kaufen',
      tun: () => setFrage({ id: stueck.id, nameKey: stueck.nameKey, preis: stueck.preis, bild: portraitVon(figurVonSkin(stueck.id)), platz: 'skin' }),
    };
  })();

  const reiterListe: { id: Reiter; name: string; zeichen: React.JSX.Element }[] = [
    { id: 'skins', name: 'Skins', zeichen: <ZeichenSkin /> },
    { id: 'huete', name: 'Hüte', zeichen: <ZeichenHut /> },
    { id: 'brillen', name: 'Brillen', zeichen: <ZeichenBrille /> },
    { id: 'oberteile', name: 'Oberteile', zeichen: <ZeichenOberteil /> },
    { id: 'emotes', name: 'Emotes', zeichen: <ZeichenEmote /> },
  ];

  const emoteFertig = (): void => setBuehnenEmote('stand');
  const schleife = rasterVon(buehnenEmote).schleife;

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
            key={`${buehnenFigur}-${buehnenEmote}`}
            figur={buehnenFigur}
            emote={buehnenEmote}
            hoehe="96cqh"
            hut={buehnenHut}
            brille={buehnenBrille}
            oberteil={buehnenOberteil}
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
        {(reiter === 'huete' || reiter === 'brillen' || reiter === 'oberteile') && (
          <p className="sp-hinweis">Auf dem 3D-Pinguin bald — getragen wird es schon jetzt.</p>
        )}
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
              aria-label={`${k.name}${unterText(k.unter)}`}
            >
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

/** Was die Kaufrückfrage kaufen soll: ein Skin (danach anziehen) oder ein Emote (danach vorführen). */
interface Kaufziel {
  readonly id: string;
  readonly nameKey: string;
  readonly preis: Preis;
  readonly bild: string;
  readonly platz?: Platz;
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
