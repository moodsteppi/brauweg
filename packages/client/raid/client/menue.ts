// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/menue.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Esc-Menü (Robin 12.12.: „mit Esc im Spiel müsste man ein Menü öffnen mit Einstellung, Pause, Leaven“).
// Online läuft die Runde weiter – das Menü hält nur die eigene Figur an. Einstellungen bleiben in localStorage.
import { klangLautstaerke } from './klang.ts';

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
  /** Teamgröße dieser Runde; wechseln = neue Runde dieser Größe (Seite neu laden) */
  modus: string;
  modusWechseln: (m: string) => void;
  /** 20.12. abends: Regelwerk (startmenue.ts) */
  regeln?: () => void;
}

const zahl = (k: string, d: number) => { const v = Number(localStorage.getItem(k)); return Number.isFinite(v) && localStorage.getItem(k) !== null ? v : d; };

export function menueBauen(a: MenueArgs) {
  const css = document.createElement('style');
  css.textContent = `
  #menue { position: fixed; inset: 0; z-index: 40; display: none; align-items: center; justify-content: center; background: #0009; backdrop-filter: blur(3px); color: #fff; }
  #menue.offen { display: flex; }
  #menue .kasten { width: min(380px, 88vw); background: #161b22ee; border: 1px solid #ffffff22; border-radius: 14px; padding: 18px 20px; box-shadow: 0 10px 40px #000a; }
  #menue h2 { margin: 0 0 4px; font-size: 22px; letter-spacing: .05em; }
  #menue .hinweis { font-size: 12px; opacity: .6; margin-bottom: 14px; }
  #menue button { display: block; width: 100%; margin: 6px 0; padding: 11px; border: 0; border-radius: 9px; font: 600 15px system-ui, sans-serif; color: #fff; background: #ffffff1a; cursor: pointer; }
  #menue button:hover { background: #ffffff2e; }
  #menue button.haupt { background: #3d8b46; } #menue button.haupt:hover { background: #4aa354; }
  #menue button.weg { background: #8b3434; } #menue button.weg:hover { background: #a84040; }
  #menue label { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 14px; margin: 10px 0; }
  #menue input[type=range] { width: 150px; }
  #menue .modi { display: flex; gap: 6px; margin: 4px 0 10px; }
  #menue .modi button { margin: 0; padding: 8px 0; font-size: 13px; }
  #menue .modi button.an { background: #3d6d8b; }
  #menue .tasten { font-size: 12px; opacity: .75; line-height: 1.6; margin-top: 10px; display: none; }
  #menue .tasten.offen { display: block; }
  #menueknopf { position: fixed; top: 8px; left: calc(50% + 86px); width: 34px; height: 34px; border-radius: 9px; background: #0007; color: #fff; display: none; align-items: center; justify-content: center; font-size: 18px; z-index: 30; }
  body.touch #menueknopf { display: flex; }`;
  document.head.appendChild(css);

  const m = document.createElement('div');
  m.id = 'menue';
  m.innerHTML = `<div class="kasten">
    <h2>Menü</h2><div class="hinweis">${a.online ? 'Die Runde läuft weiter – deine Figur bleibt stehen.' : 'Die Runde läuft weiter.'}</div>
    <button class="haupt" data-m="weiter">Weiterspielen</button>
    ${a.online ? '' /* Robin 12.12.: in der laufenden Online-Runde keine Teamgröße mehr wählbar (Team = Gruppe, wechseln hieße Runde verlassen) */ : `<label>Teamgröße</label>
    <div class="modi">${[['solo', 'Solo'], ['duo', 'Duo'], ['trio', 'Trio'], ['squad', 'Squad']].map(([k, n]) => `<button data-modus="${k}" class="${k === a.modus ? 'an' : ''}">${n}</button>`).join('')}</div>`}
    <label>Lautstärke <input type="range" min="0" max="100" step="5" data-m="laut"></label>
    <label>Maus-Empfindlichkeit <input type="range" min="30" max="300" step="10" data-m="maus"></label>
    <label>Umgebungsverdeckung (schöner, braucht mehr Grafik) <input type="checkbox" data-m="ao"></label>
    <button data-m="regeln">Regelwerk</button>
    <button data-m="tasten">Steuerung anzeigen</button>
    <div class="tasten">WASD laufen · Shift rennen · Leertaste springen<br>Rechtsklick zielen · Linksklick schießen/schlagen<br>E aufheben · Q/Mausrad Waffe wechseln · R nachladen · H heilen · F Granate<br>Tab/I Rucksack · G einlagern (im Versteck) · M Karte · Esc Menü</div>
    <button class="weg" data-m="raus">${a.online ? 'Runde verlassen' : 'Neu starten'}</button>
  </div>`;
  document.body.appendChild(m);
  const knopf = document.createElement('div');
  knopf.id = 'menueknopf'; knopf.textContent = '☰';
  document.body.appendChild(knopf);

  const q = <T extends HTMLElement>(n: string) => m.querySelector(`[data-m="${n}"]`) as T;
  const laut = q<HTMLInputElement>('laut'), maus = q<HTMLInputElement>('maus'), ao = q<HTMLInputElement>('ao');
  laut.value = String(Math.round(zahl('raid-laut', 1) * 100));
  maus.value = String(Math.round(zahl('raid-maus', 1) * 100));
  ao.checked = a.aoAn();
  klangLautstaerke(zahl('raid-laut', 1));
  a.empfindlichkeit(zahl('raid-maus', 1));
  laut.oninput = () => { const v = +laut.value / 100; localStorage.setItem('raid-laut', String(v)); klangLautstaerke(v); };
  maus.oninput = () => { const v = +maus.value / 100; localStorage.setItem('raid-maus', String(v)); a.empfindlichkeit(v); };
  ao.onchange = () => { if (ao.checked) localStorage.removeItem('raid-ohneao'); else localStorage.setItem('raid-ohneao', '1'); a.ao(ao.checked); };

  let offen = false, eigenesSchliessen = false;
  function oeffnen() {
    if (offen || a.laedt()) return;
    offen = true; m.classList.add('offen'); a.ruhig(true); ao.checked = a.aoAn();
    if (document.pointerLockElement) document.exitPointerLock();
  }
  function schliessen() {
    if (!offen) return;
    offen = false; m.classList.remove('offen'); a.ruhig(false);
    if (!document.body.classList.contains('touch')) { eigenesSchliessen = true; a.flaeche.requestPointerLock?.(); setTimeout(() => { eigenesSchliessen = false; }, 300); }
  }
  q('weiter').onclick = schliessen;
  q('regeln').onclick = () => a.regeln?.();
  q('tasten').onclick = () => m.querySelector('.tasten')!.classList.toggle('offen');
  q('raus').onclick = () => a.verlassen();
  for (const b of m.querySelectorAll<HTMLButtonElement>('[data-modus]')) b.onclick = () => { if (b.dataset.modus !== a.modus) a.modusWechseln(b.dataset.modus!); };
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
  return { get offen() { return offen; }, oeffnen, schliessen };
}
