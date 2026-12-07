import { useState } from "react";
import type { Spiel } from "@brauweg/broremote-kern";
import { BroIcon, type BroSymbol } from "./BroIcon";

export function BroEinstieg({
  spiel,
  eroeffnen,
  beitreten,
  solo,
  netzwerk,
}: {
  spiel: Spiel;
  eroeffnen(): void;
  beitreten(): void;
  solo(): void;
  netzwerk: React.ReactNode;
}): React.JSX.Element {
  const [hilfe, setHilfe] = useState(false);
  const aktionen: {
    titel: string;
    text: string;
    icon: BroSymbol;
    klick(): void;
  }[] = [
    {
      titel: "Lobby eröffnen",
      text: "Dieses Gerät zeigt das Spiel.",
      icon: "bildschirm",
      klick: eroeffnen,
    },
    {
      titel: "Lobby beitreten",
      text: "Dein Handy ist der Controller.",
      icon: "qr",
      klick: beitreten,
    },
    {
      titel: "Solo Play",
      text:
        spiel === "building"
          ? "Playground auf diesem Gerät."
          : spiel === "kegeln"
            ? "Auf diesem Gerät, allein oder gegen Bots."
            : spiel === "kart"
              ? "Normales Rennen auf diesem Gerät."
              : "Auf diesem Gerät gegen Bots.",
      icon: "solo",
      klick: solo,
    },
    {
      titel: "Spielanleitung",
      text: "So funktioniert’s.",
      icon: "anleitung",
      klick: () => setHilfe((v) => !v),
    },
  ];
  return (
    <>
      <div className="br-aktionsraster">
        {aktionen.map((a) => (
          <button
            type="button"
            className="br-aktionskarte"
            key={a.titel}
            onClick={a.klick}
            aria-expanded={a.icon === "anleitung" ? hilfe : undefined}
            aria-controls={
              a.icon === "anleitung" ? "br-spielanleitung" : undefined
            }
          >
            <BroIcon name={a.icon} />
            <strong>{a.titel}</strong>
            <span>{a.text}</span>
          </button>
        ))}
      </div>
      {hilfe && (
        <section className="br-anleitung br-panel" id="br-spielanleitung">
          <h2>Zusammen spielen</h2>
          <ol>
            <li>Öffne die Lobby auf einem großen Bildschirm oder iPad.</li>
            <li>
              Alle scannen den QR-Code mit ihrem Handy und wählen einen Namen.
            </li>
            <li>
              Auf den Handys „Ich bin bereit“ tippen. Der Gastgeber startet.
            </li>
          </ol>
          <h3>{spiel === "building" ? "Bro Building Battle" : spiel === "kegeln" ? "Pinguin-Kegeln" : spiel === "kart" ? "Pinguin-Kartrennen" : "BroTanks"}</h3>
          <p>
            {spiel === "building"
              ? "Verschiebe und drehe die Teile. Erreiche 16 Meter und halte deinen Turm drei Sekunden im Ziel. Ein erhaltenes Item setzt du ein, bevor du weiterbaust."
              : spiel === "kegeln"
                ? "Zieh am Handy nach unten und lass los: Je weiter, desto schneller die Kugel. Der Drall-Regler biegt sie hinten auf der Bahn ab. Ein Strike zählt die nächsten zwei Würfe dazu, ein Spare den nächsten."
                : spiel === "kart"
                  ? "Der große Bildschirm zeigt das Rennen, für jeden ein eigener Ausschnitt. Am Handy lenkst du mit den Pfeilen oder durch Neigen, DRIFT gehalten lädt einen Turbo, Item wirft, was du eingesammelt hast. Freie Plätze fahren Bots."
                  : "Stelle Winkel und Stärke ein, wähle eine Waffe und feuere. Achte auf den Wind. Fahren und taktische Items helfen dir, deinen Panzer im Spiel zu halten."}
          </p>
          <p className="br-leise">
            Du kannst den Controller hochkant oder quer halten.
          </p>
          <button className="br-link" onClick={() => setHilfe(false)}>
            Anleitung schließen
          </button>
        </section>
      )}
      <details className="br-optionen">
        <summary>Verbindung einstellen</summary>
        {netzwerk}
      </details>
    </>
  );
}
