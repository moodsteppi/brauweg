// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/menue.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Esc-Menü (Robin 12.12.: „mit Esc im Spiel müsste man ein Menü öffnen mit Einstellung, Pause, Leaven“).
// Online läuft die Runde weiter – das Menü hält nur die eigene Figur an. Einstellungen bleiben in localStorage.
// 21.12.: neues Gewand wie Startwahl und Lagermenü (Robin 20.12.: „guck dir die Auswahl-Menüs von BroLegends an … Bilder, Regeln …
// das ist aktuell noch schwach“): Goldrahmen, Titel, links Runde + Team als Bildkarte, rechts Einstellungen in Reitern.
import { klangLautstaerke } from './klang.ts';
import { MODI, modusBild } from './startmenue.ts';

export interface MenueArgs {
  flaeche: HTMLElement;
  /** Eingaben ruhig stellen, solange das Menü offen ist */
  ruhig: (an: boolean) => void;
  empfindlichkeit: (faktor: number) => void;
  ao: (an: boolean) => void;
  /** 20.12.: Getter – die Verdeckung kann sich selbst abschalten (unter 40 FPS) */
  aoAn: () => boolean;
  online: boolean;
  verlassen: () => void;
  /** Ladebildschirm noch da? Dann kein Menü */
  laedt: () => boolean;
  /** Teamgröße dieser Runde – nur zur Anzeige. Robin 21.12.: keine Auswahl im Esc-Menü, die Größe sieht man an den Kollegen. */
  modus: string;
  /** 20.12. abends: Regelwerk (startmenue.ts) */
  regeln?: () => void;
  /** 21.12.: eigenes Team (Name, lebt, ich) – für die Teamkarte */
  team?: () => { name: string; lebt: boolean; raus?: boolean; ich: boolean; bot: boolean }[];
  /** 21.12.: kurze Lage der Runde (Phase, Zeit, Übrige) */
  lage?: () => string;
}

const zahl = (k: string, d: number) => { const v = Number(localStorage.getItem(k)); return Number.isFinite(v) && localStorage.getItem(k) !== null ? v : d; };
const maske = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const TEAMFARBEN = ['#6cb8ff', '#ffb02e', '#5ccf4a', '#ff6a8a'];

const CSS = `
#menue { position: fixed; inset: 0; z-index: 40; display: none; align-items: center; justify-content: center; padding: 16px; box-sizing: border-box;
  background: radial-gradient(120% 90% at 50% 0%, #2a1f3acc 0%, #120e1ad9 60%, #07060be6 100%); backdrop-filter: blur(4px); color: #f1ece2; font-family: system-ui, sans-serif; overflow: auto; }
#menue.offen { display: flex; }
#menue .em-tafel { position: relative; width: min(860px, 100%); border-radius: 18px; padding: 20px 22px 16px; box-sizing: border-box;
  background: linear-gradient(180deg, #1d1828f4, #120f19f4); border: 1px solid #d9a85a66; box-shadow: 0 0 0 1px #00000088, 0 18px 60px #000c, inset 0 1px 0 #ffe3a933; }
#menue .em-tafel::after { content: ''; position: absolute; inset: 6px; border-radius: 13px; border: 1px solid #d9a85a22; pointer-events: none; }
#menue .em-kopf { display: flex; align-items: flex-end; justify-content: space-between; gap: 14px; margin-bottom: 14px; }
#menue h1 { margin: 0; font-size: 34px; line-height: 1; letter-spacing: .06em; font-weight: 900; text-shadow: 0 3px 14px #000;
  background: linear-gradient(180deg, #fff3d0, #e0b060 60%, #b07a30); -webkit-background-clip: text; background-clip: text; color: transparent; }
#menue h1 span { background: linear-gradient(180deg, #ff9a8a, #e04848 60%, #9a2020); -webkit-background-clip: text; background-clip: text; }
#menue .em-kopf p { margin: 6px 0 0; opacity: .72; font-size: 13px; }
#menue .em-pause { font: 800 12px system-ui; letter-spacing: .14em; text-transform: uppercase; color: #ffe3a9; padding: 6px 12px; border-radius: 99px;
  border: 1px solid #e0b06088; background: #e0b0601a; white-space: nowrap; }
#menue .em-inhalt { display: grid; grid-template-columns: 300px 1fr; gap: 16px; }
#menue .em-karte { border-radius: 14px; overflow: hidden; background: #ffffff08; border: 1px solid #ffffff18; }
#menue .em-karte .bild { display: block; aspect-ratio: 16 / 8.5; }
#menue .em-karte .bild svg { width: 100%; height: 100%; display: block; }
#menue .em-karte .text { padding: 10px 12px 12px; }
#menue .em-karte .name { font-size: 20px; font-weight: 850; letter-spacing: .03em; display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
#menue .em-karte .name small { font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #ffe3a9; opacity: .85; }
#menue .em-karte .zeile { font-size: 12.5px; opacity: .72; margin-top: 2px; }
#menue .em-lage { margin-top: 8px; font-size: 12px; color: #ffe3a9; min-height: 15px; }
#menue .em-team { display: flex; flex-direction: column; gap: 4px; margin-top: 8px; }
#menue .em-team div { display: flex; align-items: center; gap: 8px; font-size: 13px; padding: 4px 8px; border-radius: 8px; background: #ffffff08; }
#menue .em-team i { width: 10px; height: 10px; border-radius: 50%; flex: none; box-shadow: 0 0 6px currentColor; background: currentColor; }
#menue .em-team .tot { opacity: .45; text-decoration: line-through; }
#menue .em-team .raus em { color: #6fd36f; opacity: 1; }
#menue .em-team em { margin-left: auto; font-style: normal; font-size: 10.5px; opacity: .6; text-transform: uppercase; letter-spacing: .06em; }
#menue .em-knoepfe { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
#menue .em-knopf { border: 0; border-radius: 11px; padding: 12px 16px; font: 800 15px system-ui; color: #fff; cursor: pointer; background: #ffffff18; letter-spacing: .02em; text-align: center; }
#menue .em-knopf:hover { background: #ffffff28; }
#menue .em-knopf.haupt { background: linear-gradient(180deg, #e05a3a, #b0301e); box-shadow: 0 4px 18px #e0503a55, inset 0 1px 0 #ffffff44; font-size: 17px; padding: 14px 16px; }
#menue .em-knopf.haupt:hover { background: linear-gradient(180deg, #f06a48, #c03a26); }
#menue .em-knopf.weg { background: #ffffff0c; color: #ff9a8a; border: 1px solid #e0484855; }
#menue .em-knopf.weg:hover { background: #e048481f; }
#menue .em-rechts { min-width: 0; display: flex; flex-direction: column; }
#menue .em-reiter { display: flex; gap: 4px; border-bottom: 1px solid #ffffff14; margin-bottom: 12px; }
#menue .em-reiter button { border: 0; background: none; color: #f1ece2; opacity: .6; font: 750 13px system-ui; letter-spacing: .03em; padding: 8px 12px 9px; cursor: pointer;
  border-bottom: 2px solid transparent; margin-bottom: -1px; }
#menue .em-reiter button:hover { opacity: .9; }
#menue .em-reiter button.an { opacity: 1; color: #ffe3a9; border-bottom-color: #e0b060; }
#menue .em-seite { display: none; flex-direction: column; gap: 10px; }
#menue .em-seite.an { display: flex; }
#menue .em-zeile { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 4px 12px; padding: 10px 12px; border-radius: 11px; background: #ffffff08; border: 1px solid #ffffff12; }
#menue .em-zeile b { font-size: 14px; }
#menue .em-zeile small { grid-column: 1 / -1; font-size: 11.5px; opacity: .6; }
#menue .em-zeile output { font: 800 14px system-ui; color: #ffe3a9; min-width: 44px; text-align: right; }
#menue .em-zeile input[type=range] { grid-column: 1 / -1; width: 100%; accent-color: #e0b060; margin: 2px 0 0; }
#menue .em-schalter { position: relative; width: 46px; height: 26px; border-radius: 99px; background: #ffffff22; border: 0; cursor: pointer; transition: background .15s; }
#menue .em-schalter::after { content: ''; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%; background: #f1ece2; transition: transform .15s; }
#menue .em-schalter[aria-checked="true"] { background: linear-gradient(180deg, #e0b060, #b07a30); }
#menue .em-schalter[aria-checked="true"]::after { transform: translateX(20px); }
#menue .em-tasten { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px 14px; }
#menue .em-tasten div { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 13px; padding: 5px 0; border-bottom: 1px solid #ffffff0c; }
#menue kbd { font: 700 11.5px system-ui; padding: 2px 7px; border-radius: 6px; background: #ffffff14; border: 1px solid #ffffff30; border-bottom-width: 2px; color: #fff; white-space: nowrap; }
#menue .em-fuss { margin-top: 12px; font-size: 11.5px; opacity: .55; text-align: center; }
#menueknopf { position: fixed; top: 8px; left: calc(50% + 86px); width: 34px; height: 34px; border-radius: 9px; background: #0007; color: #fff; display: none; align-items: center; justify-content: center; font-size: 18px; z-index: 30; }
body.touch #menueknopf { display: flex; }
@media (max-width: 760px), (max-height: 520px) {
  #menue { align-items: flex-start; padding: 6px; }
  #menue .em-tafel { padding: 10px 12px 10px; }
  #menue h1 { font-size: 22px; } #menue .em-kopf { margin-bottom: 8px; } #menue .em-kopf p { display: none; }
  #menue .em-inhalt { grid-template-columns: 220px 1fr; gap: 10px; }
  #menue .em-karte .bild { aspect-ratio: 16 / 6; } #menue .em-karte .zeile { display: none; }
  #menue .em-karte .name { font-size: 16px; } #menue .em-team div { padding: 2px 6px; font-size: 12px; }
  #menue .em-knoepfe { gap: 6px; margin-top: 8px; } #menue .em-knopf { padding: 8px 10px; font-size: 13px; } #menue .em-knopf.haupt { padding: 10px; font-size: 15px; }
  #menue .em-zeile { padding: 6px 10px; } #menue .em-zeile small { display: none; }
  #menue .em-reiter { margin-bottom: 8px; } #menue .em-reiter button { padding: 6px 9px 7px; }
  #menue .em-fuss { display: none; }
}
@media (max-width: 560px) { #menue .em-inhalt { grid-template-columns: 1fr; } }`;

const TASTEN_PC: [string, string][] = [
  ['Laufen', 'W A S D'], ['Rennen', 'Shift'], ['Springen', 'Leertaste'], ['Zielen', 'Rechtsklick'], ['Schießen / Schlagen', 'Linksklick'],
  ['Aufheben / Öffnen', 'E'], ['Waffe wechseln', 'Q · Mausrad'], ['Nachladen', 'R'], ['Heilen', 'H'], ['Granate', 'F'],
  ['Versteck / Einlagern', 'X'], ['Lager holen', 'G'], ['Lagermenü', 'Tab · I'], ['Karte', 'M'], ['Menü', 'Esc'],
];
// 21.12.: Namen wie die echten Knöpfe in index.html (Feuer zielt am Handy mit, eine Karte zum Antippen gibt es nicht)
const TASTEN_HANDY: [string, string][] = [
  ['Laufen', 'linker Daumen'], ['Umsehen', 'rechts wischen'], ['Zielen + Schießen', 'Feuer'], ['Springen', 'Hops'],
  ['Aufheben / Öffnen', 'Nutzen'], ['Waffe wechseln', 'Waffe · Platz antippen'], ['Nachladen', 'Laden'], ['Heilen', 'Heilen'],
  ['Granate', 'Granate'], ['Lagermenü', 'Taschenzeile'], ['Versteck / Einlagern', 'Versteck'], ['Lager holen', 'Lager'], ['Menü', '☰'],
];

export function menueBauen(a: MenueArgs) {
  const css = document.createElement('style');
  css.textContent = CSS;
  document.head.appendChild(css);
  const touch = () => document.body.classList.contains('touch');
  const modus = MODI.find((x) => x.id === a.modus) ?? MODI[3];
  const nModus = MODI.indexOf(modus) + 1;

  const m = document.createElement('div');
  m.id = 'menue';
  m.innerHTML = `<div class="em-tafel" role="dialog" aria-label="Menü">
    <div class="em-kopf"><div><h1>GÖTTINGEN <span>RAID</span></h1><p>${a.online ? 'Die Runde läuft weiter – deine Figur bleibt stehen.' : 'Die Runde läuft weiter.'}</p></div><div class="em-pause">Pause</div></div>
    <div class="em-inhalt">
      <div>
        <div class="em-karte">
          <span class="bild">${modusBild(nModus, 'em')}</span>
          <div class="text">
            <div class="name">${modus.name}<small>${a.online ? 'Online' : 'Gegen Bots'}</small></div>
            <div class="zeile">${modus.zeile}</div>
            <div class="em-lage" data-m="lage"></div>
            <div class="em-team" data-m="team"></div>
          </div>
        </div>
        <div class="em-knoepfe">
          <button class="em-knopf haupt" data-m="weiter">Weiterspielen</button>
          <button class="em-knopf" data-m="regeln">Regelwerk</button>
          <button class="em-knopf weg" data-m="raus">${a.online ? 'Runde verlassen' : 'Neu starten'}</button>
        </div>
      </div>
      <div class="em-rechts">
        <div class="em-reiter" role="tablist">
          <button class="an" data-s="ton" role="tab">Ton &amp; Maus</button><button data-s="grafik" role="tab">Grafik</button><button data-s="tasten" role="tab">Steuerung</button>
        </div>
        <div class="em-seite an" data-seite="ton">
          <label class="em-zeile"><b>Lautstärke</b><output data-o="laut"></output><input type="range" min="0" max="100" step="5" data-m="laut"><small>Schüsse, Zombies, Musik der Lobby</small></label>
          <label class="em-zeile"><b>Maus-Empfindlichkeit</b><output data-o="maus"></output><input type="range" min="30" max="300" step="10" data-m="maus"><small>Wie schnell sich der Blick dreht (am Handy das Wischen)</small></label>
        </div>
        <div class="em-seite" data-seite="grafik">
          <div class="em-zeile"><b>Umgebungsverdeckung</b><button class="em-schalter" role="switch" data-m="ao" aria-label="Umgebungsverdeckung"></button>
            <small>Dunkelt Ecken, Mauerfüße und Kontaktstellen ab – schöner, kostet aber Grafikleistung. Fällt die Bildrate unter 40, geht sie von selbst aus.</small></div>
        </div>
        <div class="em-seite" data-seite="tasten"><div class="em-tasten" data-m="tastenliste"></div></div>
        <div class="em-fuss">Esc oder Klick daneben: weiterspielen</div>
      </div>
    </div>
  </div>`;
  document.body.appendChild(m);
  const knopf = document.createElement('div');
  knopf.id = 'menueknopf'; knopf.textContent = '☰';
  document.body.appendChild(knopf);

  const q = <T extends HTMLElement>(n: string) => m.querySelector(`[data-m="${n}"]`) as T;
  const laut = q<HTMLInputElement>('laut'), maus = q<HTMLInputElement>('maus'), ao = q<HTMLButtonElement>('ao');
  const out = (n: string) => m.querySelector(`[data-o="${n}"]`) as HTMLOutputElement;
  const zeigeWerte = () => { out('laut').textContent = `${laut.value} %`; out('maus').textContent = `${(+maus.value / 100).toFixed(1)}×`; };
  const aoZeigen = (an: boolean) => ao.setAttribute('aria-checked', String(an));
  laut.value = String(Math.round(zahl('raid-laut', 1) * 100));
  maus.value = String(Math.round(zahl('raid-maus', 1) * 100));
  zeigeWerte(); aoZeigen(a.aoAn());
  klangLautstaerke(zahl('raid-laut', 1));
  a.empfindlichkeit(zahl('raid-maus', 1));
  laut.oninput = () => { const v = +laut.value / 100; localStorage.setItem('raid-laut', String(v)); klangLautstaerke(v); zeigeWerte(); };
  maus.oninput = () => { const v = +maus.value / 100; localStorage.setItem('raid-maus', String(v)); a.empfindlichkeit(v); zeigeWerte(); };
  ao.onclick = () => {
    const an = ao.getAttribute('aria-checked') !== 'true';
    if (an) localStorage.removeItem('raid-ohneao'); else localStorage.setItem('raid-ohneao', '1');
    a.ao(an); aoZeigen(an);
  };
  const reiter = (s: string) => {
    for (const b of m.querySelectorAll<HTMLButtonElement>('[data-s]')) b.classList.toggle('an', b.dataset.s === s);
    for (const d of m.querySelectorAll<HTMLElement>('[data-seite]')) d.classList.toggle('an', d.dataset.seite === s);
  };
  for (const b of m.querySelectorAll<HTMLButtonElement>('[data-s]')) b.onclick = () => reiter(b.dataset.s!);

  const fuellen = () => {
    const liste = touch() ? TASTEN_HANDY : TASTEN_PC;
    q('tastenliste').innerHTML = liste.map(([was, t]) => `<div><span>${was}</span><kbd>${maske(t)}</kbd></div>`).join('');
    const team = a.team?.() ?? [];
    q('team').innerHTML = team.length > 1 || a.online ? team.map((t, i) =>
      `<div class="${t.raus ? 'raus' : t.lebt ? '' : 'tot'}" style="color:${TEAMFARBEN[i % 4]}"><i></i><span style="color:#f1ece2">${maske(t.name)}</span>${t.raus ? '<em>gerettet</em>' : t.ich ? '<em>du</em>' : t.bot ? '<em>Bot</em>' : ''}</div>`).join('') : '';
    q('lage').textContent = a.lage?.() ?? '';
    (m.querySelector('[data-s="grafik"]') as HTMLElement).style.display = touch() ? 'none' : ''; // Umgebungsverdeckung gibt es am Handy nicht
  };

  let offen = false, eigenesSchliessen = false;
  function oeffnen() {
    if (offen || a.laedt() || document.body.classList.contains('runde-vorbei')) return;
    offen = true; m.classList.add('offen'); a.ruhig(true); aoZeigen(a.aoAn()); fuellen();
    if (document.pointerLockElement) document.exitPointerLock();
  }
  function schliessen() {
    if (!offen) return;
    offen = false; m.classList.remove('offen'); a.ruhig(false);
    if (!touch()) { eigenesSchliessen = true; a.flaeche.requestPointerLock?.(); setTimeout(() => { eigenesSchliessen = false; }, 300); }
  }
  q('weiter').onclick = schliessen;
  q('regeln').onclick = () => a.regeln?.();
  q('raus').onclick = () => a.verlassen();
  m.addEventListener('mousedown', (e) => { if (e.target === m) schliessen(); });
  knopf.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); oeffnen(); }, { passive: false });
  knopf.addEventListener('click', oeffnen);
  // Esc in der Mausfang-Ansicht beendet zuerst den Mausfang (der Browser schluckt die Taste) → dann Menü auf
  let warGefangen = false;
  document.addEventListener('pointerlockchange', () => {
    const jetzt = document.pointerLockElement === a.flaeche;
    // 20.12. abends: das Lagermenü gibt die Maus selbst frei – dann kein Esc-Menü
    if (warGefangen && !jetzt && !eigenesSchliessen && !document.body.classList.contains('lagermenue-offen')) oeffnen();
    warGefangen = jetzt;
  });
  addEventListener('keydown', (e) => {
    if (e.code !== 'Escape' || document.querySelector('.rw-grund')) return;
    if (offen) schliessen(); else oeffnen();
  });
}
