// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/lagermenue.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Lagermenü (Robin 20.12. abends: „das Lagermenü – guck dir die Auswahl-Menüs von BroLegends an … Bilder, Regeln … das ist aktuell noch schwach“).
// Ersetzt die Rucksack-Liste und den Textkasten im Versteck. Vorbild ist der BroLegends-Händler: links Ausrüstung und
// Rucksack als Bildkarten, rechts das Versteck – Barrikade, Lager als Raster, Ausbau als Karten mit Bauteilen (hab/brauch) und Knopf.
// Bilder: die echten Modelle (dinge.bildVon), sonst Zeichnungen – keine Emojis. Tab/I öffnet, am Handy die Taschenzeile.
// Die Runde läuft weiter: WASD bewegt weiter, die Maus ist frei (Klicks im Menü schießen nicht), Klick ins Bild oder Tab schließt.
import { DINGE, type Art, type InventarSicht } from '../../../raid-kern/src/kampf.ts';
import type { VersteckZeile } from '../../../raid-kern/src/protokoll.ts';
import { STUFEN, stufeCss } from '../../../raid-kern/src/seltenheit.ts';
import { AUSBAU } from '../../../raid-kern/src/versteck.ts';
import { FACH_MAX, LAGER_MAX } from '../../../raid-kern/src/umlagern.ts';

export interface LagerArgs {
  taschen: HTMLElement;
  flaeche: HTMLElement;
  bild: (a: Art) => string | null;
  /** eigenes Versteck: drin? und seine Zeile (team, haus, hp, hpMax, n, wert, bits) */
  versteck: () => { drin: boolean; zeile: VersteckZeile | null };
  bauen: (nr: number) => void;
  einlagern: () => void;
  holen: () => void;
  ablegen: (art: Art, n: number, platz?: number) => void;
  /** zwei Plätze der Leiste tauschen (1–5) */
  umsetzen: (von: number, nach: number) => void;
  /** Platz in die Hand nehmen (0 = Nahkampf, 1–5) */
  waehlen: (platz: number) => void;
  /** ein Stück umlagern (22.12.): holen = aus dem Lager; feld = Feld im Ausrüstungsfach (−1 = Beute), platz = Platz der Leiste */
  lagern: (holen: boolean, art: Art, n: number, feld: number, platz?: number) => void;
}

const ZEICHEN: Record<string, string> = {
  fern: '<path d="M3 10h13l2-2h3v4h-3l-1 2h-4l-1 4H9l1-4H3z"/>',
  nah: '<path d="M5 19 17 7l2 2L7 21zM15 5l4 4 2-2-4-4z"/>',
  muni: '<path d="M7 20V9l2-4 2 4v11zM13 20V9l2-4 2 4v11z"/>',
  heil: '<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z"/>',
  wurf: '<circle cx="12" cy="14" r="6"/><path d="M11 4h3v4h-3z"/>',
  wert: '<path d="M6 8h12l2 4-8 9-8-9z"/>',
  bau: '<path d="M3 8h18v3H3zM3 13h18v3H3z"/>',
  schild: '<path d="M12 3 20 6v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>',
  faust: '<path d="M7 10V6.5a1.5 1.5 0 0 1 3 0V10V5.5a1.5 1.5 0 0 1 3 0V10V6.5a1.5 1.5 0 0 1 3 0V11V9a1.5 1.5 0 0 1 3 0v5c0 4-3 7-7 7s-7-2.5-7-6v-3a1.5 1.5 0 0 1 2-1.4z"/>',
  haken: '<path d="M4 12.5 9.5 18 20 6.5l-2-1.8-8.5 9.4-3.6-3.6z"/>',
  tuer: '<path d="M6 3h12v18H6zM14 12h2v2h-2z"/>',
  werkbank: '<path d="M3 9h18v3H3zM5 12h2v8H5zM17 12h2v8h-2zM8 5h4v4H8z"/>',
  funk: '<path d="M8 8h8v13H8zM11 2h2v6h-2zM10 11h4v2h-4z"/>',
  bett: '<path d="M2 11h20v5H2zM2 16h2v3H2zM20 16h2v3h-2zM4 7h6v4H4z"/>',
};
const svg = (n: string) => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ZEICHEN[n] ?? ZEICHEN.wert}</svg>`;

const CSS = `
#lagermenue { position: fixed; z-index: 35; right: 16px; top: 50%; transform: translateY(-50%); width: min(880px, calc(100vw - 32px)); max-height: calc(100vh - 56px);
  display: none; grid-template-columns: 1fr 1fr; gap: 14px; padding: 16px 18px 14px; box-sizing: border-box; overflow: auto; color: #f1ece2; font: 13px system-ui, sans-serif;
  border-radius: 16px; background: linear-gradient(180deg, #1d1828f4, #120f19f4); border: 1px solid #d9a85a66; box-shadow: 0 18px 60px #000b, inset 0 1px 0 #ffe3a933; }
#lagermenue.offen { display: grid; }
#lagermenue h3 { margin: 0 0 8px; font-size: 15px; letter-spacing: .04em; color: #ffe3a9; display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
#lagermenue h3 small { color: #f1ece2; opacity: .65; font-weight: 500; font-size: 12px; }
#lagermenue h4 { margin: 12px 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: .08em; opacity: .6; }
#lagermenue .spalte { min-width: 0; }
#lagermenue .rechts { border-left: 1px solid #ffffff14; padding-left: 14px; }
.lm-waffen { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.lm-waffe { position: relative; border-radius: 11px; padding: 6px 8px 7px; background: #ffffff08; border: 1px solid #ffffff18; text-align: center; min-height: 94px; }
.lm-waffe[data-hand] { box-shadow: 0 0 0 2px #ffd27a88; }
.lm-waffe .b { height: 54px; display: flex; align-items: center; justify-content: center; color: #ffe3a9; }
.lm-waffe .b img { max-height: 100%; max-width: 100%; } .lm-waffe .b svg { width: 26px; height: 26px; }
.lm-waffe b { display: block; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lm-waffe small { display: block; font-size: 10.5px; opacity: .7; }
.lm-waffe .leer { opacity: .35; font-size: 11px; padding-top: 22px; }
button.lm-waffe { font: inherit; color: inherit; cursor: pointer; touch-action: none; } .lm-waffe[data-hand] { background: #ffd27a1c; } .lm-waffe.wahl { box-shadow: 0 0 0 2px #ffd27a; }
.lm-zug { position: fixed; z-index: 60; width: 64px; height: 64px; margin: -32px 0 0 -32px; border-radius: 12px; background: #1d1828e0; border: 1px solid #ffffff44; display: flex; align-items: center; justify-content: center; color: #ffe3a9; pointer-events: none; }
.lm-zug img { width: 86%; height: 86%; object-fit: contain; } .lm-zug svg { width: 26px; height: 26px; } .lm-zug span { display: none; position: absolute; top: 100%; margin-top: 6px; white-space: nowrap; font: 700 12px system-ui; color: #fff; text-shadow: 0 1px 3px #000; }
.lm-zug.raus { border-color: #ffd27a; box-shadow: 0 0 0 2px #ffd27a88; } .lm-zug.raus span { display: block; }
button.lm-platz { padding: 0; font: inherit; cursor: pointer; } button.lm-platz:hover { border-color: #ffd27a88; } .lm-platz.wahl { border-color: #ffd27a; box-shadow: 0 0 0 2px #ffd27a88; }
.rechts.ziel .lm-ablage { border-color: #ffd27a; background: #ffd27a14; } .spalte.ziel .lm-waffe[data-platz] { border-color: #ffd27a99; }
.lm-ablage { border: 1px dashed transparent; border-radius: 12px; padding: 4px; margin: 0 -4px; }
.lm-platz .t { position: absolute; left: 2px; right: 2px; bottom: 2px; text-align: center; font-size: 9.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #f1ece2; text-shadow: 0 1px 2px #000; }
.lm-hinweis { opacity: .6; font-size: 11.5px; line-height: 1.45; padding: 6px 0 0; }
.lm-ablegen { margin-top: 8px; padding: 8px 10px; border-radius: 10px; background: #ffffff0c; border: 1px solid #ffd27a55; font-size: 12.5px; } .lm-ablegen .lm-knoepfe { margin: 6px 0 0; } .lm-ablegen .lm-knopf { padding: 7px 6px; }
.lm-raster { display: grid; grid-template-columns: repeat(auto-fill, minmax(62px, 1fr)); gap: 6px; }
.lm-belegt { height: 4px; border-radius: 3px; background: #ffffff12; overflow: hidden; margin: -2px 0 8px; } .lm-belegt i { display: block; height: 100%; background: #d9a85a; }
.lm-platz { position: relative; aspect-ratio: 1; border-radius: 10px; background: radial-gradient(circle at 50% 42%, #ffffff3a, #ffffff0a 70%); border: 1px solid #ffffff1a; display: flex; align-items: center; justify-content: center; color: #ffe3a9; }
.lm-platz img { width: 86%; height: 86%; object-fit: contain; } .lm-platz svg { width: 24px; height: 24px; }
.lm-platz.leer { background: none; border: 1px dashed #ffffff1c; }
.lm-platz .n { position: absolute; right: 4px; top: 3px; font: 800 11px system-ui; color: #fff; text-shadow: 0 1px 2px #000; }
.lm-platz .p { position: absolute; left: 0; right: 0; bottom: 2px; text-align: center; font-size: 10px; color: #ffe3a9; text-shadow: 0 1px 2px #000; }
.lm-platz.koffer { border-color: #ffb02e; box-shadow: 0 0 12px #ffb02e66; }
.lm-hp { height: 8px; border-radius: 5px; background: #ffffff14; overflow: hidden; margin: 2px 0 4px; }
.lm-hp i { display: block; height: 100%; background: linear-gradient(90deg, #b8743a, #e0a860); }
.lm-zeile { display: flex; justify-content: space-between; font-size: 12px; opacity: .8; }
.lm-knoepfe { display: flex; gap: 8px; margin: 10px 0 2px; }
.lm-knopf { flex: 1; border: 0; border-radius: 10px; padding: 9px 10px; font: 700 13px system-ui; color: #fff; background: #ffffff18; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px; }
.lm-knopf:hover:not(:disabled) { background: #ffffff2a; } .lm-knopf:disabled { opacity: .4; cursor: default; }
.lm-knopf.haupt { background: linear-gradient(180deg, #3d9a4a, #2b7436); }
.lm-knopf kbd, #lagermenue kbd { font: 700 10.5px system-ui; padding: 1px 5px; border-radius: 4px; background: #0008; border: 1px solid #ffffff33; }
.lm-ausbau { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.lm-ab { border-radius: 11px; padding: 8px 9px; background: #ffffff08; border: 1px solid #ffffff18; display: flex; flex-direction: column; gap: 4px; }
.lm-ab .kopf { display: flex; gap: 8px; align-items: center; }
.lm-ab .kopf i { width: 28px; height: 28px; border-radius: 8px; background: #ffffff10; display: flex; align-items: center; justify-content: center; color: #ffe3a9; flex-shrink: 0; }
.lm-ab .kopf i svg { width: 18px; height: 18px; }
.lm-ab b { font-size: 13px; } .lm-ab small { font-size: 11px; opacity: .7; line-height: 1.35; }
.lm-ab .teile { display: flex; flex-wrap: wrap; gap: 4px; }
.lm-ab .teil { font-size: 11px; padding: 2px 7px; border-radius: 99px; background: #e0505022; color: #ffb4a8; }
.lm-ab .teil.ok { background: #3d9a4a33; color: #a8f0b0; }
.lm-ab button { margin-top: 2px; border: 0; border-radius: 8px; padding: 6px; font: 700 12px system-ui; color: #fff; background: #ffffff18; cursor: pointer; }
.lm-ab button.kann { background: linear-gradient(180deg, #d9a040, #a86e1e); }
.lm-ab button:disabled { opacity: .45; cursor: default; }
.lm-ab.fertig { border-color: #5ccf4a66; } .lm-ab.fertig .kopf i { color: #7fe08a; }
.lm-leer { opacity: .65; font-size: 12.5px; line-height: 1.5; padding: 8px 0; }
.lm-fuss { grid-column: 1 / -1; display: flex; justify-content: space-between; font-size: 11px; opacity: .55; border-top: 1px solid #ffffff12; padding-top: 8px; }
body.touch #lagermenue { left: 8px; right: 8px; top: 8px; bottom: 8px; transform: none; width: auto; max-height: none; grid-template-columns: 1fr 1fr; font-size: 12px; padding: 10px 12px; }
body.touch .lm-raster { grid-template-columns: repeat(auto-fill, minmax(46px, 1fr)); }
@media (max-width: 700px) { #lagermenue { grid-template-columns: 1fr; } #lagermenue .rechts { border-left: 0; padding-left: 0; border-top: 1px solid #ffffff14; padding-top: 10px; } }
#taschen { cursor: pointer; pointer-events: auto; }
body.lagermenue-offen #versteck { display: none !important; }
.lm-zu { position: absolute; top: 8px; right: 10px; z-index: 2; border: 0; border-radius: 8px; background: #ffffff18; color: #fff; font: 700 12px system-ui; padding: 5px 10px; cursor: pointer; }
`;

export function lagermenueBauen(a: LagerArgs) {
  const css = document.createElement('style'); css.textContent = CSS; document.head.appendChild(css);
  const m = document.createElement('div'); m.id = 'lagermenue'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Rucksack und Lager');
  document.body.appendChild(m);
  const touch = () => document.body.classList.contains('touch');
  let wahl: Art | null = null, wahlPlatz = -1; // angetipptes Teil; 0 = Nahkampf, 1–5 = Platz der Leiste, -1 = Rucksack
  let wahlLager: { art: Art; feld: number } | null = null; // angetipptes Teil im Lager; feld −1 = Beute, sonst Feld im Ausrüstungsfach
  let offen = false, letzte: InventarSicht | null = null, altHtml = '';
  // Fäuste haben kein Modell → Zeichnung
  const bild = (art: Art) => { const u = art === 'faust' ? null : a.bild(art); return u ? `<img src="${u}" alt="">` : svg(art === 'faust' ? 'faust' : DINGE[art].typ); };

  /** ein Feld der Leiste; leere Plätze sind Ziele zum Umsetzen */
  function waffe(art: Art | null | undefined, stufe: number | undefined, titel: string, hand: boolean, zusatz: string, platz: number) {
    if (!art) return `<div class="lm-waffe" data-platz="${platz}"><small>${titel}</small><div class="leer">frei</div></div>`;
    const st = stufe ?? 0, farbe = st > 0 ? stufeCss(st) : '#ffffff30';
    const kann = art !== 'faust', tag = kann ? 'button' : 'div';
    return `<${tag} class="lm-waffe${kann && wahl === art && wahlPlatz === platz ? ' wahl' : ''}"${kann ? ` data-lmart="${art}" data-platz="${platz}"` : ''}${hand ? ' data-hand' : ''} style="border-color:${farbe};${st > 0 ? `background:linear-gradient(180deg,${farbe}22,#ffffff06)` : ''}" title="${st > 0 ? STUFEN[st].name + ' ' : ''}${DINGE[art].name}">
      <small>${titel}</small><div class="b">${bild(art)}</div><b style="${st > 0 ? `color:${farbe}` : ''}">${DINGE[art].name}</b><small>${st > 0 ? STUFEN[st].name + (zusatz && ' · ') : ''}${zusatz || (st > 0 ? '' : '&nbsp;')}</small></${tag}>`;
  }
  /** Was ohne Platz mitgetragen wird: Munition und Bretter */
  const lose = (i: InventarSicht): [Art, number][] => ([['muni_p', i.muni.muni_p], ['muni_s', i.muni.muni_s], ['muni_g', i.muni.muni_g], ['muni_r', i.muni.muni_r], ['bretter', i.bretter]] as [Art, number][]).filter((q) => !!q[1]);
  /** extra = lose Teile vor den Wertsachen; damit ist das Raster der Rucksack und die Felder sind wählbar */
  function raster(liste: Art[], plaetze: number, extra?: [Art, number][], imLager = false) {
    const zahl = new Map<Art, number>();
    for (const x of liste) zahl.set(x, (zahl.get(x) ?? 0) + 1);
    const sorte = [...zahl].sort((p, q) => DINGE[q[0]].wert * q[1] - DINGE[p[0]].wert * p[1]);
    // gleiche Sorten auf einem Feld (Anzahl oben, Punkte zusammen unten); die Belegung zeigt der Balken darüber
    const voll = Math.min(1, liste.length / Math.max(1, plaetze));
    const tag = 'button', gewaehlt = (art: Art) => (imLager ? wahlLager?.feld === -1 && wahlLager.art === art : wahlPlatz < 0 && art === wahl);
    const felder = [...(extra ?? []), ...sorte].map(([art, n]) => `<${tag} data-${imLager ? 'lmlager' : 'lmart'}="${art}" class="lm-platz${art === 'koffer' ? ' koffer' : ''}${gewaehlt(art) ? ' wahl' : ''}" title="${n}× ${DINGE[art].name}${DINGE[art].wert ? ` · je ${DINGE[art].wert} Punkte` : ''}">${bild(art)}${n > 1 || DINGE[art].typ === 'muni' ? `<span class="n">${n}×</span>` : ''}${DINGE[art].wert ? `<span class="p">${DINGE[art].wert * n}</span>` : ''}</${tag}>`);
    if (!felder.length) felder.push('<div class="lm-platz leer"></div>');
    return `<div class="lm-belegt"><i style="width:${Math.round(voll * 100)}%;${voll >= 1 ? 'background:#e05a3a' : ''}"></i></div><div class="lm-raster">${felder.join('')}</div>`;
  }

  /** stehe ich im eigenen Versteck? Dann führt der erste Knopf ins Lager */
  let imEigenen = false;
  const mengen = (n: number, stapel = 1) => [...new Set([Math.min(stapel, n), Math.ceil(n / 2), n])].filter((k) => k > 0).sort((p, q) => p - q);
  const knopf = (attr: string, k: number, n: number, wort: string, haupt = false) => `<button class="lm-knopf${haupt ? ' haupt' : ''}" ${attr}="${k}">${wort}${n > 1 ? ` ${k === n ? `alle ${n}` : k}` : ''}</button>`;
  /** Leiste unter dem Rucksack: gewähltes Teil in die Hand nehmen, einlagern oder ablegen */
  function ablegenLeiste(i: InventarSicht) {
    if (wahl && wahlPlatz >= 0) {
      const m = wahlPlatz ? i.plaetze[wahlPlatz - 1]?.art === wahl ? i.plaetze[wahlPlatz - 1]!.n : 0 : i.nah === wahl ? 1 : 0;
      if (m) {
        const ms = [...new Set([1, m])];
        return `<div class="lm-ablegen"><b>${DINGE[wahl].name}</b><div class="lm-knoepfe">${i.aktiv === wahlPlatz ? '' : `<button class="lm-knopf" data-lmhand="${wahlPlatz}">In die Hand</button>`}${imEigenen ? ms.map((k) => knopf('data-lmein', k, m, 'Einlagern', k === m)).join('') : ''}${ms.map((k) => knopf('data-lmweg', k, m, 'Ablegen')).join('')}</div></div>`;
      }
      wahl = null;
    }
    const n = wahl ? lose(i).find(([x]) => x === wahl)?.[1] ?? i.rucksack.filter((x) => x === wahl).length : 0;
    if (!wahl || !n) {
      wahl = null;
      const wie = touch() ? 'Teil antippen' : 'Doppelklick';
      return `<div class="lm-hinweis">${imEigenen ? `${wie} lagert ein. ${touch() ? '' : 'Oder ins Lager ziehen. '}` : touch() ? 'Teil antippen, um es abzulegen. ' : 'Teil anklicken oder aus dem Fenster ziehen, um es abzulegen. '}Plätze tauschst du, indem du sie aufeinander ziehst.</div>`;
    }
    const ms = mengen(n, DINGE[wahl].stapel ?? 1);
    return `<div class="lm-ablegen"><b>${DINGE[wahl].name}</b> · ${n} Stück${imEigenen && wahl !== 'koffer' ? `<div class="lm-knoepfe">${ms.map((k) => knopf('data-lmein', k, n, 'Einlagern', k === n)).join('')}</div>` : ''}<div class="lm-knoepfe">${ms.map((k) => knopf('data-lmweg', k, n, 'Ablegen')).join('')}</div></div>`;
  }
  /** Ausrüstung im Lager: je Waffe ein Feld, Stapel mit Anzahl */
  function fachRaster(fach: NonNullable<InventarSicht['fach']>) {
    if (!fach.length) return `<div class="lm-hinweis">Noch leer. Waffen, Heilung, Munition und Bretter kannst du hier für dein Team ablegen.</div>`;
    return `<div class="lm-raster">${fach.map((f, k) => { const farbe = f.stufe > 0 ? stufeCss(f.stufe) : ''; return `<button class="lm-platz${wahlLager?.feld === k && wahlLager.art === f.art ? ' wahl' : ''}" data-lmfach="${k}" data-art="${f.art}" style="${farbe ? `border-color:${farbe}` : ''}" title="${f.stufe > 0 ? STUFEN[f.stufe].name + ' ' : ''}${DINGE[f.art].name}">${bild(f.art)}${f.n > 1 ? `<span class="n">${f.n}×</span>` : ''}<span class="t"${farbe ? ` style="color:${farbe}"` : ''}>${DINGE[f.art].name}</span></button>`; }).join('')}</div>`;
  }
  const imLagerN = (i: InventarSicht, w: { art: Art; feld: number }) => (w.feld < 0 ? (i.lager ?? []).filter((x) => x === w.art).length : i.fach?.[w.feld]?.art === w.art ? i.fach[w.feld].n : 0);
  /** Leiste unter dem Lager: gewähltes Teil holen */
  function holenLeiste(i: InventarSicht, drin: boolean) {
    const n = wahlLager ? imLagerN(i, wahlLager) : 0;
    if (!wahlLager || !n) { wahlLager = null; return (i.lager?.length || i.fach?.length) && drin ? `<div class="lm-hinweis">${touch() ? 'Teil antippen, um es zu holen.' : 'Doppelklick holt. Oder auf einen Platz ziehen, dann wird getauscht.'}</div>` : ''; }
    return `<div class="lm-ablegen"><b>${DINGE[wahlLager.art].name}</b>${n > 1 ? ` · ${n} Stück` : ''}<div class="lm-knoepfe">${mengen(n, DINGE[wahlLager.art].stapel ?? 1).map((k) => knopf('data-lmholen', k, n, 'Holen', k === n)).join('')}</div></div>`;
  }

  function zeichnen() {
    const i = letzte;
    if (!offen || !i) return;
    const { drin, zeile } = a.versteck();
    const lager = i.lager ?? [], fach = i.fach ?? [];
    imEigenen = drin && !!zeile;
    const wertLager = lager.reduce((s, x) => s + DINGE[x].wert, 0);
    const links = `<div class="spalte">
      <h3>Ausrüstung <small>${i.schild ? `Schild ${Math.round(i.schild)}` : ''}</small></h3>
      <div class="lm-waffen">
        ${waffe(i.nah, i.nahStufe, '1 · Nahkampf', i.aktiv === 0, '', 0)}
        ${i.plaetze.map((p, k) => waffe(p?.art, p?.stufe, String(k + 2), i.aktiv === k + 1, !p ? '' : DINGE[p.art].waffe?.muni ? `${p.magazin}/${i.muni[DINGE[p.art].waffe!.muni as 'muni_p']}` : `${p.n}×`, k + 1)).join('\n        ')}
      </div>
      <h4>Rucksack</h4>
      <h3 style="margin-top:-4px">${i.rucksack.length}/${i.platz} Plätze für Beute <small>${i.wert} Punkte${i.marken ? ` · ${i.marken} Marken` : ''}</small></h3>
      ${raster(i.rucksack, i.platz, lose(i))}
      ${i.rucksack.length || lose(i).length || wahl ? ablegenLeiste(i) : '<div class="lm-leer">Noch leer. Wertsachen sammelst du im Vorbeilaufen ein, sie zählen erst, wenn du rauskommst oder sie einlagerst.</div>'}
    </div>`;
    let rechts: string;
    if (!zeile) {
      rechts = `<h3>Versteck</h3><div class="lm-leer">Euer Team hat noch kein Versteck. Geh in ein leeres Haus und drück dort ${touch() ? '<kbd>Versteck</kbd>' : '<kbd>X</kbd>'} – dann könnt ihr Beute sicher einlagern, eine Barrikade bauen und ausbauen.</div>`;
    } else {
      const [, , hp, hpMax, , , bits] = zeile;
      const ausbau = AUSBAU.map((x, k) => {
        const fertig = !!(bits & (1 << k));
        const teile = [...(x.bretter ? [{ name: 'Bretter', hab: i.bretter, brauch: x.bretter }] : []),
          ...Object.entries(x.teile).map(([art, n]) => ({ name: DINGE[art as Art].name, hab: lager.filter((l) => l === art).length, brauch: n as number }))];
        const kann = !fertig && teile.every((t) => t.hab >= t.brauch);
        return `<div class="lm-ab${fertig ? ' fertig' : ''}"><div class="kopf"><i>${svg(fertig ? 'haken' : x.id)}</i><span><b>${x.name}</b><br><small>${x.text}</small></span></div>
          ${fertig ? '<small style="color:#7fe08a">Gebaut</small>' : `<div class="teile">${teile.map((t) => `<span class="teil${t.hab >= t.brauch ? ' ok' : ''}">${t.name} ${Math.min(t.hab, t.brauch)}/${t.brauch}</span>`).join('')}</div>
          <button data-lmbau="${k + 1}" class="${kann ? 'kann' : ''}"${drin ? '' : ' disabled'}>${drin ? `Bauen` : 'Im Versteck bauen'}</button>`}</div>`;
      }).join('');
      rechts = `<h3>Versteck <small>${drin ? 'du bist drin' : 'nicht hier'}</small></h3>
        <div class="lm-zeile"><span>Barrikade</span><span>${Math.round(hp)}/${hpMax}</span></div><div class="lm-hp"><i style="width:${Math.round((hp / Math.max(1, hpMax)) * 100)}%"></i></div>
        <div class="lm-knoepfe"><button class="lm-knopf haupt" data-lm="ein"${drin && i.rucksack.some((x) => x !== 'koffer') ? '' : ' disabled'}>Beute einlagern <kbd>X</kbd></button><button class="lm-knopf" data-lm="holen"${drin && lager.length && i.rucksack.length < i.platz ? '' : ' disabled'}>Beute holen <kbd>G</kbd></button></div>
        <div class="lm-ablage"><h4>Beute im Lager</h4><h3 style="margin-top:-4px">${lager.length}/${LAGER_MAX} <small>${wertLager} Punkte · zählt erst draußen</small></h3>
        ${raster(lager, LAGER_MAX, undefined, true)}
        <h4>Ausrüstung im Lager · ${fach.length}/${FACH_MAX}</h4>${fachRaster(fach)}
        ${holenLeiste(i, drin)}</div>
        <h4>Ausbau</h4><div class="lm-ausbau">${ausbau}</div>
        ${drin ? '' : '<div class="lm-leer">Einlagern, holen und bauen geht nur im eigenen Versteck.</div>'}`;
    }
    const html = `${touch() ? '<button class="lm-zu" data-lm="zu">Schließen</button>' : ''}${links}<div class="spalte rechts">${rechts}</div><div class="lm-fuss"><span><kbd>Tab</kbd> oder Klick ins Bild schließt · laufen geht weiter · <kbd>1</kbd>–<kbd>6</kbd> nimmt in die Hand</span><span>Lager ${lager.length} · ${wertLager} Punkte</span></div>`;
    if (html !== altHtml) { altHtml = html; m.innerHTML = html; }
  }

  function umschalten(an = !offen) {
    if (an === offen) return;
    offen = an; wahl = null; wahlPlatz = -1; wahlLager = null; zugWeg(); m.classList.toggle('offen', offen); document.body.classList.toggle('lagermenue-offen', offen);
    if (offen) { altHtml = ''; zeichnen(); if (document.pointerLockElement) document.exitPointerLock(); }
    else if (!document.body.classList.contains('touch') && !document.body.classList.contains('runde-vorbei') && !document.getElementById('menue')?.classList.contains('offen')) a.flaeche.requestPointerLock?.();
  }
  // 22.12.: Ziehen mit der Maus – Teil aus dem Fenster ziehen legt alles davon ab, bei Waffen den Platz; Rechtsklick einen Stapel
  // 22.12. (Tom): auch zwischen Rucksack und Lager ziehen; aus dem Lager auf einen belegten Platz tauscht
  let zug: { art: Art; platz: number; feld: number | null; x: number; y: number; bild: HTMLElement | null } | null = null, ebenGezogen = false;
  const zielen = (nachLager: boolean, vomLager: boolean) => { m.querySelector('.rechts')?.classList.toggle('ziel', nachLager); m.querySelector('.spalte:not(.rechts)')?.classList.toggle('ziel', vomLager); };
  function zugWeg() { zug?.bild?.remove(); zug = null; zielen(false, false); }
  const anzahl = (art: Art, platz = -1) => (platz > 0 ? letzte?.plaetze[platz - 1]?.n ?? 0 : platz === 0 ? 1 : letzte ? lose(letzte).find(([x]) => x === art)?.[1] ?? letzte.rucksack.filter((x) => x === art).length : 0);
  const teilUnter = (e: Event) => (e.target as HTMLElement).closest<HTMLElement>('[data-lmart]');
  const lagerUnter = (e: Event) => { const z = (e.target as HTMLElement).closest<HTMLElement>('[data-lmlager],[data-lmfach]'); return z ? { art: (z.dataset.lmlager ?? z.dataset.art) as Art, feld: z.dataset.lmfach === undefined ? -1 : +z.dataset.lmfach } : null; };
  const draussen = (x: number, y: number) => { const r = m.getBoundingClientRect(); return x < r.left || x > r.right || y < r.top || y > r.bottom; };
  const alleHolen = (w: { art: Art; feld: number }, platz?: number) => { const n = letzte ? imLagerN(letzte, w) : 0; if (n > 0 && imEigenen) { a.lagern(true, w.art, n, w.feld, platz); wahlLager = null; } };
  const alleEinlagern = (art: Art, platz: number) => { const n = anzahl(art, platz); if (n > 0 && imEigenen) { a.lagern(false, art, n, -1, platz > 0 ? platz : undefined); wahl = null; } };
  m.addEventListener('dragstart', (e) => e.preventDefault());
  m.addEventListener('contextmenu', (e) => { e.preventDefault(); const z = teilUnter(e); if (!z || touch()) return; const art = z.dataset.lmart as Art, p = +(z.dataset.platz ?? -1); a.ablegen(art, p >= 0 ? anzahl(art, p) : Math.max(1, Math.min(DINGE[art].stapel ?? 1, anzahl(art))), p > 0 ? p : undefined); });
  // Doppelklick: hinüber. Nicht 'dblclick' – der erste Klick zeichnet das Menü neu, das zweite Mal trifft ein anderes Element
  let klickZuletzt = { was: '', zeit: 0 };
  const doppelt = (was: string) => { const jetzt = performance.now(), ja = klickZuletzt.was === was && jetzt - klickZuletzt.zeit < 380; klickZuletzt = ja ? { was: '', zeit: 0 } : { was, zeit: jetzt }; return ja; };
  m.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const z = teilUnter(e), l = z ? null : lagerUnter(e);
    if (z && (e.pointerType === 'mouse' || z.dataset.platz)) zug = { art: z.dataset.lmart as Art, platz: +(z.dataset.platz ?? -1), feld: null, x: e.clientX, y: e.clientY, bild: null };
    else if (l && e.pointerType === 'mouse' && imEigenen) zug = { art: l.art, platz: -1, feld: l.feld, x: e.clientX, y: e.clientY, bild: null };
  });
  addEventListener('pointermove', (e) => {
    if (!zug) return;
    if (!zug.bild) {
      if (Math.hypot(e.clientX - zug.x, e.clientY - zug.y) < 6) return;
      zug.bild = document.createElement('div'); zug.bild.className = 'lm-zug'; zug.bild.innerHTML = `${bild(zug.art)}<span>Loslassen legt ab</span>`; document.body.appendChild(zug.bild);
    }
    zug.bild.style.left = `${e.clientX}px`; zug.bild.style.top = `${e.clientY}px`; zug.bild.classList.toggle('raus', zug.feld === null && draussen(e.clientX, e.clientY));
    zielen(imEigenen && zug.feld === null && zug.art !== 'koffer', zug.feld !== null);
  });
  addEventListener('pointerup', (e) => {
    if (!zug) return;
    if (zug.bild) {
      ebenGezogen = true; setTimeout(() => { ebenGezogen = false; });
      const n = anzahl(zug.art, zug.platz), unter = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null, inRechts = !!unter?.closest('#lagermenue .rechts');
      const nach = +(unter?.closest<HTMLElement>('.lm-waffe[data-platz]')?.dataset.platz ?? 0);
      if (zug.feld !== null) { if (unter?.closest('#lagermenue .spalte') && !inRechts) alleHolen({ art: zug.art, feld: zug.feld }, nach > 0 ? nach : undefined); }
      else if (draussen(e.clientX, e.clientY)) { if (n > 0) a.ablegen(zug.art, n, zug.platz > 0 ? zug.platz : undefined); }
      else if (inRechts) alleEinlagern(zug.art, zug.platz);
      else if (zug.platz > 0 && nach > 0 && nach !== zug.platz) { a.umsetzen(zug.platz, nach); wahl = null; }
    }
    zugWeg();
  });
  addEventListener('pointercancel', zugWeg);
  // Klicks im Menü erreichen die Eingabe nicht (sonst schösse jeder Klick)
  for (const t of ['mousedown', 'touchstart', 'touchend', 'wheel'] as const) m.addEventListener(t, (e) => e.stopPropagation(), { passive: t !== 'mousedown' && t !== 'touchstart' });
  m.addEventListener('click', (e) => {
    const z = (e.target as HTMLElement).closest<HTMLElement>('[data-lmbau],[data-lm],[data-lmart],[data-lmweg],[data-lmein],[data-lmholen],[data-lmhand],[data-lmlager],[data-lmfach]');
    if (!z || ebenGezogen || (z as HTMLButtonElement).disabled) return;
    if (z.dataset.lm === 'zu') umschalten(false);
    else if (z.dataset.lmbau) a.bauen(+z.dataset.lmbau);
    else if (z.dataset.lmhand) { a.waehlen(+z.dataset.lmhand); wahl = null; zeichnen(); }
    else if (z.dataset.lmein && wahl) a.lagern(false, wahl, +z.dataset.lmein, -1, wahlPlatz > 0 ? wahlPlatz : undefined);
    else if (z.dataset.lmholen && wahlLager) a.lagern(true, wahlLager.art, +z.dataset.lmholen, wahlLager.feld);
    else if (z.dataset.lmlager || z.dataset.lmfach) {
      const l = lagerUnter(e)!; if (!touch() && doppelt(`l${l.feld}${l.art}`)) { alleHolen(l); return; }
      wahlLager = wahlLager?.art === l.art && wahlLager.feld === l.feld && touch() ? null : l; wahl = null; zeichnen();
    }
    else if (z.dataset.lmart) { const p = +(z.dataset.platz ?? -1); wahlLager = null; if (!touch() && doppelt(`m${p}${z.dataset.lmart}`)) { if (imEigenen) alleEinlagern(z.dataset.lmart as Art, p); else if (p >= 0) a.waehlen(p); return; }
      const gleich = wahl === z.dataset.lmart && wahlPlatz === p && touch(); wahl = gleich ? null : z.dataset.lmart as Art; wahlPlatz = p; zeichnen(); }
    else if (z.dataset.lmweg && wahl) a.ablegen(wahl, +z.dataset.lmweg, wahlPlatz > 0 ? wahlPlatz : undefined);
    else if (z.dataset.lm === 'ein') a.einlagern();
    else if (z.dataset.lm === 'holen') a.holen();
  });
  addEventListener('keydown', (e) => {
    if (e.code === 'Tab' || e.code === 'KeyI') { e.preventDefault(); if (!e.repeat && !document.getElementById('menue')?.classList.contains('offen')) umschalten(); }
    else if (e.code === 'Escape' && offen) { e.stopImmediatePropagation(); umschalten(false); }
  }, true);
  // Maus wieder gefangen (Klick ins Bild) → Menü zu
  document.addEventListener('pointerlockchange', () => { if (offen && document.pointerLockElement === a.flaeche) umschalten(false); });
  a.taschen.addEventListener('click', () => umschalten());
  a.taschen.addEventListener('touchstart', (e) => { e.stopPropagation(); umschalten(); }, { passive: true });
  return { neu(i: InventarSicht) { letzte = i; zeichnen(); }, umschalten, get offen() { return offen; }, zeichnen };
}
