'use strict';
// ===== Tune Island – 3D-biler bygget af en opskrift (car.body) + udseende (looks) + skader =====
// Bilen vender med næsen mod +z og venstre side mod +x, y er op; (0,0,0) = midt under bilen på jorden.
// Karrosseriet "loftes": tværsnit (6 punkter) langs bilen, hvor næse-/haleform og hjulkasser bestemmer højderne.
// Kabinen er et skråt "telt" i bilens farve med glasflader lagt udenpå. Skader trykker karrosseriets punkter ind.

const CM_GEO = {};
const cmGeo = (k, f) => CM_GEO[k] || (CM_GEO[k] = f());
const cmClamp = (v, a, b) => v < a ? a : v > b ? b : v;
const cmSstep = (a, b, x) => { const t = cmClamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const cmHash = (x, y, z) => { const s = Math.sin(Math.round(x * 1000) * 12.9898 + Math.round(y * 1000) * 78.233 + Math.round(z * 1000) * 37.719) * 43758.5453; return s - Math.floor(s); };
const cmM4 = (x, y, z, rx, ry, rz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(1, 1, 1));
let CM_FLAT_DECALS = false;                         // snap3d (SVG kan ikke vise tekstur): tekst-mærker tegnes som flade farver

// flere geometrier → én (uden index, med flade normaler)
function cmMerge(parts) {
  const pos = [], v = new THREE.Vector3();
  for (const { g, m } of parts) {
    const gg = g.index ? g.toNonIndexed() : g, a = gg.attributes.position;
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.computeVertexNormals();
  return out;
}
// "loft": ringe af punkter [x,y,z] (samme antal i hver) forbindes; enderne lukkes. Trekanterne vendes, så de peger væk fra midten.
function cmLoft(rings) {
  const pos = [], n = rings[0].length;
  const cen = rings.map(r => { const c = [0, 0, 0]; for (const p of r) { c[0] += p[0] / n; c[1] += p[1] / n; c[2] += p[2] / n; } return c; });
  const tri = (a, b, c, o) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const mx = (a[0] + b[0] + c[0]) / 3 - o[0], my = (a[1] + b[1] + c[1]) / 3 - o[1], mz = (a[2] + b[2] + c[2]) / 3 - o[2];
    if (nx * mx + ny * my + nz * mz < 0) pos.push(...a, ...c, ...b); else pos.push(...a, ...b, ...c);
  };
  for (let i = 0; i + 1 < rings.length; i++) {
    const A = rings[i], B = rings[i + 1], o = [(cen[i][0] + cen[i + 1][0]) / 2, (cen[i][1] + cen[i + 1][1]) / 2, (cen[i][2] + cen[i + 1][2]) / 2];
    for (let k = 0; k < n; k++) { const k2 = (k + 1) % n; tri(A[k], A[k2], B[k2], o); tri(A[k], B[k2], B[k], o); }
  }
  for (const [i, j] of [[0, 1], [rings.length - 1, rings.length - 2]]) {
    const Rg = rings[i], c = cen[i], o = cen[j];
    for (let k = 0; k < n; k++) tri(c, Rg[k], Rg[(k + 1) % n], o);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// ---------- mål ----------
const CM_NOSE = { box: [0.32, 0.9, 1], wedge: [0.95, 0.4, 1], round: [0.85, 0.5, 2], van: [0.45, 0.92, 1], truck: [0.25, 0.97, 1] };   // [længde, højde-andel forrest, kurve]
const CM_TAIL = { notch: [0.25, 0.92, 1], hatch: [0.18, 0.95, 1], fast: [0.4, 0.84, 1], round: [0.75, 0.55, 2], van: [0.12, 0.97, 1], bed: [0.15, 1, 1] };
function carDims(car, looks) {
  const B = car.body, L = B.L, W = B.W, H = B.H, lift = B.lift || 0, wide = looks.kit === 'wide';
  const wr = lift ? 0.44 : cmClamp(0.27 + 0.05 * H, 0.31, 0.37);
  const gc = 0.14 + lift;
  const hf = B.nose === 'van' ? 0.42 : B.nose === 'truck' ? 0.52 : H < 1.3 ? 0.62 : 0.56;
  const belt = Math.max(gc + (H - gc) * hf, 2 * wr + 0.1);
  const ww = 0.23 + (wide ? 0.04 : 0);
  const w = W / 2 - 0.015 + (wide ? 0.06 : 0);
  const track = W / 2 - ww / 2 - 0.035 + (wide ? 0.07 : 0);
  const zF = L / 2 - Math.max(0.72, L * 0.185), zR = -L / 2 + Math.max(0.7, L * 0.175);
  const nose = CM_NOSE[B.nose] || CM_NOSE.box, tail = CM_TAIL[B.tail] || CM_TAIL.notch;
  const nl = nose[0] * (B.nose === 'van' ? 1 : L / 4.4), tl = tail[0] * L / 4.4;
  return { L, W, H, wr, gc, belt, ww, w, track, zF, zR, wide, nose, tail, nl, tl, aw: wr * 1.18, archTop: 2 * wr + 0.04 };
}
function cmTop(D, z) {
  const { L, belt, gc, nose, tail, nl, tl } = D;
  if (z > L / 2 - nl) { const s = (z - (L / 2 - nl)) / nl; return belt - (belt - (gc + (belt - gc) * nose[1])) * Math.pow(s, nose[2]); }
  if (z < -L / 2 + tl) { const s = ((-L / 2 + tl) - z) / tl; return belt - (belt - (gc + (belt - gc) * tail[1])) * Math.pow(s, tail[2]); }
  return belt;
}
function cmBottom(D, z) {
  const { L, gc, aw, archTop } = D;
  let y = gc + (Math.abs(z) > L / 2 - 0.22 ? 0.06 : 0);
  for (const za of [D.zF, D.zR]) { const d = Math.abs(z - za); if (d < aw) y = Math.max(y, gc + (archTop - gc) * (1 - (d / aw) ** 2)); }
  return Math.min(y, cmTop(D, z) - 0.07);
}

// ---------- materialer ----------
const CM_GLASS = { none: '#2c3c4c', light: '#1d2833', dark: '#0b0f14' };
function cmLambert(c) { return new THREE.MeshLambertMaterial({ color: c, flatShading: true }); }
function cmPaintMat(looks) {
  const f = looks.paint;
  if (f === 'matte') return new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  return new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: { gloss: 55, metallic: 35, pearl: 90, chameleon: 70 }[f] || 55,
    specular: new THREE.Color({ gloss: '#444444', metallic: '#8a8a8a', pearl: '#bbbbbb', chameleon: '#777777' }[f] || '#444444') });
}
// farve for et punkt på lakken (to-farvet, metallic-korn, perlemor, kameleon)
function cmPaintAt(car, looks, D, x, y, z, base, tone) {
  const c = base.clone();
  if (tone && (z > -0.12 * D.L + (y - D.belt) * 0.6 || y > D.belt + 0.05)) c.copy(tone);
  const f = looks.paint;
  if (f === 'metallic') c.multiplyScalar(0.92 + 0.16 * cmHash(x, y, z));
  else if (f === 'pearl') c.lerp(new THREE.Color('#ffffff'), cmClamp((y - D.gc) / (D.H - D.gc), 0, 1) * 0.18);
  else if (f === 'chameleon') c.setHSL(((0.78 + z / D.L * 0.4 + y * 0.12) % 1 + 1) % 1, 0.75, 0.42);
  return c;
}
function cmColorize(geo, car, looks, D, base, tone) {
  const a = geo.attributes.position, col = new Float32Array(a.count * 3);
  for (let i = 0; i < a.count; i++) {
    const c = cmPaintAt(car, looks, D, a.getX(i), a.getY(i), a.getZ(i), base, tone);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
}
// tekst-mærke (CanvasTexture; i Node/SVG bare en flad farve)
const CM_TEX = {};
function cmTextMat(text, fg, bg, flat) {
  if (CM_FLAT_DECALS) return new THREE.MeshBasicMaterial({ color: flat || bg || fg, transparent: !bg && !flat, opacity: bg || flat ? 1 : 0 });
  const key = text + '|' + fg + '|' + bg;
  if (!CM_TEX[key]) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    const g = cv.getContext('2d');
    if (g && g.fillText) {
      if (bg) { g.fillStyle = bg; g.fillRect(0, 0, 256, 64); }
      g.fillStyle = fg; g.font = 'bold 40px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, 128, 34, 240);
    }
    CM_TEX[key] = new THREE.CanvasTexture(cv);
  }
  return new THREE.MeshBasicMaterial({ map: CM_TEX[key], transparent: !bg, depthWrite: !!bg });
}
const CM_STICKERS = { turbofox: ['TURBOFOX', '#ff8a1e', '#111111'], apexowl: ['APEX OWL', '#ffffff', '#2a3fa8'], sideways: ['SIDEWAYS CO.', '#111111', '#f2d230'],
  raven: ['REDLINE RAVEN', '#ff2a2a', '#0d0d0d'], island: ['ISLAND SPEED', '#ffffff', '#16a3a8'], boost: ['BOOST BROS', '#ffffff', '#d81b60'] };
const CM_RIMCOL = { silver: '#c9ced4', black: '#1d1f22', white: '#f2f2f2', bronze: '#9a6b35', gold: '#d4a92a', red: '#c4161c' };

// ---------- hjul ----------
function cmWheel(D, looks, side, lite) {
  const pivot = new THREE.Group(), spin = new THREE.Group();
  pivot.add(spin);
  const r = D.wr, w = D.ww;
  const tire = new THREE.Mesh(cmGeo('tire' + r.toFixed(3) + w, () => new THREE.CylinderGeometry(r, r, w, 14).rotateZ(Math.PI / 2)), cmLambert('#17181a'));
  spin.add(tire);
  const style = lite ? 'stock' : looks.rims || 'stock', rc = CM_RIMCOL[looks.rimColor] || CM_RIMCOL.silver;
  const face = side * (w / 2 + 0.006), rr = r * (style === 'deep' ? 0.7 : 0.64);
  const rim = new THREE.Mesh(cmGeo('rim' + rr.toFixed(3), () => new THREE.CylinderGeometry(rr, rr, 0.02, style === 'stock' ? 8 : 14).rotateZ(Math.PI / 2)),
    cmLambert(style === 'stock' ? '#b9bec5' : style === 'deep' ? '#2a2c30' : rc));
  rim.position.x = face; spin.add(rim);
  if (style !== 'stock') {
    const n = { '5spoke': 5, mesh: 10, deep: 6, turbine: 8, split: 12 }[style] || 5, parts = [];
    const sw = { '5spoke': 0.07, mesh: 0.025, deep: 0.05, turbine: 0.06, split: 0.03 }[style] || 0.05;
    const box = new THREE.BoxGeometry(0.03, rr * 0.92, sw);
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + (style === 'split' ? (i % 2) * 0.22 : 0);
      parts.push({ g: box, m: cmM4(face + side * 0.012, Math.cos(a) * rr * 0.46, Math.sin(a) * rr * 0.46, a, 0, style === 'turbine' ? 0.5 : 0) });
    }
    parts.push({ g: new THREE.CylinderGeometry(rr * 0.22, rr * 0.22, 0.04, 8).rotateZ(Math.PI / 2), m: cmM4(face + side * 0.015, 0, 0) });
    spin.add(new THREE.Mesh(cmMerge(parts), cmLambert(style === 'deep' ? rc : rc)));
    if (style === 'deep') { const lip = new THREE.Mesh(cmGeo('lip' + rr.toFixed(3), () => new THREE.TorusGeometry(rr * 0.98, 0.025, 4, 16).rotateY(Math.PI / 2)), cmLambert('#d9dde2')); lip.position.x = face + side * 0.01; spin.add(lip); }
  }
  pivot.userData.spin = spin;
  return pivot;
}

// ---------- hele bilen ----------
// lite = enkel udgave til parkerede biler (ingen eger, mærker, striber)
function buildCarModel(car, looks, fx, lite) {
  looks = Object.assign({}, LOOK_DEFAULT, looks || {});
  const B = car.body, D = carDims(car, looks), { L, W, H, w, belt, gc } = D;
  const root = new THREE.Group(), chassis = new THREE.Group();
  root.add(chassis);
  const base = new THREE.Color(looks.color && looks.color !== 'stock' ? looks.color : B.color), tone = B.twoTone ? new THREE.Color(B.twoTone) : null;
  const paint = cmPaintMat(looks), dark = cmLambert('#1b1c1f');
  const u = root.userData = { car: car.id, dims: D, wheels: [], parts: {}, decals: [], glass: [], neon: null, spoilerType: 'none', dist: 0, px: null, pz: null,
    tp: 0, tr: 0, cracked: false, smoke: false, dmgKey: '' };

  // --- karrosseri ---
  const zs = new Set([-L / 2, -L / 2 + 0.02, L / 2 - 0.02, L / 2]);
  for (let k = 0; k <= 6; k++) { zs.add(L / 2 - D.nl * k / 6); zs.add(-L / 2 + D.tl * k / 6); }
  for (const za of [D.zF, D.zR]) for (const f of [-1, -0.7, -0.4, 0, 0.4, 0.7, 1]) zs.add(za + f * D.aw);
  for (let z = -L / 2; z < L / 2; z += 0.45) zs.add(z);
  const Z = [...zs].filter(z => z >= -L / 2 && z <= L / 2).sort((a, b) => a - b).filter((z, i, a) => i === 0 || z - a[i - 1] > 0.015);
  const round = B.nose === 'round';
  const rings = Z.map(z => {
    const end = Math.max(cmSstep(L / 2 - 0.5, L / 2, z), cmSstep(L / 2 - 0.5, L / 2, -z));
    const ww = w * (1 - 0.06 * end - (round ? 0.04 * cmSstep(L / 2 - D.nl, L / 2, z) : 0));
    const yb = cmBottom(D, z), yt = cmTop(D, z), ym = Math.max(yb + 0.03, gc + (yt - gc) * 0.45);
    const tw = ww - (round ? 0.16 : 0.1), bw = ww - 0.07;
    return [[bw, yb, z], [ww, ym, z], [tw, yt, z], [-tw, yt, z], [-ww, ym, z], [-bw, yb, z]];
  });
  const hullGeo = cmLoft(rings);
  cmColorize(hullGeo, car, looks, D, base, tone);
  hullGeo.userData.orig = Float32Array.from(hullGeo.attributes.position.array);
  const hull = new THREE.Mesh(hullGeo, paint);
  chassis.add(hull); u.hull = hull;
  const topAt = z => cmTop(D, z), wAt = z => w * (1 - 0.06 * Math.max(cmSstep(L / 2 - 0.5, L / 2, z), cmSstep(L / 2 - 0.5, L / 2, -z)));

  // --- kabine ---
  // forrudens hældning efter næseform (vandret længde = faktor × kabinehøjde), taglængde fra opskriften, bagrude efter haleform
  const [cl, co, cr] = B.cabin, tailT = B.tail || 'notch', hc = H - belt;
  const RAKE = { box: 1.2, wedge: 1.6, round: 1.65, van: 0.55, truck: 0.9 }, ROUNDC = { round: 0.55, wedge: 0.25, box: 0.15, van: 0, truck: 0.05 };
  const zf = Math.min(-co * L + cl * L / 2, L / 2 - D.nl * 0.55), zfr = zf - (RAKE[B.nose] || 1.2) * hc;
  let zrr = zfr - cr * cl * L, zr;
  if (tailT === 'hatch') { zr = -L / 2 + 0.08; zrr = zr + 0.3 * hc; }
  else if (tailT === 'van') { zr = -L / 2 + 0.04; zrr = zr + 0.06; }
  else if (tailT === 'fast') zr = Math.max(-L / 2 + 0.3, zrr - 2.6 * hc);
  else if (tailT === 'round') zr = Math.max(-L / 2 + 0.25, zrr - 1.9 * hc);
  else if (tailT === 'bed') zr = zrr - 0.12 * hc;                          // pickup: lodret bagrude, ladet bagved
  else zr = Math.max(-L / 2 + D.tl + 0.1, zrr - 1.2 * hc);
  const cround = cmClamp((ROUNDC[B.nose] || 0.15) + (tailT === 'round' ? 0.25 : 0), 0, 0.85);
  const bwc = w - 0.05, twc = w - (B.nose === 'van' ? 0.1 : 0.2), cy = belt - 0.01;
  u.cabin = { zf, zr, zfr, zrr, bwc, twc };
  const glassMat = new THREE.MeshPhongMaterial({ color: CM_GLASS[looks.tint] || CM_GLASS.none, shininess: 100, specular: new THREE.Color('#888888'), flatShading: true });
  u.glassMat = glassMat;
  u.crackMat = new THREE.MeshLambertMaterial({ color: '#9fb4c2', flatShading: true });
  const panel = (pts, out) => {          // glasflade: hjørnerne trukket 9 % ind mod midten og løftet 1,2 cm ud
    const c = [0, 0, 0]; for (const p of pts) { c[0] += p[0] / 4; c[1] += p[1] / 4; c[2] += p[2] / 4; }
    const q = pts.map(p => [p[0] + (c[0] - p[0]) * 0.09 + out[0] * 0.012, p[1] + (c[1] - p[1]) * 0.12 + out[1] * 0.012, p[2] + (c[2] - p[2]) * 0.09 + out[2] * 0.012]);
    return [...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]];
  };
  const gp = [];
  if (B.open) {
    const sh = Math.min(0.32, H - belt);
    gp.push(...panel([[-bwc + 0.05, cy, zf], [bwc - 0.05, cy, zf], [twc, cy + sh, zf - 0.22], [-twc, cy + sh, zf - 0.22]], [0, 0.6, 0.8]));
    chassis.add(cmBox(2 * bwc - 0.2, 0.06, zf - zr - 0.3, '#121315', 0, belt + 0.01, (zf + zr) / 2 - 0.1));        // kabine-hul
    for (const s of [-1, 1]) {
      chassis.add(cmBox(0.42, 0.42, 0.12, '#222326', s * 0.36, belt + 0.2, zr + 0.35));                                // sæder
      chassis.add(cmBox(0.05, H - belt, 0.05, '#2b2d31', s * 0.55, belt + (H - belt) / 2, zr + 0.2));                   // bøjler
    }
  } else {
    const k = 0.55 - 0.3 * cround, lerp = (a, b) => a + (b - a) * k;          // skulderen: rund kabine buler ud
    const ring = (x, y, z0, z1) => [[x, y, z0], [x, y, z1], [-x, y, z1], [-x, y, z0]];
    const rings = [ring(bwc, cy, zr, zf), ring(lerp(bwc, twc), cy + hc * 0.55, lerp(zr, zrr), lerp(zf, zfr)), ring(twc, H, zrr, zfr)];
    const cab = cmLoft(rings);
    cmColorize(cab, car, looks, D, base, tone);
    if (CM_FLAT_DECALS) {                    // snapshot (SVG uden dybdebuffer): rudernes farve direkte på kabinens sider, taget i lakken
      const pc = cab.attributes.color, nm = cab.attributes.normal, gcol = new THREE.Color(CM_GLASS[looks.tint] || CM_GLASS.none);
      for (let i = 0; i < pc.count; i++) if (nm.getY(i) < 0.8) pc.setXYZ(i, gcol.r, gcol.g, gcol.b);
    }
    chassis.add(new THREE.Mesh(cab, paint));
    const cc = [0, cy + hc / 2, (zf + zr) / 2];
    const out = q => { const m = [0, 1, 2].map(i => (q[0][i] + q[1][i] + q[2][i] + q[3][i]) / 4 - cc[i]), l = Math.hypot(...m) || 1; return m.map(v => v / l); };
    const cut = B.nose === 'van' ? zf - (zf - zr) * 0.42 : -1e9;              // varebilen: kun sideruder forrest
    for (let i = 0; i < 2; i++) {
      const a = rings[i], b = rings[i + 1];
      for (const q of [[a[2], a[1], b[1], b[2]], [a[0], a[3], b[3], b[0]]]) gp.push(...panel(q, out(q)));       // forrude, bagrude
      for (const [r0, f0, f1, r1] of [[a[0], a[1], b[1], b[0]], [a[3], a[2], b[2], b[3]]]) {                     // sideruder
        const q = [[r0[0], r0[1], Math.max(r0[2], cut)], f0, f1, [r1[0], r1[1], Math.max(r1[2], cut)]];
        if (q[1][2] - q[0][2] > 0.15) gp.push(...panel(q, out(q)));
      }
    }
  }
  const glassGeo = new THREE.BufferGeometry();
  glassGeo.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
  glassGeo.computeVertexNormals();
  const glass = new THREE.Mesh(glassGeo, glassMat);
  glass.visible = !CM_FLAT_DECALS || !!B.open;
  glassMat.side = THREE.DoubleSide;
  chassis.add(glass); u.glass.push(glass);

  // --- hjul ---
  for (const [za, front] of [[D.zF, true], [D.zR, false]]) for (const s of [1, -1]) {
    const wh = cmWheel(D, looks, s, lite);
    wh.position.set(s * D.track, D.wr, za);
    wh.userData.front = front;
    root.add(wh); u.wheels.push(wh);
  }

  // --- lygter, kofangere, spejle, grill, udstødning ---
  const fTop = topAt(L / 2 - 0.02), fBot = cmBottom(D, L / 2 - 0.02), rTop = topAt(-L / 2 + 0.02), rBot = cmBottom(D, -L / 2 + 0.02);
  const headMat = new THREE.MeshBasicMaterial({ color: '#fff4d2' }), tailMat = new THREE.MeshBasicMaterial({ color: '#d0141e' });
  const hl = [], tl = [], wf = wAt(L / 2), wb = wAt(-L / 2);
  const faceH = fTop - fBot, onSlope = faceH < 0.2 || B.lights === 'popup';
  // forlygter: på fronten, eller på motorhjelmens skrå flade når fronten er lav
  const zl = onSlope ? L / 2 - Math.min(0.35, D.nl * 0.35) : L / 2 + 0.004;
  const ly = onSlope ? topAt(zl) + 0.006 : fBot + faceH * 0.62;
  const sl = (topAt(zl + 0.05) - topAt(zl - 0.05)) / 0.1, q = onSlope ? new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, -sl).normalize()) : null;
  const lightGeo = { round: new THREE.CircleGeometry(0.085, 10), round4: new THREE.PlaneGeometry(0.36, 0.07), slim: new THREE.PlaneGeometry(0.36, 0.07),
    square: new THREE.PlaneGeometry(0.24, 0.16), popup: new THREE.PlaneGeometry(0.34, 0.2) }[B.lights] || new THREE.PlaneGeometry(0.3, 0.1);
  for (const s of [1, -1]) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(s * (wf - 0.3), ly, zl), q || new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
    hl.push({ g: lightGeo, m });
  }
  const heads = new THREE.Mesh(cmMerge(hl), B.lights === 'popup' ? cmLambert('#1a1b1e') : headMat);
  chassis.add(heads);
  const ty = rBot + (rTop - rBot) * 0.66, tz = -L / 2 - 0.004, tails = B.tails || 'bar';
  for (const s of [1, -1]) {
    if (tails === 'round4') for (const k of [0, 1]) tl.push({ g: new THREE.CircleGeometry(0.075, 10), m: cmM4(s * (wb - 0.2 - k * 0.2), ty, tz, 0, Math.PI, 0) });
    else if (tails === 'round') for (const k of [0, 1]) tl.push({ g: new THREE.CircleGeometry(k ? 0.07 : 0.095, 10), m: cmM4(s * (wb - 0.22 - k * 0.24), ty, tz, 0, Math.PI, 0) });
    else if (tails === 'band') tl.push({ g: new THREE.PlaneGeometry(wb, 0.05), m: cmM4(s * wb / 2, ty, tz, 0, Math.PI, 0) });
    else tl.push({ g: new THREE.PlaneGeometry(0.36, 0.1), m: cmM4(s * (wb - 0.26), ty, tz, 0, Math.PI, 0) });
  }
  chassis.add(new THREE.Mesh(cmMerge(tl), tailMat));
  if (!B.electric) chassis.add(cmBox(wf * 0.9, Math.min(0.12, faceH * 0.45), 0.02, '#141517', 0, fBot + Math.min(0.08, faceH * 0.3), L / 2 + 0.006));
  const partCol = looks.paint === 'chameleon' ? cmPaintAt(car, looks, D, 0, belt, 0, base, null) : base;     // små dele følger lakken
  const bumperMat = paint.clone(); bumperMat.vertexColors = false; bumperMat.color = partCol.clone().multiplyScalar(0.82);
  const bumpF = cmBox(2 * wf - 0.08, 0.15, 0.12, null, 0, fBot + 0.08, L / 2 - 0.035, bumperMat);
  const bumpB = cmBox(2 * wb - 0.08, 0.15, 0.12, null, 0, rBot + 0.08, -L / 2 + 0.035, bumperMat);
  chassis.add(bumpF, bumpB); u.parts.bumperF = bumpF; u.parts.bumperB = bumpB;
  for (const [s, k] of [[1, 'mirrorL'], [-1, 'mirrorR']]) {
    const mr = cmBox(0.15, 0.09, 0.08, null, s * (bwc + 0.08), belt + 0.1, zf - 0.14, bumperMat);
    chassis.add(mr); u.parts[k] = mr;
  }
  if (!B.electric) for (const s of (B.nose === 'van' || B.bed ? [1] : [1, -1])) {
    const ex = new THREE.Mesh(cmGeo('exh', () => new THREE.CylinderGeometry(0.045, 0.045, 0.14, 8).rotateX(Math.PI / 2)), cmLambert('#8b8f95'));
    ex.position.set(s * (wb - 0.38), gc + 0.07, -L / 2 - 0.02); chassis.add(ex);
  }
  // motorhjelm (kan springe op ved stor front-skade)
  const hoodLen = L / 2 - D.nl - zf;
  if (hoodLen > 0.35 && !lite) {
    const hood = new THREE.Group(), hm = cmBox(2 * (w - 0.12), 0.02, hoodLen, null, 0, 0, -hoodLen / 2, bumperMat);
    hm.material = paint.clone(); hm.material.vertexColors = false; hm.material.color = partCol.clone().multiplyScalar(0.96);
    hood.add(hm); hood.position.set(0, belt + 0.006, L / 2 - D.nl);
    chassis.add(hood); u.parts.hood = hood;
  }
  if (B.scoop) chassis.add(cmBox(0.5, 0.07, 0.36, null, 0, belt + 0.035, zf + Math.max(0.3, hoodLen * 0.45), bumperMat));
  if (B.bed) chassis.add(cmBox(2 * w - 0.22, 0.02, zr - (-L / 2) - 0.25, '#202124', 0, belt + 0.004, (zr + -L / 2) / 2));
  if (B.twoTone && !lite) {                                   // C-linjen: en blank bue på hver side
    for (const s of [1, -1]) {
      const zc = -0.05 * L, pts = [[0, belt + 0.25, zc + 0.35], [0, belt + 0.1, zc - 0.25], [0, (belt + gc) / 2, zc - 0.4], [0, gc + 0.12, zc - 0.25], [0, gc + 0.08, zc + 0.3]]
        .map(p => new THREE.Vector3(s * (w + 0.01), p[1], p[2]));
      chassis.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.03, 4), new THREE.MeshPhongMaterial({ color: '#d8dde3', shininess: 120 })));
    }
  }

  // --- spoiler ---
  const sp = looks.spoiler === 'stock' ? B.wing || 'none' : looks.spoiler;
  u.spoilerType = sp;
  if (sp !== 'none') {
    const g = new THREE.Group(), hatchRoof = tailT === 'hatch' || tailT === 'van';
    const zd = hatchRoof ? zrr + 0.05 : -L / 2 + 0.3, yd = hatchRoof ? H - 0.02 : topAt(zd), sw = hatchRoof ? twc : w;
    const add = (o) => { g.add(o); return o; };
    const sm = bumperMat;
    if (sp === 'lip') add(cmBox(2 * sw - 0.25, 0.05, 0.16, null, 0, yd + 0.025, hatchRoof ? zd - 0.06 : -L / 2 + 0.1, sm));
    else if (sp === 'duck') { const d = add(cmBox(2 * sw - 0.22, 0.09, 0.22, null, 0, yd + 0.04, -L / 2 + 0.14, sm)); d.rotation.x = 0.35; }
    else if (sp === 'wing' || sp === 'gt') {
      const hgt = sp === 'gt' ? 0.4 : 0.24, span = sp === 'gt' ? 2 * w + 0.02 : 2 * w - 0.25;
      for (const s of [1, -1]) add(cmBox(0.05, hgt, 0.12, '#1d1e21', s * (w - 0.38), yd + hgt / 2, zd));
      const bl2 = add(cmBox(span, 0.04, sp === 'gt' ? 0.4 : 0.3, null, 0, yd + hgt + 0.02, zd - 0.04, sp === 'gt' ? cmLambert('#18191c') : sm)); bl2.rotation.x = -0.08;
      if (sp === 'gt') for (const s of [1, -1]) add(cmBox(0.025, 0.22, 0.44, '#18191c', s * (span / 2), yd + hgt - 0.02, zd - 0.04));
    } else if (sp === 'hoop') {
      for (const s of [1, -1]) {
        const pts = [[s * (w - 0.1), yd, zd + 0.05], [s * (w - 0.13), yd + 0.22, zd - 0.02], [s * (w - 0.3), yd + 0.31, zd - 0.06]].map(p => new THREE.Vector3(...p));
        add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.04, 5), sm));
      }
      const bl3 = add(cmBox(2 * w - 0.55, 0.035, 0.28, null, 0, yd + 0.31, zd - 0.07, sm)); bl3.rotation.x = -0.1;
    }
    chassis.add(g); u.parts.spoiler = g;
  }

  // --- kit ---
  if (looks.kit === 'street' || looks.kit === 'wide') {
    chassis.add(cmBox(2 * wf - 0.04, 0.035, 0.16, '#18191c', 0, fBot - 0.0, L / 2 - 0.02));
    chassis.add(cmBox(2 * wb - 0.1, 0.05, 0.14, '#18191c', 0, rBot + 0.01, -L / 2 + 0.05));
    for (const s of [1, -1]) chassis.add(cmBox(0.05, 0.08, D.zF - D.zR - 2 * D.aw, '#18191c', s * (w - 0.015), gc + 0.04, (D.zF + D.zR) / 2));
  }
  if (looks.kit === 'wide') for (const za of [D.zF, D.zR]) for (const s of [1, -1]) chassis.add(cmBox(0.09, 0.12, D.aw * 2.05, null, s * (w + 0.015), D.archTop - 0.02, za, bumperMat));

  if (!lite) {
    // --- striber ---
    const stType = looks.stripes !== 'none' ? looks.stripes : B.stripeType || 'none';
    if (stType !== 'none') {
      const sc = looks.stripes !== 'none' ? (base.getHSL({}).l > 0.5 ? '#111111' : '#f4f4f4') : B.stripe || '#111111', parts = [];
      if (stType === 'racing') {
        const seg = (z0, y0, z1, y1) => { const len = Math.hypot(z1 - z0, y1 - y0), a = Math.atan2(y1 - y0, z1 - z0); for (const x of [-0.13, 0.13]) parts.push({ g: new THREE.BoxGeometry(0.15, 0.012, len), m: cmM4(x, (y0 + y1) / 2 + 0.008, (z0 + z1) / 2, -a, 0, 0) }); };
        seg(zf, belt, L / 2 - 0.04, topAt(L / 2 - 0.04));
        if (!B.open) seg(zrr, H, zfr, H);
        if (tailT !== 'hatch' && tailT !== 'van') seg(-L / 2 + 0.04, topAt(-L / 2 + 0.04), zr, belt);
      } else for (const s of [1, -1]) parts.push({ g: new THREE.BoxGeometry(0.012, 0.07, L * 0.74), m: cmM4(s * (w + 0.004), gc + (belt - gc) * 0.45, -0.02) });
      chassis.add(new THREE.Mesh(cmMerge(parts), cmLambert(sc)));
    }
    // --- mærker: modelnavn bagpå, klistermærker og startnummer på siderne ---
    const decal = (mat, wdt, hgt, x, y, z, ry, circle) => { const m = new THREE.Mesh(circle ? new THREE.CircleGeometry(wdt / 2, 16) : new THREE.PlaneGeometry(wdt, hgt), mat); m.position.set(x, y, z); m.rotation.y = ry; chassis.add(m); u.decals.push(m); return m; };
    if (looks.badge !== 'off') decal(cmTextMat(car.short, '#e8ecf0', null, '#c9ced4'), Math.min(0.6, 0.11 * car.short.length), 0.12, 0, rBot + (rTop - rBot) * 0.35, -L / 2 - 0.006, Math.PI);
    const st = CM_STICKERS[looks.sticker];
    if (st) for (const s of [1, -1]) decal(cmTextMat(st[0], st[1], st[2]), 0.9, 0.22, s * (w + 0.006), gc + (belt - gc) * 0.62, D.zR + D.aw + 0.55, s * Math.PI / 2);
    if (looks.number && looks.number !== 'none') for (const s of [1, -1]) decal(cmTextMat(looks.number, '#111111', '#ffffff', '#ffffff'), 0.42, 0.42, s * (w + 0.007), gc + (belt - gc) * 0.55, (D.zF + D.zR) / 2 + 0.15, s * Math.PI / 2, true);
  }
  // --- neon under bilen ---
  if (looks.neon && looks.neon !== 'none') {
    const n = new THREE.Mesh(new THREE.PlaneGeometry(2 * w + 0.5, L + 0.3), new THREE.MeshBasicMaterial({ color: looks.neon, transparent: true, opacity: 0.55, depthWrite: false }));
    n.rotation.x = -Math.PI / 2; n.position.y = 0.04; root.add(n); u.neon = n;
  }
  applyCarDamage(root, fx || null);
  return root;
}
function cmBox(w, h, d, color, x, y, z, mat) {
  const m = new THREE.Mesh(cmGeo('b' + w.toFixed(3) + h.toFixed(3) + d.toFixed(3), () => new THREE.BoxGeometry(w, h, d)), mat || cmLambert(color));
  m.position.set(x, y, z);
  return m;
}

// skader: buler i karrosseriet (fra rå zone-tal), løse dele, revnede ruder, røg
function applyCarDamage(g, fx) {
  const u = g.userData, z = (fx && fx.zones) || { f: 0, b: 0, l: 0, r: 0 }, D = u.dims;
  const key = [z.f, z.b, z.l, z.r].map(v => v.toFixed(2)).join(',');
  if (key === u.dmgKey) return;
  u.dmgKey = key;
  const geo = u.hull.geometry, o = geo.userData.orig, a = geo.attributes.position.array, L = D.L, W = D.W;
  for (let i = 0; i < a.length; i += 3) {
    let x = o[i], y = o[i + 1], zz = o[i + 2];
    const n = 0.55 + 0.45 * cmHash(x, y, zz);
    const wf = cmSstep(L / 2 - 1.1, L / 2, zz), wb = cmSstep(L / 2 - 1.1, L / 2, -zz), wl = cmSstep(W / 2 - 0.55, W / 2, x), wR = cmSstep(W / 2 - 0.55, W / 2, -x);
    zz += -z.f * 0.38 * wf * n + z.b * 0.34 * wb * n;
    x += -z.l * 0.2 * wl * n + z.r * 0.2 * wR * n;
    y -= (z.f * wf + z.b * wb) * 0.07 * n;
    a[i] = x; a[i + 1] = y; a[i + 2] = zz;
  }
  geo.attributes.position.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  const p = (fx && fx.parts) || {};
  const P = u.parts;
  if (P.bumperF) P.bumperF.visible = !p.bumperF;
  if (P.bumperB) P.bumperB.visible = !p.bumperB;
  if (P.mirrorL) P.mirrorL.visible = !p.mirrorL;
  if (P.mirrorR) P.mirrorR.visible = !p.mirrorR;
  if (P.spoiler) P.spoiler.visible = !p.spoiler;
  if (P.hood) P.hood.rotation.x = p.hood ? -0.32 : 0;
  u.cracked = !!(fx && fx.cracked);
  u.smoke = !!(fx && fx.smoke);
  for (const m of u.glass) m.material = u.cracked ? u.crackMat : u.glassMat;
}

// hver frame: placering, hældning efter terrænet, krængning, hjul der drejer og styrer, skader
function updateCarVisual(g, b, fx) {
  const u = g.userData, D = u.dims;
  g.position.set(b.x, b.y, b.z);
  g.rotation.y = b.yaw;
  let pitch = 0, roll = 0;
  if (!b.air && typeof heightAt === 'function') {
    const fx_ = Math.sin(b.yaw), fz = Math.cos(b.yaw), hl = D.L * 0.38, hw = D.W * 0.4;
    const hf = heightAt(b.x + fx_ * hl, b.z + fz * hl), hb = heightAt(b.x - fx_ * hl, b.z - fz * hl);
    const hL = heightAt(b.x + fz * hw, b.z - fx_ * hw), hR = heightAt(b.x - fz * hw, b.z + fx_ * hw);
    pitch = -Math.atan2(hf - hb, 2 * hl); roll = Math.atan2(hL - hR, 2 * hw);
    if (Math.abs(pitch) > 0.6) pitch = 0;
    if (Math.abs(roll) > 0.6) roll = 0;
  } else if (b.air) pitch = cmClamp(-(b.vy || 0) * 0.015, -0.25, 0.25) * -1;
  u.tp += (pitch - u.tp) * 0.35; u.tr += (roll - u.tr) * 0.35;
  g.rotation.order = 'YXZ';
  g.rotation.x = u.tp; g.rotation.z = u.tr;
  const c = g.children[0];
  c.rotation.x = cmClamp(-(b.ax || 0) * 0.005, -0.05, 0.05);
  c.rotation.z = cmClamp((b.yawRate || 0) * (b.speed || 0) * 0.004, -0.07, 0.07);
  if (u.px !== null) u.dist += Math.hypot(b.x - u.px, b.z - u.pz) * ((b.fwd || 0) < 0 ? -1 : 1);
  u.px = b.x; u.pz = b.z;
  for (const w of u.wheels) {
    w.userData.spin.rotation.x = u.dist / D.wr;
    if (w.userData.front) w.rotation.y = b.steerA || 0;
  }
  if (fx !== undefined) applyCarDamage(g, fx);
}

function disposeCarModel(g) {
  g.traverse(o => {
    if (o.geometry && !Object.values(CM_GEO).includes(o.geometry)) o.geometry.dispose();
    if (o.material && !o.material.map) o.material.dispose();
  });
}
