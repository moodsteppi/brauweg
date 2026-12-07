/**
 * Kistenregal unter dem Pinguin — ENTWURF zur Abnahme durch Robin (07.12.2026).
 *
 * Vier Plätze in einer Reihe auf dem Regalbrett, wie im klassischen Clash Royale.
 * Noch ohne Server: Die Plätze kommen hier aus dem Adressparameter `?regal=`, damit
 * sich jeder Zustand für ein Vorschaubild einstellen lässt. Angeschlossen an
 * `GET /api/kisten` wird erst nach der Abnahme (PR 3).
 *
 * Holz, Silber, Gold und Diamant sind die vorhandenen Truhenbilder — Robin hat sie
 * bewusst nicht neu malen lassen. Neu aus der Lieferung (brauweg-art, `kisten/`) sind
 * nur die Tageskiste und der leere Platz. Das Brett steht nicht hier, es ist in
 * `buehne-regal.webp` eingemalt; wo die Kisten darauf stehen, regelt kistenregal.css.
 */

export type KistenArt = 'holz' | 'silber' | 'gold' | 'diamant' | 'tag';
export type Platz =
  | { zustand: 'leer' }
  | { zustand: 'wartet'; art: KistenArt; stunden: number }
  | { zustand: 'schliesst'; art: KistenArt; restMin: number; edelsteine: number }
  | { zustand: 'fertig'; art: KistenArt };

const ARTEN: readonly KistenArt[] = ['holz', 'silber', 'gold', 'diamant', 'tag'];
const STUNDEN: Record<KistenArt, number> = { holz: 3, silber: 6, gold: 12, diamant: 12, tag: 0 };

/** Die Tageskiste ist die einzige neu gemalte; die anderen vier sind die Truhen von heute. */
function kistenBild(art: KistenArt): string {
  return art === 'tag' ? '/kisten/kiste-tag.webp' : `/hub/truhe-${art}.webp`;
}

/**
 * `?regal=schliesst-holz,wartet-silber,fertig-gold,leer` — fehlt der Parameter,
 * steht die typische Mischung da (eine schließt auf, eine ist fertig, eine wartet, einer leer).
 */
export function entwurfsRegal(suche: string = typeof location === 'undefined' ? '' : location.search): Platz[] {
  const roh = new URLSearchParams(suche).get('regal') ?? 'schliesst-holz,fertig-gold,wartet-silber,leer';
  const plaetze = roh.split(',').slice(0, 4).map((teil): Platz => {
    const [zustand, art0] = teil.split('-');
    const art = (ARTEN as readonly string[]).includes(art0 ?? '') ? (art0 as KistenArt) : 'holz';
    if (zustand === 'wartet') return { zustand, art, stunden: STUNDEN[art] };
    if (zustand === 'schliesst') return { zustand, art, restMin: 161, edelsteine: 17 };
    if (zustand === 'fertig') return { zustand, art };
    return { zustand: 'leer' };
  });
  while (plaetze.length < 4) plaetze.push({ zustand: 'leer' });
  return plaetze;
}

function restText(min: number): string {
  const h = Math.floor(min / 60);
  return h > 0 ? `${h} Std ${min % 60}` : `${min} Min`;
}

export function KistenRegal({ plaetze, onPlatz }: { plaetze: Platz[]; onPlatz?: (i: number) => void }) {
  return (
    <section className="kr" aria-label="Kistenregal">
      <div className="kr-plaetze">
        {plaetze.map((p, i) => (
          <button key={i} type="button" className="kr-platz" data-zustand={p.zustand} data-art={p.zustand === 'leer' ? undefined : p.art}
            onClick={() => onPlatz?.(i)} disabled={p.zustand === 'leer'}
            aria-label={p.zustand === 'leer' ? 'Leerer Kistenplatz' : `${p.art}-Kiste, ${p.zustand === 'fertig' ? 'öffnen' : p.zustand === 'wartet' ? 'antippen zum Aufschließen' : 'schließt auf'}`}>
            {p.zustand === 'leer' ? (
              <span className="kr-fach" aria-hidden="true">
                <img className="kr-leer" src="/kisten/kistenplatz-leer.webp" alt="" />
              </span>
            ) : (
              <span className="kr-fach">
                {p.zustand === 'fertig' && <span className="kr-glanz" aria-hidden="true" />}
                <img className="kr-kiste" src={kistenBild(p.art)} alt="" />
                {p.zustand === 'schliesst' && <span className="kr-schloss" aria-hidden="true" />}
                {p.zustand === 'schliesst' && (
                  <span className="kr-uhr" aria-hidden="true">
                    <svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.5" /><path d="M8 4.5V8l2.4 1.6" /></svg>
                  </span>
                )}
              </span>
            )}
            <span className="kr-schild">
              {p.zustand === 'leer' && (<><b>Leer</b><small>Sieg = Kiste</small></>)}
              {p.zustand === 'wartet' && (<><b>Antippen</b><small>{p.stunden} Std</small></>)}
              {p.zustand === 'schliesst' && (
                <>
                  <b>{restText(p.restMin)}</b>
                  <small className="kr-preis">
                    <img src="/hub/symbol-edelstein.webp" alt="" />
                    {p.edelsteine}
                  </small>
                </>
              )}
              {p.zustand === 'fertig' && <b>Öffnen!</b>}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
