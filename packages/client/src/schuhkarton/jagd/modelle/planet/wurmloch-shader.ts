/**
 * Das Programm zum Wurmloch: ein Netz, ein Aufruf. `aTeil` sagt, was eine Ecke ist: 0 die Fläche vor der Scheibe (Strudel, Sterne, Schein), 1 der Ring, 2 seine Marken.
 * Gerechnet wird in Ringhalbmessern um seine Mitte, x nach rechts für den, der davorsteht. Alles in einem, damit es am alten Handy bei einem Aufruf bleibt.
 */
export const LOCH_ECKEN = /* glsl */ `
attribute float aTeil;
uniform float uRing, uDa, uPuls;
varying vec2 vP; varying float vTeil; varying vec3 vN, vAuge;
void main() {
  vec3 p = position, n = normal;
  if (aTeil > 0.5) {
    // Der Ring dreht sich mit dem Finger; noch nicht da, ist er nur ein Strich.
    float c = cos(-uRing), s = sin(-uRing);
    p.xy = mat2(c, s, -s, c) * p.xy; n.xy = mat2(c, s, -s, c) * n.xy;
    p.xy *= mix(1.35, 1.0, uDa) * (1.0 + uPuls);
    p.z -= (1.0 - uDa) * 0.6;
  }
  vP = position.xy; vTeil = aTeil; vN = normalize(mat3(modelMatrix) * n);
  vec4 w = modelMatrix * vec4(p, 1.0);
  vAuge = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const LOCH_PUNKTE = /* glsl */ `
uniform float uZeit, uOffen, uNaht, uDa, uFrei, uSterne, uStern, uSitzt, uSperre, uNah, uSumm, uWeg;
uniform vec3 uFarbe, uBild;
varying vec2 vP; varying float vTeil; varying vec3 vN, vAuge;
float h1(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float strecke(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
/** Die fünf Zacken, wie sie in den Büchern stehen: weniger als 0 heißt drinnen. */
float zacken(vec2 p, float r) { float w = atan(p.x, p.y), k = 6.2831853 / 5.0; w = mod(w + k * 0.5, k) - k * 0.5; p = length(p) * vec2(abs(sin(w)), cos(w)); vec2 a = vec2(0.0, r), b = r * 0.45 * vec2(sin(k * 0.5), cos(k * 0.5)); vec2 e = b - a, q = p - a; return dot(q, normalize(vec2(-e.y, e.x))) ; }
/** Was man hindurch sieht: eine Wiese auf einer kleinen runden Welt, darüber ihr Himmel. Gemalt wie das Haus, in Flächen mit einem Strich dazwischen. */
vec3 drueben(vec2 q) {
  float rand = -0.12 - 0.34 * q.x * q.x;
  vec3 himmel = mix(vec3(0.99, 0.86, 0.66), vec3(0.34, 0.62, 0.9), smoothstep(-0.2, 0.75, q.y));
  himmel = mix(himmel, vec3(0.16, 0.14, 0.4), smoothstep(0.6, 1.25, q.y));
  float sonne = length(q - vec2(-0.42, 0.34));
  himmel = mix(himmel, vec3(1.0, 0.95, 0.72), smoothstep(0.17, 0.15, sonne)); himmel += vec3(0.25, 0.18, 0.05) * exp(-sonne * 4.0);
  // Zwei Hügel und die Wiese davor.
  float h = rand + 0.16 * exp(-pow((q.x - 0.45) * 3.2, 2.0)) + 0.1 * exp(-pow((q.x + 0.5) * 4.0, 2.0));
  vec3 f = q.y < h ? vec3(0.36, 0.62, 0.4) : himmel;
  float halm = h2(floor(vec2(q.x * 26.0, q.y * 9.0)));
  if (q.y < rand) { f = mix(vec3(0.44, 0.74, 0.34), vec3(0.3, 0.58, 0.28), step(0.62, halm)); f *= 1.0 - 0.25 * smoothstep(-0.3, -1.1, q.y); }
  // Blumen, nach vorn größer.
  float tief = clamp((rand - q.y) * 1.6, 0.05, 1.0); vec2 g = vec2(q.x / (0.12 + 0.24 * tief), q.y / (0.1 + 0.1 * tief)), z = floor(g), m = fract(g) - 0.5;
  if (q.y < rand - 0.05 && h2(z) > 0.72) { float d = length(m - 0.25 * (vec2(h2(z + 3.0), h2(z + 7.0)) - 0.5)); f = mix(f, d < 0.09 ? vec3(0.99, 0.8, 0.25) : h2(z + 1.0) > 0.5 ? vec3(0.97, 0.5, 0.62) : vec3(1.0), smoothstep(0.24, 0.2, d)); }
  f = mix(f, vec3(0.14, 0.15, 0.2), smoothstep(0.022, 0.012, abs(q.y - h)) * 0.8 * step(rand, h)); f = mix(f, vec3(0.14, 0.15, 0.2), smoothstep(0.022, 0.012, abs(q.y - rand)) * 0.8);
  return f;
}
void main() {
  vec3 farbe = vec3(0.0); float deckt = 0.0, l = length(vP), w = atan(vP.x, vP.y);
  vec3 eis = vec3(0.45, 0.95, 1.0), lila = vec3(0.66, 0.36, 1.0);
  if (vTeil > 0.5) {
    if (uDa <= 0.01 || uWeg > h2(gl_FragCoord.xy)) discard;
    // Dunkles Metall mit Sternenstaub darin, der wandert.
    float hell = 0.5 + 0.5 * vN.y, kante = abs(dot(vN, vAuge));
    vec3 metall = mix(vec3(0.05, 0.045, 0.1), vec3(0.15, 0.14, 0.25), smoothstep(0.35, 0.95, hell));
    float staub = step(0.965, h2(floor(vec2(w * 42.0 + uZeit * 0.35, l * 60.0))));
    metall += staub * mix(eis, vec3(1.0), 0.5);
    if (vTeil > 1.5) metall = mix(vec3(0.9, 0.5, 0.08), vec3(1.0, 0.72, 0.2), smoothstep(0.3, 0.8, hell));
    metall = mix(metall, vec3(0.96, 0.25, 0.2), uSumm * 0.55);
    farbe = mix(vec3(0.02, 0.018, 0.03), metall, smoothstep(0.22, 0.34, kante)); deckt = 1.0;
    gl_FragColor = vec4(farbe, 1.0);
    #include <colorspace_fragment>
    return;
  }
  // ---------------------------------------------------------------- Der Strudel im Ring
  float weit = 0.97 * uOffen, wackelt = 0.02 * sin(w * 5.0 + uZeit * 2.3) * (1.0 - uSperre);
  if (l < weit + wackelt && uOffen > 0.01) {
    float u = l / (weit + wackelt);
    // Wie durch eine Kugel aus Glas: In der Mitte ruhig, zum Rand hin krümmt sich alles und dreht sich mit.
    float biegt = pow(u, 5.0), dreht = w + biegt * (2.4 + 0.5 * sin(uZeit * 0.6)) + 0.05 * sin(uZeit * 0.5), zieht = u * (0.9 + 1.5 * u * u * u);
    farbe = drueben(vec2(sin(dreht), cos(dreht)) * zieht);
    float arme = w * 2.0 + log(max(u, 0.02)) * 7.0 - uZeit * 1.5, licht = pow(0.5 + 0.5 * sin(arme), 3.0) + 0.5 * pow(0.5 + 0.5 * sin(arme * 2.5 + 1.3), 8.0);
    vec3 strudel = mix(vec3(0.09, 0.05, 0.24), mix(lila, eis, 0.5 + 0.5 * sin(w * 3.0 + uZeit * 0.7)), licht);
    strudel += step(0.975, h2(floor(vec2((w + u * 3.0 - uZeit * 0.25) * 16.0, u * 22.0)))) * 0.9;
    farbe = mix(farbe, strudel, smoothstep(0.5, 0.86, u));
    farbe = mix(farbe, vec3(0.98), smoothstep(0.95, 1.0, u) * 0.7);
    // Steht die Zeit im Kasten falsch, ist darin nur noch Rauschen.
    farbe = mix(farbe, mix(vec3(0.2, 0.03, 0.05), vec3(0.95, 0.3, 0.2), h2(floor(vP * 26.0) + floor(uZeit * 9.0))), uSperre * 0.85);
    deckt = 1.0;
  }
  // Noch nicht offen: Im Glas knistert es ein wenig, sobald der Ring daran hängt.
  if (deckt < 0.5 && l < 0.97) { float k = uDa * (0.16 + 0.08 * sin(uZeit * 3.0 + l * 9.0)); farbe = mix(lila, vec3(0.9, 0.2, 0.15), uSperre); deckt = k * smoothstep(0.2, 0.97, l); }
  // Der Lichtfaden: ein Stern, Stich für Stich gezogen.
  if (uNaht > 0.0 && l < 1.02) {
    float d = 9.0; for (int i = 0; i < 5; i++) { if (float(i) >= uNaht * 5.0) break; float a = float(i) * 2.5132741, b = a + 2.5132741; vec2 von = 0.95 * vec2(sin(a), cos(a)), bis = 0.95 * vec2(sin(b), cos(b)); d = min(d, strecke(vP, von, mix(von, bis, clamp(uNaht * 5.0 - float(i), 0.0, 1.0)))); }
    float f = smoothstep(0.05, 0.035, d); farbe = mix(farbe, vec3(0.1, 0.09, 0.14), f * 0.9); deckt = max(deckt, f);
    f = smoothstep(0.034, 0.02, d); farbe = mix(farbe, vec3(1.0, 0.72, 0.98), f); farbe += vec3(1.0, 0.4, 0.9) * exp(-d * 16.0) * 0.5; deckt = max(deckt, exp(-d * 16.0) * 0.5);
  }
  // ---------------------------------------------------------------- Um den Ring herum
  if (l > 0.95) {
    float s = exp(-max(l - 1.05, 0.0) * 5.5) * smoothstep(1.62, 1.4, l);
    // Ohne Ring zeigt ein gestrichelter Kreis in der Farbe des Ausgangs, wohin er gehört.
    float strich = smoothstep(0.045, 0.03, abs(l - 1.0)) * step(0.45, fract(w * 2.5464791 + uZeit * 0.15));
    farbe = mix(farbe, mix(uFarbe, vec3(0.95, 0.2, 0.15), uSperre), uFrei); deckt = max(deckt, uFrei * max(s * (0.5 + 0.14 * sin(uZeit * 2.2)), strich * (1.0 - uDa)));
    // Staub, den es hineinzieht, wenn jemand davorsteht.
    if (uNah > 0.01) for (int i = 0; i < 14; i++) {
      float n = float(i), t = fract(uZeit * (0.3 + 0.25 * h1(n)) + h1(n + 9.0)), r = mix(1.58, 0.9, t * t), a = h1(n + 3.0) * 6.2831853 + t * 2.6; vec2 o = r * vec2(sin(a), cos(a));
      float d = length(vP - o), f = smoothstep(0.035, 0.012, d) * uNah * sin(t * 3.14159); farbe = mix(farbe, mix(vec3(1.0), eis, h1(n + 5.0)), f); deckt = max(deckt, f);
    }
    // Die drei Sterne, denen die Marken folgen müssen.
    if (uStern > 0.01) for (int i = 0; i < 3; i++) {
      float a = uSterne + (i == 0 ? uBild.x : i == 1 ? uBild.y : uBild.z); vec2 o = 1.34 * vec2(sin(a), cos(a)), q = vP - o;
      float c = cos(uZeit * 1.3), e = sin(uZeit * 1.3), d = zacken(mat2(c, e, -e, c) * q, 0.17); vec3 gold = mix(vec3(1.0, 0.86, 0.3), vec3(0.55, 1.0, 0.6), uSitzt);
      float schein = exp(-length(q) * 9.0) * 0.7 * uStern; farbe = mix(farbe, gold, schein); deckt = max(deckt, schein);
      float f = smoothstep(0.045, 0.03, d) * uStern; farbe = mix(farbe, vec3(0.1, 0.09, 0.14), f); deckt = max(deckt, f);
      f = smoothstep(0.012, -0.004, d) * uStern; farbe = mix(farbe, gold, f); deckt = max(deckt, f);
    }
  }
  deckt *= 1.0 - uWeg;
  if (deckt < 0.01) discard;
  gl_FragColor = vec4(farbe, deckt);
  #include <colorspace_fragment>
}`;
