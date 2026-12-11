// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/stadt.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Stadt aus gebackenen Kacheln: Gebäude (Fassaden-Shader), Dächer und Boden mit Luftbild + Bodenkarte.
// Kacheln werden um die Kamera nachgeladen und wieder freigegeben.
import * as THREE from 'three';
import { auspacken, grkPuffer } from '../../../raid-kern/src/kachelformat.ts';
import { KACHEL, RASTER, kachelName, hoeheVon, type Gelaende } from '../../../raid-kern/src/welt.ts';
import { WAHRZEICHEN_GLSL, WAHRZEICHEN_STIL } from './wahrzeichenstil.ts';
import { schilderLaden, schilderMesh } from './schilder.ts';

export interface StadtOptionen { radius: number; fein: number; schatten: boolean }

const texLader = new THREE.TextureLoader();
function ladeTex(url: string, farbe = true, nah = false): Promise<THREE.Texture> {
  return new Promise((ok, fehl) => texLader.load(url, (t) => {
    if (farbe) t.colorSpace = THREE.SRGBColorSpace;
    if (nah) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; }
    else t.anisotropy = 8;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    ok(t);
  }, undefined, fehl));
}

// ---------------------------------------------------------------------------
// Fassaden: Fenster, Türen, Fachwerk, Läden aus Wandkoordinaten (u längs, v hoch, L Wandlänge)
// ---------------------------------------------------------------------------
/** Zeit für bewegte Teile der Fassaden (Fahnen wehen), wird in der Spielschleife hochgezählt */
export const FASSADEN_ZEIT = { value: 0 };
export function fassadenMaterial(nacht: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNacht = nacht; sh.uniforms.uZeit = FASSADEN_ZEIT;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uZeit; attribute vec3 fass; attribute vec4 stil; attribute float art;\nvarying vec3 vFass; varying vec4 vStil; varying float vArt; varying vec3 vHausW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFass = fass; vStil = stil; vArt = art;\nif (art > 60.5 && art < 61.5) { float sg = sign(objectNormal.x + objectNormal.z * 0.7 + 0.001); float fr = stil.w > 0.5 ? fass.z - fass.x : fass.x; transformed += objectNormal * sg * sin(uZeit * 2.3 + fr * 2.6 + fass.y * 1.4 + fract(stil.w * 2.0) * 6.28) * 0.09 * fr; }')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvHausW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uNacht;
varying vec3 vFass; varying vec4 vStil; varying float vArt; varying vec3 vHausW;
float h21(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float rauschen(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
${WAHRZEICHEN_GLSL}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
vec3 leuchten = vec3(0.0);
{
  float u = vFass.x, v = vFass.y, L = vFass.z, s = vStil.w;
  float art = floor(vArt + 0.5);
  vec3 farbe = vec3(0.5); float rau = 0.92;
  if (art > 15.5) {
${WAHRZEICHEN_STIL}
  } else {
  bool fw = mod(art, 2.0) > 0.5, laden = mod(floor(art / 2.0), 2.0) > 0.5, neben = mod(floor(art / 4.0), 2.0) > 0.5; bool echt = mod(floor(art / 8.0), 2.0) > 0.5;
  // Rauschen aus der Weltlage statt u: läuft über Facettenkanten runder Bauten ohne Streifen
  float wu = (vHausW.x - vHausW.z) * 0.7071;
  vec3 putz = vStil.rgb * (0.86 + 0.11 * (rauschen(vec2(vHausW.x, v) * 1.3) + rauschen(vec2(vHausW.z, v) * 1.3))) * (0.94 + 0.03 * (rauschen(vec2(vHausW.x, v) * 7.0) + rauschen(vec2(vHausW.z, v) * 7.0)));
  putz *= mix(0.6, 1.0, smoothstep(0.0, 1.4, v));
  putz *= 1.0 - 0.12 * smoothstep(0.6, 1.0, rauschen(vec2(wu * 0.4, v * 0.15 + s * 9.0))); // Regenschlieren
  farbe = putz; rau = 0.92;
  // Backstein (Merker: Blau der Hausfarbe = 0, aus OSM building:material=brick): Läuferverband 0,25 x 0,075 m, helle Fugen
  bool ziegel = vStil.b < 0.02;
  if (ziegel) {
    float zr = floor(v / 0.075), zu = (u + mod(zr, 2.0) * 0.125) / 0.25, zs = floor(zu);
    float fuge = max(step(fract(v / 0.075), 0.14), step(fract(zu), 0.05));
    vec3 stein = vec3(vStil.r, vStil.g, vStil.g * 0.78) * (0.82 + 0.3 * h21(vec2(zs, zr) + s * 31.0));
    farbe = mix(stein, vec3(0.72, 0.68, 0.62), fuge) * mix(0.7, 1.0, smoothstep(0.0, 1.4, v)); rau = 0.88;
  }
  float geschoss = 3.0 + s * 0.5;
  float abstand = 2.5 + fract(s * 7.3) * 1.2;
  float fb = 1.05 + fract(s * 3.1) * 0.35, fh = 1.45 + fract(s * 5.7) * 0.25;
  if (fw) {
    float fv = fract(v / geschoss);
    float balkenH = step(fv, 0.06) + step(0.94, fv);
    float staender = step(fract(u / 1.25 + s), 0.15) + step(abs(fv - 0.3), 0.028);
    float streb = step(abs(fract((u + v * 0.9) / 2.5 + s) - 0.5), 0.045) * step(fv, 0.3);
    float balken = clamp(balkenH + staender + streb, 0.0, 1.0);
    vec3 gefach = vec3(0.9, 0.86, 0.78) * (0.9 + 0.1 * rauschen(vec2(u, v) * 3.0));
    float ht = fract(s * 17.3);
    vec3 holz = (ht < 0.45 ? vec3(0.4, 0.12, 0.09) : ht < 0.8 ? vec3(0.27, 0.17, 0.1) : vec3(0.15, 0.14, 0.13)) * (0.8 + 0.3 * rauschen(vec2(u * 6.0, v)));
    farbe = mix(gefach, holz, balken);
  }
  if (!fw && !neben) {
    // Sockel aus Sandstein/Naturstein, Stockwerksgesims als feines Band
    if (v < 0.55) { farbe = mix(vec3(0.5, 0.45, 0.4), vec3(0.62, 0.42, 0.36), step(0.5, fract(s * 9.1))) * (0.85 + 0.2 * rauschen(vec2(u, v) * 3.0)); rau = 0.9; }
    float gv = mod(v, geschoss);
    if (v > geschoss * 0.9 && (fract(s * 5.3) > 0.35 || ziegel) && gv < 0.16) farbe = (ziegel ? vec3(0.86, 0.8, 0.68) : putz) * (gv < 0.05 ? 0.72 : 1.08); // Backstein: Sandsteingesims
  }
  if (!neben && L > 2.2) {
    float rand = 0.7;
    float zahl = max(1.0, floor((L - 2.0 * rand) / abstand));
    float off = (L - zahl * abstand) * 0.5;
    float fu = (u - off) / abstand;
    float iu = floor(fu), ru = (fract(fu) - 0.5) * abstand;
    float stock = floor(v / geschoss), rv = v - stock * geschoss;
    bool unten = stock < 0.5;
    float b = fb, hh = fh, sohle = 0.95;
    // Fenstertyp je Haus: Kreuz, modern (eine Teilung, breiter), Gründerzeit (hoch, Verdachung), sechsteilig
    float ft = fract(s * 13.7);
    if (!fw && ft >= 0.35 && ft < 0.55) b *= 1.18;
    if (!fw && ft >= 0.55 && ft < 0.8) { hh *= 1.14; b *= 0.92; }
    if (unten && laden) { b = abstand * 0.84; hh = 2.5; sohle = 0.3; }
    bool spalte = iu >= 0.0 && iu < zahl;
    bool drin = spalte && abs(ru) < b * 0.5 && rv > sohle && rv < sohle + hh;
    bool rahmen = spalte && abs(ru) < b * 0.5 + 0.09 && rv > sohle - 0.12 && rv < sohle + hh + 0.09;
    bool bank = spalte && abs(ru) < b * 0.5 + 0.14 && rv > sohle - 0.2 && rv < sohle - 0.06 && !(unten && laden);
    if (unten && !laden && abs(iu - floor(zahl * 0.5)) < 0.5 && s > 0.25) {
      drin = false; bank = false; rahmen = abs(ru) < 0.72 && rv < 2.35;
      if (abs(ru) < 0.6 && rv < 2.25) { farbe = vec3(0.24, 0.17, 0.12) * (0.8 + 0.4 * h21(vec2(iu, s * 50.0))); rau = 0.6; rahmen = false;
        if (abs(ru - 0.45) < 0.04 && abs(rv - 1.05) < 0.04) farbe = vec3(0.7, 0.6, 0.3); }
    }
    if (unten && laden && rv > 2.95 && rv < 3.5 && spalte && abs(ru) < b * 0.5) { // Ladenschild mit angedeuteter Schrift
      float sf = h21(vec2(s * 31.0, 2.0));
      vec3 grund = sf < 0.2 ? vec3(0.08, 0.22, 0.14) : sf < 0.4 ? vec3(0.4, 0.07, 0.08) : sf < 0.55 ? vec3(0.07, 0.1, 0.25) : sf < 0.7 ? vec3(0.06) : sf < 0.85 ? vec3(0.92, 0.9, 0.86) : vec3(0.85, 0.42, 0.1);
      vec3 schrift = sf > 0.7 && sf < 0.85 ? vec3(0.12) : vec3(0.95, 0.9, 0.75);
      farbe = grund; rau = 0.4;
      float sy = (rv - 2.95) / 0.55, zc = floor(ru / 0.17), zf = fract(ru / 0.17) / 0.72, ly = (sy - 0.27) / 0.46;
      float l1 = h21(vec2(zc + iu * 13.0, s * 7.0)), l2 = h21(vec2(zc, s * 7.0 + 3.0)), l3 = h21(vec2(zc, s * 7.0 + 9.0));
      bool zeile = abs(ru) < b * 0.34 && ly > 0.0 && ly < 1.0 && zf < 1.0 && h21(vec2(floor(ru / 1.2), s)) > 0.12;
      float d = 0.16;
      bool zeichen = zeile && ((l1 > 0.3 && zf < d) || (l2 > 0.55 && zf > 1.0 - d) || (l3 < 0.4 && ly > 1.0 - d * 1.2) || (l3 > 0.35 && l3 < 0.7 && abs(ly - 0.5) < d * 0.6) || (l2 < 0.35 && ly < d * 1.2) || (l1 < 0.3 && abs(zf - ly) < d));
      if (echt) { farbe = vec3(0.16, 0.16, 0.17) * (0.9 + 0.2 * rauschen(vec2(u * 3.0, rv * 3.0))); zeichen = false; if (rv < 3.0 || rv > 3.45) farbe = vec3(0.3); }
      if (zeichen) farbe = schrift;
      leuchten = farbe * 0.12 * uNacht;
    }
    if (bank) { farbe = vec3(0.72, 0.7, 0.66); rau = 0.7; }
    // Gründerzeit-Verdachung über dem Fenster
    if (!fw && ft >= 0.55 && ft < 0.8 && !(unten && laden) && spalte && abs(ru) < b * 0.5 + 0.2 && rv > sohle + hh + 0.12 && rv < sohle + hh + 0.3) {
      farbe = (ziegel ? vec3(0.86, 0.8, 0.68) : putz) * (rv < sohle + hh + 0.17 ? 0.8 : 1.12); rau = 0.85;
    }
    float rt = fract(s * 23.7);
    vec3 rahmenF = rt < 0.68 ? vec3(0.92, 0.92, 0.9) : rt < 0.84 ? vec3(0.1, 0.27, 0.17) : vec3(0.3, 0.19, 0.12);
    if (rahmen && !drin) { farbe = (laden && unten) ? vec3(0.12, 0.12, 0.13) : fw ? vec3(0.3, 0.2, 0.13) : rahmenF; rau = 0.5; }
    if (drin) {
      float licht = h21(vec2(iu + stock * 17.0, s * 91.0));
      float sprosse = step(abs(ru), 0.03) + step(abs(rv - sohle - hh * 0.62), 0.03);
      if (!fw && ft >= 0.35 && ft < 0.55) sprosse = step(abs(ru), 0.025);
      else if (!fw && ft >= 0.55 && ft < 0.8) sprosse = step(abs(ru), 0.03) + step(abs(rv - sohle - hh * 0.74), 0.03);
      else if (!fw && ft >= 0.8) sprosse = step(abs(ru), 0.03) + step(abs(rv - sohle - hh * 0.36), 0.025) + step(abs(rv - sohle - hh * 0.68), 0.025);
      vec3 glas = mix(vec3(0.04, 0.05, 0.07), vec3(0.2, 0.24, 0.29), smoothstep(sohle, sohle + hh, rv));
      glas += vec3(0.12, 0.1, 0.07) * step(0.8, licht);
      if (laden && unten) {
        // Auslage: helles Ladeninneres, Regalböden, Waren als farbige Blöcke, Spiegelung oben
        float ry = rv - sohle;
        vec3 innen = vec3(0.3, 0.27, 0.22) * (0.8 + 0.3 * smoothstep(0.0, hh, ry));
        float regal = 0.42 + 0.35 * fract(s * 41.0), breit = 0.18 + 0.3 * fract(s * 57.0);
        float boden = fract(ry / regal);
        vec2 q = floor(vec2(ru / breit + iu * 7.0, ry / regal));
        vec3 ware = vec3(h21(q + s), h21(q + 3.1), h21(q + 7.7));
        ware = mix(vec3(dot(ware, vec3(0.33))), ware, 0.55) * 0.55;
        float da = step(0.35, h21(q + 1.3)) * step(boden, 0.75) * step(0.12, fract(ru / breit)) * step(ry, hh * 0.8);
        // Modeladen: Figuren statt Regale
        if (fract(s * 71.0) < 0.3) {
          float fx = fract(ru / 1.1 + 0.5) - 0.5, fy = ry - 0.2;
          bool fig = (abs(fx) < 0.16 - fy * 0.02 && fy > 0.0 && fy < 1.55) || length(vec2(fx, fy - 1.7)) < 0.12;
          da = fig ? 1.0 : 0.0; ware = mix(vec3(0.15), vec3(h21(floor(vec2(ru / 1.1, 3.0)) + s), 0.4, 0.5), 0.6) * 0.8;
        }
        glas = mix(innen, ware, da);
        if (boden > 0.94 && ry < hh * 0.82 && fract(s * 71.0) >= 0.3) glas = vec3(0.5, 0.48, 0.44);
        glas *= 0.72;
        glas = mix(glas, vec3(0.42, 0.47, 0.52), 0.5 * smoothstep(hh * 0.35, hh, ry) + 0.1);
        leuchten = vec3(1.0, 0.85, 0.6) * uNacht * 0.08 * step(0.7, h21(vec2(iu, s * 13.0)));
      }
      farbe = mix(glas, rahmenF, clamp(sprosse, 0.0, 1.0) * ((laden && unten) ? 0.0 : 1.0));
      rau = 0.06;
      if (!(laden && unten)) {
        // verlassene Stadt: Rollläden halb unten, einzelne Fenster mit Brettern vernagelt
        float wz = h21(vec2(iu * 3.7 + stock * 11.0, s * 53.0));
        float runter = h21(vec2(iu + stock * 5.0, s * 17.0));
        if (!fw && wz < 0.22 && rv > sohle + hh * (1.0 - runter * 0.9)) {
          farbe = mix(vec3(0.62, 0.6, 0.56), vec3(0.45, 0.43, 0.4), step(0.5, fract((rv - sohle) / 0.06))) * (0.85 + 0.15 * runter); rau = 0.6;
        } else if (wz > 0.965) {
          float brett = fract((rv - sohle) / 0.32 + ru * 0.15 * sign(fract(wz * 40.0) - 0.5));
          farbe = brett < 0.82 ? vec3(0.42, 0.32, 0.2) * (0.8 + 0.3 * h21(vec2(floor((rv - sohle) / 0.32), wz))) : glas * 0.5; rau = 0.8;
        }
      }
      // Strom ist weg: nur hier und da Kerzenlicht
      if (!(laden && unten)) leuchten = vec3(1.0, 0.62, 0.3) * step(0.93, licht) * uNacht * 0.7;
    }
  }
  }
  diffuseColor.rgb = farbe;
  roughnessFactor = rau;
}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += leuchten;');
  };
  return m;
}

// ---------------------------------------------------------------------------
// Innenräume: Boden je Ladenart, Wände mit Fenstern am Fassadenraster, Decke mit Lampen
// art: Bits 0-1 Fläche (0 Boden, 1 Wand, 2 Decke, 3 Rahmen), Bit 2 Laden, ab Bit 3 Kategorie
// ---------------------------------------------------------------------------
export function innenMaterial(nacht: { value: number }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNacht = nacht;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 fass; attribute vec4 stil; attribute float art;
varying vec3 vFass; varying vec4 vStil; varying float vArt;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vFass = fass; vStil = stil; vArt = art;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uNacht;
varying vec3 vFass; varying vec4 vStil; varying float vArt;
float h21(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float rauschen(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
vec3 leuchten = vec3(0.0);
{
  float a = floor(vArt + 0.5);
  float flaeche = mod(a, 4.0);
  bool laden = mod(floor(a / 4.0), 2.0) > 0.5;
  float kat = floor(a / 8.0);
  float s = vStil.w;
  vec3 farbe = vStil.rgb; float rau = 0.85;
  vec2 w = vFass.xy;
  if (flaeche < 0.5) { // Boden
    if (kat < 0.5) { // Parkett
      vec2 p = w / vec2(0.12, 0.9); p.y += h21(vec2(floor(p.x), 3.0));
      vec2 f = fract(p);
      vec3 holz = mix(vec3(0.42, 0.28, 0.16), vec3(0.58, 0.4, 0.24), h21(floor(p))) * (0.85 + 0.25 * rauschen(vec2(w.x * 30.0, w.y * 2.0)));
      farbe = holz * (1.0 - 0.4 * step(min(f.x, f.y), 0.04)); rau = 0.55;
      if (s > 0.6) { farbe = mix(vec3(0.6, 0.6, 0.58), vec3(0.75, 0.74, 0.7), rauschen(w * 2.0)); rau = 0.7; } // Teppich/Laminat
    } else if (kat == 4.0 || kat == 5.0 || kat == 13.0) { // Gastro: Fliesen schräg
      vec2 p = vec2(w.x + w.y, w.x - w.y) / 0.42; vec2 f = fract(p);
      farbe = mix(vec3(0.15, 0.13, 0.12), vec3(0.72, 0.66, 0.58), mod(floor(p.x) + floor(p.y), 2.0)) * (1.0 - 0.3 * step(min(f.x, f.y), 0.03)); rau = 0.35;
    } else if (kat == 14.0) { // Ratskeller: große unregelmäßige Sandsteinplatten
      vec2 p = w / vec2(0.9, 0.6); p.x += 0.5 * mod(floor(p.y), 2.0); vec2 f = fract(p);
      farbe = mix(vec3(0.46, 0.36, 0.3), vec3(0.6, 0.5, 0.42), h21(floor(p))) * (0.85 + 0.25 * rauschen(w * 2.0)) * (1.0 - 0.45 * step(min(f.x, f.y), 0.03)); rau = 0.8;
    } else if (kat == 9.0 || kat == 8.0) { // Stein
      vec2 p = w / 0.8; vec2 f = fract(p);
      farbe = vec3(0.55, 0.53, 0.5) * (0.8 + 0.3 * rauschen(w * 1.5)) * (1.0 - 0.3 * step(min(f.x, f.y), 0.015)); rau = 0.2;
    } else { // helle Ladenfliesen
      vec2 p = w / 0.6; vec2 f = fract(p);
      farbe = vec3(0.78, 0.78, 0.76) * (0.9 + 0.12 * h21(floor(p))) * (1.0 - 0.25 * step(min(f.x, f.y), 0.02)); rau = 0.3;
    }
    farbe *= 0.85 + 0.15 * rauschen(w * 0.4);
    // Dreck, Scherben, getrocknete Flecken
    farbe *= 1.0 - 0.4 * smoothstep(0.62, 0.85, rauschen(w * 0.8 + s * 3.0));
    farbe = mix(farbe, vec3(0.2, 0.06, 0.05), 0.6 * step(0.93, rauschen(w * 0.45 + 40.0 + s)));
  } else if (flaeche < 1.5) { // Wand
    float u = vFass.x, v = vFass.y, L = vFass.z;
    // Tapeten/Putz: eigene Farbtöne, nicht die Fassade
    float wahl = fract(s * 13.7 + kat * 0.31);
    vec3 tapete = wahl < 0.2 ? vec3(0.62, 0.56, 0.44) : wahl < 0.4 ? vec3(0.5, 0.56, 0.48) : wahl < 0.55 ? vec3(0.6, 0.52, 0.48)
      : wahl < 0.7 ? vec3(0.46, 0.5, 0.56) : wahl < 0.85 ? vec3(0.66, 0.62, 0.52) : vec3(0.58, 0.58, 0.56);
    if (kat < 0.5 && fract(s * 5.3) > 0.5) tapete *= 0.92 + 0.08 * step(0.5, fract(u / 0.18)); // Streifentapete
    if (kat == 14.0) tapete = vec3(0.8, 0.76, 0.68); // Ratskeller: gekalkt
    farbe = tapete * (0.9 + 0.1 * rauschen(vec2(u, v) * 3.0));
    // Schmutz: Wasserflecken von oben, Grauschleier unten, ein paar Schrammen
    float fleck = smoothstep(0.55, 0.8, rauschen(vec2(u * 0.7, v * 0.25) + s * 9.0));
    farbe *= 1.0 - 0.35 * fleck - 0.25 * (1.0 - smoothstep(0.0, 0.7, v));
    if (laden && kat > 0.5 && v < 1.4 && (kat == 4.0 || kat == 13.0 || kat == 3.0 || kat == 2.0)) farbe = mix(vec3(0.85), vec3(0.95), step(0.5, mod(floor(u / 0.2) + floor(v / 0.2), 2.0))) * 0.95;
    if (v < 0.09) { farbe = vec3(0.28, 0.24, 0.2); rau = 0.5; } // Fußleiste
    // Fenster am gleichen Raster wie außen
    float abstand = 2.5 + fract(s * 7.3) * 1.2;
    float fb = 1.05 + fract(s * 3.1) * 0.35, fh = 1.45 + fract(s * 5.7) * 0.25;
    if (L > 2.2) {
      float zahl = max(1.0, floor((L - 1.4) / abstand));
      float off = (L - zahl * abstand) * 0.5;
      float fu = (u - off) / abstand;
      float iu = floor(fu), ru = (fract(fu) - 0.5) * abstand;
      float b = fb, hh = fh, sohle = 0.95;
      if (laden && kat != 14.0) { b = abstand * 0.84; hh = 2.5; sohle = 0.3; } // Ratskeller: kleine Fenster statt Schaufenster
      bool spalte = iu >= 0.0 && iu < zahl;
      bool tuerSpalte = !laden && abs(iu - floor(zahl * 0.5)) < 0.5 && s > 0.25;
      if (spalte && !tuerSpalte && abs(ru) < b * 0.5 + 0.08 && v > sohle - 0.1 && v < sohle + hh + 0.08) {
        farbe = vec3(0.9, 0.9, 0.88); rau = 0.5;
        if (abs(ru) < b * 0.5 && v > sohle && v < sohle + hh) {
          float sprosse = laden ? 0.0 : step(abs(ru), 0.03) + step(abs(v - sohle - hh * 0.62), 0.03);
          vec3 tag = mix(vec3(0.42, 0.5, 0.58), vec3(0.7, 0.78, 0.86), smoothstep(sohle, sohle + hh, v));
          vec3 hell = mix(tag, vec3(0.03, 0.05, 0.1), uNacht);
          farbe = mix(hell * 0.3, vec3(0.9), clamp(sprosse, 0.0, 1.0)); rau = 0.1;
          leuchten = hell * (1.0 - clamp(sprosse, 0.0, 1.0)) * 0.6;
        }
      }
    }
  } else if (flaeche < 2.5) { // Decke
    farbe = vec3(0.62, 0.61, 0.58) * (0.95 + 0.05 * rauschen(w)) * (1.0 - 0.35 * smoothstep(0.6, 0.85, rauschen(w * 0.6 + s * 5.0)));
    vec2 p = w / (laden ? 2.4 : 3.2); vec2 f = fract(p) - 0.5;
    float lampe = laden ? step(abs(f.x), 0.22) * step(abs(f.y), 0.06) : step(length(f), 0.07);
    if (lampe > 0.5) { farbe = vec3(1.0); leuchten = vec3(1.0, 0.95, 0.85) * (0.35 + 1.4 * uNacht) * (h21(floor(p) + s) > 0.2 ? 1.0 : 0.05); }
  } else { // Türrahmen und Schwelle
    farbe = laden ? vec3(0.16, 0.17, 0.18) : vec3(0.35, 0.24, 0.15); rau = 0.5;
  }
  diffuseColor.rgb = farbe;
  roughnessFactor = rau;
  // Licht, das von Fenstern und Lampen im Raum herumstreut (statt echter Lichter)
  leuchten += farbe * vec3(0.14, 0.13, 0.11) * (1.0 - 0.75 * uNacht);
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += leuchten;`)
      // drinnen kommt kaum Himmelslicht an: Umgebungslicht dämpfen, warm färben
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
reflectedLight.indirectDiffuse *= vec3(0.42, 0.38, 0.34); reflectedLight.indirectSpecular *= 0.3;`);
  };
  return m;
}

// ---------------------------------------------------------------------------
// Boden: Luftbild aus der Ferne, nah Asphalt, Pflaster, Gehwegplatten, Gras nach der Bodenkarte
// ---------------------------------------------------------------------------
function bodenMaterial(luft: THREE.Texture, karte: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ map: luft, roughness: 0.95, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uKarte = { value: karte };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWelt;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWelt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uKarte; varying vec3 vWelt;
float h21(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float rauschen(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return 0.5 * rauschen(p) + 0.3 * rauschen(p * 2.7) + 0.2 * rauschen(p * 7.1); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
float bodenRau = 0.95, bodenAnteil = 0.0;
{
  vec2 w = vec2(vWelt.x, -vWelt.z);
  float dist = length(vWelt - cameraPosition);
  vec2 wack = vec2(rauschen(w * 0.9), rauschen(w * 0.9 + 17.0)) - 0.5;
  float klasse = mod(floor(texture2D(uKarte, vMapUv + wack * (0.9 / 512.0)).r * 255.0 + 0.5), 16.0);
  {
    // Kante Asphalt/Gehweg: Fahrbahnanteil aus den vier Nachbarpixeln bilinear, scharf bei 0,5 (genau am Bordstein)
    vec2 tp = vMapUv * 512.0 - 0.5, tf = fract(tp), tb = (floor(tp) + 0.5) / 512.0;
    vec4 r4 = floor(vec4(texture2D(uKarte, tb).r, texture2D(uKarte, tb + vec2(1.0 / 512.0, 0.0)).r,
      texture2D(uKarte, tb + vec2(0.0, 1.0 / 512.0)).r, texture2D(uKarte, tb + vec2(1.0 / 512.0)).r) * 255.0 + 0.5);
    vec4 k4 = mod(r4, 16.0), a4 = floor(r4 / 16.0) / 15.0;
    // Seit 10.12. spät nicht nur gegen Gehweg: auch Inseln aus Platten/Gras/leeren Pixeln zwischen zwei Fahrbahnen
    // (Bürgerstraße) hatten 0,5-m-Treppen. Nur wo eine Fahrbahn nah ist (Anteil > 0), damit Asphaltflächen nicht ausfransen.
    // Die Maske entscheidet auch ohne Asphalt im 2x2-Block: an flachen Kanten weicht die 1x-gezeichnete Klasse 1–2 px
    // von der 4x-Maske ab, dort lagen Gehwegpixel mit vollem Fahrbahnanteil zwischen Gehwegpixeln (Treppen in Läufen).
    // Nur Gehweg (2), Gras (4), Platten (11) und leere Pixel (0); Klinker, Parkplatz, Pflaster bleiben wie gezeichnet.
    float andere = k4.x != 1.0 ? k4.x : k4.y != 1.0 ? k4.y : k4.z != 1.0 ? k4.z : k4.w;
    bool weich = andere == 0.0 || andere == 2.0 || andere == 4.0 || andere == 11.0;
    if (weich && max(max(a4.x, a4.y), max(a4.z, a4.w)) > 0.0 && (klasse == 1.0 || klasse == andere)) {
      float a = mix(mix(a4.x, a4.y, tf.x), mix(a4.z, a4.w, tf.x), tf.y);
      klasse = a > 0.5 ? 1.0 : andere;
    }
  }
  vec3 luft = diffuseColor.rgb;
  vec3 d = luft; float anteil = 0.0; float rau = 0.95;
  if (klasse == 1.0 || klasse == 7.0) { // Asphalt
    d = vec3(0.16, 0.16, 0.17) * (0.8 + 0.4 * fbm(w * 3.0)) + 0.03 * h21(floor(w * 40.0));
    if (klasse == 7.0) d = mix(d, vec3(0.8), step(abs(fract(w.x / 2.6) - 0.5), 0.03) * step(fract(w.y / 5.0), 0.9));
    anteil = 0.86; rau = 0.85;
  } else if (klasse == 2.0) { // Gehwegplatten 40 x 40
    vec2 p = w / 0.4; vec2 f = fract(p);
    float fuge = step(min(f.x, f.y), 0.05);
    d = vec3(0.56, 0.54, 0.5) * (0.85 + 0.25 * h21(floor(p))) * (1.0 - 0.45 * fuge);
    anteil = 0.86;
  } else if (klasse == 3.0) { // Altstadtpflaster
    vec2 p = w / vec2(0.2, 0.15); p.x += 0.5 * step(1.0, mod(floor(p.y), 2.0));
    vec2 f = fract(p) - 0.5;
    float stein = smoothstep(0.5, 0.43, max(abs(f.x), abs(f.y)));
    float sh = h21(floor(p)), st = h21(floor(p) + 5.3);
    vec3 sf = st < 0.5 ? vec3(0.66, 0.62, 0.55) : st < 0.88 ? vec3(0.6, 0.58, 0.54) : vec3(0.63, 0.55, 0.49);
    d = mix(vec3(0.3, 0.28, 0.25), sf * (0.84 + 0.28 * sh), stein);
    anteil = 0.88; rau = 0.8;
  } else if (klasse == 12.0) { // Klinker im Fischgrät (Johanniskirchhof, Foto: rötlich-violett 154/139/147)
    vec2 q = w / 0.1; float diag = floor((q.x + q.y) / 2.0), lauf = mod(diag, 2.0);
    vec2 p = lauf < 0.5 ? vec2(floor(q.x / 2.0), floor(q.y)) : vec2(floor(q.x), floor(q.y / 2.0));
    vec2 f = lauf < 0.5 ? vec2(fract(q.x / 2.0), fract(q.y)) : vec2(fract(q.x), fract(q.y / 2.0));
    float fuge = step(min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)), 0.06);
    float st = h21(p + lauf * 7.1);
    vec3 sf = st < 0.55 ? vec3(0.64, 0.45, 0.46) : st < 0.85 ? vec3(0.58, 0.48, 0.53) : vec3(0.7, 0.52, 0.47); // Nordseite liegt im Kirchenschatten, deshalb heller als gemessen
    d = mix(sf * (0.85 + 0.25 * h21(p + 3.3)), vec3(0.46, 0.42, 0.41), fuge);
    anteil = 0.9; rau = 0.82;
  } else if (klasse == 4.0 || klasse == 10.0) { // Gras
    d = mix(vec3(0.17, 0.26, 0.09), vec3(0.32, 0.38, 0.14), fbm(w * 1.3)) * (0.85 + 0.3 * h21(floor(w * 30.0)));
    anteil = 0.55;
  } else if (klasse == 5.0) {
    d = mix(vec3(0.08, 0.14, 0.05), vec3(0.18, 0.22, 0.08), fbm(w * 0.8)); anteil = 0.45;
  } else if (klasse == 6.0) {
    d = vec3(0.05, 0.09, 0.09) + 0.03 * fbm(w * 0.5 + vec2(0.0, 0.0)); anteil = 0.6; rau = 0.08;
  } else if (klasse == 8.0) {
    d = vec3(0.45, 0.4, 0.32) * (0.75 + 0.4 * h21(floor(w * 12.0))); anteil = 0.6;
  } else if (klasse == 9.0) {
    d = vec3(0.3, 0.28, 0.26) * (0.7 + 0.5 * h21(floor(w * 14.0))); anteil = 0.6;
  } else if (klasse != 11.0 && luft.g > luft.r * 1.06 && luft.g > luft.b * 1.04) { // grün im Luftbild: Wiese, Hof mit Rasen (nicht unter Straßenbäumen, Klasse 11)
    d = mix(vec3(0.17, 0.26, 0.09), vec3(0.3, 0.36, 0.13), fbm(w * 1.3)); anteil = 0.5;
  } else { // Höfe, Plätze, Einfahrten: Betonplatten
    vec2 p = w / vec2(1.0, 0.5); p.x += 0.5 * step(1.0, mod(floor(p.y), 2.0)); vec2 f = fract(p);
    float fuge = step(min(f.x, f.y), 0.03);
    d = vec3(0.47, 0.45, 0.42) * (0.88 + 0.2 * h21(floor(p))) * (1.0 - 0.35 * fuge); anteil = 0.55;
  }
  anteil *= 1.0 - smoothstep(60.0, 220.0, dist);
  // Luftbild-Helligkeit (Schatten der Bäume, Flecken) etwas auf die Details übertragen
  float hl = dot(luft, vec3(0.3, 0.59, 0.11));
  d *= mix(1.0, clamp(hl * 2.2, 0.55, 1.25), 0.28);
  diffuseColor.rgb = mix(luft, d, anteil);
  bodenRau = rau; bodenAnteil = anteil;
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, bodenRau, bodenAnteil);');
  };
  return m;
}

// ---------------------------------------------------------------------------
// Dächer: Farbe aus dem Luftbild (kräftiger), auf geneigten Flächen Ziegelreihen entlang der Neigung
// ---------------------------------------------------------------------------
function dachMaterial(luft: THREE.Texture | null) {
  const m = new THREE.MeshStandardMaterial({ map: luft ?? undefined, color: luft ? 0xffffff : 0x8a6a5a, roughness: 0.8, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDachW; varying vec3 vDachN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvDachW = (modelMatrix * vec4(transformed, 1.0)).xyz; vDachN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vDachW; varying vec3 vDachN;
float dh(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{
  vec3 n = normalize(vDachN); if (n.y < 0.0) n = -n;
  float steil = 1.0 - smoothstep(0.86, 0.96, n.y);
  vec3 c = diffuseColor.rgb;
  float g = dot(c, vec3(0.3, 0.59, 0.11));
  // Ziegel: Luftbildfarbe kräftiger und wärmer
  vec3 ziegel = clamp(mix(vec3(g), c, 1.45) * vec3(1.08, 0.97, 0.9), 0.0, 1.0);
  vec2 ab = normalize(n.xz + 1e-5);
  vec2 quer = vec2(-ab.y, ab.x);
  float s = dot(vDachW.xz, ab) / max(0.3, n.y), q = dot(vDachW.xz, quer);
  float reihe = floor(s / 0.17), fr = fract(s / 0.17);
  float qq = q / 0.19 + 0.5 * mod(reihe, 2.0), fq = fract(qq);
  float stein = dh(vec2(floor(qq), reihe));
  float fuge = smoothstep(0.0, 0.12, fr) * smoothstep(0.0, 0.06, min(fq, 1.0 - fq));
  vec3 mitZiegel = ziegel * (0.86 + 0.2 * stein) * mix(0.62, 1.0, fuge) * mix(0.9, 1.05, fr);
  float fern = smoothstep(40.0, 140.0, length(vDachW - cameraPosition));
  diffuseColor.rgb = mix(c, mix(mitZiegel, ziegel, fern), steil);
}`);
  };
  m.customProgramCacheKey = () => 'dach1';
  return m;
}

interface Kachel {
  i: number; j: number; gruppe: THREE.Group; stufe: 'klein' | 'gross'; luft?: THREE.Texture;
  boden?: THREE.Mesh; daecher?: THREE.Mesh; schilder?: THREE.Mesh; laedt: boolean;
}

export class Stadt {
  readonly gruppe = new THREE.Group();
  private kacheln = new Map<string, Kachel>();
  private laufend = 0;
  readonly nacht = { value: 0 };
  private wandMat = fassadenMaterial(this.nacht);
  private innenMat = innenMaterial(this.nacht);

  constructor(private gel: Gelaende, private opt: StadtOptionen) {}

  hoehe = (x: number, y: number) => hoeheVon(this.gel, x, y);

  /** Kamera in Datenkoordinaten (x Ost, y Nord) */
  aktualisieren(x: number, y: number) {
    const r = this.opt.radius;
    const wunsch: { i: number; j: number; d: number }[] = [];
    for (let i = 0; i < RASTER.nx; i++) for (let j = 0; j < RASTER.ny; j++) {
      const cx = RASTER.x0 + (i + 0.5) * KACHEL, cy = RASTER.y0 + (j + 0.5) * KACHEL;
      const d = Math.max(0, Math.hypot(cx - x, cy - y) - KACHEL * 0.7);
      if (d < r) wunsch.push({ i, j, d });
    }
    wunsch.sort((a, b) => a.d - b.d);
    for (const w of wunsch) {
      const name = kachelName(w.i, w.j);
      const k = this.kacheln.get(name);
      if (!k && this.laufend < 3) this.laden(w.i, w.j, w.d < this.opt.fein ? 'gross' : 'klein');
      else if (k && !k.laedt && k.stufe === 'klein' && w.d < this.opt.fein && this.laufend < 3) this.verfeinern(k);
    }
    for (const [name, k] of this.kacheln) {
      if (k.laedt) continue;
      const cx = RASTER.x0 + (k.i + 0.5) * KACHEL, cy = RASTER.y0 + (k.j + 0.5) * KACHEL;
      if (Math.hypot(cx - x, cy - y) - KACHEL * 0.7 > r + 200) {
        this.gruppe.remove(k.gruppe);
        k.gruppe.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
        k.luft?.dispose(); (k.boden?.material as THREE.Material | undefined)?.dispose(); (k.daecher?.material as THREE.Material | undefined)?.dispose();
        if (k.schilder) { const sm = k.schilder.material as THREE.MeshStandardMaterial; sm.map?.dispose(); sm.dispose(); }
        this.kacheln.delete(name);
      }
    }
  }

  /** Schilder nachts leuchten lassen (einmal je Bild aufrufen) */
  schilderLicht() {
    const n = this.nacht.value * 0.55;
    for (const k of this.kacheln.values()) if (k.schilder) (k.schilder.material as THREE.MeshStandardMaterial).emissiveIntensity = n;
  }

  get geladen() { return [...this.kacheln.values()].filter((k) => !k.laedt).length; }
  get ladend() { return this.laufend; }

  private async verfeinern(k: Kachel) {
    k.laedt = true; this.laufend++;
    try {
      const t = await ladeTex(`kacheln/${k.i}_${k.j}.jpg`);
      const alt = k.luft;
      k.luft = t; k.stufe = 'gross';
      for (const m of [k.boden, k.daecher]) if (m) { (m.material as THREE.MeshStandardMaterial).map = t; (m.material as THREE.Material).needsUpdate = true; }
      alt?.dispose();
      if (!k.schilder) {
        await schilderLaden();
        const sm = schilderMesh(kachelName(k.i, k.j));
        if (sm) { sm.receiveShadow = this.opt.schatten; k.schilder = sm; k.gruppe.add(sm); }
      }
    } finally { k.laedt = false; this.laufend--; }
  }

  private async laden(i: number, j: number, stufe: 'klein' | 'gross') {
    const name = kachelName(i, j);
    const k: Kachel = { i, j, gruppe: new THREE.Group(), stufe, laedt: true };
    this.kacheln.set(name, k);
    this.laufend++;
    try {
      const [puffer, luft, karte] = await Promise.all([
        fetch(`kacheln/${name}.grk`).then((r) => (r.ok ? grkPuffer(r) : null)),
        ladeTex(`kacheln/${name}${stufe === 'klein' ? '_klein' : ''}.jpg`).catch(() => null),
        ladeTex(`kacheln/${name}_boden.png`, false, true).catch(() => null),
      ]);
      if (!this.kacheln.has(name)) return;
      const x0 = RASTER.x0 + i * KACHEL, y0 = RASTER.y0 + j * KACHEL;
      if (luft) k.luft = luft;
      // Boden
      const n = 51, schritt = KACHEL / (n - 1);
      const pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), idx: number[] = [];
      for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
        const x = x0 + a * schritt, y = y0 + b * schritt, q = b * n + a;
        pos[q * 3] = x; pos[q * 3 + 1] = this.hoehe(x, y); pos[q * 3 + 2] = -y;
        uv[q * 2] = a / (n - 1); uv[q * 2 + 1] = b / (n - 1);
      }
      for (let b = 0; b < n - 1; b++) for (let a = 0; a < n - 1; a++) {
        const q = b * n + a;
        idx.push(q, q + 1, q + n, q + 1, q + n + 1, q + n);
      }
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      bg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      bg.setIndex(idx); bg.computeVertexNormals();
      if (luft && karte) {
        k.boden = new THREE.Mesh(bg, bodenMaterial(luft, karte));
        k.boden.receiveShadow = true;
        k.gruppe.add(k.boden);
      }
      if (puffer) {
        const p = auspacken(puffer);
        const f = p.felder;
        // Wände
        const wg = new THREE.BufferGeometry();
        wg.setAttribute('position', new THREE.BufferAttribute(f.wpos, 3));
        wg.setAttribute('normal', new THREE.BufferAttribute(f.wnor, 3));
        wg.setAttribute('fass', new THREE.BufferAttribute(f.wfass, 3));
        wg.setAttribute('stil', new THREE.BufferAttribute(f.wstil, 4, true));
        wg.setAttribute('art', new THREE.BufferAttribute(f.wart, 1, false));
        wg.setIndex(new THREE.BufferAttribute(f.widx, 1));
        wg.computeBoundingSphere();
        const waende = new THREE.Mesh(wg, this.wandMat);
        waende.castShadow = waende.receiveShadow = this.opt.schatten;
        k.gruppe.add(waende);
        // Innenräume (Erdgeschosse der begehbaren Häuser)
        if (f.ipos && f.ipos.length) {
          const ig = new THREE.BufferGeometry();
          ig.setAttribute('position', new THREE.BufferAttribute(f.ipos, 3));
          ig.setAttribute('normal', new THREE.BufferAttribute(f.inor, 3));
          ig.setAttribute('fass', new THREE.BufferAttribute(f.ifass, 3));
          ig.setAttribute('stil', new THREE.BufferAttribute(f.istil, 4, true));
          ig.setAttribute('art', new THREE.BufferAttribute(f.iart, 1, false));
          ig.setIndex(new THREE.BufferAttribute(f.iidx, 1));
          ig.computeBoundingSphere();
          const innen = new THREE.Mesh(ig, this.innenMat);
          innen.receiveShadow = this.opt.schatten;
          k.gruppe.add(innen);
        }
        // Dächer mit Luftbild
        const dg = new THREE.BufferGeometry();
        dg.setAttribute('position', new THREE.BufferAttribute(f.dpos, 3));
        dg.setAttribute('normal', new THREE.BufferAttribute(f.dnor, 3));
        const duv = new Float32Array((f.dpos.length / 3) * 2);
        for (let q = 0; q < f.dpos.length / 3; q++) {
          duv[q * 2] = (f.dpos[q * 3] - x0) / KACHEL; duv[q * 2 + 1] = (-f.dpos[q * 3 + 2] - y0) / KACHEL;
        }
        dg.setAttribute('uv', new THREE.BufferAttribute(duv, 2));
        dg.setIndex(new THREE.BufferAttribute(f.didx, 1));
        dg.computeBoundingSphere();
        k.daecher = new THREE.Mesh(dg, dachMaterial(luft));
        k.daecher.castShadow = k.daecher.receiveShadow = this.opt.schatten;
        k.gruppe.add(k.daecher);
        // echte Ladenschilder nur in der Nähe (große Stufe)
        if (stufe === 'gross') {
          await schilderLaden();
          const sm = schilderMesh(name);
          if (sm) { sm.receiveShadow = this.opt.schatten; k.schilder = sm; k.gruppe.add(sm); }
        }
      }
      this.gruppe.add(k.gruppe);
    } finally {
      k.laedt = false; this.laufend--;
    }
  }
}
