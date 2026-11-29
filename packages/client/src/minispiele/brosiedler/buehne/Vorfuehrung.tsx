/**
 * Vorführung der Brosiedler-Bühne (`/probe/brosiedler?fall=buehne`): eine
 * erzeugte Testwelt (256 × 256, zwölf Inseln, Stadt, Straßen, Schiffe) mit
 * Reglern für Tageszeit, Wetter und Qualität. Tippen wählt Feld oder
 * Gebäude, „Bauen“ zeigt den Geist.
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { Brosiedlerbuehne, type BuehnenHandle, type QualitaetWahl } from './Buehne';
import { bewegeSchiffe, erzeugeTestwelt } from './testwelt';
import { BODEN, STRASSE, type Auswahl, type Bauvorschau, type Feldmarkierung, type Qualitaet, type Reichweite, type StrassenVorschau, type Wetter } from './welt';
import stil from './vorfuehrung.module.css';

const WETTER: [Wetter, string][] = [
  ['klar', '☀'],
  ['wolkig', '⛅'],
  ['regen', '🌧'],
  ['nebel', '🌫'],
];
const STUFEN: QualitaetWahl[] = ['auto', 'hoch', 'mittel', 'niedrig'];
const GEISTER = ['fachwerkhaus', 'muehle', 'kapelle', 'kontor', 'wirtshaus'];

/** Einstellungen aus der Adresse: `?…` oder `#zeit=0.8&wetter=regen&stufe=hoch&abstand=60&dreh=1`. */
function param(name: string): string | null {
  const such = new URLSearchParams(window.location.search).get(name);
  if (such !== null) return such;
  return new URLSearchParams(window.location.hash.replace(/^#/, '')).get(name);
}

export function Vorfuehrung(): React.JSX.Element {
  const welt = useMemo(() => erzeugeTestwelt(7), []);
  const buehne = useRef<BuehnenHandle>(null);
  const [tageszeit, setTageszeit] = useState(() => {
    const t = Number(param('zeit'));
    return Number.isFinite(t) && t > 0 ? t : 0.4;
  });
  const [zeitLaeuft, setZeitLaeuft] = useState(false);
  const [wetter, setWetter] = useState<Wetter>(() => (param('wetter') as Wetter) || 'klar');
  const [qualitaet, setQualitaet] = useState<QualitaetWahl>(() => (param('stufe') as QualitaetWahl) || 'auto');
  const [gewaehlt, setGewaehlt] = useState<Qualitaet>('hoch');
  const [messung, setMessung] = useState(true);
  const [auswahl, setAuswahl] = useState<Auswahl | null>(null);
  const [bauen, setBauen] = useState(false);
  const [strassenModus, setStrassenModus] = useState(false);
  const [strassenVorschau, setStrassenVorschau] = useState<StrassenVorschau | null>(null);
  const strassenStart = useRef<[number, number] | null>(null);
  const [geistArt, setGeistArt] = useState(0);
  const [vorschau, setVorschau] = useState<Bauvorschau | null>(null);
  const [regler, setRegler] = useState(true);

  // Leben in der Testwelt: Schiffe fahren, Baustellen wachsen, die Zeit läuft (wenn gewünscht).
  useEffect(() => {
    let lauf = 0;
    let vorher = performance.now();
    let zeit = 0;
    const schritt = (jetzt: number) => {
      const dt = Math.min(0.1, (jetzt - vorher) / 1000);
      vorher = jetzt;
      zeit += dt;
      bewegeSchiffe(welt, zeit);
      for (const g of welt.gebaeude) {
        if (g.bau < 1) {
          g.bau += dt * 0.025;
          if (g.bau >= 1) g.bau = 0.02;
        }
      }
      lauf = requestAnimationFrame(schritt);
    };
    lauf = requestAnimationFrame(schritt);
    return () => cancelAnimationFrame(lauf);
  }, [welt]);

  useEffect(() => {
    if (!zeitLaeuft) return;
    const uhr = window.setInterval(() => setTageszeit((t) => (t + 0.002) % 1), 50);
    return () => window.clearInterval(uhr);
  }, [zeitLaeuft]);

  // Reichweite und Einfluss des gewählten Gebäudes (Vorführung: Radius nach Größe).
  const gewaehltesGebaeude = auswahl?.gebaeude != null ? welt.gebaeude.find((g) => g.id === auswahl.gebaeude) : undefined;
  const reichweite = useMemo<Reichweite | null>(
    () => (gewaehltesGebaeude ? { x: gewaehltesGebaeude.x + gewaehltesGebaeude.groesse / 2, y: gewaehltesGebaeude.y + gewaehltesGebaeude.groesse / 2, radius: 6 + gewaehltesGebaeude.groesse * 2 } : null),
    [gewaehltesGebaeude],
  );
  const einfluss = useMemo<Feldmarkierung | null>(() => {
    if (!gewaehltesGebaeude || gewaehltesGebaeude.art !== 'kontor') return null;
    const felder: number[] = [];
    const cx = gewaehltesGebaeude.x + 1.5;
    const cy = gewaehltesGebaeude.y + 1.5;
    for (let y = Math.floor(cy - 16); y < cy + 16; y++) for (let x = Math.floor(cx - 16); x < cx + 16; x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < 15 && welt.boden[y * welt.breite + x] !== BODEN.wasser) felder.push(y * welt.breite + x);
    return { felder, farbe: '#7ec8ff' };
  }, [gewaehltesGebaeude, welt]);

  const startBlick = useMemo(() => {
    const ab = Number(param('abstand'));
    const x = Number(param('x'));
    const z = Number(param('z'));
    return {
      x: x > 0 ? x : welt.stadt[0] + 2,
      z: z > 0 ? z : welt.stadt[1] + 8,
      dreh: Number(param('dreh')) || 0.55,
      abstand: Number.isFinite(ab) && ab > 0 ? ab : 30,
    };
  }, [welt]);

  const zeitText = (() => {
    const m = Math.round(tageszeit * 24 * 60);
    return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  })();

  return (
    <div className={stil.seite}>
      <Brosiedlerbuehne
        ref={buehne}
        welt={welt}
        tageszeit={tageszeit}
        wetter={wetter}
        qualitaet={qualitaet}
        messanzeige={messung}
        auswahl={auswahl}
        vorschau={bauen ? vorschau : null}
        ziehModus={strassenModus}
        strassenVorschau={strassenVorschau}
        reichweite={reichweite}
        feldmarkierung={einfluss}
        onZiehen={(phase, f) => {
          // Straße ziehen: erst waagrecht, dann senkrecht (wie das Raster im Spiel).
          if (phase === 'start') strassenStart.current = f;
          const s0 = strassenStart.current;
          if (!s0) return;
          const felder: number[] = [];
          const sx = Math.sign(f[0] - s0[0]);
          const sy = Math.sign(f[1] - s0[1]);
          for (let x = s0[0]; ; x += sx) {
            felder.push(s0[1] * welt.breite + x);
            if (x === f[0]) break;
          }
          for (let y = s0[1]; y !== f[1]; ) {
            y += sy;
            felder.push(y * welt.breite + f[0]);
          }
          const erlaubt = felder.every((i) => welt.boden[i] !== BODEN.wasser && !welt.gebaeude.some((g) => i % welt.breite >= g.x && i % welt.breite < g.x + g.groesse && Math.floor(i / welt.breite) >= g.y && Math.floor(i / welt.breite) < g.y + g.groesse));
          if (phase !== 'ende') {
            setStrassenVorschau({ felder, erlaubt });
            return;
          }
          strassenStart.current = null;
          setStrassenVorschau(null);
          if (!erlaubt) return;
          // Teil-Update vorführen: nur die neuen Felder melden.
          for (const i of felder) {
            welt.strasse[i] = STRASSE.pflaster;
            welt.baum[i] = 0;
          }
          welt.aenderungen = [...(welt.aenderungen ?? []), ...felder];
          welt.version++;
        }}
        startBlick={startBlick}
        onQualitaet={setGewaehlt}
        onTippen={(t) => {
          if (bauen) {
            const art = GEISTER[geistArt];
            const n = art === 'kontor' ? 3 : art === 'fachwerkhaus' ? 1 : 2;
            const x = t.x - Math.floor((n - 1) / 2);
            const y = t.y - Math.floor((n - 1) / 2);
            let erlaubt = true;
            for (let j = y; j < y + n; j++) {
              for (let i = x; i < x + n; i++) {
                const f = j * welt.breite + i;
                if (welt.boden[f] === 0 || welt.strasse[f] || welt.baum[f]) erlaubt = false;
                for (const g of welt.gebaeude) if (i >= g.x && i < g.x + g.groesse && j >= g.y && j < g.y + g.groesse) erlaubt = false;
                const h = welt.hoehen[j * (welt.breite + 1) + i];
                if (Math.abs(h - welt.hoehen[(j + 1) * (welt.breite + 1) + i + 1]) > 0.01) erlaubt = false;
              }
            }
            setVorschau({ art, x, y, groesse: n, drehung: 0, erlaubt });
            return;
          }
          setAuswahl(t.gebaeude != null ? { gebaeude: t.gebaeude } : { feld: [t.x, t.y] });
        }}
      />

      <div className={stil.oben}>
        <button type="button" className={stil.knopf} onClick={() => setRegler((r) => !r)} aria-label="Regler">
          ⚙
        </button>
        <button type="button" className={stil.knopf} onClick={() => buehne.current?.fliegeZu(welt.hafen[0], welt.hafen[1] - 2, 22)}>
          ⚓ Hafen
        </button>
        <button type="button" className={stil.knopf} onClick={() => buehne.current?.fliegeZu(welt.stadt[0], welt.stadt[1], 34)}>
          🏘 Stadt
        </button>
        <button type="button" className={stil.knopf} onClick={() => buehne.current?.fliegeZu(128, 132, 215)}>
          🗺 Welt
        </button>
      </div>

      {regler && (
        <div className={stil.regler}>
          <label className={stil.zeile}>
            <span>🕒 {zeitText}</span>
            <input type="range" min={0} max={1} step={0.001} value={tageszeit} onChange={(e) => setTageszeit(Number(e.target.value))} />
            <button type="button" className={stil.klein} data-aktiv={zeitLaeuft || undefined} onClick={() => setZeitLaeuft((z) => !z)}>
              {zeitLaeuft ? '⏸' : '▶'}
            </button>
          </label>
          <div className={stil.zeile}>
            {WETTER.map(([w, z]) => (
              <button key={w} type="button" className={stil.klein} data-aktiv={wetter === w || undefined} onClick={() => setWetter(w)} aria-label={w}>
                {z}
              </button>
            ))}
            <span className={stil.trenner} />
            {STUFEN.map((q) => (
              <button key={q} type="button" className={stil.klein} data-aktiv={qualitaet === q || undefined} onClick={() => setQualitaet(q)}>
                {q === 'auto' ? `auto${qualitaet === 'auto' ? ` · ${gewaehlt}` : ''}` : q}
              </button>
            ))}
          </div>
          <div className={stil.zeile}>
            <button type="button" className={stil.klein} data-aktiv={bauen || undefined} onClick={() => { setBauen((b) => !b); setStrassenModus(false); }}>
              🔨 Bauen
            </button>
            <button type="button" className={stil.klein} data-aktiv={strassenModus || undefined} onClick={() => { setStrassenModus((s) => !s); setBauen(false); }}>
              🛤 Straße
            </button>
            {bauen && (
              <button type="button" className={stil.klein} onClick={() => setGeistArt((g) => (g + 1) % GEISTER.length)}>
                {GEISTER[geistArt]}
              </button>
            )}
            <button type="button" className={stil.klein} data-aktiv={messung || undefined} onClick={() => setMessung((m) => !m)}>
              📊 Messung
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default Vorfuehrung;
