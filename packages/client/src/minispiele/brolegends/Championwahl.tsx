/**
 * BroLegends: die Champion-Wahl auf dem Startblatt (Tom, 12.12.2026: „es gibt jetzt Champions, dass man nicht
 * mehr so frei wählen kann"). Vier Köpfe zum Antippen; darunter steht, wie sich der Gewählte spielt und welche
 * vier Fähigkeiten er mitbringt.
 *
 * Allein wie online dasselbe Stück: Allein setzt die Wahl gleich in die Welt, online reist sie mit „bereit" zum
 * Server (`game-brolegends`) und von dort zu allen Geräten.
 */

import { CHAMPIONS, championNr, istChampion } from './kern/champions';
import { PLATZ_TASTE, beschreibe, faehigkeitPer } from './kern/faehigkeiten';
import { klang } from './klang';
import { useRechner } from './rechner';
import { Zeichen } from './Zeichen';
import stil from './brolegends.module.css';

const MERKER = 'brolegends.champion';

/**
 * Mit welchem Champion das Startblatt aufgeht: dem aus der Adresszeile (`?champion=giraffe`, für die Probe), sonst
 * dem zuletzt gespielten, sonst dem Pinguin.
 */
export function gemerkterChampion(): number {
  try {
    const ausAdresse = championNr(new URLSearchParams(location.search).get('champion') ?? '');
    if (ausAdresse >= 0) return ausAdresse;
    const nr = Number(localStorage.getItem(MERKER) ?? '0');
    return istChampion(nr) ? nr : 0;
  } catch {
    // Kein Speicher (privater Modus, eingebettete Ansicht): Dann beginnt jeder mit dem Pinguin.
    return 0;
  }
}

export function merkeChampion(nr: number): void {
  try {
    localStorage.setItem(MERKER, String(nr));
  } catch {
    // Ohne Speicher merkt sich das Gerät nichts — die Wahl gilt trotzdem für diese Runde.
  }
}

export function Championwahl({ wahl, onWahl }: { wahl: number; onWahl: (nr: number) => void }): React.JSX.Element {
  const rechner = useRechner();
  const c = CHAMPIONS[wahl] ?? CHAMPIONS[0]!;
  return (
    <div className={stil.champions}>
      <div className={stil.championreihe} role="radiogroup" aria-label="Champion wählen">
        {CHAMPIONS.map((x, nr) => (
          <button
            key={x.id}
            type="button"
            role="radio"
            aria-checked={nr === wahl}
            className={stil.champion}
            data-an={nr === wahl ? '' : undefined}
            style={{ '--farbe': x.farbe } as React.CSSProperties}
            onClick={() => {
              klang.tipp();
              onWahl(nr);
            }}
          >
            <Zeichen name={x.id} farbe={x.farbe} />
            <b>{x.name}</b>
          </button>
        ))}
      </div>
      <p className={stil.championrolle} style={{ color: c.farbe }}>
        {c.rolle}
      </p>
      <p className={stil.championtext}>{c.text}</p>
      <ul className={stil.championkit}>
        {c.kit.map((id, platz) => {
          const f = faehigkeitPer(id);
          return f ? (
            <li key={id} title={beschreibe(f, 1)} style={{ '--farbe': f.farbe } as React.CSSProperties}>
              <span>
                <Zeichen name={f.id} farbe={f.farbe} />
              </span>
              {rechner && <kbd>{PLATZ_TASTE[platz]}</kbd>}
              <small>{f.name}</small>
            </li>
          ) : null;
        })}
      </ul>
    </div>
  );
}
