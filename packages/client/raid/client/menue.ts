// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/menue.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Esc-Menü (Robin 12.12.: „mit Esc im Spiel müsste man ein Menü öffnen mit Einstellung, Pause, Leaven“).
// Online läuft die Runde weiter – das Menü hält nur die eigene Figur an. Einstellungen bleiben in localStorage.
// 21.12.: neues Gewand wie Startwahl und Lagermenü (Robin 20.12.: „guck dir die Auswahl-Menüs von BroLegends an … Bilder, Regeln …
// das ist aktuell noch schwach“): Goldrahmen, Titel, links Runde + Team als Bildkarte, rechts Einstellungen in Reitern.
import { klangLautstaerke } from './klang.ts';
import { svg } from './anzeige.ts';
import { MODI, modusBild, gestaltEinmal } from './startmenue.ts';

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
  background: radial-gradient(120% 90% at 50% 0%, #2b302cc7 0%, #131614d9 60%, #080908e8 100%); backdrop-filter: blur(4px) saturate(.6); color: var(--rd-text); font-family: var(--rd-schrift); overflow: auto; }
#menue.offen { display: flex; }
#menue .em-tafel { width: min(860px, 100%); padding: 20px 22px 16px; }
#menue .em-kopf { display: flex; align-items: flex-end; justify-content: space-between; gap: 14px; margin-bottom: 14px; }
#menue .em-kopf p { margin: 8px 0 0; color: var(--rd-blass); font-size: 13px; }
#menue .em-pause { font: 800 12px var(--rd-schrift); letter-spacing: .16em; text-transform: uppercase; color: var(--rd-gelb-hell); padding: 6px 12px; border-radius: 4px;
  border: 1px solid #d8b45088; background: #d8b45014; white-space: nowrap; }
#menue .em-inhalt { display: grid; grid-template-columns: 300px 1fr; gap: 16px; }
#menue .em-karte { overflow: hidden; }
#menue .em-karte .bild { display: block; aspect-ratio: 16 / 8.5; }
#menue .em-karte .bild svg { width: 100%; height: 100%; display: block; }
#menue .em-karte .text { padding: 10px 12px 12px; }
#menue .em-karte .name { font-size: 18px; font-weight: 850; letter-spacing: .1em; text-transform: uppercase; display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
#menue .em-karte .name small { font-size: 11px; font-weight: 700; letter-spacing: .1em; color: var(--rd-gelb-hell); opacity: .85; }
#menue .em-karte .zeile { font-size: 13px; color: var(--rd-blass); margin-top: 3px; }
#menue .em-lage { margin-top: 8px; font-size: 12.5px; color: var(--rd-gelb-hell); min-height: 15px; }
#menue .em-team { display: flex; flex-direction: column; gap: 4px; margin-top: 8px; }
#menue .em-team div { display: flex; align-items: center; gap: 8px; font-size: 13px; padding: 4px 8px; border-radius: 5px; background: var(--rd-feld); }
#menue .em-team i { width: 9px; height: 9px; border-radius: 2px; flex: none; background: currentColor; }
#menue .em-team .tot { opacity: .45; text-decoration: line-through; }
#menue .em-team .raus em { color: var(--rd-gruen); opacity: 1; }
#menue .em-team em { margin-left: auto; font-style: normal; font-size: 10.5px; opacity: .6; text-transform: uppercase; letter-spacing: .08em; }
#menue .em-knoepfe { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
#menue .em-knopf { width: 100%; }
#menue .em-knopf.haupt { min-height: 50px; }
#menue .em-rechts { min-width: 0; display: flex; flex-direction: column; }
#menue .em-reiter { margin-bottom: 12px; }
#menue .em-seite { display: none; flex-direction: column; gap: 10px; }
#menue .em-seite.an { display: flex; }
#menue .em-zeile { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 2px 12px; padding: 8px 12px 6px; }
#menue .em-zeile b { font-size: 14px; }
#menue .em-zeile small { grid-column: 1 / -1; font-size: 12px; color: var(--rd-blass); }
#menue .em-zeile output { font: 800 14px var(--rd-schrift); color: var(--rd-gelb-hell); min-width: 44px; text-align: right; }
#menue .em-zeile input[type=range] { grid-column: 1 / -1; width: 100%; height: 44px; margin: 0; accent-color: var(--rd-gelb); cursor: pointer; }
#menue .em-schalter { position: relative; width: 56px; height: 44px; border: 0; background: none; cursor: pointer; padding: 0; }
#menue .em-schalter::before { content: ''; position: absolute; left: 4px; right: 4px; top: 9px; bottom: 9px; border-radius: 99px; background: #ffffff22; transition: background .15s; }
#menue .em-schalter::after { content: ''; position: absolute; top: 12px; left: 7px; width: 20px; height: 20px; border-radius: 50%; background: var(--rd-text); transition: transform .15s; }
#menue .em-schalter[aria-checked="true"]::before { background: linear-gradient(180deg, #ddba58, #b38f34); }
#menue .em-schalter[aria-checked="true"]::after { transform: translateX(22px); background: #17150e; }
#menue .em-schalter:focus-visible { outline: 2px solid var(--rd-gelb); outline-offset: 0; border-radius: 8px; }
#menue .em-tasten { display: grid; grid-template-columns: repeat(2, 1fr); gap: 0 16px; }
#menue .em-tasten div { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 13px; padding: 5px 0; border-bottom: 1px solid var(--rd-linie); }
#menue .em-fuss { margin-top: 12px; font-size: 12px; color: var(--rd-blass); text-align: center; }
/* Pausenknopf im Spiel (Handy): 44 px Fläche, gezeichnet bleibt er so groß wie vorher, Mitte wie vorher */
#menueknopf { position: fixed; top: 3px; left: calc(50% + 81px); width: 44px; height: 44px; display: none; align-items: center; justify-content: center; color: var(--rd-text); font-size: 18px; z-index: 30; }
#menueknopf::before { content: ''; position: absolute; inset: 5px; border-radius: 7px; background: #0008; border: 1px solid #d8b45055; z-index: -1; }
body.touch #menueknopf { display: flex; }
@media (max-width: 760px), (max-height: 520px) {
  #menue { align-items: flex-start; padding: 6px; }
  #menue .em-tafel { padding: 10px 12px 10px; }
  #menue .em-kopf .rd-titel { font-size: 21px; } #menue .em-kopf { margin-bottom: 8px; align-items: center; } #menue .em-kopf p { display: none; }
  #menue .em-inhalt { grid-template-columns: 236px 1fr; gap: 12px; }
  #menue .em-karte .bild, #menue .em-karte .zeile { display: none; }
  #menue .em-karte .text { padding: 8px 10px 8px; }
  #menue .em-karte .name { font-size: 15px; } #menue .em-team { gap: 3px; margin-top: 6px; } #menue .em-team div { padding: 2px 6px; font-size: 12px; } #menue .em-lage { margin-top: 4px; }
  #menue .em-knoepfe { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 8px; } #menue .em-knopf.haupt { grid-column: 1 / -1; min-height: 46px; }
  #menue .em-knopf { padding: 8px 8px; font-size: 13px; }
  #menue .em-reiter { margin-bottom: 8px; }
  #menue .em-seite { gap: 6px; }
  #menue .em-zeile { padding: 4px 10px 0; } #menue .em-zeile small { display: none; }
  #menue .em-tasten div { padding: 3px 0; font-size: 12.5px; }
  #menue .em-fuss { display: none; }
}
@media (max-width: 560px) { #menue .em-inhalt { grid-template-columns: 1fr; } #menue .em-tasten { grid-template-columns: 1fr; } }`;

const TASTEN_PC: [string, string][] = [
  ['Laufen', 'W A S D'], ['Rennen', 'Shift'], ['Springen', 'Leertaste'], ['Rutschen', 'C'], ['Zielen', 'Rechtsklick'], ['Schießen / Schlagen', 'Linksklick'],
  ['Aufheben / Öffnen', 'E'], ['Waffe wechseln', 'Q · Mausrad'], ['Nachladen', 'R'], ['Heilen', 'H'], ['Granate', 'F'],
  ['Versteck / Einlagern', 'X'], ['Lager holen', 'G'], ['Lagermenü', 'Tab · I'], ['Karte', 'M'], ['Menü', 'Esc'],
];
// 23.12.: Auf den Handy-Knöpfen stehen Zeichen statt Wörter; „@name“ zeigt hier dasselbe Zeichen (anzeige.ts)
const TASTEN_HANDY: [string, string][] = [
  ['Laufen', 'linker Daumen'], ['Umsehen', 'rechts wischen'], ['Zielen + Schießen', '@feuer'], ['Springen', '@springen'], ['Rutschen', '@rutschen'],
  ['Aufheben / Öffnen', '@nutzen'], ['Waffe wechseln', '@wechseln oder Platz antippen'], ['Nachladen', '@nachladen'], ['Heilen', '@heilen'],
  ['Granate', '@granate'], ['Ping setzen', '@ping'], ['Karte', 'Karte antippen'], ['Lagermenü', 'Taschenzeile'], ['Versteck / Einlagern', '@versteck'], ['Lager holen', '@lager'], ['Menü', '☰'],
];
/** Tastentext, „@name“ am Anfang wird zum Knopfzeichen */
const taste = (t: string) => t[0] === '@' ? svg(t.slice(1).split(' ')[0]!) + maske(t.slice(1).split(' ').slice(1).join(' ')) : maske(t);

export function menueBauen(a: MenueArgs) {
  gestaltEinmal();
  const css = document.createElement('style');
  css.textContent = CSS;
  document.head.appendChild(css);
  const touch = () => document.body.classList.contains('touch');
  const modus = MODI.find((x) => x.id === a.modus) ?? MODI[3];
  const nModus = MODI.indexOf(modus) + 1;

  const m = document.createElement('div');
  m.id = 'menue'; const amHandy = document.body.classList.contains('touch') || matchMedia('(pointer: coarse)').matches;
  m.innerHTML = `<div class="em-tafel rd-tafel" role="dialog" aria-label="Menü">
    <div class="em-kopf"><div><h1 class="rd-titel">GÖTTINGEN <span>RAID</span></h1><p>${a.online ? 'Die Runde läuft weiter – deine Figur bleibt stehen.' : 'Die Runde läuft weiter.'}</p></div><div class="em-pause">Pause</div></div>
    <div class="em-inhalt">
      <div>
        <div class="em-karte rd-feld">
          <span class="bild">${modusBild(nModus, 'em')}</span>
          <div class="text">
            <div class="name">${modus.name}<small>${a.online ? 'Online' : 'Gegen Bots'}</small></div>
            <div class="zeile">${modus.zeile}</div>
            <div class="em-lage" data-m="lage"></div>
            <div class="em-team" data-m="team"></div>
          </div>
        </div>
        <div class="em-knoepfe">
          <button class="em-knopf rd-knopf haupt" data-m="weiter">Weiterspielen</button>
          <button class="em-knopf rd-knopf" data-m="regeln">Regelwerk</button>
          <button class="em-knopf rd-knopf warn" data-m="raus">${a.online ? 'Runde verlassen' : 'Neu starten'}</button>
        </div>
      </div>
      <div class="em-rechts">
        <div class="em-reiter rd-reiter" role="tablist">
          <button class="an" data-s="ton" role="tab">${amHandy ? 'Ton &amp; Blick' : 'Ton &amp; Maus'}</button><button data-s="grafik" role="tab">Grafik</button><button data-s="tasten" role="tab">Steuerung</button>
        </div>
        <div class="em-seite an" data-seite="ton">
          <label class="em-zeile rd-feld"><b>Lautstärke</b><output data-o="laut"></output><input type="range" min="0" max="100" step="5" data-m="laut"><small>Schüsse, Zombies, Musik der Lobby</small></label>
          <label class="em-zeile rd-feld"><b>${amHandy ? 'Blick beim Wischen' : 'Maus-Empfindlichkeit'}</b><output data-o="maus"></output><input type="range" min="30" max="300" step="10" data-m="maus"><small>Wie schnell sich der Blick dreht</small></label>
        </div>
        <div class="em-seite" data-seite="grafik">
          <div class="em-zeile rd-feld"><b>Umgebungsverdeckung</b><button class="em-schalter" role="switch" data-m="ao" aria-label="Umgebungsverdeckung"></button>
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
    q('tastenliste').innerHTML = liste.map(([was, t]) => `<div><span>${was}</span><kbd>${taste(t)}</kbd></div>`).join('');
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
