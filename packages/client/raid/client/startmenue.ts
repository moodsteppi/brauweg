// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/startmenue.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Startmenü und Regelwerk (Robin 20.12. abends: „bitte Solo Duo Trio Squads einführen, dann kann ich es mit Freunden mal richtig testen …
// guck dir die Auswahl-Menüs von BroLegends an … Bilder, Regeln“). Vorbild: BroLegends-Startwahl und -Regelwerk (docs/BROLEGENDS.md):
// große Karten mit Bild, Name, eine Zeile, Zahlen; ein Regelwerk mit Reitern, dessen Zahlen aus dem Kern kommen.
// Keine Emojis – Bilder sind eigene Zeichnungen (SVG) oder die gerenderten Modelle (dinge.bildVon).
// Das Menü liegt über dem Ladebildschirm: die Stadt lädt dahinter weiter, verbunden wird erst nach der Wahl.
import { DINGE, RUCKSACK, type Art } from '../../../raid-kern/src/kampf.ts';
import { PLAETZE, TEAMGROESSE, type Modus } from '../../../raid-kern/src/protokoll.ts';
import { AUSGAENGE, PHASEN, SZENARIEN } from '../../../raid-kern/src/runde.ts';
import { STUFEN, mitStufe, stufeCss } from '../../../raid-kern/src/seltenheit.ts';
import { AUSBAU } from '../../../raid-kern/src/versteck.ts';
import { LAGER_MAX } from '../../../raid-kern/src/raum.ts';

export const MODI: { id: Modus; name: string; zeile: string }[] = [
  { id: 'solo', name: 'Solo', zeile: 'Jeder gegen jeden. Nur du, die Stadt und die Zombies.' },
  { id: 'duo', name: 'Duo', zeile: 'Zu zweit. Einer plündert, einer passt auf.' },
  { id: 'trio', name: 'Trio', zeile: 'Zu dritt. Genug Hände für Versteck und Barrikade.' },
  { id: 'squad', name: 'Squad', zeile: 'Zu viert. Das volle Team, die größten Kämpfe.' },
];
const TEAMFARBEN = ['#6cb8ff', '#ffb02e', '#5ccf4a', '#ff6a8a'];

/** Pinguin als Zeichnung (gleiche Figur wie im Spiel: dunkler Rücken, heller Bauch, Schal in Teamfarbe) */
function pinguin(x: number, y: number, s: number, schal: string, blick = 0): string {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <ellipse cx="0" cy="58" rx="22" ry="5" fill="#0006"/>
    <ellipse cx="-9" cy="55" rx="8" ry="4" fill="#f29a2e"/><ellipse cx="9" cy="55" rx="8" ry="4" fill="#f29a2e"/>
    <path d="M-20 22 Q-30 38 -22 48 L-16 40 Z" fill="#1c2430"/><path d="M20 22 Q30 38 22 48 L16 40 Z" fill="#1c2430"/>
    <ellipse cx="0" cy="26" rx="21" ry="30" fill="#1c2430"/>
    <ellipse cx="0" cy="33" rx="14" ry="21" fill="#f3f1ea"/>
    <path d="M-17 4 Q0 14 17 4 L18 10 Q0 21 -18 10 Z" fill="${schal}"/>
    <path d="M10 8 L16 24 L8 22 Z" fill="${schal}"/>
    <circle cx="${-7 + blick}" cy="-6" r="4.2" fill="#fff"/><circle cx="${7 + blick}" cy="-6" r="4.2" fill="#fff"/>
    <circle cx="${-6 + blick * 1.4}" cy="-5.5" r="2.2" fill="#111"/><circle cx="${8 + blick * 1.4}" cy="-5.5" r="2.2" fill="#111"/>
    <path d="M${-5 + blick} 0 L${5 + blick} 0 L${blick} 7 Z" fill="#f29a2e"/>
  </g>`;
}

/** Kartenbild einer Teamgröße: n Pinguine vor den Türmen von St. Johannis – 23.12.: verlassene Stadt im Dunst,
 *  Rauchsäule, dunkle Fenster, schiefe Laterne, Absperrbake, Risse im Asphalt (ruhig, kein Blut) */
export function modusBild(n: number, id = ''): string {
  const gr = n === 1 ? 1.25 : n === 2 ? 1.1 : n === 3 ? 0.98 : 0.88;
  const abst = 46 * gr, x0 = 120 - ((n - 1) * abst) / 2;
  const fig = Array.from({ length: n }, (_, i) => pinguin(x0 + i * abst, 70 - Math.abs(i - (n - 1) / 2) * 6 * gr + (n === 1 ? -4 : 0), gr, TEAMFARBEN[i], (i - (n - 1) / 2) * 0.8)).join('');
  return `<svg viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="h${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e2422"/><stop offset=".55" stop-color="#3d3f34"/><stop offset="1" stop-color="#7a6844"/></linearGradient>
    <radialGradient id="g${id}" cx=".72" cy="1" r=".65"><stop offset="0" stop-color="#d0a058" stop-opacity=".38"/><stop offset="1" stop-color="#d0a058" stop-opacity="0"/></radialGradient>
    <linearGradient id="d${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9a9a88" stop-opacity="0"/><stop offset="1" stop-color="#9a9a88" stop-opacity=".22"/></linearGradient></defs>
    <rect width="240" height="150" fill="url(#h${id})"/><rect width="240" height="150" fill="url(#g${id})"/>
    <g fill="#8d8a7c" opacity=".2"><ellipse cx="190" cy="70" rx="9" ry="7"/><ellipse cx="186" cy="56" rx="12" ry="9"/><ellipse cx="179" cy="40" rx="16" ry="11"/><ellipse cx="168" cy="22" rx="22" ry="13"/><ellipse cx="150" cy="8" rx="28" ry="13"/></g>
    <g fill="#101311">
      <path d="M0 112 L0 96 L8 96 L8 58 L13 38 L18 58 L18 96 L24 96 L24 60 L29 42 L34 60 L34 98 L42 98 L58 98 L58 88 L64 86 L70 90 L70 100 L140 100 L140 86 L152 78 L164 86 L164 96 L182 96 L182 82 L186 84 L192 80 L192 94 L212 94 L212 80 L218 76 L224 79 L229 73 L236 80 L240 80 L240 112 Z"/>
      <path d="M44 112 L46 70 L49 70 L47 112 Z"/><path d="M46 70 Q54 64 60 70 L58 72 Q53 68 48 72 Z"/>
    </g>
    <rect x="11" y="52" width="3" height="4" fill="#c9a050" opacity=".35"/>
    <rect width="240" height="112" fill="url(#d${id})"/>
    <path d="M0 112 Q120 98 240 112 L240 150 L0 150 Z" fill="#232624"/>
    <path d="M18 128 l14 4 l9 -3 M196 124 l-12 6 l-4 9 M120 140 l10 -3" stroke="#0007" stroke-width="1.2" fill="none"/>
    <path d="M0 122 Q120 110 240 122" stroke="#ffffff10" stroke-width="2" stroke-dasharray="10 9" fill="none"/>
    <g transform="translate(212 104)"><path d="M-9 14 L-6 0 L6 0 L9 14 Z" fill="#2a2c28"/><path d="M-6 2 L6 2 L5.4 5 L-5.4 5 Z M-4.8 8 L4.8 8 L4.2 11 L-4.2 11 Z" fill="#c9a24a" opacity=".85"/></g>
    ${fig}
  </svg>`;
}

/** kleine Strichzeichnung je Dingtyp (wenn das gerenderte Modell noch fehlt) */
function zeichen(typ: string): string {
  const p: Record<string, string> = {
    fern: '<path d="M3 10h13l2-2h3v4h-3l-1 2h-4l-1 4H9l1-4H3z"/>',
    nah: '<path d="M5 19 17 7l2 2L7 21zM15 5l4 4 2-2-4-4z"/>',
    muni: '<path d="M7 20V9l2-4 2 4v11zM13 20V9l2-4 2 4v11z"/>',
    heil: '<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z"/>',
    wurf: '<circle cx="12" cy="14" r="6"/><path d="M11 4h3v4h-3z"/>',
    wert: '<path d="M6 8h12l2 4-8 9-8-9z"/>',
    bau: '<path d="M3 8h18v3H3zM3 13h18v3H3z"/>',
    schild: '<path d="M12 3 20 6v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>',
  };
  return `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${p[typ] ?? p.wert}</svg>`;
}

export interface RegelArgs {
  /** gerendertes Bildchen eines Dings (data-URL) oder null, solange die Modelle laden */
  bild?: (a: Art) => string | null;
}

/** 23.12. (Niklas: „mach alles schöner und bisschen mehr in Richtung Zombie Apokalypse“): eine Gestaltung für Startmenü, Regelwerk,
 *  Pause (menue.ts) und Lager (lagermenue.ts) – verlassene Stadt am Abend: Asphalt, Beton, verblasstes Warngelb, kein Blut, kein Comic.
 *  Farben, Abstände, Schrift und Knöpfe stehen nur hier; die drei Menüs nehmen die Klassen rd-… und die Variablen --rd-…
 *  Am Handy sind alle Knöpfe mindestens 44 px hoch und breit. */
const GESTALT = `
:root { --rd-text: #e6e2d6; --rd-blass: #e6e2d6a3; --rd-gelb: #d8b450; --rd-gelb-hell: #eed894; --rd-gruen: #8cbc74; --rd-rost: #d27a52;
  --rd-feld: #ffffff09; --rd-feld-rand: #ffffff17; --rd-linie: #ffffff12; --rd-rahmen: #d8b4504d;
  --rd-r: 10px; --rd-r-klein: 7px; --rd-schrift: system-ui, 'Segoe UI', Roboto, sans-serif; --rd-knopf: 44px; }
.rd-tafel { position: relative; box-sizing: border-box; color: var(--rd-text); font-family: var(--rd-schrift); border-radius: var(--rd-r);
  background: linear-gradient(180deg, #1d211ef7, #121513f7); border: 1px solid var(--rd-rahmen); box-shadow: 0 0 0 1px #0009, 0 22px 60px #000d, inset 0 1px 0 #ffffff12; }
.rd-tafel::before { content: ''; position: absolute; left: 14px; right: 14px; top: -1px; height: 3px; border-radius: 0 0 3px 3px; pointer-events: none; opacity: .55;
  background: repeating-linear-gradient(-45deg, var(--rd-gelb) 0 9px, #0000 9px 18px); }
.rd-titel { margin: 0; font: 900 34px/1 var(--rd-schrift); letter-spacing: .14em; text-transform: uppercase; color: var(--rd-text); text-shadow: 0 2px 0 #000, 0 0 22px #0009; }
.rd-titel span { color: var(--rd-gelb); }
.rd-marke { font: 700 11px/1.2 var(--rd-schrift); letter-spacing: .12em; text-transform: uppercase; color: var(--rd-blass); }
.rd-knopf { box-sizing: border-box; min-height: var(--rd-knopf); min-width: var(--rd-knopf); display: inline-flex; align-items: center; justify-content: center; gap: 7px;
  padding: 10px 16px; border: 1px solid #ffffff22; border-radius: var(--rd-r-klein); background: #ffffff0e; color: var(--rd-text);
  font: 700 14px/1.2 var(--rd-schrift); letter-spacing: .04em; text-align: center; cursor: pointer; transition: background .12s, border-color .12s; }
.rd-knopf:hover:not(:disabled) { background: #ffffff1a; border-color: #d8b45070; }
.rd-knopf:focus-visible, .rd-reiter button:focus-visible { outline: 2px solid var(--rd-gelb); outline-offset: 2px; }
.rd-knopf:disabled { opacity: .4; cursor: default; }
.rd-knopf.haupt { background: linear-gradient(180deg, #ddba58, #b38f34); border-color: #f2dc98; color: #17150e; font-size: 16px; font-weight: 850; letter-spacing: .09em; text-transform: uppercase;
  box-shadow: 0 4px 18px #d8b4502e, inset 0 1px 0 #ffffff55; }
.rd-knopf.haupt:hover:not(:disabled) { background: linear-gradient(180deg, #e8c766, #c09a3c); }
.rd-knopf.gut { background: linear-gradient(180deg, #5d8a4c, #46693a); border-color: #8cbc7488; color: #f1f5ea; }
.rd-knopf.gut:hover:not(:disabled) { background: linear-gradient(180deg, #6a9a58, #507842); }
.rd-knopf.warn { background: #0000; border-color: #d27a5288; color: #eaa384; }
.rd-knopf.warn:hover:not(:disabled) { background: #d27a521c; }
.rd-knopf.klein { padding: 8px 14px; font-size: 13px; }
.rd-knopf kbd, .rd-tafel kbd { font: 700 11px/1.3 var(--rd-schrift); padding: 1px 6px; border-radius: 4px; background: #0007; border: 1px solid #ffffff30; border-bottom-width: 2px; color: var(--rd-text); white-space: nowrap; }
.rd-knopf.haupt kbd { background: #0000002e; border-color: #0004; color: #17150e; }
.rd-reiter { display: flex; flex-wrap: wrap; gap: 2px 4px; border-bottom: 1px solid var(--rd-linie); }
.rd-reiter button { box-sizing: border-box; min-height: var(--rd-knopf); border: 0; background: none; color: var(--rd-blass); font: 700 13px/1.2 var(--rd-schrift); letter-spacing: .04em;
  padding: 8px 12px; cursor: pointer; border-bottom: 2px solid #0000; margin-bottom: -1px; white-space: nowrap; }
.rd-reiter button:hover { color: var(--rd-text); }
.rd-reiter button.an, .rd-reiter button[data-an] { color: var(--rd-gelb-hell); border-bottom-color: var(--rd-gelb); background: #d8b4500d; }
.rd-feld { border-radius: var(--rd-r-klein); background: var(--rd-feld); border: 1px solid var(--rd-feld-rand); }
`;
let gestaltDa = false;
/** gemeinsame Gestaltung einmal einhängen (Startmenü, Regelwerk, Pause, Lager) */
export function gestaltEinmal() { if (gestaltDa) return; gestaltDa = true; const s = document.createElement('style'); s.textContent = GESTALT; document.head.prepend(s); }

const CSS = `
.sm-grund { position: fixed; inset: 0; z-index: 60; display: flex; align-items: center; justify-content: center; padding: 18px; box-sizing: border-box; overflow: auto; transition: opacity .35s;
  background: radial-gradient(70% 45% at 18% 100%, #8a8a7424, #0000 70%), radial-gradient(60% 40% at 85% 96%, #7c836a1e, #0000 70%),
    radial-gradient(120% 90% at 50% 0%, #2b302c 0%, #151816 55%, #0a0b0a 100%);
  color: var(--rd-text); font-family: var(--rd-schrift); }
.sm-grund.weg { opacity: 0; pointer-events: none; }
.sm-tafel { width: min(980px, 100%); padding: 22px 24px 18px; }
.sm-kopf { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 16px; }
.sm-kopf p { margin: 8px 0 0; color: var(--rd-blass); font-size: 14px; }
.sm-frist { min-width: 46px; height: 46px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font: 800 20px var(--rd-schrift);
  border: 2px solid var(--rd-gelb); color: var(--rd-gelb-hell); }
.sm-karten { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
.sm-karte { position: relative; display: flex; flex-direction: column; text-align: left; padding: 0; border-radius: var(--rd-r); overflow: hidden; cursor: pointer;
  background: #181b19; border: 1px solid var(--rd-feld-rand); color: inherit; font: inherit; transition: transform .15s, border-color .15s, box-shadow .15s; }
.sm-karte:hover { transform: translateY(-2px); border-color: #d8b45088; }
.sm-karte:focus-visible { outline: 2px solid var(--rd-gelb); outline-offset: 2px; }
.sm-karte[data-an] { border-color: var(--rd-gelb); box-shadow: 0 0 0 1px var(--rd-gelb), 0 0 24px #d8b45033; transform: translateY(-2px); }
.sm-karte .bild { display: block; aspect-ratio: 16 / 10; }
.sm-karte .bild svg { width: 100%; height: 100%; display: block; }
.sm-karte .band { position: absolute; top: 8px; left: 8px; display: flex; gap: 6px; align-items: center; }
.sm-karte .name { padding: 10px 12px 0; font-size: 19px; font-weight: 850; letter-spacing: .1em; text-transform: uppercase; }
.sm-karte[data-an] .name { color: var(--rd-gelb-hell); }
.sm-karte .zeile { padding: 4px 12px 10px; font-size: 13px; line-height: 1.35; color: var(--rd-blass); min-height: 35px; }
.sm-karte .zahlen { display: flex; margin: auto 12px 12px; border-radius: var(--rd-r-klein); overflow: hidden; border: 1px solid var(--rd-feld-rand); }
.sm-karte .zahlen span { flex: 1; display: flex; flex-direction: column; align-items: center; padding: 6px 2px; background: var(--rd-feld); }
.sm-karte .zahlen span + span { border-left: 1px solid var(--rd-linie); }
.sm-karte .zahlen small { font-size: 10px; color: var(--rd-blass); text-transform: uppercase; letter-spacing: .08em; }
.sm-karte .zahlen b { font-size: 16px; color: var(--rd-gelb-hell); }
.sm-gruppe { margin-top: 14px; padding: 8px 8px 8px 14px; min-height: 44px; box-sizing: border-box; font-size: 13px; line-height: 1.45; display: flex; gap: 12px; align-items: center; justify-content: space-between; flex-wrap: wrap; }
.sm-gruppe b { color: var(--rd-gelb-hell); }
.sm-ziel { margin: 14px 0 0; text-align: center; font-size: 14px; line-height: 1.4; color: var(--rd-gelb-hell); }
.sm-fuss { display: flex; gap: 10px; margin-top: 10px; align-items: stretch; }
.sm-fuss .haupt { flex: 1; }
.sm-hinweis { font-size: 12px; color: var(--rd-blass); margin-top: 10px; text-align: center; }
@media (max-width: 760px) {
  .sm-grund { align-items: flex-start; padding: 10px; }
  .sm-tafel { padding: 16px 14px 12px; }
  .sm-kopf { margin-bottom: 12px; } .sm-kopf .rd-titel { font-size: 24px; } .sm-kopf p { font-size: 13px; }
  .sm-karten { grid-template-columns: repeat(2, 1fr); gap: 8px; }
  .sm-karte .name { font-size: 16px; padding-top: 7px; }
  .sm-karte .zeile { display: none; }
  .sm-karte .zahlen { margin: 7px 8px 8px; }
  .sm-karte .zahlen b { font-size: 14px; }
  .sm-karte kbd { display: none; }
}
@media (max-height: 520px) and (min-width: 600px) {
  .sm-grund { align-items: flex-start; padding: 6px; }
  .sm-tafel { padding: 10px 14px 10px; }
  .sm-karten { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .sm-karte .bild { height: clamp(44px, 18vh, 110px); aspect-ratio: auto; }
  .sm-karte .bild svg { width: auto; margin: auto; }
  .sm-karte .zeile { display: block; font-size: 12px; line-height: 1.25; padding: 3px 8px 4px; min-height: 0; }
  .sm-hinweis, .sm-karte kbd { display: none; }
  .sm-karte .name { font-size: 15px; padding-top: 5px; }
  .sm-karte .zahlen { margin: auto 8px 7px; } .sm-karte .zahlen span { padding: 3px 2px; } .sm-karte .zahlen b { font-size: 13px; }
  .sm-kopf .rd-titel { font-size: 22px; } .sm-kopf { margin-bottom: 8px; }
  .sm-kopf > div { display: flex; align-items: baseline; gap: 14px; }
  .sm-kopf p { margin: 0; font-size: 12px; }
  .sm-frist { min-width: 32px; height: 32px; font-size: 16px; }
  .sm-gruppe { margin-top: 8px; padding: 4px 6px 4px 10px; font-size: 12px; }
  .sm-gruppe span { flex: 1; }
  .sm-ziel { margin-top: 7px; font-size: 13px; }
  .sm-fuss { margin-top: 7px; }
}
/* Regelwerk */
.rw-grund { position: fixed; inset: 0; z-index: 70; display: flex; align-items: center; justify-content: center; padding: 16px; box-sizing: border-box; background: #000b; backdrop-filter: blur(4px); color: var(--rd-text); font-family: var(--rd-schrift); }
.rw-tafel { width: min(900px, 100%); height: min(640px, 100%); display: flex; flex-direction: column; overflow: hidden; }
.rw-kopf { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px 0; }
.rw-kopf h2 { margin: 0; font-size: 20px; letter-spacing: .12em; text-transform: uppercase; color: var(--rd-gelb-hell); }
.rw-reiter { padding: 8px 14px 0; flex-shrink: 0; }
.rw-inhalt { flex: 1; overflow: auto; padding: 16px 18px 20px; font-size: 14px; line-height: 1.55; overflow-wrap: break-word; }
.rw-inhalt h3 { margin: 18px 0 6px; font-size: 13px; letter-spacing: .1em; text-transform: uppercase; color: var(--rd-gelb-hell); } .rw-inhalt h3:first-child { margin-top: 0; }
.rw-inhalt p { margin: 4px 0 8px; color: #e6e2d6e0; }
.rw-gitter { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px; }
.rw-ding { display: flex; gap: 10px; padding: 10px; border-radius: var(--rd-r-klein); background: var(--rd-feld); border: 1px solid var(--rd-feld-rand); }
.rw-ding .b { width: 48px; height: 48px; flex-shrink: 0; border-radius: var(--rd-r-klein); background: radial-gradient(circle at 50% 40%, #ffffff1c, #0000); display: flex; align-items: center; justify-content: center; color: var(--rd-gelb-hell); }
.rw-ding .b img { width: 100%; height: 100%; object-fit: contain; } .rw-ding .b svg { width: 26px; height: 26px; }
.rw-ding b { display: block; font-size: 14px; } .rw-ding small { display: block; font-size: 12px; color: var(--rd-blass); line-height: 1.4; }
.rw-tab { width: 100%; border-collapse: collapse; font-size: 13px; }
.rw-tab th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: var(--rd-blass); padding: 6px 8px; border-bottom: 1px solid var(--rd-feld-rand); }
.rw-tab td { padding: 7px 8px; border-bottom: 1px solid var(--rd-linie); }
.rw-stufe { display: inline-block; width: 12px; height: 12px; border-radius: 3px; margin-right: 8px; vertical-align: -1px; }
.rw-ablauf { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin: 8px 0 12px; }
.rw-ablauf div { padding: 8px; border-radius: var(--rd-r-klein); background: var(--rd-feld); border: 1px solid var(--rd-linie); text-align: center; font-size: 12px; }
.rw-ablauf div b { display: block; font-size: 13px; } .rw-ablauf div.nacht { background: #2c3a4a40; }
.rw-fuss { padding: 10px 18px; border-top: 1px solid var(--rd-linie); display: flex; justify-content: flex-end; }
@media (max-width: 620px) {
  .rw-grund { padding: 8px; } .rw-tafel { height: 100%; } .rw-tab td { overflow-wrap: anywhere; } .rw-kopf { padding: 10px 12px 0; } .rw-reiter { padding: 6px 8px 0; } .rw-reiter button { padding: 8px 9px; font-size: 12.5px; }
  .rw-inhalt { padding: 12px 12px 16px; font-size: 13.5px; }
  .rw-ablauf { grid-template-columns: repeat(2, 1fr); }
  .rw-tab { font-size: 12px; } .rw-tab th { padding: 5px 4px; font-size: 10px; letter-spacing: .02em; } .rw-tab td { padding: 6px 4px; }
  .rw-tab .rw-ding { gap: 4px !important; } .rw-tab .rw-ding .b { width: 24px !important; height: 24px !important; }
}
@media (max-height: 520px) { .rw-grund { padding: 6px; } .rw-fuss { display: none; } .rw-kopf { padding: 8px 14px 0; } .rw-inhalt { padding: 10px 16px 14px; } }
`;
let cssDa = false;
function cssEinmal() { gestaltEinmal(); if (cssDa) return; cssDa = true; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }

const zahl = (v: number, st = 0) => (Math.round(v * 10 ** st) / 10 ** st).toString().replace('.', ',');

/** Regelwerk mit Reitern; die Zahlen kommen aus dem Kern (DINGE, STUFEN, PHASEN, AUSBAU) */
export function regelwerkOeffnen(a: RegelArgs = {}, reiter = 'ablauf') {
  cssEinmal();
  const g = document.createElement('div'); g.className = 'rw-grund'; g.setAttribute('role', 'dialog'); g.setAttribute('aria-label', 'Regelwerk');
  const bild = (art: Art) => { const u = a.bild?.(art); return u ? `<img src="${u}" alt="">` : zeichen(DINGE[art].typ); };
  const ding = (art: Art, text: string) => `<div class="rw-ding"><span class="b">${bild(art)}</span><span><b>${DINGE[art].name}</b><small>${text}</small></span></div>`;
  const REITER: [string, string, () => string][] = [
    ['ablauf', 'So geht\'s', () => `
      <h3>Überleben, plündern, raus</h3>
      <p>Ihr springt über Göttingen ab, sucht Waffen und Beute und müsst lebend aus der Stadt kommen. Was ihr rausbringt, zählt – wer stirbt, verliert seinen Rucksack.</p>
      <div class="rw-ablauf">${PHASEN.map((p) => `<div class="${p.nacht ? 'nacht' : ''}"><b>${p.name}</b>${Math.round(p.dauer / 60)} min</div>`).join('')}</div>
      <p>Vor dem Start wartet ihr in der Warte-Lobby am Markt: Waffen liegen herum, Schaden an Spielern gibt es dort noch nicht. Dann geht es mit dem Absprung los.</p>
      <h3>Die Seuche</h3>
      <p>Um die sichere Zone steht eine grüne Wand. Tagsüber zieht sie sich in den nächsten Kreis zusammen: Dann müsst ihr los. Nachts steht sie, dann könnt ihr euer Versteck halten. Der nächste Kreis ist ab Einbruch der Nacht weiß auf der Karte (M). Wie die Zone wandert, ist jede Runde anders: ${Object.values(SZENARIEN).map((x) => `<b>${x.name}</b>`).join(', ')}.</p>
      <h3>Der Ausgang</h3>
      <p>Es gibt nur einen. In der letzten Nacht steht er auf der Karte, in der Evakuierung öffnet er. Bleibt ein paar Sekunden im Kreis stehen, dann seid ihr raus. Möglich sind: ${AUSGAENGE.map((x) => x.name).join(' · ')}.</p>
      <h3>Zombies</h3>
      <p>Schüsse sind laut und locken Zombies an. Nachts sehen sie weiter und rennen schneller. Rote Bögen am Bildrand zeigen Zombies, die du nicht siehst.</p>`],
    ['teams', 'Teams', () => `
      <h3>Vier Teamgrößen</h3>
      <table class="rw-tab"><tr><th>Modus</th><th>Spieler je Team</th><th>Teams</th><th></th></tr>
      ${MODI.map((m) => `<tr><td><b>${m.name}</b></td><td>${TEAMGROESSE[m.id]}</td><td>${PLAETZE / TEAMGROESSE[m.id]}</td><td style="opacity:.75">${m.zeile}</td></tr>`).join('')}</table>
      <p style="margin-top:12px">Jede Runde hat ${PLAETZE} Plätze. Freie Plätze füllen Bots – sie plündern, bauen Verstecke und wehren sich, wenn man sie angreift.</p>
      <h3>Mit Freunden</h3>
      <p>Startet ihr als Gruppe aus der Broweg-Lobby oder teilt ihr den Link aus dem Startmenü, landet ihr im selben Team. Ist die Gruppe größer als ein Team (zum Beispiel vier Freunde im Duo), bildet sie eigene Teams – dann spielt ihr gegeneinander.</p>
      <p>Wichtig: Alle aus der Gruppe wählen dieselbe Teamgröße, sonst landet ihr in verschiedenen Runden.</p>
      <p>Teammitglieder sieht man mit Lebensbalken links oben. Treffer gegen das eigene Team gibt es nicht.</p>`],
    ['waffen', 'Waffen', () => `
      <table class="rw-tab"><tr><th>Waffe</th><th>Schaden</th><th>Weite</th><th>Magazin</th><th>Munition</th></tr>
      ${(Object.keys(DINGE) as Art[]).filter((k) => DINGE[k].waffe && k !== 'faust').map((k) => {
        const w = DINGE[k].waffe!; const sch = k === 'werfer' ? 'Explosion' : w.kugeln > 1 ? `${w.kugeln} × ${w.schaden}` : String(w.schaden);
        return `<tr><td><span class="rw-ding" style="display:inline-flex;padding:0;border:0;background:none;align-items:center;gap:8px"><span class="b" style="width:34px;height:34px">${bild(k)}</span><b>${DINGE[k].name}</b></span></td>
          <td>${sch}</td><td>${DINGE[k].typ === 'nah' ? zahl(w.weite, 1) + ' m' : w.weite + ' m'}</td><td>${w.magazin || '–'}</td><td>${w.muni ? DINGE[w.muni].name : 'keine'}</td></tr>`; }).join('')}</table>
      <p style="margin-top:10px">Kopftreffer zählen mehr. Halten der Taste schießt bei Maschinenpistole und Sturmgewehr Dauerfeuer. Rechtsklick zielt genauer.</p>`],
    ['seltenheit', 'Seltenheit', () => `
      <p>Jede Waffe gibt es in fünf Stufen. Die Farbe siehst du am Leuchten über dem Fund, am Ring auf dem Boden und in der Hotbar.</p>
      <table class="rw-tab"><tr><th>Stufe</th><th>Schaden</th><th>Streuung</th><th>Magazin</th><th>Nachladen</th><th>Beispiel Sturmgewehr</th></tr>
      ${STUFEN.map((s, i) => { const m = mitStufe(DINGE.sturm.waffe!, i); return `<tr><td><span class="rw-stufe" style="background:${stufeCss(i)};color:${stufeCss(i)}"></span><b style="color:${stufeCss(i)}">${s.name}</b></td>
        <td>${i ? '+' + Math.round((s.schaden - 1) * 100) + ' %' : '–'}</td><td>${i ? '−' + Math.round((1 - s.streuung) * 100) + ' %' : '–'}</td><td>${s.magazin > 1 ? '+' + Math.round((s.magazin - 1) * 100) + ' %' : '–'}</td><td>${i ? '−' + Math.round((1 - s.nachladen) * 100) + ' %' : '–'}</td>
        <td>${zahl(m.schaden, 1)} Schaden · ${m.magazin} Schuss</td></tr>`; }).join('')}</table>
      <p style="margin-top:10px">Große Kisten und Bosse geben öfter bessere Stufen.</p>`],
    ['beute', 'Beute', () => `
      <h3>Wertsachen</h3><p>Sie zählen erst, wenn du rauskommst oder sie im Versteck einlagerst. Der Rucksack hat ${RUCKSACK} Plätze.</p>
      <div class="rw-gitter">${(Object.keys(DINGE) as Art[]).filter((k) => DINGE[k].typ === 'wert').map((k) => ding(k, `${DINGE[k].wert} Punkte`)).join('')}</div>
      <h3>Ausrüstung</h3>
      <div class="rw-gitter">${ding('verband', 'Heilt langsam, Taste H')}${ding('medkit', 'Heilt viel, dauert länger')}${ding('weste', 'In die Hand nehmen und anlegen: +50 Schild')}${ding('granate', 'Feuertaste oder F halten zum Zielen')}${ding('molotow', 'Brennt eine Fläche ab')}${ding('bretter', 'Für Barrikade und Ausbau')}</div>
      <p style="margin-top:10px">Munition, Wertsachen und Westen sammelst du beim Drüberlaufen ein, alles andere mit E.</p>`],
    ['lager', 'Versteck & Lager', () => `
      <p>In einem leeren Haus wählt ihr mit X euer Versteck – eins für die ganze Runde. Drinnen legt ihr Beute ins Lager (bis ${LAGER_MAX} Sachen) – dort ist sie sicher, solange keiner die Barrikade bricht und plündert.</p>
      <h3>Ausbau</h3>
      <div class="rw-gitter">${AUSBAU.map((x) => `<div class="rw-ding"><span class="b">${zeichen('bau')}</span><span><b>${x.name}</b><small>${x.text}<br>${[x.bretter ? x.bretter + ' Bretter' : '', ...Object.entries(x.teile).map(([k, n]) => `${n} × ${DINGE[k as Art].name}`)].filter(Boolean).join(' · ')}</small></span></div>`).join('')}</div>
      <p style="margin-top:10px">Bauteile müssen im Lager liegen, Bretter trägst du bei dir. Das Lagermenü (Tab) zeigt im Versteck alles auf einen Blick.</p>`],
    ['steuerung', 'Steuerung', () => `
      <table class="rw-tab">
      ${[['WASD', 'laufen'], ['Shift', 'rennen'], ['Leertaste', 'springen'], ['Maus links', 'schießen / schlagen'], ['Maus rechts', 'zielen'], ['E', 'aufheben, Kiste öffnen'], ['X', 'Versteck wählen, Barrikade, einlagern'], ['1–6 / Mausrad', 'Platz in die Hand nehmen'], ['Q', 'nächster Platz'], ['R', 'nachladen'], ['H', 'schnell heilen oder Weste anlegen'], ['F', 'Granate'], ['T', 'ablegen, was in der Hand liegt'], ['Tab / I', 'Rucksack und Lager, Teile herausziehen legt sie ab'], ['1–4', 'Ausbau bauen (nur bei offenem Lagermenü)'], ['G', 'Lager holen (im Versteck)'], ['M', 'Karte'], ['Esc', 'Menü']]
        .map(([k, t]) => `<tr><td style="width:150px"><b>${k}</b></td><td>${t}</td></tr>`).join('')}</table>
      <p style="margin-top:10px">Controller geht auch. Am Handy liegen die Knöpfe auf dem Bild.</p>`],
  ];
  g.innerHTML = `<div class="rw-tafel rd-tafel"><div class="rw-kopf"><h2>Regelwerk</h2><button class="rd-knopf klein" data-zu>Schließen</button></div>
    <div class="rw-reiter rd-reiter">${REITER.map(([id, n]) => `<button data-r="${id}">${n}</button>`).join('')}</div><div class="rw-inhalt"></div>
    <div class="rw-fuss"><button class="rd-knopf klein" data-zu>Schließen</button></div></div>`;
  const inhalt = g.querySelector('.rw-inhalt')!;
  const zeigen = (id: string) => {
    const r = REITER.find((x) => x[0] === id) ?? REITER[0];
    inhalt.innerHTML = r[2](); inhalt.scrollTop = 0;
    for (const b of g.querySelectorAll<HTMLElement>('[data-r]')) b.toggleAttribute('data-an', b.dataset.r === r[0]);
  };
  for (const b of g.querySelectorAll<HTMLElement>('[data-r]')) b.onclick = () => zeigen(b.dataset.r!);
  const zu = () => { g.remove(); removeEventListener('keydown', taste, true); };
  const taste = (e: KeyboardEvent) => { if (e.code === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); zu(); } };
  addEventListener('keydown', taste, true);
  for (const b of g.querySelectorAll<HTMLElement>('[data-zu]')) b.onclick = zu;
  g.addEventListener('mousedown', (e) => { if (e.target === g) zu(); });
  zeigen(reiter);
  document.body.appendChild(g);
  return zu;
}

export interface StartArgs extends RegelArgs {
  vorwahl: Modus;
  /** Link für Freunde (gleiche Gruppenkennung = gleiches Team), null = ohne */
  link: string | null;
  /** aus der Broweg-Lobby gekommen: Größe der Gruppe (0 = unbekannt), dann läuft eine Frist und es geht von selbst los */
  gruppeLobby: number | null;
}

export function startInhalt(a: StartArgs): string {
  const lobby = a.gruppeLobby !== null;
  return `<div class="sm-tafel rd-tafel" role="dialog" aria-label="Teamgröße wählen">
    <header class="sm-kopf"><div><h1 class="rd-titel">GÖTTINGEN <span>RAID</span></h1><p>Wähle deine Teamgröße. ${PLAETZE} Plätze pro Runde.</p></div>${lobby ? '<span class="sm-frist" aria-live="polite"></span>' : ''}</header>
    <div class="sm-karten">${MODI.map((m, i) => `<button type="button" class="sm-karte" data-modus="${m.id}" aria-label="${m.name}: ${TEAMGROESSE[m.id]} je Team, ${PLAETZE / TEAMGROESSE[m.id]} Teams">
      <span class="bild">${modusBild(TEAMGROESSE[m.id], m.id)}</span><span class="band"><kbd>${i + 1}</kbd></span>
      <span class="name">${m.name}</span><span class="zeile">${m.zeile}</span>
      <span class="zahlen"><span><small>Je Team</small><b>${TEAMGROESSE[m.id]}</b></span><span><small>Teams</small><b>${PLAETZE / TEAMGROESSE[m.id]}</b></span></span>
    </button>`).join('')}</div>
    <div class="sm-gruppe rd-feld">${lobby
      ? `<span>Du kommst mit deiner <b>Gruppe${a.gruppeLobby ? ` (${a.gruppeLobby})` : ''}</b> aus der Lobby: ihr landet im selben Team. Wählt alle dieselbe Größe – sonst seid ihr in verschiedenen Runden.</span>`
      : a.link ? `<span>Mit Freunden: Link teilen – wer ihn öffnet und <b>dieselbe Größe</b> wählt, kommt in dein Team. Mehr Freunde als Plätze bilden ein eigenes Team.</span><button class="rd-knopf klein" data-link>Link kopieren</button>`
      : '<span>Freie Plätze füllen Bots.</span>'}</div>
    <p class="sm-ziel">Überlebe beide Nächte und entkomme mit deiner Beute. Nur gerettete Beute zählt.</p>
    <div class="sm-fuss"><button class="rd-knopf" data-regeln>Regelwerk</button><button class="rd-knopf haupt" data-los>Los</button></div>
    <div class="sm-hinweis">1 bis 4 oder klicken · Enter startet</div>
  </div>`;
}

/** Startmenü: Teamgröße wählen. Löst mit der Wahl auf (und merkt sie sich). */
export function startmenue(a: StartArgs): Promise<Modus> {
  cssEinmal();
  return new Promise((fertig) => {
    let wahl: Modus = a.vorwahl;
    const g = document.createElement('div'); g.className = 'sm-grund'; g.id = 'startmenue';
    const lobby = a.gruppeLobby !== null;
    g.innerHTML = startInhalt(a);
    document.body.appendChild(g);
    const losKnopf = g.querySelector<HTMLElement>('[data-los]')!;
    const markieren = () => {
      for (const k of g.querySelectorAll<HTMLElement>('[data-modus]')) k.toggleAttribute('data-an', k.dataset.modus === wahl);
      losKnopf.textContent = `Los – ${MODI.find((m) => m.id === wahl)!.name}`;
    };
    let frist = lobby ? 15 : -1, uhr = 0, regelnZu: (() => void) | null = null;
    const fristEl = g.querySelector<HTMLElement>('.sm-frist');
    const los = () => {
      if (uhr) clearInterval(uhr);
      regelnZu?.();
      removeEventListener('keydown', taste);
      try { localStorage.setItem('raid-modus', wahl); } catch { /* ohne Speicher */ }
      g.classList.add('weg'); setTimeout(() => g.remove(), 400);
      fertig(wahl);
    };
    for (const k of g.querySelectorAll<HTMLElement>('[data-modus]')) {
      k.onclick = () => { const neu = k.dataset.modus as Modus; if (neu === wahl && frist < 0) { los(); return; } wahl = neu; frist = -1; if (fristEl) fristEl.style.display = 'none'; markieren(); };
      k.ondblclick = () => { wahl = k.dataset.modus as Modus; los(); };
    }
    losKnopf.onclick = los;
    g.querySelector<HTMLElement>('[data-regeln]')!.onclick = () => { regelnZu = regelwerkOeffnen(a); };
    const linkKnopf = g.querySelector<HTMLElement>('[data-link]');
    if (linkKnopf && a.link) linkKnopf.onclick = () => {
      const fertigText = () => { linkKnopf.textContent = 'Kopiert'; setTimeout(() => { linkKnopf.textContent = 'Link kopieren'; }, 1800); };
      navigator.clipboard?.writeText(a.link!).then(fertigText, () => prompt('Link für Freunde:', a.link!));
    };
    const taste = (e: KeyboardEvent) => {
      if (document.querySelector('.rw-grund')) return;
      const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
      if (n >= 0) { wahl = MODI[n].id; frist = -1; if (fristEl) fristEl.style.display = 'none'; markieren(); }
      if (e.code === 'Enter' || e.code === 'NumpadEnter') los();
    };
    addEventListener('keydown', taste);
    if (fristEl) {
      const zeig = () => { fristEl.textContent = String(frist); fristEl.title = `Startet in ${frist} s mit ${MODI.find((m) => m.id === wahl)!.name}`; };
      zeig();
      uhr = window.setInterval(() => { if (frist < 0) { clearInterval(uhr); return; } if (document.querySelector('.rw-grund')) return; frist--; if (frist <= 0) los(); else zeig(); }, 1000);
    }
    markieren();
  });
}
