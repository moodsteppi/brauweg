import { zeichnung } from '../illustrationen';
import { useEffect, useState } from "react";
import type { Spiel } from "@brauweg/broremote-kern";
import { api } from "../api";
import { t } from "../i18n";
import { istTestumgebung } from "../testumgebung";
import { imKalender, imUmfang } from "../umfang";

/**
 * Dieselben Einstiege im Games-Tab und beim direkten Aufruf von BroRemote.
 * Übersetzte Texte sind Getter: Als feste Zeichenkette fröre die Sprache beim Laden ein.
 */
export const BRO_SPIELE: readonly {
  id: Spiel;
  readonly name: string;
  bild: string;
  readonly spieler: string;
}[] = [
  {
    id: "building",
    name: "Bro Building Battle",
    bild: zeichnung("building") ?? "/broremote/baumeister.webp",
    get spieler() {
      return t("spielwahl.broremote.building");
    },
  },
  {
    id: "brotanks",
    name: "BroTanks",
    bild: zeichnung("brotanks") ?? "/broremote/ausbau/tanks.webp",
    get spieler() {
      return t("spielwahl.broremote.brotanks");
    },
  },
  {
    id: "kegeln",
    get name() {
      return t("game.kegeln");
    },
    bild: zeichnung("kegeln") ?? "/kegeln/kachel.webp",
    get spieler() {
      return t("spielwahl.broremote.kegeln");
    },
  },
  {
    id: "kart",
    get name() {
      return t("game.kart");
    },
    bild: "/hub/banner-kart.webp",
    get spieler() {
      return t("spielwahl.broremote.kart");
    },
  },
];

/** Name eines Spiels in der Sprache des Geräts. Bro Building Battle und BroTanks heißen überall gleich. */
export function spielName(spiel: Spiel): string {
  return BRO_SPIELE.find((g) => g.id === spiel)?.name ?? "BroRemote";
}

/**
 * Welche BroRemote-Spiele es hier gerade gibt. Mit Kalender (App) hing bis
 * zum 06.12.2026 das ganze Regal an einem Türchen `broremote` — in Toms
 * neuer Reihenfolge gibt es das nicht mehr, und der BroRemote-Reiter der App
 * blieb den ganzen Dezember leer. Jetzt hat jedes Spiel seine eigene Tür:
 * Building Battle die 20, Kegeln die 19 (über den Umfang), BroTanks geht mit
 * Building Battle auf. Ein altes `broremote`-Türchen öffnet weiter alle.
 */
export function broSpieleFrei(): typeof BRO_SPIELE {
  const remote = imKalender("broremote");
  return BRO_SPIELE.filter((g) =>
    g.id === "kegeln" ? imUmfang("kegeln") : g.id === "kart" ? imUmfang("kart") : remote || imKalender("building"),
  );
}

export function spielAusAdresse(): Spiel | null {
  const spiel = new URLSearchParams(window.location.search).get("spiel");
  return spiel === "building" || spiel === "brotanks" || spiel === "kegeln" || spiel === "kart" ? spiel : null;
}

/**
 * Pinguin-Kegeln ist vorerst nur auf staging und dev freigegeben (`imUmfang('kegeln')`).
 * BroRemote läuft auch ohne Anmeldung, und ohne `/api/me` kennt der Client den
 * Umfang nicht (imUmfang hieße dann „alles an“). Darum: bis `/api/me`
 * antwortet nur auf Vorschau-Adressen zeigen, danach gilt der Umfang.
 */
export function vorschauAdresse(): boolean {
  return istTestumgebung(window.location.hostname);
}
/**
 * Bro Building Battle steht auf Türchen 20 (Tom, 06.12.2026). In der App mit
 * Kalender erst ab dieser Tür, sonst immer (imKalender ist ohne Kalender ja).
 */
export function useBuildingFrei(): boolean {
  const [frei, setFrei] = useState(true);
  useEffect(() => {
    let aus = false;
    void api.me().then(() => { if (!aus) setFrei(imKalender("broremote") || imKalender("building")); }).catch(() => {});
    return () => { aus = true; };
  }, []);
  return frei;
}

export function useKegelnFrei(): boolean {
  const [frei, setFrei] = useState(vorschauAdresse);
  useEffect(() => {
    let aus = false;
    void api.me().then(() => { if (!aus) setFrei(imUmfang("kegeln")); }).catch(() => {});
    return () => { aus = true; };
  }, []);
  return frei;
}

/** Kartrennen in BroRemote: wie Kegeln an den Umfang gebunden (`imUmfang('kart')`), vorher nur auf Vorschau-Adressen. */
export function useKartFrei(): boolean {
  const [frei, setFrei] = useState(vorschauAdresse);
  useEffect(() => {
    let aus = false;
    void api.me().then(() => { if (!aus) setFrei(imUmfang("kart")); }).catch(() => {});
    return () => { aus = true; };
  }, []);
  return frei;
}
