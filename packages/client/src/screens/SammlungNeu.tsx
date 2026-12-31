import { gezeichnet, zeichnung } from "../illustrationen";
import { imUmfang, imKalender } from "../umfang";
import { inAppSichtbar } from "../app-sichtbar";
import { lazy, Suspense } from "react";
import { HubBildIcon } from './HubBildIcon';
import { useEffect, useRef, useState } from "react";
import { api, type Me, type Shop, type RegalWare } from "../api";
import { decksFor, RUECKEN } from "../decks";
import { SZENEN } from "../szenen";
import { t, zahl } from "../i18n";
import { tf } from "../i18n/einsetzen";
import { FIGURENSAETZE } from "../minispiele/brochess/figurensatz";
import { useRueckfrage } from "./HbBlatt";
import { marktName } from "./MarktBild";
import { bannerFuer } from "./StartNeu";
import { Fehler, Laedt } from "./Zustand";
import {
  SammlungVorschau,
  SammelIcon,
  type SammelBereich,
} from "./SammlungVorschau";
import "./tagesmarkt.css";
import "./sammlung.css";
import "./kategorie-register.css";

const Kartenalbum = lazy(() => import("./SammlungKartenalbum"));
const AlbumVorschau = lazy(() => import("./SammlungKartenalbum").then((m) => ({ default: m.AlbumVorschau })));
/**
 * Spiele, deren Sammlung ein Album ist und keine Designbereiche.
 *
 * Feldherr stand bis zum 06.12.2026 mit drin: Dort gibt es nichts zu sammeln
 * (das Album zeigte nur die Kartentexte), und im Adventskalender-Update ist
 * Feldherr nicht dabei.
 */
export const albumSpiele = new Set(["dreckbro", "brobluff", "mememory", "tafelrunde", "partykiste"]);
const designSpiele = new Set(["doppelkopf", "skat", "wizard", "cambio", "easypoker", "brochess"]);
const bildFuer = (id: string) => zeichnung(id) ?? bannerFuer(id);
/*
 * Ein Album-Spiel hat seit dem 06.12.2026 keinen eigenen „offen"-Zustand
 * mehr: Im eigenen Reiter steht das Album sofort da, im Reiter „Alle" eine
 * Vorschau, die zum Reiter fuehrt. Ein Knopf „Karten ansehen" mit „Zur
 * Übersicht" zurueck war ein Umweg ueber eine Seite, die nur diesen Knopf
 * enthielt.
 */
type Offen = { spiel: string; art: SammelBereich };
/** Spielübersicht → aktuell ausgerüstete Bereiche → gezielte Auswahl. Kaufen bleibt im Shop. */
export function SammlungNeu({
  me,
  onThemeChange,
  onShop,
  spiel = "alle",
  onSpiel,
  einstieg,
}: {
  me: Me;
  onThemeChange: (
    gameId: string,
    teil: { cardDeck?: string; tableScene?: string; cardBack?: string },
  ) => void;
  onShop?: (spiel: string, artikel?: string) => void;
  spiel?: string;
  einstieg?: { spiel: string; art: SammelBereich | null } | null;
  onSpiel?: (spiel: string) => void;
  onGekauft?: () => void;
  details?: (gameId: string, zurueck: () => void) => React.ReactNode;
}) {
  const [shop, setShop] = useState<Shop | null>(null);
  const [filter, setFilter] = useState(spiel === "pinguin" ? "alle" : spiel);
  const [offen, setOffen] = useState<Offen | null>(null);
  const [spiele, setSpiele] = useState<string[]>([
    "doppelkopf",
    "skat",
    "brochess",
  ]);
  const [fehler, setFehler] = useState(false);
  const rolle = useRef<HTMLDivElement>(null),
    titel = useRef<HTMLHeadingElement>(null),
    rueckkehr = useRef<HTMLButtonElement | null>(null),
    position = useRef(0);
  const [frage, rueckfrage] = useRueckfrage();
  const laden = () => {
    setFehler(false);
    void api
      .shop()
      .then(setShop)
      .catch(() => setFehler(true));
  };
  useEffect(laden, [me.coins]);
  useEffect(() => {
    setFilter(spiel === "pinguin" ? "alle" : spiel);
    setOffen(null);
  }, [spiel]);
  useEffect(() => {
    if (!einstieg) return;
    // Ein Designknopf am Spieleinstieg öffnet genau diesen Bereich, auch
    // wenn die Collection schon einmal für dasselbe Spiel geöffnet war.
    setFilter(einstieg.spiel);
    setOffen(einstieg.art ? { spiel: einstieg.spiel, art: einstieg.art } : null);
    position.current = 0;
  }, [einstieg]);
  useEffect(() => {
    void api
      .games()
      .then((liste) => {
        const ids = liste
          .filter(
            (g) =>
              g.availability === "playable" &&
              inAppSichtbar(g.id) && imKalender(g.id) &&
              (designSpiele.has(g.id) || albumSpiele.has(g.id)),
          )
          .map((g) => g.id);
        if (imUmfang("schwimmen")) ids.push("schwimmen");
        if (ids.length) setSpiele(ids);
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (rolle.current) rolle.current.scrollTop = offen ? 0 : position.current;
    if (offen) titel.current?.focus({ preventScroll: true });
    else if (rueckkehr.current)
      document
        .getElementById(rueckkehr.current.id)
        ?.focus({ preventScroll: true });
  }, [offen]);
  const ware = (art: SammelBereich, wert: string) =>
    shop?.tischware.find((w) => w.art === art && w.wert === wert);
  const imShop = (gameId: string, w: RegalWare) =>
    w.nurErspielt
      ? frage(
          {
            titel: marktName(w),
            text: t("sammlung.nurErspielt"),
            ja: t("sammlung.verstanden"),
          },
          () => {},
        )
      : frage(
          {
            titel: marktName(w),
            text: t("sammlung.nichtBesessen"),
            ja: t("sammlung.zumShopJa"),
          },
          () => onShop?.(gameId, w.id),
        );
  const bereiche = (id: string): SammelBereich[] =>
    albumSpiele.has(id) ? [] : id === "schwimmen" ? ["blatt", "ruecken"] : id === "brochess" ? ["blatt"] : ["blatt", "szene", "ruecken"];
  const bereichName = (id: string, art: SammelBereich) =>
    t(
      art === "szene"
        ? "sammlung.tisch"
        : art === "ruecken"
          ? "sammlung.ruecken"
          : id === "brochess"
            ? "sammlung.figuren"
            : "sammlung.blaetter",
    );
  const gewaehlt = (id: string, art: SammelBereich) => {
    const thema = me.themes[id];
    return art === "szene"
      ? thema?.tableScene || "stube"
      : art === "ruecken"
        ? thema?.cardBack || "standard"
        : thema?.cardDeck || (id === "schwimmen" ? "pinguin" : "text");
  };
  const auswahlName = (id: string, art: SammelBereich, wert: string) =>
    id === "brochess"
      ? (FIGURENSAETZE.find((s) => s.id === wert)?.name ?? t("deck.klassisch"))
      : marktName({ art, wert, nameKey: "" });
  const waehlen = (id: string, art: SammelBereich, wert: string) =>
    onThemeChange(
      id,
      art === "szene"
        ? { tableScene: wert }
        : art === "ruecken"
          ? { cardBack: wert }
          : { cardDeck: wert },
    );
  const liste = (id: string, art: SammelBereich) =>
    (art === "szene"
      ? SZENEN
      : art === "ruecken"
        ? RUECKEN
        : id === "brochess"
          ? FIGURENSAETZE
          : decksFor(id)
    ).map((e) => e.id);
  const gewechselt = (id: string) => {
    position.current = 0;
    rueckkehr.current = null;
    setOffen(null);
    setFilter(id);
    onSpiel?.(id);
    if (rolle.current) rolle.current.scrollTop = 0;
  };
  const oeffnen = (
    e: React.MouseEvent<HTMLButtonElement>,
    id: string,
    art: Offen["art"],
  ) => {
    position.current = rolle.current?.scrollTop ?? 0;
    rueckkehr.current = e.currentTarget;
    setOffen({ spiel: id, art });
  };
  const vorschau = (id: string, art: SammelBereich, wert: string) => (
    <SammlungVorschau
      spiel={id}
      art={art}
      wert={wert}
      deck={gewaehlt(id, "blatt")}
    />
  );
  return (
    <div className="hb-spiele sammlung-neu" data-gezeichnet={gezeichnet || undefined}>
      <header className="hb-kopfzeile">
        <h1 className="hb-titel">{t("sammlung.titel")}</h1>
        <button
          className="sam-shoplink"
          onClick={() => onShop?.(offen?.spiel ?? filter)}
        >
          <HubBildIcon motiv="shop" />{t("sammlung.zumShop")}
        </button>
      </header>
      <div
        className="hb-chips sam-spielchips kategorie-register"
        role="tablist"
        aria-label={t("sammlung.chips")}
      >
        {["alle", ...spiele].map((id) => (
          <button
            key={id}
            role="tab"
            aria-selected={filter === id}
            className={`hb-chip${filter === id ? " is-an" : ""}`}
            onClick={() => gewechselt(id)}
          >
            {id === "alle" || id === "pinguin" ? (
              <SammelIcon art={id} />
            ) : (
              <img src={bildFuer(id)} alt="" />
            )}
            {id === "alle"
              ? t("sammlung.alle")
              : id === "pinguin"
                ? t("sammlung.meinPinguin")
                : t(`game.${id}`)}
          </button>
        ))}
      </div>
      <div className="hb-spiele-rolle sam-rolle" ref={rolle}>
        {fehler && (
          <Fehler text={t("sammlung.ladeFehler")} knopf={t("sammlung.erneut")} onKnopf={laden} />
        )}
        {!shop && !fehler && <Laedt text={t("sammlung.laedt")} />}
        {!offen && (
          <>
            {spiele
                .filter((id) => (shop || albumSpiele.has(id)) && (filter === "alle" || filter === id))
                .map((gameId) => albumSpiele.has(gameId) ? (
                  <section className="sam-spiel" key={gameId}>
                    <h2 className="sam-spieltitel">
                      <img src={bildFuer(gameId)} alt="" />
                      <span>
                        {t(`game.${gameId}`)}
                        <small>{t("sammlung.kartenalbum")}</small>
                      </span>
                    </h2>
                    {filter === gameId ? (
                      <Suspense fallback={<Laedt text={t("sammlung.laedt")} />}>
                        <Kartenalbum spiel={gameId} istAufsicht={me.entitlements.staff} />
                      </Suspense>
                    ) : (
                      <button
                        type="button"
                        className="sam-albumkachel"
                        aria-label={t(`game.${gameId}`)}
                        onClick={() => gewechselt(gameId)}
                      >
                        <Suspense fallback={<span className="sam-albumvorschau" />}>
                          <AlbumVorschau spiel={gameId} />
                        </Suspense>
                        <span className="sam-albumpfeil" aria-hidden="true">›</span>
                      </button>
                    )}
                  </section>
                ) : (
                  <section className="sam-spiel" key={gameId}>
                    <h2 className="sam-spieltitel">
                      <img src={bildFuer(gameId)} alt="" />
                      <span>
                        {t(`game.${gameId}`)}
                        <small>{t("sammlung.deinStil")}</small>
                      </span>
                    </h2>
                    <div
                      className="sam-bereichskacheln"
                      aria-label={tf("sammlung.designbereiche", {
                        spiel: t(`game.${gameId}`),
                      })}
                    >
                      {bereiche(gameId).map((art) => {
                        const wert = gewaehlt(gameId, art),
                          name = bereichName(gameId, art);
                        return (
                          <button
                            type="button"
                            id={`sam-einstieg-${gameId}-${art}`}
                            className={`sam-bereichskachel ist-${art}`}
                            key={art}
                            onClick={(e) => oeffnen(e, gameId, art)}
                          >
                            <span className="sam-kachelkopf">
                              <SammelIcon
                                art={gameId === "brochess" ? "figuren" : art}
                              />
                              <strong>{name}</strong>
                              <span aria-hidden="true">›</span>
                            </span>
                            {vorschau(gameId, art, wert)}
                            <span className="sam-ausgeruestet">
                              <small>{t("sammlung.aktuell")}</small>
                              <b>{auswahlName(gameId, art, wert)}</b>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                ))}

          </>
        )}
        {offen && shop && (
          <section className="sam-auswahl">
            <button className="sam-zurueck" onClick={() => setOffen(null)}>
              ‹ {t("sammlung.zurUebersicht")}
            </button>
            <div className="sam-detailtitel">
              <SammelIcon
                art={offen.spiel === "brochess" ? "figuren" : offen.art}
              />
              <div>
                <small>{t(`game.${offen.spiel}`)}</small>
                <h2 tabIndex={-1} ref={titel}>
                  {bereichName(offen.spiel, offen.art)}
                </h2>
              </div>
            </div>
            <nav
              className="sam-bereichwechsel"
              aria-label={tf("sammlung.designbereiche", {
                spiel: t(`game.${offen.spiel}`),
              })}
            >
              {bereiche(offen.spiel).map((art) => (
                <button
                  key={art}
                  aria-pressed={offen.art === art}
                  onClick={() => setOffen({ ...offen, art })}
                >
                  <SammelIcon
                    art={offen.spiel === "brochess" ? "figuren" : art}
                  />
                  {bereichName(offen.spiel, art)}
                </button>
              ))}
            </nav>
            <p className="sam-hinweis">{t("sammlung.auswahlText")}</p>
            <div
              className={`sam-raster${offen.art === "szene" ? " ist-tische" : ""}`}
            >
              {liste(offen.spiel, offen.art).map((wert) => {
                const auswahlArt = offen.art;
                const w = ware(auswahlArt, wert),
                  klassisch = offen.spiel === "brochess" && wert === "text";
                if (!w && !klassisch) return null;
                const aktiv = gewaehlt(offen.spiel, auswahlArt) === wert,
                  besessen = klassisch || (offen.spiel === "schwimmen" && auswahlArt === "blatt" && wert === "pinguin") || w?.besessen;
                return (
                  <button
                    type="button"
                    key={wert}
                    className={`sam-design${aktiv ? " ist-aktiv" : ""}${besessen ? "" : " ist-zu"}`}
                    aria-pressed={aktiv}
                    onClick={() =>
                      besessen
                        ? waehlen(offen.spiel, auswahlArt, wert)
                        : w && imShop(offen.spiel, w)
                    }
                  >
                    {vorschau(offen.spiel, auswahlArt, wert)}
                    <strong>
                      {w
                        ? marktName(w)
                        : auswahlName(offen.spiel, auswahlArt, wert)}
                    </strong>
                    <small>
                      {aktiv
                        ? t("sammlung.ausgewaehlt")
                        : besessen
                          ? t("sammlung.auswaehlen")
                          : w?.nurErspielt
                            ? t("sammlung.erspielen")
                            : (
                              <>
                                {/* Zwei Zeilen mit Absicht: In einer brach „600 Münzen · Zum Shop" mitten im Satz um. */}
                                <span>{tf("sammlung.gesperrt", { preis: zahl(w?.preis.coins ?? 0) })}</span>
                                <span>{t("sammlung.zumShop")}</span>
                              </>
                            )}
                    </small>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
      {rueckfrage}
    </div>
  );
}
