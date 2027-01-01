/**
 * Nach der Runde: ein Siegertreppchen aus Schuhkartons, und mit einem Tipp noch einmal.
 *
 * Auf Platz 1 steht das Gewinnerteam: das Alien (sind es zwei, stehen sie nebeneinander auf einer Stufe), oder bei den Menschen, wer zuerst draußen war. Danach kommt, wer als Nächstes entkommen ist. Wer nicht
 * entkommen ist oder verloren hat, steht daneben am Boden. Eine Auszeichnung steht unter dem, der sie bekommen hat.
 */
import type { CSSProperties, ReactNode } from 'react';

import type { MenschId, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { aktiveSprache, t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { AlienBild, MenschBild } from '../../oberflaeche/rahmen/Figuren';
import { Symbol } from '../../oberflaeche/rahmen/Symbole';
import { skinVon } from '../../skin';
import './jagd.css';
import './rahmen.css';

/** Titel und Sitz aus der Wertung, in der eigenen Sprache. Was anders aussieht als erwartet, fällt weg, statt zu stören. */
export function auszeichnungen(zusatz: Sicht['zusatz']): { sitz: number; titel: string }[] {
  const roh = zusatz.wertung?.auszeichnungen;
  if (!Array.isArray(roh)) return [];
  return roh.flatMap((a) => {
    if (!a || typeof a !== 'object' || Array.isArray(a) || typeof a.sitz !== 'number') return [];
    const w = a.titel, titel = w && typeof w === 'object' && !Array.isArray(w) ? w[aktiveSprache()] : w;
    return typeof titel === 'string' && titel ? [{ sitz: a.sitz, titel }] : [];
  });
}

type Lage = Sicht['stand'][number]['lage'];
/** `mensch`: null = das Alien oder beide; mit `alien` nur dieses (sein Sitz). `platz`: null = steht nicht in der Wertung. */
export interface Platz { mensch: MenschId | null; platz: number | null; lage: Lage | null; alien?: number }

/** Alle in der Reihenfolge, in der sie dastehen. */
export function plaetze({ ergebnis, stand, zusatz }: Pick<Sicht, 'ergebnis' | 'stand' | 'zusatz'>): Platz[] {
  const roh = zusatz.wertung?.entkommen, folge: unknown[] = Array.isArray(roh) ? roh : [], sieger = ergebnis?.sieger ?? null;
  // Fehlt jemand in der Reihenfolge, kommt er dahinter: Entkommen ist er trotzdem.
  const wann = (id: MenschId): number => { const i = folge.indexOf(id); return i < 0 ? folge.length : i; };
  const frei = stand.filter((s) => s.lage === 'frei').sort((a, b) => wann(a.id) - wann(b.id)), rest = stand.filter((s) => s.lage !== 'frei');
  // Jeden Platz gibt es nur einmal. Hat das Alien gewonnen oder genau die Hälfte behalten, steht es ganz oben.
  const vorn = sieger === 'alien' || sieger === 'unentschieden', alien: Platz = { mensch: null, platz: vorn ? 1 : null, lage: null };
  const los = frei.map(({ id, lage }, i): Platz => ({ mensch: id, platz: sieger === null ? null : i + (vorn ? 2 : 1), lage }));
  const drin = rest.map(({ id, lage }): Platz => ({ mensch: id, platz: null, lage }));
  return vorn ? [alien, ...los, ...drin] : [...los, ...drin, alien];
}

/** So viele stehen auf dem Treppchen. */
const STUFEN = 3;

function Schleife(): ReactNode {
  return <svg className="skj-schleife" viewBox="0 0 24 30" aria-hidden="true"><path d="M8 15 4 28l5-2 3 3 2-13M16 15l4 13-5-2-3 3" fill="var(--terrakotta)" /><circle cx="12" cy="10" r="8.6" fill="var(--senf)" /><path d="m12 5 1.6 3.2 3.5.5-2.5 2.5.6 3.5-3.2-1.7-3.2 1.7.6-3.5-2.5-2.5 3.5-.5Z" fill="var(--creme)" /></svg>;
}

export function Ergebnis({ sicht, gastgeber, onNochmal, onVerlassen }: {
  sicht: Sicht;
  /** Name des Gastgebers, auf den gewartet wird; null: Das bin ich selbst. */
  gastgeber: string | null;
  onNochmal: () => void; onVerlassen: () => void;
}): ReactNode {
  const { ergebnis: e, ich, sitze, stand } = sicht, sieger = e?.sieger ?? null;
  const gewonnen = sieger === (ich.rolle === 'alien' ? 'alien' : 'menschen');
  const grund = e?.grund ?? 'abgebrochen', preise = auszeichnungen(sicht.zusatz), frei = stand.filter((s) => s.lage === 'frei').length;
  // Die Mehrheit entscheidet, also steht die Zahl da, sobald es nicht für alle gleich ausging.
  const zahl = frei > 0 && frei < stand.length ? tf('schuhkarton.jagd.ende.zahl', { frei, von: stand.length }) : '';
  const satz = sieger === 'unentschieden' ? t('schuhkarton.jagd.ende.haelfte') : grund === 'geteilt' ? zahl : [t(`schuhkarton.jagd.ende.grund.${grund}`), zahl].filter(Boolean).join(' ');
  const alle = plaetze(sicht), oben = alle.filter((p) => p.platz !== null).slice(0, STUFEN), aliens = sitze.filter((s) => s.rolle === 'alien');
  // Auf einer Stufe stehen zwei Aliens zusammen, daneben jedes für sich.
  const unten = alle.filter((p) => !oben.includes(p)).flatMap((p): Platz[] => (p.mensch === null ? aliens.map((s) => ({ ...p, alien: s.nr })) : [p]));

  const einer = ({ mensch, platz, lage, alien }: Platz, i: number): ReactNode => {
    const leute = mensch === null ? aliens.filter((s) => alien === undefined || s.nr === alien) : sitze.filter((s) => s.mensch === mensch), stufe = oben.length > i && oben[i]!.mensch === mensch ? platz : null;
    return (
      <li key={mensch ?? `alien${alien ?? ''}`} data-stufe={stufe ?? undefined} data-lage={lage ?? undefined} data-paar={leute.length > 1 || undefined} style={{ '--nr': i } as CSSProperties}>
        <span className="skj-ende-buehne">
          <span className="skj-ende-figur" data-tanzt={(lage === 'frei' && mensch !== null && skinVon(sitze, mensch) === 13) || undefined}>
            {mensch === null
              ? leute.map((s) => <AlienBild key={s.nr} nr={aliens.indexOf(s)} laune={sieger === 'alien' ? 'froh' : sieger === 'menschen' ? 'traurig' : 'ruhig'} />)
              : <MenschBild id={skinVon(sitze, mensch)} haltung={lage === 'frei' ? 'jubelt' : 'steht'} miene={lage === 'frei' ? 'froh' : lage === 'haus' ? 'ruhig' : 'erschrocken'} />}
          </span>
          {stufe !== null && <i className="skj-stufe">{stufe}</i>}
        </span>
        <span className="skj-ende-namen">{leute.map((s, nr) => <b key={s.nr} data-ich={s.nr === ich.sitz || undefined}>{nr === 0 && stufe === null && platz !== null && `${platz}. `}{s.name}</b>)}</span>
        <span className="skj-ende-lage">{mensch === null ? t(leute.length > 1 ? 'schuhkarton.rolle.aliens' : 'schuhkarton.rolle.alien') : t(`schuhkarton.jagd.ende.lage.${lage!}`)}</span>
        <span className="skj-ende-preise">{preise.filter((p) => leute.some((s) => s.nr === p.sitz)).map((p) => <em key={`${p.sitz}${p.titel}`}><Schleife />{p.titel}</em>)}</span>
      </li>
    );
  };
  return (
    <div className="skj-schirm skj-ergebnis" data-sieger={sieger ?? undefined} role="dialog" aria-modal="true" aria-label={t('schuhkarton.ende')}>
      <div className="skj-ende-satz">
        {(sieger === 'menschen' || sieger === 'alien') && <small data-sieg={gewonnen || undefined}>{gewonnen ? t('schuhkarton.ende.gewonnen') : t('schuhkarton.ende.verloren')}</small>}
        <h2>{sieger ? t(`schuhkarton.jagd.ende.${sieger === 'alien' && aliens.length > 1 ? 'aliens' : sieger}`) : t('schuhkarton.jagd.ende.abgebrochen')}</h2>
        <p>{satz}</p>
      </div>
      <div className="skj-ende-leute">
        {oben.length > 0 && <ol className="skj-podest" data-zahl={oben.length} style={{ '--zahl': oben.length } as CSSProperties}>{oben.map(einer)}</ol>}
        {unten.length > 0 && <ul className="skj-daneben">{unten.map((p) => einer(p, oben.length + alle.length))}</ul>}
      </div>
      <footer>
        <button type="button" className="sk-still" data-pad-zurueck="waehlen" onClick={onVerlassen}><Symbol art="verlassen" />{t('schuhkarton.verlassen')}</button>
        {gastgeber === null
          ? <button type="button" className="sk-haupt" autoFocus data-pad-haupt onClick={onNochmal}><Symbol art="nochmal" />{t('schuhkarton.jagd.ende.nochmal')}</button>
          : <p role="status">{tf('schuhkarton.wartetAufGastgeber', { name: gastgeber })}</p>}
      </footer>
    </div>
  );
}
