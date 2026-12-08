'use strict';
// ===== Tune Island – 3D-scenen (Three.js): øen, bilen, kamera, garage-showroom, kvalitet =====
// Uden tegner (harness / ingen WebGL) gør alle tegne-funktioner ingenting. Faste ting (huse, træer, autoværn, veje) lægges
// sammen i få store meshes med farve pr. hjørne (få tegne-kald); ting der flytter sig er egne meshes.
// Fast gylden eftermiddag: lav sol fra vest, varm horisont.

const SKY_TOP = '#6ea6d8', SKY_HOR = '#ffd8a0', SUN_COL = '#ffd29a', WATER_Y = -0.75;
const R = { renderer: null, scene: null, camera: null, web: false, quality: 'high', aspect: 16 / 9, sun: null,
  player: null, playerKey: '', body: null, props: [], rings: [], stars: [], puffs: [], puffI: 0,
  camYaw: null, camPos: null, shake: 0, t: 0, zone: null, cpMark: null, gScene: null, gCam: null, gCar: null, gKey: '', medalT: 0 };
let camMode = 0;                                   // 0 bag bilen, 1 tæt på, 2 kofanger

function hasWebGL(canvas) {
  try {
    const gl = canvas && canvas.getContext && (canvas.getContext('webgl2') || canvas.getContext('webgl'));
    return !!gl && typeof gl.getParameter === 'function' && typeof gl.getParameter(gl.VERSION) === 'string';
  } catch (e) { return false; }
}

// ---------- samler mange faste figurer i én mesh (farve pr. hjørne) ----------
class RMerge {
  constructor() { this.pos = []; this.col = []; }
  add(geo, m, color) {
    const g = geo.index ? geo.toNonIndexed() : geo, a = g.attributes.position, c = new THREE.Color(color), v = new THREE.Vector3();
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(m); this.pos.push(v.x, v.y, v.z); this.col.push(c.r, c.g, c.b); }
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return new THREE.Mesh(g, mat || new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  }
}
const rM = (x, y, z, ry, sx, sy, sz, rx, rz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
  new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0, 'YXZ')), new THREE.Vector3(sx || 1, sy || 1, sz || 1));
const RG = {};                                     // fælles grund-figurer (skaleres med matricen)
function rG() {
  if (RG.box) return RG;
  RG.box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);           // bund i y = 0
  RG.cone = new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0);
  RG.cyl = new THREE.CylinderGeometry(1, 1, 1, 8).translate(0, 0.5, 0);
  RG.rock = new THREE.DodecahedronGeometry(1, 0);
  RG.ico = new THREE.IcosahedronGeometry(1, 0);
  RG.roof = cmLoft([[[-0.5, 0, -0.5], [-0.5, 0, 0.5], [-0.5, 1, 0]], [[0.5, 0, -0.5], [0.5, 0, 0.5], [0.5, 1, 0]]]);
  RG.halfCyl = new THREE.CylinderGeometry(1, 1, 1, 12, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2);
  return RG;
}
const rHash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

// ---------- opbygning af øen ----------
function rTerrain(step) {
  const E = 900, n = Math.floor(2 * E / step) + 1, pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), idx = [];
  const G1 = new THREE.Color('#86a84c'), G2 = new THREE.Color('#5e8a38'), S = new THREE.Color('#e6d29c'), U = new THREE.Color('#c9ad74'),
    Rk = new THREE.Color('#8f8577'), c = new THREE.Color();
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -E + i * step, z = -E + j * step, k = (j * n + i) * 3, cl = cellAt(x, z);
    let h = heightAt(x, z);
    if (cl && cl.segs.length) { const ri = roadInfo(x, z); if (ri && ri.d < ri.road.w / 2 + step * 0.75) h -= 0.14; }   // terrænet lidt under vejene
    pos[k] = x; pos[k + 1] = h; pos[k + 2] = z;
    if (h < -0.4) c.copy(U);
    else if (h < 1.1) c.copy(S).lerp(G1, sstep(0.4, 1.1, h));
    else {
      const forest = sstep(-60, -160, x) * sstep(-60, -150, z);
      c.copy(G1).lerp(G2, Math.min(1, forest * 0.9 + rHash(Math.floor(x / 23), Math.floor(z / 23)) * 0.3));
      c.lerp(Rk, sstep(38, 75, h));
    }
    col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
  }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {                 // dyb havbund (under −2,5 m) tegnes ikke
    const a = j * n + i, deep = q => pos[q * 3 + 1] < -2.5;
    if (deep(a) && deep(a + 1) && deep(a + n) && deep(a + n + 1)) continue;
    idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  m.receiveShadow = true;
  return m;
}
function rRoads() {
  const M = new RMerge(), K = new RMerge();
  ISLAND.roads.forEach((r, ri) => {
    const P = r.prof, n = P.length, hw = r.w / 2, dirt = r.surf === 'dirt', y0 = 0.07 + ri * 0.004;
    const side = (i, off) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1;
      return [P[i][0] + dz / L * off, P[i][2] + y0, P[i][1] - dx / L * off];
    };
    const strip = (merge, off0, off1, color, from, to, dy) => {
      const pos = [];
      for (let i = from; i < to; i++) {
        const a0 = side(i, off0), a1 = side(i, off1), b0 = side(i + 1, off0), b1 = side(i + 1, off1);
        a0[1] += dy; a1[1] += dy; b0[1] += dy; b1[1] += dy;
        pos.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1);
      }
      if (!pos.length) return;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      merge.add(g, new THREE.Matrix4(), color);
    };
    strip(M, hw, -hw, dirt ? '#9d7c50' : r.name === 'runway' ? '#57585d' : '#45464b', 0, n - 1, 0);
    if (dirt) return;
    // striber: stiplet midterlinje, hvide kantlinjer på de store veje
    let acc = 0;
    for (let i = 0; i < n - 1; i++) {
      const L = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
      if (Math.floor(acc / 9) % 2 === 0 && L > 0.5) strip(K, 0.1, -0.1, r.name === 'runway' ? '#f2f2f2' : '#f0d77a', i, i + 1, 0.012);
      acc += L;
    }
    if (r.w >= 10) for (const s of [1, -1]) strip(K, s * (hw - 0.35), s * (hw - 0.55), '#e9e9e4', 0, n - 1, 0.012);
  });
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const roads = M.mesh(mat), marks = K.mesh(mat);
  roads.receiveShadow = marks.receiveShadow = true;
  return [roads, marks];
}
function rAreas(M) {
  for (const a of ISLAND.areas) {
    M.add(new THREE.PlaneGeometry(a.w, a.d).rotateX(-Math.PI / 2), rM(a.x, a.h + 0.08, a.z, a.rot), a.surf === 'asphalt' ? '#55565c' : '#a98c5e');
    if (a.name === 'citylot' || a.name === 'beachlot') for (let k = -3; k <= 3; k++) M.add(new THREE.PlaneGeometry(0.15, 5).rotateX(-Math.PI / 2), rM(a.x + k * 4 * a.c, a.h + 0.09, a.z - k * 4 * a.s, a.rot), '#e6e6e0');
  }
}
function rRamps(M) {
  for (const r of ISLAND.ramps) {
    const yaw = Math.atan2(r.fx, r.fz), w = r.w / 2;
    const geo = cmLoft([[[w, -0.4, 0], [w, 0.04, 0], [-w, 0.04, 0], [-w, -0.4, 0]], [[w, -0.4, r.len], [w, r.h, r.len], [-w, r.h, r.len], [-w, -0.4, r.len]]]);
    M.add(geo, rM(r.x, r.base, r.z, yaw), '#b98d58');
    for (const s of [1, -1]) M.add(RG.box, rM(r.x + r.fx * r.len + r.fz * s * (w - 0.15), r.base - 0.4, r.z + r.fz * r.len - r.fx * s * (w - 0.15), yaw, 0.25, r.h + 0.42, 0.25), '#e8b21e');
  }
}
const R_CONT = ['#c0392b', '#2e6da4', '#d68910', '#1e8449', '#7d3c98', '#b0412e', '#3b8686'];
function rBuildings(M, signs) {
  for (const b of ISLAND.buildings) {
    const at = (lx, ly, lz) => [b.x + lx * Math.cos(b.rot) + lz * Math.sin(b.rot), b.base + ly, b.z - lx * Math.sin(b.rot) + lz * Math.cos(b.rot)];
    const box = (lx, ly, lz, w, h, d, col) => { const p = at(lx, ly, lz); M.add(RG.box, rM(p[0], p[1], p[2], b.rot, w, h, d), col); };
    const k = b.kind, wall = k === 'container' ? R_CONT[Math.floor(rHash(b.x, b.z) * R_CONT.length)] : b.color;
    const win = (face) => {                                            // vinduer i rækker på de lange sider
      for (let fl = 0; fl < Math.max(1, Math.floor(b.h / 3.2)); fl++) for (let x = -b.w / 2 + 2; x <= b.w / 2 - 2; x += 3)
        for (const s of face) box(x, 1.1 + fl * 3.2, s * (b.d / 2 + 0.03), 1.3, 1.4, 0.06, '#2e3b4a');
    };
    if (k === 'hangar') {
      const p = at(0, 0, 0); M.add(RG.halfCyl, rM(p[0], p[1], p[2], b.rot, b.w / 2, b.h, b.d), '#a4aab0');
      box(0, 0, -b.d / 2 - 0.05, b.w * 0.6, b.h * 0.7, 0.1, '#3a3f46');
      continue;
    }
    box(0, 0, 0, b.w, b.h, b.d, wall);
    if (k === 'house' || k === 'hut' || k === 'farm') {
      const p = at(0, b.h, 0); M.add(RG.roof, rM(p[0], p[1], p[2], b.rot, b.w + 0.8, Math.min(4, b.d * 0.4), b.d + 0.8), k === 'farm' ? '#5b3a2e' : '#a5503e');
      if (k !== 'hut') win([1, -1]);
      box(0, 0, -b.d / 2 - 0.04, 1.2, 2.2, 0.08, '#5a3d28');
    } else if (k === 'garage' || k === 'workshop') {
      box(0, 0, -b.d / 2 - 0.05, b.w * 0.62, Math.min(5, b.h * 0.6), 0.1, '#1a1b1f');
      box(0, Math.min(5, b.h * 0.6), -b.d / 2 - 0.08, b.w * 0.66, 0.35, 0.16, k === 'garage' ? '#ff8a1e' : '#2e6da4');
      box(0, b.h, 0, b.w + 0.4, 0.4, b.d + 0.4, '#24262b');
      const p = at(0, b.h * 0.8, -b.d / 2 - 0.12);
      signs.push({ text: k === 'garage' ? 'TUNE GARAGE' : 'WORKSHOP', x: p[0], y: p[1], z: p[2], rot: b.rot + Math.PI, w: Math.min(14, b.w * 0.6), bg: k === 'garage' ? '#ff8a1e' : '#2e6da4' });
    } else if (k === 'warehouse') { box(0, b.h, 0, b.w + 0.3, 0.5, b.d + 0.3, '#7d838a'); win([1, -1]); }
    else if (k === 'tower') { box(0, b.h, 0, b.w * 1.5, 3, b.d * 1.5, '#3d5566'); box(0, b.h + 3, 0, b.w * 1.6, 0.4, b.d * 1.6, '#e6e6e0'); }
    else if (k === 'container') { for (let x = -b.w / 2 + 0.6; x < b.w / 2; x += 1.2) box(x, 0.1, b.d / 2, 0.12, b.h - 0.2, 0.06, wall); }
    else win([1, -1]);
  }
}
function rPosts(M) {
  for (const p of ISLAND.posts) {
    const v = rHash(p.x, p.z);
    if (p.kind === 'tree') {
      M.add(RG.cyl, rM(p.x, p.base - 0.2, p.z, 0, 0.28, p.h * 0.35, 0.28), '#6b4a2f');
      const pine = p.x < -100 && p.z < -100;
      if (pine) { M.add(RG.cone, rM(p.x, p.base + p.h * 0.22, p.z, v * 3, p.h * 0.24, p.h * 0.8, p.h * 0.24), v < 0.5 ? '#3c6b31' : '#47783a'); }
      else M.add(RG.ico, rM(p.x, p.base + p.h * 0.62, p.z, v * 3, p.h * 0.3, p.h * 0.32, p.h * 0.3), v < 0.5 ? '#5f8f3a' : '#6e9c42');
    } else if (p.kind === 'rock') M.add(RG.rock, rM(p.x, p.base + p.h * 0.25, p.z, v * 6, p.r, p.h * 0.6, p.r * 0.85), p.color || '#8a8178');
    else if (p.kind === 'crane') {
      M.add(RG.box, rM(p.x, p.base, p.z, 0, 1.6, p.h, 1.6), '#e0b020');
      M.add(RG.box, rM(p.x, p.base + p.h, p.z + 6, 0, 1.2, 1.2, 22), '#e0b020');
      M.add(RG.box, rM(p.x, p.base + p.h - 1, p.z - 6, 0, 2.5, 2.5, 3), '#555a60');
    } else M.add(RG.cyl, rM(p.x, p.base, p.z, 0, p.r, p.h || 1, p.r), p.color || '#3a3c40');
  }
}
function rRails(M) {
  for (const r of ISLAND.rails) {
    const [ax, az] = r.a, [bx, bz] = r.b, L = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az);
    const ha = heightAt(ax, az), hb = heightAt(bx, bz), pitch = -Math.atan2(hb - ha, L);
    M.add(RG.box, rM((ax + bx) / 2, (ha + hb) / 2 + 0.45, (az + bz) / 2, yaw, 0.1, 0.32, L + 0.05, pitch), '#c3c8ce');
    M.add(RG.box, rM(ax, ha - 0.3, az, yaw, 0.12, 0.9, 0.12), '#7d8288');
  }
}
// en figur pr. type ting (samlet, farve pr. hjørne); parkerede biler bygges som enkle bil-modeller
const RPROP = {};
function rPropGeo(type) {
  if (RPROP[type]) return RPROP[type];
  const M = new RMerge(), b = (x, y, z, w, h, d, c, ry) => M.add(RG.box, rM(x, y, z, ry || 0, w, h, d), c);
  switch (type) {
    case 'cone': M.add(RG.cone, rM(0, 0.04, 0, 0, 0.3, 0.72, 0.3), '#ff6a13'); M.add(RG.cyl, rM(0, 0.32, 0, 0, 0.2, 0.12, 0.2), '#f4f4f4'); b(0, 0, 0, 0.55, 0.04, 0.55, '#ff6a13'); break;
    case 'barrel': M.add(RG.cyl, rM(0, 0, 0, 0, 0.42, 1, 0.42), '#2f6db5'); M.add(RG.cyl, rM(0, 0.48, 0, 0, 0.44, 0.06, 0.44), '#1f4f88'); break;
    case 'bin': M.add(RG.cyl, rM(0, 0, 0, 0, 0.32, 0.95, 0.32), '#3d7a45'); M.add(RG.cyl, rM(0, 0.95, 0, 0, 0.35, 0.06, 0.35), '#2b5a32'); break;
    case 'mailbox': b(0, 0, 0, 0.1, 1.0, 0.1, '#444'); b(0, 1.0, 0, 0.35, 0.4, 0.3, '#c8102e'); break;
    case 'bench': b(0, 0.42, 0, 1.6, 0.07, 0.45, '#8a5a35'); b(0, 0.5, -0.2, 1.6, 0.4, 0.06, '#8a5a35'); for (const x of [-0.7, 0.7]) b(x, 0, 0, 0.08, 0.42, 0.4, '#333'); break;
    case 'fence': for (const y of [0.45, 0.85]) b(0, y, 0, 0.08, 0.1, 2.4, '#a87e4f'); for (const z of [-1.1, 1.1]) b(0, 0, z, 0.1, 1.1, 0.1, '#7a5a38'); break;
    case 'crate': b(0, 0, 0, 1, 1, 1, '#b08850'); b(0, 0.45, 0.51, 1, 0.1, 0.02, '#8a6a3e'); break;
    case 'umbrella': b(0, 0, 0, 0.06, 2.3, 0.06, '#ddd'); M.add(new THREE.ConeGeometry(1.4, 0.45, 8), rM(0, 2.3, 0, 0), '#e8473a'); break;
    case 'sign': b(0, 0, 0, 0.08, 2.2, 0.08, '#888'); b(0, 1.6, 0, 1.2, 0.7, 0.05, '#1f6fb0'); break;
    case 'smalltree': M.add(RG.cyl, rM(0, 0, 0, 0, 0.14, 1.6, 0.14), '#6b4a2f'); M.add(RG.ico, rM(0, 2.7, 0, 0.4, 1.3, 1.6, 1.3), '#5f9a3c'); break;
    case 'lamp': M.add(RG.cyl, rM(0, 0, 0, 0, 0.09, 6.5, 0.09), '#5b6168'); b(0, 6.3, 0.6, 0.1, 0.1, 1.3, '#5b6168'); b(0, 6.15, 1.15, 0.3, 0.15, 0.5, '#f3e7b0'); break;
    default: b(0, 0, 0, 0.6, 0.6, 0.6, '#999');
  }
  return (RPROP[type] = M.mesh().geometry);
}
function rProps() {
  R.props = [];
  if (typeof props === 'undefined') return;
  if (!props.length && typeof spawnProps === 'function') spawnProps();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  for (const p of props) {
    const pivot = new THREE.Group(), tilt = new THREE.Group();
    let body;
    if (p.type === 'parked') {
      const car = CARS[(p.car || 0) % CARS.length];
      body = buildCarModel(car, { color: ['stock', '#e8e8ea', '#1c1d20', '#9aa1a8', '#2b4fd6', '#b5121b'][(p.car || 0) % 6] }, null, true);
    } else body = new THREE.Mesh(rPropGeo(p.type), mat);
    tilt.add(body); pivot.add(tilt);
    pivot.userData = { p, tilt, body };
    R.scene.add(pivot); R.props.push(pivot);
    rSyncProp(pivot);
  }
}
function rSyncProp(o) {
  const { p, tilt, body } = o.userData;
  o.position.set(p.x, p.y, p.z);
  o.rotation.y = p.tiltDir || 0;
  tilt.rotation.x = p.tilt || 0;
  body.rotation.y = (p.yaw || 0) - (p.tiltDir || 0);
}
function rRings() {
  R.rings = [];
  const col = { drift: '#ff8a1e', jump: '#2bd9ff', time: '#ffd34a', cones: '#ff4fa3', speed: '#ff3b3b' };
  for (const ch of ISLAND.challenges) {
    const g = new THREE.Group(), y = heightAt(ch.x, ch.z);
    const tor = new THREE.Mesh(new THREE.TorusGeometry(RING_R, 0.22, 5, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col[ch.type] }));
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(RING_R, RING_R, 4, 28, 1, true).translate(0, 2, 0),
      new THREE.MeshBasicMaterial({ color: col[ch.type], transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
    tor.position.y = 0.25;
    g.add(tor, wall); g.position.set(ch.x, y, ch.z);
    g.userData = { ch, tor, wall, base: col[ch.type] };
    R.scene.add(g); R.rings.push(g);
  }
  R.zone = new THREE.Mesh(new THREE.TorusGeometry(1, 0.02, 4, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff8a1e' }));
  R.zone.visible = false; R.scene.add(R.zone);
  R.cpMark = new THREE.Mesh(new THREE.CylinderGeometry(CP_R, CP_R, 8, 24, 1, true).translate(0, 4, 0),
    new THREE.MeshBasicMaterial({ color: '#ffd34a', transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }));
  R.cpMark.visible = false; R.scene.add(R.cpMark);
}
function rStars() {
  R.stars = [];
  const geo = new THREE.OctahedronGeometry(0.9, 0), mat = new THREE.MeshBasicMaterial({ color: '#ffd34a' });
  ISLAND.stars.forEach(([x, z], i) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, heightAt(x, z) + 1.6, z); m.userData.i = i;
    R.scene.add(m); R.stars.push(m);
  });
}
function rPuffs() {
  R.puffs = [];
  const geo = new THREE.IcosahedronGeometry(1, 0);
  for (let i = 0; i < 70; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, flatShading: true }));
    m.visible = false; m.userData = { life: 0, max: 1, vx: 0, vy: 0, vz: 0, size: 1 };
    R.scene.add(m); R.puffs.push(m);
  }
}
function emitPuff(x, y, z, color, size, vy, life) {
  if (!R.puffs.length) return;
  const m = R.puffs[R.puffI = (R.puffI + 1) % R.puffs.length], u = m.userData;
  m.position.set(x, y, z); m.material.color.set(color); m.visible = true;
  u.life = 0; u.max = life || 1.2; u.size = size; u.vy = vy || 0.8; u.vx = (Math.random() - 0.5) * 0.8; u.vz = (Math.random() - 0.5) * 0.8;
}

function initRender(renderer) {
  if (R.scene) R.scene.traverse(o => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
  Object.assign(R, { renderer, scene: null, camera: null, player: null, playerKey: '', props: [], rings: [], stars: [], puffs: [], camYaw: null, camPos: null, gScene: null, gCar: null, gKey: '' });
  if (!renderer) return;
  rG();
  R.web = !!renderer.isWebGLRenderer;
  const sc = R.scene = new THREE.Scene();
  sc.background = new THREE.Color(SKY_HOR);
  sc.fog = new THREE.Fog(SKY_HOR, 350, 1500);
  R.camera = new THREE.PerspectiveCamera(62, R.aspect, 0.3, 2400);
  // himmel: kuppel med farve fra horisont til top
  const sky = new THREE.SphereGeometry(2000, 16, 10), sp = sky.attributes.position, sc2 = [], top = new THREE.Color(SKY_TOP), hor = new THREE.Color(SKY_HOR);
  for (let i = 0; i < sp.count; i++) { const c = hor.clone().lerp(top, Math.max(0, Math.min(1, sp.getY(i) / 900))); sc2.push(c.r, c.g, c.b); }
  sky.setAttribute('color', new THREE.Float32BufferAttribute(sc2, 3));
  const skyM = new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  skyM.renderOrder = -1; sc.add(skyM); R.sky = skyM;
  sc.add(new THREE.AmbientLight('#ffffff', R.web ? 0.25 : 0.55));
  if (R.web) sc.add(new THREE.HemisphereLight('#ffe7c2', '#5d6b45', 0.55));
  const sun = R.sun = new THREE.DirectionalLight(SUN_COL, R.web ? 1.9 : 1.1);
  sun.position.set(-260, 210, 160); sc.add(sun); sc.add(sun.target);
  if (R.web) {
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 700 });
    sun.shadow.bias = -0.0005;
  }
  // vand
  const water = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000, 60, 60).rotateX(-Math.PI / 2),
    new THREE.MeshPhongMaterial({ color: '#2f86b0', shininess: 90, specular: new THREE.Color('#ffe2b0'), transparent: true, opacity: 0.86 }));
  water.position.y = WATER_Y; sc.add(water);
  sc.add(rTerrain(R.web ? 6 : (renderer.terrainStep || 16)));
  for (const m of rRoads()) sc.add(m);
  const M = new RMerge(), signs = [];
  rAreas(M); rRamps(M); rBuildings(M, signs); rPosts(M); rRails(M);
  const statics = M.mesh();
  statics.castShadow = statics.receiveShadow = true;
  sc.add(statics);
  for (const s of signs) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.w / 4), cmTextMat(s.text, '#ffffff', s.bg, s.bg));
    m.position.set(s.x, s.y, s.z); m.rotation.y = s.rot; sc.add(m);
  }
  rProps(); rRings(); rStars(); rPuffs();
  setQuality(R.quality);
}

function setQuality(q) {
  R.quality = q === 'low' ? 'low' : 'high';
  const hi = R.quality === 'high', r = R.renderer;
  if (!r) return;
  if (r.setPixelRatio) r.setPixelRatio(hi ? Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1) : 1);
  if (R.web && r.shadowMap) {
    r.shadowMap.enabled = hi;
    if (R.sun) R.sun.castShadow = hi;
    if (R.scene) R.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); });
  }
  if (R.scene) { R.scene.fog.far = hi ? 1500 : 900; R.scene.fog.near = hi ? 350 : 220; }
  if (R.camera) { R.camera.far = hi ? 2400 : 1300; R.camera.updateProjectionMatrix(); }
}
function resizeRender(w, h) {
  R.aspect = w / Math.max(1, h);
  if (!R.renderer) return;
  if (R.renderer.setSize) R.renderer.setSize(w, h, false);
  for (const c of [R.camera, R.gCam]) if (c) { c.aspect = R.aspect; c.updateProjectionMatrix(); }
}

// spillerens bil i scenen (bygges kun om, når bil/udseende/skader-nøgle ændres)
function setPlayerCar(carId, entry) {
  if (!R.scene) return null;
  const key = carId + JSON.stringify(entry.looks);
  if (key !== R.playerKey) {
    if (R.player) { R.scene.remove(R.player); disposeCarModel(R.player); }
    R.player = buildCarModel(carById(carId), entry.looks, damageFx(entry.dmg));
    R.player.traverse(o => { if (o.isMesh) o.castShadow = true; });
    R.scene.add(R.player); R.playerKey = key;
  }
  return R.player;
}

const rLerpA = (a, b, k) => { let d = b - a; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; return a + d * k; };
function rCamera(b, dt) {
  const cam = R.camera, u = R.player && R.player.userData, L = u ? u.dims.L : 4.4;
  const velYaw = b.speed > 4 ? Math.atan2(b.vx, b.vz) : b.yaw;
  const want = rLerpA(b.yaw, velYaw, 0.45);
  R.camYaw = R.camYaw === null ? want : rLerpA(R.camYaw, want, 1 - Math.exp(-dt * 4));
  const fx = Math.sin(R.camYaw), fz = Math.cos(R.camYaw);
  let pos, look;
  if (camMode === 2) {
    const hx = Math.sin(b.yaw), hz = Math.cos(b.yaw);
    pos = new THREE.Vector3(b.x + hx * (L / 2 - 0.3), b.y + 0.95, b.z + hz * (L / 2 - 0.3));
    look = new THREE.Vector3(b.x + hx * 30, b.y + 0.8, b.z + hz * 30);
    R.camPos = pos.clone();
  } else {
    const dist = camMode === 1 ? 4.2 + L * 0.3 : 5.6 + L * 0.45, hgt = camMode === 1 ? 1.6 : 2.4;
    pos = new THREE.Vector3(b.x - fx * dist, b.y + hgt, b.z - fz * dist);
    for (let k = 1; k > 0.3; k -= 0.1) {                          // huse/containere mellem bil og kamera: kameraet rykker ind
      const px = b.x + (pos.x - b.x) * k, pz = b.z + (pos.z - b.z) * k, hit = collideWorld({ x: px, z: pz, px, pz, y: pos.y - 0.6 }, 0.5);
      if (!(hit && hit.obj && hit.obj.w)) { pos.x = px; pos.z = pz; break; }
    }
    const g = heightAt(pos.x, pos.z) + 0.9;
    if (pos.y < g) pos.y = g;
    R.camPos = R.camPos ? R.camPos.lerp(pos, 1 - Math.exp(-dt * 10)) : pos.clone();
    look = new THREE.Vector3(b.x + fx * 3, b.y + 0.9, b.z + fz * 3);
  }
  cam.position.copy(R.camPos);
  if (R.shake > 0.01) {
    cam.position.x += (Math.random() - 0.5) * R.shake; cam.position.y += (Math.random() - 0.5) * R.shake;
    R.shake *= Math.exp(-dt * 6);
  }
  cam.lookAt(look);
  const fov = 62 + Math.min(16, b.speed * 0.17) + (b.nitroOn ? 6 : 0);
  cam.fov += (fov - cam.fov) * Math.min(1, dt * 3); cam.aspect = R.aspect; cam.updateProjectionMatrix();
}
function cameraShake(amount) { R.shake = Math.max(R.shake, amount); }

function renderFrame(b, dt) {
  if (!R.renderer || !R.scene) return;
  dt = Math.min(0.1, dt || 1 / 60); R.t += dt;
  b = b || R.body; R.body = b;
  if (b) {
    rCamera(b, dt);
    if (R.sun) { R.sun.position.set(b.x - 260, b.y + 210, b.z + 160); R.sun.target.position.set(b.x, b.y, b.z); }
    // røg: dæk der skrider, støv på grus/græs, motor-røg ved stor skade, nitro-flammer
    if (R.player && !b.air && b.speed > 4) {
      const u = R.player.userData, hx = Math.sin(b.yaw), hz = Math.cos(b.yaw);
      const dusty = b.surface && b.surface !== 'asphalt';
      if ((b.skid > 0.35 || (dusty && b.speed > 8)) && Math.random() < (dusty ? 0.5 : 0.8)) {
        const s = Math.random() < 0.5 ? 1 : -1, rx = b.x - hx * (u.dims.L * 0.33) + hz * s * u.dims.track, rz = b.z - hz * (u.dims.L * 0.33) - hx * s * u.dims.track;
        emitPuff(rx, b.y + 0.3, rz, dusty ? '#b89c70' : '#f2f2f2', dusty ? 0.6 : 0.5, 0.6, 1.3);
      }
    }
    if (R.player && R.player.userData.smoke && Math.random() < 0.3) { const hx = Math.sin(b.yaw), hz = Math.cos(b.yaw), L = R.player.userData.dims.L; emitPuff(b.x + hx * L * 0.3, b.y + 1.1, b.z + hz * L * 0.3, '#4a4a4a', 0.35, 1.4, 1.6); }
    if (R.player && b.nitroOn) { const hx = Math.sin(b.yaw), hz = Math.cos(b.yaw), L = R.player.userData.dims.L; emitPuff(b.x - hx * (L / 2 + 0.2), b.y + 0.3, b.z - hz * (L / 2 + 0.2), Math.random() < 0.5 ? '#5ab8ff' : '#ff9a3a', 0.2, 0.2, 0.25); }
  }
  for (const m of R.puffs) {
    if (!m.visible) continue;
    const u = m.userData; u.life += dt;
    if (u.life >= u.max) { m.visible = false; continue; }
    const k = u.life / u.max;
    m.position.x += u.vx * dt; m.position.y += u.vy * dt; m.position.z += u.vz * dt;
    m.scale.setScalar(u.size * (1 + 2.2 * k)); m.material.opacity = 0.5 * (1 - k);
  }
  // ting: kun vågne/væltede flyttes; langt væk skjules
  const cx = b ? b.x : 0, cz = b ? b.z : 0;
  for (const o of R.props) {
    const p = o.userData.p, d2 = (p.x - cx) ** 2 + (p.z - cz) ** 2;
    o.visible = d2 < 320 * 320;
    if (o.visible && (p.awake || p.knocked || o.userData.moved)) { rSyncProp(o); o.userData.moved = p.knocked; }
  }
  // ringe (skjult under en udfordring), aktiv zone / checkpoint, stjerner
  const act = typeof chal !== 'undefined' && chal;
  if ((R.medalT -= dt) <= 0) {
    R.medalT = 0.5;
    for (const g of R.rings) { const m = (G && G.medals[g.userData.ch.id]) || 0; g.userData.tor.material.color.set(['', '#c9843f', '#d6dde6', '#ffd34a'][m] || g.userData.base); }
    for (const s of R.stars) s.visible = !(G && G.stars.includes(s.userData.i));
  }
  for (const g of R.rings) { g.visible = !act && (g.position.x - cx) ** 2 + (g.position.z - cz) ** 2 < 700 * 700; g.userData.wall.rotation.y += dt * 0.5; }
  R.zone.visible = !!act && (act.ch.type === 'drift' || act.ch.type === 'cones');
  if (R.zone.visible) { const zz = act.ch.zone; R.zone.position.set(zz[0], heightAt(zz[0], zz[1]) + 0.3, zz[1]); R.zone.scale.setScalar(zz[2]); }
  R.cpMark.visible = !!act && act.ch.type === 'time';
  if (R.cpMark.visible) { const c = act.ch.cps[act.cp]; if (c) R.cpMark.position.set(c[0], heightAt(c[0], c[1]), c[1]); }
  for (const s of R.stars) if (s.visible) { s.rotation.y += dt * 2; s.position.y += Math.sin(R.t * 2 + s.userData.i) * 0.004; }
  if (R.sky && b) R.sky.position.set(b.x, 0, b.z);
  R.renderer.render(R.scene, R.camera);
}

// ---------- garage-showroom: bilen drejer på en drejeskive ----------
// pause/kort: tegn samme billede igen (intet flytter sig, intet tæller)
function renderStill() { if (R.renderer && R.scene && R.camera) R.renderer.render(R.scene, R.camera); }

// shift = andel af bredden bilen rykkes til venstre (garage-panelet dækker højre side)
function renderGarage(carId, entry, t, shift) {
  if (!R.renderer) return;
  if (!R.gScene) {
    const s = R.gScene = new THREE.Scene();
    s.background = new THREE.Color('#1d1f24');
    s.add(new THREE.AmbientLight('#ffffff', 0.55));
    const key = new THREE.DirectionalLight('#fff2dd', 1.3); key.position.set(4, 6, 5); s.add(key);
    const rim = new THREE.DirectionalLight('#ff8a1e', 0.7); rim.position.set(-5, 3, -4); s.add(rim);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#2a2d33' })); s.add(floor);
    const disc = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.06, 4, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff8a1e' })); disc.position.y = 0.02; s.add(disc);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 7, 40, 1, true, Math.PI * 0.6, Math.PI * 0.8), new THREE.MeshLambertMaterial({ color: '#33363d', side: THREE.BackSide }));
    wall.position.y = 3.5; s.add(wall);
    R.gCam = new THREE.PerspectiveCamera(40, R.aspect, 0.1, 100);
  }
  const key = carId + JSON.stringify(entry.looks) + JSON.stringify(entry.dmg);
  if (key !== R.gKey) {
    if (R.gCar) { R.gScene.remove(R.gCar); disposeCarModel(R.gCar); }
    R.gCar = buildCarModel(carById(carId), entry.looks, damageFx(entry.dmg));
    R.gScene.add(R.gCar); R.gKey = key;
  }
  R.gCar.rotation.y = (t || 0) * 0.35;
  const L = R.gCar.userData.dims.L, d = (2.4 + L * 0.8) * (1 + (shift || 0) * 1.4);   // rykket til siden → lidt længere væk, så hele bilen ses
  R.gCam.position.set(d * 0.78, 0.95 + L * 0.08, d * 0.62); R.gCam.lookAt(0, 0.55, 0); R.gCam.aspect = R.aspect;
  if (shift) { const w = 1000 * R.aspect; R.gCam.setViewOffset(w, 1000, w * shift, 0, w, 1000); } else R.gCam.clearViewOffset();
  R.gCam.updateProjectionMatrix();
  R.renderer.render(R.gScene, R.gCam);
}
