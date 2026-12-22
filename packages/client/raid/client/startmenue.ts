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

/** Kartenbild einer Teamgröße: n Pinguine vor den Türmen von St. Johannis, Abendhimmel */
export function modusBild(n: number, id = ''): string {
  const gr = n === 1 ? 1.25 : n === 2 ? 1.1 : n === 3 ? 0.98 : 0.88;
  const abst = 46 * gr, x0 = 120 - ((n - 1) * abst) / 2;
  const fig = Array.from({ length: n }, (_, i) => pinguin(x0 + i * abst, 70 - Math.abs(i - (n - 1) / 2) * 6 * gr + (n === 1 ? -4 : 0), gr, TEAMFARBEN[i], (i - (n - 1) / 2) * 0.8)).join('');
  return `<svg viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="h${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2140"/><stop offset=".62" stop-color="#5a2e3e"/><stop offset="1" stop-color="#c0583a"/></linearGradient>
    <radialGradient id="g${id}" cx=".5" cy="1" r=".7"><stop offset="0" stop-color="#ff8a4a" stop-opacity=".55"/><stop offset="1" stop-color="#ff8a4a" stop-opacity="0"/></radialGradient></defs>
    <rect width="240" height="150" fill="url(#h${id})"/><rect width="240" height="150" fill="url(#g${id})"/>
    <g fill="#120f1c" opacity=".92">
      <path d="M0 112 L0 96 L8 96 L8 58 L13 38 L18 58 L18 96 L24 96 L24 60 L29 42 L34 60 L34 98 L42 98 L58 98 L58 88 L70 88 L70 100 L140 100 L140 86 L152 78 L164 86 L164 96 L182 96 L182 82 L192 82 L192 94 L212 94 L212 80 L224 72 L236 80 L240 80 L240 112 Z"/>
      <rect x="11" y="50" width="4" height="5" fill="#ffcf6a" opacity=".8"/><rect x="27" y="54" width="4" height="5" fill="#ffcf6a" opacity=".8"/>
    </g>
    <path d="M0 112 Q120 98 240 112 L240 150 L0 150 Z" fill="#2a2a34"/>
    <path d="M0 122 Q120 110 240 122" stroke="#ffffff14" stroke-width="2" fill="none"/>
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

const CSS = `
.sm-grund { position: fixed; inset: 0; z-index: 60; display: flex; align-items: center; justify-content: center; padding: 18px; box-sizing: border-box;
  background: radial-gradient(120% 90% at 50% 0%, #2a1f3a 0%, #120e1a 55%, #07060b 100%); color: #f1ece2; font-family: system-ui, sans-serif; overflow: auto; transition: opacity .35s; }
.sm-grund.weg { opacity: 0; pointer-events: none; }
.sm-grund::before { content: ''; position: absolute; inset: 0; pointer-events: none; opacity: .5;
  background-image: radial-gradient(1px 1px at 12% 18%, #fff8, transparent), radial-gradient(1px 1px at 72% 12%, #fff6, transparent), radial-gradient(1.5px 1.5px at 38% 8%, #fff7, transparent),
  radial-gradient(1px 1px at 88% 30%, #fff5, transparent), radial-gradient(1px 1px at 22% 40%, #fff4, transparent), radial-gradient(1px 1px at 58% 26%, #fff5, transparent); }
.sm-tafel { position: relative; width: min(980px, 100%); border-radius: 18px; padding: 22px 24px 18px; box-sizing: border-box;
  background: linear-gradient(180deg, #1d1828f2, #120f19f2); border: 1px solid #d9a85a66; box-shadow: 0 0 0 1px #00000088, 0 18px 60px #000c, inset 0 1px 0 #ffe3a933; }
.sm-tafel::after { content: ''; position: absolute; inset: 6px; border-radius: 13px; border: 1px solid #d9a85a22; pointer-events: none; }
.sm-kopf { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 16px; }
.sm-kopf h1 { margin: 0; font-size: 40px; line-height: 1; letter-spacing: .06em; font-weight: 900; text-shadow: 0 3px 14px #000;
  background: linear-gradient(180deg, #fff3d0, #e0b060 60%, #b07a30); -webkit-background-clip: text; background-clip: text; color: transparent; }
.sm-kopf h1 span { background: linear-gradient(180deg, #ff9a8a, #e04848 60%, #9a2020); -webkit-background-clip: text; background-clip: text; }
.sm-kopf p { margin: 6px 0 0; opacity: .72; font-size: 14px; }
.sm-frist { min-width: 46px; height: 46px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font: 800 20px system-ui;
  border: 2px solid #e0b060; color: #ffe3a9; box-shadow: 0 0 18px #e0b06055; }
.sm-karten { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
.sm-karte { position: relative; display: flex; flex-direction: column; text-align: left; padding: 0; border-radius: 14px; overflow: hidden; cursor: pointer;
  background: #1a1622; border: 1px solid #ffffff1f; color: inherit; font: inherit; transition: transform .15s, border-color .15s, box-shadow .15s; }
.sm-karte:hover { transform: translateY(-3px); border-color: #e0b06099; }
.sm-karte[data-an] { border-color: #ffd27a; box-shadow: 0 0 0 2px #ffd27a, 0 0 26px #ffb02e66; transform: translateY(-3px); }
.sm-karte .bild { display: block; aspect-ratio: 16 / 10; }
.sm-karte .bild svg { width: 100%; height: 100%; display: block; }
.sm-karte .band { position: absolute; top: 8px; left: 8px; display: flex; gap: 6px; align-items: center; }
.sm-karte kbd { font: 700 11px system-ui; padding: 2px 6px; border-radius: 5px; background: #000a; border: 1px solid #ffffff33; color: #fff; }
.sm-karte .name { padding: 10px 12px 0; font-size: 21px; font-weight: 850; letter-spacing: .03em; }
.sm-karte .zeile { padding: 3px 12px 0; font-size: 12.5px; opacity: .75; min-height: 34px; }
.sm-karte .zahlen { display: flex; gap: 0; margin: 10px 12px 12px; border-radius: 9px; overflow: hidden; border: 1px solid #ffffff14; }
.sm-karte .zahlen span { flex: 1; display: flex; flex-direction: column; align-items: center; padding: 6px 2px; background: #ffffff08; }
.sm-karte .zahlen span + span { border-left: 1px solid #ffffff12; }
.sm-karte .zahlen small { font-size: 10px; opacity: .6; text-transform: uppercase; letter-spacing: .06em; }
.sm-karte .zahlen b { font-size: 16px; color: #ffe3a9; }
.sm-gruppe { margin-top: 14px; padding: 10px 14px; border-radius: 11px; background: #ffffff08; border: 1px solid #ffffff14; font-size: 13px; line-height: 1.5; display: flex; gap: 12px; align-items: center; justify-content: space-between; flex-wrap: wrap; }
.sm-gruppe b { color: #ffe3a9; }
.sm-fuss { display: flex; gap: 10px; margin-top: 16px; align-items: center; }
.sm-knopf { border: 0; border-radius: 11px; padding: 13px 22px; font: 800 16px system-ui; color: #fff; cursor: pointer; background: #ffffff18; letter-spacing: .02em; }
.sm-knopf:hover { background: #ffffff28; }
.sm-knopf.haupt { flex: 1; background: linear-gradient(180deg, #e05a3a, #b0301e); box-shadow: 0 4px 18px #e0503a55, inset 0 1px 0 #ffffff44; font-size: 18px; }
.sm-knopf.haupt:hover { background: linear-gradient(180deg, #f06a48, #c03a26); }
.sm-knopf.klein { padding: 8px 14px; font-size: 13px; }
.sm-hinweis { font-size: 12px; opacity: .6; margin-top: 10px; text-align: center; }
@media (max-width: 760px) {
  .sm-grund { align-items: flex-start; padding: 10px; }
  .sm-tafel { padding: 14px 14px 12px; }
  .sm-kopf h1 { font-size: 28px; }
  .sm-karten { grid-template-columns: repeat(2, 1fr); gap: 8px; }
  .sm-karte .name { font-size: 17px; padding-top: 7px; }
  .sm-karte .zeile { display: none; }
  .sm-karte .zahlen { margin: 7px 8px 8px; }
  .sm-karte .zahlen b { font-size: 14px; }
  .sm-karte kbd { display: none; }
}
@media (max-height: 520px) and (min-width: 600px) {
  .sm-grund { align-items: flex-start; padding: 6px; }
  .sm-tafel { padding: 10px 14px 8px; }
  .sm-karte .bild { aspect-ratio: 16 / 6.5; }
  .sm-karte .zeile, .sm-kopf p, .sm-hinweis, .sm-karte kbd { display: none; }
  .sm-karte .name { font-size: 16px; padding-top: 5px; }
  .sm-karte .zahlen { margin: 5px 8px 7px; } .sm-karte .zahlen span { padding: 3px 2px; } .sm-karte .zahlen b { font-size: 13px; }
  .sm-kopf h1 { font-size: 22px; } .sm-kopf { margin-bottom: 8px; }
  .sm-gruppe { margin-top: 8px; padding: 6px 10px; font-size: 11.5px; }
  .sm-fuss { margin-top: 8px; } .sm-knopf { padding: 9px 16px; } .sm-knopf.haupt { font-size: 16px; }
}
/* Regelwerk */
.rw-grund { position: fixed; inset: 0; z-index: 70; display: flex; align-items: center; justify-content: center; padding: 16px; box-sizing: border-box; background: #000b; backdrop-filter: blur(4px); color: #f1ece2; font-family: system-ui, sans-serif; }
.rw-tafel { width: min(900px, 100%); height: min(640px, 100%); display: flex; flex-direction: column; border-radius: 16px; overflow: hidden;
  background: linear-gradient(180deg, #1d1828, #120f19); border: 1px solid #d9a85a66; box-shadow: 0 18px 60px #000c; }
.rw-kopf { display: flex; align-items: center; justify-content: space-between; padding: 14px 18px 0; }
.rw-kopf h2 { margin: 0; font-size: 22px; letter-spacing: .05em; color: #ffe3a9; }
.rw-reiter { display: flex; gap: 4px; padding: 12px 14px 0; overflow-x: auto; border-bottom: 1px solid #ffffff14; flex-shrink: 0; }
.rw-reiter button { border: 0; background: transparent; color: #f1ece2aa; font: 700 13px system-ui; padding: 9px 12px; border-radius: 9px 9px 0 0; cursor: pointer; white-space: nowrap; }
.rw-reiter button[data-an] { background: #ffffff12; color: #ffe3a9; box-shadow: inset 0 -2px 0 #ffd27a; }
.rw-inhalt { flex: 1; overflow: auto; padding: 16px 18px 20px; font-size: 14px; line-height: 1.55; }
.rw-inhalt h3 { margin: 16px 0 6px; font-size: 15px; color: #ffe3a9; } .rw-inhalt h3:first-child { margin-top: 0; }
.rw-inhalt p { margin: 4px 0 8px; opacity: .88; }
.rw-gitter { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px; }
.rw-ding { display: flex; gap: 10px; padding: 10px; border-radius: 11px; background: #ffffff08; border: 1px solid #ffffff14; }
.rw-ding .b { width: 48px; height: 48px; flex-shrink: 0; border-radius: 9px; background: radial-gradient(circle at 50% 40%, #ffffff1c, #0000); display: flex; align-items: center; justify-content: center; color: #ffe3a9; }
.rw-ding .b img { width: 100%; height: 100%; object-fit: contain; } .rw-ding .b svg { width: 26px; height: 26px; }
.rw-ding b { display: block; font-size: 14px; } .rw-ding small { display: block; font-size: 12px; opacity: .7; line-height: 1.4; }
.rw-tab { width: 100%; border-collapse: collapse; font-size: 13px; }
.rw-tab th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: .05em; opacity: .6; padding: 6px 8px; border-bottom: 1px solid #ffffff1f; }
.rw-tab td { padding: 7px 8px; border-bottom: 1px solid #ffffff0c; }
.rw-stufe { display: inline-block; width: 12px; height: 12px; border-radius: 3px; margin-right: 8px; vertical-align: -1px; box-shadow: 0 0 8px currentColor; }
.rw-ablauf { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin: 8px 0 12px; }
.rw-ablauf div { padding: 8px; border-radius: 9px; background: #ffffff0a; text-align: center; font-size: 12px; }
.rw-ablauf div b { display: block; font-size: 13px; } .rw-ablauf div.nacht { background: #3a4a8a33; }
.rw-fuss { padding: 10px 18px; border-top: 1px solid #ffffff14; display: flex; justify-content: flex-end; }
@media (max-width: 620px) { .rw-ablauf { grid-template-columns: repeat(2, 1fr); } }
`;
let cssDa = false;
function cssEinmal() { if (cssDa) return; cssDa = true; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }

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
  g.innerHTML = `<div class="rw-tafel"><div class="rw-kopf"><h2>Regelwerk</h2><button class="sm-knopf klein" data-zu>Schließen</button></div>
    <div class="rw-reiter">${REITER.map(([id, n]) => `<button data-r="${id}">${n}</button>`).join('')}</div><div class="rw-inhalt"></div>
    <div class="rw-fuss"><button class="sm-knopf klein" data-zu>Schließen</button></div></div>`;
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

/** Startmenü: Teamgröße wählen. Löst mit der Wahl auf (und merkt sie sich). */
export function startmenue(a: StartArgs): Promise<Modus> {
  cssEinmal();
  return new Promise((fertig) => {
    let wahl: Modus = a.vorwahl;
    const g = document.createElement('div'); g.className = 'sm-grund'; g.id = 'startmenue';
    const lobby = a.gruppeLobby !== null;
    g.innerHTML = `<div class="sm-tafel" role="dialog" aria-label="Teamgröße wählen">
      <header class="sm-kopf"><div><h1>GÖTTINGEN <span>RAID</span></h1><p>Wähle deine Teamgröße. Die Stadt lädt im Hintergrund.</p></div>${lobby ? '<span class="sm-frist" aria-live="polite"></span>' : ''}</header>
      <div class="sm-karten">${MODI.map((m, i) => `<button type="button" class="sm-karte" data-modus="${m.id}" aria-label="${m.name}: ${TEAMGROESSE[m.id]} je Team, ${PLAETZE / TEAMGROESSE[m.id]} Teams">
        <span class="bild">${modusBild(TEAMGROESSE[m.id], m.id)}</span><span class="band"><kbd>${i + 1}</kbd></span>
        <span class="name">${m.name}</span><span class="zeile">${m.zeile}</span>
        <span class="zahlen"><span><small>Je Team</small><b>${TEAMGROESSE[m.id]}</b></span><span><small>Teams</small><b>${PLAETZE / TEAMGROESSE[m.id]}</b></span><span><small>Plätze</small><b>${PLAETZE}</b></span></span>
      </button>`).join('')}</div>
      <div class="sm-gruppe">${lobby
        ? `<span>Du kommst mit deiner <b>Gruppe${a.gruppeLobby ? ` (${a.gruppeLobby})` : ''}</b> aus der Lobby: ihr landet im selben Team. Wählt alle dieselbe Größe – sonst seid ihr in verschiedenen Runden.</span>`
        : a.link ? `<span>Mit Freunden: Link teilen – wer ihn öffnet und <b>dieselbe Größe</b> wählt, kommt in dein Team. Mehr Freunde als Plätze bilden ein eigenes Team.</span><button class="sm-knopf klein" data-link>Link kopieren</button>`
        : '<span>Freie Plätze füllen Bots.</span>'}</div>
      <div class="sm-fuss"><button class="sm-knopf" data-regeln>Regelwerk</button><button class="sm-knopf haupt" data-los>Los</button></div>
      <div class="sm-hinweis">1 bis 4 oder klicken · Enter startet</div>
    </div>`;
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
