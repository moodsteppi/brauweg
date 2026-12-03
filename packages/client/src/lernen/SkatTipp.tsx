import './lernen.css';

import type { SkatRoundView } from '../protocol';

/**
 * Der Tipp am Skat-Uebungstisch (Lektion „Dein erstes Spiel", Robin
 * 03.12.2026). Gegenstueck zu LernTipp.tsx beim Doppelkopf.
 *
 * Ein Satz zur Lage, nur aus der Sicht: Phase, wer am Zug ist, wer allein
 * spielt, wie viele Karten `legal` erlaubt. Beim Reizen nennt er den hoechsten
 * Wert aus der Reizhilfe des Servers (`reizHilfe`) — er rechnet keinen
 * Spielwert selbst aus (CLAUDE.md).
 */
export function SkatTipp({ round, meinSitz }: { round: SkatRoundView; meinSitz: number }): React.JSX.Element | null {
  const satz = skatTippText(round, meinSitz);
  if (!satz) return null;
  // Wie beim Doppelkopf: Beim Bedienen dunkelt lernen.css die nicht erlaubten
  // Handkarten ab — nur dann stimmt „Nur die hellen Karten".
  const bedienen =
    round.phase === 'stich' && round.isMyTurn && round.trick.length > 0 && round.legal.length < round.hand.length;
  return (
    <div className="ln-tipp" role="status" data-bedienen={bedienen ? '' : undefined}>
      <span className="ln-tipp-symbol" aria-hidden="true">
        ?
      </span>
      <span>{satz}</span>
    </div>
  );
}

/** Ein Satz zur Lage. Eigene Funktion, damit er sich ohne Tisch pruefen laesst. */
export function skatTippText(round: SkatRoundView, meinSitz: number): React.ReactNode {
  const dran = round.isMyTurn;
  const allein = round.declarer === meinSitz;
  switch (round.phase) {
    case 'reizen': {
      if (round.reiz.amZug !== meinSitz) return <>Die anderen reizen. Wer am höchsten bietet, spielt allein.</>;
      const farben = round.reizHilfe.filter((z) => z.spiel !== 'null' && z.spiel !== 'grand');
      const bestes = farben.length > 0 ? Math.max(...farben.map((z) => z.maxWert)) : 0;
      return (
        <>
          Dein höchstes Farbspiel ist <b>{bestes}</b> wert — für ein Farbspiel reiz nicht höher. Hast du kaum Buben und
          Trümpfe, sag lieber <b>„Weg"</b>.
        </>
      );
    }
    case 'skat':
      return dran ? (
        <>
          Du spielst allein! <b>Nimm den Skat auf</b> — zwei Karten mehr zum Aussuchen.
        </>
      ) : null;
    case 'druecken':
      return dran ? (
        <>
          Tippe <b>zwei Karten</b> an, die du nicht brauchst. Was du drückst, zählt am Ende für dich.
        </>
      ) : null;
    case 'ansage':
      return dran ? (
        <>
          Sag die Farbe an, von der du die <b>meisten Karten</b> hast — mit deinen Buben sind das deine Trümpfe.
        </>
      ) : null;
    case 'stich': {
      // Ramsch (alle haben gepasst): kein Alleinspieler, keine Partner.
      if (round.gameType?.kind === 'ramsch') {
        return (
          <>
            <b>Ramsch:</b> Jeder spielt für sich, wer die meisten Augen hat, verliert. Wirf Asse und Zehnen ab, wenn du
            nicht bedienen musst.
          </>
        );
      }
      if (!dran) {
        return allein ? (
          <>Du spielst allein gegen beide. Schau, welche Trümpfe noch fallen.</>
        ) : (
          <>Ihr seid zu zweit gegen den Alleinspieler. Schau, was dein Partner legt.</>
        );
      }
      if (round.trick.length === 0) {
        return allein ? (
          <>
            <b>Du spielst aus.</b> Spiel Trumpf, damit die Gegner ihre Trümpfe abgeben müssen.
          </>
        ) : (
          <>
            <b>Du spielst aus.</b> Ein Ass in einer Fehlfarbe holt oft den Stich.
          </>
        );
      }
      if (round.legal.length < round.hand.length) {
        return (
          <>
            <b>Bedienen:</b> Nur die hellen Karten sind erlaubt.
          </>
        );
      }
      return allein ? (
        <>Du darfst jede Karte legen. Musst du nicht bedienen, sticht jeder Trumpf.</>
      ) : (
        <>Du darfst jede Karte legen. Gewinnt dein Partner gerade, leg ihm Augen dazu.</>
      );
    }
    default:
      return null;
  }
}
