// Läuft im Bild der Vorschau, nach dem Laden und vor `anfang`. Alles hängt an F.
(async () => {
  const F = window.__film, T = window.THREE, sz = window.probe.szene, haus = sz.vorrat.haus;
  const C = (c) => new T.Color(c);
  // Nacht: Grundschein blau, Mond als Sonne, eigene warme Lampen.
  F.licht = null;
  F.nacht = (o = {}) => {
    F.licht = { tag: 0, luft: '#141d4a', oben: '#6f86e0', unten: '#1c2350', hoch: 0.75, mond: '#9db4ff', mondhell: 0.9, von: null, ...o };
    (F.licht.lampen || []).forEach(([x, y, z, farbe, hell, weit]) => { const p = new T.PointLight(farbe, hell, weit, 1.4); p.position.set(x, y, z); sz.szene.add(p); (F.lampen ??= []).push(p); });
  };
  F.beleuchte = (k) => {
    if (F.licht === null) { F.himmelszelt?.position.copy(k.position); if (F.ohneIch) for (const m of F.welt.menschen) { const g = sz.figuren.gruppeVon(m.id); if (g) g.visible = false; } if (F.ohneWesen) for (const w of sz.auftritte) w.modell.gruppe.visible = false; return; } const l = F.licht;
    if (!F.tage) { F.tage = new Set(); sz.szene.traverse((o) => { for (const m of [o.material].flat()) if (m?.uniforms?.uTag) F.tage.add(m.uniforms.uTag); }); console.log('kam Tage ' + F.tage.size); } for (const u of F.tage) u.value = l.tag;
    sz.himmel.color.set(l.oben); sz.himmel.groundColor.set(l.unten); sz.himmel.intensity = l.hoch; sz.sonne.color.set(l.mond); sz.sonne.intensity = l.mondhell; sz.hintergrund.set(l.luft);
    if (l.von) { sz.sonne.position.set(...l.von); sz.sonne.target.position.set(...(l.auf || [34, 0, 23])); sz.sonne.target.updateMatrixWorld(); }
    F.himmelszelt?.position.copy(k.position);
    if (F.ohneIch) for (const m of F.welt.menschen) { const g = sz.figuren.gruppeVon(m.id); if (g) g.visible = false; }
    if (F.ohneWesen) for (const w of sz.auftritte) w.modell.gruppe.visible = false;
  };
  // Mond und Sterne, weit weg, immer hinter allem.
  F.sterne = (mond) => {
    const g = F.himmelszelt = new T.Group(), n = 420, p = new Float32Array(n * 3); let s = 7; const w = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) { const a = w() * 6.283, h = 0.08 + w() * 1.1; p.set([Math.cos(a) * Math.cos(h) * 190, Math.sin(h) * 190, Math.sin(a) * Math.cos(h) * 190], i * 3); }
    const b = new T.BufferGeometry(); b.setAttribute('position', new T.BufferAttribute(p, 3));
    const st = new T.Points(b, new T.PointsMaterial({ color: '#dfe7ff', size: 2.6, sizeAttenuation: false, depthWrite: false, transparent: true, opacity: 0.85 })); st.renderOrder = -20; g.add(st);
    if (mond) {
      const [r, h, gross] = mond, ort = new T.Vector3(Math.sin(r) * Math.cos(h) * 185, Math.sin(h) * 185, Math.cos(r) * Math.cos(h) * 185);
      for (const [gr, op] of [[gross * 2.6, 0.1], [gross * 1.7, 0.16], [gross, 1]]) { const m = new T.Mesh(new T.CircleGeometry(gr, 48), new T.MeshBasicMaterial({ color: op === 1 ? '#fff6dc' : '#b9c8ff', transparent: op < 1, opacity: op, depthWrite: false })); m.position.copy(ort); m.lookAt(0, 0, 0); m.renderOrder = op === 1 ? -18 : -19; g.add(m); }
    }
    g.traverse((m) => { m.frustumCulled = false; }); sz.szene.add(g);
  };
  // Eine leuchtende Fläche (Fensterlicht, Türspalt).
  F.leuchte = (x, y, z, b, h, farbe = '#ffd98a', dreh = 0, op = 1) => { const m = new T.Mesh(new T.PlaneGeometry(b, h), new T.MeshBasicMaterial({ color: farbe, side: T.DoubleSide, transparent: op < 1, opacity: op, depthWrite: op === 1, toneMapped: false })); m.position.set(x, y, z); m.rotation.y = dreh; sz.szene.add(m); return m; };
  // Weicher Lichtschein (immer zur Kamera) und Lichtkegel nach unten.
  F.schein = (x, y, z, gross, farbe = '#ffc873', op = 0.6) => { if (!F.scheinbild) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), v = g.createRadialGradient(64, 64, 2, 64, 64, 64); v.addColorStop(0, 'rgba(255,255,255,1)'); v.addColorStop(0.25, 'rgba(255,255,255,.45)'); v.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = v; g.fillRect(0, 0, 128, 128); F.scheinbild = new T.CanvasTexture(c); }
    const s = new T.Sprite(new T.SpriteMaterial({ map: F.scheinbild, color: farbe, transparent: true, opacity: op, depthWrite: false, blending: T.AdditiveBlending })); s.position.set(x, y, z); s.scale.set(gross, gross, 1); sz.szene.add(s); return s; };
  F.kegel = (x, y, z, hoch, unten, farbe = '#ffc873', op = 0.13, oben = 0.5) => { const g = new T.CylinderGeometry(oben, unten, hoch, 32, 1, true), n = g.attributes.position.count, f = new Float32Array(n * 3), c = C(farbe); for (let i = 0; i < n; i++) { const a = g.attributes.position.getY(i) > 0 ? 1 : 0.05; f.set([c.r * a, c.g * a, c.b * a], i * 3); } g.setAttribute('color', new T.BufferAttribute(f, 3));
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: op, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending })); m.position.set(x, y - hoch / 2, z); sz.szene.add(m); return m; };
  F.laterne = (x, z, hell = 130) => { F.schein(x, 12, z, 11, '#ffc873', 0.55); if (!F.ohneKegel) F.kegel(x, 11.9, z, 11.9, 6.5); const p = new T.PointLight('#ffbf66', hell, 30, 1.5); p.position.set(x, 10.6, z); sz.szene.add(p); return p; };
  // Bild auf eine Fläche: male(ctx, b, h)
  F.tafel = (x, y, z, b, h, px, male, o = {}) => {
    const c = document.createElement('canvas'); c.width = Math.round(px * b / h); c.height = px; const g = c.getContext('2d'), tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8;
    male(g, c.width, c.height, 0); const m = new T.Mesh(new T.PlaneGeometry(b, h), new (o.basis ? T.MeshBasicMaterial : T.MeshLambertMaterial)({ map: tx, transparent: !!o.klar, side: T.DoubleSide, polygonOffset: !!o.klar, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.position.set(x, y, z); m.rotation.set(o.neig || 0, o.dreh || 0, o.roll || 0); m.receiveShadow = !o.basis; sz.szene.add(m);
    m.neu = (f) => { male(g, c.width, c.height, f); tx.needsUpdate = true; }; return m;
  };
  F.kasten = (x, y, z, b, h, t, farbe, dreh = 0) => { const m = new T.Mesh(new T.BoxGeometry(b, h, t), new T.MeshLambertMaterial({ color: farbe })); m.position.set(x, y, z); m.rotation.y = dreh; m.castShadow = m.receiveShadow = true; sz.szene.add(m); return m; };
  // Zusätzliche Figuren, frei von den Regeln: { gruppe, zustand(name, tempo) }
  const mod = window.SPIEL; F.leute = [];
  F.figur = (skin, x, y, z, w = 0) => { const f = mod.baueMensch({ farbe: skin, guete: 'hoch' }); f.gruppe.position.set(x, y, z); f.gruppe.rotation.y = w; sz.szene.add(f.gruppe); F.leute.push(f); return f; };
  // Zweite, freie Bühne: ein Alien, das nur uns gehorcht. lage(x,z,w): wo es steht und wohin es schaut (w=0: nach +z).
  const amod = window.SPIEL; F.wesen = [];
  F.alien = (nr = 0) => { const a = amod.baueAlien({ guete: 'hoch', nr }); sz.szene.add(a.gruppe); F.wesen.push(a);
    // Es läuft in seinem eigenen Raum; `stelle` schiebt und dreht diesen Raum so, dass es bei x, z steht und nach w schaut.
    a.stelle = (x, z, w = 0, y = 0) => { const o = a.ort, g = a.gruppe, r = w - o.winkel, c = Math.cos(r), s = Math.sin(r); g.rotation.y = r; g.position.set(x - (o.x * c + o.z * s), y, z - (-o.x * s + o.z * c)); g.updateMatrixWorld(true); };
    const da = new T.Vector3(); a.zu = (x, y, z) => { a.gruppe.updateMatrixWorld(true); const v = a.gruppe.worldToLocal(da.set(x, y, z)); return { x: v.x, y: v.y, z: v.z }; };
    a.schau = (x, y, z) => a.blick(a.zu(x, y, z)); a.greif = (x, y, z, griff = 0, mehr) => a.hand(a.zu(x, y, z), griff, mehr); return a; };
  // Käferstadt und Wanne: sonst zeigte das Spiel nur, was SEINE Kamera sieht
  const schar = globalThis.SPIEL_SCHAR; if (schar) { const z0 = schar.zeige.bind(schar); schar.zeige = (alle, sch, auge, kegel) => { const l = F.kam ? F.kam(F.t, {}) : null; z0(alle, sch, l ? new T.Vector3(l.x - 10.5, l.y + 0.9, l.z - 57.5) : auge, { intersectsSphere: () => true }, 99, 99); }; }
  F.kaefer = () => globalThis.SPIEL_LEBEN?.alle || [];
  F.lampe = (x, y, z, farbe = '#ffb866', hell = 60, weit = 25) => { const p = new T.PointLight(farbe, hell, weit, 1.5); p.position.set(x, y, z); sz.szene.add(p); return p; };
  F.nachher = (t, dt) => { for (const f of F.leute) f.aktualisieren(dt); for (const a of F.wesen) a.aktualisieren(dt); };
  F.lauf = (f, x, y, z, w, tempo) => { f.gruppe.position.set(x, y, z); f.gruppe.rotation.y = w; f.zustand(tempo > 0 ? 'laufen' : 'stehen', tempo); };
  F.h = (a, b) => Math.sin(F.t * a) * 0.5 + Math.sin(F.t * b + 1) * 0.5;
  // Comic-Umriss um ein eigenes Teil
  F.umriss = (m, dick = 0.03) => { const g = m.geometry.clone(), p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * dick, p.getY(i) + n.getY(i) * dick, p.getZ(i) + n.getZ(i) * dick); m.add(new T.Mesh(g, new T.MeshBasicMaterial({ color: '#1c1a26', side: T.BackSide }))); return m; };
  // Staubwolke wie im Spiel: puff(t) mit t ab dem Aufschlag
  F.puff = (x, y, z, n = 12, weit = 2.4, gross = .42, farbe = '#f3ead2') => { let s = 7; const w = () => (s = (s * 16807) % 2147483647) / 2147483647, l = []; for (let i = 0; i < n; i++) { const geo = new T.IcosahedronGeometry(1, 2), P = geo.attributes.position, o = w() * 9; for (let j = 0; j < P.count; j++) { const X = P.getX(j), Y = P.getY(j), Z = P.getZ(j), q = .82 + .26 * Math.abs(Math.sin(X * 3.1 + o) * Math.cos(Y * 2.7 - o) + Math.sin(Z * 3.3 + o * 2) * .6); P.setXYZ(j, X * q, Y * q * .85, Z * q); } geo.computeVertexNormals(); const m = F.umriss(new T.Mesh(geo, new T.MeshLambertMaterial({ color: '#fff8ea', emissive: '#8f8a7c' })), .05), a = i / n * 6.283 + w() * .5; m.userData = { a, v: .6 + w() * .6, g: gross * (.3 + w() * .5), h: w() * .9 }; m.visible = false; sz.szene.add(m); l.push(m); }
    return (t) => { for (const m of l) { const { a, v, g, h } = m.userData, e = 1 - Math.exp(-5 * Math.max(0, t)), k = t < 0 || t > .95 ? 0 : t < .1 ? t / .1 : 1 - Math.pow((t - .1) / .85, 2); m.visible = k > .01; m.scale.setScalar(Math.max(.001, g * k * (0.7 + e * .5))); m.position.set(x + Math.cos(a) * weit * v * e, y + g * .5 + h * e * 1.1, z + Math.sin(a) * weit * v * e); } }; };
  // Lichtstrahl von a nach b
  F.strahl = (a, b, r0, r1, farbe = '#fff0c4', op = .22) => { const A = new T.Vector3(...a), B = new T.Vector3(...b), l = A.distanceTo(B), m = new T.Mesh(new T.CylinderGeometry(r0, r1, l, 20, 1, true), new T.MeshBasicMaterial({ color: farbe, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); m.position.copy(A).add(B).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), A.clone().sub(B).normalize()); m.renderOrder = 20; sz.szene.add(m); return m; };
  // Vase mit Blume; der Nullpunkt ist ihr Fuß
  F.vase = (x, y, z, k = 1) => { const g = new T.Group(), P = [[.34, 0], [.38, .06], [.5, .35], [.62, .8], [.6, 1.15], [.42, 1.55], [.27, 1.8], [.27, 2.0], [.4, 2.2]].map(([r, h]) => new T.Vector2(r, h));
    const koerper = new T.Mesh(new T.LatheGeometry(P, 20), new T.MeshLambertMaterial({ color: '#4f8fd0', side: T.DoubleSide })); F.umriss(koerper, .045); g.add(koerper);
    for (const [r, h0, f] of [[.615, .62, '#fff6e6'], [.625, .95, '#ffd35a'], [.39, 1.6, '#fff6e6']]) { const b = new T.Mesh(new T.CylinderGeometry(r * (h0 > 1.5 ? .8 : .985), r * (h0 > 1.5 ? 1 : 1.0), .16, 20, 1, true), new T.MeshLambertMaterial({ color: f, side: T.DoubleSide })); b.position.y = h0 + .08; b.scale.setScalar(1.02); g.add(b); }
    for (const [dx, dz, hh, f] of [[0, 0, 1.25, '#e2574c'], [.28, .1, .95, '#ffb52e'], [-.3, .05, .85, '#b86bd6']]) { const st = new T.Mesh(new T.CylinderGeometry(.035, .035, hh, 6), new T.MeshLambertMaterial({ color: '#3f8f4f' })); st.position.set(dx * .5, 2.1 + hh / 2, dz * .5); st.rotation.z = -dx * .9; g.add(st); const bl = new T.Group(); bl.position.set(dx * 1.6, 2.1 + hh, dz * 1.6); for (let i = 0; i < 6; i++) { const q = F.umriss(new T.Mesh(new T.SphereGeometry(.17, 10, 8), new T.MeshLambertMaterial({ color: f })), .03); q.position.set(Math.cos(i * 1.047) * .2, Math.sin(i * 1.047) * .2, 0); bl.add(q); } const mi = new T.Mesh(new T.SphereGeometry(.15, 10, 8), new T.MeshLambertMaterial({ color: '#ffe9a0' })); mi.position.z = .08; bl.add(mi); g.add(bl); }
    g.scale.setScalar(k); g.position.set(x, y, z); g.traverse((o) => { o.castShadow = true; }); sz.szene.add(g); return g; };
  // Scherben: scherben(t) mit t ab dem Aufschlag
  F.scherben = (x, y, z, n = 30) => { let s = 11; const w = () => (s = (s * 16807) % 2147483647) / 2147483647, l = [], F3 = ['#4f8fd0', '#4f8fd0', '#3f78b8', '#fff6e6', '#ffd35a'];
    for (let i = 0; i < n; i++) { const r = .14 + w() * .34, sh = new T.Shape(); const e = 3 + (i % 3); for (let j = 0; j < e; j++) { const a = j / e * 6.283 + w() * .6, q = r * (.7 + w() * .6); j ? sh.lineTo(Math.cos(a) * q, Math.sin(a) * q) : sh.moveTo(Math.cos(a) * q, Math.sin(a) * q); } const m = F.umriss(new T.Mesh(new T.ExtrudeGeometry(sh, { depth: .07, bevelEnabled: false }), new T.MeshLambertMaterial({ color: F3[i % 5] })), .035), a = w() * 6.283, v = 1.6 + w() * 5.2; m.userData = { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 4 + w() * 7, rx: w() * 14 - 7, ry: w() * 14 - 7, e0: w() * 6 }; m.visible = false; m.castShadow = true; sz.szene.add(m); l.push(m); }
    return (t) => { for (const m of l) { m.visible = t >= 0; if (t < 0) continue; const u = m.userData, land = (2 * u.vy) / 24, q = Math.min(t, land), nach = Math.max(0, t - land), rutsch = (1 - Math.exp(-6 * nach)) / 6 * .5; m.position.set(x + u.vx * (q * .75 + rutsch), y + .05 + Math.max(0, u.vy * q - 12 * q * q), z + u.vz * (q * .75 + rutsch)); const fl = nach > 0 ? Math.exp(-12 * nach) : 1; m.rotation.set(-Math.PI / 2 + Math.sin(u.rx * q + u.e0) * fl * 1.5, Math.sin(u.ry * q) * fl, u.e0 + u.ry * q); } }; };
  // Festgehaltenes freies Alien: steht bei x, z und schaut nach w, die Hand geht, wohin man will
  F.steh = (w, x, z, r, hand, griff = 0, mehr) => { w.stelle(x, z, r); if (hand) w.greif(...hand, griff, mehr); else w.hand(null, 0); };
  F.ruck = (t, t0, k = .25) => { const d = t - t0; return d < 0 || d > .6 ? 0 : k * Math.exp(-7 * d) * Math.sin(d * 62); };
  F.stufe = (a, b, t) => F.weich((t - a) / (b - a));
})()
