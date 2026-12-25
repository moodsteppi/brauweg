import { useState } from "react";
import type { Spiel } from "@brauweg/broremote-kern";
import { t } from "../i18n";
import { BroIcon, type BroSymbol } from "./BroIcon";
import { spielName } from "./spiele";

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
      titel: t('broremote.eroeffnen'),
      text: t('broremote.eroeffnen.text'),
      icon: "bildschirm",
      klick: eroeffnen,
    },
    {
      titel: t('broremote.beitreten'),
      text: t('broremote.beitreten.kurz'),
      icon: "qr",
      klick: beitreten,
    },
    {
      titel: "Solo Play",
      text: t(`broremote.solo.${spiel}`),
      icon: "solo",
      klick: solo,
    },
    {
      titel: t('broremote.hilfe'),
      text: t('broremote.hilfe.text'),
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
          <h2>{t('broremote.hilfe.titel')}</h2>
          <ol>
            <li>{t('broremote.hilfe.schritt1')}</li>
            <li>{t('broremote.hilfe.schritt2')}</li>
            <li>{t('broremote.hilfe.schritt3')}</li>
          </ol>
          <h3>{spielName(spiel)}</h3>
          <p>{t(`broremote.hilfe.${spiel}`)}</p>
          <p className="br-leise">{t('broremote.hilfe.halten')}</p>
          <button className="br-link" onClick={() => setHilfe(false)}>
            {t('broremote.hilfe.zu')}
          </button>
        </section>
      )}
      <details className="br-optionen">
        <summary>{t('broremote.netzwerk')}</summary>
        {netzwerk}
      </details>
    </>
  );
}
