/**
 * Das Startblatt am Rechner (Robin, 08.12.2026): Joystick, Pfeile und Neigen sind Handy-Sachen. Am Computer steht
 * stattdessen „Tastatur / Controller anschließen“ — beides geht zugleich: Die Tastatur fährt immer, ein Controller
 * kommt dazu, sobald der Browser ihn meldet (erst nach dem ersten Tastendruck, siehe eingabe/pads.ts).
 *
 * Gezeigt wird genau die Belegung, die das Rennen liest (`belegung('kart')`, in den Einstellungen umstellbar),
 * beschriftet wie das Gerät in der Hand: Xbox A/B/X/Y, PlayStation ✕/○/□/△, Switch mit vertauschtem A/B und X/Y.
 */

import { belegung, controllerFrei, padName, spielTasten, tastenName, type PadTaste } from '../../eingabe/belegung';
import { FAMILIEN_NAME, type PadFamilie } from '../../eingabe/pads';
import { t } from '../../i18n';
import stil from './kart.module.css';

export interface Steuerzeile {
  aktion: string;
  tasten: string;
}

/** Links und rechts als ein Paar: dieselbe Stick-Achse heißt nur „L-Stick“, die Kreuz-Pfeile „Steuerkreuz“. */
function lenkPaar(l: PadTaste, r: PadTaste, familie: PadFamilie): string {
  if ('achse' in l && 'achse' in r && l.achse === r.achse) return l.achse < 2 ? 'L-Stick' : 'R-Stick';
  if ('knopf' in l && 'knopf' in r && l.knopf === 14 && r.knopf === 15) return t('tasten.name.steuerkreuz');
  return `${padName(l, familie)} ${padName(r, familie)}`;
}

/**
 * Die Zeilen der Anzeige: ohne Controller die Tasten, mit Controller die Knöpfe seines Geräts. Rein, damit der Test
 * sie mit einer gefälschten `Gamepad.id` prüfen kann.
 */
export function steuerZeilen(familie: PadFamilie | null): Steuerzeile[] {
  const def = spielTasten('kart');
  const b = belegung('kart');
  if (!def) return [];
  const zeilen: Steuerzeile[] = [];
  const links = b.links!;
  const rechts = b.rechts!;
  if (familie) {
    const n = Math.min(links.pad.length, rechts.pad.length);
    zeilen.push({ aktion: t('tasten.kart.lenken'), tasten: Array.from({ length: n }, (_, i) => lenkPaar(links.pad[i]!, rechts.pad[i]!, familie)).join(' / ') });
  } else {
    const n = Math.min(links.tasten.length, rechts.tasten.length);
    zeilen.push({ aktion: t('tasten.kart.lenken'), tasten: Array.from({ length: n }, (_, i) => `${tastenName(links.tasten[i]!)} ${tastenName(rechts.tasten[i]!)}`).join(' / ') });
  }
  for (const a of def.aktionen) {
    if (a.id === 'links' || a.id === 'rechts') continue;
    const wahl = b[a.id]!;
    const namen = familie ? wahl.pad.map((p) => padName(p, familie)) : wahl.tasten.map(tastenName);
    zeilen.push({ aktion: a.name, tasten: namen.join(' / ') });
  }
  return zeilen;
}

export function PcSteuerung({ familie }: { familie: PadFamilie | null }): React.JSX.Element {
  const mitPad = controllerFrei();
  const zeilen = steuerZeilen(familie);
  return (
    <div data-steuerung={familie ?? 'tastatur'}>
      <p className={stil.frage}>{mitPad ? 'Tastatur / Controller anschließen' : 'Gelenkt wird mit der Tastatur'}</p>
      <div className={stil.wahl} style={{ gridTemplateColumns: mitPad ? '1fr 1fr' : '1fr' }}>
        {/* Keine Knöpfe: Hier wählt man nichts, es zeigt nur, was gerade fährt. */}
        <span className={stil.geraet} data-an="">
          ⌨️ Tastatur
        </span>
        {mitPad && (
          <span className={stil.geraet} data-an={familie ? '' : undefined}>
            🎮 {familie ? `${FAMILIEN_NAME[familie]} erkannt` : 'Controller …'}
          </span>
        )}
      </div>
      <p className={stil.tastenKopf}>{familie ? (familie === 'andere' ? 'Knöpfe am Controller' : `Knöpfe am ${FAMILIEN_NAME[familie]}-Controller`) : 'Deine Tasten'}</p>
      <dl className={stil.tastenliste} aria-label={familie ? 'Controller-Belegung' : 'Tastenbelegung'}>
        {zeilen.map((z) => (
          <div key={z.aktion}>
            <dt>{z.aktion}</dt>
            <dd>{z.tasten}</dd>
          </div>
        ))}
      </dl>
      {mitPad && (
        <p className={stil.klein}>
          {familie
            ? 'Die Tastatur fährt weiter mit. Umstellen: Einstellungen → Tastenbelegung.'
            : 'Xbox-, PlayStation- oder Switch-Controller per USB oder Bluetooth anschließen und eine Taste drücken, dann stehen hier seine Knöpfe.'}
        </p>
      )}
    </div>
  );
}
