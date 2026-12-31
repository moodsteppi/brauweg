/**
 * An der Wand kleben (wandkleben.ts im Kern): Wer aus der Hand dagegen geworfen wird, steckt mit dem Rücken in seiner Delle, alle viere von sich gestreckt. Dann löst sich
 * erst ein Arm, dann der andere, der Oberkörper kippt nach vorn, und zuletzt pellt er sich ganz ab und klatscht auf den Bauch.
 *
 * Wie weit er damit ist, sagt allein das `tempo`: So viele Sekunden liegt er noch, wie bei `liegt`. Den Bogen hinunter fliegt die Figur selbst, den rechnet der Kern.
 */
import { klebelage } from '@brauweg/schuhkarton-kern/jagd/wandkleben';
import { MENSCH, WURF } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Lauf, Zustandsart } from './grundhaltung';
import { fuss, hand, lege, type Pose } from './pose';
import { klemme, mische, stufe, welle } from './rechnen';

/** So tief (m) steckt der Rücken in der Wand. Die Delle ist gezeichnet und verdeckt, was dahinter liegt; Arme und Beine liegen davor. */
const DARIN = 0.015;
/** So lange (s) kneift er die Augen zu, bevor sie sich drehen. */
const KNEIFT = 0.28;
/** So weit nach vorn gekippt liegt er auf dem Bauch. */
const BAUCHLAGE = 1.5;
/** So lange vor dem Ende kommt er auf die Beine, und so weit stemmt er sich vorher schon hoch, wenn er drückt. */
const AUFRAPPELN = 0.5, STEMMT = 0.42;

const bauchVon = (l: Lauf): number => l.bau.profil[1]![1] * l.bau.tiefe;

function klebt(p: Pose, l: Lauf): void {
  const { seit, kippt } = klebelage(l.tempo), B = l.bau.bein, bauch = bauchVon(l);
  // Der Schwung zittert nach, je länger, desto weniger, und kurz vor dem Ablösen zuckt er noch einmal.
  const zittert = Math.exp(-3.4 * seit) * Math.sin(seit * 38), a = welle(seit * 0.8), b = welle(seit * 0.8 + 0.25), ruckt = stufe(WURF.klebt - 0.7, WURF.klebt, seit) * welle(seit * 5.5) * (1 - stufe(0, 0.15, kippt));
  const armL = stufe(0, 0.2, kippt), armR = stufe(0.13, 0.36, kippt), neigt = stufe(0.06, 0.5, kippt), faellt = stufe(0.3, 0.98, kippt) ** 1.25, beine = stufe(0.42, 0.75, kippt), klatscht = stufe(0.75, 1, kippt);
  // Hängt er, liegt der Rücken an der Wand; kippt er, trägt ihn der Bogen aus dem Kern.
  lege(p, { kipp: BAUCHLAGE * faellt, wurzelZ: mische(-(MENSCH.radius - bauch + DARIN) / B, 0, faellt), wurzelY: mische(0, (bauch + 0.015) / B - 0.97, faellt), roll: zittert * 0.05 + ruckt * 0.03 });
  p.stauch += zittert * 0.05 - 0.02;
  p.beuge += 0.95 * neigt * (1 - faellt);
  p.brustGier += ruckt * 0.12 + 0.35 * (armL - armR);
  // Der Kopf baumelt; beim Kippen fällt er nach vorn, am Boden hebt er ihn, sonst läge das Gesicht darin.
  p.kopfRoll += a * 0.36 * (1 - faellt) + zittert * 0.4;
  p.kopfNick += 0.14 + b * 0.12 + 0.45 * neigt * (1 - faellt) - 0.62 * faellt;
  p.kopfGier += 0.3 * b * (1 - faellt) + 0.5 * klatscht;
  // An der Wand gespreizt, dann baumelt der gelöste Arm nach vorn hinunter, und im Fall reißt er beide wieder auseinander.
  const wand = (DARIN + 0.085 - bauch) / l.bau.arm, arm = (s: 'L' | 'R', los: number, x: number, y: number): void => {
    const schwingt = Math.sin(kippt * 26 + (s === 'L' ? 0 : 1.7)) * 0.22 * los * (1 - faellt);
    hand(p, s, { x: mische(mische(x, 0.3, los), 0.86, faellt), y: mische(mische(y + zittert * 0.06, -0.72 + schwingt, los), 0.34, faellt), z: mische(mische(wand, 0.5 + schwingt, los), 0.16, faellt), ell: mische(0.25, 0.4, los), auf: mische(0.75, 0.15, los) });
  };
  arm('L', armL, 0.84, 0.46);
  arm('R', armR, 0.92, 0.24);
  const zappelt = 0.05 * ruckt;
  fuss(p, 'L', { x: mische(2.5, 1.8, beine), y: 0.1 + zappelt, z: mische(0.14, -0.2, beine), kipp: mische(0.5, 1.1, faellt), dreh: 0.7, knie: 0.3 });
  fuss(p, 'R', { x: mische(2.2, 1.6, beine), y: mische(0.02, 0.12, beine) - zappelt, z: mische(0.14, -0.16, beine), kipp: mische(0.55, 1.1, faellt), dreh: 0.6, knie: 0.3 });
  const kneift = 1 - stufe(KNEIFT * 0.6, KNEIFT, seit), schreit = klatscht;
  lege(p, { sterne: 1 - kneift, schwindel: 1 - kneift, flau: 1 - kneift, auge: 0.05 + 0.85 * (1 - kneift), lid: 0.4, zorn: mische(-0.7, 0.9, kneift), braue: 0.6 * (1 - kneift), mundBreit: mische(1.1, 0.9, kneift), mundBogen: -0.25, mundAuf: Math.max(0.75 * kneift, 0.16 + 0.1 * b, 0.6 * schreit) });
}

/** Danach liegt er auf dem Bauch und stemmt sich hoch. Drückt er schnell, kommt er damit früher auf die Knie, wie nach jedem Wurf. */
function liegtBauch(p: Pose, l: Lauf): void {
  const B = l.bau.bein, bauch = bauchVon(l), kommt = 1 - stufe(0, AUFRAPPELN, l.tempo), auf = Math.max(kommt, STEMMT * l.muehe), kniet = stufe(0, 0.5, auf), steht = stufe(0.42, 1, kommt), a = welle(l.t * 0.9), b = welle(l.t * 0.9 + 0.25);
  const huefte = mische(mische((bauch + 0.015) / B, 0.62, kniet), 0.97, steht);
  lege(p, { kipp: mische(BAUCHLAGE, 0, stufe(0.08, 0.95, auf)), wurzelY: huefte - 0.97, roll: a * 0.03 * (1 - auf) });
  p.beuge += kniet * (1 - steht) * 0.35;
  p.kopfRoll += a * 0.2 * (1 - steht);
  p.kopfNick += mische(-0.62 + b * 0.08, 0.1, steht) + l.muehe * 0.2 * (1 - steht);
  p.kopfGier += 0.5 * (1 - kniet);
  // Erst alle viere von sich, dann die Hände unter die Schultern.
  for (const [s, y] of [['L', 0.34], ['R', 0.18]] as const) hand(p, s, { x: mische(0.86, 0.32, kniet), y: mische(y, mische(-0.2, -0.93, steht), kniet), z: mische(0.16, mische(0.86, 0.1, steht), kniet), ell: 0.3, auf: 0.5 * (1 - steht) });
  fuss(p, 'L', { x: mische(1.8, 1.1, kniet), y: mische(0.1, 0.36 * (1 - steht), kniet), z: mische(-0.2, -0.3 * (1 - steht), kniet), kipp: mische(1.1, 0.5 * (1 - steht), kniet), dreh: 0.3, knie: 0.3 });
  fuss(p, 'R', { x: mische(1.6, 1.1, kniet), y: mische(0.12, 0.34 * (1 - steht), kniet) + 0.12 * steht * (1 - steht), z: mische(-0.16, 0.1 * (1 - steht), kniet), kipp: mische(1.1, 0.2 * (1 - steht), kniet), dreh: 0.3, knie: 0.3 });
  const zittert = Math.sin(l.zeit * 46) * l.muehe * (1 - steht), rest = klemme((l.tempo - 0.1) / Math.max(0.05, l.anfang), 0, 1), kneift = 1 - stufe(0.12, 0.2, l.t);
  p.roll += zittert * 0.035;
  p.kopfRoll += zittert * 0.09;
  lege(p, { sterne: rest, schwindel: 1 - kneift, flau: 1 - kneift, auge: 0.05 + 0.75 * (1 - kneift), lid: 0.4, zorn: mische(-0.7, 0.9, Math.max(kneift, l.muehe)), braue: 0.6 * (1 - kneift), mundBreit: 1.05, mundBogen: -0.25, mundAuf: 0.6 * kneift });
}

export const WANDHALTUNGEN = {
  // Hart hinein, denn der Einschlag soll knallen; `haengt`: Er federt danach nicht in den Knien.
  klebt: { haltung: klebt, haerte: 28, haengt: true },
  liegt_bauch: { haltung: liegtBauch, haerte: 24, haengt: true },
} as const satisfies Record<string, Zustandsart>;
